import 'dotenv/config';
import { AsyncLocalStorage } from 'node:async_hooks';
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
  FIGURINE_IMAGES,
} from './src/lib/localStoreSeed.ts';
import { getLocalizedProductText } from './src/i18n.ts';
import { isValidReviewAvatarId } from './src/lib/reviewAvatars.ts';
import {
  computeBusinessIntelligence,
  computeFinanceSummary,
  computeOrderFinancialBreakdown,
} from './src/lib/businessIntelligence.ts';
import {
  getLifecycleStageForOrderStatus,
  LIFECYCLE_STAGE_RANK,
  type LifecycleStageKey,
} from './src/utils/whatsappMessaging.ts';
import { getDefaultVoiceStatusForItems, isVoiceEnabledProduct } from './src/utils/productVoice.ts';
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
} from './src/lib/rbac.ts';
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
} from './src/lib/notificationUtils.ts';
import type {
  ActivityLog,
  AdminRole,
  AdminUser,
  BankReconciliationMatch,
  BankStatementSnapshot,
  Category,
  CmsPage,
  Coupon,
  Customer,
  CustomerSegment,
  CustomRoleDefinition,
  Expense,
  FinanceIncome,
  FinanceIncomeCategory,
  FinanceIncomeStatus,
  JournalEntry,
  JournalSourceModule,
  ExpenseCategory,
  HomepageSection,
  InventoryLog,
  NotificationItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderTrackingEvent,
  PaymentMethod,
  PaymentStatus,
  PermissionKey,
  PermissionOverrides,
  Product,
  ProductImage,
  ProductReview,
  ProductVariant,
  RefundStatus,
  ReviewStatus,
  SecurityAuditLog,
  StoreSettings,
  VoiceStatus,
  WhatsAppMessageLog,
  WhatsAppMessageStage,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'bimmypo-db.json');
const SANDBOX_DB_FILE = path.join(DATA_DIR, 'bimmypo-sandbox-db.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const PROOFS_DIR = path.join(UPLOADS_DIR, 'proofs');
const MEDIA_DIR = path.join(UPLOADS_DIR, 'media');
const PDFS_DIR = path.join(DATA_DIR, 'pdfs');

type DbEnv = 'production' | 'sandbox';
const requestEnvStore = new AsyncLocalStorage<DbEnv>();
const dbEnvMap = new WeakMap<StoreDatabase, DbEnv>();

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
  customRoleId?: string | null;
  permissionOverrides?: PermissionOverrides;
  permissions?: PermissionKey[];
  exp: number;
}

interface AuthenticatedSession extends StoredSession {
  permissions: PermissionKey[];
  customRoleId: string | null;
  permissionOverrides: PermissionOverrides;
}

interface StoredOrder extends Order {
  idempotency_key?: string | null;
}

interface StoredExpense extends Expense {
  idempotency_key?: string | null;
}

interface StoredFinanceIncome extends FinanceIncome {
  idempotency_key?: string | null;
}

interface StoredReview extends ProductReview {
  idempotency_key?: string | null;
}

interface StoreDatabase {
  seedVersion?: number;
  syncVersion?: number;
  lastSyncAt?: string;
  settingsUpdatedAt?: string;
  proofSecret?: string;
  sandboxMeta?: {
    generatedAt: string;
    costAssumptionNote: string;
    ordersTarget: number;
    windowStart: string;
    windowEnd: string;
  };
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
    income?: number;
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
  otherIncomes?: StoredFinanceIncome[];
  reviews?: StoredReview[];
  inventoryLogs: InventoryLog[];
  newsletter: Array<{ id: number; email: string; created_at: string }>;
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  customRoles?: CustomRoleDefinition[];
  securityAuditLogs?: SecurityAuditLog[];
  accounting?: {
    manualEntries: JournalEntry[];
    reconciliationMatches: BankReconciliationMatch[];
    bankStatements: Record<string, BankStatementSnapshot>;
    nextJournalSeq?: number;
  };
  samuraiIncenseSeededV1?: boolean;
  dachshundHolderSeededV1?: boolean;
  dachshund3dCopyV2?: boolean;
  dachshundImagesV3?: boolean;
  dachshundCopyV4?: boolean;
  dachshundChestnutV5?: boolean;
  catalogPolishV6?: boolean;
  spidermanPopcornSeededV1?: boolean;
  spidermanPopcornCopyV2?: boolean;
  unifiedCharactersCategoryV7?: boolean;
  batmanPopcornSeededV1?: boolean;
}

function logSecurityAudit(
  db: StoreDatabase,
  userId: number | null | undefined,
  userName: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string,
  severity: 'info' | 'warning' | 'critical' = 'info',
  metadata?: SecurityAuditLog['metadata']
): void {
  const prodDb = loadDb('production');
  prodDb.securityAuditLogs = prodDb.securityAuditLogs || [];
  const nextId = (prodDb.securityAuditLogs[0]?.id || 0) + 1;
  prodDb.securityAuditLogs.unshift({
    id: nextId,
    user_id: userId ?? null,
    user_name: userName,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
    severity,
    metadata,
    created_at: nowIso(),
  });
  if (prodDb.securityAuditLogs.length > 500) {
    prodDb.securityAuditLogs = prodDb.securityAuditLogs.slice(0, 500);
  }
  saveDb(prodDb, 'production');
  if (db === prodDb) {
    db.securityAuditLogs = prodDb.securityAuditLogs;
  }
}

function getEffectiveSessionPermissions(authDb: StoreDatabase, user: { role: AdminRole; custom_role_id?: string | null; permission_overrides?: PermissionOverrides }): PermissionKey[] {
  return resolveEffectivePermissions(
    user.role,
    user.custom_role_id || null,
    user.permission_overrides || null,
    authDb.customRoles || []
  );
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

const ALLOWED_PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'pending_verification', 'paid', 'rejected', 'refunded'];
const ALLOWED_REFUND_STATUSES: RefundStatus[] = ['none', 'requested', 'approved', 'executed'];
const ALLOWED_VOICE_STATUSES: VoiceStatus[] = ['not_needed', 'awaiting_audio', 'audio_received', 'installed_tested'];
const ALLOWED_ORDER_SOURCES: OrderSource[] = ['website', 'whatsapp', 'instagram', 'tiktok', 'phone', 'manual'];
const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PDF_DATA_URL_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PROOF_UPLOAD_PATH_RE = /^\/uploads\/proofs\/[a-zA-Z0-9._-]+$/;
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_INLINE_IMAGE_DATA_URL_LEN = 2_000_000;
const MAX_MONEY_AMOUNT = 100_000_000;

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isValidCalendarDate(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [yStr, mStr, dStr] = raw.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function stripProofQuery(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/uploads/proofs/')) return trimmed;
  const qIdx = trimmed.indexOf('?');
  return qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
}

function getProofSecret(db: StoreDatabase): string {
  const envSecret = String(process.env.SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;
  if (!db.proofSecret) {
    db.proofSecret = crypto.randomBytes(32).toString('hex');
    saveDb(db);
  }
  return db.proofSecret;
}

function signProofUrl(rawUrl: string | null | undefined, db: StoreDatabase, ttlSeconds = 86400): string | null {
  if (!rawUrl) return null;
  const clean = stripProofQuery(rawUrl);
  const match = clean.match(/^\/uploads\/proofs\/([a-zA-Z0-9._-]+)$/);
  if (!match) return rawUrl;
  const filename = match[1];
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac('sha256', getProofSecret(db))
    .update(`proof:${filename}:${exp}`)
    .digest('hex')
    .slice(0, 32);
  return `/uploads/proofs/${filename}?exp=${exp}&sig=${sig}`;
}

function verifyProofToken(filename: string, expRaw: unknown, sigRaw: unknown, db: StoreDatabase): boolean {
  const expStr = typeof expRaw === 'string' ? expRaw.trim() : '';
  const sigStr = typeof sigRaw === 'string' ? sigRaw.trim() : '';
  if (!expStr || !sigStr) return false;
  const exp = Number(expStr);
  if (!Number.isInteger(exp) || Math.floor(Date.now() / 1000) > exp) return false;
  const expected = crypto
    .createHmac('sha256', getProofSecret(db))
    .update(`proof:${filename}:${exp}`)
    .digest('hex')
    .slice(0, 32);
  return timingSafeTextEqual(sigStr, expected);
}

function computeProofSha256(canonicalProofUrl: string | null): string | null {
  if (!canonicalProofUrl) return null;
  if (canonicalProofUrl.startsWith('/uploads/proofs/')) {
    const safeName = path.basename(canonicalProofUrl);
    const resolved = path.resolve(PROOFS_DIR, safeName);
    if (resolved.startsWith(PROOFS_DIR + path.sep) && fs.existsSync(resolved)) {
      const buf = fs.readFileSync(resolved);
      return crypto.createHash('sha256').update(buf).digest('hex');
    }
    return null;
  }
  if (canonicalProofUrl.startsWith('data:')) {
    const commaIdx = canonicalProofUrl.indexOf(',');
    if (commaIdx > 0) {
      const buf = Buffer.from(canonicalProofUrl.slice(commaIdx + 1), 'base64');
      return crypto.createHash('sha256').update(buf).digest('hex');
    }
  }
  return null;
}

function computeOrderFinancials(o: Order) {
  const total = roundMoney(Math.max(0, Number(o.total_amount || 0)));
  const dueNow =
    o.amount_due_now !== undefined &&
    o.amount_due_now !== null &&
    Number.isFinite(Number(o.amount_due_now)) &&
    Number(o.amount_due_now) >= 0
      ? Math.min(total, roundMoney(Number(o.amount_due_now)))
      : o.payment_plan === 'full_100'
      ? total
      : Math.round(total * 0.5);
  const remainingCod = roundMoney(Math.max(0, total - dueNow));
  const isCancelled = o.order_status === 'cancelled';
  const isFullRefunded = o.order_status === 'refunded';
  const isActive = !isCancelled && !isFullRefunded;
  const codSettled = Boolean(o.cod_settled) && isActive;
  const depositCollected = isActive && o.payment_status === 'paid' ? dueNow : 0;
  const codCollected = isActive && remainingCod > 0 && codSettled ? remainingCod : 0;
  const confirmedPaidGross = roundMoney(depositCollected + codCollected);

  let executedRefund = 0;
  if (isFullRefunded) {
    const recorded = Number(o.refunded_amount || 0);
    if (Number.isFinite(recorded) && recorded > 0) {
      executedRefund = roundMoney(Math.min(total, recorded));
    } else if (o.payment_status === 'refunded') {
      executedRefund = dueNow;
    }
  } else if (isActive && o.refund_status === 'executed') {
    const recorded = Number(o.refunded_amount || 0);
    if (Number.isFinite(recorded) && recorded > 0) {
      executedRefund = roundMoney(Math.min(confirmedPaidGross, recorded));
    }
  }

  const netOrderSales = isActive ? roundMoney(Math.max(0, total - executedRefund)) : 0;
  const collectedCash = isActive ? roundMoney(Math.max(0, confirmedPaidGross - executedRefund)) : 0;
  const pendingPrepayment = isActive && o.payment_status !== 'paid' ? dueNow : 0;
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

function safeDecodeParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function toAsciiDigits(raw: string): string {
  return String(raw ?? '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function parseNumericInput(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val === null || val === undefined) return NaN;
  const normalized = toAsciiDigits(String(val)).replace(/[٬،,]/g, '').trim();
  if (!normalized) return NaN;
  return Number(normalized);
}

function normalizePhoneDigits(phone: string): string {
  return toAsciiDigits(phone).replace(/\D/g, '');
}

const INVISIBLE_URL_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const DANGEROUS_SCHEME_RE = /^(javascript|data|vbscript|file|blob):/i;

function isSafeHttpUrl(raw: string): boolean {
  const val = raw.replace(INVISIBLE_URL_CHARS_RE, '').trim();
  if (!val) return true;
  if (!/^https?:\/\//i.test(val)) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeSocialUrl(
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
      return { url: '', error: `Social links must be valid http:// or https:// web addresses.` };
    }
    return { url: candidate };
  } catch {
    return { url: '', error: `Invalid ${platform} link format.` };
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

function normalizeCtaLink(raw: string): { url: string; valid: boolean } {
  const val = String(raw ?? '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
  if (!val) return { url: '', valid: true };
  if (val.toLowerCase() === 'whatsapp') return { url: 'whatsapp', valid: true };
  if (DANGEROUS_SCHEME_RE.test(val)) return { url: '', valid: false };
  if (val.startsWith('/') && !val.startsWith('//') && !val.includes('..')) {
    return { url: val, valid: true };
  }
  const candidate =
    /^https?:\/\//i.test(val)
      ? val
      : /^[a-z0-9.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(val)
      ? `https://${val}`
      : '';
  if (candidate && isSafeHttpUrl(candidate)) {
    return { url: candidate, valid: true };
  }
  return { url: '', valid: false };
}

function isSafeCtaLink(raw: string): boolean {
  return normalizeCtaLink(raw).valid;
}

function isSafeImageUrl(raw: string): boolean {
  const val = raw.replace(INVISIBLE_URL_CHARS_RE, '').trim();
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
  const val = stripProofQuery(raw);
  if (SAFE_PROOF_UPLOAD_PATH_RE.test(val) && !val.includes('..')) {
    return true;
  }
  if (val.length > MAX_INLINE_IMAGE_DATA_URL_LEN) return false;
  const match = val.match(/^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return false;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const sampleB64 = match[2].slice(0, 32);
  try {
    const sampleBuf = Buffer.from(sampleB64, 'base64');
    return hasValidImageSignature(sampleBuf, mime);
  } catch {
    return false;
  }
}

function generateUniqueOrderNumber(db: StoreDatabase): string {
  const yearPrefix = new Date().getFullYear().toString().slice(-2);
  for (let attempt = 0; attempt < 10; attempt++) {
    const timePart = String(Date.now()).slice(-5);
    const randPart = crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 3);
    const candidate = `2BS-${yearPrefix}${timePart}${randPart}`;
    if (!db.orders.some((o) => o.order_number === candidate)) {
      return candidate;
    }
  }
  return `2BS-${yearPrefix}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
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

function nextRevisionTimestamp(prev?: string | null): string {
  const iso = new Date().toISOString();
  if (!prev || iso !== prev) return iso;
  const ms = Date.parse(prev);
  return Number.isFinite(ms) ? new Date(ms + 1).toISOString() : `${iso}-${++saveDbSeq}`;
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

const MIN_ADMIN_PASSWORD_LEN = 8;
const MAX_ADMIN_PASSWORD_LEN = 128;
const LOGIN_LOCKOUT_MAX_ATTEMPTS = 5;
const LOGIN_LOCKOUT_WINDOW_MS = 10 * 60 * 1000;

const accountLoginFailures = new Map<string, { failures: number; lockedUntil: number; lastFailedAt: number }>();

function checkAccountLockout(email: string): number {
  const key = email.trim().toLowerCase();
  if (!key) return 0;
  const now = Date.now();
  const entry = accountLoginFailures.get(key);
  if (!entry) return 0;
  if (entry.lockedUntil > now) {
    return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
  }
  if (now - entry.lastFailedAt > LOGIN_LOCKOUT_WINDOW_MS) {
    accountLoginFailures.delete(key);
  }
  return 0;
}

function recordAccountLoginFailure(email: string): { locked: boolean; retryAfterSec: number; failures: number } {
  const key = email.trim().toLowerCase();
  if (!key) return { locked: false, retryAfterSec: 0, failures: 0 };
  const now = Date.now();
  if (accountLoginFailures.size > 2000) {
    for (const [k, v] of accountLoginFailures.entries()) {
      if (now - v.lastFailedAt > LOGIN_LOCKOUT_WINDOW_MS && v.lockedUntil <= now) {
        accountLoginFailures.delete(k);
      }
    }
  }
  const existing = accountLoginFailures.get(key);
  const resetWindow = !existing || now - existing.lastFailedAt > LOGIN_LOCKOUT_WINDOW_MS || existing.lockedUntil > 0 && existing.lockedUntil <= now;
  const failures = resetWindow ? 1 : existing.failures + 1;
  const locked = failures >= LOGIN_LOCKOUT_MAX_ATTEMPTS;
  const lockedUntil = locked ? now + LOGIN_LOCKOUT_WINDOW_MS : 0;
  accountLoginFailures.set(key, { failures, lockedUntil, lastFailedAt: now });
  return {
    locked,
    retryAfterSec: locked ? Math.ceil(LOGIN_LOCKOUT_WINDOW_MS / 1000) : 0,
    failures,
  };
}

function clearAccountLoginFailures(email: string): void {
  const key = email.trim().toLowerCase();
  if (key) accountLoginFailures.delete(key);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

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
      product: 18,
      productImage: 39,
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

let cachedDb: StoreDatabase | null = null;
let cachedSandboxDb: StoreDatabase | null = null;

function createEmptySandboxClone(prod: StoreDatabase): StoreDatabase {
  const clone: StoreDatabase = {
    seedVersion: prod.seedVersion,
    proofSecret: prod.proofSecret,
    nextIds: {
      user: 10,
      category: prod.categories.reduce((m, c) => Math.max(m, c.id), 0) + 1,
      product: prod.products.reduce((m, p) => Math.max(m, p.id), 0) + 1,
      productImage: 200,
      productVariant: 200,
      customer: 1,
      order: 1,
      orderItem: 1,
      trackingEvent: 1,
      coupon: prod.coupons.reduce((m, c) => Math.max(m, c.id), 0) + 1,
      inventoryLog: 1,
      newsletter: 1,
      notification: 1,
      activityLog: 1,
      expense: 1,
      review: 1,
    },
    users: [],
    sessions: {},
    settings: JSON.parse(JSON.stringify(prod.settings)),
    categories: JSON.parse(JSON.stringify(prod.categories)),
    products: JSON.parse(JSON.stringify(prod.products)),
    homepageSections: JSON.parse(JSON.stringify(prod.homepageSections || [])),
    cmsPages: JSON.parse(JSON.stringify(prod.cmsPages || [])),
    coupons: JSON.parse(JSON.stringify(prod.coupons || [])),
    customers: [],
    orders: [],
    expenses: [],
    reviews: [],
    inventoryLogs: [],
    newsletter: [],
    notifications: [],
    activityLogs: [],
  };
  dbEnvMap.set(clone, 'sandbox');
  return clone;
}

function loadDb(explicitEnv?: DbEnv): StoreDatabase {
  const env: DbEnv = explicitEnv || requestEnvStore.getStore() || 'production';
  if (env === 'sandbox') {
    if (cachedSandboxDb) return cachedSandboxDb;
    try {
      if (fs.existsSync(SANDBOX_DB_FILE)) {
        const raw = fs.readFileSync(SANDBOX_DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as StoreDatabase;
        if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
          dbEnvMap.set(parsed, 'sandbox');
          cachedSandboxDb = parsed;
          return parsed;
        }
      }
    } catch {
      // fall through to clean empty sandbox clone
    }
    const emptyClone = createEmptySandboxClone(loadDb('production'));
    cachedSandboxDb = emptyClone;
    return emptyClone;
  }

  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StoreDatabase;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.categories)) {
        let dirty = false;
        if (!Array.isArray(parsed.expenses)) {
          parsed.expenses = [];
          dirty = true;
        }
        if (!parsed.nextIds.expense) {
          parsed.nextIds.expense = 1;
          dirty = true;
        }
        if (parsed.settings?.general) {
          const g = parsed.settings.general;
          if (!g.storeName || /^(13playx|bimmypo)$/i.test(g.storeName.trim())) {
            g.storeName = '2b SAYS';
            dirty = true;
          }
          if (!g.logoUrl || g.logoUrl.includes('photo_2026-12-07') || g.logoUrl.includes('image_f3d125c1')) {
            g.logoUrl = DEFAULT_STORE_SETTINGS.general.logoUrl;
            dirty = true;
          }
          if (!g.email || /@(13playx|bimmypo)\.com$/i.test(g.email.trim())) {
            g.email = 'support@2bsays.com';
            dirty = true;
          }
          if (g.description && /(13PlayX|bimmypo)/i.test(g.description)) {
            g.description = g.description.replace(/13PlayX|bimmypo/gi, '2b SAYS');
            dirty = true;
          }
        }
        if (parsed.settings?.seo) {
          const seo = parsed.settings.seo;
          if (seo.metaTitle && /(13PlayX|bimmypo)/i.test(seo.metaTitle)) {
            seo.metaTitle = seo.metaTitle.replace(/13PlayX|bimmypo/gi, '2b SAYS');
            dirty = true;
          }
          if (seo.metaDescription && /(13PlayX|bimmypo)/i.test(seo.metaDescription)) {
            seo.metaDescription = seo.metaDescription.replace(/13PlayX|bimmypo/gi, '2b SAYS');
            dirty = true;
          }
          if (!seo.ogImage || seo.ogImage.includes('photo_2026-12-07') || seo.ogImage.includes('image_f3d125c1')) {
            seo.ogImage = DEFAULT_STORE_SETTINGS.seo.ogImage;
            dirty = true;
          }
          if (seo.metaDescription && /خشب|wooden/i.test(seo.metaDescription)) {
            seo.metaDescription = DEFAULT_STORE_SETTINGS.seo.metaDescription;
            dirty = true;
          }
        }
        const hasWoodCopy = (val?: string | null) => Boolean(val && /خشب|بلوط|زان|wood|oak/i.test(val));
        if (Array.isArray(parsed.products)) {
          const seededPlasticMap = new Map(
            createInitialProducts(nowIso())
              .filter((p) => p.slug !== 'safi')
              .map((p) => [p.slug, p])
          );
          for (const prod of parsed.products) {
            if (prod.slug === 'safi') continue;
            const tpl = seededPlasticMap.get(prod.slug);
            if (!tpl) continue;
            if (hasWoodCopy(prod.short_description)) {
              prod.short_description = tpl.short_description;
              dirty = true;
            }
            if (hasWoodCopy(prod.full_description)) {
              prod.full_description = tpl.full_description;
              dirty = true;
            }
            if (hasWoodCopy(prod.materials)) {
              prod.materials = tpl.materials;
              dirty = true;
            }
            if (
              Array.isArray(prod.specifications) &&
              prod.specifications.some((s) => hasWoodCopy(s?.value) || hasWoodCopy(s?.label))
            ) {
              prod.specifications = tpl.specifications;
              dirty = true;
            }
          }
        }
        if (Array.isArray(parsed.cmsPages)) {
          for (const page of parsed.cmsPages) {
            if (page.body_markdown && /(13PlayX|13playx|bimmypo)/i.test(page.body_markdown)) {
              page.body_markdown = page.body_markdown
                .replace(/support@(13playx|bimmypo)\.com/gi, 'support@2bsays.com')
                .replace(/13PlayX|bimmypo/gi, '2b SAYS');
              dirty = true;
            }
            if (page.slug === 'about-us' && hasWoodCopy(page.body_markdown)) {
              page.body_markdown =
                'نبتكر في 2b SAYS مجسمات كوميدية مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، إلى جانب تشكيلة ميداليات ثلاثية الأبعاد للأبطال.\n\nتُصنع كل قطعة عند الطلب وتُراجع يدويًا قبل التغليف الواقي والشحن إلى جميع محافظات مصر.';
              dirty = true;
            }
          }
        }
        if (Array.isArray(parsed.homepageSections)) {
          for (const sec of parsed.homepageSections) {
            if (sec.title && /(13PlayX|bimmypo)/i.test(sec.title)) {
              sec.title = sec.title.replace(/13PlayX|bimmypo/gi, '2b SAYS');
              dirty = true;
            }
            if (sec.subtitle && /(13PlayX|bimmypo)/i.test(sec.subtitle)) {
              sec.subtitle = sec.subtitle.replace(/13PlayX|bimmypo/gi, '2b SAYS');
              dirty = true;
            }
            if (
              sec.section_key === 'hero' &&
              (hasWoodCopy(sec.subtitle) ||
                sec.subtitle ===
                  'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي على واتساب، وسنصنعه خصيصًا لك.')
            ) {
              sec.subtitle =
                'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي (10 ثواني فقط) على واتساب، وسنصنعه خصيصًا لك.';
              dirty = true;
            }
            if (sec.section_key === 'why_13playx' && Array.isArray(sec.content?.items)) {
              for (const item of sec.content.items as Array<{ title?: string; description?: string }>) {
                if (item.title && /خشبية/.test(item.title)) {
                  item.title = 'قاعدة بلاستيكية بالصوت';
                  dirty = true;
                }
                if (item.description === 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص.') {
                  item.description = 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص (حتى 10 ثواني).';
                  dirty = true;
                }
                if (item.description && /إنستاباي|انستاباي|instapay/i.test(item.description)) {
                  item.title = 'تأكيد ودفع سهل عبر واتساب';
                  item.description = 'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.';
                  dirty = true;
                }
              }
            }
          }
        }
        if (parsed.settings?.payment && parsed.settings.payment.instapayEnabled !== false) {
          parsed.settings.payment.instapayEnabled = false;
          dirty = true;
        }
        if (Array.isArray(parsed.cmsPages)) {
          for (const page of parsed.cmsPages) {
            if (page.slug === 'terms-conditions' && page.body_markdown && /إنستاباي|انستاباي|instapay/i.test(page.body_markdown)) {
              page.body_markdown = page.body_markdown.replace(/عبر\s*(?:إنستاباي|انستاباي|InstaPay)/gi, 'عبر واتساب');
              dirty = true;
            }
          }
        }
        if (!Array.isArray(parsed.reviews)) {
          parsed.reviews = [];
          dirty = true;
        }
        if (parsed.nextIds && typeof parsed.nextIds.review !== 'number') {
          const maxRevId = (parsed.reviews || []).reduce((m, r) => Math.max(m, Number(r.id || 0)), 0);
          parsed.nextIds.review = maxRevId + 1;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.products.some((p) => p.slug === 'custom-your-figurine')) {
          const flagshipTemplate = createInitialProducts(nowIso()).find((p) => p.slug === 'custom-your-figurine');
          if (flagshipTemplate) {
            const maxProdId = parsed.products.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0);
            const maxImgId = parsed.products.reduce(
              (m, p) => Math.max(m, ...(p.images || []).map((im) => Number(im.id || 0))),
              0
            );
            const maxVarId = parsed.products.reduce(
              (m, p) => Math.max(m, ...(p.variants || []).map((v) => Number(v.id || 0))),
              0
            );
            const newProdId = Math.max(13, Number(parsed.nextIds?.product || 13), maxProdId + 1);
            let nextImgId = Math.max(13, Number(parsed.nextIds?.productImage || 13), maxImgId + 1);
            let nextVarId = Math.max(25, Number(parsed.nextIds?.productVariant || 25), maxVarId + 1);
            const insertedFlagship: Product = {
              ...flagshipTemplate,
              id: newProdId,
              images: (flagshipTemplate.images || []).map((im) => ({
                ...im,
                id: nextImgId++,
                product_id: newProdId,
              })),
              variants: (flagshipTemplate.variants || []).map((v) => ({
                ...v,
                id: nextVarId++,
                product_id: newProdId,
              })),
            };
            parsed.products.unshift(insertedFlagship);
            if (parsed.nextIds) {
              parsed.nextIds.product = Math.max(Number(parsed.nextIds.product || 1), newProdId + 1);
              parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
              parsed.nextIds.productVariant = Math.max(Number(parsed.nextIds.productVariant || 1), nextVarId);
            }
            dirty = true;
          }
          if (Array.isArray(parsed.homepageSections)) {
            const heroSec = parsed.homepageSections.find((s) => s.section_key === 'hero');
            if (heroSec && heroSec.content) {
              const curImg = typeof heroSec.content.imageUrl === 'string' ? heroSec.content.imageUrl.trim() : '';
              const isPreviousDefault =
                !curImg ||
                curImg.includes('Glamorous_Arab_Performer_Figurine') ||
                curImg.includes('hero_bimmypo_sculpt_3d') ||
                curImg.includes('hero_collectibles_showcase');
              if (isPreviousDefault) {
                heroSec.content.imageUrl = FIGURINE_IMAGES.customBlankHero;
                dirty = true;
              }
            }
          }
        }
        if (Array.isArray(parsed.products) && !parsed.products.some((p) => p.slug === 'safi')) {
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
            dirty = true;
          }
        }
        if (Array.isArray(parsed.products) && !parsed.samuraiIncenseSeededV1) {
          if (!parsed.products.some((p) => p.slug === 'samurai-incense-holder')) {
            const samuraiTemplate = createInitialProducts(nowIso()).find((p) => p.slug === 'samurai-incense-holder');
            if (samuraiTemplate) {
              const maxProdId = parsed.products.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0);
              const maxImgId = parsed.products.reduce(
                (m, p) => Math.max(m, ...(p.images || []).map((im) => Number(im.id || 0))),
                0
              );
              const newProdId = Math.max(15, Number(parsed.nextIds?.product || 15), maxProdId + 1);
              let nextImgId = Math.max(21, Number(parsed.nextIds?.productImage || 21), maxImgId + 1);
              const insertedSamurai: Product = {
                ...samuraiTemplate,
                id: newProdId,
                images: (samuraiTemplate.images || []).map((im) => ({
                  ...im,
                  id: nextImgId++,
                  product_id: newProdId,
                })),
              };
              const flagshipIdx = parsed.products.findIndex((p) => p.slug === 'custom-your-figurine');
              if (flagshipIdx >= 0) {
                parsed.products.splice(flagshipIdx + 1, 0, insertedSamurai);
              } else {
                parsed.products.unshift(insertedSamurai);
              }
              if (parsed.nextIds) {
                parsed.nextIds.product = Math.max(Number(parsed.nextIds.product || 1), newProdId + 1);
                parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
              }
            }
          }
          parsed.samuraiIncenseSeededV1 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.dachshundHolderSeededV1) {
          if (!parsed.products.some((p) => p.slug === 'dachshund-hotdog-holder')) {
            const dachshundTemplate = createInitialProducts(nowIso()).find((p) => p.slug === 'dachshund-hotdog-holder');
            if (dachshundTemplate) {
              const maxProdId = parsed.products.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0);
              const maxImgId = parsed.products.reduce(
                (m, p) => Math.max(m, ...(p.images || []).map((im) => Number(im.id || 0))),
                0
              );
              const maxVarId = parsed.products.reduce(
                (m, p) => Math.max(m, ...(p.variants || []).map((v) => Number(v.id || 0))),
                0
              );
              const newProdId = Math.max(16, Number(parsed.nextIds?.product || 16), maxProdId + 1);
              let nextImgId = Math.max(27, Number(parsed.nextIds?.productImage || 27), maxImgId + 1);
              let nextVarId = Math.max(27, Number(parsed.nextIds?.productVariant || 27), maxVarId + 1);
              const insertedDachshund: Product = {
                ...dachshundTemplate,
                id: newProdId,
                images: (dachshundTemplate.images || []).map((im) => ({
                  ...im,
                  id: nextImgId++,
                  product_id: newProdId,
                })),
                variants: (dachshundTemplate.variants || []).map((v) => ({
                  ...v,
                  id: nextVarId++,
                  product_id: newProdId,
                })),
              };
              const flagshipIdx = parsed.products.findIndex((p) => p.slug === 'custom-your-figurine');
              if (flagshipIdx >= 0) {
                parsed.products.splice(flagshipIdx + 1, 0, insertedDachshund);
              } else {
                parsed.products.unshift(insertedDachshund);
              }
              if (parsed.nextIds) {
                parsed.nextIds.product = Math.max(Number(parsed.nextIds.product || 1), newProdId + 1);
                parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
                parsed.nextIds.productVariant = Math.max(Number(parsed.nextIds.productVariant || 1), nextVarId);
              }
            }
          }
          parsed.dachshundHolderSeededV1 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.dachshund3dCopyV2) {
          const existingDachshund = parsed.products.find((p) => p.slug === 'dachshund-hotdog-holder');
          const freshDachshund = createInitialProducts(nowIso()).find((p) => p.slug === 'dachshund-hotdog-holder');
          if (existingDachshund && freshDachshund) {
            existingDachshund.name = freshDachshund.name;
            existingDachshund.name_en = freshDachshund.name_en;
            existingDachshund.short_description = freshDachshund.short_description;
            existingDachshund.short_description_en = freshDachshund.short_description_en;
            existingDachshund.full_description = freshDachshund.full_description;
            existingDachshund.full_description_en = freshDachshund.full_description_en;
            existingDachshund.materials = freshDachshund.materials;
            existingDachshund.materials_en = freshDachshund.materials_en;
            existingDachshund.care_info = freshDachshund.care_info;
            existingDachshund.care_info_en = freshDachshund.care_info_en;
            existingDachshund.specifications = freshDachshund.specifications;
            existingDachshund.tags = freshDachshund.tags;
            existingDachshund.updated_at = nowIso();
          }
          parsed.dachshund3dCopyV2 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.dachshundImagesV3) {
          const existingDachshund = parsed.products.find((p) => p.slug === 'dachshund-hotdog-holder');
          const freshDachshund = createInitialProducts(nowIso()).find((p) => p.slug === 'dachshund-hotdog-holder');
          if (existingDachshund && freshDachshund) {
            let nextImgId = Number(parsed.nextIds?.productImage || 1);
            for (const p of parsed.products) {
              for (const im of p.images || []) {
                if (Number(im.id) >= nextImgId) nextImgId = Number(im.id) + 1;
              }
            }
            existingDachshund.main_image = freshDachshund.main_image;
            existingDachshund.images = (freshDachshund.images || []).map((img, idx) => ({
              ...img,
              id: nextImgId++,
              product_id: existingDachshund.id,
              sort_order: idx,
              is_primary: idx === 0 ? 1 : 0,
            }));
            if (parsed.nextIds) {
              parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
            }
            existingDachshund.updated_at = nowIso();
          }
          parsed.dachshundImagesV3 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.dachshundCopyV4) {
          const existingDachshund = parsed.products.find((p) => p.slug === 'dachshund-hotdog-holder');
          const freshDachshund = createInitialProducts(nowIso()).find((p) => p.slug === 'dachshund-hotdog-holder');
          if (existingDachshund && freshDachshund) {
            existingDachshund.name = freshDachshund.name;
            existingDachshund.name_en = freshDachshund.name_en;
            existingDachshund.short_description = freshDachshund.short_description;
            existingDachshund.short_description_en = freshDachshund.short_description_en;
            existingDachshund.full_description = freshDachshund.full_description;
            existingDachshund.full_description_en = freshDachshund.full_description_en;
            existingDachshund.materials = freshDachshund.materials;
            existingDachshund.materials_en = freshDachshund.materials_en;
            existingDachshund.specifications = freshDachshund.specifications;
            existingDachshund.updated_at = nowIso();
          }
          parsed.dachshundCopyV4 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.dachshundChestnutV5) {
          const existingDachshund = parsed.products.find((p) => p.slug === 'dachshund-hotdog-holder');
          const freshDachshund = createInitialProducts(nowIso()).find((p) => p.slug === 'dachshund-hotdog-holder');
          if (existingDachshund && freshDachshund) {
            let nextImgId = Number(parsed.nextIds?.productImage || 1);
            for (const p of parsed.products) {
              for (const im of p.images || []) {
                if (Number(im.id) >= nextImgId) nextImgId = Number(im.id) + 1;
              }
            }
            existingDachshund.name = freshDachshund.name;
            existingDachshund.name_en = freshDachshund.name_en;
            existingDachshund.short_description = freshDachshund.short_description;
            existingDachshund.short_description_en = freshDachshund.short_description_en;
            existingDachshund.full_description = freshDachshund.full_description;
            existingDachshund.full_description_en = freshDachshund.full_description_en;
            existingDachshund.dimensions = freshDachshund.dimensions;
            existingDachshund.dimensions_en = freshDachshund.dimensions_en;
            existingDachshund.materials = freshDachshund.materials;
            existingDachshund.materials_en = freshDachshund.materials_en;
            existingDachshund.specifications = freshDachshund.specifications;
            existingDachshund.tags = freshDachshund.tags;
            existingDachshund.main_image = freshDachshund.main_image;
            existingDachshund.images = (freshDachshund.images || []).map((img, idx) => ({
              ...img,
              id: nextImgId++,
              product_id: existingDachshund.id,
              sort_order: idx,
              is_primary: idx === 0 ? 1 : 0,
            }));
            existingDachshund.variants = [];
            if (parsed.nextIds) {
              parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
            }
            existingDachshund.updated_at = nowIso();
          }
          parsed.dachshundChestnutV5 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.catalogPolishV6) {
          const freshList = createInitialProducts(nowIso());
          const targetSlugs = ['dachshund-hotdog-holder', 'samurai-incense-holder', 'safi'];
          for (const slug of targetSlugs) {
            const existingProd = parsed.products.find((p) => p.slug === slug);
            const freshProd = freshList.find((p) => p.slug === slug);
            if (existingProd && freshProd) {
              existingProd.name = freshProd.name;
              existingProd.name_en = freshProd.name_en;
              existingProd.short_description = freshProd.short_description;
              existingProd.short_description_en = freshProd.short_description_en;
              existingProd.full_description = freshProd.full_description;
              existingProd.full_description_en = freshProd.full_description_en;
              existingProd.dimensions = freshProd.dimensions;
              existingProd.dimensions_en = freshProd.dimensions_en;
              existingProd.materials = freshProd.materials;
              existingProd.materials_en = freshProd.materials_en;
              existingProd.care_info = freshProd.care_info;
              existingProd.care_info_en = freshProd.care_info_en;
              existingProd.specifications = freshProd.specifications;
              existingProd.tags = freshProd.tags;
              if (slug === 'dachshund-hotdog-holder') {
                existingProd.regular_price = 650;
                existingProd.sale_price = 550;
              }
              existingProd.updated_at = nowIso();
            }
          }
          parsed.catalogPolishV6 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.spidermanPopcornSeededV1) {
          if (!parsed.products.some((p) => p.slug === 'spiderman-popcorn-bucket')) {
            const spidermanTemplate = createInitialProducts(nowIso()).find(
              (p) => p.slug === 'spiderman-popcorn-bucket'
            );
            if (spidermanTemplate) {
              const maxProdId = parsed.products.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0);
              const maxImgId = parsed.products.reduce(
                (m, p) => Math.max(m, ...(p.images || []).map((im) => Number(im.id || 0))),
                0
              );
              const newProdId = Math.max(17, Number(parsed.nextIds?.product || 17), maxProdId + 1);
              let nextImgId = Math.max(33, Number(parsed.nextIds?.productImage || 33), maxImgId + 1);
              const insertedSpiderman: Product = {
                ...spidermanTemplate,
                id: newProdId,
                images: (spidermanTemplate.images || []).map((im) => ({
                  ...im,
                  id: nextImgId++,
                  product_id: newProdId,
                })),
                variants: [],
              };
              const flagshipIdx = parsed.products.findIndex((p) => p.slug === 'custom-your-figurine');
              if (flagshipIdx >= 0) {
                parsed.products.splice(flagshipIdx + 1, 0, insertedSpiderman);
              } else {
                parsed.products.unshift(insertedSpiderman);
              }
              if (parsed.nextIds) {
                parsed.nextIds.product = Math.max(Number(parsed.nextIds.product || 1), newProdId + 1);
                parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
              }
            }
          }
          parsed.spidermanPopcornSeededV1 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.spidermanPopcornCopyV2) {
          const existingSpidey = parsed.products.find((p) => p.slug === 'spiderman-popcorn-bucket');
          const freshSpidey = createInitialProducts(nowIso()).find(
            (p) => p.slug === 'spiderman-popcorn-bucket'
          );
          if (existingSpidey && freshSpidey) {
            existingSpidey.name = freshSpidey.name;
            existingSpidey.name_en = freshSpidey.name_en;
            existingSpidey.short_description = freshSpidey.short_description;
            existingSpidey.short_description_en = freshSpidey.short_description_en;
            existingSpidey.full_description = freshSpidey.full_description;
            existingSpidey.full_description_en = freshSpidey.full_description_en;
            existingSpidey.dimensions = freshSpidey.dimensions;
            existingSpidey.dimensions_en = freshSpidey.dimensions_en;
            existingSpidey.materials = freshSpidey.materials;
            existingSpidey.materials_en = freshSpidey.materials_en;
            existingSpidey.care_info = freshSpidey.care_info;
            existingSpidey.care_info_en = freshSpidey.care_info_en;
            existingSpidey.specifications = freshSpidey.specifications;
            existingSpidey.tags = freshSpidey.tags;
            existingSpidey.updated_at = nowIso();
          }
          parsed.spidermanPopcornCopyV2 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.categories) && Array.isArray(parsed.products) && !parsed.unifiedCharactersCategoryV7) {
          const oldCharSlugs = new Set(['comedy-icons', 'egyptian-home', 'viral-trends', 'shaabi-tarab']);
          const oldCharCatIds = new Set(
            parsed.categories.filter((c) => oldCharSlugs.has(c.slug)).map((c) => c.id)
          );
          let charactersCat = parsed.categories.find((c) => c.slug === 'characters');
          if (!charactersCat) {
            const firstOld = parsed.categories.find((c) => oldCharSlugs.has(c.slug));
            if (firstOld) {
              firstOld.slug = 'characters';
              firstOld.name = 'الشخصيات';
              firstOld.name_en = 'Characters';
              firstOld.description = 'المجسم المخصص وكل الشخصيات الصوتية المرسومة يدويًا في مكان واحد.';
              firstOld.description_en =
                'Custom talking figurines and all hand-painted voice characters in one collection.';
              firstOld.image_url = FIGURINE_IMAGES.customBlankHero;
              firstOld.sort_order = 1;
              firstOld.is_visible = 1;
              charactersCat = firstOld;
            } else {
              const newCatId = Math.max(
                1,
                parsed.nextIds?.category || 1,
                ...parsed.categories.map((c) => Number(c.id || 0) + 1)
              );
              charactersCat = {
                id: newCatId,
                name: 'الشخصيات',
                name_en: 'Characters',
                slug: 'characters',
                description: 'المجسم المخصص وكل الشخصيات الصوتية المرسومة يدويًا في مكان واحد.',
                description_en:
                  'Custom talking figurines and all hand-painted voice characters in one collection.',
                image_url: FIGURINE_IMAGES.customBlankHero,
                sort_order: 1,
                is_visible: 1,
                created_at: nowIso(),
              };
              parsed.categories.unshift(charactersCat);
              if (parsed.nextIds) {
                parsed.nextIds.category = Math.max(parsed.nextIds.category || 1, newCatId + 1);
              }
            }
          }

          const charProductSlugs = new Set([
            'custom-your-figurine',
            'safi',
            'el-meallem-sultan',
            'tante-ensherah',
            'el-osta-reda',
            'kimo-trend',
            'sett-el-kol',
            'el-nigm-el-shaabi',
            'tarab-star-edition',
          ]);
          for (const p of parsed.products) {
            if (
              (p.category_id !== null && oldCharCatIds.has(p.category_id)) ||
              charProductSlugs.has(p.slug)
            ) {
              p.category_id = charactersCat.id;
            }
          }

          parsed.categories = parsed.categories.filter(
            (c) => c.id === charactersCat!.id || !oldCharSlugs.has(c.slug)
          );
          const kc = parsed.categories.find((c) => c.slug === 'keychains');
          if (kc && kc.sort_order > 2) {
            kc.sort_order = 2;
          }
          parsed.unifiedCharactersCategoryV7 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products) && !parsed.batmanPopcornSeededV1) {
          if (!parsed.products.some((p) => p.slug === 'batman-popcorn-bowl')) {
            const batmanTemplate = createInitialProducts(nowIso()).find(
              (p) => p.slug === 'batman-popcorn-bowl'
            );
            if (batmanTemplate) {
              const maxProdId = parsed.products.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0);
              const maxImgId = parsed.products.reduce(
                (m, p) => Math.max(m, ...(p.images || []).map((im) => Number(im.id || 0))),
                0
              );
              const newProdId = Math.max(18, Number(parsed.nextIds?.product || 18), maxProdId + 1);
              let nextImgId = Math.max(39, Number(parsed.nextIds?.productImage || 39), maxImgId + 1);
              const insertedBatman: Product = {
                ...batmanTemplate,
                id: newProdId,
                images: (batmanTemplate.images || []).map((im) => ({
                  ...im,
                  id: nextImgId++,
                  product_id: newProdId,
                })),
                variants: [],
              };
              const flagshipIdx = parsed.products.findIndex((p) => p.slug === 'custom-your-figurine');
              if (flagshipIdx >= 0) {
                parsed.products.splice(flagshipIdx + 1, 0, insertedBatman);
              } else {
                parsed.products.unshift(insertedBatman);
              }
              if (parsed.nextIds) {
                parsed.nextIds.product = Math.max(Number(parsed.nextIds.product || 1), newProdId + 1);
                parsed.nextIds.productImage = Math.max(Number(parsed.nextIds.productImage || 1), nextImgId);
              }
            }
          }
          parsed.batmanPopcornSeededV1 = true;
          dirty = true;
        }
        if (Array.isArray(parsed.products)) {
          for (const p of parsed.products) {
            if (p.slug === 'custom-your-figurine') {
              if (
                typeof p.main_image === 'string' &&
                (p.main_image.includes('custom_blank_figurine_hero') ||
                  p.main_image.includes('custom_figure_obsidian_gold_1797246602906.jpg'))
              ) {
                p.main_image = FIGURINE_IMAGES.customBlankHero;
                dirty = true;
              }
              if (Array.isArray(p.images)) {
                for (const im of p.images) {
                  if (
                    typeof im.image_url === 'string' &&
                    (im.image_url.includes('custom_blank_figurine_hero') ||
                      im.image_url.includes('custom_figure_obsidian_gold_1797246602906.jpg'))
                  ) {
                    im.image_url = FIGURINE_IMAGES.customBlankHero;
                    dirty = true;
                  } else if (
                    typeof im.image_url === 'string' &&
                    (im.image_url.includes('custom_blank_figurine_angle') ||
                      im.image_url.includes('custom_figure_pearl_sculpture_1797246605416.jpg'))
                  ) {
                    im.image_url = FIGURINE_IMAGES.customBlankAngle;
                    dirty = true;
                  }
                }
              }
            }
          }
        }
        if (Array.isArray(parsed.homepageSections)) {
          const heroSec = parsed.homepageSections.find((s) => s.section_key === 'hero');
          if (
            heroSec?.content &&
            typeof heroSec.content.imageUrl === 'string' &&
            (heroSec.content.imageUrl.includes('custom_blank_figurine_hero') ||
              heroSec.content.imageUrl.includes('custom_figure_obsidian_gold_1797246602906.jpg'))
          ) {
            heroSec.content.imageUrl = FIGURINE_IMAGES.customBlankHero;
            dirty = true;
          }
        }
        if (
          parsed.settings?.seo &&
          typeof parsed.settings.seo.ogImage === 'string' &&
          (parsed.settings.seo.ogImage.includes('custom_blank_figurine_hero') ||
            parsed.settings.seo.ogImage.includes('custom_figure_obsidian_gold_1797246602906.jpg'))
        ) {
          parsed.settings.seo.ogImage = FIGURINE_IMAGES.customBlankHero;
          dirty = true;
        }
        dbEnvMap.set(parsed, 'production');
        if (dirty) {
          saveDb(parsed, 'production');
        } else {
          cachedDb = parsed;
        }
        return parsed;
      }
    }
  } catch {
    // fall through to seed
  }
  const seeded = createSeedDatabase();
  dbEnvMap.set(seeded, 'production');
  saveDb(seeded, 'production');
  return seeded;
}

let saveDbSeq = 0;
const syncSseClients = new Set<Response>();

function broadcastServerSyncEvent(version: number, updatedAt: string): void {
  if (syncSseClients.size === 0) return;
  const payload = `event: sync\ndata: ${JSON.stringify({ version, updatedAt })}\n\n`;
  for (const client of Array.from(syncSseClients)) {
    try {
      client.write(payload);
    } catch {
      syncSseClients.delete(client);
    }
  }
}

function saveDb(db: StoreDatabase, explicitEnv?: DbEnv, options?: { silentSync?: boolean }): void {
  const env: DbEnv = explicitEnv || dbEnvMap.get(db) || 'production';
  dbEnvMap.set(db, env);
  const targetFile = env === 'sandbox' ? SANDBOX_DB_FILE : DB_FILE;
  if (env === 'production' && !options?.silentSync) {
    db.syncVersion = Math.max(1, Number(db.syncVersion || 0) + 1);
    db.lastSyncAt = nowIso();
  }
  if (env === 'sandbox') {
    cachedSandboxDb = db;
  } else {
    cachedDb = db;
  }
  const uniqueSuffix = `${process.pid}.${Date.now()}.${++saveDbSeq}.${crypto.randomBytes(4).toString('hex')}`;
  const tmpFile = `${targetFile}.${uniqueSuffix}.tmp`;
  // Compact serialization for large datasets (>100 orders) doubles write speed & halves disk footprint
  const payload = db.orders.length > 100 ? JSON.stringify(db) : JSON.stringify(db, null, 2);
  try {
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, targetFile);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // best-effort cleanup
    }
    throw err;
  }
  if (env === 'production' && !options?.silentSync && db.syncVersion) {
    broadcastServerSyncEvent(db.syncVersion, db.lastSyncAt || nowIso());
  }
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
    updated_at: db.settingsUpdatedAt || db.lastSyncAt || '',
  };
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
  const enProd = getLocalizedProductText(prod, 'en');
  const enIdx = (enProd.variants || []).findIndex(matchesVariant);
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
  const returnedOrders = allCustomerOrders.filter((o) => o.order_status === 'refunded');
  customer.orders_count = activeOrders.length;
  customer.returned_orders_count = returnedOrders.length;
  customer.total_spent = roundMoney(
    activeOrders.reduce((sum, o) => sum + computeOrderFinancials(o).netOrderSales, 0)
  );
}

function hydrateProduct(db: StoreDatabase, p: Product): Product {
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

function hydrateReview(db: StoreDatabase, r: StoredReview): ProductReview {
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

function computeReviewSummary(reviews: ProductReview[]) {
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

function hydrateOrder(o: StoredOrder, db?: StoreDatabase): Order {
  const { idempotency_key: _ignored, ...rest } = o;
  const activeDb = db || loadDb();
  const signedProofUrl = o.payment_proof_url ? signProofUrl(o.payment_proof_url, activeDb) : null;
  const refundedAmt = Number(o.refunded_amount || 0);
  return {
    ...rest,
    payment_proof_url: signedProofUrl,
    refunded_amount: Number.isFinite(refundedAmt) && refundedAmt > 0 ? roundMoney(refundedAmt) : 0,
    refund_status: o.refund_status || (o.order_status === 'refunded' ? 'executed' : 'none'),
    refund_reason: o.refund_reason || '',
    refunded_at: o.refunded_at || null,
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

function sanitizePublicOrder(order: Order): Order {
  return {
    ...order,
    internal_notes: '',
    whatsapp_logs: [],
    duplicate_proof_warning: null,
    payment_proof_hash: null,
    refund_reason: '',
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
  if (type === 'low_stock') {
    const incomingSku = extractProductSkuFromNotification({ type, title, message, link });
    if (incomingSku) {
      db.notifications = db.notifications.filter((existing) => {
        if (existing.type !== 'low_stock') return true;
        const existingSku = extractProductSkuFromNotification(existing);
        return existingSku !== incomingSku;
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

function pruneOrphanedNotifications(db: StoreDatabase): boolean {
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

function parseCouponInput(db: StoreDatabase, b: Record<string, unknown>, fallback?: Coupon) {
  const code = String(b.code ?? fallback?.code ?? '').trim().toUpperCase();
  if (!code) throw new Error('Coupon code is required.');
  const rawType = String(b.discount_type ?? fallback?.discount_type ?? 'percentage');
  const discountType: 'percentage' | 'fixed' = rawType === 'fixed' ? 'fixed' : 'percentage';
  const discountValue = parseNumericInput(b.discount_value ?? fallback?.discount_value);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new Error('Discount value must be greater than 0.');
  }
  if (discountType === 'percentage' && discountValue > 100) {
    throw new Error('Percentage discount cannot exceed 100%.');
  }
  const minOrderAmount =
    b.min_order_amount !== undefined ? parseNumericInput(b.min_order_amount) : Number(fallback?.min_order_amount ?? 0);
  if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
    throw new Error('Minimum order amount cannot be negative.');
  }
  let maxUses: number | null = null;
  const maxUsesRaw = b.max_uses !== undefined ? b.max_uses : fallback?.max_uses;
  if (maxUsesRaw !== null && maxUsesRaw !== undefined && maxUsesRaw !== '') {
    const parsedMax = Math.floor(parseNumericInput(maxUsesRaw));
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
  _db: StoreDatabase,
  requiredPermission?: PermissionKey | PermissionKey[]
): AuthenticatedSession | null {
  // Always authenticate sessions & active user records against the Production auth store
  const authDb = loadDb('production');
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }
  const token = auth.slice(7).trim();
  const session = authDb.sessions[token];
  if (!session || Date.now() > session.exp) {
    if (session) {
      delete authDb.sessions[token];
      saveDb(authDb, 'production');
    }
    res.status(401).json({ error: 'Invalid or expired session' });
    return null;
  }

  let effectivePermissions: PermissionKey[];
  let customRoleId: string | null = null;
  let permissionOverrides: PermissionOverrides = { granted: [], revoked: [] };

  if (session.userId > 0) {
    const userRow = authDb.users.find((u) => u.id === session.userId);
    if (!userRow || !userRow.is_active) {
      delete authDb.sessions[token];
      saveDb(authDb, 'production');
      res.status(401).json({ error: 'Account disabled or removed' });
      return null;
    }
    // Sync role, custom role, overrides, and display name live so changes take effect immediately
    session.role = userRow.role;
    session.name = userRow.name;
    customRoleId = userRow.custom_role_id || null;
    permissionOverrides = sanitizePermissionOverrides(userRow.permission_overrides);
    effectivePermissions = getEffectiveSessionPermissions(authDb, userRow);
  } else {
    // Master env passcode owner session
    effectivePermissions = [...ALL_PERMISSION_KEYS];
  }

  const requiredList = requiredPermission
    ? Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission]
    : [];

  if (requiredList.length > 0 && !hasAnyPermission(effectivePermissions, requiredList)) {
    logSecurityAudit(
      authDb,
      session.userId,
      session.name,
      'access_denied',
      'permission',
      requiredList.join('|'),
      `Blocked ${req.method} ${req.path} (missing ${requiredList.join(' or ')})`,
      'warning',
      {
        required_permission: requiredList.join(' | '),
        path: `${req.method} ${req.path}`,
      }
    );
    saveDb(authDb, 'production');
    res.status(403).json({
      error: 'Insufficient permissions for this action',
      code: 'PERMISSION_DENIED',
      required: requiredList,
    });
    return null;
  }

  return {
    ...session,
    customRoleId,
    permissionOverrides,
    permissions: effectivePermissions,
  };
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

const PROOF_MIME_EXT: Record<string, string> = {
  ...IMAGE_MIME_EXT,
  'application/pdf': '.pdf',
};

function hasValidImageSignature(buf: Buffer, mime: string): boolean {
  if (mime === 'application/pdf') {
    return buf.length >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  }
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
  const allowedMap = folder === 'proofs' ? PROOF_MIME_EXT : IMAGE_MIME_EXT;
  const ext = allowedMap[file.type];
  if (!ext) {
    throw new Error(
      folder === 'proofs'
        ? 'Only JPG, PNG, WEBP, and PDF receipts are allowed.'
        : 'Only JPG, PNG, and WEBP images are allowed.'
    );
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('File exceeds 5MB limit.');
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidImageSignature(buffer, file.type)) {
    throw new Error(
      folder === 'proofs'
        ? 'Uploaded file content does not match an allowed receipt format (JPG, PNG, WEBP, or PDF).'
        : 'Uploaded file content does not match an allowed image format.'
    );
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
  app.set('etag', false);
  app.set('trust proxy', 1);

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    // Canonical URL enforcement on production custom domains (HTTP -> HTTPS, www -> apex, alternate host -> CANONICAL_ORIGIN)
    if (req.method === 'GET' || req.method === 'HEAD') {
      const canonicalRaw = String(process.env.CANONICAL_ORIGIN || '').trim();
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const reqHostName = reqHost.split(':')[0];
      const isLocalOrPreview =
        !reqHostName ||
        reqHostName === 'localhost' ||
        reqHostName === '127.0.0.1' ||
        reqHostName === '::1' ||
        reqHostName.endsWith('.local') ||
        reqHostName.endsWith('.run.app');
      if (canonicalRaw && !isLocalOrPreview && req.path !== '/api/health') {
        try {
          const canonical = new URL(canonicalRaw);
          if (canonical.protocol === 'https:' || canonical.protocol === 'http:') {
            const reqProto = `${String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim().toLowerCase()}:`;
            if (reqHost !== canonical.host.toLowerCase() || reqProto !== canonical.protocol) {
              const target = `${canonical.origin}${req.originalUrl || req.url || '/'}`;
              res.redirect(301, target);
              return;
            }
          }
        } catch {
          // ignore malformed CANONICAL_ORIGIN
        }
      }
    }

    const rawUrl = req.originalUrl || req.url || '';
    if (/(^|[\\/]|%2f|%5c)\.\.([\\/]|%2f|%5c|$)|%2e%2e|%00/i.test(rawUrl)) {
      res.status(400).json({ error: 'Invalid path.' });
      return;
    }
    let decodedPath = '';
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/pdfs/')) {
        res.status(400).json({ error: 'Malformed URL path.' });
        return;
      }
      res.redirect(302, '/');
      return;
    }
    const lowerPath = decodedPath.toLowerCase();
    if (
      lowerPath.startsWith('/.data') ||
      lowerPath.startsWith('/.env') ||
      lowerPath.startsWith('/.git') ||
      lowerPath.startsWith('/functions/') ||
      lowerPath === '/server.ts' ||
      lowerPath === '/package.json' ||
      lowerPath === '/package-lock.json' ||
      lowerPath === '/schema.sql' ||
      lowerPath.startsWith('/wrangler')
    ) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    next();
  });

  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '2mb' }));
  app.use('/api/admin', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    const originHeader = String(req.headers.origin || '').trim();
    if (originHeader) {
      let originAllowed = false;
      try {
        const originUrl = new URL(originHeader);
        const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
          .split(',')[0]
          .trim()
          .toLowerCase();
        const canonicalOrigin = String(process.env.CANONICAL_ORIGIN || '').trim();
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
          (originUrl.protocol === 'http:' || originUrl.protocol === 'https:') &&
          ((Boolean(reqHost) && originHost === reqHost) || (Boolean(canonicalHost) && originHost === canonicalHost));
      } catch {
        originAllowed = false;
      }
      if (!originAllowed) {
        res.status(403).json({ error: 'Cross-origin admin requests are not permitted.' });
        return;
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    const isAuthOrUsers =
      req.path.startsWith('/auth') ||
      req.path.startsWith('/users') ||
      req.path.startsWith('/roles') ||
      req.path.startsWith('/permissions') ||
      req.path.startsWith('/audit-logs');
    const requestedEnv = String(req.headers['x-admin-env'] || req.query.env || '').toLowerCase();
    const env: DbEnv = !isAuthOrUsers && requestedEnv === 'sandbox' ? 'sandbox' : 'production';
    res.setHeader('X-Admin-Env', env);
    requestEnvStore.run(env, () => next());
  });

  const authRateLimit = createRateLimiter(20, 15 * 60 * 1000);
  const adminUploadRateLimit = createRateLimiter(60, 15 * 60 * 1000);
  const publicWriteRateLimit = createRateLimiter(30, 15 * 60 * 1000);
  const publicLookupRateLimit = createRateLimiter(60, 15 * 60 * 1000);

  let pendingViewFlushTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleViewCountFlush = () => {
    if (pendingViewFlushTimer) return;
    pendingViewFlushTimer = setTimeout(() => {
      pendingViewFlushTimer = null;
      try {
        saveDb(loadDb('production'), 'production', { silentSync: true });
      } catch {
        // non-fatal background flush
      }
    }, 30_000);
    if (typeof pendingViewFlushTimer.unref === 'function') {
      pendingViewFlushTimer.unref();
    }
  };

  // ==========================================
  // HEALTH, REAL-TIME SYNC & SAFE PUBLIC UPLOADS
  // ==========================================

  app.get('/api/health', (_req, res) => {
    res.setHeader('X-App-Runtime', 'express-node');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, runtime: 'express-node' });
  });

  app.get('/api/sync/version', (_req, res) => {
    const db = loadDb('production');
    res.setHeader('X-App-Runtime', 'express-node');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      version: Math.max(1, Number(db.syncVersion || 1)),
      updatedAt: db.lastSyncAt || nowIso(),
      runtime: 'express-node',
      sseSupported: true,
    });
  });

  app.get('/api/sync/events', (req, res) => {
    if (syncSseClients.size >= 200) {
      res.status(503).json({ error: 'Too many active sync streams.' });
      return;
    }
    const db = loadDb('production');
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('X-App-Runtime', 'express-node');
    res.flushHeaders?.();

    const initialPayload = JSON.stringify({
      version: Math.max(1, Number(db.syncVersion || 1)),
      updatedAt: db.lastSyncAt || nowIso(),
    });
    res.write(`event: sync\ndata: ${initialPayload}\n\n`);
    syncSseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        syncSseClients.delete(res);
      }
    }, 25_000);
    if (typeof heartbeat.unref === 'function') {
      heartbeat.unref();
    }

    req.on('close', () => {
      clearInterval(heartbeat);
      syncSseClients.delete(res);
    });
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
    if (folder === 'proofs') {
      const prodDb = loadDb('production');
      let validSigned = verifyProofToken(safeName, req.query.exp, req.query.sig, prodDb);
      if (!validSigned && fs.existsSync(SANDBOX_DB_FILE)) {
        validSigned = verifyProofToken(safeName, req.query.exp, req.query.sig, loadDb('sandbox'));
      }
      if (!validSigned) {
        const auth = String(req.headers.authorization || '');
        const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
        const session = token ? prodDb.sessions[token] : undefined;
        let hasAdminAccess = false;
        if (session && Date.now() <= session.exp) {
          if (session.userId === 0) {
            hasAdminAccess = true;
          } else {
            const userRow = prodDb.users.find((u) => u.id === session.userId && u.is_active);
            if (userRow) {
              const perms = getEffectiveSessionPermissions(prodDb, userRow);
              hasAdminAccess = hasAnyPermission(perms, ['orders.payment_details', 'orders.approve_payment']);
            }
          }
        }
        if (!hasAdminAccess) {
          res.setHeader('Cache-Control', 'private, no-store');
          res.status(401).json({
            error: 'Authentication or valid signed token required to access payment receipts.',
          });
          return;
        }
      }
    }
    const resolved = path.resolve(baseDir, safeName);
    if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const contentType =
      ext === '.webp'
        ? 'image/webp'
        : ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.pdf' && folder === 'proofs'
        ? 'application/pdf'
        : undefined;
    if (!contentType) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (folder === 'proofs') {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Content-Disposition', 'inline');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    res.sendFile(resolved);
  });

  app.use('/uploads', (_req, res) => {
    res.status(404).end();
  });

  // ==========================================
  // STOREFRONT PUBLIC API
  // ==========================================

  const stripPublicProductCost = <T extends Record<string, unknown>>(p: T): Omit<T, 'cost_price'> => {
    const { cost_price: _hiddenCost, ...publicProduct } = p;
    return publicProduct;
  };

  const isProductVisibleInStorefront = (db: StoreDatabase, p: Product): boolean => {
    if (p.status !== 'published') return false;
    if (p.category_id === null || p.category_id === undefined) return true;
    const cat = db.categories.find((c) => c.id === p.category_id);
    return !cat || cat.is_visible === 1;
  };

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
      .filter((p) => isProductVisibleInStorefront(db, p))
      .sort((a, b) => {
        const pinA = a.slug === 'custom-your-figurine' ? 0 : 1;
        const pinB = b.slug === 'custom-your-figurine' ? 0 : 1;
        if (pinA !== pinB) return pinA - pinB;
        return b.created_at.localeCompare(a.created_at) || b.id - a.id;
      })
      .map((p) => stripPublicProductCost(hydrateProduct(db, p) as unknown as Record<string, unknown>));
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

    let list = db.products.filter((p) => isProductVisibleInStorefront(db, p)).map((p) => hydrateProduct(db, p));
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

    res.setHeader('Cache-Control', 'no-store');
    res.json(list.map((p) => stripPublicProductCost(p as unknown as Record<string, unknown>)));
  });

  app.get('/api/store/products/:slug', (req, res) => {
    const db = loadDb();
    const slug = safeDecodeParam(req.params.slug || '');
    if (!slug) {
      res.status(400).json({ error: 'Invalid product slug' });
      return;
    }
    const found = db.products.find((p) => p.slug === slug && isProductVisibleInStorefront(db, p));
    if (!found) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    found.views_count = (found.views_count || 0) + 1;
    scheduleViewCountFlush();
    const product = hydrateProduct(db, found);
    const related = db.products
      .filter(
        (p) =>
          isProductVisibleInStorefront(db, p) &&
          p.id !== product.id &&
          (p.category_id === product.category_id || p.is_best_seller === 1)
      )
      .sort((a, b) => {
        const sameA = a.category_id === product.category_id ? 0 : 1;
        const sameB = b.category_id === product.category_id ? 0 : 1;
        return sameA - sameB || b.sales_count - a.sales_count;
      })
      .slice(0, 4)
      .map((p) => stripPublicProductCost(hydrateProduct(db, p) as unknown as Record<string, unknown>));
    res.json({
      product: stripPublicProductCost(product as unknown as Record<string, unknown>),
      related,
    });
  });

  app.get('/api/store/products/:slug/reviews', (req, res) => {
    const db = loadDb();
    const slug = safeDecodeParam(req.params.slug || '');
    if (!slug) {
      res.status(400).json({ error: 'Invalid product slug.' });
      return;
    }
    const found = db.products.find((p) => p.slug === slug && isProductVisibleInStorefront(db, p));
    if (!found) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const approved = (db.reviews || [])
      .filter((r) => r.product_id === found.id && r.status === 'approved')
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
      .map((r) => hydrateReview(db, r));
    const summary = computeReviewSummary(approved);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      reviews: approved,
      ...summary,
    });
  });

  app.post('/api/store/products/:slug/reviews', publicWriteRateLimit, (req, res) => {
    const db = loadDb();
    const slug = safeDecodeParam(req.params.slug || '');
    if (!slug) {
      res.status(400).json({ error: 'Invalid product slug.' });
      return;
    }
    const found = db.products.find((p) => p.slug === slug && isProductVisibleInStorefront(db, p));
    if (!found) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const b = (req.body || {}) as Record<string, unknown>;
    const customerName = String(b.customer_name ?? b.customerName ?? '').trim();
    const avatarIdRaw = String(b.avatar_id ?? b.avatarId ?? '').trim();
    const message = String(b.message ?? '').trim();
    const ratingNum = Number(b.rating);
    const idempotencyKeyRaw = String(req.headers['x-idempotency-key'] || b.idempotency_key || '').trim().slice(0, 120);
    const idempotencyKey = idempotencyKeyRaw || null;

    if (customerName.length < 2 || customerName.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
      return;
    }
    if (!isValidReviewAvatarId(avatarIdRaw)) {
      res.status(400).json({ error: 'Please select an avatar character.' });
      return;
    }
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
      return;
    }
    if (message.length < 5 || message.length > 1500) {
      res.status(400).json({ error: 'Please write your review (5–1500 characters).' });
      return;
    }

    db.reviews = db.reviews || [];
    db.nextIds.review = db.nextIds.review || 1;

    if (idempotencyKey) {
      const existingDup = db.reviews.find((r) => r.idempotency_key === idempotencyKey);
      if (existingDup) {
        res.status(200).json({
          success: true,
          duplicate: true,
          review: hydrateReview(db, existingDup),
        });
        return;
      }
    }

    const twoMinAgoMs = Date.now() - 120_000;
    const recentExactDup = db.reviews.find((r) => {
      if (r.product_id !== found.id) return false;
      const createdMs = Date.parse(r.created_at.replace(' ', 'T') + 'Z');
      return (
        Number.isFinite(createdMs) &&
        createdMs >= twoMinAgoMs &&
        r.customer_name.toLowerCase() === customerName.toLowerCase() &&
        r.avatar_id === avatarIdRaw &&
        r.rating === ratingNum &&
        r.message === message
      );
    });
    if (recentExactDup) {
      res.status(200).json({
        success: true,
        duplicate: true,
        review: hydrateReview(db, recentExactDup),
      });
      return;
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
    logActivity(
      db,
      null,
      customerName,
      'review_submitted',
      'review',
      String(created.id),
      `${found.name} (${ratingNum}/5)`
    );
    saveDb(db);

    res.status(201).json({
      success: true,
      review: hydrateReview(db, created),
    });
  });

  app.get('/api/store/pages/:slug', (req, res) => {
    const db = loadDb();
    const slug = safeDecodeParam(req.params.slug || '');
    if (!slug) {
      res.status(400).json({ error: 'Invalid page slug' });
      return;
    }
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
    res.json({ success: true, message: 'Subscribed to 2b SAYS drop notifications.' });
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
      unitPrice = Math.max(0, roundMoney(unitPrice));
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
        res.status(400).json({ error: 'No valid receipt uploaded (JPG, PNG, WEBP, or PDF up to 5MB).' });
        return;
      }
      const canonicalUrl = await saveUploadedImage(file, 'proofs');
      const db = loadDb();
      const signedUrl = signProofUrl(canonicalUrl, db) || canonicalUrl;
      const sha256 = computeProofSha256(canonicalUrl);
      res.json({ url: signedUrl, canonicalUrl, sha256, sizeBytes: file.size, mimeType: file.type });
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
      const paymentMethod = body.paymentMethod === 'whatsapp' ? 'whatsapp' : null;
      const paymentPlan = body.paymentPlan === 'full_100' ? 'full_100' : 'deposit_50';
      const transactionRef = body.transactionRef ? String(body.transactionRef).trim().slice(0, 120) : null;
      const rawPaymentProofUrl = body.paymentProofUrl ? String(body.paymentProofUrl).trim() : null;
      const paymentProofUrl = rawPaymentProofUrl ? stripProofQuery(rawPaymentProofUrl) : null;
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
      if (paymentProofUrl && !isSafePaymentProofUrl(paymentProofUrl)) {
        res.status(400).json({ error: 'Invalid payment proof URL.' });
        return;
      }

      if (idempotencyKey) {
        const existing = db.orders.find((o) => o.idempotency_key === idempotencyKey);
        if (existing) {
          res.json({ order: sanitizePublicOrder(hydrateOrder(existing, db)), duplicate: true });
          return;
        }
      }

      // Block cross-order receipt URL hijacking
      if (paymentProofUrl && paymentProofUrl.startsWith('/uploads/proofs/')) {
        const stolenFrom = db.orders.find(
          (o) => o.payment_proof_url && stripProofQuery(o.payment_proof_url) === paymentProofUrl
        );
        if (stolenFrom) {
          res.status(400).json({
            error: 'This payment receipt file is already linked to another order. Please upload your own transfer receipt.',
          });
          return;
        }
      }

      const paymentProofHash = computeProofSha256(paymentProofUrl);
      const duplicateMatches: string[] = [];
      if (paymentProofHash) {
        const hashDup = db.orders.find(
          (o) => !['cancelled'].includes(o.order_status) && o.payment_proof_hash === paymentProofHash
        );
        if (hashDup) duplicateMatches.push(`matching receipt image (${hashDup.order_number})`);
      }
      if (transactionRef && transactionRef.length >= 4) {
        const refLower = transactionRef.toLowerCase();
        const refDup = db.orders.find(
          (o) =>
            !['cancelled'].includes(o.order_status) &&
            o.transaction_ref &&
            o.transaction_ref.trim().toLowerCase() === refLower
        );
        if (refDup) duplicateMatches.push(`matching transfer reference (${refDup.order_number})`);
      }
      const duplicateProofWarning =
        duplicateMatches.length > 0
          ? `Potential duplicate payment proof: ${duplicateMatches.join(' & ')}. Verify carefully before approving.`
          : null;

      const settings = getMergedSettings(db);
      if (!settings.payment.whatsappEnabled) {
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
        unitPrice = Math.max(0, roundMoney(unitPrice));
        const lineTotal = roundMoney(unitPrice * qty);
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
        payment_proof_hash: paymentProofHash,
        duplicate_proof_warning: duplicateProofWarning,
        refunded_amount: 0,
        refund_status: 'none',
        refund_reason: '',
        refunded_at: null,
        internal_notes: '',
        shipping_carrier: '',
        tracking_code: '',
        tracking_note: '',
        voice_status: autoVoiceStatus,
        voice_note: '',
        pdf_report_url: '',
        cod_settled: false,
        cod_settled_at: null,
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

      res.status(201).json({ order: sanitizePublicOrder(hydrateOrder(newOrder, db)) });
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
    res.json(sanitizePublicOrder(hydrateOrder(row, db)));
  });

  app.post('/api/store/orders/:orderNumber/payment-proof', publicWriteRateLimit, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const db = loadDb();
    const decodedOrder = safeDecodeParam(req.params.orderNumber || '');
    const orderNumber = (decodedOrder || '').trim();
    const b = (req.body || {}) as Record<string, unknown>;
    const phone = String(b.phone || '').trim();
    const rawPaymentProofUrl = b.paymentProofUrl ? String(b.paymentProofUrl).trim() : null;
    const paymentProofUrl = rawPaymentProofUrl ? stripProofQuery(rawPaymentProofUrl) : null;
    const transactionRef = b.transactionRef ? String(b.transactionRef).trim().slice(0, 120) : null;

    if (!orderNumber || !phone) {
      res.status(400).json({ error: 'Order number and phone number are required.' });
      return;
    }
    if (!paymentProofUrl && !transactionRef) {
      res.status(400).json({ error: 'Please upload a payment receipt or enter a transaction reference.' });
      return;
    }
    if (paymentProofUrl && !isSafePaymentProofUrl(paymentProofUrl)) {
      res.status(400).json({ error: 'Invalid payment proof file.' });
      return;
    }

    const queryDigits = normalizePhoneDigits(phone);
    const existing = db.orders.find((o) => {
      if (o.order_number.toUpperCase() !== orderNumber.toUpperCase()) return false;
      if (o.phone === phone) return true;
      if (queryDigits.length >= 8) {
        return normalizePhoneDigits(o.phone) === queryDigits;
      }
      return false;
    });
    if (!existing) {
      res.status(404).json({ error: 'No matching order found. Verify your order number and phone.' });
      return;
    }
    if (['cancelled', 'refunded', 'delivered'].includes(existing.order_status)) {
      res.status(400).json({ error: 'Payment proof cannot be updated for closed or delivered orders.' });
      return;
    }
    if (!['pending', 'rejected'].includes(existing.payment_status)) {
      res.status(400).json({ error: 'A payment proof is already verified or pending review for this order.' });
      return;
    }
    if (paymentProofUrl && paymentProofUrl.startsWith('/uploads/proofs/')) {
      const stolenFrom = db.orders.find(
        (o) => o.id !== existing.id && o.payment_proof_url && stripProofQuery(o.payment_proof_url) === paymentProofUrl
      );
      if (stolenFrom) {
        res.status(400).json({
          error: 'This payment receipt file is already linked to another order. Please upload your own transfer receipt.',
        });
        return;
      }
    }

    const now = nowIso();
    if (paymentProofUrl) {
      existing.payment_proof_url = paymentProofUrl;
      existing.payment_proof_hash = computeProofSha256(paymentProofUrl);
    }
    if (transactionRef) {
      existing.transaction_ref = transactionRef;
    }
    const dupMatches: string[] = [];
    if (existing.payment_proof_hash) {
      const hashDup = db.orders.find(
        (o) => o.id !== existing.id && !['cancelled'].includes(o.order_status) && o.payment_proof_hash === existing.payment_proof_hash
      );
      if (hashDup) dupMatches.push(`matching receipt image (${hashDup.order_number})`);
    }
    if (existing.transaction_ref && existing.transaction_ref.length >= 4) {
      const refLower = existing.transaction_ref.trim().toLowerCase();
      const refDup = db.orders.find(
        (o) =>
          o.id !== existing.id &&
          !['cancelled'].includes(o.order_status) &&
          o.transaction_ref &&
          o.transaction_ref.trim().toLowerCase() === refLower
      );
      if (refDup) dupMatches.push(`matching transfer reference (${refDup.order_number})`);
    }
    existing.duplicate_proof_warning =
      dupMatches.length > 0
        ? `Potential duplicate payment proof: ${dupMatches.join(' & ')}. Verify carefully before approving.`
        : null;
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
    res.json({ order: sanitizePublicOrder(hydrateOrder(existing, db)) });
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
    if (password.length < MIN_ADMIN_PASSWORD_LEN) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (password.length > MAX_ADMIN_PASSWORD_LEN) {
      res.status(400).json({ error: 'Password cannot exceed 128 characters.' });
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
      user: {
        id,
        email: userRecord.email,
        name: userRecord.name,
        role: userRecord.role,
        custom_role_id: null,
        permission_overrides: { granted: [], revoked: [] },
        permissions: [...ALL_PERMISSION_KEYS],
      },
    });
  });

  app.post('/api/admin/auth/login', authRateLimit, (req, res) => {
    const db = loadDb();
    pruneExpiredSessions(db);
    const b = (req.body || {}) as Record<string, unknown>;
    const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
    const password = String(b.password || '');

    if (password.length > MAX_ADMIN_PASSWORD_LEN) {
      res.status(400).json({ error: 'Password cannot exceed 128 characters.' });
      return;
    }

    const lockoutRetrySec = email ? checkAccountLockout(email) : 0;
    if (lockoutRetrySec > 0) {
      res.setHeader('Retry-After', String(lockoutRetrySec));
      res.status(429).json({
        error: 'Too many failed login attempts for this account. Please wait 10 minutes and try again.',
      });
      return;
    }

    const envPasscode = getEnvAdminPasscode();
    if (envPasscode && password && timingSafeTextEqual(password, envPasscode)) {
      if (email) clearAccountLoginFailures(email);
      const existingOwner = db.users.find((u) => u.role === 'super_admin' && u.is_active === 1);
      const token = randomToken();
      const userId = existingOwner ? existingOwner.id : 0;
      const userEmail = existingOwner ? existingOwner.email : email || 'owner@2bsays.com';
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
      logSecurityAudit(db, userId || null, userName, 'admin_login', 'user', String(userId), 'Signed in with owner passcode', 'info');
      saveDb(db);
      res.json({
        token,
        user: {
          id: userId,
          email: userEmail,
          name: userName,
          role: 'super_admin' as AdminRole,
          custom_role_id: null,
          permission_overrides: { granted: [], revoked: [] },
          permissions: [...ALL_PERMISSION_KEYS],
        },
      });
      return;
    }

    const userRow = db.users.find((u) => u.email.toLowerCase() === email);
    const passwordMatches = userRow
      ? verifyPassword(password, userRow.password_hash)
      : (verifyPassword(password, DUMMY_PASSWORD_HASH), false);
    if (!userRow || !passwordMatches) {
      const failState = recordAccountLoginFailure(email);
      logSecurityAudit(db, null, email || 'unknown', 'login_failed', 'auth', email || 'unknown', 'Failed admin login attempt', 'warning');
      if (failState.locked) {
        logSecurityAudit(
          db,
          userRow?.id ?? null,
          email || 'unknown',
          'account_locked',
          'auth',
          email || 'unknown',
          `Account temporarily locked after ${failState.failures} consecutive failed sign-in attempts`,
          'critical'
        );
      }
      saveDb(db);
      if (failState.locked) {
        res.setHeader('Retry-After', String(failState.retryAfterSec));
        res.status(429).json({
          error: 'Too many failed login attempts for this account. Please wait 10 minutes and try again.',
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!userRow.is_active) {
      logSecurityAudit(db, userRow.id, userRow.name, 'login_blocked_disabled', 'user', String(userRow.id), 'Disabled staff account attempted login', 'warning');
      saveDb(db);
      res.status(403).json({ error: 'This staff account has been disabled.' });
      return;
    }
    clearAccountLoginFailures(email);
    userRow.last_login_at = nowIso();
    const token = randomToken();
    const effectivePermissions = getEffectiveSessionPermissions(db, userRow);
    db.sessions[token] = {
      token,
      userId: userRow.id,
      email: userRow.email,
      name: userRow.name,
      role: userRow.role,
      customRoleId: userRow.custom_role_id || null,
      permissionOverrides: sanitizePermissionOverrides(userRow.permission_overrides),
      permissions: effectivePermissions,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };
    logActivity(db, userRow.id, userRow.name, 'admin_login', 'user', String(userRow.id), 'Signed in to Admin Dashboard');
    logSecurityAudit(
      db,
      userRow.id,
      userRow.name,
      'admin_login',
      'user',
      String(userRow.id),
      `Signed in (${userRow.role}${userRow.custom_role_id ? ` / ${userRow.custom_role_id}` : ''}, ${effectivePermissions.length} permissions)`,
      'info'
    );
    saveDb(db);
    res.json({
      token,
      user: {
        id: userRow.id,
        email: userRow.email,
        name: userRow.name,
        role: userRow.role,
        custom_role_id: userRow.custom_role_id || null,
        permission_overrides: sanitizePermissionOverrides(userRow.permission_overrides),
        permissions: effectivePermissions,
      },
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
        custom_role_id: session.customRoleId,
        permission_overrides: session.permissionOverrides,
        permissions: session.permissions,
      },
    });
  });

  // ==========================================
  // ADMIN OVERVIEW & NOTIFICATIONS
  // ==========================================

  app.get('/api/admin/overview', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'overview.view');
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
      const fin = computeOrderFinancials(o);
      if (fin.isActive) {
        totalSales = roundMoney(totalSales + fin.netOrderSales);
        paidRevenue = roundMoney(paidRevenue + fin.collectedCash);
      }
      if (['new', 'pending_payment', 'payment_pending_verification'].includes(o.order_status)) newOrders++;
      else if (['paid', 'processing', 'ready_for_shipping', 'shipped', 'out_for_delivery'].includes(o.order_status))
        processingOrders++;
      else if (o.order_status === 'delivered') completedOrders++;
      else if (['cancelled', 'refunded'].includes(o.order_status)) cancelledOrders++;

      const day = o.created_at.slice(0, 10);
      if (day >= fourteenDaysAgo) {
        const entry = dayMap.get(day) || { day, orders: 0, revenue: 0 };
        entry.orders += 1;
        if (fin.isActive) entry.revenue = roundMoney(entry.revenue + fin.netOrderSales);
        dayMap.set(day, entry);
      }
    }

    const totalProducts = db.products.length;
    const outOfStockProducts = db.products.filter((p) => p.stock_quantity <= 0).length;
    const lowStockProducts = db.products.filter(
      (p) => p.stock_quantity > 0 && p.stock_quantity <= p.low_stock_threshold
    ).length;

    const chartSeries = Array.from(dayMap.values()).sort((a, b) => a.day.localeCompare(b.day));
    const canViewOrders = hasPermission(session.permissions, 'orders.view');
    const recentOrders = canViewOrders
      ? [...db.orders]
          .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
          .slice(0, 6)
          .map((o) => hydrateOrder(o, db))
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

    if (pruneOrphanedNotifications(db)) {
      saveDb(db);
    }
    const notifSummary = buildNotificationsPayload(db.notifications, session.permissions, 30);

    res.setHeader('Cache-Control', 'no-store');
    res.json(
      redactOverviewForPermissions(
        {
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
        },
        session.permissions
      )
    );
  });

  app.get('/api/admin/notifications', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'overview.notifications');
    if (!session) return;
    if (pruneOrphanedNotifications(db)) {
      saveDb(db);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildNotificationsPayload(db.notifications, session.permissions, 50));
  });

  app.post('/api/admin/notifications/read', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'overview.notifications');
    if (!session) return;
    pruneOrphanedNotifications(db);
    const b = (req.body || {}) as Record<string, unknown>;
    const singleId = b.id !== undefined && b.id !== null ? Number(b.id) : null;
    const desiredRead = b.isRead === false ? 0 : 1;
    const categoryFilter = typeof b.category === 'string' && b.category !== 'all' ? b.category : null;

    if (singleId && Number.isFinite(singleId)) {
      const target = db.notifications.find((n) => n.id === singleId);
      if (target && canViewNotification(target, session.permissions)) {
        target.is_read = desiredRead;
      }
    } else {
      db.notifications.forEach((n) => {
        if (!canViewNotification(n, session.permissions)) return;
        if (categoryFilter && getNotificationCategory(n.type, n.link) !== categoryFilter) return;
        n.is_read = desiredRead;
      });
    }
    saveDb(db);
    res.json({ success: true, ...buildNotificationsPayload(db.notifications, session.permissions, 50) });
  });

  app.delete('/api/admin/notifications/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'overview.notifications');
    if (!session) return;
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification id.' });
      return;
    }
    const target = db.notifications.find((n) => n.id === id);
    if (target && canViewNotification(target, session.permissions)) {
      db.notifications = db.notifications.filter((n) => n.id !== id);
    }
    pruneOrphanedNotifications(db);
    saveDb(db);
    res.json({ success: true, ...buildNotificationsPayload(db.notifications, session.permissions, 50) });
  });

  app.delete('/api/admin/notifications', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'overview.notifications');
    if (!session) return;
    const scope = String(req.query.scope || 'read').toLowerCase();
    db.notifications = db.notifications.filter((n) => {
      if (!canViewNotification(n, session.permissions)) return true;
      if (scope === 'all') return false;
      return !n.is_read;
    });
    pruneOrphanedNotifications(db);
    saveDb(db);
    res.json({ success: true, ...buildNotificationsPayload(db.notifications, session.permissions, 50) });
  });

  // ==========================================
  // ADMIN IMAGE UPLOAD
  // ==========================================

  app.post('/api/admin/upload', adminUploadRateLimit, async (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, [
      'products.media_upload',
      'categories.create',
      'categories.edit',
      'homepage.edit',
      'cms.edit',
      'settings.edit',
      'settings.payment_config',
      'finance.expenses.create',
      'finance.expenses.edit',
    ]);
    if (!session) return;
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
    const session = requireAdmin(req, res, db, ['products.view', 'orders.create', 'orders.view', 'inventory.view']);
    if (!session) return;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    let list = db.products.map((p) => redactProductForPermissions(hydrateProduct(db, p), session.permissions));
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
    const b = (req.body || {}) as Record<string, unknown>;
    const action = String(b.action || '');
    const reqPerm: PermissionKey = action === 'delete' ? 'products.delete' : 'products.edit';
    const session = requireAdmin(req, res, db, reqPerm);
    if (!session) return;
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Boolean) : [];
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
      const deletedProducts = db.products.filter((p) => ids.includes(p.id));
      db.products = db.products.filter((p) => !ids.includes(p.id));
      if (deletedProducts.length > 0) {
        db.notifications = db.notifications.filter(
          (n) => !deletedProducts.some((dp) => notificationMatchesProduct(n, dp.sku, dp.name))
        );
      }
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
    const session = requireAdmin(req, res, db, 'products.create');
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
    const regularPrice = parseNumericInput(b.regular_price);
    const salePrice =
      b.sale_price !== null && b.sale_price !== '' && b.sale_price !== undefined ? parseNumericInput(b.sale_price) : null;
    if (!Number.isFinite(regularPrice) || regularPrice < 0 || regularPrice > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Valid regular price is required.' });
      return;
    }
    if (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > MAX_MONEY_AMOUNT)) {
      res.status(400).json({ error: 'Valid sale price is required.' });
      return;
    }
    if (salePrice !== null && salePrice > regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }

    const imagesInput: string[] = Array.isArray(b.images)
      ? (b.images as string[]).map((u) => String(u).replace(INVISIBLE_URL_CHARS_RE, '').trim()).filter(Boolean)
      : [];
    const mainImage = String(b.main_image || imagesInput[0] || '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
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
          .map((v) => {
            const rawDelta = Number(v.price_delta) || 0;
            const boundedDelta = Number.isFinite(rawDelta)
              ? Math.max(-regularPrice, Math.min(MAX_MONEY_AMOUNT, roundMoney(rawDelta)))
              : 0;
            return {
              id: db.nextIds.productVariant++,
              product_id: productId,
              name: String(v.name || 'Option'),
              option_value: String(v.option_value),
              price_delta: boundedDelta,
              stock_quantity: Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
              sku_suffix: String(v.sku_suffix || ''),
            };
          })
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
      cost_price:
        hasPermission(session.permissions, 'products.edit_cost') &&
        b.cost_price !== undefined &&
        b.cost_price !== '' &&
        b.cost_price !== null
          ? Math.max(0, parseNumericInput(b.cost_price) || 0)
          : 0,
      stock_quantity: Math.max(0, Math.floor(parseNumericInput(b.stock_quantity) || 0)),
      low_stock_threshold: Math.max(0, Math.floor(parseNumericInput(b.low_stock_threshold) || 5)),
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
    logActivity(db, session.userId, session.name, 'product_created', 'product', String(productId), `${name} (${sku})`);
    saveDb(db);
    res.status(201).json(redactProductForPermissions(hydrateProduct(db, created), session.permissions));
  });

  app.post('/api/admin/products/:id/duplicate', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'products.create');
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
    logActivity(db, session.userId, session.name, 'product_duplicated', 'product', String(newId), `Duplicated from #${id}`);
    saveDb(db);
    res.status(201).json(redactProductForPermissions(hydrateProduct(db, copy), session.permissions));
  });

  app.put('/api/admin/products/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, ['products.edit', 'products.edit_cost']);
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.products.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const expectedUpdatedAt = typeof b.expected_updated_at === 'string' ? b.expected_updated_at.trim() : '';
    const forceOverwrite = b.force_overwrite === true;
    if (expectedUpdatedAt && !forceOverwrite && existing.updated_at && String(existing.updated_at) !== expectedUpdatedAt) {
      res.status(409).json({
        error: 'This product was updated from another device. Reload the latest version before saving to avoid overwriting changes.',
        code: 'CONFLICT',
        current: redactProductForPermissions(hydrateProduct(db, existing), session.permissions),
      });
      return;
    }
    const canEditProduct = hasPermission(session.permissions, 'products.edit');
    const canEditCost = hasPermission(session.permissions, 'products.edit_cost');

    if (!canEditProduct) {
      // Caller only holds products.edit_cost — block any modification outside cost_price
      const nonCostChanged =
        (b.name !== undefined && String(b.name).trim() !== existing.name) ||
        (b.sku !== undefined && String(b.sku).trim() !== existing.sku) ||
        (b.slug !== undefined && slugify(String(b.slug)) !== existing.slug) ||
        (b.category_id !== undefined && (b.category_id ? Number(b.category_id) : null) !== existing.category_id) ||
        (b.short_description !== undefined && String(b.short_description) !== existing.short_description) ||
        (b.full_description !== undefined && String(b.full_description) !== existing.full_description) ||
        (b.regular_price !== undefined && Number(b.regular_price) !== existing.regular_price) ||
        (b.sale_price !== undefined &&
          (b.sale_price !== null && b.sale_price !== '' ? Number(b.sale_price) : null) !== existing.sale_price) ||
        (b.stock_quantity !== undefined && Math.max(0, Math.floor(Number(b.stock_quantity))) !== existing.stock_quantity) ||
        (b.low_stock_threshold !== undefined &&
          Math.max(0, Math.floor(Number(b.low_stock_threshold))) !== existing.low_stock_threshold) ||
        (b.status !== undefined && String(b.status) !== existing.status) ||
        (b.is_featured !== undefined && (b.is_featured ? 1 : 0) !== existing.is_featured) ||
        (b.is_new_arrival !== undefined && (b.is_new_arrival ? 1 : 0) !== existing.is_new_arrival) ||
        (b.is_best_seller !== undefined && (b.is_best_seller ? 1 : 0) !== existing.is_best_seller) ||
        (b.is_demo !== undefined && (b.is_demo ? 1 : 0) !== existing.is_demo) ||
        (b.main_image !== undefined && String(b.main_image).trim() !== existing.main_image) ||
        (b.dimensions !== undefined && String(b.dimensions) !== existing.dimensions) ||
        (b.materials !== undefined && String(b.materials) !== existing.materials) ||
        (b.care_info !== undefined && String(b.care_info) !== existing.care_info) ||
        (b.name_en !== undefined && String(b.name_en).trim() !== String(existing.name_en || '')) ||
        (b.short_description_en !== undefined && String(b.short_description_en).trim() !== String(existing.short_description_en || '')) ||
        (b.full_description_en !== undefined && String(b.full_description_en).trim() !== String(existing.full_description_en || '')) ||
        (b.dimensions_en !== undefined && String(b.dimensions_en).trim() !== String(existing.dimensions_en || '')) ||
        (b.materials_en !== undefined && String(b.materials_en).trim() !== String(existing.materials_en || '')) ||
        (b.care_info_en !== undefined && String(b.care_info_en).trim() !== String(existing.care_info_en || '')) ||
        (b.specifications !== undefined && JSON.stringify(b.specifications) !== JSON.stringify(existing.specifications)) ||
        (b.tags !== undefined && JSON.stringify(b.tags) !== JSON.stringify(existing.tags)) ||
        Array.isArray(b.images) ||
        Array.isArray(b.variants);
      if (nonCostChanged) {
        res.status(403).json({
          error: 'Permission denied: products.edit is required to modify product details outside cost price.',
        });
        return;
      }
      if (canEditCost && b.cost_price !== undefined) {
        const parsedCost = b.cost_price !== '' && b.cost_price !== null ? Number(b.cost_price) : 0;
        if (!Number.isFinite(parsedCost) || parsedCost < 0) {
          res.status(400).json({ error: 'Valid non-negative cost price is required.' });
          return;
        }
        existing.cost_price = parsedCost;
        existing.updated_at = nextRevisionTimestamp(existing.updated_at);
        logActivity(db, session.userId, session.name, 'product_cost_updated', 'product', String(id), `Cost updated for ${existing.name}`);
        saveDb(db);
      }
      res.json(redactProductForPermissions(hydrateProduct(db, existing), session.permissions));
      return;
    }

    const name = String(b.name ?? existing.name).trim();
    const sku = String(b.sku ?? existing.sku).trim();
    if (!name || !sku) {
      res.status(400).json({ error: 'Product name and SKU are required.' });
      return;
    }
    const rawSlugInput = typeof b.slug === 'string' ? b.slug.trim() : '';
    const slug = slugify(rawSlugInput || existing.slug || name);
    if (db.products.some((p) => p.id !== id && p.sku.toLowerCase() === sku.toLowerCase())) {
      res.status(400).json({ error: 'A product with this SKU already exists.' });
      return;
    }
    if (db.products.some((p) => p.id !== id && p.slug === slug)) {
      res.status(400).json({ error: 'A product with this slug already exists.' });
      return;
    }

    const regularPrice = parseNumericInput(b.regular_price ?? existing.regular_price);
    const salePrice =
      b.sale_price !== undefined
        ? b.sale_price !== null && b.sale_price !== ''
          ? parseNumericInput(b.sale_price)
          : null
        : existing.sale_price;
    if (!Number.isFinite(regularPrice) || regularPrice < 0 || regularPrice > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Valid regular price is required.' });
      return;
    }
    if (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > MAX_MONEY_AMOUNT)) {
      res.status(400).json({ error: 'Valid sale price is required.' });
      return;
    }
    if (salePrice !== null && salePrice > regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }
    const parsedStock = parseNumericInput(b.stock_quantity ?? existing.stock_quantity);
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      res.status(400).json({ error: 'Valid non-negative stock quantity is required.' });
      return;
    }
    const stockQty = Math.max(0, Math.floor(parsedStock));
    const prevStock = existing.stock_quantity;
    const mainImage = String(b.main_image ?? existing.main_image).replace(INVISIBLE_URL_CHARS_RE, '').trim();
    const imagesInput: string[] | null = Array.isArray(b.images)
      ? (b.images as string[]).map((u) => String(u).replace(INVISIBLE_URL_CHARS_RE, '').trim()).filter(Boolean)
      : null;
    if ((mainImage && !isSafeImageUrl(mainImage)) || (imagesInput && imagesInput.some((u) => !isSafeImageUrl(String(u))))) {
      res.status(400).json({ error: 'One or more product image URLs are invalid.' });
      return;
    }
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
    if (b.cost_price !== undefined && canEditCost) {
      existing.cost_price = b.cost_price !== '' && b.cost_price !== null ? Math.max(0, parseNumericInput(b.cost_price) || 0) : 0;
    }
    existing.stock_quantity = stockQty;
    existing.low_stock_threshold = Math.max(
      0,
      Math.floor(parseNumericInput(b.low_stock_threshold ?? existing.low_stock_threshold) || 0)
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
    existing.updated_at = nextRevisionTimestamp(existing.updated_at);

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
        .map((v) => {
          const rawDelta = Number(v.price_delta) || 0;
          const boundedDelta = Number.isFinite(rawDelta)
            ? Math.max(-regularPrice, Math.min(MAX_MONEY_AMOUNT, roundMoney(rawDelta)))
            : 0;
          return {
            id: db.nextIds.productVariant++,
            product_id: id,
            name: String(v.name || 'Option'),
            option_value: String(v.option_value),
            price_delta: boundedDelta,
            stock_quantity: Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
            sku_suffix: String(v.sku_suffix || ''),
          };
        });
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
    res.json(redactProductForPermissions(hydrateProduct(db, existing), session.permissions));
  });

  app.delete('/api/admin/products/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'products.delete');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.products.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    db.products = db.products.filter((p) => p.id !== id);
    db.notifications = db.notifications.filter((n) => !notificationMatchesProduct(n, existing.sku, existing.name));
    logActivity(db, session.userId, session.name, 'product_deleted', 'product', String(id), `${existing.name} (${existing.sku})`);
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN CATEGORIES MANAGEMENT
  // ==========================================

  app.get('/api/admin/categories', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, ['categories.view', 'products.view', 'coupons.view']);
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
    const session = requireAdmin(req, res, db, 'categories.create');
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
    const imageUrl = String(b.image_url || '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
    if (imageUrl && !isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid category image URL.' });
      return;
    }
    const now = nowIso();
    const created: Category = {
      id: db.nextIds.category++,
      name,
      name_en: String(b.name_en || '').trim(),
      slug,
      description: String(b.description || ''),
      description_en: String(b.description_en || '').trim(),
      image_url: imageUrl,
      sort_order: Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : 0,
      is_visible: isVisible,
      created_at: now,
      updated_at: now,
    };
    db.categories.push(created);
    logActivity(db, session.userId, session.name, 'category_created', 'category', String(created.id), name);
    saveDb(db);
    res.status(201).json(created);
  });

  app.put('/api/admin/categories/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'categories.edit');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.categories.find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const expectedUpdatedAt = typeof b.expected_updated_at === 'string' ? b.expected_updated_at.trim() : '';
    const forceOverwrite = b.force_overwrite === true;
    const currentUpdatedAt = String(existing.updated_at || existing.created_at || '');
    if (expectedUpdatedAt && !forceOverwrite && currentUpdatedAt && currentUpdatedAt !== expectedUpdatedAt) {
      res.status(409).json({
        error: 'This category was updated from another device. Reload the latest version before saving.',
        code: 'CONFLICT',
        current: existing,
      });
      return;
    }
    const name = String(b.name ?? existing.name).trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const rawSlugInput = typeof b.slug === 'string' ? b.slug.trim() : '';
    const slug = slugify(rawSlugInput || existing.slug || name);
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

    const nextCategoryImage = String(b.image_url ?? existing.image_url).replace(INVISIBLE_URL_CHARS_RE, '').trim();
    if (nextCategoryImage && !isSafeImageUrl(nextCategoryImage)) {
      res.status(400).json({ error: 'Invalid category image URL.' });
      return;
    }
    existing.name = name;
    if (b.name_en !== undefined) existing.name_en = String(b.name_en).trim();
    existing.slug = slug;
    existing.description = String(b.description ?? existing.description);
    if (b.description_en !== undefined) existing.description_en = String(b.description_en).trim();
    existing.image_url = nextCategoryImage;
    existing.sort_order = Number.isFinite(Number(b.sort_order ?? existing.sort_order))
      ? Number(b.sort_order ?? existing.sort_order)
      : existing.sort_order;
    existing.is_visible = isVisible;
    existing.updated_at = nextRevisionTimestamp(existing.updated_at || existing.created_at);
    logActivity(db, session.userId, session.name, 'category_updated', 'category', String(id), name);
    saveDb(db);
    res.json(existing);
  });

  app.delete('/api/admin/categories/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'categories.delete');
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
    const session = requireAdmin(req, res, db, ['orders.view', 'finance.metrics.cod']);
    if (!session) return;

    const canPii = hasPermission(session.permissions, 'orders.customer_pii');
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const paymentStatus = typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus : '';
    const paymentMethod = typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : '';
    const voiceStatus = typeof req.query.voiceStatus === 'string' ? req.query.voiceStatus : '';
    const refundStatus = typeof req.query.refundStatus === 'string' ? req.query.refundStatus : '';
    const codOnly = req.query.codOnly === '1';
    const codSettledFilter = typeof req.query.codSettled === 'string' ? req.query.codSettled : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const paginated = req.query.paginated === '1';

    let list = [...db.orders];
    if (search) {
      list = list.filter(
        (o) =>
          o.order_number.toLowerCase().includes(search) ||
          o.customer_name.toLowerCase().includes(search) ||
          (canPii && o.phone.toLowerCase().includes(search)) ||
          (o.tracking_code || '').toLowerCase().includes(search) ||
          (o.governorate || '').toLowerCase().includes(search) ||
          (o.shipping_carrier || '').toLowerCase().includes(search)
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
    if (paymentStatus && paymentStatus !== 'all') {
      list = list.filter((o) => o.payment_status === paymentStatus);
    }
    if (paymentMethod && paymentMethod !== 'all') {
      list = list.filter((o) => o.payment_method === paymentMethod);
    }
    if (voiceStatus && voiceStatus !== 'all') {
      list = list.filter((o) => (o.voice_status || 'awaiting_audio') === voiceStatus);
    }
    if (refundStatus && refundStatus !== 'all') {
      list = list.filter((o) => (o.refund_status || 'none') === refundStatus);
    }
    if (codOnly) {
      list = list.filter((o) => {
        const fin = computeOrderFinancialBreakdown(o);
        if (!fin.isActive || fin.remainingCod <= 0) return false;
        if (codSettledFilter === 'pending') return !fin.codSettled;
        if (codSettledFilter === 'settled') return fin.codSettled;
        return true;
      });
    }
    if (dateFrom) list = list.filter((o) => o.created_at.slice(0, 10) >= dateFrom);
    if (dateTo) list = list.filter((o) => o.created_at.slice(0, 10) <= dateTo);

    if (sort === 'oldest') {
      list.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
    } else if (sort === 'highest') {
      list.sort((a, b) => b.total_amount - a.total_amount || b.id - a.id);
    } else if (sort === 'lowest') {
      list.sort((a, b) => a.total_amount - b.total_amount || a.id - b.id);
    } else {
      list.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
    }

    res.setHeader('Cache-Control', 'no-store');
    if (paginated) {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));
      const total = list.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const page = Math.min(totalPages, Math.max(1, Number(req.query.page) || 1));
      const start = (page - 1) * limit;
      const pageItems = list.slice(start, start + limit).map((o) => redactOrderForPermissions(hydrateOrder(o, db), session.permissions));
      res.json({ items: pageItems, total, page, limit, totalPages });
      return;
    }
    const maxLimit = Number(req.query.limit);
    const sliced = Number.isFinite(maxLimit) && maxLimit > 0 ? list.slice(0, maxLimit) : list;
    res.json(sliced.map((o) => redactOrderForPermissions(hydrateOrder(o, db), session.permissions)));
  });

  app.get('/api/admin/orders/:id/pdf', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders.export');
    if (!session) return;
    if (!hasPermission(session.permissions, 'orders.customer_pii')) {
      logSecurityAudit(
        db,
        session.userId,
        session.name,
        'PERMISSION_DENIED',
        'order_pdf',
        String(req.params.id || ''),
        'Missing orders.customer_pii permission to export full order PDF',
        'warning'
      );
      saveDb(db);
      res.status(403).json({ error: 'Customer contact (PII) and export permissions are required to download order PDFs.' });
      return;
    }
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
    res.setHeader('Content-Disposition', `attachment; filename="2b-SAYS-Order-${row.order_number}.pdf"`);
    res.sendFile(pdfPath);
  });

  app.post('/api/admin/orders', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders.create');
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
      const rawQty = Number(rawItem.quantity ?? 1);
      if (!Number.isFinite(rawQty) || rawQty < 1 || rawQty > 1000) {
        res.status(400).json({ error: 'Item quantity must be between 1 and 1,000.' });
        return;
      }
      const qty = Math.floor(rawQty);
      const prodId = rawItem.product_id ? Number(rawItem.product_id) : null;
      const prod = prodId ? db.products.find((p) => p.id === prodId) : undefined;
      const rawPrice = rawItem.unit_price ?? (prod ? (prod.sale_price ?? prod.regular_price) : 0);
      const parsedPrice = Number(rawPrice);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > MAX_MONEY_AMOUNT) {
        res.status(400).json({ error: 'Item unit price must be a valid non-negative number.' });
        return;
      }
      const unitPrice = roundMoney(parsedPrice);
      const lineTotal = roundMoney(unitPrice * qty);
      subtotal = roundMoney(subtotal + lineTotal);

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

    const rawShipping = b.shipping_cost !== undefined && b.shipping_cost !== '' ? Number(b.shipping_cost) : 0;
    const rawDiscount = b.discount_amount !== undefined && b.discount_amount !== '' ? Number(b.discount_amount) : 0;
    if (!Number.isFinite(rawShipping) || rawShipping < 0 || rawShipping > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Shipping cost must be a valid non-negative number.' });
      return;
    }
    if (!Number.isFinite(rawDiscount) || rawDiscount < 0 || rawDiscount > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Discount amount must be a valid non-negative number.' });
      return;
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
    const paymentMethod = (String(b.payment_method || 'whatsapp').trim() || 'whatsapp') as Order['payment_method'];
    const paymentMethodLabel = String(b.payment_method_label || '').trim() || undefined;
    const rawPaymentStatus = String(b.payment_status || 'pending').trim() as PaymentStatus;
    const paymentStatus: PaymentStatus = ALLOWED_PAYMENT_STATUSES.includes(rawPaymentStatus) ? rawPaymentStatus : 'pending';
    const rawOrderStatus = String(b.order_status || 'new') as OrderStatus;
    const orderStatus: OrderStatus = ALLOWED_ORDER_STATUSES.includes(rawOrderStatus) ? rawOrderStatus : 'new';
    const categoryById = new Map(db.categories.map((c) => [c.id, c]));
    const enrichedCatalog = db.products.map((p) => {
      const cat = p.category_id ? categoryById.get(p.category_id) : undefined;
      return { ...p, category_slug: cat?.slug || null, category_name: cat?.name || null };
    });
    const defaultVoiceStatus: VoiceStatus = getDefaultVoiceStatusForItems(orderItems, enrichedCatalog);
    const rawVoiceStatus = String(b.voice_status || defaultVoiceStatus) as VoiceStatus;
    const voiceStatus: VoiceStatus = ALLOWED_VOICE_STATUSES.includes(rawVoiceStatus) ? rawVoiceStatus : defaultVoiceStatus;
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

    const isClosedManual = ['cancelled', 'refunded'].includes(orderStatus);
    const initialCodSettled = !isClosedManual && paymentStatus === 'paid' && amountDueNow >= totalAmount;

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
      payment_proof_hash: null,
      duplicate_proof_warning: null,
      refunded_amount: 0,
      refund_status: 'none',
      refund_reason: '',
      refunded_at: null,
      internal_notes: String(b.internal_notes || '').trim(),
      shipping_carrier: String(b.shipping_carrier || '').trim(),
      tracking_code: String(b.tracking_code || '').trim(),
      tracking_note: String(b.tracking_note || '').trim(),
      voice_status: voiceStatus,
      voice_note: voiceNote,
      cod_settled: initialCodSettled,
      cod_settled_at: initialCodSettled ? now : null,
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
    res.status(201).json(redactOrderForPermissions(hydrateOrder(created, db), session.permissions));
  });

  app.put('/api/admin/orders/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, [
      'orders.edit',
      'orders.approve_payment',
      'orders.refunds',
      'finance.cod_settle',
      'orders.internal_notes',
    ]);
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.orders.find((o) => o.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const b = (req.body || {}) as Record<string, unknown>;

    // Granular action-level authorization guards on order mutations
    const reqPaymentAction = b.paymentAction as 'approve' | 'reject' | undefined;
    const changingPaymentStatus =
      reqPaymentAction !== undefined ||
      (b.payment_status !== undefined && String(b.payment_status) !== String(existing.payment_status));
    if (changingPaymentStatus && !hasPermission(session.permissions, 'orders.approve_payment') && String(b.payment_status) !== 'refunded') {
      res.status(403).json({ error: 'Permission denied: orders.approve_payment is required to approve or change payment status.' });
      return;
    }

    const reqRefundInput =
      b.refund_amount !== undefined ||
      b.refunded_amount !== undefined ||
      b.refund_status !== undefined ||
      b.refund_reason !== undefined ||
      String(b.order_status ?? existing.order_status) === 'refunded';
    if (reqRefundInput && !hasPermission(session.permissions, 'orders.refunds')) {
      res.status(403).json({ error: 'Permission denied: orders.refunds is required to process refunds or financial adjustments.' });
      return;
    }

    if (b.cod_settled !== undefined && Boolean(b.cod_settled) !== Boolean(existing.cod_settled)) {
      if (!hasPermission(session.permissions, 'finance.cod_settle')) {
        res.status(403).json({ error: 'Permission denied: finance.cod_settle is required to settle COD cash.' });
        return;
      }
    }

    const changingOrderPii =
      (b.customer_name !== undefined && String(b.customer_name).trim() !== String(existing.customer_name || '')) ||
      (b.phone !== undefined && String(b.phone).trim() !== String(existing.phone || '')) ||
      (b.whatsapp !== undefined && String(b.whatsapp).trim() !== String(existing.whatsapp || '')) ||
      (b.address !== undefined && String(b.address).trim() !== String(existing.address || ''));
    if (changingOrderPii && !hasPermission(session.permissions, 'orders.customer_pii')) {
      res.status(403).json({ error: 'Permission denied: orders.customer_pii is required to edit customer contact details.' });
      return;
    }

    const changingOrderCore =
      (b.order_status !== undefined && String(b.order_status) !== String(existing.order_status) && String(b.order_status) !== 'refunded') ||
      (b.shipping_carrier !== undefined && String(b.shipping_carrier).trim() !== String(existing.shipping_carrier || '')) ||
      (b.tracking_code !== undefined && String(b.tracking_code).trim() !== String(existing.tracking_code || '')) ||
      (b.tracking_note !== undefined && String(b.tracking_note).trim() !== String(existing.tracking_note || '')) ||
      (b.voice_status !== undefined && String(b.voice_status) !== String(existing.voice_status || 'awaiting_audio')) ||
      (b.voice_note !== undefined && String(b.voice_note).trim() !== String(existing.voice_note || '')) ||
      (b.shipping_cost !== undefined && Number(b.shipping_cost) !== Number(existing.shipping_cost || 0)) ||
      (b.discount_amount !== undefined && Number(b.discount_amount) !== Number(existing.discount_amount || 0)) ||
      Array.isArray(b.items) ||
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
    if (changingOrderCore && !hasPermission(session.permissions, 'orders.edit') && !reqPaymentAction) {
      res.status(403).json({ error: 'Permission denied: orders.edit is required to modify order details, items, status, or shipping.' });
      return;
    }

    if (
      b.internal_notes !== undefined &&
      String(b.internal_notes) !== String(existing.internal_notes || '') &&
      !hasAnyPermission(session.permissions, ['orders.internal_notes', 'orders.edit'])
    ) {
      res.status(403).json({ error: 'Permission denied: orders.internal_notes is required to edit internal notes.' });
      return;
    }

    // Optimistic concurrency check if client supplied expected_updated_at
    if (b.expected_updated_at !== undefined && b.expected_updated_at !== null && String(b.expected_updated_at).trim()) {
      if (String(b.expected_updated_at).trim() !== String(existing.updated_at || '').trim()) {
        res.status(409).json({
          error: 'This order was modified by another administrator. Please refresh and try again.',
          code: 'CONFLICT_STALE_ORDER',
          currentUpdatedAt: existing.updated_at,
        });
        return;
      }
    }

    const rawStatus = String(b.order_status ?? existing.order_status) as OrderStatus;
    if (!ALLOWED_ORDER_STATUSES.includes(rawStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const paymentAction = b.paymentAction as 'approve' | 'reject' | undefined;
    if (paymentAction === 'approve' || paymentAction === 'reject') {
      if (['cancelled', 'refunded'].includes(existing.order_status)) {
        res.status(400).json({
          error: 'Cannot approve or reject payment on a cancelled or refunded order.',
        });
        return;
      }
      if (paymentAction === 'approve' && existing.payment_status === 'paid') {
        res.status(409).json({
          error: 'Payment for this order has already been approved.',
        });
        return;
      }
      if (paymentAction === 'reject' && existing.payment_status === 'rejected') {
        res.status(409).json({
          error: 'Payment for this order has already been rejected.',
        });
        return;
      }
      if (paymentAction === 'reject' && existing.payment_status === 'paid' && existing.order_status === 'delivered') {
        res.status(400).json({
          error: 'Cannot reject payment on a delivered order. Issue a refund instead.',
        });
        return;
      }
    }

    // Validate numeric inputs before mutating state
    if (b.shipping_cost !== undefined && b.shipping_cost !== '') {
      const sc = Number(b.shipping_cost);
      if (!Number.isFinite(sc) || sc < 0 || sc > MAX_MONEY_AMOUNT) {
        res.status(400).json({ error: 'Shipping cost must be a valid non-negative number.' });
        return;
      }
    }
    if (b.discount_amount !== undefined && b.discount_amount !== '') {
      const da = Number(b.discount_amount);
      if (!Number.isFinite(da) || da < 0 || da > MAX_MONEY_AMOUNT) {
        res.status(400).json({ error: 'Discount amount must be a valid non-negative number.' });
        return;
      }
    }

    const now = nowIso();
    const preFin = computeOrderFinancials(existing);

    // Validate refund requests before mutating anything
    const rawRefundAmountInput = b.refund_amount !== undefined ? b.refund_amount : b.refunded_amount;
    const hasRefundInput =
      rawRefundAmountInput !== undefined ||
      b.refund_status !== undefined ||
      b.refund_reason !== undefined ||
      rawStatus === 'refunded';

    let nextRefundAmount = Number(existing.refunded_amount || 0);
    let nextRefundStatus: RefundStatus =
      existing.refund_status || (existing.order_status === 'refunded' ? 'executed' : 'none');
    let nextRefundReason = existing.refund_reason || '';
    let nextRefundedAt = existing.refunded_at || null;
    let refundEventNote = '';

    if (hasRefundInput) {
      const candidateRefundStatus =
        b.refund_status !== undefined ? (String(b.refund_status) as RefundStatus) : undefined;
      if (candidateRefundStatus && !ALLOWED_REFUND_STATUSES.includes(candidateRefundStatus)) {
        res.status(400).json({ error: 'Invalid refund status.' });
        return;
      }
      if (b.refund_reason !== undefined) {
        nextRefundReason = String(b.refund_reason || '').trim().slice(0, 300);
      }

      if (rawRefundAmountInput !== undefined && rawRefundAmountInput !== '') {
        const parsedRefund = Number(rawRefundAmountInput);
        if (!Number.isFinite(parsedRefund) || parsedRefund < 0 || parsedRefund > MAX_MONEY_AMOUNT) {
          res.status(400).json({ error: 'Refund amount must be a valid non-negative number.' });
          return;
        }
        const roundedRefund = roundMoney(parsedRefund);
        if (roundedRefund > 0) {
          if (preFin.confirmedPaidGross <= 0 && existing.order_status !== 'refunded') {
            res.status(400).json({
              error: 'Cannot refund an order with no confirmed payment. Cancel the order instead.',
            });
            return;
          }
          const maxRefundable =
            existing.order_status === 'refunded' ? Math.max(preFin.executedRefund, preFin.total) : preFin.confirmedPaidGross;
          if (roundedRefund > maxRefundable) {
            res.status(400).json({
              error: `Refund amount (${roundedRefund} EGP) cannot exceed confirmed paid amount (${maxRefundable} EGP).`,
            });
            return;
          }
          const targetStatus: RefundStatus = candidateRefundStatus || 'executed';
          if (existing.refund_status === 'executed' && targetStatus !== 'executed') {
            res.status(409).json({
              error: 'Cannot revert an already-executed refund back to an unexecuted state.',
            });
            return;
          }
          if (
            targetStatus === 'executed' &&
            existing.refund_status === 'executed' &&
            roundedRefund <= Number(existing.refunded_amount || 0)
          ) {
            res.status(409).json({
              error: `A refund of ${existing.refunded_amount} EGP has already been executed for this order.`,
            });
            return;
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
        if (existing.order_status === 'refunded' && existing.refund_status === 'executed') {
          res.status(409).json({ error: 'This order has already been fully refunded.' });
          return;
        }
        if (preFin.confirmedPaidGross <= 0) {
          res.status(400).json({
            error: 'Cannot mark an unpaid order as Refunded. Cancel the order instead.',
          });
          return;
        }
        nextRefundAmount = preFin.confirmedPaidGross;
        nextRefundStatus = 'executed';
        nextRefundedAt = now;
        refundEventNote = `تم تنفيذ استرداد كامل بمبلغ ${nextRefundAmount.toLocaleString()} ج.م${nextRefundReason ? ` — ${nextRefundReason}` : ''}`;
      } else if (candidateRefundStatus) {
        if (candidateRefundStatus === 'executed') {
          if (existing.refund_status === 'executed') {
            res.status(409).json({
              error: `A refund of ${existing.refunded_amount} EGP has already been executed for this order.`,
            });
            return;
          }
          const pendingAmount = roundMoney(Number(existing.refunded_amount || 0));
          if (pendingAmount <= 0) {
            res.status(400).json({
              error: 'Refund amount must be greater than 0 to execute a refund.',
            });
            return;
          }
          const maxRefundable =
            existing.order_status === 'refunded' ? Math.max(preFin.executedRefund, preFin.total) : preFin.confirmedPaidGross;
          if (maxRefundable <= 0 || pendingAmount > maxRefundable) {
            res.status(400).json({
              error: `Refund amount (${pendingAmount} EGP) cannot exceed confirmed paid amount (${maxRefundable} EGP).`,
            });
            return;
          }
          nextRefundAmount = pendingAmount;
          nextRefundStatus = 'executed';
          nextRefundedAt = now;
          refundEventNote = `تم تنفيذ استرداد مبلغ ${pendingAmount.toLocaleString()} ج.م${nextRefundReason ? ` — ${nextRefundReason}` : ''}`;
        } else if (existing.refund_status === 'executed') {
          res.status(409).json({
            error: 'Cannot revert an already-executed refund back to an unexecuted state.',
          });
          return;
        } else {
          nextRefundStatus = candidateRefundStatus;
          if (candidateRefundStatus === 'none') {
            nextRefundAmount = 0;
            nextRefundedAt = null;
          }
        }
      }
    }

    // Determine final order/payment statuses before mutating items/stock
    let finalOrderStatus = rawStatus;
    const requestedPaymentStatus = String(b.payment_status ?? existing.payment_status) as PaymentStatus;
    let finalPaymentStatus: PaymentStatus = ALLOWED_PAYMENT_STATUSES.includes(requestedPaymentStatus)
      ? requestedPaymentStatus
      : existing.payment_status;

    if (paymentAction === 'approve') {
      finalPaymentStatus = 'paid';
      if (['new', 'pending_payment', 'payment_pending_verification'].includes(finalOrderStatus)) {
        finalOrderStatus = 'paid';
      }
    } else if (paymentAction === 'reject') {
      finalPaymentStatus = 'rejected';
      finalOrderStatus = 'pending_payment';
    }

    // If a full refund is executed covering the entire confirmed paid total & order total, mark order refunded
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

    // Delivered order state lock: prevent accidental rollback of completed orders unless Super Admin explicitly overrides
    if (
      existing.order_status === 'delivered' &&
      finalOrderStatus !== 'delivered' &&
      finalOrderStatus !== 'refunded' &&
      !(b.allowDeliveredOverride === true && session.role === 'super_admin')
    ) {
      res.status(400).json({
        error: 'Delivered orders are locked and can only transition to Refunded (or be overridden by Super Admin).',
      });
      return;
    }

    // Guard COD settlement on cancelled/refunded orders
    if (b.cod_settled === true && ['cancelled', 'refunded'].includes(finalOrderStatus)) {
      res.status(400).json({ error: 'Cannot mark COD as settled on a cancelled or refunded order.' });
      return;
    }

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
      for (const rawItem of incomingItems) {
        const rq = Number(rawItem.quantity ?? 1);
        const rp = Number(rawItem.unit_price ?? 0);
        if (!Number.isFinite(rq) || rq < 1 || rq > 1000 || !Number.isFinite(rp) || rp < 0 || rp > MAX_MONEY_AMOUNT) {
          res.status(400).json({ error: 'Invalid item quantity or unit price.' });
          return;
        }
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
        const unitPrice = roundMoney(Math.max(0, Number(rawItem.unit_price) || 0));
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
              actor_id: session.userId || null,
              created_at: now,
            });
          }
        }
      }

      existing.items = rebuiltItems;
      existing.subtotal = newSubtotal;
    }

    if (b.shipping_cost !== undefined && b.shipping_cost !== '' && Number.isFinite(Number(b.shipping_cost))) {
      existing.shipping_cost = roundMoney(Math.max(0, Number(b.shipping_cost)));
    }
    if (b.discount_amount !== undefined && b.discount_amount !== '' && Number.isFinite(Number(b.discount_amount))) {
      existing.discount_amount = roundMoney(Math.max(0, Math.min(existing.subtotal, Number(b.discount_amount))));
    }
    existing.total_amount = roundMoney(Math.max(0, existing.subtotal - existing.discount_amount + existing.shipping_cost));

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
    if (b.cod_settled !== undefined) {
      existing.cod_settled = Boolean(b.cod_settled);
      existing.cod_settled_at = existing.cod_settled ? now : null;
    }
    const internalNotes = String(b.internal_notes ?? existing.internal_notes ?? '');
    const shippingCarrier = String(b.shipping_carrier ?? existing.shipping_carrier ?? '').trim();
    const trackingCode = String(b.tracking_code ?? existing.tracking_code ?? '').trim();
    const trackingNote = String(b.tracking_note ?? existing.tracking_note ?? '').trim();

    // Automatically synchronize payment status & COD flag when order is cancelled or refunded
    if (finalOrderStatus === 'refunded' && finalPaymentStatus === 'paid') {
      finalPaymentStatus = 'refunded';
    }
    if (['cancelled', 'refunded'].includes(finalOrderStatus)) {
      existing.cod_settled = false;
      existing.cod_settled_at = null;
    }

    const isCancelling = ['cancelled', 'refunded'].includes(finalOrderStatus);
    const wasPhysicallyDispatched = ['shipped', 'out_for_delivery', 'delivered'].includes(existing.order_status);
    const inventoryReturnedConfirmed =
      b.inventory_returned !== undefined ? Boolean(b.inventory_returned) : Boolean(existing.inventory_returned);
    if (b.inventory_returned !== undefined) {
      existing.inventory_returned = inventoryReturnedConfirmed;
    }

    // Internal control: Never auto-restore inventory on a shipped/delivered refund unless physical return is explicitly confirmed
    const shouldRestoreStock =
      finalOrderStatus === 'cancelled'
        ? true
        : finalOrderStatus === 'refunded'
        ? !wasPhysicallyDispatched || inventoryReturnedConfirmed
        : false;

    if (isCancelling && shouldRestoreStock && existing.stock_deducted === 1) {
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
              reason: finalOrderStatus === 'refunded' ? 'Order refunded (inventory returned)' : `Order ${finalOrderStatus}`,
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
    existing.refunded_amount = nextRefundAmount;
    existing.refund_status = nextRefundStatus;
    existing.refund_reason = nextRefundReason;
    existing.refunded_at = nextRefundedAt;
    existing.internal_notes = internalNotes;
    existing.shipping_carrier = shippingCarrier;
    existing.tracking_code = trackingCode;
    existing.tracking_note = trackingNote;
    existing.updated_at = now;

    recalculateCustomerStats(db, existing.customer_id);

    if (statusChanged || noteChanged || carrierChanged || paymentAction || refundEventNote) {
      const autoParts: string[] = [];
      if (paymentAction === 'approve') autoParts.push('تم اعتماد إيصال الدفع');
      if (paymentAction === 'reject') autoParts.push('تم رفض إيصال الدفع — يرجى إعادة رفع إيصال واضح');
      if (refundEventNote) autoParts.push(refundEventNote);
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
    res.json(redactOrderForPermissions(hydrateOrder(existing, db), session.permissions));
  });

  app.post('/api/admin/orders/:id/whatsapp-log', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, ['orders.internal_notes', 'orders.edit']);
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

    // Studio tracking-link enforcement: allowed once handed over to shipping carrier (shipment number optional)
    if (includedTrackingLink) {
      if (
        existing.order_status !== 'shipped' &&
        existing.order_status !== 'out_for_delivery' &&
        existing.order_status !== 'delivered'
      ) {
        res.status(400).json({
          error: 'Tracking links cannot be sent before the order status is saved as Handed Over to Carrier.',
        });
        return;
      }
    }

    const existingLogs: WhatsAppMessageLog[] = Array.isArray(existing.whatsapp_logs) ? existing.whatsapp_logs : [];
    const isUtilityStage =
      stage === 'voice_request' || stage === 'address_confirmation' || stage === 'payment_rejected';

    if (stage === 'payment_rejected' && existing.payment_status !== 'rejected') {
      res.status(400).json({
        error: 'Payment rejection notification can only be sent when payment status is Rejected.',
      });
      return;
    }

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
        const canSendLinkFollowUp =
          (stage === 'shipped' || stage === 'out_for_delivery') &&
          includedTrackingLink &&
          !priorSameStage.some((l) => l.included_tracking_link);
        const canSendShipmentCodeFollowUp =
          (stage === 'shipped' || stage === 'out_for_delivery') &&
          currentTrackingCode.length >= 2 &&
          !priorSameStage.some((l) => String(l.tracking_code_at_send || '').trim().length >= 2);

        if (!canSendLinkFollowUp && !canSendShipmentCodeFollowUp) {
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
    res.status(201).json(redactOrderForPermissions(hydrateOrder(existing, db), session.permissions));
  });

  app.delete('/api/admin/orders/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'orders.delete');
    if (!session) return;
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
    db.notifications = db.notifications.filter((n) => !notificationMatchesOrder(n, orderNumber, id));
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
    const session = requireAdmin(req, res, db, 'customers.view');
    if (!session) return;
    const canViewPii = hasPermission(session.permissions, 'customers.pii');
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    let list = [...db.customers];
    if (search) {
      list = list.filter((c) => {
        if (c.full_name.toLowerCase().includes(search)) return true;
        if (c.governorate.toLowerCase().includes(search)) return true;
        if (canViewPii) {
          return (
            c.phone.toLowerCase().includes(search) ||
            c.whatsapp.toLowerCase().includes(search) ||
            (c.address || '').toLowerCase().includes(search)
          );
        }
        return false;
      });
    }
    list.sort((a, b) => (b.last_order_at || '').localeCompare(a.last_order_at || '') || b.id - a.id);
    res.json(list.map((c) => redactCustomerForPermissions(c, session.permissions)));
  });

  app.get('/api/admin/customers/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'customers.view');
    if (!session) return;
    const id = Number(req.params.id);
    const customer = db.customers.find((c) => c.id === id);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const orders = hasPermission(session.permissions, 'orders.view')
      ? db.orders
          .filter((o) => o.customer_id === id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((o) => redactOrderForPermissions(hydrateOrder(o, db), session.permissions))
      : [];
    res.json({ ...redactCustomerForPermissions(customer, session.permissions), orders });
  });

  app.put('/api/admin/customers/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'customers.edit');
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
    logActivity(db, session.userId, session.name, 'customer_updated', 'customer', String(customer.id), `Segment: ${customer.segment || 'normal'}`);
    saveDb(db);
    const orders = hasPermission(session.permissions, 'orders.view')
      ? db.orders
          .filter((o) => o.customer_id === id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((o) => redactOrderForPermissions(hydrateOrder(o, db), session.permissions))
      : [];
    res.json({ ...redactCustomerForPermissions(customer, session.permissions), orders });
  });

  // ==========================================
  // ADMIN FINANCE, COD TREASURY & EXPENSES
  // ==========================================

  const sanitizeFinanceReceiptUrl = (raw: unknown): string => {
    const v = String(raw || '').trim().slice(0, 300);
    if (!v) return '';
    if (v.startsWith('/uploads/') || v.startsWith('/api/media/') || v.startsWith('/assets/')) return v;
    return '';
  };

  const ALLOWED_EXPENSE_CATS: ExpenseCategory[] = [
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

  const ALLOWED_FINANCE_PAYMENT_METHODS = [
    'cash',
    'instapay',
    'vodafone_cash',
    'bank_transfer',
    'card',
    'cod',
    'whatsapp',
  ];

  const ALLOWED_INCOME_CATS: FinanceIncomeCategory[] = [
    'custom_order',
    'wholesale',
    'event_sales',
    'refund_received',
    'other_income',
  ];

  app.get('/api/admin/expenses', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, ['finance.expenses.view_all', 'finance.expenses.view_own']);
    if (!session) return;
    db.expenses = db.expenses || [];
    const canViewAll = hasPermission(session.permissions, 'finance.expenses.view_all');
    const visible = canViewAll
      ? db.expenses
      : db.expenses.filter((e) => e.created_by_user_id === session.userId);
    const sorted = [...visible]
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date) || b.id - a.id)
      .map(({ idempotency_key: _k, ...pub }) => pub);
    res.json(sorted);
  });

  app.post('/api/admin/expenses', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'finance.expenses.create');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const title = String(b.title || '').trim().slice(0, 180);
    const rawAmount = Number(b.amount);
    if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Expense title and a valid positive amount are required.' });
      return;
    }
    const amount = roundMoney(rawAmount);
    const category = ALLOWED_EXPENSE_CATS.includes(String(b.category) as ExpenseCategory)
      ? (String(b.category) as ExpenseCategory)
      : 'other';
    const paymentStatus: 'paid' | 'pending' = b.payment_status === 'pending' ? 'pending' : 'paid';
    const paymentMethod: PaymentMethod = ALLOWED_FINANCE_PAYMENT_METHODS.includes(String(b.payment_method || 'cash'))
      ? (String(b.payment_method || 'cash') as PaymentMethod)
      : 'cash';
    const receiptUrl = sanitizeFinanceReceiptUrl(b.receipt_url);
    const relatedOrderId = String(b.related_order_id || '').trim().slice(0, 80);
    const supportingDocRef = String(b.supporting_doc_ref || '').trim().slice(0, 120);
    const transactionRef = String(b.transaction_ref || '').trim().slice(0, 120);
    const now = nowIso();
    const expenseDate = String(b.expense_date || now.slice(0, 10)).trim().slice(0, 10);
    if (!isValidCalendarDate(expenseDate)) {
      res.status(400).json({ error: 'Please provide a valid expense date (YYYY-MM-DD).' });
      return;
    }
    const idempotencyKey =
      String(req.headers['x-idempotency-key'] || b.idempotencyKey || '').trim().slice(0, 128) || null;
    db.expenses = db.expenses || [];
    if (idempotencyKey) {
      const dup = db.expenses.find((e) => e.idempotency_key === idempotencyKey);
      if (dup) {
        const { idempotency_key: _k, ...publicExp } = dup;
        res.json({ ...publicExp, duplicate: true });
        return;
      }
    }
    db.nextIds.expense = db.nextIds.expense || 1;
    const isSandbox = dbEnvMap.get(db) === 'sandbox';
    const created: StoredExpense = {
      id: db.nextIds.expense++,
      title,
      category,
      amount,
      expense_date: expenseDate,
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      receipt_url: receiptUrl,
      related_order_id: relatedOrderId,
      supporting_doc_ref: supportingDocRef,
      transaction_ref: transactionRef,
      notes: String(b.notes || '').trim().slice(0, 1000),
      is_test: isSandbox,
      created_by_user_id: session.userId,
      created_by_name: session.name,
      idempotency_key: idempotencyKey,
      created_at: now,
    };
    db.expenses.unshift(created);
    logActivity(db, session.userId, session.name, 'expense_created', 'expense', String(created.id), `${title} (${amount} EGP)`);
    saveDb(db);
    const { idempotency_key: _k, ...publicCreated } = created;
    res.status(201).json(publicCreated);
  });

  app.put('/api/admin/expenses/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'finance.expenses.edit');
    if (!session) return;
    const id = Number(req.params.id);
    db.expenses = db.expenses || [];
    const existing = db.expenses.find((e) => e.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    if (!hasPermission(session.permissions, 'finance.expenses.view_all') && existing.created_by_user_id !== session.userId) {
      res.status(403).json({ error: 'You can only edit expenses that you created.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const title = b.title !== undefined ? String(b.title).trim().slice(0, 180) : existing.title;
    const rawAmount = b.amount !== undefined ? Number(b.amount) : existing.amount;
    if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Expense title and a valid positive amount are required.' });
      return;
    }
    const amount = roundMoney(rawAmount);
    if (b.expense_date !== undefined && String(b.expense_date).trim()) {
      const nextDate = String(b.expense_date).trim().slice(0, 10);
      if (!isValidCalendarDate(nextDate)) {
        res.status(400).json({ error: 'Please provide a valid expense date (YYYY-MM-DD).' });
        return;
      }
      existing.expense_date = nextDate;
    }
    if (b.category !== undefined && ALLOWED_EXPENSE_CATS.includes(String(b.category) as ExpenseCategory)) {
      existing.category = String(b.category) as ExpenseCategory;
    }
    if (b.payment_status === 'paid' || b.payment_status === 'pending') {
      existing.payment_status = b.payment_status;
    }
    if (b.payment_method !== undefined && ALLOWED_FINANCE_PAYMENT_METHODS.includes(String(b.payment_method))) {
      existing.payment_method = String(b.payment_method) as PaymentMethod;
    }
    if (b.receipt_url !== undefined) {
      existing.receipt_url = sanitizeFinanceReceiptUrl(b.receipt_url);
    }
    if (b.related_order_id !== undefined) {
      existing.related_order_id = String(b.related_order_id).trim().slice(0, 80);
    }
    if (b.supporting_doc_ref !== undefined) {
      existing.supporting_doc_ref = String(b.supporting_doc_ref).trim().slice(0, 120);
    }
    if (b.transaction_ref !== undefined) {
      existing.transaction_ref = String(b.transaction_ref).trim().slice(0, 120);
    }
    existing.title = title;
    existing.amount = amount;
    if (b.notes !== undefined) {
      existing.notes = String(b.notes).trim().slice(0, 1000);
    }
    logActivity(db, session.userId, session.name, 'expense_updated', 'expense', String(existing.id), `${existing.title} (${existing.amount} EGP)`);
    saveDb(db);
    const { idempotency_key: _k, ...publicUpdated } = existing;
    res.json(publicUpdated);
  });

  app.delete('/api/admin/expenses/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'finance.expenses.delete');
    if (!session) return;
    const id = Number(req.params.id);
    db.expenses = db.expenses || [];
    const idx = db.expenses.findIndex((e) => e.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    if (!hasPermission(session.permissions, 'finance.expenses.view_all') && db.expenses[idx].created_by_user_id !== session.userId) {
      res.status(403).json({ error: 'You can only delete expenses that you created.' });
      return;
    }
    const [removed] = db.expenses.splice(idx, 1);
    logActivity(db, session.userId, session.name, 'expense_deleted', 'expense', String(id), removed.title);
    saveDb(db);
    res.json({ success: true });
  });

  // Other Business Income (Money In outside direct e-commerce orders)
  app.get('/api/admin/finance/incomes', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, ['finance.metrics.revenue']);
    if (!session) return;
    db.otherIncomes = db.otherIncomes || [];
    const sorted = [...db.otherIncomes]
      .sort((a, b) => b.income_date.localeCompare(a.income_date) || b.id - a.id)
      .map(({ idempotency_key: _k, ...pub }) => pub);
    res.json(sorted);
  });

  app.post('/api/admin/finance/incomes', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'finance.expenses.create');
    if (!session) return;
    if (!hasPermission(session.permissions, 'finance.metrics.revenue')) {
      res.status(403).json({ error: 'You do not have permission to record business income.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const title = String(b.title || '').trim().slice(0, 180);
    const rawAmount = Number(b.amount);
    if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Income title and a valid positive amount are required.' });
      return;
    }
    const amount = roundMoney(rawAmount);
    const category: FinanceIncomeCategory = ALLOWED_INCOME_CATS.includes(String(b.category) as FinanceIncomeCategory)
      ? (String(b.category) as FinanceIncomeCategory)
      : 'other_income';
    const paymentMethod: PaymentMethod = ALLOWED_FINANCE_PAYMENT_METHODS.includes(String(b.payment_method || 'cash'))
      ? (String(b.payment_method || 'cash') as PaymentMethod)
      : 'cash';
    const status: FinanceIncomeStatus = b.status === 'pending' ? 'pending' : 'confirmed';
    const now = nowIso();
    const incomeDate = String(b.income_date || now.slice(0, 10)).trim().slice(0, 10);
    if (!isValidCalendarDate(incomeDate)) {
      res.status(400).json({ error: 'Please provide a valid date (YYYY-MM-DD).' });
      return;
    }
    const receiptUrl = sanitizeFinanceReceiptUrl(b.receipt_url);
    const relatedOrderId = String(b.related_order_id || '').trim().slice(0, 80);
    const notes = String(b.notes || '').trim().slice(0, 1000);
    const idempotencyKey =
      String(req.headers['x-idempotency-key'] || b.idempotencyKey || '').trim().slice(0, 128) || null;
    db.otherIncomes = db.otherIncomes || [];
    if (idempotencyKey) {
      const dup = db.otherIncomes.find((inc) => inc.idempotency_key === idempotencyKey);
      if (dup) {
        const { idempotency_key: _k, ...pub } = dup;
        res.json({ ...pub, duplicate: true });
        return;
      }
    }
    db.nextIds.income = db.nextIds.income || 1;
    const created: StoredFinanceIncome = {
      id: db.nextIds.income++,
      title,
      category,
      amount,
      income_date: incomeDate,
      payment_method: paymentMethod,
      status,
      related_order_id: relatedOrderId,
      receipt_url: receiptUrl,
      notes,
      created_by_user_id: session.userId,
      created_by_name: session.name,
      idempotency_key: idempotencyKey,
      created_at: now,
    };
    db.otherIncomes.unshift(created);
    logActivity(db, session.userId, session.name, 'income_created', 'income', String(created.id), `${title} (${amount} EGP - ${status})`);
    saveDb(db);
    const { idempotency_key: _k, ...pubCreated } = created;
    res.status(201).json(pubCreated);
  });

  app.put('/api/admin/finance/incomes/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'finance.expenses.edit');
    if (!session) return;
    if (!hasPermission(session.permissions, 'finance.metrics.revenue')) {
      res.status(403).json({ error: 'You do not have permission to edit business income.' });
      return;
    }
    const id = Number(req.params.id);
    db.otherIncomes = db.otherIncomes || [];
    const existing = db.otherIncomes.find((inc) => inc.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Income record not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const title = b.title !== undefined ? String(b.title).trim().slice(0, 180) : existing.title;
    const rawAmount = b.amount !== undefined ? Number(b.amount) : existing.amount;
    if (!title || !Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_MONEY_AMOUNT) {
      res.status(400).json({ error: 'Income title and a valid positive amount are required.' });
      return;
    }
    if (b.income_date !== undefined && String(b.income_date).trim()) {
      const nextDate = String(b.income_date).trim().slice(0, 10);
      if (!isValidCalendarDate(nextDate)) {
        res.status(400).json({ error: 'Please provide a valid date (YYYY-MM-DD).' });
        return;
      }
      existing.income_date = nextDate;
    }
    if (b.category !== undefined && ALLOWED_INCOME_CATS.includes(String(b.category) as FinanceIncomeCategory)) {
      existing.category = String(b.category) as FinanceIncomeCategory;
    }
    if (b.payment_method !== undefined && ALLOWED_FINANCE_PAYMENT_METHODS.includes(String(b.payment_method))) {
      existing.payment_method = String(b.payment_method) as PaymentMethod;
    }
    if (b.status === 'confirmed' || b.status === 'pending') {
      existing.status = b.status;
    }
    if (b.receipt_url !== undefined) {
      existing.receipt_url = sanitizeFinanceReceiptUrl(b.receipt_url);
    }
    if (b.related_order_id !== undefined) {
      existing.related_order_id = String(b.related_order_id).trim().slice(0, 80);
    }
    if (b.notes !== undefined) {
      existing.notes = String(b.notes).trim().slice(0, 1000);
    }
    existing.title = title;
    existing.amount = roundMoney(rawAmount);
    logActivity(db, session.userId, session.name, 'income_updated', 'income', String(existing.id), `${existing.title} (${existing.amount} EGP - ${existing.status})`);
    saveDb(db);
    const { idempotency_key: _k, ...pubUpdated } = existing;
    res.json(pubUpdated);
  });

  app.delete('/api/admin/finance/incomes/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'finance.expenses.delete');
    if (!session) return;
    if (!hasPermission(session.permissions, 'finance.metrics.revenue')) {
      res.status(403).json({ error: 'You do not have permission to delete business income.' });
      return;
    }
    const id = Number(req.params.id);
    db.otherIncomes = db.otherIncomes || [];
    const idx = db.otherIncomes.findIndex((inc) => inc.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Income record not found.' });
      return;
    }
    const [removed] = db.otherIncomes.splice(idx, 1);
    logActivity(db, session.userId, session.name, 'income_deleted', 'income', String(id), removed.title);
    saveDb(db);
    res.json({ success: true });
  });

  app.get('/api/admin/finance/summary', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, [
      'finance.view',
      'finance.metrics.revenue',
      'finance.metrics.profit',
      'finance.metrics.cod',
    ]);
    if (!session) return;
    db.expenses = db.expenses || [];
    db.otherIncomes = db.otherIncomes || [];
    const from = typeof req.query.from === 'string' ? req.query.from.trim() : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to.trim() : undefined;
    const isSandbox = dbEnvMap.get(db) === 'sandbox';
    const summary = computeFinanceSummary({
      orders: db.orders,
      products: db.products,
      expenses: db.expenses,
      otherIncomes: db.otherIncomes,
      from,
      to,
      isSandbox,
      costAssumptionNote: db.sandboxMeta?.costAssumptionNote || null,
    });
    res.json(redactFinanceSummaryForPermissions(summary as unknown as Record<string, unknown>, session.permissions));
  });

  // ==========================================
  // ADMIN INVENTORY
  // ==========================================

  app.get('/api/admin/inventory', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'inventory.view');
    if (!session) return;
    const canViewValuation = hasAnyPermission(session.permissions, ['inventory.valuation', 'products.view_cost']);
    const products = [...db.products]
      .sort((a, b) => a.stock_quantity - b.stock_quantity || a.id - b.id)
      .map((p) => {
        const cat = p.category_id ? db.categories.find((c) => c.id === p.category_id) : undefined;
        const unitCost = typeof p.cost_price === 'number' ? p.cost_price : 0;
        const base: Record<string, unknown> = {
          id: p.id,
          name: p.name,
          sku: p.sku,
          main_image: p.main_image,
          stock_quantity: p.stock_quantity,
          low_stock_threshold: p.low_stock_threshold,
          status: p.status,
          category_name: cat?.name || '',
        };
        if (canViewValuation) {
          base.cost_price = p.cost_price ?? null;
          base.stock_valuation = roundMoney(p.stock_quantity * unitCost);
        }
        return base;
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
    const totalValuation = canViewValuation
      ? roundMoney(db.products.reduce((sum, p) => sum + p.stock_quantity * (typeof p.cost_price === 'number' ? p.cost_price : 0), 0))
      : undefined;
    res.json(redactInventoryForPermissions({ products, logs, ...(canViewValuation ? { totalValuation } : {}) }, session.permissions));
  });

  app.post('/api/admin/inventory/adjust', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'inventory.adjust');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const productId = parseNumericInput(b.productId);
    const rawStock = parseNumericInput(b.newStock);
    const reason = String(b.reason || 'Manual Adjustment').trim() || 'Manual Adjustment';
    const hasThreshold = b.lowStockThreshold !== undefined && b.lowStockThreshold !== '';
    const rawThreshold = hasThreshold ? parseNumericInput(b.lowStockThreshold) : null;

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
    const session = requireAdmin(req, res, db, 'homepage.view');
    if (!session) return;
    res.json([...db.homepageSections].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id));
  });

  app.put('/api/admin/homepage', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'homepage.edit');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const expectedUpdatedAt = typeof b.expected_updated_at === 'string' ? b.expected_updated_at.trim() : '';
    const forceOverwrite = b.force_overwrite === true;
    const latestHomepageUpdatedAt = db.homepageSections.reduce(
      (max, s) => (s.updated_at && s.updated_at > max ? s.updated_at : max),
      ''
    );
    if (expectedUpdatedAt && !forceOverwrite && latestHomepageUpdatedAt && latestHomepageUpdatedAt !== expectedUpdatedAt) {
      res.status(409).json({
        error: 'Homepage sections were updated from another device. Reload the latest version before saving.',
        code: 'CONFLICT',
        current: [...db.homepageSections].sort((a, b2) => a.sort_order - b2.sort_order || a.id - b2.id),
      });
      return;
    }
    const sections = Array.isArray(b.sections) ? (b.sections as Array<Record<string, unknown>>) : [];
    for (const sec of sections) {
      const content = (sec.content && typeof sec.content === 'object' ? sec.content : {}) as Record<string, unknown>;
      if (typeof content.imageUrl === 'string') {
        const cleanImg = content.imageUrl.replace(INVISIBLE_URL_CHARS_RE, '').trim();
        if (cleanImg && !isSafeImageUrl(cleanImg)) {
          res.status(400).json({ error: 'Invalid homepage section image URL.' });
          return;
        }
        content.imageUrl = cleanImg;
      }
      for (const linkField of ['primaryCtaLink', 'secondaryCtaLink', 'ctaLink'] as const) {
        const val = content[linkField];
        if (typeof val === 'string' && val.trim()) {
          const normalized = normalizeCtaLink(val);
          if (!normalized.valid) {
            res.status(400).json({ error: `Invalid URL in ${linkField}. Use a relative /path, "whatsapp", or https:// URL.` });
            return;
          }
          content[linkField] = normalized.url;
        }
      }
    }
    const now = nextRevisionTimestamp(latestHomepageUpdatedAt);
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
    logActivity(db, session.userId, session.name, 'homepage_updated', 'homepage', 'layout', 'Updated homepage sections');
    saveDb(db);
    res.json([...db.homepageSections].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id));
  });

  app.get('/api/admin/cms', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'cms.view');
    if (!session) return;
    res.json([...db.cmsPages].sort((a, b) => a.slug.localeCompare(b.slug)));
  });

  app.put('/api/admin/cms/:slug', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'cms.edit');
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
    const title_en = b.title_en !== undefined ? String(b.title_en || '').trim() : undefined;
    const subtitle_en = b.subtitle_en !== undefined ? String(b.subtitle_en || '').trim() : undefined;
    const body_markdown_en = b.body_markdown_en !== undefined ? String(b.body_markdown_en || '') : undefined;
    const hero_image_url = String(b.hero_image_url || '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
    if (hero_image_url && !isSafeImageUrl(hero_image_url)) {
      res.status(400).json({ error: 'Invalid hero image URL.' });
      return;
    }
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
    logActivity(db, session.userId, session.name, 'cms_updated', 'cms_page', slug, title);
    saveDb(db);
    res.json(page);
  });

  app.delete('/api/admin/cms/:slug', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'cms.delete');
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
    const session = requireAdmin(req, res, db, 'coupons.view');
    if (!session) return;
    res.json([...db.coupons].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id));
  });

  app.post('/api/admin/coupons', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'coupons.create');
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
    const session = requireAdmin(req, res, db, 'coupons.edit');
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
    const session = requireAdmin(req, res, db, 'coupons.delete');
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
  // ADMIN PRODUCT REVIEWS MANAGEMENT
  // ==========================================

  app.get('/api/admin/reviews', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'reviews.view');
    if (!session) return;

    const statusFilter = String(req.query.status || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const allReviews = (db.reviews || [])
      .map((r) => hydrateReview(db, r))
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

    res.setHeader('Cache-Control', 'no-store');
    res.json({ reviews: filtered, counts });
  });

  app.patch('/api/admin/reviews/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'reviews.moderate');
    if (!session) return;

    const id = Number(req.params.id);
    db.reviews = db.reviews || [];
    const existing = db.reviews.find((r) => r.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }

    const b = (req.body || {}) as Record<string, unknown>;
    const nextStatus = String(b.status || '').trim().toLowerCase() as ReviewStatus;
    if (!['pending', 'approved', 'rejected'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid review status.' });
      return;
    }

    existing.status = nextStatus;
    existing.updated_at = nowIso();
    logActivity(
      db,
      session.userId,
      session.name,
      `review_${nextStatus}`,
      'review',
      String(id),
      `${existing.customer_name} (${existing.rating}/5) -> ${nextStatus}`
    );
    saveDb(db);

    const counts = {
      all: db.reviews.length,
      pending: db.reviews.filter((r) => r.status === 'pending').length,
      approved: db.reviews.filter((r) => r.status === 'approved').length,
      rejected: db.reviews.filter((r) => r.status === 'rejected').length,
    };

    res.json({ review: hydrateReview(db, existing), counts });
  });

  app.delete('/api/admin/reviews/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'reviews.delete');
    if (!session) return;

    const id = Number(req.params.id);
    db.reviews = db.reviews || [];
    const existing = db.reviews.find((r) => r.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }

    const reviewProduct = db.products.find((p) => p.id === existing.product_id);
    db.reviews = db.reviews.filter((r) => r.id !== id);
    db.notifications = db.notifications.filter(
      (n) => !notificationMatchesReview(n, id, existing.customer_name, reviewProduct?.name || existing.product_name)
    );
    logActivity(
      db,
      session.userId,
      session.name,
      'review_deleted',
      'review',
      String(id),
      `${existing.customer_name} (${existing.rating}/5)`
    );
    saveDb(db);

    const counts = {
      all: db.reviews.length,
      pending: db.reviews.filter((r) => r.status === 'pending').length,
      approved: db.reviews.filter((r) => r.status === 'approved').length,
      rejected: db.reviews.filter((r) => r.status === 'rejected').length,
    };

    res.json({ success: true, counts });
  });

  // ==========================================
  // ADMIN SETTINGS & NEWSLETTER
  // ==========================================

  app.get('/api/admin/settings', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, ['settings.view', 'settings.edit', 'settings.payment_config']);
    if (!session) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(getMergedSettings(db));
  });

  app.put('/api/admin/settings', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, ['settings.edit', 'settings.payment_config']);
    if (!session) return;
    const current = getMergedSettings(db);
    const rawBody = (req.body || {}) as Partial<StoreSettings> & { expected_updated_at?: string; force_overwrite?: boolean };
    const expectedUpdatedAt = typeof rawBody.expected_updated_at === 'string' ? rawBody.expected_updated_at.trim() : '';
    const forceOverwrite = rawBody.force_overwrite === true;
    if (expectedUpdatedAt && !forceOverwrite && current.updated_at && current.updated_at !== expectedUpdatedAt) {
      res.status(409).json({
        error: 'Store settings were updated from another device. Reload the latest version before saving.',
        code: 'CONFLICT',
        current,
      });
      return;
    }
    const incoming = rawBody as Partial<StoreSettings>;
    const canEditGeneral = hasPermission(session.permissions, 'settings.edit');
    const canEditPaymentConfig = hasPermission(session.permissions, 'settings.payment_config');

    // Enforce settings.payment_config if payment destination fields are being modified
    if (incoming.payment && !canEditPaymentConfig) {
      const paymentChanged = JSON.stringify({ ...current.payment, ...incoming.payment }) !== JSON.stringify(current.payment);
      if (paymentChanged) {
        res.status(403).json({ error: 'Permission settings.payment_config is required to modify payment accounts and checkout payment settings.' });
        return;
      }
    }

    // Enforce settings.edit if non-payment store settings are being modified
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
        res.status(403).json({ error: 'Permission settings.edit is required to modify general, shipping, appearance, or SEO settings.' });
        return;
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
    if ((rawPayment.instapayEnabled || incomingChangedInstapayLink) && rawPayment.instapayLink && !isSafeHttpUrl(rawPayment.instapayLink)) {
      res.status(400).json({ error: 'InstaPay payment link must start with https:// or http://' });
      return;
    }
    if ((rawPayment.instapayEnabled || incomingChangedInstapayQr) && rawPayment.instapayQrUrl && !isSafeImageUrl(rawPayment.instapayQrUrl)) {
      res.status(400).json({ error: 'Invalid InstaPay QR image path or URL.' });
      return;
    }
    const mergedGeneral = canEditGeneral
      ? { ...current.general, ...(incoming.general || {}) }
      : { ...current.general };
    if (canEditGeneral) {
      const ig = normalizeSocialUrl(mergedGeneral.instagram, 'instagram');
      if (ig.error) {
        res.status(400).json({ error: ig.error });
        return;
      }
      const fb = normalizeSocialUrl(mergedGeneral.facebook, 'facebook');
      if (fb.error) {
        res.status(400).json({ error: fb.error });
        return;
      }
      const tt = normalizeSocialUrl(mergedGeneral.tiktok, 'tiktok');
      if (tt.error) {
        res.status(400).json({ error: tt.error });
        return;
      }
      mergedGeneral.instagram = ig.url;
      mergedGeneral.facebook = fb.url;
      mergedGeneral.tiktok = tt.url;
    }
    if (typeof mergedGeneral.logoUrl === 'string') {
      mergedGeneral.logoUrl = mergedGeneral.logoUrl.replace(INVISIBLE_URL_CHARS_RE, '').trim();
    }
    if (mergedGeneral.logoUrl && !isSafeImageUrl(mergedGeneral.logoUrl)) {
      res.status(400).json({ error: 'Invalid store logo image URL.' });
      return;
    }
    const mergedSeo = canEditGeneral
      ? { ...current.seo, ...(incoming.seo || {}) }
      : { ...current.seo };
    if (typeof mergedSeo.ogImage === 'string') {
      mergedSeo.ogImage = mergedSeo.ogImage.replace(INVISIBLE_URL_CHARS_RE, '').trim();
    }
    if (mergedSeo.ogImage && !isSafeImageUrl(mergedSeo.ogImage)) {
      res.status(400).json({ error: 'Invalid SEO social image URL.' });
      return;
    }
    const mergedAppearance = canEditGeneral
      ? { ...current.appearance, ...(incoming.appearance || {}) }
      : { ...current.appearance };
    if (mergedAppearance.accentColor && !SAFE_HEX_COLOR_RE.test(mergedAppearance.accentColor.trim())) {
      res.status(400).json({ error: 'Accent color must be a valid 6-digit hex color (e.g. #EC4858).' });
      return;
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
    db.settings = merged;
    db.settingsUpdatedAt = nextRevisionTimestamp(current.updated_at);
    logActivity(db, session.userId, session.name, 'settings_updated', 'settings', 'store_settings', 'Updated store settings');
    saveDb(db);
    res.json({ ...merged, updated_at: db.settingsUpdatedAt });
  });

  app.get('/api/admin/newsletter', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'newsletter.view');
    if (!session) return;
    res.json(db.newsletter);
  });

  app.delete('/api/admin/newsletter/:id', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'newsletter.delete');
    if (!session) return;
    const id = Number(req.params.id);
    db.newsletter = db.newsletter.filter((n) => n.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN USERS, CUSTOM ROLES, PERMISSIONS & AUDIT LOGS
  // ==========================================

  app.get('/api/admin/permissions/catalog', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, ['users.view', 'users.manage', 'roles.manage']);
    if (!session) return;
    res.json({
      categories: PERMISSION_CATEGORIES,
      permissions: PERMISSION_CATALOG,
      presets: Object.values(BUILTIN_ROLE_PRESETS),
      sensitiveKeys: Array.from(SENSITIVE_PERMISSION_KEYS),
      criticalKeys: Array.from(CRITICAL_PERMISSION_KEYS),
    });
  });

  app.get('/api/admin/roles', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, ['users.view', 'users.manage', 'roles.manage']);
    if (!session) return;
    const customRoles = Array.isArray(db.customRoles) ? db.customRoles : [];
    const roleCounts = new Map<string, number>();
    for (const u of db.users) {
      const key = u.custom_role_id ? `custom:${u.custom_role_id}` : `preset:${u.role}`;
      roleCounts.set(key, (roleCounts.get(key) || 0) + 1);
    }
    res.json({
      presets: Object.values(BUILTIN_ROLE_PRESETS).map((p) => ({
        ...p,
        users_count: roleCounts.get(`preset:${p.id}`) || 0,
      })),
      customRoles: customRoles.map((r) => ({
        ...r,
        users_count: roleCounts.get(`custom:${r.id}`) || 0,
      })),
    });
  });

  app.post('/api/admin/roles', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, 'roles.manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const name = String(b.name || '').trim().slice(0, 80);
    const nameAr = String(b.name_ar || name).trim().slice(0, 80);
    const description = String(b.description || '').trim().slice(0, 260);
    const descriptionAr = String(b.description_ar || description).trim().slice(0, 260);
    const permissions = sanitizePermissionList(b.permissions);
    if (!name) {
      res.status(400).json({ error: 'Role name is required.' });
      return;
    }
    if (session.role !== 'super_admin') {
      const escalating = permissions.filter((p) => !session.permissions.includes(p));
      if (escalating.length > 0) {
        res.status(403).json({ error: 'You cannot assign permissions that you do not hold yourself.' });
        return;
      }
    }
    db.customRoles = db.customRoles || [];
    if (db.customRoles.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
      res.status(400).json({ error: `A custom role named "${name}" already exists.` });
      return;
    }
    const now = nowIso();
    const roleDef: CustomRoleDefinition = {
      id: `role_${crypto.randomBytes(6).toString('hex')}`,
      name,
      name_ar: nameAr,
      description,
      description_ar: descriptionAr,
      permissions,
      is_system: false,
      created_at: now,
      updated_at: now,
    };
    db.customRoles.push(roleDef);
    const sensitiveGranted = permissions.filter((p) => SENSITIVE_PERMISSION_KEYS.has(p));
    logSecurityAudit(
      db,
      session.userId,
      session.name,
      'role_created',
      'custom_role',
      roleDef.id,
      `Created custom role "${name}" with ${permissions.length} permissions`,
      sensitiveGranted.length > 0 ? 'warning' : 'info',
      { added_permissions: permissions, sensitive_granted: sensitiveGranted, role_after: roleDef.id }
    );
    logActivity(db, session.userId, session.name, 'role_created', 'custom_role', roleDef.id, name);
    saveDb(db, 'production');
    res.status(201).json(roleDef);
  });

  app.put('/api/admin/roles/:id', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, 'roles.manage');
    if (!session) return;
    const roleId = String(req.params.id || '').trim();
    db.customRoles = db.customRoles || [];
    const existing = db.customRoles.find((r) => r.id === roleId);
    if (!existing) {
      res.status(404).json({ error: 'Custom role not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const name = b.name !== undefined ? String(b.name).trim().slice(0, 80) : existing.name;
    if (!name) {
      res.status(400).json({ error: 'Role name is required.' });
      return;
    }
    if (db.customRoles.some((r) => r.id !== roleId && r.name.toLowerCase() === name.toLowerCase())) {
      res.status(400).json({ error: `Another custom role is already named "${name}".` });
      return;
    }
    const nextPermissions = b.permissions !== undefined ? sanitizePermissionList(b.permissions) : existing.permissions;
    if (session.role !== 'super_admin') {
      const escalating = nextPermissions.filter((p) => !session.permissions.includes(p));
      if (escalating.length > 0) {
        res.status(403).json({ error: 'You cannot assign permissions that you do not hold yourself.' });
        return;
      }
    }
    const diff = diffPermissions(existing.permissions, nextPermissions);
    existing.name = name;
    if (b.name_ar !== undefined) existing.name_ar = String(b.name_ar).trim().slice(0, 80) || name;
    if (b.description !== undefined) existing.description = String(b.description).trim().slice(0, 260);
    if (b.description_ar !== undefined) existing.description_ar = String(b.description_ar).trim().slice(0, 260);
    existing.permissions = nextPermissions;
    existing.updated_at = nowIso();

    // Immediately revoke sessions of any staff member assigned to this role when permissions change
    if (diff.added.length > 0 || diff.removed.length > 0) {
      const affectedIds = new Set(db.users.filter((u) => u.custom_role_id === roleId).map((u) => u.id));
      const callerToken = String(req.headers.authorization || '').startsWith('Bearer ')
        ? String(req.headers.authorization || '').slice(7).trim()
        : '';
      for (const [tok, sess] of Object.entries(db.sessions)) {
        if (affectedIds.has(sess.userId) && tok !== callerToken) {
          delete db.sessions[tok];
        }
      }
    }

    logSecurityAudit(
      db,
      session.userId,
      session.name,
      'role_updated',
      'custom_role',
      roleId,
      `Updated custom role "${existing.name}" (+${diff.added.length} / -${diff.removed.length} perms)`,
      diff.sensitiveAdded.length > 0 ? 'critical' : 'info',
      { added_permissions: diff.added, removed_permissions: diff.removed, sensitive_granted: diff.sensitiveAdded }
    );
    logActivity(db, session.userId, session.name, 'role_updated', 'custom_role', roleId, existing.name);
    saveDb(db, 'production');
    res.json(existing);
  });

  app.delete('/api/admin/roles/:id', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, 'roles.manage');
    if (!session) return;
    const roleId = String(req.params.id || '').trim();
    db.customRoles = db.customRoles || [];
    const existing = db.customRoles.find((r) => r.id === roleId);
    if (!existing) {
      res.status(404).json({ error: 'Custom role not found.' });
      return;
    }
    const assignedCount = db.users.filter((u) => u.custom_role_id === roleId).length;
    if (assignedCount > 0) {
      res.status(400).json({ error: `Cannot delete role "${existing.name}" while ${assignedCount} team member(s) are assigned to it.` });
      return;
    }
    db.customRoles = db.customRoles.filter((r) => r.id !== roleId);
    logSecurityAudit(db, session.userId, session.name, 'role_deleted', 'custom_role', roleId, `Deleted custom role "${existing.name}"`, 'warning');
    logActivity(db, session.userId, session.name, 'role_deleted', 'custom_role', roleId, existing.name);
    saveDb(db, 'production');
    res.json({ success: true });
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, 'audit_logs.view');
    if (!session) return;
    const actionFilter = String(req.query.action || '').trim().toLowerCase();
    const severityFilter = String(req.query.severity || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const limit = Math.min(500, Math.max(10, Number(req.query.limit) || 150));

    let logs = [...(db.securityAuditLogs || [])];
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
    res.json({
      logs: logs.slice(0, limit),
      total: logs.length,
    });
  });

  app.get('/api/admin/users', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, ['users.view', 'users.manage']);
    if (!session) return;
    res.json(
      db.users
        .map(({ password_hash: _ph, ...u }) => {
          const customRoleId = u.custom_role_id || null;
          const overrides = sanitizePermissionOverrides(u.permission_overrides);
          return {
            ...u,
            custom_role_id: customRoleId,
            permission_overrides: overrides,
            effective_permissions: getEffectiveSessionPermissions(db, u),
          };
        })
        .sort((a, b) => a.id - b.id)
    );
  });

  app.post('/api/admin/users', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, 'users.manage');
    if (!session) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const email = String(b.email || '').trim().toLowerCase();
    const name = String(b.name || '').trim();
    const password = String(b.password || '');
    const role = String(b.role || 'order_manager') as AdminRole;
    const customRoleId = b.custom_role_id ? String(b.custom_role_id).trim() : null;
    const permissionOverrides = sanitizePermissionOverrides(b.permission_overrides);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || password.length < MIN_ADMIN_PASSWORD_LEN) {
      res.status(400).json({ error: 'Name, valid email, and password (8+ chars) are required.' });
      return;
    }
    if (password.length > MAX_ADMIN_PASSWORD_LEN) {
      res.status(400).json({ error: 'Password cannot exceed 128 characters.' });
      return;
    }
    if (!isValidAdminRole(role)) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }
    if (customRoleId && !(db.customRoles || []).some((r) => r.id === customRoleId)) {
      res.status(400).json({ error: 'Selected custom role does not exist.' });
      return;
    }
    if (role === 'super_admin' && session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only a Super Admin can create another Super Admin account.' });
      return;
    }
    const candidatePerms = resolveEffectivePermissions(role, customRoleId, permissionOverrides, db.customRoles || []);
    if (session.role !== 'super_admin') {
      const escalating = candidatePerms.filter((p) => !session.permissions.includes(p));
      if (escalating.length > 0) {
        res.status(403).json({ error: 'You cannot grant permissions that you do not possess yourself.' });
        return;
      }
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
      custom_role_id: customRoleId,
      permission_overrides: permissionOverrides,
      is_active: 1,
      created_at: nowIso(),
      last_login_at: null,
    };
    db.users.push(created);
    const sensitiveGranted = candidatePerms.filter((p) => SENSITIVE_PERMISSION_KEYS.has(p));
    logSecurityAudit(
      db,
      session.userId,
      session.name,
      sensitiveGranted.length > 0 ? 'sensitive_access_granted' : 'staff_created',
      'user',
      `${name} <${email}>`,
      `Created staff account (${customRoleId || role}) with ${candidatePerms.length} effective permissions`,
      sensitiveGranted.length > 0 ? 'critical' : 'info',
      {
        target_user_id: created.id,
        target_email: email,
        role_after: customRoleId || role,
        added_permissions: candidatePerms,
        sensitive_granted: sensitiveGranted,
      }
    );
    logActivity(db, session.userId, session.name, 'staff_created', 'user', String(created.id), `${email} (${customRoleId || role})`);
    saveDb(db, 'production');
    const { password_hash: _ph, ...safeUser } = created;
    res.status(201).json({
      ...safeUser,
      effective_permissions: candidatePerms,
    });
  });

  app.put('/api/admin/users/:id', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, 'users.manage');
    if (!session) return;
    const id = Number(req.params.id);
    const existing = db.users.find((u) => u.id === id);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const role = String(b.role ?? existing.role) as AdminRole;
    if (!isValidAdminRole(role)) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }
    const customRoleId =
      b.custom_role_id !== undefined
        ? b.custom_role_id
          ? String(b.custom_role_id).trim()
          : null
        : existing.custom_role_id || null;
    if (customRoleId && !(db.customRoles || []).some((r) => r.id === customRoleId)) {
      res.status(400).json({ error: 'Selected custom role does not exist.' });
      return;
    }
    const permissionOverrides =
      b.permission_overrides !== undefined
        ? sanitizePermissionOverrides(b.permission_overrides)
        : sanitizePermissionOverrides(existing.permission_overrides);

    if ((existing.role === 'super_admin' || role === 'super_admin') && session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only a Super Admin can modify or assign Super Admin accounts.' });
      return;
    }
    const beforePerms = getEffectiveSessionPermissions(db, existing);
    const afterPerms = resolveEffectivePermissions(role, customRoleId, permissionOverrides, db.customRoles || []);
    if (session.role !== 'super_admin') {
      const escalating = afterPerms.filter((p) => !session.permissions.includes(p));
      if (escalating.length > 0) {
        res.status(403).json({ error: 'You cannot grant permissions that you do not possess yourself.' });
        return;
      }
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
      if (newPassword.length < MIN_ADMIN_PASSWORD_LEN) {
        res.status(400).json({ error: 'Password must be at least 8 characters.' });
        return;
      }
      if (newPassword.length > MAX_ADMIN_PASSWORD_LEN) {
        res.status(400).json({ error: 'Password cannot exceed 128 characters.' });
        return;
      }
      existing.password_hash = hashPassword(newPassword);
    }

    const beforeRoleLabel = existing.custom_role_id || existing.role;
    const afterRoleLabel = customRoleId || role;
    const permDiff = diffPermissions(beforePerms, afterPerms);
    const accessChanged =
      existing.role !== role ||
      (existing.custom_role_id || null) !== customRoleId ||
      permDiff.added.length > 0 ||
      permDiff.removed.length > 0;

    existing.name = name;
    existing.role = role;
    existing.custom_role_id = customRoleId;
    existing.permission_overrides = permissionOverrides;
    existing.is_active = isActive;

    const callerToken = String(req.headers.authorization || '').startsWith('Bearer ')
      ? String(req.headers.authorization || '').slice(7).trim()
      : '';
    for (const [tok, sess] of Object.entries(db.sessions)) {
      if (sess.userId === id) {
        // Immediately revoke active sessions whenever account is disabled, password changed, or role/permissions changed
        if (isActive === 0 || (tok !== callerToken && (Boolean(newPassword) || accessChanged))) {
          delete db.sessions[tok];
        } else {
          sess.name = name;
          sess.role = role;
          sess.customRoleId = customRoleId;
          sess.permissionOverrides = permissionOverrides;
          sess.permissions = afterPerms;
        }
      }
    }

    if (accessChanged) {
      const actionType = permDiff.sensitiveAdded.length > 0 ? 'sensitive_access_granted' : 'permission_changed';
      logSecurityAudit(
        db,
        session.userId,
        session.name,
        actionType,
        'user',
        `${name} <${existing.email}>`,
        `Updated access (${beforeRoleLabel} -> ${afterRoleLabel}): +${permDiff.added.length} / -${permDiff.removed.length} permissions`,
        permDiff.sensitiveAdded.length > 0 ? 'critical' : 'warning',
        {
          target_user_id: id,
          target_email: existing.email,
          role_before: beforeRoleLabel,
          role_after: afterRoleLabel,
          added_permissions: permDiff.added,
          removed_permissions: permDiff.removed,
          sensitive_granted: permDiff.sensitiveAdded,
        }
      );
    } else {
      logSecurityAudit(
        db,
        session.userId,
        session.name,
        'staff_updated',
        'user',
        `${name} <${existing.email}>`,
        `Updated profile/status (active=${isActive === 1})`,
        isActive === 0 ? 'warning' : 'info'
      );
    }
    logActivity(db, session.userId, session.name, 'staff_updated', 'user', String(id), `${name} (${afterRoleLabel})`);
    saveDb(db, 'production');
    const { password_hash: _ph, ...safeUser } = existing;
    res.json({
      ...safeUser,
      effective_permissions: afterPerms,
    });
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const db = loadDb('production');
    const session = requireAdmin(req, res, db, 'users.manage');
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
    if (existing.role === 'super_admin' && session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only a Super Admin can delete a Super Admin account.' });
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
    logSecurityAudit(
      db,
      session.userId,
      session.name,
      'staff_deleted',
      'user',
      `${existing.name} <${existing.email}>`,
      `Deleted staff account (${existing.custom_role_id || existing.role})`,
      'warning'
    );
    logActivity(db, session.userId, session.name, 'staff_deleted', 'user', String(id), existing.email);
    saveDb(db, 'production');
    res.json({ success: true });
  });

  // ==========================================
  // ADMIN REPORTS
  // ==========================================

  app.get('/api/admin/reports', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'reports.view');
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
      const fin = computeOrderFinancials(o);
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
      if (fin.isActive) {
        sd.gross_subtotal = roundMoney(sd.gross_subtotal + o.subtotal);
        sd.total_discounts = roundMoney(sd.total_discounts + o.discount_amount);
        sd.total_shipping = roundMoney(sd.total_shipping + o.shipping_cost);
        sd.net_revenue = roundMoney(sd.net_revenue + fin.netOrderSales);
      }
      salesDayMap.set(date, sd);

      const st = statusMap.get(o.order_status) || { order_status: o.order_status, count: 0, amount: 0 };
      st.count += 1;
      st.amount = roundMoney(st.amount + (fin.isActive ? fin.netOrderSales : o.total_amount));
      statusMap.set(o.order_status, st);

      const pKey = `${o.payment_method}::${o.payment_status}`;
      const pm = paymentMap.get(pKey) || {
        payment_method: o.payment_method,
        payment_status: o.payment_status,
        count: 0,
        amount: 0,
      };
      pm.count += 1;
      pm.amount = roundMoney(pm.amount + (fin.isActive ? fin.netOrderSales : o.total_amount));
      paymentMap.set(pKey, pm);

      if (fin.isActive) {
        for (const item of o.items || []) {
          const key = `${item.product_sku}::${item.product_name}`;
          const tp = topProductsMap.get(key) || {
            product_name: item.product_name,
            product_sku: item.product_sku,
            units_sold: 0,
            revenue: 0,
          };
          tp.units_sold += item.quantity;
          tp.revenue = roundMoney(tp.revenue + item.line_total);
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
              const fin = computeOrderFinancials(o);
              const key = normalizePhoneDigits(o.phone) || o.phone;
              const entry = acc.get(key) || {
                full_name: o.customer_name,
                phone: o.phone,
                governorate: o.governorate,
                orders_count: 0,
                total_spent: 0,
                last_order_at: o.created_at,
              };
              if (fin.isActive) {
                entry.orders_count += 1;
                entry.total_spent = roundMoney(entry.total_spent + fin.netOrderSales);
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

    res.json(
      redactReportsForPermissions(
        {
          salesByDay,
          ordersSummary,
          paymentMethods,
          topProducts,
          customersReport,
          inventoryReport,
        },
        session.permissions
      )
    );
  });

  // ==========================================
  // ADMIN EXECUTIVE BUSINESS INTELLIGENCE
  // ==========================================

  app.get('/api/admin/intelligence', (req, res) => {
    const db = loadDb();
    const session = requireAdmin(req, res, db, 'reports.financial_metrics');
    if (!session) return;
    const from = typeof req.query.from === 'string' && req.query.from.trim() ? req.query.from.trim() : undefined;
    const to = typeof req.query.to === 'string' && req.query.to.trim() ? req.query.to.trim() : undefined;
    const environment: DbEnv = dbEnvMap.get(db) || 'production';

    const report = computeBusinessIntelligence({
      environment,
      orders: db.orders,
      products: db.products,
      categories: db.categories,
      customers: db.customers,
      expenses: db.expenses || [],
      otherIncomes: db.otherIncomes || [],
      from,
      to,
      costAssumptionNote: db.sandboxMeta?.costAssumptionNote || null,
    });
    res.json(
      redactBusinessIntelligenceForPermissions(
        report as unknown as Record<string, unknown>,
        session.permissions
      )
    );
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
    console.log(`2b SAYS server running on http://0.0.0.0:${port}`);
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
  console.error('Failed to start 2b SAYS server:', err);
  process.exit(1);
});
