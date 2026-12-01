import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema.ts';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'novostore.db');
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

  dbInstance = db;
  return db;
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
