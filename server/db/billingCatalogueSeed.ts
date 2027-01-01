import { getDb, runTransaction } from './database.ts';
import { generateId } from '../utils/crypto.ts';
import {
  ALL_RENEWED_PRODUCTS,
  RENEWED_CATEGORIES,
  RETIRED_CATEGORY_IDS,
} from '../../src/data/productsData.ts';

export interface BillingCatalogueEntry {
  sl: number;
  code: string;
  name: string;
  cost: number;
  discountPct: number | null;
  sale: number;
  categoryId: string;
  isService: boolean;
  cardLine: string;
  bio: string;
  whatYouGet: string[];
  pricingRule: string;
  priceNotSet: boolean;
  specialRule?: string;
  storefrontVisible: boolean;
}

export const BILLING_CATALOGUE_SEED: BillingCatalogueEntry[] = ALL_RENEWED_PRODUCTS.map((p) => ({
  sl: p.sl,
  code: p.code,
  name: p.name,
  cost: p.cost,
  discountPct: p.discountPct,
  sale: p.sale,
  categoryId: p.categoryId,
  isService: p.isService,
  cardLine: p.cardLine || p.bio,
  bio: p.bio,
  whatYouGet: p.whatYouGet || [],
  pricingRule: p.pricingRule,
  priceNotSet: p.priceNotSet,
  specialRule: p.specialRule,
  storefrontVisible: p.storefrontVisible,
}));

export const DEFAULT_BILLING_SETTINGS: Array<[string, string]> = [
  ['billing_brand_name', 'NOVO PRODUCTIONS'],
  ['billing_brand_tagline', 'Video Editing & Creative Services'],
  ['billing_brand_phone', '+91 8987639441 | +91 89867 29644'],
  ['billing_brand_email', 'novoproduction.support@gmail.com'],
  ['billing_brand_address', 'K2 - 53, Road No. 6, Telco Colony, Jamshedpur, Jharkhand 831004, India'],
  ['billing_gstin', ''],
  ['billing_footer_note', 'Thank you for choosing Novo Productions!'],
  ['billing_default_gst', '0'],
  ['billing_invoice_prefix', 'NP'],
];

export function syncBillingCatalogueAndSettings(): void {
  const db = getDb();

  runTransaction((tx) => {
    // 1. Upsert the 6 renewed categories and retire legacy subcategories/merch category
    const findCatById = tx.prepare('SELECT id FROM categories WHERE id = ?');
    const findCatBySlug = tx.prepare('SELECT id FROM categories WHERE LOWER(slug) = LOWER(?) AND id != ?');
    const updateCat = tx.prepare(`
      UPDATE categories
      SET name = ?, slug = ?, parent_id = NULL, description = ?, display_order = ?, is_active = 1
      WHERE id = ?
    `);
    const insertCat = tx.prepare(`
      INSERT INTO categories (id, name, slug, parent_id, description, display_order, is_active)
      VALUES (?, ?, ?, NULL, ?, ?, 1)
    `);

    for (const cat of RENEWED_CATEGORIES) {
      const slugConflict = findCatBySlug.get(cat.slug, cat.id) as { id: string } | undefined;
      if (slugConflict) {
        tx.prepare('UPDATE categories SET slug = ?, is_active = 0 WHERE id = ?').run(
          `${cat.slug}-legacy-${slugConflict.id.slice(-4)}`,
          slugConflict.id
        );
      }

      const existingCat = findCatById.get(cat.id) as { id: string } | undefined;
      if (existingCat) {
        updateCat.run(cat.name, cat.slug, cat.description, cat.displayOrder, cat.id);
      } else {
        insertCat.run(cat.id, cat.name, cat.slug, cat.description, cat.displayOrder);
      }
    }

    if (RETIRED_CATEGORY_IDS.length > 0) {
      const placeholders = RETIRED_CATEGORY_IDS.map(() => '?').join(',');
      tx.prepare(`UPDATE categories SET is_active = 0 WHERE id IN (${placeholders})`).run(
        ...RETIRED_CATEGORY_IDS
      );
    }

    // 2. Soft-archive all legacy / discontinued products outside the 56 renewed product codes
    // Never hard-delete products or touch historical orders, order_items, invoices, or customers.
    const activeCodes = BILLING_CATALOGUE_SEED.map((item) => item.code.toUpperCase());
    const codePlaceholders = activeCodes.map(() => '?').join(',');
    tx.prepare(`
      UPDATE products
      SET status = 'archived', updated_at = datetime('now')
      WHERE UPPER(product_code) NOT IN (${codePlaceholders})
        AND UPPER(product_code) != 'SYS-SUBSCRIPTION'
        AND status != 'archived'
    `).run(...activeCodes);

    // 3. Upsert all 56 renewed products idempotently
    const findProd = tx.prepare('SELECT id, sku FROM products WHERE UPPER(product_code) = UPPER(?) LIMIT 1');
    const findInv = tx.prepare('SELECT id FROM inventory WHERE product_id = ? AND variant_id IS NULL LIMIT 1');
    const findSku = tx.prepare('SELECT id FROM products WHERE UPPER(sku) = UPPER(?)');

    const updateProd = tx.prepare(`
      UPDATE products
      SET name = ?,
          short_description = ?,
          detailed_description = ?,
          regular_price = ?,
          sale_price = ?,
          discount_pct = ?,
          category_id = ?,
          brand = 'Novo Productions',
          tags_json = ?,
          attributes_json = ?,
          status = ?,
          is_service = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `);

    const insertProd = tx.prepare(`
      INSERT INTO products (
        id, product_code, sku, barcode, name, slug, short_description, detailed_description,
        regular_price, sale_price, discount_pct, category_id, collection_id, brand,
        tags_json, attributes_json, status, is_service, view_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'Novo Productions', ?, ?, ?, ?, 0)
    `);
    const insertImg = tx.prepare(
      'INSERT INTO product_images (id, product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, 1, 0)'
    );
    const insertInv = tx.prepare(`
      INSERT INTO inventory (
        id, product_id, variant_id, sku, stock_quantity, low_stock_threshold, supplier_name, supplier_contact, allow_backorder, is_preorder
      ) VALUES (?, ?, NULL, ?, 100, 5, 'Novo Productions Catalog', 'novoproduction.support@gmail.com', 1, 0)
    `);
    const ensureBackorder = tx.prepare('UPDATE inventory SET allow_backorder = 1 WHERE product_id = ? AND variant_id IS NULL');

    BILLING_CATALOGUE_SEED.forEach((item, idx) => {
      const existing = findProd.get(item.code) as { id: string; sku: string } | undefined;
      const status = item.storefrontVisible ? 'published' : 'unpublished';
      const discVal = item.discountPct ?? 0;
      const tagsJson = JSON.stringify(
        item.priceNotSet ? ['Price on request', item.isService ? 'Service' : 'Print'] : [item.isService ? 'Service' : 'Print']
      );
      const attrsJson = JSON.stringify({
        billingStudio: true,
        sortOrder: item.sl,
        pricingRule: item.pricingRule,
        priceNotSet: item.priceNotSet,
        specialRule: item.specialRule || null,
        cardLine: item.cardLine,
        about: item.bio,
        whatYouGet: item.whatYouGet,
        discountNull: item.discountPct === null,
        customPriceRequired: item.priceNotSet,
      });

      if (existing) {
        updateProd.run(
          item.name,
          item.cardLine,
          item.bio,
          item.cost,
          item.sale,
          discVal,
          item.categoryId,
          tagsJson,
          attrsJson,
          status,
          item.isService ? 1 : 0,
          existing.id
        );

        const inv = findInv.get(existing.id) as { id: string } | undefined;
        if (!inv) {
          insertInv.run(generateId('inv'), existing.id, existing.sku || `NPB-${item.code}`);
        } else {
          ensureBackorder.run(existing.id);
        }
        return;
      }

      const pid = generateId('prod');
      let sku = `NPB-${item.code}`;
      if (findSku.get(sku)) {
        sku = `NPB-${item.code}-${item.sl}`;
      }
      const slug =
        item.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') +
        '-' +
        item.code.toLowerCase();

      insertProd.run(
        pid,
        item.code,
        sku,
        `891${String(100000 + idx)}`,
        item.name,
        slug,
        item.cardLine,
        item.bio,
        item.cost,
        item.sale,
        discVal,
        item.categoryId,
        tagsJson,
        attrsJson,
        status,
        item.isService ? 1 : 0
      );

      insertImg.run(generateId('img'), pid, '', item.name);
      insertInv.run(generateId('inv'), pid, sku);
    });

    // 4. Sync default billing system settings (without overwriting customized values)
    const insertSetting = tx.prepare(`
      INSERT OR IGNORE INTO system_settings (setting_key, setting_value, category)
      VALUES (?, ?, 'billing')
    `);
    for (const [k, v] of DEFAULT_BILLING_SETTINGS) {
      insertSetting.run(k, v);
    }
  });
}
