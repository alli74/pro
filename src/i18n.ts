export type Lang = 'ar' | 'en';

export const GOVERNORATE_LABELS: Record<string, { ar: string; en: string }> = {
  Cairo: { ar: 'القاهرة', en: 'Cairo' },
  Giza: { ar: 'الجيزة', en: 'Giza' },
  Alexandria: { ar: 'الإسكندرية', en: 'Alexandria' },
  Qalyubia: { ar: 'القليوبية', en: 'Qalyubia' },
  Sharqia: { ar: 'الشرقية', en: 'Sharqia' },
  Dakahlia: { ar: 'الدقهلية', en: 'Dakahlia' },
  Gharbia: { ar: 'الغربية', en: 'Gharbia' },
  Monufia: { ar: 'المنوفية', en: 'Monufia' },
  Beheira: { ar: 'البحيرة', en: 'Beheira' },
  'Kafr El Sheikh': { ar: 'كفر الشيخ', en: 'Kafr El Sheikh' },
  Damietta: { ar: 'دمياط', en: 'Damietta' },
  'Port Said': { ar: 'بورسعيد', en: 'Port Said' },
  Suez: { ar: 'السويس', en: 'Suez' },
  Ismailia: { ar: 'الإسماعيلية', en: 'Ismailia' },
  Fayoum: { ar: 'الفيوم', en: 'Fayoum' },
  'Beni Suef': { ar: 'بني سويف', en: 'Beni Suef' },
  Minya: { ar: 'المنيا', en: 'Minya' },
  Assiut: { ar: 'أسيوط', en: 'Assiut' },
  Sohag: { ar: 'سوهاج', en: 'Sohag' },
  Qena: { ar: 'قنا', en: 'Qena' },
  Luxor: { ar: 'الأقصر', en: 'Luxor' },
  Aswan: { ar: 'أسوان', en: 'Aswan' },
  'Red Sea': { ar: 'البحر الأحمر', en: 'Red Sea' },
  Matrouh: { ar: 'مطروح', en: 'Matrouh' },
  'South Sinai': { ar: 'جنوب سيناء', en: 'South Sinai' },
  'North Sinai': { ar: 'شمال سيناء', en: 'North Sinai' },
  'New Valley': { ar: 'الوادي الجديد', en: 'New Valley' },
};

export function getGovernorateLabel(key: string, lang: Lang): string {
  return GOVERNORATE_LABELS[key]?.[lang] || key;
}

const ORDER_STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  new: { ar: 'تم استلام الطلب', en: 'Order Received' },
  pending_payment: { ar: 'بانتظار الدفع', en: 'Pending Payment' },
  payment_pending_verification: { ar: 'بانتظار مراجعة التحويل', en: 'Payment Pending Verification' },
  paid: { ar: 'تم تأكيد الطلب', en: 'Order Confirmed' },
  processing: { ar: 'جاري التنفيذ والتجهيز', en: 'In Studio Production' },
  ready_for_shipping: { ar: 'تم التجهيز والتغليف', en: 'Packed & Inspected' },
  shipped: { ar: 'تم التسليم لشركة الشحن', en: 'Handed Over to Carrier' },
  out_for_delivery: { ar: 'تم التسليم لشركة الشحن', en: 'Handed Over to Carrier' },
  delivered: { ar: 'مكتمل (تم الاستلام)', en: 'Completed (Delivered)' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
  refunded: { ar: 'مسترجع', en: 'Refunded' },
};

const PAYMENT_STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  pending: { ar: 'معلق', en: 'Pending' },
  pending_verification: { ar: 'بانتظار المراجعة', en: 'Pending Verification' },
  paid: { ar: 'تم التأكيد', en: 'Paid' },
  rejected: { ar: 'مرفوض', en: 'Rejected' },
  refunded: { ar: 'مسترجع', en: 'Refunded' },
};

export function getOrderStatusLabel(status: string, lang: Lang): string {
  return ORDER_STATUS_LABELS[status]?.[lang] || status.replace(/_/g, ' ');
}

export function getPaymentStatusLabel(status: string, lang: Lang): string {
  return PAYMENT_STATUS_LABELS[status]?.[lang] || status.replace(/_/g, ' ');
}

export const TRANSLATIONS = {
  ar: {
    langSwitchBtn: 'EN',
    langSwitchAria: 'التبديل إلى اللغة الإنجليزية',
    currency: 'ج.م',
    unableToLoadStore: 'تعذر تحميل بيانات المتجر',
    retry: 'إعادة المحاولة',
    navHome: 'الرئيسية',
    navShop: 'المنتجات',
    navNewArrivals: 'وصل حديثًا',
    navBestSellers: 'الأكثر مبيعًا',
    navAbout: 'من نحن',
    navTrackOrder: 'تتبع الطلب',
    navWishlist: 'المفضلة',
    navCategories: 'الأقسام',
    navAdmin: 'الإدارة',
    cart: 'السلة',
    searchPlaceholder: 'ابحث بالاسم أو الكود',
    searchBtn: 'بحث',
    demoNotice: 'المنتجات المعروضة حاليًا نماذج أولية يمكن تعديلها أو حذفها من لوحة التحكم.',
    viewAllCatalog: 'تصفح كل المنتجات',
    explore: 'استكشف',
    shopNew: 'أحدث الإصدارات',
    viewBestSellers: 'عرض الأكثر مبيعًا',
    shopAll: 'كل المنتجات',
    subscribeBtn: 'اشترك',
    subscribing: 'جارٍ الاشتراك...',
    joined: 'تم الاشتراك',
    newsletterSuccess: 'تم تسجيل بريدك الإلكتروني في قائمة الإصدارات الجديدة.',
    newsletterFail: 'تعذر إتمام الاشتراك حاليًا. يرجى المحاولة مجددًا.',
    emailPlaceholder: 'أدخل بريدك الإلكتروني',
    add: 'أضف للسلة',
    soldOut: 'نفدت الكمية',
    savePct: 'خصم',
    statusOutOfStock: 'غير متوفر',
    statusLimited: 'كمية محدودة',
    statusBestSeller: 'الأكثر مبيعًا',
    statusNewArrival: 'جديد',
    statusDemo: 'نموذج تجريبي',
    collectibleFallback: 'مجسم',
    addedToCartTitle: 'تمت الإضافة إلى السلة',
    viewCartBtn: 'عرض السلة',
    addedToCartPrefix: 'تمت إضافة',
    addedToCartSuffix: 'إلى السلة.',
    outOfStockError: 'هذه القطعة غير متوفرة حاليًا.',
    removedFromWishlist: 'تمت الإزالة من المفضلة.',
    savedToWishlist: 'تم الحفظ في المفضلة.',
    catalogTitle: 'كل المنتجات',
    catalogCrumb: 'المتجر',
    showingResults: 'عرض',
    editionsSingular: 'قطعة',
    editionsPlural: 'قطع',
    filters: 'تصفية',
    filterCatalog: 'تصفية المنتجات',
    searchCatalogLabel: 'بحث في المتجر',
    searchInputPlaceholder: 'الاسم أو الكود',
    categoryLabel: 'التصنيف',
    allCollections: 'كل التصنيفات',
    priceRangeLabel: 'نطاق السعر (ج.م)',
    minPrice: 'من',
    maxPrice: 'إلى',
    highlightsLabel: 'حالة المنتج',
    inStockOnly: 'المتوفر فقط',
    newArrivalsFilter: 'وصل حديثًا',
    bestSellersFilter: 'الأكثر مبيعًا',
    onSaleFilter: 'عروض وخصومات',
    resetFilters: 'إعادة ضبط الفلاتر',
    sortNewest: 'الترتيب: الأحدث',
    sortOldest: 'الترتيب: الأقدم',
    sortPriceAsc: 'السعر: من الأقل إلى الأعلى',
    sortPriceDesc: 'السعر: من الأعلى إلى الأقل',
    sortBestSelling: 'الأكثر مبيعًا',
    sortPopular: 'الأكثر مشاهدة',
    noProductsFound: 'لا توجد قطع مطابقة لبحثك',
    noProductsSub: 'جرّب تعديل الفلاتر أو مسح البحث لعرض باقي التشكيلة.',
    productNotFound: 'المنتج غير متوفر',
    productNotFoundSub: 'قد يكون هذا المنتج مخفيًا أو لم يعد متاحًا في المتجر.',
    backToCatalog: 'العودة إلى المتجر',
    inStockCount: 'متوفر في المخزون',
    availableUnit: 'قطعة',
    lowStockLeft: 'الكمية المتبقية:',
    addToCart: 'إضافة إلى السلة',
    buyNow: 'اشترِ الآن',
    askWhatsapp: 'استفسر عبر واتساب',
    deliveryEstimateDefault: 'تُصنع خصيصًا وتصلك خلال 8 إلى 10 أيام عمل',
    deliveryWindowLabel: 'مدة التوصيل:',
    trustVerification: 'تأكيد الطلب والدفع مباشرة عبر واتساب',
    tabDescription: 'التفاصيل',
    tabSpecs: 'المواصفات',
    tabShipping: 'الشحن والاسترجاع',
    tagsLabel: 'الوسوم:',
    dimensionsLabel: 'الأبعاد',
    materialsLabel: 'الخامات',
    careLabel: 'العناية بالقطعة',
    freeShippingLabel: 'الشحن المجاني:',
    freeShippingRulePrefix: 'الطلبات التي تتجاوز',
    freeShippingRuleSuffix: 'تحصل على شحن مجاني تلقائيًا لجميع المحافظات.',
    collectorProtectionLabel: 'ضمان الاستلام:',
    collectorProtectionText: 'تُغلف كل قطعة بعناية لحمايتها أثناء الشحن. في حال وجود أي تلف عند الاستلام، تواصل معنا عبر واتساب خلال 48 ساعة.',
    youMayAlsoLike: 'قد يعجبك أيضًا',
    shoppingCartTitle: 'سلة المشتريات',
    cartEmptyTitle: 'سلة المشتريات فارغة',
    cartEmptySub: 'أضف المجسمات أو الميداليات التي تفضلها لتبدأ طلبك.',
    browseCatalogBtn: 'تصفح المنتجات',
    freeShippingUnlocked: 'طلبك مؤهل للشحن المجاني.',
    addMoreForFreePrefix: 'أضف منتجات بقيمة',
    addMoreForFreeSuffix: 'للحصول على شحن مجاني.',
    subtotalLabel: 'المجموع الفرعي',
    shippingNoteAtCheckout: 'تُحسب تكلفة الشحن حسب المحافظة وتُطبق أكواد الخصم في صفحة الدفع.',
    proceedCheckout: 'إتمام الطلب',
    eachLabel: 'للقطعة',
    checkoutTitle: 'إتمام الطلب',
    checkoutSub: 'أكمل طلبك في خطوة واحدة دون الحاجة لإنشاء حساب.',
    step1Title: '1. بيانات العميل والعنوان',
    fullNameLabel: 'الاسم بالكامل *',
    fullNamePlaceholder: 'مثال: عمر خالد',
    phoneLabel: 'رقم الهاتف *',
    whatsappLabel: 'رقم الواتساب',
    whatsappPlaceholder: 'نفس رقم الهاتف إذا تُرك فارغًا',
    governorateLabel: 'المحافظة *',
    cityLabel: 'المدينة أو المنطقة *',
    cityPlaceholder: 'مثال: مدينة نصر أو التجمع',
    addressLabel: 'العنوان بالتفصيل *',
    addressPlaceholder: 'الشارع، رقم العمارة، الدور، الشقة',
    notesLabel: 'ملاحظات إضافية (اختياري)',
    notesPlaceholder: 'أوقات التوصيل المفضلة أو علامة مميزة',
    step2Title: '2. التأكيد والدفع عبر واتساب',
    instapayTitle: 'تحويل إنستاباي (InstaPay)',
    instapaySub: 'حوّل المبلغ وارفع صورة الإيصال للمراجعة',
    whatsappOrderTitle: 'الطلب والدفع عبر واتساب',
    whatsappOrderSub: 'إرسال تفاصيل الطلب وترتيب الدفع مباشرة على واتساب',
    transferExactAmount: 'المبلغ المطلوب تحويله عبر إنستاباي',
    accountHolderLabel: 'اسم صاحب الحساب',
    instapayNumberLabel: 'رقم الهاتف المسجل على إنستاباي',
    copyNumber: 'نسخ الرقم',
    copied: 'تم النسخ',
    numberCopiedToast: 'تم نسخ رقم إنستاباي.',
    copyManuallyToast: 'انسخ الرقم يدويًا:',
    instapayInstruction: 'يرجى تحويل المبلغ الموضح أعلاه إلى الحساب المذكور، ثم إدخال رقم العملية أو رفع صورة التحويل. يُسجل الطلب بحالة بانتظار المراجعة حتى تأكيد الاستلام.',
    transactionRefLabel: 'رقم العملية أو المرجع',
    uploadProofLabel: 'رفع صورة إثبات التحويل',
    chooseImage: 'اختر صورة',
    uploading: 'جارٍ الرفع...',
    proofUploaded: 'تم رفع الإثبات',
    proofUploadedToast: 'تم رفع صورة التحويل بنجاح.',
    proofAttached: 'تم إرفاق صورة التحويل',
    removeBtn: 'حذف',
    whatsappMethodTitle: 'الدفع والتأكيد عبر واتساب فقط',
    whatsappMethodDesc: 'لا يوجد دفع إلكتروني داخل الموقع. عند تأكيد الطلب يُحفظ رقم طلبك في النظام وتُفتح محادثة واتساب برسالة جاهزة لتأكيد تفاصيل الطلب وترتيب الدفع مباشرة مع فريقنا.',
    enterInstapayRefError: 'يرجى إدخال رقم عملية إنستاباي أو رفع صورة التحويل.',
    whatsappOpenHint: 'تم حفظ طلبك. اضغط على زر واتساب لإرسال التفاصيل.',
    orderSummaryTitle: 'ملخص الطلب',
    qtyShort: 'الكمية',
    discountCouponLabel: 'كود الخصم',
    couponPlaceholder: 'أدخل الكود مثل PLAY10',
    applyCoupon: 'تطبيق',
    appliedCouponText: 'الكود المطبق:',
    couponAppliedToast: 'تم تطبيق كود الخصم.',
    productsSubtotal: 'إجمالي المنتجات',
    couponDiscount: 'قيمة الخصم',
    shippingLabel: 'الشحن',
    freeLabel: 'مجاني',
    totalAmountLabel: 'الإجمالي المطلوب',
    submitInstapayOrder: 'إرسال الطلب للمراجعة',
    submitWhatsappOrder: 'تأكيد الطلب وفتح واتساب',
    processingOrder: 'جارٍ تسجيل الطلب...',
    serverVerifiedNote: 'يتم التحقق من الأسعار والتوفر تلقائيًا عند تسجيل الطلب.',
    orderRefPrefix: 'رقم الطلب:',
    orderPendingTitle: 'تم استلام طلبك وجارٍ مراجعة التحويل',
    orderRecordedTitle: 'تم تسجيل طلبك بنجاح',
    orderPendingDesc: 'سيراجع فريقنا بيانات التحويل لتأكيد الدفع والبدء في تجهيز طلبك.',
    orderRecordedDesc: 'تم حفظ طلبك بنجاح. يمكنك متابعة التفاصيل أو مراسلتنا عبر واتساب من الزر أدناه.',
    customerLabel: 'العميل',
    deliveryAddressLabel: 'عنوان التوصيل',
    paymentMethodLabel: 'طريقة الدفع',
    orderStatusLabel: 'حالة الطلب',
    itemsOrderedTitle: 'المنتجات المطلوبة',
    followUpWhatsapp: 'متابعة الطلب عبر واتساب',
    continueShopping: 'متابعة التسوق',
    trackTitle: 'تتبع طلبك',
    trackSub: 'أدخل رقم الطلب ورقم الهاتف المستخدم عند الشراء.',
    orderIdPlaceholder: 'رقم الطلب مثل 2BS-26123456',
    phonePlaceholder: 'رقم الهاتف',
    checkStatusBtn: 'عرض حالة الطلب',
    checkingStatus: 'جارٍ البحث...',
    statusPrefix: 'الحالة:',
    totalShortLabel: 'الإجمالي',
    paymentPrefix: 'الدفع:',
    destinationPrefix: 'العنوان:',
    wishlistTitle: 'قائمة المفضلة',
    savedItemsCount: 'قطعة محفوظة',
    wishlistEmptyTitle: 'قائمة المفضلة فارغة',
    wishlistEmptySub: 'اضغط على أيقونة القلب في أي قطعة لحفظها والرجوع إليها لاحقًا.',
    pageNotFound: 'الصفحة غير موجودة',
    backHome: 'العودة إلى الرئيسية',
    footerCollections: 'الأقسام',
    footerCare: 'خدمة العملاء',
    footerAboutTitle: 'عن 2b SAYS',
    footerTrack: 'تتبع الطلب',
    footerShipping: 'الشحن والتوصيل',
    footerReturns: 'الاستبدال والاسترجاع',
    footerContact: 'تواصل معنا',
    footerAbout: 'من نحن',
    footerPrivacy: 'سياسة الخصوصية',
    footerTerms: 'الشروط والأحكام',
    footerWhatsappBtn: 'تواصل عبر واتساب',
    footerDescDefault: 'مجسمات مصرية مرسومة يدويًا بالصوت وميداليات ثلاثية الأبعاد، تُصنع خصيصًا عند الطلب.',
    allRights: 'جميع الحقوق محفوظة.',
    adminTitle: 'إدارة 2b SAYS',
    adminSub: 'لوحة التحكم',
    adminSignOut: 'تسجيل الخروج',
    adminViewStore: 'عرض المتجر',
    adminOverview: 'نظرة عامة',
    adminOrders: 'الطلبات',
    adminTracking: 'تتبع الطلبات',
    adminProducts: 'المنتجات',
    adminReviews: 'تقييمات المنتجات',
    adminCategories: 'التصنيفات',
    adminInventory: 'المخزون',
    adminCustomers: 'العملاء',
    adminCoupons: 'العروض والكوبونات',
    adminHomepage: 'تعديل الرئيسية',
    adminCms: 'صفحات المحتوى',
    adminFinance: 'الإدارة المالية',
    adminReports: 'التقارير والتصدير',
    adminSettings: 'إعدادات المتجر',
    adminUsers: 'المستخدمون والصلاحيات',
    adminNotifications: 'الإشعارات',
    adminMarkAllRead: 'تحديد الكل كمقروء',
    adminNoNotifications: 'لا توجد إشعارات جديدة.',
    adminSecurityCheck: 'جارٍ التحقق من حالة الأمان...',
    adminFirstSetupNotice: 'إعداد الأمان لأول مرة: أنشئ حساب المدير العام الرئيسي لمتجر 2b SAYS.',
    adminNameLabel: 'اسم المسؤول',
    adminEmailLabel: 'البريد الإلكتروني',
    adminPasswordLabel: 'كلمة المرور (6 أحرف على الأقل)',
    adminPasscodeLabel: 'كلمة المرور أو رمز الدخول',
    adminClaimBtn: 'إنشاء حساب المدير العام',
    adminClaimingBtn: 'جارٍ إنشاء الحساب...',
    adminEnvPasscodeHint: 'سجل الدخول ببريد الإدارة وكلمة المرور أو برمز الدخول المخصص للخادم.',
    adminSignInBtn: 'دخول لوحة التحكم',
    adminSigningInBtn: 'جارٍ تسجيل الدخول...',
    adminBackStore: 'العودة إلى متجر 2b SAYS',
    trackStepReceived: 'استلام الطلب',
    trackStepConfirmed: 'تأكيد الطلب',
    trackStepProcessing: 'جاري التنفيذ',
    trackStepPrepared: 'التغليف والمراجعة',
    trackStepShipped: 'التسليم لشركة الشحن',
    trackStepDelivered: 'تم التوصيل',
    trackStudioBadge: 'مراحل تجهيز الاستوديو',
    trackHandoverKicker: 'المرحلة النهائية من الاستوديو',
    trackHandoverTitle: 'تم تسليم طلبك لشركة الشحن',
    trackHandoverWithCodeSub: 'تم الانتهاء من تجهيز وتغليف طلبك وتسليمه بنجاح — وهذا هو رقم شحنتك:',
    trackHandoverNoCodeSub: 'تم الانتهاء من تجهيز وتغليف طلبك وتسليمه لشركة الشحن بنجاح. سيتواصل معك مندوب التوصيل هاتفياً لتنسيق موعد الاستلام.',
    trackHandoverFooterNote: 'أصبح طلبك الآن بعهدة شركة الشحن، وسيتواصل معك المندوب هاتفياً قبل الوصول.',
    trackCarrierLabel: 'شركة الشحن',
    trackWaybillLabel: 'رقم شحنتك',
    trackUpdateNoteLabel: 'ملاحظة من الاستوديو',
    trackTimelineTitle: 'سجل مراحل الطلب',
    trackOrderDateLabel: 'تاريخ الطلب',
    trackCopyCode: 'نسخ الرقم',
    trackCodeCopied: 'تم نسخ رقم الشحنة.',
    trackNeedHelp: 'هل لديك استفسار عن طلبك؟',
    trackThisOrderBtn: 'تتبع حالة الطلب',
    customOrderHint: 'تُصنع خصيصًا خلال 8 إلى 10 أيام عمل بديبوزيت 50%.',
    customNoticeKicker: 'صناعة خاصة',
    customNoticeTitle: 'قبل المتابعة',
    customNoticeBody: 'تُصنع كل قطعة خصيصًا عند الطلب وتصل خلال 8 إلى 10 أيام عمل. نبدأ التنفيذ فور تأكيد ديبوزيت 50%، ويُسدد الباقي عند الاستلام.',
    customNoticePoint1Title: 'تصنيع خاص حسب طلبك',
    customNoticePoint1Desc: 'تُجهز كل قطعة وتُلوّن يدويًا بعناية.',
    customNoticePoint2Title: 'بصوتك الشخصي',
    customNoticePoint2Desc: 'نضيف تسجيلك الصوتي (10 ثواني فقط) بصوت واضح داخل القاعدة البلاستيكية الصوتية.',
    customNoticePoint3Title: 'ديبوزيت 50% لبدء التنفيذ',
    customNoticePoint3Desc: 'نصف المبلغ عند التأكيد والباقي عند الاستلام.',
    customNoticeDepositLabel: 'المقدم لبدء الطلب (50%)',
    customNoticeRemainingLabel: 'المتبقي عند الاستلام (50%)',
    customNoticeTotalLabel: 'إجمالي الطلب',
    customNoticeContinueWa: 'المتابعة إلى واتساب',
    customNoticeConfirmOrder: 'تأكيد الطلب الآن',
    customNoticeBack: 'رجوع',
    checkoutDepositTitle: 'صناعة خاصة بصوتك وديبوزيت 50%',
    checkoutDepositSub: 'يبدأ التنفيذ فور تأكيد ديبوزيت 50%.',
    instapayDepositOption: 'المقدم المطلوب لبدء التنفيذ (50%)',
    instapayFullTotalOption: 'أو إجمالي الطلب بالكامل',
    instapayDepositHint: 'يمكنك تحويل قيمة الديبوزيت (50%) أو المبلغ كاملًا عبر إنستاباي لبدء تنفيذ طلبك.',
    whatsappReadyToSendBtn: 'إرسال الطلب عبر واتساب',
    searchSuggestionsTitle: 'اقتراحات البحث',
    searchProductsTitle: 'المنتجات المقترحة',
    searchTrendingTitle: 'عمليات بحث رائجة',
    searchRecentTitle: 'بحثت عنه مؤخرًا',
    searchClearRecent: 'مسح السجل',
    searchQuickCollections: 'أقسام سريعة',
    searchViewAllResults: 'عرض كل النتائج في المتجر',
    searchNoResultsTitle: 'لا توجد نتائج مطابقة',
    searchNoResultsSub: 'جرّب كلمة أخرى أو اختر من الاقتراحات الجاهزة.',
    searchMatchesCount: 'نتائج مطابقة',
    searchShortcutHint: 'اضغط Enter لعرض الكل أو Esc للإغلاق',
    searchTabCompleteHint: 'Tab للإكمال',
    searchQuickAdd: 'أضف',
    reportModalTitle: 'تقرير تفاصيل الطلب والباركود (PDF)',
    reportBtnLabel: 'تقرير PDF وباركود',
    reportDownloadPdf: 'تحميل ملف PDF',
    reportGeneratingPdf: 'جارٍ تجهيز PDF...',
    reportPrintBtn: 'طباعة مباشرة',
    reportSendStoreWa: 'تصدير PDF وإرسال لواتساب المتجر',
    reportSendCustomerWa: 'تصدير PDF وإرسال لواتساب العميل',
    reportQrHint: 'امسح الكود لعرض تفاصيل الطلب والتتبع',
    reportBarcodeHint: 'باركود رقم الطلب',
    reportOfficialLabel: 'تقرير تفاصيل الطلب الرسمي',
    reportCustomerSection: 'بيانات العميل والتوصيل',
    reportOrderSection: 'بيانات الطلب والشحن',
    reportItemsSection: 'تفاصيل المنتجات المطلوبة',
    reportItemCol: 'المنتج والمواصفة',
    reportPriceCol: 'سعر الوحدة',
    reportQtyCol: 'الكمية',
    reportTotalCol: 'الإجمالي',
    reportSignatureStudio: 'تأكيد التجهيز والمراجعة',
    reportSignatureCourier: 'توقيع شركة الشحن',
    reportPdfReadyToast: 'تم تحميل تقرير الطلب بنجاح.',
    copyOrderNumber: 'نسخ رقم الطلب',
    orderNumberCopied: 'تم نسخ رقم الطلب.',
    pdfArrivedBadge: 'تم استلام PDF',
    paymentPlanTitle: 'اختر خطة الدفع المناسبة لك',
    paymentPlanDepositTitle: 'دفع ديبوزيت 50%',
    paymentPlanDepositSub: 'لبدء التصنيع بصوتك، ويسدد الباقي عند الاستلام',
    paymentPlanFullTitle: 'دفع المبلغ كاملًا (100%)',
    paymentPlanFullSub: 'سداد الإجمالي الآن دون أي مبلغ متبقٍ عند الاستلام',
    amountDueNowLabel: 'المطلوب دفعه الآن',
    remainingOnDeliveryZero: 'مدفوع بالكامل',
    instapayFullHint: 'حوّل إجمالي الطلب عبر إنستاباي لبدء التصنيع مباشرة دون أي مبلغ متبقٍ عند الاستلام.',
    checkoutPaymentPlanNote: 'اختر خطة الدفع المناسبة لك وسيتم ترتيب السداد مباشرة مع فريقنا عبر واتساب.',
    deleteOrderBtn: 'حذف',
    deleteOrderConfirmTitle: 'حذف الطلب نهائيًا (للمالك فقط)',
    deleteIncompleteDesc: 'سيتم حذف هذا الطلب غير المكتمل نهائيًا من النظام وإعادة الكميات إلى المخزون.',
    deleteCompletedTestDesc: 'هذا الطلب مكتمل. إذا كنت أنشأته للتجربة فقط، أكد أدناه لحذفه نهائيًا.',
    confirmIsTestOrderLabel: 'أؤكد أنني أنشأت هذا الطلب للتجربة وأريد حذفه نهائيًا',
    confirmDeleteAction: 'نعم، احذف نهائيًا',
    orderDeletedToast: 'تم حذف الطلب نهائيًا وإرجاع المخزون.',
    filterIncompleteOrders: 'غير مكتملة أو بانتظار التأكيد',
    instapayScanOrOpen: 'تحويل سريع بالباركود أو الرابط المباشر',
    instapayHandleLabel: 'عنوان الدفع (IPA)',
    instapayOpenLinkBtn: 'الدفع مباشرة عبر InstaPay',
    instapayCopyHandleBtn: 'نسخ العنوان',
    instapayHandleCopiedToast: 'تم نسخ عنوان إنستاباي.',
    instapayQrHint: 'امسح الكود من تطبيق InstaPay أو اضغط على زر الدفع المباشر للتحويل فورًا.',
  },
  en: {
    langSwitchBtn: 'عربي',
    langSwitchAria: 'Switch to Arabic',
    currency: 'EGP',
    unableToLoadStore: 'Unable to load storefront',
    retry: 'Retry',
    navHome: 'Home',
    navShop: 'Shop',
    navNewArrivals: 'New Arrivals',
    navBestSellers: 'Best Sellers',
    navAbout: 'About',
    navTrackOrder: 'Track Order',
    navWishlist: 'Wishlist',
    navCategories: 'Categories',
    navAdmin: 'Admin',
    cart: 'Cart',
    searchPlaceholder: 'Search by name or SKU',
    searchBtn: 'Search',
    demoNotice: 'Items marked Demo Preview are sample entries and can be edited or removed anytime from the Admin Dashboard.',
    viewAllCatalog: 'View All Pieces',
    explore: 'Explore',
    shopNew: 'Shop New',
    viewBestSellers: 'View Best Sellers',
    shopAll: 'Shop All',
    subscribeBtn: 'Subscribe',
    subscribing: 'Joining...',
    joined: 'Joined',
    newsletterSuccess: 'You are subscribed to new release alerts.',
    newsletterFail: 'Could not complete your subscription. Please try again.',
    emailPlaceholder: 'Enter your email address',
    add: 'Add',
    soldOut: 'Sold Out',
    savePct: 'Save',
    statusOutOfStock: 'Out of Stock',
    statusLimited: 'Limited Stock',
    statusBestSeller: 'Best Seller',
    statusNewArrival: 'New Arrival',
    statusDemo: 'Demo Preview',
    collectibleFallback: 'Figurine',
    addedToCartTitle: 'Added to cart',
    viewCartBtn: 'View Cart',
    addedToCartPrefix: 'Added',
    addedToCartSuffix: 'to cart.',
    outOfStockError: 'This piece is currently out of stock.',
    removedFromWishlist: 'Removed from wishlist.',
    savedToWishlist: 'Saved to wishlist.',
    catalogTitle: 'All Pieces',
    catalogCrumb: 'Shop',
    showingResults: 'Showing',
    editionsSingular: 'piece',
    editionsPlural: 'pieces',
    filters: 'Filters',
    filterCatalog: 'Filter Pieces',
    searchCatalogLabel: 'Search Store',
    searchInputPlaceholder: 'Name, SKU, or tag',
    categoryLabel: 'Category',
    allCollections: 'All Collections',
    priceRangeLabel: 'Price Range (EGP)',
    minPrice: 'Min',
    maxPrice: 'Max',
    highlightsLabel: 'Highlights',
    inStockOnly: 'In Stock Only',
    newArrivalsFilter: 'New Arrivals',
    bestSellersFilter: 'Best Sellers',
    onSaleFilter: 'On Sale',
    resetFilters: 'Reset Filters',
    sortNewest: 'Sort: Newest',
    sortOldest: 'Sort: Oldest',
    sortPriceAsc: 'Price: Low to High',
    sortPriceDesc: 'Price: High to Low',
    sortBestSelling: 'Best Selling',
    sortPopular: 'Most Popular',
    noProductsFound: 'No matching pieces found',
    noProductsSub: 'Try adjusting your filters or clearing your search to view more pieces.',
    productNotFound: 'Piece not found',
    productNotFoundSub: 'This piece is no longer available in the store.',
    backToCatalog: 'Back to Shop',
    inStockCount: 'In Stock',
    availableUnit: 'available',
    lowStockLeft: 'Only left in stock:',
    addToCart: 'Add to Cart',
    buyNow: 'Buy Now',
    askWhatsapp: 'Ask on WhatsApp',
    deliveryEstimateDefault: 'Made to order. Delivered in 8 to 10 business days.',
    deliveryWindowLabel: 'Delivery:',
    trustVerification: 'Direct order confirmation and payment via WhatsApp',
    tabDescription: 'Details',
    tabSpecs: 'Specifications',
    tabShipping: 'Shipping & Returns',
    tagsLabel: 'Tags:',
    dimensionsLabel: 'Dimensions',
    materialsLabel: 'Materials',
    careLabel: 'Care',
    freeShippingLabel: 'Free Shipping:',
    freeShippingRulePrefix: 'Orders over',
    freeShippingRuleSuffix: 'qualify automatically for free nationwide shipping.',
    collectorProtectionLabel: 'Delivery Protection:',
    collectorProtectionText: 'Every piece is packed in fitted protective foam. Report any transit damage within 48 hours on WhatsApp for a prompt replacement.',
    youMayAlsoLike: 'You May Also Like',
    shoppingCartTitle: 'Shopping Cart',
    cartEmptyTitle: 'Your cart is empty',
    cartEmptySub: 'Add a figurine or keychain to begin your order.',
    browseCatalogBtn: 'Browse Pieces',
    freeShippingUnlocked: 'Your order qualifies for free shipping across Egypt.',
    addMoreForFreePrefix: 'Add',
    addMoreForFreeSuffix: 'more for free shipping.',
    subtotalLabel: 'Subtotal',
    shippingNoteAtCheckout: 'Shipping rates by governorate and promo codes are calculated at checkout.',
    proceedCheckout: 'Proceed to Checkout',
    eachLabel: 'each',
    checkoutTitle: 'Checkout',
    checkoutSub: 'Complete your order in one step, with no account needed.',
    step1Title: '1. Shipping & Contact Details',
    fullNameLabel: 'Full Name *',
    fullNamePlaceholder: 'e.g. Omar Khaled',
    phoneLabel: 'Phone Number *',
    whatsappLabel: 'WhatsApp Number',
    whatsappPlaceholder: 'Same as phone if left blank',
    governorateLabel: 'Governorate *',
    cityLabel: 'City or Area *',
    cityPlaceholder: 'e.g. New Cairo or Nasr City',
    addressLabel: 'Street Address *',
    addressPlaceholder: 'Street, building number, floor, apartment',
    notesLabel: 'Delivery Notes (Optional)',
    notesPlaceholder: 'Preferred delivery hours or nearby landmark',
    step2Title: '2. WhatsApp Confirmation & Payment',
    instapayTitle: 'InstaPay Transfer',
    instapaySub: 'Transfer and upload your receipt for confirmation',
    whatsappOrderTitle: 'WhatsApp Order & Payment',
    whatsappOrderSub: 'Send your order and arrange payment directly on WhatsApp',
    transferExactAmount: 'Transfer Amount via InstaPay',
    accountHolderLabel: 'Account Holder',
    instapayNumberLabel: 'InstaPay Phone Number',
    copyNumber: 'Copy Number',
    copied: 'Copied',
    numberCopiedToast: 'InstaPay number copied.',
    copyManuallyToast: 'Copy manually:',
    instapayInstruction: 'Transfer the amount shown above to the listed InstaPay account, then enter the reference number or upload a screenshot. Your order stays pending until our team confirms receipt.',
    transactionRefLabel: 'Transaction Reference',
    uploadProofLabel: 'Upload Transfer Screenshot',
    chooseImage: 'Choose Image',
    uploading: 'Uploading...',
    proofUploaded: 'Proof Uploaded',
    proofUploadedToast: 'Transfer screenshot uploaded.',
    proofAttached: 'Transfer receipt attached',
    removeBtn: 'Remove',
    whatsappMethodTitle: 'Payment & Confirmation via WhatsApp Only',
    whatsappMethodDesc: 'There is no online payment on the website. Submitting saves your order number and opens WhatsApp with a prepared summary to confirm your order and arrange payment directly with our team.',
    enterInstapayRefError: 'Enter your InstaPay transaction reference or upload a transfer screenshot.',
    whatsappOpenHint: 'Your order is saved. Select the WhatsApp button to send your details.',
    orderSummaryTitle: 'Order Summary',
    qtyShort: 'Qty',
    discountCouponLabel: 'Promo Code',
    couponPlaceholder: 'Enter code (e.g. PLAY10)',
    applyCoupon: 'Apply',
    appliedCouponText: 'Applied:',
    couponAppliedToast: 'Promo code applied.',
    productsSubtotal: 'Subtotal',
    couponDiscount: 'Discount',
    shippingLabel: 'Shipping',
    freeLabel: 'Free',
    totalAmountLabel: 'Total',
    submitInstapayOrder: 'Submit Order for Review',
    submitWhatsappOrder: 'Place Order & Open WhatsApp',
    processingOrder: 'Placing Order...',
    serverVerifiedNote: 'Prices and availability are confirmed automatically.',
    orderRefPrefix: 'Order Reference:',
    orderPendingTitle: 'Order Received, Verifying Transfer',
    orderRecordedTitle: 'Order Confirmed',
    orderPendingDesc: 'Our team will review your transfer details to confirm payment and begin crafting your order.',
    orderRecordedDesc: 'Your order is saved. Use the WhatsApp button below if the chat window did not open automatically.',
    customerLabel: 'Customer',
    deliveryAddressLabel: 'Delivery Address',
    paymentMethodLabel: 'Payment Method',
    orderStatusLabel: 'Order Status',
    itemsOrderedTitle: 'Ordered Items',
    followUpWhatsapp: 'Follow Up on WhatsApp',
    continueShopping: 'Continue Shopping',
    trackTitle: 'Track Your Order',
    trackSub: 'Enter your order number and the phone number used at checkout.',
    orderIdPlaceholder: 'Order ID (e.g. 2BS-26123456)',
    phonePlaceholder: 'Phone Number',
    checkStatusBtn: 'Check Order Status',
    checkingStatus: 'Checking...',
    statusPrefix: 'Status:',
    totalShortLabel: 'Total',
    paymentPrefix: 'Payment:',
    destinationPrefix: 'Destination:',
    wishlistTitle: 'Saved Wishlist',
    savedItemsCount: 'saved',
    wishlistEmptyTitle: 'Your wishlist is empty',
    wishlistEmptySub: 'Tap the heart icon on any piece to save it here for later.',
    pageNotFound: 'Page not found',
    backHome: 'Back Home',
    footerCollections: 'Collections',
    footerCare: 'Customer Care',
    footerAboutTitle: '2b SAYS',
    footerTrack: 'Track Your Order',
    footerShipping: 'Shipping & Delivery',
    footerReturns: 'Returns & Exchanges',
    footerContact: 'Contact Support',
    footerAbout: 'About Us',
    footerPrivacy: 'Privacy Policy',
    footerTerms: 'Terms & Conditions',
    footerWhatsappBtn: 'WhatsApp Support',
    footerDescDefault: 'Hand-painted Egyptian voice figurines and 3D keychains, made to order.',
    allRights: 'All rights reserved.',
    adminTitle: '2b SAYS Admin',
    adminSub: 'Admin Console',
    adminSignOut: 'Sign Out',
    adminViewStore: 'View Live Store',
    adminOverview: 'Overview',
    adminOrders: 'Orders',
    adminTracking: 'Order Tracking',
    adminProducts: 'Products',
    adminReviews: 'Product Reviews',
    adminCategories: 'Categories',
    adminInventory: 'Inventory',
    adminCustomers: 'Customers',
    adminCoupons: 'Discounts',
    adminHomepage: 'Homepage Builder',
    adminCms: 'CMS Pages',
    adminFinance: 'Finance',
    adminReports: 'Reports & CSV',
    adminSettings: 'Store Settings',
    adminUsers: 'Users & Roles',
    adminNotifications: 'Notifications',
    adminMarkAllRead: 'Mark all read',
    adminNoNotifications: 'No notifications yet.',
    adminSecurityCheck: 'Checking security status...',
    adminFirstSetupNotice: 'First-run security setup: create the primary Super Admin account for your 2b SAYS store.',
    adminNameLabel: 'Admin Name',
    adminEmailLabel: 'Admin Email',
    adminPasswordLabel: 'Choose Password (at least 6 characters)',
    adminPasscodeLabel: 'Password or Passcode',
    adminClaimBtn: 'Create Admin Account',
    adminClaimingBtn: 'Creating Super Admin...',
    adminEnvPasscodeHint: 'Sign in with your staff email and password, or enter the configured server passcode.',
    adminSignInBtn: 'Sign In to Dashboard',
    adminSigningInBtn: 'Signing In...',
    adminBackStore: 'Return to 2b SAYS Storefront',
    trackStepReceived: 'Order Received',
    trackStepConfirmed: 'Order Confirmed',
    trackStepProcessing: 'In Production',
    trackStepPrepared: 'Packed & Ready',
    trackStepShipped: 'Handed to Carrier',
    trackStepDelivered: 'Delivered',
    trackStudioBadge: 'Studio Fulfillment Stages',
    trackHandoverKicker: 'Final Studio Milestone',
    trackHandoverTitle: 'Handed Over to Shipping Carrier',
    trackHandoverWithCodeSub: 'Your order has been crafted, inspected, and handed over to the carrier — here is your shipment number:',
    trackHandoverNoCodeSub: 'Your order has been crafted, inspected, and handed over to the shipping carrier. The delivery courier will contact you by phone prior to arrival.',
    trackHandoverFooterNote: 'Your parcel is now with the shipping carrier. The courier will call you directly to coordinate delivery.',
    trackCarrierLabel: 'Shipping Carrier',
    trackWaybillLabel: 'Your Shipment Number',
    trackUpdateNoteLabel: 'Studio Note',
    trackTimelineTitle: 'Studio Progress Log',
    trackOrderDateLabel: 'Order Date',
    trackCopyCode: 'Copy Number',
    trackCodeCopied: 'Shipment number copied.',
    trackNeedHelp: 'Questions about your order?',
    trackThisOrderBtn: 'Track Order Status',
    customOrderHint: 'Made to order in 8 to 10 business days with a 50% deposit.',
    customNoticeKicker: 'Made to Order',
    customNoticeTitle: 'Before You Continue',
    customNoticeBody: 'Every piece is crafted to order and arrives within 8 to 10 business days. A 50% deposit begins production, and the remaining balance is paid on delivery.',
    customNoticePoint1Title: 'Crafted Individually',
    customNoticePoint1Desc: 'Each piece is sculpted and hand-painted to order.',
    customNoticePoint2Title: 'Your Voice Inside',
    customNoticePoint2Desc: 'We load your voice recording (10 seconds max) cleanly into the plastic speaker base.',
    customNoticePoint3Title: '50% Deposit to Begin',
    customNoticePoint3Desc: 'Pay half to start crafting and the rest upon delivery.',
    customNoticeDepositLabel: '50% Deposit Now',
    customNoticeRemainingLabel: 'Remaining on Delivery',
    customNoticeTotalLabel: 'Order Total',
    customNoticeContinueWa: 'Continue to WhatsApp',
    customNoticeConfirmOrder: 'Confirm Order',
    customNoticeBack: 'Back',
    checkoutDepositTitle: 'Custom Voice & 50% Deposit',
    checkoutDepositSub: 'Crafting begins once your 50% deposit is confirmed.',
    instapayDepositOption: '50% Deposit to Start Crafting',
    instapayFullTotalOption: 'Or Full Order Total',
    instapayDepositHint: 'Transfer either the 50% deposit or the full total via InstaPay to begin your custom order.',
    whatsappReadyToSendBtn: 'Send Order on WhatsApp',
    searchSuggestionsTitle: 'Search Suggestions',
    searchProductsTitle: 'Matching Pieces',
    searchTrendingTitle: 'Popular Searches',
    searchRecentTitle: 'Recent Searches',
    searchClearRecent: 'Clear History',
    searchQuickCollections: 'Collections',
    searchViewAllResults: 'View all results in shop',
    searchNoResultsTitle: 'No matching results',
    searchNoResultsSub: 'Try another term or choose from the suggestions below.',
    searchMatchesCount: 'matching pieces',
    searchShortcutHint: 'Press Enter for all results or Esc to close',
    searchTabCompleteHint: 'Tab to complete',
    searchQuickAdd: 'Add',
    reportModalTitle: 'Order PDF Report & Barcode',
    reportBtnLabel: 'PDF Report & Barcode',
    reportDownloadPdf: 'Download PDF',
    reportGeneratingPdf: 'Generating PDF...',
    reportPrintBtn: 'Print Report',
    reportSendStoreWa: 'Export PDF to Store WhatsApp',
    reportSendCustomerWa: 'Export PDF to Customer WhatsApp',
    reportQrHint: 'Scan QR for full order and tracking details',
    reportBarcodeHint: 'Order Reference Barcode',
    reportOfficialLabel: 'Official Order Report',
    reportCustomerSection: 'Customer & Delivery Details',
    reportOrderSection: 'Order, Payment & Fulfillment',
    reportItemsSection: 'Itemized Order Summary',
    reportItemCol: 'Piece & Option',
    reportPriceCol: 'Unit Price',
    reportQtyCol: 'Qty',
    reportTotalCol: 'Line Total',
    reportSignatureStudio: 'Studio Quality Check',
    reportSignatureCourier: 'Courier Signature',
    reportPdfReadyToast: 'Order PDF downloaded.',
    copyOrderNumber: 'Copy Order #',
    orderNumberCopied: 'Order number copied.',
    pdfArrivedBadge: 'PDF Received',
    paymentPlanTitle: 'Choose Payment Plan',
    paymentPlanDepositTitle: 'Pay 50% Deposit',
    paymentPlanDepositSub: 'Starts crafting with your voice. Pay the rest on delivery.',
    paymentPlanFullTitle: 'Pay Full Amount (100%)',
    paymentPlanFullSub: 'Pay the full total now with nothing due on delivery.',
    amountDueNowLabel: 'Amount Due Now',
    remainingOnDeliveryZero: 'Paid in full',
    instapayFullHint: 'Transfer the full order total via InstaPay to begin crafting right away, with nothing due on delivery.',
    checkoutPaymentPlanNote: 'Choose your preferred payment plan — payment is arranged directly with our team on WhatsApp.',
    deleteOrderBtn: 'Delete',
    deleteOrderConfirmTitle: 'Permanent Order Deletion (Owner Only)',
    deleteIncompleteDesc: 'This incomplete order will be permanently deleted and its reserved stock restored.',
    deleteCompletedTestDesc: 'This order is completed. If you created it as a test order, confirm below to delete it permanently.',
    confirmIsTestOrderLabel: 'I confirm this is a test order and want to delete it permanently',
    confirmDeleteAction: 'Yes, Delete Permanently',
    orderDeletedToast: 'Order deleted permanently and stock restored.',
    filterIncompleteOrders: 'Incomplete or Pending',
    instapayScanOrOpen: 'Fast Transfer via QR Code or Direct Link',
    instapayHandleLabel: 'InstaPay Address (IPA)',
    instapayOpenLinkBtn: 'Pay Directly via InstaPay',
    instapayCopyHandleBtn: 'Copy Address',
    instapayHandleCopiedToast: 'InstaPay address copied.',
    instapayQrHint: 'Scan this QR code in InstaPay or select Pay Directly to open the payment link.',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.ar;

const SEEDED_EN_SECTIONS: Record<
  string,
  {
    title: string;
    subtitle: string;
    kicker?: string;
    primaryCtaLabel?: string;
    secondaryCtaLabel?: string;
    ctaLabel?: string;
    badgeText?: string;
    placeholder?: string;
    buttonLabel?: string;
    items?: Array<{ title: string; description: string }>;
  }
> = {
  hero: {
    title: 'Make Your Own Custom Voice Figurine',
    subtitle: 'Turn your photo into a hand-painted figurine on a plastic speaker base. Send us your photo and voice note (10 seconds max) on WhatsApp, and we will craft it exclusively for you.',
    kicker: '2b SAYS CUSTOM STUDIO',
    primaryCtaLabel: 'Send Photo & Voice on WhatsApp',
    secondaryCtaLabel: 'Browse Collection',
  },
  categories: {
    title: 'Collections',
    subtitle: '',
  },
  new_arrivals: {
    title: 'New Arrivals',
    subtitle: '',
  },
  promo_banner: {
    title: 'Add Your Own Voice to Any Figurine',
    subtitle: 'Use code PLAY10 at checkout for 10% off your first order.',
    ctaLabel: 'Shop Offers',
    badgeText: 'Custom Voice Base',
  },
  keychains_collection: {
    title: '3D Hero Keychains',
    subtitle: '',
  },
  best_sellers: {
    title: 'Best Sellers',
    subtitle: '',
  },
  featured_products: {
    title: 'Featured Editions',
    subtitle: '',
  },
  why_13playx: {
    title: 'Why 2b SAYS',
    subtitle: '',
    items: [
      { title: 'Hand-Painted Character', description: 'Sculpted with expressive Egyptian humor and fine studio detailing.' },
      { title: 'Built-In Plastic Speaker', description: 'Choose classic preloaded lines or record your own personal message (10 seconds max).' },
      { title: 'Made to Order', description: 'Crafted individually and delivered across Egypt in 8 to 10 business days.' },
      { title: 'Simple WhatsApp Ordering', description: 'No on-site payment needed — confirm your order and arrange your 50% deposit directly on WhatsApp.' },
    ],
  },
  newsletter: {
    title: 'New Release Alerts',
    subtitle: 'Be the first to hear when new figurines arrive.',
    placeholder: 'Enter your email address',
    buttonLabel: 'Subscribe',
  },
};

const SEEDED_EN_CATEGORIES: Record<string, { name: string; description: string }> = {
  'comedy-icons': { name: 'Comedy Icons', description: 'Classic Cairo street and cafe characters with built-in audio.' },
  'egyptian-home': { name: 'Egyptian Home', description: 'Beloved moments from everyday Egyptian family life.' },
  'viral-trends': { name: 'Viral Trends', description: 'Modern creators and internet moments brought to life.' },
  'shaabi-tarab': { name: 'Shaabi & Tarab', description: 'Icons of Egyptian music, weddings, and celebration.' },
  keychains: { name: 'Keychains', description: 'Sculpted 3D superhero keychains for keys and bags.' },
};

const SEEDED_EN_PRODUCTS: Record<
  string,
  {
    name: string;
    short_description: string;
    full_description: string;
    dimensions: string;
    materials: string;
    care_info: string;
    specifications?: Array<{ label: string; value: string }>;
    tags?: string[];
    variantMap?: Record<string, { name: string; option_value: string }>;
  }
> = {
  'el-meallem-sultan': {
    name: 'El-Meallem Sultan',
    short_description: 'Classic Cairo cafe boss with mint tea, mounted on a plastic speaker base.',
    full_description:
      'El-Meallem Sultan wears his embroidered burgundy vest and trademark mustache while holding a glass of hot mint tea. Cast in hand-painted resin on a durable plastic speaker base, ready with classic lines or your own voice recording.',
    dimensions: '18 × 10 cm',
    materials: 'Hand-painted resin and durable plastic base',
    care_info: 'Wipe gently with a soft dry cloth.',
    specifications: [
      { label: 'Height', value: '18 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker and button' },
    ],
    tags: ['El-Meallem Sultan', 'Comedy', 'Mint Tea', 'Gift', 'Trending'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'tante-ensherah': {
    name: 'Tante Ensherah',
    short_description: 'Lowered sunglasses, Arabic coffee cup, and an unmistakable reaction.',
    full_description:
      'Dressed in an embroidered teal kaftan with lowered sunglasses and her morning coffee cup, Tante Ensherah captures a classic Egyptian moment. Mounted on a plastic speaker base for preloaded phrases or a custom message.',
    dimensions: '19 × 10 cm',
    materials: 'Hand-painted resin and durable plastic base',
    care_info: 'Dust gently with a soft brush or dry cloth.',
    specifications: [
      { label: 'Height', value: '19 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker' },
    ],
    tags: ['Tante Ensherah', 'Comedy', 'Egyptian Home', 'Coffee', 'Viral'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'el-osta-reda': {
    name: 'El-Osta Reda',
    short_description: 'Aviator shades, prayer beads, and Cairo’s most recognizable hand gesture.',
    full_description:
      'In aviator shades, a cap, and amber beads, El-Osta Reda freezes Cairo’s favorite storytelling gesture in hand-painted resin. Set on a rechargeable plastic speaker base made for ready-made humor or your own voice clip.',
    dimensions: '19 × 10 cm',
    materials: 'Durable resin and plastic audio base',
    care_info: 'Keep away from water and direct heat.',
    specifications: [
      { label: 'Height', value: '19 cm including base' },
      { label: 'Base', value: 'USB-C rechargeable plastic speaker' },
    ],
    tags: ['El-Osta Reda', 'Trending', 'Comedy', 'Cairo'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'kimo-trend': {
    name: 'Kimo Trend',
    short_description: 'Content creator in a black and lime hoodie with a mini ring-light phone.',
    full_description:
      'Kimo Trend wears 2b SAYS streetwear, neck headphones, and a tiny phone ring light. Designed for desks and gaming setups, with preloaded viral audio or your own voice clip inside the plastic base.',
    dimensions: '19.5 × 10 cm',
    materials: 'Matte-finished resin and durable plastic base',
    care_info: 'Wipe with a dry lint-free cloth.',
    specifications: [
      { label: 'Height', value: '19.5 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker' },
    ],
    tags: ['Kimo Trend', 'TikTok', 'Creator', 'Gaming', 'Comedy'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded trend sounds' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'sett-el-kol': {
    name: 'El-Hagga Soad',
    short_description: 'The iconic Egyptian mom pose with her red slipper and floral apron.',
    full_description:
      'El-Hagga Soad brings warm Egyptian family humor to any shelf, sculpted in her floral house dress, reading glasses, and raised red slipper. Set on a plastic speaker base ready for classic lines or a personal message.',
    dimensions: '19 × 10 cm',
    materials: 'Hand-painted resin and durable plastic base',
    care_info: 'Wipe gently with a soft dry cloth.',
    specifications: [
      { label: 'Height', value: '19 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker button' },
    ],
    tags: ['El-Hagga Soad', 'Egyptian Mom', 'Slipper', 'Egyptian Home'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Egyptian home comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'el-nigm-el-shaabi': {
    name: 'Hamada Abou El-Dahab',
    short_description: 'Shaabi wedding star in a sequined gold blazer with a golden microphone.',
    full_description:
      'Hamada Abou El-Dahab captures festive Egyptian wedding energy in a shimmering gold blazer, statement chain, and golden microphone. Mounted on a clear-sounding plastic speaker base for festive lines or custom audio.',
    dimensions: '20 × 10.5 cm',
    materials: 'Metallic-accented resin and durable plastic base',
    care_info: 'Brush gently while dry to protect the metallic finish.',
    specifications: [
      { label: 'Height', value: '20 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker' },
    ],
    tags: ['Hamada Abou El-Dahab', 'Shaabi', 'Wedding', 'Comedy', 'Mic'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Festive comedy clips' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'custom-your-figurine': {
    name: 'Your Custom Figurine',
    short_description:
      'The 2b SAYS flagship — hand-sculpted and painted in your exact likeness and outfit on a durable plastic voice speaker base.',
    full_description:
      'The smooth, featureless alabaster silhouette shown represents your bespoke studio canvas. Our sculptors hand-craft your real facial likeness, hairstyle, and outfit onto this signature collector form, mounted on a sleek cylindrical plastic speaker base with a tactile play button holding your personal voice message (up to 10 seconds).\n\nOnce confirmed, simply send us a clear photo and your 10-second voice recording on WhatsApp. Every custom piece is individually sculpted, hand-painted, and reviewed before protective delivery within 8 to 10 business days.',
    dimensions: '21 × 10.5 cm',
    materials: 'Hand-sculpted fine resin and durable plastic audio base',
    care_info: 'Wipe gently with a soft dry cloth away from moisture and direct heat.',
    specifications: [
      { label: 'Height', value: '21 cm including base' },
      { label: 'Customization', value: 'Full hand-sculpted likeness & outfit from your photo' },
      { label: 'Base', value: 'Durable plastic with built-in speaker and play button' },
      { label: 'Voice Duration', value: 'Up to 10 seconds' },
      { label: 'Production Time', value: '8 to 10 business days after photo & voice confirmation' },
    ],
    tags: ['Custom Figurine', 'Your Likeness', 'Bespoke Gift', 'Custom Voice', 'Flagship'],
    variantMap: {
      '-VOX': { name: 'Edition', option_value: 'Your Likeness + Custom Voice (10s max)' },
      '-LUX': { name: 'Edition', option_value: 'Likeness + Voice (10s) + Luxury Gift Box' },
    },
  },
  'tarab-star-edition': {
    name: 'Negmet El-Tarab',
    short_description: 'Flagship 2b SAYS studio edition in a beaded pearl kaftan on a plastic audio base.',
    full_description:
      'Our signature studio piece pairs delicate champagne beadwork and golden jewelry with a sleek matte plastic audio base. Press the button to play studio audio or your own recorded message.',
    dimensions: '22 × 11 cm',
    materials: 'Satin-finish resin and durable plastic base',
    care_info: 'Wipe gently with a soft dry cloth.',
    specifications: [
      { label: 'Height', value: '22 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker and button' },
    ],
    tags: ['Negmet El-Tarab', 'Signature', 'Audio Base', 'Luxury Gift'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded studio audio' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'batman-3d-keychain': {
    name: 'Batman 3D Keychain',
    short_description: 'Matte black 3D Batman keychain with bat charm and silicone strap.',
    full_description:
      'Sculpted in matte black with a gold utility belt, this 3D Batman keychain comes with a sturdy gunmetal ring and tear-resistant silicone wrist strap. Built for everyday carry on car keys and backpacks.',
    dimensions: '6.5 × 4.5 cm',
    materials: '3D soft PVC and rust-resistant coated metal',
    care_info: 'Wipe gently with a damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: '3D PVC and metal keyring' },
    ],
    tags: ['Keychain', 'Batman', 'Superheroes', 'Gift', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
  'spiderman-3d-keychain': {
    name: 'Spider-Man 3D Keychain',
    short_description: 'Web-shooting 3D Spider-Man keychain with an embossed red strap.',
    full_description:
      'Finished in glossy red and blue with raised web detailing, this 3D Spider-Man keychain pairs a black metal clasp with a matching patterned silicone wrist strap.',
    dimensions: '6.5 × 5 cm',
    materials: '3D soft PVC and black metal clasp',
    care_info: 'Wipe gently with a damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: '3D PVC and metal keyring' },
    ],
    tags: ['Keychain', 'Spider-Man', 'Superheroes', 'Gift', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
  'ironman-3d-keychain': {
    name: 'Iron Man 3D Keychain',
    short_description: 'Metallic crimson and gold 3D Iron Man keychain with a gold clasp.',
    full_description:
      'Detailed in metallic crimson and gold with a sculpted chest arc reactor, this 3D Iron Man keychain features a satin gold swivel clasp and crimson silicone wrist strap.',
    dimensions: '6.5 × 4 cm',
    materials: 'Metallic-finish PVC and gold-plated metal',
    care_info: 'Wipe dry with a soft cloth to preserve the shine.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: 'Metallic PVC and gold hardware' },
    ],
    tags: ['Keychain', 'Iron Man', 'Marvel', 'Superheroes', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
  'deadpool-3d-keychain': {
    name: 'Deadpool 3D Keychain',
    short_description: 'Winking 3D Deadpool keychain with twin katanas and a braided strap.',
    full_description:
      'Sculpted in matte red and black with crossed mini katanas on his back, this expressive 3D Deadpool keychain comes with a gunmetal clasp and a braided red-and-black wrist cord.',
    dimensions: '6.5 × 4.5 cm',
    materials: '3D soft PVC and rust-resistant metal',
    care_info: 'Wipe gently with a dry or lightly damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: 'Matte PVC and braided strap' },
    ],
    tags: ['Keychain', 'Deadpool', 'Comedy', 'Superheroes', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With braided strap and clasp' },
    },
  },
  'hulk-3d-keychain': {
    name: 'Hulk 3D Keychain',
    short_description: 'Sculpted 3D Hulk keychain with a dark metal clasp and green strap.',
    full_description:
      'Finished in vivid emerald green with bold sculpted details, this 3D Hulk keychain pairs a solid gunmetal clasp with a deep green silicone wrist strap.',
    dimensions: '6.5 × 5.5 cm',
    materials: '3D soft PVC and gunmetal clasp',
    care_info: 'Wipe gently with a damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: '3D PVC and metal keyring' },
    ],
    tags: ['Keychain', 'Hulk', 'Superheroes', 'Gift', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
};

const SEEDED_EN_CMS: Record<string, { title: string; subtitle: string; body_markdown: string }> = {
  'about-us': {
    title: 'About 2b SAYS',
    subtitle: 'Hand-painted Egyptian voice figurines and 3D keychains, made to order.',
    body_markdown: `2b SAYS crafts custom Egyptian comedy figurines on plastic speaker bases alongside sculpted 3D hero keychains.\n\nEvery piece is made to order and inspected by hand before protective nationwide shipping across Egypt.`,
  },
  'contact-us': {
    title: 'Contact & Support',
    subtitle: 'Reach our team directly by WhatsApp, phone, or email.',
    body_markdown: `WhatsApp and Phone: 01554941515\nEmail: support@2bsays.com\nHours: Saturday through Thursday, 10 AM to 8 PM Cairo time.\n\nPlease include your Order Number when reaching out about an existing order.`,
  },
  'privacy-policy': {
    title: 'Privacy Policy',
    subtitle: 'How we care for your order details at 2b SAYS.',
    body_markdown: `We collect only the information needed to craft and deliver your order, and we never sell or share customer details with third parties.`,
  },
  'terms-conditions': {
    title: 'Terms & Conditions',
    subtitle: 'Ordering, crafting, and payment terms.',
    body_markdown: `All prices are listed in Egyptian Pounds (EGP). Custom production begins once a 50% deposit or full payment is confirmed.`,
  },
  'shipping-policy': {
    title: 'Shipping Policy',
    subtitle: 'Made to order and delivered within 8 to 10 business days.',
    body_markdown: `Every 2b SAYS piece is crafted individually when you order. Production and delivery across Egypt take 8 to 10 business days after confirmation.\n\nOrders over 4,000 EGP automatically receive free nationwide shipping.`,
  },
  'return-policy': {
    title: 'Return & Exchange Policy',
    subtitle: 'Prompt replacement for any transit damage.',
    body_markdown: `Please inspect your parcel when it arrives. If you notice any transit damage or audio issue, message us on WhatsApp at 01554941515 within 48 hours with clear photos so we can arrange a prompt replacement.`,
  },
};

const SEEDED_AR_SECTIONS: Record<
  string,
  {
    title: string;
    subtitle: string;
    kicker?: string;
    primaryCtaLabel?: string;
    secondaryCtaLabel?: string;
    ctaLabel?: string;
    badgeText?: string;
    placeholder?: string;
    buttonLabel?: string;
    items?: Array<{ title: string; description: string }>;
  }
> = {
  hero: {
    title: 'اصنع مجسمك الخاص بالصوت الذي تختاره',
    subtitle:
      'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي (10 ثواني فقط) على واتساب، وسنصنعه خصيصًا لك.',
    kicker: 'استوديو 2b SAYS للتصميم الخاص',
    primaryCtaLabel: 'أرسل صورتك وصوتك على واتساب',
    secondaryCtaLabel: 'تصفح التشكيلة',
  },
  categories: {
    title: 'الأقسام',
    subtitle: '',
  },
  new_arrivals: {
    title: 'وصل حديثًا',
    subtitle: '',
  },
  promo_banner: {
    title: 'أضف صوتك الخاص على أي مجسم',
    subtitle: 'استخدم كود PLAY10 عند الدفع لخصم 10% على أول طلب.',
    ctaLabel: 'تصفح العروض',
    badgeText: 'قاعدة بالصوت الخاص',
  },
  keychains_collection: {
    title: 'ميداليات الأبطال 3D',
    subtitle: '',
  },
  best_sellers: {
    title: 'الأكثر مبيعًا',
    subtitle: '',
  },
  featured_products: {
    title: 'إصدارات مختارة',
    subtitle: '',
  },
  why_13playx: {
    title: 'لماذا 2b SAYS',
    subtitle: '',
    items: [
      { title: 'تفاصيل مرسومة يدويًا', description: 'شخصيات مصرية بلمسة كوميدية وتشطيب استوديو متقن.' },
      { title: 'قاعدة بلاستيكية بالصوت', description: 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص (حتى 10 ثواني).' },
      { title: 'تُصنع خصيصًا لك', description: 'نجهز كل قطعة عند الطلب مع توصيل خلال 8 إلى 10 أيام عمل.' },
      { title: 'تأكيد ودفع سهل عبر واتساب', description: 'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.' },
    ],
  },
  newsletter: {
    title: 'تنبيهات الإصدارات الجديدة',
    subtitle: 'اشترك ليصلك إشعار فور طرح شخصيات جديدة.',
    placeholder: 'أدخل بريدك الإلكتروني',
    buttonLabel: 'اشترك',
  },
};

const SEEDED_AR_CATEGORIES: Record<string, { name: string; description: string }> = {
  'comedy-icons': {
    name: 'نجوم الكوميديا',
    description: 'شخصيات الشارع والقهوة المصرية بصوت مدمج.',
  },
  'egyptian-home': {
    name: 'البيت المصري',
    description: 'مواقف ولقطات لا تُنسى من قلب البيت المصري.',
  },
  'viral-trends': {
    name: 'تريندات السوشيال',
    description: 'شخصيات التريند وصنّاع المحتوى بلمسة كوميدية.',
  },
  'shaabi-tarab': {
    name: 'الطرب والأفراح',
    description: 'نجوم الطرب والأفراح الشعبية بقاعدة صوتية.',
  },
  keychains: {
    name: 'ميداليات 3D',
    description: 'ميداليات مجسمة للأبطال الخارقين للمفاتيح والشنط.',
  },
};

const SEEDED_AR_PRODUCTS: Record<
  string,
  {
    name: string;
    short_description: string;
    full_description: string;
    dimensions: string;
    materials: string;
    care_info: string;
    specifications?: Array<{ label: string; value: string }>;
    tags?: string[];
    variantMap?: Record<string, { name: string; option_value: string }>;
  }
> = {
  'el-meallem-sultan': {
    name: 'المعلم سلطان',
    short_description: 'شخصية القهوة البلدي بكوب الشاي بالنعناع فوق قاعدة بلاستيكية صوتية.',
    full_description:
      'يطل المعلم سلطان بالصديري النبيتي المطرز وشاربه المميز وكوب الشاي بالنعناع الساخن. قطعة من الريزن المرسوم يدويًا فوق قاعدة بلاستيكية بسماعة مدمجة، متاحة بإفيهات جاهزة أو بتسجيلك الصوتي الخاص.',
    dimensions: '18 × 10 سم',
    materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
    specifications: [
      { label: 'الارتفاع', value: '18 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
    ],
    tags: ['المعلم سلطان', 'كوميدي', 'شاي بالنعناع', 'هدية', 'تريند'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'tante-ensherah': {
    name: 'طنط إنشراح',
    short_description: 'النظارة المنخفضة وفنجان القهوة في أشهر رد فعل مصري كوميدي.',
    full_description:
      'تجمع طنط إنشراح بين القفطان الفيروزي المطرز وفنجان القهوة ونظرة الدهشة الشهيرة. قطعة مرسومة يدويًا على قاعدة بلاستيكية بسماعة، تناسب المكتب والمنزل بإفيهات جاهزة أو برسالتك الصوتية.',
    dimensions: '19 × 10 سم',
    materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
    care_info: 'يُنظف بفرشاة ناعمة أو قماش جاف.',
    specifications: [
      { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
    ],
    tags: ['طنط إنشراح', 'كوميدي', 'البيت المصري', 'قهوة', 'تريند'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'el-osta-reda': {
    name: 'الأسطى رضا',
    short_description: 'الكاب ونظارة الأفياتور والسبحة وحركة اليد المصرية الشهيرة.',
    full_description:
      'يجسد الأسطى رضا روح الحكي في شوارع القاهرة بالكاب ونظارة الأفياتور والسبحة وحركته المعهودة. مرسوم يدويًا بتشطيب استوديو فوق قاعدة بلاستيكية صوتية قابلة لإعادة الشحن.',
    dimensions: '19 × 10 سم',
    materials: 'ريزن متين وقاعدة بلاستيكية صوتية',
    care_info: 'يُحفظ بعيدًا عن الماء والحرارة المباشرة.',
    specifications: [
      { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'قاعدة بلاستيكية صوتية قابلة للشحن عبر USB-C' },
    ],
    tags: ['الأسطى رضا', 'تريند', 'كوميدي', 'شارع مصري'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'kimo-trend': {
    name: 'كيمو تريند',
    short_description: 'صانع المحتوى بالهودي الأسود والليموني والهاتف مع إضاءة الرينج لايت.',
    full_description:
      'يظهر كيمو تريند بهودي 2b SAYS والسماعة حول الرقبة والهاتف المزود برينج لايت. قطعة مثالية لمكاتب الجيمينج وصنّاع المحتوى، مع إمكانية اختيار أصوات التريند الجاهزة أو تسجيل صوتك.',
    dimensions: '19.5 × 10 سم',
    materials: 'ريزن بتشطيب مطفي وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بقطعة قماش جافة وخالية من الوبر.',
    specifications: [
      { label: 'الارتفاع', value: '19.5 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
    ],
    tags: ['كيمو تريند', 'تيك توك', 'سوشيال ميديا', 'جيمينج', 'كوميدي'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات تريند جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'sett-el-kol': {
    name: 'الحاجة سعاد',
    short_description: 'ست الكل في أشهر لقطة مصرية بالمريلة المزهرة والشبشب الأحمر.',
    full_description:
      'تستحضر الحاجة سعاد أجواء البيت المصري بتفاصيل المريلة المطرزة والنظارة والشبشب الأحمر المرفوع. هدية دافئة وخفيفة الظل فوق قاعدة بلاستيكية صوتية يمكنك تسجيل رسالتك عليها أو اختيار أشهر جُملها.',
    dimensions: '19 × 10 سم',
    materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
    specifications: [
      { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة وزر تشغيل' },
    ],
    tags: ['الحاجة سعاد', 'ست الكل', 'ماما', 'الشبشب', 'البيت المصري'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات البيت المصري' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'el-nigm-el-shaabi': {
    name: 'حمادة أبو الدهب',
    short_description: 'نجم الفرح الشعبي بالجاكيت الذهبي اللامع والمايكروفون.',
    full_description:
      'ينقل حمادة أبو الدهب بهجة الأفراح الشعبية بجاكيت الترتر الذهبي والمايكروفون والسلسلة ووقفة المسرح. مزود بقاعدة بلاستيكية بسماعة نقية لتشغيل الإفيهات الاحتفالية أو صوتك الخاص.',
    dimensions: '20 × 10.5 سم',
    materials: 'ريزن بلمسة ذهبية معدنية وقاعدة بلاستيكية صوتية',
    care_info: 'يُنظف بفرشاة جافة للحفاظ على اللمعة المعدنية.',
    specifications: [
      { label: 'الارتفاع', value: '20 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
    ],
    tags: ['حمادة أبو الدهب', 'فرح شعبي', 'تريند', 'كوميدي', 'مايك'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات وأجواء فرح' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'custom-your-figurine': {
    name: 'مجسمك الخاص بشكلك',
    short_description:
      'المنتج الرئيسي من 2b SAYS — مجسم يُنحت ويُلوّن يدويًا بشكلك وملابسك المفضلة فوق قاعدة بلاستيكية صوتية بتسجيلك الخاص.',
    full_description:
      'النموذج المصمت المعروض يمثّل القالب الفني الفاخر الذي ينحت عليه فنانو استوديو 2b SAYS ملامحك الحقيقية وملابسك وتفاصيلك بدقة عالية، ليقف فوق قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة وزر تشغيل يحفظ صوتك أو رسالتك الصوتية (بحد أقصى 10 ثواني).\n\nبعد تأكيد الطلب، أرسل لنا صورتك الواضحة والتسجيل الصوتي (10 ثواني فقط) عبر واتساب، وسيتولى فريق النحت والتلوين اليدوي تنفيذ مجسمك الفريد ومراجعة تفاصيله قبل الشحن خلال 8 إلى 10 أيام عمل.',
    dimensions: '21 × 10.5 سم',
    materials: 'ريزن فني فاخر مرسوم يدويًا وقاعدة بلاستيكية صوتية متينة',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة بعيدًا عن الماء والحرارة المباشرة.',
    specifications: [
      { label: 'الارتفاع', value: '21 سم شامل القاعدة' },
      { label: 'التخصيص', value: 'نحت يدوي كامل لملامحك وملابسك من صورتك' },
      { label: 'القاعدة', value: 'قاعدة بلاستيكية متينة بسماعة مدمجة وزر تشغيل' },
      { label: 'مدة التسجيل الصوتي', value: '10 ثواني فقط' },
      { label: 'مدة التنفيذ', value: '8 إلى 10 أيام عمل بعد إرسال الصورة والصوت' },
    ],
    tags: ['مجسم بشكلك', 'تصميم خاص', 'مجسم مخصص', 'هدية فاخرة', 'بصوتك', 'المنتج الرئيسي'],
    variantMap: {
      '-VOX': { name: 'التخصيص', option_value: 'مجسم بشكلك + صوتك الخاص (10 ثواني)' },
      '-LUX': { name: 'التخصيص', option_value: 'بشكلك وصوتك (10 ثواني) + علبة إهداء فاخرة' },
    },
  },
  'tarab-star-edition': {
    name: 'نجمة الطرب',
    short_description: 'الإصدار الخاص من استوديو 2b SAYS بالقفطان الأبيض المطرز على قاعدة بلاستيكية صوتية.',
    full_description:
      'القطعة الرئيسية في تشكيلة 2b SAYS بتفاصيل القفطان الأبيض والتطريز الذهبي الدقيق، تقف على قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة لتشغيل صوت الاستوديو أو رسالتك الخاصة.',
    dimensions: '22 × 11 سم',
    materials: 'ريزن بتشطيب ساتان وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
    specifications: [
      { label: 'الارتفاع', value: '22 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
    ],
    tags: ['نجمة الطرب', 'إصدار خاص', 'قاعدة صوتية', 'هدية فاخرة'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إصدار الصوت الجاهز' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'batman-3d-keychain': {
    name: 'ميدالية باتمان 3D',
    short_description: 'ميدالية باتمان مجسمة باللون الأسود المطفي مع ستراب سيليكون وشعار الخفاش.',
    full_description:
      'ميدالية باتمان ثلاثية الأبعاد بتفاصيل البدلة السوداء المطفية والحزام الذهبي، مزودة بحلقة معدنية متينة وستراب سيليكون مقاوم للقطع. اختيار عملي وأنيق لمفاتيح السيارة والحقائب.',
    dimensions: '6.5 × 4.5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومعدن مطلي مقاوم للصدأ',
    care_info: 'تُمسح بلطف بقطعة قماش مبللة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
    ],
    tags: ['ميدالية', 'باتمان', 'أبطال خارقين', 'هدية', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
  'spiderman-3d-keychain': {
    name: 'ميدالية سبايدر مان 3D',
    short_description: 'ميدالية سبايدر مان بوضعية إطلاق الشبكة وستراب أحمر منقوش.',
    full_description:
      'ميدالية سبايدر مان المجسمة بألوان أحمر وأزرق لامعة وتفاصيل شبكة بارزة، تأتي مع مشبك معدني أسود وستراب سيليكون أحمر للمفاتيح وحقائب الظهر.',
    dimensions: '6.5 × 5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومشبك معدن أسود',
    care_info: 'تُمسح بلطف بقطعة قماش مبللة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
    ],
    tags: ['ميدالية', 'سبايدر مان', 'أبطال خارقين', 'هدية', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
  'ironman-3d-keychain': {
    name: 'ميدالية آيرون مان 3D',
    short_description: 'ميدالية آيرون مان بلمسة معدنية حمراء وذهبية مع مشبك ذهبي.',
    full_description:
      'ميدالية آيرون مان ثلاثية الأبعاد بتشطيب معدني أحمر وذهبي وتفاصيل مفاعل الصدر، مزودة بحلقة ومشبك ذهبي مطفي مع ستراب سيليكون بلون نبيتي.',
    dimensions: '6.5 × 4 سم',
    materials: 'سيليكون PVC بلمسة معدنية ومعدن مطلي بالذهبي',
    care_info: 'تُمسح بقطعة قماش جافة للحفاظ على اللمعة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC ميتاليك ومعدن ذهبي' },
    ],
    tags: ['ميدالية', 'آيرون مان', 'مارفل', 'أبطال خارقين', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
  'deadpool-3d-keychain': {
    name: 'ميدالية ديدبول 3D',
    short_description: 'ميدالية ديدبول المجسمة بالسيفين وحبل مضفّر باللونين الأحمر والأسود.',
    full_description:
      'ميدالية ديدبول المجسمة بالغمزة الكوميدية والسيوف المتقاطعة على الظهر، مرفقة بمشبك معدني داكن وستراب مضفّر متين باللونين الأحمر والأسود.',
    dimensions: '6.5 × 4.5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومعدن مقاوم للصدأ',
    care_info: 'تُمسح بلطف بقطعة قماش جافة أو مبللة قليلًا.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC مطفي وستراب مضفّر' },
    ],
    tags: ['ميدالية', 'ديدبول', 'كوميدي', 'أبطال خارقين', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب مضفّر ومشبك' },
    },
  },
  'hulk-3d-keychain': {
    name: 'ميدالية هالك 3D',
    short_description: 'ميدالية هالك المجسمة بوقفة القوة مع مشبك معدني وستراب أخضر.',
    full_description:
      'ميدالية هالك ثلاثية الأبعاد بتفاصيل واضحة ولون أخضر زاهٍ، تأتي مع حلقة ومشبك معدني متين وستراب سيليكون أخضر داكن مناسب لمفاتيح السيارة والحقائب.',
    dimensions: '6.5 × 5.5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومشبك معدن داكن',
    care_info: 'تُمسح بلطف بقطعة قماش مبللة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
    ],
    tags: ['ميدالية', 'هالك', 'أبطال خارقين', 'هدية', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
};

const SEEDED_AR_CMS: Record<string, { title: string; subtitle: string; body_markdown: string }> = {
  'about-us': {
    title: 'عن 2b SAYS',
    subtitle: 'مجسمات مصرية مرسومة يدويًا بالصوت وميداليات ثلاثية الأبعاد، تُصنع خصيصًا عند الطلب.',
    body_markdown: `نبتكر في 2b SAYS مجسمات كوميدية مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، إلى جانب تشكيلة ميداليات ثلاثية الأبعاد للأبطال.\n\nتُصنع كل قطعة عند الطلب وتُراجع يدويًا قبل التغليف الواقي والشحن إلى جميع محافظات مصر.`,
  },
  'contact-us': {
    title: 'تواصل معنا',
    subtitle: 'فريقنا متاح لمساعدتك عبر واتساب أو الهاتف أو البريد الإلكتروني.',
    body_markdown: `واتساب والهاتف: 01554941515\nالبريد الإلكتروني: support@2bsays.com\nمواعيد العمل: من السبت إلى الخميس، من 10 صباحًا حتى 8 مساءً بتوقيت القاهرة.\n\nيرجى مشاركة رقم الطلب عند الاستفسار عن طلب قائم.`,
  },
  'privacy-policy': {
    title: 'سياسة الخصوصية',
    subtitle: 'كيف نحافظ على خصوصية بياناتك في 2b SAYS.',
    body_markdown: `نجمع فقط البيانات اللازمة لتجهيز طلبك وتوصيله، ولا نبيع بيانات العملاء أو نشاركها مع أي جهة خارجية.`,
  },
  'terms-conditions': {
    title: 'الشروط والأحكام',
    subtitle: 'شروط الطلب والتصنيع والدفع.',
    body_markdown: `جميع الأسعار بالجنيه المصري. يبدأ تصنيع القطع المخصصة بعد تأكيد ديبوزيت 50% أو سداد كامل المبلغ.`,
  },
  'shipping-policy': {
    title: 'سياسة الشحن والتوصيل',
    subtitle: 'تُصنع خصيصًا وتصلك خلال 8 إلى 10 أيام عمل.',
    body_markdown: `تُصنع جميع قطع 2b SAYS خصيصًا عند الطلب. تستغرق مدة التجهيز والتوصيل من 8 إلى 10 أيام عمل إلى جميع محافظات مصر بعد تأكيد الطلب.\n\nالطلبات التي تتجاوز 4,000 ج.م تحصل تلقائيًا على شحن مجاني.`,
  },
  'return-policy': {
    title: 'سياسة الاستبدال والاسترجاع',
    subtitle: 'استبدال سريع في حال وجود أي تلف أثناء الشحن.',
    body_markdown: `يرجى فحص الطرد عند الاستلام. في حال وجود أي تلف ناتج عن الشحن أو مشكلة في الصوت، تواصل معنا عبر واتساب على الرقم 01554941515 خلال 48 ساعة مع صور واضحة لنرتب لك استبدالًا سريعًا.`,
  },
};

export function getLocalizedSectionText(
  key: string,
  dbTitle: string,
  dbSubtitle: string,
  dbContent: Record<string, unknown>,
  lang: Lang
) {
  const en = SEEDED_EN_SECTIONS[key];
  const ar = SEEDED_AR_SECTIONS[key];
  const stringFields = [
    'kicker',
    'primaryCtaLabel',
    'secondaryCtaLabel',
    'ctaLabel',
    'badgeText',
    'placeholder',
    'buttonLabel',
  ] as const;

  if (lang === 'en' && en) {
    const nextContent: Record<string, unknown> = { ...dbContent };
    for (const field of stringFields) {
      const val = dbContent[field];
      if (en[field] !== undefined && ar && val === ar[field]) {
        nextContent[field] = en[field];
      }
    }
    if (en.items && ar?.items && JSON.stringify(dbContent.items) === JSON.stringify(ar.items)) {
      nextContent.items = en.items;
    }
    const useEnTitle = Boolean(ar && dbTitle === ar.title);
    const useEnSubtitle = Boolean(ar && dbSubtitle === ar.subtitle);
    return {
      title: useEnTitle ? en.title : dbTitle,
      subtitle: useEnSubtitle ? en.subtitle : dbSubtitle,
      content: nextContent,
    };
  }

  if (lang === 'ar' && ar) {
    const nextContent: Record<string, unknown> = { ...dbContent };
    for (const field of stringFields) {
      const val = dbContent[field];
      if (ar[field] !== undefined && en && val === en[field]) {
        nextContent[field] = ar[field];
      }
    }
    if (ar.items && en?.items && JSON.stringify(dbContent.items) === JSON.stringify(en.items)) {
      nextContent.items = ar.items;
    }
    return {
      title: en && dbTitle === en.title ? ar.title : dbTitle,
      subtitle: en && dbSubtitle === en.subtitle ? ar.subtitle : dbSubtitle,
      content: nextContent,
    };
  }

  return { title: dbTitle, subtitle: dbSubtitle, content: dbContent };
}

export function getLocalizedCategoryText(slug: string, dbName: string, dbDesc: string, lang: Lang) {
  if (lang === 'en' && SEEDED_EN_CATEGORIES[slug]) {
    const en = SEEDED_EN_CATEGORIES[slug];
    const ar = SEEDED_AR_CATEGORIES[slug];
    return {
      name: ar && dbName === ar.name ? en.name : dbName,
      description: ar && dbDesc === ar.description ? en.description : dbDesc,
    };
  }
  return { name: dbName, description: dbDesc };
}

export function getLocalizedProductText<
  T extends {
    slug: string;
    name: string;
    short_description: string;
    full_description: string;
    dimensions: string;
    materials: string;
    care_info: string;
    specifications?: Array<{ label: string; value: string }>;
    tags?: string[];
    variants?: Array<{
      id?: number;
      product_id?: number;
      name: string;
      option_value: string;
      price_delta: number;
      stock_quantity: number;
      sku_suffix: string;
    }>;
  },
>(product: T, lang: Lang): T {
  if (lang === 'en' && SEEDED_EN_PRODUCTS[product.slug]) {
    const en = SEEDED_EN_PRODUCTS[product.slug];
    const ar = SEEDED_AR_PRODUCTS[product.slug];
    const localizedVariants =
      en.variantMap && product.variants
        ? product.variants.map((v) => {
            const enVar = en.variantMap?.[v.sku_suffix];
            const arVar = ar?.variantMap?.[v.sku_suffix];
            if (!enVar || !arVar) return v;
            return {
              ...v,
              name: v.name === arVar.name ? enVar.name : v.name,
              option_value: v.option_value === arVar.option_value ? enVar.option_value : v.option_value,
            };
          })
        : product.variants;

    return {
      ...product,
      name: ar && product.name === ar.name ? en.name : product.name,
      short_description: ar && product.short_description === ar.short_description ? en.short_description : product.short_description,
      full_description: ar && product.full_description === ar.full_description ? en.full_description : product.full_description,
      dimensions: ar && product.dimensions === ar.dimensions ? en.dimensions : product.dimensions,
      materials: ar && product.materials === ar.materials ? en.materials : product.materials,
      care_info: ar && product.care_info === ar.care_info ? en.care_info : product.care_info,
      specifications:
        en.specifications && ar?.specifications && JSON.stringify(product.specifications) === JSON.stringify(ar.specifications)
          ? en.specifications
          : product.specifications,
      tags:
        en.tags && ar?.tags && JSON.stringify(product.tags) === JSON.stringify(ar.tags)
          ? en.tags
          : product.tags,
      variants: localizedVariants,
    };
  }
  return product;
}

export function getLocalizedCmsPage<T extends { slug: string; title: string; subtitle: string; body_markdown: string }>(
  page: T,
  lang: Lang
): T {
  if (lang === 'en' && SEEDED_EN_CMS[page.slug]) {
    const en = SEEDED_EN_CMS[page.slug];
    const ar = SEEDED_AR_CMS[page.slug];
    return {
      ...page,
      title: ar && page.title === ar.title ? en.title : page.title,
      subtitle: ar && page.subtitle === ar.subtitle ? en.subtitle : page.subtitle,
      body_markdown: ar && page.body_markdown === ar.body_markdown ? en.body_markdown : page.body_markdown,
    };
  }
  return page;
}
