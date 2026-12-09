import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  CATALOG_SEED_VERSION,
  createInitialCategories,
  createInitialCmsPages,
  createInitialCoupons,
  createInitialHomepageSections,
  createInitialProducts,
  DEFAULT_STORE_SETTINGS,
} from './src/lib/localStoreSeed.ts';
import { getLocalizedProductText } from './src/i18n.ts';
import {
  getLifecycleStageForOrderStatus,
  LIFECYCLE_STAGE_RANK,
  type LifecycleStageKey,
} from './src/utils/whatsappMessaging.ts';
import type {
  ActivityLog,
  AdminRole,
  AdminUser,
  Category,
  CmsPage,
  Coupon,
  Customer,
  CustomerSegment,
  Expense,
  ExpenseCategory,
  HomepageSection,
  InventoryLog,
  NotificationItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderTrackingEvent,
  PaymentStatus,
  Product,
  ProductImage,
  ProductVariant,
  StoreSettings,
  VoiceStatus,
  WhatsAppMessageLog,
  WhatsAppMessageStage,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'bimmypo-db.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const PROOFS_DIR = path.join(UPLOADS_DIR, 'proofs');
const MEDIA_DIR = path.join(UPLOADS_DIR, 'media');
const PDFS_DIR = path.join(DATA_DIR, 'pdfs');

for (const dir of [DATA_DIR, UPLOADS_DIR, PROOFS_DIR, MEDIA_DIR, PDFS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

interface StoredUser extends AdminUser {
  password_hash: string;
}

interface StoredSession {
  token: string;
  userId: number;
  email: string;
  name: string;
  role: AdminRole;
  exp: number;
}

interface StoredOrder extends Order {
  idempotency_key?: string | null;
}

interface StoreDatabase {
  seedVersion?: number;
  nextIds: {
    user: number;
    category: number;
    product: number;
    productImage: number;
    productVariant: number;
    customer: number;
    order: number;
    orderItem: number;
    trackingEvent: number;
    coupon: number;
    inventoryLog: number;
    newsletter: number;
    notification: number;
    activityLog: number;
    expense?: number;
  };
  users: StoredUser[];
  sessions: Record<string, StoredSession>;
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  homepageSections: HomepageSection[];
  cmsPages: CmsPage[];
  coupons: Coupon[];
  customers: Customer[];
  orders: StoredOrder[];
  expenses?: Expense[];
  inventoryLogs: InventoryLog[];
  newsletter: Array<{ id: number; email: string; created_at: string }>;
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
}

type Permission =
  | 'overview:read'
  | 'products:manage'
  | 'categories:manage'
  | 'orders:manage'
  | 'customers:read'
  | 'inventory:manage'
  | 'homepage:manage'
  | 'cms:manage'
  | 'coupons:manage'
  | 'settings:manage'
  | 'users:manage'
  | 'reports:read';

const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  super_admin: [
    'overview:read',
    'products:manage',
    'categories:manage',
    'orders:manage',
    'customers:read',
    'inventory:manage',
    'homepage:manage',
    'cms:manage',
    'coupons:manage',
    'settings:manage',
    'users:manage',
    'reports:read',
  ],
  admin: [
    'overview:read',
    'products:manage',
    'categories:manage',
    'orders:manage',
    'customers:read',
    'inventory:manage',
    'homepage:manage',
    'cms:manage',
    'coupons:manage',
    'settings:manage',
    'reports:read',
  ],
  order_manager: ['overview:read', 'orders:manage', 'customers:read', 'reports:read'],
  product_manager: ['overview:read', 'products:manage', 'categories:manage', 'inventory:manage', 'homepage:manage'],
};

const ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  'new',
  'pending_payment',
  'payment_pending_verification',
  'paid',
  'processing',
  'ready_for_shipping',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'refunded',
];

const ALLOWED_WHATSAPP_STAGES: WhatsAppMessageStage[] = [
  'order_placed',
  'order_confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'voice_request',
  'address_confirmation',
];

const ALLOWED_PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'pending_verification', 'paid', 'rejected', 'refunded'];
const ALLOWED_VOICE_STATUSES: VoiceStatus[] = ['not_needed', 'awaiting_audio', 'audio_received', 'installed_tested'];
const ALLOWED_ORDER_SOURCES: OrderSource[] = ['website', 'whatsapp', 'instagram', 'tiktok', 'phone', 'manual'];
const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PROOF_UPLOAD_PATH_RE = /^\/uploads\/proofs\/[a-zA-Z0-9._-]+$/;
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_INLINE_IMAGE_DATA_URL_LEN = 2_000_000;

function safeDecodeParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

function isSafeHttpUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  if (!/^https?:\/\//i.test(val)) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const PROTECTED_CMS_SLUGS = new Set([
  'about-us',
  'contact-us',
  'privacy-policy',
  'terms-conditions',
  'shipping-policy',
  'return-policy',
]);

function isSafeCtaLink(raw: string): boolean {
  const val = raw.trim();
  if (!val || val === 'whatsapp') return true;
  if (val.startsWith('/') && !val.startsWith('//') && !val.includes('..')) return true;
  return isSafeHttpUrl(val);
}

function isSafeImageUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  if (val.startsWith('/') && !val.startsWith('//') && !val.includes('..')) {
    return true;
  }
  if (/^https?:\/\//i.test(val)) {
    return isSafeHttpUrl(val);
  }
  return val.length <= MAX_INLINE_IMAGE_DATA_URL_LEN && SAFE_RASTER_DATA_IMAGE_RE.test(val);
}

function isSafePaymentProofUrl(raw: string): boolean {
  const val = raw.trim();
  if (SAFE_PROOF_UPLOAD_PATH_RE.test(val) && !val.includes('..')) {
    return true;
  }
  return val.length <= MAX_INLINE_IMAGE_DATA_URL_LEN && SAFE_RASTER_DATA_IMAGE_RE.test(val);
}

function generateUniqueOrderNumber(db: StoreDatabase): string {
  const yearPrefix = new Date().getFullYear().toString().slice(-2);
  for (let attempt = 0; attempt < 10; attempt++) {
    const timePart = String(Date.now()).slice(-5);
    const randPart = crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 3);
    const candidate = `13PX-${yearPrefix}${timePart}${randPart}`;
    if (!db.orders.some((o) => o.order_number === candidate)) {
      return candidate;
    }
  }
  return `13PX-${yearPrefix}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function pruneExpiredSessions(db: StoreDatabase): void {
  const now = Date.now();
  for (const [tok, sess] of Object.entries(db.sessions)) {
    if (!sess || now > sess.exp) {
      delete db.sessions[tok];
    }
  }
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(ip) || []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      const oldestInWindow = recent[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    buckets.set(ip, recent);
    if (buckets.size > 1000) {
      for (const [key, timestamps] of buckets.entries()) {
        if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
          buckets.delete(key);
        }
      }
    }
    next();
  };
}

function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function randomToken(): string {
  return `${crypto.randomBytes(24).toString('hex')}.${crypto.randomBytes(24).toString('hex')}`;
}

function getEnvAdminPasscode(): string {
  return String(process.env.ADMIN_PASSCODE || '').trim();
}

function createSeedDatabase(): StoreDatabase {
  const now = nowIso();
  return {
    seedVersion: CATALOG_SEED_VERSION,
    nextIds: {
      user: 1,
      category: 6,
      product: 13,
      productImage: 13,
      productVariant: 25,
      customer: 1,
      order: 1,
      orderItem: 1,
      trackingEvent: 1,
      coupon: 2,
      inventoryLog: 1,
      newsletter: 1,
      notification: 1,
      activityLog: 1,
      expense: 1,
    },
    users: [],
    sessions: {},
    settings: JSON.parse(JSON.stringify(DEFAULT_STORE_SETTINGS)) as StoreSettings,
    categories: createInitialCategories(now),
    products: createInitialProducts(now),
    homepageSections: createInitialHomepageSections(now),
    cmsPages: createInitialCmsPages(now),
    coupons: createInitialCoupons(now),
    customers: [],
    orders: [],
    expenses: [],
    inventoryLogs: [],
    newsletter: [],
    notifications: [],
    activityLogs: [],
  };
}

let cachedDb: StoreDatabase | null = null;

function loadDb(): StoreDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StoreDatabase;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.categories)) {
        if (!Array.isArray(parsed.expenses)) parsed.expenses = [];
        if (!parsed.nextIds.expense) parsed.nextIds.expense = 1;
        cachedDb = parsed;
        return cachedDb;
      }
    }
  } catch {
    // fall through to seed
  }
  const seeded = createSeedDatabase();
  saveDb(seeded);
  return seeded;
}

function saveDb(db: StoreDatabase): void {
  cachedDb = db;
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function getMergedSettings(db: StoreDatabase): StoreSettings {
  const s = db.settings || DEFAULT_STORE_SETTINGS;
  return {
    general: { ...DEFAULT_STORE_SETTINGS.general, ...(s.general || {}) },
    payment: { ...DEFAULT_STORE_SETTINGS.payment, ...(s.payment || {}) },
    shipping: {
      ...DEFAULT_STORE_SETTINGS.shipping,
      ...(s.shipping || {}),
      governorateRates: {
        ...DEFAULT_STORE_SETTINGS.shipping.governorateRates,
        ...(s.shipping?.governorateRates || {}),
      },
    },
    appearance: { ...DEFAULT_STORE_SETTINGS.appearance, ...(s.appearance || {}) },
    seo: { ...DEFAULT_STORE_SETTINGS.seo, ...(s.seo || {}) },
  };
}

function findMatchingVariant(prod: Product, variantLabel: string): ProductVariant | undefined {
  const clean = variantLabel.trim();
  if (!clean || !prod.variants?.length) return undefined;
  const direct = prod.variants.find((v) => v.option_value === clean);
  if (direct) return direct;
  const enProd = getLocalizedProductText(prod, 'en');
  const enIdx = (enProd.variants || []).findIndex((v) => v.option_value === clean);
  if (enIdx >= 0 && prod.variants[enIdx]) {
    return prod.variants[enIdx];
  }
  return undefined;
}

function recalculateCustomerStats(db: StoreDatabase, customerId: number | null | undefined): void {
  if (!customerId) return;
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) return;
  const allCustomerOrders = db.orders.filter((o) => o.customer_id === customerId);
  const activeOrders = allCustomerOrders.filter((o) => !['cancelled', 'refunded'].includes(o.order_status));
  const returnedOrders = allCustomerOrders.filter((o) => ['cancelled', 'refunded'].includes(o.order_status));
  customer.orders_count = activeOrders.length;
  customer.returned_orders_count = returnedOrders.length;
  customer.total_spent = activeOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
}

function hydrateProduct(db: StoreDatabase, p: Product): Product {
  const cat = p.category_id ? db.categories.find((c) => c.id === p.category_id) : undefined;
  return {
    ...p,
    category_name: cat?.name,
    category_slug: cat?.slug,
    images: [...(p.images || [])].sort((a, b) => b.is_primary - a.is_primary || a.sort_order - b.sort_order || a.id - b.id),
    variants: [...(p.variants || [])],
    specifications: [...(p.specifications || [])],
    tags: [...(p.tags || [])],
  };
}

function hydrateOrder(o: StoredOrder): Order {
  const { idempotency_key: _ignored, ...rest } = o;
  return {
    ...rest,
    amount_due_now:
      o.amount_due_now !== undefined &&
      o.amount_due_now !== null &&
      Number.isFinite(Number(o.amount_due_now)) &&
      Number(o.amount_due_now) >= 0
        ? Math.min(Number(o.total_amount), Number(o.amount_due_now))
        : o.payment_plan === 'full_100'
        ? Number(o.total_amount)
        : Math.round(Number(o.total_amount) * 0.5),
    items: [...(o.items || [])],
    tracking_events: [...(o.tracking_events || [])].sort(
      (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id
    ),
    whatsapp_logs: [...(o.whatsapp_logs || [])].sort(
      (a, b) => b.sent_at.localeCompare(a.sent_at) || b.id - a.id
    ),
  };
}

function computeShippingCost(governorate: string, subtotalAfterDiscount: number, settings: StoreSettings): number {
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

function validateCouponForSubtotal(
  db: StoreDatabase,
  codeRaw: string,
  subtotal: number,
  productIds: number[],
  categoryIds: Array<number | null>
): { valid: boolean; coupon?: Coupon; discountAmount: number; error?: string } {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { valid: false, discountAmount: 0, error: 'Coupon code is required.' };
  const coupon = db.coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon) return { valid: false, discountAmount: 0, error: 'Coupon code not found.' };
  if (!coupon.is_active) return { valid: false, discountAmount: 0, error: 'This coupon is currently inactive.' };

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

  let discountAmount =
    coupon.discount_type === 'percentage'
      ? Math.round((subtotal * coupon.discount_value) / 100)
      : Math.round(coupon.discount_value);
  discountAmount = Math.max(0, Math.min(subtotal, discountAmount));
  return { valid: true, coupon, discountAmount };
}

function logActivity(
  db: StoreDatabase,
  userId: number | null | undefined,
  userName: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
): void {
  const validUserId = userId && db.users.some((u) => u.id === userId) ? userId : null;
  db.activityLogs.unshift({
    id: db.nextIds.activityLog++,
    user_id: validUserId,
    user_name: userName || 'System',
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
    created_at: nowIso(),
  });
  if (db.activityLogs.length > 200) db.activityLogs.length = 200;
}

function createNotification(db: StoreDatabase, type: string, title: string, message: string, link = ''): void {
  db.notifications.unshift({
    id: db.nextIds.notification++,
    type,
    title,
    message,
    link,
    is_read: 0,
    created_at: nowIso(),
  });
  if (db.notifications.length > 100) db.notifications.length = 100;
}

function parseCouponInput(db: StoreDatabase, b: Record<string, unknown>, fallback?: Coupon) {
  const code = String(b.code ?? fallback?.code ?? '').trim().toUpperCase();
  if (!code) throw new Error('Coupon code is required.');
  const rawType = String(b.discount_type ?? fallback?.discount_type ?? 'percentage');
  const discountType: 'percentage' | 'fixed' = rawType === 'fixed' ? 'fixed' : 'percentage';
  const discountValue = Number(b.discount_value ?? fallback?.discount_value);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new Error('Discount value must be greater than 0.');
  }
  if (discountType === 'percentage' && discountValue > 100) {
    throw new Error('Percentage discount cannot exceed 100%.');
  }
  const minOrderAmount =
    b.min_order_amount !== undefined ? Number(b.min_order_amount) : Number(fallback?.min_order_amount ?? 0);
  if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
    throw new Error('Minimum order amount cannot be negative.');
  }
  let maxUses: number | null = null;
  const maxUsesRaw = b.max_uses !== undefined ? b.max_uses : fallback?.max_uses;
  if (maxUsesRaw !== null && maxUsesRaw !== undefined && maxUsesRaw !== '') {
    const parsedMax = Math.floor(Number(maxUsesRaw));
    if (!Number.isFinite(parsedMax) || parsedMax < 1) {
      throw new Error('Max uses must be at least 1 or left blank for unlimited.');
    }
    maxUses = parsedMax;
  }
  const startsAtRaw = b.starts_at !== undefined ? b.starts_at : fallback?.starts_at;
  const expiresAtRaw = b.expires_at !== undefined ? b.expires_at : fallback?.expires_at;
  const startsAt = startsAtRaw ? String(startsAtRaw).trim().slice(0, 10) : null;
  const expiresAt = expiresAtRaw ? String(expiresAtRaw).trim().slice(0, 10) : null;
  if (startsAt && expiresAt && expiresAt < startsAt) {
    throw new Error('End date cannot be earlier than start date.');
  }
  const catRaw = b.category_id !== undefined ? b.category_id : fallback?.category_id;
  const categoryId = catRaw ? Number(catRaw) : null;
  if (categoryId !== null && !db.categories.some((c) => c.id === categoryId)) {
    throw new Error('Selected category no longer exists.');
  }
  const prodRaw = b.product_id !== undefined ? b.product_id : fallback?.product_id;
  const productId = prodRaw ? Number(prodRaw) : null;
  if (productId !== null && !db.products.some((p) => p.id === productId)) {
    throw new Error('Selected product no longer exists.');
  }
  const activeRaw = b.is_active !== undefined ? b.is_active : fallback?.is_active ?? 1;
  const isActive = activeRaw === false || activeRaw === 0 || activeRaw === '0' ? 0 : 1;

  return {
    code,
    discountType,
    discountValue,
    minOrderAmount,
    maxUses,
    startsAt,
    expiresAt,
    categoryId,
    productId,
    isActive,
  };
}

function requireAdmin(
  req: Request,
  res: Response,
  db: StoreDatabase,
  permission?: Permission
): StoredSession | null {
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }
  const token = auth.slice(7).trim();
  const session = db.sessions[token];
  if (!session || Date.now() > session.exp) {
    if (session) {
      delete db.sessions[token];
      saveDb(db);
    }
    res.status(401).json({ error: 'Invalid or expired session' });
    return null;
  }
  if (session.userId > 0) {
    const userRow = db.users.find((u) => u.id === session.userId);
    if (!userRow || !userRow.is_active) {
      delete db.sessions[token];
      saveDb(db);
      res.status(401).json({ error: 'Account disabled or removed' });
      return null;
    }
    // Sync role and display name live so demotions take effect immediately
    session.role = userRow.role;
    session.name = userRow.name;
  }
  if (permission && !ROLE_PERMISSIONS[session.role]?.includes(permission)) {
    res.status(403).json({ error: 'Insufficient permissions for this action' });
    return null;
  }
  return session;
}

async function parseMultipartRequest(req: Request, maxBytes: number): Promise<FormData> {
  const contentType = String(req.headers['content-type'] || '');
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    throw new Error('Expected multipart/form-data upload.');
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error('Uploaded file exceeds maximum allowed size.');
    }
    chunks.push(buf);
  }
  const rawBuffer = Buffer.concat(chunks);
  const webRes = new globalThis.Response(rawBuffer, {
    headers: { 'content-type': contentType },
  });
  return webRes.formData();
}

const IMAGE_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function hasValidImageSignature(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

async function saveUploadedImage(file: File, folder: 'proofs' | 'media'): Promise<string> {
  const ext = IMAGE_MIME_EXT[file.type];
  if (!ext) {
    throw new Error('Only JPG, PNG, and WEBP images are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image exceeds 5MB limit.');
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidImageSignature(buffer, file.type)) {
    throw new Error('Uploaded file content does not match an allowed image format.');
  }
  const filename = `${crypto.randomBytes(16).toString('hex')}${ext}`;
  const targetDir = folder === 'proofs' ? PROOFS_DIR : MEDIA_DIR;
  const resolved = path.resolve(targetDir, filename);
  if (!resolved.startsWith(targetDir + path.sep)) {
    throw new Error('Invalid upload target path.');
  }
  fs.writeFileSync(resolved, buffer);
  return `/uploads/${folder}/${filename}`;
}

function getSafePdfPath(orderNumber: string): string | null {
  const clean = orderNumber.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!clean) return null;
  const resolved = path.resolve(PDFS_DIR, `${clean}.pdf`);
  if (!resolved.startsWith(PDFS_DIR + path.sep)) return null;
  return resolved;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    try {
      decodeURIComponent(req.path);
    } catch {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/pdfs/')) {
        res.status(400).json({ error: 'Malformed URL path.' });
        return;
      }
      res.redirect(302, '/');
      return;
    }
    next();
  });

  app.use('/api', express.json({ limit: '2mb' }));
  app.use('/api/admin', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const authRateLimit = createRateLimiter(20, 15 * 60 * 1000);
  const publicWriteRateLimit = createRateLimiter(30, 15 * 60 * 1000);
  const publicLookupRateLimit = createRateLimiter(60, 15 * 60 * 1000);

  // ==========================================
  // HEALTH & SAFE PUBLIC UPLOADS
  // ==========================================

  app.get('/api/health', (_req, res) => {
    res.setHeader('X-Bimmypo-Runtime', 'express-node');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, runtime: 'express-node' });
  });

  app.get('/uploads/:folder/:filename', (req, res) => {
    const folder = req.params.folder;
    if (folder !== 'proofs' && folder !== 'media') {
      res.status(404).end();
      return;
    }
    const baseDir = folder === 'proofs' ? PROOFS_DIR : MEDIA_DIR;
    const safeName = path.basename(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      res.status(400).end();
      return;
    }
    const resolved = path.resolve(baseDir, safeName);
    if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const contentType =
      ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : undefined;
    if (contentType) {
      res.setHeader('Content-Type', contentType);
    }
    if (folder === 'proofs') {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Disposition', 'inline');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    res.sendFile(resolved);
  });

  // ==========================================
  // STOREFRONT PUBLIC API
  // ==========================================

  app.get('/api/store/bootstrap', (_req, res) => {
    const db = loadDb();
    const settings = getMergedSettings(db);
    const categories = db.categories
      .filter((c) => c.is_visible === 1)
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
      .map((c) => ({
        ...c,
        product_count: db.products.filter((p) => p.category_id === c.id && p.status === 'published').length,
      }));
    const homepageSections = db.homepageSections
      .filter((s) => s.is_visible === 1)
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    const products = db.products
      .filter((p) => p.status === 'published')
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
      .map((p) => hydrateProduct(db, p));
    const cmsPages = db.cmsPages
      .map((p) => ({ slug: p.slug, title: p.title, subtitle: p.subtitle }))
      .sort((a, b) => a.slug.localeCompare(b.slug));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ settings, categories, homepageSections, products, cmsPages });
  });

  app.get('/api/store/products', (req, res) => {
    const db = loadDb();
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const minPrice = typeof req.query.minPrice === 'string' ? req.query.minPrice : null;
    const maxPrice = typeof req.query.maxPrice === 'string' ? req.query.maxPrice : null;
    const inStock = req.query.inStock;
    const isNew = req.query.isNew;
    const isBestSeller = req.query.isBestSeller;
    const onSale = req.query.onSale;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

    let list = db.products.filter((p) => p.status === 'published').map((p) => hydrateProduct(db, p));
    if (category && category !== 'all') {
      list = list.filter((p) => p.category_slug === category);
    }
    if (search) {
      list = list.filter((p) => {
        const hay = [
          p.name,
          p.slug,
          p.sku,
          p.short_description,
          p.category_name || '',
          p.category_slug || '',
          ...(p.tags || []),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(search);
      });
    }
    if (minPrice !== null && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      const min = Number(minPrice);
      list = list.filter((p) => (p.sale_price ?? p.regular_price) >= min);
    }
    if (maxPrice !== null && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      const max = Number(maxPrice);
      list = list.filter((p) => (p.sale_price ?? p.regular_price) <= max);
    }
    if (inStock === 'true') list = list.filter((p) => p.stock_quantity > 0);
    if (isNew === 'true') list = list.filter((p) => p.is_new_arrival === 1);
    if (isBestSeller === 'true') list = list.filter((p) => p.is_best_seller === 1);
    if (onSale === 'true') list = list.filter((p) => p.sale_price !== null && p.sale_price < p.regular_price);

    list.sort((a, b) => {
      const priceA = a.sale_price ?? a.regular_price;
      const priceB = b.sale_price ?? b.regular_price;
      switch (sort) {
        case 'oldest':
          return a.created_at.localeCompare(b.created_at) || a.id - b.id;
        case 'price_asc':
          return priceA - priceB;
        case 'price_desc':
          return priceB - priceA;
        case 'best_selling':
          return b.sales_count - a.sales_count || b.id - a.id;
        case 'popular':
          return b.views_count - a.views_count || b.sales_count - a.sales_count;
        default:
          return b.created_at.localeCompare(a.created_at) || b.id - a.id;
      }
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json(list);
  });

  app.get('/api/store/products/:slug', (req, res) => {
    const db = loadDb();
    const slug = decodeURIComponent(req.params.slug || '');
    const found = db.products.find((p) => p.slug === slug && p.status === 'published');
    if (!found) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    found.views_count = (found.views_count || 0) + 1;
    saveDb(db);
    const product = hydrateProduct(db, found);
    const related = db.products
      .filter(
        (p) =>
          p.status === 'published' &&
          p.id !== product.id &&
          (p.category_id === product.category_id || p.is_best_seller === 1)
      )
      .sort((a, b) => {
        const sameA = a.category_id === product.category_id ? 0 : 1;
        const sameB = b.category_id === product.category_id ? 0 : 1;
        return sameA - sameB || b.sales_count - a.sales_count;
      })
      .slice(0, 4)
      .map((p) => hydrateProduct(db, p));
    res.json({ product, related });
  });

  app.get('/api/store/pages/:slug', (req, res) => {
    const db = loadDb();
    const slug = decodeURIComponent(req.params.slug || '');
    const page = db.cmsPages.find((p) => p.slug === slug);
    if (!page) {
      res.status(404).json({ error: 'Page not found' });
      return;
    }
    res.json(page);
  });

  app.post('/api/store/newsletter', publicWriteRateLimit, (req, res) => {
    const db = loadDb();
    const b = (req.body || {}) as Record<string, unknown>;
    const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!db.newsletter.some((n) => n.email === email)) {
      db.newsletter.unshift({ id: db.nextIds.newsletter++, email, created_at: nowIso() });
      saveDb(db);
    }
    res.json({ success: true, message: 'Subscribed to bimmypo drop notifications.' });
  });

  app.post('/api/store/coupons/validate', publicLookupRateLimit, (req, res) => {
    const db = loadDb();
    const b = (req.body || {}) as Record<string, unknown>;
    const code = String(b.code || '');
    const items = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'Cart is empty.' });
      return;
    }

    let subtotal = 0;
    const productIds: number[] = [];
    const categoryIds: Array<number | null> = [];
    for (const item of items) {
      const prod = db.products.find((p) => p.id === Number(item.productId) && p.status === 'published');
      if (!prod) continue;
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
      let unitPrice = prod.sale_price ?? prod.regular_price;
      const variantLabel = item.variantLabel ? String(item.variantLabel).trim() : '';
      if (variantLabel) {
        const variant = findMatchingVariant(prod, variantLabel);
        if (variant) unitPrice += Number(variant.price_delta);
      }
      subtotal += unitPrice * qty;
      productIds.push(prod.id);
      categoryIds.push(prod.category_id);
    }

    const result = validateCouponForSubtotal(db, code, subtotal, productIds, categoryIds);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      valid: true,
      code: result.coupon?.code,
      discountType: result.coupon?.discount_type,
      discountValue: result.coupon?.discount_value,
      discountAmount: result.discountAmount,
    });
  });

  app.post('/api/store/upload-proof', publicWriteRateLimit, async (req, res) => {
    try {
      const fd = await parseMultipartRequest(req, 6 * 1024 * 1024);
      const file = fd.get('file');
      if (!(file instanceof File)) {
        res.status(400).json({ error: 'No valid image uploaded (JPG, PNG, WEBP up to 5MB).' });
        return;
      }
      const url = await saveUploadedImage(file, 'proofs');
      res.json({ url, sizeBytes: file.size, mimeType: file.type });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  });

  app.post('/api/store/orders', publicWriteRateLimit, (req, res) => {
    const db = loadDb();
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const customerName = String(body.customerName || '').trim().slice(0, 140);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const whatsapp = String(body.whatsapp || phone).trim().slice(0, 40);
      const governorate = String(body.governorate || '').trim().slice(0, 80);
      const city = String(body.city || '').trim().slice(0, 100);
      const address = String(body.address || '').trim().slice(0, 400);
      const notes = String(body.notes || '').trim().slice(0, 1000);
      const paymentMethod =
        body.paymentMethod === 'instapay' ? 'instapay' : body.paymentMethod === 'whatsapp' ? 'whatsapp' : null;
      const paymentPlan = body.paymentPlan === 'full_100' ? 'full_100' : 'deposit_50';
      const transactionRef = body.transactionRef ? String(body.transactionRef).trim().slice(0, 120) : null;
      const paymentProofUrl = body.paymentProofUrl ? String(body.paymentProofUrl).trim() : null;
      const couponCode = body.couponCode ? String(body.couponCode).trim().toUpperCase().slice(0, 64) : null;
      const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim().slice(0, 128) : null;
      const itemsInput = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];

      if (!customerName || !phone || !governorate || !city || !address || !paymentMethod) {
        res.status(400).json({ error: 'Please complete all required customer and payment fields.' });
        return;
      }
      if (normalizePhoneDigits(phone).length < 8) {
        res.status(400).json({ error: 'Please enter a valid phone number.' });
        return;
      }
      if (itemsInput.length === 0 || itemsInput.length > 50) {
        res.status(400).json({ error: itemsInput.length === 0 ? 'Your cart is empty.' : 'Too many items in a single order.' });
        return;
      }
      if (paymentMethod === 'instapay' && !transactionRef && !paymentProofUrl) {
        res.status(400).json({ error: 'Please enter the InstaPay transaction reference or upload transfer proof.' });
        return;
      }
      if (paymentProofUrl && !isSafePaymentProofUrl(paymentProofUrl)) {
        res.status(400).json({ error: 'Invalid payment proof URL.' });
        return;
      }

      if (idempotencyKey) {
        const existing = db.orders.find((o) => o.idempotency_key === idempotencyKey);
        if (existing) {
          res.json({ order: hydrateOrder(existing), duplicate: true });
          return;
        }
      }

      const settings = getMergedSettings(db);
      if (paymentMethod === 'instapay' && !settings.payment.instapayEnabled) {
        res.status(400).json({ error: 'InstaPay payment is currently disabled.' });
        return;
      }
      if (paymentMethod === 'whatsapp' && !settings.payment.whatsappEnabled) {
        res.status(400).json({ error: 'WhatsApp ordering is currently disabled.' });
        return;
      }

      let subtotal = 0;
      const resolvedItems: Array<{
        productId: number;
        name: string;
        sku: string;
        image: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        categoryId: number | null;
      }> = [];

      const requestedQtyByProduct = new Map<number, number>();
      for (const item of itemsInput) {
        const productId = Number(item.productId);
        const qty = Math.floor(Number(item.quantity));
        const variantLabel = item.variantLabel ? String(item.variantLabel).trim().slice(0, 120) : '';
        if (!productId || !Number.isFinite(qty) || qty < 1 || qty > 100) {
          throw new Error('Invalid cart item quantity.');
        }
        const prod = db.products.find((p) => p.id === productId && p.status === 'published');
        if (!prod) {
          throw new Error('One or more products in your cart are no longer available.');
        }
        const cumulativeQty = (requestedQtyByProduct.get(productId) || 0) + qty;
        if (prod.stock_quantity < cumulativeQty) {
          throw new Error(`Insufficient stock for "${prod.name}". Available: ${prod.stock_quantity}.`);
        }
        requestedQtyByProduct.set(productId, cumulativeQty);
        let unitPrice = prod.sale_price !== null && prod.sale_price !== undefined ? prod.sale_price : prod.regular_price;
        if (variantLabel) {
          const variant = findMatchingVariant(prod, variantLabel);
          if (variant) unitPrice += Number(variant.price_delta);
        }
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        resolvedItems.push({
          productId,
          name: prod.name,
          sku: prod.sku,
          image: prod.main_image || '',
          variantLabel,
          unitPrice,
          quantity: qty,
          lineTotal,
          categoryId: prod.category_id,
        });
      }

      let discountAmount = 0;
      let appliedCouponId: number | null = null;
      let appliedCouponCode: string | null = null;

      if (couponCode) {
        const couponRes = validateCouponForSubtotal(
          db,
          couponCode,
          subtotal,
          resolvedItems.map((i) => i.productId),
          resolvedItems.map((i) => i.categoryId)
        );
        if (!couponRes.valid) {
          throw new Error(couponRes.error || 'Invalid coupon.');
        }
        discountAmount = couponRes.discountAmount;
        appliedCouponId = couponRes.coupon?.id || null;
        appliedCouponCode = couponRes.coupon?.code || null;
      }

      const subtotalAfterDiscount = Math.max(0, subtotal - discountAmount);
      const shippingCost = computeShippingCost(governorate, subtotalAfterDiscount, settings);
      const totalAmount = subtotalAfterDiscount + shippingCost;
      const now = nowIso();

      let customer = db.customers.find((c) => c.phone === phone);
      if (customer) {
        customer.full_name = customerName;
        customer.whatsapp = whatsapp;
        customer.governorate = governorate;
        customer.city = city;
        customer.address = address;
        customer.orders_count += 1;
        customer.total_spent += totalAmount;
        customer.last_order_at = now;
      } else {
        customer = {
          id: db.nextIds.customer++,
          full_name: customerName,
          phone,
          whatsapp,
          governorate,
          city,
          address,
          orders_count: 1,
          total_spent: totalAmount,
          last_order_at: now,
          created_at: now,
        };
        db.customers.unshift(customer);
      }

      const orderNumber = generateUniqueOrderNumber(db);
      const paymentStatus: PaymentStatus = paymentMethod === 'instapay' ? 'pending_verification' : 'pending';
      const orderStatus: OrderStatus = paymentMethod === 'instapay' ? 'payment_pending_verification' : 'new';
      const amountDueNow = paymentPlan === 'full_100' ? totalAmount : Math.round(totalAmount * 0.5);
      const orderId = db.nextIds.order++;

      const orderItems: OrderItem[] = [];
      for (const item of resolvedItems) {
        orderItems.push({
          id: db.nextIds.orderItem++,
          order_id: orderId,
          product_id: item.productId,
          product_name: item.name,
          product_sku: item.sku,
          product_image: item.image,
          variant_label: item.variantLabel,
          unit_price: item.unitPrice,
          quantity: item.quantity,
          line_total: item.lineTotal,
        });
        const prod = db.products.find((p) => p.id === item.productId);
        if (prod) {
          const prevStock = prod.stock_quantity;
          const newStock = prevStock - item.quantity;
          prod.stock_quantity = newStock;
          prod.sales_count += item.quantity;
          prod.updated_at = now;
          db.inventoryLogs.unshift({
            id: db.nextIds.inventoryLog++,
            product_id: item.productId,
            change_amount: -item.quantity,
            previous_stock: prevStock,
            new_stock: newStock,
            reason: 'Order Placed',
            reference_id: orderNumber,
            actor_id: null,
            created_at: now,
          });
          if (newStock <= 5) {
            createNotification(
              db,
              'low_stock',
              'Low Stock Alert',
              `${item.name} (${item.sku}) has ${newStock} unit(s) left.`,
              '/admin/inventory'
            );
          }
        }
      }

      if (appliedCouponId) {
        const coupon = db.coupons.find((c) => c.id === appliedCouponId);
        if (coupon) coupon.used_count += 1;
      }

      const trackingEvent: OrderTrackingEvent = {
        id: db.nextIds.trackingEvent++,
        order_id: orderId,
        status: orderStatus,
        note: '',
        actor_name: 'bimmypo System',
        created_at: now,
      };

      const newOrder: StoredOrder = {
        id: orderId,
        order_number: orderNumber,
        customer_id: customer.id,
        customer_name: customerName,
        phone,
        whatsapp,
        governorate,
        city,
        address,
        notes,
        subtotal,
        discount_amount: discountAmount,
        coupon_code: appliedCouponCode,
        shipping_cost: shippingCost,
        total_amount: totalAmount,
        payment_method: paymentMethod,
        payment_plan: paymentPlan,
        amount_due_now: amountDueNow,
        payment_status: paymentStatus,
        order_status: orderStatus,
        transaction_ref: transactionRef,
        payment_proof_url: paymentProofUrl,
        internal_notes: '',
        shipping_carrier: '',
        tracking_code: '',
        tracking_note: '',
        pdf_report_url: '',
        stock_deducted: 1,
        idempotency_key: idempotencyKey,
        items: orderItems,
        tracking_events: [trackingEvent],
        created_at: now,
        updated_at: now,
      };
      db.orders.unshift(newOrder);

      const planText = paymentPlan === 'full_100' ? '100% Full Payment' : '50% Deposit';
      createNotification(
        db,
        'new_order',
        `New Order ${orderNumber}`,
        `${customerName} placed an order for ${totalAmount.toLocaleString()} EGP (${planText}) via ${paymentMethod.toUpperCase()}.`,
        '/admin/orders'
      );
      logActivity(
        db,
        null,
        customerName,
        'order_created',
        'order',
        orderNumber,
        `Total: ${totalAmount} EGP (${planText}, ${paymentMethod})`
      );
      saveDb(db);

      res.status(201).json({ order: hydrateOrder(newOrder) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place order.' });
    }
  });

  app.post('/api/store/orders/:orderNumber/pdf', publicWriteRateLimit, async (req, res) => {
    const db = loadDb();
    try {
      const fd = await parseMultipartRequest(req, 12 * 1024 * 1024);
      const decodedOrder = safeDecodeParam(req.params.orderNumber || '');
      const orderNumber = (decodedOrder || '').trim();
      const idempotencyKey = String(fd.get('idempotencyKey') || '').trim();
      const file = fd.get('file');
      if (!orderNumber || !idempotencyKey) {
        res.status(400).json({ error: 'Order number and verification key are required.' });
        return;
      }
      const row = db.orders.find((o) => o.order_number.toUpperCase() === orderNumber.toUpperCase());
      if (!row || !row.idempotency_key || !timingSafeTextEqual(row.idempotency_key, idempotencyKey)) {
        res.status(403).json({ error: 'Unauthorized report upload.' });
        return;
      }
      if (!(file instanceof Blob) || file.size < 16) {
        res.status(400).json({ error: 'Missing PDF file payload.' });
        return;
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
        res.status(400).json({ error: 'Invalid PDF file format.' });
        return;
      }
      const pdfPath = getSafePdfPath(row.order_number);
      if (!pdfPath) {
        res.status(400).json({ error: 'Invalid order reference.' });
        return;
      }
      fs.writeFileSync(pdfPath, buffer);
      const pdfReportUrl = `/api/admin/orders/${row.id}/pdf`;
      row.pdf_report_url = pdfReportUrl;
      row.updated_at = nowIso();
      saveDb(db);
      res.json({ pdf_report_url: pdfReportUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'PDF upload failed.' });
    }
  });

  app.get('/api/store/orders/track/:orderNumber', publicLookupRateLimit, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const db = loadDb();
    const decodedOrder = safeDecodeParam(req.params.orderNumber || '');
    const orderNumber = (decodedOrder || '').trim();
    const phone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
    if (!orderNumber || !phone) {
      res.status(400).json({ error: 'Order number and phone number are required.' });
      return;
    }
    const queryDigits = normalizePhoneDigits(phone);
    const row = db.orders.find((o) => {
      if (o.order_number.toUpperCase() !== orderNumber.toUpperCase()) return false;
      if (o.phone === phone) return true;
      if (queryDigits.length >= 8) {
        return normalizePhoneDigits(o.phone) === queryDigits;
      }
      return false;
    });
    if (!row) {
      res.status(404).json({ error: 'No matching order found. Verify your order number and phone.' });
      return;
    }
    res.json({ ...hydrateOrder(row), internal_notes: '', whatsapp_logs: [] });
  });

  // ==========================================
  // ADMIN AUTHENTICATION & SETUP
  // ==========================================

  app.get('/api/admin/auth/status', (_req, res) => {
    const db = loadDb();
    const envPasscodeConfigured = getEnvAdminPasscode().length > 0;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      needsSetup: !envPasscodeConfigured && db.users.length === 0,
      envPasscodeConfigured,
    });
  });

  app.post('/api/admin/auth/setup', authRateLimit, (req, res) => {
    const db = loadDb();
    pruneExpiredSessions(db);
    if (getEnvAdminPasscode().length > 0) {
      res.status(403).json({ error: 'Admin access is managed by environment passcode.' });
      return;
    }
    if (db.users.length > 0) {
      res.status(403).json({ error: 'Admin account already initialized.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const name = String(b.name || 'Ahmed').trim().slice(0, 100);
    const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
    const password = String(b.password || '');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid admin email.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const now = nowIso();
    const id = db.nextIds.user++;
    const userRecord: StoredUser = {
      id,
      email,
      name: name || 'Super Admin',
      password_hash: hashPassword(password),
      role: 'super_admin',
      is_active: 1,
      created_at: now,
      last_login_at: now,
    };
    db.users.push(userRecord);
    const token = randomToken();
    db.sessions[token] = {
      token,
      userId: id,
      email: userRecord.email,
      name: userRecord.name,
      role: userRecord.role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };
    logActivity(db, id, userRecord.name, 'admin_bootstrap', 'user', String(id), 'Initial Super Admin claimed');
    saveDb(db);
    res.status(201).json({
      token,
      user: { id, email: userRecord.email, name: userRecord.name, role: userRecord.role },
    });
  });

  app.post('/api/admin/auth/login', authRateLimit, (req, res) => {
    const db = loadDb();
    pruneExpiredSessions(db);
    const b = (req.body || {}) as Record<string, unknown>;
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');

    const envPasscode = getEnvAdminPasscode();
    if (envPasscode && password && timingSafeTextEqual(password, envPasscode)) {
      const existingOwner = db.users.find((u) => u.role === 'super_admin' && u.is_active === 1);
      const token = randomToken();
      const userId = existingOwner ? existingOwner.id : 0;
      const userEmail = existingOwner ? existingOwner.email : email || 'owner@bimmypo.com';
      const userName = existingOwner ? existingOwner.name : 'Store Owner';
      if (existingOwner) existingOwner.last_login_at = nowIso();
      db.sessions[token] = {
        token,
        userId,
        email: userEmail,
        name: userName,
        role: 'super_admin',
        exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
      };
      logActivity(db, userId || null, userName, 'admin_login', 'user', String(userId), 'Signed in with owner passcode');
      saveDb(db);
      res.json({
        token,
        user: { id: userId, email: userEmail, name: userName, role: 'super_admin' as AdminRole },
      });
      return;
    }

    const userRow = db.users.find((u) => u.email.toLowerCase() === email);
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!userRow.is_active) {
      res.status(403).json({ error: 'This staff account has been disabled.' });
      return;
    }
    userRow.last_login_at = nowIso();
    const token = randomToken();
    db.sessions[token] = {
      token,
      userId: userRow.id,
      email: userRow.email,
      name: userRow.name,
      role: userRow.role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };
    logActivity(db, userRow.id, userRow.name, 'admin_login', 'user', String(userRow.id), 'Signed in to Admin Dashboard');
    saveDb(db);
    res.json({
      token,
      user: { id: userRow.id, email: userRow.email, name: userRow.name, role: userRow.role },
    });
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    const db = loadDb();
    const auth = String(req.headers.authorization || '');
    if (auth.startsWith('Bearer ')) {
      const token = auth.slice(7).trim();
      if (db.sessions[token]) {
        delete db.sessions[token];
        saveDb(db);
      }
    }
    res.json({ success: true });
  });

  app.get('/api/admin/auth/me', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db);
    if (!session) return;
    res.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
        role: session.role,
      },
    });
  });

  // ==========================================
  // ADMIN OVERVIEW & NOTIFICATIONS
  // ==========================================

  app.get('/api/admin/overview', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'overview:read');
    if (!session) return;

    const totalOrders = db.orders.length;
    let totalSales = 0;
    let paidRevenue = 0;
    let newOrders = 0;
    let processingOrders = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;

    const fourteenDaysAgo = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
    const dayMap = new Map<string, { day: string; orders: number; revenue: number }>();

    for (const o of db.orders) {
      const isCancelledOrRefunded = ['cancelled', 'refunded'].includes(o.order_status);
      if (!isCancelledOrRefunded) totalSales += o.total_amount;
      if (o.payment_status === 'paid' && !isCancelledOrRefunded) paidRevenue += o.total_amount;
      if (['new', 'pending_payment', 'payment_pending_verification'].includes(o.order_status)) newOrders++;
      else if (['paid', 'processing', 'ready_for_shipping', 'shipped'].includes(o.order_status)) processingOrders++;
      else if (o.order_status === 'delivered') completedOrders++;
      else if (['cancelled', 'refunded'].includes(o.order_status)) cancelledOrders++;

      const day = o.created_at.slice(0, 10);
      if (day >= fourteenDaysAgo) {
        const entry = dayMap.get(day) || { day, orders: 0, revenue: 0 };
        entry.orders += 1;
        if (!['cancelled', 'refunded'].includes(o.order_status)) entry.revenue += o.total_amount;
        dayMap.set(day, entry);
      }
    }

    const totalProducts = db.products.length;
    const outOfStockProducts = db.products.filter((p) => p.stock_quantity <= 0).length;
    const lowStockProducts = db.products.filter(
      (p) => p.stock_quantity > 0 && p.stock_quantity <= p.low_stock_threshold
    ).length;

    const chartSeries = Array.from(dayMap.values()).sort((a, b) => a.day.localeCompare(b.day));
    const canViewOrders = ROLE_PERMISSIONS[session.role]?.includes('orders:manage');
    const recentOrders = canViewOrders
      ? [...db.orders]
          .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
          .slice(0, 6)
          .map(hydrateOrder)
      : [];

    const bestSellingProducts = [...db.products]
      .sort((a, b) => b.sales_count - a.sales_count || a.id - b.id)
      .slice(0, 5)
      .map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        main_image: p.main_image,
        regular_price: p.regular_price,
        sale_price: p.sale_price,
        stock_quantity: p.stock_quantity,
        sales_count: p.sales_count,
      }));

    const lowStockAlerts = [...db.products]
      .filter((p) => p.stock_quantity <= p.low_stock_threshold)
      .sort((a, b) => a.stock_quantity - b.stock_quantity)
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        stock_quantity: p.stock_quantity,
        low_stock_threshold: p.low_stock_threshold,
        main_image: p.main_image,
      }));

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      kpis: {
        totalSales,
        paidRevenue,
        totalOrders,
        newOrders,
        processingOrders,
        completedOrders,
        cancelledOrders,
        totalProducts,
        outOfStockProducts,
        lowStockProducts,
        totalCustomers: db.customers.length,
      },
      chartSeries,
      recentOrders,
      bestSellingProducts,
      lowStockAlerts,
      recentActivities: db.activityLogs.slice(0, 10),
      notifications: db.notifications.slice(0, 15),
    });
  });

  app.post('/api/admin/notifications/read', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db);
    if (!session) return;
    db.notifications.forEach((n) => {
      n.is_read = 1;
    });
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN IMAGE UPLOAD
  // ==========================================

  app.post('/api/admin/upload', async (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db);
    if (!session) return;
    if (!['super_admin', 'admin', 'product_manager'].includes(session.role)) {
      res.status(403).json({ error: 'Insufficient permissions to upload store media.' });
      return;
    }
    try {
      const fd = await parseMultipartRequest(req, 6 * 1024 * 1024);
      const file = fd.get('file');
      if (!(file instanceof File)) {
        res.status(400).json({ error: 'No valid image uploaded (JPG, PNG, WEBP up to 5MB).' });
        return;
      }
      const url = await saveUploadedImage(file, 'media');
      res.json({ url });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  });

  // ==========================================
  // ADMIN PRODUCTS MANAGEMENT
  // ==========================================

  app.get('/api/admin/products', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db);
    if (!session) return;
    const perms = ROLE_PERMISSIONS[session.role] || [];
    if (!perms.includes('products:manage') && !perms.includes('orders:manage')) {
      res.status(403).json({ error: 'Insufficient permissions for reading product catalog.' });
      return;
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    let list = db.products.map((p) => hydrateProduct(db, p));
    if (search) {
      list = list.filter((p) => p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search));
    }
    if (categoryId && categoryId !== 'all') {
      list = list.filter((p) => p.category_id === Number(categoryId));
    }
    if (status && status !== 'all') {
      list = list.filter((p) => p.status === status);
    }
    list.sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id);
    res.json(list);
  });

  app.post('/api/admin/products/bulk', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'products:manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Boolean) : [];
    const action = String(b.action || '');
    if (ids.length === 0) {
      res.status(400).json({ error: 'No products selected.' });
      return;
    }

    const now = nowIso();
    if (action === 'publish') {
      db.products.forEach((p) => {
        if (ids.includes(p.id)) {
          p.status = 'published';
          p.updated_at = now;
        }
      });
    } else if (action === 'hide') {
      db.products.forEach((p) => {
        if (ids.includes(p.id)) {
          p.status = 'hidden';
          p.updated_at = now;
        }
      });
    } else if (action === 'approve_live') {
      db.products.forEach((p) => {
        if (ids.includes(p.id)) {
          p.is_demo = 0;
          p.status = 'published';
          p.updated_at = now;
        }
      });
    } else if (action === 'delete') {
      db.products = db.products.filter((p) => !ids.includes(p.id));
    } else {
      res.status(400).json({ error: 'Invalid bulk action.' });
      return;
    }

    logActivity(db, session.userId, session.name, `bulk_${action}`, 'product', ids.join(','), `${ids.length} products`);
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/admin/products', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'products:manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const name = String(b.name || '').trim();
    const sku = String(b.sku || '').trim();
    if (!name || !sku) {
      res.status(400).json({ error: 'Product name and SKU are required.' });
      return;
    }
    if (db.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      res.status(400).json({ error: 'A product with this SKU already exists.' });
      return;
    }
    const baseSlug = slugify(String(b.slug || name));
    const slug = db.products.some((p) => p.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;
    const regularPrice = Number(b.regular_price);
    const salePrice =
      b.sale_price !== null && b.sale_price !== '' && b.sale_price !== undefined ? Number(b.sale_price) : null;
    if (!Number.isFinite(regularPrice) || regularPrice < 0) {
      res.status(400).json({ error: 'Valid regular price is required.' });
      return;
    }
    if (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0)) {
      res.status(400).json({ error: 'Valid sale price is required.' });
      return;
    }
    if (salePrice !== null && salePrice > regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }

    const imagesInput: string[] = Array.isArray(b.images) ? (b.images as string[]).filter(Boolean) : [];
    const mainImage = String(b.main_image || imagesInput[0] || '').trim();
    const allImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;
    if (allImages.some((u) => !isSafeImageUrl(String(u)))) {
      res.status(400).json({ error: 'One or more product image URLs are invalid.' });
      return;
    }

    const productId = db.nextIds.product++;
    const now = nowIso();
    const images: ProductImage[] = allImages.map((url, idx) => ({
      id: db.nextIds.productImage++,
      product_id: productId,
      image_url: url,
      sort_order: idx,
      is_primary: idx === 0 ? 1 : 0,
    }));
    const variants: ProductVariant[] = Array.isArray(b.variants)
      ? (b.variants as Array<Record<string, unknown>>)
          .filter((v) => v.option_value)
          .map((v) => ({
            id: db.nextIds.productVariant++,
            product_id: productId,
            name: String(v.name || 'Option'),
            option_value: String(v.option_value),
            price_delta: Number(v.price_delta) || 0,
            stock_quantity: Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
            sku_suffix: String(v.sku_suffix || ''),
          }))
      : [];

    const created: Product = {
      id: productId,
      name,
      slug,
      sku,
      category_id: b.category_id ? Number(b.category_id) : null,
      short_description: String(b.short_description || ''),
      full_description: String(b.full_description || ''),
      regular_price: regularPrice,
      sale_price: salePrice,
      cost_price: b.cost_price !== undefined && b.cost_price !== '' && b.cost_price !== null ? Math.max(0, Number(b.cost_price) || 0) : 0,
      stock_quantity: Math.max(0, Math.floor(Number(b.stock_quantity) || 0)),
      low_stock_threshold: Math.max(0, Math.floor(Number(b.low_stock_threshold) || 5)),
      status: ['published', 'draft', 'hidden'].includes(String(b.status))
        ? (String(b.status) as Product['status'])
        : 'published',
      is_featured: b.is_featured ? 1 : 0,
      is_new_arrival: b.is_new_arrival ? 1 : 0,
      is_best_seller: b.is_best_seller ? 1 : 0,
      is_demo: b.is_demo ? 1 : 0,
      main_image: mainImage,
      images,
      variants,
      specifications: Array.isArray(b.specifications) ? (b.specifications as Product['specifications']) : [],
      dimensions: String(b.dimensions || ''),
      materials: String(b.materials || ''),
      care_info: String(b.care_info || ''),
      tags: Array.isArray(b.tags) ? (b.tags as string[]) : [],
      sales_count: 0,
      views_count: 0,
      created_at: now,
      updated_at: now,
    };
    db.products.unshift(created);
    logActivity(db, session.userId, session.name, 'product_created', 'product', String(productId), `${name} (${sku})`);
    saveDb(db);
    res.status(201).json(hydrateProduct(db, created));
  });

  app.post('/api/admin/products/:id/duplicate', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'products:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.products.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const newId = db.nextIds.product++;
    const now = nowIso();
    const copy: Product = {
      ...existing,
      id: newId,
      name: `${existing.name} (Copy)`,
      slug: `${existing.slug}-copy-${Date.now().toString().slice(-4)}`,
      sku: `${existing.sku}-C${Date.now().toString().slice(-3)}`,
      status: 'draft',
      is_demo: 0,
      sales_count: 0,
      views_count: 0,
      images: existing.images.map((im) => ({
        ...im,
        id: db.nextIds.productImage++,
        product_id: newId,
      })),
      variants: existing.variants.map((v) => ({
        ...v,
        id: db.nextIds.productVariant++,
        product_id: newId,
      })),
      specifications: [...existing.specifications],
      tags: [...existing.tags],
      created_at: now,
      updated_at: now,
    };
    db.products.unshift(copy);
    logActivity(db, session.userId, session.name, 'product_duplicated', 'product', String(newId), `Duplicated from #${id}`);
    saveDb(db);
    res.status(201).json(hydrateProduct(db, copy));
  });

  app.put('/api/admin/products/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'products:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.products.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const name = String(b.name ?? existing.name).trim();
    const sku = String(b.sku ?? existing.sku).trim();
    if (!name || !sku) {
      res.status(400).json({ error: 'Product name and SKU are required.' });
      return;
    }
    const slug = slugify(String(b.slug ?? existing.slug));
    if (db.products.some((p) => p.id !== id && p.sku.toLowerCase() === sku.toLowerCase())) {
      res.status(400).json({ error: 'A product with this SKU already exists.' });
      return;
    }
    if (db.products.some((p) => p.id !== id && p.slug === slug)) {
      res.status(400).json({ error: 'A product with this slug already exists.' });
      return;
    }

    const regularPrice = Number(b.regular_price ?? existing.regular_price);
    const salePrice =
      b.sale_price !== undefined
        ? b.sale_price !== null && b.sale_price !== ''
          ? Number(b.sale_price)
          : null
        : existing.sale_price;
    if (!Number.isFinite(regularPrice) || regularPrice < 0) {
      res.status(400).json({ error: 'Valid regular price is required.' });
      return;
    }
    if (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0)) {
      res.status(400).json({ error: 'Valid sale price is required.' });
      return;
    }
    if (salePrice !== null && salePrice > regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }
    const stockQty = Math.max(0, Math.floor(Number(b.stock_quantity ?? existing.stock_quantity)));
    const prevStock = existing.stock_quantity;
    const mainImage = String(b.main_image ?? existing.main_image).trim();
    const imagesInput: string[] | null = Array.isArray(b.images) ? (b.images as string[]).filter(Boolean) : null;
    if ((mainImage && !isSafeImageUrl(mainImage)) || (imagesInput && imagesInput.some((u) => !isSafeImageUrl(String(u))))) {
      res.status(400).json({ error: 'One or more product image URLs are invalid.' });
      return;
    }
    const now = nowIso();

    existing.name = name;
    existing.slug = slug;
    existing.sku = sku;
    existing.category_id =
      b.category_id !== undefined ? (b.category_id ? Number(b.category_id) : null) : existing.category_id;
    existing.short_description = String(b.short_description ?? existing.short_description);
    existing.full_description = String(b.full_description ?? existing.full_description);
    existing.regular_price = regularPrice;
    existing.sale_price = salePrice;
    if (b.cost_price !== undefined) {
      existing.cost_price = b.cost_price !== '' && b.cost_price !== null ? Math.max(0, Number(b.cost_price) || 0) : 0;
    }
    existing.stock_quantity = stockQty;
    existing.low_stock_threshold = Math.max(
      0,
      Math.floor(Number(b.low_stock_threshold ?? existing.low_stock_threshold))
    );
    existing.status = ['published', 'draft', 'hidden'].includes(String(b.status))
      ? (String(b.status) as Product['status'])
      : existing.status;
    existing.is_featured = b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : existing.is_featured;
    existing.is_new_arrival = b.is_new_arrival !== undefined ? (b.is_new_arrival ? 1 : 0) : existing.is_new_arrival;
    existing.is_best_seller = b.is_best_seller !== undefined ? (b.is_best_seller ? 1 : 0) : existing.is_best_seller;
    existing.is_demo = b.is_demo !== undefined ? (b.is_demo ? 1 : 0) : existing.is_demo;
    existing.main_image = mainImage;
    if (b.specifications !== undefined) existing.specifications = b.specifications as Product['specifications'];
    existing.dimensions = String(b.dimensions ?? existing.dimensions);
    existing.materials = String(b.materials ?? existing.materials);
    existing.care_info = String(b.care_info ?? existing.care_info);
    if (b.tags !== undefined) existing.tags = b.tags as string[];
    existing.updated_at = now;

    if (imagesInput) {
      const allImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;
      existing.images = allImages.map((url, idx) => ({
        id: db.nextIds.productImage++,
        product_id: id,
        image_url: url,
        sort_order: idx,
        is_primary: idx === 0 ? 1 : 0,
      }));
    }

    if (Array.isArray(b.variants)) {
      existing.variants = (b.variants as Array<Record<string, unknown>>)
        .filter((v) => v.option_value)
        .map((v) => ({
          id: db.nextIds.productVariant++,
          product_id: id,
          name: String(v.name || 'Option'),
          option_value: String(v.option_value),
          price_delta: Number(v.price_delta) || 0,
          stock_quantity: Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
          sku_suffix: String(v.sku_suffix || ''),
        }));
    }

    if (stockQty !== prevStock) {
      db.inventoryLogs.unshift({
        id: db.nextIds.inventoryLog++,
        product_id: id,
        change_amount: stockQty - prevStock,
        previous_stock: prevStock,
        new_stock: stockQty,
        reason: 'Product Edited',
        reference_id: '',
        actor_id: session.userId,
        created_at: now,
      });
    }

    logActivity(db, session.userId, session.name, 'product_updated', 'product', String(id), `${name} (${sku})`);
    saveDb(db);
    res.json(hydrateProduct(db, existing));
  });

  app.delete('/api/admin/products/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'products:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.products.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    db.products = db.products.filter((p) => p.id !== id);
    logActivity(db, session.userId, session.name, 'product_deleted', 'product', String(id), `${existing.name} (${existing.sku})`);
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN CATEGORIES MANAGEMENT
  // ==========================================

  app.get('/api/admin/categories', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db);
    if (!session) return;
    const rows = [...db.categories]
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
      .map((c) => ({
        ...c,
        product_count: db.products.filter((p) => p.category_id === c.id).length,
      }));
    res.json(rows);
  });

  app.post('/api/admin/categories', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'categories:manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const name = String(b.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const baseSlug = slugify(String(b.slug || name));
    const slug = db.categories.some((c) => c.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;
    const isVisible = b.is_visible === false || b.is_visible === 0 || b.is_visible === '0' ? 0 : 1;
    const imageUrl = String(b.image_url || '').trim();
    if (imageUrl && !isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid category image URL.' });
      return;
    }
    const created: Category = {
      id: db.nextIds.category++,
      name,
      slug,
      description: String(b.description || ''),
      image_url: imageUrl,
      sort_order: Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : 0,
      is_visible: isVisible,
      created_at: nowIso(),
    };
    db.categories.push(created);
    logActivity(db, session.userId, session.name, 'category_created', 'category', String(created.id), name);
    saveDb(db);
    res.status(201).json(created);
  });

  app.put('/api/admin/categories/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'categories:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.categories.find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const name = String(b.name ?? existing.name).trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(String(b.slug ?? existing.slug));
    if (db.categories.some((c) => c.slug === slug && c.id !== id)) {
      res.status(400).json({ error: 'Another category already uses this URL slug.' });
      return;
    }
    const isVisible =
      b.is_visible !== undefined
        ? b.is_visible === false || b.is_visible === 0 || b.is_visible === '0'
          ? 0
          : 1
        : existing.is_visible;

    const nextCategoryImage = String(b.image_url ?? existing.image_url).trim();
    if (nextCategoryImage && !isSafeImageUrl(nextCategoryImage)) {
      res.status(400).json({ error: 'Invalid category image URL.' });
      return;
    }
    existing.name = name;
    existing.slug = slug;
    existing.description = String(b.description ?? existing.description);
    existing.image_url = nextCategoryImage;
    existing.sort_order = Number.isFinite(Number(b.sort_order ?? existing.sort_order))
      ? Number(b.sort_order ?? existing.sort_order)
      : existing.sort_order;
    existing.is_visible = isVisible;
    logActivity(db, session.userId, session.name, 'category_updated', 'category', String(id), name);
    saveDb(db);
    res.json(existing);
  });

  app.delete('/api/admin/categories/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'categories:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.categories.find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    db.categories = db.categories.filter((c) => c.id !== id);
    db.products.forEach((p) => {
      if (p.category_id === id) p.category_id = null;
    });
    logActivity(db, session.userId, session.name, 'category_deleted', 'category', String(id), existing.name);
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN ORDERS MANAGEMENT
  // ==========================================

  app.get('/api/admin/orders', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const paymentMethod = typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : '';

    let list = [...db.orders];
    if (search) {
      list = list.filter(
        (o) =>
          o.order_number.toLowerCase().includes(search) ||
          o.customer_name.toLowerCase().includes(search) ||
          o.phone.toLowerCase().includes(search)
      );
    }
    if (status === 'incomplete') {
      list = list.filter(
        (o) =>
          ['new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded'].includes(o.order_status) ||
          ['pending', 'pending_verification', 'rejected', 'refunded'].includes(o.payment_status)
      );
    } else if (status && status !== 'all') {
      list = list.filter((o) => o.order_status === status);
    }
    if (paymentMethod && paymentMethod !== 'all') {
      list = list.filter((o) => o.payment_method === paymentMethod);
    }
    if (dateFrom) list = list.filter((o) => o.created_at.slice(0, 10) >= dateFrom);
    if (dateTo) list = list.filter((o) => o.created_at.slice(0, 10) <= dateTo);

    list.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
    res.setHeader('Cache-Control', 'no-store');
    res.json(list.map(hydrateOrder));
  });

  app.get('/api/admin/orders/:id/pdf', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const row = db.orders.find((o) => o.id === id);
    if (!row) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const pdfPath = getSafePdfPath(row.order_number);
    if (!pdfPath || !fs.existsSync(pdfPath)) {
      res.status(404).json({ error: 'Stored PDF report not found for this order.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="bimmypo-Order-${row.order_number}.pdf"`);
    res.sendFile(pdfPath);
  });

  app.post('/api/admin/orders', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;

    const b = (req.body || {}) as Record<string, unknown>;
    const customerName = String(b.customer_name || '').trim();
    const phone = String(b.phone || '').trim();
    const whatsapp = String(b.whatsapp || phone).trim();
    const governorate = String(b.governorate || 'Cairo').trim();
    const city = String(b.city || '').trim();
    const address = String(b.address || '').trim();
    const notes = String(b.notes || '').trim();
    const rawItems = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];

    if (!customerName || !phone || !address) {
      res.status(400).json({ error: 'Customer name, phone, and address are required.' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'At least one order item is required.' });
      return;
    }

    const now = nowIso();
    const orderNumber = generateUniqueOrderNumber(db);
    const orderId = db.nextIds.order++;

    let subtotal = 0;
    const orderItems: NonNullable<Order['items']> = [];

    for (const rawItem of rawItems) {
      const qty = Math.max(1, Math.floor(Number(rawItem.quantity) || 1));
      const prodId = rawItem.product_id ? Number(rawItem.product_id) : null;
      const prod = prodId ? db.products.find((p) => p.id === prodId) : undefined;
      const unitPrice = Math.max(
        0,
        Number(rawItem.unit_price ?? (prod ? (prod.sale_price ?? prod.regular_price) : 0)) || 0
      );
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;

      orderItems.push({
        id: db.nextIds.orderItem++,
        order_id: orderId,
        product_id: prod ? prod.id : null,
        product_name: String(rawItem.product_name || prod?.name || 'Custom Item').trim(),
        product_sku: String(rawItem.product_sku || prod?.sku || 'CUSTOM').trim(),
        product_image: String(rawItem.product_image || prod?.main_image || ''),
        variant_label: String(rawItem.variant_label || '').trim(),
        unit_price: unitPrice,
        quantity: qty,
        line_total: lineTotal,
      });

      if (prod) {
        const prevStock = prod.stock_quantity;
        prod.stock_quantity = Math.max(0, prevStock - qty);
        prod.sales_count += qty;
        prod.updated_at = now;
        db.inventoryLogs.unshift({
          id: db.nextIds.inventoryLog++,
          product_id: prod.id,
          change_amount: prod.stock_quantity - prevStock,
          previous_stock: prevStock,
          new_stock: prod.stock_quantity,
          reason: 'Manual Admin Order',
          reference_id: orderNumber,
          actor_id: session.userId,
          created_at: now,
        });
      }
    }

    const shippingCost = Math.max(0, Number(b.shipping_cost) || 0);
    const discountAmount = Math.max(0, Math.min(subtotal, Number(b.discount_amount) || 0));
    const totalAmount = Math.max(0, subtotal - discountAmount + shippingCost);
    const paymentPlan = b.payment_plan === 'full_100' ? 'full_100' : 'deposit_50';
    const amountDueNow =
      b.amount_due_now !== undefined && b.amount_due_now !== '' && Number.isFinite(Number(b.amount_due_now))
        ? Math.max(0, Math.min(totalAmount, Math.round(Number(b.amount_due_now))))
        : paymentPlan === 'full_100'
        ? totalAmount
        : Math.round(totalAmount * 0.5);
    const paymentMethod = (String(b.payment_method || 'whatsapp').trim() || 'whatsapp') as Order['payment_method'];
    const paymentMethodLabel = String(b.payment_method_label || '').trim() || undefined;
    const rawPaymentStatus = String(b.payment_status || 'pending').trim() as PaymentStatus;
    const paymentStatus: PaymentStatus = ALLOWED_PAYMENT_STATUSES.includes(rawPaymentStatus) ? rawPaymentStatus : 'pending';
    const rawOrderStatus = String(b.order_status || 'new') as OrderStatus;
    const orderStatus: OrderStatus = ALLOWED_ORDER_STATUSES.includes(rawOrderStatus) ? rawOrderStatus : 'new';
    const rawVoiceStatus = String(b.voice_status || 'awaiting_audio') as VoiceStatus;
    const voiceStatus: VoiceStatus = ALLOWED_VOICE_STATUSES.includes(rawVoiceStatus) ? rawVoiceStatus : 'awaiting_audio';
    const voiceNote = String(b.voice_note || '').trim();
    const rawOrderSource = String(b.order_source || 'whatsapp') as OrderSource;
    const orderSource: OrderSource = ALLOWED_ORDER_SOURCES.includes(rawOrderSource) ? rawOrderSource : 'whatsapp';

    let customer = db.customers.find((c) => c.phone === phone);
    if (!customer) {
      customer = {
        id: db.nextIds.customer++,
        full_name: customerName,
        phone,
        whatsapp,
        governorate,
        city,
        address,
        orders_count: 0,
        returned_orders_count: 0,
        total_spent: 0,
        segment: 'normal',
        customer_note: '',
        last_order_at: now,
        created_at: now,
      };
      db.customers.unshift(customer);
    } else {
      customer.full_name = customerName;
      customer.whatsapp = whatsapp || customer.whatsapp;
      customer.governorate = governorate;
      customer.city = city || customer.city;
      customer.address = address;
      customer.last_order_at = now;
    }

    const created: StoredOrder = {
      id: orderId,
      order_number: orderNumber,
      customer_id: customer.id,
      customer_name: customerName,
      phone,
      whatsapp,
      governorate,
      city,
      address,
      notes,
      subtotal,
      discount_amount: discountAmount,
      coupon_code: b.coupon_code ? String(b.coupon_code).trim().toUpperCase() : null,
      shipping_cost: shippingCost,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      payment_method_label: paymentMethodLabel,
      payment_plan: paymentPlan,
      amount_due_now: amountDueNow,
      payment_status: paymentStatus,
      order_status: orderStatus,
      transaction_ref: b.transaction_ref ? String(b.transaction_ref).trim() : null,
      payment_proof_url: null,
      internal_notes: String(b.internal_notes || '').trim(),
      shipping_carrier: String(b.shipping_carrier || '').trim(),
      tracking_code: String(b.tracking_code || '').trim(),
      tracking_note: String(b.tracking_note || '').trim(),
      voice_status: voiceStatus,
      voice_note: voiceNote,
      cod_settled: amountDueNow >= totalAmount,
      cod_settled_at: amountDueNow >= totalAmount ? now : null,
      order_source: orderSource,
      stock_deducted: 1,
      items: orderItems,
      tracking_events: [
        {
          id: db.nextIds.trackingEvent++,
          order_id: orderId,
          status: orderStatus,
          note: `Manual order (${orderSource})`,
          actor_name: session.name,
          created_at: now,
        },
      ],
      created_at: now,
      updated_at: now,
    };

    db.orders.unshift(created);
    recalculateCustomerStats(db, customer.id);
    logActivity(db, session.userId, session.name, 'order_created_manual', 'order', orderNumber, `Manual order (${orderSource}) - ${totalAmount} EGP`);
    saveDb(db);
    res.status(201).json(hydrateOrder(created));
  });

  app.put('/api/admin/orders/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.orders.find((o) => o.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const b = (req.body || {}) as Record<string, unknown>;
    const rawStatus = String(b.order_status ?? existing.order_status) as OrderStatus;
    if (!ALLOWED_ORDER_STATUSES.includes(rawStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const now = nowIso();

    // Optional customer & address edits
    if (b.customer_name !== undefined && String(b.customer_name).trim()) {
      existing.customer_name = String(b.customer_name).trim();
    }
    if (b.phone !== undefined && String(b.phone).trim()) {
      existing.phone = String(b.phone).trim();
    }
    if (b.whatsapp !== undefined) {
      existing.whatsapp = String(b.whatsapp).trim() || existing.phone;
    }
    if (b.governorate !== undefined && String(b.governorate).trim()) {
      existing.governorate = String(b.governorate).trim();
    }
    if (b.city !== undefined) {
      existing.city = String(b.city).trim();
    }
    if (b.address !== undefined && String(b.address).trim()) {
      existing.address = String(b.address).trim();
    }
    if (b.notes !== undefined) {
      existing.notes = String(b.notes).trim();
    }
    if (b.voice_status !== undefined && ALLOWED_VOICE_STATUSES.includes(String(b.voice_status) as VoiceStatus)) {
      existing.voice_status = String(b.voice_status) as VoiceStatus;
    }
    if (b.voice_note !== undefined) {
      existing.voice_note = String(b.voice_note).trim();
    }
    if (b.order_source !== undefined && ALLOWED_ORDER_SOURCES.includes(String(b.order_source) as OrderSource)) {
      existing.order_source = String(b.order_source) as OrderSource;
    }
    if (b.transaction_ref !== undefined) {
      existing.transaction_ref = String(b.transaction_ref).trim() || null;
    }

    // Optional line items edit + stock delta reconciliation
    if (Array.isArray(b.items)) {
      const incomingItems = b.items as Array<Record<string, unknown>>;
      if (incomingItems.length === 0) {
        res.status(400).json({ error: 'Order must have at least one item.' });
        return;
      }

      const prevStockSnapshot = new Map<number, number>();
      if (existing.stock_deducted === 1) {
        for (const oldItem of existing.items || []) {
          if (oldItem.product_id) {
            const prod = db.products.find((p) => p.id === oldItem.product_id);
            if (prod) {
              if (!prevStockSnapshot.has(prod.id)) {
                prevStockSnapshot.set(prod.id, prod.stock_quantity);
              }
              prod.stock_quantity += oldItem.quantity;
              prod.sales_count = Math.max(0, prod.sales_count - oldItem.quantity);
              prod.updated_at = now;
            }
          }
        }
      }

      let newSubtotal = 0;
      const rebuiltItems: NonNullable<Order['items']> = [];
      for (const rawItem of incomingItems) {
        const qty = Math.max(1, Math.floor(Number(rawItem.quantity) || 1));
        const prodId = rawItem.product_id ? Number(rawItem.product_id) : null;
        const prod = prodId ? db.products.find((p) => p.id === prodId) : undefined;
        const unitPrice = Math.max(0, Number(rawItem.unit_price) || 0);
        const lineTotal = unitPrice * qty;
        newSubtotal += lineTotal;

        rebuiltItems.push({
          id: rawItem.id ? Number(rawItem.id) : db.nextIds.orderItem++,
          order_id: existing.id,
          product_id: prod ? prod.id : null,
          product_name: String(rawItem.product_name || prod?.name || 'Item').trim(),
          product_sku: String(rawItem.product_sku || prod?.sku || 'CUSTOM').trim(),
          product_image: String(rawItem.product_image || prod?.main_image || ''),
          variant_label: String(rawItem.variant_label || '').trim(),
          unit_price: unitPrice,
          quantity: qty,
          line_total: lineTotal,
        });

        if (existing.stock_deducted === 1 && prod) {
          if (!prevStockSnapshot.has(prod.id)) {
            prevStockSnapshot.set(prod.id, prod.stock_quantity);
          }
          prod.stock_quantity = Math.max(0, prod.stock_quantity - qty);
          prod.sales_count += qty;
          prod.updated_at = now;
        }
      }

      if (existing.stock_deducted === 1) {
        for (const [prodId, prevStock] of prevStockSnapshot.entries()) {
          const prod = db.products.find((p) => p.id === prodId);
          if (prod && prod.stock_quantity !== prevStock) {
            db.inventoryLogs.unshift({
              id: db.nextIds.inventoryLog++,
              product_id: prod.id,
              change_amount: prod.stock_quantity - prevStock,
              previous_stock: prevStock,
              new_stock: prod.stock_quantity,
              reason: 'Order Items Edited',
              reference_id: existing.order_number,
              actor_id: session.userId || null,
              created_at: now,
            });
          }
        }
      }

      existing.items = rebuiltItems;
      existing.subtotal = newSubtotal;
    }

    if (b.shipping_cost !== undefined && Number.isFinite(Number(b.shipping_cost))) {
      existing.shipping_cost = Math.max(0, Number(b.shipping_cost));
    }
    if (b.discount_amount !== undefined && Number.isFinite(Number(b.discount_amount))) {
      existing.discount_amount = Math.max(0, Math.min(existing.subtotal, Number(b.discount_amount)));
    }
    existing.total_amount = Math.max(0, existing.subtotal - existing.discount_amount + existing.shipping_cost);

    let finalOrderStatus = rawStatus;
    const requestedPaymentStatus = String(b.payment_status ?? existing.payment_status) as PaymentStatus;
    let finalPaymentStatus: PaymentStatus = ALLOWED_PAYMENT_STATUSES.includes(requestedPaymentStatus)
      ? requestedPaymentStatus
      : existing.payment_status;
    const finalPaymentMethod =
      b.payment_method !== undefined && String(b.payment_method).trim()
        ? (String(b.payment_method).trim() as Order['payment_method'])
        : existing.payment_method;
    const finalPaymentMethodLabel =
      b.payment_method_label !== undefined
        ? String(b.payment_method_label).trim()
        : existing.payment_method_label;
    const finalPaymentPlan =
      b.payment_plan === 'full_100' || b.payment_plan === 'deposit_50'
        ? b.payment_plan
        : existing.payment_plan;
    const finalAmountDueNow =
      b.amount_due_now !== undefined && b.amount_due_now !== '' && Number.isFinite(Number(b.amount_due_now))
        ? Math.max(0, Math.min(existing.total_amount, Math.round(Number(b.amount_due_now))))
        : b.payment_plan === 'full_100'
        ? existing.total_amount
        : b.payment_plan === 'deposit_50'
        ? Math.round(existing.total_amount * 0.5)
        : existing.amount_due_now !== undefined
        ? Math.min(existing.total_amount, existing.amount_due_now)
        : undefined;
    if (b.cod_settled !== undefined) {
      existing.cod_settled = Boolean(b.cod_settled);
      existing.cod_settled_at = existing.cod_settled ? now : null;
    }
    const internalNotes = String(b.internal_notes ?? existing.internal_notes ?? '');
    const shippingCarrier = String(b.shipping_carrier ?? existing.shipping_carrier ?? '').trim();
    const trackingCode = String(b.tracking_code ?? existing.tracking_code ?? '').trim();
    const trackingNote = String(b.tracking_note ?? existing.tracking_note ?? '').trim();
    const paymentAction = b.paymentAction as 'approve' | 'reject' | undefined;

    if (paymentAction === 'approve') {
      finalPaymentStatus = 'paid';
      if (['new', 'pending_payment', 'payment_pending_verification'].includes(finalOrderStatus)) {
        finalOrderStatus = 'paid';
      }
    } else if (paymentAction === 'reject') {
      finalPaymentStatus = 'rejected';
      finalOrderStatus = 'pending_payment';
    }

    const isCancelling = ['cancelled', 'refunded'].includes(finalOrderStatus);
    if (isCancelling && existing.stock_deducted === 1) {
      for (const item of existing.items || []) {
        if (item.product_id) {
          const prod = db.products.find((p) => p.id === item.product_id);
          if (prod) {
            const prevStock = prod.stock_quantity;
            const newStock = prevStock + item.quantity;
            prod.stock_quantity = newStock;
            prod.sales_count = Math.max(0, prod.sales_count - item.quantity);
            prod.updated_at = now;
            db.inventoryLogs.unshift({
              id: db.nextIds.inventoryLog++,
              product_id: prod.id,
              change_amount: item.quantity,
              previous_stock: prevStock,
              new_stock: newStock,
              reason: `Order ${finalOrderStatus}`,
              reference_id: existing.order_number,
              actor_id: session.userId || null,
              created_at: now,
            });
          }
        }
      }
      existing.stock_deducted = 0;
    } else if (!isCancelling && existing.stock_deducted === 0) {
      for (const item of existing.items || []) {
        if (item.product_id) {
          const prod = db.products.find((p) => p.id === item.product_id);
          if (prod) {
            const prevStock = prod.stock_quantity;
            const newStock = Math.max(0, prevStock - item.quantity);
            prod.stock_quantity = newStock;
            prod.sales_count += item.quantity;
            prod.updated_at = now;
            db.inventoryLogs.unshift({
              id: db.nextIds.inventoryLog++,
              product_id: prod.id,
              change_amount: newStock - prevStock,
              previous_stock: prevStock,
              new_stock: newStock,
              reason: `Order Reopened (${finalOrderStatus})`,
              reference_id: existing.order_number,
              actor_id: session.userId || null,
              created_at: now,
            });
          }
        }
      }
      existing.stock_deducted = 1;
    }

    const statusChanged = finalOrderStatus !== existing.order_status;
    const noteChanged = trackingNote !== (existing.tracking_note || '');
    const carrierChanged =
      shippingCarrier !== (existing.shipping_carrier || '') || trackingCode !== (existing.tracking_code || '');

    existing.order_status = finalOrderStatus;
    existing.payment_method = finalPaymentMethod;
    existing.payment_method_label = finalPaymentMethodLabel || undefined;
    existing.payment_plan = finalPaymentPlan;
    existing.amount_due_now = finalAmountDueNow;
    existing.payment_status = finalPaymentStatus;
    existing.internal_notes = internalNotes;
    existing.shipping_carrier = shippingCarrier;
    existing.tracking_code = trackingCode;
    existing.tracking_note = trackingNote;
    existing.updated_at = now;

    recalculateCustomerStats(db, existing.customer_id);

    if (statusChanged || noteChanged || carrierChanged) {
      const autoParts: string[] = [];
      if (shippingCarrier) autoParts.push(shippingCarrier);
      if (trackingCode) autoParts.push(`#${trackingCode}`);
      const eventNote = trackingNote || autoParts.join(' / ');
      existing.tracking_events = existing.tracking_events || [];
      existing.tracking_events.unshift({
        id: db.nextIds.trackingEvent++,
        order_id: existing.id,
        status: finalOrderStatus,
        note: eventNote,
        actor_name: session.name,
        created_at: now,
      });
    }

    logActivity(
      db,
      session.userId,
      session.name,
      paymentAction ? `payment_${paymentAction}` : 'order_updated',
      'order',
      existing.order_number,
      `Status: ${finalOrderStatus}, Payment: ${finalPaymentStatus}${trackingCode ? `, Tracking: ${trackingCode}` : ''}`
    );
    saveDb(db);
    res.json(hydrateOrder(existing));
  });

  app.post('/api/admin/orders/:id/whatsapp-log', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;

    const id = Number(req.params.id);
    const existing = db.orders.find((o) => o.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const b = (req.body || {}) as Record<string, unknown>;
    const stage = String(b.stage || '').trim() as WhatsAppMessageStage;
    if (!ALLOWED_WHATSAPP_STAGES.includes(stage)) {
      res.status(400).json({ error: 'Invalid WhatsApp notification stage.' });
      return;
    }

    const includedTrackingLink = Boolean(b.included_tracking_link);
    const messageHash = String(b.message_hash || '').trim().slice(0, 64);
    const messagePreview = String(b.message_preview || '').trim().slice(0, 1200);
    const currentTrackingCode = String(existing.tracking_code || '').trim();

    // Critical tracking-link enforcement: NEVER allow logging/sending a tracking link prior to actual shipment
    if (includedTrackingLink) {
      if (existing.order_status !== 'shipped' && existing.order_status !== 'out_for_delivery') {
        res.status(400).json({
          error: 'Tracking links cannot be sent before the order status is saved as Shipped or Out for Delivery.',
        });
        return;
      }
      if (currentTrackingCode.length < 3) {
        res.status(400).json({
          error: 'A valid courier tracking code must be saved on the order before sending a tracking link.',
        });
        return;
      }
    }

    const existingLogs: WhatsAppMessageLog[] = Array.isArray(existing.whatsapp_logs) ? existing.whatsapp_logs : [];
    const isUtilityStage = stage === 'voice_request' || stage === 'address_confirmation';

    if (!isUtilityStage) {
      const actualStage = getLifecycleStageForOrderStatus(existing.order_status);
      if (stage !== actualStage) {
        res.status(400).json({
          error: `Cannot send "${stage}" message while saved order status is "${existing.order_status}" (expected "${actualStage}").`,
        });
        return;
      }

      const stageRank = LIFECYCLE_STAGE_RANK[stage as LifecycleStageKey];
      const highestSentRank = existingLogs.reduce((max, log) => {
        const r = LIFECYCLE_STAGE_RANK[log.stage as LifecycleStageKey];
        return typeof r === 'number' && r > max ? r : max;
      }, -1);

      if (stage !== 'cancelled' && highestSentRank > stageRank) {
        res.status(409).json({
          error: 'A later stage notification has already been sent to this customer. Earlier stage messages cannot be re-sent.',
        });
        return;
      }

      const priorSameStage = existingLogs.filter((l) => l.stage === stage);
      if (priorSameStage.length > 0) {
        const canSendTrackingFollowUp =
          (stage === 'shipped' || stage === 'out_for_delivery') &&
          includedTrackingLink &&
          !priorSameStage.some((l) => l.included_tracking_link);

        if (!canSendTrackingFollowUp) {
          res.status(409).json({
            error: `A WhatsApp notification for stage "${stage}" has already been sent for order ${existing.order_number}.`,
          });
          return;
        }
      }
    }

    if (messageHash && existingLogs.some((l) => l.message_hash === messageHash && l.stage === stage)) {
      res.status(409).json({
        error: 'This exact WhatsApp notification has already been sent for this order.',
      });
      return;
    }

    const now = nowIso();
    const nextLogId =
      existingLogs.reduce((max, l) => (l.id > max ? l.id : max), 0) + 1;

    const entry: WhatsAppMessageLog = {
      id: nextLogId,
      order_id: existing.id,
      stage,
      order_status_at_send: existing.order_status,
      recipient_phone: existing.whatsapp || existing.phone,
      recipient_name: existing.customer_name,
      included_tracking_link: includedTrackingLink,
      tracking_code_at_send: includedTrackingLink ? currentTrackingCode : '',
      message_hash: messageHash || `wa_${Date.now().toString(16)}`,
      message_preview: messagePreview,
      actor_name: session.name,
      sent_at: now,
    };

    existing.whatsapp_logs = [entry, ...existingLogs];
    logActivity(
      db,
      session.userId,
      session.name,
      'whatsapp_message_sent',
      'order',
      existing.order_number,
      `WhatsApp stage "${stage}" sent to ${existing.customer_name}${includedTrackingLink ? ` (with tracking ${currentTrackingCode})` : ''}`
    );
    saveDb(db);
    res.status(201).json(hydrateOrder(existing));
  });

  app.delete('/api/admin/orders/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db);
    if (!session) return;
    if (session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only the store owner (Super Admin) can delete incomplete or test orders.' });
      return;
    }
    const id = Number(req.params.id);
    const existing = db.orders.find((o) => o.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const confirmTestOrder = b.confirmTestOrder === true || req.query.test === '1';
    const isIncomplete =
      ['new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded'].includes(
        existing.order_status
      ) || ['pending', 'pending_verification', 'rejected', 'refunded'].includes(existing.payment_status);

    if (!isIncomplete && !confirmTestOrder) {
      res.status(400).json({ error: 'This order appears completed. Confirm it is a test order to delete it.' });
      return;
    }

    const now = nowIso();
    if (existing.stock_deducted === 1) {
      for (const item of existing.items || []) {
        if (item.product_id) {
          const prod = db.products.find((p) => p.id === item.product_id);
          if (prod) {
            const prevStock = prod.stock_quantity;
            const newStock = prevStock + item.quantity;
            prod.stock_quantity = newStock;
            prod.sales_count = Math.max(0, prod.sales_count - item.quantity);
            prod.updated_at = now;
            db.inventoryLogs.unshift({
              id: db.nextIds.inventoryLog++,
              product_id: prod.id,
              change_amount: item.quantity,
              previous_stock: prevStock,
              new_stock: newStock,
              reason: 'Deleted Incomplete/Test Order',
              reference_id: existing.order_number,
              actor_id: session.userId || null,
              created_at: now,
            });
          }
        }
      }
    }
    if (existing.coupon_code) {
      const coupon = db.coupons.find((c) => c.code === existing.coupon_code);
      if (coupon) coupon.used_count = Math.max(0, coupon.used_count - 1);
    }

    const orderNumber = existing.order_number;
    const customerId = existing.customer_id;
    db.orders = db.orders.filter((o) => o.id !== id);
    recalculateCustomerStats(db, customerId);

    const pdfPath = getSafePdfPath(orderNumber);
    if (pdfPath && fs.existsSync(pdfPath)) {
      try {
        fs.unlinkSync(pdfPath);
      } catch {
        // non-fatal
      }
    }

    logActivity(
      db,
      session.userId,
      session.name,
      'order_deleted',
      'order',
      orderNumber,
      isIncomplete ? `Deleted incomplete order (${existing.order_status})` : 'Deleted test order by Super Admin'
    );
    saveDb(db);
    res.json({ success: true, deletedOrderNumber: orderNumber });
  });

  // ==========================================
  // ADMIN CUSTOMERS
  // ==========================================

  app.get('/api/admin/customers', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'customers:read');
    if (!session) return;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    let list = [...db.customers];
    if (search) {
      list = list.filter(
        (c) =>
          c.full_name.toLowerCase().includes(search) ||
          c.phone.toLowerCase().includes(search) ||
          c.whatsapp.toLowerCase().includes(search)
      );
    }
    list.sort((a, b) => (b.last_order_at || '').localeCompare(a.last_order_at || '') || b.id - a.id);
    res.json(list);
  });

  app.get('/api/admin/customers/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'customers:read');
    if (!session) return;
    const id = Number(req.params.id);
    const customer = db.customers.find((c) => c.id === id);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const orders = db.orders
      .filter((o) => o.customer_id === id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(hydrateOrder);
    res.json({ ...customer, orders });
  });

  app.put('/api/admin/customers/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const customer = db.customers.find((c) => c.id === id);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    if (b.segment !== undefined && ['normal', 'vip', 'blacklist'].includes(String(b.segment))) {
      customer.segment = String(b.segment) as CustomerSegment;
    }
    if (b.customer_note !== undefined) {
      customer.customer_note = String(b.customer_note).trim();
    }
    recalculateCustomerStats(db, customer.id);
    logActivity(db, session.userId, session.name, 'customer_updated', 'customer', customer.phone, `Segment: ${customer.segment || 'normal'}`);
    saveDb(db);
    const orders = db.orders
      .filter((o) => o.customer_id === id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(hydrateOrder);
    res.json({ ...customer, orders });
  });

  // ==========================================
  // ADMIN FINANCE, COD TREASURY & EXPENSES
  // ==========================================

  app.get('/api/admin/expenses', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    db.expenses = db.expenses || [];
    const sorted = [...db.expenses].sort(
      (a, b) => b.expense_date.localeCompare(a.expense_date) || b.id - a.id
    );
    res.json(sorted);
  });

  app.post('/api/admin/expenses', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const title = String(b.title || '').trim();
    const amount = Math.max(0, Number(b.amount) || 0);
    if (!title || amount <= 0) {
      res.status(400).json({ error: 'Expense title and positive amount are required.' });
      return;
    }
    const allowedCats: ExpenseCategory[] = ['ads', 'materials', 'packaging', 'shipping', 'salaries', 'other'];
    const category = allowedCats.includes(String(b.category) as ExpenseCategory)
      ? (String(b.category) as ExpenseCategory)
      : 'other';
    const now = nowIso();
    db.expenses = db.expenses || [];
    db.nextIds.expense = db.nextIds.expense || 1;
    const created: Expense = {
      id: db.nextIds.expense++,
      title,
      category,
      amount,
      expense_date: String(b.expense_date || now.slice(0, 10)).slice(0, 10),
      notes: String(b.notes || '').trim(),
      created_at: now,
    };
    db.expenses.unshift(created);
    logActivity(db, session.userId, session.name, 'expense_created', 'expense', String(created.id), `${title} (${amount} EGP)`);
    saveDb(db);
    res.status(201).json(created);
  });

  app.put('/api/admin/expenses/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    const id = Number(req.params.id);
    db.expenses = db.expenses || [];
    const existing = db.expenses.find((e) => e.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const title = b.title !== undefined ? String(b.title).trim() : existing.title;
    const amount = b.amount !== undefined ? Math.max(0, Number(b.amount) || 0) : existing.amount;
    if (!title || amount <= 0) {
      res.status(400).json({ error: 'Expense title and positive amount are required.' });
      return;
    }
    const allowedCats: ExpenseCategory[] = ['ads', 'materials', 'packaging', 'shipping', 'salaries', 'other'];
    if (b.category !== undefined && allowedCats.includes(String(b.category) as ExpenseCategory)) {
      existing.category = String(b.category) as ExpenseCategory;
    }
    existing.title = title;
    existing.amount = amount;
    if (b.expense_date !== undefined && String(b.expense_date).trim()) {
      existing.expense_date = String(b.expense_date).trim().slice(0, 10);
    }
    if (b.notes !== undefined) {
      existing.notes = String(b.notes).trim();
    }
    logActivity(db, session.userId, session.name, 'expense_updated', 'expense', String(existing.id), `${existing.title} (${existing.amount} EGP)`);
    saveDb(db);
    res.json(existing);
  });

  app.delete('/api/admin/expenses/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    const id = Number(req.params.id);
    db.expenses = db.expenses || [];
    const idx = db.expenses.findIndex((e) => e.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    const [removed] = db.expenses.splice(idx, 1);
    logActivity(db, session.userId, session.name, 'expense_deleted', 'expense', String(id), removed.title);
    saveDb(db);
    res.json({ success: true });
  });

  app.get('/api/admin/finance/summary', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders:manage');
    if (!session) return;
    db.expenses = db.expenses || [];

    const activeOrders = db.orders.filter((o) => !['cancelled', 'refunded'].includes(o.order_status));
    const productCostMap = new Map<number, number>();
    for (const p of db.products) {
      productCostMap.set(p.id, Number(p.cost_price || 0));
    }

    let grossSales = 0;
    let cashInHand = 0;
    let pendingCodWithCouriers = 0;
    let totalCogs = 0;
    let settledCodTotal = 0;

    for (const raw of activeOrders) {
      const o = hydrateOrder(raw);
      grossSales += o.total_amount;
      const dueNow = Number(o.amount_due_now || 0);
      const remaining = Math.max(0, o.total_amount - dueNow);

      const depositCollected = o.payment_status === 'paid' || o.order_status === 'delivered' || o.cod_settled;
      if (depositCollected) {
        cashInHand += dueNow;
      }

      if (remaining > 0) {
        if (o.cod_settled) {
          cashInHand += remaining;
          settledCodTotal += remaining;
        } else {
          pendingCodWithCouriers += remaining;
        }
      }

      for (const item of o.items || []) {
        const unitCost = item.product_id ? (productCostMap.get(item.product_id) ?? 0) : 0;
        totalCogs += unitCost * item.quantity;
      }
    }

    const totalExpenses = db.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const expensesByCategory: Record<string, number> = {};
    for (const e of db.expenses) {
      expensesByCategory[e.category] = (expensesByCategory[e.category] || 0) + Number(e.amount || 0);
    }

    const netProfit = grossSales - totalCogs - totalExpenses;
    const realizedNetProfit = cashInHand - totalCogs - totalExpenses;

    res.json({
      activeOrdersCount: activeOrders.length,
      grossSales,
      cashInHand,
      pendingCodWithCouriers,
      settledCodTotal,
      totalCogs,
      totalExpenses,
      netProfit,
      realizedNetProfit,
      expensesByCategory,
    });
  });

  // ==========================================
  // ADMIN INVENTORY
  // ==========================================

  app.get('/api/admin/inventory', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'inventory:manage');
    if (!session) return;
    const products = [...db.products]
      .sort((a, b) => a.stock_quantity - b.stock_quantity || a.id - b.id)
      .map((p) => {
        const cat = p.category_id ? db.categories.find((c) => c.id === p.category_id) : undefined;
        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          main_image: p.main_image,
          stock_quantity: p.stock_quantity,
          low_stock_threshold: p.low_stock_threshold,
          status: p.status,
          category_name: cat?.name || '',
        };
      });
    const logs = db.inventoryLogs.slice(0, 50).map((l) => {
      const prod = db.products.find((p) => p.id === l.product_id);
      const actor = l.actor_id ? db.users.find((u) => u.id === l.actor_id) : undefined;
      return {
        ...l,
        product_name: prod?.name,
        product_sku: prod?.sku,
        actor_name: actor?.name,
      };
    });
    res.json({ products, logs });
  });

  app.post('/api/admin/inventory/adjust', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'inventory:manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const productId = Number(b.productId);
    const rawStock = Number(b.newStock);
    const reason = String(b.reason || 'Manual Adjustment').trim() || 'Manual Adjustment';
    const hasThreshold = b.lowStockThreshold !== undefined && b.lowStockThreshold !== '';
    const rawThreshold = hasThreshold ? Number(b.lowStockThreshold) : null;

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Valid product ID is required.' });
      return;
    }
    if (!Number.isFinite(rawStock) || rawStock < 0) {
      res.status(400).json({ error: 'Stock quantity must be zero or greater.' });
      return;
    }
    if (rawThreshold !== null && (!Number.isFinite(rawThreshold) || rawThreshold < 0)) {
      res.status(400).json({ error: 'Low stock threshold must be zero or greater.' });
      return;
    }

    const prod = db.products.find((p) => p.id === productId);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const newStock = Math.max(0, Math.floor(rawStock));
    const prevStock = prod.stock_quantity;
    const nextThreshold = rawThreshold !== null ? Math.floor(rawThreshold) : prod.low_stock_threshold;
    const now = nowIso();

    prod.stock_quantity = newStock;
    prod.low_stock_threshold = nextThreshold;
    prod.updated_at = now;

    if (newStock !== prevStock) {
      db.inventoryLogs.unshift({
        id: db.nextIds.inventoryLog++,
        product_id: productId,
        change_amount: newStock - prevStock,
        previous_stock: prevStock,
        new_stock: newStock,
        reason,
        reference_id: '',
        actor_id: session.userId || null,
        created_at: now,
      });
    }
    logActivity(
      db,
      session.userId,
      session.name,
      'inventory_adjusted',
      'product',
      String(productId),
      `${prod.sku}: ${prevStock} -> ${newStock} (Alert: ${nextThreshold})`
    );
    saveDb(db);
    res.json({ success: true, newStock, lowStockThreshold: nextThreshold });
  });

  // ==========================================
  // ADMIN HOMEPAGE BUILDER & CMS
  // ==========================================

  app.get('/api/admin/homepage', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'homepage:manage');
    if (!session) return;
    res.json([...db.homepageSections].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id));
  });

  app.put('/api/admin/homepage', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'homepage:manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const sections = Array.isArray(b.sections) ? (b.sections as Array<Record<string, unknown>>) : [];
    for (const sec of sections) {
      const content = (sec.content && typeof sec.content === 'object' ? sec.content : {}) as Record<string, unknown>;
      if (typeof content.imageUrl === 'string' && content.imageUrl.trim() && !isSafeImageUrl(content.imageUrl)) {
        res.status(400).json({ error: 'Invalid homepage section image URL.' });
        return;
      }
      for (const linkField of ['primaryCtaLink', 'secondaryCtaLink', 'ctaLink'] as const) {
        const val = content[linkField];
        if (typeof val === 'string' && val.trim() && !isSafeCtaLink(val)) {
          res.status(400).json({ error: `Invalid URL in ${linkField}. Use a relative /path, "whatsapp", or https:// URL.` });
          return;
        }
      }
    }
    const now = nowIso();
    sections.forEach((sec, index) => {
      const target = db.homepageSections.find((s) => s.section_key === String(sec.section_key));
      if (target) {
        target.title = String(sec.title || '');
        target.subtitle = String(sec.subtitle || '');
        target.content = (sec.content as Record<string, unknown>) || {};
        target.sort_order = Number(sec.sort_order ?? index + 1);
        target.is_visible = sec.is_visible ? 1 : 0;
        target.updated_at = now;
      }
    });
    logActivity(db, session.userId, session.name, 'homepage_updated', 'homepage', 'layout', 'Updated homepage sections');
    saveDb(db);
    res.json([...db.homepageSections].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id));
  });

  app.get('/api/admin/cms', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'cms:manage');
    if (!session) return;
    res.json([...db.cmsPages].sort((a, b) => a.slug.localeCompare(b.slug)));
  });

  app.put('/api/admin/cms/:slug', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'cms:manage');
    if (!session) return;
    const decodedSlug = safeDecodeParam(req.params.slug || '');
    if (!decodedSlug) {
      res.status(400).json({ error: 'Invalid page slug.' });
      return;
    }
    const slug = slugify(decodedSlug);
    const b = (req.body || {}) as Record<string, unknown>;
    const title = String(b.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Page title is required.' });
      return;
    }
    const subtitle = String(b.subtitle || '').trim();
    const body_markdown = String(b.body_markdown || '');
    const hero_image_url = String(b.hero_image_url || '').trim();
    if (hero_image_url && !isSafeImageUrl(hero_image_url)) {
      res.status(400).json({ error: 'Invalid hero image URL.' });
      return;
    }
    const now = nowIso();
    let page = db.cmsPages.find((p) => p.slug === slug);
    if (page) {
      page.title = title;
      page.subtitle = subtitle;
      page.body_markdown = body_markdown;
      page.hero_image_url = hero_image_url;
      page.updated_at = now;
    } else {
      page = { slug, title, subtitle, body_markdown, hero_image_url, updated_at: now };
      db.cmsPages.push(page);
    }
    logActivity(db, session.userId, session.name, 'cms_updated', 'cms_page', slug, title);
    saveDb(db);
    res.json(page);
  });

  app.delete('/api/admin/cms/:slug', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'cms:manage');
    if (!session) return;
    const decodedSlug = safeDecodeParam(req.params.slug || '');
    if (!decodedSlug) {
      res.status(400).json({ error: 'Invalid page slug.' });
      return;
    }
    const slug = slugify(decodedSlug);
    if (PROTECTED_CMS_SLUGS.has(slug)) {
      res.status(400).json({ error: 'Core store policy pages cannot be deleted.' });
      return;
    }
    const idx = db.cmsPages.findIndex((p) => p.slug === slug);
    if (idx === -1) {
      res.status(404).json({ error: 'CMS page not found.' });
      return;
    }
    const [removed] = db.cmsPages.splice(idx, 1);
    logActivity(db, session.userId, session.name, 'cms_deleted', 'cms_page', slug, removed.title);
    saveDb(db);
    res.json({ success: true, slug });
  });

  // ==========================================
  // ADMIN COUPONS
  // ==========================================

  app.get('/api/admin/coupons', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'coupons:manage');
    if (!session) return;
    res.json([...db.coupons].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id));
  });

  app.post('/api/admin/coupons', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'coupons:manage');
    if (!session) return;
    try {
      const parsed = parseCouponInput(db, (req.body || {}) as Record<string, unknown>);
      if (db.coupons.some((c) => c.code.toUpperCase() === parsed.code)) {
        res.status(400).json({ error: `Coupon code "${parsed.code}" already exists.` });
        return;
      }
      const created: Coupon = {
        id: db.nextIds.coupon++,
        code: parsed.code,
        discount_type: parsed.discountType,
        discount_value: parsed.discountValue,
        min_order_amount: parsed.minOrderAmount,
        max_uses: parsed.maxUses,
        used_count: 0,
        starts_at: parsed.startsAt,
        expires_at: parsed.expiresAt,
        category_id: parsed.categoryId,
        product_id: parsed.productId,
        is_active: parsed.isActive,
        created_at: nowIso(),
      };
      db.coupons.unshift(created);
      logActivity(
        db,
        session.userId,
        session.name,
        'coupon_created',
        'coupon',
        parsed.code,
        `${parsed.discountValue} (${parsed.discountType})`
      );
      saveDb(db);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create coupon.' });
    }
  });

  app.put('/api/admin/coupons/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'coupons:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.coupons.find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    try {
      const parsed = parseCouponInput(db, (req.body || {}) as Record<string, unknown>, existing);
      if (db.coupons.some((c) => c.code.toUpperCase() === parsed.code && c.id !== id)) {
        res.status(400).json({ error: `Another coupon already uses code "${parsed.code}".` });
        return;
      }
      existing.code = parsed.code;
      existing.discount_type = parsed.discountType;
      existing.discount_value = parsed.discountValue;
      existing.min_order_amount = parsed.minOrderAmount;
      existing.max_uses = parsed.maxUses;
      existing.starts_at = parsed.startsAt;
      existing.expires_at = parsed.expiresAt;
      existing.category_id = parsed.categoryId;
      existing.product_id = parsed.productId;
      existing.is_active = parsed.isActive;
      logActivity(db, session.userId, session.name, 'coupon_updated', 'coupon', String(id), parsed.code);
      saveDb(db);
      res.json(existing);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update coupon.' });
    }
  });

  app.delete('/api/admin/coupons/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'coupons:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.coupons.find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    db.coupons = db.coupons.filter((c) => c.id !== id);
    logActivity(db, session.userId, session.name, 'coupon_deleted', 'coupon', String(id), existing.code);
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN SETTINGS & NEWSLETTER
  // ==========================================

  app.get('/api/admin/settings', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'settings:manage');
    if (!session) return;
    res.json(getMergedSettings(db));
  });

  app.put('/api/admin/settings', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'settings:manage');
    if (!session) return;
    const current = getMergedSettings(db);
    const incoming = (req.body || {}) as Partial<StoreSettings>;
    const rawPayment = { ...current.payment, ...(incoming.payment || {}) };
    if (rawPayment.instapayLink && !isSafeHttpUrl(rawPayment.instapayLink)) {
      res.status(400).json({ error: 'InstaPay payment link must start with https:// or http://' });
      return;
    }
    if (rawPayment.instapayQrUrl && !isSafeImageUrl(rawPayment.instapayQrUrl)) {
      res.status(400).json({ error: 'Invalid InstaPay QR image path or URL.' });
      return;
    }
    const mergedGeneral = { ...current.general, ...(incoming.general || {}) };
    if (
      (mergedGeneral.instagram && !isSafeHttpUrl(mergedGeneral.instagram)) ||
      (mergedGeneral.facebook && !isSafeHttpUrl(mergedGeneral.facebook)) ||
      (mergedGeneral.tiktok && !isSafeHttpUrl(mergedGeneral.tiktok))
    ) {
      res.status(400).json({ error: 'Social links must start with https:// or http://' });
      return;
    }
    if (mergedGeneral.logoUrl && !isSafeImageUrl(mergedGeneral.logoUrl)) {
      res.status(400).json({ error: 'Invalid store logo image URL.' });
      return;
    }
    const mergedSeo = { ...current.seo, ...(incoming.seo || {}) };
    if (mergedSeo.ogImage && !isSafeImageUrl(mergedSeo.ogImage)) {
      res.status(400).json({ error: 'Invalid SEO social image URL.' });
      return;
    }
    const mergedAppearance = { ...current.appearance, ...(incoming.appearance || {}) };
    if (mergedAppearance.accentColor && !SAFE_HEX_COLOR_RE.test(mergedAppearance.accentColor.trim())) {
      res.status(400).json({ error: 'Accent color must be a valid 6-digit hex color (e.g. #EC4858).' });
      return;
    }
    const generalWaChanged =
      incoming.general?.whatsapp !== undefined && incoming.general.whatsapp !== current.general.whatsapp;
    const paymentWaChanged =
      incoming.payment?.whatsappNumber !== undefined && incoming.payment.whatsappNumber !== current.payment.whatsappNumber;
    if (generalWaChanged && !paymentWaChanged) {
      rawPayment.whatsappNumber = mergedGeneral.whatsapp;
    } else if (paymentWaChanged && !generalWaChanged) {
      mergedGeneral.whatsapp = rawPayment.whatsappNumber;
    }
    const merged: StoreSettings = {
      general: mergedGeneral,
      payment: rawPayment,
      shipping: {
        ...current.shipping,
        ...(incoming.shipping || {}),
        governorateRates: incoming.shipping?.governorateRates || current.shipping.governorateRates,
      },
      appearance: mergedAppearance,
      seo: mergedSeo,
    };
    db.settings = merged;
    logActivity(db, session.userId, session.name, 'settings_updated', 'settings', 'store_settings', 'Updated store settings');
    saveDb(db);
    res.json(merged);
  });

  app.get('/api/admin/newsletter', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'settings:manage');
    if (!session) return;
    res.json(db.newsletter);
  });

  app.delete('/api/admin/newsletter/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'settings:manage');
    if (!session) return;
    const id = Number(req.params.id);
    db.newsletter = db.newsletter.filter((n) => n.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN USERS & ROLES
  // ==========================================

  app.get('/api/admin/users', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'users:manage');
    if (!session) return;
    res.json(db.users.map(({ password_hash: _ph, ...u }) => u).sort((a, b) => a.id - b.id));
  });

  app.post('/api/admin/users', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'users:manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const email = String(b.email || '').trim().toLowerCase();
    const name = String(b.name || '').trim();
    const password = String(b.password || '');
    const role = String(b.role || 'admin') as AdminRole;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || password.length < 6) {
      res.status(400).json({ error: 'Name, valid email, and password (6+ chars) are required.' });
      return;
    }
    if (!['super_admin', 'admin', 'order_manager', 'product_manager'].includes(role)) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(400).json({ error: 'A staff account with this email already exists.' });
      return;
    }
    const created: StoredUser = {
      id: db.nextIds.user++,
      email,
      name,
      password_hash: hashPassword(password),
      role,
      is_active: 1,
      created_at: nowIso(),
      last_login_at: null,
    };
    db.users.push(created);
    logActivity(db, session.userId, session.name, 'staff_created', 'user', String(created.id), `${email} (${role})`);
    saveDb(db);
    const { password_hash: _ph, ...safeUser } = created;
    res.status(201).json(safeUser);
  });

  app.put('/api/admin/users/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'users:manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.users.find((u) => u.id === id);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const role = String(b.role ?? existing.role) as AdminRole;
    if (!['super_admin', 'admin', 'order_manager', 'product_manager'].includes(role)) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }
    const isActive =
      b.is_active !== undefined ? (b.is_active === false || b.is_active === 0 || b.is_active === '0' ? 0 : 1) : existing.is_active;
    const name = String(b.name ?? existing.name).trim();
    if (!name) {
      res.status(400).json({ error: 'Staff name is required.' });
      return;
    }
    if (existing.role === 'super_admin' && (role !== 'super_admin' || isActive === 0)) {
      const otherSuper = db.users.filter((u) => u.role === 'super_admin' && u.is_active === 1 && u.id !== id).length;
      if (otherSuper === 0) {
        res.status(400).json({ error: 'At least one active Super Admin account must remain.' });
        return;
      }
    }
    const newPassword = b.password ? String(b.password) : '';
    if (newPassword) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      existing.password_hash = hashPassword(newPassword);
    }
    existing.name = name;
    existing.role = role;
    existing.is_active = isActive;
    const callerToken = String(req.headers.authorization || '').startsWith('Bearer ')
      ? String(req.headers.authorization || '').slice(7).trim()
      : '';
    for (const [tok, sess] of Object.entries(db.sessions)) {
      if (sess.userId === id) {
        if (isActive === 0 || (newPassword && tok !== callerToken)) {
          delete db.sessions[tok];
        } else {
          sess.name = name;
          sess.role = role;
        }
      }
    }
    logActivity(db, session.userId, session.name, 'staff_updated', 'user', String(id), `${name} (${role})`);
    saveDb(db);
    const { password_hash: _ph, ...safeUser } = existing;
    res.json(safeUser);
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'users:manage');
    if (!session) return;
    const id = Number(req.params.id);
    if (session.userId === id) {
      res.status(400).json({ error: 'You cannot delete your own active session account.' });
      return;
    }
    const existing = db.users.find((u) => u.id === id);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (existing.role === 'super_admin') {
      const otherSuper = db.users.filter((u) => u.role === 'super_admin' && u.is_active === 1 && u.id !== id).length;
      if (otherSuper === 0) {
        res.status(400).json({ error: 'Cannot delete the only active Super Admin account.' });
        return;
      }
    }
    db.users = db.users.filter((u) => u.id !== id);
    for (const [tok, sess] of Object.entries(db.sessions)) {
      if (sess.userId === id) delete db.sessions[tok];
    }
    logActivity(db, session.userId, session.name, 'staff_deleted', 'user', String(id), existing.email);
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN REPORTS
  // ==========================================

  app.get('/api/admin/reports', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'reports:read');
    if (!session) return;
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : '2000-01-01';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : '2099-12-31';

    const filteredOrders = db.orders.filter((o) => {
      const d = o.created_at.slice(0, 10);
      return d >= from && d <= to;
    });

    const salesDayMap = new Map<
      string,
      {
        date: string;
        orders_count: number;
        gross_subtotal: number;
        total_discounts: number;
        total_shipping: number;
        net_revenue: number;
      }
    >();
    const statusMap = new Map<string, { order_status: string; count: number; amount: number }>();
    const paymentMap = new Map<
      string,
      { payment_method: string; payment_status: string; count: number; amount: number }
    >();
    const topProductsMap = new Map<
      string,
      { product_name: string; product_sku: string; units_sold: number; revenue: number }
    >();

    for (const o of filteredOrders) {
      const date = o.created_at.slice(0, 10);
      const sd = salesDayMap.get(date) || {
        date,
        orders_count: 0,
        gross_subtotal: 0,
        total_discounts: 0,
        total_shipping: 0,
        net_revenue: 0,
      };
      sd.orders_count += 1;
      sd.gross_subtotal += o.subtotal;
      sd.total_discounts += o.discount_amount;
      sd.total_shipping += o.shipping_cost;
      if (!['cancelled', 'refunded'].includes(o.order_status)) sd.net_revenue += o.total_amount;
      salesDayMap.set(date, sd);

      const st = statusMap.get(o.order_status) || { order_status: o.order_status, count: 0, amount: 0 };
      st.count += 1;
      st.amount += o.total_amount;
      statusMap.set(o.order_status, st);

      const pKey = `${o.payment_method}::${o.payment_status}`;
      const pm = paymentMap.get(pKey) || {
        payment_method: o.payment_method,
        payment_status: o.payment_status,
        count: 0,
        amount: 0,
      };
      pm.count += 1;
      pm.amount += o.total_amount;
      paymentMap.set(pKey, pm);

      if (!['cancelled', 'refunded'].includes(o.order_status)) {
        for (const item of o.items || []) {
          const key = `${item.product_sku}::${item.product_name}`;
          const tp = topProductsMap.get(key) || {
            product_name: item.product_name,
            product_sku: item.product_sku,
            units_sold: 0,
            revenue: 0,
          };
          tp.units_sold += item.quantity;
          tp.revenue += item.line_total;
          topProductsMap.set(key, tp);
        }
      }
    }

    const salesByDay = Array.from(salesDayMap.values()).sort((a, b) => b.date.localeCompare(a.date));
    const ordersSummary = Array.from(statusMap.values());
    const paymentMethods = Array.from(paymentMap.values());
    const topProducts = Array.from(topProductsMap.values())
      .sort((a, b) => b.units_sold - a.units_sold)
      .slice(0, 20);
    const hasDateFilter = Boolean(
      (typeof req.query.from === 'string' && req.query.from.trim()) ||
        (typeof req.query.to === 'string' && req.query.to.trim())
    );
    const customersReport = hasDateFilter
      ? Array.from(
          filteredOrders
            .reduce((acc, o) => {
              const key = normalizePhoneDigits(o.phone) || o.phone;
              const entry = acc.get(key) || {
                full_name: o.customer_name,
                phone: o.phone,
                governorate: o.governorate,
                orders_count: 0,
                total_spent: 0,
                last_order_at: o.created_at,
              };
              entry.orders_count += 1;
              if (!['cancelled', 'refunded'].includes(o.order_status)) {
                entry.total_spent += o.total_amount;
              }
              if (o.created_at > entry.last_order_at) entry.last_order_at = o.created_at;
              acc.set(key, entry);
              return acc;
            }, new Map<string, { full_name: string; phone: string; governorate: string; orders_count: number; total_spent: number; last_order_at: string }>())
            .values()
        )
          .sort((a, b) => b.total_spent - a.total_spent)
          .slice(0, 50)
      : [...db.customers]
          .sort((a, b) => b.total_spent - a.total_spent)
          .slice(0, 50)
          .map((c) => ({
            full_name: c.full_name,
            phone: c.phone,
            governorate: c.governorate,
            orders_count: c.orders_count,
            total_spent: c.total_spent,
            last_order_at: c.last_order_at,
          }));
    const inventoryReport = [...db.products]
      .sort((a, b) => a.stock_quantity - b.stock_quantity)
      .map((p) => {
        const cat = p.category_id ? db.categories.find((c) => c.id === p.category_id) : undefined;
        return {
          name: p.name,
          sku: p.sku,
          category_name: cat?.name || '',
          stock_quantity: p.stock_quantity,
          low_stock_threshold: p.low_stock_threshold,
          regular_price: p.regular_price,
          sale_price: p.sale_price,
          status: p.status,
        };
      });

    res.json({
      salesByDay,
      ordersSummary,
      paymentMethods,
      topProducts,
      customersReport,
      inventoryReport,
    });
  });

  // Catch-all for unknown /api routes
  app.use('/api', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  // ==========================================
  // FRONTEND DEV (VITE MIDDLEWARE) OR PROD DIST
  // ==========================================

  const isProd = process.env.NODE_ENV === 'production';
  const disableHmr = process.env.DISABLE_HMR === 'true';
  const httpServer = http.createServer(app);
  let viteServer: { close: () => Promise<void> } | null = null;

  const resolvePort = (): number => {
    const argv = process.argv.slice(2);
    for (let i = 0; i < argv.length; i++) {
      const arg = argv[i];
      if (arg === '--port' || arg === '-p') {
        const next = Number(argv[i + 1]);
        if (Number.isFinite(next) && next > 0) return next;
      } else if (arg.startsWith('--port=')) {
        const parsed = Number(arg.slice('--port='.length));
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
    }
    const envPort = Number(process.env.PORT);
    if (!isProd) {
      // Avoid Cloud Run nginx proxy port 8080 in dev mode
      if (Number.isFinite(envPort) && envPort > 0 && envPort !== 8080) {
        return envPort;
      }
      return 3000;
    }
    return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
  };

  if (!isProd) {
    const viteReady = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
          ws: disableHmr ? false : undefined,
          watch: disableHmr ? null : {},
        },
        appType: 'spa',
      })
    );

    viteReady
      .then((vite) => {
        viteServer = vite;
      })
      .catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
      });

    app.use((req, res, next) => {
      viteReady
        .then((vite) => {
          vite.middlewares(req, res, next);
        })
        .catch((err) => {
          next(err);
        });
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof URIError || (typeof err === 'object' && err !== null && (err as { status?: number }).status === 400)) {
      if (!res.headersSent) {
        res.status(400).json({ error: 'Malformed request.' });
      }
      return;
    }
    console.error('Unhandled server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  const port = resolvePort();
  httpServer.on('error', (err) => {
    console.error('HTTP server failed to bind:', err);
    process.exit(1);
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`bimmypo server running on http://0.0.0.0:${port}`);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    httpServer.close(() => {
      const closePromise = viteServer ? viteServer.close() : Promise.resolve();
      void closePromise.finally(() => process.exit(0));
    });
    httpServer.closeAllConnections?.();
    setTimeout(() => process.exit(0), 500).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start bimmypo server:', err);
  process.exit(1);
});
