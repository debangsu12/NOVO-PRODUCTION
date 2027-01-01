import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PORT = 3100 + Math.floor(Math.random() * 450);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'novo-run2-test-'));
const TEMP_DB = path.join(TEMP_DIR, 'novostore-test.db');

const results = [];

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: err instanceof Error ? err.message : String(err) });
    console.error(`FAIL  ${name}\n      ${err instanceof Error ? err.stack || err.message : err}`);
  }
}

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/store/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Test server did not become healthy within ${timeoutMs}ms`);
}

async function api(urlPath, { method = 'GET', token, customerToken, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (customerToken) headers['x-customer-token'] = customerToken;
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, headers: res.headers, data, text };
}

function startServer(dbPath) {
  const tsxBin = path.resolve(process.cwd(), 'node_modules', '.bin', 'tsx');
  const child = spawn(tsxBin, ['server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      NOVO_DB_PATH: dbPath,
      NODE_ENV: 'test',
    },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (chunk) => {
    logs += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    logs += chunk.toString();
  });
  return { child, getLogs: () => logs };
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function run() {
  let srv = null;
  let db = null;

  try {
    srv = startServer(TEMP_DB);
    await waitForServer();

    db = new DatabaseSync(TEMP_DB);

    // 1. Legacy customer backfill check (ordered by created_at ASC, rowid ASC, legacy customer_code untouched)
    await test('1. Legacy customers backfilled once with INT-PA-000000001..N and legacy CUST-* preserved', async () => {
      const rows = db
        .prepare('SELECT id, customer_code, intl_customer_code, created_at FROM customers ORDER BY created_at ASC, rowid ASC')
        .all();
      assert.ok(rows.length >= 1, 'Expected seeded customers in temp DB');
      rows.forEach((r, idx) => {
        const expected = `INT-PA-${String(idx + 1).padStart(9, '0')}`;
        assert.equal(r.intl_customer_code, expected, `Row ${idx} intl_customer_code mismatch`);
        assert.ok(String(r.customer_code).startsWith('CUST-'), `Legacy customer_code must remain untouched, got ${r.customer_code}`);
      });
    });

    // Save old order number before creating new orders
    const oldOrder = db.prepare('SELECT id, order_number FROM orders ORDER BY created_at ASC LIMIT 1').get();
    assert.ok(oldOrder, 'Expected at least one seeded legacy order');

    // Admin login
    const adminLogin = await api('/api/admin/auth/login', {
      method: 'POST',
      body: { employeeCode: '010 213223', password: 'NovoAdmin@2026' },
    });
    assert.equal(adminLogin.status, 200, `Admin login failed: ${JSON.stringify(adminLogin.data)}`);
    const adminToken = adminLogin.data.token;
    assert.ok(adminToken, 'Expected admin token');

    // Enable normal_sharing delivery as FREE if not already set (it defaults to active FREE in schema/seed)
    const deliveryCheck = await api('/api/store/delivery-methods');
    assert.equal(deliveryCheck.status, 200);
    const hasNormalFree = (deliveryCheck.data.methods || []).some((m) => m.code === 'normal_sharing' && m.available && m.priceRupees === 0);
    if (!hasNormalFree) {
      await api('/api/admin/settings/delivery', {
        method: 'PUT',
        token: adminToken,
        body: {
          methods: [{ code: 'normal_sharing', isActive: true, priceRupees: 0, conditionsText: 'Shared via link' }],
        },
      });
    }

    // Confirm subscription plans start EMPTY
    await test('2. Subscription plans start empty on fresh DB', async () => {
      const pubPlans = await api('/api/store/subscription-plans');
      assert.equal(pubPlans.status, 200);
      assert.deepEqual(pubPlans.data.plans, []);
    });

    // Register 3 new customers -> sequential INT-PA-...
    const initialCountRow = db.prepare('SELECT COUNT(*) as cnt FROM customers').get();
    const initialCustCount = Number(initialCountRow.cnt);
    const custTokens = [];
    const custCodes = [];
    const custIds = [];

    await test('3. Register 3 new customers -> unique sequential INT-PA codes', async () => {
      for (let i = 1; i <= 3; i++) {
        const reg = await api('/api/customer/register', {
          method: 'POST',
          body: {
            fullName: `Test Creator ${i}`,
            email: `creator${i}@example.test`,
            phone: `987654321${i}`,
            password: 'Password123!',
          },
        });
        assert.equal(reg.status, 201, `Register ${i} failed: ${JSON.stringify(reg.data)}`);
        const expectedCode = `INT-PA-${String(initialCustCount + i).padStart(9, '0')}`;
        assert.equal(reg.data.user.customerCode, expectedCode);
        custTokens.push(reg.data.token);
        custCodes.push(reg.data.user.customerCode);
        custIds.push(reg.data.user.id);
      }
      assert.equal(new Set(custCodes).size, 3);
    });

    // Security isolation: Customer A cannot read Customer B's data by guessing B's code
    await test('4. Customer A cannot read Customer B data by passing customerCode/customerId', async () => {
      const codeB = custCodes[1];
      const idB = custIds[1];
      const meRes = await api(`/api/customer/me?customerCode=${encodeURIComponent(codeB)}&customerId=${encodeURIComponent(idB)}`, {
        customerToken: custTokens[0],
      });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.data.user.customerCode, custCodes[0]);

      const ordRes = await api(`/api/customer/orders?customerCode=${encodeURIComponent(codeB)}`, {
        customerToken: custTokens[0],
      });
      assert.equal(ordRes.status, 200);
      assert.deepEqual(ordRes.data.orders, []);

      const subRes = await api(`/api/customer/subscriptions?customerCode=${encodeURIComponent(codeB)}`, {
        customerToken: custTokens[0],
      });
      assert.equal(subRes.status, 200);
      assert.deepEqual(subRes.data.subscriptions, []);
    });

    // Insert exact-price test products (₹30, ₹200, ₹300, ₹400, ₹0) directly in TEMP_DB
    const testPrices = [
      { id: 'tp_30', code: 'TST030', sku: 'TST-030', name: 'Test Item 30', price: 30 },
      { id: 'tp_200', code: 'TST200', sku: 'TST-200', name: 'Test Item 200', price: 200 },
      { id: 'tp_300', code: 'TST300', sku: 'TST-300', name: 'Test Item 300', price: 300 },
      { id: 'tp_400', code: 'TST400', sku: 'TST-400', name: 'Test Item 400', price: 400 },
      { id: 'tp_0', code: 'TST000', sku: 'TST-000', name: 'Test Item 0', price: 0 },
    ];
    for (const tp of testPrices) {
      db.prepare(`
        INSERT INTO products (
          id, product_code, sku, barcode, name, slug, short_description, detailed_description,
          regular_price, sale_price, discount_pct, category_id, brand, tags_json, attributes_json, status, is_service, view_count
        ) VALUES (?, ?, ?, ?, ?, ?, 'test', 'test', ?, ?, 0, 'cat_services', 'Novo', '[]', '{}', 'published', 1, 0)
      `).run(tp.id, tp.code, tp.sku, tp.sku, tp.name, tp.code.toLowerCase(), tp.price, tp.price);
      db.prepare(`
        INSERT INTO inventory (id, product_id, variant_id, sku, stock_quantity, low_stock_threshold, allow_backorder, is_preorder)
        VALUES (?, ?, NULL, ?, 100, 1, 1, 0)
      `).run(`inv_${tp.id}`, tp.id, tp.sku);
    }

    // 5. Service charge math & exact default notice text & ignoring client-sent fee
    await test('5. Service charge math (30->6, 200->40, 300->60, 400->60, 0->0) & default notice', async () => {
      db.prepare(`
        INSERT INTO coupons (
          id, code, discount_type, discount_value, min_order_amount,
          max_discount_amount, start_date, end_date, usage_limit, is_active
        ) VALUES ('cpn_free100', 'FREE100', 'percentage', 100, 0, 0, '2020-01-01', '2099-12-31', 10, 1)
      `).run();

      const expectedNotice = 'A 20% service fee applies to all orders, capped at a maximum of ₹60.';
      const cases = [
        { code: 'TST030', amt: 30, fee: 6, total: 36, couponCode: undefined },
        { code: 'TST200', amt: 200, fee: 40, total: 240, couponCode: undefined },
        { code: 'TST300', amt: 300, fee: 60, total: 360, couponCode: undefined },
        { code: 'TST400', amt: 400, fee: 60, total: 460, couponCode: undefined },
        { code: 'TST200', amt: 0, fee: 0, total: 0, couponCode: 'FREE100' },
      ];
      for (const c of cases) {
        const res = await api('/api/store/checkout/quote', {
          method: 'POST',
          body: {
            items: [{ productCode: c.code, quantity: 1 }],
            deliveryMethodCode: 'normal_sharing',
            ...(c.couponCode ? { couponCode: c.couponCode } : {}),
            serviceFee: 0, // malicious client override must be ignored
          },
        });
        assert.equal(res.status, 200, `Quote failed for ${c.code}: ${JSON.stringify(res.data)}`);
        assert.equal(res.data.transactionAmount, c.amt);
        assert.equal(res.data.serviceFee, c.fee, `Fee mismatch for amount ${c.amt}`);
        assert.equal(res.data.finalTotal, c.total, `Final total mismatch for amount ${c.amt}`);
        assert.equal(res.data.serviceChargeNotice, expectedNotice);
      }

      // Admin updates percent & cap -> notice auto-regenerates
      const upd = await api('/api/admin/settings/service-charge', {
        method: 'PUT',
        token: adminToken,
        body: { enabled: true, percent: 10, capRupees: 50, noticeText: '' },
      });
      assert.equal(upd.status, 200, `Update service charge failed: ${JSON.stringify(upd.data)}`);
      assert.equal(upd.data.noticeText, 'A 10% service fee applies to all orders, capped at a maximum of ₹50.');

      const q10 = await api('/api/store/checkout/quote', {
        method: 'POST',
        body: { items: [{ productCode: 'TST300', quantity: 1 }], deliveryMethodCode: 'normal_sharing' },
      });
      assert.equal(q10.data.serviceFee, 30);

      // Admin switches OFF -> fee 0
      const off = await api('/api/admin/settings/service-charge', {
        method: 'PUT',
        token: adminToken,
        body: { enabled: false, percent: 20, capRupees: 60 },
      });
      assert.equal(off.status, 200);
      const qOff = await api('/api/store/checkout/quote', {
        method: 'POST',
        body: { items: [{ productCode: 'TST300', quantity: 1 }], deliveryMethodCode: 'normal_sharing' },
      });
      assert.equal(qOff.data.serviceFee, 0);

      // Admin sets custom notice text & restores 20% cap ₹60
      const custom = await api('/api/admin/settings/service-charge', {
        method: 'PUT',
        token: adminToken,
        body: { enabled: true, percent: 15, capRupees: 75, noticeText: 'Custom fee policy applies.' },
      });
      assert.equal(custom.data.noticeText, 'Custom fee policy applies.');

      // Restore default 20%, cap ₹60, ON
      await api('/api/admin/settings/service-charge', {
        method: 'PUT',
        token: adminToken,
        body: { enabled: true, percent: 20, capRupees: 60, resetNoticeToDefault: true },
      });
      const qRestored = await api('/api/store/checkout/quote', {
        method: 'POST',
        body: { items: [{ productCode: 'TST300', quantity: 1 }], deliveryMethodCode: 'normal_sharing' },
      });
      assert.equal(qRestored.data.serviceFee, 60);
      assert.equal(qRestored.data.serviceChargeNotice, expectedNotice);
    });

    // 6. Guest checkout -> NV-ORD-000001-PA-000000000 & intl_customer_code NULL
    let guestOrderNumber = '';
    await test('6. Guest checkout gets NV-ORD-000001-PA-000000000 and NULL intl_customer_code', async () => {
      const res = await api('/api/store/checkout', {
        method: 'POST',
        body: {
          customerName: 'Guest Buyer',
          customerEmail: 'guestbuyer@example.test',
          customerPhone: '9800000001',
          paymentMethod: 'UPI',
          deliveryMethodCode: 'normal_sharing',
          consent: { accepted: true, noticeVersion: '1.0', marketingOptIn: false },
          items: [{ productCode: 'TST200', quantity: 1 }],
          clientRequestId: 'req-guest-1',
        },
      });
      assert.equal(res.status, 201, `Guest checkout failed: ${JSON.stringify(res.data)}`);
      guestOrderNumber = res.data.orderNumber;
      assert.equal(res.data.orderNumber, 'NV-ORD-000001-PA-000000000');
      assert.equal(res.data.invoiceNumber, 'NV-ORD-000001-PA-000000000');
      assert.equal(res.data.customerCode, null);
      assert.equal(res.data.serviceFee, 40);
      assert.equal(res.data.finalTotal, 240);

      const guestRow = db.prepare('SELECT intl_customer_code FROM customers WHERE LOWER(email) = ?').get('guestbuyer@example.test');
      assert.equal(guestRow.intl_customer_code, null);
    });

    // 7. Admin creates subscription plan; guest blocked with 401
    let planId = '';
    await test('7. Admin creates plan; guest subscription checkout rejected with 401', async () => {
      const createPlan = await api('/api/admin/subscriptions/plans', {
        method: 'POST',
        token: adminToken,
        body: {
          name: 'Monthly Creator Pass',
          description: 'Priority editing turnaround for 30 days',
          priceRupees: 300,
          periodDays: 30,
          isActive: true,
        },
      });
      assert.equal(createPlan.status, 201, `Create plan failed: ${JSON.stringify(createPlan.data)}`);
      planId = createPlan.data.plan.id;

      const guestSub = await api('/api/store/checkout', {
        method: 'POST',
        body: {
          customerName: 'Guest Sub',
          customerEmail: 'guestsub@example.test',
          deliveryMethodCode: 'normal_sharing',
          consent: { accepted: true, noticeVersion: '1.0' },
          items: [{ itemType: 'subscription', planId, quantity: 1 }],
        },
      });
      assert.equal(guestSub.status, 401, `Expected 401 for guest subscription, got ${guestSub.status}`);
    });

    // 8. Signed-in customer buys subscription -> pending, 001-SUBSC-NV, token 001, then admin records payment -> active + Novo Points
    let sub1Id = '';
    let sub1OrderId = '';
    const cust1Digits = custCodes[0].replace('INT-PA-', '');
    await test('8. Signed-in subscription purchase creates pending 001-SUBSC-NV / token 001 and activates on full payment', async () => {
      const buy = await api('/api/store/checkout', {
        method: 'POST',
        customerToken: custTokens[0],
        body: {
          customerName: 'Test Creator 1',
          customerEmail: 'creator1@example.test',
          paymentMethod: 'UPI',
          deliveryMethodCode: 'normal_sharing',
          consent: { accepted: true, noticeVersion: '1.0' },
          items: [{ itemType: 'subscription', planId, quantity: 1 }],
          clientRequestId: 'req-sub-1',
        },
      });
      assert.equal(buy.status, 201, `Sub purchase failed: ${JSON.stringify(buy.data)}`);
      assert.equal(buy.data.orderNumber, `NV-ORD-000002-PA-${cust1Digits}`);
      assert.equal(buy.data.invoiceNumber, `NV-ORD-000002-PA-${cust1Digits}`);
      assert.equal(buy.data.customerCode, custCodes[0]);
      assert.equal(buy.data.serviceFee, 60);
      assert.equal(buy.data.finalTotal, 360);
      assert.equal(buy.data.subscriptions.length, 1);
      assert.equal(buy.data.subscriptions[0].subscriptionCode, '001-SUBSC-NV');
      assert.equal(buy.data.subscriptions[0].tokenNumber, '001');
      assert.equal(buy.data.subscriptions[0].status, 'pending');
      sub1OrderId = buy.data.orderId;

      const pay = await api(`/api/admin/orders/${sub1OrderId}/payments`, {
        method: 'POST',
        token: adminToken,
        body: { amount: 360, method: 'UPI', reference: 'UTR-SUB-001' },
      });
      assert.equal(pay.status, 201, `Payment failed: ${JSON.stringify(pay.data)}`);
      assert.equal(pay.data.orderPaymentStatus, 'paid');
      assert.ok(pay.data.pointsCredited > 0, 'Expected Novo Points credited on paid order');
      assert.equal(pay.data.activatedSubscriptions.length, 1);

      const mySubs = await api('/api/customer/subscriptions', { customerToken: custTokens[0] });
      assert.equal(mySubs.status, 200);
      assert.equal(mySubs.data.subscriptions.length, 1);
      const s1 = mySubs.data.subscriptions[0];
      sub1Id = s1.id;
      assert.equal(s1.displayStatus, 'active');
      assert.ok(s1.startsAt && s1.endsAt);
      const diffDays = Math.round((new Date(s1.endsAt).getTime() - new Date(s1.startsAt).getTime()) / 86400000);
      assert.equal(diffDays, 30);
    });

    // 9. Renewing / buying again -> 002-SUBSC-NV, token 002, new invoice, SAME customer code
    await test('9. Buying subscription again creates 002-SUBSC-NV, token 002, new invoice, same customer code', async () => {
      const buy2 = await api('/api/store/checkout', {
        method: 'POST',
        customerToken: custTokens[0],
        body: {
          customerName: 'Test Creator 1',
          customerEmail: 'creator1@example.test',
          paymentMethod: 'UPI',
          deliveryMethodCode: 'normal_sharing',
          consent: { accepted: true, noticeVersion: '1.0' },
          items: [{ itemType: 'subscription', planId, quantity: 1 }],
          clientRequestId: 'req-sub-2',
        },
      });
      assert.equal(buy2.status, 201);
      assert.equal(buy2.data.orderNumber, `NV-ORD-000003-PA-${cust1Digits}`);
      assert.equal(buy2.data.customerCode, custCodes[0]);
      assert.equal(buy2.data.subscriptions[0].subscriptionCode, '002-SUBSC-NV');
      assert.equal(buy2.data.subscriptions[0].tokenNumber, '002');
    });

    // 10. Read-time expired calculation
    await test('10. Active subscription with past ends_at reports displayStatus=expired on read', async () => {
      db.prepare("UPDATE subscriptions SET ends_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(sub1Id);
      const mySubs = await api('/api/customer/subscriptions', { customerToken: custTokens[0] });
      const target = mySubs.data.subscriptions.find((s) => s.id === sub1Id);
      assert.equal(target.displayStatus, 'expired');

      const adminExpired = await api('/api/admin/subscriptions?status=expired', { token: adminToken });
      assert.equal(adminExpired.status, 200);
      assert.ok(adminExpired.data.subscriptions.some((s) => s.id === sub1Id && s.displayStatus === 'expired'));
    });

    // 11. Two simultaneous checkouts produce distinct invoice numbers, subscription codes, token numbers
    await test('11. Simultaneous subscription checkouts produce distinct sequential IDs', async () => {
      const [cA, cB] = await Promise.all([
        api('/api/store/checkout', {
          method: 'POST',
          customerToken: custTokens[1],
          body: {
            customerName: 'Test Creator 2',
            customerEmail: 'creator2@example.test',
            deliveryMethodCode: 'normal_sharing',
            consent: { accepted: true, noticeVersion: '1.0' },
            items: [{ itemType: 'subscription', planId, quantity: 1 }],
            clientRequestId: 'req-race-a',
          },
        }),
        api('/api/store/checkout', {
          method: 'POST',
          customerToken: custTokens[2],
          body: {
            customerName: 'Test Creator 3',
            customerEmail: 'creator3@example.test',
            deliveryMethodCode: 'normal_sharing',
            consent: { accepted: true, noticeVersion: '1.0' },
            items: [{ itemType: 'subscription', planId, quantity: 1 }],
            clientRequestId: 'req-race-b',
          },
        }),
      ]);
      assert.equal(cA.status, 201);
      assert.equal(cB.status, 201);
      assert.notEqual(cA.data.invoiceNumber, cB.data.invoiceNumber);
      assert.notEqual(cA.data.subscriptions[0].subscriptionCode, cB.data.subscriptions[0].subscriptionCode);
      assert.notEqual(cA.data.subscriptions[0].tokenNumber, cB.data.subscriptions[0].tokenNumber);
    });

    // 12. Old orders still open & searchable; admin searches customers/orders by INT-PA-...; CSV formula neutralization
    await test('12. Old orders searchable, INT-PA search works, CSV export neutralizes formula cells', async () => {
      const oldOrdRes = await api(`/api/admin/orders?search=${encodeURIComponent(oldOrder.order_number)}`, { token: adminToken });
      assert.equal(oldOrdRes.status, 200);
      assert.ok(oldOrdRes.data.orders.some((o) => o.id === oldOrder.id));

      const oldDetail = await api(`/api/admin/orders/${oldOrder.id}`, { token: adminToken });
      assert.equal(oldDetail.status, 200);

      const custSearch = await api(`/api/admin/customers?search=${encodeURIComponent(custCodes[0])}`, { token: adminToken });
      assert.equal(custSearch.status, 200);
      assert.ok(custSearch.data.customers.some((c) => c.intl_customer_code === custCodes[0]));

      const ordSearch = await api(`/api/admin/orders?search=${encodeURIComponent(custCodes[0])}`, { token: adminToken });
      assert.equal(ordSearch.status, 200);
      assert.ok(ordSearch.data.orders.length >= 2);

      // Inject formula-like name in temp DB to verify neutralization
      db.prepare("UPDATE customers SET full_name = '=SUM(1,2)' WHERE id = ?").run(
        db.prepare('SELECT id FROM customers WHERE intl_customer_code = ?').get(custCodes[0]).id
      );
      const csvRes = await api('/api/admin/subscriptions/export', { token: adminToken });
      assert.equal(csvRes.status, 200);
      assert.ok(String(csvRes.headers.get('content-type') || '').includes('text/csv'));
      assert.ok(csvRes.text.includes("'=SUM(1,2)"), `Expected formula neutralization in CSV, got:\n${csvRes.text}`);
      assert.ok(guestOrderNumber.startsWith('NV-ORD-'));
    });
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
    await stopServer(srv?.child);
    try {
      fs.rmSync(TEMP_DIR, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nSummary: ${passed} passed, ${failed} failed (total ${results.length})`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
