import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import { cleanStr, generateId } from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';
import { requireAdminAuth, requirePermission } from '../middleware/auth.ts';
import { fromPaise, toPaise } from '../../src/data/productsData.ts';
import { getNoticeConfig } from '../config/noticeConfig.ts';
import {
  formatDefaultServiceChargeNotice,
  getServiceChargeSettings,
} from '../config/serviceCharge.ts';

const router = express.Router();
router.use(requireAdminAuth);

/**
 * CRM: Customers Directory, LTV, Addresses, Segment & Status Control.
 */
router.get('/customers', requirePermission('customers.view'), (req, res) => {
  const db = getDb();
  const segment = cleanStr(req.query.segment, 30);
  const search = cleanStr(req.query.search, 100).toLowerCase();

  let query = 'SELECT * FROM customers';
  const clauses: string[] = [];
  const params: string[] = [];
  if (segment && segment !== 'all') {
    clauses.push('segment = ?');
    params.push(segment);
  }
  if (search) {
    clauses.push('(LOWER(full_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(customer_code) LIKE ? OR LOWER(COALESCE(intl_customer_code, \'\')) LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (clauses.length > 0) query += ' WHERE ' + clauses.join(' AND ');
  query += ' ORDER BY ltv DESC, created_at DESC';

  const customers = db.prepare(query).all(...params);
  const addresses = db.prepare('SELECT * FROM customer_addresses').all() as Array<Record<string, unknown>>;

  res.json({
    customers: (customers as Array<Record<string, unknown>>).map((c) => ({
      ...c,
      addresses: addresses.filter((a) => String(a.customer_id) === String(c.id)),
    })),
  });
});

router.get('/customers/:id/orders', requirePermission('customers.view'), (req, res) => {
  const orders = getDb()
    .prepare('SELECT id, order_number, status, payment_status, final_total, created_at FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
    .all(req.params.id);
  res.json({ orders });
});

router.patch('/customers/:id', requirePermission('customers.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const cid = req.params.id;
  const db = getDb();
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(cid) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const segment = ['new', 'repeat', 'vip', 'high_value', 'inactive'].includes(String(req.body?.segment))
    ? String(req.body.segment)
    : String(existing.segment);
  const status = ['active', 'blocked', 'inactive'].includes(String(req.body?.status))
    ? String(req.body.status)
    : String(existing.status);
  const customSegment = req.body?.customSegment !== undefined ? cleanStr(req.body.customSegment, 80) : String(existing.custom_segment);

  runTransaction((tx) => {
    tx.prepare("UPDATE customers SET segment = ?, status = ?, custom_segment = ?, updated_at = datetime('now') WHERE id = ?").run(
      segment, status, customSegment, cid
    );
    if (existing.user_id && status === 'blocked') {
      tx.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(String(existing.user_id));
      tx.prepare('UPDATE customer_sessions SET revoked = 1 WHERE user_id = ?').run(String(existing.user_id));
    } else if (existing.user_id && status === 'active') {
      tx.prepare("UPDATE users SET status = 'active' WHERE id = ?").run(String(existing.user_id));
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'CUSTOMER_UPDATED',
    module: 'CRM',
    targetType: 'customer',
    targetId: cid,
    details: { customerCode: existing.customer_code, segment, status },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

/**
 * Support Tickets & Conversation Threads.
 */
router.get('/tickets', requirePermission('tickets.view'), (req, res) => {
  const db = getDb();
  const status = cleanStr(req.query.status, 30);

  let query = `
    SELECT t.*, c.full_name as customer_name, c.email as customer_email, c.customer_code,
           o.order_number, e.full_name as assigned_employee_name, e.employee_code as assigned_employee_code
    FROM support_tickets t
    INNER JOIN customers c ON c.id = t.customer_id
    LEFT JOIN orders o ON o.id = t.order_id
    LEFT JOIN employees e ON e.id = t.assigned_employee_id
  `;
  const params: string[] = [];
  if (status && status !== 'all') {
    query += ' WHERE t.status = ?';
    params.push(status);
  }
  query += ` ORDER BY CASE t.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END, t.updated_at DESC`;

  const tickets = db.prepare(query).all(...params) as Array<Record<string, unknown>>;
  const messages = db.prepare('SELECT * FROM ticket_messages ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;

  res.json({
    tickets: tickets.map((t) => ({
      ...t,
      messages: messages.filter((m) => String(m.ticket_id) === String(t.id)),
    })),
  });
});

router.post('/tickets/:id/reply', requirePermission('tickets.respond'), (req, res) => {
  const actor = req.adminEmployee!;
  const tid = req.params.id;
  const message = cleanStr(req.body?.message, 2000);
  const newStatus = cleanStr(req.body?.status, 30);

  if (!message) {
    res.status(400).json({ error: 'Reply message cannot be empty.' });
    return;
  }

  const db = getDb();
  const ticket = db.prepare('SELECT id, ticket_number FROM support_tickets WHERE id = ?').get(tid) as { id: string; ticket_number: string } | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }

  const msgId = generateId('msg');
  runTransaction((tx) => {
    tx.prepare(`
      INSERT INTO ticket_messages (id, ticket_id, sender_type, sender_id, sender_name, message)
      VALUES (?, ?, 'employee', ?, ?, ?)
    `).run(msgId, tid, actor.id, `${actor.fullName} (${actor.designation})`, message);

    tx.prepare(`
      UPDATE support_tickets
      SET status = COALESCE(NULLIF(?, ''), 'waiting_customer'),
          assigned_employee_id = COALESCE(assigned_employee_id, ?),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(newStatus, actor.id, tid);
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'TICKET_REPLIED',
    module: 'Support',
    targetType: 'support_ticket',
    targetId: tid,
    details: { ticketNumber: ticket.ticket_number },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: msgId });
});

router.patch('/tickets/:id', requirePermission('tickets.respond'), (req, res) => {
  const actor = req.adminEmployee!;
  const tid = req.params.id;
  const status = cleanStr(req.body?.status, 30);
  const priority = cleanStr(req.body?.priority, 20);
  const assignedEmployeeId = req.body?.assignedEmployeeId !== undefined ? req.body.assignedEmployeeId || null : undefined;

  if (status && !['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'].includes(status)) {
    res.status(400).json({ error: 'Invalid ticket status.' });
    return;
  }
  if (priority && !['low', 'medium', 'high', 'urgent'].includes(priority)) {
    res.status(400).json({ error: 'Invalid ticket priority.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(tid) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  db.prepare(`
    UPDATE support_tickets
    SET status = COALESCE(NULLIF(?, ''), status),
        priority = COALESCE(NULLIF(?, ''), priority),
        assigned_employee_id = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    status,
    priority,
    assignedEmployeeId !== undefined ? assignedEmployeeId : existing.assigned_employee_id,
    tid
  );

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'TICKET_UPDATED',
    module: 'Support',
    targetType: 'support_ticket',
    targetId: tid,
    details: { status, priority, assignedEmployeeId },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

/**
 * Marketing: Coupons & Campaigns.
 */
router.get('/marketing', requirePermission('marketing.manage'), (_req, res) => {
  const db = getDb();
  const coupons = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all();
  const campaigns = db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC').all();
  res.json({ coupons, campaigns });
});

router.post('/marketing/coupons', requirePermission('coupons.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const code = cleanStr(req.body?.code, 40).toUpperCase();
  const discountType = ['percentage', 'fixed', 'bogo', 'free_shipping'].includes(String(req.body?.discountType))
    ? String(req.body.discountType)
    : 'percentage';
  const discountValue = Math.max(0, Number(req.body?.discountValue || 0));

  if (!code) {
    res.status(400).json({ error: 'Coupon code is required.' });
    return;
  }

  const db = getDb();
  const dup = db.prepare('SELECT id FROM coupons WHERE UPPER(code) = ?').get(code);
  if (dup) {
    res.status(409).json({ error: 'Coupon code already exists.' });
    return;
  }

  const startDate = cleanStr(req.body?.startDate, 20) || '2026-01-01';
  const endDate = cleanStr(req.body?.endDate, 20) || '2027-12-31';
  const applicableScopeRaw = cleanStr(req.body?.applicableScope, 20) || 'all';
  const applicableScope = ['all', 'services', 'software', 'packages', 'offers', 'products'].includes(applicableScopeRaw)
    ? applicableScopeRaw
    : 'all';

  if (startDate > endDate) {
    res.status(400).json({ error: 'Coupon end date must be on or after start date.' });
    return;
  }

  const cid = generateId('cpn');
  db.prepare(`
    INSERT INTO coupons (
      id, code, discount_type, discount_value, min_order_amount, max_discount_amount,
      applicable_scope, start_date, end_date, usage_limit, per_customer_limit, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    cid,
    code,
    discountType,
    discountValue,
    Math.max(0, Number(req.body?.minOrderAmount || 0)),
    Math.max(0, Number(req.body?.maxDiscountAmount || 0)),
    applicableScope,
    startDate,
    endDate,
    Math.max(0, Math.floor(Number(req.body?.usageLimit || 0))),
    Math.max(1, Math.floor(Number(req.body?.perCustomerLimit || 1)))
  );

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'COUPON_CREATED',
    module: 'Marketing',
    targetType: 'coupon',
    targetId: cid,
    details: { code, discountType, discountValue },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: cid, code });
});

router.patch('/marketing/coupons/:id/toggle', requirePermission('coupons.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const db = getDb();
  const row = db.prepare('SELECT is_active, code FROM coupons WHERE id = ?').get(req.params.id) as { is_active: number; code: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  const next = row.is_active === 1 ? 0 : 1;
  db.prepare('UPDATE coupons SET is_active = ? WHERE id = ?').run(next, req.params.id);
  logAuditEvent({ employeeId: actor.id, employeeCode: actor.employeeCode, action: 'COUPON_TOGGLED', module: 'Marketing', targetType: 'coupon', targetId: req.params.id, details: { code: row.code, isActive: next === 1 }, ipAddress: req.ip || '' });
  res.json({ isActive: next === 1 });
});

router.post('/marketing/campaigns', requirePermission('marketing.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const name = cleanStr(req.body?.name, 120);
  const headline = cleanStr(req.body?.headline, 240);
  const campaignType = ['banner', 'newsletter', 'abandoned_cart', 'promotional_email'].includes(String(req.body?.campaignType))
    ? String(req.body.campaignType)
    : 'banner';
  if (!name || !headline) {
    res.status(400).json({ error: 'Campaign name and headline are required.' });
    return;
  }

  const cmpId = generateId('cmp');
  getDb().prepare(`
    INSERT INTO campaigns (id, name, campaign_type, headline, target_segment, discount_code, status, start_date, end_date)
    VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `).run(
    cmpId,
    name,
    campaignType,
    headline,
    cleanStr(req.body?.targetSegment, 40) || 'all',
    cleanStr(req.body?.discountCode, 40).toUpperCase(),
    cleanStr(req.body?.startDate, 20) || new Date().toISOString().slice(0, 10),
    cleanStr(req.body?.endDate, 20) || '2027-12-31'
  );

  logAuditEvent({ employeeId: actor.id, employeeCode: actor.employeeCode, action: 'CAMPAIGN_CREATED', module: 'Marketing', targetType: 'campaign', targetId: cmpId, details: { name, campaignType }, ipAddress: req.ip || '' });
  res.status(201).json({ id: cmpId });
});

/**
 * System Settings & Immutable Audit Logs.
 */
router.get('/settings', requirePermission('settings.manage'), (_req, res) => {
  const rows = getDb().prepare('SELECT * FROM system_settings ORDER BY category ASC, setting_key ASC').all() as Array<Record<string, unknown>>;
  const settings = rows.map((row) => ({
    ...row,
    setting_value: /secret|token|password|private/i.test(String(row.setting_key || '')) ? '********' : row.setting_value,
  }));
  res.json({ settings });
});

router.put('/settings', requirePermission('settings.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const settings = req.body?.settings;
  if (!settings || typeof settings !== 'object') {
    res.status(400).json({ error: 'Settings object required.' });
    return;
  }

  runTransaction((tx) => {
    const stmt = tx.prepare(`
      INSERT INTO system_settings (setting_key, setting_value, category, updated_by, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_by = excluded.updated_by, updated_at = datetime('now')
    `);
    for (const [k, v] of Object.entries(settings)) {
      const cat = k.startsWith('gateway_') ? 'payments' : ['max_login_attempts', 'lockout_minutes', 'session_timeout_minutes', 'require_mfa_global'].includes(k) ? 'security' : 'general';
      stmt.run(k, cleanStr(String(v), 500), cat, actor.id);
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'SYSTEM_SETTINGS_UPDATED',
    module: 'System',
    targetType: 'system_settings',
    targetId: 'global',
    details: { keysUpdated: Object.keys(settings) },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

router.get('/settings/delivery', requirePermission('settings.manage'), (_req, res) => {
  const db = getDb();
  const methods = db.prepare('SELECT * FROM delivery_methods ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>;
  const options = db.prepare('SELECT * FROM delivery_method_options ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>;

  res.json({
    methods: methods.map((m) => ({
      id: String(m.id),
      code: String(m.code),
      name: String(m.name),
      description: String(m.description || ''),
      conditionsText: String(m.conditions_text || ''),
      badgeText: String(m.badge_text || ''),
      pricePaise: m.price_paise !== null && m.price_paise !== undefined ? Number(m.price_paise) : null,
      priceRupees: m.price_paise !== null && m.price_paise !== undefined ? fromPaise(Number(m.price_paise)) : null,
      isActive: Number(m.is_active) === 1,
      requiresAddress: Number(m.requires_address) === 1,
      options: options
        .filter((o) => String(o.method_code) === String(m.code))
        .map((o) => ({
          id: String(o.id),
          optionCode: String(o.option_code),
          label: String(o.label),
          pricePaise: o.price_paise !== null && o.price_paise !== undefined ? Number(o.price_paise) : null,
          priceRupees: o.price_paise !== null && o.price_paise !== undefined ? fromPaise(Number(o.price_paise)) : null,
          isActive: Number(o.is_active) === 1,
        })),
    })),
  });
});

router.put('/settings/delivery', requirePermission('settings.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const methods = req.body?.methods;
  if (!Array.isArray(methods)) {
    res.status(400).json({ error: 'Delivery methods array is required.' });
    return;
  }

  try {
    runTransaction((tx) => {
      for (const m of methods) {
        const code = cleanStr(m?.code, 40).toLowerCase();
        if (!code) continue;
        const existing = tx.prepare('SELECT id FROM delivery_methods WHERE code = ?').get(code);
        if (!existing) {
          throw new Error(`Unknown delivery method "${code}".`);
        }

        let pricePaise: number | null = null;
        if (m.priceRupees !== null && m.priceRupees !== undefined && String(m.priceRupees).trim() !== '') {
          const val = Number(m.priceRupees);
          if (!Number.isFinite(val) || val < 0 || val > 500000) {
            throw new Error(`Invalid price for delivery method "${code}".`);
          }
          pricePaise = toPaise(val);
        }

        tx.prepare(`
          UPDATE delivery_methods
          SET price_paise = ?,
              is_active = ?,
              conditions_text = ?,
              badge_text = ?,
              updated_at = datetime('now')
          WHERE code = ?
        `).run(
          pricePaise,
          m.isActive === false ? 0 : 1,
          cleanStr(m.conditionsText, 300),
          cleanStr(m.badgeText, 80),
          code
        );

        if (Array.isArray(m.options)) {
          for (const opt of m.options) {
            const optCode = cleanStr(opt?.optionCode, 40).toLowerCase();
            if (!optCode) continue;
            let optPaise: number | null = null;
            if (opt.priceRupees !== null && opt.priceRupees !== undefined && String(opt.priceRupees).trim() !== '') {
              const val = Number(opt.priceRupees);
              if (!Number.isFinite(val) || val < 0 || val > 500000) {
                throw new Error(`Invalid price for option "${optCode}".`);
              }
              optPaise = toPaise(val);
            }
            tx.prepare(`
              UPDATE delivery_method_options
              SET price_paise = ?, is_active = ?
              WHERE method_code = ? AND option_code = ?
            `).run(optPaise, opt.isActive === false ? 0 : 1, code, optCode);
          }
        }
      }
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save delivery settings.' });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'DELIVERY_SETTINGS_UPDATED',
    module: 'System',
    targetType: 'delivery_methods',
    targetId: 'global',
    details: { updatedCodes: methods.map((m: any) => m?.code) },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

router.get('/settings/legal', requirePermission('settings.manage'), (_req, res) => {
  res.json(getNoticeConfig());
});

router.put('/settings/legal', requirePermission('settings.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const body = req.body || {};

  runTransaction((tx) => {
    const upsert = tx.prepare(`
      INSERT INTO system_settings (setting_key, setting_value, category, updated_by, updated_at)
      VALUES (?, ?, 'legal', ?, datetime('now'))
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_by = excluded.updated_by, updated_at = datetime('now')
    `);
    if (typeof body.legalReviewDone === 'boolean') {
      upsert.run('legal_review_done', body.legalReviewDone ? 'true' : 'false', actor.id);
    }
    if (typeof body.grievanceEmail === 'string' && body.grievanceEmail.trim()) {
      upsert.run('legal_grievance_email', cleanStr(body.grievanceEmail, 160), actor.id);
    }
    if (typeof body.retentionContact === 'string' && body.retentionContact.trim()) {
      upsert.run('legal_retention_contact', cleanStr(body.retentionContact, 300), actor.id);
    }
    if (typeof body.retentionOrders === 'string' && body.retentionOrders.trim()) {
      upsert.run('legal_retention_orders', cleanStr(body.retentionOrders, 300), actor.id);
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'LEGAL_SETTINGS_UPDATED',
    module: 'System',
    targetType: 'system_settings',
    targetId: 'legal',
    details: { legalReviewDone: body.legalReviewDone },
    ipAddress: req.ip || '',
  });

  res.json(getNoticeConfig());
});

router.get('/settings/service-charge', requirePermission('settings.manage'), (_req, res) => {
  res.json(getServiceChargeSettings(getDb()));
});

router.put('/settings/service-charge', requirePermission('settings.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const body = req.body || {};
  const db = getDb();
  const current = getServiceChargeSettings(db);

  const enabled = typeof body.enabled === 'boolean' ? body.enabled : current.enabled;
  const percent = body.percent !== undefined ? Number(body.percent) : current.percent;
  const capRupees = body.capRupees !== undefined ? Number(body.capRupees) : current.capRupees;

  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    res.status(400).json({ error: 'Service charge percent must be between 0 and 100.' });
    return;
  }
  if (!Number.isFinite(capRupees) || capRupees < 0 || capRupees > 1_000_000) {
    res.status(400).json({ error: 'Maximum cap in rupees must be 0 or greater.' });
    return;
  }

  let noticeCustom = current.noticeCustom;
  let noticeText = current.noticeText;

  if (body.resetNoticeToDefault === true) {
    noticeCustom = false;
    noticeText = formatDefaultServiceChargeNotice(percent, capRupees);
  } else if (typeof body.noticeText === 'string') {
    const trimmed = cleanStr(body.noticeText, 400);
    const defaultForNew = formatDefaultServiceChargeNotice(percent, capRupees);
    const defaultForOld = formatDefaultServiceChargeNotice(current.percent, current.capRupees);
    if (!trimmed || trimmed === defaultForNew) {
      noticeCustom = false;
      noticeText = defaultForNew;
    } else if (trimmed === defaultForOld && !current.noticeCustom) {
      // Unedited notice auto-regenerates when percent or cap changed
      noticeCustom = false;
      noticeText = defaultForNew;
    } else {
      noticeCustom = true;
      noticeText = trimmed;
    }
  } else if (!noticeCustom) {
    noticeText = formatDefaultServiceChargeNotice(percent, capRupees);
  }

  runTransaction((tx) => {
    const upsert = tx.prepare(`
      INSERT INTO system_settings (setting_key, setting_value, category, updated_by, updated_at)
      VALUES (?, ?, 'service_charge', ?, datetime('now'))
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_by = excluded.updated_by, updated_at = datetime('now')
    `);
    upsert.run('service_charge_enabled', enabled ? 'true' : 'false', actor.id);
    upsert.run('service_charge_percent', String(Number(percent.toFixed(2))), actor.id);
    upsert.run('service_charge_cap_rupees', String(Number(capRupees.toFixed(2))), actor.id);
    upsert.run('service_charge_notice_text', noticeText, actor.id);
    upsert.run('service_charge_notice_custom', noticeCustom ? 'true' : 'false', actor.id);
  });

  const updated = getServiceChargeSettings(db);
  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'SERVICE_CHARGE_SETTINGS_UPDATED',
    module: 'System',
    targetType: 'system_settings',
    targetId: 'service_charge',
    details: {
      previous: current,
      updated,
    },
    ipAddress: req.ip || '',
  });

  res.json(updated);
});

router.get('/audit-logs', requirePermission('audit.view'), (req, res) => {
  const db = getDb();
  const mod = cleanStr(req.query.module, 50);
  const search = cleanStr(req.query.search, 100).toLowerCase();

  let query = `
    SELECT al.*, e.full_name as employee_name, e.designation
    FROM audit_logs al
    LEFT JOIN employees e ON e.id = al.employee_id
  `;
  const clauses: string[] = [];
  const params: string[] = [];
  if (mod && mod !== 'all') {
    clauses.push('al.module = ?');
    params.push(mod);
  }
  if (search) {
    clauses.push('(LOWER(al.action) LIKE ? OR LOWER(al.employee_code) LIKE ? OR LOWER(al.details_json) LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (clauses.length > 0) query += ' WHERE ' + clauses.join(' AND ');
  query += ' ORDER BY al.created_at DESC LIMIT 200';

  const logs = db.prepare(query).all(...params);
  res.json({ logs });
});

export default router;
