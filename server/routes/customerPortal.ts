import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import {
  cleanStr,
  createSignedSessionToken,
  generateId,
  hashPasswordAsync,
  verifyPasswordAsync,
} from '../utils/crypto.ts';
import { createRateLimiter, requireCustomerAuth } from '../middleware/auth.ts';

const router = express.Router();

const customerRegisterLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'cust_reg',
  message: 'Too many registration attempts. Please wait a minute.',
});

const customerLoginLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  keyPrefix: 'cust_login',
  message: 'Too many login attempts. Please wait a minute.',
});

function isHttpsRequest(req: express.Request): boolean {
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.protocol === 'https' || fwdProto === 'https';
}

/**
 * Customer Registration (Strictly isolated in `users` & `customers` tables; zero admin privileges).
 */
router.post('/register', customerRegisterLimiter, async (req, res) => {
  const fullName = cleanStr(req.body?.fullName, 120);
  const email = cleanStr(req.body?.email, 160).toLowerCase();
  const phone = cleanStr(req.body?.phone, 40);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!fullName || !email || password.length < 6) {
    res.status(400).json({ error: 'Name, valid email, and a password (min 6 chars) are required.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const userId = generateId('usr');
  const passHash = await hashPasswordAsync(password);
  const { signedToken, tokenHash } = createSignedSessionToken('customer');
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();

  runTransaction((tx) => {
    tx.prepare('INSERT INTO users (id, email, password_hash, full_name, phone) VALUES (?, ?, ?, ?, ?)').run(
      userId, email, passHash, fullName, phone
    );

    const cust = tx.prepare('SELECT id FROM customers WHERE LOWER(email) = ?').get(email) as { id: string } | undefined;
    if (cust) {
      tx.prepare('UPDATE customers SET user_id = ? WHERE id = ?').run(userId, cust.id);
    } else {
      tx.prepare(`
        INSERT INTO customers (id, user_id, customer_code, full_name, email, phone, segment, status)
        VALUES (?, ?, ?, ?, ?, ?, 'new', 'active')
      `).run(generateId('cust'), userId, `CUST-${Math.floor(4000 + Math.random() * 5999)}`, fullName, email, phone);
    }

    tx.prepare('INSERT INTO customer_sessions (id, token_hash, user_id, ip_address, expires_at) VALUES (?, ?, ?, ?, ?)').run(
      generateId('cses'), tokenHash, userId, req.ip || '', expiresAt
    );
  });

  const isHttps = isHttpsRequest(req);
  res.cookie('novo_customer_session', signedToken, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: 7 * 86400000,
    path: '/',
  });

  res.status(201).json({
    token: signedToken,
    user: { id: userId, email, fullName, phone },
  });
});

/**
 * Customer Sign-In.
 */
router.post('/login', customerLoginLimiter, async (req, res) => {
  const email = cleanStr(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as Record<string, unknown> | undefined;
  if (!user || !(await verifyPasswordAsync(password, String(user.password_hash)))) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({ error: 'Your customer account is currently suspended.' });
    return;
  }

  const { signedToken, tokenHash } = createSignedSessionToken('customer');
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();

  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(String(user.id));
  db.prepare('INSERT INTO customer_sessions (id, token_hash, user_id, ip_address, expires_at) VALUES (?, ?, ?, ?, ?)').run(
    generateId('cses'), tokenHash, String(user.id), req.ip || '', expiresAt
  );

  const isHttps = isHttpsRequest(req);
  res.cookie('novo_customer_session', signedToken, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: 7 * 86400000,
    path: '/',
  });

  res.json({
    token: signedToken,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      phone: user.phone,
    },
  });
});

router.post('/logout', requireCustomerAuth, (req, res) => {
  getDb().prepare('UPDATE customer_sessions SET revoked = 1 WHERE id = ?').run(req.customerUser!.sessionId);
  const isHttps = isHttpsRequest(req);
  res.clearCookie('novo_customer_session', {
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
  });
  res.json({ success: true });
});

router.get('/me', requireCustomerAuth, (req, res) => {
  res.json({ user: req.customerUser });
});

/**
 * Normal User: View ONLY their own orders (cannot view any other customer's orders).
 */
router.get('/orders', requireCustomerAuth, (req, res) => {
  const custId = req.customerUser!.customerId;
  if (!custId) {
    res.json({ orders: [] });
    return;
  }

  const db = getDb();
  const orders = db
    .prepare(`
      SELECT o.*, sh.carrier, sh.tracking_number, sh.status as shipment_status, invc.invoice_number
      FROM orders o
      LEFT JOIN shipments sh ON sh.order_id = o.id
      LEFT JOIN invoices invc ON invc.order_id = o.id
      WHERE o.customer_id = ?
      ORDER BY o.created_at DESC
    `)
    .all(custId) as Array<Record<string, unknown>>;

  const items = db.prepare('SELECT * FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE customer_id = ?)').all(custId) as Array<Record<string, unknown>>;

  res.json({
    orders: orders.map((o) => ({
      ...o,
      items: items.filter((i) => String(i.order_id) === String(o.id)),
    })),
  });
});

/**
 * Normal User: Manage ONLY their own addresses.
 */
router.get('/addresses', requireCustomerAuth, (req, res) => {
  const custId = req.customerUser!.customerId;
  if (!custId) {
    res.json({ addresses: [] });
    return;
  }
  const addresses = getDb().prepare('SELECT * FROM customer_addresses WHERE customer_id = ?').all(custId);
  res.json({ addresses });
});

router.post('/addresses', requireCustomerAuth, (req, res) => {
  const custId = req.customerUser!.customerId;
  if (!custId) {
    res.status(400).json({ error: 'Customer profile missing.' });
    return;
  }

  const line1 = cleanStr(req.body?.line1, 180);
  const city = cleanStr(req.body?.city, 80);
  if (!line1 || !city) {
    res.status(400).json({ error: 'Address line 1 and city are required.' });
    return;
  }

  const id = generateId('addr');
  getDb().prepare(`
    INSERT INTO customer_addresses (id, customer_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    id, custId, cleanStr(req.body?.label, 40) || 'Home',
    cleanStr(req.body?.fullName, 120) || req.customerUser!.fullName,
    cleanStr(req.body?.phone, 40) || req.customerUser!.phone,
    line1, cleanStr(req.body?.line2, 180), city,
    cleanStr(req.body?.state, 80), cleanStr(req.body?.postalCode, 20), cleanStr(req.body?.country, 60) || 'India'
  );

  res.status(201).json({ id });
});

router.delete('/addresses/:id', requireCustomerAuth, (req, res) => {
  const custId = req.customerUser!.customerId;
  if (!custId) {
    res.status(400).json({ error: 'Customer profile missing.' });
    return;
  }
  getDb().prepare('DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?').run(req.params.id, custId);
  res.json({ success: true });
});

/**
 * Normal User: View & Create Support Tickets scoped to their own customerId.
 */
router.get('/tickets', requireCustomerAuth, (req, res) => {
  const custId = req.customerUser!.customerId;
  if (!custId) {
    res.json({ tickets: [] });
    return;
  }

  const db = getDb();
  const tickets = db.prepare('SELECT * FROM support_tickets WHERE customer_id = ? ORDER BY updated_at DESC').all(custId) as Array<Record<string, unknown>>;
  const messages = db.prepare('SELECT * FROM ticket_messages WHERE ticket_id IN (SELECT id FROM support_tickets WHERE customer_id = ?) ORDER BY created_at ASC').all(custId) as Array<Record<string, unknown>>;

  res.json({
    tickets: tickets.map((t) => ({
      ...t,
      messages: messages.filter((m) => String(m.ticket_id) === String(t.id)),
    })),
  });
});

router.post('/tickets', requireCustomerAuth, (req, res) => {
  const custId = req.customerUser!.customerId;
  if (!custId) {
    res.status(400).json({ error: 'Customer profile missing.' });
    return;
  }

  const subject = cleanStr(req.body?.subject, 160);
  const message = cleanStr(req.body?.message, 2000);
  const category = ['complaint', 'product_question', 'refund_request', 'delivery_issue', 'general_inquiry'].includes(String(req.body?.category))
    ? String(req.body.category)
    : 'general_inquiry';

  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }

  let scopedOrderId: string | null = null;
  if (req.body?.orderId) {
    const reqOrderId = cleanStr(req.body.orderId, 64);
    const ownedOrder = getDb().prepare('SELECT id FROM orders WHERE id = ? AND customer_id = ?').get(reqOrderId, custId) as { id: string } | undefined;
    if (!ownedOrder) {
      res.status(403).json({ error: 'Order reference does not belong to your account.' });
      return;
    }
    scopedOrderId = ownedOrder.id;
  }

  const tid = generateId('tkt');
  const ticketNumber = `TKT-${Date.now().toString().slice(-6)}`;

  runTransaction((tx) => {
    tx.prepare(`
      INSERT INTO support_tickets (id, ticket_number, customer_id, order_id, subject, category, priority, status)
      VALUES (?, ?, ?, ?, ?, ?, 'medium', 'open')
    `).run(tid, ticketNumber, custId, scopedOrderId, subject, category);

    tx.prepare(`
      INSERT INTO ticket_messages (id, ticket_id, sender_type, sender_id, sender_name, message)
      VALUES (?, ?, 'customer', ?, ?, ?)
    `).run(generateId('msg'), tid, custId, req.customerUser!.fullName, message);
  });

  res.status(201).json({ id: tid, ticketNumber });
});

router.post('/tickets/:id/reply', requireCustomerAuth, (req, res) => {
  const custId = req.customerUser!.customerId;
  const tid = req.params.id;
  const message = cleanStr(req.body?.message, 2000);
  if (!custId || !message) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const db = getDb();
  const owned = db.prepare('SELECT id FROM support_tickets WHERE id = ? AND customer_id = ?').get(tid, custId);
  if (!owned) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  runTransaction((tx) => {
    tx.prepare(`
      INSERT INTO ticket_messages (id, ticket_id, sender_type, sender_id, sender_name, message)
      VALUES (?, ?, 'customer', ?, ?, ?)
    `).run(generateId('msg'), tid, custId, req.customerUser!.fullName, message);

    tx.prepare("UPDATE support_tickets SET status = 'open', updated_at = datetime('now') WHERE id = ?").run(tid);
  });

  res.status(201).json({ success: true });
});

export default router;
