import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/database.ts';
import { parseCookies, verifySignedSessionToken } from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';

export interface AuthenticatedEmployee {
  id: string;
  employeeCode: string;
  fullName: string;
  avatarUrl: string;
  designation: string;
  grade: string;
  designationCode: string;
  department: string;
  email: string;
  contactNumber: string;
  dateOfJoining: string;
  employmentStatus: string;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  workResponsibilities: string;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: Array<{ id: string; slug: string; name: string }>;
  permissions: string[];
  isSuperAdmin: boolean;
  sessionId: string;
}

export interface AuthenticatedCustomerUser {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  customerId: string | null;
  customerCode: string | null;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      adminEmployee?: AuthenticatedEmployee;
      customerUser?: AuthenticatedCustomerUser;
    }
  }
}

interface PermCacheEntry {
  roles: Array<{ id: string; slug: string; name: string }>;
  permissions: string[];
  isSuperAdmin: boolean;
  expiresAt: number;
}

const PERM_CACHE_TTL_MS = 10_000;
const permCache = new Map<string, PermCacheEntry>();

export function invalidatePermissionCache(employeeId?: string): void {
  if (employeeId) {
    permCache.delete(employeeId);
  } else {
    permCache.clear();
  }
}

export function loadEmployeePermissions(employeeId: string): {
  roles: Array<{ id: string; slug: string; name: string }>;
  permissions: string[];
  isSuperAdmin: boolean;
} {
  const now = Date.now();
  const cached = permCache.get(employeeId);
  if (cached && cached.expiresAt > now) {
    return {
      roles: cached.roles,
      permissions: cached.permissions,
      isSuperAdmin: cached.isSuperAdmin,
    };
  }

  const db = getDb();
  const roles = db
    .prepare(`
      SELECT r.id, r.slug, r.name
      FROM roles r
      INNER JOIN employee_roles er ON er.role_id = r.id
      WHERE er.employee_id = ?
    `)
    .all(employeeId) as Array<{ id: string; slug: string; name: string }>;

  const isSuperAdmin = roles.some((r) => r.slug === 'super_admin');

  const rolePermRows = db
    .prepare(`
      SELECT DISTINCT p.code
      FROM permissions p
      INNER JOIN role_permissions rp ON rp.permission_id = p.id
      INNER JOIN employee_roles er ON er.role_id = rp.role_id
      WHERE er.employee_id = ?
    `)
    .all(employeeId) as Array<{ code: string }>;

  const permSet = new Set<string>(rolePermRows.map((r) => r.code));

  // Apply per-employee explicit overrides (granted = 1 adds, granted = 0 revokes)
  const overrideRows = db
    .prepare(`
      SELECT p.code, ecp.granted
      FROM employee_custom_permissions ecp
      INNER JOIN permissions p ON p.id = ecp.permission_id
      WHERE ecp.employee_id = ?
    `)
    .all(employeeId) as Array<{ code: string; granted: number }>;

  for (const ov of overrideRows) {
    if (ov.granted === 1) permSet.add(ov.code);
    else permSet.delete(ov.code);
  }

  const result = {
    roles,
    permissions: Array.from(permSet),
    isSuperAdmin,
  };
  permCache.set(employeeId, { ...result, expiresAt: now + PERM_CACHE_TTL_MS });
  return result;
}

/**
 * In-memory sliding-window IP rate limiter for sensitive authentication endpoints.
 */
export function createRateLimiter(opts: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message?: string;
}) {
  const buckets = new Map<string, number[]>();
  let opsSincePrune = 0;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${opts.keyPrefix}:${ip}`;

    const timestamps = (buckets.get(key) || []).filter((ts) => ts > cutoff);
    if (timestamps.length >= opts.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + opts.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: opts.message || `Too many requests. Please wait ${retryAfterSec}s before retrying.`,
      });
      return;
    }

    timestamps.push(now);
    buckets.set(key, timestamps);

    opsSincePrune += 1;
    if (opsSincePrune >= 200) {
      opsSincePrune = 0;
      for (const [k, list] of buckets.entries()) {
        const fresh = list.filter((ts) => ts > cutoff);
        if (fresh.length === 0) buckets.delete(k);
        else buckets.set(k, fresh);
      }
    }

    next();
  };
}

function isSafeCookieMutationOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;
  const hostHeader = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!hostHeader) return true;
  const expectedHost = hostHeader.split(',')[0].trim().toLowerCase();

  if (typeof originHeader === 'string' && originHeader) {
    try {
      return new URL(originHeader).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  if (typeof refererHeader === 'string' && refererHeader) {
    try {
      return new URL(refererHeader).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  return true;
}

function extractAdminToken(req: Request): { token: string | null; viaCookieOnly: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookieOnly: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.novo_admin_session) {
    return { token: cookies.novo_admin_session, viaCookieOnly: true };
  }
  return { token: null, viaCookieOnly: false };
}

function extractCustomerToken(req: Request): { token: string | null; viaCookieOnly: boolean } {
  const custHeader = req.headers['x-customer-token'];
  if (typeof custHeader === 'string' && custHeader.trim()) {
    return { token: custHeader.trim(), viaCookieOnly: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.novo_customer_session) {
    return { token: cookies.novo_customer_session, viaCookieOnly: true };
  }
  return { token: null, viaCookieOnly: false };
}

/**
 * Mandatory Backend Gate for ALL /api/admin/* endpoints (except login/lookup).
 * Independently verifies HMAC signature, active DB session, and active employee status.
 */
export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const { token, viaCookieOnly } = extractAdminToken(req);
  if (viaCookieOnly && !isSafeCookieMutationOrigin(req)) {
    res.status(403).json({ error: 'Cross-site cookie mutation rejected.' });
    return;
  }
  const verified = verifySignedSessionToken(token, 'admin');
  if (!verified.valid || !verified.tokenHash) {
    res.status(401).json({ error: 'Unauthorized: Valid administrative session required.' });
    return;
  }

  const db = getDb();
  const sessionRow = db
    .prepare(`
      SELECT s.id as session_id, s.employee_id, s.expires_at, s.revoked,
             e.employee_code, e.full_name, e.avatar_url, e.designation, e.grade, e.designation_code, e.department,
             e.email, e.contact_number, e.date_of_joining, e.employment_status,
             e.reporting_manager_id, e.work_responsibilities, e.mfa_enabled,
             e.last_login_at, e.created_at,
             mgr.full_name as reporting_manager_name
      FROM admin_sessions s
      INNER JOIN employees e ON e.id = s.employee_id
      LEFT JOIN employees mgr ON mgr.id = e.reporting_manager_id
      WHERE s.token_hash = ?
    `)
    .get(verified.tokenHash) as Record<string, unknown> | undefined;

  if (!sessionRow) {
    res.status(401).json({ error: 'Unauthorized: Session not recognized.' });
    return;
  }

  if (Number(sessionRow.revoked) === 1 || new Date(String(sessionRow.expires_at)).getTime() <= Date.now()) {
    res.status(401).json({ error: 'Session expired or revoked. Please log in again.' });
    return;
  }

  if (sessionRow.employment_status !== 'active') {
    res.status(403).json({
      error: `Access denied: Employee account status is "${sessionRow.employment_status}".`,
    });
    return;
  }

  const empId = String(sessionRow.employee_id);
  const { roles, permissions, isSuperAdmin } = loadEmployeePermissions(empId);

  req.adminEmployee = {
    id: empId,
    employeeCode: String(sessionRow.employee_code),
    fullName: String(sessionRow.full_name),
    avatarUrl: String(sessionRow.avatar_url || ''),
    designation: String(sessionRow.designation),
    grade: String(sessionRow.grade || 'D'),
    designationCode: String(sessionRow.designation_code || ''),
    department: String(sessionRow.department),
    email: String(sessionRow.email),
    contactNumber: String(sessionRow.contact_number || ''),
    dateOfJoining: String(sessionRow.date_of_joining),
    employmentStatus: String(sessionRow.employment_status),
    reportingManagerId: sessionRow.reporting_manager_id ? String(sessionRow.reporting_manager_id) : null,
    reportingManagerName: sessionRow.reporting_manager_name ? String(sessionRow.reporting_manager_name) : null,
    workResponsibilities: String(sessionRow.work_responsibilities || ''),
    mfaEnabled: Number(sessionRow.mfa_enabled) === 1,
    lastLoginAt: sessionRow.last_login_at ? String(sessionRow.last_login_at) : null,
    createdAt: String(sessionRow.created_at),
    roles,
    permissions,
    isSuperAdmin,
    sessionId: String(sessionRow.session_id),
  };

  next();
}

/**
 * RBAC Permission Middleware: Verifies permission on the backend before executing action.
 */
export function requirePermission(permissionCode: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const emp = req.adminEmployee;
    if (!emp) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (emp.isSuperAdmin || emp.permissions.includes(permissionCode)) {
      next();
      return;
    }

    logAuditEvent({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
      module: 'Security',
      targetType: 'permission',
      targetId: permissionCode,
      details: { path: req.originalUrl, method: req.method },
      ipAddress: req.ip || '',
    });

    res.status(403).json({
      error: `Forbidden: Your role lacks the "${permissionCode}" permission.`,
    });
  };
}

/**
 * Customer Portal Authentication Middleware (Isolated from Admin Panel).
 */
export function requireCustomerAuth(req: Request, res: Response, next: NextFunction): void {
  const { token, viaCookieOnly } = extractCustomerToken(req);
  if (viaCookieOnly && !isSafeCookieMutationOrigin(req)) {
    res.status(403).json({ error: 'Cross-site cookie mutation rejected.' });
    return;
  }
  const verified = verifySignedSessionToken(token, 'customer');
  if (!verified.valid || !verified.tokenHash) {
    res.status(401).json({ error: 'Please sign in to your customer account.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(`
      SELECT cs.id as session_id, cs.expires_at, cs.revoked,
             u.id as user_id, u.email, u.full_name, u.phone, u.status,
             c.id as customer_id, c.intl_customer_code
      FROM customer_sessions cs
      INNER JOIN users u ON u.id = cs.user_id
      LEFT JOIN customers c ON c.user_id = u.id OR LOWER(c.email) = LOWER(u.email)
      WHERE cs.token_hash = ?
    `)
    .get(verified.tokenHash) as Record<string, unknown> | undefined;

  if (!row || Number(row.revoked) === 1 || new Date(String(row.expires_at)).getTime() <= Date.now()) {
    res.status(401).json({ error: 'Customer session expired. Please sign in again.' });
    return;
  }

  if (row.status !== 'active') {
    res.status(403).json({ error: 'Customer account is currently inactive.' });
    return;
  }

  req.customerUser = {
    id: String(row.user_id),
    email: String(row.email),
    fullName: String(row.full_name),
    phone: String(row.phone || ''),
    customerId: row.customer_id ? String(row.customer_id) : null,
    customerCode: row.intl_customer_code ? String(row.intl_customer_code) : null,
    sessionId: String(row.session_id),
  };
  next();
}
