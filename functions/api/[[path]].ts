import {
  authenticateAdminRequest,
  getHmacSecret,
  hashPassword,
  jsonResponse,
  loadCustomRolesFromD1,
  logSecurityAuditD1,
  parsePermissionOverridesJson,
  signAuthToken,
  signProofUrl,
  stripProofQuery,
  timingSafeEqualStrings,
  verifyPassword,
} from '../lib/auth';
import {
  ALL_PERMISSION_KEYS,
  BUILTIN_ROLE_PRESETS,
  CRITICAL_PERMISSION_KEYS,
  diffPermissions,
  hasAnyPermission,
  hasPermission,
  isValidAdminRole,
  PERMISSION_CATALOG,
  PERMISSION_CATEGORIES,
  redactBusinessIntelligenceForPermissions,
  redactCustomerForPermissions,
  redactFinanceSummaryForPermissions,
  redactInventoryForPermissions,
  redactOrderForPermissions,
  redactOverviewForPermissions,
  redactProductForPermissions,
  redactReportsForPermissions,
  resolveEffectivePermissions,
  sanitizePermissionList,
  sanitizePermissionOverrides,
  SENSITIVE_PERMISSION_KEYS,
} from '../../src/lib/rbac';
import {
  buildNotificationsPayload,
  canViewNotification,
  getNotificationCategory,
} from '../../src/lib/notificationUtils';
import { isVoiceEnabledOrderItem, isVoiceEnabledProduct } from '../../src/utils/productVoice';
import { ensureDatabaseInitialized } from '../lib/db';
import {
  bumpD1SyncVersion,
  computeOrderFinancialsRow,
  computeShippingCost,
  createNotification,
  deleteMediaFromD1,
  deleteNotificationsForOrderD1,
  deleteNotificationsForProductsD1,
  deleteNotificationsForReviewD1,
  getD1SyncVersion,
  getStoreSettings,
  hydrateHomepageSection,
  hydrateOrder,
  hydrateOrders,
  hydrateProduct,
  hydrateProducts,
  isValidCalendarDate,
  logActivity,
  MAX_MONEY_AMOUNT,
  parseStoreSettingsJson,
  pruneAndFetchNotificationsD1,
  purgeStorefrontEdgeCache,
  readMediaFromD1,
  recalculateCustomerStatsD1,
  roundMoney,
  sanitizePublicOrder,
  saveMediaToD1,
  sha256Hex,
  slugify,
  validateCouponForSubtotal,
} from '../lib/helpers';
import { computeBusinessIntelligence, computeFinanceSummary } from '../../src/lib/businessIntelligence';
import type {
  Category as SharedCategory,
  Customer as SharedCustomer,
  Expense as SharedExpense,
  FinanceIncome as SharedFinanceIncome,
  Order as SharedOrder,
  Product as SharedProduct,
} from '../../src/types';
import type {
  AdminRole,
  Coupon,
  CustomerSegment,
  Env,
  ExpenseCategory,
  FinanceIncomeCategory,
  FinanceIncomeStatus,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  Product,
  RefundStatus,
  StoreSettings,
  VoiceStatus,
  WhatsAppMessageLog,
  WhatsAppMessageStage,
} from '../lib/types';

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

const ALLOWED_PAYMENT_STATUSES: PaymentStatus[] = [
  'pending',
  'pending_verification',
  'paid',
  'rejected',
  'refunded',
];

const ALLOWED_REFUND_STATUSES: RefundStatus[] = ['none', 'requested', 'approved', 'executed'];

const ALLOWED_VOICE_STATUSES: VoiceStatus[] = [
  'not_needed',
  'awaiting_audio',
  'audio_received',
  'installed_tested',
];

function normalizeVoiceStatusInput(raw: unknown, fallback: VoiceStatus = 'awaiting_audio'): VoiceStatus {
  const s = String(raw ?? '').trim();
  if (s === 'audio_embedded') return 'installed_tested';
  if (s === 'not_required') return 'not_needed';
  return ALLOWED_VOICE_STATUSES.includes(s as VoiceStatus) ? (s as VoiceStatus) : fallback;
}

function parseNumericInput(val: unknown): number {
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

const ALLOWED_ORDER_SOURCES: OrderSource[] = [
  'website',
  'storefront',
  'whatsapp',
  'instagram',
  'facebook',
  'tiktok',
  'phone',
  'manual',
  'walk_in',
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

const LIFECYCLE_STAGE_RANK: Record<string, number> = {
  order_placed: 0,
  order_confirmed: 1,
  processing: 2,
  shipped: 3,
  out_for_delivery: 4,
  delivered: 5,
  cancelled: 6,
};

function getLifecycleStageForOrderStatus(status: OrderStatus): WhatsAppMessageStage {
  switch (status) {
    case 'new':
    case 'pending_payment':
    case 'payment_pending_verification':
      return 'order_placed';
    case 'paid':
      return 'order_confirmed';
    case 'processing':
    case 'ready_for_shipping':
      return 'processing';
    case 'shipped':
      return 'shipped';
    case 'out_for_delivery':
      return 'out_for_delivery';
    case 'delivered':
      return 'delivered';
    case 'cancelled':
    case 'refunded':
      return 'cancelled';
    default:
      return 'order_placed';
  }
}

// Role validation delegated to shared RBAC engine (isValidAdminRole)

// Lightweight per-isolate sliding-window rate limiter (zero KV/D1 cost; complements Cloudflare WAF Rules)
const edgeRateBuckets = new Map<string, { count: number; resetAt: number }>();

const MIN_ADMIN_PASSWORD_LEN = 8;
const MAX_ADMIN_PASSWORD_LEN = 128;
const LOGIN_LOCKOUT_MAX_ATTEMPTS = 5;
const LOGIN_LOCKOUT_WINDOW_MS = 10 * 60 * 1000;
const DUMMY_PBKDF2_HASH =
  'pbkdf2:100000:000102030405060708090a0b0c0d0e0f:000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';

const edgeAccountLoginFailures = new Map<string, { failures: number; lockedUntil: number; lastFailedAt: number }>();

function checkAccountLockoutD1(email: string): number {
  const key = email.trim().toLowerCase();
  if (!key) return 0;
  const now = Date.now();
  const entry = edgeAccountLoginFailures.get(key);
  if (!entry) return 0;
  if (entry.lockedUntil > now) {
    return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
  }
  if (now - entry.lastFailedAt > LOGIN_LOCKOUT_WINDOW_MS) {
    edgeAccountLoginFailures.delete(key);
  }
  return 0;
}

function recordAccountLoginFailureD1(email: string): { locked: boolean; retryAfterSec: number; failures: number } {
  const key = email.trim().toLowerCase();
  if (!key) return { locked: false, retryAfterSec: 0, failures: 0 };
  const now = Date.now();
  if (edgeAccountLoginFailures.size > 2000) {
    for (const [k, v] of edgeAccountLoginFailures.entries()) {
      if (now - v.lastFailedAt > LOGIN_LOCKOUT_WINDOW_MS && v.lockedUntil <= now) {
        edgeAccountLoginFailures.delete(k);
      }
    }
  }
  const existing = edgeAccountLoginFailures.get(key);
  const resetWindow =
    !existing || now - existing.lastFailedAt > LOGIN_LOCKOUT_WINDOW_MS || (existing.lockedUntil > 0 && existing.lockedUntil <= now);
  const failures = resetWindow ? 1 : existing.failures + 1;
  const locked = failures >= LOGIN_LOCKOUT_MAX_ATTEMPTS;
  const lockedUntil = locked ? now + LOGIN_LOCKOUT_WINDOW_MS : 0;
  edgeAccountLoginFailures.set(key, { failures, lockedUntil, lastFailedAt: now });
  return {
    locked,
    retryAfterSec: locked ? Math.ceil(LOGIN_LOCKOUT_WINDOW_MS / 1000) : 0,
    failures,
  };
}

function clearAccountLoginFailuresD1(email: string): void {
  const key = email.trim().toLowerCase();
  if (key) edgeAccountLoginFailures.delete(key);
}

function generateSecureTwoDigits(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(10 + (buf[0] % 90));
}

function safeDecodeParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function checkEdgeRateLimit(request: Request, bucket: string, maxRequests: number, windowMs: number): Response | null {
  const now = Date.now();
  if (edgeRateBuckets.size > 4000) {
    for (const [k, v] of edgeRateBuckets.entries()) {
      if (now >= v.resetAt) edgeRateBuckets.delete(k);
    }
  }
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  const key = `${bucket}:${ip}`;
  const entry = edgeRateBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    edgeRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  if (entry.count >= maxRequests) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return jsonResponse(
      { error: 'Too many requests. Please wait a moment and try again.' },
      429,
      { 'Retry-After': String(retryAfter) }
    );
  }
  entry.count += 1;
  return null;
}


const INVISIBLE_URL_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const DANGEROUS_SCHEME_RE = /^(javascript|data|vbscript|file|blob):/i;

function normalizeSocialUrlD1(
  raw: string | undefined,
  platform: 'instagram' | 'facebook' | 'tiktok'
): { url: string; error?: string } {
  const cleaned = String(raw ?? '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
  if (!cleaned) return { url: '' };
  if (DANGEROUS_SCHEME_RE.test(cleaned)) {
    return { url: '', error: `Invalid ${platform} link protocol.` };
  }
  let candidate = cleaned;
  if (candidate.startsWith('@')) {
    const handle = candidate.slice(1).trim().replace(/^\/+/, '');
    if (!handle || /\s/.test(handle)) {
      return { url: '', error: `Invalid ${platform} handle.` };
    }
    candidate = platform === 'tiktok' ? `https://tiktok.com/@${handle}` : `https://${platform}.com/${handle}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.startsWith('//')) {
      candidate = `https:${candidate}`;
    } else if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else if (!/[\s:/]/.test(candidate)) {
      candidate = platform === 'tiktok' ? `https://tiktok.com/@${candidate}` : `https://${platform}.com/${candidate}`;
    } else {
      return { url: '', error: `Invalid ${platform} link. Use https://... or @username.` };
    }
  }
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname.includes('.')) {
      return { url: '', error: 'Social links must be valid http:// or https:// web addresses.' };
    }
    return { url: candidate };
  } catch {
    return { url: '', error: `Invalid ${platform} link format.` };
  }
}

function parsePagination(urlObj: URL, defaultLimit = 500, maxLimit = 1000): { limit: number; offset: number } {
  const rawLimit = urlObj.searchParams.get('limit');
  const rawOffset = urlObj.searchParams.get('offset');
  const limit =
    rawLimit !== null && Number.isFinite(Number(rawLimit))
      ? Math.max(1, Math.min(maxLimit, Math.floor(Number(rawLimit))))
      : defaultLimit;
  const offset =
    rawOffset !== null && Number.isFinite(Number(rawOffset))
      ? Math.max(0, Math.floor(Number(rawOffset)))
      : 0;
  return { limit, offset };
}

function toAsciiDigitsD1(raw: string): string {
  return String(raw ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function normalizePhoneDigits(phone: string): string {
  return toAsciiDigitsD1(phone).replace(/\D/g, '');
}

function normalizeCtaLinkD1(raw: string): { url: string; valid: boolean } {
  const val = String(raw ?? '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
  if (!val) return { url: '', valid: true };
  if (val.toLowerCase() === 'whatsapp') return { url: 'whatsapp', valid: true };
  if (DANGEROUS_SCHEME_RE.test(val)) return { url: '', valid: false };
  if (val.startsWith('/') && !val.startsWith('//') && !val.includes('..')) {
    return { url: val, valid: true };
  }
  const candidate = /^https?:\/\//i.test(val)
    ? val
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(val)
    ? `https://${val}`
    : '';
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return { url: candidate, valid: true };
      }
    } catch {
      return { url: '', valid: false };
    }
  }
  return { url: '', valid: false };
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PROOF_PATH_RE = /^\/uploads\/proofs\/[a-zA-Z0-9._-]+$/;
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_INLINE_PROOF_DATA_URL_LEN = 2_000_000;

function isSafeImageUrlD1(raw: string): boolean {
  const val = String(raw || '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
  if (!val) return true;
  if (DANGEROUS_SCHEME_RE.test(val) && !SAFE_RASTER_DATA_IMAGE_RE.test(val)) return false;
  if (val.startsWith('/') && !val.startsWith('//') && !val.includes('..')) {
    return true;
  }
  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }
  return val.length <= MAX_INLINE_PROOF_DATA_URL_LEN && SAFE_RASTER_DATA_IMAGE_RE.test(val);
}

function hasValidImageSignature(bytes: Uint8Array, mime: string): boolean {
  if (mime === 'application/pdf') {
    return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  if (bytes.length < 12) return false;
  if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mime === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

function isSafePaymentProofValue(val: string): boolean {
  if (SAFE_PROOF_PATH_RE.test(val) && !val.includes('..')) {
    return true;
  }
  if (val.length > MAX_INLINE_PROOF_DATA_URL_LEN) return false;
  const match = val.match(/^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return false;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const sampleB64 = match[2].slice(0, 32);
  try {
    const padded = sampleB64.length % 4 === 0 ? sampleB64 : sampleB64.slice(0, sampleB64.length - (sampleB64.length % 4));
    if (!padded) return false;
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return hasValidImageSignature(bytes, mime);
  } catch {
    return false;
  }
}

async function handleImageUpload(
  request: Request,
  db: D1Database,
  folder: 'products' | 'proofs',
  env?: Env
): Promise<Response> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ error: 'Invalid multipart form data.' }, 400);
  }

  const file = formData.get('file');
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return jsonResponse(
      {
        error:
          folder === 'proofs'
            ? 'No valid receipt uploaded (JPG, PNG, WEBP, or PDF up to 5MB).'
            : 'No valid image uploaded (JPG, PNG, WEBP up to 5MB).',
      },
      400
    );
  }

  const allowedTypes: Record<string, string> =
    folder === 'proofs'
      ? {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/webp': 'webp',
          'application/pdf': 'pdf',
        }
      : {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/webp': 'webp',
        };
  const ext = allowedTypes[file.type];
  if (!ext) {
    return jsonResponse(
      {
        error:
          folder === 'proofs'
            ? 'Only JPG, PNG, WEBP, and PDF receipts are allowed.'
            : 'Only JPG, PNG, and WEBP images are allowed.',
      },
      400
    );
  }

  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length === 0) {
    return jsonResponse({ error: 'Uploaded file is empty.' }, 400);
  }
  if (bytes.length > 5 * 1024 * 1024) {
    return jsonResponse({ error: 'File exceeds 5MB limit.' }, 400);
  }
  if (!hasValidImageSignature(bytes, file.type)) {
    return jsonResponse(
      {
        error:
          folder === 'proofs'
            ? 'Uploaded file content does not match an allowed receipt format (JPG, PNG, WEBP, or PDF).'
            : 'Uploaded file content does not match an allowed image format.',
      },
      400
    );
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  await saveMediaToD1(db, `${folder}/${filename}`, folder, filename, file.type, bytes);
  const canonicalUrl = `/uploads/${folder}/${filename}`;
  if (folder === 'proofs' && env) {
    const secret = await getHmacSecret(env, db);
    const signedUrl = (await signProofUrl(canonicalUrl, secret)) || canonicalUrl;
    const sha256 = await sha256Hex(bytes);
    return jsonResponse({ url: signedUrl, canonicalUrl, sha256, sizeBytes: bytes.length, mimeType: file.type });
  }
  return jsonResponse({ url: canonicalUrl });
}

async function parseCouponInput(
  db: D1Database,
  b: Record<string, unknown>,
  fallback?: Coupon
) {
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
  if (categoryId !== null) {
    const catExists = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(categoryId).first<{ id: number }>();
    if (!catExists) {
      throw new Error('Selected category no longer exists.');
    }
  }

  const prodRaw = b.product_id !== undefined ? b.product_id : fallback?.product_id;
  const productId = prodRaw ? Number(prodRaw) : null;
  if (productId !== null) {
    const prodExists = await db.prepare('SELECT id FROM products WHERE id = ?').bind(productId).first<{ id: number }>();
    if (!prodExists) {
      throw new Error('Selected product no longer exists.');
    }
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

function nextRevisionTimestampD1(prev?: string | null): string {
  const iso = new Date().toISOString();
  if (!prev || iso !== prev) return iso;
  const ms = Date.parse(prev);
  return Number.isFinite(ms) ? new Date(ms + 1).toISOString() : `${iso}-1`;
}

export const onRequest: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const urlObj = new URL(request.url);
  const method = request.method.toUpperCase();
  const pathname = urlObj.pathname;

  const response = await handleApiRoute(request, env, waitUntil, urlObj, method, pathname);

  const isDataMutation =
    method !== 'GET' &&
    method !== 'HEAD' &&
    method !== 'OPTIONS' &&
    !pathname.startsWith('/api/auth/') &&
    !pathname.endsWith('/view');

  if (env.DB && isDataMutation && response.status >= 200 && response.status < 300) {
    try {
      await bumpD1SyncVersion(env.DB);
    } catch {
      // non-fatal sync version bump
    }
  }

  return response;
};

async function handleApiRoute(
  request: Request,
  env: Env,
  waitUntil: (promise: Promise<unknown>) => void,
  urlObj: URL,
  method: string,
  pathname: string
): Promise<Response> {
  try {
    try {
      decodeURIComponent(pathname);
    } catch {
      return jsonResponse({ error: 'Malformed URL path.' }, 400);
    }

    // Strict same-origin enforcement on Admin API routes (blocks cross-origin browser requests & preflights)
    if (pathname.startsWith('/api/admin/')) {
      const originHeader = (request.headers.get('Origin') || request.headers.get('origin') || '').trim();
      if (originHeader) {
        let originAllowed = false;
        try {
          const originUrl = new URL(originHeader);
          const reqHost = urlObj.host.toLowerCase();
          const canonicalOrigin = (env.CANONICAL_ORIGIN || '').trim();
          let canonicalHost = '';
          if (canonicalOrigin) {
            try {
              canonicalHost = new URL(canonicalOrigin).host.toLowerCase();
            } catch {
              canonicalHost = '';
            }
          }
          const originHost = originUrl.host.toLowerCase();
          originAllowed =
            (originUrl.protocol === 'https:' || originUrl.protocol === 'http:') &&
            (originHost === reqHost || (Boolean(canonicalHost) && originHost === canonicalHost));
        } catch {
          originAllowed = false;
        }
        if (!originAllowed) {
          return jsonResponse({ error: 'Cross-origin admin requests are not permitted.' }, 403);
        }
      }
      if (method === 'OPTIONS') {
        return new Response(null, { status: 204 });
      }
    }

    // Health endpoint (also acts as Cloudflare runtime detector for frontend apiFetch)
    if (method === 'GET' && pathname === '/api/health') {
      if (!env.DB) {
        return jsonResponse(
          {
            ok: false,
            runtime: 'cloudflare-pages-missing-db',
            error: 'Cloudflare D1 database binding "DB" is not configured in Pages Settings -> Bindings.',
          },
          503,
          { 'X-App-Runtime': 'cloudflare-pages-missing-db' }
        );
      }
      await ensureDatabaseInitialized(env.DB);
      return jsonResponse({ ok: true, runtime: 'cloudflare-pages-d1' });
    }

    if (!env.DB) {
      return jsonResponse(
        {
          error:
            'قاعدة البيانات D1 غير مربوطة بعد. من لوحة Cloudflare Pages -> Settings -> Bindings أضف قاعدة D1 باسم المتغير DB بدون أي تعديل على الكود.',
        },
        503,
        { 'X-App-Runtime': 'cloudflare-pages-missing-db' }
      );
    }

    // Keep all public storefront & CMS API responses live (no-store) so any Dashboard
    // edit (products, categories, homepage, settings, CMS pages) reflects immediately across all PoPs.

    const db = env.DB;
    await ensureDatabaseInitialized(db);

    if (method === 'GET' && pathname === '/api/sync/version') {
      const meta = await getD1SyncVersion(db);
      return jsonResponse({
        version: meta.version,
        updatedAt: meta.updatedAt,
        runtime: 'cloudflare-pages-d1',
        sseSupported: false,
      });
    }

    // ==========================================
    // STOREFRONT PUBLIC API
    // ==========================================

    if (method === 'GET' && pathname === '/api/store/bootstrap') {
      const [settingsRes, categoriesRes, sectionsRes, productsRes, cmsRes] = await db.batch([
        db.prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'"),
        db.prepare(`
          SELECT c.*, COUNT(p.id) as product_count
          FROM categories c
          LEFT JOIN products p ON p.category_id = c.id AND p.status = 'published'
          WHERE c.is_visible = 1
          GROUP BY c.id
          ORDER BY c.sort_order ASC, c.id ASC
        `),
        db.prepare('SELECT * FROM homepage_sections WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC'),
        db.prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE p.status = 'published' AND (c.id IS NULL OR c.is_visible = 1)
          ORDER BY CASE WHEN p.slug = 'custom-your-figurine' THEN 0 ELSE 1 END ASC, p.created_at DESC, p.id DESC
        `),
        db.prepare('SELECT slug, title, subtitle FROM cms_pages ORDER BY slug ASC'),
      ]);

      const settingsRow = (settingsRes.results?.[0] || null) as { value_json?: string } | null;
      const settings = parseStoreSettingsJson(settingsRow?.value_json);
      const homepageSections = ((sectionsRes.results || []) as Array<Record<string, unknown>>).map(hydrateHomepageSection);
      const stripPublicCost = (p: Record<string, unknown>) => {
        const { cost_price: _hiddenCost, ...pub } = p;
        return pub;
      };
      const products = (await hydrateProducts(db, (productsRes.results || []) as Array<Record<string, unknown>>)).map(
        (p) => stripPublicCost(p as unknown as Record<string, unknown>)
      );

      return jsonResponse(
        {
          settings,
          categories: categoriesRes.results || [],
          homepageSections,
          products,
          cmsPages: cmsRes.results || [],
        },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (method === 'GET' && pathname === '/api/store/products') {
      const q = urlObj.searchParams;
      const category = q.get('category');
      const search = q.get('search')?.trim() || '';
      const minPrice = q.get('minPrice');
      const maxPrice = q.get('maxPrice');
      const inStock = q.get('inStock');
      const isNew = q.get('isNew');
      const isBestSeller = q.get('isBestSeller');
      const onSale = q.get('onSale');
      const sort = q.get('sort') || 'newest';

      const where: string[] = [`p.status = 'published'`, `(c.id IS NULL OR c.is_visible = 1)`];
      const params: Array<string | number> = [];

      if (category && category !== 'all') {
        where.push('c.slug = ?');
        params.push(category);
      }
      if (search) {
        where.push('(p.name LIKE ? OR p.short_description LIKE ? OR p.sku LIKE ? OR p.tags_json LIKE ? OR c.name LIKE ?)');
        const like = `%${search}%`;
        params.push(like, like, like, like, like);
      }
      if (minPrice !== null && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
        where.push('COALESCE(p.sale_price, p.regular_price) >= ?');
        params.push(Number(minPrice));
      }
      if (maxPrice !== null && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
        where.push('COALESCE(p.sale_price, p.regular_price) <= ?');
        params.push(Number(maxPrice));
      }
      if (inStock === 'true') {
        where.push('p.stock_quantity > 0');
      }
      if (isNew === 'true') {
        where.push('p.is_new_arrival = 1');
      }
      if (isBestSeller === 'true') {
        where.push('p.is_best_seller = 1');
      }
      if (onSale === 'true') {
        where.push('p.sale_price IS NOT NULL AND p.sale_price < p.regular_price');
      }

      let orderBy = "CASE WHEN p.slug = 'custom-your-figurine' THEN 0 ELSE 1 END ASC, p.created_at DESC, p.id DESC";
      if (sort === 'oldest') orderBy = 'p.created_at ASC, p.id ASC';
      else if (sort === 'price_asc') orderBy = 'COALESCE(p.sale_price, p.regular_price) ASC';
      else if (sort === 'price_desc') orderBy = 'COALESCE(p.sale_price, p.regular_price) DESC';
      else if (sort === 'best_selling')
        orderBy = "CASE WHEN p.slug = 'custom-your-figurine' THEN 0 ELSE 1 END ASC, p.sales_count DESC, p.id DESC";
      else if (sort === 'popular')
        orderBy = "CASE WHEN p.slug = 'custom-your-figurine' THEN 0 ELSE 1 END ASC, p.views_count DESC, p.sales_count DESC";

      const sql = `
        SELECT p.*, c.name as category_name, c.slug as category_slug
        FROM products p
        LEFT JOIN categories c ON c.id = p.category_id
        WHERE ${where.join(' AND ')}
        ORDER BY ${orderBy}
      `;
      const rowsRes = await db.prepare(sql).bind(...params).all<Record<string, unknown>>();
      const hydrated = (await hydrateProducts(db, rowsRes.results || [])).map((p) => {
        const { cost_price: _hiddenCost, ...pub } = p as unknown as Record<string, unknown>;
        return pub;
      });
      return jsonResponse(hydrated, 200, { 'Cache-Control': 'no-store' });
    }

    const productReviewsMatch = pathname.match(/^\/api\/store\/products\/([^/]+)\/reviews$/);
    if (productReviewsMatch) {
      let slug = '';
      try {
        slug = decodeURIComponent(productReviewsMatch[1]);
      } catch {
        return jsonResponse({ error: 'Invalid product slug.' }, 400);
      }
      const productRow = await db
        .prepare(`
          SELECT p.id, p.name, p.slug, p.main_image
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE p.slug = ? AND p.status = 'published' AND (c.id IS NULL OR c.is_visible = 1)
        `)
        .bind(slug)
        .first<{ id: number; name: string; slug: string; main_image: string }>();
      if (!productRow) {
        return jsonResponse({ error: 'Product not found.' }, 404);
      }

      if (method === 'GET') {
        const reviewsRes = await db
          .prepare(`
            SELECT id, product_id, customer_name, avatar_id, rating, message, status, created_at, updated_at
            FROM product_reviews
            WHERE product_id = ? AND status = 'approved'
            ORDER BY created_at DESC, id DESC
          `)
          .bind(productRow.id)
          .all<Record<string, unknown>>();

        const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        let sum = 0;
        const allowedAvatarIds = new Set([
          'avatar_leo', 'avatar_maya', 'avatar_omar', 'avatar_layla', 'avatar_zoe',
          'avatar_6', 'avatar_7', 'avatar_8', 'avatar_9', 'avatar_10',
        ]);
        const reviews = (reviewsRes.results || []).map((r) => {
          const rating = Math.min(5, Math.max(1, Math.round(Number(r.rating || 5)))) as 1 | 2 | 3 | 4 | 5;
          const rawAv = String(r.avatar_id || 'avatar_leo');
          breakdown[rating] += 1;
          sum += rating;
          return {
            id: Number(r.id),
            product_id: Number(r.product_id),
            product_name: productRow.name,
            product_slug: productRow.slug,
            product_image: productRow.main_image,
            customer_name: String(r.customer_name || ''),
            avatar_id: allowedAvatarIds.has(rawAv) ? rawAv : 'avatar_leo',
            rating,
            message: String(r.message || ''),
            status: 'approved' as const,
            created_at: String(r.created_at || ''),
            updated_at: String(r.updated_at || ''),
          };
        });
        const totalReviews = reviews.length;
        const averageRating = totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : 0;
        return jsonResponse({ reviews, averageRating, totalReviews, breakdown });
      }

      if (method === 'POST') {
        const limited = checkEdgeRateLimit(request, 'product-review', 20, 15 * 60 * 1000);
        if (limited) return limited;

        const b = await readJsonBody(request);
        const customerName = String(b.customer_name ?? b.customerName ?? '').trim();
        const avatarId = String(b.avatar_id ?? b.avatarId ?? '').trim();
        const message = String(b.message ?? '').trim();
        const ratingNum = Number(b.rating);
        const idempotencyKey =
          String(request.headers.get('X-Idempotency-Key') || b.idempotency_key || '').trim().slice(0, 120) || null;
        const allowedAvatarIds = new Set([
          'avatar_leo', 'avatar_maya', 'avatar_omar', 'avatar_layla', 'avatar_zoe',
          'avatar_6', 'avatar_7', 'avatar_8', 'avatar_9', 'avatar_10',
        ]);

        if (customerName.length < 2 || customerName.length > 80) {
          return jsonResponse({ error: 'Please enter your name (2–80 characters).' }, 400);
        }
        if (!allowedAvatarIds.has(avatarId)) {
          return jsonResponse({ error: 'Please select an avatar character.' }, 400);
        }
        if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
          return jsonResponse({ error: 'Please select a star rating between 1 and 5.' }, 400);
        }
        if (message.length < 5 || message.length > 1500) {
          return jsonResponse({ error: 'Please write your review (5–1500 characters).' }, 400);
        }

        if (idempotencyKey) {
          const existingDup = await db
            .prepare('SELECT id, product_id, customer_name, avatar_id, rating, message, status, created_at, updated_at FROM product_reviews WHERE idempotency_key = ?')
            .bind(idempotencyKey)
            .first<Record<string, unknown>>();
          if (existingDup) {
            return jsonResponse({ success: true, duplicate: true, review: existingDup }, 200);
          }
        }

        const recentDup = await db
          .prepare(`
            SELECT id, product_id, customer_name, avatar_id, rating, message, status, created_at, updated_at
            FROM product_reviews
            WHERE product_id = ? AND LOWER(customer_name) = LOWER(?) AND avatar_id = ? AND rating = ? AND message = ?
              AND created_at >= datetime('now', '-2 minutes')
            LIMIT 1
          `)
          .bind(productRow.id, customerName, avatarId, ratingNum, message)
          .first<Record<string, unknown>>();
        if (recentDup) {
          return jsonResponse({ success: true, duplicate: true, review: recentDup }, 200);
        }

        const inserted = await db
          .prepare(`
            INSERT INTO product_reviews (product_id, customer_name, avatar_id, rating, message, status, idempotency_key)
            VALUES (?, ?, ?, ?, ?, 'pending', ?)
          `)
          .bind(productRow.id, customerName, avatarId, ratingNum, message, idempotencyKey)
          .run();

        const reviewId = Number(inserted.meta.last_row_id);
        await Promise.all([
          createNotification(
            db,
            'new_review',
            `تقييم جديد بانتظار المراجعة — ${productRow.name}`,
            `${customerName} أضاف تقييم ${ratingNum}/5 نجوم لمنتج ${productRow.name}.`,
            `/admin/reviews?review=${reviewId}`
          ),
          logActivity(db, null, customerName, 'review_submitted', 'review', String(reviewId), `${productRow.name} (${ratingNum}/5)`),
        ]);

        const created = await db
          .prepare('SELECT id, product_id, customer_name, avatar_id, rating, message, status, created_at, updated_at FROM product_reviews WHERE id = ?')
          .bind(reviewId)
          .first<Record<string, unknown>>();
        return jsonResponse({ success: true, review: created }, 201);
      }
    }

    if (method === 'GET' && pathname.startsWith('/api/store/products/')) {
      const slug = decodeURIComponent(pathname.slice('/api/store/products/'.length));
      const row = await db
        .prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE p.slug = ? AND p.status = 'published' AND (c.id IS NULL OR c.is_visible = 1)
        `)
        .bind(slug)
        .first<Record<string, unknown>>();

      if (!row) {
        return jsonResponse({ error: 'Product not found' }, 404);
      }

      const productId = Number(row.id);
      const categoryId = row.category_id !== null && row.category_id !== undefined ? Number(row.category_id) : null;

      // Defer view counter increment via waitUntil on edge cache MISS only (cuts D1 writes by >95% under traffic)
      waitUntil(
        db
          .prepare('UPDATE products SET views_count = views_count + 1 WHERE id = ?')
          .bind(productId)
          .run()
          .catch(() => {})
      );
      row.views_count = Number(row.views_count || 0) + 1;

      const [product, relatedRes] = await Promise.all([
        hydrateProduct(db, row),
        db
          .prepare(`
            SELECT p.*, c.name as category_name, c.slug as category_slug
            FROM products p
            LEFT JOIN categories c ON c.id = p.category_id
            WHERE p.status = 'published' AND (c.id IS NULL OR c.is_visible = 1) AND p.id != ? AND (p.category_id IS ? OR p.is_best_seller = 1)
            ORDER BY CASE WHEN p.category_id IS ? THEN 0 ELSE 1 END, p.sales_count DESC
            LIMIT 4
          `)
          .bind(productId, categoryId, categoryId)
          .all<Record<string, unknown>>(),
      ]);

      const stripPublicCost = (p: Record<string, unknown>) => {
        const { cost_price: _hiddenCost, ...pub } = p;
        return pub;
      };
      const related = (await hydrateProducts(db, relatedRes.results || [])).map((p) =>
        stripPublicCost(p as unknown as Record<string, unknown>)
      );
      return jsonResponse(
        {
          product: stripPublicCost(product as unknown as Record<string, unknown>),
          related,
        },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (method === 'GET' && pathname.startsWith('/api/store/pages/')) {
      const slug = decodeURIComponent(pathname.slice('/api/store/pages/'.length));
      const page = await db.prepare('SELECT * FROM cms_pages WHERE slug = ?').bind(slug).first();
      if (!page) {
        return jsonResponse({ error: 'Page not found' }, 404);
      }
      return jsonResponse(page, 200, { 'Cache-Control': 'no-store, no-cache, must-revalidate' });
    }

    if (method === 'POST' && pathname === '/api/store/newsletter') {
      const limited = checkEdgeRateLimit(request, 'newsletter', 20, 15 * 60 * 1000);
      if (limited) return limited;
      const b = await readJsonBody(request);
      const email = String(b.email || '').trim().toLowerCase().slice(0, 180);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
      }
      await db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').bind(email).run();
      return jsonResponse({ success: true, message: 'Subscribed to 2b SAYS drop notifications.' });
    }

    if (method === 'POST' && pathname === '/api/store/coupons/validate') {
      const limited = checkEdgeRateLimit(request, 'coupon_validate', 40, 15 * 60 * 1000);
      if (limited) return limited;
      const b = await readJsonBody(request);
      const code = String(b.code || '').slice(0, 64);
      const items = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];
      if (items.length === 0 || items.length > 50) {
        return jsonResponse({ error: items.length === 0 ? 'Cart is empty.' : 'Too many items.' }, 400);
      }

      // Batched fetch (eliminates N+1 D1 queries per cart item)
      const uniqueIds = Array.from(
        new Set(items.map((it) => Number(it.productId)).filter((id) => Number.isInteger(id) && id > 0))
      );
      if (uniqueIds.length === 0) {
        return jsonResponse({ error: 'Cart is empty.' }, 400);
      }

      const ph = uniqueIds.map(() => '?').join(',');
      const [prodsRes, varsRes] = await db.batch([
        db
          .prepare(`SELECT id, category_id, regular_price, sale_price FROM products WHERE id IN (${ph}) AND status = 'published'`)
          .bind(...uniqueIds),
        db
          .prepare(`SELECT product_id, name, option_value, price_delta FROM product_variants WHERE product_id IN (${ph})`)
          .bind(...uniqueIds),
      ]);

      const prodMap = new Map<number, { id: number; category_id: number | null; regular_price: number; sale_price: number | null }>();
      for (const p of (prodsRes.results || []) as Array<{ id: number; category_id: number | null; regular_price: number; sale_price: number | null }>) {
        prodMap.set(Number(p.id), p);
      }
      const varMap = new Map<number, Array<{ name: string; option_value: string; price_delta: number }>>();
      for (const v of (varsRes.results || []) as Array<{ product_id: number; name: string; option_value: string; price_delta: number }>) {
        const list = varMap.get(Number(v.product_id)) || [];
        list.push(v);
        varMap.set(Number(v.product_id), list);
      }

      let subtotal = 0;
      const productIds: number[] = [];
      const categoryIds: Array<number | null> = [];

      for (const item of items) {
        const pid = Number(item.productId);
        const prod = prodMap.get(pid);
        if (!prod) continue;
        const qty = Math.max(1, Math.min(100, Math.floor(Number(item.quantity) || 1)));
        let unitPrice = prod.sale_price ?? prod.regular_price;
        const variantLabel = item.variantLabel ? String(item.variantLabel).trim() : '';
        if (variantLabel) {
          const matchedVar = (varMap.get(pid) || []).find(
            (v) => v.option_value === variantLabel || `${v.name}: ${v.option_value}` === variantLabel
          );
          if (matchedVar) unitPrice += Number(matchedVar.price_delta);
        }
        unitPrice = Math.max(0, roundMoney(unitPrice));
        subtotal += unitPrice * qty;
        productIds.push(prod.id);
        categoryIds.push(prod.category_id);
      }

      const result = await validateCouponForSubtotal(db, code, subtotal, productIds, categoryIds);
      if (!result.valid) {
        return jsonResponse({ error: result.error }, 400);
      }

      return jsonResponse({
        valid: true,
        code: result.coupon?.code,
        discountType: result.coupon?.discount_type,
        discountValue: result.coupon?.discount_value,
        discountAmount: result.discountAmount,
      });
    }

    if (method === 'POST' && pathname === '/api/store/upload-proof') {
      const limited = checkEdgeRateLimit(request, 'upload_proof', 20, 15 * 60 * 1000);
      if (limited) return limited;
      return await handleImageUpload(request, db, 'proofs', env);
    }

    if (method === 'POST' && pathname === '/api/store/orders') {
      const limited = checkEdgeRateLimit(request, 'create_order', 25, 15 * 60 * 1000);
      if (limited) return limited;

      const body = await readJsonBody(request);
      const customerName = String(body.customerName || '').trim().slice(0, 140);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const whatsapp = String(body.whatsapp || phone).trim().slice(0, 40);
      const governorate = String(body.governorate || '').trim().slice(0, 80);
      const city = String(body.city || '').trim().slice(0, 100);
      const address = String(body.address || '').trim().slice(0, 400);
      const notes = String(body.notes || '').trim().slice(0, 1000);
      const paymentMethod = body.paymentMethod === 'whatsapp' ? 'whatsapp' : null;
      const paymentPlan = body.paymentPlan === 'full_100' ? 'full_100' : 'deposit_50';
      const transactionRef = body.transactionRef ? String(body.transactionRef).trim().slice(0, 120) : null;
      const rawPaymentProofUrl = body.paymentProofUrl ? String(body.paymentProofUrl).trim() : null;
      const paymentProofUrl = rawPaymentProofUrl ? stripProofQuery(rawPaymentProofUrl) : null;
      const couponCode = body.couponCode ? String(body.couponCode).trim().toUpperCase().slice(0, 64) : null;
      const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim().slice(0, 128) : null;
      const itemsInput = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];

      if (!customerName || !phone || !governorate || !city || !address || !paymentMethod) {
        return jsonResponse({ error: 'Please complete all required customer and payment fields.' }, 400);
      }
      if (normalizePhoneDigits(phone).length < 8) {
        return jsonResponse({ error: 'Please enter a valid phone number.' }, 400);
      }
      if (itemsInput.length === 0 || itemsInput.length > 50) {
        return jsonResponse({ error: itemsInput.length === 0 ? 'Your cart is empty.' : 'Too many items in a single order.' }, 400);
      }
      if (paymentProofUrl && !isSafePaymentProofValue(paymentProofUrl)) {
        return jsonResponse({ error: 'Invalid payment proof URL.' }, 400);
      }

      const proofSecret = await getHmacSecret(env, db);

      if (idempotencyKey) {
        const existing = await db
          .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
          .bind(idempotencyKey)
          .first<Record<string, unknown>>();
        if (existing) {
          return jsonResponse({ order: sanitizePublicOrder(await hydrateOrder(db, existing, proofSecret)), duplicate: true });
        }
      }

      if (paymentProofUrl && paymentProofUrl.startsWith('/uploads/proofs/')) {
        const stolen = await db
          .prepare('SELECT order_number FROM orders WHERE payment_proof_url = ? LIMIT 1')
          .bind(paymentProofUrl)
          .first<{ order_number: string }>();
        if (stolen) {
          return jsonResponse(
            { error: 'This payment receipt file is already linked to another order. Please upload your own transfer receipt.' },
            400
          );
        }
      }

      let paymentProofHash: string | null = null;
      if (paymentProofUrl && paymentProofUrl.startsWith('/uploads/proofs/')) {
        const mediaId = paymentProofUrl.slice('/uploads/'.length);
        const media = await readMediaFromD1(db, mediaId);
        if (media) paymentProofHash = await sha256Hex(media.bytes);
      }
      const dupMatches: string[] = [];
      if (paymentProofHash) {
        const hashDup = await db
          .prepare("SELECT order_number FROM orders WHERE order_status != 'cancelled' AND payment_proof_hash = ? LIMIT 1")
          .bind(paymentProofHash)
          .first<{ order_number: string }>();
        if (hashDup) dupMatches.push(`matching receipt image (${hashDup.order_number})`);
      }
      if (transactionRef && transactionRef.length >= 4) {
        const refDup = await db
          .prepare("SELECT order_number FROM orders WHERE order_status != 'cancelled' AND LOWER(TRIM(transaction_ref)) = LOWER(TRIM(?)) LIMIT 1")
          .bind(transactionRef)
          .first<{ order_number: string }>();
        if (refDup) dupMatches.push(`matching transfer reference (${refDup.order_number})`);
      }
      const duplicateProofWarning =
        dupMatches.length > 0
          ? `Potential duplicate payment proof: ${dupMatches.join(' & ')}. Verify carefully before approving.`
          : null;

      const settings = await getStoreSettings(db);
      if (!settings.payment.whatsappEnabled) {
        return jsonResponse({ error: 'WhatsApp ordering is currently disabled.' }, 400);
      }

      // Batched product + variant fetch (eliminates N+1 queries during checkout)
      const uniqueProductIds = Array.from(
        new Set(itemsInput.map((it) => Number(it.productId)).filter((id) => Number.isInteger(id) && id > 0))
      );
      if (uniqueProductIds.length === 0) {
        return jsonResponse({ error: 'Invalid cart item quantity.' }, 400);
      }

      const ph = uniqueProductIds.map(() => '?').join(',');
      const [prodsRes, varsRes] = await db.batch([
        db
          .prepare(
            `SELECT p.id, p.name, p.sku, p.slug, p.category_id, p.regular_price, p.sale_price, p.stock_quantity, p.main_image, p.materials, p.short_description, p.full_description, c.slug AS category_slug, c.name AS category_name
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.id IN (${ph}) AND p.status = 'published'`
          )
          .bind(...uniqueProductIds),
        db
          .prepare(`SELECT product_id, name, option_value, price_delta, sku_suffix FROM product_variants WHERE product_id IN (${ph})`)
          .bind(...uniqueProductIds),
      ]);

      const prodMap = new Map<
        number,
        {
          id: number;
          name: string;
          sku: string;
          slug: string;
          category_id: number | null;
          category_slug: string | null;
          category_name: string | null;
          regular_price: number;
          sale_price: number | null;
          stock_quantity: number;
          main_image: string;
          materials: string | null;
          short_description: string | null;
          full_description: string | null;
        }
      >();
      for (const p of (prodsRes.results || []) as Array<{
        id: number;
        name: string;
        sku: string;
        slug: string;
        category_id: number | null;
        category_slug: string | null;
        category_name: string | null;
        regular_price: number;
        sale_price: number | null;
        stock_quantity: number;
        main_image: string;
        materials: string | null;
        short_description: string | null;
        full_description: string | null;
      }>) {
        prodMap.set(Number(p.id), p);
      }

      const varMap = new Map<number, Array<{ name: string; option_value: string; price_delta: number; sku_suffix?: string | null }>>();
      for (const v of (varsRes.results || []) as Array<{
        product_id: number;
        name: string;
        option_value: string;
        price_delta: number;
        sku_suffix?: string | null;
      }>) {
        const list = varMap.get(Number(v.product_id)) || [];
        list.push(v);
        varMap.set(Number(v.product_id), list);
      }

      let subtotal = 0;
      const requestedQtyByProduct = new Map<number, number>();
      const resolvedItems: Array<{
        productId: number;
        name: string;
        sku: string;
        slug: string;
        image: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        previousStock: number;
        categoryId: number | null;
      }> = [];

      for (const item of itemsInput) {
        const productId = Number(item.productId);
        const qty = Math.floor(Number(item.quantity));
        const variantLabel = item.variantLabel ? String(item.variantLabel).trim().slice(0, 120) : '';

        if (!productId || !Number.isFinite(qty) || qty < 1 || qty > 100) {
          return jsonResponse({ error: 'Invalid cart item quantity.' }, 400);
        }
        const prod = prodMap.get(productId);
        if (!prod) {
          return jsonResponse({ error: 'One or more products in your cart are no longer available.' }, 400);
        }
        const cumulativeQty = (requestedQtyByProduct.get(productId) || 0) + qty;
        if (prod.stock_quantity < cumulativeQty) {
          return jsonResponse(
            { error: `Insufficient stock for "${prod.name}". Available: ${prod.stock_quantity}.` },
            400
          );
        }
        requestedQtyByProduct.set(productId, cumulativeQty);

        let unitPrice = prod.sale_price !== null && prod.sale_price !== undefined ? prod.sale_price : prod.regular_price;
        if (variantLabel) {
          const matchedVar = (varMap.get(productId) || []).find(
            (v) => v.option_value === variantLabel || `${v.name}: ${v.option_value}` === variantLabel
          );
          if (matchedVar) unitPrice += Number(matchedVar.price_delta);
        }

        unitPrice = Math.max(0, roundMoney(unitPrice));
        const lineTotal = roundMoney(unitPrice * qty);
        subtotal += lineTotal;
        resolvedItems.push({
          productId,
          name: prod.name,
          sku: prod.sku,
          slug: prod.slug,
          image: prod.main_image || '',
          variantLabel,
          unitPrice,
          quantity: qty,
          lineTotal,
          previousStock: prod.stock_quantity,
          categoryId: prod.category_id,
        });
      }

      let discountAmount = 0;
      let appliedCouponId: number | null = null;
      let appliedCouponCode: string | null = null;

      if (couponCode) {
        const couponRes = await validateCouponForSubtotal(
          db,
          couponCode,
          subtotal,
          resolvedItems.map((i) => i.productId),
          resolvedItems.map((i) => i.categoryId)
        );
        if (!couponRes.valid) {
          return jsonResponse({ error: couponRes.error || 'Invalid coupon.' }, 400);
        }
        discountAmount = couponRes.discountAmount;
        appliedCouponId = couponRes.coupon?.id || null;
        appliedCouponCode = couponRes.coupon?.code || null;
      }

      const subtotalAfterDiscount = Math.max(0, subtotal - discountAmount);
      const shippingCost = computeShippingCost(governorate, subtotalAfterDiscount, settings);
      const totalAmount = subtotalAfterDiscount + shippingCost;

      // CRITICAL: Atomic conditional stock reservation BEFORE inserting order (prevents concurrent overselling!)
      const reservedStock: Array<{ productId: number; qty: number }> = [];
      for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
        const deductRes = await db
          .prepare(
            "UPDATE products SET stock_quantity = stock_quantity - ?, sales_count = sales_count + ?, updated_at = datetime('now') WHERE id = ? AND stock_quantity >= ?"
          )
          .bind(totalQty, totalQty, productId, totalQty)
          .run();

        if (!deductRes.meta.changes || deductRes.meta.changes < 1) {
          // Roll back any already-reserved items in this checkout
          if (reservedStock.length > 0) {
            await db.batch(
              reservedStock.map((r) =>
                db
                  .prepare(
                    "UPDATE products SET stock_quantity = stock_quantity + ?, sales_count = MAX(0, sales_count - ?), updated_at = datetime('now') WHERE id = ?"
                  )
                  .bind(r.qty, r.qty, r.productId)
              )
            );
          }
          const prodName = prodMap.get(productId)?.name || 'item';
          return jsonResponse(
            { error: `Insufficient stock for "${prodName}". Another customer just purchased the last available unit.` },
            409
          );
        }
        reservedStock.push({ productId, qty: totalQty });
      }

      const rollbackReservedStock = async () => {
        if (reservedStock.length === 0) return;
        try {
          await db.batch(
            reservedStock.map((r) =>
              db
                .prepare(
                  "UPDATE products SET stock_quantity = stock_quantity + ?, sales_count = MAX(0, sales_count - ?), updated_at = datetime('now') WHERE id = ?"
                )
                .bind(r.qty, r.qty, r.productId)
            )
          );
        } catch {
          // best-effort rollback
        }
      };

      // Upsert customer
      let customerId: number;
      try {
        const existingCustomer = await db
          .prepare('SELECT id FROM customers WHERE phone = ?')
          .bind(phone)
          .first<{ id: number }>();

        if (existingCustomer) {
          customerId = existingCustomer.id;
          await db
            .prepare(`
              UPDATE customers
              SET full_name = ?, whatsapp = ?, governorate = ?, city = ?, address = ?,
                  orders_count = orders_count + 1, total_spent = total_spent + ?, last_order_at = datetime('now')
              WHERE id = ?
            `)
            .bind(customerName, whatsapp, governorate, city, address, totalAmount, customerId)
            .run();
        } else {
          const custRes = await db
            .prepare(`
              INSERT INTO customers (full_name, phone, whatsapp, governorate, city, address, orders_count, total_spent, last_order_at)
              VALUES (?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
            `)
            .bind(customerName, phone, whatsapp, governorate, city, address, totalAmount)
            .run();
          customerId = Number(custRes.meta.last_row_id);
        }
      } catch (custErr) {
        console.error('Checkout customer upsert failed:', custErr);
        await rollbackReservedStock();
        return jsonResponse({ error: 'Unable to save customer profile.' }, 500);
      }

      const randSuffix = generateSecureTwoDigits();
      const orderNumber = `2BS-${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-6)}${randSuffix}`;
      const paymentStatus: PaymentStatus = 'pending';
      const orderStatus: OrderStatus = 'new';
      const amountDueNow = paymentPlan === 'full_100' ? totalAmount : Math.round(totalAmount * 0.5);
      const hasVoiceItem = resolvedItems.some((item) => {
        const prod = prodMap.get(item.productId);
        if (!prod) return false;
        return isVoiceEnabledProduct({
          ...prod,
          variants: varMap.get(item.productId) || [],
        });
      });
      const autoVoiceStatus: VoiceStatus = hasVoiceItem ? 'awaiting_audio' : 'not_needed';

      let orderId: number;
      try {
        const orderInsert = await db
          .prepare(`
            INSERT INTO orders (
              order_number, customer_id, customer_name, phone, whatsapp, governorate, city, address, notes,
              subtotal, discount_amount, coupon_code, shipping_cost, total_amount,
              payment_method, payment_plan, amount_due_now, payment_status, order_status,
              transaction_ref, payment_proof_url, payment_proof_hash, duplicate_proof_warning,
              voice_status, order_source, stock_deducted, idempotency_key
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'storefront', 1, ?)
          `)
          .bind(
            orderNumber,
            customerId,
            customerName,
            phone,
            whatsapp,
            governorate,
            city,
            address,
            notes,
            subtotal,
            discountAmount,
            appliedCouponCode,
            shippingCost,
            totalAmount,
            paymentMethod,
            paymentPlan,
            amountDueNow,
            paymentStatus,
            orderStatus,
            transactionRef,
            paymentProofUrl,
            paymentProofHash,
            duplicateProofWarning,
            autoVoiceStatus,
            idempotencyKey
          )
          .run();
        orderId = Number(orderInsert.meta.last_row_id);
      } catch (insertErr) {
        await rollbackReservedStock();
        if (idempotencyKey) {
          const existing = await db
            .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
            .bind(idempotencyKey)
            .first<Record<string, unknown>>();
          if (existing) {
            return jsonResponse({ order: sanitizePublicOrder(await hydrateOrder(db, existing, proofSecret)), duplicate: true });
          }
        }
        return jsonResponse(
          { error: insertErr instanceof Error ? insertErr.message : 'Unable to place order.' },
          400
        );
      }

      const batchStmts: D1PreparedStatement[] = [];
      const runningStock = new Map<number, number>();
      for (const item of resolvedItems) {
        const prevStock = runningStock.has(item.productId)
          ? runningStock.get(item.productId)!
          : item.previousStock;
        const newStock = Math.max(0, prevStock - item.quantity);
        runningStock.set(item.productId, newStock);

        batchStmts.push(
          db
            .prepare(`
              INSERT INTO order_items (
                order_id, product_id, product_name, product_sku, product_image, variant_label, unit_price, quantity, line_total
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .bind(
              orderId,
              item.productId,
              item.name,
              item.sku,
              item.image,
              item.variantLabel,
              item.unitPrice,
              item.quantity,
              item.lineTotal
            ),
          db
            .prepare(`
              INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id)
              VALUES (?, ?, ?, ?, 'Order Placed', ?)
            `)
            .bind(item.productId, -item.quantity, prevStock, newStock, orderNumber)
        );
        if (newStock <= 5) {
          batchStmts.push(
            db
              .prepare('INSERT INTO notifications (type, title, message, link) VALUES (?, ?, ?, ?)')
              .bind(
                'low_stock',
                'Low Stock Alert',
                `${item.name} (${item.sku}) has ${newStock} unit(s) left.`,
                `/admin/inventory?search=${encodeURIComponent(item.sku)}`
              )
          );
        }
      }

      batchStmts.push(
        db
          .prepare(`
            INSERT INTO payments (order_id, method, amount, transaction_ref, proof_url, status)
            VALUES (?, ?, ?, ?, ?, ?)
          `)
          .bind(orderId, paymentMethod, amountDueNow, transactionRef, paymentProofUrl, paymentStatus),
        db
          .prepare(`
            INSERT INTO order_tracking_events (order_id, status, note, actor_name)
            VALUES (?, ?, '', '2b SAYS System')
          `)
          .bind(orderId, orderStatus)
      );

      if (appliedCouponId) {
        batchStmts.push(db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').bind(appliedCouponId));
      }

      await db.batch(batchStmts);

      // Invalidate edge cache for catalog & purchased product pages so live stock reflects immediately
      await purgeStorefrontEdgeCache(
        urlObj.origin,
        resolvedItems.flatMap((i) => [
          `/api/store/products/${encodeURIComponent(i.slug)}`,
          `/product/${encodeURIComponent(i.slug)}`,
        ]),
        waitUntil
      );

      const planText = paymentPlan === 'full_100' ? '100% Full Payment' : '50% Deposit';
      await createNotification(
        db,
        'new_order',
        `New Order ${orderNumber}`,
        `${customerName} placed an order for ${totalAmount.toLocaleString()} EGP (${planText}) via ${paymentMethod.toUpperCase()}.`,
        `/admin/orders?order=${encodeURIComponent(orderNumber)}`
      );
      await logActivity(
        db,
        null,
        customerName,
        'order_created',
        'order',
        orderNumber,
        `Total: ${totalAmount} EGP (${planText}, ${paymentMethod})`
      );

      const createdRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<Record<string, unknown>>();
      if (!createdRow) {
        return jsonResponse({ error: 'Order created but could not be loaded.' }, 500);
      }
      return jsonResponse({ order: sanitizePublicOrder(await hydrateOrder(db, createdRow, proofSecret)) }, 201);
    }

    const orderPdfPostMatch = pathname.match(/^\/api\/store\/orders\/([^/]+)\/pdf$/);
    if (method === 'POST' && orderPdfPostMatch) {
      const limited = checkEdgeRateLimit(request, 'order_pdf', 30, 15 * 60 * 1000);
      if (limited) return limited;

      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return jsonResponse({ error: 'Order number and verification key are required.' }, 400);
      }

      const decodedOrder = safeDecodeParam(orderPdfPostMatch[1]);
      if (!decodedOrder) {
        return jsonResponse({ error: 'Invalid order number.' }, 400);
      }
      const orderNumber = decodedOrder.trim();
      const idempotencyKey = String(formData.get('idempotencyKey') || '').trim();
      const file = formData.get('file');

      if (!orderNumber || !idempotencyKey) {
        return jsonResponse({ error: 'Order number and verification key are required.' }, 400);
      }

      const row = await db
        .prepare('SELECT id, order_number, idempotency_key FROM orders WHERE UPPER(order_number) = UPPER(?)')
        .bind(orderNumber)
        .first<{ id: number; order_number: string; idempotency_key: string | null }>();

      if (!row || !row.idempotency_key || !timingSafeEqualStrings(row.idempotency_key, idempotencyKey)) {
        return jsonResponse({ error: 'Unauthorized report upload.' }, 403);
      }

      if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
        return jsonResponse({ error: 'Missing PDF file payload.' }, 400);
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length < 16) {
        return jsonResponse({ error: 'Missing PDF file payload.' }, 400);
      }
      if (bytes.length > 12 * 1024 * 1024) {
        return jsonResponse({ error: 'PDF exceeds 12MB limit.' }, 400);
      }
      if (bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
        return jsonResponse({ error: 'Invalid PDF file format.' }, 400);
      }

      const safeOrderNumber = row.order_number.replace(/[^A-Za-z0-9-_]/g, '');
      const filename = `2b-SAYS-Order-${safeOrderNumber}.pdf`;
      await saveMediaToD1(db, `reports/${filename}`, 'reports', filename, 'application/pdf', bytes);

      const pdfReportUrl = `/api/admin/orders/${row.id}/pdf`;
      await db
        .prepare("UPDATE orders SET pdf_report_url = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(pdfReportUrl, row.id)
        .run();

      return jsonResponse({ pdf_report_url: pdfReportUrl });
    }

    if (method === 'GET' && pathname.startsWith('/api/store/orders/track/')) {
      const limited = checkEdgeRateLimit(request, 'track_order', 60, 15 * 60 * 1000);
      if (limited) return limited;

      const orderNumber = decodeURIComponent(pathname.slice('/api/store/orders/track/'.length)).trim();
      const phone = (urlObj.searchParams.get('phone') || '').trim();
      if (!orderNumber || !phone) {
        return jsonResponse({ error: 'Order number and phone number are required.' }, 400);
      }

      const row = await db
        .prepare('SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?)')
        .bind(orderNumber)
        .first<Record<string, unknown>>();

      const queryDigits = normalizePhoneDigits(phone);
      const rowPhone = row ? String(row.phone || '') : '';
      const phoneMatches =
        Boolean(row) &&
        (rowPhone === phone || (queryDigits.length >= 8 && normalizePhoneDigits(rowPhone) === queryDigits));

      if (!row || !phoneMatches) {
        return jsonResponse({ error: 'No matching order found. Verify your order number and phone.' }, 404);
      }

      const proofSecret = await getHmacSecret(env, db);
      const hydrated = await hydrateOrder(db, row, proofSecret);
      return jsonResponse(sanitizePublicOrder(hydrated));
    }

    const storeProofResubmitMatch = pathname.match(/^\/api\/store\/orders\/([^/]+)\/payment-proof$/);
    if (method === 'POST' && storeProofResubmitMatch) {
      const limited = checkEdgeRateLimit(request, 'resubmit_proof', 20, 15 * 60 * 1000);
      if (limited) return limited;

      const orderNumber = decodeURIComponent(storeProofResubmitMatch[1]).trim();
      const b = await readJsonBody(request);
      const phone = String(b.phone || '').trim();
      const rawPaymentProofUrl = b.paymentProofUrl ? String(b.paymentProofUrl).trim() : null;
      const paymentProofUrl = rawPaymentProofUrl ? stripProofQuery(rawPaymentProofUrl) : null;
      const transactionRef = b.transactionRef ? String(b.transactionRef).trim().slice(0, 120) : null;

      if (!orderNumber || !phone) {
        return jsonResponse({ error: 'Order number and phone number are required.' }, 400);
      }
      if (!paymentProofUrl && !transactionRef) {
        return jsonResponse({ error: 'Please upload a payment receipt or enter a transaction reference.' }, 400);
      }
      if (paymentProofUrl && !isSafePaymentProofValue(paymentProofUrl)) {
        return jsonResponse({ error: 'Invalid payment proof file.' }, 400);
      }

      const row = await db
        .prepare('SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?)')
        .bind(orderNumber)
        .first<Record<string, unknown>>();
      const queryDigits = normalizePhoneDigits(phone);
      const rowPhone = row ? String(row.phone || '') : '';
      const phoneMatches =
        Boolean(row) &&
        (rowPhone === phone || (queryDigits.length >= 8 && normalizePhoneDigits(rowPhone) === queryDigits));

      if (!row || !phoneMatches) {
        return jsonResponse({ error: 'No matching order found. Verify your order number and phone.' }, 404);
      }

      const curOrderStatus = String(row.order_status || '');
      const curPaymentStatus = String(row.payment_status || '');
      if (['cancelled', 'refunded', 'delivered'].includes(curOrderStatus)) {
        return jsonResponse({ error: 'Payment proof cannot be updated for closed or delivered orders.' }, 400);
      }
      if (!['pending', 'rejected'].includes(curPaymentStatus)) {
        return jsonResponse({ error: 'A payment proof is already verified or pending review for this order.' }, 400);
      }

      const orderId = Number(row.id);
      if (paymentProofUrl && paymentProofUrl.startsWith('/uploads/proofs/')) {
        const stolen = await db
          .prepare('SELECT order_number FROM orders WHERE id != ? AND payment_proof_url = ? LIMIT 1')
          .bind(orderId, paymentProofUrl)
          .first<{ order_number: string }>();
        if (stolen) {
          return jsonResponse(
            { error: 'This payment receipt file is already linked to another order. Please upload your own transfer receipt.' },
            400
          );
        }
      }

      const nextOrderStatus = ['new', 'pending_payment'].includes(curOrderStatus)
        ? 'payment_pending_verification'
        : curOrderStatus;
      const nextProofUrl = paymentProofUrl || (row.payment_proof_url ? String(row.payment_proof_url) : null);
      const nextTxRef = transactionRef || (row.transaction_ref ? String(row.transaction_ref) : null);
      let nextProofHash = row.payment_proof_hash ? String(row.payment_proof_hash) : null;
      if (paymentProofUrl && paymentProofUrl.startsWith('/uploads/proofs/')) {
        const media = await readMediaFromD1(db, paymentProofUrl.slice('/uploads/'.length));
        if (media) nextProofHash = await sha256Hex(media.bytes);
      }

      const dupMatches: string[] = [];
      if (nextProofHash) {
        const hashDup = await db
          .prepare("SELECT order_number FROM orders WHERE id != ? AND order_status != 'cancelled' AND payment_proof_hash = ? LIMIT 1")
          .bind(orderId, nextProofHash)
          .first<{ order_number: string }>();
        if (hashDup) dupMatches.push(`matching receipt image (${hashDup.order_number})`);
      }
      if (nextTxRef && nextTxRef.length >= 4) {
        const refDup = await db
          .prepare("SELECT order_number FROM orders WHERE id != ? AND order_status != 'cancelled' AND LOWER(TRIM(transaction_ref)) = LOWER(TRIM(?)) LIMIT 1")
          .bind(orderId, nextTxRef)
          .first<{ order_number: string }>();
        if (refDup) dupMatches.push(`matching transfer reference (${refDup.order_number})`);
      }
      const dupWarning =
        dupMatches.length > 0
          ? `Potential duplicate payment proof: ${dupMatches.join(' & ')}. Verify carefully before approving.`
          : null;

      await db.batch([
        db
          .prepare(
            "UPDATE orders SET payment_proof_url = ?, payment_proof_hash = ?, duplicate_proof_warning = ?, transaction_ref = ?, payment_status = 'pending_verification', order_status = ?, updated_at = datetime('now') WHERE id = ?"
          )
          .bind(nextProofUrl, nextProofHash, dupWarning, nextTxRef, nextOrderStatus, orderId),
        db
          .prepare(
            "UPDATE payments SET proof_url = COALESCE(?, proof_url), transaction_ref = COALESCE(?, transaction_ref), status = 'pending_verification' WHERE order_id = ?"
          )
          .bind(paymentProofUrl, transactionRef, orderId),
        db
          .prepare('INSERT INTO order_tracking_events (order_id, status, note, actor_name) VALUES (?, ?, ?, ?)')
          .bind(
            orderId,
            nextOrderStatus,
            transactionRef
              ? `إعادة رفع إيصال التحويل للمراجعة (مرجع: ${transactionRef})`
              : 'إعادة رفع إيصال التحويل للمراجعة',
            String(row.customer_name || 'Customer')
          ),
        db
          .prepare('INSERT INTO notifications (type, title, message, link) VALUES (?, ?, ?, ?)')
          .bind(
            'payment_proof_resubmitted',
            `Payment Proof Resubmitted (${String(row.order_number)})`,
            `${String(row.customer_name || 'Customer')} uploaded a replacement payment proof for review.`,
            `/admin/orders?order=${encodeURIComponent(String(row.order_number))}`
          ),
      ]);

      await logActivity(
        db,
        null,
        String(row.customer_name || 'Customer'),
        'payment_proof_resubmitted',
        'order',
        String(row.order_number),
        `Customer resubmitted payment proof${transactionRef ? ` (Ref: ${transactionRef})` : ''}`
      );

      const proofSecret = await getHmacSecret(env, db);
      const updatedRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<Record<string, unknown>>();
      const hydrated = updatedRow ? await hydrateOrder(db, updatedRow, proofSecret) : null;
      return jsonResponse({ order: hydrated ? sanitizePublicOrder(hydrated) : null });
    }

    // ==========================================
    // ADMIN AUTHENTICATION & SETUP
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/auth/status') {
      const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
      const envPasscodeConfigured = Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim());
      return jsonResponse({
        needsSetup: !envPasscodeConfigured && (countRow?.cnt || 0) === 0,
        envPasscodeConfigured,
      });
    }

    if (method === 'POST' && pathname === '/api/admin/auth/setup') {
      const limited = checkEdgeRateLimit(request, 'auth_setup', 10, 15 * 60 * 1000);
      if (limited) return limited;

      if (env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim()) {
        return jsonResponse({ error: 'Admin access is managed by environment passcode.' }, 403);
      }
      const existingCount = await db.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
      if ((existingCount?.cnt || 0) > 0) {
        return jsonResponse({ error: 'Admin account already initialized.' }, 403);
      }

      const b = await readJsonBody(request);
      const name = String(b.name || 'Ahmed').trim();
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Please provide a valid admin email.' }, 400);
      }
      if (password.length < MIN_ADMIN_PASSWORD_LEN) {
        return jsonResponse({ error: 'Password must be at least 8 characters.' }, 400);
      }
      if (password.length > MAX_ADMIN_PASSWORD_LEN) {
        return jsonResponse({ error: 'Password cannot exceed 128 characters.' }, 400);
      }

      const hash = await hashPassword(password);
      const res = await db
        .prepare(
          "INSERT INTO users (email, name, password_hash, role, is_active, last_login_at) VALUES (?, ?, ?, 'super_admin', 1, datetime('now'))"
        )
        .bind(email, name || 'Super Admin', hash)
        .run();

      const id = Number(res.meta.last_row_id);
      const user = {
        id,
        email,
        name: name || 'Super Admin',
        role: 'super_admin' as AdminRole,
        custom_role_id: null as string | null,
        permission_overrides: { granted: [], revoked: [] },
        permissions: [...ALL_PERMISSION_KEYS],
      };
      const secret = await getHmacSecret(env, db);
      const token = await signAuthToken(user, secret);
      await logActivity(db, id, user.name, 'admin_bootstrap', 'user', String(id), 'Initial Super Admin claimed');
      await logSecurityAuditD1(db, id, user.name, 'admin_login', 'user', email, 'Initial Super Admin bootstrap login', 'info');

      return jsonResponse({ token, user }, 201);
    }

    if (method === 'POST' && pathname === '/api/admin/auth/login') {
      const limited = checkEdgeRateLimit(request, 'auth_login', 20, 15 * 60 * 1000);
      if (limited) return limited;

      const b = await readJsonBody(request);
      const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
      const password = String(b.password || '');

      if (password.length > MAX_ADMIN_PASSWORD_LEN) {
        return jsonResponse({ error: 'Password cannot exceed 128 characters.' }, 400);
      }

      const lockoutRetrySec = email ? checkAccountLockoutD1(email) : 0;
      if (lockoutRetrySec > 0) {
        return jsonResponse(
          { error: 'Too many failed login attempts for this account. Please wait 10 minutes and try again.' },
          429,
          { 'Retry-After': String(lockoutRetrySec) }
        );
      }

      // Optional Cloudflare Pages Secret passcode fallback
      if (
        env.ADMIN_PASSCODE &&
        env.ADMIN_PASSCODE.trim() &&
        password &&
        timingSafeEqualStrings(password, env.ADMIN_PASSCODE.trim()) &&
        !email
      ) {
        const superUser = await db
          .prepare("SELECT id, email, name, role, is_active FROM users WHERE role = 'super_admin' AND is_active = 1 ORDER BY id ASC LIMIT 1")
          .first<{ id: number; email: string; name: string; role: AdminRole; is_active: number }>();
        const user = superUser
          ? {
              id: superUser.id,
              email: superUser.email,
              name: superUser.name,
              role: superUser.role,
              custom_role_id: null as string | null,
              permission_overrides: { granted: [], revoked: [] },
              permissions: [...ALL_PERMISSION_KEYS],
            }
          : {
              id: 0,
              email: 'owner@2bsays.com',
              name: 'Store Owner',
              role: 'super_admin' as AdminRole,
              custom_role_id: null as string | null,
              permission_overrides: { granted: [], revoked: [] },
              permissions: [...ALL_PERMISSION_KEYS],
            };
        const secret = await getHmacSecret(env, db);
        const token = await signAuthToken(user, secret);
        await logSecurityAuditD1(db, user.id, user.name, 'admin_login', 'user', user.email, 'Signed in via owner passcode', 'info');
        return jsonResponse({ token, user });
      }

      const userRow = await db
        .prepare('SELECT id, email, name, password_hash, role, custom_role_id, permission_overrides_json, is_active FROM users WHERE LOWER(email) = ?')
        .bind(email)
        .first<{
          id: number;
          email: string;
          name: string;
          password_hash: string;
          role: AdminRole;
          custom_role_id?: string | null;
          permission_overrides_json?: string | null;
          is_active: number;
        }>();

      const passwordMatches = userRow
        ? await verifyPassword(password, userRow.password_hash)
        : (await verifyPassword(password, DUMMY_PBKDF2_HASH), false);

      if (!userRow || !passwordMatches) {
        const failState = recordAccountLoginFailureD1(email);
        await logSecurityAuditD1(db, null, email || 'Unknown', 'login_failed', 'auth', email || 'unknown', 'Failed admin sign-in attempt', 'warning');
        if (failState.locked) {
          await logSecurityAuditD1(
            db,
            userRow?.id ?? null,
            email || 'Unknown',
            'account_locked',
            'auth',
            email || 'unknown',
            `Account temporarily locked after ${failState.failures} consecutive failed sign-in attempts`,
            'critical'
          );
          return jsonResponse(
            { error: 'Too many failed login attempts for this account. Please wait 10 minutes and try again.' },
            429,
            { 'Retry-After': String(failState.retryAfterSec) }
          );
        }
        return jsonResponse({ error: 'Invalid email or password.' }, 401);
      }
      if (!userRow.is_active) {
        await logSecurityAuditD1(db, userRow.id, userRow.name, 'login_failed', 'user', userRow.email, 'Blocked sign-in for disabled account', 'warning');
        return jsonResponse({ error: 'This staff account has been disabled.' }, 403);
      }
      clearAccountLoginFailuresD1(email);

      await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").bind(userRow.id).run();
      const customRoles = userRow.custom_role_id ? await loadCustomRolesFromD1(db) : [];
      const overrides = parsePermissionOverridesJson(userRow.permission_overrides_json);
      const effectivePermissions = resolveEffectivePermissions(
        userRow.role,
        userRow.custom_role_id || null,
        overrides,
        customRoles
      );
      const user = {
        id: userRow.id,
        email: userRow.email,
        name: userRow.name,
        role: userRow.role,
        custom_role_id: userRow.custom_role_id || null,
        permission_overrides: overrides,
        permissions: effectivePermissions,
      };
      const secret = await getHmacSecret(env, db);
      const token = await signAuthToken(user, secret);
      await logActivity(db, user.id, user.name, 'admin_login', 'user', String(user.id), 'Signed in to Admin Dashboard');
      await logSecurityAuditD1(db, user.id, user.name, 'admin_login', 'user', user.email, `Signed in (${user.custom_role_id || user.role})`, 'info');

      return jsonResponse({ token, user });
    }

    if (method === 'POST' && pathname === '/api/admin/auth/logout') {
      const auth = await authenticateAdminRequest(request, env, db);
      if (!('error' in auth) && auth.user.id > 0) {
        await db
          .prepare('UPDATE users SET session_revoked_at = ? WHERE id = ?')
          .bind(Date.now(), auth.user.id)
          .run()
          .catch(() => {});
      }
      return jsonResponse({ success: true });
    }

    if (method === 'GET' && pathname === '/api/admin/auth/me') {
      const auth = await authenticateAdminRequest(request, env, db);
      if ('error' in auth) return auth.error;
      return jsonResponse({
        user: {
          id: auth.user.id,
          email: auth.user.email,
          name: auth.user.name,
          role: auth.user.role,
          custom_role_id: auth.user.custom_role_id,
          permission_overrides: auth.user.permission_overrides,
          permissions: auth.user.permissions,
        },
      });
    }

    // ==========================================
    // ADMIN OVERVIEW & NOTIFICATIONS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/overview') {
      const auth = await authenticateAdminRequest(request, env, db, 'overview.view');
      if ('error' in auth) return auth.error;

      const [
        allOrdersRes,
        productsStats,
        customersCountRow,
        pendingReviewsRow,
        recentOrdersRes,
        bestSellingRes,
        lowStockAlertsRes,
        activitiesRes,
      ] = await db.batch([
        db.prepare(`
          SELECT total_amount, amount_due_now, payment_plan, payment_status, order_status,
                 cod_settled, refunded_amount, refund_status, created_at
          FROM orders
        `),
        db.prepare(`
          SELECT
            COUNT(*) as totalProducts,
            SUM(CASE WHEN stock_quantity <= 0 THEN 1 ELSE 0 END) as outOfStockProducts,
            SUM(CASE WHEN stock_quantity > 0 AND stock_quantity <= low_stock_threshold THEN 1 ELSE 0 END) as lowStockProducts
          FROM products
        `),
        db.prepare('SELECT COUNT(*) as totalCustomers FROM customers'),
        db.prepare("SELECT COUNT(*) as pendingReviews FROM product_reviews WHERE status = 'pending'"),
        db.prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 6'),
        db.prepare(`
          SELECT id, name, sku, main_image, regular_price, sale_price, stock_quantity, sales_count
          FROM products ORDER BY sales_count DESC, id ASC LIMIT 5
        `),
        db.prepare(`
          SELECT id, name, sku, stock_quantity, low_stock_threshold, main_image
          FROM products WHERE stock_quantity <= low_stock_threshold ORDER BY stock_quantity ASC LIMIT 6
        `),
        db.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC, id DESC LIMIT 10'),
      ]);

      const orderRows = (allOrdersRes.results || []) as Array<Record<string, unknown>>;
      let totalSales = 0;
      let paidRevenue = 0;
      let newOrders = 0;
      let processingOrders = 0;
      let completedOrders = 0;
      let cancelledOrders = 0;
      const fourteenDaysAgo = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
      const dayMap = new Map<string, { day: string; orders: number; revenue: number }>();

      for (const o of orderRows) {
        const fin = computeOrderFinancialsRow(o);
        const st = String(o.order_status || '');
        if (fin.isActive) {
          totalSales = roundMoney(totalSales + fin.netOrderSales);
          paidRevenue = roundMoney(paidRevenue + fin.collectedCash);
        }
        if (['new', 'pending_payment', 'payment_pending_verification'].includes(st)) newOrders++;
        else if (['paid', 'processing', 'ready_for_shipping', 'shipped', 'out_for_delivery'].includes(st))
          processingOrders++;
        else if (st === 'delivered') completedOrders++;
        else if (['cancelled', 'refunded'].includes(st)) cancelledOrders++;

        const day = String(o.created_at || '').slice(0, 10);
        if (day >= fourteenDaysAgo) {
          const entry = dayMap.get(day) || { day, orders: 0, revenue: 0 };
          entry.orders += 1;
          if (fin.isActive) entry.revenue = roundMoney(entry.revenue + fin.netOrderSales);
          dayMap.set(day, entry);
        }
      }

      const ps = (productsStats.results?.[0] || {}) as Record<string, unknown>;
      const cc = (customersCountRow.results?.[0] || {}) as Record<string, unknown>;
      const pr = (pendingReviewsRow.results?.[0] || {}) as Record<string, unknown>;
      const proofSecret = await getHmacSecret(env, db);
      const recentOrders = await hydrateOrders(
        db,
        (recentOrdersRes.results || []) as Array<Record<string, unknown>>,
        proofSecret
      );
      const chartSeries = Array.from(dayMap.values()).sort((a, b) => a.day.localeCompare(b.day));

      const prunedNotifs = await pruneAndFetchNotificationsD1(db, 100);
      const notifSummary = buildNotificationsPayload(prunedNotifs, auth.user.permissions, 30);

      return jsonResponse(
        redactOverviewForPermissions(
          {
            kpis: {
              totalSales,
              paidRevenue,
              totalOrders: orderRows.length,
              newOrders,
              processingOrders,
              completedOrders,
              cancelledOrders,
              totalProducts: Number(ps.totalProducts || 0),
              outOfStockProducts: Number(ps.outOfStockProducts || 0),
              lowStockProducts: Number(ps.lowStockProducts || 0),
              totalCustomers: Number(cc.totalCustomers || 0),
              pendingReviews: Number(pr.pendingReviews || 0),
            },
            chartSeries,
            recentOrders: recentOrders as unknown as SharedOrder[],
            bestSellingProducts: bestSellingRes.results || [],
            lowStockAlerts: lowStockAlertsRes.results || [],
            recentActivities: activitiesRes.results || [],
            notifications: notifSummary.notifications,
            unreadNotificationsCount: notifSummary.unreadCount,
          },
          auth.user.permissions
        )
      );
    }

    if (method === 'GET' && pathname === '/api/admin/notifications') {
      const auth = await authenticateAdminRequest(request, env, db, 'overview.notifications');
      if ('error' in auth) return auth.error;
      const pruned = await pruneAndFetchNotificationsD1(db, 120);
      return jsonResponse(buildNotificationsPayload(pruned, auth.user.permissions, 50));
    }

    if (method === 'POST' && pathname === '/api/admin/notifications/read') {
      const auth = await authenticateAdminRequest(request, env, db, 'overview.notifications');
      if ('error' in auth) return auth.error;
      const b = await readJsonBody(request);
      const singleId = b.id !== undefined && b.id !== null ? Number(b.id) : null;
      const desiredRead = b.isRead === false ? 0 : 1;
      const categoryFilter = typeof b.category === 'string' && b.category !== 'all' ? b.category : null;

      const pruned = await pruneAndFetchNotificationsD1(db, 150);
      const targetIds: number[] = [];
      if (singleId && Number.isFinite(singleId)) {
        const match = pruned.find((n) => n.id === singleId);
        if (match && canViewNotification(match, auth.user.permissions)) {
          targetIds.push(match.id);
        }
      } else {
        for (const n of pruned) {
          if (!canViewNotification(n, auth.user.permissions)) continue;
          if (categoryFilter && getNotificationCategory(n.type, n.link) !== categoryFilter) continue;
          if (n.is_read !== desiredRead) targetIds.push(n.id);
        }
      }

      if (targetIds.length > 0) {
        const updateStmts: D1PreparedStatement[] = [];
        for (let i = 0; i < targetIds.length; i += 80) {
          const chunk = targetIds.slice(i, i + 80);
          const ph = chunk.map(() => '?').join(', ');
          updateStmts.push(
            db.prepare(`UPDATE notifications SET is_read = ? WHERE id IN (${ph})`).bind(desiredRead, ...chunk)
          );
        }
        await db.batch(updateStmts);
      }

      const targetSet = new Set(targetIds);
      const updated = pruned.map((n) => (targetSet.has(n.id) ? { ...n, is_read: desiredRead } : n));
      return jsonResponse({ success: true, ...buildNotificationsPayload(updated, auth.user.permissions, 50) });
    }

    const notifDeleteMatch = pathname.match(/^\/api\/admin\/notifications\/(\d+)$/);
    if (method === 'DELETE' && notifDeleteMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'overview.notifications');
      if ('error' in auth) return auth.error;
      const notifId = Number(notifDeleteMatch[1]);
      const pruned = await pruneAndFetchNotificationsD1(db, 150);
      const target = pruned.find((n) => n.id === notifId);
      if (target && canViewNotification(target, auth.user.permissions)) {
        await db.prepare('DELETE FROM notifications WHERE id = ?').bind(notifId).run();
      }
      const remaining = pruned.filter((n) => !(n.id === notifId && target && canViewNotification(target, auth.user.permissions)));
      return jsonResponse({ success: true, ...buildNotificationsPayload(remaining, auth.user.permissions, 50) });
    }

    if (method === 'DELETE' && pathname === '/api/admin/notifications') {
      const auth = await authenticateAdminRequest(request, env, db, 'overview.notifications');
      if ('error' in auth) return auth.error;
      const scope = (urlObj.searchParams.get('scope') || 'read').toLowerCase();
      const pruned = await pruneAndFetchNotificationsD1(db, 150);
      const toDelete = pruned
        .filter((n) => {
          if (!canViewNotification(n, auth.user.permissions)) return false;
          if (scope === 'all') return true;
          return Boolean(n.is_read);
        })
        .map((n) => n.id);
      if (toDelete.length > 0) {
        const delStmts: D1PreparedStatement[] = [];
        for (let i = 0; i < toDelete.length; i += 80) {
          const chunk = toDelete.slice(i, i + 80);
          const ph = chunk.map(() => '?').join(', ');
          delStmts.push(db.prepare(`DELETE FROM notifications WHERE id IN (${ph})`).bind(...chunk));
        }
        await db.batch(delStmts);
      }
      const delSet = new Set(toDelete);
      const remaining = pruned.filter((n) => !delSet.has(n.id));
      return jsonResponse({ success: true, ...buildNotificationsPayload(remaining, auth.user.permissions, 50) });
    }

    // ==========================================
    // ADMIN IMAGE UPLOAD
    // ==========================================

    if (method === 'POST' && pathname === '/api/admin/upload') {
      const limited = checkEdgeRateLimit(request, 'admin_upload', 60, 15 * 60 * 1000);
      if (limited) return limited;
      const auth = await authenticateAdminRequest(request, env, db, [
        'products.media_upload',
        'products.create',
        'products.edit',
        'categories.create',
        'categories.edit',
        'homepage.edit',
        'cms.edit',
        'settings.edit',
        'settings.payment_config',
        'finance.expenses.create',
        'finance.expenses.edit',
      ]);
      if ('error' in auth) return auth.error;
      return await handleImageUpload(request, db, 'products');
    }

    // ==========================================
    // ADMIN PRODUCTS MANAGEMENT
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/products') {
      const auth = await authenticateAdminRequest(request, env, db, [
        'products.view',
        'orders.create',
        'inventory.view',
        'coupons.view',
      ]);
      if ('error' in auth) return auth.error;

      const search = urlObj.searchParams.get('search')?.trim() || '';
      const categoryId = urlObj.searchParams.get('categoryId');
      const status = urlObj.searchParams.get('status');

      const where: string[] = ['1=1'];
      const params: Array<string | number> = [];

      if (search) {
        where.push('(p.name LIKE ? OR p.sku LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }
      if (categoryId && categoryId !== 'all') {
        where.push('p.category_id = ?');
        params.push(Number(categoryId));
      }
      if (status && status !== 'all') {
        where.push('p.status = ?');
        params.push(status);
      }

      const rowsRes = await db
        .prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE ${where.join(' AND ')}
          ORDER BY p.updated_at DESC, p.id DESC
        `)
        .bind(...params)
        .all<Record<string, unknown>>();

      const hydrated = await hydrateProducts(db, rowsRes.results || []);
      return jsonResponse(
        hydrated.map((p) => redactProductForPermissions(p as unknown as SharedProduct, auth.user.permissions))
      );
    }

    if (method === 'POST' && pathname === '/api/admin/products/bulk') {
      const auth = await authenticateAdminRequest(request, env, db, ['products.edit', 'products.delete']);
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
      const action = String(b.action || '');
      if (action === 'delete' && !hasPermission(auth.user.permissions, 'products.delete')) {
        return jsonResponse({ error: 'Insufficient permissions to delete products.' }, 403);
      }
      if (action !== 'delete' && !hasPermission(auth.user.permissions, 'products.edit')) {
        return jsonResponse({ error: 'Insufficient permissions to edit products.' }, 403);
      }
      if (ids.length === 0) return jsonResponse({ error: 'No products selected.' }, 400);
      if (!['publish', 'hide', 'approve_live', 'delete'].includes(action)) {
        return jsonResponse({ error: 'Invalid bulk action.' }, 400);
      }

      const stmts: D1PreparedStatement[] = [];
      const ID_CHUNK = 80;
      for (let i = 0; i < ids.length; i += ID_CHUNK) {
        const chunk = ids.slice(i, i + ID_CHUNK);
        const placeholders = chunk.map(() => '?').join(',');
        if (action === 'publish') {
          stmts.push(
            db
              .prepare(`UPDATE products SET status = 'published', updated_at = datetime('now') WHERE id IN (${placeholders})`)
              .bind(...chunk)
          );
        } else if (action === 'hide') {
          stmts.push(
            db
              .prepare(`UPDATE products SET status = 'hidden', updated_at = datetime('now') WHERE id IN (${placeholders})`)
              .bind(...chunk)
          );
        } else if (action === 'approve_live') {
          stmts.push(
            db
              .prepare(
                `UPDATE products SET is_demo = 0, status = 'published', updated_at = datetime('now') WHERE id IN (${placeholders})`
              )
              .bind(...chunk)
          );
        } else if (action === 'delete') {
          stmts.push(db.prepare(`DELETE FROM products WHERE id IN (${placeholders})`).bind(...chunk));
        }
      }

      let deletedProductsMeta: Array<{ sku?: string | null; name?: string | null }> = [];
      if (action === 'delete') {
        for (let i = 0; i < ids.length; i += 80) {
          const chunk = ids.slice(i, i + 80);
          const placeholders = chunk.map(() => '?').join(', ');
          const metaRes = await db
            .prepare(`SELECT sku, name FROM products WHERE id IN (${placeholders})`)
            .bind(...chunk)
            .all<{ sku: string; name: string }>();
          deletedProductsMeta = deletedProductsMeta.concat(metaRes.results || []);
        }
      }

      if (stmts.length > 0) {
        await db.batch(stmts);
      }

      if (action === 'delete' && deletedProductsMeta.length > 0) {
        await deleteNotificationsForProductsD1(db, deletedProductsMeta);
      }

      await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
      await logActivity(db, auth.user.id, auth.user.name, `bulk_${action}`, 'product', ids.join(','), `${ids.length} products`);
      return jsonResponse({ success: true });
    }

    if (method === 'POST' && pathname === '/api/admin/products') {
      const auth = await authenticateAdminRequest(request, env, db, 'products.create');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const name = String(b.name || '').trim();
      const sku = String(b.sku || '').trim();
      if (!name || !sku) {
        return jsonResponse({ error: 'Product name and SKU are required.' }, 400);
      }

      const skuExists = await db.prepare('SELECT id FROM products WHERE LOWER(sku) = LOWER(?)').bind(sku).first();
      if (skuExists) {
        return jsonResponse({ error: 'A product with this SKU already exists.' }, 400);
      }

      const baseSlug = slugify(String(b.slug || name));
      const slugExists = await db.prepare('SELECT id FROM products WHERE slug = ?').bind(baseSlug).first();
      const slug = slugExists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

      const regularPrice = parseNumericInput(b.regular_price);
      const salePrice =
        b.sale_price !== null && b.sale_price !== '' && b.sale_price !== undefined ? parseNumericInput(b.sale_price) : null;
      if (!Number.isFinite(regularPrice) || regularPrice < 0 || regularPrice > MAX_MONEY_AMOUNT) {
        return jsonResponse({ error: 'Valid regular price is required.' }, 400);
      }
      if (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > MAX_MONEY_AMOUNT)) {
        return jsonResponse({ error: 'Invalid sale price.' }, 400);
      }
      if (salePrice !== null && salePrice > regularPrice) {
        return jsonResponse({ error: 'Sale price cannot exceed regular price.' }, 400);
      }

      const imagesInput: string[] = Array.isArray(b.images)
        ? (b.images as string[]).map((u) => String(u).replace(INVISIBLE_URL_CHARS_RE, '').trim()).filter(Boolean)
        : [];
      const mainImage = String(b.main_image || imagesInput[0] || '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
      const allCandidateImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;
      if (allCandidateImages.some((u) => !isSafeImageUrlD1(u))) {
        return jsonResponse({ error: 'One or more product image URLs are invalid.' }, 400);
      }
      const status = ['published', 'draft', 'hidden'].includes(String(b.status))
        ? (String(b.status) as Product['status'])
        : 'published';

      const costPrice = hasPermission(auth.user.permissions, 'products.edit_cost')
        ? Math.max(0, Number(b.cost_price) || 0)
        : 0;
      const info = await db
        .prepare(`
          INSERT INTO products (
            name, name_en, slug, sku, category_id, short_description, short_description_en, full_description, full_description_en,
            regular_price, sale_price, cost_price, stock_quantity, low_stock_threshold, status,
            is_featured, is_new_arrival, is_best_seller, is_demo, main_image,
            specifications_json, dimensions, dimensions_en, materials, materials_en, care_info, care_info_en, tags_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          name,
          String(b.name_en || '').trim(),
          slug,
          sku,
          b.category_id ? Number(b.category_id) : null,
          String(b.short_description || ''),
          String(b.short_description_en || '').trim(),
          String(b.full_description || ''),
          String(b.full_description_en || '').trim(),
          regularPrice,
          salePrice,
          costPrice,
          Math.max(0, Math.floor(Number(b.stock_quantity) || 0)),
          Math.max(0, Math.floor(Number(b.low_stock_threshold) || 5)),
          status,
          b.is_featured ? 1 : 0,
          b.is_new_arrival ? 1 : 0,
          b.is_best_seller ? 1 : 0,
          b.is_demo ? 1 : 0,
          mainImage,
          JSON.stringify(Array.isArray(b.specifications) ? b.specifications : []),
          String(b.dimensions || ''),
          String(b.dimensions_en || '').trim(),
          String(b.materials || ''),
          String(b.materials_en || '').trim(),
          String(b.care_info || ''),
          String(b.care_info_en || '').trim(),
          JSON.stringify(Array.isArray(b.tags) ? b.tags : [])
        )
        .run();

      const productId = Number(info.meta.last_row_id);
      const subStmts: D1PreparedStatement[] = [];
      const allImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;

      allImages.forEach((url, idx) => {
        subStmts.push(
          db
            .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
            .bind(productId, url, idx, idx === 0 ? 1 : 0)
        );
      });

      if (Array.isArray(b.variants)) {
        for (const v of b.variants as Array<Record<string, unknown>>) {
          if (v.option_value) {
            const rawDelta = Number(v.price_delta) || 0;
            const boundedDelta = Number.isFinite(rawDelta)
              ? Math.max(-regularPrice, Math.min(MAX_MONEY_AMOUNT, roundMoney(rawDelta)))
              : 0;
            subStmts.push(
              db
                .prepare(
                  'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
                )
                .bind(
                  productId,
                  String(v.name || 'Option'),
                  String(v.option_value),
                  boundedDelta,
                  Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
                  String(v.sku_suffix || '')
                )
            );
          }
        }
      }

      if (subStmts.length > 0) {
        await db.batch(subStmts);
      }

      await purgeStorefrontEdgeCache(
        urlObj.origin,
        [`/api/store/products/${encodeURIComponent(slug)}`, `/product/${encodeURIComponent(slug)}`],
        waitUntil
      );
      await logActivity(db, auth.user.id, auth.user.name, 'product_created', 'product', String(productId), `${name} (${sku})`);
      const createdRow = await db
        .prepare(
          'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?'
        )
        .bind(productId)
        .first<Record<string, unknown>>();

      if (!createdRow) return jsonResponse({ error: 'Product created but not found.' }, 500);
      return jsonResponse(
        redactProductForPermissions((await hydrateProduct(db, createdRow)) as unknown as SharedProduct, auth.user.permissions),
        201
      );
    }

    const dupProductMatch = pathname.match(/^\/api\/admin\/products\/(\d+)\/duplicate$/);
    if (method === 'POST' && dupProductMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'products.create');
      if ('error' in auth) return auth.error;

      const id = Number(dupProductMatch[1]);
      const existing = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<Record<string, unknown>>();
      if (!existing) return jsonResponse({ error: 'Product not found.' }, 404);

      const newSlug = `${String(existing.slug)}-copy-${Date.now().toString().slice(-4)}`;
      const newSku = `${String(existing.sku)}-C${Date.now().toString().slice(-3)}`;

      const info = await db
        .prepare(`
          INSERT INTO products (
            name, name_en, slug, sku, category_id, short_description, short_description_en, full_description, full_description_en,
            regular_price, sale_price, stock_quantity, low_stock_threshold, status,
            is_featured, is_new_arrival, is_best_seller, is_demo, main_image,
            specifications_json, dimensions, dimensions_en, materials, materials_en, care_info, care_info_en, tags_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          `${String(existing.name)} (Copy)`,
          existing.name_en ? `${String(existing.name_en)} (Copy)` : '',
          newSlug,
          newSku,
          existing.category_id !== undefined ? (existing.category_id as number | null) : null,
          String(existing.short_description || ''),
          String(existing.short_description_en || ''),
          String(existing.full_description || ''),
          String(existing.full_description_en || ''),
          Number(existing.regular_price),
          existing.sale_price !== undefined ? (existing.sale_price as number | null) : null,
          Number(existing.stock_quantity || 0),
          Number(existing.low_stock_threshold ?? 5),
          Number(existing.is_featured || 0),
          Number(existing.is_new_arrival || 0),
          Number(existing.is_best_seller || 0),
          String(existing.main_image || ''),
          String(existing.specifications_json || '[]'),
          String(existing.dimensions || ''),
          String(existing.dimensions_en || ''),
          String(existing.materials || ''),
          String(existing.materials_en || ''),
          String(existing.care_info || ''),
          String(existing.care_info_en || ''),
          String(existing.tags_json || '[]')
        )
        .run();

      const newId = Number(info.meta.last_row_id);
      const [imgsRes, varsRes] = await db.batch([
        db.prepare('SELECT image_url, sort_order, is_primary FROM product_images WHERE product_id = ?').bind(id),
        db.prepare('SELECT name, option_value, price_delta, stock_quantity, sku_suffix FROM product_variants WHERE product_id = ?').bind(id),
      ]);

      const subStmts: D1PreparedStatement[] = [];
      for (const im of (imgsRes.results || []) as Array<Record<string, unknown>>) {
        subStmts.push(
          db
            .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
            .bind(newId, String(im.image_url), Number(im.sort_order || 0), Number(im.is_primary || 0))
        );
      }
      for (const v of (varsRes.results || []) as Array<Record<string, unknown>>) {
        subStmts.push(
          db
            .prepare(
              'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .bind(
              newId,
              String(v.name),
              String(v.option_value),
              Number(v.price_delta || 0),
              Number(v.stock_quantity || 0),
              String(v.sku_suffix || '')
            )
        );
      }
      if (subStmts.length > 0) {
        await db.batch(subStmts);
      }

      await logActivity(db, auth.user.id, auth.user.name, 'product_duplicated', 'product', String(newId), `Duplicated from #${id}`);
      const row = await db
        .prepare(
          'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?'
        )
        .bind(newId)
        .first<Record<string, unknown>>();
      if (!row) return jsonResponse({ error: 'Duplicated product not found.' }, 500);
      return jsonResponse(
        redactProductForPermissions((await hydrateProduct(db, row)) as unknown as SharedProduct, auth.user.permissions),
        201
      );
    }

    const productIdMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
    if (productIdMatch) {
      const auth = await authenticateAdminRequest(
        request,
        env,
        db,
        method === 'DELETE' ? 'products.delete' : ['products.edit', 'products.edit_cost']
      );
      if ('error' in auth) return auth.error;
      const id = Number(productIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Product not found.' }, 404);

        const b = await readJsonBody(request);
        const expectedUpdatedAt = typeof b.expected_updated_at === 'string' ? b.expected_updated_at.trim() : '';
        const forceOverwrite = b.force_overwrite === true;
        if (expectedUpdatedAt && !forceOverwrite && existing.updated_at && String(existing.updated_at) !== expectedUpdatedAt) {
          const latestRow = await db
            .prepare('SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?')
            .bind(id)
            .first<Record<string, unknown>>();
          return jsonResponse(
            {
              error: 'This product was updated from another device. Reload the latest version before saving to avoid overwriting changes.',
              code: 'CONFLICT',
              current: redactProductForPermissions(
                (await hydrateProduct(db, latestRow || existing)) as unknown as SharedProduct,
                auth.user.permissions
              ),
            },
            409
          );
        }
        const canEditProduct = hasPermission(auth.user.permissions, 'products.edit');
        const canEditCost = hasPermission(auth.user.permissions, 'products.edit_cost');

        if (!canEditProduct) {
          const nonCostChanged =
            (b.name !== undefined && String(b.name).trim() !== String(existing.name)) ||
            (b.sku !== undefined && String(b.sku).trim() !== String(existing.sku)) ||
            (b.slug !== undefined && slugify(String(b.slug)) !== String(existing.slug)) ||
            (b.category_id !== undefined && (b.category_id ? Number(b.category_id) : null) !== (existing.category_id ?? null)) ||
            (b.short_description !== undefined && String(b.short_description) !== String(existing.short_description || '')) ||
            (b.full_description !== undefined && String(b.full_description) !== String(existing.full_description || '')) ||
            (b.regular_price !== undefined && Number(b.regular_price) !== Number(existing.regular_price)) ||
            (b.sale_price !== undefined &&
              (b.sale_price !== null && b.sale_price !== '' ? Number(b.sale_price) : null) !==
                (existing.sale_price ?? null)) ||
            (b.stock_quantity !== undefined && Math.max(0, Math.floor(Number(b.stock_quantity))) !== Number(existing.stock_quantity)) ||
            (b.low_stock_threshold !== undefined &&
              Math.max(0, Math.floor(Number(b.low_stock_threshold))) !== Number(existing.low_stock_threshold)) ||
            (b.status !== undefined && String(b.status) !== String(existing.status)) ||
            (b.main_image !== undefined && String(b.main_image).trim() !== String(existing.main_image || '')) ||
            (b.name_en !== undefined && String(b.name_en).trim() !== String(existing.name_en || '')) ||
            (b.short_description_en !== undefined && String(b.short_description_en).trim() !== String(existing.short_description_en || '')) ||
            (b.full_description_en !== undefined && String(b.full_description_en).trim() !== String(existing.full_description_en || '')) ||
            (b.dimensions_en !== undefined && String(b.dimensions_en).trim() !== String(existing.dimensions_en || '')) ||
            (b.materials_en !== undefined && String(b.materials_en).trim() !== String(existing.materials_en || '')) ||
            (b.care_info_en !== undefined && String(b.care_info_en).trim() !== String(existing.care_info_en || '')) ||
            Array.isArray(b.images) ||
            Array.isArray(b.variants);
          if (nonCostChanged) {
            return jsonResponse(
              { error: 'Permission denied: products.edit is required to modify product details outside cost price.' },
              403
            );
          }
          if (canEditCost && b.cost_price !== undefined) {
            const parsedCost = b.cost_price !== '' && b.cost_price !== null ? Number(b.cost_price) : 0;
            if (!Number.isFinite(parsedCost) || parsedCost < 0) {
              return jsonResponse({ error: 'Valid non-negative cost price is required.' }, 400);
            }
            await db
              .prepare("UPDATE products SET cost_price = ?, updated_at = datetime('now') WHERE id = ?")
              .bind(parsedCost, id)
              .run();
            await logActivity(db, auth.user.id, auth.user.name, 'product_cost_updated', 'product', String(id), `Cost updated for ${String(existing.name)}`);
          }
          const updatedCostRow = await db
            .prepare('SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?')
            .bind(id)
            .first<Record<string, unknown>>();
          return jsonResponse(
            redactProductForPermissions((await hydrateProduct(db, updatedCostRow || existing)) as unknown as SharedProduct, auth.user.permissions)
          );
        }

        const name = String(b.name ?? existing.name).trim();
        const sku = String(b.sku ?? existing.sku).trim();
        if (!name || !sku) {
          return jsonResponse({ error: 'Product name and SKU are required.' }, 400);
        }
        const rawSlugInput = typeof b.slug === 'string' ? b.slug.trim() : '';
        const slug = slugify(rawSlugInput || String(existing.slug || name));

        const dupSku = await db.prepare('SELECT id FROM products WHERE LOWER(sku) = LOWER(?) AND id != ?').bind(sku, id).first();
        if (dupSku) return jsonResponse({ error: 'A product with this SKU already exists.' }, 400);
        const dupSlug = await db.prepare('SELECT id FROM products WHERE slug = ? AND id != ?').bind(slug, id).first();
        if (dupSlug) return jsonResponse({ error: 'A product with this slug already exists.' }, 400);

        const regularPrice = parseNumericInput(b.regular_price ?? existing.regular_price);
        if (!Number.isFinite(regularPrice) || regularPrice < 0 || regularPrice > MAX_MONEY_AMOUNT) {
          return jsonResponse({ error: 'Valid regular price is required.' }, 400);
        }

        const salePrice =
          b.sale_price !== undefined
            ? b.sale_price !== null && b.sale_price !== ''
              ? parseNumericInput(b.sale_price)
              : null
            : existing.sale_price !== undefined
            ? (existing.sale_price as number | null)
            : null;
        if (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > MAX_MONEY_AMOUNT)) {
          return jsonResponse({ error: 'Invalid sale price.' }, 400);
        }
        if (salePrice !== null && salePrice > regularPrice) {
          return jsonResponse({ error: 'Sale price cannot exceed regular price.' }, 400);
        }

        const parsedStock = parseNumericInput(b.stock_quantity ?? existing.stock_quantity);
        if (!Number.isFinite(parsedStock) || parsedStock < 0) {
          return jsonResponse({ error: 'Valid non-negative stock quantity is required.' }, 400);
        }
        const stockQty = Math.max(0, Math.floor(parsedStock));
        const prevStock = Number(existing.stock_quantity);
        const lowThreshold = Math.max(0, Math.floor(parseNumericInput(b.low_stock_threshold ?? existing.low_stock_threshold) || 0));
        const mainImage = String(b.main_image ?? existing.main_image ?? '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
        const imagesInput: string[] | null = Array.isArray(b.images)
          ? (b.images as string[]).map((u) => String(u).replace(INVISIBLE_URL_CHARS_RE, '').trim()).filter(Boolean)
          : null;
        if ((mainImage && !isSafeImageUrlD1(mainImage)) || (imagesInput && imagesInput.some((u) => !isSafeImageUrlD1(u)))) {
          return jsonResponse({ error: 'One or more product image URLs are invalid.' }, 400);
        }
        const categoryId =
          b.category_id !== undefined
            ? b.category_id
              ? Number(b.category_id)
              : null
            : existing.category_id !== undefined
            ? (existing.category_id as number | null)
            : null;
        const status = ['published', 'draft', 'hidden'].includes(String(b.status))
          ? String(b.status)
          : String(existing.status);

        const costPrice =
          b.cost_price !== undefined && hasPermission(auth.user.permissions, 'products.edit_cost')
            ? Math.max(0, Number(b.cost_price) || 0)
            : Number(existing.cost_price || 0);
        const nextProductUpdatedAt = nextRevisionTimestampD1(String(existing.updated_at || ''));
        const stmts: D1PreparedStatement[] = [
          db
            .prepare(`
              UPDATE products SET
                name = ?, name_en = ?, slug = ?, sku = ?, category_id = ?, short_description = ?, short_description_en = ?, full_description = ?, full_description_en = ?,
                regular_price = ?, sale_price = ?, cost_price = ?, stock_quantity = ?, low_stock_threshold = ?, status = ?,
                is_featured = ?, is_new_arrival = ?, is_best_seller = ?, is_demo = ?, main_image = ?,
                specifications_json = ?, dimensions = ?, dimensions_en = ?, materials = ?, materials_en = ?, care_info = ?, care_info_en = ?, tags_json = ?,
                updated_at = ?
              WHERE id = ?
            `)
            .bind(
              name,
              b.name_en !== undefined ? String(b.name_en).trim() : String(existing.name_en || ''),
              slug,
              sku,
              categoryId,
              String(b.short_description ?? existing.short_description ?? ''),
              b.short_description_en !== undefined ? String(b.short_description_en).trim() : String(existing.short_description_en || ''),
              String(b.full_description ?? existing.full_description ?? ''),
              b.full_description_en !== undefined ? String(b.full_description_en).trim() : String(existing.full_description_en || ''),
              regularPrice,
              salePrice,
              costPrice,
              stockQty,
              lowThreshold,
              status,
              b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured || 0),
              b.is_new_arrival !== undefined ? (b.is_new_arrival ? 1 : 0) : Number(existing.is_new_arrival || 0),
              b.is_best_seller !== undefined ? (b.is_best_seller ? 1 : 0) : Number(existing.is_best_seller || 0),
              b.is_demo !== undefined ? (b.is_demo ? 1 : 0) : Number(existing.is_demo || 0),
              mainImage,
              b.specifications !== undefined
                ? JSON.stringify(b.specifications)
                : String(existing.specifications_json || '[]'),
              String(b.dimensions ?? existing.dimensions ?? ''),
              b.dimensions_en !== undefined ? String(b.dimensions_en).trim() : String(existing.dimensions_en || ''),
              String(b.materials ?? existing.materials ?? ''),
              b.materials_en !== undefined ? String(b.materials_en).trim() : String(existing.materials_en || ''),
              String(b.care_info ?? existing.care_info ?? ''),
              b.care_info_en !== undefined ? String(b.care_info_en).trim() : String(existing.care_info_en || ''),
              b.tags !== undefined ? JSON.stringify(b.tags) : String(existing.tags_json || '[]'),
              nextProductUpdatedAt,
              id
            ),
        ];

        if (imagesInput) {
          stmts.push(db.prepare('DELETE FROM product_images WHERE product_id = ?').bind(id));
          const allImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;
          allImages.forEach((url, idx) => {
            stmts.push(
              db
                .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
                .bind(id, url, idx, idx === 0 ? 1 : 0)
            );
          });
        }

        if (Array.isArray(b.variants)) {
          stmts.push(db.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(id));
          for (const v of b.variants as Array<Record<string, unknown>>) {
            if (v.option_value) {
              const rawDelta = Number(v.price_delta) || 0;
              const boundedDelta = Number.isFinite(rawDelta)
                ? Math.max(-regularPrice, Math.min(MAX_MONEY_AMOUNT, roundMoney(rawDelta)))
                : 0;
              stmts.push(
                db
                  .prepare(
                    'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
                  )
                  .bind(
                    id,
                    String(v.name || 'Option'),
                    String(v.option_value),
                    boundedDelta,
                    Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
                    String(v.sku_suffix || '')
                  )
              );
            }
          }
        }

        if (stockQty !== prevStock) {
          stmts.push(
            db
              .prepare(
                "INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, 'Product Edited', '', ?)"
              )
              .bind(id, stockQty - prevStock, prevStock, stockQty, auth.user.id || null)
          );
        }

        await db.batch(stmts);
        await logActivity(db, auth.user.id, auth.user.name, 'product_updated', 'product', String(id), `${name} (${sku})`);

        const row = await db
          .prepare(
            'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?'
          )
          .bind(id)
          .first<Record<string, unknown>>();
        if (!row) return jsonResponse({ error: 'Product not found after update.' }, 404);
        await purgeStorefrontEdgeCache(
          urlObj.origin,
          [
            `/api/store/products/${encodeURIComponent(String(existing.slug || ''))}`,
            `/product/${encodeURIComponent(String(existing.slug || ''))}`,
            `/api/store/products/${encodeURIComponent(slug)}`,
            `/product/${encodeURIComponent(slug)}`,
          ],
          waitUntil
        );
        return jsonResponse(
          redactProductForPermissions((await hydrateProduct(db, row)) as unknown as SharedProduct, auth.user.permissions)
        );
      }

      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, name, sku, slug FROM products WHERE id = ?').bind(id).first<{ id: number; name: string; sku: string; slug: string }>();
        if (!existing) return jsonResponse({ error: 'Product not found.' }, 404);
        await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
        await deleteNotificationsForProductsD1(db, [{ sku: existing.sku, name: existing.name }]);
        await purgeStorefrontEdgeCache(
          urlObj.origin,
          [
            `/api/store/products/${encodeURIComponent(existing.slug)}`,
            `/product/${encodeURIComponent(existing.slug)}`,
          ],
          waitUntil
        );
        await logActivity(db, auth.user.id, auth.user.name, 'product_deleted', 'product', String(id), `${existing.name} (${existing.sku})`);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN CATEGORIES MANAGEMENT
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/categories') {
      const auth = await authenticateAdminRequest(request, env, db, ['categories.view', 'products.view', 'coupons.view']);
      if ('error' in auth) return auth.error;
      const rows = await db
        .prepare(`
          SELECT c.*, COUNT(p.id) as product_count
          FROM categories c
          LEFT JOIN products p ON p.category_id = c.id
          GROUP BY c.id
          ORDER BY c.sort_order ASC, c.id ASC
        `)
        .all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'POST' && pathname === '/api/admin/categories') {
      const auth = await authenticateAdminRequest(request, env, db, 'categories.create');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const name = String(b.name || '').trim();
      if (!name) return jsonResponse({ error: 'Category name is required.' }, 400);

      const baseSlug = slugify(String(b.slug || name));
      const dup = await db.prepare('SELECT id FROM categories WHERE slug = ?').bind(baseSlug).first();
      const slug = dup ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
      const isVisible = b.is_visible === false || b.is_visible === 0 || b.is_visible === '0' ? 0 : 1;
      const sortOrder = Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : 0;

      const categoryImageUrl = String(b.image_url || '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
      if (categoryImageUrl && !isSafeImageUrlD1(categoryImageUrl)) {
        return jsonResponse({ error: 'Invalid category image URL.' }, 400);
      }

      const res = await db
        .prepare('INSERT INTO categories (name, name_en, slug, description, description_en, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(
          name,
          String(b.name_en || '').trim(),
          slug,
          String(b.description || ''),
          String(b.description_en || '').trim(),
          categoryImageUrl,
          sortOrder,
          isVisible
        )
        .run();

      const catId = Number(res.meta.last_row_id);
      await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
      await logActivity(db, auth.user.id, auth.user.name, 'category_created', 'category', String(catId), name);
      const created = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(catId).first();
      return jsonResponse(created, 201);
    }

    const categoryIdMatch = pathname.match(/^\/api\/admin\/categories\/(\d+)$/);
    if (categoryIdMatch) {
      const catPerm = method === 'DELETE' ? 'categories.delete' : 'categories.edit';
      const auth = await authenticateAdminRequest(request, env, db, catPerm);
      if ('error' in auth) return auth.error;
      const id = Number(categoryIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Category not found.' }, 404);

        const b = await readJsonBody(request);
        const expectedUpdatedAt = typeof b.expected_updated_at === 'string' ? b.expected_updated_at.trim() : '';
        const forceOverwrite = b.force_overwrite === true;
        const currentCatUpdatedAt = String(existing.updated_at || existing.created_at || '');
        if (expectedUpdatedAt && !forceOverwrite && currentCatUpdatedAt && currentCatUpdatedAt !== expectedUpdatedAt) {
          return jsonResponse(
            {
              error: 'This category was updated from another device. Reload the latest version before saving.',
              code: 'CONFLICT',
              current: existing,
            },
            409
          );
        }
        const name = String(b.name ?? existing.name).trim();
        if (!name) return jsonResponse({ error: 'Category name is required.' }, 400);
        const rawSlugInput = typeof b.slug === 'string' ? b.slug.trim() : '';
        const slug = slugify(rawSlugInput || String(existing.slug || name));

        const dup = await db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?').bind(slug, id).first();
        if (dup) return jsonResponse({ error: 'Another category already uses this URL slug.' }, 400);

        const isVisible =
          b.is_visible !== undefined
            ? b.is_visible === false || b.is_visible === 0 || b.is_visible === '0'
              ? 0
              : 1
            : Number(existing.is_visible ?? 1);
        const sortOrder = Number.isFinite(Number(b.sort_order ?? existing.sort_order))
          ? Number(b.sort_order ?? existing.sort_order)
          : Number(existing.sort_order || 0);

        const categoryImageUrl = String(b.image_url ?? existing.image_url ?? '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
        if (categoryImageUrl && !isSafeImageUrlD1(categoryImageUrl)) {
          return jsonResponse({ error: 'Invalid category image URL.' }, 400);
        }

        const nextCatUpdatedAt = nextRevisionTimestampD1(currentCatUpdatedAt);
        await db
          .prepare('UPDATE categories SET name = ?, name_en = ?, slug = ?, description = ?, description_en = ?, image_url = ?, sort_order = ?, is_visible = ?, updated_at = ? WHERE id = ?')
          .bind(
            name,
            b.name_en !== undefined ? String(b.name_en).trim() : String(existing.name_en || ''),
            slug,
            String(b.description ?? existing.description ?? ''),
            b.description_en !== undefined ? String(b.description_en).trim() : String(existing.description_en || ''),
            categoryImageUrl,
            sortOrder,
            isVisible,
            nextCatUpdatedAt,
            id
          )
          .run();

        await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
        await logActivity(db, auth.user.id, auth.user.name, 'category_updated', 'category', String(id), name);
        return jsonResponse(await db.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first());
      }

      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, name FROM categories WHERE id = ?').bind(id).first<{ id: number; name: string }>();
        if (!existing) return jsonResponse({ error: 'Category not found.' }, 404);
        await db.batch([
          db.prepare('UPDATE products SET category_id = NULL WHERE category_id = ?').bind(id),
          db.prepare('DELETE FROM categories WHERE id = ?').bind(id),
        ]);
        await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
        await logActivity(db, auth.user.id, auth.user.name, 'category_deleted', 'category', String(id), existing.name);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN ORDERS MANAGEMENT
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/orders') {
      const auth = await authenticateAdminRequest(request, env, db, ['orders.view', 'finance.view', 'finance.metrics.cod']);
      if ('error' in auth) return auth.error;
      const canViewOrderPii = hasPermission(auth.user.permissions, 'orders.customer_pii');

      const q = urlObj.searchParams;
      const search = q.get('search')?.trim() || '';
      const status = q.get('status');
      const paymentStatus = q.get('paymentStatus');
      const paymentMethod = q.get('paymentMethod');
      const voiceStatus = q.get('voiceStatus');
      const refundStatus = q.get('refundStatus');
      const codOnly = q.get('codOnly') === '1';
      const codSettledFilter = q.get('codSettled') || '';
      const dateFrom = q.get('dateFrom');
      const dateTo = q.get('dateTo');
      const sort = q.get('sort') || 'newest';
      const paginated = q.get('paginated') === '1';

      const where: string[] = ['1=1'];
      const params: Array<string | number> = [];

      if (search) {
        const like = `%${search}%`;
        if (canViewOrderPii) {
          where.push('(order_number LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR tracking_code LIKE ? OR governorate LIKE ? OR shipping_carrier LIKE ?)');
          params.push(like, like, like, like, like, like);
        } else {
          where.push('(order_number LIKE ? OR customer_name LIKE ? OR tracking_code LIKE ? OR governorate LIKE ? OR shipping_carrier LIKE ?)');
          params.push(like, like, like, like, like);
        }
      }
      if (status === 'incomplete') {
        where.push(
          "(order_status IN ('new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded') OR payment_status IN ('pending', 'pending_verification', 'rejected', 'refunded'))"
        );
      } else if (status && status !== 'all') {
        where.push('order_status = ?');
        params.push(status);
      }
      if (paymentStatus && paymentStatus !== 'all') {
        where.push('payment_status = ?');
        params.push(paymentStatus);
      }
      if (paymentMethod && paymentMethod !== 'all') {
        where.push('payment_method = ?');
        params.push(paymentMethod);
      }
      if (voiceStatus && voiceStatus !== 'all') {
        where.push("COALESCE(voice_status, 'awaiting_audio') = ?");
        params.push(voiceStatus);
      }
      if (refundStatus && refundStatus !== 'all') {
        where.push("COALESCE(refund_status, 'none') = ?");
        params.push(refundStatus);
      }
      if (codOnly) {
        where.push("order_status NOT IN ('cancelled', 'refunded')");
        where.push('(total_amount - COALESCE(amount_due_now, CASE WHEN payment_plan = \'full_100\' THEN total_amount ELSE ROUND(total_amount * 0.5) END)) > 0');
        if (codSettledFilter === 'pending') {
          where.push('COALESCE(cod_settled, 0) = 0');
        } else if (codSettledFilter === 'settled') {
          where.push('COALESCE(cod_settled, 0) = 1');
        }
      }
      if (dateFrom) {
        where.push('substr(created_at, 1, 10) >= ?');
        params.push(dateFrom);
      }
      if (dateTo) {
        where.push('substr(created_at, 1, 10) <= ?');
        params.push(dateTo);
      }

      const orderBy =
        sort === 'oldest'
          ? 'created_at ASC, id ASC'
          : sort === 'highest'
          ? 'total_amount DESC, id DESC'
          : sort === 'lowest'
          ? 'total_amount ASC, id DESC'
          : 'created_at DESC, id DESC';

      const whereSql = where.join(' AND ');
      const proofSecret = await getHmacSecret(env, db);

      if (paginated) {
        const rawLimit = Number(q.get('limit') || 25);
        const limit = Math.min(200, Math.max(1, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 25));
        const countRow = await db
          .prepare(`SELECT COUNT(*) as total FROM orders WHERE ${whereSql}`)
          .bind(...params)
          .first<{ total: number }>();
        const total = Number(countRow?.total || 0);
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const rawPage = Number(q.get('page') || 1);
        const page = Math.min(totalPages, Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1));
        const offset = (page - 1) * limit;

        const rowsRes = await db
          .prepare(`SELECT * FROM orders WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
          .bind(...params, limit, offset)
          .all<Record<string, unknown>>();
        const hydrated = await hydrateOrders(db, rowsRes.results || [], proofSecret);
        const items = hydrated.map((o) => redactOrderForPermissions(o as unknown as SharedOrder, auth.user.permissions));
        return jsonResponse({ items, total, page, limit, totalPages });
      }

      const { limit, offset } = parsePagination(urlObj, 500, 1000);
      const rowsRes = await db
        .prepare(`SELECT * FROM orders WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
        .bind(...params, limit, offset)
        .all<Record<string, unknown>>();

      const hydrated = await hydrateOrders(db, rowsRes.results || [], proofSecret);
      return jsonResponse(
        hydrated.map((o) => redactOrderForPermissions(o as unknown as SharedOrder, auth.user.permissions))
      );
    }

    if (method === 'POST' && pathname === '/api/admin/orders') {
      const auth = await authenticateAdminRequest(request, env, db, 'orders.create');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const customerName = String(b.customer_name || '').trim().slice(0, 140);
      const phone = String(b.phone || '').trim().slice(0, 40);
      const whatsapp = String(b.whatsapp || phone).trim().slice(0, 40);
      const governorate = String(b.governorate || 'Cairo').trim().slice(0, 80);
      const city = String(b.city || '').trim().slice(0, 100);
      const address = String(b.address || '').trim().slice(0, 400);
      const notes = String(b.notes || '').trim().slice(0, 1000);
      const rawItems = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];

      if (!customerName || !phone || !address) {
        return jsonResponse({ error: 'Customer name, phone, and address are required.' }, 400);
      }
      if (rawItems.length === 0 || rawItems.length > 50) {
        return jsonResponse({ error: 'At least one order item is required.' }, 400);
      }

      const prodIds = Array.from(
        new Set(rawItems.map((it) => Number(it.product_id)).filter((id) => Number.isInteger(id) && id > 0))
      );
      const prodMap = new Map<
        number,
        {
          id: number;
          name: string;
          sku: string;
          slug: string;
          main_image: string;
          regular_price: number;
          sale_price: number | null;
          stock_quantity: number;
          materials: string | null;
          short_description: string | null;
          full_description: string | null;
          category_slug: string | null;
          category_name: string | null;
        }
      >();
      if (prodIds.length > 0) {
        const ph = prodIds.map(() => '?').join(',');
        const res = await db
          .prepare(
            `SELECT p.id, p.name, p.sku, p.slug, p.main_image, p.regular_price, p.sale_price, p.stock_quantity, p.materials, p.short_description, p.full_description, c.slug AS category_slug, c.name AS category_name
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.id IN (${ph})`
          )
          .bind(...prodIds)
          .all<{
            id: number;
            name: string;
            sku: string;
            slug: string;
            main_image: string;
            regular_price: number;
            sale_price: number | null;
            stock_quantity: number;
            materials: string | null;
            short_description: string | null;
            full_description: string | null;
            category_slug: string | null;
            category_name: string | null;
          }>();
        for (const p of res.results || []) {
          prodMap.set(Number(p.id), p);
        }
      }

      let subtotal = 0;
      const resolvedItems: Array<{
        productId: number | null;
        name: string;
        sku: string;
        image: string;
        variantLabel: string;
        unitPrice: number;
        qty: number;
        lineTotal: number;
        prevStock: number;
      }> = [];

      for (const rawItem of rawItems) {
        const rawQty = Number(rawItem.quantity ?? 1);
        if (!Number.isFinite(rawQty) || rawQty < 1 || rawQty > 1000) {
          return jsonResponse({ error: 'Item quantity must be between 1 and 1,000.' }, 400);
        }
        const qty = Math.floor(rawQty);
        const prodId = rawItem.product_id ? Number(rawItem.product_id) : null;
        const prod = prodId ? prodMap.get(prodId) : undefined;
        const parsedPrice = Number(rawItem.unit_price ?? (prod ? (prod.sale_price ?? prod.regular_price) : 0));
        if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > MAX_MONEY_AMOUNT) {
          return jsonResponse({ error: 'Item unit price must be a valid non-negative number.' }, 400);
        }
        const unitPrice = roundMoney(parsedPrice);
        const lineTotal = roundMoney(unitPrice * qty);
        subtotal = roundMoney(subtotal + lineTotal);
        resolvedItems.push({
          productId: prod ? prod.id : null,
          name: String(rawItem.product_name || prod?.name || 'Custom Item').trim().slice(0, 180),
          sku: String(rawItem.product_sku || prod?.sku || 'CUSTOM').trim().slice(0, 80),
          image: String(rawItem.product_image || prod?.main_image || ''),
          variantLabel: String(rawItem.variant_label || '').trim().slice(0, 120),
          unitPrice,
          qty,
          lineTotal,
          prevStock: prod ? prod.stock_quantity : 0,
        });
      }

      const rawShipping = b.shipping_cost !== undefined && b.shipping_cost !== '' ? Number(b.shipping_cost) : 0;
      const rawDiscount = b.discount_amount !== undefined && b.discount_amount !== '' ? Number(b.discount_amount) : 0;
      if (!Number.isFinite(rawShipping) || rawShipping < 0 || rawShipping > MAX_MONEY_AMOUNT) {
        return jsonResponse({ error: 'Shipping cost must be a valid non-negative number.' }, 400);
      }
      if (!Number.isFinite(rawDiscount) || rawDiscount < 0 || rawDiscount > MAX_MONEY_AMOUNT) {
        return jsonResponse({ error: 'Discount amount must be a valid non-negative number.' }, 400);
      }
      const shippingCost = roundMoney(rawShipping);
      const discountAmount = roundMoney(Math.min(subtotal, rawDiscount));
      const totalAmount = roundMoney(Math.max(0, subtotal - discountAmount + shippingCost));
      const paymentPlan = b.payment_plan === 'full_100' ? 'full_100' : 'deposit_50';
      const amountDueNow =
        b.amount_due_now !== undefined && b.amount_due_now !== '' && Number.isFinite(Number(b.amount_due_now))
          ? Math.max(0, Math.min(totalAmount, roundMoney(Number(b.amount_due_now))))
          : paymentPlan === 'full_100'
          ? totalAmount
          : Math.round(totalAmount * 0.5);
      const paymentMethod = String(b.payment_method || 'whatsapp').trim() || 'whatsapp';
      const paymentMethodLabel = String(b.payment_method_label || '').trim().slice(0, 80);
      const rawPaymentStatus = String(b.payment_status || 'pending').trim() as PaymentStatus;
      const paymentStatus: PaymentStatus = ALLOWED_PAYMENT_STATUSES.includes(rawPaymentStatus) ? rawPaymentStatus : 'pending';
      const rawOrderStatus = String(b.order_status || 'new') as OrderStatus;
      const orderStatus: OrderStatus = ALLOWED_ORDER_STATUSES.includes(rawOrderStatus) ? rawOrderStatus : 'new';
      const hasVoiceManualItem = resolvedItems.some((item) => {
        const prod = item.productId ? prodMap.get(item.productId) : undefined;
        if (prod) return isVoiceEnabledProduct(prod);
        return isVoiceEnabledOrderItem({
          product_sku: item.sku,
          product_name: item.name,
          variant_label: item.variantLabel,
        });
      });
      const defaultManualVoiceStatus: VoiceStatus = hasVoiceManualItem ? 'awaiting_audio' : 'not_needed';
      const voiceStatus: VoiceStatus = normalizeVoiceStatusInput(b.voice_status, defaultManualVoiceStatus);
      const voiceNote = String(b.voice_note || '').trim().slice(0, 500);
      const rawOrderSource = String(b.order_source || 'whatsapp') as OrderSource;
      const orderSource: OrderSource = ALLOWED_ORDER_SOURCES.includes(rawOrderSource) ? rawOrderSource : 'whatsapp';
      const isClosedManual = ['cancelled', 'refunded'].includes(orderStatus);
      const codSettled = !isClosedManual && paymentStatus === 'paid' && amountDueNow >= totalAmount ? 1 : 0;

      // Upsert customer
      const existingCustomer = await db.prepare('SELECT id FROM customers WHERE phone = ?').bind(phone).first<{ id: number }>();
      let customerId: number;
      if (existingCustomer) {
        customerId = existingCustomer.id;
        await db
          .prepare("UPDATE customers SET full_name = ?, whatsapp = ?, governorate = ?, city = ?, address = ?, last_order_at = datetime('now') WHERE id = ?")
          .bind(customerName, whatsapp, governorate, city, address, customerId)
          .run();
      } else {
        const custRes = await db
          .prepare(
            "INSERT INTO customers (full_name, phone, whatsapp, governorate, city, address, orders_count, total_spent, last_order_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, datetime('now'))"
          )
          .bind(customerName, phone, whatsapp, governorate, city, address)
          .run();
        customerId = Number(custRes.meta.last_row_id);
      }

      const randSuffix = generateSecureTwoDigits();
      const orderNumber = `2BS-${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-6)}${randSuffix}`;
      const validActorId = auth.user.id > 0 ? auth.user.id : null;

      const orderRes = await db
        .prepare(`
          INSERT INTO orders (
            order_number, customer_id, customer_name, phone, whatsapp, governorate, city, address, notes,
            subtotal, discount_amount, coupon_code, shipping_cost, total_amount,
            payment_method, payment_method_label, payment_plan, amount_due_now, payment_status, order_status,
            transaction_ref, internal_notes, shipping_carrier, tracking_code, tracking_note,
            voice_status, voice_note, cod_settled, cod_settled_at, order_source, stock_deducted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `)
        .bind(
          orderNumber,
          customerId,
          customerName,
          phone,
          whatsapp,
          governorate,
          city,
          address,
          notes,
          subtotal,
          discountAmount,
          b.coupon_code ? String(b.coupon_code).trim().toUpperCase() : null,
          shippingCost,
          totalAmount,
          paymentMethod,
          paymentMethodLabel,
          paymentPlan,
          amountDueNow,
          paymentStatus,
          orderStatus,
          b.transaction_ref ? String(b.transaction_ref).trim() : null,
          String(b.internal_notes || '').trim(),
          String(b.shipping_carrier || '').trim(),
          String(b.tracking_code || '').trim(),
          String(b.tracking_note || '').trim(),
          voiceStatus,
          voiceNote,
          codSettled,
          codSettled ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null,
          orderSource
        )
        .run();

      const orderId = Number(orderRes.meta.last_row_id);
      const stmts: D1PreparedStatement[] = [
        db
          .prepare('INSERT INTO order_tracking_events (order_id, status, note, actor_name) VALUES (?, ?, ?, ?)')
          .bind(orderId, orderStatus, `Manual order (${orderSource})`, auth.user.name),
      ];

      for (const item of resolvedItems) {
        stmts.push(
          db
            .prepare(`
              INSERT INTO order_items (
                order_id, product_id, product_name, product_sku, product_image, variant_label, unit_price, quantity, line_total
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .bind(orderId, item.productId, item.name, item.sku, item.image, item.variantLabel, item.unitPrice, item.qty, item.lineTotal)
        );
        if (item.productId) {
          const newStock = Math.max(0, item.prevStock - item.qty);
          stmts.push(
            db
              .prepare(
                "UPDATE products SET stock_quantity = MAX(0, stock_quantity - ?), sales_count = sales_count + ?, updated_at = datetime('now') WHERE id = ?"
              )
              .bind(item.qty, item.qty, item.productId),
            db
              .prepare(
                "INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, 'Manual Admin Order', ?, ?)"
              )
              .bind(item.productId, newStock - item.prevStock, item.prevStock, newStock, orderNumber, validActorId)
          );
        }
      }

      await db.batch(stmts);
      await recalculateCustomerStatsD1(db, customerId);
      await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
      await logActivity(db, auth.user.id, auth.user.name, 'order_created_manual', 'order', orderNumber, `Manual order (${orderSource}) - ${totalAmount} EGP`);

      const proofSecret = await getHmacSecret(env, db);
      const createdRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<Record<string, unknown>>();
      const hydratedCreated = createdRow ? await hydrateOrder(db, createdRow, proofSecret) : null;
      return jsonResponse(
        hydratedCreated
          ? redactOrderForPermissions(hydratedCreated as unknown as SharedOrder, auth.user.permissions)
          : { id: orderId, order_number: orderNumber },
        201
      );
    }

    const orderPdfGetMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/pdf$/);
    if (method === 'GET' && orderPdfGetMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'orders.export');
      if ('error' in auth) return auth.error;
      if (!hasPermission(auth.user.permissions, 'orders.customer_pii')) {
        await logSecurityAuditD1(
          db,
          auth.user.id,
          auth.user.name,
          'PERMISSION_DENIED',
          'order_pdf',
          orderPdfGetMatch[1],
          'Missing orders.customer_pii permission to export full order PDF',
          'warning'
        );
        return jsonResponse(
          { error: 'Customer contact (PII) and export permissions are required to download order PDFs.' },
          403
        );
      }

      const id = Number(orderPdfGetMatch[1]);
      const row = await db
        .prepare('SELECT id, order_number FROM orders WHERE id = ?')
        .bind(id)
        .first<{ id: number; order_number: string }>();
      if (!row) return jsonResponse({ error: 'Order not found.' }, 404);

      const safeOrderNumber = row.order_number.replace(/[^A-Za-z0-9-_]/g, '');
      const filename = `2b-SAYS-Order-${safeOrderNumber}.pdf`;
      const media =
        (await readMediaFromD1(db, `reports/${filename}`)) ||
        (await readMediaFromD1(db, `reports/13PlayX-Order-${safeOrderNumber}.pdf`));
      if (!media) {
        return jsonResponse({ error: 'Stored PDF report not found for this order.' }, 404);
      }

      const body = media.bytes.buffer.slice(
        media.bytes.byteOffset,
        media.bytes.byteOffset + media.bytes.byteLength
      ) as ArrayBuffer;

      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
          'X-App-Runtime': 'cloudflare-pages-d1',
        },
      });
    }

    const whatsappLogMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/whatsapp-log$/);
    if (method === 'POST' && whatsappLogMatch) {
      const auth = await authenticateAdminRequest(request, env, db, ['orders.edit', 'orders.internal_notes']);
      if ('error' in auth) return auth.error;

      const id = Number(whatsappLogMatch[1]);
      const existing = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
      if (!existing) return jsonResponse({ error: 'Order not found.' }, 404);

      const b = await readJsonBody(request);
      const stage = String(b.stage || '').trim() as WhatsAppMessageStage;
      if (!ALLOWED_WHATSAPP_STAGES.includes(stage)) {
        return jsonResponse({ error: 'Invalid WhatsApp notification stage.' }, 400);
      }

      const includedTrackingLink = Boolean(b.included_tracking_link);
      const messageHash = String(b.message_hash || '').trim().slice(0, 64);
      const messagePreview = String(b.message_preview || '').trim().slice(0, 1200);
      const currentOrderStatus = String(existing.order_status) as OrderStatus;
      const currentTrackingCode = String(existing.tracking_code || '').trim();

      if (includedTrackingLink) {
        if (
          currentOrderStatus !== 'shipped' &&
          currentOrderStatus !== 'out_for_delivery' &&
          currentOrderStatus !== 'delivered'
        ) {
          return jsonResponse(
            { error: 'Tracking links cannot be sent before the order status is saved as Handed Over to Carrier.' },
            400
          );
        }
      }

      let existingLogs: WhatsAppMessageLog[] = [];
      try {
        const parsed = JSON.parse(String(existing.whatsapp_logs_json || '[]'));
        if (Array.isArray(parsed)) existingLogs = parsed;
      } catch {
        existingLogs = [];
      }

      const isUtilityStage =
        stage === 'voice_request' || stage === 'address_confirmation' || stage === 'payment_rejected';
      if (stage === 'payment_rejected' && String(existing.payment_status) !== 'rejected') {
        return jsonResponse(
          { error: 'Payment rejection notification can only be sent when payment status is Rejected.' },
          400
        );
      }
      if (!isUtilityStage) {
        const actualStage = getLifecycleStageForOrderStatus(currentOrderStatus);
        if (stage !== actualStage) {
          return jsonResponse(
            { error: `Cannot send "${stage}" message while saved order status is "${currentOrderStatus}" (expected "${actualStage}").` },
            400
          );
        }

        const stageRank = LIFECYCLE_STAGE_RANK[stage] ?? 0;
        const highestSentRank = existingLogs.reduce((max, log) => {
          const r = LIFECYCLE_STAGE_RANK[log.stage];
          return typeof r === 'number' && r > max ? r : max;
        }, -1);

        if (stage !== 'cancelled' && highestSentRank > stageRank) {
          return jsonResponse(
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
            return jsonResponse(
              { error: `A WhatsApp notification for stage "${stage}" has already been sent for order ${String(existing.order_number)}.` },
              409
            );
          }
        }
      }

      if (messageHash && existingLogs.some((l) => l.message_hash === messageHash && l.stage === stage)) {
        return jsonResponse({ error: 'This exact WhatsApp notification has already been sent for this order.' }, 409);
      }

      const nextLogId = existingLogs.reduce((max, l) => (l.id > max ? l.id : max), 0) + 1;
      const entry: WhatsAppMessageLog = {
        id: nextLogId,
        order_id: id,
        stage,
        order_status_at_send: currentOrderStatus,
        recipient_phone: String(existing.whatsapp || existing.phone || ''),
        recipient_name: String(existing.customer_name || ''),
        included_tracking_link: includedTrackingLink,
        tracking_code_at_send: includedTrackingLink ? currentTrackingCode : '',
        message_hash: messageHash || `wa_${Date.now().toString(16)}`,
        message_preview: messagePreview,
        actor_name: auth.user.name,
        sent_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
      };

      const updatedLogs = [entry, ...existingLogs];
      await db
        .prepare("UPDATE orders SET whatsapp_logs_json = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(JSON.stringify(updatedLogs), id)
        .run();

      await logActivity(
        db,
        auth.user.id,
        auth.user.name,
        'whatsapp_message_sent',
        'order',
        String(existing.order_number),
        `WhatsApp stage "${stage}" sent to ${String(existing.customer_name)}${includedTrackingLink ? ` (with tracking ${currentTrackingCode})` : ''}`
      );

      const proofSecret = await getHmacSecret(env, db);
      const updatedRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
      return jsonResponse(updatedRow ? await hydrateOrder(db, updatedRow, proofSecret) : { ok: true }, 201);
    }

    const orderIdMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)$/);
    if (orderIdMatch) {
      const id = Number(orderIdMatch[1]);

      if (method === 'PUT') {
        const auth = await authenticateAdminRequest(request, env, db, [
          'orders.edit',
          'orders.approve_payment',
          'orders.refunds',
          'orders.internal_notes',
          'finance.cod_settle',
        ]);
        if ('error' in auth) return auth.error;

        const existing = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Order not found.' }, 404);

        const b = await readJsonBody(request);
        // Granular sub-permission checks matching server.ts
        const reqPaymentAction = b.paymentAction as 'approve' | 'reject' | undefined;
        if (reqPaymentAction && !hasPermission(auth.user.permissions, 'orders.approve_payment')) {
          return jsonResponse({ error: 'Permission orders.approve_payment is required to approve or reject payments.' }, 403);
        }
        const wantsRefund =
          b.refund_amount !== undefined ||
          b.refunded_amount !== undefined ||
          b.refund_status !== undefined ||
          b.order_status === 'refunded';
        if (wantsRefund && !hasPermission(auth.user.permissions, 'orders.refunds')) {
          return jsonResponse({ error: 'Permission orders.refunds is required to process refunds.' }, 403);
        }
        if (b.cod_settled !== undefined && !hasAnyPermission(auth.user.permissions, ['finance.cod_settle', 'orders.approve_payment'])) {
          return jsonResponse({ error: 'Permission finance.cod_settle is required to mark COD cash as settled.' }, 403);
        }
        const changingOrderPii =
          (b.customer_name !== undefined && String(b.customer_name).trim() !== String(existing.customer_name || '')) ||
          (b.phone !== undefined && String(b.phone).trim() !== String(existing.phone || '')) ||
          (b.whatsapp !== undefined && String(b.whatsapp).trim() !== String(existing.whatsapp || '')) ||
          (b.address !== undefined && String(b.address).trim() !== String(existing.address || ''));
        if (changingOrderPii && !hasPermission(auth.user.permissions, 'orders.customer_pii')) {
          return jsonResponse({ error: 'Permission orders.customer_pii is required to edit customer contact details.' }, 403);
        }
        const mutatingOrderCore =
          (b.order_status !== undefined && String(b.order_status) !== String(existing.order_status) && String(b.order_status) !== 'refunded') ||
          (b.shipping_carrier !== undefined && String(b.shipping_carrier).trim() !== String(existing.shipping_carrier || '')) ||
          (b.tracking_code !== undefined && String(b.tracking_code).trim() !== String(existing.tracking_code || '')) ||
          (b.tracking_note !== undefined && String(b.tracking_note).trim() !== String(existing.tracking_note || '')) ||
          (b.voice_status !== undefined && String(b.voice_status) !== String(existing.voice_status || 'awaiting_audio')) ||
          (b.voice_note !== undefined && String(b.voice_note).trim() !== String(existing.voice_note || '')) ||
          Array.isArray(b.items) ||
          (b.shipping_cost !== undefined && Number(b.shipping_cost) !== Number(existing.shipping_cost || 0)) ||
          (b.discount_amount !== undefined && Number(b.discount_amount) !== Number(existing.discount_amount || 0)) ||
          (b.payment_method !== undefined && String(b.payment_method).trim() !== String(existing.payment_method || '')) ||
          (b.payment_method_label !== undefined && String(b.payment_method_label).trim() !== String(existing.payment_method_label || '')) ||
          (b.payment_plan !== undefined && String(b.payment_plan) !== String(existing.payment_plan || 'deposit_50')) ||
          (b.amount_due_now !== undefined && b.amount_due_now !== '' && Number(b.amount_due_now) !== Number(existing.amount_due_now ?? 0)) ||
          (b.transaction_ref !== undefined && String(b.transaction_ref || '').trim() !== String(existing.transaction_ref || '')) ||
          (b.order_source !== undefined && String(b.order_source) !== String(existing.order_source || 'website')) ||
          (b.governorate !== undefined && String(b.governorate).trim() !== String(existing.governorate || '')) ||
          (b.city !== undefined && String(b.city).trim() !== String(existing.city || '')) ||
          (b.notes !== undefined && String(b.notes).trim() !== String(existing.notes || '')) ||
          changingOrderPii;
        if (mutatingOrderCore && !reqPaymentAction && !wantsRefund && !hasPermission(auth.user.permissions, 'orders.edit')) {
          return jsonResponse({ error: 'Permission orders.edit is required to modify order status, items, or details.' }, 403);
        }
        if (
          b.internal_notes !== undefined &&
          String(b.internal_notes) !== String(existing.internal_notes || '') &&
          !hasAnyPermission(auth.user.permissions, ['orders.internal_notes', 'orders.edit'])
        ) {
          return jsonResponse({ error: 'Permission orders.internal_notes is required to edit internal notes.' }, 403);
        }
        if (b.expected_updated_at !== undefined && b.expected_updated_at !== null && String(b.expected_updated_at).trim()) {
          if (String(b.expected_updated_at).trim() !== String(existing.updated_at || '').trim()) {
            return jsonResponse(
              { error: 'This order was modified by another administrator. Please refresh and try again.' },
              409
            );
          }
        }

        const rawStatus = String(b.order_status ?? existing.order_status) as OrderStatus;
        if (!ALLOWED_ORDER_STATUSES.includes(rawStatus)) {
          return jsonResponse({ error: 'Invalid order status.' }, 400);
        }

        const paymentAction = b.paymentAction as 'approve' | 'reject' | undefined;
        const curOrderStatus = String(existing.order_status || '');
        const curPaymentStatus = String(existing.payment_status || '');
        if (paymentAction === 'approve' || paymentAction === 'reject') {
          if (['cancelled', 'refunded'].includes(curOrderStatus)) {
            return jsonResponse({ error: 'Cannot approve or reject payment on a cancelled or refunded order.' }, 400);
          }
          if (paymentAction === 'approve' && curPaymentStatus === 'paid') {
            return jsonResponse({ error: 'Payment for this order has already been approved.' }, 409);
          }
          if (paymentAction === 'reject' && curPaymentStatus === 'rejected') {
            return jsonResponse({ error: 'Payment for this order has already been rejected.' }, 409);
          }
          if (paymentAction === 'reject' && curPaymentStatus === 'paid' && curOrderStatus === 'delivered') {
            return jsonResponse({ error: 'Cannot reject payment on a delivered order. Issue a refund instead.' }, 400);
          }
        }

        if (b.shipping_cost !== undefined && b.shipping_cost !== '') {
          const sc = Number(b.shipping_cost);
          if (!Number.isFinite(sc) || sc < 0 || sc > MAX_MONEY_AMOUNT) {
            return jsonResponse({ error: 'Shipping cost must be a valid non-negative number.' }, 400);
          }
        }
        if (b.discount_amount !== undefined && b.discount_amount !== '') {
          const da = Number(b.discount_amount);
          if (!Number.isFinite(da) || da < 0 || da > MAX_MONEY_AMOUNT) {
            return jsonResponse({ error: 'Discount amount must be a valid non-negative number.' }, 400);
          }
        }

        const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
        const preFin = computeOrderFinancialsRow(existing);

        const rawRefundAmountInput = b.refund_amount !== undefined ? b.refund_amount : b.refunded_amount;
        const hasRefundInput =
          rawRefundAmountInput !== undefined ||
          b.refund_status !== undefined ||
          b.refund_reason !== undefined ||
          rawStatus === 'refunded';

        let nextRefundAmount = Number(existing.refunded_amount || 0);
        let nextRefundStatus: RefundStatus = String(
          existing.refund_status || (curOrderStatus === 'refunded' ? 'executed' : 'none')
        ) as RefundStatus;
        let nextRefundReason = String(existing.refund_reason || '');
        let nextRefundedAt = existing.refunded_at ? String(existing.refunded_at) : null;
        let refundEventNote = '';

        if (hasRefundInput) {
          const candidateRefundStatus =
            b.refund_status !== undefined ? (String(b.refund_status) as RefundStatus) : undefined;
          if (candidateRefundStatus && !ALLOWED_REFUND_STATUSES.includes(candidateRefundStatus)) {
            return jsonResponse({ error: 'Invalid refund status.' }, 400);
          }
          if (b.refund_reason !== undefined) {
            nextRefundReason = String(b.refund_reason || '').trim().slice(0, 300);
          }
          if (rawRefundAmountInput !== undefined && rawRefundAmountInput !== '') {
            const parsedRefund = Number(rawRefundAmountInput);
            if (!Number.isFinite(parsedRefund) || parsedRefund < 0 || parsedRefund > MAX_MONEY_AMOUNT) {
              return jsonResponse({ error: 'Refund amount must be a valid non-negative number.' }, 400);
            }
            const roundedRefund = roundMoney(parsedRefund);
            if (roundedRefund > 0) {
              if (preFin.confirmedPaidGross <= 0 && curOrderStatus !== 'refunded') {
                return jsonResponse(
                  { error: 'Cannot refund an order with no confirmed payment. Cancel the order instead.' },
                  400
                );
              }
              const maxRefundable =
                curOrderStatus === 'refunded' ? Math.max(preFin.executedRefund, preFin.total) : preFin.confirmedPaidGross;
              if (roundedRefund > maxRefundable) {
                return jsonResponse(
                  { error: `Refund amount (${roundedRefund} EGP) cannot exceed confirmed paid amount (${maxRefundable} EGP).` },
                  400
                );
              }
              const targetStatus: RefundStatus = candidateRefundStatus || 'executed';
              if (String(existing.refund_status || '') === 'executed' && targetStatus !== 'executed') {
                return jsonResponse(
                  { error: 'Cannot revert an already-executed refund back to an unexecuted state.' },
                  409
                );
              }
              if (
                targetStatus === 'executed' &&
                String(existing.refund_status || '') === 'executed' &&
                roundedRefund <= Number(existing.refunded_amount || 0)
              ) {
                return jsonResponse(
                  { error: `A refund of ${existing.refunded_amount} EGP has already been executed for this order.` },
                  409
                );
              }
              nextRefundAmount = roundedRefund;
              nextRefundStatus = targetStatus;
              if (targetStatus === 'executed') {
                nextRefundedAt = now;
                refundEventNote = `تم تنفيذ استرداد مبلغ ${roundedRefund.toLocaleString()} ج.م${nextRefundReason ? ` — ${nextRefundReason}` : ''}`;
              } else {
                refundEventNote = `حالة الاسترداد: ${targetStatus} (${roundedRefund.toLocaleString()} ج.م)`;
              }
            } else {
              nextRefundAmount = 0;
              nextRefundStatus = candidateRefundStatus || 'none';
              if (nextRefundStatus === 'none') {
                nextRefundedAt = null;
              }
            }
          } else if (rawStatus === 'refunded') {
            if (curOrderStatus === 'refunded' && String(existing.refund_status || '') === 'executed') {
              return jsonResponse({ error: 'This order has already been fully refunded.' }, 409);
            }
            if (preFin.confirmedPaidGross <= 0) {
              return jsonResponse(
                { error: 'Cannot mark an unpaid order as Refunded. Cancel the order instead.' },
                400
              );
            }
            nextRefundAmount = preFin.confirmedPaidGross;
            nextRefundStatus = 'executed';
            nextRefundedAt = now;
            refundEventNote = `تم تنفيذ استرداد كامل بمبلغ ${nextRefundAmount.toLocaleString()} ج.م${nextRefundReason ? ` — ${nextRefundReason}` : ''}`;
          } else if (candidateRefundStatus) {
            if (candidateRefundStatus === 'executed') {
              if (String(existing.refund_status || '') === 'executed') {
                return jsonResponse(
                  { error: `A refund of ${existing.refunded_amount} EGP has already been executed for this order.` },
                  409
                );
              }
              const pendingAmount = roundMoney(Number(existing.refunded_amount || 0));
              if (pendingAmount <= 0) {
                return jsonResponse(
                  { error: 'Refund amount must be greater than 0 to execute a refund.' },
                  400
                );
              }
              const maxRefundable =
                curOrderStatus === 'refunded' ? Math.max(preFin.executedRefund, preFin.total) : preFin.confirmedPaidGross;
              if (maxRefundable <= 0 || pendingAmount > maxRefundable) {
                return jsonResponse(
                  { error: `Refund amount (${pendingAmount} EGP) cannot exceed confirmed paid amount (${maxRefundable} EGP).` },
                  400
                );
              }
              nextRefundAmount = pendingAmount;
              nextRefundStatus = 'executed';
              nextRefundedAt = now;
              refundEventNote = `تم تنفيذ استرداد مبلغ ${pendingAmount.toLocaleString()} ج.م${nextRefundReason ? ` — ${nextRefundReason}` : ''}`;
            } else if (String(existing.refund_status || '') === 'executed') {
              return jsonResponse(
                { error: 'Cannot revert an already-executed refund back to an unexecuted state.' },
                409
              );
            } else {
              nextRefundStatus = candidateRefundStatus;
              if (candidateRefundStatus === 'none') {
                nextRefundAmount = 0;
                nextRefundedAt = null;
              }
            }
          }
        }

        let finalOrderStatus = rawStatus;
        const candidatePaymentStatus = String(b.payment_status ?? existing.payment_status) as PaymentStatus;
        if (!ALLOWED_PAYMENT_STATUSES.includes(candidatePaymentStatus)) {
          return jsonResponse({ error: 'Invalid payment status.' }, 400);
        }
        let finalPaymentStatus = candidatePaymentStatus;

        const stmts: D1PreparedStatement[] = [];
        const validActorId = auth.user.id > 0 ? auth.user.id : null;

        if (paymentAction === 'approve') {
          finalPaymentStatus = 'paid';
          if (['new', 'pending_payment', 'payment_pending_verification'].includes(finalOrderStatus)) {
            finalOrderStatus = 'paid';
          }
          stmts.push(
            db
              .prepare("UPDATE payments SET status = 'paid', verified_by = ?, verified_at = datetime('now') WHERE order_id = ?")
              .bind(validActorId, id)
          );
        } else if (paymentAction === 'reject') {
          finalPaymentStatus = 'rejected';
          finalOrderStatus = 'pending_payment';
          stmts.push(
            db
              .prepare("UPDATE payments SET status = 'rejected', verified_by = ?, verified_at = datetime('now') WHERE order_id = ?")
              .bind(validActorId, id)
          );
        }

        if (
          nextRefundStatus === 'executed' &&
          nextRefundAmount > 0 &&
          nextRefundAmount >= preFin.confirmedPaidGross &&
          nextRefundAmount >= preFin.total &&
          preFin.confirmedPaidGross > 0
        ) {
          finalOrderStatus = 'refunded';
          finalPaymentStatus = 'refunded';
        }

        // Delivered order lock: prevent accidental rollback unless Super Admin explicitly overrides
        if (
          curOrderStatus === 'delivered' &&
          finalOrderStatus !== 'delivered' &&
          finalOrderStatus !== 'refunded' &&
          !(b.allowDeliveredOverride === true && auth.user.role === 'super_admin')
        ) {
          return jsonResponse(
            { error: 'Delivered orders are locked and can only transition to Refunded (or be overridden by Super Admin).' },
            400
          );
        }

        if (b.cod_settled === true && ['cancelled', 'refunded'].includes(finalOrderStatus)) {
          return jsonResponse({ error: 'Cannot mark COD as settled on a cancelled or refunded order.' }, 400);
        }

        // Optional customer, address, items, and financial edits (full parity with server.ts)
        const nextCustomerName =
          b.customer_name !== undefined && String(b.customer_name).trim()
            ? String(b.customer_name).trim().slice(0, 140)
            : String(existing.customer_name);
        const nextPhone =
          b.phone !== undefined && String(b.phone).trim()
            ? String(b.phone).trim().slice(0, 40)
            : String(existing.phone);
        const nextWhatsapp =
          b.whatsapp !== undefined ? String(b.whatsapp).trim().slice(0, 40) || nextPhone : String(existing.whatsapp || '');
        const nextGovernorate =
          b.governorate !== undefined && String(b.governorate).trim()
            ? String(b.governorate).trim().slice(0, 80)
            : String(existing.governorate);
        const nextCity =
          b.city !== undefined ? String(b.city).trim().slice(0, 100) : String(existing.city || '');
        const nextAddress =
          b.address !== undefined && String(b.address).trim()
            ? String(b.address).trim().slice(0, 400)
            : String(existing.address);
        const nextNotes =
          b.notes !== undefined ? String(b.notes).trim().slice(0, 1000) : String(existing.notes || '');
        const nextTxRef =
          b.transaction_ref !== undefined
            ? String(b.transaction_ref).trim().slice(0, 120) || null
            : existing.transaction_ref
            ? String(existing.transaction_ref)
            : null;
        const nextOrderSource =
          b.order_source !== undefined && ALLOWED_ORDER_SOURCES.includes(String(b.order_source) as OrderSource)
            ? String(b.order_source)
            : String(existing.order_source || 'storefront');

        let nextSubtotal = Number(existing.subtotal || 0);
        let stockDeductedFlag = Number(existing.stock_deducted || 0);

        if (Array.isArray(b.items)) {
          const incomingItems = b.items as Array<Record<string, unknown>>;
          if (incomingItems.length === 0) {
            return jsonResponse({ error: 'Order must have at least one item.' }, 400);
          }
          for (const rawItem of incomingItems) {
            const rq = Number(rawItem.quantity ?? 1);
            const rp = Number(rawItem.unit_price ?? 0);
            if (!Number.isFinite(rq) || rq < 1 || rq > 1000 || !Number.isFinite(rp) || rp < 0 || rp > MAX_MONEY_AMOUNT) {
              return jsonResponse({ error: 'Invalid item quantity or unit price.' }, 400);
            }
          }

          // Restore old item stock if currently deducted
          if (stockDeductedFlag === 1) {
            const oldItemsRes = await db
              .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ? AND product_id IS NOT NULL')
              .bind(id)
              .all<{ product_id: number; quantity: number }>();
            for (const oldItem of oldItemsRes.results || []) {
              stmts.push(
                db
                  .prepare(
                    "UPDATE products SET stock_quantity = stock_quantity + ?, sales_count = MAX(0, sales_count - ?), updated_at = datetime('now') WHERE id = ?"
                  )
                  .bind(oldItem.quantity, oldItem.quantity, oldItem.product_id)
              );
            }
          }

          stmts.push(db.prepare('DELETE FROM order_items WHERE order_id = ?').bind(id));
          nextSubtotal = 0;
          for (const rawItem of incomingItems) {
            const qty = Math.max(1, Math.floor(Number(rawItem.quantity) || 1));
            const prodId = rawItem.product_id ? Number(rawItem.product_id) : null;
            const unitPrice = roundMoney(Math.max(0, Number(rawItem.unit_price) || 0));
            const lineTotal = roundMoney(unitPrice * qty);
            nextSubtotal = roundMoney(nextSubtotal + lineTotal);
            stmts.push(
              db
                .prepare(`
                  INSERT INTO order_items (
                    order_id, product_id, product_name, product_sku, product_image, variant_label, unit_price, quantity, line_total
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                `)
                .bind(
                  id,
                  prodId,
                  String(rawItem.product_name || 'Item').trim().slice(0, 180),
                  String(rawItem.product_sku || 'CUSTOM').trim().slice(0, 80),
                  String(rawItem.product_image || ''),
                  String(rawItem.variant_label || '').trim().slice(0, 120),
                  unitPrice,
                  qty,
                  lineTotal
                )
            );
            if (stockDeductedFlag === 1 && prodId) {
              stmts.push(
                db
                  .prepare(
                    "UPDATE products SET stock_quantity = MAX(0, stock_quantity - ?), sales_count = sales_count + ?, updated_at = datetime('now') WHERE id = ?"
                  )
                  .bind(qty, qty, prodId)
              );
            }
          }
        }

        const nextShippingCost =
          b.shipping_cost !== undefined && b.shipping_cost !== ''
            ? roundMoney(Math.max(0, Number(b.shipping_cost)))
            : Number(existing.shipping_cost || 0);
        const nextDiscountAmount =
          b.discount_amount !== undefined && b.discount_amount !== ''
            ? roundMoney(Math.max(0, Math.min(nextSubtotal, Number(b.discount_amount))))
            : Math.min(nextSubtotal, Number(existing.discount_amount || 0));
        const nextTotalAmount = roundMoney(Math.max(0, nextSubtotal - nextDiscountAmount + nextShippingCost));

        const nextPaymentMethod =
          b.payment_method !== undefined && String(b.payment_method).trim()
            ? String(b.payment_method).trim()
            : String(existing.payment_method);
        const nextPaymentMethodLabel =
          b.payment_method_label !== undefined
            ? String(b.payment_method_label).trim().slice(0, 80)
            : String(existing.payment_method_label || '');
        const nextPaymentPlan =
          b.payment_plan === 'full_100' || b.payment_plan === 'deposit_50'
            ? b.payment_plan
            : String(existing.payment_plan || 'deposit_50');
        const nextAmountDueNow =
          b.amount_due_now !== undefined && b.amount_due_now !== '' && Number.isFinite(Number(b.amount_due_now))
            ? Math.max(0, Math.min(nextTotalAmount, roundMoney(Number(b.amount_due_now))))
            : b.payment_plan === 'full_100'
            ? nextTotalAmount
            : b.payment_plan === 'deposit_50'
            ? Math.round(nextTotalAmount * 0.5)
            : Math.min(nextTotalAmount, Number(existing.amount_due_now ?? nextTotalAmount));

        const internalNotes = String(b.internal_notes ?? existing.internal_notes ?? '');
        const shippingCarrier = String(b.shipping_carrier ?? existing.shipping_carrier ?? '').trim();
        const trackingCode = String(b.tracking_code ?? existing.tracking_code ?? '').trim();
        const trackingNote = String(b.tracking_note ?? existing.tracking_note ?? '').trim();
        const existingVoiceStatus = normalizeVoiceStatusInput(existing.voice_status, 'awaiting_audio');
        const voiceStatus = normalizeVoiceStatusInput(b.voice_status ?? existingVoiceStatus, existingVoiceStatus);
        const voiceNote = String(b.voice_note ?? existing.voice_note ?? '').trim();

        let codSettled =
          b.cod_settled !== undefined ? (b.cod_settled ? 1 : 0) : Number(existing.cod_settled || 0);
        let codSettledAt =
          b.cod_settled !== undefined
            ? codSettled
              ? now
              : null
            : existing.cod_settled_at
            ? String(existing.cod_settled_at)
            : null;

        if (finalOrderStatus === 'refunded' && finalPaymentStatus === 'paid') {
          finalPaymentStatus = 'refunded';
        }
        if (['cancelled', 'refunded'].includes(finalOrderStatus)) {
          codSettled = 0;
          codSettledAt = null;
        }

        const isCancelling = ['cancelled', 'refunded'].includes(finalOrderStatus);
        const wasPhysicallyDispatched = ['shipped', 'out_for_delivery', 'delivered'].includes(String(existing.order_status));
        const inventoryReturnedFlag =
          b.inventory_returned !== undefined
            ? b.inventory_returned
              ? 1
              : 0
            : Number(existing.inventory_returned || 0);
        const shouldRestoreStock =
          finalOrderStatus === 'cancelled'
            ? true
            : finalOrderStatus === 'refunded'
            ? !wasPhysicallyDispatched || inventoryReturnedFlag === 1
            : false;

        if (isCancelling && shouldRestoreStock && stockDeductedFlag === 1) {
          const itemsRes = await db
            .prepare(`
              SELECT oi.product_id, oi.quantity, p.stock_quantity
              FROM order_items oi
              JOIN products p ON p.id = oi.product_id
              WHERE oi.order_id = ? AND oi.product_id IS NOT NULL
            `)
            .bind(id)
            .all<{ product_id: number; quantity: number; stock_quantity: number }>();

          for (const item of itemsRes.results || []) {
            const newStock = Number(item.stock_quantity) + Number(item.quantity);
            stmts.push(
              db
                .prepare(
                  "UPDATE products SET stock_quantity = stock_quantity + ?, sales_count = MAX(0, sales_count - ?), updated_at = datetime('now') WHERE id = ?"
                )
                .bind(item.quantity, item.quantity, item.product_id),
              db
                .prepare(
                  'INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
                )
                .bind(
                  item.product_id,
                  item.quantity,
                  item.stock_quantity,
                  newStock,
                  `Order ${finalOrderStatus}`,
                  String(existing.order_number),
                  validActorId
                )
            );
          }
          stockDeductedFlag = 0;
        } else if (!isCancelling && stockDeductedFlag === 0) {
          const itemsRes = await db
            .prepare(`
              SELECT oi.product_id, oi.quantity, p.stock_quantity
              FROM order_items oi
              JOIN products p ON p.id = oi.product_id
              WHERE oi.order_id = ? AND oi.product_id IS NOT NULL
            `)
            .bind(id)
            .all<{ product_id: number; quantity: number; stock_quantity: number }>();

          for (const item of itemsRes.results || []) {
            const newStock = Math.max(0, Number(item.stock_quantity) - Number(item.quantity));
            stmts.push(
              db
                .prepare(
                  "UPDATE products SET stock_quantity = MAX(0, stock_quantity - ?), sales_count = sales_count + ?, updated_at = datetime('now') WHERE id = ?"
                )
                .bind(item.quantity, item.quantity, item.product_id),
              db
                .prepare(
                  'INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
                )
                .bind(
                  item.product_id,
                  newStock - Number(item.stock_quantity),
                  item.stock_quantity,
                  newStock,
                  `Order Reopened (${finalOrderStatus})`,
                  String(existing.order_number),
                  validActorId
                )
            );
          }
          stockDeductedFlag = 1;
        }

        const statusChanged = finalOrderStatus !== curOrderStatus;
        const noteChanged = trackingNote !== String(existing.tracking_note || '');
        const carrierChanged =
          shippingCarrier !== String(existing.shipping_carrier || '') ||
          trackingCode !== String(existing.tracking_code || '');

        stmts.push(
          db
            .prepare(`
              UPDATE orders SET
                customer_name = ?, phone = ?, whatsapp = ?, governorate = ?, city = ?, address = ?, notes = ?,
                subtotal = ?, discount_amount = ?, shipping_cost = ?, total_amount = ?,
                payment_method = ?, payment_method_label = ?, payment_plan = ?, amount_due_now = ?,
                transaction_ref = ?, order_source = ?,
                order_status = ?, payment_status = ?,
                refunded_amount = ?, refund_status = ?, refund_reason = ?, refunded_at = ?,
                internal_notes = ?, shipping_carrier = ?, tracking_code = ?, tracking_note = ?,
                voice_status = ?, voice_note = ?, cod_settled = ?, cod_settled_at = ?,
                inventory_returned = ?, stock_deducted = ?, updated_at = datetime('now')
              WHERE id = ?
            `)
            .bind(
              nextCustomerName,
              nextPhone,
              nextWhatsapp,
              nextGovernorate,
              nextCity,
              nextAddress,
              nextNotes,
              nextSubtotal,
              nextDiscountAmount,
              nextShippingCost,
              nextTotalAmount,
              nextPaymentMethod,
              nextPaymentMethodLabel,
              nextPaymentPlan,
              nextAmountDueNow,
              nextTxRef,
              nextOrderSource,
              finalOrderStatus,
              finalPaymentStatus,
              nextRefundAmount,
              nextRefundStatus,
              nextRefundReason,
              nextRefundedAt,
              internalNotes,
              shippingCarrier,
              trackingCode,
              trackingNote,
              voiceStatus,
              voiceNote,
              codSettled,
              codSettledAt,
              inventoryReturnedFlag,
              stockDeductedFlag,
              id
            )
        );

        if (statusChanged || noteChanged || carrierChanged || paymentAction || refundEventNote) {
          const autoParts: string[] = [];
          if (paymentAction === 'approve') autoParts.push('تم اعتماد إيصال الدفع');
          if (paymentAction === 'reject') autoParts.push('تم رفض إيصال الدفع — يرجى إعادة رفع إيصال واضح');
          if (refundEventNote) autoParts.push(refundEventNote);
          if (shippingCarrier) autoParts.push(shippingCarrier);
          if (trackingCode) autoParts.push(`#${trackingCode}`);
          const eventNote = trackingNote || autoParts.join(' / ');
          stmts.push(
            db
              .prepare('INSERT INTO order_tracking_events (order_id, status, note, actor_name) VALUES (?, ?, ?, ?)')
              .bind(id, finalOrderStatus, eventNote, auth.user.name)
          );
        }

        await db.batch(stmts);
        if (existing.customer_id) {
          await recalculateCustomerStatsD1(db, Number(existing.customer_id));
        }
        if (stockDeductedFlag !== Number(existing.stock_deducted || 0) || Array.isArray(b.items)) {
          await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
        }

        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          paymentAction ? `payment_${paymentAction}` : 'order_updated',
          'order',
          String(existing.order_number),
          `Status: ${finalOrderStatus}, Payment: ${finalPaymentStatus}${nextRefundAmount > 0 ? `, Refund: ${nextRefundAmount} EGP (${nextRefundStatus})` : ''}${trackingCode ? `, Tracking: ${trackingCode}` : ''}`
        );

        const proofSecret = await getHmacSecret(env, db);
        const updatedRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!updatedRow) return jsonResponse({ error: 'Order not found.' }, 404);
        return jsonResponse(
          redactOrderForPermissions((await hydrateOrder(db, updatedRow, proofSecret)) as unknown as SharedOrder, auth.user.permissions)
        );
      }

      if (method === 'DELETE') {
        const auth = await authenticateAdminRequest(request, env, db, 'orders.delete');
        if ('error' in auth) return auth.error;

        const existing = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Order not found.' }, 404);

        const b = await readJsonBody(request);
        const confirmTestOrder = b.confirmTestOrder === true || urlObj.searchParams.get('test') === '1';
        const isIncomplete =
          ['new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded'].includes(
            String(existing.order_status)
          ) || ['pending', 'pending_verification', 'rejected', 'refunded'].includes(String(existing.payment_status));

        if (!isIncomplete && !confirmTestOrder) {
          return jsonResponse(
            { error: 'This order appears completed. Confirm it is a test order to delete it.' },
            400
          );
        }

        const stmts: D1PreparedStatement[] = [];
        const validActorId = auth.user.id > 0 ? auth.user.id : null;
        const orderNumber = String(existing.order_number);

        if (Number(existing.stock_deducted || 0) === 1) {
          const itemsRes = await db
            .prepare(`
              SELECT oi.product_id, oi.quantity, p.stock_quantity
              FROM order_items oi
              JOIN products p ON p.id = oi.product_id
              WHERE oi.order_id = ? AND oi.product_id IS NOT NULL
            `)
            .bind(id)
            .all<{ product_id: number; quantity: number; stock_quantity: number }>();

          for (const item of itemsRes.results || []) {
            const newStock = Number(item.stock_quantity) + Number(item.quantity);
            stmts.push(
              db
                .prepare(
                  "UPDATE products SET stock_quantity = stock_quantity + ?, sales_count = MAX(0, sales_count - ?), updated_at = datetime('now') WHERE id = ?"
                )
                .bind(item.quantity, item.quantity, item.product_id),
              db
                .prepare(
                  "INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, 'Deleted Incomplete/Test Order', ?, ?)"
                )
                .bind(item.product_id, item.quantity, item.stock_quantity, newStock, orderNumber, validActorId)
            );
          }
        }

        if (existing.coupon_code) {
          stmts.push(
            db
              .prepare('UPDATE coupons SET used_count = MAX(0, used_count - 1) WHERE code = ?')
              .bind(String(existing.coupon_code))
          );
        }

        stmts.push(db.prepare('DELETE FROM orders WHERE id = ?').bind(id));
        await db.batch(stmts);
        await deleteNotificationsForOrderD1(db, orderNumber, id);

        if (existing.customer_id) {
          await recalculateCustomerStatsD1(db, Number(existing.customer_id));
        }
        await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);

        const safeOrderNumber = orderNumber.replace(/[^A-Za-z0-9-_]/g, '');
        await deleteMediaFromD1(db, `reports/2b-SAYS-Order-${safeOrderNumber}.pdf`);
        await deleteMediaFromD1(db, `reports/13PlayX-Order-${safeOrderNumber}.pdf`);

        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          'order_deleted',
          'order',
          orderNumber,
          isIncomplete ? `Deleted incomplete order (${String(existing.order_status)})` : 'Deleted test order by Super Admin'
        );

        return jsonResponse({ success: true, deletedOrderNumber: orderNumber });
      }
    }

    // ==========================================
    // ADMIN CUSTOMERS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/customers') {
      const auth = await authenticateAdminRequest(request, env, db, 'customers.view');
      if ('error' in auth) return auth.error;
      const canViewPii = hasPermission(auth.user.permissions, 'customers.pii');
      const search = (urlObj.searchParams.get('search') || '').trim();
      const { limit, offset } = parsePagination(urlObj, 500, 1000);
      let rowsRes;
      if (search) {
        const like = `%${search}%`;
        rowsRes = canViewPii
          ? await db
              .prepare(
                'SELECT * FROM customers WHERE full_name LIKE ? OR phone LIKE ? OR whatsapp LIKE ? OR governorate LIKE ? ORDER BY last_order_at DESC, id DESC LIMIT ? OFFSET ?'
              )
              .bind(like, like, like, like, limit, offset)
              .all()
          : await db
              .prepare(
                'SELECT * FROM customers WHERE full_name LIKE ? OR governorate LIKE ? ORDER BY last_order_at DESC, id DESC LIMIT ? OFFSET ?'
              )
              .bind(like, like, limit, offset)
              .all();
      } else {
        rowsRes = await db
          .prepare('SELECT * FROM customers ORDER BY last_order_at DESC, id DESC LIMIT ? OFFSET ?')
          .bind(limit, offset)
          .all();
      }
      return jsonResponse(
        ((rowsRes.results || []) as unknown as SharedCustomer[]).map((c) =>
          redactCustomerForPermissions(c, auth.user.permissions)
        )
      );
    }

    const customerIdMatch = pathname.match(/^\/api\/admin\/customers\/(\d+)$/);
    if (customerIdMatch) {
      const id = Number(customerIdMatch[1]);

      if (method === 'GET') {
        const auth = await authenticateAdminRequest(request, env, db, 'customers.view');
        if ('error' in auth) return auth.error;
        const customer = await db.prepare('SELECT * FROM customers WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!customer) return jsonResponse({ error: 'Customer not found.' }, 404);
        let orders: unknown[] = [];
        if (hasPermission(auth.user.permissions, 'orders.view')) {
          const ordersRes = await db
            .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
            .bind(id)
            .all<Record<string, unknown>>();
          const proofSecret = await getHmacSecret(env, db);
          const hydrated = await hydrateOrders(db, ordersRes.results || [], proofSecret);
          orders = hydrated.map((o) => redactOrderForPermissions(o as unknown as SharedOrder, auth.user.permissions));
        }
        return jsonResponse({
          ...redactCustomerForPermissions(customer as unknown as SharedCustomer, auth.user.permissions),
          orders,
        });
      }

      if (method === 'PUT') {
        const auth = await authenticateAdminRequest(request, env, db, 'customers.edit');
        if ('error' in auth) return auth.error;
        const customer = await db.prepare('SELECT * FROM customers WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!customer) return jsonResponse({ error: 'Customer not found.' }, 404);

        const b = await readJsonBody(request);
        const segment =
          b.segment !== undefined && ['normal', 'vip', 'blacklist'].includes(String(b.segment))
            ? (String(b.segment) as CustomerSegment)
            : (String(customer.segment || 'normal') as CustomerSegment);
        const customerNote =
          b.customer_note !== undefined ? String(b.customer_note).trim().slice(0, 1000) : String(customer.customer_note || '');

        await db
          .prepare('UPDATE customers SET segment = ?, customer_note = ? WHERE id = ?')
          .bind(segment, customerNote, id)
          .run();
        await recalculateCustomerStatsD1(db, id);
        await logActivity(db, auth.user.id, auth.user.name, 'customer_updated', 'customer', String(id), `Segment: ${segment}`);

        const updatedCustomer = await db.prepare('SELECT * FROM customers WHERE id = ?').bind(id).first<Record<string, unknown>>();
        let orders: unknown[] = [];
        if (hasPermission(auth.user.permissions, 'orders.view')) {
          const ordersRes = await db
            .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
            .bind(id)
            .all<Record<string, unknown>>();
          const proofSecret = await getHmacSecret(env, db);
          const hydrated = await hydrateOrders(db, ordersRes.results || [], proofSecret);
          orders = hydrated.map((o) => redactOrderForPermissions(o as unknown as SharedOrder, auth.user.permissions));
        }
        return jsonResponse({
          ...redactCustomerForPermissions((updatedCustomer || customer) as unknown as SharedCustomer, auth.user.permissions),
          orders,
        });
      }
    }

    // ==========================================
    // ADMIN FINANCE, MONEY IN/OUT & EXPENSES
    // ==========================================

    const sanitizeFinanceReceiptUrl = (raw: unknown): string => {
      const v = String(raw || '').trim().slice(0, 300);
      if (!v) return '';
      if (v.startsWith('/uploads/') || v.startsWith('/api/media/') || v.startsWith('/assets/')) return v;
      return '';
    };
    const allowedExpenseCats: ExpenseCategory[] = [
      'ads',
      'inventory_purchase',
      'materials',
      'packaging',
      'shipping',
      'salaries',
      'operations',
      'software',
      'admin',
      'maintenance',
      'other',
    ];
    const allowedFinanceMethods = ['cash', 'instapay', 'vodafone_cash', 'bank_transfer', 'card', 'cod', 'whatsapp'];
    const allowedIncomeCats: FinanceIncomeCategory[] = [
      'custom_order',
      'wholesale',
      'event_sales',
      'refund_received',
      'other_income',
    ];

    if (method === 'GET' && pathname === '/api/admin/expenses') {
      const auth = await authenticateAdminRequest(request, env, db, ['finance.expenses.view_all', 'finance.expenses.view_own']);
      if ('error' in auth) return auth.error;
      const canViewAll = hasPermission(auth.user.permissions, 'finance.expenses.view_all');
      const rows = canViewAll
        ? await db.prepare('SELECT id, title, category, amount, expense_date, payment_status, payment_method, receipt_url, related_order_id, supporting_doc_ref, transaction_ref, notes, created_by_user_id, created_by_name, created_at FROM expenses ORDER BY expense_date DESC, id DESC LIMIT 500').all()
        : await db
            .prepare('SELECT id, title, category, amount, expense_date, payment_status, payment_method, receipt_url, related_order_id, supporting_doc_ref, transaction_ref, notes, created_by_user_id, created_by_name, created_at FROM expenses WHERE created_by_user_id = ? ORDER BY expense_date DESC, id DESC LIMIT 500')
            .bind(auth.user.id)
            .all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'POST' && pathname === '/api/admin/expenses') {
      const auth = await authenticateAdminRequest(request, env, db, 'finance.expenses.create');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const title = String(b.title || '').trim().slice(0, 180);
      const rawAmount = Number(b.amount);
      if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
        return jsonResponse({ error: 'Expense title and a valid positive amount are required.' }, 400);
      }
      const amount = roundMoney(rawAmount);
      const category: ExpenseCategory = allowedExpenseCats.includes(String(b.category) as ExpenseCategory)
        ? (String(b.category) as ExpenseCategory)
        : 'other';
      const expenseDate = String(b.expense_date || new Date().toISOString().slice(0, 10)).trim().slice(0, 10);
      if (!isValidCalendarDate(expenseDate)) {
        return jsonResponse({ error: 'Please provide a valid expense date (YYYY-MM-DD).' }, 400);
      }
      const notes = String(b.notes || '').trim().slice(0, 1000);
      const paymentStatus: 'paid' | 'pending' =
        b.payment_status === 'pending' || b.payment_status === 'unpaid' ? 'pending' : 'paid';
      const paymentMethod = allowedFinanceMethods.includes(String(b.payment_method || 'cash'))
        ? String(b.payment_method || 'cash')
        : 'cash';
      const receiptUrl = sanitizeFinanceReceiptUrl(b.receipt_url);
      const relatedOrderId = String(b.related_order_id || '').trim().slice(0, 80);
      const supportingDocRef = String(b.supporting_doc_ref || '').trim().slice(0, 180);
      const transactionRef = String(b.transaction_ref || '').trim().slice(0, 120);
      const idempotencyKey =
        String(request.headers.get('x-idempotency-key') || b.idempotencyKey || '').trim().slice(0, 128) || null;

      if (idempotencyKey) {
        const existingDup = await db
          .prepare('SELECT id, title, category, amount, expense_date, payment_status, payment_method, receipt_url, related_order_id, supporting_doc_ref, transaction_ref, notes, created_by_user_id, created_by_name, created_at FROM expenses WHERE idempotency_key = ?')
          .bind(idempotencyKey)
          .first();
        if (existingDup) {
          return jsonResponse({ ...(existingDup as Record<string, unknown>), duplicate: true });
        }
      }

      const res = await db
        .prepare('INSERT INTO expenses (title, category, amount, expense_date, payment_status, payment_method, receipt_url, related_order_id, supporting_doc_ref, transaction_ref, notes, idempotency_key, created_by_user_id, created_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(title, category, amount, expenseDate, paymentStatus, paymentMethod, receiptUrl, relatedOrderId, supportingDocRef, transactionRef, notes, idempotencyKey, auth.user.id > 0 ? auth.user.id : null, auth.user.name)
        .run();
      const newId = Number(res.meta.last_row_id);
      await logActivity(db, auth.user.id, auth.user.name, 'expense_created', 'expense', String(newId), `${title} (${amount} EGP)`);
      return jsonResponse(
        await db.prepare('SELECT id, title, category, amount, expense_date, payment_status, payment_method, receipt_url, related_order_id, supporting_doc_ref, transaction_ref, notes, created_by_user_id, created_by_name, created_at FROM expenses WHERE id = ?').bind(newId).first(),
        201
      );
    }

    const expenseIdMatch = pathname.match(/^\/api\/admin\/expenses\/(\d+)$/);
    if (expenseIdMatch) {
      const expPerm = method === 'DELETE' ? 'finance.expenses.delete' : 'finance.expenses.edit';
      const auth = await authenticateAdminRequest(request, env, db, expPerm);
      if ('error' in auth) return auth.error;
      const id = Number(expenseIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM expenses WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Expense not found.' }, 404);
        if (!hasPermission(auth.user.permissions, 'finance.expenses.view_all') && Number(existing.created_by_user_id) !== auth.user.id) {
          return jsonResponse({ error: 'You can only edit expenses that you created.' }, 403);
        }
        const b = await readJsonBody(request);
        const title = b.title !== undefined ? String(b.title).trim().slice(0, 180) : String(existing.title);
        const rawAmount = b.amount !== undefined ? Number(b.amount) : Number(existing.amount);
        if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
          return jsonResponse({ error: 'Expense title and a valid positive amount are required.' }, 400);
        }
        const amount = roundMoney(rawAmount);
        const category =
          b.category !== undefined && allowedExpenseCats.includes(String(b.category) as ExpenseCategory)
            ? String(b.category)
            : String(existing.category || 'other');
        const expenseDate =
          b.expense_date !== undefined && String(b.expense_date).trim()
            ? String(b.expense_date).trim().slice(0, 10)
            : String(existing.expense_date);
        if (!isValidCalendarDate(expenseDate)) {
          return jsonResponse({ error: 'Please provide a valid expense date (YYYY-MM-DD).' }, 400);
        }
        const notes = b.notes !== undefined ? String(b.notes).trim().slice(0, 1000) : String(existing.notes || '');
        const paymentStatus: 'paid' | 'pending' =
          b.payment_status !== undefined
            ? b.payment_status === 'pending' || b.payment_status === 'unpaid'
              ? 'pending'
              : 'paid'
            : String(existing.payment_status || 'paid') === 'pending' || String(existing.payment_status || 'paid') === 'unpaid'
            ? 'pending'
            : 'paid';
        const paymentMethod =
          b.payment_method !== undefined && allowedFinanceMethods.includes(String(b.payment_method))
            ? String(b.payment_method)
            : String(existing.payment_method || 'cash');
        const receiptUrl =
          b.receipt_url !== undefined ? sanitizeFinanceReceiptUrl(b.receipt_url) : String(existing.receipt_url || '');
        const relatedOrderId =
          b.related_order_id !== undefined ? String(b.related_order_id).trim().slice(0, 80) : String(existing.related_order_id || '');
        const supportingDocRef =
          b.supporting_doc_ref !== undefined
            ? String(b.supporting_doc_ref).trim().slice(0, 180)
            : String(existing.supporting_doc_ref || '');
        const transactionRef =
          b.transaction_ref !== undefined
            ? String(b.transaction_ref).trim().slice(0, 120)
            : String(existing.transaction_ref || '');

        await db
          .prepare('UPDATE expenses SET title = ?, category = ?, amount = ?, expense_date = ?, payment_status = ?, payment_method = ?, receipt_url = ?, related_order_id = ?, supporting_doc_ref = ?, transaction_ref = ?, notes = ? WHERE id = ?')
          .bind(title, category, amount, expenseDate, paymentStatus, paymentMethod, receiptUrl, relatedOrderId, supportingDocRef, transactionRef, notes, id)
          .run();
        await logActivity(db, auth.user.id, auth.user.name, 'expense_updated', 'expense', String(id), `${title} (${amount} EGP)`);
        return jsonResponse(
          await db.prepare('SELECT id, title, category, amount, expense_date, payment_status, payment_method, receipt_url, related_order_id, supporting_doc_ref, transaction_ref, notes, created_by_user_id, created_by_name, created_at FROM expenses WHERE id = ?').bind(id).first()
        );
      }

      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, title, created_by_user_id FROM expenses WHERE id = ?').bind(id).first<{ id: number; title: string; created_by_user_id?: number | null }>();
        if (!existing) return jsonResponse({ error: 'Expense not found.' }, 404);
        if (!hasPermission(auth.user.permissions, 'finance.expenses.view_all') && Number(existing.created_by_user_id) !== auth.user.id) {
          return jsonResponse({ error: 'You can only delete expenses that you created.' }, 403);
        }
        await db.prepare('DELETE FROM expenses WHERE id = ?').bind(id).run();
        await logActivity(db, auth.user.id, auth.user.name, 'expense_deleted', 'expense', String(id), existing.title);
        return jsonResponse({ success: true });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/finance/incomes') {
      const auth = await authenticateAdminRequest(request, env, db, ['finance.metrics.revenue']);
      if ('error' in auth) return auth.error;
      const rows = await db
        .prepare('SELECT id, title, category, amount, income_date, payment_method, status, related_order_id, receipt_url, notes, created_by_user_id, created_by_name, created_at FROM finance_incomes ORDER BY income_date DESC, id DESC LIMIT 500')
        .all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'POST' && pathname === '/api/admin/finance/incomes') {
      const auth = await authenticateAdminRequest(request, env, db, 'finance.expenses.create');
      if ('error' in auth) return auth.error;
      if (!hasPermission(auth.user.permissions, 'finance.metrics.revenue')) {
        return jsonResponse({ error: 'You do not have permission to record business income.' }, 403);
      }
      const b = await readJsonBody(request);
      const title = String(b.title || '').trim().slice(0, 180);
      const rawAmount = Number(b.amount);
      if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
        return jsonResponse({ error: 'Income title and a valid positive amount are required.' }, 400);
      }
      const amount = roundMoney(rawAmount);
      const category: FinanceIncomeCategory = allowedIncomeCats.includes(String(b.category) as FinanceIncomeCategory)
        ? (String(b.category) as FinanceIncomeCategory)
        : 'other_income';
      const incomeDate = String(b.income_date || new Date().toISOString().slice(0, 10)).trim().slice(0, 10);
      if (!isValidCalendarDate(incomeDate)) {
        return jsonResponse({ error: 'Please provide a valid date (YYYY-MM-DD).' }, 400);
      }
      const paymentMethod = allowedFinanceMethods.includes(String(b.payment_method || 'cash'))
        ? String(b.payment_method || 'cash')
        : 'cash';
      const status: FinanceIncomeStatus = b.status === 'pending' ? 'pending' : 'confirmed';
      const relatedOrderId = String(b.related_order_id || '').trim().slice(0, 80);
      const receiptUrl = sanitizeFinanceReceiptUrl(b.receipt_url);
      const notes = String(b.notes || '').trim().slice(0, 1000);
      const idempotencyKey =
        String(request.headers.get('x-idempotency-key') || b.idempotencyKey || '').trim().slice(0, 128) || null;
      if (idempotencyKey) {
        const dup = await db
          .prepare('SELECT id, title, category, amount, income_date, payment_method, status, related_order_id, receipt_url, notes, created_by_user_id, created_by_name, created_at FROM finance_incomes WHERE idempotency_key = ?')
          .bind(idempotencyKey)
          .first();
        if (dup) {
          return jsonResponse({ ...(dup as Record<string, unknown>), duplicate: true });
        }
      }
      const res = await db
        .prepare('INSERT INTO finance_incomes (title, category, amount, income_date, payment_method, status, related_order_id, receipt_url, notes, idempotency_key, created_by_user_id, created_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(title, category, amount, incomeDate, paymentMethod, status, relatedOrderId, receiptUrl, notes, idempotencyKey, auth.user.id > 0 ? auth.user.id : null, auth.user.name)
        .run();
      const newId = Number(res.meta.last_row_id);
      await logActivity(db, auth.user.id, auth.user.name, 'income_created', 'income', String(newId), `${title} (${amount} EGP - ${status})`);
      return jsonResponse(
        await db.prepare('SELECT id, title, category, amount, income_date, payment_method, status, related_order_id, receipt_url, notes, created_by_user_id, created_by_name, created_at FROM finance_incomes WHERE id = ?').bind(newId).first(),
        201
      );
    }

    const incomeIdMatch = pathname.match(/^\/api\/admin\/finance\/incomes\/(\d+)$/);
    if (incomeIdMatch) {
      const incPerm = method === 'DELETE' ? 'finance.expenses.delete' : 'finance.expenses.edit';
      const auth = await authenticateAdminRequest(request, env, db, incPerm);
      if ('error' in auth) return auth.error;
      if (!hasPermission(auth.user.permissions, 'finance.metrics.revenue')) {
        return jsonResponse({ error: 'You do not have permission to manage business income.' }, 403);
      }
      const id = Number(incomeIdMatch[1]);
      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM finance_incomes WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Income record not found.' }, 404);
        const b = await readJsonBody(request);
        const title = b.title !== undefined ? String(b.title).trim().slice(0, 180) : String(existing.title);
        const rawAmount = b.amount !== undefined ? Number(b.amount) : Number(existing.amount);
        if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
          return jsonResponse({ error: 'Income title and a valid positive amount are required.' }, 400);
        }
        const amount = roundMoney(rawAmount);
        const category =
          b.category !== undefined && allowedIncomeCats.includes(String(b.category) as FinanceIncomeCategory)
            ? String(b.category)
            : String(existing.category || 'other_income');
        const incomeDate =
          b.income_date !== undefined && String(b.income_date).trim()
            ? String(b.income_date).trim().slice(0, 10)
            : String(existing.income_date);
        if (!isValidCalendarDate(incomeDate)) {
          return jsonResponse({ error: 'Please provide a valid date (YYYY-MM-DD).' }, 400);
        }
        const paymentMethod =
          b.payment_method !== undefined && allowedFinanceMethods.includes(String(b.payment_method))
            ? String(b.payment_method)
            : String(existing.payment_method || 'cash');
        const status: FinanceIncomeStatus =
          b.status === 'pending' || b.status === 'confirmed'
            ? b.status
            : String(existing.status) === 'pending'
            ? 'pending'
            : 'confirmed';
        const relatedOrderId =
          b.related_order_id !== undefined ? String(b.related_order_id).trim().slice(0, 80) : String(existing.related_order_id || '');
        const receiptUrl =
          b.receipt_url !== undefined ? sanitizeFinanceReceiptUrl(b.receipt_url) : String(existing.receipt_url || '');
        const notes = b.notes !== undefined ? String(b.notes).trim().slice(0, 1000) : String(existing.notes || '');
        await db
          .prepare('UPDATE finance_incomes SET title = ?, category = ?, amount = ?, income_date = ?, payment_method = ?, status = ?, related_order_id = ?, receipt_url = ?, notes = ? WHERE id = ?')
          .bind(title, category, amount, incomeDate, paymentMethod, status, relatedOrderId, receiptUrl, notes, id)
          .run();
        await logActivity(db, auth.user.id, auth.user.name, 'income_updated', 'income', String(id), `${title} (${amount} EGP - ${status})`);
        return jsonResponse(
          await db.prepare('SELECT id, title, category, amount, income_date, payment_method, status, related_order_id, receipt_url, notes, created_by_user_id, created_by_name, created_at FROM finance_incomes WHERE id = ?').bind(id).first()
        );
      }
      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, title FROM finance_incomes WHERE id = ?').bind(id).first<{ id: number; title: string }>();
        if (!existing) return jsonResponse({ error: 'Income record not found.' }, 404);
        await db.prepare('DELETE FROM finance_incomes WHERE id = ?').bind(id).run();
        await logActivity(db, auth.user.id, auth.user.name, 'income_deleted', 'income', String(id), existing.title);
        return jsonResponse({ success: true });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/finance/summary') {
      const auth = await authenticateAdminRequest(request, env, db, [
        'finance.view',
        'finance.metrics.revenue',
        'finance.metrics.profit',
        'finance.metrics.cod',
      ]);
      if ('error' in auth) return auth.error;

      const from = urlObj.searchParams.get('from')?.trim() || undefined;
      const to = urlObj.searchParams.get('to')?.trim() || undefined;

      const [ordersRes, productsRes, expensesRes, incomesRes] = await db.batch([
        db.prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC'),
        db.prepare('SELECT * FROM products'),
        db.prepare('SELECT * FROM expenses ORDER BY expense_date DESC, id DESC'),
        db.prepare('SELECT * FROM finance_incomes ORDER BY income_date DESC, id DESC'),
      ]);

      const hydratedOrders = await hydrateOrders(
        db,
        (ordersRes.results || []) as Array<Record<string, unknown>>,
        undefined,
        { includeTrackingEvents: false }
      );
      const products = (productsRes.results || []) as unknown as SharedProduct[];
      const expenses = (expensesRes.results || []) as unknown as SharedExpense[];
      const otherIncomes = (incomesRes.results || []) as unknown as SharedFinanceIncome[];

      const summary = computeFinanceSummary({
        orders: hydratedOrders as unknown as SharedOrder[],
        products,
        expenses,
        otherIncomes,
        from,
        to,
        isSandbox: false,
        costAssumptionNote: null,
      });
      return jsonResponse(redactFinanceSummaryForPermissions(summary as unknown as Record<string, unknown>, auth.user.permissions));
    }

    // ==========================================
    // ADMIN INVENTORY
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/inventory') {
      const auth = await authenticateAdminRequest(request, env, db, 'inventory.view');
      if ('error' in auth) return auth.error;
      const canViewValuation = hasAnyPermission(auth.user.permissions, ['inventory.valuation', 'products.view_cost']);

      const [productsRes, logsRes] = await db.batch([
        db.prepare(`
          SELECT p.id, p.name, p.sku, p.main_image, p.stock_quantity, p.low_stock_threshold, p.status, p.cost_price, c.name as category_name
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          ORDER BY p.stock_quantity ASC, p.id ASC
        `),
        db.prepare(`
          SELECT l.*, p.name as product_name, p.sku as product_sku, u.name as actor_name
          FROM inventory_logs l
          LEFT JOIN products p ON p.id = l.product_id
          LEFT JOIN users u ON u.id = l.actor_id
          ORDER BY l.created_at DESC, l.id DESC
          LIMIT 50
        `),
      ]);
      const rawProducts = (productsRes.results || []) as Array<Record<string, unknown>>;
      const products = rawProducts.map((p) => {
        const qty = Number(p.stock_quantity || 0);
        const unitCost = Number(p.cost_price || 0);
        const out: Record<string, unknown> = {
          id: p.id,
          name: p.name,
          sku: p.sku,
          main_image: p.main_image,
          stock_quantity: qty,
          low_stock_threshold: p.low_stock_threshold,
          status: p.status,
          category_name: p.category_name || '',
        };
        if (canViewValuation) {
          out.cost_price = p.cost_price ?? null;
          out.stock_valuation = roundMoney(qty * unitCost);
        }
        return out;
      });
      const totalValuation = canViewValuation
        ? roundMoney(rawProducts.reduce((sum, p) => sum + Number(p.stock_quantity || 0) * Number(p.cost_price || 0), 0))
        : undefined;
      return jsonResponse(
        redactInventoryForPermissions(
          { products, logs: logsRes.results || [], ...(canViewValuation ? { totalValuation } : {}) },
          auth.user.permissions
        )
      );
    }

    if (method === 'POST' && pathname === '/api/admin/inventory/adjust') {
      const auth = await authenticateAdminRequest(request, env, db, 'inventory.adjust');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const productId = Number(b.productId);
      const rawStock = Number(b.newStock);
      const reason = String(b.reason || 'Manual Adjustment').trim() || 'Manual Adjustment';
      const hasThreshold = b.lowStockThreshold !== undefined && b.lowStockThreshold !== '';
      const rawThreshold = hasThreshold ? Number(b.lowStockThreshold) : null;

      if (!Number.isInteger(productId) || productId <= 0) {
        return jsonResponse({ error: 'Valid product ID is required.' }, 400);
      }
      if (!Number.isFinite(rawStock) || rawStock < 0) {
        return jsonResponse({ error: 'Stock quantity must be zero or greater.' }, 400);
      }
      if (rawThreshold !== null && (!Number.isFinite(rawThreshold) || rawThreshold < 0)) {
        return jsonResponse({ error: 'Low stock threshold must be zero or greater.' }, 400);
      }

      const prod = await db
        .prepare('SELECT id, sku, stock_quantity, low_stock_threshold FROM products WHERE id = ?')
        .bind(productId)
        .first<{ id: number; sku: string; stock_quantity: number; low_stock_threshold: number }>();
      if (!prod) return jsonResponse({ error: 'Product not found.' }, 404);

      const newStock = Math.max(0, Math.floor(rawStock));
      const nextThreshold = rawThreshold !== null ? Math.floor(rawThreshold) : prod.low_stock_threshold;
      const delta = newStock - prod.stock_quantity;
      const validActorId = auth.user.id > 0 ? auth.user.id : null;

      const stmts: D1PreparedStatement[] = [
        db
          .prepare("UPDATE products SET stock_quantity = ?, low_stock_threshold = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(newStock, nextThreshold, productId),
      ];
      if (delta !== 0) {
        stmts.push(
          db
            .prepare(
              "INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, ?, '', ?)"
            )
            .bind(productId, delta, prod.stock_quantity, newStock, reason, validActorId)
        );
      }
      await db.batch(stmts);
      await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);

      await logActivity(
        db,
        auth.user.id,
        auth.user.name,
        'inventory_adjusted',
        'product',
        String(productId),
        `${prod.sku}: ${prod.stock_quantity} -> ${newStock} (Alert: ${nextThreshold})`
      );
      return jsonResponse({ success: true, newStock, lowStockThreshold: nextThreshold });
    }

    // ==========================================
    // ADMIN HOMEPAGE BUILDER & CMS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/homepage') {
      const auth = await authenticateAdminRequest(request, env, db, 'homepage.view');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC').all<Record<string, unknown>>();
      return jsonResponse((rows.results || []).map(hydrateHomepageSection));
    }

    if (method === 'PUT' && pathname === '/api/admin/homepage') {
      const auth = await authenticateAdminRequest(request, env, db, 'homepage.edit');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const expectedUpdatedAt = typeof b.expected_updated_at === 'string' ? b.expected_updated_at.trim() : '';
      const forceOverwrite = b.force_overwrite === true;
      if (expectedUpdatedAt && !forceOverwrite) {
        const currentRows = await db
          .prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC')
          .all<Record<string, unknown>>();
        const hydratedCurrent = (currentRows.results || []).map(hydrateHomepageSection);
        const latestUpdatedAt = hydratedCurrent.reduce(
          (max, s) => (s.updated_at && s.updated_at > max ? s.updated_at : max),
          ''
        );
        if (latestUpdatedAt && latestUpdatedAt !== expectedUpdatedAt) {
          return jsonResponse(
            {
              error: 'Homepage sections were updated from another device. Reload the latest version before saving.',
              code: 'CONFLICT',
              current: hydratedCurrent,
            },
            409
          );
        }
      }
      const sections = Array.isArray(b.sections) ? (b.sections as Array<Record<string, unknown>>) : [];
      for (const sec of sections) {
        const content = (sec.content && typeof sec.content === 'object' ? sec.content : {}) as Record<string, unknown>;
        if (typeof content.imageUrl === 'string') {
          const cleanImg = content.imageUrl.replace(INVISIBLE_URL_CHARS_RE, '').trim();
          if (cleanImg && !isSafeImageUrlD1(cleanImg)) {
            return jsonResponse({ error: 'Invalid homepage section image URL.' }, 400);
          }
          content.imageUrl = cleanImg;
        }
        for (const linkField of ['primaryCtaLink', 'secondaryCtaLink', 'ctaLink'] as const) {
          const val = content[linkField];
          if (typeof val === 'string' && val.trim()) {
            const normalized = normalizeCtaLinkD1(val);
            if (!normalized.valid) {
              return jsonResponse(
                { error: `Invalid URL in ${linkField}. Use a relative /path, "whatsapp", or https:// URL.` },
                400
              );
            }
            content[linkField] = normalized.url;
          }
        }
      }
      const nextHomepageUpdatedAt = nextRevisionTimestampD1(expectedUpdatedAt || null);
      const stmts = sections.map((sec, index) =>
        db
          .prepare(`
            UPDATE homepage_sections
            SET title = ?, title_en = ?, subtitle = ?, subtitle_en = ?, content_json = ?, sort_order = ?, is_visible = ?, updated_at = ?
            WHERE section_key = ?
          `)
          .bind(
            String(sec.title || ''),
            String(sec.title_en || '').trim(),
            String(sec.subtitle || ''),
            String(sec.subtitle_en || '').trim(),
            JSON.stringify(sec.content || {}),
            Number(sec.sort_order ?? index + 1),
            sec.is_visible ? 1 : 0,
            nextHomepageUpdatedAt,
            String(sec.section_key || '')
          )
      );
      if (stmts.length > 0) {
        await db.batch(stmts);
      }

      await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
      await logActivity(db, auth.user.id, auth.user.name, 'homepage_updated', 'homepage', 'layout', 'Updated homepage sections');
      const rows = await db.prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC').all<Record<string, unknown>>();
      return jsonResponse((rows.results || []).map(hydrateHomepageSection));
    }

    if (method === 'GET' && pathname === '/api/admin/cms') {
      const auth = await authenticateAdminRequest(request, env, db, 'cms.view');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM cms_pages ORDER BY slug ASC').all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'PUT' && pathname.startsWith('/api/admin/cms/')) {
      const auth = await authenticateAdminRequest(request, env, db, 'cms.edit');
      if ('error' in auth) return auth.error;
      const decodedSlug = safeDecodeParam(pathname.slice('/api/admin/cms/'.length));
      if (!decodedSlug) return jsonResponse({ error: 'Invalid CMS page slug.' }, 400);
      const slug = slugify(decodedSlug);
      const b = await readJsonBody(request);
      const title = String(b.title || '').trim();
      if (!title) return jsonResponse({ error: 'Page title is required.' }, 400);
      const heroImageUrl = String(b.hero_image_url || '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
      if (heroImageUrl && !isSafeImageUrlD1(heroImageUrl)) {
        return jsonResponse({ error: 'Invalid hero image URL.' }, 400);
      }

      await db
        .prepare(`
          INSERT INTO cms_pages (slug, title, title_en, subtitle, subtitle_en, body_markdown, body_markdown_en, hero_image_url, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(slug) DO UPDATE SET
            title = excluded.title,
            title_en = excluded.title_en,
            subtitle = excluded.subtitle,
            subtitle_en = excluded.subtitle_en,
            body_markdown = excluded.body_markdown,
            body_markdown_en = excluded.body_markdown_en,
            hero_image_url = excluded.hero_image_url,
            updated_at = datetime('now')
        `)
        .bind(
          slug,
          title,
          String(b.title_en || '').trim(),
          String(b.subtitle || '').trim(),
          String(b.subtitle_en || '').trim(),
          String(b.body_markdown || ''),
          String(b.body_markdown_en || ''),
          heroImageUrl
        )
        .run();

      await purgeStorefrontEdgeCache(
        urlObj.origin,
        [`/api/store/pages/${encodeURIComponent(slug)}`, `/page/${encodeURIComponent(slug)}`],
        waitUntil
      );
      await logActivity(db, auth.user.id, auth.user.name, 'cms_updated', 'cms_page', slug, title);
      return jsonResponse(await db.prepare('SELECT * FROM cms_pages WHERE slug = ?').bind(slug).first());
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/cms/')) {
      const auth = await authenticateAdminRequest(request, env, db, 'cms.delete');
      if ('error' in auth) return auth.error;
      const decodedSlug = safeDecodeParam(pathname.slice('/api/admin/cms/'.length));
      if (!decodedSlug) return jsonResponse({ error: 'Invalid CMS page slug.' }, 400);
      const slug = slugify(decodedSlug);
      const protectedSlugs = new Set(['about-us', 'contact-us', 'privacy-policy', 'terms-conditions', 'shipping-policy', 'return-policy']);
      if (protectedSlugs.has(slug)) {
        return jsonResponse({ error: 'Core storefront policy pages cannot be deleted.' }, 400);
      }
      const existing = await db.prepare('SELECT slug, title FROM cms_pages WHERE slug = ?').bind(slug).first<{ slug: string; title: string }>();
      if (!existing) {
        return jsonResponse({ error: 'CMS page not found.' }, 404);
      }
      await db.prepare('DELETE FROM cms_pages WHERE slug = ?').bind(slug).run();
      await purgeStorefrontEdgeCache(
        urlObj.origin,
        [`/api/store/pages/${encodeURIComponent(slug)}`, `/page/${encodeURIComponent(slug)}`],
        waitUntil
      );
      await logActivity(db, auth.user.id, auth.user.name, 'cms_deleted', 'cms_page', slug, existing.title || slug);
      return jsonResponse({ ok: true, slug });
    }

    // ==========================================
    // ADMIN COUPONS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/coupons') {
      const auth = await authenticateAdminRequest(request, env, db, 'coupons.view');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM coupons ORDER BY created_at DESC, id DESC').all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'POST' && pathname === '/api/admin/coupons') {
      const auth = await authenticateAdminRequest(request, env, db, 'coupons.create');
      if ('error' in auth) return auth.error;

      try {
        const b = await readJsonBody(request);
        const parsed = await parseCouponInput(db, b);
        const dup = await db.prepare('SELECT id FROM coupons WHERE UPPER(code) = ?').bind(parsed.code).first();
        if (dup) {
          return jsonResponse({ error: `Coupon code "${parsed.code}" already exists.` }, 400);
        }

        const res = await db
          .prepare(`
            INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_uses, starts_at, expires_at, category_id, product_id, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .bind(
            parsed.code,
            parsed.discountType,
            parsed.discountValue,
            parsed.minOrderAmount,
            parsed.maxUses,
            parsed.startsAt,
            parsed.expiresAt,
            parsed.categoryId,
            parsed.productId,
            parsed.isActive
          )
          .run();

        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          'coupon_created',
          'coupon',
          parsed.code,
          `${parsed.discountValue} (${parsed.discountType})`
        );
        return jsonResponse(await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(Number(res.meta.last_row_id)).first(), 201);
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : 'Failed to create coupon.' }, 400);
      }
    }

    const couponIdMatch = pathname.match(/^\/api\/admin\/coupons\/(\d+)$/);
    if (couponIdMatch) {
      const cPerm = method === 'DELETE' ? 'coupons.delete' : 'coupons.edit';
      const auth = await authenticateAdminRequest(request, env, db, cPerm);
      if ('error' in auth) return auth.error;
      const id = Number(couponIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first<Coupon>();
        if (!existing) return jsonResponse({ error: 'Coupon not found.' }, 404);

        try {
          const b = await readJsonBody(request);
          const parsed = await parseCouponInput(db, b, existing);
          const dup = await db
            .prepare('SELECT id FROM coupons WHERE UPPER(code) = ? AND id != ?')
            .bind(parsed.code, id)
            .first();
          if (dup) {
            return jsonResponse({ error: `Another coupon already uses code "${parsed.code}".` }, 400);
          }

          await db
            .prepare(`
              UPDATE coupons SET
                code = ?, discount_type = ?, discount_value = ?, min_order_amount = ?, max_uses = ?,
                starts_at = ?, expires_at = ?, category_id = ?, product_id = ?, is_active = ?
              WHERE id = ?
            `)
            .bind(
              parsed.code,
              parsed.discountType,
              parsed.discountValue,
              parsed.minOrderAmount,
              parsed.maxUses,
              parsed.startsAt,
              parsed.expiresAt,
              parsed.categoryId,
              parsed.productId,
              parsed.isActive,
              id
            )
            .run();

          await logActivity(db, auth.user.id, auth.user.name, 'coupon_updated', 'coupon', String(id), parsed.code);
          return jsonResponse(await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first());
        } catch (err) {
          return jsonResponse({ error: err instanceof Error ? err.message : 'Failed to update coupon.' }, 400);
        }
      }

      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, code FROM coupons WHERE id = ?').bind(id).first<{ id: number; code: string }>();
        if (!existing) return jsonResponse({ error: 'Coupon not found.' }, 404);
        await db.prepare('DELETE FROM coupons WHERE id = ?').bind(id).run();
        await logActivity(db, auth.user.id, auth.user.name, 'coupon_deleted', 'coupon', String(id), existing.code);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN PRODUCT REVIEWS MANAGEMENT
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/reviews') {
      const auth = await authenticateAdminRequest(request, env, db, 'reviews.view');
      if ('error' in auth) return auth.error;

      const statusFilter = (urlObj.searchParams.get('status') || '').trim().toLowerCase();
      const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();

      const [countsRow, rowsRes] = await db.batch([
        db.prepare(`
          SELECT
            COUNT(*) as allCount,
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pendingCount,
            SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approvedCount,
            SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejectedCount
          FROM product_reviews
        `),
        statusFilter === 'pending' || statusFilter === 'approved' || statusFilter === 'rejected'
          ? db
              .prepare(`
                SELECT r.id, r.product_id, r.customer_name, r.avatar_id, r.rating, r.message, r.status, r.created_at, r.updated_at,
                       COALESCE(p.name, 'Deleted Product') as product_name,
                       COALESCE(p.slug, '') as product_slug,
                       COALESCE(p.main_image, '') as product_image
                FROM product_reviews r
                LEFT JOIN products p ON p.id = r.product_id
                WHERE r.status = ?
                ORDER BY r.created_at DESC, r.id DESC
              `)
              .bind(statusFilter)
          : db.prepare(`
              SELECT r.id, r.product_id, r.customer_name, r.avatar_id, r.rating, r.message, r.status, r.created_at, r.updated_at,
                     COALESCE(p.name, 'Deleted Product') as product_name,
                     COALESCE(p.slug, '') as product_slug,
                     COALESCE(p.main_image, '') as product_image
              FROM product_reviews r
              LEFT JOIN products p ON p.id = r.product_id
              ORDER BY r.created_at DESC, r.id DESC
            `),
      ]);

      const c = (countsRow.results?.[0] || {}) as Record<string, unknown>;
      const counts = {
        all: Number(c.allCount || 0),
        pending: Number(c.pendingCount || 0),
        approved: Number(c.approvedCount || 0),
        rejected: Number(c.rejectedCount || 0),
      };

      let reviews = (rowsRes.results || []) as Array<Record<string, unknown>>;
      if (search) {
        reviews = reviews.filter(
          (r) =>
            String(r.customer_name || '').toLowerCase().includes(search) ||
            String(r.message || '').toLowerCase().includes(search) ||
            String(r.product_name || '').toLowerCase().includes(search)
        );
      }

      return jsonResponse({ reviews, counts });
    }

    const reviewIdMatch = pathname.match(/^\/api\/admin\/reviews\/(\d+)$/);
    if (reviewIdMatch) {
      const rPerm = method === 'DELETE' ? 'reviews.delete' : 'reviews.moderate';
      const auth = await authenticateAdminRequest(request, env, db, rPerm);
      if ('error' in auth) return auth.error;
      const id = Number(reviewIdMatch[1]);

      if (method === 'PATCH') {
        const existing = await db
          .prepare(`
            SELECT r.*, p.slug as product_slug
            FROM product_reviews r
            LEFT JOIN products p ON p.id = r.product_id
            WHERE r.id = ?
          `)
          .bind(id)
          .first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Review not found.' }, 404);

        const b = await readJsonBody(request);
        const nextStatus = String(b.status || '').trim().toLowerCase();
        if (!['pending', 'approved', 'rejected'].includes(nextStatus)) {
          return jsonResponse({ error: 'Invalid review status.' }, 400);
        }

        await db
          .prepare("UPDATE product_reviews SET status = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(nextStatus, id)
          .run();

        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          `review_${nextStatus}`,
          'review',
          String(id),
          `${String(existing.customer_name || '')} (${Number(existing.rating || 0)}/5) -> ${nextStatus}`
        );

        const slug = String(existing.product_slug || '');
        if (slug) {
          await purgeStorefrontEdgeCache(
            urlObj.origin,
            [
              `/api/store/products/${encodeURIComponent(slug)}`,
              `/product/${encodeURIComponent(slug)}`,
              `/api/store/products/${encodeURIComponent(slug)}/reviews`,
            ],
            waitUntil
          );
        }

        const [updatedRow, countsRow] = await db.batch([
          db
            .prepare(`
              SELECT r.id, r.product_id, r.customer_name, r.avatar_id, r.rating, r.message, r.status, r.created_at, r.updated_at,
                     COALESCE(p.name, 'Deleted Product') as product_name,
                     COALESCE(p.slug, '') as product_slug,
                     COALESCE(p.main_image, '') as product_image
              FROM product_reviews r
              LEFT JOIN products p ON p.id = r.product_id
              WHERE r.id = ?
            `)
            .bind(id),
          db.prepare(`
            SELECT
              COUNT(*) as allCount,
              SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pendingCount,
              SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approvedCount,
              SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejectedCount
            FROM product_reviews
          `),
        ]);
        const c = (countsRow.results?.[0] || {}) as Record<string, unknown>;
        return jsonResponse({
          review: updatedRow.results?.[0] || null,
          counts: {
            all: Number(c.allCount || 0),
            pending: Number(c.pendingCount || 0),
            approved: Number(c.approvedCount || 0),
            rejected: Number(c.rejectedCount || 0),
          },
        });
      }

      if (method === 'DELETE') {
        const existing = await db
          .prepare(`
            SELECT r.id, r.customer_name, r.rating, p.name as product_name, p.slug as product_slug
            FROM product_reviews r
            LEFT JOIN products p ON p.id = r.product_id
            WHERE r.id = ?
          `)
          .bind(id)
          .first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Review not found.' }, 404);

        await db.prepare('DELETE FROM product_reviews WHERE id = ?').bind(id).run();
        await deleteNotificationsForReviewD1(
          db,
          id,
          String(existing.customer_name || ''),
          String(existing.product_name || '')
        );
        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          'review_deleted',
          'review',
          String(id),
          `${String(existing.customer_name || '')} (${Number(existing.rating || 0)}/5)`
        );

        const slug = String(existing.product_slug || '');
        if (slug) {
          await purgeStorefrontEdgeCache(
            urlObj.origin,
            [
              `/api/store/products/${encodeURIComponent(slug)}`,
              `/product/${encodeURIComponent(slug)}`,
              `/api/store/products/${encodeURIComponent(slug)}/reviews`,
            ],
            waitUntil
          );
        }

        const countsRow = await db
          .prepare(`
            SELECT
              COUNT(*) as allCount,
              SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pendingCount,
              SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approvedCount,
              SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejectedCount
            FROM product_reviews
          `)
          .first<Record<string, unknown>>();
        return jsonResponse({
          success: true,
          counts: {
            all: Number(countsRow?.allCount || 0),
            pending: Number(countsRow?.pendingCount || 0),
            approved: Number(countsRow?.approvedCount || 0),
            rejected: Number(countsRow?.rejectedCount || 0),
          },
        });
      }
    }

    // ==========================================
    // ADMIN SETTINGS & NEWSLETTER
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/settings') {
      const auth = await authenticateAdminRequest(request, env, db, ['settings.view', 'settings.edit', 'settings.payment_config']);
      if ('error' in auth) return auth.error;
      return jsonResponse(await getStoreSettings(db));
    }

    if (method === 'PUT' && pathname === '/api/admin/settings') {
      const auth = await authenticateAdminRequest(request, env, db, ['settings.edit', 'settings.payment_config']);
      if ('error' in auth) return auth.error;

      const current = await getStoreSettings(db);
      const rawIncoming = (await readJsonBody(request)) as Partial<StoreSettings> & {
        expected_updated_at?: string;
        force_overwrite?: boolean;
      };
      const expectedUpdatedAt =
        typeof rawIncoming.expected_updated_at === 'string' ? rawIncoming.expected_updated_at.trim() : '';
      const forceOverwrite = rawIncoming.force_overwrite === true;
      if (expectedUpdatedAt && !forceOverwrite && current.updated_at && current.updated_at !== expectedUpdatedAt) {
        return jsonResponse(
          {
            error: 'Store settings were updated from another device. Reload the latest version before saving.',
            code: 'CONFLICT',
            current,
          },
          409
        );
      }
      const incoming = rawIncoming as Partial<StoreSettings>;
      const canEditGeneral = hasPermission(auth.user.permissions, 'settings.edit');
      const canEditPaymentConfig = hasPermission(auth.user.permissions, 'settings.payment_config');

      if (incoming.payment && !canEditPaymentConfig) {
        const paymentChanged = JSON.stringify({ ...current.payment, ...incoming.payment }) !== JSON.stringify(current.payment);
        if (paymentChanged) {
          return jsonResponse({ error: 'Permission settings.payment_config is required to modify payment accounts and checkout payment settings.' }, 403);
        }
      }

      if (!canEditGeneral) {
        const generalChanged =
          incoming.general !== undefined &&
          JSON.stringify({ ...current.general, ...incoming.general }) !== JSON.stringify(current.general);
        const shippingChanged =
          incoming.shipping !== undefined &&
          JSON.stringify({
            ...current.shipping,
            ...incoming.shipping,
            governorateRates: incoming.shipping.governorateRates || current.shipping.governorateRates,
          }) !== JSON.stringify(current.shipping);
        const appearanceChanged =
          incoming.appearance !== undefined &&
          JSON.stringify({ ...current.appearance, ...incoming.appearance }) !== JSON.stringify(current.appearance);
        const seoChanged =
          incoming.seo !== undefined &&
          JSON.stringify({ ...current.seo, ...incoming.seo }) !== JSON.stringify(current.seo);
        if (generalChanged || shippingChanged || appearanceChanged || seoChanged) {
          return jsonResponse({ error: 'Permission settings.edit is required to modify general, shipping, appearance, or SEO settings.' }, 403);
        }
      }

      const rawPayment = canEditPaymentConfig
        ? { ...current.payment, ...(incoming.payment || {}) }
        : { ...current.payment };

      const incomingChangedInstapayLink =
        canEditPaymentConfig &&
        incoming.payment?.instapayLink !== undefined &&
        incoming.payment.instapayLink !== current.payment.instapayLink;
      const incomingChangedInstapayQr =
        canEditPaymentConfig &&
        incoming.payment?.instapayQrUrl !== undefined &&
        incoming.payment.instapayQrUrl !== current.payment.instapayQrUrl;

      if ((rawPayment.instapayEnabled || incomingChangedInstapayLink) && rawPayment.instapayLink && !/^https?:\/\//i.test(rawPayment.instapayLink.trim())) {
        return jsonResponse({ error: 'InstaPay payment link must start with https:// or http://' }, 400);
      }
      if (
        (rawPayment.instapayEnabled || incomingChangedInstapayQr) &&
        rawPayment.instapayQrUrl &&
        !/^(https?:\/\/|\/uploads\/|\/assets\/|\/src\/assets\/)/i.test(rawPayment.instapayQrUrl.trim()) &&
        !SAFE_RASTER_DATA_IMAGE_RE.test(rawPayment.instapayQrUrl.trim())
      ) {
        return jsonResponse({ error: 'Invalid InstaPay QR image path or URL.' }, 400);
      }

      const mergedGeneral = canEditGeneral
        ? { ...current.general, ...(incoming.general || {}) }
        : { ...current.general };
      if (canEditGeneral) {
        const ig = normalizeSocialUrlD1(mergedGeneral.instagram, 'instagram');
        if (ig.error) return jsonResponse({ error: ig.error }, 400);
        const fb = normalizeSocialUrlD1(mergedGeneral.facebook, 'facebook');
        if (fb.error) return jsonResponse({ error: fb.error }, 400);
        const tt = normalizeSocialUrlD1(mergedGeneral.tiktok, 'tiktok');
        if (tt.error) return jsonResponse({ error: tt.error }, 400);
        mergedGeneral.instagram = ig.url;
        mergedGeneral.facebook = fb.url;
        mergedGeneral.tiktok = tt.url;
      }

      const generalWaChanged =
        canEditGeneral &&
        incoming.general?.whatsapp !== undefined &&
        incoming.general.whatsapp !== current.general.whatsapp;
      const paymentWaChanged =
        canEditPaymentConfig &&
        incoming.payment?.whatsappNumber !== undefined &&
        incoming.payment.whatsappNumber !== current.payment.whatsappNumber;
      if (generalWaChanged && !paymentWaChanged && canEditPaymentConfig) {
        rawPayment.whatsappNumber = mergedGeneral.whatsapp;
      } else if (paymentWaChanged && !generalWaChanged) {
        mergedGeneral.whatsapp = rawPayment.whatsappNumber;
      }

      const mergedAppearance = canEditGeneral
        ? { ...current.appearance, ...(incoming.appearance || {}) }
        : { ...current.appearance };
      const mergedSeo = canEditGeneral ? { ...current.seo, ...(incoming.seo || {}) } : { ...current.seo };

      if (canEditGeneral) {
        if (mergedGeneral.logoUrl) {
          mergedGeneral.logoUrl = String(mergedGeneral.logoUrl).replace(INVISIBLE_URL_CHARS_RE, '').trim();
          if (mergedGeneral.logoUrl && !isSafeImageUrlD1(mergedGeneral.logoUrl)) {
            return jsonResponse({ error: 'Invalid store logo image URL.' }, 400);
          }
        }
        if (mergedSeo.ogImage) {
          mergedSeo.ogImage = String(mergedSeo.ogImage).replace(INVISIBLE_URL_CHARS_RE, '').trim();
          if (mergedSeo.ogImage && !isSafeImageUrlD1(mergedSeo.ogImage)) {
            return jsonResponse({ error: 'Invalid SEO social image URL.' }, 400);
          }
        }
        if (mergedAppearance.accentColor && !SAFE_HEX_COLOR_RE.test(String(mergedAppearance.accentColor).trim())) {
          return jsonResponse({ error: 'Accent color must be a valid 6-digit hex color (e.g. #EC4858).' }, 400);
        }
      }

      const merged: StoreSettings = {
        general: mergedGeneral,
        payment: rawPayment,
        shipping: canEditGeneral
          ? {
              ...current.shipping,
              ...(incoming.shipping || {}),
              governorateRates: incoming.shipping?.governorateRates || current.shipping.governorateRates,
            }
          : current.shipping,
        appearance: mergedAppearance,
        seo: mergedSeo,
      };

      const nextSettingsUpdatedAt = nextRevisionTimestampD1(current.updated_at || null);
      await db
        .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, ?)")
        .bind(JSON.stringify(merged), nextSettingsUpdatedAt)
        .run();

      await purgeStorefrontEdgeCache(urlObj.origin, [], waitUntil);
      await logActivity(
        db,
        auth.user.id,
        auth.user.name,
        'settings_updated',
        'settings',
        'store_settings',
        'Updated store settings'
      );
      return jsonResponse(await getStoreSettings(db));
    }

    if (method === 'GET' && pathname === '/api/admin/newsletter') {
      const auth = await authenticateAdminRequest(request, env, db, 'newsletter.view');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all();
      return jsonResponse(rows.results || []);
    }

    const newsletterIdMatch = pathname.match(/^\/api\/admin\/newsletter\/(\d+)$/);
    if (method === 'DELETE' && newsletterIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'newsletter.delete');
      if ('error' in auth) return auth.error;
      await db.prepare('DELETE FROM newsletter_subscribers WHERE id = ?').bind(Number(newsletterIdMatch[1])).run();
      return jsonResponse({ success: true });
    }

    // ==========================================
    // ADMIN USERS, CUSTOM ROLES, PERMISSIONS & AUDIT LOGS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/permissions/catalog') {
      const auth = await authenticateAdminRequest(request, env, db, ['users.view', 'users.manage', 'roles.manage']);
      if ('error' in auth) return auth.error;
      return jsonResponse({
        categories: PERMISSION_CATEGORIES,
        permissions: PERMISSION_CATALOG,
        presets: Object.values(BUILTIN_ROLE_PRESETS),
        sensitiveKeys: Array.from(SENSITIVE_PERMISSION_KEYS),
        criticalKeys: Array.from(CRITICAL_PERMISSION_KEYS),
      });
    }

    if (method === 'GET' && pathname === '/api/admin/roles') {
      const auth = await authenticateAdminRequest(request, env, db, ['users.view', 'users.manage', 'roles.manage']);
      if ('error' in auth) return auth.error;
      const [customRoles, usersRes] = await Promise.all([
        loadCustomRolesFromD1(db),
        db.prepare('SELECT role, custom_role_id FROM users').all<{ role: string; custom_role_id?: string | null }>(),
      ]);
      const roleCounts = new Map<string, number>();
      for (const u of usersRes.results || []) {
        const key = u.custom_role_id ? `custom:${u.custom_role_id}` : `preset:${u.role}`;
        roleCounts.set(key, (roleCounts.get(key) || 0) + 1);
      }
      return jsonResponse({
        presets: Object.values(BUILTIN_ROLE_PRESETS).map((p) => ({
          ...p,
          users_count: roleCounts.get(`preset:${p.id}`) || 0,
        })),
        customRoles: customRoles.map((r) => ({
          ...r,
          users_count: roleCounts.get(`custom:${r.id}`) || 0,
        })),
      });
    }

    if (method === 'POST' && pathname === '/api/admin/roles') {
      const auth = await authenticateAdminRequest(request, env, db, 'roles.manage');
      if ('error' in auth) return auth.error;
      const b = await readJsonBody(request);
      const name = String(b.name || '').trim().slice(0, 80);
      const nameAr = String(b.name_ar || name).trim().slice(0, 80);
      const description = String(b.description || '').trim().slice(0, 260);
      const descriptionAr = String(b.description_ar || description).trim().slice(0, 260);
      const permissions = sanitizePermissionList(b.permissions);
      if (!name) return jsonResponse({ error: 'Role name is required.' }, 400);
      if (auth.user.role !== 'super_admin') {
        const escalating = permissions.filter((p) => !auth.user.permissions.includes(p));
        if (escalating.length > 0) {
          return jsonResponse({ error: 'You cannot assign permissions that you do not hold yourself.' }, 403);
        }
      }
      const dup = await db.prepare('SELECT id FROM custom_roles WHERE LOWER(name) = LOWER(?)').bind(name).first();
      if (dup) return jsonResponse({ error: `A custom role named "${name}" already exists.` }, 400);
      const id = `role_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const now = new Date().toISOString();
      await db
        .prepare(
          'INSERT INTO custom_roles (id, name, name_ar, description, description_ar, permissions_json, is_system, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)'
        )
        .bind(id, name, nameAr, description, descriptionAr, JSON.stringify(permissions), now, now)
        .run();
      const sensitiveGranted = permissions.filter((p) => SENSITIVE_PERMISSION_KEYS.has(p));
      await logSecurityAuditD1(
        db,
        auth.user.id,
        auth.user.name,
        'role_created',
        'custom_role',
        id,
        `Created custom role "${name}" with ${permissions.length} permissions`,
        sensitiveGranted.length > 0 ? 'warning' : 'info',
        { added_permissions: permissions, sensitive_granted: sensitiveGranted, role_after: id }
      );
      await logActivity(db, auth.user.id, auth.user.name, 'role_created', 'custom_role', id, name);
      return jsonResponse({ id, name, name_ar: nameAr, description, description_ar: descriptionAr, permissions, is_system: false, created_at: now, updated_at: now }, 201);
    }

    const customRoleIdMatch = pathname.match(/^\/api\/admin\/roles\/([^/]+)$/);
    if (customRoleIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'roles.manage');
      if ('error' in auth) return auth.error;
      const decodedRoleId = safeDecodeParam(customRoleIdMatch[1]);
      if (!decodedRoleId) return jsonResponse({ error: 'Invalid role ID.' }, 400);
      const roleId = decodedRoleId.trim();
      const existing = await db.prepare('SELECT * FROM custom_roles WHERE id = ?').bind(roleId).first<Record<string, unknown>>();
      if (!existing) return jsonResponse({ error: 'Custom role not found.' }, 404);

      if (method === 'PUT') {
        const b = await readJsonBody(request);
        const name = b.name !== undefined ? String(b.name).trim().slice(0, 80) : String(existing.name);
        if (!name) return jsonResponse({ error: 'Role name is required.' }, 400);
        const dup = await db.prepare('SELECT id FROM custom_roles WHERE LOWER(name) = LOWER(?) AND id != ?').bind(name, roleId).first();
        if (dup) return jsonResponse({ error: `Another custom role is already named "${name}".` }, 400);
        const prevPerms = sanitizePermissionList(JSON.parse(String(existing.permissions_json || '[]')));
        const nextPerms = b.permissions !== undefined ? sanitizePermissionList(b.permissions) : prevPerms;
        if (auth.user.role !== 'super_admin') {
          const escalating = nextPerms.filter((p) => !auth.user.permissions.includes(p));
          if (escalating.length > 0) {
            return jsonResponse({ error: 'You cannot assign permissions that you do not hold yourself.' }, 403);
          }
        }
        const nameAr = b.name_ar !== undefined ? String(b.name_ar).trim().slice(0, 80) || name : String(existing.name_ar || name);
        const description = b.description !== undefined ? String(b.description).trim().slice(0, 260) : String(existing.description || '');
        const descriptionAr = b.description_ar !== undefined ? String(b.description_ar).trim().slice(0, 260) : String(existing.description_ar || '');
        const now = new Date().toISOString();
        const diff = diffPermissions(prevPerms, nextPerms);
        await db
          .prepare('UPDATE custom_roles SET name = ?, name_ar = ?, description = ?, description_ar = ?, permissions_json = ?, updated_at = ? WHERE id = ?')
          .bind(name, nameAr, description, descriptionAr, JSON.stringify(nextPerms), now, roleId)
          .run();
        if (diff.added.length > 0 || diff.removed.length > 0) {
          await db.prepare('UPDATE users SET session_revoked_at = ? WHERE custom_role_id = ?').bind(Date.now(), roleId).run();
        }
        await logSecurityAuditD1(
          db,
          auth.user.id,
          auth.user.name,
          'role_updated',
          'custom_role',
          roleId,
          `Updated custom role "${name}" (+${diff.added.length} / -${diff.removed.length} perms)`,
          diff.sensitiveAdded.length > 0 ? 'critical' : 'info',
          { added_permissions: diff.added, removed_permissions: diff.removed, sensitive_granted: diff.sensitiveAdded }
        );
        return jsonResponse({ id: roleId, name, name_ar: nameAr, description, description_ar: descriptionAr, permissions: nextPerms, is_system: false, created_at: String(existing.created_at), updated_at: now });
      }

      if (method === 'DELETE') {
        const assignedRow = await db.prepare('SELECT COUNT(*) as cnt FROM users WHERE custom_role_id = ?').bind(roleId).first<{ cnt: number }>();
        if ((assignedRow?.cnt || 0) > 0) {
          return jsonResponse({ error: `Cannot delete role while ${assignedRow?.cnt} team member(s) are assigned to it.` }, 400);
        }
        await db.prepare('DELETE FROM custom_roles WHERE id = ?').bind(roleId).run();
        await logSecurityAuditD1(db, auth.user.id, auth.user.name, 'role_deleted', 'custom_role', roleId, `Deleted custom role "${String(existing.name)}"`, 'warning');
        return jsonResponse({ success: true });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/audit-logs') {
      const auth = await authenticateAdminRequest(request, env, db, 'audit_logs.view');
      if ('error' in auth) return auth.error;
      const actionFilter = (urlObj.searchParams.get('action') || '').trim().toLowerCase();
      const severityFilter = (urlObj.searchParams.get('severity') || '').trim().toLowerCase();
      const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();
      const limit = Math.min(500, Math.max(10, Number(urlObj.searchParams.get('limit')) || 150));

      const rowsRes = await db
        .prepare('SELECT * FROM security_audit_logs ORDER BY created_at DESC, id DESC LIMIT 500')
        .all<Record<string, unknown>>();
      let logs = (rowsRes.results || []).map((r) => {
        let metadata: Record<string, unknown> | undefined = undefined;
        try {
          if (r.metadata_json) metadata = JSON.parse(String(r.metadata_json));
        } catch {
          metadata = undefined;
        }
        return {
          id: Number(r.id),
          user_id: r.user_id !== null && r.user_id !== undefined ? Number(r.user_id) : null,
          user_name: String(r.user_name || 'System'),
          action: String(r.action),
          entity_type: String(r.entity_type || ''),
          entity_id: String(r.entity_id || ''),
          details: String(r.details || ''),
          severity: String(r.severity || 'info'),
          metadata,
          created_at: String(r.created_at || ''),
        };
      });
      if (actionFilter && actionFilter !== 'all') {
        logs = logs.filter((l) => l.action.toLowerCase() === actionFilter);
      }
      if (severityFilter && ['info', 'warning', 'critical'].includes(severityFilter)) {
        logs = logs.filter((l) => l.severity === severityFilter);
      }
      if (search) {
        logs = logs.filter(
          (l) =>
            l.user_name.toLowerCase().includes(search) ||
            l.entity_id.toLowerCase().includes(search) ||
            l.details.toLowerCase().includes(search) ||
            l.action.toLowerCase().includes(search)
        );
      }
      return jsonResponse({ logs: logs.slice(0, limit), total: logs.length });
    }

    if (method === 'GET' && pathname === '/api/admin/users') {
      const auth = await authenticateAdminRequest(request, env, db, ['users.view', 'users.manage']);
      if ('error' in auth) return auth.error;
      const [rows, customRoles] = await Promise.all([
        db
          .prepare('SELECT id, email, name, role, custom_role_id, permission_overrides_json, is_active, created_at, last_login_at FROM users ORDER BY id ASC')
          .all<Record<string, unknown>>(),
        loadCustomRolesFromD1(db),
      ]);
      const hydrated = (rows.results || []).map((u) => {
        const role = String(u.role) as AdminRole;
        const customRoleId = u.custom_role_id ? String(u.custom_role_id) : null;
        const overrides = parsePermissionOverridesJson(u.permission_overrides_json);
        return {
          id: Number(u.id),
          email: String(u.email),
          name: String(u.name),
          role,
          custom_role_id: customRoleId,
          permission_overrides: overrides,
          effective_permissions: resolveEffectivePermissions(role, customRoleId, overrides, customRoles),
          is_active: Number(u.is_active ?? 1),
          created_at: String(u.created_at || ''),
          last_login_at: u.last_login_at ? String(u.last_login_at) : null,
        };
      });
      return jsonResponse(hydrated);
    }

    if (method === 'POST' && pathname === '/api/admin/users') {
      const auth = await authenticateAdminRequest(request, env, db, 'users.manage');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const email = String(b.email || '').trim().toLowerCase();
      const name = String(b.name || '').trim();
      const password = String(b.password || '');
      const role = String(b.role || 'order_manager') as AdminRole;
      const customRoleId = b.custom_role_id ? String(b.custom_role_id).trim() : null;
      const overrides = sanitizePermissionOverrides(b.permission_overrides);

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || password.length < MIN_ADMIN_PASSWORD_LEN) {
        return jsonResponse({ error: 'Name, valid email, and password (8+ chars) are required.' }, 400);
      }
      if (password.length > MAX_ADMIN_PASSWORD_LEN) {
        return jsonResponse({ error: 'Password cannot exceed 128 characters.' }, 400);
      }
      if (!isValidAdminRole(role)) {
        return jsonResponse({ error: 'Invalid role selected.' }, 400);
      }
      const customRoles = await loadCustomRolesFromD1(db);
      if (customRoleId && !customRoles.some((r) => r.id === customRoleId)) {
        return jsonResponse({ error: 'Selected custom role does not exist.' }, 400);
      }
      if (role === 'super_admin' && auth.user.role !== 'super_admin') {
        return jsonResponse({ error: 'Only a Super Admin can create another Super Admin account.' }, 403);
      }
      const candidatePerms = resolveEffectivePermissions(role, customRoleId, overrides, customRoles);
      if (auth.user.role !== 'super_admin') {
        const escalating = candidatePerms.filter((p) => !auth.user.permissions.includes(p));
        if (escalating.length > 0) {
          return jsonResponse({ error: 'You cannot grant permissions that you do not possess yourself.' }, 403);
        }
      }

      const dup = await db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').bind(email).first();
      if (dup) return jsonResponse({ error: 'A staff account with this email already exists.' }, 400);

      const hash = await hashPassword(password);
      const res = await db
        .prepare('INSERT INTO users (email, name, password_hash, role, custom_role_id, permission_overrides_json, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)')
        .bind(email, name, hash, role, customRoleId, JSON.stringify(overrides))
        .run();

      const newId = Number(res.meta.last_row_id);
      const sensitiveGranted = candidatePerms.filter((p) => SENSITIVE_PERMISSION_KEYS.has(p));
      await logSecurityAuditD1(
        db,
        auth.user.id,
        auth.user.name,
        sensitiveGranted.length > 0 ? 'sensitive_access_granted' : 'staff_created',
        'user',
        `${name} <${email}>`,
        `Created staff account (${customRoleId || role}) with ${candidatePerms.length} effective permissions`,
        sensitiveGranted.length > 0 ? 'critical' : 'info',
        { target_user_id: newId, target_email: email, role_after: customRoleId || role, added_permissions: candidatePerms, sensitive_granted: sensitiveGranted }
      );
      await logActivity(db, auth.user.id, auth.user.name, 'staff_created', 'user', String(newId), `${email} (${customRoleId || role})`);
      const created = await db.prepare('SELECT id, email, name, role, custom_role_id, permission_overrides_json, is_active, created_at, last_login_at FROM users WHERE id = ?').bind(newId).first<Record<string, unknown>>();
      return jsonResponse(
        {
          ...(created || { id: newId, email, name, role, is_active: 1 }),
          custom_role_id: customRoleId,
          permission_overrides: overrides,
          effective_permissions: candidatePerms,
        },
        201
      );
    }

    const userIdMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (userIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'users.manage');
      if ('error' in auth) return auth.error;
      const id = Number(userIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'User not found.' }, 404);

        const b = await readJsonBody(request);
        const role = String(b.role ?? existing.role) as AdminRole;
        if (!isValidAdminRole(role)) {
          return jsonResponse({ error: 'Invalid role selected.' }, 400);
        }
        const customRoleId =
          b.custom_role_id !== undefined
            ? b.custom_role_id
              ? String(b.custom_role_id).trim()
              : null
            : existing.custom_role_id
            ? String(existing.custom_role_id)
            : null;
        const customRoles = await loadCustomRolesFromD1(db);
        if (customRoleId && !customRoles.some((r) => r.id === customRoleId)) {
          return jsonResponse({ error: 'Selected custom role does not exist.' }, 400);
        }
        const prevOverrides = parsePermissionOverridesJson(existing.permission_overrides_json);
        const nextOverrides =
          b.permission_overrides !== undefined ? sanitizePermissionOverrides(b.permission_overrides) : prevOverrides;

        if ((String(existing.role) === 'super_admin' || role === 'super_admin') && auth.user.role !== 'super_admin') {
          return jsonResponse({ error: 'Only a Super Admin can modify or assign Super Admin accounts.' }, 403);
        }

        const beforePerms = resolveEffectivePermissions(
          String(existing.role) as AdminRole,
          existing.custom_role_id ? String(existing.custom_role_id) : null,
          prevOverrides,
          customRoles
        );
        const afterPerms = resolveEffectivePermissions(role, customRoleId, nextOverrides, customRoles);
        if (auth.user.role !== 'super_admin') {
          const escalating = afterPerms.filter((p) => !auth.user.permissions.includes(p));
          if (escalating.length > 0) {
            return jsonResponse({ error: 'You cannot grant permissions that you do not possess yourself.' }, 403);
          }
        }

        const isActive =
          b.is_active !== undefined
            ? b.is_active === false || b.is_active === 0 || b.is_active === '0'
              ? 0
              : 1
            : Number(existing.is_active ?? 1);
        const name = String(b.name ?? existing.name).trim();
        if (!name) return jsonResponse({ error: 'Staff name is required.' }, 400);

        if (String(existing.role) === 'super_admin' && (role !== 'super_admin' || isActive === 0)) {
          const otherSuper = await db
            .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin' AND is_active = 1 AND id != ?")
            .bind(id)
            .first<{ cnt: number }>();
          if ((otherSuper?.cnt || 0) === 0) {
            return jsonResponse({ error: 'At least one active Super Admin account must remain.' }, 400);
          }
        }

        const permDiff = diffPermissions(beforePerms, afterPerms);
        const accessChanged =
          String(existing.role) !== role ||
          (existing.custom_role_id ? String(existing.custom_role_id) : null) !== customRoleId ||
          permDiff.added.length > 0 ||
          permDiff.removed.length > 0;
        const newPassword = b.password ? String(b.password) : '';
        const shouldRevoke = isActive === 0 || (id !== auth.user.id && (Boolean(newPassword) || accessChanged));

        if (newPassword) {
          if (newPassword.length < MIN_ADMIN_PASSWORD_LEN) {
            return jsonResponse({ error: 'Password must be at least 8 characters.' }, 400);
          }
          if (newPassword.length > MAX_ADMIN_PASSWORD_LEN) {
            return jsonResponse({ error: 'Password cannot exceed 128 characters.' }, 400);
          }
          const hash = await hashPassword(newPassword);
          await db
            .prepare('UPDATE users SET name = ?, role = ?, custom_role_id = ?, permission_overrides_json = ?, is_active = ?, password_hash = ?, session_revoked_at = ? WHERE id = ?')
            .bind(name, role, customRoleId, JSON.stringify(nextOverrides), isActive, hash, Date.now(), id)
            .run();
        } else if (shouldRevoke) {
          await db
            .prepare('UPDATE users SET name = ?, role = ?, custom_role_id = ?, permission_overrides_json = ?, is_active = ?, session_revoked_at = ? WHERE id = ?')
            .bind(name, role, customRoleId, JSON.stringify(nextOverrides), isActive, Date.now(), id)
            .run();
        } else {
          await db
            .prepare('UPDATE users SET name = ?, role = ?, custom_role_id = ?, permission_overrides_json = ?, is_active = ? WHERE id = ?')
            .bind(name, role, customRoleId, JSON.stringify(nextOverrides), isActive, id)
            .run();
        }

        const beforeRoleLabel = existing.custom_role_id ? String(existing.custom_role_id) : String(existing.role);
        const afterRoleLabel = customRoleId || role;
        if (accessChanged) {
          await logSecurityAuditD1(
            db,
            auth.user.id,
            auth.user.name,
            permDiff.sensitiveAdded.length > 0 ? 'sensitive_access_granted' : 'permission_changed',
            'user',
            `${name} <${String(existing.email)}>`,
            `Updated access (${beforeRoleLabel} -> ${afterRoleLabel}): +${permDiff.added.length} / -${permDiff.removed.length} permissions`,
            permDiff.sensitiveAdded.length > 0 ? 'critical' : 'warning',
            {
              target_user_id: id,
              target_email: String(existing.email),
              role_before: beforeRoleLabel,
              role_after: afterRoleLabel,
              added_permissions: permDiff.added,
              removed_permissions: permDiff.removed,
              sensitive_granted: permDiff.sensitiveAdded,
            }
          );
        } else {
          await logSecurityAuditD1(db, auth.user.id, auth.user.name, 'staff_updated', 'user', `${name} <${String(existing.email)}>`, `Updated profile/status (active=${isActive === 1})`, isActive === 0 ? 'warning' : 'info');
        }
        await logActivity(db, auth.user.id, auth.user.name, 'staff_updated', 'user', String(id), `${name} (${afterRoleLabel})`);
        const updated = await db.prepare('SELECT id, email, name, role, custom_role_id, permission_overrides_json, is_active, created_at, last_login_at FROM users WHERE id = ?').bind(id).first<Record<string, unknown>>();
        return jsonResponse({
          ...(updated || {}),
          custom_role_id: customRoleId,
          permission_overrides: nextOverrides,
          effective_permissions: afterPerms,
        });
      }

      if (method === 'DELETE') {
        if (auth.user.id === id) {
          return jsonResponse({ error: 'You cannot delete your own active session account.' }, 400);
        }
        const existing = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<{ id: number; name: string; email: string; role: string; custom_role_id?: string | null }>();
        if (!existing) return jsonResponse({ error: 'User not found.' }, 404);
        if (existing.role === 'super_admin' && auth.user.role !== 'super_admin') {
          return jsonResponse({ error: 'Only a Super Admin can delete a Super Admin account.' }, 403);
        }
        if (existing.role === 'super_admin') {
          const otherSuper = await db
            .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin' AND is_active = 1 AND id != ?")
            .bind(id)
            .first<{ cnt: number }>();
          if ((otherSuper?.cnt || 0) === 0) {
            return jsonResponse({ error: 'Cannot delete the only active Super Admin account.' }, 400);
          }
        }
        await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
        await logSecurityAuditD1(db, auth.user.id, auth.user.name, 'staff_deleted', 'user', `${existing.name} <${existing.email}>`, `Deleted staff account (${existing.custom_role_id || existing.role})`, 'warning');
        await logActivity(db, auth.user.id, auth.user.name, 'staff_deleted', 'user', String(id), existing.email);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN REPORTS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/reports') {
      const auth = await authenticateAdminRequest(request, env, db, 'reports.view');
      if ('error' in auth) return auth.error;

      const hasDateFilter = Boolean(urlObj.searchParams.get('from') || urlObj.searchParams.get('to'));
      const from = urlObj.searchParams.get('from') || '2000-01-01';
      const to = urlObj.searchParams.get('to') || '2099-12-31';

      const [salesRes, statusRes, paymentRes, topProductsRes, customersRes, inventoryRes] = await db.batch([
        db
          .prepare(`
            SELECT substr(created_at, 1, 10) as date,
                   COUNT(*) as orders_count,
                   COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN subtotal ELSE 0 END), 0) as gross_subtotal,
                   COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN discount_amount ELSE 0 END), 0) as total_discounts,
                   COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN shipping_cost ELSE 0 END), 0) as total_shipping,
                   COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN MAX(0, total_amount - CASE WHEN refund_status = 'executed' THEN COALESCE(refunded_amount, 0) ELSE 0 END) ELSE 0 END), 0) as net_revenue
            FROM orders
            WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?
            GROUP BY substr(created_at, 1, 10)
            ORDER BY date DESC
          `)
          .bind(from, to),
        db
          .prepare(`
            SELECT order_status, COUNT(*) as count,
                   COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN MAX(0, total_amount - CASE WHEN refund_status = 'executed' THEN COALESCE(refunded_amount, 0) ELSE 0 END) ELSE total_amount END), 0) as amount
            FROM orders
            WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?
            GROUP BY order_status
          `)
          .bind(from, to),
        db
          .prepare(`
            SELECT payment_method, payment_status, COUNT(*) as count,
                   COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN MAX(0, total_amount - CASE WHEN refund_status = 'executed' THEN COALESCE(refunded_amount, 0) ELSE 0 END) ELSE total_amount END), 0) as amount
            FROM orders
            WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?
            GROUP BY payment_method, payment_status
          `)
          .bind(from, to),
        db
          .prepare(`
            SELECT oi.product_name, oi.product_sku, SUM(oi.quantity) as units_sold, COALESCE(SUM(oi.line_total), 0) as revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            WHERE substr(o.created_at, 1, 10) >= ? AND substr(o.created_at, 1, 10) <= ?
              AND o.order_status NOT IN ('cancelled', 'refunded')
            GROUP BY oi.product_name, oi.product_sku
            ORDER BY units_sold DESC
            LIMIT 20
          `)
          .bind(from, to),
        hasDateFilter
          ? db
              .prepare(`
                SELECT customer_name as full_name, phone, governorate,
                       COUNT(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN 1 END) as orders_count,
                       COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN MAX(0, total_amount - CASE WHEN refund_status = 'executed' THEN COALESCE(refunded_amount, 0) ELSE 0 END) ELSE 0 END), 0) as total_spent,
                       MAX(created_at) as last_order_at
                FROM orders
                WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?
                GROUP BY phone
                ORDER BY total_spent DESC
                LIMIT 50
              `)
              .bind(from, to)
          : db.prepare(
              'SELECT full_name, phone, governorate, orders_count, total_spent, last_order_at FROM customers ORDER BY total_spent DESC LIMIT 50'
            ),
        db.prepare(`
          SELECT p.name, p.sku, COALESCE(c.name, '') as category_name, p.stock_quantity, p.low_stock_threshold, p.regular_price, p.sale_price, p.status
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          ORDER BY p.stock_quantity ASC
        `),
      ]);

      return jsonResponse(
        redactReportsForPermissions(
          {
            salesByDay: (salesRes.results || []) as Array<Record<string, unknown>>,
            ordersSummary: (statusRes.results || []) as Array<Record<string, unknown>>,
            paymentMethods: (paymentRes.results || []) as Array<Record<string, unknown>>,
            topProducts: (topProductsRes.results || []) as Array<Record<string, unknown>>,
            customersReport: (customersRes.results || []) as Array<Record<string, unknown>>,
            inventoryReport: (inventoryRes.results || []) as Array<Record<string, unknown>>,
          },
          auth.user.permissions
        )
      );
    }

    if (method === 'GET' && pathname === '/api/admin/intelligence') {
      const auth = await authenticateAdminRequest(request, env, db, 'reports.financial_metrics');
      if ('error' in auth) return auth.error;

      const from = urlObj.searchParams.get('from')?.trim() || undefined;
      const to = urlObj.searchParams.get('to')?.trim() || undefined;

      const [ordersRes, productsRes, categoriesRes, customersRes, expensesRes, incomesRes] = await db.batch([
        db.prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC'),
        db.prepare('SELECT * FROM products'),
        db.prepare('SELECT * FROM categories'),
        db.prepare('SELECT * FROM customers'),
        db.prepare('SELECT * FROM expenses ORDER BY expense_date DESC, id DESC'),
        db.prepare('SELECT * FROM finance_incomes ORDER BY income_date DESC, id DESC'),
      ]);

      const hydratedOrders = await hydrateOrders(
        db,
        (ordersRes.results || []) as Array<Record<string, unknown>>,
        undefined,
        { includeTrackingEvents: false }
      );

      const report = computeBusinessIntelligence({
        environment: 'production',
        orders: hydratedOrders as unknown as SharedOrder[],
        products: (productsRes.results || []) as unknown as SharedProduct[],
        categories: (categoriesRes.results || []) as unknown as SharedCategory[],
        customers: (customersRes.results || []) as unknown as SharedCustomer[],
        expenses: (expensesRes.results || []) as unknown as SharedExpense[],
        otherIncomes: (incomesRes.results || []) as unknown as SharedFinanceIncome[],
        from,
        to,
        costAssumptionNote: null,
      });

      return jsonResponse(
        redactBusinessIntelligenceForPermissions(
          report as unknown as Record<string, unknown>,
          auth.user.permissions
        )
      );
    }

    return jsonResponse({ error: `API route not found: ${method} ${pathname}` }, 404);
  } catch (err) {
    console.error('Unhandled API error:', err);
    return jsonResponse({ error: 'Internal server error.' }, 500);
  }
}
