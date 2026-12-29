import type { Order, OrderStatus, WhatsAppMessageLog, WhatsAppMessageStage } from '../types';
import { orderHasVoiceProduct } from './productVoice';

export interface ParsedCustomerName {
  fullName: string;
  firstName: string;
  hasName: boolean;
}

const HONORIFIC_PREFIXES = new Set([
  'mr',
  'mr.',
  'mrs',
  'mrs.',
  'ms',
  'ms.',
  'miss',
  'dr',
  'dr.',
  'eng',
  'eng.',
  'prof',
  'prof.',
  'أ',
  'أ.',
  'د',
  'د.',
  'م',
  'م.',
  'أستاذ',
  'دكتور',
  'مهندس',
]);

const COMPOUND_FIRST_PREFIXES = new Set([
  'abd',
  'abdel',
  'abdul',
  'abu',
  'abo',
  'al',
  'el',
  'umm',
  'om',
  'عبد',
  'أبو',
  'ابو',
  'أم',
  'ام',
]);

function normalizeSpacing(raw: string): string {
  return raw
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function smartTitleCaseToken(token: string): string {
  // Only adjust pure ASCII Latin words; preserve Arabic and mixed-case brand/names untouched
  if (!/^[A-Za-z][A-Za-z'-]*$/.test(token)) return token;
  if (token === token.toLowerCase() || token === token.toUpperCase()) {
    return token
      .split('-')
      .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : part))
      .join('-');
  }
  return token;
}

/**
 * Smartly parses multi-part Latin and Arabic customer names.
 * - Full Name: clean display name for the initial Order Confirmation message.
 * - First Name: clean given name (handling titles like Dr./Eng. and compound names like "Abd El-Rahman" or "عبد الرحمن") for all follow-up messages.
 * - Safe fallback when name is missing or contains only punctuation/digits.
 */
export function parseCustomerName(rawName?: string | null): ParsedCustomerName {
  const cleaned = normalizeSpacing(String(rawName || ''));
  if (!cleaned || !/[\p{L}]/u.test(cleaned)) {
    return { fullName: '', firstName: '', hasName: false };
  }

  const rawTokens = cleaned.split(' ').filter(Boolean);
  const formattedTokens = rawTokens.map(smartTitleCaseToken);
  const fullName = formattedTokens.join(' ');

  // Drop leading honorifics when extracting first name
  let idx = 0;
  while (idx < rawTokens.length - 1 && HONORIFIC_PREFIXES.has(rawTokens[idx].toLowerCase())) {
    idx += 1;
  }

  const remaining = formattedTokens.slice(idx);
  if (remaining.length === 0) {
    return { fullName, firstName: formattedTokens[0] || '', hasName: Boolean(fullName) };
  }

  const firstLower = remaining[0].toLowerCase();
  if (COMPOUND_FIRST_PREFIXES.has(firstLower) && remaining.length >= 2) {
    const secondLower = remaining[1].toLowerCase();
    // Handle 3-part compound given names like "Abd El Rahman"
    if ((secondLower === 'el' || secondLower === 'al') && remaining.length >= 3) {
      return {
        fullName,
        firstName: `${remaining[0]} ${remaining[1]} ${remaining[2]}`,
        hasName: true,
      };
    }
    return {
      fullName,
      firstName: `${remaining[0]} ${remaining[1]}`,
      hasName: true,
    };
  }

  return {
    fullName,
    firstName: remaining[0],
    hasName: true,
  };
}

/**
 * Formats a clean Egyptian/international WhatsApp number (digits only, no leading +).
 */
export function normalizeWhatsAppPhone(rawPhone?: string | null): string {
  const ascii = String(rawPhone || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  const digits = ascii.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) return `2${digits}`;
  return digits;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const intl = normalizeWhatsAppPhone(phone);
  if (!intl) return '';
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

/**
 * Deterministic lightweight hash used to prevent duplicate dispatches of identical messages.
 */
export function computeMessageHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `wa_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function getOrderPaymentSummary(order: Order): {
  total: number;
  paidNow: number;
  remainingCod: number;
  isFullPaid: boolean;
} {
  const total = Math.max(0, Number(order.total_amount) || 0);
  const isFullPlan = order.payment_plan === 'full_100';
  const paidNow =
    typeof order.amount_due_now === 'number' && Number.isFinite(order.amount_due_now) && order.amount_due_now >= 0
      ? Math.min(total, order.amount_due_now)
      : isFullPlan
      ? total
      : Math.round(total * 0.5);
  const remainingCod = Math.max(0, total - paidNow);
  return {
    total,
    paidNow,
    remainingCod,
    isFullPaid: remainingCod === 0,
  };
}

function formatEgp(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString('en-US')} ج.م`;
}

export type LifecycleStageKey =
  | 'order_placed'
  | 'order_confirmed'
  | 'processing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export const LIFECYCLE_STAGE_RANK: Record<LifecycleStageKey, number> = {
  order_placed: 0,
  order_confirmed: 1,
  processing: 2,
  shipped: 3,
  out_for_delivery: 4,
  delivered: 5,
  cancelled: -1,
};

export const LINEAR_LIFECYCLE_STAGES: LifecycleStageKey[] = [
  'order_placed',
  'order_confirmed',
  'processing',
  'shipped',
];

/**
 * Maps an order's real, saved status to the exact single WhatsApp lifecycle stage allowed.
 */
export function getLifecycleStageForOrderStatus(status: OrderStatus): LifecycleStageKey {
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

/**
 * STUDIO TRACKING LINK GUARD:
 * A studio tracking link is generated and permitted once the order has been
 * handed over to the shipping carrier ("shipped", or legacy "out_for_delivery"/"delivered").
 * A carrier waybill / shipment number is OPTIONAL — when present it is highlighted
 * inside the message and on the studio tracking page; when omitted the tracking page
 * still displays the clean studio handover confirmation.
 */
export function getVerifiedTrackingLink(order: Order, origin?: string): string | null {
  if (
    order.order_status !== 'shipped' &&
    order.order_status !== 'out_for_delivery' &&
    order.order_status !== 'delivered'
  ) {
    return null;
  }

  const orderNumber = String(order.order_number || '').trim();
  const phone = String(order.phone || '').trim();

  if (!orderNumber || !phone) {
    return null;
  }

  const resolvedOrigin = (origin || (typeof window !== 'undefined' ? window.location.origin : '')).trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+/i.test(resolvedOrigin)) {
    return null;
  }

  try {
    const url = new URL('/track-order', resolvedOrigin);
    url.searchParams.set('order', orderNumber);
    url.searchParams.set('phone', phone);
    return url.toString();
  } catch {
    return null;
  }
}

export interface BuiltWhatsAppMessage {
  stage: WhatsAppMessageStage;
  titleEn: string;
  titleAr: string;
  body: string;
  includedTrackingLink: boolean;
  trackingUrl: string | null;
  hash: string;
  usedNameMode: 'full_name' | 'first_name' | 'fallback';
}

function buildGreeting(order: Order, mode: 'full_name' | 'first_name'): { greeting: string; usedMode: 'full_name' | 'first_name' | 'fallback' } {
  const parsed = parseCustomerName(order.customer_name);
  if (!parsed.hasName) {
    return {
      greeting: mode === 'full_name' ? 'أهلاً بحضرتك،' : 'أهلاً بك،',
      usedMode: 'fallback',
    };
  }
  if (mode === 'full_name') {
    return {
      greeting: `أهلاً بحضرتك يا ${parsed.fullName}،`,
      usedMode: 'full_name',
    };
  }
  return {
    greeting: `أهلاً يا ${parsed.firstName}،`,
    usedMode: 'first_name',
  };
}

function buildCompactItemsSummary(order: Order): string {
  const items = order.items || [];
  if (items.length === 0) return '';
  return items
    .map((item) => {
      const variant = item.variant_label ? ` (${item.variant_label})` : '';
      return `• ${item.quantity} × ${item.product_name}${variant}`;
    })
    .join('\n');
}

/**
 * Generates warm, refined White Egyptian Arabic WhatsApp messages
 * strictly aligned with each order stage and tracking-link eligibility rules.
 */
export function buildOrderStageWhatsAppMessage(
  order: Order,
  stage: WhatsAppMessageStage,
  options?: { storeName?: string; origin?: string }
): BuiltWhatsAppMessage {
  const brand = normalizeSpacing(options?.storeName || '2b SAYS') || '2b SAYS';
  const { total, paidNow, remainingCod } = getOrderPaymentSummary(order);
  const orderNumber = String(order.order_number || '').trim();
  const carrier = normalizeSpacing(order.shipping_carrier || '');
  const trackingCode = normalizeSpacing(order.tracking_code || '');
  const itemsSummary = buildCompactItemsSummary(order);

  let titleEn = '';
  let titleAr = '';
  let body = '';
  let trackingUrl: string | null = null;
  let usedNameMode: 'full_name' | 'first_name' | 'fallback' = 'first_name';

  switch (stage) {
    case 'order_placed': {
      titleEn = 'Order Received';
      titleAr = 'تأكيد استلام الطلب';
      const { greeting, usedMode } = buildGreeting(order, 'full_name');
      usedNameMode = usedMode;

      const paymentLine =
        order.order_status === 'payment_pending_verification'
          ? `استلمنا تفاصيل التحويل وبنراجعها حالياً، وهنأكد معاك في أقرب وقت.`
          : order.order_status === 'pending_payment'
          ? `لتأكيد الطلب وبدء التجهيز، يرجى استكمال دفع مبلغ ${formatEgp(paidNow || total)}.`
          : `فريقنا بيراجع تفاصيل طلبك حالياً وهنتواصل معاك للتأكيد قريباً.`;

      const lines = [
        greeting,
        '',
        `شكراً لثقتك واختيارك ${brand}. تم استلام وتسجيل طلبك رقم *${orderNumber}* بنجاح.`,
        itemsSummary ? `\n*ملخص الطلب:*\n${itemsSummary}` : '',
        `\n*الإجمالي:* ${formatEgp(total)}`,
        paymentLine,
        '',
        `هنتابع معاك خطوة بخطوة في كل مرحلة، ولو عندك أي استفسار تقدر ترد علينا هنا في أي وقت.`,
        '',
        `مع خالص التحية،`,
        `فريق خدمة عملاء ${brand}`,
      ];
      body = lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n');
      break;
    }

    case 'order_confirmed': {
      titleEn = 'Order Confirmed';
      titleAr = 'تم تأكيد الطلب';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;

      const balanceLine =
        remainingCod > 0
          ? `المبلغ المدفوع: *${formatEgp(paidNow)}* | المتبقي عند الاستلام: *${formatEgp(remainingCod)}*.`
          : `تم سداد قيمة الطلب بالكامل (*${formatEgp(total)}*)، ومفيش أي مبلغ مطلوب عند الاستلام.`;

      body = [
        greeting,
        '',
        `حابّين نطمنك إن طلبك رقم *${orderNumber}* من ${brand} تم تأكيده بنجاح.`,
        balanceLine,
        '',
        `طلبك دخل جدول التجهيز في الاستوديو، وهنبلغك أول ما نبدأ تجهيزه على طول.`,
        '',
        `تحياتنا،`,
        `فريق ${brand}`,
      ].join('\n');
      break;
    }

    case 'processing': {
      titleEn = order.order_status === 'ready_for_shipping' ? 'Prepared & Packing' : 'Order in Preparation';
      titleAr = order.order_status === 'ready_for_shipping' ? 'تم التجهيز وبانتظار الشحن' : 'جاري تجهيز الطلب';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;

      const progressLine =
        order.order_status === 'ready_for_shipping'
          ? `طلبك رقم *${orderNumber}* من ${brand} تم فحصه وتغليفه بعناية وأصبح جاهز تماماً للتسليم لشركة الشحن.`
          : `بدأنا بالفعل تجهيز طلبك رقم *${orderNumber}* في استوديو ${brand}، وبنهتم بمراجعة كل تفصيلة فيه قبل التغليف.`;

      body = [
        greeting,
        '',
        progressLine,
        `أول ما الشحنة تتسلم لشركة الشحن هنبعتلك تحديث فوري بكل التفاصيل.`,
        '',
        `مع خالص التحية،`,
        `استوديو ${brand}`,
      ].join('\n');
      break;
    }

    case 'shipped': {
      titleEn = 'Handed Over to Carrier';
      titleAr = 'تم التسليم لشركة الشحن';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;
      trackingUrl = getVerifiedTrackingLink(order, options?.origin);

      const carrierText = carrier ? ` (${carrier})` : '';
      const lines = [
        greeting,
        '',
        `خبر حلو — تم الانتهاء من تجهيز طلبك رقم *${orderNumber}* من ${brand} وتسليمه لشركة الشحن${carrierText} بنجاح.`,
      ];

      if (trackingCode) {
        lines.push(`*رقم شحنتك:* ${trackingCode}`);
      } else {
        lines.push(`سيتواصل معك مندوب شركة الشحن هاتفياً لتنسيق موعد الاستلام.`);
      }
      if (remainingCod > 0) {
        lines.push(`*المبلغ المطلوب عند الاستلام:* ${formatEgp(remainingCod)}`);
      }
      if (trackingUrl) {
        lines.push('', `تقدر تراجع تفاصيل طلبك من صفحة التتبع:`, trackingUrl);
      }

      lines.push('', `شكراً لانتظارك وثقتك فينا،`, `فريق ${brand}`);
      body = lines.join('\n');
      break;
    }

    case 'out_for_delivery': {
      titleEn = 'Out for Delivery';
      titleAr = 'خرج للتوصيل اليوم';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;
      trackingUrl = getVerifiedTrackingLink(order, options?.origin);

      const carrierText = carrier ? ` (${carrier})` : '';
      const lines = [
        greeting,
        '',
        `طلبك رقم *${orderNumber}* من ${brand} خرج النهارده مع مندوب التوصيل${carrierText} وفي طريقه إليك قريباً.`,
        `يا ريت تخلّي تليفونك قريب منك عشان المندوب هيكلّمك للتنسيق وقت التسليم.`,
      ];

      if (remainingCod > 0) {
        lines.push(`*المبلغ المطلوب عند الاستلام:* ${formatEgp(remainingCod)}`);
      }
      if (trackingUrl) {
        lines.push('', `متابعة الشحنة:`, trackingUrl);
      }

      lines.push('', `تحياتنا،`, `فريق التوصيل في ${brand}`);
      body = lines.join('\n');
      break;
    }

    case 'delivered': {
      titleEn = 'Order Delivered';
      titleAr = 'تم التسليم والمتابعة';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;

      body = [
        greeting,
        '',
        `مبروك وصول طلبك رقم *${orderNumber}* من ${brand}، ونتمنى يكون عجبك وفرحت بكل تفصيلة فيه.`,
        `يا ريت تراجع طلبك وتطمننا إن كل حاجة تمام — ولو في أي ملاحظة أو استفسار رد علينا هنا فوراً وفريقنا هيكون معاك بكل سرور.`,
        '',
        `شكراً لاختيارك ${brand}،`,
        `فريق خدمة عملاء ${brand}`,
      ].join('\n');
      break;
    }

    case 'cancelled': {
      titleEn = order.order_status === 'refunded' ? 'Order Cancelled & Refunded' : 'Order Cancelled';
      titleAr = order.order_status === 'refunded' ? 'إلغاء واسترجاع الطلب' : 'إبلاغ بإلغاء الطلب';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;

      const detailLine =
        order.order_status === 'refunded'
          ? `حابّين نأكد لحضرتك إن طلبك رقم *${orderNumber}* من ${brand} تم إلغاؤه وتسجيل استرداد المبلغ في سجلاتنا.`
          : `حابّين نأكد لحضرتك إن طلبك رقم *${orderNumber}* من ${brand} تم إلغاؤه بناءً على طلبك.`;

      body = [
        greeting,
        '',
        detailLine,
        `لو في أي استفسار بخصوص الاسترداد، أو لو الإلغاء تم بالخطأ أو حبيت تعمل طلب جديد في أي وقت، رد علينا هنا وهنكون سعداء بمساعدتك.`,
        '',
        `مع خالص التحية،`,
        `فريق خدمة عملاء ${brand}`,
      ].join('\n');
      break;
    }

    case 'voice_request': {
      titleEn = 'Request Custom Voice Note';
      titleAr = 'طلب المقطع الصوتي المخصص';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;

      body = [
        greeting,
        '',
        `بدأنا التحضير لطلبك المخصص رقم *${orderNumber}* من ${brand}.`,
        `في أي وقت مناسب ليك، ابعتلنا التسجيل الصوتي اللي حابب تضيفه (بحد أقصى 10 ثواني فقط) هنا في الشات عشان فريق الاستوديو يركّبه ويختبره بأفضل جودة.`,
        '',
        `مع خالص التحية،`,
        `استوديو ${brand}`,
      ].join('\n');
      break;
    }

    case 'address_confirmation': {
      titleEn = 'Confirm Delivery Address';
      titleAr = 'تأكيد عنوان التوصيل';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;

      const addressParts = [order.address, order.city, order.governorate].map((v) => normalizeSpacing(v || '')).filter(Boolean);
      const formattedAddress = addressParts.join('، ');

      body = [
        greeting,
        '',
        `قبل ما نسلم طلبك رقم *${orderNumber}* من ${brand} لشركة الشحن، حابّين نأكد معاك بيانات التوصيل دي:`,
        '',
        formattedAddress ? `*العنوان:* ${formattedAddress}` : '',
        order.phone ? `*رقم الهاتف:* ${order.phone}` : '',
        '',
        `يا ريت ترد علينا بكلمة «تمام» للتأكيد، أو تبلغنا لو في أي تعديل مطلوب.`,
        '',
        `تحياتنا،`,
        `فريق ${brand}`,
      ]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n');
      break;
    }

    case 'payment_rejected': {
      titleEn = 'Payment Proof Rejected — Request Replacement';
      titleAr = 'رفض إيصال الدفع — طلب إيصال بديل';
      const { greeting, usedMode } = buildGreeting(order, 'first_name');
      usedNameMode = usedMode;

      const resolvedOrigin = (options?.origin || (typeof window !== 'undefined' ? window.location.origin : ''))
        .trim()
        .replace(/\/+$/, '');
      const resubmitUrl =
        /^https?:\/\/[^/\s]+/i.test(resolvedOrigin) && orderNumber && order.phone
          ? `${resolvedOrigin}/track-order?order=${encodeURIComponent(orderNumber)}&phone=${encodeURIComponent(order.phone)}`
          : '';

      body = [
        greeting,
        '',
        `راجعنا إيصال التحويل المرفق لطلبك رقم *${orderNumber}* من ${brand}، وللأسف ما قدرناش نأكد عملية التحويل منه (قد تكون الصورة غير واضحة أو بيانات المرجع غير مكتملة).`,
        '',
        `محتاجين من حضرتك رفع إيصال تحويل واضح أو إرسال رقم مرجع التحويل عشان نأكد الطلب ونبدأ التجهيز فوراً:`,
        resubmitUrl ? resubmitUrl : '',
        '',
        `لو في أي استفسار، إحنا موجودين لمساعدتك في أي وقت.`,
        '',
        `تحياتنا،`,
        `فريق ${brand}`,
      ]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n');
      break;
    }
  }

  return {
    stage,
    titleEn,
    titleAr,
    body,
    includedTrackingLink: Boolean(trackingUrl),
    trackingUrl,
    hash: computeMessageHash(`${order.id}|${stage}|${order.order_status}|${trackingUrl || ''}|${body}`),
    usedNameMode,
  };
}

export type StageDispatchState =
  | 'ready'
  | 'ready_tracking_update'
  | 'sent'
  | 'skipped'
  | 'locked'
  | 'blocked_unsaved';

export interface EvaluatedStageItem {
  stage: LifecycleStageKey;
  message: BuiltWhatsAppMessage;
  state: StageDispatchState;
  lastSentLog: WhatsAppMessageLog | null;
  reasonEn: string;
  reasonAr: string;
}

export interface EvaluatedOrderWhatsAppState {
  currentStage: LifecycleStageKey;
  recommended: EvaluatedStageItem | null;
  stages: EvaluatedStageItem[];
  utilities: Array<{
    stage: 'voice_request' | 'address_confirmation' | 'payment_rejected';
    message: BuiltWhatsAppMessage;
    alreadySent: boolean;
    lastSentLog: WhatsAppMessageLog | null;
  }>;
  sentLogs: WhatsAppMessageLog[];
  canSendTrackingLink: boolean;
  trackingLinkBlockerEn: string | null;
  trackingLinkBlockerAr: string | null;
}

/**
 * Central Smart Automation Evaluator:
 * - Enforces exact alignment between saved order_status and eligible WhatsApp stage.
 * - Blocks duplicate sends for the same stage / identical payload.
 * - Blocks future stages not yet reached and prevents re-sending superseded past stages.
 * - Blocks sending while unsaved status/tracking edits exist in the UI.
 * - Permits a single follow-up shipping notification ONLY if "shipped" was sent without a tracking link
 *   and a valid tracking_code has since been saved.
 */
export function evaluateOrderWhatsAppState(
  order: Order,
  options?: { storeName?: string; origin?: string; hasUnsavedChanges?: boolean }
): EvaluatedOrderWhatsAppState {
  const logs = Array.isArray(order.whatsapp_logs) ? order.whatsapp_logs : [];
  const currentStage = getLifecycleStageForOrderStatus(order.order_status);
  const currentRank = LIFECYCLE_STAGE_RANK[currentStage];
  const hasUnsaved = Boolean(options?.hasUnsavedChanges);
  const verifiedTrackUrl = getVerifiedTrackingLink(order, options?.origin);

  let trackingLinkBlockerEn: string | null = null;
  let trackingLinkBlockerAr: string | null = null;
  if (
    order.order_status !== 'shipped' &&
    order.order_status !== 'out_for_delivery' &&
    order.order_status !== 'delivered'
  ) {
    trackingLinkBlockerEn = 'Tracking link activates once the order is saved as Handed Over to Carrier.';
    trackingLinkBlockerAr = 'رابط التتبع يتفعّل تلقائياً فور حفظ الحالة كـ «تم التسليم لشركة الشحن».';
  }

  const baseStages: LifecycleStageKey[] = [...LINEAR_LIFECYCLE_STAGES];
  if (currentStage === 'out_for_delivery' || logs.some((l) => l.stage === 'out_for_delivery')) {
    baseStages.push('out_for_delivery');
  }
  if (currentStage === 'delivered' || logs.some((l) => l.stage === 'delivered')) {
    baseStages.push('delivered');
  }

  const stageKeysToShow: LifecycleStageKey[] =
    currentStage === 'cancelled'
      ? [...baseStages.filter((st) => logs.some((l) => l.stage === st)), 'cancelled']
      : baseStages;

  const highestSentRank = logs.reduce((max, log) => {
    const r = LIFECYCLE_STAGE_RANK[log.stage as LifecycleStageKey];
    return typeof r === 'number' && r > max ? r : max;
  }, -1);

  const stages: EvaluatedStageItem[] = stageKeysToShow.map((stage) => {
    const message = buildOrderStageWhatsAppMessage(order, stage, options);
    const matchingLogs = logs.filter((l) => l.stage === stage);
    const lastSentLog = matchingLogs.length > 0 ? matchingLogs[0] : null;
    const stageRank = LIFECYCLE_STAGE_RANK[stage];

    // Cancelled / Refunded terminal handling
    if (stage === 'cancelled') {
      if (lastSentLog) {
        return {
          stage,
          message,
          state: 'sent',
          lastSentLog,
          reasonEn: 'Cancellation notice already sent.',
          reasonAr: 'تم إرسال رسالة الإلغاء بالفعل.',
        };
      }
      if (hasUnsaved) {
        return {
          stage,
          message,
          state: 'blocked_unsaved',
          lastSentLog: null,
          reasonEn: 'Save pending changes before sending.',
          reasonAr: 'احفظ التعديلات أولاً قبل الإرسال.',
        };
      }
      return {
        stage,
        message,
        state: 'ready',
        lastSentLog: null,
        reasonEn: 'Matches current order status and ready to send.',
        reasonAr: 'متوافق مع حالة الطلب الحالية وجاهز للإرسال.',
      };
    }

    // If order is cancelled, any previously sent stages stay marked "sent"
    if (currentStage === 'cancelled') {
      return {
        stage,
        message,
        state: lastSentLog ? 'sent' : 'skipped',
        lastSentLog,
        reasonEn: lastSentLog ? 'Sent prior to cancellation.' : 'Order was cancelled.',
        reasonAr: lastSentLog ? 'أُرسلت قبل الإلغاء.' : 'تم إلغاء الطلب.',
      };
    }

    // Exact match with the order's actual committed stage
    if (stage === currentStage) {
      if (hasUnsaved) {
        return {
          stage,
          message,
          state: 'blocked_unsaved',
          lastSentLog,
          reasonEn: 'Save order changes first to avoid sending outdated details.',
          reasonAr: 'احفظ تعديلات الطلب أولاً لضمان إرسال البيانات المحدثة.',
        };
      }

      if (lastSentLog) {
        // Smart exception: handover message was previously sent without a shipment number (or without link),
        // and now a shipment number has been added & saved — allow sending the shipment-number update once.
        const savedCode = String(order.tracking_code || '').trim();
        const needsLinkUpdate =
          !lastSentLog.included_tracking_link &&
          Boolean(verifiedTrackUrl) &&
          !matchingLogs.some((l) => l.included_tracking_link);
        const needsShipmentCodeUpdate =
          savedCode.length >= 2 &&
          !matchingLogs.some((l) => String(l.tracking_code_at_send || '').trim().length >= 2);

        if (
          (stage === 'shipped' || stage === 'out_for_delivery') &&
          (needsLinkUpdate || needsShipmentCodeUpdate)
        ) {
          return {
            stage,
            message,
            state: 'ready_tracking_update',
            lastSentLog,
            reasonEn: 'Shipment number is now saved — you can send one follow-up update to the customer.',
            reasonAr: 'تمت إضافة رقم الشحنة — يمكنك إرسال تحديث برقم الشحنة للعميل مرة واحدة.',
          };
        }

        return {
          stage,
          message,
          state: 'sent',
          lastSentLog,
          reasonEn: 'Already sent for this stage (duplicate prevented).',
          reasonAr: 'تم إرسال رسالة هذه المرحلة بالفعل (منع التكرار مفعّل).',
        };
      }

      // Prevent re-sending a stage if a strictly higher lifecycle stage was already sent (manual backward edit safeguard)
      if (highestSentRank > stageRank) {
        return {
          stage,
          message,
          state: 'skipped',
          lastSentLog: null,
          reasonEn: 'A later stage update was already sent to this customer.',
          reasonAr: 'تم إرسال تحديث لمرحلة أحدث للعميل بالفعل.',
        };
      }

      return {
        stage,
        message,
        state: 'ready',
        lastSentLog: null,
        reasonEn: 'Matches current saved status and ready to send.',
        reasonAr: 'مطابق لحالة الطلب المحفوظة وجاهز للإرسال.',
      };
    }

    // Past stages (already behind current status)
    if (stageRank < currentRank) {
      if (lastSentLog) {
        return {
          stage,
          message,
          state: 'sent',
          lastSentLog,
          reasonEn: 'Completed and sent.',
          reasonAr: 'تم الإرسال في مرحلتها.',
        };
      }
      return {
        stage,
        message,
        state: 'skipped',
        lastSentLog: null,
        reasonEn: 'Earlier stage surpassed — skipped so outdated updates are never sent.',
        reasonAr: 'تم تجاوز هذه المرحلة — معطّلة لمنع إرسال تحديث قديم.',
      };
    }

    // Future stages (not reached yet)
    return {
      stage,
      message,
      state: 'locked',
      lastSentLog,
      reasonEn: 'Order has not reached this stage yet.',
      reasonAr: 'لم يصل الطلب إلى هذه المرحلة بعد.',
    };
  });

  const recommended =
    stages.find((s) => s.state === 'ready' || s.state === 'ready_tracking_update') || null;

  // Contextual utility messages (separate from lifecycle stage automation)
  const utilities: EvaluatedOrderWhatsAppState['utilities'] = [];
  const isPreShip = ['new', 'pending_payment', 'payment_pending_verification', 'paid', 'processing', 'ready_for_shipping'].includes(
    order.order_status
  );

  if (order.voice_status === 'awaiting_audio' && isPreShip && orderHasVoiceProduct(order.items || [])) {
    const voiceLogs = logs.filter((l) => l.stage === 'voice_request');
    utilities.push({
      stage: 'voice_request',
      message: buildOrderStageWhatsAppMessage(order, 'voice_request', options),
      alreadySent: voiceLogs.length > 0,
      lastSentLog: voiceLogs[0] || null,
    });
  }

  if (isPreShip) {
    const addrLogs = logs.filter((l) => l.stage === 'address_confirmation');
    utilities.push({
      stage: 'address_confirmation',
      message: buildOrderStageWhatsAppMessage(order, 'address_confirmation', options),
      alreadySent: addrLogs.length > 0,
      lastSentLog: addrLogs[0] || null,
    });
  }

  if (order.payment_status === 'rejected' && isPreShip) {
    const rejLogs = logs.filter((l) => l.stage === 'payment_rejected');
    utilities.unshift({
      stage: 'payment_rejected',
      message: buildOrderStageWhatsAppMessage(order, 'payment_rejected', options),
      alreadySent: rejLogs.length > 0,
      lastSentLog: rejLogs[0] || null,
    });
  }

  return {
    currentStage,
    recommended,
    stages,
    utilities,
    sentLogs: logs,
    canSendTrackingLink: Boolean(verifiedTrackUrl),
    trackingLinkBlockerEn,
    trackingLinkBlockerAr,
  };
}

function formatEgpForLang(amount: number, lang: 'ar' | 'en'): string {
  const num = Math.max(0, Math.round(amount)).toLocaleString('en-US');
  return lang === 'en' ? `${num} EGP` : `${num} ج.م`;
}

/**
 * Customer-to-Store WhatsApp message when submitting a checkout order.
 * - Strictly matches active storefront language (Arabic or English).
 * - NEVER includes a tracking link (order has only just been placed, not shipped).
 */
export function buildCheckoutCustomerWhatsAppMessage(
  order: Order,
  storeName?: string,
  lang: 'ar' | 'en' = 'ar'
): string {
  const brand = normalizeSpacing(storeName || '2b SAYS') || '2b SAYS';
  const parsed = parseCustomerName(order.customer_name);
  const { total, paidNow, remainingCod } = getOrderPaymentSummary(order);
  const hasCustomFigurine = (order.items || []).some(
    (item) =>
      String(item.product_sku || '').toUpperCase().startsWith('2BS-CUST') ||
      /مجسمك الخاص|custom/i.test(String(item.product_name || ''))
  );

  if (lang === 'en') {
    const itemsText = (order.items || [])
      .map((item) => {
        const variant = item.variant_label ? ` (${item.variant_label})` : '';
        return `• ${item.quantity} × ${item.product_name}${variant} — ${formatEgpForLang(item.line_total, 'en')}`;
      })
      .join('\n');
    const addressLine = [order.address, order.city, order.governorate].map((v) => normalizeSpacing(v || '')).filter(Boolean).join(', ');
    const intro = parsed.hasName
      ? `Hello ${brand} team,\n\nI'm ${parsed.fullName} and I just placed a new order *${order.order_number}*.`
      : `Hello ${brand} team,\n\nI just placed a new order *${order.order_number}*.`;

    const lines = [
      intro,
      itemsText ? `\n*Items:*\n${itemsText}` : '',
      `\n*Order Total:* ${formatEgpForLang(total, 'en')}`,
      remainingCod > 0
        ? `*50% Deposit Due Now:* ${formatEgpForLang(paidNow, 'en')} | *Balance on Delivery:* ${formatEgpForLang(remainingCod, 'en')}`
        : `*Payment Plan:* Full Payment (${formatEgpForLang(total, 'en')})`,
      order.transaction_ref ? `*Transfer Reference:* ${order.transaction_ref}` : '',
      order.phone ? `*Phone:* ${order.phone}` : '',
      addressLine ? `*Delivery Address:* ${addressLine}` : '',
      order.notes ? `*Notes:* ${order.notes}` : '',
      hasCustomFigurine
        ? `\nI have my clear photo and 10-second voice note ready to share for my custom figurine. Looking forward to your confirmation and payment details. Thank you!`
        : `\nLooking forward to your confirmation and payment details on WhatsApp. Thank you!`,
    ];
    return lines.filter(Boolean).join('\n');
  }

  const itemsText = (order.items || [])
    .map((item) => {
      const variant = item.variant_label ? ` (${item.variant_label})` : '';
      return `• ${item.quantity} × ${item.product_name}${variant} — ${formatEgp(item.line_total)}`;
    })
    .join('\n');

  const addressLine = [order.address, order.city, order.governorate].map((v) => normalizeSpacing(v || '')).filter(Boolean).join('، ');
  const intro = parsed.hasName
    ? `أهلاً بفريق ${brand}،\n\nأنا ${parsed.fullName}، ولسه عامل طلب جديد برقم *${order.order_number}*.`
    : `أهلاً بفريق ${brand}،\n\nلسه عامل طلب جديد برقم *${order.order_number}*.`;

  const lines = [
    intro,
    itemsText ? `\n*المنتجات:*\n${itemsText}` : '',
    `\n*إجمالي الطلب:* ${formatEgp(total)}`,
    remainingCod > 0
      ? `*العربون / المطلوب الآن:* ${formatEgp(paidNow)} | *المتبقي عند الاستلام:* ${formatEgp(remainingCod)}`
      : `*طريقة السداد:* المبلغ بالكامل (${formatEgp(total)})`,
    order.transaction_ref ? `*مرجع التحويل:* ${order.transaction_ref}` : '',
    order.phone ? `*رقم الهاتف:* ${order.phone}` : '',
    addressLine ? `*عنوان التوصيل:* ${addressLine}` : '',
    order.notes ? `*ملاحظات:* ${order.notes}` : '',
    hasCustomFigurine
      ? `\nومعايا الصورة والتسجيل الصوتي (10 ثواني) جاهزين للإرسال لتنفيذ المجسم الخاص، وفي انتظار تأكيدكم وترتيب الدفع على الطلب وشكراً جزيلاً.`
      : `\nفي انتظار تأكيدكم وترتيب الدفع على الطلب، وشكراً جزيلاً.`,
  ];

  return lines.filter(Boolean).join('\n');
}

/**
 * Customer-to-Store follow-up message on Order Confirmation or Track Order pages.
 * Strictly matches active storefront language (Arabic or English).
 */
export function buildCustomerFollowUpWhatsAppMessage(
  orderNumber: string,
  customerName?: string | null,
  storeName?: string,
  context: 'confirmation' | 'tracking' = 'confirmation',
  lang: 'ar' | 'en' = 'ar'
): string {
  const brand = normalizeSpacing(storeName || '2b SAYS') || '2b SAYS';
  const parsed = parseCustomerName(customerName);

  if (lang === 'en') {
    const nameIntro = parsed.hasName ? ` This is ${parsed.firstName}.` : '';
    if (context === 'tracking') {
      return `Hello ${brand} team,${nameIntro} I'd like to check the latest status of my order *${orderNumber}*. Thank you!`;
    }
    return `Hello ${brand} team,${nameIntro} I'd like to follow up on my order *${orderNumber}*. Thank you!`;
  }

  const nameIntro = parsed.hasName ? ` أنا ${parsed.firstName}،` : '';
  if (context === 'tracking') {
    return `أهلاً بفريق ${brand}،${nameIntro} كنت حابب أطمّن على آخر تحديث لطلبي رقم *${orderNumber}*. شكراً ليكم.`;
  }
  return `أهلاً بفريق ${brand}،${nameIntro} كنت حابب أتابع طلبي رقم *${orderNumber}*. شكراً ليكم.`;
}
