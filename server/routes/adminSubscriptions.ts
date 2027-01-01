import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import { cleanStr, generateId } from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';
import { requireAdminAuth, requirePermission } from '../middleware/auth.ts';
import { fromPaise, toPaise } from '../../src/data/productsData.ts';
import { computeSubscriptionDisplayStatus, csvEscapeCell } from '../utils/codes.ts';

const router = express.Router();
router.use(requireAdminAuth);

function mapPlanRow(row: Record<string, unknown>) {
  const pricePaise = Number(row.price_paise || 0);
  return {
    id: String(row.id),
    name: String(row.name || ''),
    description: String(row.description || ''),
    pricePaise,
    priceRupees: fromPaise(pricePaise),
    periodDays: Number(row.period_days || 0),
    isActive: Number(row.is_active) === 1,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapSubscriptionRow(row: Record<string, unknown>, nowMs: number) {
  const storedStatus = String(row.status || 'pending');
  const endsAt = row.ends_at ? String(row.ends_at) : null;
  const displayStatus = computeSubscriptionDisplayStatus(storedStatus, endsAt, nowMs);
  const pricePaise = Number(row.price_paise || 0);
  return {
    id: String(row.id),
    subscriptionCode: String(row.subscription_code),
    tokenNumber: String(row.token_number),
    customerId: String(row.customer_id),
    customerCode: String(row.customer_code || ''),
    customerName: String(row.customer_name || ''),
    customerEmail: String(row.customer_email || ''),
    planId: String(row.plan_id),
    planName: String(row.plan_name || ''),
    pricePaise,
    priceRupees: fromPaise(pricePaise),
    periodDays: Number(row.period_days || 0),
    orderId: String(row.order_id),
    orderNumber: String(row.order_number || ''),
    orderPaymentStatus: String(row.order_payment_status || 'pending'),
    invoiceId: String(row.invoice_id),
    invoiceNumber: String(row.invoice_number || ''),
    status: storedStatus,
    displayStatus,
    purchasedAt: String(row.purchased_at || ''),
    startsAt: row.starts_at ? String(row.starts_at) : null,
    endsAt,
  };
}

/**
 * Subscription Plans CRUD (starts empty; Admin creates real plans & prices).
 */
router.get('/subscriptions/plans', requirePermission('orders.view'), (_req, res) => {
  const rows = getDb()
    .prepare('SELECT * FROM subscription_plans ORDER BY created_at DESC, rowid DESC')
    .all() as Array<Record<string, unknown>>;
  res.json({ plans: rows.map(mapPlanRow) });
});

router.post('/subscriptions/plans', requirePermission('products.write'), (req, res) => {
  const actor = req.adminEmployee!;
  const name = cleanStr(req.body?.name, 120);
  const description = cleanStr(req.body?.description, 500);
  const rawPrice = Number(req.body?.priceRupees ?? NaN);
  const rawPeriod = Number(req.body?.periodDays ?? NaN);
  const isActive = req.body?.isActive !== false;

  if (!name) {
    res.status(400).json({ error: 'Plan name is required.' });
    return;
  }
  if (!Number.isFinite(rawPrice) || rawPrice < 0 || rawPrice > 10_000_000) {
    res.status(400).json({ error: 'Plan price must be a non-negative number in rupees.' });
    return;
  }
  if (!Number.isFinite(rawPeriod) || !Number.isInteger(rawPeriod) || rawPeriod < 1 || rawPeriod > 3650) {
    res.status(400).json({ error: 'Period must be a whole number of days between 1 and 3650.' });
    return;
  }

  const pricePaise = toPaise(rawPrice);
  const id = generateId('subp');

  getDb()
    .prepare(
      `INSERT INTO subscription_plans (id, name, description, price_paise, period_days, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(id, name, description, pricePaise, rawPeriod, isActive ? 1 : 0);

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'SUBSCRIPTION_PLAN_CREATED',
    module: 'Subscriptions',
    targetType: 'subscription_plan',
    targetId: id,
    details: { name, priceRupees: fromPaise(pricePaise), periodDays: rawPeriod, isActive },
    ipAddress: req.ip || '',
  });

  const created = getDb().prepare('SELECT * FROM subscription_plans WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ plan: mapPlanRow(created) });
});

router.put('/subscriptions/plans/:id', requirePermission('products.write'), (req, res) => {
  const actor = req.adminEmployee!;
  const id = req.params.id;
  const db = getDb();
  const existing = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Subscription plan not found.' });
    return;
  }

  const name = req.body?.name !== undefined ? cleanStr(req.body.name, 120) : String(existing.name);
  const description = req.body?.description !== undefined ? cleanStr(req.body.description, 500) : String(existing.description || '');
  const pricePaise =
    req.body?.priceRupees !== undefined
      ? (() => {
          const v = Number(req.body.priceRupees);
          if (!Number.isFinite(v) || v < 0 || v > 10_000_000) return -1;
          return toPaise(v);
        })()
      : Number(existing.price_paise);
  const periodDays =
    req.body?.periodDays !== undefined
      ? (() => {
          const v = Number(req.body.periodDays);
          if (!Number.isFinite(v) || !Number.isInteger(v) || v < 1 || v > 3650) return -1;
          return v;
        })()
      : Number(existing.period_days);
  const isActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : Number(existing.is_active) === 1;

  if (!name) {
    res.status(400).json({ error: 'Plan name is required.' });
    return;
  }
  if (pricePaise < 0) {
    res.status(400).json({ error: 'Plan price must be a non-negative number in rupees.' });
    return;
  }
  if (periodDays < 1) {
    res.status(400).json({ error: 'Period must be a whole number of days between 1 and 3650.' });
    return;
  }

  runTransaction((tx) => {
    tx.prepare(
      `UPDATE subscription_plans
       SET name = ?, description = ?, price_paise = ?, period_days = ?, is_active = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(name, description, pricePaise, periodDays, isActive ? 1 : 0, id);
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'SUBSCRIPTION_PLAN_UPDATED',
    module: 'Subscriptions',
    targetType: 'subscription_plan',
    targetId: id,
    details: { name, priceRupees: fromPaise(pricePaise), periodDays, isActive },
    ipAddress: req.ip || '',
  });

  const updated = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ plan: mapPlanRow(updated) });
});

function querySubscriptions(statusFilter: string, customerCodeFilter: string) {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT s.*,
             c.full_name as customer_name, c.email as customer_email,
             o.order_number, o.payment_status as order_payment_status,
             i.invoice_number
      FROM subscriptions s
      INNER JOIN customers c ON c.id = s.customer_id
      INNER JOIN orders o ON o.id = s.order_id
      INNER JOIN invoices i ON i.id = s.invoice_id
      ORDER BY s.purchased_at DESC, s.rowid DESC
    `)
    .all() as Array<Record<string, unknown>>;

  const nowMs = Date.now();
  let list = rows.map((r) => mapSubscriptionRow(r, nowMs));

  if (customerCodeFilter) {
    const q = customerCodeFilter.toLowerCase();
    list = list.filter(
      (s) =>
        s.customerCode.toLowerCase().includes(q) ||
        s.subscriptionCode.toLowerCase().includes(q) ||
        s.tokenNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.customerEmail.toLowerCase().includes(q) ||
        s.invoiceNumber.toLowerCase().includes(q)
    );
  }

  if (statusFilter && statusFilter !== 'all') {
    list = list.filter((s) => s.displayStatus === statusFilter);
  }

  return list;
}

/**
 * List customer subscriptions with read-time computed 'expired' status and filters.
 */
router.get('/subscriptions', requirePermission('orders.view'), (req, res) => {
  const statusFilter = cleanStr(req.query.status, 30).toLowerCase();
  const customerCodeFilter = cleanStr(req.query.customerCode || req.query.search, 100);
  const subscriptions = querySubscriptions(statusFilter, customerCodeFilter);
  res.json({ subscriptions });
});

/**
 * CSV export with formula-injection neutralization.
 */
router.get('/subscriptions/export', requirePermission('orders.view'), (req, res) => {
  const statusFilter = cleanStr(req.query.status, 30).toLowerCase();
  const customerCodeFilter = cleanStr(req.query.customerCode || req.query.search, 100);
  const subscriptions = querySubscriptions(statusFilter, customerCodeFilter);

  const headers = [
    'subscription_code',
    'token_number',
    'customer_code',
    'customer_name',
    'customer_email',
    'plan_name',
    'price_rupees',
    'period_days',
    'status',
    'order_number',
    'invoice_number',
    'purchased_at',
    'starts_at',
    'ends_at',
  ];

  const lines = [
    headers.join(','),
    ...subscriptions.map((s) =>
      [
        s.subscriptionCode,
        s.tokenNumber,
        s.customerCode,
        s.customerName,
        s.customerEmail,
        s.planName,
        s.priceRupees.toFixed(2),
        s.periodDays,
        s.displayStatus,
        s.orderNumber,
        s.invoiceNumber,
        s.purchasedAt,
        s.startsAt || '',
        s.endsAt || '',
      ]
        .map(csvEscapeCell)
        .join(',')
    ),
  ];

  const filename = `novo-subscriptions-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(lines.join('\n'));
});

export default router;
