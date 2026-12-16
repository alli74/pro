import { hasPermission } from './rbac';
import type {
  AdminNotificationsResponse,
  NotificationCategory,
  NotificationItem,
  PermissionKey,
} from '../types';

export function getNotificationCategory(type: string, link = ''): NotificationCategory {
  const t = String(type || '').toLowerCase();
  const l = String(link || '').toLowerCase();
  if (t.includes('review') || l.startsWith('/admin/reviews')) return 'reviews';
  if (t.includes('stock') || t.includes('inventory') || l.startsWith('/admin/inventory')) return 'inventory';
  if (
    t.includes('order') ||
    t.includes('payment') ||
    t.includes('refund') ||
    l.startsWith('/admin/orders')
  ) {
    return 'orders';
  }
  return 'other';
}

export function canViewNotification(
  n: Pick<NotificationItem, 'type' | 'link'>,
  permissions: readonly PermissionKey[]
): boolean {
  if (!hasPermission(permissions, 'overview.notifications')) return false;
  const cat = getNotificationCategory(n.type, n.link);
  if (cat === 'reviews') return hasPermission(permissions, 'reviews.view');
  if (cat === 'inventory') {
    return hasPermission(permissions, 'inventory.view') || hasPermission(permissions, 'products.view');
  }
  if (cat === 'orders') return hasPermission(permissions, 'orders.view');
  return true;
}

function getLinkQueryParam(link: string, paramName: string): string | null {
  const raw = String(link || '').trim();
  const qIdx = raw.indexOf('?');
  if (qIdx === -1) return null;
  try {
    const params = new URLSearchParams(raw.slice(qIdx + 1));
    const val = params.get(paramName);
    return val ? val.trim() : null;
  } catch {
    return null;
  }
}

export function extractOrderNumberFromNotification(
  n: Pick<NotificationItem, 'type' | 'title' | 'message' | 'link'>
): string | null {
  const fromQuery = getLinkQueryParam(n.link, 'order');
  if (fromQuery) return fromQuery.toUpperCase();

  const combined = `${n.title || ''} ${n.message || ''} ${n.link || ''}`;

  // Standard store order prefixes (2BS-, 2B-, 13P-, BMP-, ORD-)
  const prefixMatch = combined.match(/\b((?:2BS|2B|13P|BMP|ORD)-[A-Z0-9-]{4,})\b/i);
  if (prefixMatch?.[1]) return prefixMatch[1].toUpperCase();

  // Explicit title patterns ("New Order XYZ", "Payment Proof Resubmitted (XYZ)")
  const titleNewOrder = String(n.title || '').match(/(?:New Order|طلب جديد)\s+#?([A-Z0-9][A-Z0-9-]{3,})/i);
  if (titleNewOrder?.[1]) return titleNewOrder[1].toUpperCase();

  const titleParen = String(n.title || '').match(/\(([A-Z0-9]+-[A-Z0-9-]+)\)/i);
  if (titleParen?.[1]) return titleParen[1].toUpperCase();

  return null;
}

export function extractOrderIdFromNotification(
  n: Pick<NotificationItem, 'link'>
): number | null {
  const link = String(n.link || '').trim();
  const pathMatch = link.match(/^\/admin\/orders\/(\d+)(?:$|[/?#])/i);
  if (pathMatch?.[1]) {
    const num = Number(pathMatch[1]);
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  const qId = getLinkQueryParam(link, 'orderId');
  if (qId && /^\d+$/.test(qId)) return Number(qId);
  return null;
}

export function extractProductSkuFromNotification(
  n: Pick<NotificationItem, 'type' | 'title' | 'message' | 'link'>
): string | null {
  if (getNotificationCategory(n.type, n.link) !== 'inventory') return null;
  const fromQuery = getLinkQueryParam(n.link, 'sku') || getLinkQueryParam(n.link, 'search');
  if (fromQuery) return fromQuery.toUpperCase();
  const parenMatch = String(n.message || '').match(/\(([^()]{2,64})\)\s+(?:has|تبقى|متبقي)/i);
  if (parenMatch?.[1]) return parenMatch[1].trim().toUpperCase();
  const anyParen = String(n.message || '').match(/\(([A-Z0-9][A-Z0-9-_]{2,40})\)/i);
  if (anyParen?.[1]) return anyParen[1].trim().toUpperCase();
  return null;
}

export function extractReviewIdFromNotification(
  n: Pick<NotificationItem, 'link'>
): number | null {
  const fromQuery = getLinkQueryParam(n.link, 'review');
  if (fromQuery && /^\d+$/.test(fromQuery)) return Number(fromQuery);
  return null;
}

export function extractLegacyReviewSignature(
  n: Pick<NotificationItem, 'type' | 'title' | 'message'>
): { customerName: string; productName: string } | null {
  if (String(n.type || '').toLowerCase() !== 'new_review') return null;
  const title = String(n.title || '');
  const message = String(n.message || '');
  const titleParts = title.split('—');
  const productName = titleParts.length >= 2 ? titleParts.slice(1).join('—').trim() : '';
  const arCustomerMatch = message.match(/^(.+?)\s+أضاف تقييم\s+\d+\/5/);
  const enCustomerMatch = message.match(/^(.+?)\s+submitted a\s+\d+\/5/i);
  const customerName = (arCustomerMatch?.[1] || enCustomerMatch?.[1] || '').trim();
  if (!customerName || !productName) return null;
  return { customerName, productName };
}

export function makeReviewSignature(customerName: string, productName: string): string {
  return `${customerName.trim().toLowerCase()}|${productName.trim().toLowerCase()}`;
}

export function notificationMatchesOrder(
  n: Pick<NotificationItem, 'type' | 'title' | 'message' | 'link'>,
  orderNumber: string,
  orderId?: number | null
): boolean {
  const normOrder = String(orderNumber || '').trim().toUpperCase();
  if (normOrder) {
    const extracted = extractOrderNumberFromNotification(n);
    if (extracted && extracted === normOrder) return true;
    const hay = `${n.title || ''} ${n.message || ''} ${n.link || ''}`.toUpperCase();
    if (hay.includes(normOrder)) return true;
  }
  if (orderId && Number.isFinite(orderId)) {
    const extractedId = extractOrderIdFromNotification(n);
    if (extractedId && extractedId === orderId) return true;
  }
  return false;
}

export function notificationMatchesProduct(
  n: Pick<NotificationItem, 'type' | 'title' | 'message' | 'link'>,
  sku?: string | null,
  productName?: string | null
): boolean {
  if (getNotificationCategory(n.type, n.link) !== 'inventory') return false;
  const normSku = String(sku || '').trim().toUpperCase();
  if (normSku) {
    const extractedSku = extractProductSkuFromNotification(n);
    if (extractedSku && extractedSku === normSku) return true;
    if (`${n.message || ''} ${n.link || ''}`.toUpperCase().includes(normSku)) return true;
  }
  const normName = String(productName || '').trim().toLowerCase();
  if (normName && String(n.message || '').trim().toLowerCase().startsWith(normName)) {
    return true;
  }
  return false;
}

export function notificationMatchesReview(
  n: Pick<NotificationItem, 'type' | 'title' | 'message' | 'link'>,
  reviewId: number,
  customerName?: string | null,
  productName?: string | null
): boolean {
  if (getNotificationCategory(n.type, n.link) !== 'reviews') return false;
  const extractedId = extractReviewIdFromNotification(n);
  if (extractedId && extractedId === reviewId) return true;
  if (customerName && productName) {
    const sig = extractLegacyReviewSignature(n);
    if (sig && makeReviewSignature(sig.customerName, sig.productName) === makeReviewSignature(customerName, productName)) {
      return true;
    }
  }
  return false;
}

export interface NotificationPruneContext {
  existingOrderNumbers: ReadonlySet<string>;
  existingOrderIds: ReadonlySet<number>;
  productsStockBySku: ReadonlyMap<string, { stock: number; threshold: number }>;
  existingReviewIds: ReadonlySet<number>;
  existingReviewSignatures: ReadonlySet<string>;
}

/**
 * Self-healing orphan detection:
 * Finds notifications referencing deleted orders, deleted or restocked products,
 * or deleted reviews so both new and historical stale rows are purged cleanly.
 */
export function findOrphanedNotificationIds(
  notifications: readonly NotificationItem[],
  ctx: NotificationPruneContext
): number[] {
  const orphanIds: number[] = [];
  for (const n of notifications) {
    const cat = getNotificationCategory(n.type, n.link);

    if (cat === 'orders') {
      const orderNum = extractOrderNumberFromNotification(n);
      if (orderNum && !ctx.existingOrderNumbers.has(orderNum)) {
        orphanIds.push(n.id);
        continue;
      }
      const orderId = extractOrderIdFromNotification(n);
      if (orderId && !ctx.existingOrderIds.has(orderId)) {
        orphanIds.push(n.id);
        continue;
      }
    }

    if (cat === 'inventory' && String(n.type || '').toLowerCase() === 'low_stock') {
      const sku = extractProductSkuFromNotification(n);
      if (sku) {
        const stockInfo = ctx.productsStockBySku.get(sku);
        if (!stockInfo) {
          // Product was deleted
          orphanIds.push(n.id);
          continue;
        }
        const safeThreshold = Math.max(5, Number(stockInfo.threshold || 5));
        if (stockInfo.stock > safeThreshold) {
          // Product has been restocked above low-stock alert threshold
          orphanIds.push(n.id);
          continue;
        }
      }
    }

    if (cat === 'reviews' && String(n.type || '').toLowerCase() === 'new_review') {
      const reviewId = extractReviewIdFromNotification(n);
      if (reviewId && !ctx.existingReviewIds.has(reviewId)) {
        orphanIds.push(n.id);
        continue;
      }
      if (!reviewId) {
        const legacySig = extractLegacyReviewSignature(n);
        if (legacySig) {
          const sigKey = makeReviewSignature(legacySig.customerName, legacySig.productName);
          if (!ctx.existingReviewSignatures.has(sigKey)) {
            orphanIds.push(n.id);
            continue;
          }
        }
      }
    }
  }
  return orphanIds;
}

export function buildNotificationsPayload(
  allNotifications: readonly NotificationItem[],
  permissions: readonly PermissionKey[],
  limit = 50
): AdminNotificationsResponse {
  const visible = allNotifications.filter((n) => canViewNotification(n, permissions));
  const counts = {
    all: visible.length,
    unread: 0,
    orders: 0,
    inventory: 0,
    reviews: 0,
    other: 0,
  };
  for (const n of visible) {
    if (!n.is_read) counts.unread += 1;
    const cat = getNotificationCategory(n.type, n.link);
    counts[cat] += 1;
  }
  return {
    notifications: visible.slice(0, limit),
    unreadCount: counts.unread,
    totalCount: counts.all,
    counts,
  };
}

export interface LocalizedNotificationDisplay {
  title: string;
  message: string;
  referenceCode: string | null;
  category: NotificationCategory;
}

export function localizeNotification(
  n: NotificationItem,
  lang: 'ar' | 'en'
): LocalizedNotificationDisplay {
  const category = getNotificationCategory(n.type, n.link);
  const t = String(n.type || '').toLowerCase();
  const orderNum = category === 'orders' ? extractOrderNumberFromNotification(n) : null;
  const sku = category === 'inventory' ? extractProductSkuFromNotification(n) : null;
  const referenceCode = orderNum || sku;

  if (lang === 'ar') {
    if (t === 'new_order') {
      const m = String(n.message || '').match(
        /^(.+?)\s+placed an order for\s+([\d,]+)\s+EGP\s+\(([^)]+)\)\s+via\s+([^.]+)\.?$/i
      );
      const title = orderNum ? `طلب جديد ${orderNum}` : n.title;
      if (m) {
        const [, customer, amount, planRaw, methodRaw] = m;
        const planAr = /100%|full/i.test(planRaw) ? 'دفع كامل' : 'عربون 50%';
        const methodAr = /instapay/i.test(methodRaw)
          ? 'إنستاباي'
          : /whatsapp/i.test(methodRaw)
          ? 'واتساب'
          : /vodafone/i.test(methodRaw)
          ? 'فودافون كاش'
          : /cod|cash/i.test(methodRaw)
          ? 'الدفع عند الاستلام'
          : methodRaw.trim();
        return {
          title,
          message: `قام ${customer.trim()} بإنشاء طلب بقيمة ${amount} ج.م (${planAr}) عبر ${methodAr}.`,
          referenceCode,
          category,
        };
      }
      return { title, message: n.message, referenceCode, category };
    }

    if (t === 'payment_proof_resubmitted') {
      const m = String(n.message || '').match(/^(.+?)\s+uploaded a replacement payment proof/i);
      const title = orderNum ? `إيصال دفع جديد للطلب ${orderNum}` : 'إيصال دفع بانتظار المراجعة';
      const message = m
        ? `قام ${m[1].trim()} بإعادة رفع إيصال التحويل للمراجعة.`
        : n.message;
      return { title, message, referenceCode, category };
    }

    if (t === 'low_stock') {
      const m = String(n.message || '').match(/^(.+?)\s+\(([^)]+)\)\s+has\s+(\d+)\s+unit\(s\)\s+left\.?$/i);
      if (m) {
        const [, prodName, prodSku, qtyStr] = m;
        const qty = Number(qtyStr);
        return {
          title: qty <= 0 ? 'نفاد المخزون' : 'تنبيه انخفاض المخزون',
          message:
            qty <= 0
              ? `نفدت كمية المنتج ${prodName.trim()} (${prodSku.trim()}) بالكامل.`
              : `تبقّى ${qty} قطعة فقط من ${prodName.trim()} (${prodSku.trim()}).`,
          referenceCode: prodSku.trim(),
          category,
        };
      }
      return { title: 'تنبيه انخفاض المخزون', message: n.message, referenceCode, category };
    }

    return { title: n.title, message: n.message, referenceCode, category };
  }

  // English localization for Arabic-stored review notifications
  if (t === 'new_review') {
    const legacy = extractLegacyReviewSignature(n);
    const ratingMatch = String(n.message || '').match(/(\d+)\/5/);
    if (legacy && ratingMatch) {
      return {
        title: `New Review Pending — ${legacy.productName}`,
        message: `${legacy.customerName} submitted a ${ratingMatch[1]}/5 star review for ${legacy.productName}.`,
        referenceCode: null,
        category,
      };
    }
  }

  return { title: n.title, message: n.message, referenceCode, category };
}

export function parseNotificationTimestamp(raw: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' in UTC without 'T'/'Z'
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatRelativeNotificationTime(raw: string, lang: 'ar' | 'en'): string {
  const date = parseNotificationTimestamp(raw);
  if (!date) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));

  if (diffSec < 45) return lang === 'ar' ? 'الآن' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return lang === 'ar' ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return lang === 'ar' ? `منذ ${diffHr} س` : `${diffHr}h ago`;
  }
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) {
    return lang === 'ar' ? `منذ ${diffDays} ي` : `${diffDays}d ago`;
  }
  try {
    return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return raw.slice(0, 10);
  }
}

export type NotificationTimeBucket = 'today' | 'yesterday' | 'earlier';

export function getNotificationTimeBucket(raw: string): NotificationTimeBucket {
  const date = parseNotificationTimestamp(raw);
  if (!date) return 'earlier';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400_000;
  const ts = date.getTime();
  if (ts >= startOfToday) return 'today';
  if (ts >= startOfYesterday) return 'yesterday';
  return 'earlier';
}
