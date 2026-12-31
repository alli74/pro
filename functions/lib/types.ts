export interface Env {
  DB?: D1Database;
  ASSETS?: Fetcher;
  SESSION_SECRET?: string;
  ADMIN_PASSCODE?: string;
  CANONICAL_ORIGIN?: string;
  GSC_VERIFICATION?: string;
  BING_VERIFICATION?: string;
}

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

export type PaymentStatus = 'pending' | 'pending_verification' | 'paid' | 'rejected' | 'refunded';
export type PaymentMethod =
  | 'instapay'
  | 'whatsapp'
  | 'cash'
  | 'cod'
  | 'vodafone_cash'
  | 'bank_transfer'
  | 'other';
export type PaymentPlan = 'deposit_50' | 'full_100';
export type VoiceStatus = 'not_needed' | 'awaiting_audio' | 'audio_received' | 'installed_tested';
export type OrderSource =
  | 'website'
  | 'storefront'
  | 'whatsapp'
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'phone'
  | 'manual'
  | 'walk_in';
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

export type RefundStatus = 'none' | 'requested' | 'approved' | 'executed';

export type WhatsAppMessageStage =
  | 'order_placed'
  | 'order_confirmed'
  | 'processing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'voice_request'
  | 'address_confirmation'
  | 'payment_rejected';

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

export interface Expense {
  id: number;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  payment_status?: 'paid' | 'pending' | 'unpaid';
  payment_method?: PaymentMethod | string;
  receipt_url?: string;
  related_order_id?: string;
  supporting_doc_ref?: string;
  transaction_ref?: string;
  notes: string;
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
  payment_method: PaymentMethod | string;
  status: FinanceIncomeStatus;
  related_order_id?: string;
  receipt_url?: string;
  notes: string;
  created_by_user_id?: number | null;
  created_by_name?: string;
  created_at: string;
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
  remaining_amount?: number;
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
  invoice_ref?: string;
  payment_verified_at?: string | null;
  fulfilled_at?: string | null;
  delivered_at?: string | null;
  internal_notes: string;
  shipping_carrier: string;
  tracking_code: string;
  tracking_note: string;
  pdf_report_url?: string;
  voice_status?: VoiceStatus;
  voice_note?: string;
  cod_settled?: boolean;
  cod_settled_at?: string | null;
  order_source?: OrderSource;
  whatsapp_logs?: WhatsAppMessageLog[];
  stock_deducted: number;
  inventory_returned?: boolean;
  items?: OrderItem[];
  tracking_events?: OrderTrackingEvent[];
  created_at: string;
  updated_at: string;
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
