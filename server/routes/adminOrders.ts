import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import { cleanStr, generateId } from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';
import { requireAdminAuth, requirePermission } from '../middleware/auth.ts';
import { fromPaise, round2, toPaise } from '../../src/data/productsData.ts';
import { getNoticeConfig } from '../config/noticeConfig.ts';
import { computeSubscriptionDisplayStatus } from '../utils/codes.ts';

const router = express.Router();
router.use(requireAdminAuth);

function resolveRangeDays(range: string): number | null {
  switch (range) {
    case '7d': return 7;
    case '30d': return 30;
    case '90d': return 90;
    case '1y': return 365;
    default: return null;
  }
}

/**
 * Real SQL Dashboard & Sales/Traffic/Financial Analytics Endpoint.
 */
router.get('/analytics', requirePermission('dashboard.view'), (req, res) => {
  const actor = req.adminEmployee!;
  const canFinancial = actor.isSuperAdmin || actor.permissions.includes('analytics.financial');
  const range = cleanStr(req.query.range, 10) || '30d';
  const granularity = cleanStr(req.query.granularity, 15) || 'daily'; // daily | weekly | monthly
  const days = resolveRangeDays(range);
  const cutoffOffset = days ? `-${days} days` : null;
  const dateClause = cutoffOffset ? `created_at >= datetime('now', ?)` : '1=1';
  const dateParams = cutoffOffset ? [cutoffOffset] : [];

  const db = getDb();

  const orderTotals = db
    .prepare(`
      SELECT COUNT(*) as total_orders,
             COALESCE(SUM(CASE WHEN status NOT IN ('cancelled', 'refunded') AND payment_status = 'paid' THEN final_total ELSE 0 END), 0) as net_revenue,
             COALESCE(SUM(CASE WHEN status NOT IN ('cancelled', 'refunded') AND payment_status = 'paid' THEN gross_subtotal ELSE 0 END), 0) as gross_sales,
             COALESCE(SUM(CASE WHEN status NOT IN ('cancelled', 'refunded') AND payment_status = 'paid' THEN tax_amount ELSE 0 END), 0) as total_tax,
             COALESCE(AVG(CASE WHEN status NOT IN ('cancelled', 'refunded') AND payment_status = 'paid' THEN final_total END), 0) as avg_order_value,
             COALESCE(SUM(CASE WHEN status NOT IN ('cancelled', 'refunded') AND payment_status = 'pending' THEN final_total ELSE 0 END), 0) as awaiting_payment,
             SUM(CASE WHEN status NOT IN ('cancelled', 'refunded') AND payment_status = 'pending' THEN 1 ELSE 0 END) as awaiting_payment_count,
             SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_orders,
             SUM(CASE WHEN status IN ('cancelled', 'returned', 'refunded') THEN 1 ELSE 0 END) as exception_orders
      FROM orders
      WHERE ${dateClause}
    `)
    .get(...dateParams) as Record<string, unknown>;

  const custStats = db
    .prepare(`
      SELECT COUNT(*) as total_customers,
             SUM(CASE WHEN segment = 'vip' THEN 1 ELSE 0 END) as vip_customers
      FROM customers
    `)
    .get() as Record<string, unknown>;

  const trafficStats = db
    .prepare(`
      SELECT COUNT(*) as visits,
             COALESCE(SUM(converted), 0) as conversions
      FROM site_sessions
      WHERE ${dateClause}
    `)
    .get(...dateParams) as Record<string, unknown>;

  const lowStockCount = db
    .prepare('SELECT COUNT(*) as cnt FROM inventory WHERE stock_quantity <= low_stock_threshold')
    .get() as { cnt: number };

  const openTicketCount = db
    .prepare("SELECT COUNT(*) as cnt FROM support_tickets WHERE status IN ('open', 'in_progress')")
    .get() as { cnt: number };

  let timeExpr = "strftime('%Y-%m-%d', created_at)";
  if (granularity === 'monthly') timeExpr = "strftime('%Y-%m', created_at)";
  else if (granularity === 'weekly') timeExpr = "strftime('%Y-W%W', created_at)";

  const revenueSeries = db
    .prepare(`
      SELECT ${timeExpr} as period,
             COUNT(*) as orders,
             COALESCE(SUM(CASE WHEN status NOT IN ('cancelled', 'refunded') AND payment_status = 'paid' THEN final_total ELSE 0 END), 0) as revenue
      FROM orders
      WHERE ${dateClause}
      GROUP BY period
      ORDER BY period ASC
    `)
    .all(...dateParams);

  const statusBreakdown = db
    .prepare(`
      SELECT status, COUNT(*) as count, COALESCE(SUM(final_total), 0) as amount
      FROM orders
      WHERE ${dateClause}
      GROUP BY status
    `)
    .all(...dateParams);

  const orderDateClause = cutoffOffset ? `o.created_at >= datetime('now', ?)` : '1=1';
  const topProducts = db
    .prepare(`
      SELECT oi.product_id, oi.product_code, oi.product_name,
             SUM(oi.quantity) as units_sold,
             SUM(oi.line_total) as revenue,
             p.view_count
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      LEFT JOIN products p ON p.id = oi.product_id
      WHERE o.status NOT IN ('cancelled', 'refunded') AND o.payment_status = 'paid' AND ${orderDateClause}
      GROUP BY oi.product_id
      ORDER BY revenue DESC
      LIMIT 8
    `)
    .all(...dateParams);

  const mostViewedProducts = db
    .prepare('SELECT id, product_code, name, sale_price, view_count FROM products ORDER BY view_count DESC LIMIT 6')
    .all();

  const decliningProducts = db
    .prepare(`
      SELECT p.id, p.product_code, p.name, p.view_count,
             COALESCE((SELECT SUM(oi.quantity) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status NOT IN ('cancelled', 'refunded') AND o.payment_status = 'paid'), 0) as total_sold
      FROM products p
      WHERE p.status = 'published'
      ORDER BY total_sold ASC, p.view_count ASC
      LIMIT 6
    `)
    .all();

  const topCategories = db
    .prepare(`
      SELECT c.id, c.name,
             COUNT(DISTINCT CASE WHEN o.status NOT IN ('cancelled', 'refunded') AND o.payment_status = 'paid' THEN o.id END) as orders_count,
             COALESCE(SUM(CASE WHEN o.status NOT IN ('cancelled', 'refunded') AND o.payment_status = 'paid' THEN oi.line_total ELSE 0 END), 0) as revenue
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      LEFT JOIN order_items oi ON oi.product_id = p.id
      LEFT JOIN orders o ON o.id = oi.order_id
      GROUP BY c.id
      ORDER BY revenue DESC
    `)
    .all();

  const visits = Number(trafficStats.visits || 0);
  const conversions = Number(trafficStats.conversions || 0);
  const conversionRate = visits > 0 ? Number(((conversions / visits) * 100).toFixed(2)) : 0;
  const notice = getNoticeConfig();

  res.json({
    range,
    granularity,
    canFinancial,
    legalReviewDone: notice.legalReviewDone,
    kpis: {
      totalOrders: Number(orderTotals.total_orders || 0),
      netRevenue: Number(orderTotals.net_revenue || 0),
      grossSales: Number(orderTotals.gross_sales || 0),
      totalTax: canFinancial ? Number(orderTotals.total_tax || 0) : null,
      estimatedProfit: canFinancial ? Number((Number(orderTotals.net_revenue || 0) * 0.62).toFixed(2)) : null,
      avgOrderValue: Number(Number(orderTotals.avg_order_value || 0).toFixed(2)),
      awaitingPayment: Number(orderTotals.awaiting_payment || 0),
      awaitingPaymentCount: Number(orderTotals.awaiting_payment_count || 0),
      pendingOrders: Number(orderTotals.pending_orders || 0),
      exceptionOrders: Number(orderTotals.exception_orders || 0),
      totalCustomers: Number(custStats.total_customers || 0),
      vipCustomers: Number(custStats.vip_customers || 0),
      visits,
      conversionRate,
      lowStockCount: lowStockCount.cnt,
      openTicketCount: openTicketCount.cnt,
    },
    revenueSeries,
    statusBreakdown,
    topProducts,
    mostViewedProducts,
    decliningProducts,
    topCategories,
  });
});

/**
 * List Orders with Status / Payment / Search filters.
 */
router.get('/orders', requirePermission('orders.view'), (req, res) => {
  const db = getDb();
  const status = cleanStr(req.query.status, 30);
  const search = cleanStr(req.query.search, 100).toLowerCase();

  let query = `
    SELECT o.*, c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
           c.customer_code, c.intl_customer_code, sh.carrier, sh.tracking_number, sh.status as shipment_status,
           invc.invoice_number, invc.subscription_code, invc.token_number
    FROM orders o
    INNER JOIN customers c ON c.id = o.customer_id
    LEFT JOIN shipments sh ON sh.order_id = o.id
    LEFT JOIN invoices invc ON invc.order_id = o.id
  `;
  const clauses: string[] = [];
  const params: string[] = [];
  if (status && status !== 'all') {
    clauses.push('o.status = ?');
    params.push(status);
  }
  if (search) {
    clauses.push(
      "(LOWER(o.order_number) LIKE ? OR LOWER(c.full_name) LIKE ? OR LOWER(c.email) LIKE ? OR LOWER(COALESCE(c.intl_customer_code, '')) LIKE ? OR LOWER(COALESCE(c.customer_code, '')) LIKE ? OR LOWER(COALESCE(invc.invoice_number, '')) LIKE ?)"
    );
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (clauses.length > 0) query += ' WHERE ' + clauses.join(' AND ');
  query += ' ORDER BY o.created_at DESC';

  const orders = db.prepare(query).all(...params);
  const notice = getNoticeConfig();
  res.json({ orders, legalReviewDone: notice.legalReviewDone });
});

/**
 * Legacy Auto-Paid Orders List (orders marked paid by the old fake-checkout flow).
 */
router.get('/orders/legacy-auto-paid', requirePermission('orders.view'), (_req, res) => {
  const db = getDb();
  const orders = db
    .prepare(`
      SELECT o.id, o.order_number, o.created_at, o.final_total, o.payment_method,
             o.payment_status, o.payment_gateway_ref, o.status,
             c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
             (SELECT p.transaction_ref FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) as latest_txn_ref,
             (SELECT p.gateway_payload_summary FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) as latest_payment_summary
      FROM orders o
      INNER JOIN customers c ON c.id = o.customer_id
      WHERE o.payment_status = 'paid'
        AND (
          o.payment_gateway_ref LIKE 'GW-%'
          OR EXISTS (
            SELECT 1 FROM payments p
            WHERE p.order_id = o.id AND p.status = 'success' AND p.gateway_payload_summary LIKE 'Captured via %'
          )
        )
      ORDER BY o.created_at DESC
    `)
    .all();
  res.json({ orders });
});

/**
 * Detailed Order View (Order + Items + History Timeline + Payments + Refunds + Invoice + Shipment + Consent).
 */
router.get('/orders/:id', requirePermission('orders.view'), (req, res) => {
  const oid = req.params.id;
  const db = getDb();

  const order = db
    .prepare(`
      SELECT o.*, c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
             c.customer_code, c.intl_customer_code
      FROM orders o
      INNER JOIN customers c ON c.id = o.customer_id
      WHERE o.id = ?
    `)
    .get(oid) as Record<string, unknown> | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(oid);
  const history = db
    .prepare(`
      SELECT oh.*, e.employee_code, e.full_name as employee_name
      FROM order_history oh
      LEFT JOIN employees e ON e.id = oh.changed_by_employee_id
      WHERE oh.order_id = ?
      ORDER BY oh.created_at DESC
    `)
    .all(oid);
  const payments = db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC').all(oid) as Array<Record<string, unknown>>;
  const refunds = db
    .prepare(`
      SELECT r.*, e.full_name as processed_by_name
      FROM refunds r
      LEFT JOIN employees e ON e.id = r.processed_by
      WHERE r.order_id = ?
      ORDER BY r.created_at DESC
    `)
    .all(oid);
  const invoice = db.prepare('SELECT * FROM invoices WHERE order_id = ?').get(oid);
  const shipment = db.prepare('SELECT * FROM shipments WHERE order_id = ?').get(oid);
  const consent = db.prepare('SELECT * FROM customer_consents WHERE order_id = ? ORDER BY consented_at DESC LIMIT 1').get(oid);
  const subscriptionRows = db
    .prepare('SELECT * FROM subscriptions WHERE order_id = ? ORDER BY purchased_at ASC')
    .all(oid) as Array<Record<string, unknown>>;
  const nowMs = Date.now();
  const subscriptions = subscriptionRows.map((s) => ({
    id: String(s.id),
    subscriptionCode: String(s.subscription_code),
    tokenNumber: String(s.token_number),
    customerCode: String(s.customer_code || ''),
    planId: String(s.plan_id),
    planName: String(s.plan_name || ''),
    priceRupees: fromPaise(Number(s.price_paise || 0)),
    periodDays: Number(s.period_days || 0),
    status: String(s.status || 'pending'),
    displayStatus: computeSubscriptionDisplayStatus(String(s.status || 'pending'), s.ends_at ? String(s.ends_at) : null, nowMs),
    purchasedAt: String(s.purchased_at || ''),
    startsAt: s.starts_at ? String(s.starts_at) : null,
    endsAt: s.ends_at ? String(s.ends_at) : null,
  }));

  const pointsRow = db
    .prepare('SELECT COALESCE(SUM(points_delta), 0) as credited FROM novo_point_transactions WHERE order_id = ?')
    .get(oid) as { credited: number } | undefined;

  const paidPaise = payments
    .filter((p) => String(p.status) === 'success')
    .reduce((sum, p) => sum + toPaise(Number(p.amount || 0)), 0);
  const totalPaise = toPaise(Number(order.final_total || 0));
  const balancePaise = Math.max(0, totalPaise - paidPaise);

  res.json({
    order: {
      ...order,
      shippingAddress: JSON.parse(String(order.shipping_address_json || '{}')),
      billingAddress: JSON.parse(String(order.billing_address_json || '{}')),
    },
    items,
    history,
    payments,
    refunds,
    invoice: invoice || null,
    shipment: shipment || null,
    consent: consent || null,
    subscriptions,
    paidTotal: fromPaise(paidPaise),
    balanceDue: fromPaise(balancePaise),
    pointsCredited: Math.max(0, Number(pointsRow?.credited || 0)),
  });
});

/**
 * Record a manual payment received for an order (partial or full).
 */
router.post('/orders/:id/payments', requirePermission('payments.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const oid = req.params.id;
  const rawAmount = Number(req.body?.amount ?? 0);
  const method = cleanStr(req.body?.method, 40);
  const reference = cleanStr(req.body?.reference, 120);
  const note = cleanStr(req.body?.note, 300);

  if (!['UPI', 'Bank transfer', 'Cash', 'Other'].includes(method)) {
    res.status(400).json({ error: 'Payment method must be UPI, Bank transfer, Cash, or Other.' });
    return;
  }
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
    res.status(400).json({ error: 'Payment amount must be a positive number.' });
    return;
  }
  if ((method === 'UPI' || method === 'Bank transfer') && !reference) {
    res.status(400).json({ error: `A payment reference number is required for ${method}.` });
    return;
  }

  const amountPaise = toPaise(rawAmount);
  if (amountPaise <= 0) {
    res.status(400).json({ error: 'Payment amount must be at least ₹0.01.' });
    return;
  }

  const gatewayMap: Record<string, string> = {
    UPI: 'UPI',
    'Bank transfer': 'BankTransfer',
    Cash: 'Manual',
    Other: 'Manual',
  };
  const dbGateway = gatewayMap[method] || 'Manual';

  const paymentId = generateId('pay');
  const out = runTransaction((tx) => {
    const order = tx.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
    if (!order) {
      return { kind: 'not_found' as const };
    }
    if (order.status === 'cancelled' || order.status === 'refunded') {
      return { kind: 'invalid_state' as const, message: `Cannot record payment on a ${order.status} order.` };
    }

    const totalPaise = toPaise(Number(order.final_total || 0));
    const paidRow = tx
      .prepare("SELECT COALESCE(SUM(amount), 0) as paid FROM payments WHERE order_id = ? AND status = 'success'")
      .get(oid) as { paid: number };
    const paidSoFarPaise = toPaise(Number(paidRow?.paid || 0));
    const remainingPaise = Math.max(0, totalPaise - paidSoFarPaise);

    if (order.payment_status === 'paid' || remainingPaise <= 0) {
      return { kind: 'invalid_state' as const, message: 'This order is already fully paid.' };
    }
    if (amountPaise > remainingPaise) {
      return {
        kind: 'invalid_state' as const,
        message: `Payment amount (₹${fromPaise(amountPaise).toFixed(2)}) exceeds balance due (₹${fromPaise(remainingPaise).toFixed(2)}).`,
      };
    }

    const txnRef = reference || `MAN-${order.order_number}-${generateId('').slice(-4).toUpperCase()}`;
    const dupRef = tx
      .prepare("SELECT id FROM payments WHERE LOWER(transaction_ref) = LOWER(?) AND status = 'success' LIMIT 1")
      .get(txnRef);
    if (dupRef) {
      return { kind: 'duplicate_ref' as const, txnRef };
    }

    const recordedAmount = fromPaise(amountPaise);
    const summary = `Recorded manually (${method}) by ${actor.employeeCode}${note ? ` · ${note}` : ''}`;

    tx.prepare(`
      INSERT INTO payments (id, order_id, transaction_ref, gateway, amount, currency, status, webhook_verified, gateway_payload_summary)
      VALUES (?, ?, ?, ?, ?, 'INR', 'success', 0, ?)
    `).run(paymentId, oid, txnRef, dbGateway, recordedAmount, summary);

    const newPaidPaise = paidSoFarPaise + amountPaise;
    const isNowFullPaid = newPaidPaise >= totalPaise;
    const newOrderPaymentStatus = isNowFullPaid ? 'paid' : 'pending';

    tx.prepare(`
      UPDATE orders
      SET payment_status = ?, payment_gateway_ref = ?, version = version + 1, updated_at = datetime('now')
      WHERE id = ?
    `).run(newOrderPaymentStatus, txnRef, oid);

    if (isNowFullPaid) {
      tx.prepare("UPDATE invoices SET status = 'paid' WHERE order_id = ? AND status != 'refunded'").run(oid);
    }

    tx.prepare(`
      INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      generateId('oh'),
      oid,
      String(order.status),
      String(order.status),
      actor.id,
      `Payment recorded: ₹${recordedAmount.toFixed(2)} via ${method} (Ref: ${txnRef})${isNowFullPaid ? ' — Order Paid in full' : ' — Partial payment'}`
    );

    let pointsCredited = 0;
    const activatedSubscriptions: string[] = [];
    if (isNowFullPaid) {
      // Activate any linked pending subscriptions with starts_at = payment date & ends_at = starts_at + period_days
      const pendingSubs = tx
        .prepare("SELECT id, subscription_code, period_days FROM subscriptions WHERE order_id = ? AND status = 'pending'")
        .all(oid) as Array<{ id: string; subscription_code: string; period_days: number }>;
      if (pendingSubs.length > 0) {
        const payDateMs = Date.now();
        const startsAtIso = new Date(payDateMs).toISOString();
        const activateStmt = tx.prepare(
          "UPDATE subscriptions SET status = 'active', starts_at = ?, ends_at = ? WHERE id = ?"
        );
        for (const sub of pendingSubs) {
          const days = Math.max(1, Number(sub.period_days || 30));
          const endsAtIso = new Date(payDateMs + days * 86400000).toISOString();
          activateStmt.run(startsAtIso, endsAtIso, sub.id);
          activatedSubscriptions.push(sub.subscription_code);
        }
        tx.prepare(`
          INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          generateId('oh'),
          oid,
          String(order.status),
          String(order.status),
          actor.id,
          `Activated subscription(s): ${activatedSubscriptions.join(', ')}`
        );
      }

      const cust = tx.prepare('SELECT * FROM customers WHERE id = ?').get(String(order.customer_id)) as Record<string, unknown> | undefined;
      if (cust) {
        const orderFinal = Number(order.final_total || 0);
        const updatedTotalOrders = Number(cust.total_orders || 0) + 1;
        const updatedTotalSpent = round2(Number(cust.total_spent || 0) + orderFinal);
        const updatedLtv = round2(Number(cust.ltv || 0) + orderFinal);
        let newSeg = String(cust.segment || 'new');
        if (updatedLtv >= 20000 || updatedTotalOrders >= 4) newSeg = 'vip';
        else if (updatedLtv >= 10000 && newSeg !== 'vip') newSeg = 'high_value';
        else if (updatedTotalOrders >= 2 && (newSeg === 'new' || newSeg === 'inactive')) newSeg = 'repeat';

        tx.prepare(`
          UPDATE customers
          SET total_orders = ?, total_spent = ?, ltv = ?, segment = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(updatedTotalOrders, updatedTotalSpent, updatedLtv, newSeg, String(cust.id));

        const targetPoints = Math.floor(Math.floor(orderFinal) / 10);
        const existingPtsRow = tx
          .prepare('SELECT COALESCE(SUM(points_delta), 0) as pts FROM novo_point_transactions WHERE order_id = ?')
          .get(oid) as { pts: number };
        const alreadyPts = Math.max(0, Number(existingPtsRow?.pts || 0));
        pointsCredited = Math.max(0, targetPoints - alreadyPts);
        if (pointsCredited > 0) {
          const oneYearExpiry = new Date(Date.now() + 365 * 86400000).toISOString();
          tx.prepare(`
            INSERT INTO novo_point_transactions (
              id, customer_id, customer_key, billing_invoice_id, order_id, points_delta, expires_at, note, created_by_employee_id
            ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)
          `).run(
            generateId('npt'),
            String(cust.id),
            String(cust.email || cust.phone || ''),
            oid,
            pointsCredited,
            oneYearExpiry,
            `Earned from ${order.order_number} (payment confirmed)`,
            actor.id
          );
        }
      }
    }

    return {
      kind: 'ok' as const,
      orderNumber: String(order.order_number),
      txnRef,
      recordedAmount,
      orderPaymentStatus: newOrderPaymentStatus,
      paidTotal: fromPaise(newPaidPaise),
      balanceDue: fromPaise(Math.max(0, totalPaise - newPaidPaise)),
      pointsCredited,
      activatedSubscriptions,
    };
  });

  if (out.kind === 'not_found') {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (out.kind === 'invalid_state') {
    res.status(400).json({ error: out.message });
    return;
  }
  if (out.kind === 'duplicate_ref') {
    res.status(409).json({ error: `Reference "${out.txnRef}" has already been recorded for a completed payment.` });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'ORDER_PAYMENT_RECORDED',
    module: 'Finance',
    targetType: 'payment',
    targetId: paymentId,
    details: {
      orderId: oid,
      orderNumber: out.orderNumber,
      amount: out.recordedAmount,
      method,
      reference: out.txnRef,
      orderPaymentStatus: out.orderPaymentStatus,
      pointsCredited: out.pointsCredited,
    },
    ipAddress: req.ip || '',
  });

  res.status(201).json({
    paymentId,
    orderPaymentStatus: out.orderPaymentStatus,
    paidTotal: out.paidTotal,
    balanceDue: out.balanceDue,
    pointsCredited: out.pointsCredited,
    activatedSubscriptions: out.activatedSubscriptions,
  });
});

/**
 * Mark a legacy auto-paid order as payment not received (non-destructive reversal).
 */
router.post('/orders/:id/mark-not-received', requirePermission('payments.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const oid = req.params.id;
  const reason = cleanStr(req.body?.reason, 300);

  if (!reason) {
    res.status(400).json({ error: 'Please provide a reason for marking payment as not received.' });
    return;
  }

  const out = runTransaction((tx) => {
    const order = tx.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
    if (!order) {
      return { kind: 'not_found' as const };
    }
    if (order.payment_status !== 'paid') {
      return { kind: 'invalid_state' as const, message: 'Only orders currently marked paid can be reversed.' };
    }

    tx.prepare(`
      UPDATE orders
      SET payment_status = 'pending', payment_gateway_ref = '', version = version + 1, updated_at = datetime('now')
      WHERE id = ?
    `).run(oid);

    tx.prepare(`
      UPDATE payments
      SET status = 'failed', webhook_verified = 0,
          gateway_payload_summary = gateway_payload_summary || ?
      WHERE order_id = ? AND status = 'success'
    `).run(` [Marked not received by ${actor.employeeCode}: ${reason}]`, oid);

    tx.prepare("UPDATE invoices SET status = 'issued' WHERE order_id = ? AND status = 'paid'").run(oid);

    const cust = tx.prepare('SELECT * FROM customers WHERE id = ?').get(String(order.customer_id)) as Record<string, unknown> | undefined;
    if (cust) {
      const orderFinal = Number(order.final_total || 0);
      const nextOrders = Math.max(0, Number(cust.total_orders || 0) - 1);
      const nextSpent = Math.max(0, round2(Number(cust.total_spent || 0) - orderFinal));
      const nextLtv = Math.max(0, round2(Number(cust.ltv || 0) - orderFinal));
      let newSeg = 'new';
      if (nextLtv >= 20000 || nextOrders >= 4) newSeg = 'vip';
      else if (nextLtv >= 10000) newSeg = 'high_value';
      else if (nextOrders >= 2) newSeg = 'repeat';

      tx.prepare(`
        UPDATE customers
        SET total_orders = ?, total_spent = ?, ltv = ?, segment = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nextOrders, nextSpent, nextLtv, newSeg, String(cust.id));
    }

    const ptsRow = tx
      .prepare('SELECT COALESCE(SUM(points_delta), 0) as pts FROM novo_point_transactions WHERE order_id = ?')
      .get(oid) as { pts: number } | undefined;
    const netPts = Number(ptsRow?.pts || 0);
    if (netPts > 0) {
      tx.prepare(`
        INSERT INTO novo_point_transactions (
          id, customer_id, customer_key, billing_invoice_id, order_id, points_delta, expires_at, note, created_by_employee_id
        ) VALUES (?, ?, ?, NULL, ?, ?, '9999-12-31T23:59:59.000Z', ?, ?)
      `).run(
        generateId('npt'),
        String(order.customer_id),
        String(cust?.email || cust?.phone || ''),
        oid,
        -netPts,
        `Reversed from ${order.order_number} (payment marked not received)`,
        actor.id
      );
    }

    tx.prepare(`
      INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      generateId('oh'),
      oid,
      String(order.status),
      String(order.status),
      actor.id,
      `Payment marked NOT RECEIVED by ${actor.employeeCode}: ${reason}`
    );

    return { kind: 'ok' as const, orderNumber: String(order.order_number), reversedPoints: Math.max(0, netPts) };
  });

  if (out.kind === 'not_found') {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (out.kind === 'invalid_state') {
    res.status(400).json({ error: out.message });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'LEGACY_PAYMENT_MARKED_NOT_RECEIVED',
    module: 'Finance',
    targetType: 'order',
    targetId: oid,
    details: { orderNumber: out.orderNumber, reason, reversedPoints: out.reversedPoints },
    ipAddress: req.ip || '',
  });

  res.json({ success: true, orderPaymentStatus: 'pending' });
});

/**
 * Update Order Status (Atomic inventory restoration on cancel/return + Timeline entry).
 */
router.patch('/orders/:id/status', requirePermission('orders.process'), (req, res) => {
  const actor = req.adminEmployee!;
  const oid = req.params.id;
  const newStatus = cleanStr(req.body?.status, 30);
  const note = cleanStr(req.body?.note, 300);

  const valid = [
    'pending', 'processing', 'partially_shipped', 'shipped', 'delivered',
    'cancelled', 'returned', 'partially_refunded', 'refunded', 'failed_delivery',
  ];
  if (!valid.includes(newStatus)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  const out = runTransaction((tx) => {
    const order = tx.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
    if (!order) {
      return { kind: 'not_found' as const };
    }

    const prevStatus = String(order.status);
    const curVersion = Number(order.version || 1);
    if (req.body?.expectedVersion !== undefined && Number(req.body.expectedVersion) !== curVersion) {
      return { kind: 'conflict' as const, currentVersion: curVersion };
    }

    if (prevStatus === newStatus) {
      return { kind: 'unchanged' as const, orderNumber: order.order_number, prevStatus, version: curVersion };
    }

    const upd = tx.prepare("UPDATE orders SET status = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND status = ? AND version = ?").run(
      newStatus, oid, prevStatus, curVersion
    );
    if (upd.changes === 0) {
      return { kind: 'conflict' as const, currentVersion: curVersion };
    }

    tx.prepare(`
      INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(generateId('oh'), oid, prevStatus, newStatus, actor.id, note || `Status changed from ${prevStatus} to ${newStatus}`);

    // Restore stock atomically only on first transition into cancelled/returned from an active state
    const wasActive = !['cancelled', 'returned', 'refunded'].includes(prevStatus);
    const isRestoring = ['cancelled', 'returned'].includes(newStatus);
    if (wasActive && isRestoring) {
      const items = tx.prepare('SELECT * FROM order_items WHERE order_id = ?').all(oid) as Array<Record<string, unknown>>;
      for (const item of items) {
        const inv = item.variant_id
          ? (tx.prepare('SELECT * FROM inventory WHERE variant_id = ?').get(String(item.variant_id)) as Record<string, unknown> | undefined)
          : (tx.prepare('SELECT * FROM inventory WHERE product_id = ? AND variant_id IS NULL').get(String(item.product_id)) as Record<string, unknown> | undefined);
        if (inv) {
          const prevQty = Number(inv.stock_quantity || 0);
          const qty = Number(item.quantity || 0);
          const nextQty = prevQty + qty;
          tx.prepare("UPDATE inventory SET stock_quantity = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?").run(nextQty, String(inv.id));
          if (item.variant_id) {
            tx.prepare('UPDATE product_variants SET stock_quantity = ? WHERE id = ?').run(nextQty, String(item.variant_id));
          }
          tx.prepare(`
            INSERT INTO inventory_transactions (
              id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            generateId('itx'), String(inv.id), String(item.product_id), item.variant_id ? String(item.variant_id) : null,
            actor.id, qty, prevQty, nextQty, newStatus === 'returned' ? 'return_restock' : 'order_restore',
            String(order.order_number), `Stock restored due to order ${newStatus}`
          );
        }
      }
    }

    if (newStatus === 'delivered') {
      tx.prepare("UPDATE shipments SET status = 'delivered', delivered_at = datetime('now'), updated_at = datetime('now') WHERE order_id = ?").run(oid);
    }

    return { kind: 'ok' as const, orderNumber: order.order_number, prevStatus, version: curVersion + 1 };
  });

  if (out.kind === 'not_found') {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (out.kind === 'conflict') {
    res.status(409).json({ error: 'Order was updated concurrently. Refresh and retry.', currentVersion: out.currentVersion });
    return;
  }
  if (out.kind === 'unchanged') {
    res.json({ success: true, status: newStatus, version: out.version });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'ORDER_STATUS_UPDATED',
    module: 'Orders',
    targetType: 'order',
    targetId: oid,
    details: { orderNumber: out.orderNumber, prevStatus: out.prevStatus, newStatus },
    ipAddress: req.ip || '',
  });

  res.json({ success: true, status: newStatus, version: out.version });
});

/**
 * Issue Full or Partial Financial Refund (Transactional cumulative cap protection).
 */
router.post('/orders/:id/refund', requirePermission('orders.refund'), (req, res) => {
  const actor = req.adminEmployee!;
  const oid = req.params.id;
  const rawAmount = Number(req.body?.amount ?? 0);
  const reason = cleanStr(req.body?.reason, 300) || 'Customer refund approved';
  const refundType = req.body?.refundType === 'partial' ? 'partial' : 'full';

  if (refundType === 'partial' && (!Number.isFinite(rawAmount) || rawAmount <= 0)) {
    res.status(400).json({ error: 'Partial refund amount must be a positive number.' });
    return;
  }

  const refundId = generateId('ref');
  const out = runTransaction((tx) => {
    const order = tx.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
    if (!order) {
      return { kind: 'not_found' as const };
    }

    const curVersion = Number(order.version || 1);
    if (req.body?.expectedVersion !== undefined && Number(req.body.expectedVersion) !== curVersion) {
      return { kind: 'conflict' as const, currentVersion: curVersion };
    }

    const maxTotal = Number(order.final_total || 0);
    const prevRefundRow = tx
      .prepare("SELECT COALESCE(SUM(amount), 0) as refunded_so_far FROM refunds WHERE order_id = ? AND status = 'completed'")
      .get(oid) as { refunded_so_far: number };
    const refundedSoFar = Number(prevRefundRow?.refunded_so_far || 0);
    const remaining = Number(Math.max(0, maxTotal - refundedSoFar).toFixed(2));

    if (String(order.status) === 'refunded' || remaining <= 0.009) {
      return { kind: 'already_refunded' as const };
    }

    if (refundType === 'partial' && rawAmount > remaining + 0.009) {
      return { kind: 'exceeds_balance' as const, remaining };
    }

    const refundAmt = refundType === 'full' ? remaining : Number(Math.min(remaining, rawAmount).toFixed(2));
    const isFullNow = refundedSoFar + refundAmt >= maxTotal - 0.01;
    const newOrderStatus = isFullNow ? 'refunded' : 'partially_refunded';
    const newPayStatus = isFullNow ? 'refunded' : 'partially_refunded';

    const upd = tx
      .prepare("UPDATE orders SET status = ?, payment_status = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?")
      .run(newOrderStatus, newPayStatus, oid, curVersion);

    if (upd.changes === 0) {
      return { kind: 'conflict' as const, currentVersion: curVersion };
    }

    const payRow = tx.prepare('SELECT id FROM payments WHERE order_id = ? LIMIT 1').get(oid) as { id: string } | undefined;
    tx.prepare(`
      INSERT INTO refunds (id, order_id, payment_id, amount, reason, refund_type, processed_by, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'completed')
    `).run(refundId, oid, payRow?.id || null, refundAmt, reason, isFullNow ? 'full' : refundType, actor.id);

    if (payRow && isFullNow) {
      tx.prepare("UPDATE payments SET status = 'refunded' WHERE id = ?").run(payRow.id);
    }
    tx.prepare('UPDATE invoices SET status = ? WHERE order_id = ?').run(isFullNow ? 'refunded' : 'paid', oid);

    tx.prepare(`
      INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(generateId('oh'), oid, String(order.status), newOrderStatus, actor.id, `Refunded ₹${refundAmt}: ${reason}`);

    return {
      kind: 'ok' as const,
      orderNumber: order.order_number,
      newOrderStatus,
      refundAmt,
      remainingAfter: Number(Math.max(0, remaining - refundAmt).toFixed(2)),
      version: curVersion + 1,
    };
  });

  if (out.kind === 'not_found') {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (out.kind === 'conflict') {
    res.status(409).json({ error: 'Order refund conflicted with a concurrent update. Refresh and retry.', currentVersion: out.currentVersion });
    return;
  }
  if (out.kind === 'already_refunded') {
    res.status(400).json({ error: 'This order has already been fully refunded.' });
    return;
  }
  if (out.kind === 'exceeds_balance') {
    res.status(400).json({ error: `Requested refund exceeds remaining refundable balance of ₹${out.remaining.toFixed(2)}.` });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'ORDER_REFUND_PROCESSED',
    module: 'Finance',
    targetType: 'refund',
    targetId: refundId,
    details: { orderNumber: out.orderNumber, refundAmt: out.refundAmt, refundType, reason },
    ipAddress: req.ip || '',
  });

  res.status(201).json({
    id: refundId,
    status: out.newOrderStatus,
    amount: out.refundAmt,
    remainingBalance: out.remainingAfter,
    version: out.version,
  });
});

/**
 * Payments, Gateway Configs, Refunds & Invoices Overview.
 */
router.get('/payments', requirePermission('payments.view'), (_req, res) => {
  const db = getDb();
  const payments = db
    .prepare(`
      SELECT p.*, o.order_number, c.full_name as customer_name
      FROM payments p
      INNER JOIN orders o ON o.id = p.order_id
      INNER JOIN customers c ON c.id = o.customer_id
      ORDER BY p.created_at DESC
    `)
    .all();
  const refunds = db
    .prepare(`
      SELECT r.*, o.order_number, e.full_name as processed_by_name
      FROM refunds r
      INNER JOIN orders o ON o.id = r.order_id
      LEFT JOIN employees e ON e.id = r.processed_by
      ORDER BY r.created_at DESC
    `)
    .all();
  const invoices = db
    .prepare(`
      SELECT i.*, o.order_number, c.full_name as customer_name, c.email as customer_email
      FROM invoices i
      INNER JOIN orders o ON o.id = i.order_id
      INNER JOIN customers c ON c.id = i.customer_id
      ORDER BY i.issue_date DESC
    `)
    .all();
  const rawGatewaySettings = db
    .prepare("SELECT setting_key, setting_value FROM system_settings WHERE category = 'payments'")
    .all() as Array<{ setting_key: string; setting_value: string }>;
  const gatewaySettings = rawGatewaySettings.map((s) => ({
    setting_key: s.setting_key,
    setting_value: /secret|token|password|private/i.test(s.setting_key) ? '********' : s.setting_value,
  }));

  res.json({ payments, refunds, invoices, gatewaySettings });
});

router.put('/payments/gateways', requirePermission('payments.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const updates = req.body?.settings;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'Gateway settings payload missing.' });
    return;
  }

  runTransaction((tx) => {
    const upsert = tx.prepare(`
      INSERT INTO system_settings (setting_key, setting_value, category, updated_by, updated_at)
      VALUES (?, ?, 'payments', ?, datetime('now'))
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_by = excluded.updated_by, updated_at = datetime('now')
    `);
    for (const [k, v] of Object.entries(updates)) {
      if (k.startsWith('gateway_')) {
        upsert.run(k, cleanStr(String(v), 200), actor.id);
      }
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'PAYMENT_GATEWAYS_UPDATED',
    module: 'Finance',
    targetType: 'settings',
    targetId: 'payments',
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

/**
 * Shipping Zones & Shipments Tracking.
 */
router.get('/shipping', requirePermission('shipping.manage'), (_req, res) => {
  const db = getDb();
  const zones = db.prepare('SELECT * FROM shipping_zones ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  const shipments = db
    .prepare(`
      SELECT s.*, o.order_number, o.status as order_status, c.full_name as customer_name
      FROM shipments s
      INNER JOIN orders o ON o.id = s.order_id
      INNER JOIN customers c ON c.id = o.customer_id
      ORDER BY s.updated_at DESC
    `)
    .all();
  res.json({
    zones: zones.map((z) => ({
      ...z,
      regions: JSON.parse(String(z.regions_json || '[]')),
      carriers: JSON.parse(String(z.carriers_json || '[]')),
    })),
    shipments,
  });
});

router.post('/shipping/zones', requirePermission('shipping.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const name = cleanStr(req.body?.name, 100);
  if (!name) {
    res.status(400).json({ error: 'Zone name is required.' });
    return;
  }
  const zid = generateId('zone');
  getDb().prepare(`
    INSERT INTO shipping_zones (id, name, regions_json, base_rate, per_kg_rate, free_shipping_threshold, carriers_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    zid,
    name,
    JSON.stringify(Array.isArray(req.body?.regions) ? req.body.regions : ['All Regions']),
    Number(req.body?.baseRate || 0),
    Number(req.body?.perKgRate || 0),
    Number(req.body?.freeShippingThreshold || 0),
    JSON.stringify(Array.isArray(req.body?.carriers) ? req.body.carriers : ['BlueDart', 'DHL Express'])
  );

  logAuditEvent({ employeeId: actor.id, employeeCode: actor.employeeCode, action: 'SHIPPING_ZONE_CREATED', module: 'Logistics', targetType: 'shipping_zone', targetId: zid, details: { name }, ipAddress: req.ip || '' });
  res.status(201).json({ id: zid });
});

router.patch('/shipping/shipments/:id', requirePermission('shipping.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const sid = req.params.id;
  const carrier = cleanStr(req.body?.carrier, 80);
  const trackingNumber = cleanStr(req.body?.trackingNumber, 80);
  const status = cleanStr(req.body?.status, 30);

  if (status && !['label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed_attempt', 'returned'].includes(status)) {
    res.status(400).json({ error: 'Invalid shipment status.' });
    return;
  }

  const db = getDb();
  const ship = db.prepare('SELECT * FROM shipments WHERE id = ?').get(sid) as Record<string, unknown> | undefined;
  if (!ship) {
    res.status(404).json({ error: 'Shipment record not found.' });
    return;
  }

  db.prepare(`
    UPDATE shipments
    SET carrier = COALESCE(NULLIF(?, ''), carrier),
        tracking_number = COALESCE(NULLIF(?, ''), tracking_number),
        status = COALESCE(NULLIF(?, ''), status),
        delivered_at = CASE WHEN ? = 'delivered' THEN datetime('now') ELSE delivered_at END,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(carrier, trackingNumber, status, status, sid);

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'SHIPMENT_UPDATED',
    module: 'Logistics',
    targetType: 'shipment',
    targetId: sid,
    details: { carrier, trackingNumber, status },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

export default router;
