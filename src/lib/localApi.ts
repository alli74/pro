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
  ProductReview,
  ProductVariant,
  RefundStatus,
  ReviewStatus,
  StoreSettings,
  VoiceStatus,
  WhatsAppMessageLog,
  WhatsAppMessageStage,
} from '../types';
import {
  getLifecycleStageForOrderStatus,
  LIFECYCLE_STAGE_RANK,
  type LifecycleStageKey,
} from '../utils/whatsappMessaging';
import { getDefaultVoiceStatusForItems, isVoiceEnabledProduct } from '../utils/productVoice';
import {
  CATALOG_SEED_VERSION,
  createInitialCategories,
  createInitialCmsPages,
  createInitialCoupons,
  createInitialHomepageSections,
  createInitialProducts,
  DEFAULT_STORE_SETTINGS,
} from './localStoreSeed';
import { resolveEffectivePermissions } from './rbac';
import {
  buildNotificationsPayload,
  canViewNotification,
  extractProductSkuFromNotification,
  findOrphanedNotificationIds,
  getNotificationCategory,
  makeReviewSignature,
  notificationMatchesOrder,
  notificationMatchesProduct,
  notificationMatchesReview,
} from './notificationUtils';
import { getLocalizedProductText } from '../i18n';
import { isValidReviewAvatarId } from './reviewAvatars';
import { normalizeSocialUrl } from '../utils/urlSafety';

export const DB_STORAGE_KEY = '13playx_local_db_v1';
export const STORE_SYNC_CHANNEL = 'bimmypo_store_sync_v1';
export const STORE_SYNC_TS_KEY = 'bimmypo_store_sync_ts_v1';
const PDF_IDB_NAME = '13playx_local_pdfs_v1';
const PDF_IDB_STORE = 'pdfs';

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

interface StoredReview extends ProductReview {
  idempotency_key?: string | null;
}

interface StoredExpense extends Expense {
  idempotency_key?: string | null;
}

const MAX_MONEY_AMOUNT = 100_000_000;

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isValidCalendarDate(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function computeOrderFinancials(o: Order) {
  const total = roundMoney(Math.max(0, Number(o.total_amount || 0)));
  const dueNow = roundMoney(
    o.amount_due_now !== undefined &&
      o.amount_due_now !== null &&
      Number.isFinite(Number(o.amount_due_now)) &&
      Number(o.amount_due_now) >= 0
      ? Math.min(total, Number(o.amount_due_now))
      : o.payment_plan === 'full_100'
      ? total
      : Math.round(total * 0.5)
  );
  const remainingCod = roundMoney(Math.max(0, total - dueNow));
  const isClosed = o.order_status === 'cancelled' || o.order_status === 'refunded';
  const executedPartialRefund =
    !isClosed && o.refund_status === 'executed'
      ? roundMoney(Math.max(0, Math.min(total, Number(o.refunded_amount || 0))))
      : 0;
  const fullRefunded =
    o.order_status === 'refunded'
      ? roundMoney(Math.max(0, Math.min(total, Number(o.refunded_amount || total))))
      : 0;

  if (isClosed) {
    return {
      total,
      dueNow,
      remainingCod,
      grossRevenue: 0,
      cashCollected: 0,
      pendingPrepayment: 0,
      pendingCod: 0,
      settledCod: 0,
      refunded: fullRefunded,
    };
  }

  const depositCollected = o.payment_status === 'paid' ? dueNow : 0;
  const codCollected = remainingCod > 0 && Boolean(o.cod_settled) ? remainingCod : 0;
  const confirmedPaid = roundMoney(depositCollected + codCollected);
  const effectiveRefund = roundMoney(Math.min(confirmedPaid, executedPartialRefund));
  const cashCollected = roundMoney(Math.max(0, confirmedPaid - effectiveRefund));
  const grossRevenue = roundMoney(Math.max(0, total - effectiveRefund));
  const pendingPrepayment = o.payment_status !== 'paid' ? dueNow : 0;
  const pendingCod = remainingCod > 0 && !o.cod_settled ? remainingCod : 0;

  return {
    total,
    dueNow,
    remainingCod,
    grossRevenue,
    cashCollected,
    pendingPrepayment,
    pendingCod,
    settledCod: codCollected,
    refunded: effectiveRefund,
  };
}

interface LocalDatabase {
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
    review?: number;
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
  expenses?: StoredExpense[];
  reviews?: StoredReview[];
  inventoryLogs: InventoryLog[];
  newsletter: Array<{ id: number; email: string; created_at: string }>;
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
}

const memoryPdfBlobs = new Map<string, Blob>();
let memoryDbFallback: LocalDatabase | null = null;
let storageWriteFailed = false;

export function broadcastDbChange(): void {
  if (typeof window === 'undefined') return;
  const ts = String(Date.now());
  try {
    window.dispatchEvent(new CustomEvent('bimmypo:db-updated'));
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(STORE_SYNC_TS_KEY, ts);
  } catch {
    // ignore storage restrictions
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(STORE_SYNC_CHANNEL);
      ch.postMessage({ type: 'db-updated', ts: Number(ts) });
      ch.close();
    }
  } catch {
    // ignore
  }
}

function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function toAsciiDigitsLocal(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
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

// Synchronous deterministic hash (FNV-1a 256-bit style multi-round mixing) for local browser auth without Node crypto
function hashPassword(password: string, existingSalt?: string): string {
  const salt =
    existingSalt ||
    Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
  const input = `${salt}:${password}:13playx-local`;
  const h = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5];
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      const idx = (i + round) % h.length;
      h[idx] = Math.imul(h[idx] ^ (ch + round), 0x01000193) >>> 0;
      h[(idx + 1) % h.length] = (h[(idx + 1) % h.length] + ((h[idx] << 5) | (h[idx] >>> 27))) >>> 0;
    }
  }
  const digest = h.map((n) => n.toString(16).padStart(8, '0')).join('');
  return `${salt}:${digest}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  return hashPassword(password, parts[0]) === storedHash;
}

function randomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID()}.${crypto.randomUUID()}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

type Permission =
  | 'overview:read'
  | 'products:manage'
  | 'reviews:manage'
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
    'reviews:manage',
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
    'reviews:manage',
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
  product_manager: ['overview:read', 'products:manage', 'reviews:manage', 'categories:manage', 'inventory:manage', 'homepage:manage'],
  finance_manager: ['overview:read', 'orders:manage', 'reports:read'],
  accountant: ['overview:read', 'reports:read'],
  customer_support: ['overview:read', 'orders:manage', 'customers:read', 'reviews:manage'],
  inventory_manager: ['overview:read', 'products:manage', 'categories:manage', 'inventory:manage'],
  marketing_manager: ['overview:read', 'coupons:manage', 'homepage:manage', 'reviews:manage', 'reports:read'],
  content_manager: ['overview:read', 'homepage:manage', 'cms:manage', 'categories:manage', 'reviews:manage'],
  custom: [],
};

function createSeedDatabase(): LocalDatabase {
  const now = nowIso();
  return {
    seedVersion: CATALOG_SEED_VERSION,
    nextIds: {
      user: 1,
      category: 6,
      product: 15,
      productImage: 21,
      productVariant: 27,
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
      review: 1,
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
    reviews: [],
    inventoryLogs: [],
    newsletter: [],
    notifications: [],
    activityLogs: [],
  };
}

const LEGACY_DEMO_PRODUCT_SLUGS = new Set([
  'cyber-beast-mk-iv',
  'mecha-guardian-aegis-7',
  'pixel-monster-voxel-x',
]);

const LEGACY_DEMO_CATEGORY_SLUGS = new Set([
  'mecha-armor',
  'cyber-beasts',
  'designer-vinyl',
  'scale-vehicles',
  'comedy-icons',
  'egyptian-home',
  'viral-trends',
  'shaabi-tarab',
]);

function migrateLegacyCatalogIfNeeded(db: LocalDatabase): boolean {
  const hasLegacyProducts = db.products.some((p) => LEGACY_DEMO_PRODUCT_SLUGS.has(p.slug));
  const hasLegacyCategories = db.categories.some((c) => LEGACY_DEMO_CATEGORY_SLUGS.has(c.slug));
  if ((db.seedVersion || 1) >= CATALOG_SEED_VERSION && !hasLegacyProducts && !hasLegacyCategories) {
    return false;
  }

  const now = nowIso();
  const freshCategories = createInitialCategories(now);
  const freshProducts = createInitialProducts(now);
  const freshSections = createInitialHomepageSections(now);
  const freshCms = createInitialCmsPages(now);

  // Preserve any custom non-legacy categories & products added by the store owner
  const freshCategorySlugs = new Set(freshCategories.map((c) => c.slug));
  const freshProductSlugs = new Set(freshProducts.map((p) => p.slug));
  const customCategories = db.categories.filter(
    (c) => !LEGACY_DEMO_CATEGORY_SLUGS.has(c.slug) && !freshCategorySlugs.has(c.slug)
  );
  const customProducts = db.products.filter(
    (p) => !LEGACY_DEMO_PRODUCT_SLUGS.has(p.slug) && !freshProductSlugs.has(p.slug)
  );

  const seedCatCount = freshCategories.length;
  const seedProdCount = freshProducts.length;
  const seedImgCount = freshProducts.reduce((sum, p) => sum + (p.images?.length || 0), 0);
  const seedVarCount = freshProducts.reduce((sum, p) => sum + (p.variants?.length || 0), 0);

  let nextCatId = Math.max(seedCatCount + 1, db.nextIds?.category || seedCatCount + 1);
  const remappedCustomCats = customCategories.map((c) =>
    c.id <= seedCatCount ? { ...c, id: nextCatId++ } : c
  );
  const catIdMap = new Map<number, number>();
  customCategories.forEach((orig, idx) => {
    catIdMap.set(orig.id, remappedCustomCats[idx].id);
  });

  let nextProdId = Math.max(seedProdCount + 1, db.nextIds?.product || seedProdCount + 1);
  let nextImgId = Math.max(seedImgCount + 1, db.nextIds?.productImage || seedImgCount + 1);
  let nextVarId = Math.max(seedVarCount + 1, db.nextIds?.productVariant || seedVarCount + 1);

  const remappedCustomProds = customProducts.map((p) => {
    const newId = p.id <= seedProdCount ? nextProdId++ : p.id;
    const newCatId = p.category_id && catIdMap.has(p.category_id) ? catIdMap.get(p.category_id)! : p.category_id;
    return {
      ...p,
      id: newId,
      category_id: newCatId && newCatId <= seedCatCount && !catIdMap.has(newCatId) ? 1 : newCatId,
      images: (p.images || []).map((img) => ({
        ...img,
        id: img.id !== undefined && img.id > seedImgCount ? img.id : nextImgId++,
        product_id: newId,
      })),
      variants: (p.variants || []).map((v) => ({
        ...v,
        id: v.id !== undefined && v.id > seedVarCount ? v.id : nextVarId++,
        product_id: newId,
      })),
    };
  });

  db.categories = [...freshCategories, ...remappedCustomCats];
  db.products = [...freshProducts, ...remappedCustomProds];
  db.homepageSections = freshSections;
  db.cmsPages = freshCms;
  db.coupons = (db.coupons || []).map((c) =>
    c.code === 'PLAY10' && c.min_order_amount === 900 ? { ...c, min_order_amount: 300 } : c
  );
  db.settings = {
    ...db.settings,
    general: {
      ...db.settings.general,
      storeName: DEFAULT_STORE_SETTINGS.general.storeName,
      logoUrl: DEFAULT_STORE_SETTINGS.general.logoUrl,
      email: DEFAULT_STORE_SETTINGS.general.email,
      tagline: DEFAULT_STORE_SETTINGS.general.tagline,
      description: DEFAULT_STORE_SETTINGS.general.description,
    },
    appearance: {
      ...db.settings.appearance,
      accentColor: DEFAULT_STORE_SETTINGS.appearance.accentColor,
      defaultTheme: 'light',
      showDemoNotice: false,
    },
    shipping: {
      ...db.settings.shipping,
      deliveryEstimate: DEFAULT_STORE_SETTINGS.shipping.deliveryEstimate,
    },
    seo: {
      ...db.settings.seo,
      metaTitle: DEFAULT_STORE_SETTINGS.seo.metaTitle,
      metaDescription: DEFAULT_STORE_SETTINGS.seo.metaDescription,
      ogImage: DEFAULT_STORE_SETTINGS.seo.ogImage,
    },
  };
  db.nextIds = {
    ...db.nextIds,
    category: Math.max(nextCatId, ...db.categories.map((c) => c.id + 1)),
    product: Math.max(nextProdId, ...db.products.map((p) => p.id + 1)),
    productImage: nextImgId,
    productVariant: nextVarId,
  };
  db.seedVersion = CATALOG_SEED_VERSION;
  return true;
}

function loadDb(): LocalDatabase {
  // If localStorage previously hit quota, keep in-memory DB authoritative instead of regressing to stale storage
  if (storageWriteFailed && memoryDbFallback) {
    return memoryDbFallback;
  }
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDatabase;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.categories)) {
        if (!Array.isArray(parsed.expenses)) parsed.expenses = [];
        if (!parsed.nextIds.expense) parsed.nextIds.expense = parsed.expenses.length + 1;
        let migrated = migrateLegacyCatalogIfNeeded(parsed);
        if (!parsed.products.some((p) => p.slug === 'safi')) {
          const safiTemplate = createInitialProducts(nowIso()).find((p) => p.slug === 'safi');
          if (safiTemplate) {
            const maxProdId = parsed.products.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0);
            const maxImgId = parsed.products.reduce(
              (m, p) => Math.max(m, ...(p.images || []).map((im) => Number(im.id || 0))),
              0
            );
            const newProdId = Math.max(14, Number(parsed.nextIds?.product || 14), maxProdId + 1);
            let nextImgId = Math.max(15, Number(parsed.nextIds?.productImage || 15), maxImgId + 1);
            const insertedSafi: Product = {
              ...safiTemplate,
              id: newProdId,
              images: (safiTemplate.images || []).map((im) => ({
                ...im,
                id: nextImgId++,
                product_id: newProdId,
              })),
            };
            const flagshipIdx = parsed.products.findIndex((p) => p.slug === 'custom-your-figurine');
            if (flagshipIdx >= 0) {
              parsed.products.splice(flagshipIdx + 1, 0, insertedSafi);
            } else {
              parsed.products.unshift(insertedSafi);
            }
            if (parsed.nextIds) {
              parsed.nextIds.product = Math.max(Number(parsed.nextIds.product || 1), newProdId + 1);
              parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
            }
            migrated = true;
          }
        }
        if (parsed.settings?.general) {
          const g = parsed.settings.general;
          if (!g.storeName || /^(13playx|bimmypo)$/i.test(g.storeName.trim())) {
            g.storeName = '2b SAYS';
            migrated = true;
          }
          if (!g.logoUrl || g.logoUrl.includes('photo_2026-12-07') || g.logoUrl.includes('image_f3d125c1')) {
            g.logoUrl = DEFAULT_STORE_SETTINGS.general.logoUrl;
            migrated = true;
          }
          if (!g.email || /@(13playx|bimmypo)\.com$/i.test(g.email.trim())) {
            g.email = 'support@2bsays.com';
            migrated = true;
          }
          if (g.description && /(13PlayX|bimmypo)/i.test(g.description)) {
            g.description = g.description.replace(/13PlayX|bimmypo/gi, '2b SAYS');
            migrated = true;
          }
        }
        if (parsed.settings?.seo) {
          const seo = parsed.settings.seo;
          if (seo.metaTitle && /(13PlayX|bimmypo)/i.test(seo.metaTitle)) {
            seo.metaTitle = seo.metaTitle.replace(/13PlayX|bimmypo/gi, '2b SAYS');
            migrated = true;
          }
          if (seo.metaDescription && /(13PlayX|bimmypo)/i.test(seo.metaDescription)) {
            seo.metaDescription = seo.metaDescription.replace(/13PlayX|bimmypo/gi, '2b SAYS');
            migrated = true;
          }
          if (!seo.ogImage || seo.ogImage.includes('photo_2026-12-07') || seo.ogImage.includes('image_f3d125c1')) {
            seo.ogImage = DEFAULT_STORE_SETTINGS.seo.ogImage;
            migrated = true;
          }
          if (seo.metaDescription && /خشب|wooden/i.test(seo.metaDescription)) {
            seo.metaDescription = DEFAULT_STORE_SETTINGS.seo.metaDescription;
            migrated = true;
          }
        }
        // Safe non-destructive upgrade: sync seeded wooden-base text to plastic audio base (never touches Safi or custom user items)
        const seededPlasticTemplates = new Map(
          createInitialProducts(nowIso())
            .filter((p) => p.slug !== 'safi')
            .map((p) => [p.slug, p])
        );
        const hasWoodCopy = (val?: string | null) => Boolean(val && /خشب|بلوط|زان|wood|oak/i.test(val));
        for (const prod of parsed.products) {
          if (prod.slug === 'safi') continue;
          const tpl = seededPlasticTemplates.get(prod.slug);
          if (!tpl) continue;
          if (hasWoodCopy(prod.short_description)) {
            prod.short_description = tpl.short_description;
            migrated = true;
          }
          if (hasWoodCopy(prod.full_description)) {
            prod.full_description = tpl.full_description;
            migrated = true;
          }
          if (hasWoodCopy(prod.materials)) {
            prod.materials = tpl.materials;
            migrated = true;
          }
          if (
            Array.isArray(prod.specifications) &&
            prod.specifications.some((s) => hasWoodCopy(s?.value) || hasWoodCopy(s?.label))
          ) {
            prod.specifications = tpl.specifications;
            migrated = true;
          }
        }
        if (Array.isArray(parsed.homepageSections)) {
          for (const sec of parsed.homepageSections) {
            if (
              sec.section_key === 'hero' &&
              (hasWoodCopy(sec.subtitle) ||
                sec.subtitle ===
                  'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي على واتساب، وسنصنعه خصيصًا لك.')
            ) {
              sec.subtitle =
                'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي (10 ثواني فقط) على واتساب، وسنصنعه خصيصًا لك.';
              migrated = true;
            }
            if (sec.section_key === 'why_13playx' && Array.isArray(sec.content?.items)) {
              for (const item of sec.content.items as Array<{ title?: string; description?: string }>) {
                if (item.title && /خشبية/.test(item.title)) {
                  item.title = 'قاعدة بلاستيكية بالصوت';
                  migrated = true;
                }
                if (item.description === 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص.') {
                  item.description = 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص (حتى 10 ثواني).';
                  migrated = true;
                }
                if (item.description && /إنستاباي|انستاباي|instapay/i.test(item.description)) {
                  item.title = 'تأكيد ودفع سهل عبر واتساب';
                  item.description = 'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.';
                  migrated = true;
                }
              }
            }
          }
        }
        if (parsed.settings?.payment && parsed.settings.payment.instapayEnabled !== false) {
          parsed.settings.payment.instapayEnabled = false;
          migrated = true;
        }
        if (Array.isArray(parsed.cmsPages)) {
          for (const page of parsed.cmsPages) {
            if (page.slug === 'about-us' && hasWoodCopy(page.body_markdown)) {
              page.body_markdown =
                'نبتكر في 2b SAYS مجسمات كوميدية مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، إلى جانب تشكيلة ميداليات ثلاثية الأبعاد للأبطال.\n\nتُصنع كل قطعة عند الطلب وتُراجع يدويًا قبل التغليف الواقي والشحن إلى جميع محافظات مصر.';
              migrated = true;
            }
            if (page.slug === 'terms-conditions' && page.body_markdown && /إنستاباي|انستاباي|instapay/i.test(page.body_markdown)) {
              page.body_markdown = page.body_markdown.replace(/عبر\s*(?:إنستاباي|انستاباي|InstaPay)/gi, 'عبر واتساب');
              migrated = true;
            }
          }
        }
        if (migrated) {
          saveDb(parsed);
        } else {
          memoryDbFallback = parsed;
        }
        return parsed;
      }
    }
  } catch {
    if (memoryDbFallback) return memoryDbFallback;
  }
  const seeded = createSeedDatabase();
  saveDb(seeded);
  return seeded;
}

function saveDb(db: LocalDatabase): void {
  memoryDbFallback = db;
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    storageWriteFailed = false;
  } catch {
    // Try reclaiming space from old logs/notifications before falling back to memory
    try {
      if (db.activityLogs.length > 50) db.activityLogs.length = 50;
      if (db.notifications.length > 30) db.notifications.length = 30;
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
      storageWriteFailed = false;
    } catch {
      storageWriteFailed = true;
    }
  }
  broadcastDbChange();
}

async function savePdfBlob(orderNumber: string, blob: Blob): Promise<void> {
  const key = orderNumber.toUpperCase();
  memoryPdfBlobs.set(key, blob);
  if (typeof indexedDB === 'undefined') return;
  try {
    await new Promise<void>((resolve) => {
      const req = indexedDB.open(PDF_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(PDF_IDB_STORE)) {
          req.result.createObjectStore(PDF_IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const idb = req.result;
        const tx = idb.transaction(PDF_IDB_STORE, 'readwrite');
        tx.objectStore(PDF_IDB_STORE).put(blob, key);
        tx.oncomplete = () => {
          idb.close();
          resolve();
        };
        tx.onerror = () => {
          idb.close();
          resolve();
        };
      };
      req.onerror = () => resolve();
    });
  } catch {
    // non-fatal
  }
}

async function loadPdfBlob(orderNumber: string): Promise<Blob | null> {
  const key = orderNumber.toUpperCase();
  const mem = memoryPdfBlobs.get(key);
  if (mem) return mem;
  if (typeof indexedDB === 'undefined') return null;
  try {
    return await new Promise<Blob | null>((resolve) => {
      const req = indexedDB.open(PDF_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(PDF_IDB_STORE)) {
          req.result.createObjectStore(PDF_IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const idb = req.result;
        const tx = idb.transaction(PDF_IDB_STORE, 'readonly');
        const getReq = tx.objectStore(PDF_IDB_STORE).get(key);
        getReq.onsuccess = () => {
          const val = getReq.result instanceof Blob ? getReq.result : null;
          if (val) memoryPdfBlobs.set(key, val);
          idb.close();
          resolve(val);
        };
        getReq.onerror = () => {
          idb.close();
          resolve(null);
        };
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function deletePdfBlob(orderNumber: string): Promise<void> {
  const key = orderNumber.toUpperCase();
  memoryPdfBlobs.delete(key);
  if (typeof indexedDB === 'undefined') return;
  try {
    await new Promise<void>((resolve) => {
      const req = indexedDB.open(PDF_IDB_NAME, 1);
      req.onsuccess = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains(PDF_IDB_STORE)) {
          idb.close();
          resolve();
          return;
        }
        const tx = idb.transaction(PDF_IDB_STORE, 'readwrite');
        tx.objectStore(PDF_IDB_STORE).delete(key);
        tx.oncomplete = () => {
          idb.close();
          resolve();
        };
        tx.onerror = () => {
          idb.close();
          resolve();
        };
      };
      req.onerror = () => resolve();
    });
  } catch {
    // non-fatal
  }
}

async function fileToCompactDataUrl(file: File, allowPdf = false): Promise<string> {
  const allowed = allowPdf
    ? ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    : ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error(
      allowPdf
        ? 'Only JPG, PNG, WEBP, and PDF receipts are allowed.'
        : 'Only JPG, PNG, and WEBP images are allowed.'
    );
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('File exceeds 5MB limit.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read uploaded file.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'application/pdf' || typeof Image === 'undefined' || typeof document === 'undefined') {
    return rawDataUrl;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = rawDataUrl;
    });
    const maxDim = 1024;
    if (img.width <= maxDim && img.height <= maxDim && rawDataUrl.length <= 180_000) {
      return rawDataUrl;
    }
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Prefer compact WebP (supports transparency for PNGs too), fallback to JPEG
    const webp = canvas.toDataURL('image/webp', 0.82);
    if (webp.startsWith('data:image/webp') && webp.length < rawDataUrl.length) {
      return webp;
    }
    const jpeg = canvas.toDataURL('image/jpeg', 0.82);
    return jpeg.length < rawDataUrl.length ? jpeg : rawDataUrl;
  } catch {
    return rawDataUrl;
  }
}

function parseNumericInputLocal(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val === null || val === undefined) return NaN;
  const ascii = String(val)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٬،,]/g, '')
    .trim();
  if (!ascii) return NaN;
  return Number(ascii);
}

function findMatchingVariant(prod: Product, variantLabel: string): ProductVariant | undefined {
  const clean = variantLabel.trim();
  if (!clean || !prod.variants?.length) return undefined;
  const cleanLower = clean.toLowerCase();
  const matchesVariant = (v: ProductVariant) => {
    const val = (v.option_value || '').trim();
    const composed = v.name ? `${v.name.trim()}: ${val}` : val;
    return val === clean || composed === clean || val.toLowerCase() === cleanLower || composed.toLowerCase() === cleanLower;
  };
  const direct = prod.variants.find(matchesVariant);
  if (direct) return direct;
  // Also match English localized variant label so English storefront orders preserve price_delta
  const enProd = getLocalizedProductText(prod, 'en');
  const enIdx = (enProd.variants || []).findIndex(matchesVariant);
  if (enIdx >= 0 && prod.variants[enIdx]) {
    return prod.variants[enIdx];
  }
  return undefined;
}

function recalculateCustomerStats(db: LocalDatabase, customerId: number | null | undefined): void {
  if (!customerId) return;
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) return;
  const allCustomerOrders = db.orders.filter((o) => o.customer_id === customerId);
  const activeOrders = allCustomerOrders.filter(
    (o) => !['cancelled', 'refunded'].includes(o.order_status)
  );
  const returnedOrders = allCustomerOrders.filter((o) => o.order_status === 'refunded');
  customer.orders_count = activeOrders.length;
  customer.returned_orders_count = returnedOrders.length;
  customer.total_spent = roundMoney(
    activeOrders.reduce((sum, o) => sum + computeOrderFinancials(hydrateOrder(o)).grossRevenue, 0)
  );
}

function hydrateProduct(db: LocalDatabase, p: Product): Product {
  const cat = p.category_id ? db.categories.find((c) => c.id === p.category_id) : undefined;
  const approvedReviews = (db.reviews || []).filter((r) => r.product_id === p.id && r.status === 'approved');
  const reviewsCount = approvedReviews.length;
  const averageRating =
    reviewsCount > 0
      ? Math.round((approvedReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewsCount) * 10) / 10
      : 0;
  return {
    ...p,
    category_name: cat?.name,
    category_slug: cat?.slug,
    average_rating: averageRating,
    reviews_count: reviewsCount,
    images: [...(p.images || [])].sort((a, b) => b.is_primary - a.is_primary || a.sort_order - b.sort_order || a.id - b.id),
    variants: [...(p.variants || [])],
    specifications: [...(p.specifications || [])],
    tags: [...(p.tags || [])],
  };
}

function hydrateLocalReview(db: LocalDatabase, r: StoredReview): ProductReview {
  const prod = db.products.find((p) => p.id === r.product_id);
  const { idempotency_key: _ignored, ...rest } = r;
  return {
    ...rest,
    avatar_id: isValidReviewAvatarId(rest.avatar_id) ? rest.avatar_id : 'avatar_leo',
    product_name: prod?.name || rest.product_name || 'Deleted Product',
    product_slug: prod?.slug || rest.product_slug || '',
    product_image: prod?.main_image || rest.product_image || '',
  };
}

function computeLocalReviewSummary(reviews: ProductReview[]) {
  const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of reviews) {
    const star = Math.min(5, Math.max(1, Math.round(Number(r.rating || 5)))) as 1 | 2 | 3 | 4 | 5;
    breakdown[star] += 1;
    sum += star;
  }
  const totalReviews = reviews.length;
  const averageRating = totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : 0;
  return { averageRating, totalReviews, breakdown };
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
    refunded_amount: Number(o.refunded_amount || 0),
    refund_status: (o.refund_status || 'none') as RefundStatus,
    refund_reason: o.refund_reason || '',
    refunded_at: o.refunded_at || null,
    duplicate_proof_warning: o.duplicate_proof_warning || null,
    items: [...(o.items || [])],
    tracking_events: [...(o.tracking_events || [])].sort(
      (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id
    ),
    whatsapp_logs: [...(o.whatsapp_logs || [])].sort(
      (a, b) => b.sent_at.localeCompare(a.sent_at) || b.id - a.id
    ),
  };
}

function getMergedSettings(db: LocalDatabase): StoreSettings {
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
  db: LocalDatabase,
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
  db: LocalDatabase,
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

function createNotification(db: LocalDatabase, type: string, title: string, message: string, link = ''): void {
  if (type === 'low_stock') {
    const incomingSku = extractProductSkuFromNotification({ type, title, message, link });
    if (incomingSku) {
      db.notifications = db.notifications.filter((existing) => {
        if (existing.type !== 'low_stock') return true;
        return extractProductSkuFromNotification(existing) !== incomingSku;
      });
    }
  }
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

function pruneOrphanedNotificationsLocal(db: LocalDatabase): boolean {
  if (!Array.isArray(db.notifications) || db.notifications.length === 0) return false;
  const existingOrderNumbers = new Set(db.orders.map((o) => String(o.order_number || '').trim().toUpperCase()).filter(Boolean));
  const existingOrderIds = new Set(db.orders.map((o) => o.id));
  const productsStockBySku = new Map<string, { stock: number; threshold: number }>();
  const productNameById = new Map<number, string>();
  for (const p of db.products) {
    productNameById.set(p.id, p.name);
    const skuKey = String(p.sku || '').trim().toUpperCase();
    if (skuKey) {
      productsStockBySku.set(skuKey, {
        stock: Number(p.stock_quantity || 0),
        threshold: Number(p.low_stock_threshold || 5),
      });
    }
  }
  const existingReviewIds = new Set<number>();
  const existingReviewSignatures = new Set<string>();
  for (const r of db.reviews || []) {
    existingReviewIds.add(r.id);
    const prodName = r.product_name || productNameById.get(r.product_id) || '';
    if (r.customer_name && prodName) {
      existingReviewSignatures.add(makeReviewSignature(r.customer_name, prodName));
    }
  }
  const orphanIds = findOrphanedNotificationIds(db.notifications, {
    existingOrderNumbers,
    existingOrderIds,
    productsStockBySku,
    existingReviewIds,
    existingReviewSignatures,
  });
  if (orphanIds.length === 0) return false;
  const orphanSet = new Set(orphanIds);
  db.notifications = db.notifications.filter((n) => !orphanSet.has(n.id));
  return true;
}

function jsonRes(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function requireAdminSession(
  db: LocalDatabase,
  headers: Headers,
  permission?: Permission
): { session: StoredSession } | { errorResponse: Response } {
  const auth = headers.get('Authorization') || headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) {
    return { errorResponse: jsonRes({ error: 'Authentication required' }, 401) };
  }
  const token = auth.slice(7).trim();
  const session = db.sessions[token];
  if (!session || Date.now() > session.exp) {
    if (session) {
      delete db.sessions[token];
      saveDb(db);
    }
    return { errorResponse: jsonRes({ error: 'Invalid or expired session' }, 401) };
  }
  if (permission && !ROLE_PERMISSIONS[session.role]?.includes(permission)) {
    return { errorResponse: jsonRes({ error: 'Insufficient permissions for this action' }, 403) };
  }
  return { session };
}

async function readJsonBody(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body) return {};
  if (typeof init.body === 'string') {
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function parseCouponInput(db: LocalDatabase, b: Record<string, unknown>, fallback?: Coupon) {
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
  'payment_rejected',
];

async function handleApiRequest(urlObj: URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const pathname = urlObj.pathname;
  const headers = new Headers(init?.headers || {});
  const db = loadDb();

  // ==========================================
  // STOREFRONT PUBLIC API
  // ==========================================

  if (method === 'GET' && pathname === '/api/store/bootstrap') {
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
    const stripPublicCost = (p: Product) => {
      const { cost_price: _hiddenCost, ...pub } = p;
      return pub;
    };
    const products = db.products
      .filter((p) => p.status === 'published')
      .sort((a, b) => {
        const pinA = a.slug === 'custom-your-figurine' ? 0 : 1;
        const pinB = b.slug === 'custom-your-figurine' ? 0 : 1;
        if (pinA !== pinB) return pinA - pinB;
        return b.created_at.localeCompare(a.created_at) || b.id - a.id;
      })
      .map((p) => stripPublicCost(hydrateProduct(db, p)));
    const cmsPages = db.cmsPages
      .map((p) => ({ slug: p.slug, title: p.title, subtitle: p.subtitle }))
      .sort((a, b) => a.slug.localeCompare(b.slug));
    return jsonRes({ settings, categories, homepageSections, products, cmsPages });
  }

  if (method === 'GET' && pathname === '/api/store/products') {
    const q = urlObj.searchParams;
    const category = q.get('category');
    const search = q.get('search')?.trim().toLowerCase() || '';
    const minPrice = q.get('minPrice');
    const maxPrice = q.get('maxPrice');
    const inStock = q.get('inStock');
    const isNew = q.get('isNew');
    const isBestSeller = q.get('isBestSeller');
    const onSale = q.get('onSale');
    const sort = q.get('sort') || 'newest';

    let list = db.products
      .filter((p) => p.status === 'published')
      .map((p) => {
        const { cost_price: _hiddenCost, ...pub } = hydrateProduct(db, p);
        return pub as Product;
      });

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
      const pinA = a.slug === 'custom-your-figurine' ? 0 : 1;
      const pinB = b.slug === 'custom-your-figurine' ? 0 : 1;
      switch (sort) {
        case 'oldest':
          return a.created_at.localeCompare(b.created_at) || a.id - b.id;
        case 'price_asc':
          return priceA - priceB;
        case 'price_desc':
          return priceB - priceA;
        case 'best_selling':
          return pinA - pinB || b.sales_count - a.sales_count || b.id - a.id;
        case 'popular':
          return pinA - pinB || b.views_count - a.views_count || b.sales_count - a.sales_count;
        default:
          return pinA - pinB || b.created_at.localeCompare(a.created_at) || b.id - a.id;
      }
    });

    return jsonRes(list);
  }

  const productReviewsMatch = pathname.match(/^\/api\/store\/products\/([^/]+)\/reviews$/);
  if (productReviewsMatch) {
    const slug = decodeURIComponent(productReviewsMatch[1]);
    const found = db.products.find((p) => p.slug === slug && p.status === 'published');
    if (!found) return jsonRes({ error: 'Product not found.' }, 404);

    if (method === 'GET') {
      const approved = (db.reviews || [])
        .filter((r) => r.product_id === found.id && r.status === 'approved')
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
        .map((r) => hydrateLocalReview(db, r));
      return jsonRes({ reviews: approved, ...computeLocalReviewSummary(approved) });
    }

    if (method === 'POST') {
      const b = await readJsonBody(init);
      const customerName = String(b.customer_name ?? b.customerName ?? '').trim();
      const avatarIdRaw = String(b.avatar_id ?? b.avatarId ?? '').trim();
      const message = String(b.message ?? '').trim();
      const ratingNum = Number(b.rating);
      const idempotencyKey = String(headers.get('X-Idempotency-Key') || b.idempotency_key || '').trim().slice(0, 120) || null;

      if (customerName.length < 2 || customerName.length > 80) {
        return jsonRes({ error: 'Please enter your name (2–80 characters).' }, 400);
      }
      if (!isValidReviewAvatarId(avatarIdRaw)) {
        return jsonRes({ error: 'Please select an avatar character.' }, 400);
      }
      if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
        return jsonRes({ error: 'Please select a star rating between 1 and 5.' }, 400);
      }
      if (message.length < 5 || message.length > 1500) {
        return jsonRes({ error: 'Please write your review (5–1500 characters).' }, 400);
      }

      db.reviews = db.reviews || [];
      db.nextIds.review = db.nextIds.review || 1;
      if (idempotencyKey) {
        const dup = db.reviews.find((r) => r.idempotency_key === idempotencyKey);
        if (dup) return jsonRes({ success: true, duplicate: true, review: hydrateLocalReview(db, dup) }, 200);
      }

      const now = nowIso();
      const created: StoredReview = {
        id: db.nextIds.review++,
        product_id: found.id,
        product_name: found.name,
        product_slug: found.slug,
        product_image: found.main_image,
        customer_name: customerName,
        avatar_id: avatarIdRaw,
        rating: ratingNum,
        message,
        status: 'pending',
        idempotency_key: idempotencyKey,
        created_at: now,
        updated_at: now,
      };
      db.reviews.unshift(created);
      createNotification(
        db,
        'new_review',
        `تقييم جديد بانتظار المراجعة — ${found.name}`,
        `${customerName} أضاف تقييم ${ratingNum}/5 نجوم لمنتج ${found.name}.`,
        `/admin/reviews?review=${created.id}`
      );
      logActivity(db, null, customerName, 'review_submitted', 'review', String(created.id), `${found.name} (${ratingNum}/5)`);
      saveDb(db);
      return jsonRes({ success: true, review: hydrateLocalReview(db, created) }, 201);
    }
  }

  if (method === 'GET' && pathname.startsWith('/api/store/products/')) {
    const slug = decodeURIComponent(pathname.slice('/api/store/products/'.length));
    const found = db.products.find((p) => p.slug === slug && p.status === 'published');
    if (!found) return jsonRes({ error: 'Product not found' }, 404);
    found.views_count = (found.views_count || 0) + 1;
    saveDb(db);
    const stripPublicCost = (p: Product) => {
      const { cost_price: _hiddenCost, ...pub } = p;
      return pub;
    };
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
      .map((p) => stripPublicCost(hydrateProduct(db, p)));
    return jsonRes({ product: stripPublicCost(product), related });
  }

  if (method === 'GET' && pathname.startsWith('/api/store/pages/')) {
    const slug = decodeURIComponent(pathname.slice('/api/store/pages/'.length));
    const page = db.cmsPages.find((p) => p.slug === slug);
    if (!page) return jsonRes({ error: 'Page not found' }, 404);
    return jsonRes(page);
  }

  if (method === 'POST' && pathname === '/api/store/newsletter') {
    const b = await readJsonBody(init);
    const email = String(b.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonRes({ error: 'Please enter a valid email address.' }, 400);
    }
    if (!db.newsletter.some((n) => n.email === email)) {
      db.newsletter.unshift({ id: db.nextIds.newsletter++, email, created_at: nowIso() });
      saveDb(db);
    }
    return jsonRes({ success: true, message: 'Subscribed to 2b SAYS drop notifications.' });
  }

  if (method === 'POST' && pathname === '/api/store/coupons/validate') {
    const b = await readJsonBody(init);
    const code = String(b.code || '');
    const items = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];
    if (items.length === 0) return jsonRes({ error: 'Cart is empty.' }, 400);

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
    if (!result.valid) return jsonRes({ error: result.error }, 400);
    return jsonRes({
      valid: true,
      code: result.coupon?.code,
      discountType: result.coupon?.discount_type,
      discountValue: result.coupon?.discount_value,
      discountAmount: result.discountAmount,
    });
  }

  if (method === 'POST' && pathname === '/api/store/upload-proof') {
    if (!(init?.body instanceof FormData)) {
      return jsonRes({ error: 'No valid receipt uploaded (JPG, PNG, WEBP, or PDF up to 5MB).' }, 400);
    }
    const file = init.body.get('file');
    if (!(file instanceof File)) {
      return jsonRes({ error: 'No valid receipt uploaded (JPG, PNG, WEBP, or PDF up to 5MB).' }, 400);
    }
    try {
      const url = await fileToCompactDataUrl(file, true);
      return jsonRes({ url, sizeBytes: file.size, mimeType: file.type });
    } catch (err) {
      return jsonRes({ error: err instanceof Error ? err.message : 'Upload failed.' }, 400);
    }
  }

  if (method === 'POST' && pathname === '/api/store/orders') {
    try {
      const body = await readJsonBody(init);
      const customerName = String(body.customerName || '').trim();
      const phone = String(body.phone || '').trim();
      const whatsapp = String(body.whatsapp || phone).trim();
      const governorate = String(body.governorate || '').trim();
      const city = String(body.city || '').trim();
      const address = String(body.address || '').trim();
      const notes = String(body.notes || '').trim();
      const paymentMethod = body.paymentMethod === 'whatsapp' ? 'whatsapp' : null;
      const paymentPlan = body.paymentPlan === 'full_100' ? 'full_100' : 'deposit_50';
      const transactionRef = body.transactionRef ? String(body.transactionRef).trim() : null;
      const paymentProofUrl = body.paymentProofUrl ? String(body.paymentProofUrl).trim() : null;
      const couponCode = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
      const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;
      const itemsInput = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];

      if (!customerName || !phone || !governorate || !city || !address || !paymentMethod) {
        return jsonRes({ error: 'Please complete all required customer and payment fields.' }, 400);
      }
      if (itemsInput.length === 0) {
        return jsonRes({ error: 'Your cart is empty.' }, 400);
      }
      if (
        paymentProofUrl &&
        !paymentProofUrl.startsWith('/uploads/proofs/') &&
        !/^data:(?:image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,/i.test(paymentProofUrl)
      ) {
        return jsonRes({ error: 'Invalid payment proof URL.' }, 400);
      }

      if (idempotencyKey) {
        const existing = db.orders.find((o) => o.idempotency_key === idempotencyKey);
        if (existing) {
          return jsonRes({ order: hydrateOrder(existing), duplicate: true });
        }
      }

      const settings = getMergedSettings(db);
      if (!settings.payment.whatsappEnabled) {
        return jsonRes({ error: 'WhatsApp ordering is currently disabled.' }, 400);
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
        currentStock: number;
        categoryId: number | null;
      }> = [];

      for (const item of itemsInput) {
        const productId = Number(item.productId);
        const qty = Math.floor(Number(item.quantity));
        const variantLabel = item.variantLabel ? String(item.variantLabel).trim() : '';
        if (!productId || !Number.isFinite(qty) || qty < 1) {
          throw new Error('Invalid cart item quantity.');
        }
        const prod = db.products.find((p) => p.id === productId && p.status === 'published');
        if (!prod) {
          throw new Error('One or more products in your cart are no longer available.');
        }
        if (prod.stock_quantity < qty) {
          throw new Error(`Insufficient stock for "${prod.name}". Available: ${prod.stock_quantity}.`);
        }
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
          currentStock: prod.stock_quantity,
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

      const orderNumber = `2BS-${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-6)}`;
      const paymentStatus: PaymentStatus = 'pending';
      const orderStatus: OrderStatus = 'new';
      const amountDueNow = paymentPlan === 'full_100' ? totalAmount : Math.round(totalAmount * 0.5);
      const orderId = db.nextIds.order++;
      const categoryById = new Map(db.categories.map((c) => [c.id, c]));
      const hasVoiceItem = resolvedItems.some((item) => {
        const prod = db.products.find((p) => p.id === item.productId);
        if (!prod) return false;
        const cat = prod.category_id ? categoryById.get(prod.category_id) : undefined;
        return isVoiceEnabledProduct({
          ...prod,
          category_slug: cat?.slug || null,
          category_name: cat?.name || null,
        });
      });
      const autoVoiceStatus: VoiceStatus = hasVoiceItem ? 'awaiting_audio' : 'not_needed';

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
              `/admin/inventory?search=${encodeURIComponent(item.sku)}`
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
        actor_name: '2b SAYS System',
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
        voice_status: autoVoiceStatus,
        voice_note: '',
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
        `/admin/orders?order=${encodeURIComponent(orderNumber)}`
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

      return jsonRes({ order: hydrateOrder(newOrder) }, 201);
    } catch (err) {
      return jsonRes({ error: err instanceof Error ? err.message : 'Unable to place order.' }, 400);
    }
  }

  const orderPdfPostMatch = pathname.match(/^\/api\/store\/orders\/([^/]+)\/pdf$/);
  if (method === 'POST' && orderPdfPostMatch) {
    if (!(init?.body instanceof FormData)) {
      return jsonRes({ error: 'Order number and verification key are required.' }, 400);
    }
    const orderNumber = decodeURIComponent(orderPdfPostMatch[1]).trim();
    const idempotencyKey = String(init.body.get('idempotencyKey') || '').trim();
    const file = init.body.get('file');
    if (!orderNumber || !idempotencyKey) {
      return jsonRes({ error: 'Order number and verification key are required.' }, 400);
    }
    const row = db.orders.find((o) => o.order_number.toUpperCase() === orderNumber.toUpperCase());
    if (!row || !row.idempotency_key || row.idempotency_key !== idempotencyKey) {
      return jsonRes({ error: 'Unauthorized report upload.' }, 403);
    }
    if (!(file instanceof Blob) || file.size < 16) {
      return jsonRes({ error: 'Missing PDF file payload.' }, 400);
    }
    await savePdfBlob(row.order_number, file);
    const pdfReportUrl = `/api/admin/orders/${row.id}/pdf`;
    row.pdf_report_url = pdfReportUrl;
    row.updated_at = nowIso();
    saveDb(db);
    return jsonRes({ pdf_report_url: pdfReportUrl });
  }

  if (method === 'GET' && pathname.startsWith('/api/store/orders/track/')) {
    const orderNumber = decodeURIComponent(pathname.slice('/api/store/orders/track/'.length)).trim();
    const phone = (urlObj.searchParams.get('phone') || '').trim();
    if (!orderNumber || !phone) {
      return jsonRes({ error: 'Order number and phone number are required.' }, 400);
    }
    const qDigits = toAsciiDigitsLocal(phone).replace(/\D/g, '');
    const row = db.orders.find(
      (o) =>
        o.order_number.toUpperCase() === orderNumber.toUpperCase() &&
        (o.phone === phone || (qDigits.length >= 8 && toAsciiDigitsLocal(o.phone).replace(/\D/g, '') === qDigits))
    );
    if (!row) {
      return jsonRes({ error: 'No matching order found. Verify your order number and phone.' }, 404);
    }
    return jsonRes({ ...hydrateOrder(row), internal_notes: '', whatsapp_logs: [] });
  }

  const storeProofResubmitMatch = pathname.match(/^\/api\/store\/orders\/([^/]+)\/payment-proof$/);
  if (method === 'POST' && storeProofResubmitMatch) {
    const orderNumber = decodeURIComponent(storeProofResubmitMatch[1]).trim();
    const b = await readJsonBody(init);
    const phone = String(b.phone || '').trim();
    const paymentProofUrl = b.paymentProofUrl ? String(b.paymentProofUrl).trim() : null;
    const transactionRef = b.transactionRef ? String(b.transactionRef).trim().slice(0, 120) : null;

    if (!orderNumber || !phone) {
      return jsonRes({ error: 'Order number and phone number are required.' }, 400);
    }
    if (!paymentProofUrl && !transactionRef) {
      return jsonRes({ error: 'Please upload a payment receipt or enter a transaction reference.' }, 400);
    }
    if (
      paymentProofUrl &&
      !paymentProofUrl.startsWith('/uploads/proofs/') &&
      !/^data:(?:image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,/i.test(paymentProofUrl)
    ) {
      return jsonRes({ error: 'Invalid payment proof file.' }, 400);
    }

    const qDigits = toAsciiDigitsLocal(phone).replace(/\D/g, '');
    const existing = db.orders.find(
      (o) =>
        o.order_number.toUpperCase() === orderNumber.toUpperCase() &&
        (o.phone === phone || (qDigits.length >= 8 && toAsciiDigitsLocal(o.phone).replace(/\D/g, '') === qDigits))
    );
    if (!existing) {
      return jsonRes({ error: 'No matching order found. Verify your order number and phone.' }, 404);
    }
    if (['cancelled', 'refunded', 'delivered'].includes(existing.order_status)) {
      return jsonRes({ error: 'Payment proof cannot be updated for closed or delivered orders.' }, 400);
    }
    if (!['pending', 'rejected'].includes(existing.payment_status)) {
      return jsonRes({ error: 'A payment proof is already verified or pending review for this order.' }, 400);
    }

    const now = nowIso();
    if (paymentProofUrl) existing.payment_proof_url = paymentProofUrl;
    if (transactionRef) existing.transaction_ref = transactionRef;
    existing.payment_status = 'pending_verification';
    if (['new', 'pending_payment'].includes(existing.order_status)) {
      existing.order_status = 'payment_pending_verification';
    }
    existing.updated_at = now;
    existing.tracking_events = existing.tracking_events || [];
    existing.tracking_events.unshift({
      id: db.nextIds.trackingEvent++,
      order_id: existing.id,
      status: existing.order_status,
      note: transactionRef
        ? `إعادة رفع إيصال التحويل للمراجعة (مرجع: ${transactionRef})`
        : 'إعادة رفع إيصال التحويل للمراجعة',
      actor_name: existing.customer_name,
      created_at: now,
    });

    createNotification(
      db,
      'payment_proof_resubmitted',
      `Payment Proof Resubmitted (${existing.order_number})`,
      `${existing.customer_name} uploaded a replacement payment proof for review.`,
      `/admin/orders?order=${encodeURIComponent(existing.order_number)}`
    );
    logActivity(
      db,
      null,
      existing.customer_name,
      'payment_proof_resubmitted',
      'order',
      existing.order_number,
      `Customer resubmitted payment proof${transactionRef ? ` (Ref: ${transactionRef})` : ''}`
    );
    saveDb(db);
    return jsonRes({ order: { ...hydrateOrder(existing), internal_notes: '', whatsapp_logs: [] } });
  }

  // ==========================================
  // ADMIN AUTHENTICATION & SETUP
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/auth/status') {
    return jsonRes({
      needsSetup: db.users.length === 0,
      envPasscodeConfigured: false,
    });
  }

  if (method === 'POST' && pathname === '/api/admin/auth/setup') {
    if (db.users.length > 0) {
      return jsonRes({ error: 'Admin account already initialized.' }, 403);
    }
    const b = await readJsonBody(init);
    const name = String(b.name || 'Ahmed').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonRes({ error: 'Please provide a valid admin email.' }, 400);
    }
    if (password.length < 6) {
      return jsonRes({ error: 'Password must be at least 6 characters.' }, 400);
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
    return jsonRes(
      {
        token,
        user: { id, email: userRecord.email, name: userRecord.name, role: userRecord.role },
      },
      201
    );
  }

  if (method === 'POST' && pathname === '/api/admin/auth/login') {
    const b = await readJsonBody(init);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    const userRow = db.users.find((u) => u.email.toLowerCase() === email);
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return jsonRes({ error: 'Invalid email or password.' }, 401);
    }
    if (!userRow.is_active) {
      return jsonRes({ error: 'This staff account has been disabled.' }, 403);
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
    return jsonRes({
      token,
      user: { id: userRow.id, email: userRow.email, name: userRow.name, role: userRow.role },
    });
  }

  if (method === 'GET' && pathname === '/api/admin/auth/me') {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    return jsonRes({
      user: {
        id: auth.session.userId,
        email: auth.session.email,
        name: auth.session.name,
        role: auth.session.role,
      },
    });
  }

  // ==========================================
  // ADMIN OVERVIEW & NOTIFICATIONS
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/overview') {
    const auth = requireAdminSession(db, headers, 'overview:read');
    if ('errorResponse' in auth) return auth.errorResponse;

    const totalOrders = db.orders.length;
    let totalSales = 0;
    let paidRevenue = 0;
    let newOrders = 0;
    let processingOrders = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;

    const fourteenDaysAgo = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
    const dayMap = new Map<string, { day: string; orders: number; revenue: number }>();

    for (const raw of db.orders) {
      const fin = computeOrderFinancials(hydrateOrder(raw));
      totalSales = roundMoney(totalSales + fin.grossRevenue);
      paidRevenue = roundMoney(paidRevenue + fin.cashCollected);
      if (['new', 'pending_payment', 'payment_pending_verification'].includes(raw.order_status)) newOrders++;
      else if (['paid', 'processing', 'ready_for_shipping', 'shipped', 'out_for_delivery'].includes(raw.order_status)) processingOrders++;
      else if (raw.order_status === 'delivered') completedOrders++;
      else if (['cancelled', 'refunded'].includes(raw.order_status)) cancelledOrders++;

      const day = raw.created_at.slice(0, 10);
      if (day >= fourteenDaysAgo) {
        const entry = dayMap.get(day) || { day, orders: 0, revenue: 0 };
        entry.orders += 1;
        entry.revenue = roundMoney(entry.revenue + fin.grossRevenue);
        dayMap.set(day, entry);
      }
    }

    const totalProducts = db.products.length;
    const outOfStockProducts = db.products.filter((p) => p.stock_quantity <= 0).length;
    const lowStockProducts = db.products.filter(
      (p) => p.stock_quantity > 0 && p.stock_quantity <= p.low_stock_threshold
    ).length;

    const chartSeries = Array.from(dayMap.values()).sort((a, b) => a.day.localeCompare(b.day));
    const recentOrders = [...db.orders]
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
      .slice(0, 6)
      .map(hydrateOrder);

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

    if (pruneOrphanedNotificationsLocal(db)) {
      saveDb(db);
    }
    const overviewPerms = resolveEffectivePermissions(auth.session.role);
    const notifSummary = buildNotificationsPayload(db.notifications, overviewPerms, 30);

    return jsonRes({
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
        pendingReviews: (db.reviews || []).filter((r) => r.status === 'pending').length,
      },
      chartSeries,
      recentOrders,
      bestSellingProducts,
      lowStockAlerts,
      recentActivities: db.activityLogs.slice(0, 10),
      notifications: notifSummary.notifications,
      unreadNotificationsCount: notifSummary.unreadCount,
    });
  }

  if (method === 'GET' && pathname === '/api/admin/notifications') {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    if (pruneOrphanedNotificationsLocal(db)) {
      saveDb(db);
    }
    const perms = resolveEffectivePermissions(auth.session.role);
    return jsonRes(buildNotificationsPayload(db.notifications, perms, 50));
  }

  if (method === 'POST' && pathname === '/api/admin/notifications/read') {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    pruneOrphanedNotificationsLocal(db);
    const perms = resolveEffectivePermissions(auth.session.role);
    const b = await readJsonBody(init);
    const singleId = b.id !== undefined && b.id !== null ? Number(b.id) : null;
    const desiredRead = b.isRead === false ? 0 : 1;
    const categoryFilter = typeof b.category === 'string' && b.category !== 'all' ? b.category : null;

    if (singleId && Number.isFinite(singleId)) {
      const target = db.notifications.find((n) => n.id === singleId);
      if (target && canViewNotification(target, perms)) {
        target.is_read = desiredRead;
      }
    } else {
      db.notifications.forEach((n) => {
        if (!canViewNotification(n, perms)) return;
        if (categoryFilter && getNotificationCategory(n.type, n.link) !== categoryFilter) return;
        n.is_read = desiredRead;
      });
    }
    saveDb(db);
    return jsonRes({ success: true, ...buildNotificationsPayload(db.notifications, perms, 50) });
  }

  const notifDeleteMatch = pathname.match(/^\/api\/admin\/notifications\/(\d+)$/);
  if (method === 'DELETE' && notifDeleteMatch) {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    const perms = resolveEffectivePermissions(auth.session.role);
    const notifId = Number(notifDeleteMatch[1]);
    const target = db.notifications.find((n) => n.id === notifId);
    if (target && canViewNotification(target, perms)) {
      db.notifications = db.notifications.filter((n) => n.id !== notifId);
    }
    pruneOrphanedNotificationsLocal(db);
    saveDb(db);
    return jsonRes({ success: true, ...buildNotificationsPayload(db.notifications, perms, 50) });
  }

  if (method === 'DELETE' && pathname === '/api/admin/notifications') {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    const perms = resolveEffectivePermissions(auth.session.role);
    const scope = (urlObj.searchParams.get('scope') || 'read').toLowerCase();
    db.notifications = db.notifications.filter((n) => {
      if (!canViewNotification(n, perms)) return true;
      if (scope === 'all') return false;
      return !n.is_read;
    });
    pruneOrphanedNotificationsLocal(db);
    saveDb(db);
    return jsonRes({ success: true, ...buildNotificationsPayload(db.notifications, perms, 50) });
  }

  // ==========================================
  // ADMIN IMAGE UPLOAD
  // ==========================================

  if (method === 'POST' && pathname === '/api/admin/upload') {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    if (!(init?.body instanceof FormData)) {
      return jsonRes({ error: 'No valid image uploaded (JPG, PNG, WEBP up to 5MB).' }, 400);
    }
    const file = init.body.get('file');
    if (!(file instanceof File)) {
      return jsonRes({ error: 'No valid image uploaded (JPG, PNG, WEBP up to 5MB).' }, 400);
    }
    try {
      const url = await fileToCompactDataUrl(file);
      return jsonRes({ url });
    } catch (err) {
      return jsonRes({ error: err instanceof Error ? err.message : 'Upload failed.' }, 400);
    }
  }

  // ==========================================
  // ADMIN PRODUCTS MANAGEMENT
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/products') {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    if (!['super_admin', 'admin', 'product_manager', 'order_manager'].includes(auth.session.role)) {
      return jsonRes({ error: 'Insufficient permissions for reading product catalog.' }, 403);
    }
    const search = urlObj.searchParams.get('search')?.trim().toLowerCase() || '';
    const categoryId = urlObj.searchParams.get('categoryId');
    const status = urlObj.searchParams.get('status');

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
    return jsonRes(list);
  }

  if (method === 'POST' && pathname === '/api/admin/products/bulk') {
    const auth = requireAdminSession(db, headers, 'products:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Boolean) : [];
    const action = String(b.action || '');
    if (ids.length === 0) return jsonRes({ error: 'No products selected.' }, 400);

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
      const deletedProducts = db.products.filter((p) => ids.includes(p.id));
      db.products = db.products.filter((p) => !ids.includes(p.id));
      if (deletedProducts.length > 0) {
        db.notifications = db.notifications.filter(
          (n) => !deletedProducts.some((dp) => notificationMatchesProduct(n, dp.sku, dp.name))
        );
      }
    } else {
      return jsonRes({ error: 'Invalid bulk action.' }, 400);
    }

    logActivity(
      db,
      auth.session.userId,
      auth.session.name,
      `bulk_${action}`,
      'product',
      ids.join(','),
      `${ids.length} products`
    );
    saveDb(db);
    return jsonRes({ success: true });
  }

  if (method === 'POST' && pathname === '/api/admin/products') {
    const auth = requireAdminSession(db, headers, 'products:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const name = String(b.name || '').trim();
    const sku = String(b.sku || '').trim();
    if (!name || !sku) return jsonRes({ error: 'Product name and SKU are required.' }, 400);
    if (db.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      return jsonRes({ error: 'A product with this SKU already exists.' }, 400);
    }
    const baseSlug = slugify(String(b.slug || name));
    const slug = db.products.some((p) => p.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;
    const regularPrice = parseNumericInputLocal(b.regular_price);
    const salePrice =
      b.sale_price !== null && b.sale_price !== '' && b.sale_price !== undefined ? parseNumericInputLocal(b.sale_price) : null;
    if (!Number.isFinite(regularPrice) || regularPrice < 0) {
      return jsonRes({ error: 'Valid regular price is required.' }, 400);
    }

    const imagesInput: string[] = Array.isArray(b.images) ? (b.images as string[]).filter(Boolean) : [];
    const mainImage = String(b.main_image || imagesInput[0] || '');
    const allImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;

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
      name_en: String(b.name_en || '').trim(),
      slug,
      sku,
      category_id: b.category_id ? Number(b.category_id) : null,
      short_description: String(b.short_description || ''),
      short_description_en: String(b.short_description_en || '').trim(),
      full_description: String(b.full_description || ''),
      full_description_en: String(b.full_description_en || '').trim(),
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
      dimensions_en: String(b.dimensions_en || '').trim(),
      materials: String(b.materials || ''),
      materials_en: String(b.materials_en || '').trim(),
      care_info: String(b.care_info || ''),
      care_info_en: String(b.care_info_en || '').trim(),
      tags: Array.isArray(b.tags) ? (b.tags as string[]) : [],
      sales_count: 0,
      views_count: 0,
      created_at: now,
      updated_at: now,
    };
    db.products.unshift(created);
    logActivity(db, auth.session.userId, auth.session.name, 'product_created', 'product', String(productId), `${name} (${sku})`);
    saveDb(db);
    return jsonRes(hydrateProduct(db, created), 201);
  }

  const dupProductMatch = pathname.match(/^\/api\/admin\/products\/(\d+)\/duplicate$/);
  if (method === 'POST' && dupProductMatch) {
    const auth = requireAdminSession(db, headers, 'products:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(dupProductMatch[1]);
    const existing = db.products.find((p) => p.id === id);
    if (!existing) return jsonRes({ error: 'Product not found.' }, 404);

    const newId = db.nextIds.product++;
    const now = nowIso();
    const copy: Product = {
      ...existing,
      id: newId,
      name: `${existing.name} (Copy)`,
      name_en: existing.name_en ? `${existing.name_en} (Copy)` : '',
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
    logActivity(db, auth.session.userId, auth.session.name, 'product_duplicated', 'product', String(newId), `Duplicated from #${id}`);
    saveDb(db);
    return jsonRes(hydrateProduct(db, copy), 201);
  }

  const productIdMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
  if (productIdMatch) {
    const auth = requireAdminSession(db, headers, 'products:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(productIdMatch[1]);

    if (method === 'PUT') {
      const existing = db.products.find((p) => p.id === id);
      if (!existing) return jsonRes({ error: 'Product not found.' }, 404);
      const b = await readJsonBody(init);
      const name = String(b.name ?? existing.name).trim();
      const sku = String(b.sku ?? existing.sku).trim();
      const rawSlugInput = typeof b.slug === 'string' ? b.slug.trim() : '';
      const slug = slugify(rawSlugInput || existing.slug || name);
      if (db.products.some((p) => p.id !== id && p.sku.toLowerCase() === sku.toLowerCase())) {
        return jsonRes({ error: 'A product with this SKU already exists.' }, 400);
      }
      if (db.products.some((p) => p.id !== id && p.slug === slug)) {
        return jsonRes({ error: 'A product with this slug already exists.' }, 400);
      }

      const regularPrice = parseNumericInputLocal(b.regular_price ?? existing.regular_price);
      const salePrice =
        b.sale_price !== undefined
          ? b.sale_price !== null && b.sale_price !== ''
            ? parseNumericInputLocal(b.sale_price)
            : null
          : existing.sale_price;
      const stockQty = Math.max(0, Math.floor(parseNumericInputLocal(b.stock_quantity ?? existing.stock_quantity) || 0));
      const prevStock = existing.stock_quantity;
      const mainImage = String(b.main_image ?? existing.main_image);
      const imagesInput: string[] | null = Array.isArray(b.images) ? (b.images as string[]).filter(Boolean) : null;
      const now = nowIso();

      existing.name = name;
      if (b.name_en !== undefined) existing.name_en = String(b.name_en).trim();
      existing.slug = slug;
      existing.sku = sku;
      existing.category_id =
        b.category_id !== undefined ? (b.category_id ? Number(b.category_id) : null) : existing.category_id;
      existing.short_description = String(b.short_description ?? existing.short_description);
      if (b.short_description_en !== undefined) existing.short_description_en = String(b.short_description_en).trim();
      existing.full_description = String(b.full_description ?? existing.full_description);
      if (b.full_description_en !== undefined) existing.full_description_en = String(b.full_description_en).trim();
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
      if (b.dimensions_en !== undefined) existing.dimensions_en = String(b.dimensions_en).trim();
      existing.materials = String(b.materials ?? existing.materials);
      if (b.materials_en !== undefined) existing.materials_en = String(b.materials_en).trim();
      existing.care_info = String(b.care_info ?? existing.care_info);
      if (b.care_info_en !== undefined) existing.care_info_en = String(b.care_info_en).trim();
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
          actor_id: auth.session.userId,
          created_at: now,
        });
      }

      logActivity(db, auth.session.userId, auth.session.name, 'product_updated', 'product', String(id), `${name} (${sku})`);
      saveDb(db);
      return jsonRes(hydrateProduct(db, existing));
    }

    if (method === 'DELETE') {
      const existing = db.products.find((p) => p.id === id);
      if (!existing) return jsonRes({ error: 'Product not found.' }, 404);
      db.products = db.products.filter((p) => p.id !== id);
      db.notifications = db.notifications.filter((n) => !notificationMatchesProduct(n, existing.sku, existing.name));
      logActivity(
        db,
        auth.session.userId,
        auth.session.name,
        'product_deleted',
        'product',
        String(id),
        `${existing.name} (${existing.sku})`
      );
      saveDb(db);
      return jsonRes({ success: true });
    }
  }

  // ==========================================
  // ADMIN CATEGORIES MANAGEMENT
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/categories') {
    const auth = requireAdminSession(db, headers);
    if ('errorResponse' in auth) return auth.errorResponse;
    const rows = [...db.categories]
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
      .map((c) => ({
        ...c,
        product_count: db.products.filter((p) => p.category_id === c.id).length,
      }));
    return jsonRes(rows);
  }

  if (method === 'POST' && pathname === '/api/admin/categories') {
    const auth = requireAdminSession(db, headers, 'categories:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const name = String(b.name || '').trim();
    if (!name) return jsonRes({ error: 'Category name is required.' }, 400);
    const baseSlug = slugify(String(b.slug || name));
    const slug = db.categories.some((c) => c.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;
    const isVisible = b.is_visible === false || b.is_visible === 0 || b.is_visible === '0' ? 0 : 1;
    const created: Category = {
      id: db.nextIds.category++,
      name,
      name_en: String(b.name_en || '').trim(),
      slug,
      description: String(b.description || ''),
      description_en: String(b.description_en || '').trim(),
      image_url: String(b.image_url || ''),
      sort_order: Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : 0,
      is_visible: isVisible,
      created_at: nowIso(),
    };
    db.categories.push(created);
    logActivity(db, auth.session.userId, auth.session.name, 'category_created', 'category', String(created.id), name);
    saveDb(db);
    return jsonRes(created, 201);
  }

  const categoryIdMatch = pathname.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (categoryIdMatch) {
    const auth = requireAdminSession(db, headers, 'categories:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(categoryIdMatch[1]);
    const existing = db.categories.find((c) => c.id === id);

    if (method === 'PUT') {
      if (!existing) return jsonRes({ error: 'Category not found.' }, 404);
      const b = await readJsonBody(init);
      const name = String(b.name ?? existing.name).trim();
      if (!name) return jsonRes({ error: 'Category name is required.' }, 400);
      const rawSlugInput = typeof b.slug === 'string' ? b.slug.trim() : '';
      const slug = slugify(rawSlugInput || existing.slug || name);
      if (db.categories.some((c) => c.slug === slug && c.id !== id)) {
        return jsonRes({ error: 'Another category already uses this URL slug.' }, 400);
      }
      const isVisible =
        b.is_visible !== undefined
          ? b.is_visible === false || b.is_visible === 0 || b.is_visible === '0'
            ? 0
            : 1
          : existing.is_visible;

      existing.name = name;
      if (b.name_en !== undefined) existing.name_en = String(b.name_en).trim();
      existing.slug = slug;
      existing.description = String(b.description ?? existing.description);
      if (b.description_en !== undefined) existing.description_en = String(b.description_en).trim();
      existing.image_url = String(b.image_url ?? existing.image_url);
      existing.sort_order = Number.isFinite(Number(b.sort_order ?? existing.sort_order))
        ? Number(b.sort_order ?? existing.sort_order)
        : existing.sort_order;
      existing.is_visible = isVisible;
      logActivity(db, auth.session.userId, auth.session.name, 'category_updated', 'category', String(id), name);
      saveDb(db);
      return jsonRes(existing);
    }

    if (method === 'DELETE') {
      if (!existing) return jsonRes({ error: 'Category not found.' }, 404);
      db.categories = db.categories.filter((c) => c.id !== id);
      db.products.forEach((p) => {
        if (p.category_id === id) p.category_id = null;
      });
      logActivity(db, auth.session.userId, auth.session.name, 'category_deleted', 'category', String(id), existing.name);
      saveDb(db);
      return jsonRes({ success: true });
    }
  }

  // ==========================================
  // ADMIN ORDERS MANAGEMENT
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/orders') {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const q = urlObj.searchParams;
    const search = q.get('search')?.trim().toLowerCase() || '';
    const status = q.get('status');
    const paymentMethod = q.get('paymentMethod');
    const voiceStatus = q.get('voiceStatus');
    const dateFrom = q.get('dateFrom');
    const dateTo = q.get('dateTo');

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
    if (voiceStatus && voiceStatus !== 'all') {
      list = list.filter((o) => (o.voice_status || 'awaiting_audio') === voiceStatus);
    }
    if (dateFrom) list = list.filter((o) => o.created_at.slice(0, 10) >= dateFrom);
    if (dateTo) list = list.filter((o) => o.created_at.slice(0, 10) <= dateTo);

    list.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
    return jsonRes(list.map(hydrateOrder));
  }

  const orderPdfGetMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/pdf$/);
  if (method === 'GET' && orderPdfGetMatch) {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(orderPdfGetMatch[1]);
    const row = db.orders.find((o) => o.id === id);
    if (!row) return jsonRes({ error: 'Order not found.' }, 404);
    const blob = await loadPdfBlob(row.order_number);
    if (!blob) return jsonRes({ error: 'Stored PDF report not found for this order.' }, 404);
    return new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="2b-SAYS-Order-${row.order_number}.pdf"`,
      },
    });
  }

  if (method === 'POST' && pathname === '/api/admin/orders') {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const customerName = String(b.customer_name || '').trim();
    const phone = String(b.phone || '').trim();
    const whatsapp = String(b.whatsapp || phone).trim();
    const governorate = String(b.governorate || 'Cairo').trim();
    const city = String(b.city || '').trim();
    const address = String(b.address || '').trim();
    const notes = String(b.notes || '').trim();
    const rawItems = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];

    if (!customerName || !phone || !address) {
      return jsonRes({ error: 'Customer name, phone, and address are required.' }, 400);
    }
    if (rawItems.length === 0) {
      return jsonRes({ error: 'At least one order item is required.' }, 400);
    }

    const now = nowIso();
    const orderNumber = `2BS-${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-6)}`;
    const orderId = db.nextIds.order++;

    let subtotal = 0;
    const orderItems: OrderItem[] = [];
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
          actor_id: auth.session.userId,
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
    const paymentStatus = (String(b.payment_status || 'pending').trim() || 'pending') as PaymentStatus;
    const rawOrderStatus = String(b.order_status || 'new') as OrderStatus;
    const orderStatus: OrderStatus = ALLOWED_ORDER_STATUSES.includes(rawOrderStatus) ? rawOrderStatus : 'new';
    const categoryById = new Map(db.categories.map((c) => [c.id, c]));
    const enrichedCatalog = db.products.map((p) => {
      const cat = p.category_id ? categoryById.get(p.category_id) : undefined;
      return { ...p, category_slug: cat?.slug || null, category_name: cat?.name || null };
    });
    const defaultVoiceStatus: VoiceStatus = getDefaultVoiceStatusForItems(orderItems, enrichedCatalog);
    const voiceStatus = String(b.voice_status || defaultVoiceStatus) as VoiceStatus;
    const voiceNote = String(b.voice_note || '').trim();
    const orderSource = String(b.order_source || 'whatsapp') as OrderSource;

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
      cod_settled: amountDueNow >= totalAmount && paymentStatus === 'paid',
      cod_settled_at: amountDueNow >= totalAmount && paymentStatus === 'paid' ? now : null,
      refunded_amount: 0,
      refund_status: 'none',
      refund_reason: '',
      refunded_at: null,
      order_source: orderSource,
      pdf_report_url: '',
      stock_deducted: 1,
      items: orderItems,
      tracking_events: [
        {
          id: db.nextIds.trackingEvent++,
          order_id: orderId,
          status: orderStatus,
          note: `Manual order (${orderSource})`,
          actor_name: auth.session.name,
          created_at: now,
        },
      ],
      created_at: now,
      updated_at: now,
    };

    db.orders.unshift(created);
    recalculateCustomerStats(db, customer.id);
    logActivity(db, auth.session.userId, auth.session.name, 'order_created_manual', 'order', orderNumber, `Manual order (${orderSource}) - ${totalAmount} EGP`);
    saveDb(db);
    return jsonRes(hydrateOrder(created), 201);
  }

  const orderWaLogMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/whatsapp-log$/);
  if (method === 'POST' && orderWaLogMatch) {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(orderWaLogMatch[1]);
    const existing = db.orders.find((o) => o.id === id);
    if (!existing) return jsonRes({ error: 'Order not found.' }, 404);

    const b = await readJsonBody(init);
    const stage = String(b.stage || '').trim() as WhatsAppMessageStage;
    if (!ALLOWED_WHATSAPP_STAGES.includes(stage)) {
      return jsonRes({ error: 'Invalid WhatsApp notification stage.' }, 400);
    }

    const includedTrackingLink = Boolean(b.included_tracking_link);
    const messageHash = String(b.message_hash || '').trim().slice(0, 64);
    const messagePreview = String(b.message_preview || '').trim().slice(0, 1200);
    const currentTrackingCode = String(existing.tracking_code || '').trim();

    if (includedTrackingLink) {
      if (
        existing.order_status !== 'shipped' &&
        existing.order_status !== 'out_for_delivery' &&
        existing.order_status !== 'delivered'
      ) {
        return jsonRes(
          { error: 'Tracking links cannot be sent before the order status is saved as Handed Over to Carrier.' },
          400
        );
      }
    }

    const existingLogs: WhatsAppMessageLog[] = Array.isArray(existing.whatsapp_logs) ? existing.whatsapp_logs : [];
    const isUtilityStage =
      stage === 'voice_request' || stage === 'address_confirmation' || stage === 'payment_rejected';

    if (stage === 'payment_rejected' && existing.payment_status !== 'rejected') {
      return jsonRes(
        { error: 'Payment rejection notification can only be sent when payment status is Rejected.' },
        400
      );
    }

    if (!isUtilityStage) {
      const actualStage = getLifecycleStageForOrderStatus(existing.order_status);
      if (stage !== actualStage) {
        return jsonRes(
          { error: `Cannot send "${stage}" message while saved order status is "${existing.order_status}" (expected "${actualStage}").` },
          400
        );
      }

      const stageRank = LIFECYCLE_STAGE_RANK[stage as LifecycleStageKey];
      const highestSentRank = existingLogs.reduce((max, log) => {
        const r = LIFECYCLE_STAGE_RANK[log.stage as LifecycleStageKey];
        return typeof r === 'number' && r > max ? r : max;
      }, -1);

      if (stage !== 'cancelled' && highestSentRank > stageRank) {
        return jsonRes(
          { error: 'A later stage notification has already been sent to this customer. Earlier stage messages cannot be re-sent.' },
          409
        );
      }

      const priorSameStage = existingLogs.filter((l) => l.stage === stage);
      if (priorSameStage.length > 0) {
        const canSendLinkFollowUp =
          (stage === 'shipped' || stage === 'out_for_delivery') &&
          includedTrackingLink &&
          !priorSameStage.some((l) => l.included_tracking_link);
        const canSendShipmentCodeFollowUp =
          (stage === 'shipped' || stage === 'out_for_delivery') &&
          currentTrackingCode.length >= 2 &&
          !priorSameStage.some((l) => String(l.tracking_code_at_send || '').trim().length >= 2);

        if (!canSendLinkFollowUp && !canSendShipmentCodeFollowUp) {
          return jsonRes(
            { error: `A WhatsApp notification for stage "${stage}" has already been sent for order ${existing.order_number}.` },
            409
          );
        }
      }
    }

    if (messageHash && existingLogs.some((l) => l.message_hash === messageHash && l.stage === stage)) {
      return jsonRes({ error: 'This exact WhatsApp notification has already been sent for this order.' }, 409);
    }

    const now = nowIso();
    const nextLogId = existingLogs.reduce((max, l) => (l.id > max ? l.id : max), 0) + 1;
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
      actor_name: auth.session.name,
      sent_at: now,
    };

    existing.whatsapp_logs = [entry, ...existingLogs];
    logActivity(
      db,
      auth.session.userId,
      auth.session.name,
      'whatsapp_message_sent',
      'order',
      existing.order_number,
      `WhatsApp stage "${stage}" sent to ${existing.customer_name}${includedTrackingLink ? ` (with tracking ${currentTrackingCode})` : ''}`
    );
    saveDb(db);
    return jsonRes(hydrateOrder(existing), 201);
  }

  const orderIdMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)$/);
  if (orderIdMatch) {
    const id = Number(orderIdMatch[1]);

    if (method === 'PUT') {
      const auth = requireAdminSession(db, headers, 'orders:manage');
      if ('errorResponse' in auth) return auth.errorResponse;
      const existing = db.orders.find((o) => o.id === id);
      if (!existing) return jsonRes({ error: 'Order not found.' }, 404);

      const b = await readJsonBody(init);
      if (b.expected_updated_at !== undefined && b.expected_updated_at !== null && String(b.expected_updated_at).trim()) {
        if (String(b.expected_updated_at).trim() !== String(existing.updated_at || '').trim()) {
          return jsonRes(
            {
              error: 'This order was updated by another session. Reload the latest order state before saving changes.',
              code: 'CONFLICT_STALE_ORDER',
              currentUpdatedAt: existing.updated_at,
            },
            409
          );
        }
      }

      const rawStatus = String(b.order_status ?? existing.order_status) as OrderStatus;
      if (!ALLOWED_ORDER_STATUSES.includes(rawStatus)) {
        return jsonRes({ error: 'Invalid order status.' }, 400);
      }

      const now = nowIso();

      const paymentAction = b.paymentAction as 'approve' | 'reject' | undefined;
      if (paymentAction === 'approve' || paymentAction === 'reject') {
        if (['cancelled', 'refunded'].includes(existing.order_status)) {
          return jsonRes({ error: 'Cannot approve or reject payment on a cancelled or refunded order.' }, 400);
        }
        if (paymentAction === 'approve' && existing.payment_status === 'paid') {
          return jsonRes({ error: 'Payment for this order is already approved.' }, 409);
        }
        if (paymentAction === 'reject' && existing.payment_status === 'rejected') {
          return jsonRes({ error: 'Payment for this order is already rejected.' }, 409);
        }
      }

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
      if (b.voice_status !== undefined) {
        existing.voice_status = String(b.voice_status) as VoiceStatus;
      }
      if (b.voice_note !== undefined) {
        existing.voice_note = String(b.voice_note).trim();
      }
      if (b.order_source !== undefined) {
        existing.order_source = String(b.order_source) as OrderSource;
      }
      if (b.transaction_ref !== undefined) {
        existing.transaction_ref = String(b.transaction_ref).trim() || null;
      }

      if (Array.isArray(b.items)) {
        const incomingItems = b.items as Array<Record<string, unknown>>;
        if (incomingItems.length === 0) {
          return jsonRes({ error: 'Order must have at least one item.' }, 400);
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
        const rebuiltItems: OrderItem[] = [];
        for (const rawItem of incomingItems) {
          const qty = Math.max(1, Math.floor(Number(rawItem.quantity) || 1));
          const prodId = rawItem.product_id ? Number(rawItem.product_id) : null;
          const prod = prodId ? db.products.find((p) => p.id === prodId) : undefined;
          const rawUnit = Number(rawItem.unit_price);
          if (!Number.isFinite(rawUnit) || rawUnit < 0 || rawUnit > MAX_MONEY_AMOUNT) {
            return jsonRes({ error: 'Item unit price must be a valid non-negative number.' }, 400);
          }
          const unitPrice = roundMoney(rawUnit);
          const lineTotal = roundMoney(unitPrice * qty);
          newSubtotal = roundMoney(newSubtotal + lineTotal);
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
                actor_id: auth.session.userId,
                created_at: now,
              });
            }
          }
        }
        existing.items = rebuiltItems;
        existing.subtotal = newSubtotal;
      }

      if (b.shipping_cost !== undefined) {
        const sc = Number(b.shipping_cost);
        if (!Number.isFinite(sc) || sc < 0 || sc > MAX_MONEY_AMOUNT) {
          return jsonRes({ error: 'Shipping cost must be a valid non-negative number.' }, 400);
        }
        existing.shipping_cost = roundMoney(sc);
      }
      if (b.discount_amount !== undefined) {
        const da = Number(b.discount_amount);
        if (!Number.isFinite(da) || da < 0 || da > MAX_MONEY_AMOUNT) {
          return jsonRes({ error: 'Discount amount must be a valid non-negative number.' }, 400);
        }
        existing.discount_amount = roundMoney(Math.min(existing.subtotal, da));
      }
      existing.total_amount = roundMoney(Math.max(0, existing.subtotal - existing.discount_amount + existing.shipping_cost));

      let finalOrderStatus = rawStatus;
      let finalPaymentStatus = String(b.payment_status ?? existing.payment_status) as PaymentStatus;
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
          ? Math.max(0, Math.min(existing.total_amount, roundMoney(Number(b.amount_due_now))))
          : b.payment_plan === 'full_100'
          ? existing.total_amount
          : b.payment_plan === 'deposit_50'
          ? Math.round(existing.total_amount * 0.5)
          : existing.amount_due_now !== undefined
          ? Math.min(existing.total_amount, existing.amount_due_now)
          : undefined;

      const internalNotes = String(b.internal_notes ?? existing.internal_notes ?? '');
      const shippingCarrier = String(b.shipping_carrier ?? existing.shipping_carrier ?? '').trim();
      const trackingCode = String(b.tracking_code ?? existing.tracking_code ?? '').trim();
      const trackingNote = String(b.tracking_note ?? existing.tracking_note ?? '').trim();

      if (paymentAction === 'approve') {
        finalPaymentStatus = 'paid';
        if (['new', 'pending_payment', 'payment_pending_verification'].includes(finalOrderStatus)) {
          finalOrderStatus = 'paid';
        }
      } else if (paymentAction === 'reject') {
        finalPaymentStatus = 'rejected';
        finalOrderStatus = 'pending_payment';
      }

      if (
        existing.order_status === 'delivered' &&
        finalOrderStatus !== 'delivered' &&
        finalOrderStatus !== 'refunded' &&
        !(b.allowDeliveredOverride === true && auth.session.role === 'super_admin')
      ) {
        return jsonRes(
          { error: 'Delivered orders are locked and can only transition to Refunded (or be overridden by Super Admin).' },
          400
        );
      }

      if (b.cod_settled !== undefined) {
        const wantSettled = Boolean(b.cod_settled);
        if (wantSettled && ['cancelled', 'refunded'].includes(finalOrderStatus)) {
          return jsonRes({ error: 'Cannot settle COD on a cancelled or refunded order.' }, 400);
        }
        existing.cod_settled = wantSettled;
        existing.cod_settled_at = wantSettled ? now : null;
      }

      // Refund lifecycle & partial/full refund guards
      let refundChanged = false;
      const hasRefundPayload =
        b.refund_amount !== undefined ||
        b.refunded_amount !== undefined ||
        b.refund_status !== undefined ||
        b.refund_reason !== undefined;
      if (hasRefundPayload || (finalOrderStatus === 'refunded' && existing.order_status !== 'refunded')) {
        const effectiveDueNow =
          finalAmountDueNow !== undefined
            ? finalAmountDueNow
            : finalPaymentPlan === 'full_100'
            ? existing.total_amount
            : Math.round(existing.total_amount * 0.5);
        const remainingCod = Math.max(0, existing.total_amount - effectiveDueNow);
        const confirmedPaid = roundMoney(
          (finalPaymentStatus === 'paid' || existing.payment_status === 'paid' ? effectiveDueNow : 0) +
            (remainingCod > 0 && existing.cod_settled ? remainingCod : 0)
        );
        const rawRefundAmount =
          b.refund_amount !== undefined
            ? Number(b.refund_amount)
            : b.refunded_amount !== undefined
            ? Number(b.refunded_amount)
            : finalOrderStatus === 'refunded'
            ? confirmedPaid
            : Number(existing.refunded_amount || 0);
        const nextRefundStatus = (
          b.refund_status !== undefined
            ? String(b.refund_status)
            : finalOrderStatus === 'refunded'
            ? 'executed'
            : existing.refund_status || 'none'
        ) as RefundStatus;

        if (!['none', 'requested', 'approved', 'executed'].includes(nextRefundStatus)) {
          return jsonRes({ error: 'Invalid refund status.' }, 400);
        }
        if (nextRefundStatus !== 'none') {
          if (!Number.isFinite(rawRefundAmount) || rawRefundAmount <= 0) {
            return jsonRes({ error: 'Refund amount must be greater than 0.' }, 400);
          }
          if (confirmedPaid <= 0) {
            return jsonRes({ error: 'Cannot issue a refund for an order with no confirmed paid amount.' }, 400);
          }
          if (roundMoney(rawRefundAmount) > confirmedPaid) {
            return jsonRes(
              { error: `Refund amount (${roundMoney(rawRefundAmount)} EGP) cannot exceed confirmed paid amount (${confirmedPaid} EGP).` },
              400
            );
          }
          if (existing.refund_status === 'executed' && nextRefundStatus !== 'executed') {
            return jsonRes({ error: 'Cannot revert an already-executed refund back to an unexecuted state.' }, 409);
          }
          if (
            nextRefundStatus === 'executed' &&
            existing.refund_status === 'executed' &&
            roundMoney(rawRefundAmount) <= roundMoney(Number(existing.refunded_amount || 0))
          ) {
            return jsonRes({ error: 'This refund has already been executed.' }, 409);
          }
          existing.refunded_amount = roundMoney(rawRefundAmount);
          existing.refund_status = nextRefundStatus;
          if (b.refund_reason !== undefined) existing.refund_reason = String(b.refund_reason || '').trim().slice(0, 500);
          if (nextRefundStatus === 'executed') {
            existing.refunded_at = now;
            if (existing.refunded_amount >= confirmedPaid && (remainingCod === 0 || existing.cod_settled)) {
              finalOrderStatus = 'refunded';
              finalPaymentStatus = 'refunded';
            }
          }
          refundChanged = true;
        }
      }

      if (finalOrderStatus === 'refunded' && finalPaymentStatus === 'paid') {
        finalPaymentStatus = 'refunded';
      }

      const isCancelling = ['cancelled', 'refunded'].includes(finalOrderStatus);
      if (isCancelling) {
        existing.cod_settled = false;
        existing.cod_settled_at = null;
      }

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
                actor_id: auth.session.userId,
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
                actor_id: auth.session.userId,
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

      if (statusChanged || noteChanged || carrierChanged || paymentAction || refundChanged) {
        const autoParts: string[] = [];
        if (paymentAction === 'approve') autoParts.push('تم اعتماد إيصال الدفع');
        if (paymentAction === 'reject') autoParts.push('تم رفض إيصال الدفع — يرجى إعادة رفع إيصال واضح');
        if (refundChanged) autoParts.push(`Refund ${existing.refund_status}: ${existing.refunded_amount} EGP`);
        if (shippingCarrier) autoParts.push(shippingCarrier);
        if (trackingCode) autoParts.push(`#${trackingCode}`);
        const eventNote = trackingNote || autoParts.join(' / ');
        existing.tracking_events = existing.tracking_events || [];
        existing.tracking_events.unshift({
          id: db.nextIds.trackingEvent++,
          order_id: existing.id,
          status: finalOrderStatus,
          note: eventNote,
          actor_name: auth.session.name,
          created_at: now,
        });
      }

      logActivity(
        db,
        auth.session.userId,
        auth.session.name,
        paymentAction ? `payment_${paymentAction}` : refundChanged ? 'order_refund_updated' : 'order_updated',
        'order',
        existing.order_number,
        `Status: ${finalOrderStatus}, Payment: ${finalPaymentStatus}${refundChanged ? `, Refund: ${existing.refunded_amount} EGP (${existing.refund_status})` : ''}${trackingCode ? `, Tracking: ${trackingCode}` : ''}`
      );
      saveDb(db);
      return jsonRes(hydrateOrder(existing));
    }

    if (method === 'DELETE') {
      const auth = requireAdminSession(db, headers);
      if ('errorResponse' in auth) return auth.errorResponse;
      if (auth.session.role !== 'super_admin') {
        return jsonRes(
          { error: 'Only the store owner (Super Admin) can delete incomplete or test orders.' },
          403
        );
      }
      const existing = db.orders.find((o) => o.id === id);
      if (!existing) return jsonRes({ error: 'Order not found.' }, 404);
      const b = await readJsonBody(init);
      const confirmTestOrder = b.confirmTestOrder === true || urlObj.searchParams.get('test') === '1';
      const isIncomplete =
        ['new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded'].includes(
          existing.order_status
        ) || ['pending', 'pending_verification', 'rejected', 'refunded'].includes(existing.payment_status);

      if (!isIncomplete && !confirmTestOrder) {
        return jsonRes(
          { error: 'This order appears completed. Confirm it is a test order to delete it.' },
          400
        );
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
                actor_id: auth.session.userId,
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
      db.notifications = db.notifications.filter((n) => !notificationMatchesOrder(n, orderNumber, id));
      recalculateCustomerStats(db, customerId);
      logActivity(
        db,
        auth.session.userId,
        auth.session.name,
        'order_deleted',
        'order',
        orderNumber,
        isIncomplete ? `Deleted incomplete order (${existing.order_status})` : 'Deleted test order by Super Admin'
      );
      saveDb(db);
      await deletePdfBlob(orderNumber);
      return jsonRes({ success: true, deletedOrderNumber: orderNumber });
    }
  }

  // ==========================================
  // ADMIN CUSTOMERS
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/customers') {
    const auth = requireAdminSession(db, headers, 'customers:read');
    if ('errorResponse' in auth) return auth.errorResponse;
    const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();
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
    return jsonRes(list);
  }

  const customerIdMatch = pathname.match(/^\/api\/admin\/customers\/(\d+)$/);
  if (customerIdMatch) {
    const id = Number(customerIdMatch[1]);
    if (method === 'GET') {
      const auth = requireAdminSession(db, headers, 'customers:read');
      if ('errorResponse' in auth) return auth.errorResponse;
      const customer = db.customers.find((c) => c.id === id);
      if (!customer) return jsonRes({ error: 'Customer not found.' }, 404);
      const orders = db.orders
        .filter((o) => o.customer_id === id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(hydrateOrder);
      return jsonRes({ ...customer, orders });
    }
    if (method === 'PUT') {
      const auth = requireAdminSession(db, headers, 'orders:manage');
      if ('errorResponse' in auth) return auth.errorResponse;
      const customer = db.customers.find((c) => c.id === id);
      if (!customer) return jsonRes({ error: 'Customer not found.' }, 404);
      const b = await readJsonBody(init);
      if (b.segment !== undefined && ['normal', 'vip', 'blacklist'].includes(String(b.segment))) {
        customer.segment = String(b.segment) as CustomerSegment;
      }
      if (b.customer_note !== undefined) {
        customer.customer_note = String(b.customer_note).trim();
      }
      recalculateCustomerStats(db, customer.id);
      logActivity(db, auth.session.userId, auth.session.name, 'customer_updated', 'customer', customer.phone, `Segment: ${customer.segment || 'normal'}`);
      saveDb(db);
      const orders = db.orders
        .filter((o) => o.customer_id === id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(hydrateOrder);
      return jsonRes({ ...customer, orders });
    }
  }

  // ==========================================
  // ADMIN FINANCE, COD TREASURY & EXPENSES
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/expenses') {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    db.expenses = db.expenses || [];
    const sorted = [...db.expenses]
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date) || b.id - a.id)
      .map(({ idempotency_key: _k, ...pub }) => pub);
    return jsonRes(sorted);
  }

  if (method === 'POST' && pathname === '/api/admin/expenses') {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const title = String(b.title || '').trim().slice(0, 180);
    const rawAmount = Number(b.amount);
    if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
      return jsonRes({ error: 'Expense title and a valid positive amount are required.' }, 400);
    }
    const amount = roundMoney(rawAmount);
    const allowedCats: ExpenseCategory[] = ['ads', 'materials', 'packaging', 'shipping', 'salaries', 'operations', 'software', 'admin', 'maintenance', 'other'];
    const category = allowedCats.includes(String(b.category) as ExpenseCategory)
      ? (String(b.category) as ExpenseCategory)
      : 'other';
    const now = nowIso();
    const expenseDate = String(b.expense_date || now.slice(0, 10)).trim().slice(0, 10);
    if (!isValidCalendarDate(expenseDate)) {
      return jsonRes({ error: 'Please provide a valid expense date (YYYY-MM-DD).' }, 400);
    }
    const idempotencyKey =
      String(headers.get('X-Idempotency-Key') || b.idempotencyKey || '').trim().slice(0, 128) || null;
    db.expenses = db.expenses || [];
    if (idempotencyKey) {
      const dup = db.expenses.find((e) => e.idempotency_key === idempotencyKey);
      if (dup) {
        const { idempotency_key: _k, ...pub } = dup;
        return jsonRes({ ...pub, duplicate: true }, 200);
      }
    }
    db.nextIds.expense = db.nextIds.expense || 1;
    const created: StoredExpense = {
      id: db.nextIds.expense++,
      title,
      category,
      amount,
      expense_date: expenseDate,
      notes: String(b.notes || '').trim().slice(0, 1000),
      idempotency_key: idempotencyKey,
      created_at: now,
    };
    db.expenses.unshift(created);
    logActivity(db, auth.session.userId, auth.session.name, 'expense_created', 'expense', String(created.id), `${title} (${amount} EGP)`);
    saveDb(db);
    const { idempotency_key: _k, ...pubCreated } = created;
    return jsonRes(pubCreated, 201);
  }

  const expenseIdMatch = pathname.match(/^\/api\/admin\/expenses\/(\d+)$/);
  if (method === 'PUT' && expenseIdMatch) {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(expenseIdMatch[1]);
    db.expenses = db.expenses || [];
    const existing = db.expenses.find((e) => e.id === id);
    if (!existing) return jsonRes({ error: 'Expense not found.' }, 404);
    const b = await readJsonBody(init);
    const title = b.title !== undefined ? String(b.title).trim().slice(0, 180) : existing.title;
    const rawAmount = b.amount !== undefined ? Number(b.amount) : existing.amount;
    if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
      return jsonRes({ error: 'Expense title and a valid positive amount are required.' }, 400);
    }
    const amount = roundMoney(rawAmount);
    if (b.expense_date !== undefined && String(b.expense_date).trim()) {
      const nextDate = String(b.expense_date).trim().slice(0, 10);
      if (!isValidCalendarDate(nextDate)) {
        return jsonRes({ error: 'Please provide a valid expense date (YYYY-MM-DD).' }, 400);
      }
      existing.expense_date = nextDate;
    }
    const allowedCats: ExpenseCategory[] = ['ads', 'materials', 'packaging', 'shipping', 'salaries', 'operations', 'software', 'admin', 'maintenance', 'other'];
    if (b.category !== undefined && allowedCats.includes(String(b.category) as ExpenseCategory)) {
      existing.category = String(b.category) as ExpenseCategory;
    }
    existing.title = title;
    existing.amount = amount;
    if (b.notes !== undefined) {
      existing.notes = String(b.notes).trim().slice(0, 1000);
    }
    logActivity(db, auth.session.userId, auth.session.name, 'expense_updated', 'expense', String(id), `${existing.title} (${existing.amount} EGP)`);
    saveDb(db);
    const { idempotency_key: _k, ...pubUpdated } = existing;
    return jsonRes(pubUpdated);
  }

  if (method === 'DELETE' && expenseIdMatch) {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(expenseIdMatch[1]);
    db.expenses = db.expenses || [];
    const idx = db.expenses.findIndex((e) => e.id === id);
    if (idx === -1) return jsonRes({ error: 'Expense not found.' }, 404);
    const [removed] = db.expenses.splice(idx, 1);
    logActivity(db, auth.session.userId, auth.session.name, 'expense_deleted', 'expense', String(id), removed.title);
    saveDb(db);
    return jsonRes({ success: true });
  }

  if (method === 'GET' && pathname === '/api/admin/finance/summary') {
    const auth = requireAdminSession(db, headers, 'orders:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    db.expenses = db.expenses || [];
    const productCostMap = new Map<number, number>();
    for (const p of db.products) {
      productCostMap.set(p.id, Number(p.cost_price || 0));
    }

    let activeOrdersCount = 0;
    let unpaidOrdersCount = 0;
    let grossSales = 0;
    let cashInHand = 0;
    let pendingPaymentsTotal = 0;
    let pendingCodWithCouriers = 0;
    let settledCodTotal = 0;
    let totalRefunded = 0;
    let totalCogs = 0;

    for (const raw of db.orders) {
      const o = hydrateOrder(raw);
      const fin = computeOrderFinancials(o);
      totalRefunded = roundMoney(totalRefunded + fin.refunded);
      if (['cancelled', 'refunded'].includes(o.order_status)) continue;

      activeOrdersCount += 1;
      if (o.payment_status !== 'paid') unpaidOrdersCount += 1;
      grossSales = roundMoney(grossSales + fin.grossRevenue);
      cashInHand = roundMoney(cashInHand + fin.cashCollected);
      pendingPaymentsTotal = roundMoney(pendingPaymentsTotal + fin.pendingPrepayment);
      pendingCodWithCouriers = roundMoney(pendingCodWithCouriers + fin.pendingCod);
      settledCodTotal = roundMoney(settledCodTotal + fin.settledCod);

      for (const item of o.items || []) {
        const unitCost = item.product_id ? (productCostMap.get(item.product_id) ?? 0) : 0;
        totalCogs = roundMoney(totalCogs + unitCost * item.quantity);
      }
    }

    const totalExpenses = roundMoney(db.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0));
    const expensesByCategory: Record<string, number> = {};
    for (const e of db.expenses) {
      expensesByCategory[e.category] = roundMoney((expensesByCategory[e.category] || 0) + Number(e.amount || 0));
    }

    const outstandingBalance = roundMoney(Math.max(0, grossSales - cashInHand));
    const grossProfit = roundMoney(grossSales - totalCogs);
    const netProfit = roundMoney(grossSales - totalCogs - totalExpenses);
    const realizedNetProfit = roundMoney(cashInHand - totalCogs - totalExpenses);

    return jsonRes({
      activeOrdersCount,
      unpaidOrdersCount,
      grossSales,
      cashInHand,
      pendingPaymentsTotal,
      pendingCodWithCouriers,
      settledCodTotal,
      totalRefunded,
      outstandingBalance,
      totalCogs,
      totalExpenses,
      grossProfit,
      netProfit,
      realizedNetProfit,
      expensesByCategory,
    });
  }

  // ==========================================
  // ADMIN INVENTORY
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/inventory') {
    const auth = requireAdminSession(db, headers, 'inventory:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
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
    return jsonRes({ products, logs });
  }

  if (method === 'POST' && pathname === '/api/admin/inventory/adjust') {
    const auth = requireAdminSession(db, headers, 'inventory:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const productId = Number(b.productId);
    const rawStock = Number(b.newStock);
    const reason = String(b.reason || 'Manual Adjustment').trim() || 'Manual Adjustment';
    const hasThreshold = b.lowStockThreshold !== undefined && b.lowStockThreshold !== '';
    const rawThreshold = hasThreshold ? Number(b.lowStockThreshold) : null;

    if (!Number.isInteger(productId) || productId <= 0) return jsonRes({ error: 'Valid product ID is required.' }, 400);
    if (!Number.isFinite(rawStock) || rawStock < 0) return jsonRes({ error: 'Stock quantity must be zero or greater.' }, 400);
    if (rawThreshold !== null && (!Number.isFinite(rawThreshold) || rawThreshold < 0)) {
      return jsonRes({ error: 'Low stock threshold must be zero or greater.' }, 400);
    }

    const prod = db.products.find((p) => p.id === productId);
    if (!prod) return jsonRes({ error: 'Product not found.' }, 404);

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
        actor_id: auth.session.userId,
        created_at: now,
      });
    }
    logActivity(
      db,
      auth.session.userId,
      auth.session.name,
      'inventory_adjusted',
      'product',
      String(productId),
      `${prod.sku}: ${prevStock} -> ${newStock} (Alert: ${nextThreshold})`
    );
    saveDb(db);
    return jsonRes({ success: true, newStock, lowStockThreshold: nextThreshold });
  }

  // ==========================================
  // ADMIN HOMEPAGE BUILDER & CMS
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/homepage') {
    const auth = requireAdminSession(db, headers, 'homepage:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    return jsonRes([...db.homepageSections].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id));
  }

  if (method === 'PUT' && pathname === '/api/admin/homepage') {
    const auth = requireAdminSession(db, headers, 'homepage:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const sections = Array.isArray(b.sections) ? (b.sections as Array<Record<string, unknown>>) : [];
    const now = nowIso();
    sections.forEach((sec, index) => {
      const target = db.homepageSections.find((s) => s.section_key === String(sec.section_key));
      if (target) {
        target.title = String(sec.title || '');
        if (sec.title_en !== undefined) target.title_en = String(sec.title_en || '').trim();
        target.subtitle = String(sec.subtitle || '');
        if (sec.subtitle_en !== undefined) target.subtitle_en = String(sec.subtitle_en || '').trim();
        target.content = (sec.content as Record<string, unknown>) || {};
        target.sort_order = Number(sec.sort_order ?? index + 1);
        target.is_visible = sec.is_visible ? 1 : 0;
        target.updated_at = now;
      }
    });
    logActivity(db, auth.session.userId, auth.session.name, 'homepage_updated', 'homepage', 'layout', 'Updated homepage sections');
    saveDb(db);
    return jsonRes([...db.homepageSections].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id));
  }

  if (method === 'GET' && pathname === '/api/admin/cms') {
    const auth = requireAdminSession(db, headers, 'cms:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    return jsonRes([...db.cmsPages].sort((a, b) => a.slug.localeCompare(b.slug)));
  }

  if (method === 'PUT' && pathname.startsWith('/api/admin/cms/')) {
    const auth = requireAdminSession(db, headers, 'cms:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const slug = slugify(decodeURIComponent(pathname.slice('/api/admin/cms/'.length)));
    const b = await readJsonBody(init);
    const title = String(b.title || '').trim();
    if (!title) return jsonRes({ error: 'Page title is required.' }, 400);
    const subtitle = String(b.subtitle || '').trim();
    const body_markdown = String(b.body_markdown || '');
    const title_en = b.title_en !== undefined ? String(b.title_en || '').trim() : undefined;
    const subtitle_en = b.subtitle_en !== undefined ? String(b.subtitle_en || '').trim() : undefined;
    const body_markdown_en = b.body_markdown_en !== undefined ? String(b.body_markdown_en || '') : undefined;
    const hero_image_url = String(b.hero_image_url || '');
    const now = nowIso();
    let page = db.cmsPages.find((p) => p.slug === slug);
    if (page) {
      page.title = title;
      if (title_en !== undefined) page.title_en = title_en;
      page.subtitle = subtitle;
      if (subtitle_en !== undefined) page.subtitle_en = subtitle_en;
      page.body_markdown = body_markdown;
      if (body_markdown_en !== undefined) page.body_markdown_en = body_markdown_en;
      page.hero_image_url = hero_image_url;
      page.updated_at = now;
    } else {
      page = {
        slug,
        title,
        title_en: title_en ?? '',
        subtitle,
        subtitle_en: subtitle_en ?? '',
        body_markdown,
        body_markdown_en: body_markdown_en ?? '',
        hero_image_url,
        updated_at: now,
      };
      db.cmsPages.push(page);
    }
    logActivity(db, auth.session.userId, auth.session.name, 'cms_updated', 'cms_page', slug, title);
    saveDb(db);
    return jsonRes(page);
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/cms/')) {
    const auth = requireAdminSession(db, headers, 'cms:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const slug = slugify(decodeURIComponent(pathname.slice('/api/admin/cms/'.length)));
    if (['about-us', 'contact-us', 'privacy-policy', 'terms-conditions', 'shipping-policy', 'return-policy'].includes(slug)) {
      return jsonRes({ error: 'Core store policy pages cannot be deleted.' }, 400);
    }
    const idx = db.cmsPages.findIndex((p) => p.slug === slug);
    if (idx === -1) return jsonRes({ error: 'CMS page not found.' }, 404);
    const [removed] = db.cmsPages.splice(idx, 1);
    logActivity(db, auth.session.userId, auth.session.name, 'cms_deleted', 'cms_page', slug, removed.title);
    saveDb(db);
    return jsonRes({ success: true, slug });
  }

  // ==========================================
  // ADMIN COUPONS
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/coupons') {
    const auth = requireAdminSession(db, headers, 'coupons:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    return jsonRes([...db.coupons].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id));
  }

  if (method === 'POST' && pathname === '/api/admin/coupons') {
    const auth = requireAdminSession(db, headers, 'coupons:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    try {
      const b = await readJsonBody(init);
      const parsed = parseCouponInput(db, b);
      if (db.coupons.some((c) => c.code.toUpperCase() === parsed.code)) {
        return jsonRes({ error: `Coupon code "${parsed.code}" already exists.` }, 400);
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
        auth.session.userId,
        auth.session.name,
        'coupon_created',
        'coupon',
        parsed.code,
        `${parsed.discountValue} (${parsed.discountType})`
      );
      saveDb(db);
      return jsonRes(created, 201);
    } catch (err) {
      return jsonRes({ error: err instanceof Error ? err.message : 'Failed to create coupon.' }, 400);
    }
  }

  const couponIdMatch = pathname.match(/^\/api\/admin\/coupons\/(\d+)$/);
  if (couponIdMatch) {
    const auth = requireAdminSession(db, headers, 'coupons:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(couponIdMatch[1]);
    const existing = db.coupons.find((c) => c.id === id);

    if (method === 'PUT') {
      if (!existing) return jsonRes({ error: 'Coupon not found.' }, 404);
      try {
        const b = await readJsonBody(init);
        const parsed = parseCouponInput(db, b, existing);
        if (db.coupons.some((c) => c.code.toUpperCase() === parsed.code && c.id !== id)) {
          return jsonRes({ error: `Another coupon already uses code "${parsed.code}".` }, 400);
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
        logActivity(db, auth.session.userId, auth.session.name, 'coupon_updated', 'coupon', String(id), parsed.code);
        saveDb(db);
        return jsonRes(existing);
      } catch (err) {
        return jsonRes({ error: err instanceof Error ? err.message : 'Failed to update coupon.' }, 400);
      }
    }

    if (method === 'DELETE') {
      if (!existing) return jsonRes({ error: 'Coupon not found.' }, 404);
      db.coupons = db.coupons.filter((c) => c.id !== id);
      logActivity(db, auth.session.userId, auth.session.name, 'coupon_deleted', 'coupon', String(id), existing.code);
      saveDb(db);
      return jsonRes({ success: true });
    }
  }

  if (method === 'GET' && pathname === '/api/admin/reviews') {
    const auth = requireAdminSession(db, headers, 'reviews:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const statusFilter = (urlObj.searchParams.get('status') || '').trim().toLowerCase();
    const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();
    const allReviews = (db.reviews || [])
      .map((r) => hydrateLocalReview(db, r))
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
    const counts = {
      all: allReviews.length,
      pending: allReviews.filter((r) => r.status === 'pending').length,
      approved: allReviews.filter((r) => r.status === 'approved').length,
      rejected: allReviews.filter((r) => r.status === 'rejected').length,
    };
    let filtered = allReviews;
    if (statusFilter === 'pending' || statusFilter === 'approved' || statusFilter === 'rejected') {
      filtered = filtered.filter((r) => r.status === statusFilter);
    }
    if (search) {
      filtered = filtered.filter(
        (r) =>
          r.customer_name.toLowerCase().includes(search) ||
          r.message.toLowerCase().includes(search) ||
          (r.product_name || '').toLowerCase().includes(search)
      );
    }
    return jsonRes({ reviews: filtered, counts });
  }

  const reviewIdMatch = pathname.match(/^\/api\/admin\/reviews\/(\d+)$/);
  if (reviewIdMatch) {
    const auth = requireAdminSession(db, headers, 'reviews:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(reviewIdMatch[1]);
    db.reviews = db.reviews || [];
    const existing = db.reviews.find((r) => r.id === id);

    if (method === 'PATCH') {
      if (!existing) return jsonRes({ error: 'Review not found.' }, 404);
      const b = await readJsonBody(init);
      const nextStatus = String(b.status || '').trim().toLowerCase() as ReviewStatus;
      if (!['pending', 'approved', 'rejected'].includes(nextStatus)) {
        return jsonRes({ error: 'Invalid review status.' }, 400);
      }
      existing.status = nextStatus;
      existing.updated_at = nowIso();
      logActivity(db, auth.session.userId, auth.session.name, `review_${nextStatus}`, 'review', String(id), `${existing.customer_name} (${existing.rating}/5) -> ${nextStatus}`);
      saveDb(db);
      const counts = {
        all: db.reviews.length,
        pending: db.reviews.filter((r) => r.status === 'pending').length,
        approved: db.reviews.filter((r) => r.status === 'approved').length,
        rejected: db.reviews.filter((r) => r.status === 'rejected').length,
      };
      return jsonRes({ review: hydrateLocalReview(db, existing), counts });
    }

    if (method === 'DELETE') {
      if (!existing) return jsonRes({ error: 'Review not found.' }, 404);
      const reviewProd = db.products.find((p) => p.id === existing.product_id);
      db.reviews = db.reviews.filter((r) => r.id !== id);
      db.notifications = db.notifications.filter(
        (n) => !notificationMatchesReview(n, id, existing.customer_name, reviewProd?.name || existing.product_name)
      );
      logActivity(db, auth.session.userId, auth.session.name, 'review_deleted', 'review', String(id), `${existing.customer_name} (${existing.rating}/5)`);
      saveDb(db);
      const counts = {
        all: db.reviews.length,
        pending: db.reviews.filter((r) => r.status === 'pending').length,
        approved: db.reviews.filter((r) => r.status === 'approved').length,
        rejected: db.reviews.filter((r) => r.status === 'rejected').length,
      };
      return jsonRes({ success: true, counts });
    }
  }

  // ==========================================
  // ADMIN SETTINGS & NEWSLETTER
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/settings') {
    const auth = requireAdminSession(db, headers, 'settings:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    return jsonRes(getMergedSettings(db));
  }

  if (method === 'PUT' && pathname === '/api/admin/settings') {
    const auth = requireAdminSession(db, headers, 'settings:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const current = getMergedSettings(db);
    const incoming = (await readJsonBody(init)) as Partial<StoreSettings>;
    const rawPayment = { ...current.payment, ...(incoming.payment || {}) };
    if (rawPayment.instapayEnabled && rawPayment.instapayLink && !/^https?:\/\//i.test(rawPayment.instapayLink.trim())) {
      return jsonRes({ error: 'InstaPay payment link must start with https:// or http://' }, 400);
    }
    if (
      rawPayment.instapayEnabled &&
      rawPayment.instapayQrUrl &&
      !/^(https?:\/\/|\/uploads\/|\/assets\/|\/src\/assets\/|data:image\/(?:jpeg|jpg|png|webp);base64,)/i.test(
        rawPayment.instapayQrUrl.trim()
      )
    ) {
      return jsonRes({ error: 'Invalid InstaPay QR image path or URL.' }, 400);
    }
    const mergedGeneral = { ...current.general, ...(incoming.general || {}) };
    const ig = normalizeSocialUrl(mergedGeneral.instagram, 'instagram');
    if (ig.error) return jsonRes({ error: ig.error }, 400);
    const fb = normalizeSocialUrl(mergedGeneral.facebook, 'facebook');
    if (fb.error) return jsonRes({ error: fb.error }, 400);
    const tt = normalizeSocialUrl(mergedGeneral.tiktok, 'tiktok');
    if (tt.error) return jsonRes({ error: tt.error }, 400);
    mergedGeneral.instagram = ig.url;
    mergedGeneral.facebook = fb.url;
    mergedGeneral.tiktok = tt.url;
    // Keep general.whatsapp and payment.whatsappNumber synchronized if one was edited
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
      appearance: { ...current.appearance, ...(incoming.appearance || {}) },
      seo: { ...current.seo, ...(incoming.seo || {}) },
    };
    db.settings = merged;
    logActivity(db, auth.session.userId, auth.session.name, 'settings_updated', 'settings', 'store_settings', 'Updated store settings');
    saveDb(db);
    return jsonRes(merged);
  }

  if (method === 'GET' && pathname === '/api/admin/newsletter') {
    const auth = requireAdminSession(db, headers, 'settings:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    return jsonRes(db.newsletter);
  }

  const newsletterIdMatch = pathname.match(/^\/api\/admin\/newsletter\/(\d+)$/);
  if (method === 'DELETE' && newsletterIdMatch) {
    const auth = requireAdminSession(db, headers, 'settings:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(newsletterIdMatch[1]);
    db.newsletter = db.newsletter.filter((n) => n.id !== id);
    saveDb(db);
    return jsonRes({ success: true });
  }

  // ==========================================
  // ADMIN USERS & ROLES
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/users') {
    const auth = requireAdminSession(db, headers, 'users:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    return jsonRes(
      db.users.map(({ password_hash: _ph, ...u }) => u).sort((a, b) => a.id - b.id)
    );
  }

  if (method === 'POST' && pathname === '/api/admin/users') {
    const auth = requireAdminSession(db, headers, 'users:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const b = await readJsonBody(init);
    const email = String(b.email || '').trim().toLowerCase();
    const name = String(b.name || '').trim();
    const password = String(b.password || '');
    const role = String(b.role || 'admin') as AdminRole;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || password.length < 6) {
      return jsonRes({ error: 'Name, valid email, and password (6+ chars) are required.' }, 400);
    }
    if (!['super_admin', 'admin', 'order_manager', 'product_manager'].includes(role)) {
      return jsonRes({ error: 'Invalid role selected.' }, 400);
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return jsonRes({ error: 'A staff account with this email already exists.' }, 400);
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
    logActivity(db, auth.session.userId, auth.session.name, 'staff_created', 'user', String(created.id), `${email} (${role})`);
    saveDb(db);
    const { password_hash: _ph, ...safeUser } = created;
    return jsonRes(safeUser, 201);
  }

  const userIdMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (userIdMatch) {
    const auth = requireAdminSession(db, headers, 'users:manage');
    if ('errorResponse' in auth) return auth.errorResponse;
    const id = Number(userIdMatch[1]);
    const existing = db.users.find((u) => u.id === id);

    if (method === 'PUT') {
      if (!existing) return jsonRes({ error: 'User not found.' }, 404);
      const b = await readJsonBody(init);
      const role = String(b.role ?? existing.role) as AdminRole;
      if (!['super_admin', 'admin', 'order_manager', 'product_manager'].includes(role)) {
        return jsonRes({ error: 'Invalid role selected.' }, 400);
      }
      const isActive =
        b.is_active !== undefined ? (b.is_active === false || b.is_active === 0 || b.is_active === '0' ? 0 : 1) : existing.is_active;
      const name = String(b.name ?? existing.name).trim();
      if (!name) return jsonRes({ error: 'Staff name is required.' }, 400);

      if (existing.role === 'super_admin' && (role !== 'super_admin' || isActive === 0)) {
        const otherSuper = db.users.filter((u) => u.role === 'super_admin' && u.is_active === 1 && u.id !== id).length;
        if (otherSuper === 0) {
          return jsonRes({ error: 'At least one active Super Admin account must remain.' }, 400);
        }
      }
      const newPassword = b.password ? String(b.password) : '';
      if (newPassword) {
        if (newPassword.length < 6) return jsonRes({ error: 'Password must be at least 6 characters.' }, 400);
        existing.password_hash = hashPassword(newPassword);
      }
      existing.name = name;
      existing.role = role;
      existing.is_active = isActive;
      // Sync active sessions for this user (or revoke if disabled)
      for (const [tok, sess] of Object.entries(db.sessions)) {
        if (sess.userId === id) {
          if (isActive === 0) {
            delete db.sessions[tok];
          } else {
            sess.name = name;
            sess.role = role;
          }
        }
      }
      logActivity(db, auth.session.userId, auth.session.name, 'staff_updated', 'user', String(id), `${name} (${role})`);
      saveDb(db);
      const { password_hash: _ph, ...safeUser } = existing;
      return jsonRes(safeUser);
    }

    if (method === 'DELETE') {
      if (auth.session.userId === id) {
        return jsonRes({ error: 'You cannot delete your own active session account.' }, 400);
      }
      if (!existing) return jsonRes({ error: 'User not found.' }, 404);
      if (existing.role === 'super_admin') {
        const otherSuper = db.users.filter((u) => u.role === 'super_admin' && u.is_active === 1 && u.id !== id).length;
        if (otherSuper === 0) {
          return jsonRes({ error: 'Cannot delete the only active Super Admin account.' }, 400);
        }
      }
      db.users = db.users.filter((u) => u.id !== id);
      for (const [tok, sess] of Object.entries(db.sessions)) {
        if (sess.userId === id) delete db.sessions[tok];
      }
      logActivity(db, auth.session.userId, auth.session.name, 'staff_deleted', 'user', String(id), existing.email);
      saveDb(db);
      return jsonRes({ success: true });
    }
  }

  // ==========================================
  // ADMIN REPORTS
  // ==========================================

  if (method === 'GET' && pathname === '/api/admin/reports') {
    const auth = requireAdminSession(db, headers, 'reports:read');
    if ('errorResponse' in auth) return auth.errorResponse;
    const from = urlObj.searchParams.get('from') || '2000-01-01';
    const to = urlObj.searchParams.get('to') || '2099-12-31';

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
      const isActive = !['cancelled', 'refunded'].includes(o.order_status);
      sd.orders_count += 1;
      if (isActive) {
        const fin = computeOrderFinancials(hydrateOrder(o));
        sd.gross_subtotal = roundMoney(sd.gross_subtotal + o.subtotal);
        sd.total_discounts = roundMoney(sd.total_discounts + o.discount_amount);
        sd.total_shipping = roundMoney(sd.total_shipping + o.shipping_cost);
        sd.net_revenue = roundMoney(sd.net_revenue + fin.grossRevenue);
      }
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
    const customersReport = [...db.customers]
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

    return jsonRes({
      salesByDay,
      ordersSummary,
      paymentMethods,
      topProducts,
      customersReport,
      inventoryReport,
    });
  }

  return jsonRes({ error: `API route not found: ${method} ${pathname}` }, 404);
}

let detectedServerBackend: boolean | null = null;
let inflightBackendProbe: Promise<'server' | 'local' | 'unreachable'> | null = null;

const KNOWN_SERVER_RUNTIMES = new Set([
  'express-node',
  'cloudflare-pages-d1',
  'cloudflare-pages-missing-db',
]);

async function detectBackendMode(): Promise<'server' | 'local' | 'unreachable'> {
  if (typeof window === 'undefined') return 'local';
  if (detectedServerBackend === true) return 'server';
  if (!inflightBackendProbe) {
    inflightBackendProbe = (async () => {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const runtimeHeader =
          res.headers.get('X-App-Runtime') ||
          res.headers.get('X-Bimmypo-Runtime') ||
          res.headers.get('X-13PlayX-Runtime');
        if (runtimeHeader && KNOWN_SERVER_RUNTIMES.has(runtimeHeader)) {
          detectedServerBackend = true;
          return 'server';
        }
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          try {
            const payload = (await res.clone().json()) as { ok?: boolean; runtime?: string };
            if (payload && (payload.ok === true || (payload.runtime && KNOWN_SERVER_RUNTIMES.has(payload.runtime)))) {
              detectedServerBackend = true;
              return 'server';
            }
          } catch {
            // fall through
          }
        }
        // Only treat as pure static preview when /api/health returns 404 HTML/non-JSON
        if (res.status === 404 && !contentType.includes('application/json')) {
          return 'local';
        }
        // Transient 5xx / proxy timeout — NEVER cache as local fallback
        return 'unreachable';
      } catch {
        // Network error / server restarting — NEVER permanently cache local mode
        return 'unreachable';
      } finally {
        inflightBackendProbe = null;
      }
    })();
  }
  return inflightBackendProbe;
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  const urlObj = new URL(input, origin);
  if (urlObj.pathname.startsWith('/api/')) {
    const mode = await detectBackendMode();
    const method = (init?.method || 'GET').toUpperCase();
    const isMutating = method !== 'GET' && method !== 'HEAD';
    const isAdminRoute = urlObj.pathname.startsWith('/api/admin/');

    if (mode === 'server') {
      const response = await fetch(input, { cache: 'no-store', ...init });
      if (response.ok && isMutating) {
        broadcastDbChange();
      }
      return response;
    }

    if (mode === 'unreachable') {
      // Never silently fake a dashboard or write save into localStorage when the real backend is temporarily unreachable
      if (isMutating || isAdminRoute) {
        return jsonRes(
          {
            error:
              'Unable to reach the server database. Your changes were NOT saved. Please check your connection and try again.',
          },
          503
        );
      }
      // For read-only storefront requests, attempt direct fetch so real errors propagate cleanly
      return fetch(input, { cache: 'no-store', ...init });
    }

    return handleApiRequest(urlObj, init);
  }
  return fetch(input, init);
}
