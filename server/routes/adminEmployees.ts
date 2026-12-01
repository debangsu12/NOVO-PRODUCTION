import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import { cleanStr, generateId, hashPasswordAsync, sanitizeMediaUrl } from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';
import { invalidatePermissionCache, requireAdminAuth, requirePermission } from '../middleware/auth.ts';

const router = express.Router();
router.use(requireAdminAuth);

function makeAvatarDataUri(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] || 'N') + (parts[1]?.[0] || '')).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="#0D9488"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="700" font-size="48">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function canSeeSalary(req: express.Request): boolean {
  const emp = req.adminEmployee;
  return Boolean(emp && (emp.isSuperAdmin || emp.permissions.includes('employees.salary')));
}

function generateUniqueEmployeeCode(firstDigits = '13', secondDigits = '028'): string {
  const db = getDb();
  const rows = db.prepare('SELECT employee_code FROM employees').all() as Array<{ employee_code: string }>;
  const existingCompact = new Set(rows.map((r) => r.employee_code.replace(/\s+/g, '').toUpperCase()));
  const cleanFirst = (firstDigits || '13').replace(/[^0-9]/g, '') || '13';
  const cleanSecond = (secondDigits || '028').replace(/[^0-9]/g, '') || '028';
  const prefix = `0${cleanFirst}`;
  let seq = rows.length + 201;
  while (existingCompact.has(`${prefix}${cleanSecond}${seq}`)) {
    seq += 1;
  }
  return `${prefix} ${cleanSecond}${seq}`;
}

/**
 * List Official Grade & Designation Taxonomy (extensible for future Grades).
 */
router.get('/designations', requirePermission('employees.view'), (_req, res) => {
  const db = getDb();
  const designations = db
    .prepare(`
      SELECT id, grade, grade_title, designation_name, first_digits, second_digits, default_role_slug, sort_order, is_active, created_at
      FROM designation_catalog
      WHERE is_active = 1
      ORDER BY sort_order ASC, grade ASC, first_digits ASC, second_digits ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const gradeMap = new Map<string, { grade: string; gradeTitle: string; firstDigits: string; count: number }>();
  for (const row of designations) {
    const g = String(row.grade);
    const existing = gradeMap.get(g);
    if (existing) {
      existing.count += 1;
    } else {
      gradeMap.set(g, {
        grade: g,
        gradeTitle: String(row.grade_title),
        firstDigits: String(row.first_digits),
        count: 1,
      });
    }
  }

  res.json({
    designations: designations.map((d) => ({
      id: String(d.id),
      grade: String(d.grade),
      gradeTitle: String(d.grade_title),
      designationName: String(d.designation_name),
      firstDigits: String(d.first_digits),
      secondDigits: String(d.second_digits),
      designationCode: `${d.first_digits}-${d.second_digits}`,
      defaultRoleSlug: String(d.default_role_slug || 'admin'),
      sortOrder: Number(d.sort_order || 0),
    })),
    grades: Array.from(gradeMap.values()),
  });
});

/**
 * Add a new Grade / Designation to the extensible taxonomy ("MORE WILL BE ADDED LATER").
 */
router.post('/designations', requirePermission('employees.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const body = req.body || {};
  const grade = cleanStr(body.grade, 10).toUpperCase();
  const gradeTitle = cleanStr(body.gradeTitle, 120);
  const designationName = cleanStr(body.designationName, 120);
  const firstDigits = cleanStr(body.firstDigits, 10);
  const secondDigits = cleanStr(body.secondDigits, 10);
  const defaultRoleSlug = cleanStr(body.defaultRoleSlug, 50) || 'admin';

  if (!grade || !gradeTitle || !designationName || !firstDigits || !secondDigits) {
    res.status(400).json({
      error: 'Grade, Grade Title, Designation Name, First 2 Digits, and Second 2 Digits are required.',
    });
    return;
  }

  const db = getDb();
  const dup = db
    .prepare('SELECT id FROM designation_catalog WHERE LOWER(designation_name) = LOWER(?)')
    .get(designationName);
  if (dup) {
    res.status(409).json({ error: 'A designation with this name already exists in the taxonomy.' });
    return;
  }

  const maxSortRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as max_sort FROM designation_catalog').get() as {
    max_sort: number;
  };
  const id = generateId('des');

  db.prepare(`
    INSERT INTO designation_catalog (id, grade, grade_title, designation_name, first_digits, second_digits, default_role_slug, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(id, grade, gradeTitle, designationName, firstDigits, secondDigits, defaultRoleSlug, Number(maxSortRow?.max_sort || 0) + 1);

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'DESIGNATION_CREATED',
    module: 'HR & Staff',
    targetType: 'designation_catalog',
    targetId: id,
    details: { grade, gradeTitle, designationName, firstDigits, secondDigits, defaultRoleSlug },
    ipAddress: req.ip || '',
  });

  res.status(201).json({
    id,
    grade,
    gradeTitle,
    designationName,
    firstDigits,
    secondDigits,
    designationCode: `${firstDigits}-${secondDigits}`,
    defaultRoleSlug,
  });
});

/**
 * Generate next available Employee Code (for New Employee modal).
 */
router.get('/employees/next-code', requirePermission('employees.manage'), (req, res) => {
  const firstDigits = typeof req.query.firstDigits === 'string' ? req.query.firstDigits : '13';
  const secondDigits = typeof req.query.secondDigits === 'string' ? req.query.secondDigits : '028';
  res.json({ employeeCode: generateUniqueEmployeeCode(firstDigits, secondDigits) });
});

/**
 * List all employees with roles, custom permission overrides, manager name, and conditional salary.
 */
router.get('/employees', requirePermission('employees.view'), (req, res) => {
  const db = getDb();
  const showSalary = canSeeSalary(req);

  const rows = db
    .prepare(`
      SELECT e.id, e.employee_code, e.full_name, e.avatar_url, e.designation, e.grade, e.designation_code, e.department,
             e.email, e.contact_number, e.date_of_joining, e.employment_status,
             e.reporting_manager_id, mgr.full_name as reporting_manager_name,
             e.work_responsibilities, e.salary_amount, e.salary_currency,
             e.mfa_enabled, e.last_login_at, e.created_at, e.updated_at
      FROM employees e
      LEFT JOIN employees mgr ON mgr.id = e.reporting_manager_id
      ORDER BY e.grade ASC, e.employee_code ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const empRoles = db
    .prepare(`
      SELECT er.employee_id, r.id as role_id, r.slug, r.name
      FROM employee_roles er
      INNER JOIN roles r ON r.id = er.role_id
    `)
    .all() as Array<{ employee_id: string; role_id: string; slug: string; name: string }>;

  const empOverrides = db
    .prepare(`
      SELECT ecp.employee_id, p.code, ecp.granted
      FROM employee_custom_permissions ecp
      INNER JOIN permissions p ON p.id = ecp.permission_id
    `)
    .all() as Array<{ employee_id: string; code: string; granted: number }>;

  const today = new Date().toISOString().slice(0, 10);
  const attRows = db
    .prepare('SELECT employee_id, check_in, check_out, status FROM employee_attendance WHERE attendance_date = ?')
    .all(today) as Array<{ employee_id: string; check_in: string; check_out: string; status: string }>;

  const employees = rows.map((e) => {
    const id = String(e.id);
    const result: Record<string, unknown> = {
      id,
      employeeCode: e.employee_code,
      fullName: e.full_name,
      avatarUrl: e.avatar_url,
      designation: e.designation,
      grade: String(e.grade || 'D'),
      designationCode: String(e.designation_code || ''),
      department: e.department,
      email: e.email,
      contactNumber: e.contact_number,
      dateOfJoining: e.date_of_joining,
      employmentStatus: e.employment_status,
      reportingManagerId: e.reporting_manager_id,
      reportingManagerName: e.reporting_manager_name,
      workResponsibilities: e.work_responsibilities,
      mfaEnabled: Number(e.mfa_enabled) === 1,
      lastLoginAt: e.last_login_at,
      createdAt: e.created_at,
      roles: empRoles.filter((r) => r.employee_id === id).map((r) => ({ id: r.role_id, slug: r.slug, name: r.name })),
      customPermissions: empOverrides.filter((o) => o.employee_id === id).map((o) => ({ code: o.code, granted: o.granted === 1 })),
      todayAttendance: attRows.find((a) => a.employee_id === id) || null,
    };
    if (showSalary) {
      result.salaryAmount = Number(e.salary_amount || 0);
      result.salaryCurrency = String(e.salary_currency || 'INR');
    }
    return result;
  });

  res.json({ employees, canViewSalary: showSalary });
});

/**
 * Employee Detail: Attendance records, Login History & Activity Audit Logs.
 */
router.get('/employees/:id/details', requirePermission('employees.view'), (req, res) => {
  const empId = req.params.id;
  const db = getDb();

  const emp = db
    .prepare('SELECT id, employee_code, full_name, designation, grade, designation_code, department FROM employees WHERE id = ?')
    .get(empId);
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  const attendance = db
    .prepare('SELECT * FROM employee_attendance WHERE employee_id = ? ORDER BY attendance_date DESC LIMIT 30')
    .all(empId);
  const loginHistory = db
    .prepare('SELECT * FROM employee_login_history WHERE employee_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(empId);
  const activityHistory = db
    .prepare('SELECT * FROM audit_logs WHERE employee_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(empId);

  res.json({ employee: emp, attendance, loginHistory, activityHistory });
});

/**
 * Create a new Employee with auto-generated or validated Employee Code + scrypt password + assigned roles.
 */
router.post('/employees', requirePermission('employees.manage'), async (req, res) => {
  const actor = req.adminEmployee!;
  const body = req.body || {};

  const fullName = cleanStr(body.fullName, 120);
  const email = cleanStr(body.email, 160).toLowerCase();
  const designation = cleanStr(body.designation, 120);
  const grade = cleanStr(body.grade, 10).toUpperCase() || 'D';
  const designationCode = cleanStr(body.designationCode, 20);
  const department = cleanStr(body.department, 100);
  const contactNumber = cleanStr(body.contactNumber, 40);
  const dateOfJoining = cleanStr(body.dateOfJoining, 20) || new Date().toISOString().slice(0, 10);
  const workResponsibilities = cleanStr(body.workResponsibilities, 1000);
  const reportingManagerId = body.reportingManagerId ? cleanStr(body.reportingManagerId, 64) : null;
  const password = typeof body.password === 'string' ? body.password : '';
  const roleIds: string[] = Array.isArray(body.roleIds) ? body.roleIds.map(String) : [];
  const salaryAmount = canSeeSalary(req) && Number.isFinite(Number(body.salaryAmount)) ? Number(body.salaryAmount) : 0;
  const [firstPart = '13', secondPart = '028'] = designationCode.split('-');
  const employeeCode = cleanStr(body.employeeCode, 40).toUpperCase() || generateUniqueEmployeeCode(firstPart, secondPart);

  if (!fullName || !email || !designation || !department) {
    res.status(400).json({ error: 'Full Name, Email, Designation, and Department are required.' });
    return;
  }

  if (password.length < 8) {
    res.status(400).json({ error: 'An explicit initial password of at least 8 characters is required.' });
    return;
  }

  const db = getDb();
  const dup = db
    .prepare("SELECT id FROM employees WHERE REPLACE(UPPER(employee_code), ' ', '') = REPLACE(UPPER(?), ' ', '') OR LOWER(email) = ?")
    .get(employeeCode, email);
  if (dup) {
    res.status(409).json({ error: 'An employee with that Employee Code or Email already exists.' });
    return;
  }

  // Prevent non-SuperAdmin from granting Super Admin role
  if (!actor.isSuperAdmin && roleIds.length > 0) {
    const superRole = db.prepare("SELECT id FROM roles WHERE slug = 'super_admin'").get() as { id: string } | undefined;
    if (superRole && roleIds.includes(superRole.id)) {
      res.status(403).json({ error: 'Only a Super Administrator can assign the Super Administrator role.' });
      return;
    }
  }

  const empId = generateId('emp');
  const avatarUrl = sanitizeMediaUrl(body.avatarUrl, 500) || makeAvatarDataUri(fullName);
  const passwordHash = await hashPasswordAsync(password);

  runTransaction((tx) => {
    tx.prepare(`
      INSERT INTO employees (
        id, employee_code, full_name, avatar_url, designation, grade, designation_code, department, email,
        contact_number, date_of_joining, employment_status, reporting_manager_id,
        work_responsibilities, salary_amount, salary_currency, password_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, 'INR', ?)
    `).run(
      empId,
      employeeCode,
      fullName,
      avatarUrl,
      designation,
      grade,
      designationCode,
      department,
      email,
      contactNumber,
      dateOfJoining,
      reportingManagerId,
      workResponsibilities,
      salaryAmount,
      passwordHash
    );

    const insertRole = tx.prepare('INSERT OR IGNORE INTO employee_roles (employee_id, role_id) VALUES (?, ?)');
    for (const rid of roleIds) {
      insertRole.run(empId, rid);
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'EMPLOYEE_CREATED',
    module: 'HR & Staff',
    targetType: 'employee',
    targetId: empId,
    details: { employeeCode, fullName, designation, grade, designationCode, department },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: empId, employeeCode });
});

/**
 * Edit Employee profile, roles, custom permission overrides, and salary (if permitted).
 */
router.put('/employees/:id', requirePermission('employees.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const targetId = req.params.id;
  const body = req.body || {};
  const db = getDb();

  const existing = db.prepare('SELECT * FROM employees WHERE id = ?').get(targetId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  const fullName = cleanStr(body.fullName, 120) || String(existing.full_name);
  const designation = cleanStr(body.designation, 120) || String(existing.designation);
  const grade = body.grade !== undefined ? (cleanStr(body.grade, 10).toUpperCase() || String(existing.grade || 'D')) : String(existing.grade || 'D');
  const designationCode = body.designationCode !== undefined ? cleanStr(body.designationCode, 20) : String(existing.designation_code || '');
  const department = cleanStr(body.department, 100) || String(existing.department);
  const email = cleanStr(body.email, 160).toLowerCase() || String(existing.email);
  const contactNumber = body.contactNumber !== undefined ? cleanStr(body.contactNumber, 40) : String(existing.contact_number);
  const workResponsibilities = body.workResponsibilities !== undefined ? cleanStr(body.workResponsibilities, 1000) : String(existing.work_responsibilities);
  const reportingManagerId = body.reportingManagerId !== undefined
    ? (body.reportingManagerId ? cleanStr(body.reportingManagerId, 64) : null)
    : (existing.reporting_manager_id ? String(existing.reporting_manager_id) : null);
  const salaryAmount = canSeeSalary(req) && body.salaryAmount !== undefined ? Number(body.salaryAmount) : Number(existing.salary_amount);

  if (Array.isArray(body.roleIds) && !actor.isSuperAdmin) {
    const superRole = db.prepare("SELECT id FROM roles WHERE slug = 'super_admin'").get() as { id: string } | undefined;
    if (superRole && body.roleIds.includes(superRole.id)) {
      res.status(403).json({ error: 'Only a Super Administrator can assign the Super Administrator role.' });
      return;
    }
  }

  runTransaction((tx) => {
    tx.prepare(`
      UPDATE employees
      SET full_name = ?, designation = ?, grade = ?, designation_code = ?, department = ?, email = ?, contact_number = ?,
          reporting_manager_id = ?, work_responsibilities = ?, salary_amount = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(fullName, designation, grade, designationCode, department, email, contactNumber, reportingManagerId, workResponsibilities, salaryAmount, targetId);

    if (Array.isArray(body.roleIds)) {
      tx.prepare('DELETE FROM employee_roles WHERE employee_id = ?').run(targetId);
      const insRole = tx.prepare('INSERT OR IGNORE INTO employee_roles (employee_id, role_id) VALUES (?, ?)');
      for (const rid of body.roleIds) {
        insRole.run(targetId, String(rid));
      }
    }

    if (Array.isArray(body.customPermissions) && (actor.isSuperAdmin || actor.permissions.includes('roles.manage'))) {
      tx.prepare('DELETE FROM employee_custom_permissions WHERE employee_id = ?').run(targetId);
      const insCustom = tx.prepare('INSERT OR IGNORE INTO employee_custom_permissions (employee_id, permission_id, granted) VALUES (?, ?, ?)');
      for (const cp of body.customPermissions as Array<{ code: string; granted: boolean }>) {
        const permRow = tx.prepare('SELECT id FROM permissions WHERE code = ?').get(cp.code) as { id: string } | undefined;
        if (permRow) {
          insCustom.run(targetId, permRow.id, cp.granted ? 1 : 0);
        }
      }
    }
  });

  invalidatePermissionCache(targetId);

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'EMPLOYEE_UPDATED',
    module: 'HR & Staff',
    targetType: 'employee',
    targetId,
    details: { fullName, designation, department },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

/**
 * Activate / Suspend / Deactivate Employee (Preserves historical data & revokes active sessions if not active).
 */
router.patch('/employees/:id/status', requirePermission('employees.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const targetId = req.params.id;
  const status = cleanStr(req.body?.status, 20);

  if (!['active', 'inactive', 'suspended', 'terminated'].includes(status)) {
    res.status(400).json({ error: 'Invalid status. Must be active, inactive, suspended, or terminated.' });
    return;
  }

  if (targetId === actor.id && status !== 'active') {
    res.status(400).json({ error: 'You cannot suspend or deactivate your own active administrator session.' });
    return;
  }

  const db = getDb();
  const target = db.prepare('SELECT employee_code FROM employees WHERE id = ?').get(targetId) as { employee_code: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  runTransaction((tx) => {
    tx.prepare("UPDATE employees SET employment_status = ?, updated_at = datetime('now') WHERE id = ?").run(status, targetId);
    if (status !== 'active') {
      tx.prepare('UPDATE admin_sessions SET revoked = 1 WHERE employee_id = ?').run(targetId);
    }
  });
  invalidatePermissionCache(targetId);

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'EMPLOYEE_STATUS_CHANGED',
    module: 'HR & Staff',
    targetType: 'employee',
    targetId,
    details: { employeeCode: target.employee_code, newStatus: status },
    ipAddress: req.ip || '',
  });

  res.json({ success: true, status });
});

/**
 * Reset Employee Password (and clear lockouts + revoke active sessions).
 */
router.post('/employees/:id/reset-password', requirePermission('employees.manage'), async (req, res) => {
  const actor = req.adminEmployee!;
  const targetId = req.params.id;
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const hash = await hashPasswordAsync(newPassword);
  const changed = runTransaction((tx) => {
    const info = tx
      .prepare("UPDATE employees SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?")
      .run(hash, targetId);
    if (info.changes > 0) {
      tx.prepare('UPDATE admin_sessions SET revoked = 1 WHERE employee_id = ?').run(targetId);
    }
    return info.changes;
  });

  if (changed === 0) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'EMPLOYEE_PASSWORD_RESET',
    module: 'Security',
    targetType: 'employee',
    targetId,
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

/**
 * Record / Update Attendance for an Employee.
 */
router.post('/employees/:id/attendance', requirePermission('employees.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const targetId = req.params.id;
  const date = cleanStr(req.body?.attendanceDate, 20) || new Date().toISOString().slice(0, 10);
  const status = cleanStr(req.body?.status, 20) || 'present';
  if (!['present', 'absent', 'late', 'half_day', 'on_leave'].includes(status)) {
    res.status(400).json({ error: 'Invalid attendance status.' });
    return;
  }
  const checkIn = cleanStr(req.body?.checkIn, 10);
  const checkOut = cleanStr(req.body?.checkOut, 10);
  const notes = cleanStr(req.body?.notes, 200);

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM employee_attendance WHERE employee_id = ? AND attendance_date = ?')
    .get(targetId, date) as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE employee_attendance SET status = ?, check_in = ?, check_out = ?, notes = ? WHERE id = ?').run(
      status,
      checkIn,
      checkOut,
      notes,
      existing.id
    );
  } else {
    db.prepare(`
      INSERT INTO employee_attendance (id, employee_id, attendance_date, check_in, check_out, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(generateId('att'), targetId, date, checkIn, checkOut, status, notes);
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'ATTENDANCE_RECORDED',
    module: 'HR & Staff',
    targetType: 'employee',
    targetId,
    details: { date, status },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

/**
 * List All RBAC Roles + All Available Permissions.
 */
router.get('/roles', requirePermission('employees.view'), (_req, res) => {
  const db = getDb();
  const roles = db.prepare('SELECT * FROM roles ORDER BY is_system DESC, name ASC').all() as Array<Record<string, unknown>>;
  const permissions = db.prepare('SELECT * FROM permissions ORDER BY module ASC, code ASC').all() as Array<Record<string, unknown>>;
  const mappings = db
    .prepare(`
      SELECT rp.role_id, p.code
      FROM role_permissions rp
      INNER JOIN permissions p ON p.id = rp.permission_id
    `)
    .all() as Array<{ role_id: string; code: string }>;

  const empCounts = db
    .prepare('SELECT role_id, COUNT(*) as cnt FROM employee_roles GROUP BY role_id')
    .all() as Array<{ role_id: string; cnt: number }>;

  const formattedRoles = roles.map((r) => {
    const rid = String(r.id);
    return {
      id: rid,
      slug: r.slug,
      name: r.name,
      description: r.description,
      isSystem: Number(r.is_system) === 1,
      permissionCodes: mappings.filter((m) => m.role_id === rid).map((m) => m.code),
      employeeCount: empCounts.find((c) => c.role_id === rid)?.cnt || 0,
    };
  });

  res.json({ roles: formattedRoles, permissions });
});

/**
 * Create a Custom RBAC Role.
 */
router.post('/roles', requirePermission('roles.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const name = cleanStr(req.body?.name, 80);
  const description = cleanStr(req.body?.description, 300);
  const permissionCodes: string[] = Array.isArray(req.body?.permissionCodes) ? req.body.permissionCodes.map(String) : [];

  if (!name) {
    res.status(400).json({ error: 'Role name is required.' });
    return;
  }

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const db = getDb();
  const existing = db.prepare('SELECT id FROM roles WHERE slug = ?').get(slug);
  if (existing) {
    res.status(409).json({ error: 'A role with this name already exists.' });
    return;
  }

  const rid = generateId('role');
  runTransaction((tx) => {
    tx.prepare('INSERT INTO roles (id, slug, name, description, is_system) VALUES (?, ?, ?, ?, 0)').run(
      rid,
      slug,
      name,
      description
    );
    const ins = tx.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
    for (const code of permissionCodes) {
      const p = tx.prepare('SELECT id FROM permissions WHERE code = ?').get(code) as { id: string } | undefined;
      if (p) ins.run(rid, p.id);
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'ROLE_CREATED',
    module: 'Security',
    targetType: 'role',
    targetId: rid,
    details: { name, permissionCount: permissionCodes.length },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: rid, slug });
});

/**
 * Update Role Permissions (or Name/Description). Super Admin role cannot be stripped of critical permissions.
 */
router.put('/roles/:id', requirePermission('roles.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const roleId = req.params.id;
  const db = getDb();
  const role = db.prepare('SELECT * FROM roles WHERE id = ?').get(roleId) as Record<string, unknown> | undefined;
  if (!role) {
    res.status(404).json({ error: 'Role not found.' });
    return;
  }

  if (role.slug === 'super_admin') {
    res.status(400).json({ error: 'The Super Administrator system role retains unrestricted system privileges.' });
    return;
  }

  const name = cleanStr(req.body?.name, 80) || String(role.name);
  const description = req.body?.description !== undefined ? cleanStr(req.body.description, 300) : String(role.description);
  const permissionCodes: string[] = Array.isArray(req.body?.permissionCodes) ? req.body.permissionCodes.map(String) : [];

  runTransaction((tx) => {
    tx.prepare('UPDATE roles SET name = ?, description = ? WHERE id = ?').run(name, description, roleId);
    tx.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(roleId);
    const ins = tx.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
    for (const code of permissionCodes) {
      const p = tx.prepare('SELECT id FROM permissions WHERE code = ?').get(code) as { id: string } | undefined;
      if (p) ins.run(roleId, p.id);
    }
  });

  invalidatePermissionCache();

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'ROLE_PERMISSIONS_UPDATED',
    module: 'Security',
    targetType: 'role',
    targetId: roleId,
    details: { name, permissionCount: permissionCodes.length },
    ipAddress: req.ip || '',
  });

  res.json({ success: true });
});

export default router;
