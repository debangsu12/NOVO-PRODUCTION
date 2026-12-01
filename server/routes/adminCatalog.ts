import express from 'express';
import { getDb, runTransaction } from '../db/database.ts';
import { cleanStr, generateId, sanitizeMediaUrl } from '../utils/crypto.ts';
import { logAuditEvent } from '../utils/audit.ts';
import { requireAdminAuth, requirePermission } from '../middleware/auth.ts';

const router = express.Router();
router.use(requireAdminAuth);

/**
 * List All Products (including draft/unpublished/archived) with category, variants, and aggregated stock.
 */
router.get('/products', requirePermission('products.view'), (req, res) => {
  const db = getDb();
  const statusFilter = cleanStr(req.query.status, 30);
  const search = cleanStr(req.query.search, 100).toLowerCase();

  let query = `
    SELECT p.*, c.name as category_name, col.name as collection_name,
           COALESCE((SELECT stock_quantity FROM inventory WHERE product_id = p.id AND variant_id IS NULL LIMIT 1), 0) as base_stock,
           COALESCE((SELECT low_stock_threshold FROM inventory WHERE product_id = p.id AND variant_id IS NULL LIMIT 1), 5) as low_stock_threshold
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN collections col ON col.id = p.collection_id
  `;
  const params: string[] = [];
  const clauses: string[] = [];
  if (statusFilter === 'active') {
    clauses.push("p.status != 'archived'");
  } else if (statusFilter && statusFilter !== 'all') {
    clauses.push('p.status = ?');
    params.push(statusFilter);
  }
  if (search) {
    clauses.push('(LOWER(p.name) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(p.product_code) LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (clauses.length > 0) {
    query += ' WHERE ' + clauses.join(' AND ');
  }
  query += " ORDER BY COALESCE(json_extract(p.attributes_json, '$.sortOrder'), 999999) ASC, p.created_at DESC";

  const products = db.prepare(query).all(...params) as Array<Record<string, unknown>>;
  const variants = db.prepare('SELECT * FROM product_variants ORDER BY title ASC').all() as Array<Record<string, unknown>>;
  const images = db.prepare('SELECT * FROM product_images ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>;

  const formatted = products.map((p) => {
    const pid = String(p.id);
    const pVars = variants.filter((v) => String(v.product_id) === pid);
    const totalStock = pVars.length > 0
      ? pVars.reduce((s, v) => s + Number(v.stock_quantity || 0), 0)
      : Number(p.base_stock || 0);

    return {
      ...p,
      tags: JSON.parse(String(p.tags_json || '[]')),
      attributes: JSON.parse(String(p.attributes_json || '{}')),
      variants: pVars,
      images: images.filter((i) => String(i.product_id) === pid),
      totalStock,
    };
  });

  res.json({ products: formatted });
});

/**
 * Create Product (+ optional initial variants and primary image).
 */
router.post('/products', requirePermission('products.write'), (req, res) => {
  const actor = req.adminEmployee!;
  const body = req.body || {};

  const name = cleanStr(body.name, 160);
  const productCode = cleanStr(body.productCode, 40).toUpperCase() || `NV${Date.now().toString().slice(-6)}`;
  const sku = cleanStr(body.sku, 60).toUpperCase() || `NV-${productCode}`;
  const regularPrice = Math.max(0, Number(body.regularPrice || 0));
  const salePrice = Math.max(0, Number(body.salePrice ?? regularPrice));
  const discountPct = regularPrice > 0 ? Math.round((((regularPrice - salePrice) / regularPrice) * 100 + Number.EPSILON) * 100) / 100 : 0;
  const stockQuantity = Math.max(0, Math.floor(Number(body.stockQuantity ?? 25)));
  const lowStockThreshold = Math.max(0, Math.floor(Number(body.lowStockThreshold ?? 5)));
  const status = ['published', 'draft', 'unpublished', 'archived'].includes(String(body.status)) ? String(body.status) : 'published';

  if (!name) {
    res.status(400).json({ error: 'Product name is required.' });
    return;
  }

  const db = getDb();
  const dup = db.prepare('SELECT id FROM products WHERE product_code = ? OR sku = ?').get(productCode, sku);
  if (dup) {
    res.status(409).json({ error: 'A product with that Product Code or SKU already exists.' });
    return;
  }

  const pid = generateId('prod');
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;

  runTransaction((tx) => {
    tx.prepare(`
      INSERT INTO products (
        id, product_code, sku, barcode, name, slug, short_description, detailed_description,
        regular_price, sale_price, discount_pct, category_id, collection_id, brand,
        tags_json, attributes_json, status, is_service
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      pid,
      productCode,
      sku,
      cleanStr(body.barcode, 60),
      name,
      slug,
      cleanStr(body.shortDescription, 280),
      cleanStr(body.detailedDescription, 3000),
      regularPrice,
      salePrice,
      discountPct,
      body.categoryId || null,
      body.collectionId || null,
      cleanStr(body.brand, 80) || 'Novo Production',
      JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
      JSON.stringify(body.attributes && typeof body.attributes === 'object' ? body.attributes : {}),
      status,
      body.isService === false ? 0 : 1
    );

    const safeImg = sanitizeMediaUrl(body.imageUrl, 600);
    if (safeImg) {
      tx.prepare('INSERT INTO product_images (id, product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, 1, 0)').run(
        generateId('img'),
        pid,
        safeImg,
        name
      );
    }

    const variants = Array.isArray(body.variants) ? body.variants : [];
    if (variants.length > 0) {
      for (const v of variants) {
        const vid = generateId('var');
        const vSku = cleanStr(v.sku, 60).toUpperCase() || `${sku}-${generateId('v').slice(-4).toUpperCase()}`;
        const vQty = Math.max(0, Math.floor(Number(v.stockQuantity ?? 10)));
        tx.prepare(`
          INSERT INTO product_variants (id, product_id, sku, title, size, color, material, model, regular_price, sale_price, stock_quantity, low_stock_threshold)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          vid, pid, vSku, cleanStr(v.title, 80) || 'Standard', cleanStr(v.size, 30), cleanStr(v.color, 30),
          cleanStr(v.material, 40), cleanStr(v.model, 40), Number(v.regularPrice ?? regularPrice), Number(v.salePrice ?? salePrice), vQty, lowStockThreshold
        );
        const invId = generateId('inv');
        tx.prepare(`
          INSERT INTO inventory (id, product_id, variant_id, sku, stock_quantity, low_stock_threshold, allow_backorder, is_preorder)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(invId, pid, vid, vSku, vQty, lowStockThreshold, v.allowBackorder ? 1 : 0, v.isPreorder ? 1 : 0);
        tx.prepare(`
          INSERT INTO inventory_transactions (id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes)
          VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'purchase_restock', 'NEW-PROD', 'Initial variant stock')
        `).run(generateId('itx'), invId, pid, vid, actor.id, vQty, vQty);
      }
    } else {
      const invId = generateId('inv');
      tx.prepare(`
        INSERT INTO inventory (id, product_id, variant_id, sku, stock_quantity, low_stock_threshold, allow_backorder, is_preorder)
        VALUES (?, ?, NULL, ?, ?, ?, ?, ?)
      `).run(invId, pid, sku, stockQuantity, lowStockThreshold, body.allowBackorder ? 1 : 0, body.isPreorder ? 1 : 0);
      tx.prepare(`
        INSERT INTO inventory_transactions (id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes)
        VALUES (?, ?, ?, NULL, ?, ?, 0, ?, 'purchase_restock', 'NEW-PROD', 'Initial product stock')
      `).run(generateId('itx'), invId, pid, actor.id, stockQuantity, stockQuantity);
    }
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'PRODUCT_CREATED',
    module: 'Catalog',
    targetType: 'product',
    targetId: pid,
    details: { name, sku, status },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: pid, sku });
});

/**
 * Update Product Details, Pricing, Category, Attributes, Status.
 */
router.put('/products/:id', requirePermission('products.write'), (req, res) => {
  const actor = req.adminEmployee!;
  const pid = req.params.id;
  const body = req.body || {};

  try {
    const out = runTransaction((tx) => {
      const existing = tx.prepare('SELECT * FROM products WHERE id = ?').get(pid) as Record<string, unknown> | undefined;
      if (!existing) {
        return { kind: 'not_found' as const };
      }
      const curVersion = Number(existing.version || 1);
      if (body.expectedVersion !== undefined && Number(body.expectedVersion) !== curVersion) {
        return { kind: 'conflict' as const, currentVersion: curVersion };
      }

      const name = cleanStr(body.name, 160) || String(existing.name);
      const regularPrice = body.regularPrice !== undefined ? Math.max(0, Number(body.regularPrice)) : Number(existing.regular_price);
      const salePrice = body.salePrice !== undefined ? Math.max(0, Number(body.salePrice)) : Number(existing.sale_price);
      const discountPct = regularPrice > 0 ? Math.round((((regularPrice - salePrice) / regularPrice) * 100 + Number.EPSILON) * 100) / 100 : 0;
      const status = ['published', 'draft', 'unpublished', 'archived'].includes(String(body.status)) ? String(body.status) : String(existing.status);

      const info = tx.prepare(`
        UPDATE products
        SET name = ?, barcode = ?, short_description = ?, detailed_description = ?,
            regular_price = ?, sale_price = ?, discount_pct = ?, category_id = ?, collection_id = ?,
            brand = ?, tags_json = ?, attributes_json = ?, status = ?, is_service = ?,
            version = version + 1, updated_at = datetime('now')
        WHERE id = ? AND version = ?
      `).run(
        name,
        body.barcode !== undefined ? cleanStr(body.barcode, 60) : String(existing.barcode || ''),
        body.shortDescription !== undefined ? cleanStr(body.shortDescription, 280) : String(existing.short_description || ''),
        body.detailedDescription !== undefined ? cleanStr(body.detailedDescription, 3000) : String(existing.detailed_description || ''),
        regularPrice,
        salePrice,
        discountPct,
        body.categoryId !== undefined ? (body.categoryId ? String(body.categoryId) : null) : (existing.category_id ? String(existing.category_id) : null),
        body.collectionId !== undefined ? (body.collectionId ? String(body.collectionId) : null) : (existing.collection_id ? String(existing.collection_id) : null),
        body.brand !== undefined ? cleanStr(body.brand, 80) : String(existing.brand || 'Novo Production'),
        body.tags !== undefined ? JSON.stringify(body.tags) : String(existing.tags_json || '[]'),
        body.attributes !== undefined ? JSON.stringify(body.attributes) : String(existing.attributes_json || '{}'),
        status,
        body.isService !== undefined ? (body.isService ? 1 : 0) : Number(existing.is_service || 1),
        pid,
        curVersion
      );
      if (info.changes === 0) {
        return { kind: 'conflict' as const, currentVersion: curVersion };
      }

      if (body.imageUrl !== undefined) {
        tx.prepare('DELETE FROM product_images WHERE product_id = ?').run(pid);
        const safeImg = sanitizeMediaUrl(body.imageUrl, 600);
        if (safeImg) {
          tx.prepare('INSERT INTO product_images (id, product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, 1, 0)').run(
            generateId('img'), pid, safeImg, name
          );
        }
      }
      return { kind: 'ok' as const, name, status, salePrice, version: curVersion + 1 };
    });

    if (out.kind === 'not_found') {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (out.kind === 'conflict') {
      res.status(409).json({ error: 'Product was modified concurrently. Refresh and retry.', currentVersion: out.currentVersion });
      return;
    }

    logAuditEvent({
      employeeId: actor.id,
      employeeCode: actor.employeeCode,
      action: 'PRODUCT_UPDATED',
      module: 'Catalog',
      targetType: 'product',
      targetId: pid,
      details: { name: out.name, status: out.status, salePrice: out.salePrice },
      ipAddress: req.ip || '',
    });

    res.json({ success: true, version: out.version });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update product.' });
  }
});

/**
 * Duplicate a Product (+ its base inventory entry).
 */
router.post('/products/:id/duplicate', requirePermission('products.write'), (req, res) => {
  const actor = req.adminEmployee!;
  const pid = req.params.id;
  const db = getDb();

  const src = db.prepare('SELECT * FROM products WHERE id = ?').get(pid) as Record<string, unknown> | undefined;
  if (!src) {
    res.status(404).json({ error: 'Source product not found.' });
    return;
  }

  const suffix = Date.now().toString().slice(-4);
  const newId = generateId('prod');
  const newCode = `${String(src.product_code)}-${suffix}`;
  const newSku = `${String(src.sku)}-CPY-${suffix}`;

  runTransaction((tx) => {
    tx.prepare(`
      INSERT INTO products (
        id, product_code, sku, barcode, name, slug, short_description, detailed_description,
        regular_price, sale_price, discount_pct, category_id, collection_id, brand,
        tags_json, attributes_json, status, is_service
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
    `).run(
      newId, newCode, newSku, '', `${String(src.name)} (Copy)`, `${String(src.slug)}-copy-${suffix}`,
      String(src.short_description || ''), String(src.detailed_description || ''),
      Number(src.regular_price || 0), Number(src.sale_price || 0), Number(src.discount_pct || 0),
      src.category_id ? String(src.category_id) : null,
      src.collection_id ? String(src.collection_id) : null,
      String(src.brand || 'Novo Production'), String(src.tags_json || '[]'), String(src.attributes_json || '{}'),
      Number(src.is_service || 1)
    );
    const invId = generateId('inv');
    tx.prepare('INSERT INTO inventory (id, product_id, sku, stock_quantity, low_stock_threshold) VALUES (?, ?, ?, 10, 5)').run(invId, newId, newSku);
  });

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'PRODUCT_DUPLICATED',
    module: 'Catalog',
    targetType: 'product',
    targetId: newId,
    details: { sourceProductId: pid, newSku },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: newId, sku: newSku });
});

/**
 * Add Product Variant.
 */
router.post('/products/:id/variants', requirePermission('products.write'), (req, res) => {
  const actor = req.adminEmployee!;
  const pid = req.params.id;
  const body = req.body || {};
  const title = cleanStr(body.title, 80);
  const sku = cleanStr(body.sku, 60).toUpperCase();
  if (!title || !sku) {
    res.status(400).json({ error: 'Variant title and SKU are required.' });
    return;
  }

  const qty = Math.max(0, Math.floor(Number(body.stockQuantity ?? 10)));
  const vid = generateId('var');

  try {
    runTransaction((tx) => {
      const prod = tx.prepare('SELECT id FROM products WHERE id = ?').get(pid);
      if (!prod) {
        throw new Error('NOT_FOUND:Product not found.');
      }
      const dup = tx.prepare('SELECT id FROM product_variants WHERE UPPER(sku) = ?').get(sku);
      if (dup) {
        throw new Error('CONFLICT:A variant with this SKU already exists.');
      }
      tx.prepare(`
        INSERT INTO product_variants (id, product_id, sku, title, size, color, material, model, regular_price, sale_price, stock_quantity, low_stock_threshold)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        vid, pid, sku, title, cleanStr(body.size, 30), cleanStr(body.color, 30),
        cleanStr(body.material, 40), cleanStr(body.model, 40),
        Number(body.regularPrice || 0), Number(body.salePrice || 0), qty, Number(body.lowStockThreshold || 5)
      );
      tx.prepare('INSERT INTO inventory (id, product_id, variant_id, sku, stock_quantity, low_stock_threshold) VALUES (?, ?, ?, ?, ?, ?)').run(
        generateId('inv'), pid, vid, sku, qty, Number(body.lowStockThreshold || 5)
      );
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.startsWith('NOT_FOUND:')) {
      res.status(404).json({ error: msg.slice(10) });
      return;
    }
    if (msg.startsWith('CONFLICT:') || msg.includes('UNIQUE')) {
      res.status(409).json({ error: msg.startsWith('CONFLICT:') ? msg.slice(9) : 'Variant SKU already exists.' });
      return;
    }
    res.status(400).json({ error: msg || 'Failed to create variant.' });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'VARIANT_ADDED',
    module: 'Catalog',
    targetType: 'product_variant',
    targetId: vid,
    details: { productId: pid, sku, title },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: vid });
});

/**
 * Delete Product (Archive recommended if ordered previously).
 */
router.delete('/products/:id', requirePermission('products.delete'), (req, res) => {
  const actor = req.adminEmployee!;
  const pid = req.params.id;
  const db = getDb();

  const usedInOrders = db.prepare('SELECT COUNT(*) as cnt FROM order_items WHERE product_id = ?').get(pid) as { cnt: number };
  if (usedInOrders.cnt > 0) {
    db.prepare("UPDATE products SET status = 'archived', updated_at = datetime('now') WHERE id = ?").run(pid);
    logAuditEvent({
      employeeId: actor.id,
      employeeCode: actor.employeeCode,
      action: 'PRODUCT_ARCHIVED',
      module: 'Catalog',
      targetType: 'product',
      targetId: pid,
      details: { reason: 'Referenced in historical orders; soft-archived instead of deleting' },
      ipAddress: req.ip || '',
    });
    res.json({ archived: true, message: 'Product exists in past orders, so it was archived instead of permanently deleted.' });
    return;
  }

  db.prepare('DELETE FROM products WHERE id = ?').run(pid);
  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'PRODUCT_DELETED',
    module: 'Catalog',
    targetType: 'product',
    targetId: pid,
    ipAddress: req.ip || '',
  });
  res.json({ deleted: true });
});

/**
 * Categories & Collections CRUD.
 */
router.get('/categories', requirePermission('products.view'), (_req, res) => {
  const db = getDb();
  const categories = db
    .prepare(`
      SELECT c.*, p.name as parent_name,
             (SELECT COUNT(*) FROM products pr WHERE pr.category_id = c.id AND pr.status != 'archived') as product_count
      FROM categories c
      LEFT JOIN categories p ON p.id = c.parent_id
      WHERE c.is_active = 1
      ORDER BY c.display_order ASC, c.name ASC
    `)
    .all();
  const collections = db
    .prepare(`
      SELECT col.*, (SELECT COUNT(*) FROM products pr WHERE pr.collection_id = col.id) as product_count
      FROM collections col
      ORDER BY col.name ASC
    `)
    .all();
  res.json({ categories, collections });
});

router.post('/categories', requirePermission('categories.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const name = cleanStr(req.body?.name, 100);
  if (!name) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = cleanStr(req.body?.slug, 100) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = generateId('cat');
  const db = getDb();
  const dup = db.prepare('SELECT id FROM categories WHERE LOWER(slug) = LOWER(?)').get(slug);
  if (dup) {
    res.status(409).json({ error: 'A category with this slug already exists.' });
    return;
  }
  db.prepare('INSERT INTO categories (id, name, slug, parent_id, description, display_order) VALUES (?, ?, ?, ?, ?, ?)').run(
    id, name, slug, req.body?.parentId || null, cleanStr(req.body?.description, 400), Number(req.body?.displayOrder || 10)
  );
  logAuditEvent({ employeeId: actor.id, employeeCode: actor.employeeCode, action: 'CATEGORY_CREATED', module: 'Catalog', targetType: 'category', targetId: id, details: { name }, ipAddress: req.ip || '' });
  res.status(201).json({ id });
});

router.delete('/categories/:id', requirePermission('categories.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const db = getDb();
  db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  logAuditEvent({ employeeId: actor.id, employeeCode: actor.employeeCode, action: 'CATEGORY_DELETED', module: 'Catalog', targetType: 'category', targetId: req.params.id, ipAddress: req.ip || '' });
  res.json({ success: true });
});

router.post('/collections', requirePermission('categories.manage'), (req, res) => {
  const actor = req.adminEmployee!;
  const name = cleanStr(req.body?.name, 100);
  if (!name) {
    res.status(400).json({ error: 'Collection name is required.' });
    return;
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = generateId('col');
  const db = getDb();
  if (db.prepare('SELECT id FROM collections WHERE LOWER(slug) = LOWER(?)').get(slug)) {
    res.status(409).json({ error: 'A collection with this name already exists.' });
    return;
  }
  db.prepare('INSERT INTO collections (id, name, slug, description) VALUES (?, ?, ?, ?)').run(id, name, slug, cleanStr(req.body?.description, 300));
  logAuditEvent({ employeeId: actor.id, employeeCode: actor.employeeCode, action: 'COLLECTION_CREATED', module: 'Catalog', targetType: 'collection', targetId: id, details: { name }, ipAddress: req.ip || '' });
  res.status(201).json({ id });
});

/**
 * Inventory Ledger, Low-Stock Alerts, Stock Movements, & Purchase Records.
 */
router.get('/inventory', requirePermission('inventory.view'), (_req, res) => {
  const db = getDb();
  const items = db
    .prepare(`
      SELECT i.*, p.name as product_name, p.product_code, p.status as product_status,
             pv.title as variant_title, pv.size, pv.color
      FROM inventory i
      INNER JOIN products p ON p.id = i.product_id
      LEFT JOIN product_variants pv ON pv.id = i.variant_id
      ORDER BY i.stock_quantity ASC, p.name ASC
    `)
    .all();

  const movements = db
    .prepare(`
      SELECT it.*, p.name as product_name, i.sku, e.employee_code, e.full_name as employee_name
      FROM inventory_transactions it
      INNER JOIN inventory i ON i.id = it.inventory_id
      INNER JOIN products p ON p.id = it.product_id
      LEFT JOIN employees e ON e.id = it.employee_id
      ORDER BY it.created_at DESC
      LIMIT 60
    `)
    .all();

  const purchases = db
    .prepare(`
      SELECT pr.*, p.name as product_name, e.full_name as received_by_name
      FROM purchase_records pr
      INNER JOIN products p ON p.id = pr.product_id
      LEFT JOIN employees e ON e.id = pr.received_by
      ORDER BY pr.received_at DESC
      LIMIT 40
    `)
    .all();

  res.json({ items, movements, purchases });
});

/**
 * Adjust Stock Quantity (manual restock, manual correction, or damage write-off) + update variant + threshold/backorder settings.
 */
router.post('/inventory/:id/adjust', requirePermission('inventory.adjust'), (req, res) => {
  const actor = req.adminEmployee!;
  const invId = req.params.id;
  const rawDelta = req.body?.changeAmount === undefined ? 0 : Number(req.body.changeAmount);
  if (!Number.isFinite(rawDelta) || !Number.isInteger(rawDelta)) {
    res.status(400).json({ error: 'changeAmount must be a finite integer.' });
    return;
  }
  const delta = rawDelta;
  const reasonType = ['purchase_restock', 'manual_adjustment', 'return_restock', 'damage_writeoff'].includes(String(req.body?.reasonType))
    ? String(req.body.reasonType)
    : 'manual_adjustment';
  const notes = cleanStr(req.body?.notes, 300);

  if (req.body?.lowStockThreshold !== undefined) {
    const rawThresh = Number(req.body.lowStockThreshold);
    if (!Number.isFinite(rawThresh) || rawThresh < 0) {
      res.status(400).json({ error: 'lowStockThreshold must be a non-negative number.' });
      return;
    }
  }

  const out = runTransaction((tx) => {
    const inv = tx.prepare('SELECT * FROM inventory WHERE id = ?').get(invId) as Record<string, unknown> | undefined;
    if (!inv) {
      return { kind: 'not_found' as const };
    }

    const curVersion = Number(inv.version || 1);
    if (req.body?.expectedVersion !== undefined && Number(req.body.expectedVersion) !== curVersion) {
      return { kind: 'conflict' as const, currentVersion: curVersion };
    }

    const prevQty = Number(inv.stock_quantity || 0);
    if (prevQty + delta < 0) {
      return { kind: 'insufficient' as const, prevQty };
    }
    const newQty = prevQty + delta;
    const threshold = req.body?.lowStockThreshold !== undefined ? Math.floor(Number(req.body.lowStockThreshold)) : Number(inv.low_stock_threshold);
    const allowBackorder = req.body?.allowBackorder !== undefined ? (req.body.allowBackorder ? 1 : 0) : Number(inv.allow_backorder);
    const isPreorder = req.body?.isPreorder !== undefined ? (req.body.isPreorder ? 1 : 0) : Number(inv.is_preorder);

    const upd = tx.prepare(`
      UPDATE inventory
      SET stock_quantity = ?, low_stock_threshold = ?, allow_backorder = ?, is_preorder = ?,
          version = version + 1, updated_at = datetime('now')
      WHERE id = ? AND version = ?
    `).run(newQty, threshold, allowBackorder, isPreorder, invId, curVersion);

    if (upd.changes === 0) {
      return { kind: 'conflict' as const, currentVersion: curVersion };
    }

    if (inv.variant_id) {
      tx.prepare('UPDATE product_variants SET stock_quantity = ?, low_stock_threshold = ?, allow_backorder = ?, is_preorder = ? WHERE id = ?').run(
        newQty, threshold, allowBackorder, isPreorder, String(inv.variant_id)
      );
    }

    if (delta !== 0) {
      tx.prepare(`
        INSERT INTO inventory_transactions (
          id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL-OP', ?)
      `).run(
        generateId('itx'),
        invId,
        String(inv.product_id),
        inv.variant_id ? String(inv.variant_id) : null,
        actor.id,
        delta,
        prevQty,
        newQty,
        reasonType,
        notes || `Stock updated by ${actor.employeeCode}`
      );
    }

    return { kind: 'ok' as const, sku: String(inv.sku), prevQty, newQty, version: curVersion + 1 };
  });

  if (out.kind === 'not_found') {
    res.status(404).json({ error: 'Inventory record not found.' });
    return;
  }
  if (out.kind === 'conflict') {
    res.status(409).json({ error: 'Inventory record was modified concurrently. Refresh and retry.', currentVersion: out.currentVersion });
    return;
  }
  if (out.kind === 'insufficient') {
    res.status(400).json({ error: `Insufficient stock (${out.prevQty}) for adjustment of ${delta}.` });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'INVENTORY_ADJUSTED',
    module: 'Inventory',
    targetType: 'inventory',
    targetId: invId,
    details: { sku: out.sku, prevQty: out.prevQty, newQty: out.newQty, reasonType },
    ipAddress: req.ip || '',
  });

  res.json({ success: true, newQty: out.newQty, version: out.version });
});

/**
 * Record Supplier Purchase Restock Order (atomically increments stock & logs transaction).
 */
router.post('/inventory/purchases', requirePermission('inventory.adjust'), (req, res) => {
  const actor = req.adminEmployee!;
  const inventoryId = cleanStr(req.body?.inventoryId, 64);
  const supplierName = cleanStr(req.body?.supplierName, 120);
  const invoiceRef = cleanStr(req.body?.invoiceRef, 80);
  const rawQty = Number(req.body?.quantity || 0);
  const quantity = Number.isFinite(rawQty) ? Math.floor(rawQty) : 0;
  const rawCost = Number(req.body?.unitCost || 0);
  const unitCost = Number.isFinite(rawCost) ? Math.max(0, rawCost) : 0;

  if (!inventoryId || !supplierName || !invoiceRef || quantity <= 0) {
    res.status(400).json({ error: 'Inventory item, supplier name, invoice ref, and positive quantity are required.' });
    return;
  }

  const purId = generateId('pur');
  const out = runTransaction((tx) => {
    const inv = tx.prepare('SELECT * FROM inventory WHERE id = ?').get(inventoryId) as Record<string, unknown> | undefined;
    if (!inv) return null;

    const prevQty = Number(inv.stock_quantity || 0);
    const newQty = prevQty + quantity;

    tx.prepare(`
      INSERT INTO purchase_records (id, supplier_name, invoice_ref, product_id, variant_id, quantity, unit_cost, total_cost, received_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(purId, supplierName, invoiceRef, String(inv.product_id), inv.variant_id ? String(inv.variant_id) : null, quantity, unitCost, Number((quantity * unitCost).toFixed(2)), actor.id);

    tx.prepare("UPDATE inventory SET stock_quantity = ?, supplier_name = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?").run(newQty, supplierName, inventoryId);
    if (inv.variant_id) {
      tx.prepare('UPDATE product_variants SET stock_quantity = ? WHERE id = ?').run(newQty, String(inv.variant_id));
    }

    tx.prepare(`
      INSERT INTO inventory_transactions (
        id, inventory_id, product_id, variant_id, employee_id, change_amount, previous_qty, new_qty, reason_type, reference_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'purchase_restock', ?, ?)
    `).run(
      generateId('itx'), inventoryId, String(inv.product_id), inv.variant_id ? String(inv.variant_id) : null,
      actor.id, quantity, prevQty, newQty, invoiceRef, `Received from ${supplierName}`
    );

    return { sku: String(inv.sku), newQty };
  });

  if (!out) {
    res.status(404).json({ error: 'Inventory item not found.' });
    return;
  }

  logAuditEvent({
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    action: 'PURCHASE_RESTOCK_RECORDED',
    module: 'Inventory',
    targetType: 'purchase',
    targetId: purId,
    details: { sku: out.sku, supplierName, quantity, invoiceRef },
    ipAddress: req.ip || '',
  });

  res.status(201).json({ id: purId, newQty: out.newQty });
});

export default router;
