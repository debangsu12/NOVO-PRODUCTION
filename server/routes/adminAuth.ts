import express from 'express';
import { getDb } from '../db/database.ts';
import {
  cleanStr,
  createSignedSessionToken,
  generateId,
  generateMfaSecret,
  getCurrentTotpCode,
  hashPasswordAsync,
  verifyPasswordAsync,
  verifyTotpCode,
} from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';
import { createRateLimiter, loadEmployeePermissions, requireAdminAuth } from '../middleware/auth.ts';

const router = express.Router();

const lookupLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'admin_lookup',
  message: 'Too many employee code lookup attempts. Please wait a minute.',
});

const loginLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  keyPrefix: 'admin_login',
  message: 'Too many login attempts from this address. Please wait before retrying.',
});

const passwordLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'admin_pwd',
  message: 'Too many password change attempts. Please wait a minute.',
});

function isHttpsRequest(req: express.Request): boolean {
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.protocol === 'https' || fwdProto === 'https';
}

function getSettingNumber(key: string, fallback: number): number {
  const db = getDb();
  const row = db.prepare('SELECT setting_value FROM system_settings WHERE setting_key = ?').get(key) as { setting_value: string } | undefined;
  const val = Number(row?.setting_value);
  return Number.isFinite(val) && val > 0 ? val : fallback;
}

/**
 * Step 1: Identify employee by Employee Code ONLY.
 * Returns public workspace badge info (never grants access or returns sensitive data).
 */
router.post('/lookup-code', lookupLimiter, (req, res) => {
  const code = cleanStr(req.body?.employeeCode, 40).toUpperCase();
  if (!code) {
    res.status(400).json({ error: 'Please enter your assigned Employee Code.' });
    return;
  }

  const db = getDb();
  const emp = db
    .prepare(`
      SELECT e.id, e.employee_code, e.full_name, e.avatar_url, e.designation,
             e.grade, e.designation_code,
             e.department, e.employment_status, e.mfa_enabled, e.locked_until,
             r.name as role_name
      FROM employees e
      LEFT JOIN employee_roles er ON er.employee_id = e.id
      LEFT JOIN roles r ON r.id = er.role_id
      WHERE REPLACE(UPPER(e.employee_code), ' ', '') = REPLACE(UPPER(?), ' ', '')
      LIMIT 1
    `)
    .get(code) as Record<string, unknown> | undefined;

  if (!emp) {
    res.status(404).json({ error: `No employee found with code "${code}".` });
    return;
  }

  if (emp.employment_status !== 'active') {
    res.status(403).json({
      error: `Employee ${emp.employee_code} is currently "${emp.employment_status}". Contact your Super Administrator.`,
    });
    return;
  }

  if (emp.locked_until && new Date(String(emp.locked_until)).getTime() > Date.now()) {
    res.status(423).json({
      error: 'This account is temporarily locked due to multiple failed login attempts. Try again later.',
    });
    return;
  }

  res.json({
    employeeCode: emp.employee_code,
    fullName: emp.full_name,
    avatarUrl: emp.avatar_url,
    designation: emp.designation,
    grade: String(emp.grade || 'D'),
    designationCode: String(emp.designation_code || ''),
    department: emp.department,
    roleName: emp.role_name || 'Staff Member',
    mfaEnabled: Number(emp.mfa_enabled) === 1,
  });
});

/**
 * Step 2: Authenticate with Employee Code + Password (+ optional MFA verification code).
 */
router.post('/login', loginLimiter, async (req, res) => {
  const code = cleanStr(req.body?.employeeCode, 40).toUpperCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const mfaCode = cleanStr(req.body?.mfaCode, 10);

  if (!code || !password) {
    res.status(400).json({ error: 'Employee Code and password are both required.' });
    return;
  }

  const db = getDb();
  const emp = db
    .prepare(`
      SELECT id, employee_code, full_name, avatar_url, designation, grade, designation_code, department,
             email, contact_number, date_of_joining, employment_status,
             reporting_manager_id, work_responsibilities, password_hash,
             mfa_enabled, mfa_secret, failed_login_attempts, locked_until,
             last_login_at, created_at
      FROM employees
      WHERE REPLACE(UPPER(employee_code), ' ', '') = REPLACE(UPPER(?), ' ', '')
    `)
    .get(code) as Record<string, unknown> | undefined;

  const ip = req.ip || req.socket.remoteAddress || '';
  const ua = cleanStr(req.headers['user-agent'], 250);

  if (!emp) {
    db.prepare(`
      INSERT INTO employee_login_history (id, employee_id, employee_code, ip_address, user_agent, status, failure_reason)
      VALUES (?, NULL, ?, ?, ?, 'failed', 'Unknown employee code')
    `).run(generateId('lh'), code, ip, ua);
    res.status(401).json({ error: 'Invalid Employee Code or credentials.' });
    return;
  }

  const empId = String(emp.id);

  if (emp.employment_status !== 'active') {
    db.prepare(`
      INSERT INTO employee_login_history (id, employee_id, employee_code, ip_address, user_agent, status, failure_reason)
      VALUES (?, ?, ?, ?, ?, 'failed', ?)
    `).run(generateId('lh'), empId, code, ip, ua, `Status is ${emp.employment_status}`);
    res.status(403).json({
      error: `Account status is "${emp.employment_status}". Access denied.`,
    });
    return;
  }

  if (emp.locked_until && new Date(String(emp.locked_until)).getTime() > Date.now()) {
    db.prepare(`
      INSERT INTO employee_login_history (id, employee_id, employee_code, ip_address, user_agent, status, failure_reason)
      VALUES (?, ?, ?, ?, ?, 'locked', 'Account temporarily locked')
    `).run(generateId('lh'), empId, code, ip, ua);
    res.status(423).json({
      error: 'Account temporarily locked due to repeated failed attempts. Please wait before retrying.',
    });
    return;
  }

  const maxAttempts = getSettingNumber('max_login_attempts', 5);
  const lockoutMinutes = getSettingNumber('lockout_minutes', 15);

  const passwordValid = await verifyPasswordAsync(password, String(emp.password_hash));
  if (!passwordValid) {
    const newAttempts = Number(emp.failed_login_attempts || 0) + 1;
    const shouldLock = newAttempts >= maxAttempts;
    const lockUntil = shouldLock ? new Date(Date.now() + lockoutMinutes * 60000).toISOString() : null;

    db.prepare('UPDATE employees SET failed_login_attempts = ?, locked_until = ? WHERE id = ?').run(
      newAttempts,
      lockUntil,
      empId
    );
    db.prepare(`
      INSERT INTO employee_login_history (id, employee_id, employee_code, ip_address, user_agent, status, failure_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      generateId('lh'),
      empId,
      code,
      ip,
      ua,
      shouldLock ? 'locked' : 'failed',
      shouldLock ? 'Max attempts reached; account locked' : 'Invalid password'
    );

    res.status(shouldLock ? 423 : 401).json({
      error: shouldLock
        ? `Too many failed attempts. Account locked for ${lockoutMinutes} minutes.`
        : `Incorrect password. ${Math.max(0, maxAttempts - newAttempts)} attempt(s) remaining.`,
    });
    return;
  }

  // Optional Multi-Factor Authentication Check
  if (Number(emp.mfa_enabled) === 1 && emp.mfa_secret) {
    if (!mfaCode) {
      res.status(200).json({
        requiresMfa: true,
        message: 'Enter your 6-digit MFA verification code to complete login.',
      });
      return;
    }
    if (!verifyTotpCode(String(emp.mfa_secret), mfaCode)) {
      res.status(401).json({ error: 'Invalid or expired 6-digit MFA verification code.' });
      return;
    }
  }

  // Successful Authentication -> Reset failure count & issue signed session
  const sessionMinutes = getSettingNumber('session_timeout_minutes', 480);
  const expiresAt = new Date(Date.now() + sessionMinutes * 60000).toISOString();
  const { signedToken, tokenHash } = createSignedSessionToken('admin');
  const sessionId = generateId('ases');

  db.prepare(`
    UPDATE employees
    SET failed_login_attempts = 0, locked_until = NULL, last_login_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(empId);

  db.prepare(`
    INSERT INTO admin_sessions (id, token_hash, employee_id, ip_address, user_agent, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(sessionId, tokenHash, empId, ip, ua, expiresAt);

  const canonicalCode = String(emp.employee_code);
  db.prepare(`
    INSERT INTO employee_login_history (id, employee_id, employee_code, ip_address, user_agent, status)
    VALUES (?, ?, ?, ?, ?, 'success')
  `).run(generateId('lh'), empId, canonicalCode, ip, ua);

  logAuditEvent({
    employeeId: empId,
    employeeCode: canonicalCode,
    action: 'EMPLOYEE_LOGIN',
    module: 'Authentication',
    targetType: 'employee',
    targetId: empId,
    details: { designation: emp.designation, grade: emp.grade, department: emp.department },
    ipAddress: ip,
  });

  // Auto-record real-time attendance check-in on first login of the day
  const todayStr = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const nowHms = new Date().toTimeString().slice(0, 8);
  const existingAttToday = db
    .prepare('SELECT id, paused_by_logout FROM employee_attendance WHERE employee_id = ? AND attendance_date = ?')
    .get(empId, todayStr) as { id: string; paused_by_logout: number } | undefined;
  if (!existingAttToday) {
    db.prepare(`
      INSERT INTO employee_attendance (
        id, employee_id, attendance_date, check_in, check_out, check_in_at, check_out_at,
        accumulated_seconds, shift_extended, paused_by_logout, status, notes
      ) VALUES (?, ?, ?, ?, '', ?, '', 0, 0, 0, 'present', 'Auto check-in on workspace login')
    `).run(generateId('att'), empId, todayStr, nowHms, nowIso);
  } else if (Number(existingAttToday.paused_by_logout || 0) === 1) {
    db.prepare(`
      UPDATE employee_attendance
      SET check_in = ?, check_in_at = ?, check_out = '', check_out_at = '', paused_by_logout = 0
      WHERE id = ?
    `).run(nowHms, nowIso, existingAttToday.id);
  }

  const isHttps = isHttpsRequest(req);
  res.cookie('novo_admin_session', signedToken, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: sessionMinutes * 60000,
    path: '/',
  });

  const { roles, permissions, isSuperAdmin } = loadEmployeePermissions(empId);
  const mgr = emp.reporting_manager_id
    ? (db.prepare('SELECT full_name FROM employees WHERE id = ?').get(String(emp.reporting_manager_id)) as { full_name: string } | undefined)
    : undefined;

  const todayAttendance = db
    .prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND attendance_date = ?')
    .get(empId, todayStr);
  const recentActivity = db
    .prepare('SELECT * FROM audit_logs WHERE employee_id = ? ORDER BY created_at DESC LIMIT 15')
    .all(empId);
  const recentLogins = db
    .prepare('SELECT * FROM employee_login_history WHERE employee_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(empId);

  res.json({
    token: signedToken,
    serverTime: nowIso,
    todayAttendance: todayAttendance || null,
    recentActivity,
    recentLogins,
    employee: {
      id: empId,
      employeeCode: canonicalCode,
      fullName: emp.full_name,
      avatarUrl: emp.avatar_url,
      designation: emp.designation,
      grade: String(emp.grade || 'D'),
      designationCode: String(emp.designation_code || ''),
      department: emp.department,
      email: emp.email,
      contactNumber: emp.contact_number,
      dateOfJoining: emp.date_of_joining,
      employmentStatus: emp.employment_status,
      reportingManagerId: emp.reporting_manager_id,
      reportingManagerName: mgr?.full_name || null,
      workResponsibilities: emp.work_responsibilities,
      mfaEnabled: Number(emp.mfa_enabled) === 1,
      lastLoginAt: nowIso,
      createdAt: emp.created_at,
      roles,
      permissions,
      isSuperAdmin,
    },
  });
});

/**
 * Returns currently authenticated employee profile + attendance status (+ optional history unless ?lite=1).
 */
router.get('/me', requireAdminAuth, (req, res) => {
  const emp = req.adminEmployee!;
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const isLite = req.query.lite === '1' || req.query.lite === 'true';

  const todayAttendance = db
    .prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND attendance_date = ?')
    .get(emp.id, today);

  if (isLite) {
    res.json({
      employee: emp,
      todayAttendance: todayAttendance || null,
      serverTime: new Date().toISOString(),
    });
    return;
  }

  const recentActivity = db
    .prepare('SELECT * FROM audit_logs WHERE employee_id = ? ORDER BY created_at DESC LIMIT 15')
    .all(emp.id);

  const recentLogins = db
    .prepare('SELECT * FROM employee_login_history WHERE employee_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(emp.id);

  res.json({
    employee: emp,
    todayAttendance: todayAttendance || null,
    serverTime: new Date().toISOString(),
    recentActivity,
    recentLogins,
  });
});

/**
 * Employee Attendance Check-in / Check-out / Shift Continue from personal workspace (real-time ISO tracking).
 */
router.post('/attendance', requireAdminAuth, (req, res) => {
  const emp = req.adminEmployee!;
  const action = cleanStr(req.body?.action, 20); // 'check_in' | 'check_out' | 'continue'
  const submittedNotes = typeof req.body?.notes === 'string' ? cleanStr(req.body.notes, 2000) : '';
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nowTime = new Date(nowMs).toTimeString().slice(0, 8);

  const systemDefaultNotes = new Set([
    'Auto check-in on workspace login',
    'Self check-in recorded',
    'Self check-out recorded',
    'Resumed shift check-in',
    'Continued shift past 6 hours',
  ]);

  const existing = db
    .prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND attendance_date = ?')
    .get(emp.id, today) as Record<string, unknown> | undefined;

  const rawPrevNotes = typeof existing?.notes === 'string' ? existing.notes.trim() : '';
  const prevUserNotes = systemDefaultNotes.has(rawPrevNotes) ? '' : rawPrevNotes;

  if (action === 'check_out') {
    let finalNotes = 'Self check-out recorded';
    if (submittedNotes) {
      if (prevUserNotes && !submittedNotes.startsWith(prevUserNotes)) {
        finalNotes = `${prevUserNotes}\n${submittedNotes}`.slice(0, 2000);
      } else {
        finalNotes = submittedNotes;
      }
    } else if (prevUserNotes) {
      finalNotes = prevUserNotes;
    }

    if (!existing) {
      db.prepare(`
        INSERT INTO employee_attendance (
          id, employee_id, attendance_date, check_in, check_out, check_in_at, check_out_at,
          accumulated_seconds, shift_extended, paused_by_logout, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'present', ?)
      `).run(generateId('att'), emp.id, today, nowTime, nowTime, nowIso, nowIso, finalNotes);
    } else {
      const checkInAtMs = existing.check_in_at ? Date.parse(String(existing.check_in_at)) : NaN;
      const alreadyOut = Boolean(existing.check_out_at);
      const sessionSeconds = !alreadyOut && Number.isFinite(checkInAtMs)
        ? Math.max(0, Math.floor((nowMs - checkInAtMs) / 1000))
        : 0;
      const totalSeconds = Number(existing.accumulated_seconds || 0) + sessionSeconds;

      db.prepare(`
        UPDATE employee_attendance
        SET check_out = ?, check_out_at = ?, accumulated_seconds = ?, paused_by_logout = 0, notes = ?
        WHERE id = ?
      `).run(nowTime, nowIso, totalSeconds, finalNotes, String(existing.id));
    }
  } else if (action === 'continue') {
    if (existing) {
      const keepNotes = prevUserNotes || 'Continued shift past 6 hours';
      db.prepare(`
        UPDATE employee_attendance
        SET shift_extended = 1, notes = ?
        WHERE id = ?
      `).run(keepNotes, String(existing.id));
    }
  } else {
    // action === 'check_in'
    if (!existing) {
      db.prepare(`
        INSERT INTO employee_attendance (
          id, employee_id, attendance_date, check_in, check_out, check_in_at, check_out_at,
          accumulated_seconds, shift_extended, paused_by_logout, status, notes
        ) VALUES (?, ?, ?, ?, '', ?, '', 0, 0, 0, 'present', 'Self check-in recorded')
      `).run(generateId('att'), emp.id, today, nowTime, nowIso);
    } else if (existing.check_out_at || existing.check_out) {
      // Employee checked out earlier today and is now starting/resuming shift again
      const keepNotes = prevUserNotes || 'Resumed shift check-in';
      db.prepare(`
        UPDATE employee_attendance
        SET check_in = ?, check_in_at = ?, check_out = '', check_out_at = '', paused_by_logout = 0, notes = ?
        WHERE id = ?
      `).run(nowTime, nowIso, keepNotes, String(existing.id));
    } else {
      db.prepare('UPDATE employee_attendance SET paused_by_logout = 0 WHERE id = ?').run(String(existing.id));
    }
  }

  const auditAction =
    action === 'check_out'
      ? 'ATTENDANCE_CHECK_OUT'
      : action === 'continue'
        ? 'ATTENDANCE_SHIFT_CONTINUED'
        : 'ATTENDANCE_CHECK_IN';

  logAuditEvent({
    employeeId: emp.id,
    employeeCode: emp.employeeCode,
    action: auditAction,
    module: 'Attendance',
    targetType: 'employee',
    targetId: emp.id,
    details: { date: today, time: nowTime, iso: nowIso, hasShiftNotes: Boolean(submittedNotes) },
    ipAddress: req.ip || '',
  });

  const updated = db
    .prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND attendance_date = ?')
    .get(emp.id, today);
  res.json({ attendance: updated, serverTime: nowIso });
});

/**
 * Toggle personal MFA setup (generates secret & current preview code for testing authenticator).
 */
router.post('/mfa-toggle', requireAdminAuth, (req, res) => {
  const emp = req.adminEmployee!;
  const enable = Boolean(req.body?.enable);
  const db = getDb();

  if (enable) {
    const secret = generateMfaSecret();
    db.prepare('UPDATE employees SET mfa_enabled = 1, mfa_secret = ? WHERE id = ?').run(secret, emp.id);
    logAuditEvent({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      action: 'MFA_ENABLED',
      module: 'Security',
      targetType: 'employee',
      targetId: emp.id,
      ipAddress: req.ip || '',
    });
    res.json({
      mfaEnabled: true,
      mfaSecret: secret,
      currentSampleCode: getCurrentTotpCode(secret, 0),
    });
  } else {
    db.prepare("UPDATE employees SET mfa_enabled = 0, mfa_secret = '' WHERE id = ?").run(emp.id);
    logAuditEvent({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      action: 'MFA_DISABLED',
      module: 'Security',
      targetType: 'employee',
      targetId: emp.id,
      ipAddress: req.ip || '',
    });
    res.json({ mfaEnabled: false });
  }
});

/**
 * Self-service Password Change for the currently authenticated Admin / Employee.
 */
router.post('/change-password', requireAdminAuth, passwordLimiter, async (req, res) => {
  const emp = req.adminEmployee!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Current password and new password are required.' });
    return;
  }

  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  if (currentPassword === newPassword) {
    res.status(400).json({ error: 'New password must be different from your current password.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT password_hash FROM employees WHERE id = ?')
    .get(emp.id) as { password_hash: string } | undefined;

  if (!row || !(await verifyPasswordAsync(currentPassword, String(row.password_hash)))) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const newHash = await hashPasswordAsync(newPassword);
  db.prepare(`
    UPDATE employees
    SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now')
    WHERE id = ?
  `).run(newHash, emp.id);

  // Revoke any other active sessions for security while keeping the current session signed in
  db.prepare('UPDATE admin_sessions SET revoked = 1 WHERE employee_id = ? AND id != ?').run(
    emp.id,
    emp.sessionId
  );

  logAuditEvent({
    employeeId: emp.id,
    employeeCode: emp.employeeCode,
    action: 'SELF_PASSWORD_CHANGED',
    module: 'Security',
    targetType: 'employee',
    targetId: emp.id,
    ipAddress: req.ip || '',
  });

  res.json({ success: true, message: 'Your password has been updated successfully.' });
});

/**
 * Secure Logout: Revokes backend session & clears cookie.
 */
router.post('/logout', requireAdminAuth, (req, res) => {
  const emp = req.adminEmployee!;
  const db = getDb();
  db.prepare('UPDATE admin_sessions SET revoked = 1 WHERE id = ?').run(emp.sessionId);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nowHms = new Date(nowMs).toTimeString().slice(0, 8);
  const otherActiveSession = db
    .prepare(`
      SELECT id FROM admin_sessions
      WHERE employee_id = ?
        AND revoked = 0
        AND expires_at > ?
      LIMIT 1
    `)
    .get(emp.id, nowIso) as { id: string } | undefined;

  if (!otherActiveSession) {
    const activeAtt = db
      .prepare(`
        SELECT id, check_in_at, accumulated_seconds
        FROM employee_attendance
        WHERE employee_id = ?
          AND COALESCE(check_in_at, '') != ''
          AND COALESCE(check_out_at, '') = ''
        ORDER BY attendance_date DESC, check_in_at DESC
        LIMIT 1
      `)
      .get(emp.id) as { id: string; check_in_at: string; accumulated_seconds: number } | undefined;

    if (activeAtt) {
      const checkInAtMs = Date.parse(String(activeAtt.check_in_at));
      const sessionSeconds = Number.isFinite(checkInAtMs)
        ? Math.max(0, Math.floor((nowMs - checkInAtMs) / 1000))
        : 0;
      const totalSeconds = Number(activeAtt.accumulated_seconds || 0) + sessionSeconds;

      db.prepare(`
        UPDATE employee_attendance
        SET check_out = ?, check_out_at = ?, accumulated_seconds = ?, paused_by_logout = 1
        WHERE id = ?
      `).run(nowHms, nowIso, totalSeconds, activeAtt.id);
    }
  }

  logAuditEvent({
    employeeId: emp.id,
    employeeCode: emp.employeeCode,
    action: 'EMPLOYEE_LOGOUT',
    module: 'Authentication',
    targetType: 'employee',
    targetId: emp.id,
    ipAddress: req.ip || '',
  });

  const isHttps = isHttpsRequest(req);
  res.clearCookie('novo_admin_session', {
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
  });
  res.json({ success: true });
});

export default router;
