import { DEFAULT_STORE_SETTINGS } from './db';
import type {
  Coupon,
  HomepageSection,
  Order,
  OrderItem,
  OrderTrackingEvent,
  Product,
  ProductImage,
  ProductSpec,
  ProductVariant,
  StoreSettings,
} from './types';

export async function getStoreSettings(db: D1Database): Promise<StoreSettings> {
  const row = await db
    .prepare('SELECT value_json FROM store_settings WHERE key = ?')
    .bind('store_settings')
    .first<{ value_json: string }>();
  if (!row) return DEFAULT_STORE_SETTINGS;
  try {
    const parsed = JSON.parse(row.value_json) as Partial<StoreSettings>;
    return {
      general: { ...DEFAULT_STORE_SETTINGS.general, ...(parsed.general || {}) },
      payment: { ...DEFAULT_STORE_SETTINGS.payment, ...(parsed.payment || {}) },
      shipping: {
        ...DEFAULT_STORE_SETTINGS.shipping,
        ...(parsed.shipping || {}),
        governorateRates: {
          ...DEFAULT_STORE_SETTINGS.shipping.governorateRates,
          ...(parsed.shipping?.governorateRates || {}),
        },
      },
      appearance: { ...DEFAULT_STORE_SETTINGS.appearance, ...(parsed.appearance || {}) },
      seo: { ...DEFAULT_STORE_SETTINGS.seo, ...(parsed.seo || {}) },
    };
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

function mapProductRow(
  row: Record<string, unknown>,
  images: ProductImage[],
  variants: ProductVariant[]
): Product {
  let specifications: ProductSpec[] = [];
  try {
    specifications = JSON.parse(String(row.specifications_json || '[]'));
  } catch {
    specifications = [];
  }

  let tags: string[] = [];
  try {
    tags = JSON.parse(String(row.tags_json || '[]'));
  } catch {
    tags = [];
  }

  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    sku: String(row.sku),
    category_id: row.category_id !== null && row.category_id !== undefined ? Number(row.category_id) : null,
    category_name: row.category_name ? String(row.category_name) : undefined,
    category_slug: row.category_slug ? String(row.category_slug) : undefined,
    short_description: String(row.short_description || ''),
    full_description: String(row.full_description || ''),
    regular_price: Number(row.regular_price),
    sale_price: row.sale_price !== null && row.sale_price !== undefined ? Number(row.sale_price) : null,
    stock_quantity: Number(row.stock_quantity),
    low_stock_threshold: Number(row.low_stock_threshold ?? 5),
    status: String(row.status) as Product['status'],
    is_featured: Number(row.is_featured || 0),
    is_new_arrival: Number(row.is_new_arrival || 0),
    is_best_seller: Number(row.is_best_seller || 0),
    is_demo: Number(row.is_demo || 0),
    main_image: String(row.main_image || images[0]?.image_url || ''),
    images,
    variants,
    specifications,
    dimensions: String(row.dimensions || ''),
    materials: String(row.materials || ''),
    care_info: String(row.care_info || ''),
    tags,
    sales_count: Number(row.sales_count || 0),
    views_count: Number(row.views_count || 0),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function hydrateProducts(db: D1Database, rows: Array<Record<string, unknown>>): Promise<Product[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
  if (ids.length === 0) return [];

  const imgMap = new Map<number, ProductImage[]>();
  const varMap = new Map<number, ProductVariant[]>();

  const ID_CHUNK = 80;
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    const placeholders = chunk.map(() => '?').join(',');
    const [imgsRes, varsRes] = await db.batch([
      db
        .prepare(
          `SELECT id, product_id, image_url, sort_order, is_primary FROM product_images WHERE product_id IN (${placeholders}) ORDER BY is_primary DESC, sort_order ASC, id ASC`
        )
        .bind(...chunk),
      db
        .prepare(
          `SELECT id, product_id, name, option_value, price_delta, stock_quantity, sku_suffix FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY id ASC`
        )
        .bind(...chunk),
    ]);

    for (const im of (imgsRes.results || []) as unknown as ProductImage[]) {
      const pid = Number(im.product_id);
      const list = imgMap.get(pid) || [];
      list.push(im);
      imgMap.set(pid, list);
    }

    for (const v of (varsRes.results || []) as unknown as ProductVariant[]) {
      const pid = Number(v.product_id);
      const list = varMap.get(pid) || [];
      list.push(v);
      varMap.set(pid, list);
    }
  }

  return rows.map((row) => {
    const pid = Number(row.id);
    return mapProductRow(row, imgMap.get(pid) || [], varMap.get(pid) || []);
  });
}

export async function hydrateProduct(db: D1Database, row: Record<string, unknown>): Promise<Product> {
  const list = await hydrateProducts(db, [row]);
  return list[0];
}

export function hydrateHomepageSection(row: Record<string, unknown>): HomepageSection {
  let content: Record<string, unknown> = {};
  try {
    content = JSON.parse(String(row.content_json || '{}'));
  } catch {
    content = {};
  }
  return {
    id: Number(row.id),
    section_key: String(row.section_key),
    title: String(row.title || ''),
    subtitle: String(row.subtitle || ''),
    content,
    sort_order: Number(row.sort_order || 0),
    is_visible: Number(row.is_visible ?? 1),
    updated_at: String(row.updated_at || ''),
  };
}

function mapOrderRow(
  row: Record<string, unknown>,
  items: OrderItem[],
  tracking_events: OrderTrackingEvent[]
): Order {
  return {
    id: Number(row.id),
    order_number: String(row.order_number),
    customer_id: row.customer_id !== null && row.customer_id !== undefined ? Number(row.customer_id) : null,
    customer_name: String(row.customer_name),
    phone: String(row.phone),
    whatsapp: String(row.whatsapp || ''),
    governorate: String(row.governorate),
    city: String(row.city),
    address: String(row.address),
    notes: String(row.notes || ''),
    subtotal: Number(row.subtotal),
    discount_amount: Number(row.discount_amount || 0),
    coupon_code: row.coupon_code ? String(row.coupon_code) : null,
    shipping_cost: Number(row.shipping_cost || 0),
    total_amount: Number(row.total_amount),
    payment_method: String(row.payment_method) as Order['payment_method'],
    payment_plan: (row.payment_plan === 'full_100' ? 'full_100' : 'deposit_50') as Order['payment_plan'],
    amount_due_now:
      row.amount_due_now !== null &&
      row.amount_due_now !== undefined &&
      Number.isFinite(Number(row.amount_due_now)) &&
      Number(row.amount_due_now) >= 0
        ? Math.min(Number(row.total_amount), Number(row.amount_due_now))
        : row.payment_plan === 'full_100'
        ? Number(row.total_amount)
        : Math.round(Number(row.total_amount) * 0.5),
    payment_status: String(row.payment_status) as Order['payment_status'],
    order_status: String(row.order_status) as Order['order_status'],
    transaction_ref: row.transaction_ref ? String(row.transaction_ref) : null,
    payment_proof_url: row.payment_proof_url ? String(row.payment_proof_url) : null,
    internal_notes: String(row.internal_notes || ''),
    shipping_carrier: String(row.shipping_carrier || ''),
    tracking_code: String(row.tracking_code || ''),
    tracking_note: String(row.tracking_note || ''),
    pdf_report_url: String(row.pdf_report_url || ''),
    stock_deducted: Number(row.stock_deducted || 0),
    items,
    tracking_events,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function hydrateOrders(db: D1Database, rows: Array<Record<string, unknown>>): Promise<Order[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
  if (ids.length === 0) return [];

  const itemMap = new Map<number, OrderItem[]>();
  const eventMap = new Map<number, OrderTrackingEvent[]>();

  const ID_CHUNK = 80;
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    const placeholders = chunk.map(() => '?').join(',');
    const [itemsRes, eventsRes] = await db.batch([
      db.prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`).bind(...chunk),
      db
        .prepare(
          `SELECT * FROM order_tracking_events WHERE order_id IN (${placeholders}) ORDER BY created_at DESC, id DESC`
        )
        .bind(...chunk),
    ]);

    for (const item of (itemsRes.results || []) as unknown as OrderItem[]) {
      const oid = Number(item.order_id);
      const list = itemMap.get(oid) || [];
      list.push(item);
      itemMap.set(oid, list);
    }

    for (const ev of (eventsRes.results || []) as unknown as OrderTrackingEvent[]) {
      const oid = Number(ev.order_id);
      const list = eventMap.get(oid) || [];
      list.push(ev);
      eventMap.set(oid, list);
    }
  }

  return rows.map((row) => {
    const oid = Number(row.id);
    return mapOrderRow(row, itemMap.get(oid) || [], eventMap.get(oid) || []);
  });
}

export async function hydrateOrder(db: D1Database, row: Record<string, unknown>): Promise<Order> {
  const list = await hydrateOrders(db, [row]);
  return list[0];
}

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
}

export function computeShippingCost(governorate: string, subtotalAfterDiscount: number, settings: StoreSettings): number {
  if (settings.shipping.freeShippingThreshold > 0 && subtotalAfterDiscount >= settings.shipping.freeShippingThreshold) {
    return 0;
  }
  const exact = settings.shipping.governorateRates[governorate];
  if (typeof exact === 'number' && !Number.isNaN(exact)) {
    return Math.max(0, exact);
  }
  return Math.max(0, settings.shipping.defaultCost);
}

function parseCouponBoundaryDate(raw: string, bound: 'start' | 'end'): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = bound === 'start' ? 'T00:00:00.000' : 'T23:59:59.999';
    const ms = new Date(`${trimmed}${suffix}`).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  const ms = new Date(trimmed).getTime();
  return Number.isNaN(ms) ? null : ms;
}

export async function validateCouponForSubtotal(
  db: D1Database,
  codeRaw: string,
  subtotal: number,
  productIds: number[],
  categoryIds: Array<number | null>
): Promise<{ valid: boolean; coupon?: Coupon; discountAmount: number; error?: string }> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) {
    return { valid: false, discountAmount: 0, error: 'Coupon code is required.' };
  }
  const coupon = await db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ?').bind(code).first<Coupon>();
  if (!coupon) {
    return { valid: false, discountAmount: 0, error: 'Coupon code not found.' };
  }
  if (!coupon.is_active) {
    return { valid: false, discountAmount: 0, error: 'This coupon is currently inactive.' };
  }
  const now = Date.now();
  if (coupon.starts_at) {
    const startMs = parseCouponBoundaryDate(coupon.starts_at, 'start');
    if (startMs !== null && startMs > now) {
      return { valid: false, discountAmount: 0, error: 'This coupon has not started yet.' };
    }
  }
  if (coupon.expires_at) {
    const endMs = parseCouponBoundaryDate(coupon.expires_at, 'end');
    if (endMs !== null && endMs < now) {
      return { valid: false, discountAmount: 0, error: 'This coupon has expired.' };
    }
  }
  if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
    return { valid: false, discountAmount: 0, error: 'This coupon has reached its usage limit.' };
  }
  if (subtotal < coupon.min_order_amount) {
    return {
      valid: false,
      discountAmount: 0,
      error: `Minimum order amount of ${coupon.min_order_amount.toLocaleString()} EGP required.`,
    };
  }
  if (coupon.product_id && !productIds.includes(coupon.product_id)) {
    return { valid: false, discountAmount: 0, error: 'Coupon is not valid for the selected products.' };
  }
  if (coupon.category_id && !categoryIds.includes(coupon.category_id)) {
    return { valid: false, discountAmount: 0, error: 'Coupon is not valid for this product category.' };
  }

  let discountAmount = 0;
  if (coupon.discount_type === 'percentage') {
    discountAmount = Math.round((subtotal * coupon.discount_value) / 100);
  } else {
    discountAmount = Math.round(coupon.discount_value);
  }
  discountAmount = Math.max(0, Math.min(subtotal, discountAmount));
  return { valid: true, coupon, discountAmount };
}

export async function resolveValidUserId(db: D1Database, userId: number | null | undefined): Promise<number | null> {
  if (!userId || !Number.isInteger(userId) || userId <= 0) {
    return null;
  }
  const row = await db.prepare('SELECT id FROM users WHERE id = ?').bind(userId).first<{ id: number }>();
  return row ? row.id : null;
}

export async function logActivity(
  db: D1Database,
  userId: number | null | undefined,
  userName: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
): Promise<void> {
  try {
    const validUserId = await resolveValidUserId(db, userId);
    await db
      .prepare(
        'INSERT INTO activity_logs (user_id, user_name, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(validUserId, userName || 'System', action, entityType, entityId, details)
      .run();
  } catch {
    // Non-fatal audit log insert
  }
}

export async function createNotification(
  db: D1Database,
  type: string,
  title: string,
  message: string,
  link = ''
): Promise<void> {
  try {
    await db
      .prepare('INSERT INTO notifications (type, title, message, link) VALUES (?, ?, ?, ?)')
      .bind(type, title, message, link)
      .run();
  } catch {
    // Non-fatal notification insert
  }
}

// Chunked binary file storage in Cloudflare D1 (keeps every row < 600KB, safely under D1's 2MB row limit)
const RAW_CHUNK_SIZE = 393216; // 384KB raw -> ~512KB base64

function uint8ToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const step = 0x2000; // 8KB per spread call to avoid stack overflow in V8
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, i + step);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function saveMediaToD1(
  db: D1Database,
  id: string,
  folder: 'products' | 'proofs' | 'reports',
  filename: string,
  contentType: string,
  bytes: Uint8Array
): Promise<void> {
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += RAW_CHUNK_SIZE) {
    chunks.push(uint8ToBase64(bytes.subarray(offset, offset + RAW_CHUNK_SIZE)));
  }
  if (chunks.length === 0) chunks.push('');

  await db.batch([
    db.prepare('DELETE FROM media_chunks WHERE file_id = ?').bind(id),
    db.prepare('DELETE FROM media_files WHERE id = ?').bind(id),
    db
      .prepare('INSERT INTO media_files (id, folder, filename, content_type, size_bytes, chunk_count) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, folder, filename, contentType, bytes.length, chunks.length),
  ]);

  const BATCH_CHUNKS = 4; // Keep each D1 RPC payload ~2MB max
  for (let i = 0; i < chunks.length; i += BATCH_CHUNKS) {
    const slice = chunks.slice(i, i + BATCH_CHUNKS);
    await db.batch(
      slice.map((b64, offset) =>
        db.prepare('INSERT INTO media_chunks (file_id, chunk_index, data_b64) VALUES (?, ?, ?)').bind(id, i + offset, b64)
      )
    );
  }
}

export async function readMediaFromD1(
  db: D1Database,
  id: string
): Promise<{ contentType: string; filename: string; bytes: Uint8Array } | null> {
  const meta = await db
    .prepare('SELECT id, filename, content_type, size_bytes FROM media_files WHERE id = ?')
    .bind(id)
    .first<{ id: string; filename: string; content_type: string; size_bytes: number }>();
  if (!meta) return null;

  const chunksRes = await db
    .prepare('SELECT chunk_index, data_b64 FROM media_chunks WHERE file_id = ? ORDER BY chunk_index ASC')
    .bind(id)
    .all<{ chunk_index: number; data_b64: string }>();

  const decodedParts = (chunksRes.results || []).map((c) => base64ToUint8(c.data_b64));
  const totalLen = decodedParts.reduce((acc, part) => acc + part.length, 0);
  const full = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of decodedParts) {
    full.set(part, pos);
    pos += part.length;
  }

  return {
    contentType: meta.content_type,
    filename: meta.filename,
    bytes: full,
  };
}

export async function deleteMediaFromD1(db: D1Database, id: string): Promise<void> {
  try {
    await db.batch([
      db.prepare('DELETE FROM media_chunks WHERE file_id = ?').bind(id),
      db.prepare('DELETE FROM media_files WHERE id = ?').bind(id),
    ]);
  } catch {
    // non-fatal cleanup
  }
}
