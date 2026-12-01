import { getDb } from '../db/database.ts';
import { generateId } from './crypto.ts';

export interface AuditLogInput {
  employeeId?: string | null;
  employeeCode?: string;
  action: string;
  module: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export function logAuditEvent(input: AuditLogInput): void {
  try {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO audit_logs (
        id, employee_id, employee_code, action, module, target_type, target_id, details_json, ip_address
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      generateId('aud'),
      input.employeeId || null,
      input.employeeCode || 'SYSTEM',
      input.action,
      input.module,
      input.targetType || '',
      input.targetId || '',
      JSON.stringify(input.details || {}),
      input.ipAddress || ''
    );
  } catch (err) {
    console.warn('[AuditLog] Failed to write log entry:', err);
  }
}
