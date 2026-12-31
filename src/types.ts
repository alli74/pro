export type AdminRole =
  | 'super_admin'
  | 'admin'
  | 'finance_manager'
  | 'accountant'
  | 'order_manager'
  | 'customer_support'
  | 'inventory_manager'
  | 'product_manager'
  | 'marketing_manager'
  | 'content_manager'
  | 'custom';

export type PermissionKey =
  | 'overview.view'
  | 'overview.metrics.revenue'
  | 'overview.metrics.orders'
  | 'overview.metrics.products'
  | 'overview.activity_feed'
  | 'overview.notifications'
  | 'orders.view'
  | 'orders.create'
  | 'orders.edit'
  | 'orders.delete'
  | 'orders.customer_pii'
  | 'orders.payment_status'
  | 'orders.payment_details'
  | 'orders.approve_payment'
  | 'orders.refunds'
  | 'orders.export'
  | 'orders.internal_notes'
  | 'finance.view'
  | 'finance.metrics.revenue'
  | 'finance.metrics.profit'
  | 'finance.metrics.cod'
  | 'finance.cod_settle'
  | 'finance.expenses.view_all'
  | 'finance.expenses.view_own'
  | 'finance.expenses.create'
  | 'finance.expenses.edit'
  | 'finance.expenses.delete'
  | 'finance.export'
  | 'accounting.view'
  | 'accounting.statements'
  | 'accounting.journals.create'
  | 'accounting.journals.reverse'
  | 'treasury.view_balances'
  | 'treasury.transfers'
  | 'treasury.reconcile'
  | 'products.view'
  | 'products.create'
  | 'products.edit'
  | 'products.delete'
  | 'products.view_cost'
  | 'products.edit_cost'
  | 'products.media_upload'
  | 'inventory.view'
  | 'inventory.adjust'
  | 'inventory.valuation'
  | 'customers.view'
  | 'customers.pii'
  | 'customers.spend_metrics'
  | 'customers.edit'
  | 'categories.view'
  | 'categories.create'
  | 'categories.edit'
  | 'categories.delete'
  | 'reviews.view'
  | 'reviews.moderate'
  | 'reviews.delete'
  | 'coupons.view'
  | 'coupons.create'
  | 'coupons.edit'
  | 'coupons.delete'
  | 'homepage.view'
  | 'homepage.edit'
  | 'cms.view'
  | 'cms.edit'
  | 'cms.delete'
  | 'reports.view'
  | 'reports.financial_metrics'
  | 'reports.export'
  | 'settings.view'
  | 'settings.edit'
  | 'settings.payment_config'
  | 'newsletter.view'
  | 'newsletter.delete'
  | 'users.view'
  | 'users.manage'
  | 'roles.manage'
  | 'audit_logs.view';

export interface PermissionOverrides {
  granted: PermissionKey[];
  revoked: PermissionKey[];
}

export interface CustomRoleDefinition {
  id: string;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  permissions: PermissionKey[];
  is_system?: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface SecurityAuditLog {
  id: number;
  user_id: number | null;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  severity?: 'info' | 'warning' | 'critical';
  metadata?: {
    target_user_id?: number;
    target_email?: string;
    role_before?: string;
    role_after?: string;
    added_permissions?: PermissionKey[];
    removed_permissions?: PermissionKey[];
    sensitive_granted?: PermissionKey[];
    required_permission?: string;
    path?: string;
  };
  created_at: string;
}

export type OrderStatus =
  | 'new'
  | 'pending_payment'
  | 'payment_pending_verification'
  | 'paid'
  | 'processing'
  | 'ready_for_shipping'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus =
  | 'pending'
  | 'pending_verification'
  | 'paid'
  | 'rejected'
  | 'refunded';

export type PaymentMethod =
  | 'instapay'
  | 'whatsapp'
  | 'vodafone_cash'
  | 'cod'
  | 'bank_transfer'
  | 'card'
  | 'cash'
  | (string & {});
export type PaymentPlan = 'deposit_50' | 'full_100';
export type VoiceStatus = 'not_needed' | 'awaiting_audio' | 'audio_received' | 'installed_tested';
export type OrderSource = 'website' | 'whatsapp' | 'instagram' | 'tiktok' | 'phone' | 'manual';
export type CustomerSegment = 'normal' | 'vip' | 'blacklist';
export type ExpenseCategory =
  | 'ads'
  | 'inventory_purchase'
  | 'materials'
  | 'packaging'
  | 'shipping'
  | 'salaries'
  | 'operations'
  | 'software'
  | 'admin'
  | 'maintenance'
  | 'other';

export type FinanceIncomeCategory =
  | 'custom_order'
  | 'wholesale'
  | 'event_sales'
  | 'refund_received'
  | 'other_income';

export type FinanceIncomeStatus = 'confirmed' | 'pending';

export type SimplePaymentStage =
  | 'unpaid'
  | 'awaiting_payment'
  | 'receipt_uploaded'
  | 'under_review'
  | 'payment_confirmed'
  | 'payment_rejected'
  | 'refunded'
  | 'partially_paid';

export type RefundStatus = 'none' | 'requested' | 'approved' | 'executed';

export type ExpensePaymentStatus = 'paid' | 'pending';

export interface Expense {
  id: number;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  payment_status?: ExpensePaymentStatus;
  payment_method?: PaymentMethod;
  receipt_url?: string;
  related_order_id?: string;
  supporting_doc_ref?: string;
  transaction_ref?: string;
  notes: string;
  is_test?: boolean;
  created_by_user_id?: number | null;
  created_by_name?: string;
  created_at: string;
}

export interface FinanceIncome {
  id: number;
  title: string;
  category: FinanceIncomeCategory;
  amount: number;
  income_date: string;
  payment_method: PaymentMethod;
  status: FinanceIncomeStatus;
  related_order_id?: string;
  receipt_url?: string;
  notes: string;
  created_by_user_id?: number | null;
  created_by_name?: string;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  name_en?: string;
  slug: string;
  description: string;
  description_en?: string;
  image_url: string;
  sort_order: number;
  is_visible: number;
  product_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface ProductImage {
  id: number;
  product_id: number;
  image_url: string;
  sort_order: number;
  is_primary: number;
}

export interface ProductVariant {
  id?: number;
  product_id?: number;
  name: string;
  option_value: string;
  price_delta: number;
  stock_quantity: number;
  sku_suffix: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: number;
  name: string;
  name_en?: string;
  slug: string;
  sku: string;
  category_id: number | null;
  category_name?: string;
  category_slug?: string;
  short_description: string;
  short_description_en?: string;
  full_description: string;
  full_description_en?: string;
  regular_price: number;
  sale_price: number | null;
  cost_price?: number;
  stock_quantity: number;
  low_stock_threshold: number;
  status: 'published' | 'draft' | 'hidden';
  is_featured: number;
  is_new_arrival: number;
  is_best_seller: number;
  is_demo: number;
  main_image: string;
  images: ProductImage[];
  variants: ProductVariant[];
  specifications: ProductSpec[];
  dimensions: string;
  dimensions_en?: string;
  materials: string;
  materials_en?: string;
  care_info: string;
  care_info_en?: string;
  tags: string[];
  sales_count: number;
  views_count: number;
  average_rating?: number;
  reviews_count?: number;
  created_at: string;
  updated_at: string;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export type ReviewAvatarId =
  | 'avatar_leo'
  | 'avatar_maya'
  | 'avatar_omar'
  | 'avatar_layla'
  | 'avatar_zoe'
  | 'avatar_6'
  | 'avatar_7'
  | 'avatar_8'
  | 'avatar_9'
  | 'avatar_10';

export interface ProductReview {
  id: number;
  product_id: number;
  product_name?: string;
  product_slug?: string;
  product_image?: string;
  customer_name: string;
  avatar_id: ReviewAvatarId;
  rating: number;
  message: string;
  status: ReviewStatus;
  created_at: string;
  updated_at: string;
}

export interface ProductReviewsResponse {
  reviews: ProductReview[];
  averageRating: number;
  totalReviews: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface AdminReviewsResponse {
  reviews: ProductReview[];
  counts: {
    all: number;
    pending: number;
    approved: number;
    rejected: number;
  };
}

export interface StoreSettings {
  general: {
    storeName: string;
    logoUrl: string;
    tagline: string;
    description: string;
    email: string;
    phone: string;
    whatsapp: string;
    instagram: string;
    facebook: string;
    tiktok: string;
  };
  payment: {
    instapayEnabled: boolean;
    instapayNumber: string;
    instapayAccountName: string;
    instapayHandle?: string;
    instapayLink?: string;
    instapayQrUrl?: string;
    whatsappEnabled: boolean;
    whatsappNumber: string;
  };
  shipping: {
    defaultCost: number;
    freeShippingThreshold: number;
    deliveryEstimate: string;
    governorateRates: Record<string, number>;
  };
  appearance: {
    accentColor: string;
    defaultTheme: 'light' | 'dark';
    displayFont: string;
    bodyFont: string;
    showDemoNotice: boolean;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
    ogImage: string;
  };
  updated_at?: string;
}

export interface HomepageSection {
  id: number;
  section_key: string;
  title: string;
  title_en?: string;
  subtitle: string;
  subtitle_en?: string;
  content: Record<string, unknown>;
  sort_order: number;
  is_visible: number;
  updated_at: string;
}

export interface CmsPage {
  slug: string;
  title: string;
  title_en?: string;
  subtitle: string;
  subtitle_en?: string;
  body_markdown: string;
  body_markdown_en?: string;
  hero_image_url: string;
  updated_at: string;
}

export interface CartItem {
  productId: number;
  slug: string;
  name: string;
  sku: string;
  image: string;
  unitPrice: number;
  regularPrice: number;
  variantLabel?: string;
  quantity: number;
  maxStock: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  product_sku: string;
  product_image: string;
  variant_label: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderTrackingEvent {
  id: number;
  order_id: number;
  status: OrderStatus;
  note: string;
  actor_name: string;
  created_at: string;
}

export type WhatsAppMessageStage =
  | 'order_placed'
  | 'order_confirmed'
  | 'payment_rejected'
  | 'processing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'voice_request'
  | 'address_confirmation';

export interface WhatsAppMessageLog {
  id: number;
  order_id: number;
  stage: WhatsAppMessageStage;
  order_status_at_send: OrderStatus;
  recipient_phone: string;
  recipient_name: string;
  included_tracking_link: boolean;
  tracking_code_at_send: string;
  message_hash: string;
  message_preview: string;
  actor_name: string;
  sent_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  customer_id: number | null;
  customer_name: string;
  phone: string;
  whatsapp: string;
  governorate: string;
  city: string;
  address: string;
  notes: string;
  subtotal: number;
  discount_amount: number;
  coupon_code: string | null;
  shipping_cost: number;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_method_label?: string;
  payment_plan?: PaymentPlan;
  amount_due_now?: number;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  transaction_ref: string | null;
  payment_proof_url: string | null;
  payment_proof_hash?: string | null;
  duplicate_proof_warning?: string | null;
  refunded_amount?: number;
  refund_status?: RefundStatus;
  refund_reason?: string;
  refunded_at?: string | null;
  internal_notes: string;
  shipping_carrier: string;
  tracking_code: string;
  tracking_note: string;
  voice_status?: VoiceStatus;
  voice_note?: string;
  cod_settled?: boolean;
  cod_settled_at?: string | null;
  order_source?: OrderSource;
  pdf_report_url?: string;
  invoice_ref?: string;
  is_test?: boolean;
  payment_verified_at?: string | null;
  fulfilled_at?: string | null;
  delivered_at?: string | null;
  inventory_returned?: boolean;
  stock_deducted: number;
  items?: OrderItem[];
  tracking_events?: OrderTrackingEvent[];
  whatsapp_logs?: WhatsAppMessageLog[];
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: number;
  full_name: string;
  phone: string;
  whatsapp: string;
  governorate: string;
  city: string;
  address: string;
  orders_count: number;
  returned_orders_count?: number;
  total_spent: number;
  segment?: CustomerSegment;
  customer_note?: string;
  is_test?: boolean;
  last_order_at: string | null;
  created_at: string;
  orders?: Order[];
}

export interface Coupon {
  id: number;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  max_uses: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  category_id: number | null;
  product_id: number | null;
  is_active: number;
  created_at: string;
}

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  custom_role_id?: string | null;
  permission_overrides?: PermissionOverrides;
  effective_permissions?: PermissionKey[];
  is_active: number;
  created_at: string;
  last_login_at: string | null;
}

export type NotificationCategory = 'orders' | 'inventory' | 'reviews' | 'other';

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string;
  is_read: number;
  created_at: string;
}

export interface AdminNotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
  totalCount: number;
  counts: {
    all: number;
    unread: number;
    orders: number;
    inventory: number;
    reviews: number;
    other: number;
  };
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export interface InventoryLog {
  id: number;
  product_id: number;
  product_name?: string;
  product_sku?: string;
  change_amount: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  reference_id: string;
  actor_id: number | null;
  actor_name?: string;
  created_at: string;
}

export interface FinanceSummary {
  totalOrdersPlaced?: number;
  activeOrdersCount: number;
  paidOrdersCount?: number;
  unpaidOrdersCount?: number;
  cancelledOrdersCount?: number;
  fullRefundedOrdersCount?: number;
  grossMerchandiseValue?: number;
  totalDiscounts?: number;
  shippingRevenue?: number;
  grossOrderValue?: number;
  grossSales: number;
  cashInHand: number;
  cashInflows?: number;
  cashOutflows?: number;
  expectedCashBalance?: number;
  otherIncomeConfirmedTotal?: number;
  otherIncomePendingTotal?: number;
  totalMoneyCollected?: number;
  totalMoneyOutPaid?: number;
  availableCash?: number;
  awaitingPaymentTotal?: number;
  awaitingVerificationTotal?: number;
  rejectedPaymentsTotal?: number;
  pendingPaymentsTotal?: number;
  pendingCodWithCouriers: number;
  settledCodTotal: number;
  totalPendingAll?: number;
  refundsRequestedTotal?: number;
  refundsApprovedPendingTotal?: number;
  partialRefundsExecuted?: number;
  fullRefundsExecuted?: number;
  totalRefunded?: number;
  outstandingBalance?: number;
  totalCogs: number;
  missingCostItemsCount?: number;
  missingCostProductNames?: string[];
  grossProfit?: number;
  grossMarginPct?: number;
  totalExpenses: number;
  paidExpensesTotal?: number;
  pendingExpensesTotal?: number;
  inventoryPurchasesTotal?: number;
  paidInventoryPurchasesTotal?: number;
  pendingInventoryPurchasesTotal?: number;
  netProfit: number;
  realizedNetProfit: number;
  netMarginPct?: number;
  expensesByCategory: Record<string, number>;
  expensesByMonth?: Array<{
    month: string;
    total: number;
    paid: number;
    pending: number;
    inventoryPurchases: number;
  }>;
  dailySales?: Array<{
    date: string;
    orders: number;
    sales: number;
    moneyIn: number;
    moneyOut: number;
  }>;
  weeklySales?: Array<{
    weekStart: string;
    orders: number;
    sales: number;
    moneyIn: number;
    moneyOut: number;
  }>;
  monthlySales?: Array<{
    month: string;
    orders: number;
    sales: number;
    moneyIn: number;
    moneyOut: number;
    expenses: number;
    cogs: number;
    netProfit: number;
  }>;
  paymentMethodsBreakdown?: Array<{
    method: string;
    ordersCount: number;
    totalSales: number;
    collected: number;
    pending: number;
  }>;
  bestSellingProducts?: Array<{
    productId: number;
    name: string;
    sku: string;
    unitsSold: number;
    sales: number;
    cost: number;
    profit: number;
    missingCost: boolean;
  }>;
  visibility?: {
    revenue: boolean;
    profit: boolean;
    cod: boolean;
    allExpenses: boolean;
    productCosts: boolean;
  };
  isSandbox?: boolean;
  costAssumptionNote?: string | null;
}

export interface PaginatedOrdersResponse {
  items: Order[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SandboxStatus {
  exists: boolean;
  generatedAt: string | null;
  sandboxOrders: number;
  sandboxCustomers: number;
  sandboxExpenses: number;
  sandboxProducts: number;
  productionOrders: number;
  productionCustomers: number;
  productionExpenses: number;
  costAssumptionNote: string | null;
}

export interface BusinessIntelligenceReport {
  environment: 'production' | 'sandbox';
  generatedAt: string;
  dateRange: { from: string | null; to: string | null };
  measurementNotes: {
    costDataSource: 'measured' | 'synthetic_assumption' | 'unavailable';
    costAssumptionNote: string | null;
    visitorTrackingAvailable: boolean;
    unavailableMetrics: string[];
  };
  salesPerformance: {
    totalOrders: number;
    activeOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    refundedOrders: number;
    averageOrderValue: number;
    grossMerchandiseValue: number;
    grossOrderValue: number;
    netRevenue: number;
    totalDiscounts: number;
    shippingRevenue: number;
    monthlyTrend: Array<{
      month: string;
      orders: number;
      completedOrders: number;
      cancelledOrders: number;
      netRevenue: number;
      collectedCash: number;
      momGrowthPct: number | null;
    }>;
    weeklyTrend: Array<{
      weekStart: string;
      orders: number;
      netRevenue: number;
    }>;
    dailyTrend: Array<{
      day: string;
      orders: number;
      netRevenue: number;
    }>;
  };
  productPerformance: Array<{
    productId: number;
    name: string;
    sku: string;
    categoryName: string;
    salePrice: number;
    unitCost: number;
    unitsSold: number;
    grossRevenue: number;
    estimatedCogs: number;
    grossProfit: number;
    grossMarginPct: number;
    currentStock: number;
    lowStockThreshold: number;
    inventoryTurnover: number;
    stockRisk: 'out_of_stock' | 'critical' | 'low' | 'healthy' | 'slow_mover';
  }>;
  customerAnalytics: {
    observationWindowLabel: string;
    totalCustomers: number;
    activeBuyers: number;
    newCustomers: number;
    returningCustomers: number;
    frequentBuyers: number;
    repeatPurchaseRatePct: number;
    averageCustomerSpend: number;
    averagePurchaseFrequency: number;
    clvObservationWindow: number;
    segmentation: {
      vip: number;
      returning: number;
      firstTime: number;
      withReturns: number;
      blacklist: number;
    };
    topGovernorates: Array<{
      governorate: string;
      orders: number;
      netRevenue: number;
    }>;
    cohortRetention: Array<{
      cohortMonth: string;
      acquiredCustomers: number;
      retainedCustomers: number;
      retentionRatePct: number;
    }>;
  };
  financialPerformance: FinanceSummary & {
    refundRatePct: number;
    discountImpactPct: number;
    collectionRatePct: number;
  };
  operationalPerformance: {
    avgPaymentVerificationHours: number | null;
    avgOrderProcessingHours: number | null;
    avgDeliveryHours: number | null;
    fulfillmentRatePct: number;
    cancellationRatePct: number;
    refundRatePct: number;
    paymentRejectionRatePct: number;
    delayedOrdersCount: number;
    deliveryIssueOrdersCount: number;
    statusDistribution: Array<{ status: string; count: number; pct: number }>;
  };
}

// ============================================================
// Enterprise Double-Entry Accounting, Treasury & Reconciliation
// ============================================================

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'cogs' | 'expense';
export type NormalBalance = 'debit' | 'credit';
export type JournalSourceModule =
  | 'orders'
  | 'cod'
  | 'refunds'
  | 'expenses'
  | 'treasury_transfer'
  | 'opening_balance'
  | 'equity'
  | 'manual'
  | 'reversal';

export interface AccountDefinition {
  code: string;
  name: string;
  name_ar: string;
  type: AccountType;
  parent_code: string | null;
  normal_balance: NormalBalance;
  is_summary: boolean;
  is_active: boolean;
  allow_manual_posting: boolean;
  is_treasury_account?: boolean;
  description: string;
  description_ar: string;
}

export interface JournalLine {
  id?: number;
  account_code: string;
  account_name?: string;
  account_name_ar?: string;
  debit: number;
  credit: number;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  entry_number: string;
  transaction_date: string;
  posting_date: string;
  reference_number: string;
  description: string;
  description_ar?: string;
  source_module: JournalSourceModule;
  source_id: string;
  source_key?: string;
  currency: 'EGP';
  status: 'posted' | 'reversed';
  is_automated: boolean;
  reversed_by_entry_id?: string | null;
  reverses_entry_id?: string | null;
  created_by: string;
  approved_by?: string | null;
  total_debit: number;
  total_credit: number;
  lines: JournalLine[];
  created_at: string;
}

export interface AccountBalanceRow {
  code: string;
  name: string;
  name_ar: string;
  type: AccountType;
  parent_code: string | null;
  normal_balance: NormalBalance;
  is_summary: boolean;
  is_treasury_account?: boolean;
  total_debit: number;
  total_credit: number;
  ending_balance: number;
  debit_balance: number;
  credit_balance: number;
  entries_count: number;
}

export interface BankReconciliationMatch {
  id: string;
  account_code: string;
  journal_entry_id: string;
  entry_number: string;
  statement_ref: string;
  statement_date: string;
  matched_amount: number;
  notes: string;
  matched_by: string;
  matched_at: string;
}

export interface BankStatementSnapshot {
  account_code: string;
  statement_date: string;
  statement_balance: number;
  notes: string;
  updated_by: string;
  updated_at: string;
}

export interface TreasuryAccountSummary {
  code: string;
  name: string;
  name_ar: string;
  category: 'liquid_cash' | 'clearing' | 'receivable';
  ledger_balance: number;
  reconciled_balance: number;
  unreconciled_delta: number;
  statement_balance: number | null;
  statement_date: string | null;
  statement_variance: number | null;
  inflows: number;
  outflows: number;
  transactions_count: number;
  unreconciled_count: number;
}

export interface ReconciliationLineItem {
  journal_entry_id: string;
  entry_number: string;
  transaction_date: string;
  account_code: string;
  reference_number: string;
  description: string;
  source_module: JournalSourceModule;
  source_id: string;
  payment_method?: string;
  amount: number;
  is_reconciled: boolean;
  match?: BankReconciliationMatch | null;
}

export interface AccountingOverviewResponse {
  generated_at: string;
  currency: 'EGP';
  date_range: { from: string | null; to: string | null };
  revenue_recognition_policy: {
    code: 'fulfillment_delivery';
    label: string;
    label_ar: string;
    inventory_method: string;
    inventory_method_ar: string;
  };
  chart_of_accounts: AccountDefinition[];
  trial_balance: {
    rows: AccountBalanceRow[];
    total_debits: number;
    total_credits: number;
    is_balanced: boolean;
    imbalance: number;
  };
  income_statement: {
    product_sales_revenue: number;
    shipping_revenue: number;
    other_revenue: number;
    sales_discounts: number;
    sales_returns: number;
    net_revenue: number;
    product_cogs: number;
    direct_materials_cost: number;
    total_cogs: number;
    gross_profit: number;
    gross_margin_pct: number;
    operating_expenses: Array<{ code: string; name: string; name_ar: string; amount: number }>;
    total_operating_expenses: number;
    net_income: number;
    net_margin_pct: number;
  };
  balance_sheet: {
    assets: Array<{ code: string; name: string; name_ar: string; amount: number }>;
    total_assets: number;
    liabilities: Array<{ code: string; name: string; name_ar: string; amount: number }>;
    total_liabilities: number;
    equity: Array<{ code: string; name: string; name_ar: string; amount: number }>;
    current_period_earnings: number;
    total_equity: number;
    total_liabilities_and_equity: number;
    is_balanced: boolean;
    variance: number;
  };
  treasury: {
    available_liquid_cash: number;
    payment_clearing_balance: number;
    courier_cod_receivables: number;
    customer_advances_liability: number;
    refund_liabilities: number;
    accounts_payable: number;
    accounts: TreasuryAccountSummary[];
    cash_flow: {
      operating_inflows: number;
      operating_outflows: number;
      net_operating_cash_flow: number;
      investing_cash_flow: number;
      financing_cash_flow: number;
      internal_transfers_volume: number;
      net_cash_change: number;
    };
  };
  journal_entries: JournalEntry[];
  journal_total_count: number;
  reconciliation: {
    items: ReconciliationLineItem[];
    matches: BankReconciliationMatch[];
    statements: Record<string, BankStatementSnapshot>;
  };
}



