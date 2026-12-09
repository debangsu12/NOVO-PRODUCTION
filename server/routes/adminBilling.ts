import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import { cleanStr, generateId } from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';
import { requireAdminAuth, requirePermission } from '../middleware/auth.ts';
import { DEFAULT_BILLING_SETTINGS } from '../db/billingCatalogueSeed.ts';
import {
  calculateProductLinePricing,
  findRenewedCatalogProduct,
  fromPaise,
  getProductPricingRule,
  halfUpRupeesFromPaise,
  resolveMandatoryServiceFeeProduct,
  stripCatalogCodePrefix,
  toPaise,
} from '../../src/data/productsData.ts';
import type { PricingRule, ProductLineConfig } from '../../src/types/product.ts';

const router = express.Router();
router.use(requireAdminAuth);

const ALLOWED_METHODS = new Set(['UPI', 'Bank Transfer', 'Cash', 'Debit/Credit Card', 'Other']);
const ALLOWED_STATUSES = new Set(['Paid', 'Partially Paid', 'Unpaid']);

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function normalizePhoneDigits(phone: string): string {
  return String(phone || '').replace(/\D/g, '').slice(-10);
}

function normalizeCustomerKey(phone: string, email: string): string {
  return (String(phone || '').trim() || String(email || '').trim()).toLowerCase();
}

function mapPaymentMethodToGateway(method: string): 'UPI' | 'BankTransfer' | 'Manual' {
  if (method === 'UPI') return 'UPI';
  if (method === 'Bank Transfer') return 'BankTransfer';
  return 'Manual';
}

function getNextInvoiceNumber(db: ReturnType<typeof getDb>, prefix = 'NP', dateStr?: string): string {
  const isoDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : new Date().toISOString().slice(0, 10);
  const compact = isoDate.replaceAll('-', '');
  const likePattern = `${prefix}-${compact}-%`;
  const rows = db
    .prepare('SELECT invoice_number FROM billing_invoices WHERE invoice_number LIKE ?')
    .all(likePattern) as Array<{ invoice_number: string }>;

  let maxSeq = 0;
  for (const r of rows) {
    const parts = r.invoice_number.split('-');
    const tail = parts[parts.length - 1];
    const num = Number.parseInt(tail, 10);
    if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
  }
  const totalCountRow = db.prepare('SELECT COUNT(*) as cnt FROM billing_invoices').get() as { cnt: number };
  const candidate = Math.max(maxSeq + 1, Number(totalCountRow?.cnt || 0) + 1);
  return `${prefix}-${compact}-${String(candidate).padStart(3, '0')}`;
}

function getStudioSettingsMap(db: ReturnType<typeof getDb>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of DEFAULT_BILLING_SETTINGS) out[k] = v;
  const rows = db
    .prepare("SELECT setting_key, setting_value FROM system_settings WHERE category = 'billing'")
    .all() as Array<{ setting_key: string; setting_value: string }>;
  for (const r of rows) {
    out[r.setting_key] = r.setting_value;
  }
  return out;
}

function computeCustomerActivePoints(
  db: ReturnType<typeof getDb>,
  customerId: string | null,
  customerKey: string
): { availablePoints: number; transactions: Array<Record<string, unknown>> } {
  const nowIso = new Date().toISOString();
  const cleanKey = customerKey.trim().toLowerCase();
  const digits = normalizePhoneDigits(cleanKey);

  const whereClauses: string[] = [];
  const params: string[] = [];

  if (customerId) {
    whereClauses.push('customer_id = ?');
    params.push(customerId);
  }
  if (cleanKey) {
    whereClauses.push('LOWER(customer_key) = ?');
    params.push(cleanKey);
  }
  if (digits.length >= 7) {
    whereClauses.push("REPLACE(REPLACE(REPLACE(customer_key, ' ', ''), '+', ''), '-', '') LIKE ?");
    params.push(`%${digits}`);
  }

  if (whereClauses.length === 0) {
    return { availablePoints: 0, transactions: [] };
  }

  const sql = `
    SELECT id, customer_id, customer_key, billing_invoice_id, points_delta, expires_at, note, created_at
    FROM novo_point_transactions
    WHERE (${whereClauses.join(' OR ')})
    ORDER BY created_at DESC
    LIMIT 50
  `;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  let activeSum = 0;
  for (const r of rows) {
    const exp = String(r.expires_at || '');
    if (!exp || exp > nowIso) {
      activeSum += Number(r.points_delta || 0);
    }
  }

  return {
    availablePoints: Math.max(0, Math.floor(activeSum)),
    transactions: rows,
  };
}

function serializeBillingInvoice(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    items: JSON.parse(String(row.items_json || '[]')),
    synced_from_offline: Boolean(Number(row.synced_from_offline || 0)),
  };
}

interface CreateInvoiceInput {
  invoiceNumber?: string;
  invoiceDate?: string;
  clientOfflineId?: string;
  customerId?: string;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  items?: Array<{
    isCustom?: boolean;
    unitLabel?: string;
    name?: string;
    code?: string;
    qty?: number;
    sale?: number;
    cost?: number;
    configNote?: string;
    itemRef?: string;
    rentalFrom?: string;
    rentalTo?: string;
    depositAmount?: number;
    customSalePrice?: number;
    imageCount?: number;
    clipLengths?: number[];
  }>;
  extraDiscount?: number;
  gstRate?: number;
  pointsToRedeem?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  amountPaid?: number;
  notes?: string;
}

function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

class BillingValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function createBillingInvoiceInTx(
  tx: ReturnType<typeof getDb>,
  body: CreateInvoiceInput,
  actor: NonNullable<Express.Request['adminEmployee']>,
  isOfflineSync: boolean
): { alreadySynced: boolean; invoice: Record<string, unknown> } {
  const clientOfflineId = cleanStr(body.clientOfflineId, 80);

  if (clientOfflineId) {
    const existingOffline = tx
      .prepare('SELECT * FROM billing_invoices WHERE client_offline_id = ?')
      .get(clientOfflineId) as Record<string, unknown> | undefined;
    if (existingOffline) {
      return { alreadySynced: true, invoice: serializeBillingInvoice(existingOffline) };
    }
  }

  const clientName = cleanStr(body.clientName, 140);
  const clientPhone = cleanStr(body.clientPhone, 40);
  const clientEmail = cleanStr(body.clientEmail, 140).toLowerCase();
  const invoiceDateRaw = cleanStr(body.invoiceDate, 10);
  const invoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(invoiceDateRaw)
    ? invoiceDateRaw
    : new Date().toISOString().slice(0, 10);

  if (!clientName) {
    throw new BillingValidationError('Please enter the client name.');
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    throw new BillingValidationError('Please add at least one product or service.');
  }

  const findProductStmt = tx.prepare(`
    SELECT p.*, c.name as category_name
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE (UPPER(p.product_code) = UPPER(?) OR UPPER(p.sku) = UPPER(?))
    LIMIT 1
  `);

  const resolvedItems: Array<{
    productId: string;
    sku: string;
    code: string;
    name: string;
    qty: number;
    cost: number;
    disc: number | null;
    discAmt: number;
    sale: number;
    lineTotal: number;
    isService: boolean;
    pricingRule: PricingRule;
    isCustom?: boolean;
    unitLabel?: string;
    itemRef?: string;
    rentalFrom?: string;
    rentalTo?: string;
    depositAmount?: number;
    imageCount?: number;
    units?: number;
    clipLengths?: number[];
    totalSeconds?: number;
    isDoubled?: boolean;
    configNote?: string;
  }> = [];

  for (const item of rawItems) {
    if (item?.isCustom === true) {
      const customName = typeof item.name === 'string' ? item.name.trim() : '';
      if (!customName || customName.length < 1 || customName.length > 120) {
        throw new BillingValidationError('Custom item name is required and must be 1 to 120 characters.');
      }

      if (typeof item.qty !== 'number' || !Number.isFinite(item.qty)) {
        throw new BillingValidationError(`Quantity for "${customName}" must be a valid positive number.`);
      }
      if (Math.abs(item.qty * 1000 - Math.round(item.qty * 1000)) > 1e-6) {
        throw new BillingValidationError(`Quantity for "${customName}" can have at most 3 decimal places.`);
      }
      const cleanQty = Math.round(item.qty * 1000) / 1000;
      if (cleanQty <= 0 || cleanQty > 100000) {
        throw new BillingValidationError(`Quantity for "${customName}" must be greater than 0 and at most 100,000.`);
      }

      const unitLabel = typeof item.unitLabel === 'string' ? item.unitLabel.trim() : '';
      if (!unitLabel || unitLabel.length < 1 || unitLabel.length > 30) {
        throw new BillingValidationError(`Unit type for "${customName}" is required (1 to 30 characters).`);
      }

      if (typeof item.sale !== 'number' || !Number.isFinite(item.sale) || item.sale <= 0 || item.sale > 10_000_000) {
        throw new BillingValidationError(`Rate per unit for "${customName}" must be greater than 0 and at most 10,000,000.`);
      }
      const sale = round2(item.sale);
      if (sale <= 0 || sale > 10_000_000) {
        throw new BillingValidationError(`Rate per unit for "${customName}" must be greater than 0 and at most 10,000,000.`);
      }

      let cost = sale;
      if (item.cost !== undefined && item.cost !== null) {
        if (typeof item.cost !== 'number' || !Number.isFinite(item.cost) || item.cost < 0) {
          throw new BillingValidationError(`Original price / MRP for "${customName}" must be a valid non-negative number.`);
        }
        const parsedCost = round2(item.cost);
        if (parsedCost < sale) {
          throw new BillingValidationError(`Original price / MRP for "${customName}" must be greater than or equal to the rate.`);
        }
        cost = parsedCost;
      }

      if (item.configNote !== undefined && item.configNote !== null && typeof item.configNote !== 'string') {
        throw new BillingValidationError(`Note for "${customName}" must be text.`);
      }
      const configNote = typeof item.configNote === 'string' ? item.configNote.trim() : '';
      if (configNote.length > 200) {
        throw new BillingValidationError(`Note for "${customName}" must be at most 200 characters.`);
      }

      if (item.itemRef !== undefined && item.itemRef !== null && typeof item.itemRef !== 'string') {
        throw new BillingValidationError(`Item ID for "${customName}" must be text.`);
      }
      const itemRef = typeof item.itemRef === 'string' ? item.itemRef.trim() : '';
      if (itemRef.length > 40) {
        throw new BillingValidationError(`Item ID for "${customName}" must be at most 40 characters.`);
      }

      if (item.rentalFrom !== undefined && item.rentalFrom !== null && typeof item.rentalFrom !== 'string') {
        throw new BillingValidationError(`Rental from date for "${customName}" must be a valid YYYY-MM-DD date.`);
      }
      if (item.rentalTo !== undefined && item.rentalTo !== null && typeof item.rentalTo !== 'string') {
        throw new BillingValidationError(`Return by date for "${customName}" must be a valid YYYY-MM-DD date.`);
      }
      const rentalFrom = typeof item.rentalFrom === 'string' ? item.rentalFrom.trim() : '';
      const rentalTo = typeof item.rentalTo === 'string' ? item.rentalTo.trim() : '';
      if (rentalFrom && !isValidIsoCalendarDate(rentalFrom)) {
        throw new BillingValidationError(`Rental from date for "${customName}" must be a valid YYYY-MM-DD date.`);
      }
      if (rentalTo && !isValidIsoCalendarDate(rentalTo)) {
        throw new BillingValidationError(`Return by date for "${customName}" must be a valid YYYY-MM-DD date.`);
      }
      if (rentalFrom && rentalTo && rentalTo < rentalFrom) {
        throw new BillingValidationError(`Return by date for "${customName}" cannot be earlier than Rental from date.`);
      }

      let depositAmount: number | undefined;
      if (item.depositAmount !== undefined && item.depositAmount !== null) {
        if (
          typeof item.depositAmount !== 'number' ||
          !Number.isFinite(item.depositAmount) ||
          item.depositAmount < 0 ||
          item.depositAmount > 10_000_000
        ) {
          throw new BillingValidationError(`Refundable deposit for "${customName}" must be between 0 and 10,000,000.`);
        }
        depositAmount = round2(item.depositAmount);
      }

      const unitSalePaise = toPaise(sale);
      const unitCostPaise = toPaise(cost);
      const lineSalePaise = Math.round(unitSalePaise * cleanQty);
      const lineTotal = fromPaise(lineSalePaise);
      const discAmt = round2(Math.max(0, cost - sale));
      const disc = cost > sale && unitCostPaise > 0
        ? round2(((unitCostPaise - unitSalePaise) / unitCostPaise) * 100)
        : 0;

      resolvedItems.push({
        productId: '',
        sku: '',
        code: '',
        name: customName,
        qty: cleanQty,
        cost,
        disc,
        discAmt,
        sale,
        lineTotal,
        isService: true,
        pricingRule: 'fixed',
        isCustom: true,
        unitLabel,
        ...(configNote ? { configNote } : {}),
        ...(itemRef ? { itemRef } : {}),
        ...(rentalFrom ? { rentalFrom } : {}),
        ...(rentalTo ? { rentalTo } : {}),
        ...(depositAmount !== undefined ? { depositAmount } : {}),
      });
      continue;
    }

    const rawCode = cleanStr(item?.code, 40).toUpperCase();
    const code = stripCatalogCodePrefix(rawCode);
    const qty = Number(item?.qty);
    if (!code) {
      throw new BillingValidationError('Product code is required for all line items.');
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 10000) {
      throw new BillingValidationError(`Quantity for ${code} must be a whole number greater than zero.`);
    }

    const prod = findProductStmt.get(code, rawCode) as Record<string, unknown> | undefined;
    if (!prod) {
      throw new BillingValidationError(`Product code "${rawCode || code}" was not found in the central catalogue.`);
    }
    if (String(prod.status) === 'archived') {
      throw new BillingValidationError(`Product code "${rawCode || code}" is archived and no longer active in the renewed catalogue.`);
    }
    if (String(prod.category_id || '').toLowerCase() === 'cat_service_fee') {
      throw new BillingValidationError('Mandatory Service Fee is applied automatically and cannot be added as a manual line item.');
    }

    const canonicalCode = String(prod.product_code || code).toUpperCase();
    const attrs = JSON.parse(String(prod.attributes_json || '{}')) as {
      discountNull?: boolean;
      pricingRule?: string;
      priceNotSet?: boolean;
    };
    const baseCost = Number(prod.regular_price);
    const baseSale = Number(prod.sale_price);
    const catalogFallback = findRenewedCatalogProduct(canonicalCode);
    const pricingRule = getProductPricingRule(attrs.pricingRule || canonicalCode, baseCost, baseSale);
    const priceNotSet =
      attrs.pricingRule === 'price_not_set' ||
      Boolean(attrs.priceNotSet) ||
      Boolean(catalogFallback?.priceNotSet);

    if (
      !priceNotSet &&
      (!Number.isFinite(baseCost) ||
        baseCost <= 0 ||
        (pricingRule !== 'photo_per_4' && (!Number.isFinite(baseSale) || baseSale <= 0)))
    ) {
      throw new BillingValidationError(
        `Item ${canonicalCode} ("${String(prod.name)}") does not have a valid positive price configured and cannot be billed.`
      );
    }

    let customSalePrice: number | undefined;
    const lineConfig: ProductLineConfig = {};

    if (priceNotSet) {
      const customPrice = Number(item?.customSalePrice);
      if (!Number.isFinite(customPrice) || customPrice <= 0) {
        throw new BillingValidationError(`Item ${canonicalCode} has Price on request. Enter its actual unit sale price.`);
      }
      customSalePrice = round2(customPrice);
    } else if (pricingRule === 'photo_per_4') {
      if (item?.imageCount === undefined || item?.imageCount === null) {
        throw new BillingValidationError(`Enter a positive whole number of images for ${canonicalCode}.`);
      }
      const imgCnt = Number(item.imageCount);
      if (!Number.isFinite(imgCnt) || !Number.isInteger(imgCnt) || imgCnt < 1 || imgCnt > 10000) {
        throw new BillingValidationError(`Image count for ${canonicalCode} must be a positive whole number (at least 1).`);
      }
      lineConfig.imageCount = imgCnt;
    } else if (pricingRule === 'video_over_300s') {
      if (!Array.isArray(item?.clipLengths) || item.clipLengths.length === 0) {
        throw new BillingValidationError(`Enter at least one clip length in seconds for ${canonicalCode}.`);
      }
      const validClips: number[] = [];
      for (const rawLen of item.clipLengths) {
        const sec = Number(rawLen);
        if (!Number.isFinite(sec) || sec <= 0 || sec > 86400) {
          throw new BillingValidationError(`All clip lengths for ${canonicalCode} must be positive numbers greater than 0 seconds.`);
        }
        validClips.push(round2(sec));
      }
      lineConfig.clipLengths = validClips;
    }

    const baseDiscPct: number | null = attrs.discountNull ? null : Number(prod.discount_pct || 0);
    const pricing = calculateProductLinePricing(
      {
        code: canonicalCode,
        cost: baseCost,
        sale: baseSale,
        discountPct: baseDiscPct,
        pricingRule,
        priceNotSet,
      },
      lineConfig,
      qty,
      customSalePrice
    );

    const discAmt = round2(Math.max(0, pricing.unitCost - pricing.unitSale));

    resolvedItems.push({
      productId: String(prod.id),
      sku: String(prod.sku),
      code: String(prod.product_code),
      name: String(prod.name),
      qty,
      cost: pricing.unitCost,
      disc: pricing.discountPct,
      discAmt,
      sale: pricing.unitSale,
      lineTotal: pricing.lineSale,
      isService: Number(prod.is_service ?? 1) === 1,
      pricingRule: pricing.pricingRule,
      imageCount: pricing.imageCount,
      units: pricing.units,
      clipLengths: pricing.clipLengths,
      totalSeconds: pricing.totalSeconds,
      isDoubled: pricing.isDoubled,
      configNote: pricing.configNote,
    });
  }

  // Resolve or create central CRM customer record
  let customerRow: Record<string, unknown> | undefined;
  const reqCustomerId = cleanStr(body.customerId, 80);
  if (reqCustomerId) {
    customerRow = tx.prepare('SELECT * FROM customers WHERE id = ?').get(reqCustomerId) as Record<string, unknown> | undefined;
  }
  if (!customerRow && clientEmail) {
    customerRow = tx
      .prepare('SELECT * FROM customers WHERE LOWER(email) = LOWER(?)')
      .get(clientEmail) as Record<string, unknown> | undefined;
  }
  const phoneDigits = normalizePhoneDigits(clientPhone);
  if (!customerRow && phoneDigits.length >= 7) {
    customerRow = tx
      .prepare("SELECT * FROM customers WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '+', ''), '-', '') LIKE ? LIMIT 1")
      .get(`%${phoneDigits}`) as Record<string, unknown> | undefined;
  }

  let customerId: string;
  if (customerRow) {
    customerId = String(customerRow.id);
    if (clientPhone && !String(customerRow.phone || '').trim()) {
      tx.prepare("UPDATE customers SET phone = ?, updated_at = datetime('now') WHERE id = ?").run(clientPhone, customerId);
    }
  } else {
    customerId = generateId('cust');
    const custCount = tx.prepare('SELECT COUNT(*) as cnt FROM customers').get() as { cnt: number };
    const custCode = `CUST-${3001 + Number(custCount?.cnt || 0)}-${generateId('').slice(-4).toUpperCase()}`;
    const safeEmail =
      clientEmail ||
      `client.${phoneDigits || customerId.slice(-6)}.${Date.now().toString().slice(-4)}@billing.novoproduction.local`;

    tx.prepare(`
      INSERT INTO customers (id, user_id, customer_code, full_name, email, phone, segment, status, total_orders, total_spent, ltv)
      VALUES (?, NULL, ?, ?, ?, ?, 'new', 'active', 0, 0, 0)
    `).run(customerId, custCode, clientName, safeEmail, clientPhone);

    customerRow = tx.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as Record<string, unknown>;
  }

  // Financial & Novo Points Calculation (Authoritative Storefront Billing Structure)
  let grossPaise = 0;
  let salePaise = 0;
  for (const item of resolvedItems) {
    if (item.isCustom) {
      grossPaise += Math.round(toPaise(item.cost) * item.qty);
      salePaise += Math.round(toPaise(item.sale) * item.qty);
    } else {
      grossPaise += toPaise(item.cost) * item.qty;
      salePaise += toPaise(item.sale) * item.qty;
    }
  }
  const catalogDiscountPaise = Math.max(0, grossPaise - salePaise);
  const netPaise = Math.max(0, grossPaise - catalogDiscountPaise);

  const serviceFeeRow = tx
    .prepare("SELECT * FROM products WHERE category_id = 'cat_service_fee' AND status != 'archived' ORDER BY created_at ASC LIMIT 1")
    .get() as Record<string, unknown> | undefined;
  const feeAttrs = serviceFeeRow
    ? (JSON.parse(String(serviceFeeRow.attributes_json || '{}')) as { discountNull?: boolean })
    : {};
  const resolvedFee = resolveMandatoryServiceFeeProduct(
    serviceFeeRow ? { ...serviceFeeRow, discountNull: Boolean(feeAttrs.discountNull) } : null
  );
  const serviceFeePaise = resolvedItems.length > 0 && resolvedFee.sale > 0 ? toPaise(resolvedFee.sale) : 0;

  const unroundedPayablePaise = netPaise + serviceFeePaise;
  const grandTotalPaise = resolvedItems.length > 0 ? halfUpRupeesFromPaise(unroundedPayablePaise) : 0;
  const roundOffPaise = resolvedItems.length > 0 ? grandTotalPaise - unroundedPayablePaise : 0;

  const grossSubtotal = fromPaise(grossPaise);
  const catalogDiscount = fromPaise(catalogDiscountPaise);
  const subtotal = fromPaise(netPaise);
  const extraDiscount = 0;
  const taxableBase = subtotal;
  const gstRate = 0;
  const gstAmount = 0;
  const serviceFee = fromPaise(serviceFeePaise);
  const serviceFeeCode = resolvedFee.code;
  const roundOff = fromPaise(roundOffPaise);

  const custKey = normalizeCustomerKey(clientPhone, clientEmail);
  const pointsRedeemed = 0;
  const pointsDiscount = 0;
  const grandTotal = fromPaise(grandTotalPaise);
  const pointsEarned = Math.floor(Math.floor(grandTotal) / 10);

  const paymentMethod = ALLOWED_METHODS.has(String(body.paymentMethod || ''))
    ? String(body.paymentMethod)
    : 'UPI';
  const paymentStatus = ALLOWED_STATUSES.has(String(body.paymentStatus || ''))
    ? String(body.paymentStatus)
    : 'Paid';

  let amountPaid =
    body.amountPaid === undefined || body.amountPaid === null
      ? paymentStatus === 'Paid'
        ? grandTotal
        : 0
      : round2(Math.min(grandTotal, Math.max(0, Number(body.amountPaid || 0))));

  if (paymentStatus === 'Unpaid' && body.amountPaid === undefined) {
    amountPaid = 0;
  }
  const balanceDue = round2(Math.max(0, grandTotal - amountPaid));
  const notes = cleanStr(body.notes, 1000);

  // Determine unique invoice number
  let invoiceNumber = cleanStr(body.invoiceNumber, 50) || getNextInvoiceNumber(tx, 'NP', invoiceDate);
  const dupBilling = tx.prepare('SELECT id FROM billing_invoices WHERE invoice_number = ?').get(invoiceNumber);
  const dupCore = tx.prepare('SELECT id FROM invoices WHERE invoice_number = ?').get(invoiceNumber);

  if (dupBilling || dupCore) {
    if (!isOfflineSync) {
      throw new BillingValidationError('This invoice number is already saved. Start a new bill.', 409);
    }
    let attempt = 1;
    let candidate = `${invoiceNumber}-S${attempt}`;
    while (
      tx.prepare('SELECT id FROM billing_invoices WHERE invoice_number = ?').get(candidate) ||
      tx.prepare('SELECT id FROM invoices WHERE invoice_number = ?').get(candidate)
    ) {
      attempt += 1;
      candidate = `${invoiceNumber}-S${attempt}`;
    }
    invoiceNumber = candidate;
  }

  // Create linked Order + OrderItems + Payment + Core Invoice in central DB
  const orderId = generateId('ord');
  const orderNumber = `NV-BIL-${invoiceNumber.replace(/^NP-/, '')}-${generateId('').slice(-4).toUpperCase()}`;
  const orderPayStatus = paymentStatus === 'Paid' ? 'paid' : 'pending';
  const orderStatus = paymentStatus === 'Paid' ? 'delivered' : 'processing';
  const addressJson = JSON.stringify({
    fullName: clientName,
    phone: clientPhone,
    email: clientEmail,
    line1: 'Studio Walk-in / Direct Invoice',
    country: 'India',
  });

  tx.prepare(`
    INSERT INTO orders (
      id, order_number, customer_id, status, payment_status, payment_method, payment_gateway_ref,
      gross_subtotal, discount_amount, coupon_code, tax_amount, shipping_charge, service_fee,
      round_off, final_total, shipping_address_json, billing_address_json, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, 0, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId,
    orderNumber,
    customerId,
    orderStatus,
    orderPayStatus,
    paymentMethod,
    invoiceNumber,
    grossSubtotal,
    catalogDiscount,
    serviceFee,
    roundOff,
    grandTotal,
    addressJson,
    addressJson,
    notes || `Created via Novo Invoice Studio (${invoiceNumber})`
  );

  const insertOrderItem = tx.prepare(`
    INSERT INTO order_items (
      id, order_id, product_id, product_code, product_name, variant_label, sku, quantity, unit_regular_price, unit_sale_price, line_total, shipped_qty
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const findInvStmt = tx.prepare('SELECT id, stock_quantity FROM inventory WHERE product_id = ? AND variant_id IS NULL LIMIT 1');
  const updateInvStmt = tx.prepare("UPDATE inventory SET stock_quantity = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?");
  const insertInvTx = tx.prepare(`
    INSERT INTO inventory_transactions (
      id, inventory_id, product_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'order_deduction', ?, ?)
  `);

  for (const item of resolvedItems) {
    if (item.isCustom) continue;
    insertOrderItem.run(
      generateId('oi'),
      orderId,
      item.productId,
      item.code,
      item.name,
      item.configNote || '',
      item.sku,
      item.qty,
      item.cost,
      item.sale,
      item.lineTotal,
      orderStatus === 'delivered' ? item.qty : 0
    );

    if (!item.isService) {
      const inv = findInvStmt.get(item.productId) as { id: string; stock_quantity: number } | undefined;
      if (inv && inv.stock_quantity > 0) {
        const deduct = Math.min(inv.stock_quantity, item.qty);
        const newQty = inv.stock_quantity - deduct;
        updateInvStmt.run(newQty, inv.id);
        insertInvTx.run(
          generateId('itx'),
          inv.id,
          item.productId,
          actor.id,
          -deduct,
          inv.stock_quantity,
          newQty,
          invoiceNumber,
          `Invoice Studio deduction (${item.code})`
        );
      }
    }
  }

  tx.prepare(`
    INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
    VALUES (?, ?, '', ?, ?, ?)
  `).run(
    generateId('oh'),
    orderId,
    orderStatus,
    actor.id,
    `Billed via Novo Invoice Studio (${invoiceNumber})${isOfflineSync ? ' [Offline Sync]' : ''}`
  );

  // Payment transaction record
  const payGateway = mapPaymentMethodToGateway(paymentMethod);
  const payRowAmount = amountPaid > 0 ? amountPaid : grandTotal;
  const payRowStatus = amountPaid > 0 ? 'success' : 'pending';
  tx.prepare(`
    INSERT INTO payments (id, order_id, transaction_ref, gateway, amount, currency, status, webhook_verified, gateway_payload_summary)
    VALUES (?, ?, ?, ?, ?, 'INR', ?, 1, ?)
  `).run(
    generateId('pay'),
    orderId,
    `NP-PAY-${generateId('').slice(-8).toUpperCase()}`,
    payGateway,
    payRowAmount,
    payRowStatus,
    `Novo Invoice Studio · Method: ${paymentMethod} · Status: ${paymentStatus}`
  );

  // Core invoice record
  const coreInvoiceId = generateId('invc');
  tx.prepare(`
    INSERT INTO invoices (id, invoice_number, order_id, customer_id, issue_date, subtotal, tax_amount, discount_amount, service_fee, shipping_charge, total_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, ?)
  `).run(
    coreInvoiceId,
    invoiceNumber,
    orderId,
    customerId,
    `${invoiceDate} 12:00:00`,
    subtotal,
    catalogDiscount,
    serviceFee,
    grandTotal,
    paymentStatus === 'Paid' ? 'paid' : 'issued'
  );

  // Billing Studio invoice record
  const billingInvoiceId = generateId('binv');
  tx.prepare(`
    INSERT INTO billing_invoices (
      id, invoice_number, client_offline_id, order_id, core_invoice_id, customer_id,
      client_name, client_phone, client_email, invoice_date, items_json,
      gross_subtotal, catalog_discount, subtotal, extra_discount, taxable_base, gst_rate, gst_amount,
      service_fee, service_fee_code, round_off,
      points_redeemed, points_discount, points_earned, grand_total,
      amount_paid, balance_due, payment_method, payment_status, notes,
      synced_from_offline, created_by_employee_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    billingInvoiceId,
    invoiceNumber,
    clientOfflineId || null,
    orderId,
    coreInvoiceId,
    customerId,
    clientName,
    clientPhone,
    clientEmail,
    invoiceDate,
    JSON.stringify(resolvedItems),
    grossSubtotal,
    catalogDiscount,
    subtotal,
    extraDiscount,
    taxableBase,
    gstRate,
    gstAmount,
    serviceFee,
    serviceFeeCode,
    roundOff,
    pointsRedeemed,
    pointsDiscount,
    pointsEarned,
    grandTotal,
    amountPaid,
    balanceDue,
    paymentMethod,
    paymentStatus,
    notes,
    isOfflineSync ? 1 : 0,
    actor.id
  );

  // Novo Points ledger entries (redeem + earn with 1-year expiration)
  const insertPt = tx.prepare(`
    INSERT INTO novo_point_transactions (
      id, customer_id, customer_key, billing_invoice_id, points_delta, expires_at, note, created_by_employee_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  if (pointsRedeemed > 0) {
    insertPt.run(
      generateId('npt'),
      customerId,
      custKey,
      billingInvoiceId,
      -pointsRedeemed,
      '9999-12-31T23:59:59.000Z',
      `Redeemed on ${invoiceNumber} (-₹${pointsDiscount.toFixed(2)})`,
      actor.id
    );
  }

  if (pointsEarned > 0) {
    const oneYearExpiry = new Date(Date.now() + 365 * 86400000).toISOString();
    insertPt.run(
      generateId('npt'),
      customerId,
      custKey,
      billingInvoiceId,
      pointsEarned,
      oneYearExpiry,
      `Earned from ${invoiceNumber}`,
      actor.id
    );
  }

  // Update CRM Customer totals & automatic segment elevation
  const prevOrders = Number(customerRow.total_orders || 0);
  const prevSpent = Number(customerRow.total_spent || 0);
  const prevLtv = Number(customerRow.ltv || 0);
  const nextOrders = prevOrders + 1;
  const nextSpent = round2(prevSpent + grandTotal);
  const nextLtv = round2(prevLtv + grandTotal);
  const currentSeg = String(customerRow.segment || 'new');
  let nextSeg = currentSeg;
  if (nextLtv >= 25000) nextSeg = 'vip';
  else if (nextLtv >= 10000 && currentSeg !== 'vip') nextSeg = 'high_value';
  else if (nextOrders >= 2 && (currentSeg === 'new' || currentSeg === 'inactive')) nextSeg = 'repeat';

  tx.prepare(`
    UPDATE customers
    SET total_orders = ?, total_spent = ?, ltv = ?, segment = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextOrders, nextSpent, nextLtv, nextSeg, customerId);

  const savedRow = tx.prepare('SELECT * FROM billing_invoices WHERE id = ?').get(billingInvoiceId) as Record<string, unknown>;
  return {
    alreadySynced: false,
    invoice: serializeBillingInvoice(savedRow),
  };
}

/**
 * GET /api/admin/billing/bootstrap
 * Loads Studio branding settings, all catalogue items (56 billing items + central store products),
 * next sequential invoice number, CRM customers summary, and recent invoices.
 */
router.get('/billing/bootstrap', requirePermission('payments.view'), (_req, res) => {
  const db = getDb();
  const studioSettings = getStudioSettingsMap(db);
  const prefix = studioSettings.billing_invoice_prefix || 'NP';
  const nextInvoiceNumber = getNextInvoiceNumber(db, prefix);

  const products = db
    .prepare(`
      SELECT p.id, p.product_code as code, p.sku, p.name, p.short_description as bio,
             p.regular_price as cost, p.sale_price as sale, p.discount_pct as disc,
             p.is_service, p.status, p.attributes_json, p.category_id,
             c.name as category_name, c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.status != 'archived'
      ORDER BY COALESCE(json_extract(p.attributes_json, '$.sortOrder'), 999999) ASC, p.product_code ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const formattedProducts = products.map((p) => {
    const attrs = JSON.parse(String(p.attributes_json || '{}')) as {
      discountNull?: boolean;
      pricingRule?: string;
      priceNotSet?: boolean;
      specialRule?: string;
      sortOrder?: number;
    };
    const cost = Number(p.cost || 0);
    const sale = Number(p.sale || 0);
    const catalogFallback = findRenewedCatalogProduct(String(p.code || ''));
    const pricingRule = getProductPricingRule(attrs.pricingRule || String(p.code || ''), cost, sale);
    const priceNotSet =
      Boolean(attrs.priceNotSet) ||
      attrs.pricingRule === 'price_not_set' ||
      Boolean(catalogFallback?.priceNotSet);
    return {
      id: p.id,
      code: String(p.code),
      sku: String(p.sku),
      name: String(p.name),
      bio: String(p.bio || ''),
      cost,
      sale,
      disc: attrs.discountNull || priceNotSet ? null : Number(p.disc || 0),
      isService: Number(p.is_service ?? 1) === 1,
      status: String(p.status),
      categoryId: String(p.category_id || ''),
      categoryName: String(p.category_name || 'Services'),
      categorySlug: String(p.category_slug || 'services'),
      pricingRule,
      priceNotSet,
      specialRule: attrs.specialRule || '',
      sortOrder: Number(attrs.sortOrder || 999999),
    };
  });

  const serviceFeeRow = db
    .prepare(`
      SELECT id, product_code, sku, name, regular_price, sale_price, discount_pct, category_id, attributes_json, status
      FROM products
      WHERE category_id = 'cat_service_fee' AND status != 'archived'
      ORDER BY created_at ASC
      LIMIT 1
    `)
    .get() as Record<string, unknown> | undefined;

  let serviceFeeProduct: Record<string, unknown> | null = null;
  if (serviceFeeRow) {
    const feeAttrs = JSON.parse(String(serviceFeeRow.attributes_json || '{}')) as { discountNull?: boolean };
    serviceFeeProduct = {
      ...serviceFeeRow,
      discountNull: Boolean(feeAttrs.discountNull),
    };
  }

  const customers = db
    .prepare(`
      SELECT id, customer_code, full_name, email, phone, segment, total_orders, total_spent
      FROM customers
      WHERE status = 'active'
      ORDER BY updated_at DESC
      LIMIT 150
    `)
    .all();

  const recentInvoicesRows = db
    .prepare(`
      SELECT b.*, e.full_name as created_by_name
      FROM billing_invoices b
      LEFT JOIN employees e ON e.id = b.created_by_employee_id
      ORDER BY b.created_at DESC
      LIMIT 50
    `)
    .all() as Array<Record<string, unknown>>;

  res.json({
    nextInvoiceNumber,
    studioSettings,
    products: formattedProducts,
    serviceFeeProduct,
    customers,
    recentInvoices: recentInvoicesRows.map(serializeBillingInvoice),
  });
});

/**
 * PUT /api/admin/billing/settings
 * Persists customizable Novo Invoice Studio business header, GST defaults, and invoice footer note.
 */
router.put('/billing/settings', requirePermission('payments.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const incoming = req.body?.settings;
  if (!incoming || typeof incoming !== 'object') {
    res.status(400).json({ error: 'Billing settings payload missing.' });
    return;
  }

  const allowedKeys = new Set(DEFAULT_BILLING_SETTINGS.map(([k]) => k));
  runTransaction((tx) => {
    const upsert = tx.prepare(`
      INSERT INTO system_settings (setting_key, setting_value, category, updated_by, updated_at)
      VALUES (?, ?, 'billing', ?, datetime('now'))
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_by = excluded.updated_by, updated_at = datetime('now')
    `);
    for (const [k, v] of Object.entries(incoming)) {
      if (allowedKeys.has(k)) {
        upsert.run(k, cleanStr(String(v ?? ''), 300), actor.id);
      }
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'BILLING_STUDIO_SETTINGS_UPDATED',
    module: 'Finance',
    targetType: 'settings',
    targetId: 'billing',
    ipAddress: req.ip || '',
  });

  res.json({ success: true, studioSettings: getStudioSettingsMap(getDb()) });
});

/**
 * GET /api/admin/billing/customers/lookup
 * Looks up a customer by ID, phone, or email and returns unexpired Novo Points balance & history.
 */
router.get('/billing/customers/lookup', requirePermission('payments.view'), (req, res) => {
  const db = getDb();
  const customerIdParam = cleanStr(req.query.customerId, 80);
  const phoneParam = cleanStr(req.query.phone, 40);
  const emailParam = cleanStr(req.query.email, 140).toLowerCase();
  const queryParam = cleanStr(req.query.q, 140).toLowerCase();

  let customer: Record<string, unknown> | undefined;
  if (customerIdParam) {
    customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerIdParam) as Record<string, unknown> | undefined;
  }
  const emailLookup = emailParam || (queryParam.includes('@') ? queryParam : '');
  if (!customer && emailLookup) {
    customer = db.prepare('SELECT * FROM customers WHERE LOWER(email) = LOWER(?)').get(emailLookup) as Record<string, unknown> | undefined;
  }
  const phoneDigits = normalizePhoneDigits(phoneParam || queryParam);
  if (!customer && phoneDigits.length >= 7) {
    customer = db
      .prepare("SELECT * FROM customers WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '+', ''), '-', '') LIKE ? LIMIT 1")
      .get(`%${phoneDigits}`) as Record<string, unknown> | undefined;
  }

  const key = normalizeCustomerKey(phoneParam || String(customer?.phone || ''), emailParam || String(customer?.email || '')) || queryParam;
  const pts = computeCustomerActivePoints(db, customer ? String(customer.id) : null, key);

  res.json({
    customer: customer || null,
    availablePoints: pts.availablePoints,
    transactions: pts.transactions,
  });
});

/**
 * GET /api/admin/billing/invoices
 * Searchable, filterable Invoice Studio history.
 */
router.get('/billing/invoices', requirePermission('payments.view'), (req, res) => {
  const db = getDb();
  const search = cleanStr(req.query.search, 120).toLowerCase();
  const status = cleanStr(req.query.status, 30);

  let sql = `
    SELECT b.*, e.full_name as created_by_name
    FROM billing_invoices b
    LEFT JOIN employees e ON e.id = b.created_by_employee_id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (status && status !== 'all') {
    sql += ' AND b.payment_status = ?';
    params.push(status);
  }
  if (search) {
    sql += ' AND (LOWER(b.invoice_number) LIKE ? OR LOWER(b.client_name) LIKE ? OR LOWER(b.client_phone) LIKE ? OR LOWER(b.client_email) LIKE ?)';
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  sql += ' ORDER BY b.created_at DESC LIMIT 200';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({ invoices: rows.map(serializeBillingInvoice) });
});

/**
 * GET /api/admin/billing/invoices/:id
 */
router.get('/billing/invoices/:id', requirePermission('payments.view'), (req, res) => {
  const row = getDb()
    .prepare(`
      SELECT b.*, e.full_name as created_by_name
      FROM billing_invoices b
      LEFT JOIN employees e ON e.id = b.created_by_employee_id
      WHERE b.id = ? OR b.invoice_number = ?
      LIMIT 1
    `)
    .get(req.params.id, req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }

  res.json({ invoice: serializeBillingInvoice(row) });
});

/**
 * POST /api/admin/billing/invoices
 * Saves a newly finalized invoice transactionally across Billing Studio, Orders, Payments, Core Invoices, CRM, and Novo Points.
 */
router.post('/billing/invoices', requirePermission('payments.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  try {
    const result = runTransaction((tx) => createBillingInvoiceInTx(tx, req.body || {}, actor, false));
    if (!result.alreadySynced) {
      logAuditEvent({
        employeeId: actor.id,
        employeeCode: actor.employeeCode,
        action: 'INVOICE_STUDIO_CREATED',
        module: 'Finance',
        targetType: 'billing_invoice',
        targetId: String(result.invoice.id),
        details: {
          invoiceNumber: result.invoice.invoice_number,
          clientName: result.invoice.client_name,
          grandTotal: result.invoice.grand_total,
          pointsRedeemed: result.invoice.points_redeemed,
          pointsEarned: result.invoice.points_earned,
        },
        ipAddress: req.ip || '',
      });
      const customLines = Array.isArray(result.invoice.items)
        ? (result.invoice.items as Array<Record<string, unknown>>).filter((it) => it.isCustom === true)
        : [];
      if (customLines.length > 0) {
        logAuditEvent({
          employeeId: actor.id,
          employeeCode: actor.employeeCode,
          action: 'INVOICE_CUSTOM_LINES_ADDED',
          module: 'Finance',
          targetType: 'billing_invoice',
          targetId: String(result.invoice.id),
          details: {
            invoiceNumber: result.invoice.invoice_number,
            customLineCount: customLines.length,
            customLineNames: customLines.map((it) => String(it.name || '')),
          },
          ipAddress: req.ip || '',
        });
      }
    }
    res.status(result.alreadySynced ? 200 : 201).json({
      invoice: result.invoice,
      alreadySynced: result.alreadySynced,
      nextInvoiceNumber: getNextInvoiceNumber(getDb()),
    });
  } catch (err) {
    if (err instanceof BillingValidationError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Billing invoice creation error:', err);
    res.status(500).json({ error: 'Failed to save invoice to central database.' });
  }
});

/**
 * POST /api/admin/billing/invoices/sync
 * Idempotently syncs a batch of offline-created invoices from the admin's offline outbox queue.
 */
router.post('/billing/invoices/sync', requirePermission('payments.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const queue = Array.isArray(req.body?.invoices) ? req.body.invoices : [];
  if (queue.length === 0) {
    res.status(400).json({ error: 'No offline invoices provided for synchronization.' });
    return;
  }

  const results: Array<{
    clientOfflineId: string;
    status: 'synced' | 'already_synced' | 'error';
    invoice?: Record<string, unknown>;
    error?: string;
  }> = [];

  for (const item of queue) {
    const offlineId = cleanStr(item?.clientOfflineId, 80);
    if (!offlineId) {
      results.push({
        clientOfflineId: '',
        status: 'error',
        error: 'Missing clientOfflineId for offline sync item.',
      });
      continue;
    }

    try {
      const outcome = runTransaction((tx) => createBillingInvoiceInTx(tx, item, actor, true));
      if (!outcome.alreadySynced) {
        logAuditEvent({
          employeeId: actor.id,
          employeeCode: actor.employeeCode,
          action: 'INVOICE_STUDIO_OFFLINE_SYNCED',
          module: 'Finance',
          targetType: 'billing_invoice',
          targetId: String(outcome.invoice.id),
          details: {
            clientOfflineId: offlineId,
            invoiceNumber: outcome.invoice.invoice_number,
            grandTotal: outcome.invoice.grand_total,
          },
          ipAddress: req.ip || '',
        });
        const customLines = Array.isArray(outcome.invoice.items)
          ? (outcome.invoice.items as Array<Record<string, unknown>>).filter((it) => it.isCustom === true)
          : [];
        if (customLines.length > 0) {
          logAuditEvent({
            employeeId: actor.id,
            employeeCode: actor.employeeCode,
            action: 'INVOICE_CUSTOM_LINES_ADDED',
            module: 'Finance',
            targetType: 'billing_invoice',
            targetId: String(outcome.invoice.id),
            details: {
              invoiceNumber: outcome.invoice.invoice_number,
              customLineCount: customLines.length,
              customLineNames: customLines.map((it) => String(it.name || '')),
            },
            ipAddress: req.ip || '',
          });
        }
      }
      results.push({
        clientOfflineId: offlineId,
        status: outcome.alreadySynced ? 'already_synced' : 'synced',
        invoice: outcome.invoice,
      });
    } catch (err) {
      results.push({
        clientOfflineId: offlineId,
        status: 'error',
        error: err instanceof Error ? err.message : 'Unable to sync offline invoice.',
      });
    }
  }

  res.json({
    results,
    nextInvoiceNumber: getNextInvoiceNumber(getDb()),
  });
});

/**
 * PATCH /api/admin/billing/invoices/:id/payment
 * Records an additional payment on Partially Paid / Unpaid invoices and updates central Payments/Invoices/Orders.
 */
router.patch('/billing/invoices/:id/payment', requirePermission('payments.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const addAmount = round2(Number(req.body?.amount || 0));
  const method = ALLOWED_METHODS.has(String(req.body?.paymentMethod || ''))
    ? String(req.body.paymentMethod)
    : 'UPI';

  if (!Number.isFinite(addAmount) || addAmount <= 0) {
    res.status(400).json({ error: 'Payment amount must be greater than zero.' });
    return;
  }

  try {
    const updated = runTransaction((tx) => {
      const inv = tx.prepare('SELECT * FROM billing_invoices WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
      if (!inv) {
        throw new BillingValidationError('Invoice not found.', 404);
      }

      const currentDue = round2(Number(inv.balance_due || 0));
      if (currentDue <= 0) {
        throw new BillingValidationError('This invoice is already fully paid.', 409);
      }

      const applied = round2(Math.min(currentDue, addAmount));
      const newPaid = round2(Number(inv.amount_paid || 0) + applied);
      const newBalance = round2(Math.max(0, Number(inv.grand_total || 0) - newPaid));
      const newStatus = newBalance <= 0.009 ? 'Paid' : 'Partially Paid';

      const invoiceId = String(inv.id);
      const invoiceNumber = String(inv.invoice_number || '');
      const orderId = inv.order_id ? String(inv.order_id) : null;
      const coreInvoiceId = inv.core_invoice_id ? String(inv.core_invoice_id) : null;

      tx.prepare(`
        UPDATE billing_invoices
        SET amount_paid = ?, balance_due = ?, payment_status = ?, payment_method = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(newPaid, newBalance, newStatus, method, invoiceId);

      if (orderId) {
        tx.prepare(`
          INSERT INTO payments (id, order_id, transaction_ref, gateway, amount, currency, status, webhook_verified, gateway_payload_summary)
          VALUES (?, ?, ?, ?, ?, 'INR', 'success', 1, ?)
        `).run(
          generateId('pay'),
          orderId,
          `NP-COL-${generateId('').slice(-8).toUpperCase()}`,
          mapPaymentMethodToGateway(method),
          applied,
          `Follow-up Invoice Studio payment · ${invoiceNumber} (${method})`
        );

        if (newStatus === 'Paid') {
          tx.prepare("UPDATE orders SET payment_status = 'paid', status = 'delivered', version = version + 1, updated_at = datetime('now') WHERE id = ?").run(
            orderId
          );
        }
      }

      if (coreInvoiceId && newStatus === 'Paid') {
        tx.prepare("UPDATE invoices SET status = 'paid' WHERE id = ?").run(coreInvoiceId);
      }

      const row = tx.prepare('SELECT * FROM billing_invoices WHERE id = ?').get(invoiceId) as Record<string, unknown>;
      return serializeBillingInvoice(row);
    });

    logAuditEvent({
      employeeId: actor.id,
      employeeCode: actor.employeeCode,
      action: 'INVOICE_STUDIO_PAYMENT_COLLECTED',
      module: 'Finance',
      targetType: 'billing_invoice',
      targetId: String(updated.id),
      details: { invoiceNumber: updated.invoice_number, collected: addAmount, newStatus: updated.payment_status },
      ipAddress: req.ip || '',
    });

    res.json({ invoice: updated });
  } catch (err) {
    if (err instanceof BillingValidationError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Unable to record invoice payment.' });
  }
});

export default router;
