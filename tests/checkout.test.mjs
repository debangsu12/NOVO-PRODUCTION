import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const ROOT = process.cwd();
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'novo-test-'));
const TEMP_DB = path.join(TEMP_DIR, 'novostore.db');
const TEST_PORT = 3200 + (process.pid % 600);
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

for (const suffix of ['', '-wal', '-shm']) {
  const src = path.join(ROOT, 'data', `novostore.db${suffix}`);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, `${TEMP_DB}${suffix}`);
  }
}

function createAdminTokenInTempDb() {
  const db = new DatabaseSync(TEMP_DB);
  const superAdmin = db
    .prepare(`
      SELECT e.id, e.employee_code
      FROM employees e
      INNER JOIN employee_roles er ON er.employee_id = e.id
      INNER JOIN roles r ON r.id = er.role_id
      WHERE r.slug = 'super_admin' AND e.employment_status = 'active'
      LIMIT 1
    `)
    .get();
  assert.ok(superAdmin, 'Expected an active super_admin employee in DB');

  const secret =
    process.env.SESSION_SECRET ||
    crypto.createHash('sha256').update(ROOT + ':novo-production-admin-session-key-v1').digest('hex');
  const rawToken = `admin_${crypto.randomBytes(32).toString('hex')}`;
  const sig = crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
  const signedToken = `${rawToken}.${sig}`;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const sessionId = `ases_${crypto.randomBytes(8).toString('hex')}`;
  const expiresAt = new Date(Date.now() + 3600_000).toISOString();

  db.prepare(`
    INSERT INTO admin_sessions (id, employee_id, token_hash, ip_address, user_agent, expires_at, revoked)
    VALUES (?, ?, ?, '127.0.0.1', 'test-runner', ?, 0)
  `).run(sessionId, superAdmin.id, tokenHash, expiresAt);
  db.close();
  return signedToken;
}

async function waitForHealth(proc) {
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(`Test server exited prematurely with code ${proc.exitCode}`);
    }
    try {
      const r = await fetch(`${BASE_URL}/api/store/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for test server /api/store/health');
}

async function api(pathUrl, opts = {}) {
  const res = await fetch(`${BASE_URL}${pathUrl}`, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function run() {
  const adminToken = createAdminTokenInTempDb();
  const tsxBin = path.join(ROOT, 'node_modules', '.bin', 'tsx');
  const serverProc = spawn(tsxBin, ['server.ts'], {
    cwd: ROOT,
    detached: true,
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      NOVO_DB_PATH: TEMP_DB,
      NODE_ENV: 'production',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrBuf = '';
  serverProc.stderr.on('data', (d) => {
    stderrBuf += d.toString();
  });

  try {
    await waitForHealth(serverProc);
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    };

    // 1. Baseline analytics BEFORE any test mutations
    const analyticsBefore = await api('/api/admin/analytics?range=all', { headers: adminHeaders });
    assert.equal(analyticsBefore.status, 200, `analyticsBefore failed: ${JSON.stringify(analyticsBefore.data)}`);
    const netBefore = Number(analyticsBefore.data.kpis.netRevenue);
    const awaitBefore = Number(analyticsBefore.data.kpis.awaitingPayment);
    const awaitCntBefore = Number(analyticsBefore.data.kpis.awaitingPaymentCount);
    assert.equal(analyticsBefore.data.legalReviewDone, false);

    // 2. Public delivery methods & privacy notice endpoints
    const delivInitial = await api('/api/store/delivery-methods');
    assert.equal(delivInitial.status, 200);
    assert.equal(delivInitial.data.methods.length, 4);
    const normInit = delivInitial.data.methods.find((m) => m.code === 'normal_sharing');
    const penInit = delivInitial.data.methods.find((m) => m.code === 'pendrive');
    const gdriveInit = delivInitial.data.methods.find((m) => m.code === 'google_drive');
    const tboxInit = delivInitial.data.methods.find((m) => m.code === 'terabox');
    assert.equal(normInit.priceRupees, 0);
    assert.equal(normInit.available, true);
    assert.equal(penInit.priceRupees, null);
    assert.equal(penInit.available, false);
    assert.equal(gdriveInit.priceRupees, null);
    assert.equal(gdriveInit.available, false);
    assert.equal(tboxInit.available, false);

    const noticeRes = await api('/api/store/notice');
    assert.equal(noticeRes.status, 200);
    assert.equal(noticeRes.data.version, '1.0');
    assert.equal(noticeRes.data.legalReviewDone, false);
    assert.equal(noticeRes.data.sections.length, 7);

    // Find a valid fixed-price published product
    const catalogRes = await api('/api/store/products');
    assert.equal(catalogRes.status, 200);
    const testProd = catalogRes.data.products.find(
      (p) => !p.priceNotSet && p.pricingRule === 'fixed' && Number(p.sale_price) >= 100
    );
    assert.ok(testProd, 'Expected at least one fixed-price published product >= ₹100');

    // 3. Rejections: unpriced method, missing consent, invalid optional phone
    const badMethodRes = await api('/api/store/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Aarav Test',
        customerEmail: 'reject1@example.com',
        deliveryMethodCode: 'pendrive',
        shippingAddress: { line1: '123 St', city: 'Jamshedpur', state: 'JH', postalCode: '831004' },
        consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: false },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(badMethodRes.status, 400);

    const noConsentRes = await api('/api/store/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Aarav Test',
        customerEmail: 'reject2@example.com',
        deliveryMethodCode: 'normal_sharing',
        consent: { accepted: false, noticeVersion: '1.0', marketingOptIn: false },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(noConsentRes.status, 400);

    const badPhoneRes = await api('/api/store/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Aarav Test',
        customerEmail: 'reject3@example.com',
        customerPhone: 'abc',
        deliveryMethodCode: 'normal_sharing',
        consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: false },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(badPhoneRes.status, 400);

    // 4. Server quote matches checkout with optional phone omitted + idempotency replay
    const quoteRes = await api('/api/store/checkout/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deliveryMethodCode: 'normal_sharing',
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(quoteRes.status, 200);
    assert.equal(quoteRes.data.shippingCharge, 0);

    const testEmail = `partb_${Date.now()}@example.com`;
    const reqKey1 = `req-idem-${Date.now()}`;
    const checkoutRes = await api('/api/store/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Aarav Test',
        customerEmail: testEmail,
        customerPhone: '',
        paymentMethod: 'UPI',
        deliveryMethodCode: 'normal_sharing',
        clientRequestId: reqKey1,
        consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: true },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(checkoutRes.status, 201, `checkout failed: ${JSON.stringify(checkoutRes.data)}`);
    assert.equal(checkoutRes.data.paymentStatus, 'pending');
    assert.equal(checkoutRes.data.finalTotal, quoteRes.data.finalTotal);
    assert.match(checkoutRes.data.orderNumber, /^NV-ORD-\d{4}-\d{5}$/);
    assert.match(checkoutRes.data.invoiceNumber, /^INV-\d{4}-\d{5}$/);

    // Duplicate retry returns same order idempotently (HTTP 200)
    const replayRes = await api('/api/store/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Aarav Test',
        customerEmail: testEmail,
        customerPhone: '',
        paymentMethod: 'UPI',
        deliveryMethodCode: 'normal_sharing',
        clientRequestId: reqKey1,
        consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: true },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.data.orderId, checkoutRes.data.orderId);
    assert.equal(replayRes.data.orderNumber, checkoutRes.data.orderNumber);

    const db = new DatabaseSync(TEMP_DB);
    const ordRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(checkoutRes.data.orderId);
    assert.equal(ordRow.payment_status, 'pending');
    assert.equal(ordRow.payment_gateway_ref, '');
    assert.equal(ordRow.delivery_method_code, 'normal_sharing');

    const consentRow = db.prepare('SELECT * FROM customer_consents WHERE order_id = ?').get(checkoutRes.data.orderId);
    assert.equal(consentRow.accepted_terms, 1);
    assert.equal(consentRow.marketing_opt_in, 1);
    assert.equal(consentRow.notice_version, '1.0');
    assert.match(consentRow.ip_hash, /^[0-9a-f]{64}$/);

    const custRow = db.prepare('SELECT * FROM customers WHERE LOWER(email) = ?').get(testEmail.toLowerCase());
    assert.equal(Number(custRow.total_orders), 0);
    assert.equal(Number(custRow.total_spent), 0);

    // 5. Analytics reflects awaiting payment and excludes unpaid revenue
    const analyticsAfterCheckout = await api('/api/admin/analytics?range=all', { headers: adminHeaders });
    assert.equal(Number(analyticsAfterCheckout.data.kpis.netRevenue), netBefore);
    assert.equal(
      Number(analyticsAfterCheckout.data.kpis.awaitingPayment),
      Number((awaitBefore + Number(checkoutRes.data.finalTotal)).toFixed(2))
    );
    assert.equal(Number(analyticsAfterCheckout.data.kpis.awaitingPaymentCount), awaitCntBefore + 1);

    // 6. Admin Delivery Settings update -> Pendrive ₹150 (address required) + TeraBox Lifetime ₹299
    const delivPut = await api('/api/admin/settings/delivery', {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        methods: [
          { code: 'normal_sharing', priceRupees: 0, isActive: true, badgeText: 'Free', conditionsText: 'Fast delivery' },
          { code: 'pendrive', priceRupees: 150, isActive: true, badgeText: 'USB 3.2', conditionsText: '2-4 business days' },
          { code: 'google_drive', priceRupees: 0, isActive: true, badgeText: 'Free Backup', conditionsText: '1-2 business days' },
          {
            code: 'terabox',
            priceRupees: null,
            isActive: true,
            badgeText: 'Cloud Archive',
            conditionsText: '1-2 business days',
            options: [
              { optionCode: '2_years', priceRupees: 99, isActive: true },
              { optionCode: 'lifetime', priceRupees: 299, isActive: true },
            ],
          },
        ],
      }),
    });
    assert.equal(delivPut.status, 200);

    // Pendrive missing address must fail
    const penNoAddr = await api('/api/store/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Aarav Test',
        customerEmail: `pen1_${Date.now()}@example.com`,
        deliveryMethodCode: 'pendrive',
        consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: false },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(penNoAddr.status, 400);

    // Pendrive with address charges ₹150
    const penWithAddr = await api('/api/store/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Priya Pendrive',
        customerEmail: `pen2_${Date.now()}@example.com`,
        customerPhone: '9876500001',
        deliveryMethodCode: 'pendrive',
        shippingAddress: { line1: '22 Park Road', city: 'Jamshedpur', state: 'Jharkhand', postalCode: '831004' },
        consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: false },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(penWithAddr.status, 201, JSON.stringify(penWithAddr.data));
    assert.equal(penWithAddr.data.shippingCharge, 150);
    assert.equal(penWithAddr.data.finalTotal, quoteRes.data.finalTotal + 150);

    // Signed-in Customer registration + TeraBox Lifetime checkout + Customer orders check
    const custRegEmail = `portal_${Date.now()}@example.com`;
    const regRes = await api('/api/customer/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Rohan Portal',
        email: custRegEmail,
        phone: '9876511122',
        password: 'CustomerPass!2026',
      }),
    });
    assert.equal(regRes.status, 201);
    const custToken = regRes.data.token;

    const tboxOrder = await api('/api/store/checkout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-customer-token': custToken,
      },
      body: JSON.stringify({
        customerName: 'Rohan Portal',
        customerEmail: custRegEmail,
        customerPhone: '9876511122',
        deliveryMethodCode: 'terabox',
        deliveryOptionCode: 'lifetime',
        consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: false },
        items: [{ productCode: testProd.product_code, quantity: 1 }],
      }),
    });
    assert.equal(tboxOrder.status, 201, JSON.stringify(tboxOrder.data));
    assert.equal(tboxOrder.data.shippingCharge, 299);
    assert.equal(tboxOrder.data.deliveryOptionCode, 'lifetime');
    assert.equal(tboxOrder.data.finalTotal, quoteRes.data.finalTotal + 299);

    const myOrdersRes = await api('/api/customer/orders', {
      headers: { 'x-customer-token': custToken },
    });
    assert.equal(myOrdersRes.status, 200);
    const linkedOrd = myOrdersRes.data.orders.find((o) => o.id === tboxOrder.data.orderId);
    assert.ok(linkedOrd, 'Expected signed-in customer order in /api/customer/orders');
    assert.equal(linkedOrd.payment_status, 'pending');
    assert.equal(linkedOrd.delivery_method_code, 'terabox');
    assert.equal(Number(linkedOrd.shipping_charge), 299);

    // 7. Manual partial & full payment on first checkout order -> paid + points + netRevenue
    const partialAmt = Math.min(50, Math.floor(Number(checkoutRes.data.finalTotal) / 2));
    const partialRes = await api(`/api/admin/orders/${checkoutRes.data.orderId}/payments`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        amount: partialAmt,
        method: 'UPI',
        reference: `UTR-PART-${Date.now()}`,
        note: 'Advance received',
      }),
    });
    assert.equal(partialRes.status, 201);
    assert.equal(partialRes.data.orderPaymentStatus, 'pending');

    const overpayRes = await api(`/api/admin/orders/${checkoutRes.data.orderId}/payments`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ amount: Number(checkoutRes.data.finalTotal) + 100, method: 'Cash' }),
    });
    assert.equal(overpayRes.status, 400);

    const dupRef = db.prepare('SELECT transaction_ref FROM payments WHERE id = ?').get(partialRes.data.paymentId).transaction_ref;
    const exactDupRes = await api(`/api/admin/orders/${checkoutRes.data.orderId}/payments`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ amount: 5, method: 'Bank transfer', reference: dupRef }),
    });
    assert.equal(exactDupRes.status, 409);

    const detailNow = await api(`/api/admin/orders/${checkoutRes.data.orderId}`, { headers: adminHeaders });
    const fullPayRes = await api(`/api/admin/orders/${checkoutRes.data.orderId}/payments`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        amount: Number(detailNow.data.balanceDue),
        method: 'Bank transfer',
        reference: `NEFT-FULL-${Date.now()}`,
        note: 'Balance cleared',
      }),
    });
    assert.equal(fullPayRes.status, 201);
    assert.equal(fullPayRes.data.orderPaymentStatus, 'paid');
    assert.equal(fullPayRes.data.balanceDue, 0);
    assert.equal(fullPayRes.data.pointsCredited, Math.floor(Math.floor(Number(checkoutRes.data.finalTotal)) / 10));

    const analyticsAfterPaid = await api('/api/admin/analytics?range=all', { headers: adminHeaders });
    assert.equal(
      Number(analyticsAfterPaid.data.kpis.netRevenue),
      Number((netBefore + Number(checkoutRes.data.finalTotal)).toFixed(2))
    );

    // 8. Legacy GW- reversal test
    const legacyOrdId = `ord_leg_${Date.now()}`;
    db.prepare(`
      INSERT INTO orders (
        id, order_number, customer_id, status, payment_status, payment_method, payment_gateway_ref,
        gross_subtotal, discount_amount, coupon_code, tax_amount, shipping_charge, service_fee,
        round_off, final_total, shipping_address_json, billing_address_json, notes
      ) VALUES (?, 'NV-ORD-2026-99999', ?, 'pending', 'paid', 'UPI', 'GW-LEGACY123', 500, 0, '', 0, 0, 0, 0, 500, '{}', '{}', 'Legacy test')
    `).run(legacyOrdId, custRow.id);
    db.prepare(`
      INSERT INTO payments (id, order_id, transaction_ref, gateway, amount, currency, status, webhook_verified, gateway_payload_summary)
      VALUES (?, ?, 'GW-LEGACY123', 'UPI', 500, 'INR', 'success', 0, 'Captured via UPI')
    `).run(`pay_leg_${Date.now()}`, legacyOrdId);
    db.prepare(`
      INSERT INTO invoices (id, invoice_number, order_id, customer_id, subtotal, tax_amount, discount_amount, service_fee, shipping_charge, total_amount, status)
      VALUES (?, 'INV-2026-99999', ?, ?, 500, 0, 0, 0, 0, 500, 'paid')
    `).run(`inv_leg_${Date.now()}`, legacyOrdId, custRow.id);
    db.prepare('UPDATE customers SET total_orders = total_orders + 1, total_spent = total_spent + 500, ltv = ltv + 500 WHERE id = ?').run(custRow.id);
    db.prepare(`
      INSERT INTO novo_point_transactions (id, customer_id, customer_key, billing_invoice_id, order_id, points_delta, expires_at, note)
      VALUES (?, ?, ?, NULL, ?, 50, '2027-12-31T00:00:00Z', 'Legacy pts')
    `).run(`npt_leg_${Date.now()}`, custRow.id, testEmail, legacyOrdId);

    const revRes = await api(`/api/admin/orders/${legacyOrdId}/mark-not-received`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ reason: 'Bank statement confirmed zero credit' }),
    });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.data.orderPaymentStatus, 'pending');

    // 9. Legal review flag toggle
    const legalPut = await api('/api/admin/settings/legal', {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ legalReviewDone: true }),
    });
    assert.equal(legalPut.status, 200);
    assert.equal(legalPut.data.legalReviewDone, true);

    const noticeAfter = await api('/api/store/notice');
    assert.equal(noticeAfter.data.legalReviewDone, true);

    db.close();

    console.log(
      JSON.stringify(
        {
          suite: 'PART_A_AND_PART_B_PASS',
          baseline: { netBefore, awaitBefore, awaitCntBefore },
          normalSharingOrder: {
            orderNumber: checkoutRes.data.orderNumber,
            invoiceNumber: checkoutRes.data.invoiceNumber,
            finalTotal: checkoutRes.data.finalTotal,
            shippingCharge: checkoutRes.data.shippingCharge,
            idempotentReplayMatched: true,
          },
          pendriveOrder: {
            orderNumber: penWithAddr.data.orderNumber,
            shippingCharge: penWithAddr.data.shippingCharge,
            finalTotal: penWithAddr.data.finalTotal,
          },
          teraboxLifetimePortalOrder: {
            orderNumber: tboxOrder.data.orderNumber,
            shippingCharge: tboxOrder.data.shippingCharge,
            finalTotal: tboxOrder.data.finalTotal,
          },
          afterManualPaid: {
            netRevenue: analyticsAfterPaid.data.kpis.netRevenue,
            pointsCredited: fullPayRes.data.pointsCredited,
          },
          legacyReversal: 'PASS',
          legalReviewToggle: 'PASS',
        },
        null,
        2
      )
    );
  } finally {
    if (serverProc.pid) {
      try {
        process.kill(-serverProc.pid, 'SIGKILL');
      } catch {
        try {
          serverProc.kill('SIGKILL');
        } catch {
          // already dead
        }
      }
    }
    fs.rmSync(TEMP_DIR, { recursive: true, force: true });
    if (stderrBuf.trim()) {
      console.error('Server stderr:\n', stderrBuf);
    }
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
