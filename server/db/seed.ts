import { getDb, runTransaction } from './database.ts';
import { hashPassword, generateId } from '../utils/crypto.ts';
import { ALL_RENEWED_PRODUCTS, RENEWED_CATEGORIES, CORE_PILLAR_CODES } from '../../src/data/productsData.ts';
import { DESIGNATION_CATALOG_SEED } from './designationData.ts';
import { syncBillingCatalogueAndSettings } from './billingCatalogueSeed.ts';

function makeAvatarDataUri(initials: string, bgHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="${bgHex}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="700" font-size="48">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function syncOfficialEmployeeSheetAndDesignations(): void {
  const db = getDb();

  // 1. Seed all 54 Grade A-D Designations idempotently
  const desigCount = db.prepare('SELECT COUNT(*) as cnt FROM designation_catalog').get() as { cnt: number };
  if (desigCount.cnt === 0) {
    const insDesig = db.prepare(`
      INSERT OR IGNORE INTO designation_catalog (
        id, grade, grade_title, designation_name, first_digits, second_digits, default_role_slug, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const d of DESIGNATION_CATALOG_SEED) {
      insDesig.run(
        generateId('desig'),
        d.grade,
        d.gradeTitle,
        d.designationName,
        d.firstDigits,
        d.secondDigits,
        d.defaultRoleSlug,
        d.sortOrder
      );
    }
  }

  // 2. Sync Employee Sheet Sr.no 1 & Sr.no 2 if migrating from earlier seed
  const debangsu = db.prepare("SELECT id, employee_code FROM employees WHERE LOWER(email) = 'debangsuchakraborty382@gmail.com'").get() as { id: string; employee_code: string } | undefined;
  if (debangsu && debangsu.employee_code !== '010 213223') {
    db.prepare(`
      UPDATE employees
      SET employee_code = '010 213223',
          designation = 'Founder / Co-Founder',
          grade = 'A',
          designation_code = '10-01',
          contact_number = '+91 8986 729644',
          updated_at = datetime('now')
      WHERE id = ?
    `).run(debangsu.id);
  }

  const shreyansh = db.prepare("SELECT id FROM employees WHERE REPLACE(UPPER(employee_code), ' ', '') = '011243223'").get();
  if (!shreyansh) {
    const shreyanshId = generateId('emp');
    const adminRole = db.prepare("SELECT id FROM roles WHERE slug = 'admin'").get() as { id: string } | undefined;
    const staffPassHash = hashPassword('Staff@2026');
    db.prepare(`
      INSERT INTO employees (
        id, employee_code, full_name, avatar_url, designation, grade, designation_code,
        department, email, contact_number, date_of_joining, employment_status, reporting_manager_id,
        work_responsibilities, salary_amount, salary_currency, password_hash, mfa_enabled
      ) VALUES (?, '011 243223', 'Shreyansh Sharma', ?, 'Managing Director (MD)', 'B', '11-04',
        'Executive & Studio Operations', 'shreyansh.sharma@novoproduction.studio', '+91 8987 639411',
        '2023-03-01', 'active', ?, 'Managing Director overseeing executive agency operations, client partnerships, and multi-department SLA delivery.',
        145000, 'INR', ?, 0)
    `).run(shreyanshId, makeAvatarDataUri('SS', '#0EA5E9'), debangsu?.id || null, staffPassHash);

    if (adminRole) {
      db.prepare('INSERT OR IGNORE INTO employee_roles (employee_id, role_id) VALUES (?, ?)').run(shreyanshId, adminRole.id);
    }
  }

  // Upgrade legacy EMP-100x staff codes to Grade C/D designations smoothly if still legacy
  const legacyMap: Array<{ oldCode: string; newCode: string; desig: string; grade: string; dCode: string }> = [
    { oldCode: 'EMP-1002', newCode: '012 019202', desig: 'General Manager (GM)', grade: 'C', dCode: '12-019' },
    { oldCode: 'EMP-1003', newCode: '013 030203', desig: 'Category Manager', grade: 'D', dCode: '13-030' },
    { oldCode: 'EMP-1004', newCode: '013 046204', desig: 'Inventory & Demand Planning Manager', grade: 'D', dCode: '13-046' },
    { oldCode: 'EMP-1005', newCode: '013 044205', desig: 'Warehouse / Fulfillment Center Manager', grade: 'D', dCode: '13-044' },
    { oldCode: 'EMP-1006', newCode: '013 048206', desig: 'Customer Experience (CX) Manager', grade: 'D', dCode: '13-048' },
    { oldCode: 'EMP-1007', newCode: '013 035207', desig: 'Performance Marketing Manager', grade: 'D', dCode: '13-035' },
    { oldCode: 'EMP-1008', newCode: '013 052208', desig: 'Finance & Accounts Manager', grade: 'D', dCode: '13-052' },
  ];
  for (const m of legacyMap) {
    db.prepare(`
      UPDATE employees
      SET employee_code = ?, designation = ?, grade = ?, designation_code = ?, updated_at = datetime('now')
      WHERE employee_code = ?
    `).run(m.newCode, m.desig, m.grade, m.dCode, m.oldCode);
  }
}

export function seedDatabaseIfEmpty(): void {
  const db = getDb();
  const existingEmp = db.prepare('SELECT COUNT(*) as cnt FROM employees').get() as { cnt: number };
  if (existingEmp.cnt > 0) {
    syncOfficialEmployeeSheetAndDesignations();
    syncBillingCatalogueAndSettings();
    return;
  }

  runTransaction((tx) => {
    // 1. Seed Granular Permissions
    const perms: Array<[string, string, string, string]> = [
      ['dashboard.view', 'Dashboard', 'View Dashboard', 'Access executive KPI overview and summary widgets'],
      ['analytics.view', 'Analytics', 'View Sales & Traffic Analytics', 'Access charts, conversion reports, and product trends'],
      ['analytics.financial', 'Analytics', 'View Financial & Profit Reports', 'Access revenue margins, profit attribution, and tax metrics'],
      ['products.view', 'Catalog', 'View Products & Categories', 'Browse full product catalog, variants, and draft/archived items'],
      ['products.write', 'Catalog', 'Create & Edit Products', 'Create, duplicate, edit, publish, unpublish, and archive products'],
      ['products.delete', 'Catalog', 'Delete Products', 'Permanently remove draft or obsolete catalog items'],
      ['categories.manage', 'Catalog', 'Manage Categories & Collections', 'Organize parent/child categories, attributes, and tags'],
      ['inventory.view', 'Inventory', 'View Inventory & Movements', 'Monitor stock levels, low-stock alerts, and audit ledger'],
      ['inventory.adjust', 'Inventory', 'Adjust Stock & Purchase Orders', 'Update stock quantities, log supplier restocks, and manage backorders'],
      ['orders.view', 'Orders', 'View Orders & Packing Slips', 'View order details, timelines, invoices, and pick lists'],
      ['orders.process', 'Orders', 'Process & Fulfill Orders', 'Advance order statuses, manage shipping, cancellations, and returns'],
      ['orders.refund', 'Orders', 'Issue Order Refunds', 'Process full or partial financial refunds'],
      ['customers.view', 'CRM', 'View Customers & Segments', 'View customer directory, lifetime value, and order history'],
      ['customers.manage', 'CRM', 'Manage Customer Accounts', 'Update customer status, segments, and saved addresses'],
      ['tickets.view', 'Support', 'View Support Tickets', 'Access incoming support inquiries and conversations'],
      ['tickets.respond', 'Support', 'Respond & Assign Tickets', 'Reply to tickets, update priority/status, and assign agents'],
      ['employees.view', 'HR & Staff', 'View Employee Directory', 'View staff profiles, designations, departments, and attendance'],
      ['employees.manage', 'HR & Staff', 'Manage Employees', 'Create, edit, suspend, deactivate employees and reset passwords'],
      ['employees.salary', 'HR & Staff', 'View & Manage Salary Info', 'Restricted access to employee compensation details'],
      ['roles.manage', 'Security', 'Manage Roles & Permissions', 'Create custom RBAC roles and toggle permission matrices'],
      ['marketing.manage', 'Marketing', 'Manage Campaigns & Banners', 'Create promotional campaigns and newsletter/banner tracking'],
      ['coupons.manage', 'Marketing', 'Manage Coupons & Discounts', 'Create %, fixed, BOGO, and free-shipping coupons'],
      ['payments.view', 'Finance', 'View Payments & Invoices', 'Inspect payment transactions, gateway statuses, and invoices'],
      ['payments.manage', 'Finance', 'Manage Gateways & Reconciliation', 'Configure UPI/Razorpay/Stripe/PayPal gateways and reconcile payments'],
      ['shipping.manage', 'Logistics', 'Manage Shipping & Carriers', 'Configure zones, rates, tracking numbers, and shipment updates'],
      ['settings.manage', 'System', 'Manage System Settings', 'Modify store info, currency, security lockouts, and MFA policies'],
      ['audit.view', 'System', 'View Security Audit Logs', 'Inspect immutable trail of administrative activities and logins'],
    ];

    const permIdByCode = new Map<string, string>();
    const insertPerm = tx.prepare('INSERT INTO permissions (id, code, module, label, description) VALUES (?, ?, ?, ?, ?)');
    for (const [code, mod, label, desc] of perms) {
      const pid = generateId('perm');
      permIdByCode.set(code, pid);
      insertPerm.run(pid, code, mod, label, desc);
    }

    // 2. Seed 8 Default RBAC Roles
    const roleDefs: Array<{ slug: string; name: string; desc: string; perms: string[] }> = [
      {
        slug: 'super_admin',
        name: 'Super Administrator',
        desc: 'Complete unrestricted authority over employees, RBAC permissions, system security, finances, and operations.',
        perms: perms.map(p => p[0]),
      },
      {
        slug: 'admin',
        name: 'Administrator',
        desc: 'Manages daily store operations, catalog, orders, CRM, and staff coordination without modifying Super Admin security.',
        perms: [
          'dashboard.view', 'analytics.view', 'products.view', 'products.write', 'categories.manage',
          'inventory.view', 'inventory.adjust', 'orders.view', 'orders.process', 'customers.view',
          'customers.manage', 'tickets.view', 'tickets.respond', 'employees.view', 'marketing.manage',
          'coupons.manage', 'payments.view', 'shipping.manage', 'audit.view',
        ],
      },
      {
        slug: 'catalog_manager',
        name: 'Catalog Manager',
        desc: 'Creates, edits, duplicates, and organizes products, variants, categories, tags, and imagery.',
        perms: ['dashboard.view', 'products.view', 'products.write', 'products.delete', 'categories.manage'],
      },
      {
        slug: 'inventory_manager',
        name: 'Inventory Manager',
        desc: 'Controls stock levels, low-stock thresholds, supplier purchase orders, and stock adjustment history.',
        perms: ['dashboard.view', 'products.view', 'inventory.view', 'inventory.adjust'],
      },
      {
        slug: 'order_manager',
        name: 'Order Manager',
        desc: 'Processes orders, manages shipping & fulfillment tracking, generates packing slips, and resolves delivery issues.',
        perms: ['dashboard.view', 'orders.view', 'orders.process', 'shipping.manage', 'customers.view'],
      },
      {
        slug: 'support_agent',
        name: 'Customer Support Agent',
        desc: 'Responds to customer support tickets, views order progress, and assists customers.',
        perms: ['dashboard.view', 'tickets.view', 'tickets.respond', 'customers.view', 'orders.view'],
      },
      {
        slug: 'marketing_manager',
        name: 'Marketing Manager',
        desc: 'Runs promotional campaigns, creates discount coupons, manages banners, and analyzes conversion growth.',
        perms: ['dashboard.view', 'analytics.view', 'marketing.manage', 'coupons.manage', 'customers.view', 'products.view'],
      },
      {
        slug: 'accountant',
        name: 'Accountant',
        desc: 'Reviews financial analytics, payment transactions, gateway reconciliation, tax summaries, refunds, and invoices.',
        perms: ['dashboard.view', 'analytics.view', 'analytics.financial', 'payments.view', 'payments.manage', 'orders.view', 'orders.refund', 'employees.salary'],
      },
    ];

    const roleIdBySlug = new Map<string, string>();
    const insertRole = tx.prepare('INSERT INTO roles (id, slug, name, description, is_system) VALUES (?, ?, ?, ?, 1)');
    const insertRolePerm = tx.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
    for (const r of roleDefs) {
      const rid = generateId('role');
      roleIdBySlug.set(r.slug, rid);
      insertRole.run(rid, r.slug, r.name, r.desc);
      for (const pCode of r.perms) {
        const pid = permIdByCode.get(pCode);
        if (pid) insertRolePerm.run(rid, pid);
      }
    }

    // 2B. Seed 54 Designations Taxonomy (Grades A, B, C, D)
    const insDesig = tx.prepare(`
      INSERT INTO designation_catalog (
        id, grade, grade_title, designation_name, first_digits, second_digits, default_role_slug, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const d of DESIGNATION_CATALOG_SEED) {
      insDesig.run(
        generateId('desig'),
        d.grade,
        d.gradeTitle,
        d.designationName,
        d.firstDigits,
        d.secondDigits,
        d.defaultRoleSlug,
        d.sortOrder
      );
    }

    // 3. Seed Employees (Official Employee Sheet Sr.no 1 & 2 + Departmental Staff with Grades A-D)
    const adminPassHash = hashPassword('NovoAdmin@2026');
    const staffPassHash = hashPassword('Staff@2026');

    const superAdminId = generateId('emp');
    const mdAdminId = generateId('emp');
    const opsAdminId = generateId('emp');
    const empData = [
      {
        id: superAdminId,
        code: '010 213223',
        name: 'Debangsu Chakraborty',
        initials: 'DC',
        color: '#0D9488',
        designation: 'Founder / Co-Founder',
        grade: 'A',
        designationCode: '10-01',
        department: 'Executive Leadership',
        email: 'debangsuchakraborty382@gmail.com',
        phone: '+91 8986 729644',
        joined: '2023-01-15',
        status: 'active',
        managerId: null,
        resp: 'Full platform governance, agency creative direction, RBAC security oversight, and enterprise client escalations.',
        salary: 185000,
        hash: adminPassHash,
        role: 'super_admin',
      },
      {
        id: mdAdminId,
        code: '011 243223',
        name: 'Shreyansh Sharma',
        initials: 'SS',
        color: '#0EA5E9',
        designation: 'Managing Director (MD)',
        grade: 'B',
        designationCode: '11-04',
        department: 'Executive & Studio Operations',
        email: 'shreyansh.sharma@novoproduction.studio',
        phone: '+91 8987 639411',
        joined: '2023-03-01',
        status: 'active',
        managerId: superAdminId,
        resp: 'Managing Director overseeing executive agency operations, strategic client partnerships, and cross-department delivery.',
        salary: 145000,
        hash: staffPassHash,
        role: 'admin',
      },
      {
        id: opsAdminId,
        code: '012 019202',
        name: 'Aarav Sen',
        initials: 'AS',
        color: '#2563EB',
        designation: 'General Manager (GM)',
        grade: 'C',
        designationCode: '12-019',
        department: 'General Management & Ops',
        email: 'aarav.sen@novoproduction.studio',
        phone: '+91 9830011223',
        joined: '2023-06-10',
        status: 'active',
        managerId: mdAdminId,
        resp: 'Coordinate daily post-production turnaround, supervise cross-team queues, and approve operational workflows.',
        salary: 92000,
        hash: staffPassHash,
        role: 'admin',
      },
      {
        id: generateId('emp'),
        code: '013 030203',
        name: 'Priya Nair',
        initials: 'PN',
        color: '#7C3AED',
        designation: 'Category Manager',
        grade: 'D',
        designationCode: '13-030',
        department: 'Creative Catalog',
        email: 'priya.nair@novoproduction.studio',
        phone: '+91 9845022334',
        joined: '2024-02-01',
        status: 'active',
        managerId: opsAdminId,
        resp: 'Maintain SKUs, package pricing tiers, variants, category taxonomy, and promotional imagery.',
        salary: 68000,
        hash: staffPassHash,
        role: 'catalog_manager',
      },
      {
        id: generateId('emp'),
        code: '013 046204',
        name: 'Rohan Verma',
        initials: 'RV',
        color: '#D97706',
        designation: 'Inventory & Demand Planning Manager',
        grade: 'D',
        designationCode: '13-046',
        department: 'Supply & Asset Ops',
        email: 'rohan.verma@novoproduction.studio',
        phone: '+91 9811133445',
        joined: '2024-04-18',
        status: 'active',
        managerId: opsAdminId,
        resp: 'Monitor SKU stock thresholds, process supplier purchase restocks, and audit inventory movements.',
        salary: 62000,
        hash: staffPassHash,
        role: 'inventory_manager',
      },
      {
        id: generateId('emp'),
        code: '013 044205',
        name: 'Sneha Das',
        initials: 'SD',
        color: '#059669',
        designation: 'Warehouse / Fulfillment Center Manager',
        grade: 'D',
        designationCode: '13-044',
        department: 'Fulfillment & Logistics',
        email: 'sneha.das@novoproduction.studio',
        phone: '+91 9874044556',
        joined: '2024-05-12',
        status: 'active',
        managerId: opsAdminId,
        resp: 'Advance order fulfillment pipelines, assign carriers/tracking numbers, and generate warehouse pick lists.',
        salary: 65000,
        hash: staffPassHash,
        role: 'order_manager',
      },
      {
        id: generateId('emp'),
        code: '013 048206',
        name: 'Kabir Roy',
        initials: 'KR',
        color: '#0891B2',
        designation: 'Customer Experience (CX) Manager',
        grade: 'D',
        designationCode: '13-048',
        department: 'Client Experience',
        email: 'kabir.roy@novoproduction.studio',
        phone: '+91 9831055667',
        joined: '2024-08-05',
        status: 'active',
        managerId: opsAdminId,
        resp: 'Resolve client support tickets, handle delivery inquiries, and maintain under-45-minute SLA response times.',
        salary: 54000,
        hash: staffPassHash,
        role: 'support_agent',
      },
      {
        id: generateId('emp'),
        code: '013 035207',
        name: 'Ananya Mehta',
        initials: 'AM',
        color: '#DB2777',
        designation: 'Performance Marketing Manager',
        grade: 'D',
        designationCode: '13-035',
        department: 'Marketing',
        email: 'ananya.mehta@novoproduction.studio',
        phone: '+91 9820066778',
        joined: '2024-09-20',
        status: 'active',
        managerId: mdAdminId,
        resp: 'Design promotional coupon campaigns, monitor conversion funnels, and grow VIP creator retention.',
        salary: 74000,
        hash: staffPassHash,
        role: 'marketing_manager',
      },
      {
        id: generateId('emp'),
        code: '013 052208',
        name: 'Vikram Joshi',
        initials: 'VJ',
        color: '#4F46E5',
        designation: 'Finance & Accounts Manager',
        grade: 'D',
        designationCode: '13-052',
        department: 'Finance & Compliance',
        email: 'vikram.joshi@novoproduction.studio',
        phone: '+91 9822077889',
        joined: '2023-11-01',
        status: 'active',
        managerId: mdAdminId,
        resp: 'Reconcile UPI/Razorpay/Stripe/PayPal transactions, audit GST taxes, approve refunds, and oversee payroll.',
        salary: 98000,
        hash: staffPassHash,
        role: 'accountant',
      },
    ];

    const insertEmp = tx.prepare(`
      INSERT INTO employees (
        id, employee_code, full_name, avatar_url, designation, grade, designation_code, department,
        email, contact_number, date_of_joining, employment_status, reporting_manager_id,
        work_responsibilities, salary_amount, salary_currency, password_hash, mfa_enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, 0)
    `);
    const insertEmpRole = tx.prepare('INSERT INTO employee_roles (employee_id, role_id) VALUES (?, ?)');
    for (const e of empData) {
      insertEmp.run(
        e.id, e.code, e.name, makeAvatarDataUri(e.initials, e.color),
        e.designation, e.grade, e.designationCode, e.department, e.email, e.phone, e.joined,
        e.status, e.managerId, e.resp, e.salary, e.hash
      );
      const rid = roleIdBySlug.get(e.role);
      if (rid) insertEmpRole.run(e.id, rid);
    }

    // 4. Seed Categories & Collections
    const insertCat = tx.prepare('INSERT INTO categories (id, name, slug, parent_id, description, display_order, is_active) VALUES (?, ?, ?, NULL, ?, ?, 1)');
    for (const c of RENEWED_CATEGORIES) {
      insertCat.run(c.id, c.name, c.slug, c.description, c.displayOrder);
    }

    tx.prepare('INSERT INTO collections (id, name, slug, description) VALUES (?, ?, ?, ?)').run(
      'col_flagship', 'Packs & Offers', 'packs-offers', 'Bundled multi-service production suites'
    );

    // 5. Seed Products, Images & Inventory from ALL_RENEWED_PRODUCTS
    const insertProd = tx.prepare(`
      INSERT INTO products (
        id, product_code, sku, barcode, name, slug, short_description, detailed_description,
        regular_price, sale_price, discount_pct, category_id, collection_id, brand,
        tags_json, attributes_json, status, is_service, view_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertProdImg = tx.prepare('INSERT INTO product_images (id, product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, 1, 0)');
    const insertInv = tx.prepare(`
      INSERT INTO inventory (
        id, product_id, variant_id, sku, stock_quantity, low_stock_threshold, supplier_name, supplier_contact, allow_backorder, is_preorder
      ) VALUES (?, ?, NULL, ?, ?, 5, 'Novo Productions Catalog', 'novoproduction.support@gmail.com', 1, 0)
    `);
    const insertInvTx = tx.prepare(`
      INSERT INTO inventory_transactions (
        id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes
      ) VALUES (?, ?, ?, NULL, ?, ?, 0, ?, 'purchase_restock', 'INIT-SEED', 'Initial catalog stock allocation')
    `);

    const seededProducts: Array<{ id: string; code: string; sku: string; name: string; cost: number; sale: number }> = [];

    ALL_RENEWED_PRODUCTS.forEach((p, idx) => {
      const pid = generateId('prod');
      const sku = `NPB-${p.code}`;
      const disc = p.discountPct ?? 0;
      const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + p.code.toLowerCase();
      const stockQty = 100;
      const status = p.storefrontVisible ? 'published' : 'unpublished';

      insertProd.run(
        pid, p.code, sku, `891${String(100000 + idx)}`, p.name, slug,
        p.cardLine || p.bio, p.bio, p.cost, p.sale, disc,
        p.categoryId, CORE_PILLAR_CODES.includes(p.code) ? 'col_flagship' : null,
        'Novo Productions', JSON.stringify(p.tags || []),
        JSON.stringify({
          billingStudio: true,
          sortOrder: p.sl,
          pricingRule: p.pricingRule,
          priceNotSet: p.priceNotSet,
          specialRule: p.specialRule || null,
          cardLine: p.cardLine || p.bio,
          about: p.bio,
          whatYouGet: p.whatYouGet || [],
          discountNull: p.discountPct === null,
          customPriceRequired: p.priceNotSet,
        }),
        status,
        p.isService ? 1 : 0,
        120 + idx * 7
      );

      insertProdImg.run(generateId('img'), pid, '', p.name);

      const invId = generateId('inv');
      insertInv.run(invId, pid, sku, stockQty);
      insertInvTx.run(generateId('itx'), invId, pid, empData[3].id, stockQty, stockQty);

      if (!p.priceNotSet && p.storefrontVisible) {
        seededProducts.push({ id: pid, code: p.code, sku, name: p.name, cost: p.cost, sale: p.sale });
      }
    });

    // 6. Seed Normal Storefront Customer Users + CRM Customers & Addresses
    const custPassHash = hashPassword('Customer@2026');
    const customerSeedList = [
      { name: 'Riya Kapoor', email: 'riya.kapoor@example.com', phone: '+91 9810203040', city: 'Mumbai', state: 'Maharashtra', seg: 'vip', orders: 4, spent: 18500 },
      { name: 'Arjun Malhotra', email: 'arjun.gaming@example.com', phone: '+91 9820304050', city: 'Bengaluru', state: 'Karnataka', seg: 'high_value', orders: 3, spent: 42400 },
      { name: 'Neha Sharma', email: 'neha.creates@example.com', phone: '+91 9830405060', city: 'New Delhi', state: 'Delhi', seg: 'repeat', orders: 2, spent: 4900 },
      { name: 'Siddharth Rao', email: 'sid.rao@example.com', phone: '+91 9840506070', city: 'Hyderabad', state: 'Telangana', seg: 'new', orders: 1, spent: 1559 },
      { name: 'Meera Iyer', email: 'meera.iyer@example.com', phone: '+91 9850607080', city: 'Chennai', state: 'Tamil Nadu', seg: 'repeat', orders: 2, spent: 3400 },
      { name: 'Karan Chatterjee', email: 'karan.c@example.com', phone: '+91 9860708090', city: 'Kolkata', state: 'West Bengal', seg: 'inactive', orders: 1, spent: 959 },
      { name: 'Zoya Khan', email: 'zoya.studio@example.com', phone: '+91 9870809010', city: 'Pune', state: 'Maharashtra', seg: 'vip', orders: 5, spent: 26800 },
      { name: 'Aditya Bose', email: 'aditya.bose@example.com', phone: '+91 9880901020', city: 'Jamshedpur', state: 'Jharkhand', seg: 'new', orders: 1, spent: 1258 },
    ];

    const insertUser = tx.prepare(`INSERT INTO users (id, email, password_hash, full_name, phone, status) VALUES (?, ?, ?, ?, ?, 'active')`);
    const insertCust = tx.prepare(`
      INSERT INTO customers (id, user_id, customer_code, full_name, email, phone, segment, status, total_orders, total_spent, ltv)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
    `);
    const insertAddr = tx.prepare(`
      INSERT INTO customer_addresses (id, customer_id, label, full_name, phone, line1, city, state, postal_code, country, is_default)
      VALUES (?, ?, 'Primary', ?, ?, ?, ?, ?, ?, 'India', 1)
    `);

    const seededCustomers: Array<{ id: string; userId: string; name: string; email: string; phone: string; city: string; state: string }> = [];
    customerSeedList.forEach((c, idx) => {
      const uid = generateId('usr');
      const cid = generateId('cust');
      insertUser.run(uid, c.email, custPassHash, c.name, c.phone);
      insertCust.run(cid, uid, `CUST-${2001 + idx}`, c.name, c.email, c.phone, c.seg, c.orders, c.spent, c.spent);
      insertAddr.run(generateId('addr'), cid, c.name, c.phone, `${14 + idx} Studio Avenue, Sector ${idx + 2}`, c.city, c.state, `${400001 + idx * 100}`);
      seededCustomers.push({ id: cid, userId: uid, name: c.name, email: c.email, phone: c.phone, city: c.city, state: c.state });
    });

    // 7. Seed Shipping Zones
    const zoneDigitalId = generateId('zone');
    const zoneDomesticId = generateId('zone');
    const zoneIntlId = generateId('zone');
    const insertZone = tx.prepare('INSERT INTO shipping_zones (id, name, regions_json, base_rate, per_kg_rate, free_shipping_threshold, carriers_json) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insertZone.run(zoneDigitalId, 'Digital Cloud Delivery (Global)', JSON.stringify(['Worldwide Digital']), 0, 0, 0, JSON.stringify(['Cloud Vault Link', 'Google Drive Sync']));
    insertZone.run(zoneDomesticId, 'Pan-India Express Courier', JSON.stringify(['Maharashtra', 'Delhi', 'Karnataka', 'Jharkhand', 'West Bengal', 'All India']), 79, 40, 2000, JSON.stringify(['BlueDart', 'Delhivery', 'India Post Speed']));
    insertZone.run(zoneIntlId, 'International Priority Air', JSON.stringify(['USA', 'UK', 'UAE', 'Singapore', 'EU']), 1200, 550, 15000, JSON.stringify(['DHL Express', 'FedEx Priority']));

    // 8. Seed Sample Orders (for fresh installs only)
    const orderStatuses: Array<{ status: string; payStatus: string; shipStatus: string; gateway: string; daysAgo: number; custIdx: number; prodIdx: number; qty: number }> = [
      { status: 'delivered', payStatus: 'paid', shipStatus: 'delivered', gateway: 'Razorpay', daysAgo: 42, custIdx: 0, prodIdx: 27, qty: 1 },
      { status: 'delivered', payStatus: 'paid', shipStatus: 'delivered', gateway: 'UPI', daysAgo: 35, custIdx: 1, prodIdx: 27, qty: 1 },
      { status: 'delivered', payStatus: 'paid', shipStatus: 'delivered', gateway: 'Stripe', daysAgo: 28, custIdx: 6, prodIdx: 30, qty: 2 },
      { status: 'delivered', payStatus: 'paid', shipStatus: 'delivered', gateway: 'UPI', daysAgo: 21, custIdx: 2, prodIdx: 23, qty: 1 },
      { status: 'delivered', payStatus: 'paid', shipStatus: 'delivered', gateway: 'Razorpay', daysAgo: 17, custIdx: 0, prodIdx: 29, qty: 3 },
      { status: 'delivered', payStatus: 'paid', shipStatus: 'delivered', gateway: 'PayPal', daysAgo: 14, custIdx: 4, prodIdx: 4, qty: 4 },
      { status: 'shipped', payStatus: 'paid', shipStatus: 'in_transit', gateway: 'Razorpay', daysAgo: 10, custIdx: 6, prodIdx: 26, qty: 1 },
      { status: 'shipped', payStatus: 'paid', shipStatus: 'out_for_delivery', gateway: 'UPI', daysAgo: 7, custIdx: 3, prodIdx: 25, qty: 2 },
      { status: 'processing', payStatus: 'paid', shipStatus: 'picked_up', gateway: 'UPI', daysAgo: 5, custIdx: 7, prodIdx: 10, qty: 1 },
      { status: 'processing', payStatus: 'paid', shipStatus: 'label_created', gateway: 'Stripe', daysAgo: 3, custIdx: 1, prodIdx: 24, qty: 1 },
      { status: 'pending', payStatus: 'pending', shipStatus: 'label_created', gateway: 'UPI', daysAgo: 2, custIdx: 4, prodIdx: 0, qty: 2 },
      { status: 'pending', payStatus: 'paid', shipStatus: 'label_created', gateway: 'Razorpay', daysAgo: 1, custIdx: 0, prodIdx: 9, qty: 3 },
      { status: 'cancelled', payStatus: 'refunded', shipStatus: 'returned', gateway: 'UPI', daysAgo: 12, custIdx: 5, prodIdx: 2, qty: 2 },
      { status: 'refunded', payStatus: 'refunded', shipStatus: 'returned', gateway: 'Razorpay', daysAgo: 19, custIdx: 2, prodIdx: 6, qty: 1 },
      { status: 'delivered', payStatus: 'paid', shipStatus: 'delivered', gateway: 'Stripe', daysAgo: 0, custIdx: 6, prodIdx: 16, qty: 1 },
    ];

    const insertOrder = tx.prepare(`
      INSERT INTO orders (
        id, order_number, customer_id, status, payment_status, payment_method, payment_gateway_ref,
        gross_subtotal, discount_amount, coupon_code, tax_amount, shipping_charge, service_fee,
        round_off, final_total, shipping_address_json, billing_address_json, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 0, 0, 0, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderItem = tx.prepare(`
      INSERT INTO order_items (
        id, order_id, product_id, product_code, product_name, sku, quantity, unit_regular_price, unit_sale_price, line_total, shipped_qty
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderHist = tx.prepare(`
      INSERT INTO order_history (id, order_id, previous_status, new_status, changed_by_employee_id, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPay = tx.prepare(`
      INSERT INTO payments (id, order_id, transaction_ref, gateway, amount, currency, status, webhook_verified, gateway_payload_summary, created_at)
      VALUES (?, ?, ?, ?, ?, 'INR', ?, 1, ?, ?)
    `);
    const insertInvDoc = tx.prepare(`
      INSERT INTO invoices (id, invoice_number, order_id, customer_id, issue_date, subtotal, tax_amount, discount_amount, service_fee, shipping_charge, total_amount, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
    `);
    const insertShip = tx.prepare(`
      INSERT INTO shipments (id, order_id, zone_id, carrier, tracking_number, shipping_cost, weight_kg, status, estimated_delivery, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, 0.5, ?, ?, ?)
    `);

    const seededOrders: Array<{ id: string; number: string; customerId: string }> = [];
    orderStatuses.forEach((o, i) => {
      const cust = seededCustomers[o.custIdx % seededCustomers.length];
      const prod = seededProducts[o.prodIdx % seededProducts.length];
      const dt = new Date(Date.now() - o.daysAgo * 86400000);
      const isoDt = dt.toISOString().replace('T', ' ').slice(0, 19);

      const gross = Number((prod.cost * o.qty).toFixed(2));
      const net = Number((prod.sale * o.qty).toFixed(2));
      const disc = Number(Math.max(0, gross - net).toFixed(2));
      const finalTotal = net;
      const taxIncluded = 0;

      const oid = generateId('ord');
      const ordNum = `NV-ORD-${2026001 + i}`;
      const addrJson = JSON.stringify({
        fullName: cust.name,
        phone: cust.phone,
        line1: `${14 + o.custIdx} Studio Avenue`,
        city: cust.city,
        state: cust.state,
        country: 'India',
      });

      insertOrder.run(
        oid, ordNum, cust.id, o.status, o.payStatus, o.gateway, `TXN-${o.gateway.toUpperCase()}-${90001 + i}`,
        gross, disc, taxIncluded, finalTotal, addrJson, addrJson,
        'Standard digital studio fulfillment', isoDt, isoDt
      );

      insertOrderItem.run(
        generateId('oi'), oid, prod.id, prod.code, prod.name, prod.sku, o.qty,
        prod.cost, prod.sale, net, o.status === 'delivered' || o.status === 'shipped' ? o.qty : 0
      );

      insertOrderHist.run(generateId('oh'), oid, '', 'pending', empData[4].id, 'Order placed via Storefront Checkout', isoDt);
      if (o.status !== 'pending') {
        insertOrderHist.run(generateId('oh'), oid, 'pending', o.status, empData[4].id, `Status advanced to ${o.status}`, isoDt);
      }

      const payId = generateId('pay');
      insertPay.run(
        payId, oid, `PAY-${Date.now().toString().slice(-5)}-${i}`, o.gateway, finalTotal,
        o.payStatus === 'paid' ? 'success' : o.payStatus === 'refunded' ? 'refunded' : 'pending',
        `Verified webhook callback from ${o.gateway}`, isoDt
      );

      if (o.status === 'refunded' || o.status === 'cancelled') {
        tx.prepare(`
          INSERT INTO refunds (id, order_id, payment_id, amount, reason, refund_type, processed_by, status, created_at)
          VALUES (?, ?, ?, ?, ?, 'full', ?, 'completed', ?)
        `).run(generateId('ref'), oid, payId, finalTotal, 'Client requested cancellation prior to final render', empData[7].id, isoDt);
      }

      insertInvDoc.run(
        generateId('invc'), `INV-${2026001 + i}`, oid, cust.id, isoDt,
        net, taxIncluded, disc, finalTotal, o.payStatus === 'paid' ? 'paid' : o.payStatus === 'refunded' ? 'refunded' : 'issued'
      );

      insertShip.run(
        generateId('ship'), oid, zoneDigitalId,
        i % 3 === 0 ? 'DHL Express' : 'Novo Cloud Vault',
        `NVTRK-${70010 + i}`, o.shipStatus,
        new Date(dt.getTime() + 2 * 86400000).toISOString().slice(0, 10), isoDt
      );

      seededOrders.push({ id: oid, number: ordNum, customerId: cust.id });
    });

    // 9. Seed Coupons & Marketing Campaigns
    const insertCoupon = tx.prepare(`
      INSERT INTO coupons (
        id, code, discount_type, discount_value, min_order_amount, max_discount_amount,
        applicable_scope, start_date, end_date, usage_limit, per_customer_limit, times_used, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, 'all', ?, ?, ?, ?, ?, 1)
    `);
    insertCoupon.run(generateId('cpn'), 'NOVO20', 'percentage', 20, 500, 2500, '2026-01-01', '2027-12-31', 1000, 3, 42);
    insertCoupon.run(generateId('cpn'), 'VIP500', 'fixed', 500, 2000, 500, '2026-01-01', '2027-12-31', 250, 1, 19);
    insertCoupon.run(generateId('cpn'), 'BOGO10', 'bogo', 10, 1000, 1500, '2026-01-01', '2027-06-30', 500, 2, 11);
    insertCoupon.run(generateId('cpn'), 'FREESHIP', 'free_shipping', 100, 999, 500, '2026-01-01', '2027-12-31', 0, 5, 28);

    const insertCampaign = tx.prepare(`
      INSERT INTO campaigns (
        id, name, campaign_type, headline, target_segment, discount_code,
        impressions, clicks, conversions, revenue_attributed, status, start_date, end_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertCampaign.run(generateId('cmp'), 'Q4 Creator Growth Accelerator', 'banner', 'Unlock 20% Additional Bonus on Multi-Genre Suites', 'all', 'NOVO20', 18420, 2140, 94, 148500, 'active', '2026-10-01', '2026-12-31');
    insertCampaign.run(generateId('cmp'), 'VIP Retainership Newsletter', 'newsletter', 'Priority 24-Hour Post-Production Queue for VIP Partners', 'vip', 'VIP500', 4200, 890, 38, 92400, 'active', '2026-10-15', '2026-12-31');
    insertCampaign.run(generateId('cmp'), 'Abandoned Cart Recovery Automation', 'abandoned_cart', 'Complete Your Studio Booking & Save ₹500', 'repeat', 'VIP500', 1650, 412, 29, 41200, 'active', '2026-09-01', '2027-03-31');

    // 10. Seed Support Tickets & Threaded Messages
    const t1Id = generateId('tkt');
    const t2Id = generateId('tkt');
    const t3Id = generateId('tkt');
    const insertTicket = tx.prepare(`
      INSERT INTO support_tickets (id, ticket_number, customer_id, order_id, subject, category, priority, status, assigned_employee_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMsg = tx.prepare(`
      INSERT INTO ticket_messages (id, ticket_id, sender_type, sender_id, sender_name, message)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertTicket.run(t1Id, 'TKT-9001', seededCustomers[0].id, seededOrders[0].id, 'Need 4K ProRes export along with MP4 deliverable', 'product_question', 'high', 'in_progress', empData[5].id);
    insertMsg.run(generateId('msg'), t1Id, 'customer', seededCustomers[0].id, seededCustomers[0].name, 'Hi team, could we also get an Apple ProRes 422 master export link in addition to the H.265 file?');
    insertMsg.run(generateId('msg'), t1Id, 'employee', empData[5].id, empData[5].name, 'Hello Riya! Absolutely — I have flagged our post-production render queue to generate the ProRes 422 master for your vault link today.');

    insertTicket.run(t2Id, 'TKT-9002', seededCustomers[3].id, seededOrders[7].id, 'Updating delivery email address for invoice copy', 'general_inquiry', 'medium', 'open', empData[5].id);
    insertMsg.run(generateId('msg'), t2Id, 'customer', seededCustomers[3].id, seededCustomers[3].name, 'Can you please resend my PDF tax invoice to accounts@sidstudio.in?');

    insertTicket.run(t3Id, 'TKT-9003', seededCustomers[1].id, seededOrders[1].id, 'Express audio stem separation addon inquiry', 'general_inquiry', 'low', 'resolved', empData[5].id);
    insertMsg.run(generateId('msg'), t3Id, 'customer', seededCustomers[1].id, seededCustomers[1].name, 'Do you offer isolated dialogue + SFX stems on gaming montage packs?');
    insertMsg.run(generateId('msg'), t3Id, 'employee', empData[5].id, empData[5].name, 'Yes Arjun! Every Pro and 4K Master Gaming Edit includes separated dialogue, SFX, and BGM stems upon request.');

    // 11. Seed System Settings & Site Sessions
    const settingsList: Array<[string, string, string]> = [
      ['site_name', 'Novo Production', 'general'],
      ['site_tagline', 'High-Impact Digital Media & Post-Production Agency', 'general'],
      ['support_email', 'debangsuchakraborty382@gmail.com', 'general'],
      ['support_phone', '+91 8986729644', 'general'],
      ['business_address', 'Telco Colony Outer Road, K2/53, Jamshedpur, Jharkhand - 831004', 'general'],
      ['default_currency', 'INR', 'general'],
      ['timezone', 'Asia/Kolkata (IST)', 'general'],
      ['max_login_attempts', '5', 'security'],
      ['lockout_minutes', '15', 'security'],
      ['session_timeout_minutes', '480', 'security'],
      ['require_mfa_global', 'false', 'security'],
      ['gateway_upi_enabled', 'true', 'payments'],
      ['gateway_razorpay_enabled', 'true', 'payments'],
      ['gateway_stripe_enabled', 'true', 'payments'],
      ['gateway_paypal_enabled', 'true', 'payments'],
      ['gateway_razorpay_key_id', 'rzp_live_novostudio_pub', 'payments'],
      ['gateway_stripe_publishable', 'pk_live_novostudio_pub', 'payments'],
    ];
    const insertSetting = tx.prepare('INSERT INTO system_settings (setting_key, setting_value, category, updated_by) VALUES (?, ?, ?, ?)');
    for (const [k, v, cat] of settingsList) {
      insertSetting.run(k, v, cat, superAdminId);
    }

    const insertSession = tx.prepare('INSERT INTO site_sessions (id, session_key, page_views, converted, created_at) VALUES (?, ?, ?, ?, ?)');
    for (let s = 0; s < 140; s++) {
      const daysAgo = s % 30;
      const dt = new Date(Date.now() - daysAgo * 86400000).toISOString().replace('T', ' ').slice(0, 19);
      insertSession.run(generateId('ses'), `seed_ses_${s}`, 2 + (s % 6), s < 15 ? 1 : 0, dt);
    }

    // 12. Initial Audit Logs
    const insertAudit = tx.prepare(`
      INSERT INTO audit_logs (id, employee_id, employee_code, action, module, target_type, target_id, details_json, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '127.0.0.1')
    `);
    insertAudit.run(generateId('aud'), superAdminId, '010 213223', 'SYSTEM_INITIALIZED', 'System', 'database', 'novostore.db', JSON.stringify({ roles: 8, employees: 8, products: seededProducts.length + 1 }));
    insertAudit.run(generateId('aud'), empData[3].id, '013 046204', 'INVENTORY_SEEDED', 'Inventory', 'inventory', 'all', JSON.stringify({ note: 'Verified baseline SKU thresholds' }));
  });
  syncBillingCatalogueAndSettings();
}
