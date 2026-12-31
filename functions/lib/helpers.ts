import { signProofUrl } from './auth';
import { DEFAULT_STORE_SETTINGS } from './db';
import {
  extractProductSkuFromNotification,
  findOrphanedNotificationIds,
  makeReviewSignature,
  notificationMatchesOrder,
  notificationMatchesProduct,
  notificationMatchesReview,
} from '../../src/lib/notificationUtils';
import type { NotificationItem } from '../../src/types';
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
  RefundStatus,
  StoreSettings,
} from './types';

export const MAX_MONEY_AMOUNT = 100_000_000;

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isValidCalendarDate(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [yStr, mStr, dStr] = raw.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function computeOrderFinancialsRow(o: Record<string, unknown>) {
  const total = roundMoney(Math.max(0, Number(o.total_amount || 0)));
  const dueNow =
    o.amount_due_now !== null &&
    o.amount_due_now !== undefined &&
    Number.isFinite(Number(o.amount_due_now)) &&
    Number(o.amount_due_now) >= 0
      ? Math.min(total, roundMoney(Number(o.amount_due_now)))
      : o.payment_plan === 'full_100'
      ? total
      : Math.round(total * 0.5);
  const remainingCod = roundMoney(Math.max(0, total - dueNow));
  const orderStatus = String(o.order_status || '');
  const paymentStatus = String(o.payment_status || '');
  const refundStatus = String(o.refund_status || (orderStatus === 'refunded' ? 'executed' : 'none'));
  const isCancelled = orderStatus === 'cancelled';
  const isFullRefunded = orderStatus === 'refunded';
  const isActive = !isCancelled && !isFullRefunded;
  const codSettled = Boolean(Number(o.cod_settled || 0)) && isActive;
  const depositCollected = isActive && paymentStatus === 'paid' ? dueNow : 0;
  const codCollected = isActive && remainingCod > 0 && codSettled ? remainingCod : 0;
  const confirmedPaidGross = roundMoney(depositCollected + codCollected);

  let executedRefund = 0;
  const recordedRefund = Number(o.refunded_amount || 0);
  if (isFullRefunded) {
    if (Number.isFinite(recordedRefund) && recordedRefund > 0) {
      executedRefund = roundMoney(Math.min(total, recordedRefund));
    } else if (paymentStatus === 'refunded') {
      executedRefund = dueNow;
    }
  } else if (isActive && refundStatus === 'executed') {
    if (Number.isFinite(recordedRefund) && recordedRefund > 0) {
      executedRefund = roundMoney(Math.min(confirmedPaidGross, recordedRefund));
    }
  }

  const netOrderSales = isActive ? roundMoney(Math.max(0, total - executedRefund)) : 0;
  const collectedCash = isActive ? roundMoney(Math.max(0, confirmedPaidGross - executedRefund)) : 0;
  const pendingPrepayment = isActive && paymentStatus !== 'paid' ? dueNow : 0;
  const pendingCod = isActive && remainingCod > 0 && !codSettled ? remainingCod : 0;

  return {
    total,
    dueNow,
    remainingCod,
    isActive,
    isCancelled,
    isFullRefunded,
    codSettled,
    depositCollected,
    codCollected,
    confirmedPaidGross,
    executedRefund,
    netOrderSales,
    collectedCash,
    pendingPrepayment,
    pendingCod,
  };
}

export function parseStoreSettingsJson(raw?: string | null): StoreSettings {
  if (!raw) return DEFAULT_STORE_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<StoreSettings>;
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

export async function getStoreSettings(db: D1Database): Promise<StoreSettings> {
  const row = await db
    .prepare('SELECT value_json, updated_at FROM store_settings WHERE key = ?')
    .bind('store_settings')
    .first<{ value_json: string; updated_at?: string }>();
  const parsed = parseStoreSettingsJson(row?.value_json);
  if (row?.updated_at) {
    return { ...parsed, updated_at: row.updated_at };
  }
  return parsed;
}

export async function getD1SyncVersion(db: D1Database): Promise<{ version: number; updatedAt: string }> {
  try {
    const row = await db
      .prepare("SELECT value_json, updated_at FROM store_settings WHERE key = 'sync_meta_v1'")
      .first<{ value_json?: string; updated_at?: string }>();
    if (row?.value_json) {
      const parsed = JSON.parse(row.value_json) as { version?: number; updatedAt?: string };
      return {
        version: Number(parsed.version) || 1,
        updatedAt: String(parsed.updatedAt || row.updated_at || new Date().toISOString()),
      };
    }
  } catch {
    // fall through to default
  }
  return { version: 1, updatedAt: new Date().toISOString() };
}

export async function bumpD1SyncVersion(db: D1Database): Promise<{ version: number; updatedAt: string }> {
  const now = new Date().toISOString();
  try {
    await db
      .prepare(
        `INSERT INTO store_settings (key, value_json, updated_at)
         VALUES ('sync_meta_v1', json_object('version', 1, 'updatedAt', ?), ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = json_object(
             'version', COALESCE(CAST(json_extract(store_settings.value_json, '$.version') AS INTEGER), 0) + 1,
             'updatedAt', excluded.updated_at
           ),
           updated_at = excluded.updated_at`
      )
      .bind(now, now)
      .run();
    return getD1SyncVersion(db);
  } catch {
    return { version: 1, updatedAt: now };
  }
}

// =========================================================================
// Cloudflare Edge Cache Helpers (Zero D1 reads on public storefront cache HIT)
// =========================================================================
function getCloudflareDefaultCache(): Cache | null {
  try {
    const c = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : undefined;
    return c || null;
  } catch {
    return null;
  }
}

const EDGE_CACHE_VERSION = 'v6';

function buildEdgeCacheKey(rawUrl: string): Request {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.set('__ecv', EDGE_CACHE_VERSION);
    return new Request(parsed.toString(), { method: 'GET' });
  } catch {
    return new Request(rawUrl, { method: 'GET' });
  }
}

export async function getEdgeCachedResponse(cacheUrl: string): Promise<Response | null> {
  const cache = getCloudflareDefaultCache();
  if (!cache) return null;
  try {
    const hit = await cache.match(buildEdgeCacheKey(cacheUrl));
    if (!hit) return null;
    const headers = new Headers(hit.headers);
    headers.set('X-Cache-Status', 'HIT');
    return new Response(hit.body, { status: hit.status, headers });
  } catch {
    return null;
  }
}

export function putEdgeCachedResponse(
  cacheUrl: string,
  response: Response,
  waitUntil?: (p: Promise<unknown>) => void
): void {
  const cache = getCloudflareDefaultCache();
  if (!cache) return;
  const writePromise = cache.put(buildEdgeCacheKey(cacheUrl), response.clone()).catch(() => {});
  if (waitUntil) {
    waitUntil(writePromise);
  }
}

export function purgeStorefrontEdgeCache(
  origin: string,
  extraPaths: string[] = [],
  waitUntil?: (p: Promise<unknown>) => void
): Promise<void> {
  const cache = getCloudflareDefaultCache();
  if (!cache) return Promise.resolve();
  const urls = Array.from(
    new Set([
      `${origin}/api/store/bootstrap`,
      `${origin}/api/store/products`,
      `${origin}/`,
      `${origin}/shop`,
      `${origin}/sitemap.xml`,
      ...extraPaths.map((p) => (p.startsWith('http') ? p : `${origin}${p.startsWith('/') ? '' : '/'}${p}`)),
    ])
  );
  const purgePromise = Promise.all(
    urls.map((u) => cache.delete(buildEdgeCacheKey(u)).catch(() => false))
  ).then(() => undefined);
  if (waitUntil) {
    waitUntil(purgePromise);
  }
  return purgePromise;
}

export async function recalculateCustomerStatsD1(db: D1Database, customerId: number | null): Promise<void> {
  if (!customerId) return;
  try {
    const stats = await db
      .prepare(`
        SELECT
          COUNT(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN 1 END) as active_cnt,
          COUNT(CASE WHEN order_status = 'refunded' THEN 1 END) as returned_cnt,
          COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN MAX(0, total_amount - CASE WHEN refund_status = 'executed' THEN COALESCE(refunded_amount, 0) ELSE 0 END) ELSE 0 END), 0) as total_spent,
          MAX(created_at) as last_order_at
        FROM orders
        WHERE customer_id = ?
      `)
      .bind(customerId)
      .first<{ active_cnt: number; returned_cnt: number; total_spent: number; last_order_at: string | null }>();
    if (stats) {
      await db
        .prepare(
          'UPDATE customers SET orders_count = ?, returned_orders_count = ?, total_spent = ?, last_order_at = COALESCE(?, last_order_at) WHERE id = ?'
        )
        .bind(
          Number(stats.active_cnt || 0),
          Number(stats.returned_cnt || 0),
          Number(stats.total_spent || 0),
          stats.last_order_at,
          customerId
        )
        .run();
    }
  } catch {
    // Non-fatal stats refresh
  }
}

function mapProductRow(
  row: Record<string, unknown>,
  images: ProductImage[],
  variants: ProductVariant[],
  ratingInfo?: { averageRating: number; reviewsCount: number }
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
    name_en: row.name_en ? String(row.name_en) : '',
    slug: String(row.slug),
    sku: String(row.sku),
    category_id: row.category_id !== null && row.category_id !== undefined ? Number(row.category_id) : null,
    category_name: row.category_name ? String(row.category_name) : undefined,
    category_slug: row.category_slug ? String(row.category_slug) : undefined,
    short_description: String(row.short_description || ''),
    short_description_en: row.short_description_en ? String(row.short_description_en) : '',
    full_description: String(row.full_description || ''),
    full_description_en: row.full_description_en ? String(row.full_description_en) : '',
    regular_price: Number(row.regular_price),
    sale_price: row.sale_price !== null && row.sale_price !== undefined ? Number(row.sale_price) : null,
    cost_price: Number(row.cost_price || 0),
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
    dimensions_en: row.dimensions_en ? String(row.dimensions_en) : '',
    materials: String(row.materials || ''),
    materials_en: row.materials_en ? String(row.materials_en) : '',
    care_info: String(row.care_info || ''),
    care_info_en: row.care_info_en ? String(row.care_info_en) : '',
    tags,
    sales_count: Number(row.sales_count || 0),
    views_count: Number(row.views_count || 0),
    average_rating: ratingInfo?.averageRating ?? 0,
    reviews_count: ratingInfo?.reviewsCount ?? 0,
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
  const ratingMap = new Map<number, { averageRating: number; reviewsCount: number }>();

  const ID_CHUNK = 80;
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    const placeholders = chunk.map(() => '?').join(',');
    const [imgsRes, varsRes, reviewsRes] = await db.batch([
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
      db
        .prepare(
          `SELECT product_id, COUNT(*) as cnt, AVG(rating) as avg_rating FROM product_reviews WHERE status = 'approved' AND product_id IN (${placeholders}) GROUP BY product_id`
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

    for (const rev of (reviewsRes.results || []) as Array<{ product_id: number; cnt: number; avg_rating: number }>) {
      const pid = Number(rev.product_id);
      const cnt = Number(rev.cnt || 0);
      const avg = cnt > 0 ? Math.round(Number(rev.avg_rating || 0) * 10) / 10 : 0;
      ratingMap.set(pid, { averageRating: avg, reviewsCount: cnt });
    }
  }

  return rows.map((row) => {
    const pid = Number(row.id);
    return mapProductRow(row, imgMap.get(pid) || [], varMap.get(pid) || [], ratingMap.get(pid));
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
    title_en: row.title_en ? String(row.title_en) : '',
    subtitle: String(row.subtitle || ''),
    subtitle_en: row.subtitle_en ? String(row.subtitle_en) : '',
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
  const totalAmount = Number(row.total_amount);
  const amountDueNow =
    row.amount_due_now !== null &&
    row.amount_due_now !== undefined &&
    Number.isFinite(Number(row.amount_due_now)) &&
    Number(row.amount_due_now) >= 0
      ? Math.min(totalAmount, Number(row.amount_due_now))
      : row.payment_plan === 'full_100'
      ? totalAmount
      : Math.round(totalAmount * 0.5);

  let whatsappLogs: Order['whatsapp_logs'] = [];
  try {
    const parsed = JSON.parse(String(row.whatsapp_logs_json || '[]'));
    if (Array.isArray(parsed)) whatsappLogs = parsed;
  } catch {
    whatsappLogs = [];
  }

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
    total_amount: totalAmount,
    payment_method: String(row.payment_method) as Order['payment_method'],
    payment_method_label: row.payment_method_label ? String(row.payment_method_label) : undefined,
    payment_plan: (row.payment_plan === 'full_100' ? 'full_100' : 'deposit_50') as Order['payment_plan'],
    amount_due_now: amountDueNow,
    remaining_amount: Math.max(0, totalAmount - amountDueNow),
    payment_status: String(row.payment_status) as Order['payment_status'],
    order_status: String(row.order_status) as Order['order_status'],
    transaction_ref: row.transaction_ref ? String(row.transaction_ref) : null,
    payment_proof_url: row.payment_proof_url ? String(row.payment_proof_url) : null,
    payment_proof_hash: row.payment_proof_hash ? String(row.payment_proof_hash) : null,
    duplicate_proof_warning: row.duplicate_proof_warning ? String(row.duplicate_proof_warning) : null,
    refunded_amount: Number.isFinite(Number(row.refunded_amount)) ? roundMoney(Math.max(0, Number(row.refunded_amount))) : 0,
    refund_status: (String(row.refund_status || (String(row.order_status) === 'refunded' ? 'executed' : 'none')) as RefundStatus),
    refund_reason: String(row.refund_reason || ''),
    refunded_at: row.refunded_at ? String(row.refunded_at) : null,
    invoice_ref: String(row.invoice_ref || ''),
    payment_verified_at: row.payment_verified_at ? String(row.payment_verified_at) : null,
    fulfilled_at: row.fulfilled_at ? String(row.fulfilled_at) : null,
    delivered_at: row.delivered_at ? String(row.delivered_at) : null,
    internal_notes: String(row.internal_notes || ''),
    shipping_carrier: String(row.shipping_carrier || ''),
    tracking_code: String(row.tracking_code || ''),
    tracking_note: String(row.tracking_note || ''),
    pdf_report_url: String(row.pdf_report_url || ''),
    voice_status: (() => {
      const raw = String(row.voice_status || 'awaiting_audio');
      if (raw === 'audio_embedded') return 'installed_tested';
      if (raw === 'not_required') return 'not_needed';
      return raw as Order['voice_status'];
    })(),
    voice_note: String(row.voice_note || ''),
    cod_settled: Boolean(Number(row.cod_settled || 0)),
    cod_settled_at: row.cod_settled_at ? String(row.cod_settled_at) : null,
    order_source: (String(row.order_source || 'storefront') as Order['order_source']),
    whatsapp_logs: whatsappLogs,
    stock_deducted: Number(row.stock_deducted || 0),
    inventory_returned: Boolean(Number(row.inventory_returned || 0)),
    items,
    tracking_events,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function sanitizePublicOrder(order: Order): Order {
  return {
    ...order,
    internal_notes: '',
    whatsapp_logs: [],
    duplicate_proof_warning: null,
    payment_proof_hash: null,
    refund_reason: '',
  };
}

export async function hydrateOrders(
  db: D1Database,
  rows: Array<Record<string, unknown>>,
  proofSecret?: string,
  options?: { includeTrackingEvents?: boolean }
): Promise<Order[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
  if (ids.length === 0) return [];

  const includeTrackingEvents = options?.includeTrackingEvents ?? true;
  const itemMap = new Map<number, OrderItem[]>();
  const eventMap = new Map<number, OrderTrackingEvent[]>();

  const ID_CHUNK = 80;
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    const placeholders = chunk.map(() => '?').join(',');
    const batchQueries = [
      db.prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`).bind(...chunk),
    ];
    if (includeTrackingEvents) {
      batchQueries.push(
        db
          .prepare(
            `SELECT * FROM order_tracking_events WHERE order_id IN (${placeholders}) ORDER BY created_at DESC, id DESC`
          )
          .bind(...chunk)
      );
    }
    const batchRes = await db.batch(batchQueries);
    const itemsRes = batchRes[0];
    const eventsRes = includeTrackingEvents ? batchRes[1] : null;

    for (const item of (itemsRes.results || []) as unknown as OrderItem[]) {
      const oid = Number(item.order_id);
      const list = itemMap.get(oid) || [];
      list.push(item);
      itemMap.set(oid, list);
    }

    if (eventsRes) {
      for (const ev of (eventsRes.results || []) as unknown as OrderTrackingEvent[]) {
        const oid = Number(ev.order_id);
        const list = eventMap.get(oid) || [];
        list.push(ev);
        eventMap.set(oid, list);
      }
    }
  }

  const mapped = rows.map((row) => {
    const oid = Number(row.id);
    return mapOrderRow(row, itemMap.get(oid) || [], eventMap.get(oid) || []);
  });

  if (proofSecret) {
    for (const order of mapped) {
      if (order.payment_proof_url) {
        order.payment_proof_url = await signProofUrl(order.payment_proof_url, proofSecret);
      }
    }
  }

  return mapped;
}

export async function hydrateOrder(
  db: D1Database,
  row: Record<string, unknown>,
  proofSecret?: string
): Promise<Order> {
  const list = await hydrateOrders(db, [row], proofSecret);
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

async function deleteNotificationIdsD1(db: D1Database, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    const placeholders = chunk.map(() => '?').join(', ');
    stmts.push(db.prepare(`DELETE FROM notifications WHERE id IN (${placeholders})`).bind(...chunk));
  }
  if (stmts.length > 0) {
    await db.batch(stmts);
  }
}

function normalizeNotificationRows(rows: Array<Record<string, unknown>>): NotificationItem[] {
  return rows.map((r) => ({
    id: Number(r.id),
    type: String(r.type || ''),
    title: String(r.title || ''),
    message: String(r.message || ''),
    link: String(r.link || ''),
    is_read: Number(r.is_read || 0) ? 1 : 0,
    created_at: String(r.created_at || ''),
  }));
}

export async function createNotification(
  db: D1Database,
  type: string,
  title: string,
  message: string,
  link = ''
): Promise<void> {
  try {
    if (type === 'low_stock') {
      const incomingSku = extractProductSkuFromNotification({ type, title, message, link });
      if (incomingSku) {
        const existingRes = await db
          .prepare("SELECT * FROM notifications WHERE type = 'low_stock' ORDER BY id DESC LIMIT 60")
          .all<Record<string, unknown>>();
        const existingRows = normalizeNotificationRows(existingRes.results || []);
        const dupIds = existingRows
          .filter((row) => extractProductSkuFromNotification(row) === incomingSku)
          .map((row) => row.id);
        await deleteNotificationIdsD1(db, dupIds);
      }
    }
    await db
      .prepare('INSERT INTO notifications (type, title, message, link) VALUES (?, ?, ?, ?)')
      .bind(type, title, message, link)
      .run();
  } catch {
    // Non-fatal notification insert
  }
}

export async function pruneAndFetchNotificationsD1(
  db: D1Database,
  limit = 100
): Promise<NotificationItem[]> {
  try {
    const [notifRes, ordersRes, productsRes, reviewsRes] = await db.batch([
      db.prepare('SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT ?').bind(Math.max(limit, 120)),
      db.prepare('SELECT id, order_number FROM orders'),
      db.prepare('SELECT id, name, sku, stock_quantity, low_stock_threshold FROM products'),
      db.prepare(`
        SELECT r.id, r.customer_name, p.name as product_name
        FROM product_reviews r
        LEFT JOIN products p ON p.id = r.product_id
      `),
    ]);

    const notifications = normalizeNotificationRows((notifRes.results || []) as Array<Record<string, unknown>>);
    if (notifications.length === 0) return [];

    const existingOrderNumbers = new Set<string>();
    const existingOrderIds = new Set<number>();
    for (const o of (ordersRes.results || []) as Array<Record<string, unknown>>) {
      const id = Number(o.id);
      if (Number.isFinite(id)) existingOrderIds.add(id);
      const ordNum = String(o.order_number || '').trim().toUpperCase();
      if (ordNum) existingOrderNumbers.add(ordNum);
    }

    const productsStockBySku = new Map<string, { stock: number; threshold: number }>();
    for (const p of (productsRes.results || []) as Array<Record<string, unknown>>) {
      const sku = String(p.sku || '').trim().toUpperCase();
      if (sku) {
        productsStockBySku.set(sku, {
          stock: Number(p.stock_quantity || 0),
          threshold: Number(p.low_stock_threshold || 5),
        });
      }
    }

    const existingReviewIds = new Set<number>();
    const existingReviewSignatures = new Set<string>();
    for (const r of (reviewsRes.results || []) as Array<Record<string, unknown>>) {
      const id = Number(r.id);
      if (Number.isFinite(id)) existingReviewIds.add(id);
      const cust = String(r.customer_name || '').trim();
      const prod = String(r.product_name || '').trim();
      if (cust && prod) {
        existingReviewSignatures.add(makeReviewSignature(cust, prod));
      }
    }

    const orphanIds = findOrphanedNotificationIds(notifications, {
      existingOrderNumbers,
      existingOrderIds,
      productsStockBySku,
      existingReviewIds,
      existingReviewSignatures,
    });

    if (orphanIds.length > 0) {
      await deleteNotificationIdsD1(db, orphanIds);
      const orphanSet = new Set(orphanIds);
      return notifications.filter((n) => !orphanSet.has(n.id)).slice(0, limit);
    }

    return notifications.slice(0, limit);
  } catch {
    return [];
  }
}

export async function deleteNotificationsForOrderD1(
  db: D1Database,
  orderNumber: string,
  orderId?: number | null
): Promise<void> {
  try {
    const res = await db
      .prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 250')
      .all<Record<string, unknown>>();
    const rows = normalizeNotificationRows(res.results || []);
    const toDelete = rows
      .filter((n) => notificationMatchesOrder(n, orderNumber, orderId))
      .map((n) => n.id);
    await deleteNotificationIdsD1(db, toDelete);
  } catch {
    // Non-fatal cleanup
  }
}

export async function deleteNotificationsForProductsD1(
  db: D1Database,
  products: Array<{ sku?: string | null; name?: string | null }>
): Promise<void> {
  if (products.length === 0) return;
  try {
    const res = await db
      .prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 250')
      .all<Record<string, unknown>>();
    const rows = normalizeNotificationRows(res.results || []);
    const toDelete = rows
      .filter((n) => products.some((p) => notificationMatchesProduct(n, p.sku, p.name)))
      .map((n) => n.id);
    await deleteNotificationIdsD1(db, toDelete);
  } catch {
    // Non-fatal cleanup
  }
}

export async function deleteNotificationsForReviewD1(
  db: D1Database,
  reviewId: number,
  customerName?: string | null,
  productName?: string | null
): Promise<void> {
  try {
    const res = await db
      .prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 250')
      .all<Record<string, unknown>>();
    const rows = normalizeNotificationRows(res.results || []);
    const toDelete = rows
      .filter((n) => notificationMatchesReview(n, reviewId, customerName, productName))
      .map((n) => n.id);
    await deleteNotificationIdsD1(db, toDelete);
  } catch {
    // Non-fatal cleanup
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
