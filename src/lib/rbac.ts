import type {
  AccountingOverviewResponse,
  AdminRole,
  Customer,
  CustomRoleDefinition,
  Order,
  PermissionKey,
  PermissionOverrides,
  Product,
} from '../types';

export type PermissionSensitivity = 'standard' | 'sensitive' | 'critical';
export type PermissionActionType = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'manage' | 'field';

export type PermissionCategoryId =
  | 'overview'
  | 'orders'
  | 'finance'
  | 'accounting'
  | 'products'
  | 'inventory'
  | 'customers'
  | 'categories'
  | 'reviews'
  | 'coupons'
  | 'storefront'
  | 'reports'
  | 'settings'
  | 'team';

export interface PermissionCategoryMeta {
  id: PermissionCategoryId;
  label: string;
  label_ar: string;
  description: string;
  description_ar: string;
}

export interface PermissionDefinition {
  key: PermissionKey;
  category: PermissionCategoryId;
  label: string;
  label_ar: string;
  description: string;
  description_ar: string;
  action: PermissionActionType;
  sensitivity: PermissionSensitivity;
}

export interface BuiltinRolePreset {
  id: AdminRole;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  permissions: PermissionKey[];
}

export type AdminModuleKey =
  | 'overview'
  | 'products'
  | 'reviews'
  | 'categories'
  | 'orders'
  | 'tracking'
  | 'finance'
  | 'customers'
  | 'inventory'
  | 'homepage'
  | 'cms'
  | 'coupons'
  | 'settings'
  | 'users'
  | 'reports';

export const PERMISSION_CATEGORIES: PermissionCategoryMeta[] = [
  {
    id: 'overview',
    label: 'Dashboard & Overview',
    label_ar: 'لوحة القيادة والملخص العام',
    description: 'Control dashboard access, revenue KPI cards, charts, activity feed, and alerts.',
    description_ar: 'التحكم في الدخول للوحة القيادة وبطاقات المبيعات والرسوم البيانية وسجل النشاط والتنبيهات.',
  },
  {
    id: 'orders',
    label: 'Orders, Payments & Refunds',
    label_ar: 'الطلبات والمدفوعات والاستردادات',
    description: 'Granular control over order workflow, customer contact details, payment proofs, and refunds.',
    description_ar: 'تحكم دقيق في إدارة الطلبات وبيانات العملاء وإيصالات الدفع واعتمادها والمرتجعات.',
  },
  {
    id: 'finance',
    label: 'Finance, Cash Flow & Expenses',
    label_ar: 'الإدارة المالية والكاش والمصاريف',
    description: 'Control sales overview, available cash, net profit, COD collection, expenses, and financial exports.',
    description_ar: 'التحكم في المبيعات والكاش المتاح وصافي الربح وتحصيل الشحن والمصاريف والتقارير المالية.',
  },
  {
    id: 'accounting',
    label: 'Accounting, Banking & Treasury',
    label_ar: 'المحاسبة والبنوك والخزينة',
    description: 'Control general ledger, P&L/Balance Sheet statements, bank balances, transfers, and reconciliation.',
    description_ar: 'التحكم في دفتر الأستاذ والقوائم المالية وأرصدة البنوك والمحافظ والتحويلات والمطابقة البنكية.',
  },
  {
    id: 'products',
    label: 'Products & Purchase Costs',
    label_ar: 'المنتجات وتكاليف الشراء',
    description: 'Separate product catalog editing from confidential product purchase cost and unit margins.',
    description_ar: 'فصل إدارة كتالوج المنتجات عن تكلفة الشراء السرية وهوامش ربح القطعة.',
  },
  {
    id: 'inventory',
    label: 'Inventory & Stock Valuation',
    label_ar: 'المخزون وتقييم البضاعة',
    description: 'Allow warehouse stock counts and adjustments without revealing inventory cost valuation.',
    description_ar: 'السماح بإدارة كميات المخزون والتعديلات دون كشف القيمة المالية للمخزون.',
  },
  {
    id: 'customers',
    label: 'Customers & Personal Data',
    label_ar: 'العملاء والبيانات الشخصية',
    description: 'Control customer directory access, personal contact PII, lifetime spend, and segmentation.',
    description_ar: 'التحكم في عرض دليل العملاء وأرقام الهواتف والعناوين وإجمالي الإنفاق وتصنيف العملاء.',
  },
  {
    id: 'categories',
    label: 'Categories',
    label_ar: 'الأقسام والتصنيفات',
    description: 'Manage storefront product categories and display order.',
    description_ar: 'إدارة أقسام المتجر وترتيب ظهورها.',
  },
  {
    id: 'reviews',
    label: 'Reviews & Moderation',
    label_ar: 'التقييمات والمراجعة',
    description: 'View, approve, reject, or delete customer product reviews.',
    description_ar: 'عرض واعتماد ورفض وحذف تقييمات العملاء للمنتجات.',
  },
  {
    id: 'coupons',
    label: 'Coupons & Promotions',
    label_ar: 'الكوبونات والعروض الترويجية',
    description: 'Create, edit, activate, and delete discount codes.',
    description_ar: 'إنشاء وتعديل وتفعيل وحذف أكواد الخصم.',
  },
  {
    id: 'storefront',
    label: 'Storefront & CMS Pages',
    label_ar: 'الواجهة والصفحات التعريفية',
    description: 'Control homepage builder sections and static content pages.',
    description_ar: 'التحكم في أقسام الصفحة الرئيسية وصفحات المحتوى الثابتة.',
  },
  {
    id: 'reports',
    label: 'Reports & Business Intelligence',
    label_ar: 'التقارير وذكاء الأعمال',
    description: 'Separate operational volume reports from sensitive financial revenue, profit, and export data.',
    description_ar: 'فصل التقارير التشغيلية عن تقارير الإيرادات والأرباح وتصدير البيانات المالية.',
  },
  {
    id: 'settings',
    label: 'Store Settings & Payment Config',
    label_ar: 'إعدادات المتجر وبوابات الدفع',
    description: 'Control general store settings, shipping rates, payment accounts, and newsletter subscribers.',
    description_ar: 'التحكم في الإعدادات العامة وأسعار الشحن وحسابات الدفع وقائمة النشرة البريدية.',
  },
  {
    id: 'team',
    label: 'Team, Roles & Security Audit',
    label_ar: 'الفريق والأدوار وسجل الأمان',
    description: 'Manage staff accounts, custom role templates, permissions, and read-only security audit logs.',
    description_ar: 'إدارة حسابات الفريق والأدوار المخصصة والصلاحيات والاطلاع على سجل الأمان غير القابل للتعديل.',
  },
];

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // 1. OVERVIEW
  {
    key: 'overview.view',
    category: 'overview',
    label: 'Access Overview Dashboard',
    label_ar: 'الدخول للوحة القيادة الرئيسية',
    description: 'Open the main dashboard overview page.',
    description_ar: 'فتح الصفحة الرئيسية للوحة التحكم.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'overview.metrics.revenue',
    category: 'overview',
    label: 'View Total Sales & Revenue KPIs',
    label_ar: 'عرض إجمالي المبيعات والإيرادات',
    description: 'See Total Sales, Collected Revenue cards, and daily revenue chart on the overview.',
    description_ar: 'رؤية بطاقات إجمالي المبيعات والإيرادات المحصلة والرسم البياني للإيرادات.',
    action: 'field',
    sensitivity: 'sensitive',
  },
  {
    key: 'overview.metrics.orders',
    category: 'overview',
    label: 'View Order Volume & Recent Orders',
    label_ar: 'عرض أعداد الطلبات وأحدث الطلبات',
    description: 'See order counters and the recent orders preview widget.',
    description_ar: 'رؤية إحصائيات عدد الطلبات وقائمة أحدث الطلبات.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'overview.metrics.products',
    category: 'overview',
    label: 'View Product & Stock Alerts',
    label_ar: 'عرض إحصائيات المنتجات وتنبيهات المخزون',
    description: 'See best-selling products and low-stock warning cards.',
    description_ar: 'رؤية المنتجات الأكثر مبيعاً وتنبيهات قرب نفاد المخزون.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'overview.activity_feed',
    category: 'overview',
    label: 'View Staff Activity Feed',
    label_ar: 'عرض سجل نشاط الفريق',
    description: 'See recent staff actions inside the dashboard overview.',
    description_ar: 'الاطلاع على آخر إجراءات الموظفين في لوحة القيادة.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'overview.notifications',
    category: 'overview',
    label: 'View & Clear Notifications',
    label_ar: 'عرض وتحديث الإشعارات',
    description: 'Read dashboard notifications matching granted modules and mark them as read.',
    description_ar: 'قراءة إشعارات النظام المرتبطة بصلاحيات الموظف وتعليمها كمقروءة.',
    action: 'view',
    sensitivity: 'standard',
  },

  // 2. ORDERS
  {
    key: 'orders.view',
    category: 'orders',
    label: 'View Orders & Tracking',
    label_ar: 'عرض الطلبات والتتبع',
    description: 'Access Orders and Shipment Tracking pages and browse order lists.',
    description_ar: 'فتح صفحات الطلبات وتتبع الشحن واستعراض قائمة الطلبات.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'orders.create',
    category: 'orders',
    label: 'Create Manual Orders',
    label_ar: 'إنشاء طلبات يدوية',
    description: 'Create new phone, WhatsApp, or social orders manually.',
    description_ar: 'إضافة طلبات جديدة يدوياً من الهاتف أو واتساب أو السوشيال ميديا.',
    action: 'create',
    sensitivity: 'standard',
  },
  {
    key: 'orders.edit',
    category: 'orders',
    label: 'Edit Order Status & Shipping',
    label_ar: 'تعديل حالة الطلب والشحن',
    description: 'Update order workflow status, courier carrier, tracking code, and voice status.',
    description_ar: 'تحديث حالة الطلب وشركة الشحن ورقم التتبع وحالة الصوت.',
    action: 'edit',
    sensitivity: 'standard',
  },
  {
    key: 'orders.delete',
    category: 'orders',
    label: 'Delete Orders',
    label_ar: 'حذف الطلبات',
    description: 'Permanently delete orders from the database.',
    description_ar: 'حذف الطلبات نهائياً من قاعدة البيانات.',
    action: 'delete',
    sensitivity: 'critical',
  },
  {
    key: 'orders.customer_pii',
    category: 'orders',
    label: 'View Customer Phone & Address on Orders',
    label_ar: 'عرض رقم الهاتف والعنوان في الطلبات',
    description: 'Reveal full customer phone, WhatsApp, and street address. Masked server-side if disabled.',
    description_ar: 'إظهار رقم الهاتف وواتساب والعنوان الكامل للعميل (يُحجب من الخادم عند الإلغاء).',
    action: 'field',
    sensitivity: 'sensitive',
  },
  {
    key: 'orders.payment_status',
    category: 'orders',
    label: 'View Order Payment Status',
    label_ar: 'عرض حالة الدفع للطلب',
    description: 'See whether an order is paid, pending, or rejected without revealing payment proof details.',
    description_ar: 'معرفة حالة الدفع (مدفوع / معلق) دون كشف تفاصيل التحويل والإيصالات.',
    action: 'field',
    sensitivity: 'standard',
  },
  {
    key: 'orders.payment_details',
    category: 'orders',
    label: 'View Payment Receipts & Transfer Details',
    label_ar: 'عرض تفاصيل الدفع وإيصالات التحويل',
    description: 'View transaction references, uploaded transfer proofs, deposit amounts, and remaining COD.',
    description_ar: 'رؤية أرقام المرجع وصور إيصالات التحويل ومبالغ العربون والمتبقي.',
    action: 'field',
    sensitivity: 'sensitive',
  },
  {
    key: 'orders.approve_payment',
    category: 'orders',
    label: 'Approve / Reject Customer Payments',
    label_ar: 'اعتماد أو رفض مدفوعات العملاء',
    description: 'Confirm or reject uploaded transfer receipts and mark prepayments as paid.',
    description_ar: 'تأكيد أو رفض إيصالات التحويل المرفوعة وتغيير حالة الدفع إلى مدفوع.',
    action: 'approve',
    sensitivity: 'sensitive',
  },
  {
    key: 'orders.refunds',
    category: 'orders',
    label: 'Process Refunds & Financial Adjustments',
    label_ar: 'تنفيذ الاستردادات والتسويات المالية',
    description: 'Approve/execute customer refunds, set refunded amounts, and confirm physical return restocking.',
    description_ar: 'اعتماد وتنفيذ استرداد الأموال وتحديد المبالغ المستردة وتأكيد عودة المخزون.',
    action: 'approve',
    sensitivity: 'critical',
  },
  {
    key: 'orders.export',
    category: 'orders',
    label: 'Export Orders & Download Invoices',
    label_ar: 'تصدير الطلبات وتحميل الفواتير',
    description: 'Download order CSV exports and PDF order reports/invoices.',
    description_ar: 'تصدير بيانات الطلبات وتحميل ملفات الفواتير بصيغة PDF.',
    action: 'export',
    sensitivity: 'sensitive',
  },
  {
    key: 'orders.internal_notes',
    category: 'orders',
    label: 'View & Edit Internal Order Notes',
    label_ar: 'عرض وتعديل الملاحظات الداخلية وسجل واتساب',
    description: 'Read/write staff-only internal order notes and WhatsApp dispatch history.',
    description_ar: 'قراءة وكتابة الملاحظات الداخلية للفريق وسجل رسائل واتساب.',
    action: 'field',
    sensitivity: 'standard',
  },

  // 3. FINANCE, PROFIT & EXPENSES
  {
    key: 'finance.view',
    category: 'finance',
    label: 'Access Finance Dashboard',
    label_ar: 'الدخول لقسم الإدارة المالية',
    description: 'Open the Finance section in the admin navigation.',
    description_ar: 'فتح صفحة الإدارة المالية من القائمة الجانبية.',
    action: 'view',
    sensitivity: 'sensitive',
  },
  {
    key: 'finance.metrics.revenue',
    category: 'finance',
    label: 'View Sales, Money Collected & Available Cash',
    label_ar: 'عرض المبيعات والكاش المحصل والمتاح',
    description: 'See total sales, collected payments, other income, and available cash.',
    description_ar: 'الاطلاع على إجمالي المبيعات والمدفوعات المحصلة والدخل الآخر والكاش المتاح.',
    action: 'field',
    sensitivity: 'sensitive',
  },
  {
    key: 'finance.metrics.profit',
    category: 'finance',
    label: 'View Product Costs, Net Profit & Margins',
    label_ar: 'عرض تكلفة المنتجات وصافي الربح وهوامش الربح',
    description: 'Reveal cost of products sold, gross profit, net profit, and profit margin percentages.',
    description_ar: 'إظهار تكلفة المنتجات المباعة ومجمل الربح وصافي الربح ونسب الهوامش.',
    action: 'field',
    sensitivity: 'critical',
  },
  {
    key: 'finance.metrics.cod',
    category: 'finance',
    label: 'View Pending Courier COD Cash',
    label_ar: 'عرض مبالغ الشحن المعلقة (COD)',
    description: 'Inspect delivered COD orders awaiting cash collection from couriers.',
    description_ar: 'استعراض طلبات الدفع عند الاستلام والمبالغ المعلقة لدى شركات الشحن.',
    action: 'view',
    sensitivity: 'sensitive',
  },
  {
    key: 'finance.cod_settle',
    category: 'finance',
    label: 'Confirm Courier COD Cash Received',
    label_ar: 'تأكيد استلام كاش شركات الشحن',
    description: 'Mark courier COD orders as cash received into available cash.',
    description_ar: 'تعليم طلبات الشحن كمستلمة الكاش وإضافتها للكاش المتاح.',
    action: 'approve',
    sensitivity: 'sensitive',
  },
  {
    key: 'finance.expenses.view_all',
    category: 'finance',
    label: 'View All Company Expenses',
    label_ar: 'عرض جميع مصاريف الشركة',
    description: 'View the complete company expense ledger, totals, and category breakdown.',
    description_ar: 'الاطلاع على كافة مصاريف الشركة وإجمالياتها وتوزيعها حسب الفئة.',
    action: 'view',
    sensitivity: 'sensitive',
  },
  {
    key: 'finance.expenses.view_own',
    category: 'finance',
    label: 'View Own Recorded Expenses Only',
    label_ar: 'عرض المصاريف التي سجلها الموظف فقط',
    description: 'Allows a staff member to view only expenses they personally recorded without seeing other company expenses.',
    description_ar: 'تمكين الموظف من رؤية المصاريف التي أضافها بنفسه فقط دون باقي مصاريف الشركة.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'finance.expenses.create',
    category: 'finance',
    label: 'Record New Expenses',
    label_ar: 'تسجيل مصاريف جديدة',
    description: 'Submit new operational or direct expenses.',
    description_ar: 'إضافة مصروف تشغيلي أو مباشر جديد.',
    action: 'create',
    sensitivity: 'standard',
  },
  {
    key: 'finance.expenses.edit',
    category: 'finance',
    label: 'Edit Expenses & Payment Status',
    label_ar: 'تعديل المصاريف وحالة سدادها',
    description: 'Modify expense amounts, dates, categories, and paid/pending status.',
    description_ar: 'تعديل مبالغ وتواريخ وفئات المصاريف وتحديث حالة السداد.',
    action: 'edit',
    sensitivity: 'sensitive',
  },
  {
    key: 'finance.expenses.delete',
    category: 'finance',
    label: 'Delete Expenses',
    label_ar: 'حذف المصاريف',
    description: 'Remove recorded expenses from the ledger.',
    description_ar: 'حذف المصاريف المسجلة من الدفتر.',
    action: 'delete',
    sensitivity: 'sensitive',
  },
  {
    key: 'finance.export',
    category: 'finance',
    label: 'Export Financial Reports (CSV)',
    label_ar: 'تصدير التقارير المالية (CSV)',
    description: 'Download money-in, expenses, COD settlements, and profit reports as CSV.',
    description_ar: 'تحميل تقارير الدخل والمصاريف وتحصيلات الشحن والأرباح كملفات CSV.',
    action: 'export',
    sensitivity: 'sensitive',
  },

  // 4. ACCOUNTING, BANKING & TREASURY
  {
    key: 'accounting.view',
    category: 'accounting',
    label: 'View Chart of Accounts, Trial Balance & Ledger',
    label_ar: 'عرض شجرة الحسابات وميزان المراجعة ودفتر الأستاذ',
    description: 'Inspect double-entry journal entries, account balances, and trial balance.',
    description_ar: 'الاطلاع على قيود اليومية المزدوجة وأرصدة الحسابات وميزان المراجعة.',
    action: 'view',
    sensitivity: 'sensitive',
  },
  {
    key: 'accounting.statements',
    category: 'accounting',
    label: 'View Financial Statements (P&L & Balance Sheet)',
    label_ar: 'عرض القوائم المالية (قائمة الدخل والميزانية)',
    description: 'Access Income Statement (P&L), Balance Sheet, and equity/retained earnings.',
    description_ar: 'الاطلاع على قائمة الدخل والميزانية العمومية وحقوق الملكية.',
    action: 'view',
    sensitivity: 'sensitive',
  },
  {
    key: 'accounting.journals.create',
    category: 'accounting',
    label: 'Post Manual Journal Entries',
    label_ar: 'ترحيل قيود يومية يدوية',
    description: 'Post balanced manual accounting entries (capital, adjustments, opening balances).',
    description_ar: 'إنشاء وترحيل قيود محاسبية يدوية متوازنة (رأس مال، تسويات، أرصدة افتتاحية).',
    action: 'create',
    sensitivity: 'critical',
  },
  {
    key: 'accounting.journals.reverse',
    category: 'accounting',
    label: 'Reverse Posted Journal Entries',
    label_ar: 'عكس القيود المحاسبية المرحلة',
    description: 'Issue controlled audit-trailed reversal entries for posted manual journals.',
    description_ar: 'إصدار قيود عكسية موثقة لتصحيح القيود اليدوية المرحلة.',
    action: 'approve',
    sensitivity: 'critical',
  },
  {
    key: 'treasury.view_balances',
    category: 'accounting',
    label: 'View Bank, Wallet & Cash Balances',
    label_ar: 'عرض أرصدة البنوك والمحافظ والخزينة',
    description: 'View live balances and cash-flow breakdowns for Bank, InstaPay, Vodafone Cash, and Cash on Hand.',
    description_ar: 'الاطلاع على الأرصدة الفعلية والتدفقات النقدية للبنك وإنستاباي وفودافون كاش والخزينة.',
    action: 'field',
    sensitivity: 'critical',
  },
  {
    key: 'treasury.transfers',
    category: 'accounting',
    label: 'Record Internal Treasury Transfers',
    label_ar: 'تسجيل تحويلات الخزينة الداخلية',
    description: 'Move funds between Cash, Bank, Wallet, and Clearing accounts.',
    description_ar: 'تنفيذ قيود تحويل داخلي بين الخزينة والبنك والمحافظ الإلكترونية.',
    action: 'create',
    sensitivity: 'critical',
  },
  {
    key: 'treasury.reconcile',
    category: 'accounting',
    label: 'Perform Bank & Payment Reconciliation',
    label_ar: 'إجراء المطابقة البنكية ومطابقة المدفوعات',
    description: 'Record bank statement balances and match/unmatch ledger transactions.',
    description_ar: 'إدخال أرصدة كشوف البنك ومطابقة وفك مطابقة المعاملات المالية.',
    action: 'approve',
    sensitivity: 'critical',
  },

  // 5. PRODUCTS & PURCHASE COSTS
  {
    key: 'products.view',
    category: 'products',
    label: 'View Products Catalog',
    label_ar: 'عرض كتالوج المنتجات',
    description: 'Browse products, SKUs, selling prices, variants, and publication status.',
    description_ar: 'استعراض المنتجات وأكوادها وأسعار البيع والمتغيرات وحالة النشر.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'products.create',
    category: 'products',
    label: 'Create & Duplicate Products',
    label_ar: 'إضافة وتكرار المنتجات',
    description: 'Add new products and duplicate existing items.',
    description_ar: 'إنشاء منتجات جديدة أو نسخ منتجات حالية.',
    action: 'create',
    sensitivity: 'standard',
  },
  {
    key: 'products.edit',
    category: 'products',
    label: 'Edit Products & Selling Prices',
    label_ar: 'تعديل المنتجات وأسعار البيع',
    description: 'Update product descriptions, images, selling prices, variants, and status.',
    description_ar: 'تحديث بيانات وصور وأسعار البيع والمتغيرات وحالة المنتجات.',
    action: 'edit',
    sensitivity: 'standard',
  },
  {
    key: 'products.delete',
    category: 'products',
    label: 'Delete Products',
    label_ar: 'حذف المنتجات',
    description: 'Delete individual or bulk products from the catalog.',
    description_ar: 'حذف المنتجات فردياً أو بشكل جماعي من الكتالوج.',
    action: 'delete',
    sensitivity: 'sensitive',
  },
  {
    key: 'products.view_cost',
    category: 'products',
    label: 'View Product Purchase Costs & Unit Margins',
    label_ar: 'عرض تكلفة شراء المنتج وهامش ربح القطعة',
    description: 'Reveal confidential product purchase cost (`cost_price`). Stripped from API payloads if disabled.',
    description_ar: 'إظهار سعر الشراء والتكلفة السرية للمنتج (يُحجب بالكامل من الخادم عند الإلغاء).',
    action: 'field',
    sensitivity: 'critical',
  },
  {
    key: 'products.edit_cost',
    category: 'products',
    label: 'Edit Product Purchase Costs',
    label_ar: 'تعديل تكلفة شراء المنتج',
    description: 'Modify product unit purchase cost (`cost_price`). Ignored on server if disabled.',
    description_ar: 'تعديل تكلفة الشراء للمنتجات (يرفض الخادم تعديل التكلفة عند الإلغاء).',
    action: 'edit',
    sensitivity: 'critical',
  },
  {
    key: 'products.media_upload',
    category: 'products',
    label: 'Upload Store & Product Media',
    label_ar: 'رفع صور ووسائط المتجر',
    description: 'Upload images for products, categories, and storefront banners.',
    description_ar: 'رفع الصور للمنتجات والأقسام والبانرات.',
    action: 'create',
    sensitivity: 'standard',
  },

  // 6. INVENTORY & VALUATION
  {
    key: 'inventory.view',
    category: 'inventory',
    label: 'View Inventory & Stock Movements',
    label_ar: 'عرض المخزون وحركات الصرف والإضافة',
    description: 'Inspect stock levels, low-stock thresholds, and stock audit logs.',
    description_ar: 'مراقبة كميات المخزون وحدود إعادة الطلب وسجل حركات المخزون.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'inventory.adjust',
    category: 'inventory',
    label: 'Adjust Stock Quantities',
    label_ar: 'تعديل كميات المخزون',
    description: 'Perform restocks, manual corrections, and stock write-offs.',
    description_ar: 'إضافة بضاعة جديدة وتسوية وتعديل كميات المخزون.',
    action: 'edit',
    sensitivity: 'standard',
  },
  {
    key: 'inventory.valuation',
    category: 'inventory',
    label: 'View Inventory Cost Valuation',
    label_ar: 'عرض القيمة المالية للمخزون',
    description: 'Reveal total inventory asset cost value and unit cost valuation. Stripped server-side if disabled.',
    description_ar: 'كشف إجمالي قيمة المخزون بالتكلفة وسعر تكلفة كل صنف (يُحجب من الخادم عند الإلغاء).',
    action: 'field',
    sensitivity: 'critical',
  },

  // 7. CUSTOMERS
  {
    key: 'customers.view',
    category: 'customers',
    label: 'View Customers Directory',
    label_ar: 'عرض دليل العملاء',
    description: 'Access the Customers module and view customer profiles and order counts.',
    description_ar: 'فتح صفحة العملاء واستعراض قائمة العملاء وعدد طلباتهم.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'customers.pii',
    category: 'customers',
    label: 'View Customer Contact Details (PII)',
    label_ar: 'عرض البيانات الشخصية للعملاء (الهاتف والعنوان)',
    description: 'View full customer phone, WhatsApp, and street address. Masked server-side if disabled.',
    description_ar: 'إظهار الهاتف وواتساب والعنوان الكامل للعميل (يُحجب من الخادم عند الإلغاء).',
    action: 'field',
    sensitivity: 'sensitive',
  },
  {
    key: 'customers.spend_metrics',
    category: 'customers',
    label: 'View Customer Lifetime Spend',
    label_ar: 'عرض إجمالي إنفاق العميل',
    description: 'Reveal customer total spent and financial order totals. Redacted server-side if disabled.',
    description_ar: 'إظهار إجمالي مبالغ مشتريات العميل (يُحجب من الخادم عند الإلغاء).',
    action: 'field',
    sensitivity: 'sensitive',
  },
  {
    key: 'customers.edit',
    category: 'customers',
    label: 'Edit Customer Segment & Notes',
    label_ar: 'تعديل تصنيف العميل وملاحظاته',
    description: 'Change customer VIP/Normal/Blacklist status and update CRM notes.',
    description_ar: 'تغيير تصنيف العميل (عادي / VIP / محظور) وتحديث الملاحظات.',
    action: 'edit',
    sensitivity: 'standard',
  },

  // 8. CATEGORIES
  {
    key: 'categories.view',
    category: 'categories',
    label: 'View Categories',
    label_ar: 'عرض الأقسام',
    description: 'View product categories.',
    description_ar: 'استعراض أقسام المنتجات.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'categories.create',
    category: 'categories',
    label: 'Create Categories',
    label_ar: 'إنشاء أقسام جديدة',
    description: 'Add new product categories.',
    description_ar: 'إضافة أقسام منتجات جديدة.',
    action: 'create',
    sensitivity: 'standard',
  },
  {
    key: 'categories.edit',
    category: 'categories',
    label: 'Edit Categories',
    label_ar: 'تعديل الأقسام',
    description: 'Rename, reorder, or hide/show categories.',
    description_ar: 'تعديل أسماء وترتيب وظهور الأقسام.',
    action: 'edit',
    sensitivity: 'standard',
  },
  {
    key: 'categories.delete',
    category: 'categories',
    label: 'Delete Categories',
    label_ar: 'حذف الأقسام',
    description: 'Remove product categories.',
    description_ar: 'حذف أقسام المنتجات.',
    action: 'delete',
    sensitivity: 'standard',
  },

  // 9. REVIEWS
  {
    key: 'reviews.view',
    category: 'reviews',
    label: 'View Customer Reviews',
    label_ar: 'عرض تقييمات العملاء',
    description: 'Inspect submitted customer reviews and ratings.',
    description_ar: 'استعراض تقييمات وآراء العملاء.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'reviews.moderate',
    category: 'reviews',
    label: 'Approve / Reject Reviews',
    label_ar: 'اعتماد أو رفض التقييمات',
    description: 'Publish or reject pending product reviews.',
    description_ar: 'نشر أو رفض التقييمات قيد المراجعة.',
    action: 'approve',
    sensitivity: 'standard',
  },
  {
    key: 'reviews.delete',
    category: 'reviews',
    label: 'Delete Reviews',
    label_ar: 'حذف التقييمات',
    description: 'Permanently delete reviews.',
    description_ar: 'حذف التقييمات نهائياً.',
    action: 'delete',
    sensitivity: 'standard',
  },

  // 10. COUPONS
  {
    key: 'coupons.view',
    category: 'coupons',
    label: 'View Coupons',
    label_ar: 'عرض الكوبونات',
    description: 'Inspect discount codes and usage counters.',
    description_ar: 'استعراض أكواد الخصم ومرات استخدامها.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'coupons.create',
    category: 'coupons',
    label: 'Create Coupons',
    label_ar: 'إنشاء كوبونات خصم',
    description: 'Create new promotional coupons.',
    description_ar: 'إنشاء أكواد خصم ترويجية جديدة.',
    action: 'create',
    sensitivity: 'standard',
  },
  {
    key: 'coupons.edit',
    category: 'coupons',
    label: 'Edit Coupons',
    label_ar: 'تعديل الكوبونات',
    description: 'Update coupon values, limits, and active status.',
    description_ar: 'تعديل قيم وشروط وتفعيل أكواد الخصم.',
    action: 'edit',
    sensitivity: 'standard',
  },
  {
    key: 'coupons.delete',
    category: 'coupons',
    label: 'Delete Coupons',
    label_ar: 'حذف الكوبونات',
    description: 'Delete discount codes.',
    description_ar: 'حذف أكواد الخصم.',
    action: 'delete',
    sensitivity: 'standard',
  },

  // 11. STOREFRONT & CMS
  {
    key: 'homepage.view',
    category: 'storefront',
    label: 'View Homepage Builder',
    label_ar: 'عرض منشئ الصفحة الرئيسية',
    description: 'Inspect homepage layout sections.',
    description_ar: 'استعراض أقسام الصفحة الرئيسية.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'homepage.edit',
    category: 'storefront',
    label: 'Edit Homepage Sections',
    label_ar: 'تعديل أقسام الصفحة الرئيسية',
    description: 'Modify hero banners, headlines, and homepage section ordering.',
    description_ar: 'تعديل البانرات والعناوين وترتيب الصفحة الرئيسية.',
    action: 'edit',
    sensitivity: 'standard',
  },
  {
    key: 'cms.view',
    category: 'storefront',
    label: 'View CMS Pages',
    label_ar: 'عرض الصفحات التعريفية',
    description: 'View About, Policies, FAQ, and custom content pages.',
    description_ar: 'استعراض صفحات من نحن والسياسات والأسئلة الشائعة.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'cms.edit',
    category: 'storefront',
    label: 'Create & Edit CMS Pages',
    label_ar: 'إنشاء وتعديل الصفحات التعريفية',
    description: 'Publish and edit store content pages.',
    description_ar: 'نشر وتعديل محتوى الصفحات التعريفية.',
    action: 'edit',
    sensitivity: 'standard',
  },
  {
    key: 'cms.delete',
    category: 'storefront',
    label: 'Delete CMS Pages',
    label_ar: 'حذف الصفحات التعريفية',
    description: 'Delete static content pages.',
    description_ar: 'حذف الصفحات التعريفية.',
    action: 'delete',
    sensitivity: 'standard',
  },

  // 12. REPORTS & BI
  {
    key: 'reports.view',
    category: 'reports',
    label: 'Access Reports & Analytics',
    label_ar: 'الدخول لصفحة التقارير والتحليلات',
    description: 'Open Reports & Analytics to inspect order volumes, unit counts, and operational metrics.',
    description_ar: 'فتح صفحة التقارير لاستعراض أعداد الطلبات والوحدات المباعة والمؤشرات التشغيلية.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'reports.financial_metrics',
    category: 'reports',
    label: 'View Financial Figures in Reports & BI',
    label_ar: 'عرض الأرقام المالية والأرباح في التقارير',
    description: 'Reveal revenue, profit, margins, discounts, and cost figures inside Reports and Business Intelligence.',
    description_ar: 'إظهار الإيرادات والأرباح والهوامش والخصومات والتكاليف في التقارير وذكاء الأعمال.',
    action: 'field',
    sensitivity: 'sensitive',
  },
  {
    key: 'reports.export',
    category: 'reports',
    label: 'Export Reports (CSV / Print)',
    label_ar: 'تصدير وطباعة التقارير',
    description: 'Download CSV reports and print executive summaries.',
    description_ar: 'تحميل تقارير CSV وطباعة الملخصات التنفيذية.',
    action: 'export',
    sensitivity: 'sensitive',
  },

  // 13. SETTINGS
  {
    key: 'settings.view',
    category: 'settings',
    label: 'View Store Settings',
    label_ar: 'عرض إعدادات المتجر',
    description: 'Inspect store branding, contact info, shipping rates, and SEO.',
    description_ar: 'استعراض بيانات المتجر والشحن والهوية وإعدادات محركات البحث.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'settings.edit',
    category: 'settings',
    label: 'Manage Store & Shipping Settings',
    label_ar: 'تعديل إعدادات المتجر والشحن',
    description: 'Save changes to general info, governorate shipping rates, appearance, and SEO.',
    description_ar: 'حفظ تعديلات البيانات العامة وأسعار شحن المحافظات والمظهر والـ SEO.',
    action: 'manage',
    sensitivity: 'sensitive',
  },
  {
    key: 'settings.payment_config',
    category: 'settings',
    label: 'Manage Payment Accounts & Receiving Numbers',
    label_ar: 'إدارة حسابات وأرقام استلام الدفع',
    description: 'Edit InstaPay account details, QR codes, and payment instructions.',
    description_ar: 'تعديل حساب إنستاباي وأرقام الاستلام ورمز QR وتعليمات الدفع.',
    action: 'manage',
    sensitivity: 'critical',
  },
  {
    key: 'newsletter.view',
    category: 'settings',
    label: 'View Newsletter Subscribers',
    label_ar: 'عرض مشتركي النشرة البريدية',
    description: 'View newsletter email subscriber list.',
    description_ar: 'استعراض قائمة مشتركي النشرة البريدية.',
    action: 'view',
    sensitivity: 'standard',
  },
  {
    key: 'newsletter.delete',
    category: 'settings',
    label: 'Remove Newsletter Subscribers',
    label_ar: 'حذف مشتركين من النشرة البريدية',
    description: 'Delete subscriber records.',
    description_ar: 'حذف سجلات المشتركين.',
    action: 'delete',
    sensitivity: 'standard',
  },

  // 14. TEAM, ROLES & SECURITY AUDIT
  {
    key: 'users.view',
    category: 'team',
    label: 'View Team Members & Roles',
    label_ar: 'عرض أعضاء الفريق والأدوار',
    description: 'Inspect the staff directory and assigned permission summaries.',
    description_ar: 'استعراض قائمة الموظفين وملخص صلاحياتهم.',
    action: 'view',
    sensitivity: 'sensitive',
  },
  {
    key: 'users.manage',
    category: 'team',
    label: 'Manage Team Members & Assign Permissions',
    label_ar: 'إدارة الفريق وتخصيص الصلاحيات',
    description: 'Create, edit, disable, and delete staff accounts and customize granular permissions.',
    description_ar: 'إضافة وتعديل وتعطيل وحذف الموظفين وتخصيص الصلاحيات الدقيقة لكل عضو.',
    action: 'manage',
    sensitivity: 'critical',
  },
  {
    key: 'roles.manage',
    category: 'team',
    label: 'Manage Custom Role Templates',
    label_ar: 'إدارة قوالب الأدوار المخصصة',
    description: 'Create, edit, and delete reusable custom role permission templates.',
    description_ar: 'إنشاء وتعديل وحذف قوالب الأدوار المخصصة القابلة لإعادة الاستخدام.',
    action: 'manage',
    sensitivity: 'critical',
  },
  {
    key: 'audit_logs.view',
    category: 'team',
    label: 'View Security & Permission Audit Logs',
    label_ar: 'عرض سجل الأمان وتغييرات الصلاحيات',
    description: 'Read immutable logs of role changes, sensitive grants, logins, and access denials.',
    description_ar: 'قراءة السجل المحمي لتعديلات الصلاحيات ومنح الوصول الحساس وتسجيلات الدخول ومحاولات الرفض.',
    action: 'view',
    sensitivity: 'sensitive',
  },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_CATALOG.map((p) => p.key);
export const PERMISSION_MAP = new Map<PermissionKey, PermissionDefinition>(
  PERMISSION_CATALOG.map((p) => [p.key, p])
);

export const SENSITIVE_PERMISSION_KEYS = new Set<PermissionKey>(
  PERMISSION_CATALOG.filter((p) => p.sensitivity === 'sensitive' || p.sensitivity === 'critical').map((p) => p.key)
);

export const CRITICAL_PERMISSION_KEYS = new Set<PermissionKey>(
  PERMISSION_CATALOG.filter((p) => p.sensitivity === 'critical').map((p) => p.key)
);

export function isValidPermissionKey(key: string): key is PermissionKey {
  return PERMISSION_MAP.has(key as PermissionKey);
}

export function sanitizePermissionList(list: unknown): PermissionKey[] {
  if (!Array.isArray(list)) return [];
  const unique = new Set<PermissionKey>();
  for (const item of list) {
    const k = String(item || '').trim();
    if (isValidPermissionKey(k)) unique.add(k);
  }
  return Array.from(unique);
}

export function sanitizePermissionOverrides(raw: unknown): PermissionOverrides {
  if (!raw || typeof raw !== 'object') {
    return { granted: [], revoked: [] };
  }
  const obj = raw as { granted?: unknown; revoked?: unknown };
  const granted = sanitizePermissionList(obj.granted);
  const revokedSet = new Set(sanitizePermissionList(obj.revoked));
  // Explicit revoke takes precedence over explicit grant if both appear
  const finalGranted = granted.filter((k) => !revokedSet.has(k));
  return {
    granted: finalGranted,
    revoked: Array.from(revokedSet),
  };
}

export const BUILTIN_ROLE_PRESETS: Record<AdminRole, BuiltinRolePreset> = {
  super_admin: {
    id: 'super_admin',
    name: 'Super Admin',
    name_ar: 'المدير العام (صلاحيات كاملة)',
    description: 'Unrestricted access to all modules, financial statements, security controls, and team management.',
    description_ar: 'وصول كامل غير مقيد لجميع الأقسام والقوائم المالية وضوابط الأمان وإدارة الفريق.',
    permissions: [...ALL_PERMISSION_KEYS],
  },
  admin: {
    id: 'admin',
    name: 'Store Admin',
    name_ar: 'مدير المتجر',
    description: 'Full operational and financial management across the store without team/role administration.',
    description_ar: 'إدارة تشغيلية ومالية شاملة للمتجر بدون صلاحية تعديل الفريق والأدوار.',
    permissions: ALL_PERMISSION_KEYS.filter(
      (k) => !['users.view', 'users.manage', 'roles.manage', 'audit_logs.view'].includes(k)
    ),
  },
  finance_manager: {
    id: 'finance_manager',
    name: 'Finance Manager',
    name_ar: 'المدير المالي',
    description: 'Full control over finance overview, cash flow, profit, expenses, payment approvals, refunds, and product costs.',
    description_ar: 'تحكم كامل بالإدارة المالية والكاش والأرباح والمصاريف واعتماد المدفوعات والمرتجعات وتكاليف المنتجات.',
    permissions: [
      'overview.view',
      'overview.metrics.revenue',
      'overview.metrics.orders',
      'overview.activity_feed',
      'overview.notifications',
      'orders.view',
      'orders.payment_status',
      'orders.payment_details',
      'orders.approve_payment',
      'orders.refunds',
      'orders.export',
      'finance.view',
      'finance.metrics.revenue',
      'finance.metrics.profit',
      'finance.metrics.cod',
      'finance.cod_settle',
      'finance.expenses.view_all',
      'finance.expenses.create',
      'finance.expenses.edit',
      'finance.expenses.delete',
      'finance.export',
      'accounting.view',
      'accounting.statements',
      'accounting.journals.create',
      'accounting.journals.reverse',
      'treasury.view_balances',
      'treasury.transfers',
      'treasury.reconcile',
      'products.view',
      'products.view_cost',
      'products.edit_cost',
      'inventory.view',
      'inventory.valuation',
      'customers.view',
      'customers.spend_metrics',
      'reports.view',
      'reports.financial_metrics',
      'reports.export',
    ],
  },
  accountant: {
    id: 'accountant',
    name: 'Accountant',
    name_ar: 'محاسب مالي',
    description: 'Finance overview, money in/out, expenses, COD cash collection, and financial reports with read-only orders and products.',
    description_ar: 'متابعة المالية والأموال الداخلة والخارجة والمصاريف وتحصيل الشحن والتقارير مع عرض فقط للطلبات والمنتجات.',
    permissions: [
      'overview.view',
      'overview.metrics.revenue',
      'overview.metrics.orders',
      'orders.view',
      'orders.payment_status',
      'orders.payment_details',
      'orders.export',
      'finance.view',
      'finance.metrics.revenue',
      'finance.metrics.profit',
      'finance.metrics.cod',
      'finance.cod_settle',
      'finance.expenses.view_all',
      'finance.expenses.create',
      'finance.expenses.edit',
      'finance.export',
      'accounting.view',
      'accounting.statements',
      'accounting.journals.create',
      'treasury.view_balances',
      'treasury.reconcile',
      'products.view',
      'products.view_cost',
      'inventory.view',
      'inventory.valuation',
      'reports.view',
      'reports.financial_metrics',
      'reports.export',
    ],
  },
  order_manager: {
    id: 'order_manager',
    name: 'Order Manager',
    name_ar: 'مدير الطلبات والشحن',
    description: 'Process orders, verify customer payments, manage shipping & customers without seeing business profits, bank balances, or product costs.',
    description_ar: 'إدارة الطلبات والشحن والعملاء ومراجعة إيصالات الدفع دون كشف أرباح الشركة أو أرصدة البنوك أو تكلفة الشراء.',
    permissions: [
      'overview.view',
      'overview.metrics.orders',
      'overview.metrics.products',
      'overview.notifications',
      'orders.view',
      'orders.create',
      'orders.edit',
      'orders.customer_pii',
      'orders.payment_status',
      'orders.payment_details',
      'orders.approve_payment',
      'orders.export',
      'orders.internal_notes',
      'products.view',
      'customers.view',
      'customers.pii',
      'customers.edit',
      'reports.view',
    ],
  },
  customer_support: {
    id: 'customer_support',
    name: 'Customer Support',
    name_ar: 'خدمة العملاء',
    description: 'Track orders, view payment status, manage customer notes, and moderate reviews without financial reports, bank balances, or refunds.',
    description_ar: 'متابعة الطلبات وحالة الدفع وملاحظات العملاء ومراجعة التقييمات دون الوصول للتقارير المالية أو البنوك أو الاستردادات.',
    permissions: [
      'overview.view',
      'overview.metrics.orders',
      'overview.notifications',
      'orders.view',
      'orders.customer_pii',
      'orders.payment_status',
      'orders.internal_notes',
      'customers.view',
      'customers.pii',
      'customers.edit',
      'reviews.view',
      'reviews.moderate',
    ],
  },
  inventory_manager: {
    id: 'inventory_manager',
    name: 'Inventory Manager',
    name_ar: 'مدير المخزون',
    description: 'Manage products, categories, and stock quantities without seeing purchase costs, inventory valuation, or financial profit.',
    description_ar: 'إدارة المنتجات والأقسام وكميات المخزون دون الاطلاع على تكلفة الشراء أو قيمة المخزون أو الأرباح.',
    permissions: [
      'overview.view',
      'overview.metrics.products',
      'overview.notifications',
      'products.view',
      'products.create',
      'products.edit',
      'products.media_upload',
      'categories.view',
      'categories.create',
      'categories.edit',
      'inventory.view',
      'inventory.adjust',
    ],
  },
  product_manager: {
    id: 'product_manager',
    name: 'Product Manager',
    name_ar: 'مدير المنتجات',
    description: 'Catalog, categories, reviews, inventory stock, and homepage merchandising without confidential purchase costs or company financials.',
    description_ar: 'إدارة الكتالوج والأقسام والتقييمات والمخزون والصفحة الرئيسية دون تكاليف الشراء السرية أو البيانات المالية.',
    permissions: [
      'overview.view',
      'overview.metrics.products',
      'overview.notifications',
      'products.view',
      'products.create',
      'products.edit',
      'products.media_upload',
      'categories.view',
      'categories.create',
      'categories.edit',
      'reviews.view',
      'reviews.moderate',
      'inventory.view',
      'inventory.adjust',
      'homepage.view',
      'homepage.edit',
    ],
  },
  marketing_manager: {
    id: 'marketing_manager',
    name: 'Marketing Manager',
    name_ar: 'مدير التسويق',
    description: 'Manage coupons, homepage campaigns, CMS, reviews, newsletter, and operational reports without profit margins or customer PII.',
    description_ar: 'إدارة الكوبونات وحملات الصفحة الرئيسية والمحتوى والتقييمات والنشرة البريدية والتقارير التشغيلية دون الأرباح.',
    permissions: [
      'overview.view',
      'overview.metrics.orders',
      'overview.metrics.products',
      'products.view',
      'categories.view',
      'coupons.view',
      'coupons.create',
      'coupons.edit',
      'coupons.delete',
      'homepage.view',
      'homepage.edit',
      'cms.view',
      'cms.edit',
      'reviews.view',
      'reviews.moderate',
      'newsletter.view',
      'reports.view',
    ],
  },
  content_manager: {
    id: 'content_manager',
    name: 'Content Manager',
    name_ar: 'مدير المحتوى',
    description: 'Edit homepage banners, CMS pages, categories, and product copy/media without pricing costs or financial access.',
    description_ar: 'تعديل الصفحة الرئيسية والصفحات التعريفية والأقسام ومحتوى المنتجات والصور دون أي وصول مالي.',
    permissions: [
      'overview.view',
      'overview.metrics.products',
      'products.view',
      'products.edit',
      'products.media_upload',
      'categories.view',
      'categories.edit',
      'homepage.view',
      'homepage.edit',
      'cms.view',
      'cms.edit',
      'reviews.view',
    ],
  },
  custom: {
    id: 'custom',
    name: 'Custom Role',
    name_ar: 'دور مخصص',
    description: 'Starts with zero default permissions (default-deny). Explicitly grant only what this team member needs.',
    description_ar: 'يبدأ بصفر صلاحيات افتراضية (منع افتراضي) لتحديد الصلاحيات المطلوبة بدقة كاملة.',
    permissions: [],
  },
};

export const VALID_ADMIN_ROLES: AdminRole[] = Object.keys(BUILTIN_ROLE_PRESETS) as AdminRole[];

export function isValidAdminRole(role: string): role is AdminRole {
  return Object.prototype.hasOwnProperty.call(BUILTIN_ROLE_PRESETS, role);
}

export function resolveBasePermissions(
  role: AdminRole,
  customRoleId?: string | null,
  customRoles: CustomRoleDefinition[] = []
): PermissionKey[] {
  if (role === 'super_admin') return [...ALL_PERMISSION_KEYS];
  if (customRoleId) {
    const found = customRoles.find((r) => r.id === customRoleId);
    if (found) return sanitizePermissionList(found.permissions);
  }
  const preset = BUILTIN_ROLE_PRESETS[role];
  return preset ? [...preset.permissions] : [];
}

export function resolveEffectivePermissions(
  role: AdminRole,
  customRoleId?: string | null,
  overrides?: PermissionOverrides | null,
  customRoles: CustomRoleDefinition[] = []
): PermissionKey[] {
  if (role === 'super_admin') return [...ALL_PERMISSION_KEYS];
  const base = resolveBasePermissions(role, customRoleId, customRoles);
  const set = new Set<PermissionKey>(base);
  const clean = sanitizePermissionOverrides(overrides);
  for (const g of clean.granted) set.add(g);
  for (const r of clean.revoked) set.delete(r);
  return ALL_PERMISSION_KEYS.filter((k) => set.has(k));
}

export function hasPermission(permissions: readonly PermissionKey[] | null | undefined, key: PermissionKey): boolean {
  if (!Array.isArray(permissions) || permissions.length === 0) return false;
  return permissions.includes(key);
}

export function hasAnyPermission(
  permissions: readonly PermissionKey[] | null | undefined,
  keys: readonly PermissionKey[]
): boolean {
  if (!Array.isArray(permissions) || permissions.length === 0) return false;
  return keys.some((k) => permissions.includes(k));
}

export function diffPermissions(
  before: readonly PermissionKey[],
  after: readonly PermissionKey[]
): {
  added: PermissionKey[];
  removed: PermissionKey[];
  sensitiveAdded: PermissionKey[];
  criticalAdded: PermissionKey[];
} {
  const prevSet = new Set(before);
  const nextSet = new Set(after);
  const added = after.filter((k) => !prevSet.has(k));
  const removed = before.filter((k) => !nextSet.has(k));
  const sensitiveAdded = added.filter((k) => SENSITIVE_PERMISSION_KEYS.has(k));
  const criticalAdded = added.filter((k) => CRITICAL_PERMISSION_KEYS.has(k));
  return { added, removed, sensitiveAdded, criticalAdded };
}

export function canAccessAdminModule(
  permissions: readonly PermissionKey[] | null | undefined,
  mod: AdminModuleKey
): boolean {
  if (!Array.isArray(permissions) || permissions.length === 0) return false;
  switch (mod) {
    case 'overview':
      return hasPermission(permissions, 'overview.view');
    case 'orders':
    case 'tracking':
      return hasPermission(permissions, 'orders.view');
    case 'finance':
      return hasAnyPermission(permissions, [
        'finance.view',
        'finance.metrics.revenue',
        'finance.metrics.profit',
        'finance.metrics.cod',
        'finance.expenses.view_all',
        'finance.expenses.view_own',
        'finance.expenses.create',
        'accounting.view',
        'accounting.statements',
        'treasury.view_balances',
      ]);
    case 'products':
      return hasPermission(permissions, 'products.view');
    case 'reviews':
      return hasPermission(permissions, 'reviews.view');
    case 'categories':
      return hasPermission(permissions, 'categories.view');
    case 'inventory':
      return hasPermission(permissions, 'inventory.view');
    case 'customers':
      return hasPermission(permissions, 'customers.view');
    case 'coupons':
      return hasPermission(permissions, 'coupons.view');
    case 'homepage':
      return hasPermission(permissions, 'homepage.view');
    case 'cms':
      return hasPermission(permissions, 'cms.view');
    case 'reports':
      return hasPermission(permissions, 'reports.view');
    case 'settings':
      return hasAnyPermission(permissions, ['settings.view', 'settings.edit', 'settings.payment_config', 'newsletter.view']);
    case 'users':
      return hasAnyPermission(permissions, ['users.view', 'users.manage', 'roles.manage', 'audit_logs.view']);
    default:
      return false;
  }
}

export function getRoleDisplayName(
  role: AdminRole,
  isAr: boolean,
  customRoleId?: string | null,
  customRoles: CustomRoleDefinition[] = []
): string {
  if (customRoleId) {
    const custom = customRoles.find((r) => r.id === customRoleId);
    if (custom) return isAr ? custom.name_ar || custom.name : custom.name;
  }
  const preset = BUILTIN_ROLE_PRESETS[role];
  if (!preset) return role;
  return isAr ? preset.name_ar : preset.name;
}

// =========================================================================
// SERVER-SIDE FIELD-LEVEL DATA REDACTION HELPERS
// Ensures restricted fields are NEVER transmitted to unauthorized clients.
// =========================================================================

export function maskPhoneValue(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `${s.slice(0, 3)}••••${s.slice(-2)}`;
}

export function redactProductForPermissions<T extends Partial<Product>>(
  product: T,
  permissions: readonly PermissionKey[]
): T {
  if (hasPermission(permissions, 'products.view_cost')) {
    return product;
  }
  const clone = { ...product } as Record<string, unknown>;
  delete clone.cost_price;
  return clone as T;
}

export function redactOrderForPermissions<T extends Partial<Order>>(
  order: T,
  permissions: readonly PermissionKey[]
): T {
  const clone: Record<string, unknown> = { ...order };

  if (!hasPermission(permissions, 'orders.customer_pii')) {
    clone.phone = maskPhoneValue(String(order.phone || ''));
    clone.whatsapp = order.whatsapp ? maskPhoneValue(String(order.whatsapp)) : '';
    clone.address = '••• Restricted •••';
  }

  if (!hasPermission(permissions, 'orders.payment_status') && !hasPermission(permissions, 'orders.payment_details')) {
    clone.payment_status = 'restricted';
  }

  if (!hasPermission(permissions, 'orders.payment_details')) {
    clone.transaction_ref = null;
    clone.payment_proof_url = null;
    clone.payment_proof_hash = null;
    clone.duplicate_proof_warning = null;
    clone.payment_verified_at = null;
    delete clone.amount_due_now;
    delete clone.remaining_amount;
    delete clone.payment_plan;
  }

  if (!hasPermission(permissions, 'orders.refunds') && !hasPermission(permissions, 'orders.payment_details')) {
    delete clone.refunded_amount;
    clone.refund_reason = '';
    clone.refunded_at = null;
  }

  if (!hasPermission(permissions, 'orders.internal_notes')) {
    clone.internal_notes = '';
    clone.whatsapp_logs = [];
  }

  return clone as T;
}

export function redactCustomerForPermissions<T extends Partial<Customer>>(
  customer: T,
  permissions: readonly PermissionKey[]
): T {
  const clone: Record<string, unknown> = { ...customer };
  if (!hasPermission(permissions, 'customers.pii')) {
    clone.phone = maskPhoneValue(String(customer.phone || ''));
    clone.whatsapp = customer.whatsapp ? maskPhoneValue(String(customer.whatsapp)) : '';
    clone.address = '••• Restricted •••';
  }
  if (!hasPermission(permissions, 'customers.spend_metrics')) {
    delete clone.total_spent;
  }
  if (Array.isArray((clone as { orders?: Order[] }).orders)) {
    clone.orders = ((clone as { orders?: Order[] }).orders || []).map((o) => {
      const redacted = redactOrderForPermissions(o, permissions);
      if (!hasPermission(permissions, 'customers.spend_metrics')) {
        const copy = { ...redacted } as Record<string, unknown>;
        delete copy.total_amount;
        delete copy.subtotal;
        return copy;
      }
      return redacted;
    });
  }
  return clone as T;
}

export function redactOverviewForPermissions<T extends Record<string, unknown>>(
  payload: T,
  permissions: readonly PermissionKey[]
): T {
  const canRevenue = hasPermission(permissions, 'overview.metrics.revenue');
  const canOrders = hasPermission(permissions, 'overview.metrics.orders') || hasPermission(permissions, 'orders.view');
  const canProducts = hasPermission(permissions, 'overview.metrics.products') || hasPermission(permissions, 'products.view');
  const canActivity = hasPermission(permissions, 'overview.activity_feed') || hasPermission(permissions, 'audit_logs.view');
  const canNotifs = hasPermission(permissions, 'overview.notifications');

  const kpis = { ...((payload.kpis as Record<string, unknown>) || {}) };
  if (!canRevenue) {
    delete kpis.totalSales;
    delete kpis.paidRevenue;
  }
  if (!canOrders) {
    delete kpis.totalOrders;
    delete kpis.newOrders;
    delete kpis.processingOrders;
    delete kpis.completedOrders;
    delete kpis.cancelledOrders;
  }
  if (!canProducts) {
    delete kpis.totalProducts;
    delete kpis.outOfStockProducts;
    delete kpis.lowStockProducts;
  }
  if (!hasPermission(permissions, 'customers.view')) {
    delete kpis.totalCustomers;
  }
  if (!hasPermission(permissions, 'reviews.view')) {
    delete kpis.pendingReviews;
  }

  const rawSeries = Array.isArray(payload.chartSeries) ? (payload.chartSeries as Array<Record<string, unknown>>) : [];
  const chartSeries = canOrders || canRevenue
    ? rawSeries.map((pt) => {
        const next: Record<string, unknown> = { day: pt.day };
        if (canOrders) next.orders = pt.orders;
        if (canRevenue) next.revenue = pt.revenue;
        return next;
      })
    : [];

  const rawOrders = Array.isArray(payload.recentOrders) ? (payload.recentOrders as Order[]) : [];
  const recentOrders = canOrders && hasPermission(permissions, 'orders.view')
    ? rawOrders.map((o) => redactOrderForPermissions(o, permissions))
    : [];

  const rawBest = Array.isArray(payload.bestSellingProducts) ? (payload.bestSellingProducts as Product[]) : [];
  const bestSellingProducts = canProducts
    ? rawBest.map((p) => redactProductForPermissions(p, permissions))
    : [];

  const rawLowStock = Array.isArray(payload.lowStockAlerts) ? payload.lowStockAlerts : [];
  const lowStockAlerts = canProducts || hasPermission(permissions, 'inventory.view') ? rawLowStock : [];

  const rawNotifs = Array.isArray(payload.notifications) ? (payload.notifications as Array<Record<string, unknown>>) : [];
  const notifications = canNotifs
    ? rawNotifs.filter((n) => {
        const type = String(n.type || '');
        if (type === 'new_review') return hasPermission(permissions, 'reviews.view');
        if (type === 'low_stock') return hasPermission(permissions, 'inventory.view') || hasPermission(permissions, 'products.view');
        return hasPermission(permissions, 'orders.view');
      })
    : [];
  const unreadNotificationsCount = canNotifs
    ? typeof payload.unreadNotificationsCount === 'number'
      ? Math.max(
          notifications.filter((n) => !n.is_read).length,
          Number(payload.unreadNotificationsCount || 0)
        )
      : notifications.filter((n) => !n.is_read).length
    : 0;

  return {
    ...payload,
    kpis,
    chartSeries,
    recentOrders,
    bestSellingProducts,
    lowStockAlerts,
    recentActivities: canActivity ? payload.recentActivities : [],
    notifications,
    unreadNotificationsCount,
    restrictedFields: {
      revenue: !canRevenue,
      orders: !canOrders,
      products: !canProducts,
      activityFeed: !canActivity,
    },
  };
}

export function redactFinanceSummaryForPermissions<T extends Record<string, unknown>>(
  summary: T,
  permissions: readonly PermissionKey[]
): T {
  const canRevenue = hasPermission(permissions, 'finance.metrics.revenue');
  const canProfit = hasPermission(permissions, 'finance.metrics.profit');
  const canCod = hasPermission(permissions, 'finance.metrics.cod');
  const canAllExpenses = hasPermission(permissions, 'finance.expenses.view_all');
  const canProductCosts = canProfit || hasPermission(permissions, 'products.view_cost');

  const clone: Record<string, unknown> = { ...summary };
  const stripKeys = (keys: string[]) => {
    for (const k of keys) delete clone[k];
  };

  if (!canRevenue) {
    stripKeys([
      'grossMerchandiseValue',
      'totalDiscounts',
      'shippingRevenue',
      'grossOrderValue',
      'grossSales',
      'netRevenue',
      'deliveredRevenue',
      'cashInHand',
      'cashInflows',
      'cashOutflows',
      'expectedCashBalance',
      'otherIncomeConfirmedTotal',
      'otherIncomePendingTotal',
      'totalMoneyCollected',
      'totalMoneyOutPaid',
      'availableCash',
      'awaitingPaymentTotal',
      'awaitingVerificationTotal',
      'rejectedPaymentsTotal',
      'pendingPaymentsTotal',
      'totalPendingAll',
      'outstandingBalance',
      'refundsRequestedTotal',
      'refundsApprovedPendingTotal',
      'partialRefundsExecuted',
      'fullRefundsExecuted',
      'totalRefunded',
      'collectedCash',
      'collectedDeposits',
      'collectedCod',
      'pendingPrepayments',
      'totalShippingCollected',
      'totalRefunds',
      'revenueByPaymentMethod',
      'paymentMethodsBreakdown',
      'dailySales',
      'weeklySales',
      'monthlySales',
      'monthlySeries',
    ]);
  }
  if (!canProfit) {
    stripKeys([
      'totalCogs',
      'cogsEstimated',
      'missingCostItemsCount',
      'missingCostProductNames',
      'grossProfit',
      'grossMarginPct',
      'netProfit',
      'realizedNetProfit',
      'netMarginPct',
      'operatingProfit',
      'productProfitability',
    ]);
    if (Array.isArray(clone.monthlySales)) {
      clone.monthlySales = (clone.monthlySales as Array<Record<string, unknown>>).map((m) => {
        const c = { ...m };
        delete c.cogs;
        delete c.netProfit;
        if (!canAllExpenses) delete c.expenses;
        return c;
      });
    }
    if (Array.isArray(clone.monthlySeries)) {
      clone.monthlySeries = (clone.monthlySeries as Array<Record<string, unknown>>).map((m) => {
        const c = { ...m };
        delete c.cogs;
        delete c.grossProfit;
        delete c.netProfit;
        if (!canAllExpenses) delete c.expenses;
        return c;
      });
    }
  }
  if (Array.isArray(clone.bestSellingProducts)) {
    if (!canRevenue && !canProfit) {
      delete clone.bestSellingProducts;
    } else if (!canProductCosts) {
      clone.bestSellingProducts = (clone.bestSellingProducts as Array<Record<string, unknown>>).map((p) => {
        const c = { ...p };
        delete c.cost;
        delete c.profit;
        delete c.missingCost;
        return c;
      });
    }
  }
  if (!canAllExpenses) {
    stripKeys([
      'totalExpenses',
      'paidExpensesTotal',
      'pendingExpensesTotal',
      'inventoryPurchasesTotal',
      'paidInventoryPurchasesTotal',
      'pendingInventoryPurchasesTotal',
      'paidExpenses',
      'pendingExpenses',
      'expensesByCategory',
      'expensesByMonth',
      'cashOutflows',
      'totalMoneyOutPaid',
      'expectedCashBalance',
      'availableCash',
    ]);
  }
  if (!canCod) {
    stripKeys([
      'pendingCodWithCouriers',
      'settledCodTotal',
      'pendingCod',
      'pendingCodCount',
      'settledCodCount',
      'pendingCodOrders',
    ]);
  } else if (Array.isArray(clone.pendingCodOrders)) {
    clone.pendingCodOrders = (clone.pendingCodOrders as Order[]).map((o) => redactOrderForPermissions(o, permissions));
  }

  if (!hasPermission(permissions, 'inventory.valuation') && !hasPermission(permissions, 'products.view_cost')) {
    stripKeys(['inventoryValuation', 'inventoryUnitsValue']);
  }

  clone.visibility = {
    revenue: canRevenue,
    profit: canProfit,
    cod: canCod,
    allExpenses: canAllExpenses,
    productCosts: canProductCosts,
  };
  return clone as T;
}

export function redactAccountingOverviewForPermissions(
  overview: AccountingOverviewResponse,
  permissions: readonly PermissionKey[]
): Partial<AccountingOverviewResponse> & {
  visibility: {
    ledger: boolean;
    statements: boolean;
    treasuryBalances: boolean;
    reconcile: boolean;
  };
} {
  const canLedger = hasPermission(permissions, 'accounting.view');
  const canStatements = hasPermission(permissions, 'accounting.statements');
  const canTreasury = hasPermission(permissions, 'treasury.view_balances');
  const canReconcile = hasPermission(permissions, 'treasury.reconcile');

  const out: Record<string, unknown> = {
    generated_at: overview.generated_at,
    currency: overview.currency,
    date_range: overview.date_range,
    revenue_recognition_policy: overview.revenue_recognition_policy,
    chart_of_accounts: canLedger || canTreasury ? overview.chart_of_accounts : [],
    visibility: {
      ledger: canLedger,
      statements: canStatements,
      treasuryBalances: canTreasury,
      reconcile: canReconcile,
    },
  };

  if (canLedger) {
    out.trial_balance = overview.trial_balance;
    out.journal_entries = overview.journal_entries;
    out.journal_total_count = overview.journal_total_count;
  }
  if (canStatements) {
    out.income_statement = overview.income_statement;
    out.balance_sheet = overview.balance_sheet;
  }
  if (canTreasury) {
    out.treasury = overview.treasury;
    out.reconciliation = overview.reconciliation;
  }

  return out as Partial<AccountingOverviewResponse> & {
    visibility: {
      ledger: boolean;
      statements: boolean;
      treasuryBalances: boolean;
      reconcile: boolean;
    };
  };
}

export function redactReportsForPermissions<T extends Record<string, unknown>>(
  reports: T,
  permissions: readonly PermissionKey[]
): T {
  const canFin = hasPermission(permissions, 'reports.financial_metrics');
  const canCustomerPii = hasPermission(permissions, 'customers.pii');
  const canCustomerSpend = canFin || hasPermission(permissions, 'customers.spend_metrics');
  const canInventoryVal = hasPermission(permissions, 'inventory.valuation') || hasPermission(permissions, 'products.view_cost');

  const clone: Record<string, unknown> = { ...reports, financialMetricsRestricted: !canFin };

  if (!canFin) {
    if (Array.isArray(clone.salesByDay)) {
      clone.salesByDay = (clone.salesByDay as Array<Record<string, unknown>>).map((row) => ({
        date: row.date,
        orders_count: row.orders_count,
      }));
    }
    if (Array.isArray(clone.ordersSummary)) {
      clone.ordersSummary = (clone.ordersSummary as Array<Record<string, unknown>>).map((row) => ({
        order_status: row.order_status,
        count: row.count,
      }));
    }
    if (Array.isArray(clone.ordersByStatus)) {
      clone.ordersByStatus = (clone.ordersByStatus as Array<Record<string, unknown>>).map((row) => ({
        order_status: row.order_status,
        count: row.count,
      }));
    }
    if (Array.isArray(clone.paymentMethods)) {
      clone.paymentMethods = (clone.paymentMethods as Array<Record<string, unknown>>).map((row) => ({
        payment_method: row.payment_method,
        payment_status: row.payment_status,
        count: row.count,
      }));
    }
    if (Array.isArray(clone.paymentsBreakdown)) {
      clone.paymentsBreakdown = (clone.paymentsBreakdown as Array<Record<string, unknown>>).map((row) => ({
        payment_method: row.payment_method,
        payment_status: row.payment_status,
        count: row.count,
      }));
    }
    if (Array.isArray(clone.topProducts)) {
      clone.topProducts = (clone.topProducts as Array<Record<string, unknown>>).map((row) => ({
        product_name: row.product_name,
        product_sku: row.product_sku,
        units_sold: row.units_sold,
      }));
    }
    if (clone.totals && typeof clone.totals === 'object') {
      const t = clone.totals as Record<string, unknown>;
      clone.totals = {
        orders: t.orders,
      };
    }
  }

  if (Array.isArray(clone.customersReport)) {
    clone.customersReport = (clone.customersReport as Array<Record<string, unknown>>).map((row) => {
      const next: Record<string, unknown> = { ...row };
      if (!canCustomerPii && typeof next.phone === 'string') {
        next.phone = maskPhoneValue(next.phone);
      }
      if (!canCustomerSpend) {
        delete next.total_spent;
      }
      return next;
    });
  }

  if (!canInventoryVal && Array.isArray(clone.inventoryReport)) {
    clone.inventoryReport = (clone.inventoryReport as Array<Record<string, unknown>>).map((row) => {
      const next: Record<string, unknown> = { ...row };
      delete next.cost_price;
      delete next.valuation;
      return next;
    });
  }

  return clone as T;
}

export function redactInventoryForPermissions<T extends Record<string, unknown>>(
  inventory: T,
  permissions: readonly PermissionKey[]
): T {
  const canValuation = hasPermission(permissions, 'inventory.valuation') || hasPermission(permissions, 'products.view_cost');
  const clone: Record<string, unknown> = { ...inventory, valuationRestricted: !canValuation };
  if (!canValuation) {
    delete clone.totalValuation;
    delete clone.inventoryValuation;
    if (Array.isArray(clone.products)) {
      clone.products = (clone.products as Product[]).map((p) => redactProductForPermissions(p, permissions));
    }
    if (Array.isArray(clone.items)) {
      clone.items = (clone.items as Product[]).map((p) => redactProductForPermissions(p, permissions));
    }
  }
  return clone as T;
}

export function redactBusinessIntelligenceForPermissions<T extends Record<string, unknown>>(
  report: T,
  permissions: readonly PermissionKey[]
): T {
  const canRevenue = hasPermission(permissions, 'finance.metrics.revenue') || hasPermission(permissions, 'reports.financial_metrics');
  const canProfit = hasPermission(permissions, 'finance.metrics.profit');
  const canAllExpenses = hasPermission(permissions, 'finance.expenses.view_all');
  const canProductCosts = canProfit || hasPermission(permissions, 'products.view_cost');

  const clone: Record<string, unknown> = { ...report };

  if (clone.financialPerformance && typeof clone.financialPerformance === 'object') {
    const fin = redactFinanceSummaryForPermissions(
      clone.financialPerformance as Record<string, unknown>,
      permissions
    );
    if (!canRevenue) {
      delete fin.collectionRatePct;
      delete fin.discountImpactPct;
      delete fin.refundRatePct;
    }
    clone.financialPerformance = fin;
  }

  if (!canProductCosts && Array.isArray(clone.productPerformance)) {
    clone.productPerformance = (clone.productPerformance as Array<Record<string, unknown>>).map((row) => {
      const next = { ...row };
      delete next.unitCost;
      delete next.estimatedCogs;
      delete next.grossProfit;
      delete next.grossMarginPct;
      return next;
    });
  }

  if (clone.salesPerformance && typeof clone.salesPerformance === 'object' && (!canProfit || !canAllExpenses)) {
    const sp = { ...(clone.salesPerformance as Record<string, unknown>) };
    for (const trendKey of ['monthlyTrend', 'weeklyTrend', 'dailyTrend'] as const) {
      if (Array.isArray(sp[trendKey])) {
        sp[trendKey] = (sp[trendKey] as Array<Record<string, unknown>>).map((pt) => {
          const next = { ...pt };
          if (!canProfit) {
            delete next.cogs;
            delete next.grossProfit;
            delete next.netProfit;
          }
          if (!canAllExpenses) {
            delete next.expenses;
          }
          return next;
        });
      }
    }
    clone.salesPerformance = sp;
  }

  clone.visibility = {
    revenue: canRevenue,
    profit: canProfit,
    allExpenses: canAllExpenses,
    productCosts: canProductCosts,
  };

  return clone as T;
}

