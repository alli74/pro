export interface Env {
  DB?: D1Database;
  ASSETS?: Fetcher;
  SESSION_SECRET?: string;
  ADMIN_PASSCODE?: string;
  CANONICAL_ORIGIN?: string;
  GSC_VERIFICATION?: string;
  BING_VERIFICATION?: string;
}

export type AdminRole = 'super_admin' | 'admin' | 'order_manager' | 'product_manager';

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
export type PaymentMethod = 'instapay' | 'whatsapp';
export type PaymentPlan = 'deposit_50' | 'full_100';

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
  slug: string;
  sku: string;
  category_id: number | null;
  category_name?: string;
  category_slug?: string;
  short_description: string;
  full_description: string;
  regular_price: number;
  sale_price: number | null;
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
  materials: string;
  care_info: string;
  tags: string[];
  sales_count: number;
  views_count: number;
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
}

export interface HomepageSection {
  id: number;
  section_key: string;
  title: string;
  subtitle: string;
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
  payment_plan?: PaymentPlan;
  amount_due_now?: number;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  transaction_ref: string | null;
  payment_proof_url: string | null;
  internal_notes: string;
  shipping_carrier: string;
  tracking_code: string;
  tracking_note: string;
  pdf_report_url?: string;
  stock_deducted: number;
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
