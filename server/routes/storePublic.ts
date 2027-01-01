import crypto from 'node:crypto';
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { getDb, nextSequentialCounter, runTransaction } from '../db/database.ts';
import { cleanStr, generateId, parseCookies, verifySignedSessionToken } from '../utils/crypto.ts';
import { getNoticeConfig } from '../config/noticeConfig.ts';
import { calculateServiceChargePaise, getServiceChargeSettings } from '../config/serviceCharge.ts';
import {
  extractCustomerDigits,
  formatStoreInvoiceNumber,
  formatSubscriptionCode,
  formatTokenNumber,
} from '../utils/codes.ts';
import {
  calculateProductLinePricing,
  findRenewedCatalogProduct,
  fromPaise,
  getProductPricingRule,
  halfUpRupeesFromPaise,
  round2,
  stripCatalogCodePrefix,
  toPaise,
} from '../../src/data/productsData.ts';
import type { ProductLineConfig } from '../../src/types/product.ts';

const router = express.Router();

const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
const PHONE_RE = /^\+?[0-9\s\-()]{7,20}$/;
const POSTAL_RE = /^[A-Za-z0-9\s-]{4,12}$/;

function isValidOptionalPhone(phone: string): boolean {
  if (!phone) return true;
  if (!PHONE_RE.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function getOptionalSignedInCustomer(req: express.Request): {
  userId: string;
  customerId: string | null;
  intlCustomerCode: string | null;
  email: string;
  fullName: string;
} | null {
  let token: string | null = null;
  const custHeader = req.headers['x-customer-token'];
  if (typeof custHeader === 'string' && custHeader.trim()) {
    token = custHeader.trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.novo_customer_session) token = cookies.novo_customer_session;
  }
  const verified = verifySignedSessionToken(token, 'customer');
  if (!verified.valid || !verified.tokenHash) return null;

  const row = getDb()
    .prepare(`
      SELECT u.id as user_id, u.email, u.full_name, u.status, cs.revoked, cs.expires_at,
             c.id as customer_id, c.intl_customer_code
      FROM customer_sessions cs
      INNER JOIN users u ON u.id = cs.user_id
      LEFT JOIN customers c ON c.user_id = u.id
      WHERE cs.token_hash = ?
    `)
    .get(verified.tokenHash) as Record<string, unknown> | undefined;

  if (!row || Number(row.revoked) === 1 || row.status !== 'active') return null;
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) return null;

  return {
    userId: String(row.user_id),
    customerId: row.customer_id ? String(row.customer_id) : null,
    intlCustomerCode: row.intl_customer_code ? String(row.intl_customer_code) : null,
    email: String(row.email).toLowerCase(),
    fullName: String(row.full_name),
  };
}

interface QuoteLineItem {
  itemType: 'product' | 'subscription';
  planId?: string;
  periodDays?: number;
  pricePaise?: number;
  productId: string;
  variantId: string | null;
  productCode: string;
  productName: string;
  variantLabel: string;
  sku: string;
  quantity: number;
  regPrice: number;
  salePrice: number;
  lineTotal: number;
  invId: string;
  prevQty: number;
  newQty: number;
}

interface QuoteComputation {
  grossSubtotal: number;
  catalogDiscount: number;
  saleSubtotal: number;
  couponCode: string;
  couponDiscount: number;
  netAfterCoupon: number;
  serviceFee: number;
  serviceFeeCode: string;
  serviceChargeEnabled: boolean;
  serviceChargePercent: number;
  serviceChargeCap: number;
  serviceChargeNotice: string;
  hasSubscriptions: boolean;
  isSubscriptionOnly: boolean;
  shippingCharge: number;
  deliveryMethodCode: string;
  deliveryMethodName: string;
  deliveryOptionCode: string;
  deliveryOptionLabel: string;
  requiresAddress: boolean;
  roundOff: number;
  finalTotal: number;
  novoCredits: number;
  lineItems: QuoteLineItem[];
}

function computeAuthoritativeQuote(
  dbHandle: DatabaseSync,
  body: Record<string, unknown>,
  opts: { mutate: boolean; requireDeliveryMethod: boolean }
): QuoteComputation {
  const couponCode = cleanStr(body.couponCode, 40).toUpperCase();
  const deliveryMethodCode = cleanStr(body.deliveryMethodCode, 40).toLowerCase();
  const deliveryOptionCode = cleanStr(body.deliveryOptionCode, 40).toLowerCase();
  const rawItems: Array<{
    itemType?: string;
    planId?: string;
    productCode?: string;
    variantSku?: string;
    quantity: number;
    imageCount?: number;
    clipLengths?: number[];
  }> = Array.isArray(body.items) ? body.items : [];

  if (rawItems.length === 0) {
    throw new Error('At least one cart item is required.');
  }

  let grossPaise = 0;
  let salePaise = 0;
  let hasSubscriptions = false;
  let hasProducts = false;
  const lineItems: QuoteLineItem[] = [];

  for (const reqItem of rawItems) {
    const isSub = String(reqItem.itemType || '').toLowerCase() === 'subscription';
    if (isSub) {
      const rawQty = Number(reqItem.quantity ?? 1);
      if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty !== 1) {
        throw new Error('Subscription quantity must be 1 per line item.');
      }
      const planId = cleanStr(reqItem.planId, 80);
      if (!planId) {
        throw new Error('A valid subscription plan ID is required.');
      }
      const plan = dbHandle
        .prepare('SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1 LIMIT 1')
        .get(planId) as Record<string, unknown> | undefined;
      if (!plan) {
        throw new Error('Selected subscription plan is unavailable or inactive.');
      }
      const pricePaise = Number(plan.price_paise);
      const periodDays = Number(plan.period_days);
      if (!Number.isFinite(pricePaise) || pricePaise < 0) {
        throw new Error('Selected subscription plan has an invalid price.');
      }
      const placeholder = dbHandle
        .prepare("SELECT id, product_code, sku FROM products WHERE id = 'prod_sys_subscription' OR UPPER(product_code) = 'SYS-SUBSCRIPTION' LIMIT 1")
        .get() as { id: string; product_code: string; sku: string } | undefined;
      if (!placeholder) {
        throw new Error('System subscription placeholder product is missing.');
      }
      const priceRupees = fromPaise(pricePaise);
      grossPaise += pricePaise;
      salePaise += pricePaise;
      hasSubscriptions = true;
      lineItems.push({
        itemType: 'subscription',
        planId: String(plan.id),
        periodDays,
        pricePaise,
        productId: String(placeholder.id),
        variantId: null,
        productCode: `SUB-${String(plan.id).slice(-8).toUpperCase()}`,
        productName: String(plan.name),
        variantLabel: `Subscription (${periodDays} ${periodDays === 1 ? 'day' : 'days'})`,
        sku: String(placeholder.sku || 'SYS-SUBSCRIPTION'),
        quantity: 1,
        regPrice: priceRupees,
        salePrice: priceRupees,
        lineTotal: priceRupees,
        invId: '',
        prevQty: 0,
        newQty: 0,
      });
      continue;
    }

    hasProducts = true;
    const rawQty = Number(reqItem.quantity ?? 1);
    if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 99) {
      throw new Error('Item quantity must be an integer between 1 and 99.');
    }
    const qty = rawQty;
    const rawCode = cleanStr(reqItem.productCode, 40).toUpperCase();
    const pCode = stripCatalogCodePrefix(rawCode);
    const product = dbHandle
      .prepare("SELECT * FROM products WHERE (UPPER(product_code) = ? OR UPPER(sku) = ?) AND status = 'published' LIMIT 1")
      .get(pCode, rawCode) as Record<string, unknown> | undefined;
    if (!product) {
      throw new Error(`Product "${rawCode || pCode}" is unavailable or unpublished.`);
    }
    if (String(product.category_id || '').toLowerCase() === 'cat_service_fee') {
      throw new Error('Service fee is applied automatically and cannot be added as a standalone item.');
    }
    const canonicalCode = String(product.product_code || pCode).toUpperCase();

    const attrs = JSON.parse(String(product.attributes_json || '{}')) as {
      pricingRule?: string;
      priceNotSet?: boolean;
      discountNull?: boolean;
    };

    let variantId: string | null = null;
    let baseVariantLabel = '';
    let sku = String(product.sku);
    let baseCost = Number(product.regular_price);
    let baseSale = Number(product.sale_price);

    if (reqItem.variantSku) {
      const v = dbHandle
        .prepare('SELECT * FROM product_variants WHERE product_id = ? AND UPPER(sku) = ?')
        .get(String(product.id), String(reqItem.variantSku).toUpperCase()) as Record<string, unknown> | undefined;
      if (v) {
        variantId = String(v.id);
        baseVariantLabel = String(v.title);
        sku = String(v.sku);
        baseCost = Number(v.regular_price);
        baseSale = Number(v.sale_price);
      }
    }

    const catalogFallback = findRenewedCatalogProduct(canonicalCode);
    const pricingRule = getProductPricingRule(attrs.pricingRule || canonicalCode, baseCost, baseSale);
    const priceNotSet =
      attrs.pricingRule === 'price_not_set' ||
      Boolean(attrs.priceNotSet) ||
      Boolean(catalogFallback?.priceNotSet);

    if (priceNotSet) {
      throw new Error(`"${String(product.name)}" (${canonicalCode}) has Price on request and cannot be purchased online.`);
    }

    if (
      !Number.isFinite(baseCost) ||
      baseCost <= 0 ||
      (pricingRule !== 'photo_per_4' && (!Number.isFinite(baseSale) || baseSale <= 0))
    ) {
      throw new Error(`"${String(product.name)}" (${canonicalCode}) does not have a valid positive price configured and cannot be checked out.`);
    }

    const lineConfig: ProductLineConfig = {};
    if (pricingRule === 'photo_per_4') {
      if (reqItem.imageCount === undefined || reqItem.imageCount === null) {
        throw new Error(`Please provide a positive whole number of images for ${String(product.name)} (${pCode}).`);
      }
      const imageCount = Number(reqItem.imageCount);
      if (!Number.isFinite(imageCount) || !Number.isInteger(imageCount) || imageCount < 1 || imageCount > 10000) {
        throw new Error(`Image count for ${String(product.name)} (${pCode}) must be a positive whole number between 1 and 10,000.`);
      }
      lineConfig.imageCount = imageCount;
    } else if (pricingRule === 'video_over_300s') {
      if (!Array.isArray(reqItem.clipLengths) || reqItem.clipLengths.length === 0) {
        throw new Error(`Please provide at least one clip length in seconds for ${String(product.name)} (${pCode}).`);
      }
      const sanitizedClips: number[] = [];
      for (const rawLen of reqItem.clipLengths) {
        const sec = Number(rawLen);
        if (!Number.isFinite(sec) || sec <= 0 || sec > 86400) {
          throw new Error(`All clip lengths for ${String(product.name)} (${pCode}) must be positive numbers greater than 0 seconds.`);
        }
        sanitizedClips.push(round2(sec));
      }
      lineConfig.clipLengths = sanitizedClips;
    }

    const discPct = attrs.discountNull ? null : Number(product.discount_pct || 0);
    const pricing = calculateProductLinePricing(
      {
        code: canonicalCode,
        cost: baseCost,
        sale: baseSale,
        discountPct: discPct,
        pricingRule,
        priceNotSet: false,
      },
      lineConfig,
      qty
    );

    if (!Number.isFinite(pricing.unitSale) || pricing.unitSale <= 0 || !Number.isFinite(pricing.lineSale) || pricing.lineSale <= 0) {
      throw new Error(`Calculated price for "${String(product.name)}" (${canonicalCode}) is invalid and cannot be checked out.`);
    }

    const inv = variantId
      ? (dbHandle.prepare('SELECT * FROM inventory WHERE variant_id = ?').get(variantId) as Record<string, unknown> | undefined)
      : (dbHandle.prepare('SELECT * FROM inventory WHERE product_id = ? AND variant_id IS NULL').get(String(product.id)) as Record<string, unknown> | undefined);

    if (!inv) {
      throw new Error(`Inventory entry missing for ${sku}.`);
    }

    const prevQty = Number(inv.stock_quantity || 0);
    const allowBackorder = Number(inv.allow_backorder) === 1;
    if (prevQty < qty && !allowBackorder) {
      throw new Error(`Insufficient stock for "${String(product.name)}" (${sku}). Available: ${prevQty}.`);
    }

    const newQty = Math.max(0, prevQty - qty);
    if (opts.mutate) {
      dbHandle.prepare("UPDATE inventory SET stock_quantity = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?").run(
        newQty,
        String(inv.id)
      );
      if (variantId) {
        dbHandle.prepare('UPDATE product_variants SET stock_quantity = ? WHERE id = ?').run(newQty, variantId);
      }
    }

    grossPaise += toPaise(pricing.lineCost);
    salePaise += toPaise(pricing.lineSale);
    const variantLabel = [baseVariantLabel, pricing.configNote].filter(Boolean).join(' · ');

    lineItems.push({
      itemType: 'product',
      productId: String(product.id),
      variantId,
      productCode: String(product.product_code),
      productName: String(product.name),
      variantLabel,
      sku,
      quantity: qty,
      regPrice: pricing.unitCost,
      salePrice: pricing.unitSale,
      lineTotal: pricing.lineSale,
      invId: String(inv.id),
      prevQty,
      newQty,
    });
  }

  const isSubscriptionOnly = hasSubscriptions && !hasProducts;

  const saleSubtotal = fromPaise(salePaise);

  let appliedCouponCode = '';
  let couponDiscount = 0;
  if (couponCode) {
    const cpn = dbHandle.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').get(couponCode) as Record<string, unknown> | undefined;
    const todayStr = new Date().toISOString().slice(0, 10);
    if (!cpn) {
      throw new Error(`Coupon "${couponCode}" is invalid or inactive.`);
    }
    if (todayStr < String(cpn.start_date) || todayStr > String(cpn.end_date)) {
      throw new Error('This coupon is outside its valid promotional window.');
    }
    if (saleSubtotal < Number(cpn.min_order_amount || 0)) {
      throw new Error(`Minimum order of ₹${Number(cpn.min_order_amount || 0)} required for coupon ${couponCode}.`);
    }
    const usageLimit = Number(cpn.usage_limit || 0);
    if (usageLimit > 0 && Number(cpn.times_used || 0) >= usageLimit) {
      throw new Error(`Coupon "${couponCode}" has reached its maximum redemption limit.`);
    }
    if (opts.mutate) {
      const redeem = dbHandle
        .prepare('UPDATE coupons SET times_used = times_used + 1 WHERE id = ? AND (usage_limit = 0 OR times_used < usage_limit)')
        .run(String(cpn.id));
      if (redeem.changes === 0) {
        throw new Error(`Coupon "${couponCode}" has reached its maximum redemption limit.`);
      }
    }

    const val = Number(cpn.discount_value || 0);
    const maxD = Number(cpn.max_discount_amount || 0);
    if (cpn.discount_type === 'percentage' || cpn.discount_type === 'bogo') {
      couponDiscount = round2((saleSubtotal * val) / 100);
      if (maxD > 0) couponDiscount = Math.min(couponDiscount, maxD);
    } else if (cpn.discount_type === 'fixed') {
      couponDiscount = Math.min(saleSubtotal, val);
    } else if (cpn.discount_type === 'free_shipping') {
      couponDiscount = Math.min(val, 150);
    }
    couponDiscount = round2(couponDiscount);
    appliedCouponCode = String(cpn.code);
  }

  const couponDiscountPaise = Math.min(salePaise, toPaise(couponDiscount));
  const netAfterCouponPaise = Math.max(0, salePaise - couponDiscountPaise);

  // Dynamic percentage + cap Service Charge (replaces legacy flat ₹12 on storefront/subscription orders)
  const svcSettings = getServiceChargeSettings(dbHandle);
  const serviceFeePaise = calculateServiceChargePaise(netAfterCouponPaise, svcSettings);

  // Delivery Method & Option pricing (server-verified)
  const effectiveDeliveryMethodCode =
    deliveryMethodCode || (isSubscriptionOnly ? 'normal_sharing' : '');
  let shippingChargePaise = 0;
  let resolvedMethodCode = '';
  let resolvedMethodName = '';
  let resolvedOptionCode = '';
  let resolvedOptionLabel = '';
  let requiresAddress = false;

  if (effectiveDeliveryMethodCode) {
    const method = dbHandle
      .prepare('SELECT * FROM delivery_methods WHERE code = ?')
      .get(effectiveDeliveryMethodCode) as Record<string, unknown> | undefined;
    if (!method || Number(method.is_active) !== 1) {
      throw new Error(`Delivery method "${effectiveDeliveryMethodCode}" is currently unavailable.`);
    }
    resolvedMethodCode = String(method.code);
    resolvedMethodName = String(method.name);
    requiresAddress = Number(method.requires_address) === 1;

    const options = dbHandle
      .prepare('SELECT * FROM delivery_method_options WHERE method_code = ? AND is_active = 1 ORDER BY sort_order ASC')
      .all(resolvedMethodCode) as Array<Record<string, unknown>>;

    if (options.length > 0) {
      if (!deliveryOptionCode) {
        throw new Error(`Please choose a hosting duration option for ${resolvedMethodName}.`);
      }
      const selectedOpt = options.find((o) => String(o.option_code) === deliveryOptionCode);
      if (!selectedOpt) {
        throw new Error(`Selected option "${deliveryOptionCode}" is unavailable for ${resolvedMethodName}.`);
      }
      resolvedOptionCode = String(selectedOpt.option_code);
      resolvedOptionLabel = String(selectedOpt.label);
      const effectivePaise =
        selectedOpt.price_paise !== null && selectedOpt.price_paise !== undefined
          ? Number(selectedOpt.price_paise)
          : method.price_paise !== null && method.price_paise !== undefined
            ? Number(method.price_paise)
            : null;
      if (effectivePaise === null || !Number.isFinite(effectivePaise) || effectivePaise < 0) {
        throw new Error(`${resolvedMethodName} (${resolvedOptionLabel}) is currently unavailable because its price is not configured.`);
      }
      shippingChargePaise = effectivePaise;
    } else {
      const effectivePaise =
        method.price_paise !== null && method.price_paise !== undefined ? Number(method.price_paise) : null;
      if (effectivePaise === null || !Number.isFinite(effectivePaise) || effectivePaise < 0) {
        throw new Error(`${resolvedMethodName} is currently unavailable because its price is not configured.`);
      }
      shippingChargePaise = effectivePaise;
    }
  } else if (opts.requireDeliveryMethod) {
    throw new Error('Please choose a delivery method before placing your order.');
  }

  const unroundedPayablePaise = netAfterCouponPaise + serviceFeePaise + shippingChargePaise;
  const finalTotalPaise = halfUpRupeesFromPaise(unroundedPayablePaise);
  const roundOffPaise = finalTotalPaise - unroundedPayablePaise;

  const grossSubtotal = fromPaise(grossPaise);
  const catalogDiscount = fromPaise(Math.max(0, grossPaise - salePaise));
  const netAfterCoupon = fromPaise(netAfterCouponPaise);
  const serviceFee = fromPaise(serviceFeePaise);
  const shippingCharge = fromPaise(shippingChargePaise);
  const roundOff = fromPaise(roundOffPaise);
  const finalTotal = fromPaise(finalTotalPaise);
  const novoCredits = Math.floor(Math.floor(finalTotal) / 10);

  return {
    grossSubtotal,
    catalogDiscount,
    saleSubtotal,
    couponCode: appliedCouponCode,
    couponDiscount: fromPaise(couponDiscountPaise),
    netAfterCoupon,
    serviceFee,
    serviceFeeCode: 'SERVICE_CHARGE',
    serviceChargeEnabled: svcSettings.enabled,
    serviceChargePercent: svcSettings.percent,
    serviceChargeCap: svcSettings.capRupees,
    serviceChargeNotice: svcSettings.noticeText,
    hasSubscriptions,
    isSubscriptionOnly,
    shippingCharge,
    deliveryMethodCode: resolvedMethodCode,
    deliveryMethodName: resolvedMethodName,
    deliveryOptionCode: resolvedOptionCode,
    deliveryOptionLabel: resolvedOptionLabel,
    requiresAddress,
    roundOff,
    finalTotal,
    novoCredits,
    lineItems,
  };
}

router.get('/health', (_req, res) => {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) as products FROM products WHERE status = 'published'`).get() as { products: number };
  res.json({ ok: true, service: 'Novo Production Commerce Engine', publishedProducts: row.products });
});

/**
 * Public Delivery Methods & Options (price_paise = NULL -> Currently unavailable, 0 -> FREE).
 */
router.get('/delivery-methods', (_req, res) => {
  const db = getDb();
  const methods = db
    .prepare('SELECT * FROM delivery_methods ORDER BY sort_order ASC')
    .all() as Array<Record<string, unknown>>;
  const options = db
    .prepare('SELECT * FROM delivery_method_options ORDER BY sort_order ASC')
    .all() as Array<Record<string, unknown>>;

  res.json({
    methods: methods.map((m) => {
      const mPricePaise =
        m.price_paise !== null && m.price_paise !== undefined ? Number(m.price_paise) : null;
      const methodOptions = options
        .filter((o) => String(o.method_code) === String(m.code))
        .map((o) => {
          const effPaise =
            o.price_paise !== null && o.price_paise !== undefined
              ? Number(o.price_paise)
              : mPricePaise;
          return {
            id: String(o.id),
            optionCode: String(o.option_code),
            label: String(o.label),
            pricePaise: effPaise,
            priceRupees: effPaise !== null ? fromPaise(effPaise) : null,
            isActive: Number(o.is_active) === 1,
            available: Number(m.is_active) === 1 && Number(o.is_active) === 1 && effPaise !== null,
          };
        });

      const available =
        Number(m.is_active) === 1 &&
        (methodOptions.length > 0
          ? methodOptions.some((o) => o.available)
          : mPricePaise !== null);

      return {
        id: String(m.id),
        code: String(m.code),
        name: String(m.name),
        description: String(m.description || ''),
        conditionsText: String(m.conditions_text || ''),
        badgeText: String(m.badge_text || ''),
        pricePaise: mPricePaise,
        priceRupees: mPricePaise !== null ? fromPaise(mPricePaise) : null,
        isActive: Number(m.is_active) === 1,
        requiresAddress: Number(m.requires_address) === 1,
        available,
        options: methodOptions,
      };
    }),
  });
});

/**
 * Public Privacy Notice & Order Terms.
 */
router.get('/notice', (_req, res) => {
  res.json(getNoticeConfig());
});

/**
 * Public active Subscription Plans (starts empty until admin creates plans).
 */
router.get('/subscription-plans', (_req, res) => {
  const rows = getDb()
    .prepare('SELECT id, name, description, price_paise, period_days FROM subscription_plans WHERE is_active = 1 ORDER BY created_at ASC, name ASC')
    .all() as Array<Record<string, unknown>>;

  res.json({
    plans: rows.map((p) => ({
      id: String(p.id),
      name: String(p.name),
      description: String(p.description || ''),
      pricePaise: Number(p.price_paise),
      priceRupees: fromPaise(Number(p.price_paise)),
      periodDays: Number(p.period_days),
    })),
  });
});

/**
 * Live Server Quote Calculation (read-only: never mutates inventory or coupons).
 */
router.post('/checkout/quote', (req, res) => {
  try {
    const q = computeAuthoritativeQuote(getDb(), (req.body || {}) as Record<string, unknown>, {
      mutate: false,
      requireDeliveryMethod: false,
    });
    res.json({
      grossSubtotal: q.grossSubtotal,
      catalogDiscount: q.catalogDiscount,
      saleSubtotal: q.saleSubtotal,
      couponCode: q.couponCode,
      couponDiscount: q.couponDiscount,
      netAfterCoupon: q.netAfterCoupon,
      transactionAmount: q.netAfterCoupon,
      serviceFee: q.serviceFee,
      serviceFeeCode: q.serviceFeeCode,
      serviceChargeEnabled: q.serviceChargeEnabled,
      serviceChargePercent: q.serviceChargePercent,
      serviceChargeCap: q.serviceChargeCap,
      serviceChargeNotice: q.serviceChargeNotice,
      hasSubscriptions: q.hasSubscriptions,
      isSubscriptionOnly: q.isSubscriptionOnly,
      shippingCharge: q.shippingCharge,
      deliveryMethodCode: q.deliveryMethodCode,
      deliveryMethodName: q.deliveryMethodName,
      deliveryOptionCode: q.deliveryOptionCode,
      deliveryOptionLabel: q.deliveryOptionLabel,
      requiresAddress: q.requiresAddress,
      roundOff: q.roundOff,
      finalTotal: q.finalTotal,
      novoCredits: q.novoCredits,
      items: q.lineItems.map((li) => ({
        itemType: li.itemType,
        planId: li.planId,
        periodDays: li.periodDays,
        productCode: li.productCode,
        productName: li.productName,
        variantLabel: li.variantLabel,
        quantity: li.quantity,
        regPrice: li.regPrice,
        salePrice: li.salePrice,
        lineTotal: li.lineTotal,
      })),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to compute quote.' });
  }
});

/**
 * Public Categories: returns active categories that contain published storefront items.
 */
router.get('/categories', (_req, res) => {
  const db = getDb();
  const categories = db
    .prepare(`
      SELECT c.id, c.name, c.slug, c.description, c.display_order,
             (SELECT COUNT(*) FROM products pr WHERE pr.category_id = c.id AND pr.status = 'published') as product_count
      FROM categories c
      WHERE c.is_active = 1
        AND (SELECT COUNT(*) FROM products pr WHERE pr.category_id = c.id AND pr.status = 'published') > 0
      ORDER BY c.display_order ASC, c.name ASC
    `)
    .all();
  res.json({ categories });
});

/**
 * Public Catalog: Only returns 'published' products + attributes/pricing metadata + variants.
 */
router.get('/products', (_req, res) => {
  const db = getDb();
  const products = db
    .prepare(`
      SELECT p.id, p.product_code, p.sku, p.name, p.slug, p.short_description, p.detailed_description,
             p.regular_price, p.sale_price, p.discount_pct, p.category_id, c.slug as category_slug,
             c.name as category_name, p.brand, p.tags_json, p.attributes_json, p.is_service,
             COALESCE((SELECT stock_quantity FROM inventory WHERE product_id = p.id AND variant_id IS NULL LIMIT 1), 0) as stock_quantity,
             COALESCE((SELECT allow_backorder FROM inventory WHERE product_id = p.id AND variant_id IS NULL LIMIT 1), 1) as allow_backorder
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.status = 'published'
      ORDER BY COALESCE(json_extract(p.attributes_json, '$.sortOrder'), 999999) ASC, p.created_at ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const variants = db.prepare('SELECT * FROM product_variants WHERE is_active = 1').all() as Array<Record<string, unknown>>;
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

  res.json({
    products: products.map((p) => {
      const attrs = JSON.parse(String(p.attributes_json || '{}')) as {
        pricingRule?: string;
        priceNotSet?: boolean;
        specialRule?: string | null;
        cardLine?: string;
        about?: string;
        whatYouGet?: string[];
        discountNull?: boolean;
        sortOrder?: number;
      };
      const catalogFallback = findRenewedCatalogProduct(String(p.product_code || p.sku || ''));
      const pricingRule = getProductPricingRule(
        attrs.pricingRule || String(p.product_code || p.sku || ''),
        Number(p.regular_price || 0),
        Number(p.sale_price || 0)
      );
      const priceNotSet =
        Boolean(attrs.priceNotSet) ||
        attrs.pricingRule === 'price_not_set' ||
        Boolean(catalogFallback?.priceNotSet);
      const cardLine = String(attrs.cardLine || catalogFallback?.cardLine || p.short_description || '');
      const about = String(attrs.about || catalogFallback?.bio || p.detailed_description || '');
      const whatYouGet =
        Array.isArray(attrs.whatYouGet) && attrs.whatYouGet.length > 0
          ? attrs.whatYouGet
          : catalogFallback?.whatYouGet || [];
      return {
        ...p,
        tags: JSON.parse(String(p.tags_json || '[]')),
        attributes: attrs,
        pricingRule,
        priceNotSet,
        cardLine,
        about,
        whatYouGet,
        specialRule: attrs.specialRule ?? catalogFallback?.specialRule ?? '',
        discountNull: Boolean(attrs.discountNull),
        sortOrder: Number(attrs.sortOrder || 999999),
        variants: variants.filter((v) => String(v.product_id) === String(p.id)),
      };
    }),
    serviceFeeProduct,
  });
});

router.get('/banners', (_req, res) => {
  const campaigns = getDb()
    .prepare("SELECT id, name, headline, discount_code FROM campaigns WHERE campaign_type = 'banner' AND status = 'active' LIMIT 3")
    .all();
  res.json({ banners: campaigns });
});

router.post('/session-ping', (req, res) => {
  const sessionKey = cleanStr(req.body?.sessionKey, 80) || generateId('pub');
  const db = getDb();
  const existing = db.prepare('SELECT id FROM site_sessions WHERE session_key = ?').get(sessionKey) as { id: string } | undefined;
  if (existing) {
    db.prepare("UPDATE site_sessions SET page_views = page_views + 1, last_active_at = datetime('now') WHERE id = ?").run(existing.id);
  } else {
    db.prepare('INSERT INTO site_sessions (id, session_key, page_views, converted) VALUES (?, ?, 1, 0)').run(generateId('ses'), sessionKey);
  }
  res.json({ sessionKey });
});

/**
 * Validate Storefront Coupon Code against active promotions & subtotal.
 */
router.post('/coupons/validate', (req, res) => {
  const code = cleanStr(req.body?.code, 40).toUpperCase();
  const subtotal = Math.max(0, Number(req.body?.subtotal || 0));
  if (!code) {
    res.status(400).json({ error: 'Enter a coupon code.' });
    return;
  }

  const db = getDb();
  const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').get(code) as Record<string, unknown> | undefined;
  if (!coupon) {
    res.status(404).json({ error: `Coupon "${code}" is invalid or expired.` });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  if (today < String(coupon.start_date) || today > String(coupon.end_date)) {
    res.status(400).json({ error: 'This coupon is outside its valid promotional window.' });
    return;
  }

  const usageLimit = Number(coupon.usage_limit || 0);
  if (usageLimit > 0 && Number(coupon.times_used || 0) >= usageLimit) {
    res.status(400).json({ error: 'This coupon has reached its maximum redemptions.' });
    return;
  }

  const minAmt = Number(coupon.min_order_amount || 0);
  if (subtotal < minAmt) {
    res.status(400).json({ error: `Minimum order of ₹${minAmt} required for coupon ${code}.` });
    return;
  }

  let discount = 0;
  const val = Number(coupon.discount_value || 0);
  const maxDisc = Number(coupon.max_discount_amount || 0);
  if (coupon.discount_type === 'percentage') {
    discount = round2((subtotal * val) / 100);
    if (maxDisc > 0) discount = Math.min(discount, maxDisc);
  } else if (coupon.discount_type === 'fixed') {
    discount = Math.min(subtotal, val);
  } else if (coupon.discount_type === 'bogo') {
    discount = round2((subtotal * val) / 100);
    if (maxDisc > 0) discount = Math.min(discount, maxDisc);
  } else if (coupon.discount_type === 'free_shipping') {
    discount = Math.min(val, 150);
  }

  res.json({
    valid: true,
    code: coupon.code,
    discountType: coupon.discount_type,
    discountAmount: round2(discount),
  });
});

/**
 * Storefront Order Checkout (Atomic SQL Transaction):
 * - Idempotent via clientRequestId
 * - Verifies Name + Email required, Phone optional with validation, Consent mandatory
 * - Verifies Delivery method & sub-option pricing server-side; enforces Address for Pendrive
 * - Creates pending order (no fake gateway refs), pending payment, issued invoice, shipment & consent record
 */
router.post('/checkout', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const customerName = cleanStr(body.customerName, 120);
  const customerEmail = cleanStr(body.customerEmail, 160).toLowerCase();
  const customerPhone = cleanStr(body.customerPhone, 40);
  const paymentMethod = ['UPI', 'Razorpay', 'Stripe', 'PayPal', 'BankTransfer', 'Cash', 'Other'].includes(String(body.paymentMethod))
    ? String(body.paymentMethod)
    : 'UPI';
  const notes = cleanStr(body.notes, 500);
  const clientRequestId = cleanStr(body.clientRequestId, 80);
  const address = body.shippingAddress && typeof body.shippingAddress === 'object' ? (body.shippingAddress as Record<string, unknown>) : {};
  const consentRaw = body.consent && typeof body.consent === 'object' ? (body.consent as Record<string, unknown>) : {};

  if (!customerName || !customerEmail || !EMAIL_RE.test(customerEmail)) {
    res.status(400).json({ error: 'Please provide your full name and a valid email address.' });
    return;
  }
  if (!isValidOptionalPhone(customerPhone)) {
    res.status(400).json({ error: 'Please enter a valid phone number (7–15 digits) or leave phone blank.' });
    return;
  }
  if (consentRaw.accepted !== true) {
    res.status(400).json({ error: 'Please accept the Privacy Notice and Order Terms before placing your order.' });
    return;
  }

  const noticeCfg = getNoticeConfig();
  const noticeVersion = cleanStr(consentRaw.noticeVersion, 20) || noticeCfg.version;
  const marketingOptIn = Boolean(consentRaw.marketingOptIn);
  const signedInCustomer = getOptionalSignedInCustomer(req);
  const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
  const requestsSubscription = rawItems.some((it) => String(it?.itemType || '').toLowerCase() === 'subscription');
  if (requestsSubscription && !signedInCustomer) {
    res.status(401).json({ error: 'Please sign in to your customer account to purchase a subscription.' });
    return;
  }

  const rawIp = String(req.ip || req.socket.remoteAddress || '');
  const ipHash = rawIp ? crypto.createHash('sha256').update(rawIp).digest('hex') : '';
  const userAgent = cleanStr(req.headers['user-agent'], 200);

  try {
    const result = runTransaction((tx) => {
      // Idempotency replay check
      if (clientRequestId) {
        const existingOrd = tx
          .prepare(`
            SELECT o.*, inv.invoice_number, inv.customer_ref_code as inv_customer_ref_code,
                   inv.service_charge_notice as inv_service_charge_notice,
                   c.intl_customer_code
            FROM orders o
            LEFT JOIN invoices inv ON inv.order_id = o.id
            LEFT JOIN customers c ON c.id = o.customer_id
            WHERE o.client_request_id = ?
            LIMIT 1
          `)
          .get(clientRequestId) as Record<string, unknown> | undefined;

        if (existingOrd) {
          const existingItems = tx
            .prepare('SELECT * FROM order_items WHERE order_id = ?')
            .all(String(existingOrd.id)) as Array<Record<string, unknown>>;
          const existingSubs = tx
            .prepare('SELECT subscription_code, token_number, plan_name, period_days, status FROM subscriptions WHERE order_id = ? ORDER BY created_at ASC')
            .all(String(existingOrd.id)) as Array<Record<string, unknown>>;
          const pendingMsgRow = tx
            .prepare("SELECT setting_value FROM system_settings WHERE setting_key = 'payment_pending_message'")
            .get() as { setting_value: string } | undefined;

          const replayCustCode = existingOrd.intl_customer_code ? String(existingOrd.intl_customer_code) : null;
          const replayNet = round2(Number(existingOrd.gross_subtotal || 0) - Number(existingOrd.discount_amount || 0));

          return {
            isReplay: true,
            payload: {
              idempotentReplay: true,
              orderId: String(existingOrd.id),
              orderNumber: String(existingOrd.order_number),
              invoiceNumber: String(existingOrd.invoice_number || ''),
              customerCode: replayCustCode,
              customerDigits: extractCustomerDigits(replayCustCode),
              paymentStatus: String(existingOrd.payment_status),
              paymentPendingMessage:
                pendingMsgRow?.setting_value ||
                'Your order is placed. Payment is pending. We will contact you with payment details.',
              deliveryMethodCode: String(existingOrd.delivery_method_code || ''),
              deliveryMethodName: String(existingOrd.delivery_method_name || ''),
              deliveryOptionCode: String(existingOrd.delivery_option_code || ''),
              deliveryOptionLabel: String(existingOrd.delivery_option_label || ''),
              shippingCharge: Number(existingOrd.shipping_charge || 0),
              grossSubtotal: Number(existingOrd.gross_subtotal || 0),
              catalogDiscount: 0,
              saleSubtotal: Number(existingOrd.gross_subtotal || 0),
              couponDiscount: Number(existingOrd.discount_amount || 0),
              netAfterCoupon: Math.max(0, replayNet),
              transactionAmount: Math.max(0, replayNet),
              serviceFee: Number(existingOrd.service_fee || 0),
              serviceFeeCode: 'SERVICE_CHARGE',
              serviceChargeNotice: String(existingOrd.service_charge_notice || existingOrd.inv_service_charge_notice || ''),
              serviceChargePercent: Number(existingOrd.service_charge_percent ?? 20),
              serviceChargeCap: Number(existingOrd.service_charge_cap ?? 60),
              serviceChargeEnabled: Number(existingOrd.service_fee || 0) > 0 || Number(existingOrd.service_charge_percent ?? 0) > 0,
              roundOff: Number(existingOrd.round_off || 0),
              finalTotal: Number(existingOrd.final_total || 0),
              novoCredits: Math.floor(Math.floor(Number(existingOrd.final_total || 0)) / 10),
              subscriptions: existingSubs.map((s) => ({
                subscriptionCode: String(s.subscription_code),
                tokenNumber: String(s.token_number),
                planName: String(s.plan_name),
                periodDays: Number(s.period_days),
                status: String(s.status),
              })),
              items: existingItems.map((li) => ({
                itemType: String(li.item_type || 'product'),
                productCode: String(li.product_code),
                productName: String(li.product_name),
                variantLabel: String(li.variant_label || ''),
                quantity: Number(li.quantity),
                regPrice: Number(li.unit_regular_price),
                salePrice: Number(li.unit_sale_price),
                lineTotal: Number(li.line_total),
              })),
            },
          };
        }
      }

      // Compute & mutate inventory + coupon
      const quote = computeAuthoritativeQuote(tx, body, {
        mutate: true,
        requireDeliveryMethod: true,
      });

      // Validate address if physical delivery (Pendrive)
      const addrLine1 = cleanStr(address.line1, 180);
      const addrLine2 = cleanStr(address.line2, 180);
      const addrCity = cleanStr(address.city, 80);
      const addrState = cleanStr(address.state, 80);
      const addrPostal = cleanStr(address.postalCode, 20);
      const addrCountry = cleanStr(address.country, 60) || 'India';

      if (quote.requiresAddress) {
        if (addrLine1.length < 3 || addrCity.length < 2 || addrState.length < 2 || !POSTAL_RE.test(addrPostal)) {
          throw new Error('Street address, city, state, and a valid PIN/postal code are required for Pendrive delivery.');
        }
      }

      // Customer record: strictly scope signed-in orders to the authenticated customer account.
      // Guests NEVER receive an INT-PA-... customer code (intl_customer_code stays NULL).
      let custId: string;
      let customerIntlCode: string | null = null;

      if (signedInCustomer) {
        const linkedCust = tx
          .prepare('SELECT * FROM customers WHERE user_id = ? LIMIT 1')
          .get(signedInCustomer.userId) as Record<string, unknown> | undefined;
        if (linkedCust) {
          if (linkedCust.status === 'blocked') {
            throw new Error('This customer account has been suspended from placing orders.');
          }
          custId = String(linkedCust.id);
          if (linkedCust.intl_customer_code) {
            customerIntlCode = String(linkedCust.intl_customer_code);
          } else {
            const cSeq = nextSequentialCounter(tx, 'customer_code');
            const newIntl = `INT-PA-${String(cSeq).padStart(9, '0')}`;
            tx.prepare("UPDATE customers SET intl_customer_code = ?, updated_at = datetime('now') WHERE id = ?").run(newIntl, custId);
            customerIntlCode = newIntl;
          }
        } else {
          const emailCust = tx
            .prepare('SELECT * FROM customers WHERE LOWER(email) = ? LIMIT 1')
            .get(signedInCustomer.email) as Record<string, unknown> | undefined;
          if (emailCust && !emailCust.user_id) {
            if (emailCust.status === 'blocked') {
              throw new Error('This customer account has been suspended from placing orders.');
            }
            custId = String(emailCust.id);
            customerIntlCode = emailCust.intl_customer_code ? String(emailCust.intl_customer_code) : null;
            if (!customerIntlCode) {
              const cSeq = nextSequentialCounter(tx, 'customer_code');
              customerIntlCode = `INT-PA-${String(cSeq).padStart(9, '0')}`;
            }
            tx.prepare("UPDATE customers SET user_id = ?, intl_customer_code = ?, updated_at = datetime('now') WHERE id = ?").run(
              signedInCustomer.userId,
              customerIntlCode,
              custId
            );
          } else {
            custId = generateId('cust');
            const cSeq = nextSequentialCounter(tx, 'customer_code');
            customerIntlCode = `INT-PA-${String(cSeq).padStart(9, '0')}`;
            tx.prepare(`
              INSERT INTO customers (id, user_id, customer_code, intl_customer_code, full_name, email, phone, segment, status, total_orders, total_spent, ltv)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'new', 'active', 0, 0, 0)
            `).run(
              custId,
              signedInCustomer.userId,
              customerIntlCode,
              customerIntlCode,
              signedInCustomer.fullName || customerName,
              signedInCustomer.email,
              customerPhone
            );
          }
        }
      } else {
        const cust = tx.prepare('SELECT * FROM customers WHERE LOWER(email) = ?').get(customerEmail) as Record<string, unknown> | undefined;
        if (!cust) {
          custId = generateId('cust');
          const cCode = `CUST-${Date.now().toString().slice(-5)}-${generateId('').slice(-4).toUpperCase()}`;
          tx.prepare(`
            INSERT INTO customers (id, user_id, customer_code, intl_customer_code, full_name, email, phone, segment, status, total_orders, total_spent, ltv)
            VALUES (?, NULL, ?, NULL, ?, ?, ?, 'new', 'active', 0, 0, 0)
          `).run(custId, cCode, customerName, customerEmail, customerPhone);
          customerIntlCode = null;
        } else {
          custId = String(cust.id);
          if (cust.status === 'blocked') {
            throw new Error('This customer account has been suspended from placing orders.');
          }
          // Only attach INT-PA code if this row already belonged to a registered customer account
          customerIntlCode = cust.user_id && cust.intl_customer_code ? String(cust.intl_customer_code) : null;
          if (customerPhone && !cust.phone) {
            tx.prepare("UPDATE customers SET phone = ?, updated_at = datetime('now') WHERE id = ?").run(
              customerPhone,
              custId
            );
          }
        }
      }

      const pendingMsgRow = tx
        .prepare("SELECT setting_value FROM system_settings WHERE setting_key = 'payment_pending_message'")
        .get() as { setting_value: string } | undefined;
      const paymentPendingMessage =
        pendingMsgRow?.setting_value ||
        'Your order is placed. Payment is pending. We will contact you with payment details.';

      const orderId = generateId('ord');
      const customerDigits = extractCustomerDigits(customerIntlCode);
      const customerRefCode = customerIntlCode || customerDigits;

      // New storefront / subscription invoice & order numbering:
      // NV-ORD-<6-digit seq>-PA-<9-digit customer number> (guests use 000000000)
      let invoiceSeq = nextSequentialCounter(tx, 'invoice_seq');
      let invoiceNumber = formatStoreInvoiceNumber(invoiceSeq, customerIntlCode);
      while (
        tx.prepare('SELECT 1 FROM orders WHERE order_number = ?').get(invoiceNumber) ||
        tx.prepare('SELECT 1 FROM invoices WHERE invoice_number = ?').get(invoiceNumber)
      ) {
        invoiceSeq = nextSequentialCounter(tx, 'invoice_seq');
        invoiceNumber = formatStoreInvoiceNumber(invoiceSeq, customerIntlCode);
      }
      const orderNumber = invoiceNumber;

      const addrJson = JSON.stringify({
        fullName: customerName,
        phone: customerPhone,
        line1: addrLine1 || (quote.deliveryMethodName ? `${quote.deliveryMethodName} Delivery` : 'Digital Delivery Vault'),
        line2: addrLine2,
        city: addrCity || 'Remote',
        state: addrState || 'India',
        postalCode: addrPostal,
        country: addrCountry,
      });

      const baseDiscount = round2(quote.catalogDiscount + quote.couponDiscount);
      const taxAmount = 0;
      const orderType = quote.hasSubscriptions ? 'subscription' : 'store';

      tx.prepare(`
        INSERT INTO orders (
          id, order_number, customer_id, status, payment_status, payment_method, payment_gateway_ref,
          gross_subtotal, discount_amount, coupon_code, tax_amount, shipping_charge, service_fee,
          round_off, final_total, shipping_address_json, billing_address_json, notes,
          delivery_method_code, delivery_option_code, delivery_method_name, delivery_option_label,
          client_request_id, customer_ref_code, service_charge_notice, service_charge_percent,
          service_charge_cap, order_type
        ) VALUES (?, ?, ?, 'pending', 'pending', ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        orderNumber,
        custId,
        paymentMethod,
        quote.grossSubtotal,
        baseDiscount,
        quote.couponCode,
        taxAmount,
        quote.shippingCharge,
        quote.serviceFee,
        quote.roundOff,
        quote.finalTotal,
        addrJson,
        addrJson,
        notes || (quote.hasSubscriptions ? 'Subscription order placed from Customer Portal' : 'Order placed from Storefront'),
        quote.deliveryMethodCode,
        quote.deliveryOptionCode,
        quote.deliveryMethodName,
        quote.deliveryOptionLabel,
        clientRequestId,
        customerRefCode,
        quote.serviceChargeNotice,
        quote.serviceChargePercent,
        quote.serviceChargeCap,
        orderType
      );

      const invoiceId = generateId('invc');
      tx.prepare(`
        INSERT INTO invoices (
          id, invoice_number, order_id, customer_id, subtotal, tax_amount, discount_amount,
          service_fee, shipping_charge, total_amount, status, delivery_method_name, delivery_option_label,
          customer_ref_code, service_charge_notice, subscription_code, token_number
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'issued', ?, ?, ?, ?, '', '')
      `).run(
        invoiceId,
        invoiceNumber,
        orderId,
        custId,
        quote.netAfterCoupon,
        taxAmount,
        baseDiscount,
        quote.serviceFee,
        quote.shippingCharge,
        quote.finalTotal,
        quote.deliveryMethodName,
        quote.deliveryOptionLabel,
        customerRefCode,
        quote.serviceChargeNotice
      );

      const insItem = tx.prepare(`
        INSERT INTO order_items (
          id, order_id, product_id, variant_id, product_code, product_name, variant_label, sku,
          quantity, unit_regular_price, unit_sale_price, line_total, shipped_qty, item_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      `);
      const insInvTx = tx.prepare(`
        INSERT INTO inventory_transactions (
          id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes
        ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'order_deduction', ?, ?)
      `);
      const insSub = tx.prepare(`
        INSERT INTO subscriptions (
          id, subscription_code, token_number, customer_id, customer_code, plan_id, plan_name,
          period_days, price_paise, order_id, invoice_id, status, purchased_at, starts_at, ends_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL)
      `);

      const createdSubscriptions: Array<{
        subscriptionCode: string;
        tokenNumber: string;
        planName: string;
        periodDays: number;
        status: string;
      }> = [];
      const purchasedAtIso = new Date().toISOString();

      for (const li of quote.lineItems) {
        insItem.run(
          generateId('oi'),
          orderId,
          li.productId,
          li.variantId,
          li.productCode,
          li.productName,
          li.variantLabel,
          li.sku,
          li.quantity,
          li.regPrice,
          li.salePrice,
          li.lineTotal,
          li.itemType
        );
        if (li.itemType === 'product' && li.invId) {
          insInvTx.run(
            generateId('itx'),
            li.invId,
            li.productId,
            li.variantId,
            -li.quantity,
            li.prevQty,
            li.newQty,
            orderNumber,
            `Deducted for storefront order ${orderNumber}`
          );
        } else if (li.itemType === 'subscription' && li.planId) {
          let subSeq = nextSequentialCounter(tx, 'subscription_code');
          let subscriptionCode = formatSubscriptionCode(subSeq);
          while (tx.prepare('SELECT 1 FROM subscriptions WHERE subscription_code = ?').get(subscriptionCode)) {
            subSeq = nextSequentialCounter(tx, 'subscription_code');
            subscriptionCode = formatSubscriptionCode(subSeq);
          }

          let tokSeq = nextSequentialCounter(tx, 'token_number');
          let tokenNumber = formatTokenNumber(tokSeq);
          while (tx.prepare('SELECT 1 FROM subscriptions WHERE token_number = ?').get(tokenNumber)) {
            tokSeq = nextSequentialCounter(tx, 'token_number');
            tokenNumber = formatTokenNumber(tokSeq);
          }

          insSub.run(
            generateId('sub'),
            subscriptionCode,
            tokenNumber,
            custId,
            customerIntlCode || '',
            li.planId,
            li.productName,
            li.periodDays || 30,
            li.pricePaise ?? toPaise(li.lineTotal),
            orderId,
            invoiceId,
            purchasedAtIso
          );

          createdSubscriptions.push({
            subscriptionCode,
            tokenNumber,
            planName: li.productName,
            periodDays: li.periodDays || 30,
            status: 'pending',
          });
        }
      }

      const firstSub = createdSubscriptions[0] || null;
      if (firstSub) {
        tx.prepare('UPDATE invoices SET subscription_code = ?, token_number = ? WHERE id = ?').run(
          firstSub.subscriptionCode,
          firstSub.tokenNumber,
          invoiceId
        );
      }

      const deliverySummary = quote.deliveryOptionLabel
        ? `${quote.deliveryMethodName} (${quote.deliveryOptionLabel})`
        : quote.deliveryMethodName;

      tx.prepare(`
        INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
        VALUES (?, ?, '', 'pending', NULL, ?)
      `).run(
        generateId('oh'),
        orderId,
        `Order placed by ${customerName} · Delivery: ${deliverySummary} · Preferred method: ${paymentMethod} — Payment pending${
          firstSub ? ` · Subscription ${firstSub.subscriptionCode} / Token ${firstSub.tokenNumber}` : ''
        }`
      );

      tx.prepare(`
        INSERT INTO payments (id, order_id, transaction_ref, gateway, amount, currency, status, webhook_verified, gateway_payload_summary)
        VALUES (?, ?, ?, ?, ?, 'INR', 'pending', 0, 'Awaiting payment')
      `).run(generateId('pay'), orderId, `PENDING-${orderNumber}`, paymentMethod, quote.finalTotal);

      const trkSuffix = generateId('').slice(-4).toUpperCase();
      tx.prepare(`
        INSERT INTO shipments (id, order_id, carrier, tracking_number, shipping_cost, weight_kg, status, estimated_delivery)
        VALUES (?, ?, ?, ?, ?, 0.5, 'label_created', ?)
      `).run(
        generateId('ship'),
        orderId,
        deliverySummary || 'Novo Cloud Vault',
        `NVTRK-${String(invoiceSeq).padStart(6, '0')}${trkSuffix}`,
        quote.shippingCharge,
        new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
      );

      tx.prepare(`
        INSERT INTO customer_consents (
          id, order_id, customer_id, notice_version, accepted_terms, marketing_opt_in, ip_hash, user_agent
        ) VALUES (?, ?, ?, ?, 1, ?, ?, ?)
      `).run(
        generateId('cons'),
        orderId,
        custId,
        noticeVersion,
        marketingOptIn ? 1 : 0,
        ipHash,
        userAgent
      );

      if (body.sessionKey) {
        tx.prepare('UPDATE site_sessions SET converted = 1 WHERE session_key = ?').run(cleanStr(body.sessionKey, 80));
      }

      return {
        isReplay: false,
        payload: {
          orderId,
          orderNumber,
          invoiceNumber,
          customerCode: customerIntlCode,
          customerDigits,
          paymentStatus: 'pending',
          paymentPendingMessage,
          deliveryMethodCode: quote.deliveryMethodCode,
          deliveryMethodName: quote.deliveryMethodName,
          deliveryOptionCode: quote.deliveryOptionCode,
          deliveryOptionLabel: quote.deliveryOptionLabel,
          shippingCharge: quote.shippingCharge,
          grossSubtotal: quote.grossSubtotal,
          catalogDiscount: quote.catalogDiscount,
          saleSubtotal: quote.saleSubtotal,
          couponDiscount: quote.couponDiscount,
          netAfterCoupon: quote.netAfterCoupon,
          transactionAmount: quote.netAfterCoupon,
          serviceFee: quote.serviceFee,
          serviceFeeCode: quote.serviceFeeCode,
          serviceChargeNotice: quote.serviceChargeNotice,
          serviceChargeEnabled: quote.serviceChargeEnabled,
          serviceChargePercent: quote.serviceChargePercent,
          serviceChargeCap: quote.serviceChargeCap,
          roundOff: quote.roundOff,
          finalTotal: quote.finalTotal,
          novoCredits: quote.novoCredits,
          subscriptions: createdSubscriptions,
          items: quote.lineItems.map((li) => ({
            itemType: li.itemType,
            planId: li.planId,
            periodDays: li.periodDays,
            productCode: li.productCode,
            productName: li.productName,
            variantLabel: li.variantLabel,
            quantity: li.quantity,
            regPrice: li.regPrice,
            salePrice: li.salePrice,
            lineTotal: li.lineTotal,
          })),
        },
      };
    });

    res.status(result.isReplay ? 200 : 201).json(result.payload);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Checkout failed.' });
  }
});

export default router;
