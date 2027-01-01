import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema.ts';
import { formatCustomerCode } from '../utils/codes.ts';
import {
  DEFAULT_SERVICE_CHARGE_CAP_RUPEES,
  DEFAULT_SERVICE_CHARGE_NOTICE,
  DEFAULT_SERVICE_CHARGE_PERCENT,
} from '../config/serviceCharge.ts';

let dbInstance: DatabaseSync | null = null;
let openedDbPath: string | null = null;

function resolveDbPath(): string {
  const custom = process.env.NOVO_DB_PATH?.trim();
  if (custom) {
    return path.resolve(custom);
  }
  return path.join(path.resolve(process.cwd(), 'data'), 'novostore.db');
}

export function nextSequentialCounter(tx: DatabaseSync, counterName: string): number {
  tx.prepare('INSERT OR IGNORE INTO counters (name, value) VALUES (?, 0)').run(counterName);
  const row = tx
    .prepare('UPDATE counters SET value = value + 1 WHERE name = ? RETURNING value')
    .get(counterName) as { value: number } | undefined;
  return Number(row?.value || 1);
}

export function getDb(): DatabaseSync {
  const dbPath = resolveDbPath();
  if (dbInstance && openedDbPath === dbPath) return dbInstance;

  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors on re-open
    }
    dbInstance = null;
    openedDbPath = null;
  }

  const dataDir = path.dirname(dbPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);

  // Enable strict foreign key integrity and tuned WAL concurrency
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA temp_store = MEMORY;');
  db.exec('PRAGMA cache_size = -16000;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  // Execute DDL schema
  db.exec(SCHEMA_SQL);

  // Idempotent migration for existing databases adding Grade & Designation Code fields
  const empCols = db.prepare('PRAGMA table_info(employees)').all() as Array<{ name: string }>;
  const colNames = new Set(empCols.map((c) => c.name));
  if (!colNames.has('grade')) {
    db.exec("ALTER TABLE employees ADD COLUMN grade TEXT NOT NULL DEFAULT 'D';");
  }
  if (!colNames.has('designation_code')) {
    db.exec("ALTER TABLE employees ADD COLUMN designation_code TEXT DEFAULT '';");
  }

  // Idempotent migration for optimistic locking version columns
  for (const tbl of ['products', 'inventory', 'orders']) {
    const tblCols = db.prepare(`PRAGMA table_info(${tbl})`).all() as Array<{ name: string }>;
    if (!tblCols.some((c) => c.name === 'version')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN version INTEGER NOT NULL DEFAULT 1;`);
    }
  }

  // Idempotent migration for real-time attendance duration tracking
  const attCols = db.prepare('PRAGMA table_info(employee_attendance)').all() as Array<{ name: string }>;
  const attColNames = new Set(attCols.map((c) => c.name));
  if (!attColNames.has('check_in_at')) {
    db.exec("ALTER TABLE employee_attendance ADD COLUMN check_in_at TEXT DEFAULT '';");
  }
  if (!attColNames.has('check_out_at')) {
    db.exec("ALTER TABLE employee_attendance ADD COLUMN check_out_at TEXT DEFAULT '';");
  }
  if (!attColNames.has('accumulated_seconds')) {
    db.exec('ALTER TABLE employee_attendance ADD COLUMN accumulated_seconds INTEGER NOT NULL DEFAULT 0;');
  }
  if (!attColNames.has('shift_extended')) {
    db.exec('ALTER TABLE employee_attendance ADD COLUMN shift_extended INTEGER NOT NULL DEFAULT 0;');
  }
  if (!attColNames.has('paused_by_logout')) {
    db.exec('ALTER TABLE employee_attendance ADD COLUMN paused_by_logout INTEGER NOT NULL DEFAULT 0;');
  }

  // Remove synthetic placeholder attendance rows so metrics reflect actual live check-ins
  db.exec("DELETE FROM employee_attendance WHERE notes = 'Checked in on studio workspace' AND (check_in_at IS NULL OR check_in_at = '');");

  // Idempotent migration for billing_invoices storefront billing summary columns
  const binvCols = db.prepare('PRAGMA table_info(billing_invoices)').all() as Array<{ name: string }>;
  const binvColNames = new Set(binvCols.map((c) => c.name));
  if (!binvColNames.has('gross_subtotal')) {
    db.exec('ALTER TABLE billing_invoices ADD COLUMN gross_subtotal REAL NOT NULL DEFAULT 0;');
  }
  if (!binvColNames.has('catalog_discount')) {
    db.exec('ALTER TABLE billing_invoices ADD COLUMN catalog_discount REAL NOT NULL DEFAULT 0;');
  }
  if (!binvColNames.has('service_fee')) {
    db.exec('ALTER TABLE billing_invoices ADD COLUMN service_fee REAL NOT NULL DEFAULT 0;');
  }
  if (!binvColNames.has('service_fee_code')) {
    db.exec("ALTER TABLE billing_invoices ADD COLUMN service_fee_code TEXT NOT NULL DEFAULT '';");
  }
  if (!binvColNames.has('round_off')) {
    db.exec('ALTER TABLE billing_invoices ADD COLUMN round_off REAL NOT NULL DEFAULT 0;');
  }

  // Idempotent migration for orders delivery + idempotency columns
  const ordCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  const ordColNames = new Set(ordCols.map((c) => c.name));
  if (!ordColNames.has('delivery_method_code')) {
    db.exec("ALTER TABLE orders ADD COLUMN delivery_method_code TEXT DEFAULT '';");
  }
  if (!ordColNames.has('delivery_option_code')) {
    db.exec("ALTER TABLE orders ADD COLUMN delivery_option_code TEXT DEFAULT '';");
  }
  if (!ordColNames.has('delivery_method_name')) {
    db.exec("ALTER TABLE orders ADD COLUMN delivery_method_name TEXT DEFAULT '';");
  }
  if (!ordColNames.has('delivery_option_label')) {
    db.exec("ALTER TABLE orders ADD COLUMN delivery_option_label TEXT DEFAULT '';");
  }
  if (!ordColNames.has('client_request_id')) {
    db.exec("ALTER TABLE orders ADD COLUMN client_request_id TEXT DEFAULT '';");
  }

  // Idempotent migration for invoices delivery display columns
  const invCols = db.prepare('PRAGMA table_info(invoices)').all() as Array<{ name: string }>;
  const invColNames = new Set(invCols.map((c) => c.name));
  if (!invColNames.has('delivery_method_name')) {
    db.exec("ALTER TABLE invoices ADD COLUMN delivery_method_name TEXT DEFAULT '';");
  }
  if (!invColNames.has('delivery_option_label')) {
    db.exec("ALTER TABLE invoices ADD COLUMN delivery_option_label TEXT DEFAULT '';");
  }

  // Idempotent migration for storefront order Novo Points linkage
  const nptCols = db.prepare('PRAGMA table_info(novo_point_transactions)').all() as Array<{ name: string }>;
  const nptColNames = new Set(nptCols.map((c) => c.name));
  if (!nptColNames.has('order_id')) {
    db.exec('ALTER TABLE novo_point_transactions ADD COLUMN order_id TEXT;');
  }

  // Run 2 additive columns: international customer code, service charge snapshots, item_type, subscription refs
  const custCols = db.prepare('PRAGMA table_info(customers)').all() as Array<{ name: string }>;
  if (!custCols.some((c) => c.name === 'intl_customer_code')) {
    db.exec('ALTER TABLE customers ADD COLUMN intl_customer_code TEXT;');
  }

  const ordColsAfter = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  const ordColSet = new Set(ordColsAfter.map((c) => c.name));
  if (!ordColSet.has('customer_ref_code')) {
    db.exec("ALTER TABLE orders ADD COLUMN customer_ref_code TEXT DEFAULT '';");
  }
  if (!ordColSet.has('service_charge_notice')) {
    db.exec("ALTER TABLE orders ADD COLUMN service_charge_notice TEXT DEFAULT '';");
  }
  if (!ordColSet.has('service_charge_percent')) {
    db.exec('ALTER TABLE orders ADD COLUMN service_charge_percent REAL DEFAULT 0;');
  }
  if (!ordColSet.has('service_charge_cap')) {
    db.exec('ALTER TABLE orders ADD COLUMN service_charge_cap REAL DEFAULT 0;');
  }
  if (!ordColSet.has('order_type')) {
    db.exec("ALTER TABLE orders ADD COLUMN order_type TEXT NOT NULL DEFAULT 'store';");
  }

  const oiCols = db.prepare('PRAGMA table_info(order_items)').all() as Array<{ name: string }>;
  if (!oiCols.some((c) => c.name === 'item_type')) {
    db.exec("ALTER TABLE order_items ADD COLUMN item_type TEXT NOT NULL DEFAULT 'product';");
  }

  const invColsAfter = db.prepare('PRAGMA table_info(invoices)').all() as Array<{ name: string }>;
  const invColSet = new Set(invColsAfter.map((c) => c.name));
  if (!invColSet.has('customer_ref_code')) {
    db.exec("ALTER TABLE invoices ADD COLUMN customer_ref_code TEXT DEFAULT '';");
  }
  if (!invColSet.has('service_charge_notice')) {
    db.exec("ALTER TABLE invoices ADD COLUMN service_charge_notice TEXT DEFAULT '';");
  }
  if (!invColSet.has('subscription_code')) {
    db.exec("ALTER TABLE invoices ADD COLUMN subscription_code TEXT DEFAULT '';");
  }
  if (!invColSet.has('token_number')) {
    db.exec("ALTER TABLE invoices ADD COLUMN token_number TEXT DEFAULT '';");
  }

  // Post-migration indexes referencing newly added columns
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_client_req ON orders(client_request_id) WHERE client_request_id != '';");
  db.exec('CREATE INDEX IF NOT EXISTS idx_novo_pts_order ON novo_point_transactions(order_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_consents_order ON customer_consents(order_id);');
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_intl_code ON customers(intl_customer_code) WHERE intl_customer_code IS NOT NULL AND intl_customer_code != '';");
  db.exec('CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON subscriptions(customer_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_subscriptions_order ON subscriptions(order_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);');

  // Seed monotonic counters safely without touching existing order/invoice numbers
  const existingOrdCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number })?.c || 0;
  const existingInvCount = (db.prepare('SELECT COUNT(*) as c FROM invoices').get() as { c: number })?.c || 0;
  db.prepare('INSERT OR IGNORE INTO counters (name, value) VALUES (?, ?)').run('order_number', Math.max(100, existingOrdCount));
  db.prepare('INSERT OR IGNORE INTO counters (name, value) VALUES (?, ?)').run('invoice_number', Math.max(100, existingInvCount));
  db.prepare('INSERT OR IGNORE INTO counters (name, value) VALUES (?, 0)').run('customer_code');
  db.prepare('INSERT OR IGNORE INTO counters (name, value) VALUES (?, 0)').run('subscription_code');
  db.prepare('INSERT OR IGNORE INTO counters (name, value) VALUES (?, 0)').run('token_number');
  db.prepare('INSERT OR IGNORE INTO counters (name, value) VALUES (?, 0)').run('invoice_seq');

  // Seed delivery methods (Normal Sharing = FREE; others start unpriced = NULL)
  const insMethod = db.prepare(`
    INSERT OR IGNORE INTO delivery_methods (
      id, code, name, description, conditions_text, badge_text, price_paise, is_active, requires_address, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insMethod.run(
    'deliv_normal_sharing',
    'normal_sharing',
    'Normal Sharing',
    'Standard digital delivery via direct studio link or email.',
    'Digital files sent when ready.',
    'Digital',
    0,
    1,
    0,
    1
  );
  insMethod.run(
    'deliv_pendrive',
    'pendrive',
    'Pendrive',
    'Physical USB drive with your master exports shipped to your address.',
    'Requires delivery street address, city, state and PIN.',
    'Physical Media',
    null,
    1,
    1,
    2
  );
  insMethod.run(
    'deliv_google_drive',
    'google_drive',
    'Google Drive',
    'Private high-speed Google Drive folder shared with your email.',
    'Hosted in a private Google Drive folder.',
    'Cloud Folder',
    null,
    1,
    0,
    3
  );
  insMethod.run(
    'deliv_terabox',
    'terabox',
    'TeraBox',
    'Cloud archive vault hosted on TeraBox.',
    'Choose 2 years or Lifetime hosting duration.',
    'Cloud Archive',
    null,
    1,
    0,
    4
  );

  // Seed TeraBox sub-options (NULL = inherits method price when unpriced)
  const insOpt = db.prepare(`
    INSERT OR IGNORE INTO delivery_method_options (id, method_code, option_code, label, price_paise, is_active, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insOpt.run('opt_terabox_2y', 'terabox', '2_years', '2 years', null, 1, 1);
  insOpt.run('opt_terabox_life', 'terabox', 'lifetime', 'Lifetime', null, 1, 2);

  // Seed checkout/legal defaults without overwriting customized settings
  const insSetting = db.prepare(`
    INSERT OR IGNORE INTO system_settings (setting_key, setting_value, category)
    VALUES (?, ?, ?)
  `);
  insSetting.run(
    'payment_pending_message',
    'Your order is placed. Payment is pending. We will contact you with payment details.',
    'general'
  );
  insSetting.run('legal_review_done', 'false', 'legal');
  insSetting.run('legal_notice_version', '1.0', 'legal');
  insSetting.run('legal_grievance_email', 'debangsuchakraborty382@gmail.com', 'legal');
  insSetting.run(
    'legal_retention_contact',
    'kept until the purpose is served or you ask us to delete them',
    'legal'
  );
  insSetting.run(
    'legal_retention_orders',
    'kept for the period required by Indian tax and accounting law',
    'legal'
  );

  // Run 2 default service charge settings (enabled ON, 20%, cap Rs 60)
  insSetting.run('service_charge_enabled', 'true', 'service_charge');
  insSetting.run('service_charge_percent', String(DEFAULT_SERVICE_CHARGE_PERCENT), 'service_charge');
  insSetting.run('service_charge_cap_rupees', String(DEFAULT_SERVICE_CHARGE_CAP_RUPEES), 'service_charge');
  insSetting.run('service_charge_notice_text', DEFAULT_SERVICE_CHARGE_NOTICE, 'service_charge');
  insSetting.run('service_charge_notice_custom', 'false', 'service_charge');

  // Hidden system placeholder product for subscription order_items FK integrity (never shown in storefront)
  db.prepare(`
    INSERT OR IGNORE INTO products (
      id, product_code, sku, barcode, name, slug, short_description, detailed_description,
      regular_price, sale_price, discount_pct, category_id, collection_id, brand,
      tags_json, attributes_json, status, is_service, view_count
    ) VALUES (
      'prod_sys_subscription', 'SYS-SUBSCRIPTION', 'SYS-SUBSCRIPTION', '',
      'Subscription Plan', 'sys-subscription',
      'Internal system reference for subscription orders.',
      'Internal system reference for subscription orders.',
      0, 0, 0, NULL, NULL, 'Novo Productions',
      '["System"]', '{"systemPlaceholder":true}', 'unpublished', 1, 0
    )
  `).run();

  ensureCustomerCodeBackfill(db);

  dbInstance = db;
  openedDbPath = dbPath;
  return db;
}

/**
 * One-time atomic backfill of intl_customer_code for pre-existing customers ordered by creation date.
 * Never overwrites legacy customer_code and never backfills future guest checkouts after flag is set.
 */
export function ensureCustomerCodeBackfill(db: DatabaseSync): void {
  const backfillFlag = db
    .prepare("SELECT setting_value FROM system_settings WHERE setting_key = 'customer_code_backfill_done'")
    .get() as { setting_value: string } | undefined;
  const totalCustomers = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number })?.c || 0;

  if (backfillFlag?.setting_value === 'true' || totalCustomers === 0) return;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const existingRows = db
      .prepare(
        `SELECT id, intl_customer_code
         FROM customers
         ORDER BY created_at ASC, rowid ASC`
      )
      .all() as Array<{ id: string; intl_customer_code: string | null }>;

    let maxSeq = 0;
    const updStmt = db.prepare('UPDATE customers SET intl_customer_code = ? WHERE id = ?');
    for (const row of existingRows) {
      const cur = String(row.intl_customer_code || '').trim();
      const match = cur.match(/^INT-PA-(\d+)$/);
      if (match && match[1]) {
        const parsed = Number(match[1]);
        if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    }

    for (const row of existingRows) {
      if (!row.intl_customer_code || !String(row.intl_customer_code).trim()) {
        maxSeq += 1;
        updStmt.run(formatCustomerCode(maxSeq), row.id);
      }
    }

    const curCounter = (
      db.prepare("SELECT value FROM counters WHERE name = 'customer_code'").get() as { value: number } | undefined
    )?.value || 0;
    if (maxSeq > Number(curCounter)) {
      db.prepare("UPDATE counters SET value = ? WHERE name = 'customer_code'").run(maxSeq);
    }

    db.prepare(`
      INSERT INTO system_settings (setting_key, setting_value, category)
      VALUES ('customer_code_backfill_done', 'true', 'system')
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = 'true'
    `).run();
    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

/**
 * Runs an atomic database transaction. Automatically rolls back if any error occurs.
 */
export function runTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback errors
    }
    throw err;
  }
}
