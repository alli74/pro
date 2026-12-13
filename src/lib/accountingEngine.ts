import type {
  AccountBalanceRow,
  AccountDefinition,
  AccountingOverviewResponse,
  BankReconciliationMatch,
  BankStatementSnapshot,
  Expense,
  JournalEntry,
  JournalLine,
  JournalSourceModule,
  Order,
  Product,
  ReconciliationLineItem,
  TreasuryAccountSummary,
} from '../types';
import { computeOrderFinancialBreakdown, roundMoney, roundPct } from './businessIntelligence';

// ============================================================
// Chart of Accounts — Tailored to 2b SAYS E-Commerce Operations
// ============================================================

export const DEFAULT_CHART_OF_ACCOUNTS: AccountDefinition[] = [
  // 1000 — ASSETS
  {
    code: '1000',
    name: 'Assets',
    name_ar: 'الأصول',
    type: 'asset',
    parent_code: null,
    normal_balance: 'debit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Top-level summary account for all business assets.',
    description_ar: 'حساب تجميعي رئيسي لكافة أصول الشركة.',
  },
  {
    code: '1005',
    name: 'Cash, Bank & Payment Accounts',
    name_ar: 'النقدية والبنوك والمحافظ الإلكترونية',
    type: 'asset',
    parent_code: '1000',
    normal_balance: 'debit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Summary of physical cash, bank/InstaPay, wallets, and clearing accounts.',
    description_ar: 'حساب تجميعي للخزينة النقدية والبنك وإنستاباي والمحافظ وبوابات الدفع.',
  },
  {
    code: '1010',
    name: 'Cash on Hand (Studio Treasury)',
    name_ar: 'الخزينة النقدية (كاش في اليد)',
    type: 'asset',
    parent_code: '1005',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    is_treasury_account: true,
    description: 'Physical cash held on premises for direct cash receipts and petty disbursements.',
    description_ar: 'النقدية الفعلية بالخزينة للمقبوضات النقدية المباشرة والمصروفات النثرية.',
  },
  {
    code: '1020',
    name: 'Business Bank & InstaPay Account',
    name_ar: 'حساب البنك وإنستاباي الرئيسي',
    type: 'asset',
    parent_code: '1005',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    is_treasury_account: true,
    description: 'Primary commercial bank account receiving InstaPay, bank transfers, and settled COD remittances.',
    description_ar: 'الحساب البنكي التجاري الرئيسي لتحويلات إنستاباي والتحويلات البنكية وتسويات شركات الشحن.',
  },
  {
    code: '1030',
    name: 'Digital Wallets (Vodafone Cash)',
    name_ar: 'المحافظ الإلكترونية (فودافون كاش)',
    type: 'asset',
    parent_code: '1005',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    is_treasury_account: true,
    description: 'Mobile wallet balances collected via Vodafone Cash and similar e-wallets.',
    description_ar: 'أرصدة المحافظ الإلكترونية المحصلة عبر فودافون كاش.',
  },
  {
    code: '1040',
    name: 'Payment Provider Clearing (Cards)',
    name_ar: 'حساب تسوية بوابات الدفع والبطاقات',
    type: 'asset',
    parent_code: '1005',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    is_treasury_account: true,
    description: 'Card/gateway balances held by payment processors awaiting bank settlement.',
    description_ar: 'مبالغ مدفوعات البطاقات لدى مزودي الدفع بانتظار التحويل للحساب البنكي.',
  },
  {
    code: '1100',
    name: 'Receivables',
    name_ar: 'الذمم المدينة والمستحقات',
    type: 'asset',
    parent_code: '1000',
    normal_balance: 'debit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Summary of courier COD receivables and customer receivables.',
    description_ar: 'حساب تجميعي لمستحقات شركات الشحن والعملاء.',
  },
  {
    code: '1110',
    name: 'Courier COD Receivables',
    name_ar: 'مستحقات التحصيل لدى شركات الشحن (COD)',
    type: 'asset',
    parent_code: '1100',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    is_treasury_account: true,
    description: 'Cash-on-delivery balances due from shipping carriers (Bosta, Aramex, etc.) not yet remitted.',
    description_ar: 'مبالغ الدفع عند الاستلام للطلبات المسلّمة والتي لم يتم تحويلها من شركة الشحن بعد.',
  },
  {
    code: '1120',
    name: 'Accounts Receivable (Customers)',
    name_ar: 'ذمم العملاء المدينة',
    type: 'asset',
    parent_code: '1100',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Direct receivables from corporate/B2B or invoiced customers.',
    description_ar: 'المبالغ المستحقة مباشرة على العملاء أو طلبات الشركات الآجلة.',
  },
  {
    code: '1200',
    name: 'Merchandise Inventory',
    name_ar: 'مخزون البضاعة والمنتجات',
    type: 'asset',
    parent_code: '1000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Valued inventory on hand measured using product unit cost.',
    description_ar: 'قيمة المخزون المتاح بالمستودع مقوّمة بتكلفة الوحدة.',
  },
  {
    code: '1310',
    name: 'Prepaid Expenses',
    name_ar: 'مصروفات مدفوعة مقدماً',
    type: 'asset',
    parent_code: '1000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Advance payments for rent, subscriptions, or prepaid ad credits.',
    description_ar: 'مدفوعات مقدمة للإيجارات أو الاشتراكات أو أرصدة الإعلانات.',
  },
  {
    code: '1400',
    name: 'Studio & Production Equipment',
    name_ar: 'أجهزة ومعدات الاستوديو والإنتاج',
    type: 'asset',
    parent_code: '1000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Long-term studio, audio, and packaging equipment owned by the business.',
    description_ar: 'الأصول الثابتة ومعدات الإنتاج والتصوير والصوتيات المملوكة للنشاط.',
  },

  // 2000 — LIABILITIES
  {
    code: '2000',
    name: 'Liabilities',
    name_ar: 'الالتزامات والخصوم',
    type: 'liability',
    parent_code: null,
    normal_balance: 'credit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Top-level summary account for all business liabilities.',
    description_ar: 'حساب تجميعي رئيسي لكافة التزامات الشركة.',
  },
  {
    code: '2010',
    name: 'Accounts Payable (Suppliers & Bills)',
    name_ar: 'ذمم الموردين والفواتير المستحقة',
    type: 'liability',
    parent_code: '2000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Unpaid operating bills and supplier balances awaiting settlement.',
    description_ar: 'المصروفات والفواتير المسجلة بحالة مستحق/معلق ولم تُسدد نقداً بعد.',
  },
  {
    code: '2110',
    name: 'Customer Advances (Unearned Revenue)',
    name_ar: 'دفعات مقدمة من العملاء (إيراد غير محقق)',
    type: 'liability',
    parent_code: '2000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Verified customer prepayments & deposits for orders not yet delivered.',
    description_ar: 'العرابين والدفعات المؤكدة من العملاء لطلبات لم يتم تسليمها بعد.',
  },
  {
    code: '2120',
    name: 'Customer Refund Liabilities',
    name_ar: 'التزامات الاستردادات المعتمدة للعملاء',
    type: 'liability',
    parent_code: '2000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Approved customer refunds awaiting actual bank/cash payout.',
    description_ar: 'مبالغ الاستردادات المعتمدة والتي بانتظار التحويل الفعلي للعميل.',
  },
  {
    code: '2210',
    name: 'Tax & Statutory Payables',
    name_ar: 'ضرائب والتزامات قانونية مستحقة',
    type: 'liability',
    parent_code: '2000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'VAT, withholding taxes, or statutory obligations payable.',
    description_ar: 'الضرائب المستحقة أو الالتزامات الحكومية.',
  },

  // 3000 — EQUITY
  {
    code: '3000',
    name: 'Equity',
    name_ar: 'حقوق الملكية',
    type: 'equity',
    parent_code: null,
    normal_balance: 'credit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Top-level summary account for owner equity.',
    description_ar: 'حساب تجميعي رئيسي لحقوق الملكية ورأس المال.',
  },
  {
    code: '3010',
    name: 'Owner Capital & Opening Equity',
    name_ar: 'رأس المال والرصيد الافتتاحي',
    type: 'equity',
    parent_code: '3000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Initial owner capital and opening inventory/cash equity balances.',
    description_ar: 'رأس المال الأساسي وأرصدة المخزون والنقدية الافتتاحية.',
  },
  {
    code: '3020',
    name: 'Owner Contributions',
    name_ar: 'إضافات وتمويل المالك',
    type: 'equity',
    parent_code: '3000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Additional capital injected by owners (never recorded as sales revenue).',
    description_ar: 'مبالغ إضافية يضخها المالك لتمويل النشاط (لا تُحسب كإيراد مبيعات).',
  },
  {
    code: '3030',
    name: 'Owner Drawings',
    name_ar: 'مسحوبات المالك الشخصية',
    type: 'equity',
    parent_code: '3000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Owner personal withdrawals (contra-equity; never recorded as operating expense).',
    description_ar: 'المسحوبات الشخصية للمالك (تخفض حقوق الملكية ولا تُحسب كمصروف تشغيل).',
  },
  {
    code: '3100',
    name: 'Retained Earnings',
    name_ar: 'الأرباح المحتجزة',
    type: 'equity',
    parent_code: '3000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Accumulated earnings carried forward from prior closed periods.',
    description_ar: 'الأرباح المرحلة من الفترات المحاسبية السابقة.',
  },

  // 4000 — REVENUE
  {
    code: '4000',
    name: 'Revenue',
    name_ar: 'الإيرادات والمبيعات',
    type: 'revenue',
    parent_code: null,
    normal_balance: 'credit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Top-level summary account for revenue and contra-revenue.',
    description_ar: 'حساب تجميعي رئيسي للإيرادات ومردودات وخصومات المبيعات.',
  },
  {
    code: '4010',
    name: 'Product Sales Revenue',
    name_ar: 'إيرادات مبيعات المنتجات',
    type: 'revenue',
    parent_code: '4000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Recognized gross merchandise revenue from fulfilled/delivered orders.',
    description_ar: 'إيرادات مبيعات المنتجات المحققة عند تسليم الطلبات.',
  },
  {
    code: '4020',
    name: 'Shipping & Delivery Revenue',
    name_ar: 'إيرادات الشحن والتوصيل',
    type: 'revenue',
    parent_code: '4000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Delivery fees billed to customers on fulfilled/delivered orders.',
    description_ar: 'رسوم الشحن المحصلة من العملاء على الطلبات المسلّمة.',
  },
  {
    code: '4090',
    name: 'Other Operating Revenue',
    name_ar: 'إيرادات تشغيلية أخرى',
    type: 'revenue',
    parent_code: '4000',
    normal_balance: 'credit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Custom services or ancillary operating revenue.',
    description_ar: 'إيرادات الخدمات الإضافية أو التخصيص.',
  },
  {
    code: '4110',
    name: 'Sales Discounts & Coupons',
    name_ar: 'خصومات وكوبونات المبيعات',
    type: 'revenue',
    parent_code: '4000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Contra-revenue account tracking promotional discounts and coupons.',
    description_ar: 'حساب عكسي للإيراد يوضح قيمة الخصومات والكوبونات الممنوحة.',
  },
  {
    code: '4120',
    name: 'Sales Returns & Allowances',
    name_ar: 'مردودات ومستردات المبيعات',
    type: 'revenue',
    parent_code: '4000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Contra-revenue account for approved/executed customer refunds on delivered orders.',
    description_ar: 'حساب عكسي للإيراد لقيمة المرتجعات والاستردادات على الطلبات المسلّمة.',
  },

  // 5000 — COST OF GOODS SOLD
  {
    code: '5000',
    name: 'Cost of Goods Sold',
    name_ar: 'تكلفة البضاعة المباعة',
    type: 'cogs',
    parent_code: null,
    normal_balance: 'debit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Top-level summary account for direct product and fulfillment costs.',
    description_ar: 'حساب تجميعي لتكلفة البضاعة والخامات المباشرة.',
  },
  {
    code: '5010',
    name: 'Product Cost of Goods Sold (COGS)',
    name_ar: 'تكلفة البضاعة المباعة (COGS)',
    type: 'cogs',
    parent_code: '5000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Direct unit cost of products transferred to customers upon delivery.',
    description_ar: 'التكلفة المباشرة للقطع المباعة والمحولة من المخزون عند التسليم.',
  },
  {
    code: '5020',
    name: 'Direct Production & Materials Cost',
    name_ar: 'خامات وتصنيع مباشر',
    type: 'cogs',
    parent_code: '5000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Direct raw materials and workshop production costs.',
    description_ar: 'تكاليف الخامات والتصنيع المباشرة غير المخزّنة كمنتج تام.',
  },

  // 6000 — OPERATING EXPENSES
  {
    code: '6000',
    name: 'Operating Expenses',
    name_ar: 'المصروفات التشغيلية',
    type: 'expense',
    parent_code: null,
    normal_balance: 'debit',
    is_summary: true,
    is_active: true,
    allow_manual_posting: false,
    description: 'Top-level summary account for operating expenses.',
    description_ar: 'حساب تجميعي لكافة المصروفات التشغيلية والإدارية.',
  },
  {
    code: '6010',
    name: 'Advertising & Marketing Expenses',
    name_ar: 'مصروفات الإعلانات والتسويق',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Paid ads, social media campaigns, and marketing spend.',
    description_ar: 'حملات ميتا وتيك توك والإعلانات والتسويق الرقمي.',
  },
  {
    code: '6020',
    name: 'Packaging & Gift Boxes',
    name_ar: 'مصروفات التغليف والعلب',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Gift boxes, protective wraps, and branding inserts.',
    description_ar: 'علب الهدايا ومستلزمات التغليف والطباعة.',
  },
  {
    code: '6030',
    name: 'Shipping & Courier Expenses',
    name_ar: 'مصروفات الشحن والمرتجعات',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Courier fees, return shipping charges, and logistics expenses.',
    description_ar: 'رسوم شركات الشحن وتكاليف المرتجعات والتوصيل.',
  },
  {
    code: '6040',
    name: 'Studio & Operations Expenses',
    name_ar: 'مصروفات التشغيل والاستوديو',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Daily studio utilities, rent, and operational supplies.',
    description_ar: 'مصاريف تشغيل الاستوديو والمرافق والمستلزمات اليومية.',
  },
  {
    code: '6050',
    name: 'Software & Subscriptions',
    name_ar: 'اشتراكات وبرامج',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Cloud hosting, domains, design tools, and SaaS subscriptions.',
    description_ar: 'الاستضافة والدومين وأدوات العمل والاشتراكات البرمجية.',
  },
  {
    code: '6060',
    name: 'Administrative & Accounting Expenses',
    name_ar: 'مصاريف إدارية ومحاسبية',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Legal, accounting, bank fees, and general administrative costs.',
    description_ar: 'الرسوم الإدارية والقانونية والمحاسبية والبنكية.',
  },
  {
    code: '6070',
    name: 'Maintenance & Repairs',
    name_ar: 'صيانة ومعدات',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Equipment maintenance, repairs, and spare parts.',
    description_ar: 'أعمال الصيانة وإصلاح المعدات وقطع الغيار.',
  },
  {
    code: '6080',
    name: 'Salaries & Team Commissions',
    name_ar: 'مرتبات وعمولات الفريق',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Team salaries, contractor fees, and sales commissions.',
    description_ar: 'الرواتب الشهرية وأجور الفريق والعمولات.',
  },
  {
    code: '6090',
    name: 'Payment Processing Fees',
    name_ar: 'عمولات بوابات الدفع والتحويل',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Gateway transaction fees, InstaPay/wallet fees, and COD collection commissions.',
    description_ar: 'عمولات بوابات الدفع الإلكتروني ورسوم التحويلات البنكية وتحصيل الشحن.',
  },
  {
    code: '6100',
    name: 'Other Operating Expenses',
    name_ar: 'مصروفات تشغيلية أخرى',
    type: 'expense',
    parent_code: '6000',
    normal_balance: 'debit',
    is_summary: false,
    is_active: true,
    allow_manual_posting: true,
    description: 'Miscellaneous operating costs not classified above.',
    description_ar: 'مصروفات تشغيلية متنوعة غير مصنفة ضمن البنود السابقة.',
  },
];

export const TREASURY_ACCOUNT_CODES = ['1010', '1020', '1030', '1040', '1110'] as const;
export const LIQUID_CASH_CODES = new Set(['1010', '1020', '1030']);
export const CLEARING_ACCOUNT_CODES = new Set(['1040']);
export const RECEIVABLE_TREASURY_CODES = new Set(['1110']);

export function mapPaymentMethodToCashAccount(method?: string | null): string {
  const m = String(method || '').toLowerCase().trim();
  if (m === 'cash') return '1010';
  if (m === 'vodafone_cash' || m === 'wallet') return '1030';
  if (m === 'card' || m === 'paymob' || m === 'fawry') return '1040';
  // instapay, bank_transfer, whatsapp, cod deposit → primary Business Bank & InstaPay
  return '1020';
}

export function mapExpenseCategoryToAccount(category?: string | null): string {
  switch (String(category || '').toLowerCase().trim()) {
    case 'ads':
      return '6010';
    case 'packaging':
      return '6020';
    case 'shipping':
      return '6030';
    case 'operations':
      return '6040';
    case 'software':
      return '6050';
    case 'admin':
      return '6060';
    case 'maintenance':
      return '6070';
    case 'salaries':
      return '6080';
    case 'materials':
      return '5020';
    default:
      return '6100';
  }
}

export function getAccountMap(accounts: AccountDefinition[] = DEFAULT_CHART_OF_ACCOUNTS): Map<string, AccountDefinition> {
  const map = new Map<string, AccountDefinition>();
  for (const acc of accounts) {
    map.set(acc.code, acc);
  }
  return map;
}

export interface JournalValidationResult {
  valid: boolean;
  error?: string;
  totalDebit: number;
  totalCredit: number;
  normalizedLines: JournalLine[];
}

export function validateJournalLines(
  rawLines: Array<{ account_code: string; debit?: number; credit?: number; memo?: string }>,
  accounts: AccountDefinition[] = DEFAULT_CHART_OF_ACCOUNTS,
  options?: { requireManualPostingAllowed?: boolean }
): JournalValidationResult {
  if (!Array.isArray(rawLines) || rawLines.length < 2) {
    return {
      valid: false,
      error: 'A journal entry must contain at least two lines (debit and credit).',
      totalDebit: 0,
      totalCredit: 0,
      normalizedLines: [],
    };
  }

  const accMap = getAccountMap(accounts);
  const normalizedLines: JournalLine[] = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const code = String(line.account_code || '').trim();
    const acc = accMap.get(code);
    if (!acc) {
      return {
        valid: false,
        error: `Account code "${code}" does not exist in the Chart of Accounts.`,
        totalDebit: 0,
        totalCredit: 0,
        normalizedLines: [],
      };
    }
    if (!acc.is_active) {
      return {
        valid: false,
        error: `Account "${acc.code} - ${acc.name}" is inactive and cannot receive postings.`,
        totalDebit: 0,
        totalCredit: 0,
        normalizedLines: [],
      };
    }
    if (acc.is_summary) {
      return {
        valid: false,
        error: `Direct posting to summary parent account "${acc.code} - ${acc.name}" is prohibited. Post to a detail sub-account instead.`,
        totalDebit: 0,
        totalCredit: 0,
        normalizedLines: [],
      };
    }
    if (options?.requireManualPostingAllowed && !acc.allow_manual_posting) {
      return {
        valid: false,
        error: `Manual posting to account "${acc.code} - ${acc.name}" is restricted.`,
        totalDebit: 0,
        totalCredit: 0,
        normalizedLines: [],
      };
    }

    const debit = roundMoney(Number(line.debit || 0));
    const credit = roundMoney(Number(line.credit || 0));
    if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0) {
      return {
        valid: false,
        error: `Line ${i + 1} contains invalid negative or non-numeric amounts.`,
        totalDebit: 0,
        totalCredit: 0,
        normalizedLines: [],
      };
    }
    if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      return {
        valid: false,
        error: `Line ${i + 1} must have either a positive debit or a positive credit (not both or zero).`,
        totalDebit: 0,
        totalCredit: 0,
        normalizedLines: [],
      };
    }

    totalDebit = roundMoney(totalDebit + debit);
    totalCredit = roundMoney(totalCredit + credit);
    normalizedLines.push({
      account_code: acc.code,
      account_name: acc.name,
      account_name_ar: acc.name_ar,
      debit,
      credit,
      memo: String(line.memo || '').trim().slice(0, 240),
    });
  }

  if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.005) {
    return {
      valid: false,
      error: `Unbalanced journal entry rejected: Total Debits (${totalDebit.toFixed(2)} EGP) must equal Total Credits (${totalCredit.toFixed(2)} EGP).`,
      totalDebit,
      totalCredit,
      normalizedLines: [],
    };
  }

  return {
    valid: true,
    totalDebit,
    totalCredit,
    normalizedLines,
  };
}

function hydrateLineNames(lines: JournalLine[], accMap: Map<string, AccountDefinition>): JournalLine[] {
  return lines.map((l) => {
    const acc = accMap.get(l.account_code);
    return {
      ...l,
      account_name: l.account_name || acc?.name || l.account_code,
      account_name_ar: l.account_name_ar || acc?.name_ar || l.account_code,
      debit: roundMoney(Number(l.debit || 0)),
      credit: roundMoney(Number(l.credit || 0)),
    };
  });
}

// ============================================================
// Automated Order-to-Accounting & Expense-to-Accounting Engine
// Policy: Revenue & COGS recognized strictly upon Fulfillment/Delivery
// ============================================================

export function buildAutomatedLedgerEntries(params: {
  orders: Order[];
  products: Product[];
  expenses: Expense[];
  accounts?: AccountDefinition[];
}): JournalEntry[] {
  const accounts = params.accounts || DEFAULT_CHART_OF_ACCOUNTS;
  const accMap = getAccountMap(accounts);
  const entries: JournalEntry[] = [];

  const productCostMap = new Map<number, number>();
  for (const p of params.products || []) {
    productCostMap.set(p.id, roundMoney(Math.max(0, Number(p.cost_price || 0))));
  }

  // Track delivered COGS so opening inventory balance covers delivered + on-hand measured inventory cleanly
  let totalDeliveredCogs = 0;
  let earliestDate = new Date().toISOString().slice(0, 10);

  const pushBalanced = (entry: Omit<JournalEntry, 'total_debit' | 'total_credit' | 'currency' | 'status' | 'is_automated'>) => {
    const check = validateJournalLines(entry.lines, accounts);
    if (!check.valid) return;
    if (entry.transaction_date && entry.transaction_date < earliestDate) {
      earliestDate = entry.transaction_date;
    }
    entries.push({
      ...entry,
      currency: 'EGP',
      status: 'posted',
      is_automated: true,
      total_debit: check.totalDebit,
      total_credit: check.totalCredit,
      lines: check.normalizedLines,
    });
  };

  for (const order of params.orders || []) {
    const fin = computeOrderFinancialBreakdown(order);
    const createdDate = (order.created_at || new Date().toISOString()).slice(0, 10);
    const verifiedDate = (order.payment_verified_at || order.created_at || createdDate).slice(0, 10);
    const deliveredDate = (order.delivered_at || order.fulfilled_at || order.updated_at || createdDate).slice(0, 10);
    const codDate = (order.cod_settled_at || order.delivered_at || order.updated_at || createdDate).slice(0, 10);
    const refundDate = (order.refunded_at || order.updated_at || createdDate).slice(0, 10);
    const cashAcc = mapPaymentMethodToCashAccount(order.payment_method);
    const refNo = order.transaction_ref || order.invoice_ref || order.order_number;

    const isDelivered = order.order_status === 'delivered';
    const isFullRefunded = order.order_status === 'refunded';
    const isCancelled = order.order_status === 'cancelled';

    // Scenario A: New unpaid or cancelled unpaid order → ZERO accounting entries!
    if (isCancelled) {
      // Cancelled orders never recognize revenue; if no confirmed payout remains, no posting needed
      continue;
    }

    // Scenario B: Verified upfront payment / deposit received
    // Active paid deposit OR full-refunded order that had received cash before refund
    const upfrontCollected =
      order.payment_status === 'paid' || (isFullRefunded && fin.executedFullRefund > 0)
        ? isFullRefunded
          ? Math.min(fin.dueNow, fin.executedFullRefund)
          : fin.dueNow
        : 0;

    if (upfrontCollected > 0) {
      pushBalanced({
        id: `auto:order:${order.id}:deposit`,
        entry_number: `JE-PAY-${order.id}`,
        transaction_date: verifiedDate,
        posting_date: verifiedDate,
        reference_number: refNo,
        description: `Verified customer payment received for ${order.order_number} (${order.payment_method})`,
        description_ar: `استلام دفعة مؤكدة للطلب ${order.order_number} (${order.payment_method})`,
        source_module: 'orders',
        source_id: String(order.id),
        source_key: `order:${order.id}:deposit`,
        created_by: 'Accounting Engine',
        approved_by: 'System Auto-Post',
        lines: [
          { account_code: cashAcc, debit: upfrontCollected, credit: 0, memo: `${order.order_number} · ${order.customer_name}` },
          { account_code: '2110', debit: 0, credit: upfrontCollected, memo: `Customer advance for ${order.order_number}` },
        ],
        created_at: order.payment_verified_at || order.created_at,
      });
    }

    // Scenario B2 & C: Revenue Recognition upon Delivery (IFRS 15 / Fulfillment Basis)
    if (isDelivered) {
      const subtotal = roundMoney(Math.max(0, Number(order.subtotal || 0)));
      const shipping = roundMoney(Math.max(0, Number(order.shipping_cost || 0)));
      const discount = roundMoney(Math.max(0, Number(order.discount_amount || 0)));
      const expectedTotal = roundMoney(Math.max(0, subtotal + shipping - discount));
      const orderTotal = fin.total;

      // Reconcile any rounding delta into product sales so debits strictly equal credits
      const salesAdjustment = roundMoney(orderTotal - expectedTotal);
      const productSalesCredit = roundMoney(Math.max(0, subtotal + salesAdjustment));

      const advanceApplied = roundMoney(Math.min(orderTotal, upfrontCollected));
      const unpaidPortion = roundMoney(Math.max(0, orderTotal - advanceApplied));
      // Unpaid portion on delivered order: COD remaining goes to Courier COD Receivables (1110),
      // while any unverified prepayment goes to Customer Receivables (1120)
      const codReceivable = roundMoney(Math.min(unpaidPortion, fin.remainingCod));
      const customerReceivable = roundMoney(Math.max(0, unpaidPortion - codReceivable));

      const revLines: JournalLine[] = [];
      if (advanceApplied > 0) {
        revLines.push({
          account_code: '2110',
          debit: advanceApplied,
          credit: 0,
          memo: `Apply customer advance on delivery (${order.order_number})`,
        });
      }
      if (codReceivable > 0) {
        revLines.push({
          account_code: '1110',
          debit: codReceivable,
          credit: 0,
          memo: `Courier COD receivable — ${order.shipping_carrier || 'Courier'} (${order.order_number})`,
        });
      }
      if (customerReceivable > 0) {
        revLines.push({
          account_code: '1120',
          debit: customerReceivable,
          credit: 0,
          memo: `Customer balance receivable (${order.order_number})`,
        });
      }
      if (discount > 0) {
        revLines.push({
          account_code: '4110',
          debit: discount,
          credit: 0,
          memo: order.coupon_code ? `Coupon ${order.coupon_code}` : `Order discount (${order.order_number})`,
        });
      }
      if (productSalesCredit > 0) {
        revLines.push({
          account_code: '4010',
          debit: 0,
          credit: productSalesCredit,
          memo: `Product sales revenue (${order.order_number})`,
        });
      }
      if (shipping > 0) {
        revLines.push({
          account_code: '4020',
          debit: 0,
          credit: shipping,
          memo: `Shipping revenue (${order.order_number})`,
        });
      }

      if (revLines.length >= 2) {
        pushBalanced({
          id: `auto:order:${order.id}:revenue`,
          entry_number: `JE-REV-${order.id}`,
          transaction_date: deliveredDate,
          posting_date: deliveredDate,
          reference_number: order.invoice_ref || order.order_number,
          description: `Revenue recognized upon delivery of ${order.order_number}`,
          description_ar: `إثبات إيراد المبيعات عند تسليم الطلب ${order.order_number}`,
          source_module: 'orders',
          source_id: String(order.id),
          source_key: `order:${order.id}:revenue`,
          created_by: 'Accounting Engine',
          approved_by: 'System Auto-Post',
          lines: revLines,
          created_at: order.delivered_at || order.updated_at || order.created_at,
        });
      }

      // Scenario D: Cost of Goods Sold (Dr 5010 COGS / Cr 1200 Inventory) upon delivery
      let orderCogs = 0;
      for (const item of order.items || []) {
        const unitCost = item.product_id ? (productCostMap.get(item.product_id) ?? 0) : 0;
        orderCogs = roundMoney(orderCogs + unitCost * Number(item.quantity || 0));
      }
      if (orderCogs > 0) {
        totalDeliveredCogs = roundMoney(totalDeliveredCogs + orderCogs);
        pushBalanced({
          id: `auto:order:${order.id}:cogs`,
          entry_number: `JE-COGS-${order.id}`,
          transaction_date: deliveredDate,
          posting_date: deliveredDate,
          reference_number: order.order_number,
          description: `Cost of goods sold for delivered order ${order.order_number}`,
          description_ar: `إثبات تكلفة البضاعة المباعة للطلب المسلّم ${order.order_number}`,
          source_module: 'orders',
          source_id: String(order.id),
          source_key: `order:${order.id}:cogs`,
          created_by: 'Accounting Engine',
          approved_by: 'System Auto-Post',
          lines: [
            { account_code: '5010', debit: orderCogs, credit: 0, memo: `COGS — ${order.order_number}` },
            { account_code: '1200', debit: 0, credit: orderCogs, memo: `Inventory reduction — ${order.order_number}` },
          ],
          created_at: order.delivered_at || order.updated_at || order.created_at,
        });
      }
    }

    // Scenario C2: Courier COD Cash Remittance (ONLY when cod_settled === true!)
    if (fin.codCollected > 0) {
      const creditAcc = isDelivered ? '1110' : '2110';
      pushBalanced({
        id: `auto:order:${order.id}:cod_settled`,
        entry_number: `JE-COD-${order.id}`,
        transaction_date: codDate,
        posting_date: codDate,
        reference_number: order.tracking_code || order.order_number,
        description: `Courier COD cash remitted for ${order.order_number} (${order.shipping_carrier || 'Courier'})`,
        description_ar: `استلام تحصيل الكاش (COD) من شركة الشحن للطلب ${order.order_number}`,
        source_module: 'cod',
        source_id: String(order.id),
        source_key: `order:${order.id}:cod_settled`,
        created_by: 'Treasury Reconciliation',
        approved_by: 'Admin Confirmed',
        lines: [
          {
            account_code: '1020',
            debit: fin.codCollected,
            credit: 0,
            memo: `COD remittance from ${order.shipping_carrier || 'Courier'} (${order.order_number})`,
          },
          {
            account_code: creditAcc,
            debit: 0,
            credit: fin.codCollected,
            memo: isDelivered ? `Clear courier COD receivable (${order.order_number})` : `Pre-delivery COD receipt (${order.order_number})`,
          },
        ],
        created_at: order.cod_settled_at || order.updated_at || order.created_at,
      });
    }

    // Scenario E: Refunds (Approved Liability vs Executed Payout)
    if (fin.approvedRefundPending > 0) {
      const debitAcc = isDelivered ? '4120' : '2110';
      pushBalanced({
        id: `auto:order:${order.id}:refund_approved`,
        entry_number: `JE-RFA-${order.id}`,
        transaction_date: refundDate,
        posting_date: refundDate,
        reference_number: order.order_number,
        description: `Approved customer refund liability for ${order.order_number}`,
        description_ar: `إثبات التزام استرداد معتمد للطلب ${order.order_number}`,
        source_module: 'refunds',
        source_id: String(order.id),
        source_key: `order:${order.id}:refund_approved`,
        created_by: 'Refund Control',
        approved_by: 'Admin Approved',
        lines: [
          { account_code: debitAcc, debit: fin.approvedRefundPending, credit: 0, memo: order.refund_reason || `Approved refund (${order.order_number})` },
          { account_code: '2120', debit: 0, credit: fin.approvedRefundPending, memo: `Pending refund payout (${order.order_number})` },
        ],
        created_at: order.updated_at || order.created_at,
      });
    }

    if (fin.executedRefund > 0) {
      const debitAcc = isDelivered ? '4120' : '2110';
      // If full refund exceeded upfront deposit on a non-delivered order, split excess to Sales Returns (4120)
      const refundLines: JournalLine[] = [];
      if (!isDelivered && fin.executedRefund > upfrontCollected && upfrontCollected > 0) {
        refundLines.push({
          account_code: '2110',
          debit: upfrontCollected,
          credit: 0,
          memo: `Reverse customer advance (${order.order_number})`,
        });
        refundLines.push({
          account_code: '4120',
          debit: roundMoney(fin.executedRefund - upfrontCollected),
          credit: 0,
          memo: `Refund allowance (${order.order_number})`,
        });
      } else {
        refundLines.push({
          account_code: debitAcc,
          debit: fin.executedRefund,
          credit: 0,
          memo: order.refund_reason || `Executed refund (${order.order_number})`,
        });
      }
      refundLines.push({
        account_code: cashAcc,
        debit: 0,
        credit: fin.executedRefund,
        memo: `Refund payout for ${order.order_number}`,
      });

      pushBalanced({
        id: `auto:order:${order.id}:refund_exec`,
        entry_number: `JE-RFX-${order.id}`,
        transaction_date: refundDate,
        posting_date: refundDate,
        reference_number: order.order_number,
        description: `Executed customer refund payout for ${order.order_number}`,
        description_ar: `تنفيذ صرف استرداد العميل للطلب ${order.order_number}`,
        source_module: 'refunds',
        source_id: String(order.id),
        source_key: `order:${order.id}:refund_exec`,
        created_by: 'Refund Control',
        approved_by: 'Admin Executed',
        lines: refundLines,
        created_at: order.refunded_at || order.updated_at || order.created_at,
      });
    }
  }

  // Scenario G: Operating Expenses & Accounts Payable
  for (const exp of params.expenses || []) {
    const amt = roundMoney(Number(exp.amount || 0));
    if (amt <= 0) continue;
    const expAcc = mapExpenseCategoryToAccount(exp.category);
    const expDate = (exp.expense_date || exp.created_at || new Date().toISOString()).slice(0, 10);
    const isPending = exp.payment_status === 'pending';
    const creditAcc = isPending ? '2010' : '1020';

    pushBalanced({
      id: `auto:expense:${exp.id}`,
      entry_number: `JE-EXP-${exp.id}`,
      transaction_date: expDate,
      posting_date: expDate,
      reference_number: exp.transaction_ref || exp.supporting_doc_ref || `EXP-${exp.id}`,
      description: `${isPending ? 'Accrued unpaid bill' : 'Paid operating expense'}: ${exp.title}`,
      description_ar: `${isPending ? 'مصروف مستحق (موردين)' : 'مصروف تشغيلي مدفوع'}: ${exp.title}`,
      source_module: 'expenses',
      source_id: String(exp.id),
      source_key: `expense:${exp.id}`,
      created_by: 'Expense Ledger',
      approved_by: 'Admin Recorded',
      lines: [
        { account_code: expAcc, debit: amt, credit: 0, memo: exp.title },
        {
          account_code: creditAcc,
          debit: 0,
          credit: amt,
          memo: isPending ? `Accounts Payable — ${exp.title}` : `Paid from Business Bank/InstaPay — ${exp.title}`,
        },
      ],
      created_at: exp.created_at || `${expDate}T00:00:00.000Z`,
    });
  }

  // Opening Inventory Valuation Capitalization:
  // Ensures 1200 Merchandise Inventory reflects actual measured stock on hand + delivered COGS
  // balanced transparently against 3010 Owner Capital & Opening Equity.
  const currentOnHandInventoryValue = roundMoney(
    (params.products || []).reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock_quantity || 0)) * Math.max(0, Number(p.cost_price || 0)),
      0
    )
  );
  const openingInventoryCapital = roundMoney(currentOnHandInventoryValue + totalDeliveredCogs);
  if (openingInventoryCapital > 0) {
    pushBalanced({
      id: 'auto:opening:inventory',
      entry_number: 'JE-OPEN-INV',
      transaction_date: earliestDate,
      posting_date: earliestDate,
      reference_number: 'OPEN-INV-VAL',
      description: 'Opening merchandise inventory valuation (measured stock on hand + fulfilled COGS basis)',
      description_ar: 'رصيد افتتاحي لقيمة مخزون البضاعة (المخزون الفعلي الحالي + أساس تكلفة البضاعة المسلّمة)',
      source_module: 'opening_balance',
      source_id: 'opening-inventory',
      source_key: 'opening:inventory',
      created_by: 'Accounting Engine',
      approved_by: 'System Baseline',
      lines: [
        { account_code: '1200', debit: openingInventoryCapital, credit: 0, memo: 'Opening merchandise inventory' },
        { account_code: '3010', debit: 0, credit: openingInventoryCapital, memo: 'Owner opening inventory equity' },
      ],
      created_at: `${earliestDate}T00:00:00.000Z`,
    });
  }

  // Ensure line names hydrated cleanly
  return entries.map((e) => ({ ...e, lines: hydrateLineNames(e.lines, accMap) }));
}

// ============================================================
// Full Financial Statements, Trial Balance, Treasury & Reconciliation
// ============================================================

export function computeAccountingOverview(params: {
  orders: Order[];
  products: Product[];
  expenses: Expense[];
  manualEntries: JournalEntry[];
  reconciliationMatches: BankReconciliationMatch[];
  bankStatements: Record<string, BankStatementSnapshot>;
  accounts?: AccountDefinition[];
  from?: string;
  to?: string;
}): AccountingOverviewResponse {
  const accounts = params.accounts || DEFAULT_CHART_OF_ACCOUNTS;
  const accMap = getAccountMap(accounts);
  const from = params.from && params.from.trim() ? params.from.trim().slice(0, 10) : null;
  const to = params.to && params.to.trim() ? params.to.trim().slice(0, 10) : null;

  const automatedEntries = buildAutomatedLedgerEntries({
    orders: params.orders,
    products: params.products,
    expenses: params.expenses,
    accounts,
  });

  const hydratedManual = (params.manualEntries || []).map((e) => ({
    ...e,
    is_automated: false,
    lines: hydrateLineNames(e.lines || [], accMap),
  }));

  const allEntries = [...hydratedManual, ...automatedEntries]
    .filter((e) => {
      const d = (e.transaction_date || '').slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    })
    .sort((a, b) => {
      const dateCmp = (b.transaction_date || '').localeCompare(a.transaction_date || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.created_at || '').localeCompare(a.created_at || '');
    });

  // Aggregate account debits & credits (both posted and reversed entries stay in the ledger;
  // reversed originals are offset by their explicit reversal journal entry!)
  const ledgerTotals = new Map<string, { debit: number; credit: number; count: number }>();
  for (const acc of accounts) {
    ledgerTotals.set(acc.code, { debit: 0, credit: 0, count: 0 });
  }

  for (const entry of allEntries) {
    for (const line of entry.lines) {
      const cur = ledgerTotals.get(line.account_code) || { debit: 0, credit: 0, count: 0 };
      cur.debit = roundMoney(cur.debit + Number(line.debit || 0));
      cur.credit = roundMoney(cur.credit + Number(line.credit || 0));
      cur.count += 1;
      ledgerTotals.set(line.account_code, cur);
    }
  }

  // Build Trial Balance (posting/detail accounts)
  const trialRows: AccountBalanceRow[] = [];
  let grandTotalDebits = 0;
  let grandTotalCredits = 0;

  for (const acc of accounts) {
    if (acc.is_summary) continue;
    const t = ledgerTotals.get(acc.code) || { debit: 0, credit: 0, count: 0 };
    const netDebit = roundMoney(t.debit - t.credit);
    const endingBalance = acc.normal_balance === 'debit' ? netDebit : roundMoney(-netDebit);
    const debitBalance = netDebit > 0 ? netDebit : 0;
    const creditBalance = netDebit < 0 ? roundMoney(-netDebit) : 0;

    grandTotalDebits = roundMoney(grandTotalDebits + t.debit);
    grandTotalCredits = roundMoney(grandTotalCredits + t.credit);

    trialRows.push({
      code: acc.code,
      name: acc.name,
      name_ar: acc.name_ar,
      type: acc.type,
      parent_code: acc.parent_code,
      normal_balance: acc.normal_balance,
      is_summary: false,
      is_treasury_account: acc.is_treasury_account,
      total_debit: t.debit,
      total_credit: t.credit,
      ending_balance: endingBalance,
      debit_balance: debitBalance,
      credit_balance: creditBalance,
      entries_count: t.count,
    });
  }

  const rowByCode = new Map<string, AccountBalanceRow>();
  for (const r of trialRows) rowByCode.set(r.code, r);
  const bal = (code: string) => rowByCode.get(code)?.ending_balance ?? 0;

  // Income Statement (P&L)
  const productSalesRevenue = bal('4010');
  const shippingRevenue = bal('4020');
  const otherRevenue = bal('4090');
  const salesDiscounts = bal('4110'); // debit-normal contra-revenue
  const salesReturns = bal('4120'); // debit-normal contra-revenue
  const netRevenue = roundMoney(productSalesRevenue + shippingRevenue + otherRevenue - salesDiscounts - salesReturns);

  const productCogs = bal('5010');
  const directMaterialsCost = bal('5020');
  const totalCogs = roundMoney(productCogs + directMaterialsCost);
  const grossProfit = roundMoney(netRevenue - totalCogs);
  const grossMarginPct = roundPct(grossProfit, netRevenue);

  const operatingExpenses = trialRows
    .filter((r) => r.type === 'expense' && Math.abs(r.ending_balance) > 0.004)
    .map((r) => ({ code: r.code, name: r.name, name_ar: r.name_ar, amount: r.ending_balance }));
  const totalOperatingExpenses = roundMoney(operatingExpenses.reduce((s, r) => s + r.amount, 0));
  const netIncome = roundMoney(grossProfit - totalOperatingExpenses);
  const netMarginPct = roundPct(netIncome, netRevenue);

  // Balance Sheet (Assets === Liabilities + Equity + Current Period Earnings)
  const assetsList = trialRows
    .filter((r) => r.type === 'asset' && Math.abs(r.ending_balance) > 0.004)
    .map((r) => ({ code: r.code, name: r.name, name_ar: r.name_ar, amount: r.ending_balance }));
  const totalAssets = roundMoney(assetsList.reduce((s, r) => s + r.amount, 0));

  const liabilitiesList = trialRows
    .filter((r) => r.type === 'liability' && Math.abs(r.ending_balance) > 0.004)
    .map((r) => ({ code: r.code, name: r.name, name_ar: r.name_ar, amount: r.ending_balance }));
  const totalLiabilities = roundMoney(liabilitiesList.reduce((s, r) => s + r.amount, 0));

  // Equity: credit-normal accounts positive, debit-normal (3030 Owner Drawings) subtracted
  const equityList = trialRows
    .filter((r) => r.type === 'equity' && Math.abs(r.ending_balance) > 0.004)
    .map((r) => ({
      code: r.code,
      name: r.name,
      name_ar: r.name_ar,
      amount: r.normal_balance === 'debit' ? roundMoney(-r.ending_balance) : r.ending_balance,
    }));
  const postedEquity = roundMoney(equityList.reduce((s, r) => s + r.amount, 0));
  const totalEquity = roundMoney(postedEquity + netIncome);
  const totalLiabilitiesAndEquity = roundMoney(totalLiabilities + totalEquity);
  const balanceSheetVariance = roundMoney(totalAssets - totalLiabilitiesAndEquity);

  // Reconciliation & Treasury Cash Position
  const matchKeyMap = new Map<string, BankReconciliationMatch>();
  for (const m of params.reconciliationMatches || []) {
    matchKeyMap.set(`${m.account_code}::${m.journal_entry_id}`, m);
  }

  const orderMethodMap = new Map<string, string>();
  for (const o of params.orders || []) {
    orderMethodMap.set(String(o.id), o.payment_method);
  }

  const reconciliationItems: ReconciliationLineItem[] = [];
  const treasuryStats = new Map<
    string,
    { inflows: number; outflows: number; reconciledBal: number; count: number; unreconciledCount: number }
  >();
  for (const code of TREASURY_ACCOUNT_CODES) {
    treasuryStats.set(code, { inflows: 0, outflows: 0, reconciledBal: 0, count: 0, unreconciledCount: 0 });
  }

  let operatingInflows = 0;
  let operatingOutflows = 0;
  let investingCashFlow = 0;
  let financingCashFlow = 0;
  let internalTransfersVolume = 0;

  for (const entry of allEntries) {
    if (entry.source_module === 'treasury_transfer') {
      internalTransfersVolume = roundMoney(internalTransfersVolume + entry.total_debit);
    }

    for (const line of entry.lines) {
      const code = line.account_code;
      const isTreasury = (TREASURY_ACCOUNT_CODES as readonly string[]).includes(code);
      if (isTreasury) {
        const st = treasuryStats.get(code)!;
        const delta = roundMoney(line.debit - line.credit);
        if (delta > 0) st.inflows = roundMoney(st.inflows + delta);
        if (delta < 0) st.outflows = roundMoney(st.outflows + Math.abs(delta));
        st.count += 1;

        const match = matchKeyMap.get(`${code}::${entry.id}`) || null;
        if (match) {
          st.reconciledBal = roundMoney(st.reconciledBal + delta);
        } else {
          st.unreconciledCount += 1;
        }

        reconciliationItems.push({
          journal_entry_id: entry.id,
          entry_number: entry.entry_number,
          transaction_date: entry.transaction_date,
          account_code: code,
          reference_number: entry.reference_number,
          description: entry.description,
          source_module: entry.source_module,
          source_id: entry.source_id,
          payment_method:
            entry.source_module === 'orders' || entry.source_module === 'cod' || entry.source_module === 'refunds'
              ? orderMethodMap.get(entry.source_id)
              : undefined,
          amount: delta,
          is_reconciled: Boolean(match),
          match,
        });
      }

      // Cash Flow classification strictly on liquid cash + clearing accounts (1010, 1020, 1030, 1040)
      if (LIQUID_CASH_CODES.has(code) || CLEARING_ACCOUNT_CODES.has(code)) {
        const delta = roundMoney(line.debit - line.credit);
        if (entry.source_module === 'treasury_transfer') {
          // Internal transfers cancel out cleanly (net 0 impact on total cash)
        } else if (entry.source_module === 'equity' || entry.source_module === 'opening_balance') {
          financingCashFlow = roundMoney(financingCashFlow + delta);
        } else if (entry.lines.some((l) => l.account_code === '1400')) {
          investingCashFlow = roundMoney(investingCashFlow + delta);
        } else {
          if (delta > 0) operatingInflows = roundMoney(operatingInflows + delta);
          else operatingOutflows = roundMoney(operatingOutflows + Math.abs(delta));
        }
      }
    }
  }

  const treasuryAccounts: TreasuryAccountSummary[] = TREASURY_ACCOUNT_CODES.map((code) => {
    const acc = accMap.get(code)!;
    const ledgerBalance = bal(code);
    const st = treasuryStats.get(code)!;
    const stmt = params.bankStatements?.[code] || null;
    const statementBalance = stmt ? roundMoney(Number(stmt.statement_balance)) : null;
    const statementVariance = statementBalance !== null ? roundMoney(statementBalance - ledgerBalance) : null;
    return {
      code,
      name: acc.name,
      name_ar: acc.name_ar,
      category: LIQUID_CASH_CODES.has(code)
        ? 'liquid_cash'
        : CLEARING_ACCOUNT_CODES.has(code)
        ? 'clearing'
        : 'receivable',
      ledger_balance: ledgerBalance,
      reconciled_balance: st.reconciledBal,
      unreconciled_delta: roundMoney(ledgerBalance - st.reconciledBal),
      statement_balance: statementBalance,
      statement_date: stmt?.statement_date || null,
      statement_variance: statementVariance,
      inflows: st.inflows,
      outflows: st.outflows,
      transactions_count: st.count,
      unreconciled_count: st.unreconciledCount,
    };
  });

  const availableLiquidCash = roundMoney(bal('1010') + bal('1020') + bal('1030'));
  const paymentClearingBalance = bal('1040');
  const courierCodReceivables = bal('1110');
  const netOperatingCashFlow = roundMoney(operatingInflows - operatingOutflows);
  const netCashChange = roundMoney(netOperatingCashFlow + investingCashFlow + financingCashFlow);

  return {
    generated_at: new Date().toISOString(),
    currency: 'EGP',
    date_range: { from, to },
    revenue_recognition_policy: {
      code: 'fulfillment_delivery',
      label: 'Fulfillment / Delivery Basis (Prepayments held in 2110 Customer Advances until Delivered; COD tracked in 1110 until Settled)',
      label_ar: 'أساس التسليم الفعلي (الدفعات المقدمة تُحفظ في 2110 دفعات العملاء حتى التسليم، وتحصيل COD يُسجل في 1110 حتى التسوية)',
      inventory_method: 'Weighted Unit Cost (cost_price per SKU)',
      inventory_method_ar: 'تكلفة الوحدة المرجّحة لكل منتج (cost_price)',
    },
    chart_of_accounts: accounts,
    trial_balance: {
      rows: trialRows,
      total_debits: grandTotalDebits,
      total_credits: grandTotalCredits,
      is_balanced: Math.abs(grandTotalDebits - grandTotalCredits) <= 0.01,
      imbalance: roundMoney(grandTotalDebits - grandTotalCredits),
    },
    income_statement: {
      product_sales_revenue: productSalesRevenue,
      shipping_revenue: shippingRevenue,
      other_revenue: otherRevenue,
      sales_discounts: salesDiscounts,
      sales_returns: salesReturns,
      net_revenue: netRevenue,
      product_cogs: productCogs,
      direct_materials_cost: directMaterialsCost,
      total_cogs: totalCogs,
      gross_profit: grossProfit,
      gross_margin_pct: grossMarginPct,
      operating_expenses: operatingExpenses,
      total_operating_expenses: totalOperatingExpenses,
      net_income: netIncome,
      net_margin_pct: netMarginPct,
    },
    balance_sheet: {
      assets: assetsList,
      total_assets: totalAssets,
      liabilities: liabilitiesList,
      total_liabilities: totalLiabilities,
      equity: equityList,
      current_period_earnings: netIncome,
      total_equity: totalEquity,
      total_liabilities_and_equity: totalLiabilitiesAndEquity,
      is_balanced: Math.abs(balanceSheetVariance) <= 0.01,
      variance: balanceSheetVariance,
    },
    treasury: {
      available_liquid_cash: availableLiquidCash,
      payment_clearing_balance: paymentClearingBalance,
      courier_cod_receivables: courierCodReceivables,
      customer_advances_liability: bal('2110'),
      refund_liabilities: bal('2120'),
      accounts_payable: bal('2010'),
      accounts: treasuryAccounts,
      cash_flow: {
        operating_inflows: operatingInflows,
        operating_outflows: operatingOutflows,
        net_operating_cash_flow: netOperatingCashFlow,
        investing_cash_flow: investingCashFlow,
        financing_cash_flow: financingCashFlow,
        internal_transfers_volume: internalTransfersVolume,
        net_cash_change: netCashChange,
      },
    },
    journal_entries: allEntries.slice(0, 200),
    journal_total_count: allEntries.length,
    reconciliation: {
      items: reconciliationItems.slice(0, 300),
      matches: params.reconciliationMatches || [],
      statements: params.bankStatements || {},
    },
  };
}
