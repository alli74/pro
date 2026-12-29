import { AR_TRANSLATIONS, type TranslationKey } from './ar';
import { EN_TRANSLATIONS } from './en';

export type Lang = 'ar' | 'en';

export const TRANSLATION_DICTS: Record<Lang, Record<TranslationKey, string>> = {
  ar: AR_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};

/**
 * Interpolates {{variable}} placeholders safely.
 */
export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key) => {
    const val = params[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

/**
 * Strict translator: NEVER silently falls back to English when Arabic is selected.
 */
export function translateStrict(
  lang: Lang,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = TRANSLATION_DICTS[lang];
  const raw = dict[key];
  if (raw === undefined) {
    if (typeof console !== 'undefined' && typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
      console.warn(`[i18n] Missing translation key "${key}" for locale "${lang}"`);
    }
    return `[[${lang}:${key}]]`;
  }
  return interpolate(raw, params);
}

/**
 * Bilingual pluralization helper (supports Arabic dual & plural forms cleanly).
 */
export function pluralize(
  count: number,
  forms: {
    ar: { zero?: string; one: string; two?: string; few?: string; many: string };
    en: { zero?: string; one: string; other: string };
  },
  lang: Lang
): string {
  const n = Math.abs(Math.floor(count));
  if (lang === 'en') {
    if (n === 0 && forms.en.zero) return interpolate(forms.en.zero, { count });
    return interpolate(n === 1 ? forms.en.one : forms.en.other, { count });
  }
  if (n === 0 && forms.ar.zero) return interpolate(forms.ar.zero, { count });
  if (n === 1) return interpolate(forms.ar.one, { count });
  if (n === 2 && forms.ar.two) return interpolate(forms.ar.two, { count });
  const mod100 = n % 100;
  if (mod100 >= 3 && mod100 <= 10 && forms.ar.few) {
    return interpolate(forms.ar.few, { count });
  }
  return interpolate(forms.ar.many, { count });
}

/**
 * Locale-aware number formatter (keeps Western digits readable across Egyptian e-commerce while respecting separators).
 */
export function formatNumber(value: number, lang: Lang): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US').format(value);
}

export function formatCurrency(value: number, lang: Lang): string {
  const formatted = formatNumber(Math.round(value), lang);
  return lang === 'ar' ? `${formatted} ج.م` : `${formatted} EGP`;
}

export function formatDate(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : iso.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatDateTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : iso.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

const EXACT_SERVER_ERRORS_AR: Record<string, string> = {
  'Authentication required': 'يلزم تسجيل الدخول للمتابعة.',
  'Invalid or expired session': 'انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجددًا.',
  'Session expired. Please sign in again.': 'انتهت الجلسة. يرجى تسجيل الدخول مجددًا.',
  'Account disabled or removed': 'تم تعطيل هذا الحساب أو إزالته.',
  'Invalid email or password.': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'This staff account has been disabled.': 'تم تعطيل حساب الموظف هذا.',
  'Admin account already initialized.': 'تم إعداد حساب المدير العام مسبقًا.',
  'Please provide a valid admin email.': 'يرجى إدخال بريد إلكتروني صحيح.',
  'Password must be at least 6 characters.': 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.',
  'Password must be at least 8 characters.': 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.',
  'Password cannot exceed 128 characters.': 'لا يمكن أن تتجاوز كلمة المرور 128 حرفًا.',
  'Too many failed login attempts for this account. Please wait 10 minutes and try again.': 'تم قفل الحساب مؤقتًا بسبب تكرار محاولات الدخول الخاطئة. يرجى الانتظار 10 دقائق ثم المحاولة مجددًا.',
  'Cross-origin admin requests are not permitted.': 'غير مسموح بإرسال طلبات لوحة التحكم من نطاق خارجي.',
  'Insufficient permissions for this action': 'لا تمتلك الصلاحية اللازمة لتنفيذ هذا الإجراء.',
  'Request failed.': 'تعذر تنفيذ الطلب. يرجى المحاولة مرة أخرى.',
  'Too many requests. Please wait a moment and try again.': 'عدد المحاولات كبير جدًا. يرجى الانتظار قليلًا ثم المحاولة مجددًا.',
  'Product not found': 'المنتج غير موجود.',
  'Product not found.': 'المنتج غير موجود.',
  'Product name and SKU are required.': 'اسم المنتج وكود SKU مطلوبان.',
  'A product with this SKU already exists.': 'يوجد منتج آخر بنفس كود SKU.',
  'A product with this slug already exists.': 'يوجد منتج آخر بنفس الرابط المختصر.',
  'Valid regular price is required.': 'يرجى إدخال سعر أساسي صالح.',
  'Valid sale price is required.': 'يرجى إدخال سعر خصم صالح.',
  'Invalid sale price.': 'سعر الخصم غير صالح.',
  'Sale price cannot exceed regular price.': 'لا يمكن أن يتجاوز سعر الخصم السعر الأساسي.',
  'Valid non-negative stock quantity is required.': 'يرجى إدخال كمية مخزون صالحة (غير سالبة).',
  'Valid non-negative cost price is required.': 'يرجى إدخال تكلفة صالحة (غير سالبة).',
  'One or more product image URLs are invalid.': 'أحد روابط صور المنتج غير صالح.',
  'Category not found.': 'التصنيف غير موجود.',
  'Category name is required.': 'اسم التصنيف مطلوب.',
  'Another category already uses this URL slug.': 'يوجد تصنيف آخر يستخدم نفس الرابط المختصر.',
  'Invalid category image URL.': 'رابط صورة التصنيف غير صالح.',
  'Coupon code is required.': 'كود الكوبون مطلوب.',
  'Coupon code not found.': 'كود الخصم غير موجود.',
  'This coupon is currently inactive.': 'كود الخصم هذا غير مفعّل حاليًا.',
  'This coupon has not started yet.': 'لم يبدأ موعد تفعيل هذا الكوبون بعد.',
  'This coupon has expired.': 'انتهت صلاحية كود الخصم.',
  'This coupon has reached its usage limit.': 'تم الوصول للحد الأقصى لاستخدام هذا الكوبون.',
  'Coupon is not valid for the selected products.': 'كود الخصم لا ينطبق على المنتجات المختارة.',
  'Coupon is not valid for this product category.': 'كود الخصم لا ينطبق على هذا التصنيف.',
  'Discount value must be greater than 0.': 'قيمة الخصم يجب أن تكون أكبر من صفر.',
  'Percentage discount cannot exceed 100%.': 'لا يمكن أن تتجاوز نسبة الخصم 100%.',
  'Minimum order amount cannot be negative.': 'الحد الأدنى للطلب لا يمكن أن يكون سالبًا.',
  'Max uses must be at least 1 or left blank for unlimited.': 'الحد الأقصى للاستخدام يجب أن يكون 1 على الأقل أو يُترك فارغًا.',
  'End date cannot be earlier than start date.': 'تاريخ الانتهاء لا يمكن أن يسبق تاريخ البداية.',
  'Cart is empty.': 'سلة المشتريات فارغة.',
  'Your cart is empty.': 'سلة المشتريات فارغة.',
  'Please complete all required customer and payment fields.': 'يرجى استكمال جميع بيانات العميل وطريقة الدفع المطلوبة.',
  'Please enter a valid phone number.': 'يرجى إدخال رقم هاتف صحيح.',
  'WhatsApp ordering is currently disabled.': 'الطلب عبر واتساب متوقف مؤقتًا من الإعدادات.',
  'One or more products in your cart are no longer available.': 'أحد المنتجات في سلتك لم يعد متاحًا.',
  'Invalid cart item quantity.': 'كمية المنتج في السلة غير صالحة.',
  'Order number and phone number are required.': 'رقم الطلب ورقم الهاتف مطلوبان.',
  'No matching order found. Verify your order number and phone.': 'لم يتم العثور على طلب مطابق. يرجى التأكد من رقم الطلب ورقم الهاتف.',
  'Payment proof cannot be updated for closed or delivered orders.': 'لا يمكن تحديث إيصال الدفع لطلب مغلق أو تم تسليمه.',
  'A payment proof is already verified or pending review for this order.': 'يوجد بالفعل إيصال دفع مؤكد أو قيد المراجعة لهذا الطلب.',
  'This payment receipt file is already linked to another order. Please upload your own transfer receipt.': 'صورة الإيصال هذه مرتبطة بالفعل بطلب آخر. يرجى رفع إيصال التحويل الخاص بك.',
  'Payment for this order has already been approved.': 'تم اعتماد دفع هذا الطلب مسبقًا.',
  'Payment for this order has already been rejected.': 'تم رفض دفع هذا الطلب مسبقًا.',
  'Cannot approve or reject payment on a cancelled or refunded order.': 'لا يمكن قبول أو رفض الدفع لطلب ملغي أو مسترجع.',
  'Delivered orders are locked and can only transition to Refunded (or be overridden by Super Admin).': 'الطلبات المسلمة مقفلة ويمكن تحويلها فقط إلى «مسترجع».',
  'Cannot mark COD as settled on a cancelled or refunded order.': 'لا يمكن تسوية كاش الشحن لطلب ملغي أو مسترجع.',
  'Cannot mark an unpaid order as Refunded. Cancel the order instead.': 'لا يمكن استرداد طلب غير مدفوع. قم بإلغاء الطلب بدلًا من ذلك.',
  'This order was modified by another administrator. Please refresh and try again.': 'تم تعديل هذا الطلب بواسطة مشرف آخر. يرجى التحديث والمحاولة مجددًا.',
  'Core store policy pages cannot be deleted.': 'لا يمكن حذف صفحات سياسات المتجر الأساسية.',
  'Page title is required.': 'عنوان الصفحة مطلوب.',
  'Page not found': 'الصفحة غير موجودة.',
  'CMS page not found.': 'الصفحة غير موجودة.',
  'Please enter a valid email address.': 'يرجى إدخال بريد إلكتروني صحيح.',
  'Only JPG, PNG, and WEBP images are allowed.': 'يُسمح فقط بصور JPG و PNG و WEBP.',
  'Only JPG, PNG, WEBP, and PDF receipts are allowed.': 'يُسمح فقط بإيصالات JPG و PNG و WEBP و PDF.',
  'File exceeds 5MB limit.': 'حجم الملف يتجاوز الحد الأقصى المسموح به (5 ميجابايت).',
  'Uploaded file exceeds maximum allowed size.': 'حجم الملف المرفوع يتجاوز الحد الأقصى المسموح به.',
  'Uploaded file content does not match an allowed image format.': 'محتوى الملف لا يطابق صيغة صورة مسموحًا بها.',
  'Uploaded file content does not match an allowed receipt format (JPG, PNG, WEBP, or PDF).': 'محتوى الملف لا يطابق صيغة إيصال مسموحًا بها (JPG أو PNG أو WEBP أو PDF).',
  'Name, valid email, and password (6+ chars) are required.': 'الاسم وبريد إلكتروني صحيح وكلمة مرور (6 أحرف على الأقل) مطلوبة.',
  'Name, valid email, and password (8+ chars) are required.': 'الاسم وبريد إلكتروني صحيح وكلمة مرور (8 أحرف على الأقل) مطلوبة.',
  'A staff account with this email already exists.': 'يوجد حساب موظف آخر بنفس البريد الإلكتروني.',
  'You cannot delete your own active session account.': 'لا يمكنك حذف حسابك النشط حاليًا.',
  'Cannot delete the only active Super Admin account.': 'لا يمكن حذف حساب المدير العام النشط الوحيد.',
  'At least one active Super Admin account must remain.': 'يجب بقاء حساب مدير عام نشط واحد على الأقل.',
  'Only a Super Admin can create another Super Admin account.': 'المدير العام فقط يمكنه إنشاء حساب مدير عام آخر.',
  'Only a Super Admin can modify or assign Super Admin accounts.': 'المدير العام فقط يمكنه تعديل حسابات المدير العام.',
  'Only a Super Admin can delete a Super Admin account.': 'المدير العام فقط يمكنه حذف حساب مدير عام.',
  'You cannot grant permissions that you do not possess yourself.': 'لا يمكنك منح صلاحيات لا تمتلكها بنفسك.',
  'Please enter your name (2–80 characters).': 'يرجى إدخال اسمك (من 2 إلى 80 حرفًا).',
  'Please select an avatar character.': 'يرجى اختيار شخصية رمزية (Avatar).',
  'Please select a star rating between 1 and 5.': 'يرجى اختيار تقييم من 1 إلى 5 نجوم.',
  'Please write your review (5–1500 characters).': 'يرجى كتابة تقييمك (من 5 إلى 1500 حرف).',
  'Accent color must be a valid 6-digit hex color (e.g. #EC4858).': 'اللون المميز يجب أن يكون بصيغة Hex صحيحة من 6 خانات (مثل #EC4858).',
  'Invalid store logo image URL.': 'رابط شعار المتجر غير صالح.',
  'Invalid SEO social image URL.': 'رابط صورة المشاركة الاجتماعية غير صالح.',
  'Invalid homepage section image URL.': 'رابط صورة القسم في الصفحة الرئيسية غير صالح.',
  'Invalid hero image URL.': 'رابط صورة الغلاف غير صالح.',
  'Social links must be valid http:// or https:// web addresses.': 'روابط التواصل يجب أن تكون عناوين ويب صالحة تبدأ بـ https:// أو http://.',
};

/**
 * Translates backend API errors cleanly into Arabic when lang === 'ar',
 * preserving already-Arabic strings and English messages in English mode.
 */
export function translateServerError(rawMessage: string | null | undefined, lang: Lang): string {
  const msg = String(rawMessage || '').trim();
  if (!msg) return translateStrict(lang, 'errors.requestFailed');
  if (lang === 'en') return msg;
  if (/[\u0600-\u06FF]/.test(msg)) return msg;

  const exact = EXACT_SERVER_ERRORS_AR[msg];
  if (exact) return exact;

  // Dynamic pattern translations
  const stockMatch = msg.match(/^Insufficient stock for "(.+)"\. Available: (\d+)\.$/i);
  if (stockMatch) {
    return `الكمية المطلوبة غير متوفرة للمنتج «${stockMatch[1]}». المتاح حاليًا: ${stockMatch[2]}.`;
  }
  const minOrderMatch = msg.match(/^Minimum order amount of ([\d,]+) EGP required\.$/i);
  if (minOrderMatch) {
    return `الحد الأدنى للطلب لاستخدام هذا الكوبون هو ${minOrderMatch[1]} ج.م.`;
  }
  const roleAssignedMatch = msg.match(/^Cannot delete role "(.+)" while (\d+) team member\(s\) are assigned to it\.$/i);
  if (roleAssignedMatch) {
    return `لا يمكن حذف الدور «${roleAssignedMatch[1]}» لوجود ${roleAssignedMatch[2]} موظف مرتبط به.`;
  }
  const socialLinkMatch = msg.match(/^Invalid (instagram|facebook|tiktok) (link|handle)/i);
  if (socialLinkMatch) {
    const plat = socialLinkMatch[1] === 'instagram' ? 'إنستجرام' : socialLinkMatch[1] === 'facebook' ? 'فيسبوك' : 'تيك توك';
    return `رابط ${plat} غير صالح. استخدم رابط https://... أو @username.`;
  }
  if (/^Permission denied:/i.test(msg) || /Permission .* is required/i.test(msg)) {
    return 'لا تمتلك الصلاحية اللازمة لتنفيذ هذا الإجراء.';
  }
  if (/^Invalid URL in /i.test(msg)) {
    return 'الرابط المدخل غير صالح. استخدم مسارًا داخليًا مثل /shop أو كلمة whatsapp أو رابط https://.';
  }
  const refundExceedMatch = msg.match(/^Refund amount \(([\d.]+) EGP\) cannot exceed confirmed paid amount \(([\d.]+) EGP\)\.$/i);
  if (refundExceedMatch) {
    return `مبلغ الاسترداد (${refundExceedMatch[1]} ج.م) لا يمكن أن يتجاوز المبلغ المدفوع المؤكد (${refundExceedMatch[2]} ج.م).`;
  }
  const dupRefundMatch = msg.match(/^A refund of ([\d.]+) EGP has already been executed/i);
  if (dupRefundMatch) {
    return `تم تنفيذ استرداد بقيمة ${dupRefundMatch[1]} ج.م لهذا الطلب مسبقًا.`;
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
    return 'تعذر الاتصال بالخادم. يرجى التحقق من الاتصال والمحاولة مرة أخرى.';
  }
  // Never leak raw unmapped English server errors into the Arabic UI
  return translateStrict('ar', 'errors.requestFailed');
}
