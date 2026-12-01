import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import { cleanStr, generateId } from '../utils/crypto.ts';
import {
  calculateProductLinePricing,
  findRenewedCatalogProduct,
  fromPaise,
  getProductPricingRule,
  halfUpRupeesFromPaise,
  resolveMandatoryServiceFeeProduct,
  round2,
  stripCatalogCodePrefix,
  toPaise,
} from '../../src/data/productsData.ts';
import type { ProductLineConfig } from '../../src/types/product.ts';

const router = express.Router();

router.get('/health', (_req, res) => {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) as products FROM products WHERE status = 'published'`).get() as { products: number };
  res.json({ ok: true, service: 'Novo Production Commerce Engine', publishedProducts: row.products });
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
 * - Creates/links customer profile
 * - Validates & computes dynamic Photo/Video pricing strictly server-side (ignores browser prices)
 * - Blocks "Price on request" and unpublished/archived items
 * - Validates & atomically deducts inventory (respecting allow_backorder)
 * - Applies coupon redemption if provided
 * - Creates order, order_items, order_history, payment, invoice, shipment
 */
router.post('/checkout', (req, res) => {
  const body = req.body || {};
  const customerName = cleanStr(body.customerName, 120);
  const customerEmail = cleanStr(body.customerEmail, 160).toLowerCase();
  const customerPhone = cleanStr(body.customerPhone, 40);
  const paymentMethod = ['UPI', 'Razorpay', 'Stripe', 'PayPal', 'BankTransfer'].includes(String(body.paymentMethod))
    ? String(body.paymentMethod)
    : 'UPI';
  const couponCode = cleanStr(body.couponCode, 40).toUpperCase();
  const notes = cleanStr(body.notes, 500);
  const rawItems: Array<{
    productCode: string;
    variantSku?: string;
    quantity: number;
    imageCount?: number;
    clipLengths?: number[];
  }> = Array.isArray(body.items) ? body.items : [];
  const address = body.shippingAddress && typeof body.shippingAddress === 'object' ? body.shippingAddress : {};

  if (!customerName || !customerEmail || rawItems.length === 0) {
    res.status(400).json({ error: 'Customer name, email, and at least one cart item are required.' });
    return;
  }

  try {
    const result = runTransaction((tx) => {
      // 1. Upsert Customer Record
      const cust = tx.prepare('SELECT * FROM customers WHERE LOWER(email) = ?').get(customerEmail) as Record<string, unknown> | undefined;
      let custId: string;
      if (!cust) {
        custId = generateId('cust');
        const cCode = `CUST-${Date.now().toString().slice(-5)}-${generateId('').slice(-4).toUpperCase()}`;
        tx.prepare(`
          INSERT INTO customers (id, customer_code, full_name, email, phone, segment, status, total_orders, total_spent, ltv)
          VALUES (?, ?, ?, ?, ?, 'new', 'active', 0, 0, 0)
        `).run(custId, cCode, customerName, customerEmail, customerPhone);
      } else {
        custId = String(cust.id);
        if (cust.status === 'blocked') {
          throw new Error('This customer account has been suspended from placing orders.');
        }
      }

      // 2. Resolve items, compute authoritative prices, & verify/deduct inventory
      let grossPaise = 0;
      let salePaise = 0;
      const lineItems: Array<{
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
      }> = [];

      for (const reqItem of rawItems) {
        const rawQty = Number(reqItem.quantity ?? 1);
        if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 99) {
          throw new Error('Item quantity must be an integer between 1 and 99.');
        }
        const qty = rawQty;
        const rawCode = cleanStr(reqItem.productCode, 40).toUpperCase();
        const pCode = stripCatalogCodePrefix(rawCode);
        const product = tx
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
          const v = tx.prepare('SELECT * FROM product_variants WHERE product_id = ? AND UPPER(sku) = ?').get(String(product.id), String(reqItem.variantSku).toUpperCase()) as Record<string, unknown> | undefined;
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
          ? (tx.prepare('SELECT * FROM inventory WHERE variant_id = ?').get(variantId) as Record<string, unknown> | undefined)
          : (tx.prepare('SELECT * FROM inventory WHERE product_id = ? AND variant_id IS NULL').get(String(product.id)) as Record<string, unknown> | undefined);

        if (!inv) {
          throw new Error(`Inventory entry missing for ${sku}.`);
        }

        const prevQty = Number(inv.stock_quantity || 0);
        const allowBackorder = Number(inv.allow_backorder) === 1;
        if (prevQty < qty && !allowBackorder) {
          throw new Error(`Insufficient stock for "${String(product.name)}" (${sku}). Available: ${prevQty}.`);
        }

        const newQty = Math.max(0, prevQty - qty);
        tx.prepare("UPDATE inventory SET stock_quantity = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?").run(newQty, String(inv.id));
        if (variantId) {
          tx.prepare('UPDATE product_variants SET stock_quantity = ? WHERE id = ?').run(newQty, variantId);
        }

        grossPaise += toPaise(pricing.lineCost);
        salePaise += toPaise(pricing.lineSale);

        const variantLabel = [baseVariantLabel, pricing.configNote].filter(Boolean).join(' · ');

        lineItems.push({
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

      const saleSubtotal = fromPaise(salePaise);

      // 3. Apply Coupon Discount (with promotional date window & atomic usage-limit check)
      let couponDiscount = 0;
      if (couponCode) {
        const cpn = tx.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').get(couponCode) as Record<string, unknown> | undefined;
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
        const redeem = tx
          .prepare('UPDATE coupons SET times_used = times_used + 1 WHERE id = ? AND (usage_limit = 0 OR times_used < usage_limit)')
          .run(String(cpn.id));
        if (redeem.changes === 0) {
          throw new Error(`Coupon "${couponCode}" has reached its maximum redemption limit.`);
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
      }

      const couponDiscountPaise = Math.min(salePaise, toPaise(couponDiscount));
      const netAfterCouponPaise = Math.max(0, salePaise - couponDiscountPaise);

      // 4. Resolve Mandatory Service Fee live from DB and apply Half-Up Whole-Rupee Rounding
      const serviceFeeRow = tx
        .prepare("SELECT * FROM products WHERE category_id = 'cat_service_fee' AND status != 'archived' ORDER BY created_at ASC LIMIT 1")
        .get() as Record<string, unknown> | undefined;
      const feeAttrs = serviceFeeRow
        ? (JSON.parse(String(serviceFeeRow.attributes_json || '{}')) as { discountNull?: boolean })
        : {};
      const resolvedFee = resolveMandatoryServiceFeeProduct(
        serviceFeeRow ? { ...serviceFeeRow, discountNull: Boolean(feeAttrs.discountNull) } : null
      );
      const serviceFeePaise = resolvedFee.sale > 0 ? toPaise(resolvedFee.sale) : 0;

      const unroundedPayablePaise = netAfterCouponPaise + serviceFeePaise;
      const finalTotalPaise = halfUpRupeesFromPaise(unroundedPayablePaise);
      const roundOffPaise = finalTotalPaise - unroundedPayablePaise;

      const grossSubtotal = fromPaise(grossPaise);
      const catalogDiscount = fromPaise(Math.max(0, grossPaise - salePaise));
      const netAfterCoupon = fromPaise(netAfterCouponPaise);
      const baseDiscount = fromPaise(Math.max(0, grossPaise - salePaise + couponDiscountPaise));
      const serviceFee = fromPaise(serviceFeePaise);
      const taxAmount = 0;
      const roundOff = fromPaise(roundOffPaise);
      const finalTotal = fromPaise(finalTotalPaise);
      const novoCredits = Math.floor(Math.floor(finalTotal) / 10);

      const orderId = generateId('ord');
      const uniqSuffix = generateId('').slice(-4).toUpperCase();
      const orderNumber = `NV-ORD-${Date.now().toString().slice(-6)}${uniqSuffix}`;
      const addrJson = JSON.stringify({
        fullName: customerName,
        phone: customerPhone,
        line1: cleanStr(address.line1, 180) || 'Digital Delivery Vault',
        city: cleanStr(address.city, 80) || 'Remote',
        state: cleanStr(address.state, 80) || 'India',
        postalCode: cleanStr(address.postalCode, 20) || '',
        country: cleanStr(address.country, 60) || 'India',
      });

      tx.prepare(`
        INSERT INTO orders (
          id, order_number, customer_id, status, payment_status, payment_method, payment_gateway_ref,
          gross_subtotal, discount_amount, coupon_code, tax_amount, shipping_charge, service_fee,
          round_off, final_total, shipping_address_json, billing_address_json, notes
        ) VALUES (?, ?, ?, 'pending', 'paid', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId, orderNumber, custId, paymentMethod, `GW-${Date.now()}-${uniqSuffix}`,
        grossSubtotal, baseDiscount, couponCode, taxAmount, serviceFee,
        roundOff, finalTotal, addrJson, addrJson, notes || 'Order placed from Storefront'
      );

      const insItem = tx.prepare(`
        INSERT INTO order_items (
          id, order_id, product_id, variant_id, product_code, product_name, variant_label, sku,
          quantity, unit_regular_price, unit_sale_price, line_total, shipped_qty
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `);
      const insInvTx = tx.prepare(`
        INSERT INTO inventory_transactions (
          id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes
        ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'order_deduction', ?, ?)
      `);

      for (const li of lineItems) {
        insItem.run(
          generateId('oi'), orderId, li.productId, li.variantId, li.productCode, li.productName,
          li.variantLabel, li.sku, li.quantity, li.regPrice, li.salePrice, li.lineTotal
        );
        insInvTx.run(
          generateId('itx'), li.invId, li.productId, li.variantId,
          -li.quantity, li.prevQty, li.newQty, orderNumber, `Deducted for storefront order ${orderNumber}`
        );
      }

      tx.prepare(`
        INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
        VALUES (?, ?, '', 'pending', NULL, ?)
      `).run(generateId('oh'), orderId, `Order placed by ${customerName} (${paymentMethod})`);

      const payId = generateId('pay');
      tx.prepare(`
        INSERT INTO payments (id, order_id, transaction_ref, gateway, amount, currency, status, webhook_verified, gateway_payload_summary)
        VALUES (?, ?, ?, ?, ?, 'INR', 'success', 1, ?)
      `).run(payId, orderId, `TXN-${Date.now()}-${uniqSuffix}`, paymentMethod, finalTotal, `Captured via ${paymentMethod}`);

      const invoiceNumber = `INV-${Date.now().toString().slice(-6)}${uniqSuffix}`;
      tx.prepare(`
        INSERT INTO invoices (id, invoice_number, order_id, customer_id, subtotal, tax_amount, discount_amount, service_fee, shipping_charge, total_amount, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'paid')
      `).run(generateId('invc'), invoiceNumber, orderId, custId, netAfterCoupon, taxAmount, baseDiscount, serviceFee, finalTotal);

      tx.prepare(`
        INSERT INTO shipments (id, order_id, carrier, tracking_number, shipping_cost, weight_kg, status, estimated_delivery)
        VALUES (?, ?, 'Novo Cloud Vault', ?, 0, 0.5, 'label_created', ?)
      `).run(
        generateId('ship'),
        orderId,
        `NVTRK-${Date.now().toString().slice(-5)}${uniqSuffix}`,
        new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
      );

      // Update Customer Totals & Automatic Segmentation
      const updatedTotalOrders = Number(cust?.total_orders || 0) + 1;
      const updatedTotalSpent = round2(Number(cust?.total_spent || 0) + finalTotal);
      let newSeg = String(cust?.segment || 'new');
      if (updatedTotalSpent >= 20000 || updatedTotalOrders >= 4) newSeg = 'vip';
      else if (updatedTotalSpent >= 10000) newSeg = 'high_value';
      else if (updatedTotalOrders >= 2) newSeg = 'repeat';

      tx.prepare(`
        UPDATE customers
        SET total_orders = ?, total_spent = ?, ltv = ?, segment = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(updatedTotalOrders, updatedTotalSpent, updatedTotalSpent, newSeg, custId);

      // Mark latest session converted if provided
      if (body.sessionKey) {
        tx.prepare('UPDATE site_sessions SET converted = 1 WHERE session_key = ?').run(cleanStr(body.sessionKey, 80));
      }

      return {
        orderId,
        orderNumber,
        invoiceNumber,
        grossSubtotal,
        catalogDiscount,
        saleSubtotal,
        couponDiscount,
        netAfterCoupon,
        serviceFee,
        serviceFeeCode: resolvedFee.code,
        roundOff,
        finalTotal,
        novoCredits,
        items: lineItems.map((li) => ({
          productCode: li.productCode,
          productName: li.productName,
          variantLabel: li.variantLabel,
          quantity: li.quantity,
          regPrice: li.regPrice,
          salePrice: li.salePrice,
          lineTotal: li.lineTotal,
        })),
      };
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Checkout failed.' });
  }
});

export default router;
