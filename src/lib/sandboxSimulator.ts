import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLog,
  Category,
  Coupon,
  Customer,
  CustomerSegment,
  Expense,
  ExpenseCategory,
  InventoryLog,
  NotificationItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderTrackingEvent,
  PaymentMethod,
  PaymentPlan,
  PaymentStatus,
  Product,
  RefundStatus,
  StoreSettings,
  VoiceStatus,
  WhatsAppMessageLog,
} from '../types.ts';

export interface SandboxDatabaseShape {
  seedVersion?: number;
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
    review?: number;
  };
  users: unknown[];
  sessions: Record<string, unknown>;
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  homepageSections: unknown[];
  cmsPages: unknown[];
  coupons: Coupon[];
  customers: Customer[];
  orders: Array<Order & { idempotency_key?: string | null }>;
  expenses?: Array<Expense & { idempotency_key?: string | null }>;
  reviews?: unknown[];
  inventoryLogs: InventoryLog[];
  newsletter: Array<{ id: number; email: string; created_at: string }>;
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
}

// Deterministic Mulberry32 PRNG so the 1,000-order simulation is reproducible & auditable
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundMoney(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

// Synthetic test cost assumptions (clearly labeled; real catalog has undefined cost_price)
const SYNTHETIC_COST_BY_SKU: Record<string, number> = {
  '2BS-EG01': 540, // sale 1190 (~45.4% COGS)
  '2BS-EG02': 570, // sale 1250 (~45.6% COGS)
  '2BS-EG03': 520, // sale 1150 (~45.2% COGS)
  '2BS-EG04': 590, // sale 1290 (~45.7% COGS)
  '2BS-EG05': 545, // sale 1190 (~45.8% COGS)
  '2BS-EG06': 640, // sale 1390 (~46.0% COGS)
  '2BS-EG07': 740, // sale 1590 (~46.5% COGS)
  '2BS-KC01': 68,  // sale 165  (~41.2% COGS)
  '2BS-KC02': 68,  // sale 165  (~41.2% COGS)
  '2BS-KC03': 78,  // sale 185  (~42.2% COGS)
  '2BS-KC04': 74,  // sale 175  (~42.3% COGS)
  '2BS-KC05': 68,  // sale 165  (~41.2% COGS)
};

// Demand weights so we naturally test high-demand, medium-demand, and slow-moving products
const DEMAND_WEIGHT_BY_SKU: Record<string, number> = {
  '2BS-EG01': 18, // Hero best-seller (will sell out or reach critical stock)
  '2BS-EG04': 15, // High demand viral figurine
  '2BS-EG02': 12,
  '2BS-KC01': 16, // High demand affordable 3D keychain
  '2BS-KC02': 14,
  '2BS-EG05': 9,
  '2BS-EG03': 8,
  '2BS-EG06': 7,
  '2BS-KC03': 8,
  '2BS-KC04': 6,
  '2BS-EG07': 4,  // High-ticket slow mover
  '2BS-KC05': 3,  // Low-demand slow mover
};

// Minimal valid 1x1 PNG buffer (clearly synthetic test artifact)
const VALID_TEST_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function createTestPdfBuffer(label: string): Buffer {
  const safe = label.replace(/[()\\]/g, '');
  const content = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R >> endobj\n4 0 obj << /Length ${safe.length + 34} >> stream\nBT /F1 12 Tf 20 80 Td (TEST RECEIPT ${safe}) Tj ET\nendstream endobj\nxref\n0 5\n0000000000 65535 f \ntrailer << /Size 5 /Root 1 0 R >>\nstartxref\n280\n%%EOF\n`;
  return Buffer.from(content, 'utf8');
}

const FIRST_NAMES = [
  'أحمد', 'محمد', 'محمود', 'يوسف', 'عمر', 'كريم', 'طارق', 'خالد', 'مصطفى', 'زياد',
  'سارة', 'نور', 'مريم', 'ياسمين', 'دينا', 'هدى', 'رنا', 'ندى', 'فرح', 'سلمى',
  'هشام', 'شريف', 'رامي', 'أدهم', 'باسم', 'مروان', 'آية', 'مي', 'هبة', 'إنجي',
];

const LAST_NAMES = [
  'منصور', 'سالم', 'السيد', 'الشريف', 'حسن', 'عبدالله', 'إبراهيم', 'سليمان', 'رمضان', 'فتحي',
  'عادل', 'نبيل', 'سمير', 'فؤاد', 'جمال', 'مجدي', 'توفيق', 'زكي', 'شاكر', 'النجار',
];

const GOVERNORATE_WEIGHTS: Array<{ gov: string; city: string; weight: number }> = [
  { gov: 'Cairo', city: 'مدينة نصر', weight: 28 },
  { gov: 'Cairo', city: 'المعادي', weight: 14 },
  { gov: 'Giza', city: 'الشيخ زايد', weight: 16 },
  { gov: 'Giza', city: 'الدقي', weight: 10 },
  { gov: 'Alexandria', city: 'سموحة', weight: 12 },
  { gov: 'Dakahlia', city: 'المنصورة', weight: 4 },
  { gov: 'Gharbia', city: 'طنطا', weight: 3 },
  { gov: 'Sharqia', city: 'الزقازيق', weight: 3 },
  { gov: 'Qalyubia', city: 'بنها', weight: 2 },
  { gov: 'Port Said', city: 'بورسعيد', weight: 2 },
  { gov: 'Ismailia', city: 'الإسماعيلية', weight: 2 },
  { gov: 'Red Sea', city: 'الغردقة', weight: 2 },
  { gov: 'Assiut', city: 'أسيوط', weight: 1 },
  { gov: 'Aswan', city: 'أسوان', weight: 1 },
];

type ScenarioType =
  | 'delivered_settled'
  | 'delivered_partial_refund_executed'
  | 'delivered_partial_refund_approved'
  | 'delivered_partial_refund_requested'
  | 'delivered_cod_pending'
  | 'out_for_delivery_normal'
  | 'out_for_delivery_issue'
  | 'shipped_in_transit'
  | 'ready_for_shipping'
  | 'processing_paid'
  | 'paid_awaiting_processing'
  | 'pending_verification_normal'
  | 'pending_verification_duplicate_receipt'
  | 'pending_verification_short_paid'
  | 'pending_payment_unpaid'
  | 'payment_rejected'
  | 'new_abandoned'
  | 'cancelled_unpaid'
  | 'cancelled_failed_payment'
  | 'refunded_full';

// Exact 1,000-order diversified distribution
const SCENARIO_PLAN: Array<{ type: ScenarioType; count: number }> = [
  { type: 'delivered_settled', count: 467 },
  { type: 'delivered_partial_refund_executed', count: 35 },
  { type: 'delivered_partial_refund_approved', count: 10 },
  { type: 'delivered_partial_refund_requested', count: 8 },
  { type: 'delivered_cod_pending', count: 45 },
  { type: 'out_for_delivery_normal', count: 30 },
  { type: 'out_for_delivery_issue', count: 18 },
  { type: 'shipped_in_transit', count: 52 },
  { type: 'ready_for_shipping', count: 30 },
  { type: 'processing_paid', count: 40 },
  { type: 'paid_awaiting_processing', count: 25 },
  { type: 'pending_verification_normal', count: 32 },
  { type: 'pending_verification_duplicate_receipt', count: 6 },
  { type: 'pending_verification_short_paid', count: 4 },
  { type: 'pending_payment_unpaid', count: 36 },
  { type: 'payment_rejected', count: 24 },
  { type: 'new_abandoned', count: 18 },
  { type: 'cancelled_unpaid', count: 52 },
  { type: 'cancelled_failed_payment', count: 20 },
  { type: 'refunded_full', count: 48 },
];

export function cleanupSandboxProofFiles(proofsDir: string): number {
  let removed = 0;
  if (!fs.existsSync(proofsDir)) return 0;
  for (const name of fs.readdirSync(proofsDir)) {
    if (name.startsWith('TEST-RECEIPT-')) {
      try {
        fs.unlinkSync(path.join(proofsDir, name));
        removed++;
      } catch {
        // ignore
      }
    }
  }
  return removed;
}

export function generateSandboxSimulationDb(
  productionDb: SandboxDatabaseShape,
  proofsDir: string,
  referenceNowIso = '2026-12-12T10:00:00.000Z',
  targetOrders = 1000
): SandboxDatabaseShape {
  const orderCount = Math.max(10, Math.round(targetOrders));
  const scaleRatio = orderCount / 1000;
  const rng = createRng(20261211 + orderCount);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const randInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

  // Clean old TEST receipt files before creating fresh isolated test proofs
  fs.mkdirSync(proofsDir, { recursive: true });
  cleanupSandboxProofFiles(proofsDir);

  // Create 8 reusable clearly-labeled synthetic receipt files (6 PNG + 2 PDF) on disk
  const testProofFiles: Array<{ url: string; hash: string }> = [];
  const basePng = Buffer.from(VALID_TEST_PNG_BASE64, 'base64');
  for (let i = 1; i <= 6; i++) {
    // Append a harmless PNG comment chunk suffix so each file has a unique SHA-256 hash while keeping valid PNG magic bytes
    const fileBuf = Buffer.concat([basePng, Buffer.from(`TEST-RECEIPT-PNG-${i}`, 'utf8')]);
    const filename = `TEST-RECEIPT-0${i}.png`;
    fs.writeFileSync(path.join(proofsDir, filename), fileBuf);
    testProofFiles.push({
      url: `/uploads/proofs/${filename}`,
      hash: crypto.createHash('sha256').update(fileBuf).digest('hex'),
    });
  }
  for (let i = 1; i <= 2; i++) {
    const fileBuf = createTestPdfBuffer(`0${i}`);
    const filename = `TEST-RECEIPT-PDF-0${i}.pdf`;
    fs.writeFileSync(path.join(proofsDir, filename), fileBuf);
    testProofFiles.push({
      url: `/uploads/proofs/${filename}`,
      hash: crypto.createHash('sha256').update(fileBuf).digest('hex'),
    });
  }

  const nowMs = Date.parse(referenceNowIso);
  const windowDays = 180; // 6 months
  const windowStartMs = nowMs - windowDays * 86400_000;
  const windowStartIso = new Date(windowStartMs).toISOString();

  // Deep-clone catalog, categories, settings, and coupons from production (NEVER mutating production!)
  const clonedSettings = JSON.parse(JSON.stringify(productionDb.settings)) as StoreSettings;
  const clonedCategories = JSON.parse(JSON.stringify(productionDb.categories)) as Category[];
  const clonedProducts = (JSON.parse(JSON.stringify(productionDb.products)) as Product[]).map((p) => {
    const syntheticCost =
      SYNTHETIC_COST_BY_SKU[p.sku] ??
      Math.round(Number(p.sale_price || p.regular_price || 200) * 0.45);
    return {
      ...p,
      cost_price: syntheticCost,
      sales_count: 0,
      stock_quantity: 0, // computed cleanly below after exact demand allocation
      variants: (p.variants || []).map((v) => ({ ...v, stock_quantity: 200 })),
    };
  });

  const clonedCoupons = (JSON.parse(JSON.stringify(productionDb.coupons)) as Coupon[]).map((c) => ({
    ...c,
    used_count: 0,
  }));
  // Add a clearly labeled synthetic seasonal promo coupon in sandbox
  const maxCouponId = clonedCoupons.reduce((m, c) => Math.max(m, c.id), 0);
  const testPromoCoupon: Coupon = {
    id: maxCouponId + 1,
    code: 'TEST15',
    discount_type: 'percentage',
    discount_value: 15,
    min_order_amount: 1000,
    max_uses: 500,
    used_count: 0,
    starts_at: windowStartIso,
    expires_at: new Date(nowMs + 30 * 86400_000).toISOString(),
    category_id: null,
    product_id: null,
    is_active: 1,
    created_at: windowStartIso,
  };
  clonedCoupons.push(testPromoCoupon);

  // Build weighted governorate pool
  const govPool: Array<{ gov: string; city: string }> = [];
  for (const g of GOVERNORATE_WEIGHTS) {
    for (let i = 0; i < g.weight; i++) govPool.push({ gov: g.gov, city: g.city });
  }
  const govRates = clonedSettings.shipping.governorateRates || {};

  // Build weighted product pool
  const productPool: Product[] = [];
  for (const p of clonedProducts) {
    const w = DEMAND_WEIGHT_BY_SKU[p.sku] ?? 6;
    for (let i = 0; i < w; i++) productPool.push(p);
  }

  // Generate 440 synthetic customers with realistic personas
  // - 55% first-time buyers (1 order)
  // - 30% returning buyers (2-3 orders)
  // - 15% frequent/VIP buyers (4-8 orders)
  const customers: Customer[] = [];
  const totalCustomers = Math.max(10, Math.min(orderCount, Math.round(440 * scaleRatio)));
  const frequentCutoff = Math.max(2, Math.round(totalCustomers * 0.15));
  const returningCutoff = Math.max(frequentCutoff + 1, Math.round(totalCustomers * 0.45));
  const vipCutoff = Math.max(1, Math.round(totalCustomers * 0.1));
  for (let i = 1; i <= totalCustomers; i++) {
    const loc = pick(govPool);
    const fn = pick(FIRST_NAMES);
    const ln = pick(LAST_NAMES);
    const phone = `01099${String(100000 + i).slice(-6)}`; // Reserved synthetic TEST range
    const isFrequent = i <= frequentCutoff;
    const isReturning = i > frequentCutoff && i <= returningCutoff;
    const segment: CustomerSegment =
      isFrequent && i <= vipCutoff
        ? 'vip'
        : i >= totalCustomers - 1 && totalCustomers >= 20
        ? 'blacklist'
        : 'normal';
    const createdAt = new Date(windowStartMs + Math.floor(rng() * 140 * 86400_000)).toISOString();
    customers.push({
      id: i,
      full_name: `${fn} ${ln} [TEST]`,
      phone,
      whatsapp: phone,
      governorate: loc.gov,
      city: loc.city,
      address: `TEST Address — Street ${randInt(1, 90)}, Bldg ${randInt(1, 45)}, ${loc.city}`,
      orders_count: 0,
      returned_orders_count: 0,
      total_spent: 0,
      segment,
      customer_note: isFrequent
        ? 'TEST Frequent buyer profile'
        : isReturning
        ? 'TEST Returning buyer profile'
        : 'TEST First-time buyer profile',
      is_test: true,
      last_order_at: null,
      created_at: createdAt,
    });
  }

  // Map orderCount orders to customers so every persona bucket is genuinely populated
  const customerOrderAssignments: number[] = [];
  for (let c = 1; c <= totalCustomers; c++) customerOrderAssignments.push(c);
  const extraOrders = Math.max(0, orderCount - totalCustomers);
  const returningExtra = Math.round(extraOrders * 0.36);
  const frequentExtra = extraOrders - returningExtra;
  const returningSpan = Math.max(1, returningCutoff - frequentCutoff);
  for (let i = 0; i < returningExtra; i++) {
    customerOrderAssignments.push(frequentCutoff + 1 + Math.floor(rng() * returningSpan));
  }
  for (let i = 0; i < frequentExtra; i++) {
    customerOrderAssignments.push(1 + Math.floor(rng() * frequentCutoff));
  }
  // Shuffle assignments deterministically
  for (let i = customerOrderAssignments.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [customerOrderAssignments[i], customerOrderAssignments[j]] = [
      customerOrderAssignments[j],
      customerOrderAssignments[i],
    ];
  }

  // Expand exact orderCount scenarios proportionally and shuffle deterministically
  const scenarios: ScenarioType[] = [];
  for (const s of SCENARIO_PLAN) {
    const scaled = Math.max(1, Math.round(s.count * scaleRatio));
    for (let i = 0; i < scaled; i++) scenarios.push(s.type);
  }
  while (scenarios.length < orderCount) scenarios.push('delivered_settled');
  if (scenarios.length > orderCount) scenarios.length = orderCount;
  for (let i = scenarios.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [scenarios[i], scenarios[j]] = [scenarios[j], scenarios[i]];
  }

  // Generate realistic 6-month order timestamps (growth trend + weekend/Nov campaign bursts)
  const orderTimestamps: number[] = [];
  for (let i = 0; i < orderCount; i++) {
    const u = rng();
    let dayOffset: number;
    if (u < 0.11) dayOffset = randInt(0, 29);
    else if (u < 0.24) dayOffset = randInt(30, 59);
    else if (u < 0.39) dayOffset = randInt(60, 89);
    else if (u < 0.56) dayOffset = randInt(90, 119);
    else if (u < 0.78) dayOffset = randInt(120, 149);
    else dayOffset = randInt(150, 178);
    const hour = randInt(9, 23);
    const min = randInt(0, 59);
    const sec = randInt(0, 59);
    orderTimestamps.push(windowStartMs + dayOffset * 86400_000 + hour * 3600_000 + min * 60_000 + sec * 1000);
  }
  orderTimestamps.sort((a, b) => a - b);

  // Ensure recent operational statuses (new/pending/processing/shipped/out_for_delivery) skew toward recent days,
  // while historical delivered/cancelled/refunded orders spread across the full 6 months.
  const recentScenarios = new Set<ScenarioType>([
    'new_abandoned',
    'pending_payment_unpaid',
    'pending_verification_normal',
    'pending_verification_duplicate_receipt',
    'pending_verification_short_paid',
    'payment_rejected',
    'paid_awaiting_processing',
    'processing_paid',
    'ready_for_shipping',
    'shipped_in_transit',
    'out_for_delivery_normal',
    'out_for_delivery_issue',
  ]);
  const olderScenarios = scenarios.filter((s) => !recentScenarios.has(s));
  const newerScenarios = scenarios.filter((s) => recentScenarios.has(s));
  const orderedScenarios: ScenarioType[] = [];
  const historicalCutoff = Math.floor(orderCount * 0.6);
  const delayedSlots = new Set<number>();
  const delayedCount = Math.max(2, Math.round(12 * scaleRatio));
  for (let i = 0; i < delayedCount; i++) delayedSlots.add(historicalCutoff + 5 + i * 3);
  let oldIdx = 0;
  let newIdx = 0;
  for (let i = 0; i < orderCount; i++) {
    if (i < historicalCutoff && oldIdx < olderScenarios.length) {
      orderedScenarios.push(olderScenarios[oldIdx++]);
    } else if (delayedSlots.has(i) && newIdx < newerScenarios.length) {
      orderedScenarios.push(newerScenarios[newIdx++]);
    } else if (oldIdx < olderScenarios.length && newIdx < newerScenarios.length) {
      orderedScenarios.push(rng() < 0.35 ? olderScenarios[oldIdx++] : newerScenarios[newIdx++]);
    } else if (newIdx < newerScenarios.length) {
      orderedScenarios.push(newerScenarios[newIdx++]);
    } else {
      orderedScenarios.push(olderScenarios[oldIdx++]);
    }
  }

  const orders: Array<Order & { idempotency_key?: string | null }> = [];
  const inventoryLogs: InventoryLog[] = [];
  const activityLogs: ActivityLog[] = [];
  const notifications: NotificationItem[] = [];

  let nextOrderItemId = 1;
  let nextTrackingEventId = 1;
  let nextInventoryLogId = 1;
  let nextWhatsappLogId = 1;

  // Track exact gross deducted quantities per product so initial stock is engineered accurately
  const netDeductedByProduct = new Map<number, number>();
  const peakDeductedByProduct = new Map<number, number>();
  const runningDeductedByProduct = new Map<number, number>();

  const paymentMethodsPool: PaymentMethod[] = [
    'instapay',
    'instapay',
    'instapay',
    'vodafone_cash',
    'vodafone_cash',
    'cod',
    'cod',
    'bank_transfer',
    'card',
    'whatsapp',
    'cash',
  ];
  const orderSourcesPool: OrderSource[] = ['website', 'website', 'website', 'instagram', 'whatsapp', 'tiktok', 'phone'];

  let sharedDuplicateReceiptSourceOrder = '';
  let sharedDuplicateProof = testProofFiles[0];

  for (let idx = 0; idx < orderCount; idx++) {
    const orderId = idx + 1;
    const orderNum = `TEST-2BS-${String(orderId).padStart(4, '0')}`;
    const invoiceRef = `TEST-INV-${String(orderId).padStart(4, '0')}`;
    const scenario = orderedScenarios[idx];
    const customerId = customerOrderAssignments[idx];
    const customer = customers[customerId - 1];
    const createdMs = orderTimestamps[idx];
    const createdIso = new Date(createdMs).toISOString();

    // Pick 1–3 distinct products
    const rItems = rng();
    const itemCount = rItems < 0.62 ? 1 : rItems < 0.90 ? 2 : 3;
    const pickedProductIds = new Set<number>();
    const items: OrderItem[] = [];
    let subtotal = 0;

    for (let k = 0; k < itemCount; k++) {
      let prod = pick(productPool);
      let tries = 0;
      while (pickedProductIds.has(prod.id) && tries < 15) {
        prod = pick(productPool);
        tries++;
      }
      if (pickedProductIds.has(prod.id)) continue;
      pickedProductIds.add(prod.id);

      const variant = prod.variants && prod.variants.length > 0 ? pick(prod.variants) : undefined;
      const basePrice = Number(prod.sale_price ?? prod.regular_price);
      const unitPrice = roundMoney(basePrice + Number(variant?.price_delta || 0));
      const qty = prod.sku.startsWith('2BS-KC') ? randInt(1, 3) : rng() < 0.84 ? 1 : 2;
      const lineTotal = roundMoney(unitPrice * qty);
      subtotal = roundMoney(subtotal + lineTotal);

      items.push({
        id: nextOrderItemId++,
        order_id: orderId,
        product_id: prod.id,
        product_name: prod.name,
        product_sku: variant?.sku_suffix ? `${prod.sku}-${variant.sku_suffix}` : prod.sku,
        product_image: prod.main_image,
        variant_label: variant?.option_value || '',
        unit_price: unitPrice,
        quantity: qty,
        line_total: lineTotal,
      });
    }

    // Promo code logic (higher usage during Month 5 promo surge)
    const dayFromStart = Math.floor((createdMs - windowStartMs) / 86400_000);
    const inPromoSurge = dayFromStart >= 120 && dayFromStart <= 149;
    let couponCode: string | null = null;
    let discountAmount = 0;
    const wantsCoupon = rng() < (inPromoSurge ? 0.42 : 0.16);
    if (wantsCoupon) {
      if (subtotal >= 1000 && rng() < 0.45 && testPromoCoupon.used_count < (testPromoCoupon.max_uses || 500)) {
        couponCode = testPromoCoupon.code;
        discountAmount = roundMoney(subtotal * 0.15);
        testPromoCoupon.used_count += 1;
      } else if (subtotal >= 300 && clonedCoupons[0]) {
        couponCode = clonedCoupons[0].code;
        discountAmount = roundMoney(subtotal * 0.10);
        clonedCoupons[0].used_count += 1;
      }
    }

    const baseShipping = Number(govRates[customer.governorate] ?? clonedSettings.shipping.defaultCost ?? 97);
    const freeThreshold = Number(clonedSettings.shipping.freeShippingThreshold || 0);
    const shippingCost = freeThreshold > 0 && subtotal - discountAmount >= freeThreshold ? 0 : baseShipping;
    const totalAmount = roundMoney(Math.max(0, subtotal - discountAmount + shippingCost));

    // Payment method & plan
    let paymentMethod: PaymentMethod = pick(paymentMethodsPool);
    let paymentPlan: PaymentPlan = rng() < 0.56 ? 'deposit_50' : 'full_100';

    if (scenario === 'delivered_cod_pending') {
      paymentPlan = 'deposit_50';
      if (paymentMethod === 'cash' || paymentMethod === 'card') paymentMethod = 'instapay';
    }
    if (scenario === 'pending_verification_duplicate_receipt' || scenario === 'pending_verification_short_paid') {
      paymentMethod = 'instapay';
    }
    if (paymentMethod === 'cod') {
      paymentPlan = 'deposit_50'; // In 2b SAYS, COD still has 50% booking deposit or 0 advance; let's vary some pure-COD orders with amount_due_now = 0!
    }

    const isPureCod = paymentMethod === 'cod' && scenario !== 'delivered_cod_pending' && rng() < 0.35;
    let amountDueNow = isPureCod
      ? 0
      : paymentPlan === 'full_100'
      ? totalAmount
      : roundMoney(Math.round(totalAmount * 0.5));
    if (scenario === 'pending_verification_short_paid') {
      amountDueNow = roundMoney(Math.max(50, Math.round(totalAmount * 0.5)));
    }
    const remainingCod = roundMoney(Math.max(0, totalAmount - amountDueNow));

    // Map scenario -> internally consistent statuses, timestamps, proof, COD settlement, refunds
    let orderStatus: OrderStatus = 'delivered';
    let paymentStatus: PaymentStatus = 'paid';
    let codSettled = false;
    let codSettledAt: string | null = null;
    let refundStatus: RefundStatus = 'none';
    let refundedAmount = 0;
    let refundReason = '';
    let refundedAt: string | null = null;
    let stockDeducted = 1;
    let paymentVerifiedAt: string | null = null;
    let fulfilledAt: string | null = null;
    let deliveredAt: string | null = null;
    let shippingCarrier = 'Bosta';
    let trackingCode = '';
    let trackingNote = '';
    let internalNotes = `TEST Scenario: ${scenario}`;
    let duplicateProofWarning: string | null = null;

    const verifyDelayMs = randInt(1, 14) * 3600_000;
    const processDelayMs = randInt(6, 32) * 3600_000;
    const shipDelayMs = randInt(12, 48) * 3600_000;
    const deliveryDelayMs = randInt(24, 96) * 3600_000;

    const trackingEvents: OrderTrackingEvent[] = [
      {
        id: nextTrackingEventId++,
        order_id: orderId,
        status: 'new',
        note: 'TEST order placed via simulation.',
        actor_name: 'Simulation Engine [TEST]',
        created_at: createdIso,
      },
    ];
    const whatsappLogs: WhatsAppMessageLog[] = [
      {
        id: nextWhatsappLogId++,
        order_id: orderId,
        stage: 'order_placed',
        order_status_at_send: 'new',
        recipient_phone: customer.phone,
        recipient_name: customer.full_name,
        included_tracking_link: false,
        tracking_code_at_send: '',
        message_hash: crypto.createHash('sha256').update(`${orderNum}:placed`).digest('hex').slice(0, 16),
        message_preview: `[TEST SIMULATED] Order ${orderNum} received`,
        actor_name: 'Simulated Dispatch [TEST]',
        sent_at: new Date(createdMs + 120_000).toISOString(),
      },
    ];

    const pushEvent = (st: OrderStatus, note: string, atMs: number) => {
      trackingEvents.push({
        id: nextTrackingEventId++,
        order_id: orderId,
        status: st,
        note,
        actor_name: 'Simulation Engine [TEST]',
        created_at: new Date(Math.min(nowMs, atMs)).toISOString(),
      });
    };

    const verifiedMs = Math.min(nowMs - 3600_000, createdMs + verifyDelayMs);
    const processedMs = Math.min(nowMs - 1800_000, verifiedMs + processDelayMs);
    const shippedMs = Math.min(nowMs - 900_000, processedMs + shipDelayMs);
    const deliveredMs = Math.min(nowMs - 300_000, shippedMs + deliveryDelayMs);

    const hasTransferProof = ['instapay', 'vodafone_cash', 'bank_transfer'].includes(paymentMethod);
    let proofFile = hasTransferProof ? pick(testProofFiles) : null;
    let txRef: string | null =
      paymentMethod === 'cod' && isPureCod ? null : `TEST-TXN-${String(orderId).padStart(5, '0')}`;

    switch (scenario) {
      case 'delivered_settled':
      case 'delivered_partial_refund_executed':
      case 'delivered_partial_refund_approved':
      case 'delivered_partial_refund_requested': {
        orderStatus = 'delivered';
        paymentStatus = 'paid';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        fulfilledAt = new Date(shippedMs).toISOString();
        deliveredAt = new Date(deliveredMs).toISOString();
        trackingCode = `TEST-BST-${100000 + orderId}`;
        codSettled = remainingCod > 0;
        codSettledAt = remainingCod > 0 ? new Date(Math.min(nowMs, deliveredMs + 48 * 3600_000)).toISOString() : null;
        pushEvent('paid', 'TEST payment verified.', verifiedMs);
        pushEvent('processing', 'TEST order in production & QC.', processedMs);
        pushEvent('shipped', `TEST dispatched via Bosta (${trackingCode}).`, shippedMs);
        pushEvent('delivered', 'TEST delivered successfully.', deliveredMs);

        if (scenario === 'delivered_partial_refund_executed') {
          refundStatus = 'executed';
          refundedAmount = roundMoney(Math.min(totalAmount, Math.max(50, Math.round(totalAmount * 0.18))));
          refundReason = 'TEST partial goodwill refund (minor packaging scuff)';
          refundedAt = new Date(Math.min(nowMs, deliveredMs + 72 * 3600_000)).toISOString();
          pushEvent('delivered', `TEST partial refund executed: ${refundedAmount} EGP`, deliveredMs + 72 * 3600_000);
        } else if (scenario === 'delivered_partial_refund_approved') {
          refundStatus = 'approved';
          refundedAmount = roundMoney(Math.min(totalAmount, Math.max(50, Math.round(totalAmount * 0.15))));
          refundReason = 'TEST approved partial refund awaiting transfer';
        } else if (scenario === 'delivered_partial_refund_requested') {
          refundStatus = 'requested';
          refundedAmount = roundMoney(Math.min(totalAmount, Math.max(50, Math.round(totalAmount * 0.12))));
          refundReason = 'TEST customer requested partial adjustment';
        }
        if (!sharedDuplicateReceiptSourceOrder && proofFile) {
          sharedDuplicateReceiptSourceOrder = orderNum;
          sharedDuplicateProof = proofFile;
        }
        break;
      }
      case 'delivered_cod_pending': {
        orderStatus = 'delivered';
        paymentStatus = 'paid';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        fulfilledAt = new Date(shippedMs).toISOString();
        deliveredAt = new Date(deliveredMs).toISOString();
        trackingCode = `TEST-BST-${100000 + orderId}`;
        codSettled = false;
        pushEvent('paid', 'TEST deposit verified.', verifiedMs);
        pushEvent('shipped', `TEST dispatched via Bosta (${trackingCode}).`, shippedMs);
        pushEvent('delivered', 'TEST delivered; COD awaiting courier settlement.', deliveredMs);
        break;
      }
      case 'out_for_delivery_normal':
      case 'out_for_delivery_issue': {
        orderStatus = 'out_for_delivery';
        paymentStatus = 'paid';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        fulfilledAt = new Date(shippedMs).toISOString();
        trackingCode = `TEST-BST-${100000 + orderId}`;
        trackingNote =
          scenario === 'out_for_delivery_issue'
            ? 'TEST Delivery Issue: Customer phone unreachable — rescheduled attempt #2'
            : 'TEST Out for delivery with Bosta courier';
        pushEvent('paid', 'TEST payment verified.', verifiedMs);
        pushEvent('shipped', `TEST dispatched via Bosta (${trackingCode}).`, shippedMs);
        pushEvent('out_for_delivery', trackingNote, Math.min(nowMs, shippedMs + 24 * 3600_000));
        break;
      }
      case 'shipped_in_transit': {
        orderStatus = 'shipped';
        paymentStatus = 'paid';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        fulfilledAt = new Date(shippedMs).toISOString();
        trackingCode = `TEST-BST-${100000 + orderId}`;
        trackingNote = 'TEST In transit at Bosta sorting hub';
        pushEvent('paid', 'TEST payment verified.', verifiedMs);
        pushEvent('shipped', `TEST handed over to Bosta (${trackingCode}).`, shippedMs);
        break;
      }
      case 'ready_for_shipping': {
        orderStatus = 'ready_for_shipping';
        paymentStatus = 'paid';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        trackingCode = `TEST-BST-${100000 + orderId}`;
        pushEvent('paid', 'TEST payment verified.', verifiedMs);
        pushEvent('ready_for_shipping', 'TEST packed and awaiting courier pickup.', processedMs);
        break;
      }
      case 'processing_paid': {
        orderStatus = 'processing';
        paymentStatus = 'paid';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        pushEvent('paid', 'TEST payment verified.', verifiedMs);
        pushEvent('processing', 'TEST figurine audio installation & QC in progress.', processedMs);
        break;
      }
      case 'paid_awaiting_processing': {
        orderStatus = 'paid';
        paymentStatus = 'paid';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        pushEvent('paid', 'TEST payment verified; queued for processing.', verifiedMs);
        break;
      }
      case 'pending_verification_normal':
      case 'pending_verification_duplicate_receipt':
      case 'pending_verification_short_paid': {
        orderStatus = 'payment_pending_verification';
        paymentStatus = 'pending_verification';
        proofFile = proofFile || testProofFiles[0];
        if (scenario === 'pending_verification_duplicate_receipt') {
          proofFile = sharedDuplicateProof;
          duplicateProofWarning = `TEST Duplicate receipt image detected (matches ${sharedDuplicateReceiptSourceOrder || 'TEST-2BS-0001'}).`;
          internalNotes = `TEST Anti-fraud alert: ${duplicateProofWarning}`;
        } else if (scenario === 'pending_verification_short_paid') {
          internalNotes = `TEST Incomplete/short transfer detected: customer sent partial amount below required ${amountDueNow} EGP.`;
        }
        pushEvent('payment_pending_verification', 'TEST receipt uploaded, awaiting admin verification.', createdMs + 600_000);
        break;
      }
      case 'pending_payment_unpaid': {
        orderStatus = 'pending_payment';
        paymentStatus = 'pending';
        proofFile = null;
        txRef = null;
        pushEvent('pending_payment', 'TEST awaiting customer transfer.', createdMs + 300_000);
        break;
      }
      case 'payment_rejected': {
        orderStatus = 'pending_payment';
        paymentStatus = 'rejected';
        proofFile = proofFile || testProofFiles[1];
        internalNotes = 'TEST Payment proof rejected: illegible screenshot / amount mismatch.';
        pushEvent('pending_payment', 'TEST payment receipt rejected by admin.', verifiedMs);
        break;
      }
      case 'new_abandoned': {
        orderStatus = 'new';
        paymentStatus = 'pending';
        proofFile = null;
        txRef = null;
        internalNotes = 'TEST Abandoned / awaiting initial customer confirmation.';
        break;
      }
      case 'cancelled_unpaid':
      case 'cancelled_failed_payment': {
        orderStatus = 'cancelled';
        paymentStatus = scenario === 'cancelled_failed_payment' ? 'rejected' : 'pending';
        stockDeducted = 0; // Stock restored on cancel
        proofFile = scenario === 'cancelled_failed_payment' ? testProofFiles[2] : null;
        txRef = null;
        internalNotes =
          scenario === 'cancelled_failed_payment'
            ? 'TEST Cancelled after failed/invalid payment verification.'
            : 'TEST Cancelled by customer prior to fulfillment; stock restored.';
        pushEvent('cancelled', internalNotes, Math.min(nowMs, createdMs + 18 * 3600_000));
        break;
      }
      case 'refunded_full': {
        orderStatus = 'refunded';
        paymentStatus = 'refunded';
        refundStatus = 'executed';
        const originallyPaid = isPureCod ? totalAmount : remainingCod > 0 && rng() < 0.7 ? totalAmount : amountDueNow;
        refundedAmount = roundMoney(originallyPaid);
        refundReason = 'TEST Customer return — full refund executed & stock restored';
        paymentVerifiedAt = new Date(verifiedMs).toISOString();
        fulfilledAt = new Date(shippedMs).toISOString();
        deliveredAt = new Date(deliveredMs).toISOString();
        refundedAt = new Date(Math.min(nowMs, deliveredMs + 96 * 3600_000)).toISOString();
        trackingCode = `TEST-BST-${100000 + orderId}`;
        stockDeducted = 0; // Stock restored on full return/refund
        codSettled = false;
        pushEvent('paid', 'TEST payment verified.', verifiedMs);
        pushEvent('delivered', 'TEST delivered.', deliveredMs);
        pushEvent('refunded', refundReason, deliveredMs + 96 * 3600_000);
        break;
      }
    }

    const updatedAt = trackingEvents[trackingEvents.length - 1]?.created_at || createdIso;
    const voiceStatus: VoiceStatus = items.some((it) => it.product_sku.startsWith('2BS-EG'))
      ? ['delivered', 'shipped', 'out_for_delivery', 'ready_for_shipping'].includes(orderStatus)
        ? 'installed_tested'
        : orderStatus === 'processing'
        ? 'audio_received'
        : 'awaiting_audio'
      : 'not_needed';

    const orderRecord: Order & { idempotency_key?: string | null } = {
      id: orderId,
      order_number: orderNum,
      invoice_ref: invoiceRef,
      is_test: true,
      customer_id: customer.id,
      customer_name: customer.full_name,
      phone: customer.phone,
      whatsapp: customer.whatsapp,
      governorate: customer.governorate,
      city: customer.city,
      address: customer.address,
      notes: `TEST synthetic order #${orderId}`,
      subtotal,
      discount_amount: discountAmount,
      coupon_code: couponCode,
      shipping_cost: shippingCost,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      payment_plan: paymentPlan,
      amount_due_now: amountDueNow,
      payment_status: paymentStatus,
      order_status: orderStatus,
      transaction_ref: txRef,
      payment_proof_url: proofFile ? proofFile.url : null,
      payment_proof_hash: proofFile ? proofFile.hash : null,
      duplicate_proof_warning: duplicateProofWarning,
      refunded_amount: refundedAmount,
      refund_status: refundStatus,
      refund_reason: refundReason,
      refunded_at: refundedAt,
      payment_verified_at: paymentVerifiedAt,
      fulfilled_at: fulfilledAt,
      delivered_at: deliveredAt,
      internal_notes: internalNotes,
      shipping_carrier: shippingCarrier,
      tracking_code: trackingCode,
      tracking_note: trackingNote,
      voice_status: voiceStatus,
      voice_note: '',
      cod_settled: codSettled,
      cod_settled_at: codSettledAt,
      order_source: pick(orderSourcesPool),
      stock_deducted: stockDeducted,
      items,
      tracking_events: trackingEvents,
      whatsapp_logs: whatsappLogs,
      idempotency_key: `TEST-IDEM-${orderNum}`,
      created_at: createdIso,
      updated_at: updatedAt,
    };

    orders.push(orderRecord);

    // Track exact product stock demand & sales_count
    for (const it of items) {
      if (!it.product_id) continue;
      const runBefore = runningDeductedByProduct.get(it.product_id) || 0;
      const runAfterOrder = runBefore + it.quantity;
      peakDeductedByProduct.set(
        it.product_id,
        Math.max(peakDeductedByProduct.get(it.product_id) || 0, runAfterOrder)
      );
      if (stockDeducted === 1) {
        runningDeductedByProduct.set(it.product_id, runAfterOrder);
        netDeductedByProduct.set(it.product_id, (netDeductedByProduct.get(it.product_id) || 0) + it.quantity);
      } else {
        // Deducted at checkout then restored on cancel/refund -> net 0, peak still recorded
        runningDeductedByProduct.set(it.product_id, runBefore);
      }
    }
  }

  // Engineer exact ending inventory states across the 12 real products:
  // - 2BS-EG01 (top hero figurine): sold out (ending stock = 0)
  // - 2BS-EG04 & 2BS-KC01: critical low stock (ending stock = 2 and 4, below low_stock_threshold)
  // - 2BS-EG02: low stock right at threshold (ending stock = 5)
  // - All others: healthy stock (15–48 units)
  const targetEndingStockBySku: Record<string, number> = {
    '2BS-EG01': 0,  // Sold out!
    '2BS-EG04': 2,  // Critical low stock
    '2BS-KC01': 4,  // Low stock (threshold 8)
    '2BS-EG02': 5,  // At threshold
    '2BS-KC02': 7,  // Low stock (threshold 8)
    '2BS-EG03': 18,
    '2BS-EG05': 21,
    '2BS-EG06': 16,
    '2BS-EG07': 28, // High-ticket slow mover
    '2BS-KC03': 24,
    '2BS-KC04': 30,
    '2BS-KC05': 42, // Low-demand slow mover
  };

  const runningStock = new Map<number, number>();
  for (const p of clonedProducts) {
    const netDeducted = netDeductedByProduct.get(p.id) || 0;
    const peakDeducted = peakDeductedByProduct.get(p.id) || 0;
    const desiredEnding = targetEndingStockBySku[p.sku] ?? 20;
    // Guarantee stock NEVER went negative even transiently before a cancel/refund restock
    const minInitialForZeroNeg = Math.max(peakDeducted, netDeducted + desiredEnding);
    const initialStock = minInitialForZeroNeg;
    runningStock.set(p.id, initialStock);
    p.sales_count = netDeducted;
    inventoryLogs.push({
      id: nextInventoryLogId++,
      product_id: p.id,
      product_name: p.name,
      product_sku: p.sku,
      change_amount: initialStock,
      previous_stock: 0,
      new_stock: initialStock,
      reason: 'TEST simulation opening stock',
      reference_id: 'TEST-OPENING-STOCK',
      actor_id: 1,
      actor_name: 'Simulation Engine [TEST]',
      created_at: windowStartIso,
    });
  }

  // Replay exact inventory logs chronologically across all 1,000 orders so inventory audit trail reconciles 100%
  for (const o of orders) {
    for (const it of o.items || []) {
      if (!it.product_id) continue;
      const prev = runningStock.get(it.product_id) || 0;
      const nextAfterSale = prev - it.quantity;
      runningStock.set(it.product_id, nextAfterSale);
      inventoryLogs.push({
        id: nextInventoryLogId++,
        product_id: it.product_id,
        product_name: it.product_name,
        product_sku: it.product_sku,
        change_amount: -it.quantity,
        previous_stock: prev,
        new_stock: nextAfterSale,
        reason: `TEST order ${o.order_number}`,
        reference_id: o.order_number,
        actor_id: null,
        actor_name: o.customer_name,
        created_at: o.created_at,
      });

      if (o.stock_deducted === 0) {
        const nextAfterRestore = nextAfterSale + it.quantity;
        runningStock.set(it.product_id, nextAfterRestore);
        inventoryLogs.push({
          id: nextInventoryLogId++,
          product_id: it.product_id,
          product_name: it.product_name,
          product_sku: it.product_sku,
          change_amount: it.quantity,
          previous_stock: nextAfterSale,
          new_stock: nextAfterRestore,
          reason: `TEST restock (${o.order_status}) ${o.order_number}`,
          reference_id: o.order_number,
          actor_id: 1,
          actor_name: 'Simulation Engine [TEST]',
          created_at: o.updated_at,
        });
      }
    }
  }

  for (const p of clonedProducts) {
    p.stock_quantity = runningStock.get(p.id) || 0;
  }

  // Recompute customer stats cleanly from orders
  const ordersByCust = new Map<number, Order[]>();
  for (const o of orders) {
    if (!o.customer_id) continue;
    const arr = ordersByCust.get(o.customer_id) || [];
    arr.push(o);
    ordersByCust.set(o.customer_id, arr);
  }
  for (const c of customers) {
    const custOrders = ordersByCust.get(c.id) || [];
    const active = custOrders.filter((o) => !['cancelled', 'refunded'].includes(o.order_status));
    const returned = custOrders.filter((o) => o.order_status === 'refunded');
    c.orders_count = active.length;
    c.returned_orders_count = returned.length;
    c.total_spent = roundMoney(
      active.reduce((sum, o) => {
        const execRef = o.refund_status === 'executed' ? Number(o.refunded_amount || 0) : 0;
        return sum + Math.max(0, Number(o.total_amount || 0) - execRef);
      }, 0)
    );
    const latest = custOrders.reduce<string | null>(
      (max, o) => (!max || o.created_at > max ? o.created_at : max),
      null
    );
    c.last_order_at = latest;
  }

  // Generate 72 realistic synthetic operating expenses across 6 months covering ALL Phase 7 categories
  const expenses: Array<Expense & { idempotency_key?: string | null }> = [];
  const monthlyExpenseTemplates: Array<{
    category: ExpenseCategory;
    title: string;
    baseAmount: number;
    variance: number;
    dayOfMonth: number;
  }> = [
    { category: 'ads', title: 'TEST Meta & TikTok Performance Campaigns', baseAmount: 18500, variance: 4500, dayOfMonth: 5 },
    { category: 'ads', title: 'TEST Influencer Reels & Creator Seeding', baseAmount: 6500, variance: 2500, dayOfMonth: 18 },
    { category: 'shipping', title: 'TEST Bosta Return Shipping & Failed Delivery Fees', baseAmount: 4200, variance: 1400, dayOfMonth: 25 },
    { category: 'packaging', title: 'TEST Branded Gift Boxes, Foam & Protective Mailers', baseAmount: 5800, variance: 1200, dayOfMonth: 8 },
    { category: 'materials', title: 'TEST Voice Chips, Batteries & Finishing Supplies', baseAmount: 7400, variance: 1800, dayOfMonth: 10 },
    { category: 'operations', title: 'TEST Studio Utilities, Storage & Fulfillment Supplies', baseAmount: 4600, variance: 700, dayOfMonth: 12 },
    { category: 'software', title: 'TEST Cloud Hosting, Domain & Analytics Subscriptions', baseAmount: 2450, variance: 250, dayOfMonth: 1 },
    { category: 'admin', title: 'TEST Accounting, Bookkeeping & Legal Retainer', baseAmount: 3500, variance: 300, dayOfMonth: 15 },
    { category: 'maintenance', title: 'TEST 3D Printer Nozzles, Audio Bench & Equipment Upkeep', baseAmount: 2100, variance: 900, dayOfMonth: 20 },
    { category: 'salaries', title: 'TEST Fulfillment & Customer Support Staff Payroll', baseAmount: 22000, variance: 1500, dayOfMonth: 28 },
    { category: 'other', title: 'TEST Miscellaneous Studio & Quality Testing Costs', baseAmount: 1350, variance: 450, dayOfMonth: 22 },
    { category: 'operations', title: 'TEST Local Courier Runs & Express Material Pickups', baseAmount: 1900, variance: 600, dayOfMonth: 14 },
  ];

  let nextExpenseId = 1;
  // 6 months: 2026-06 through 2026-11 (plus early Dec)
  const months = [
    { year: 2026, month: 6 },
    { year: 2026, month: 7 },
    { year: 2026, month: 8 },
    { year: 2026, month: 9 },
    { year: 2026, month: 10 },
    { year: 2026, month: 11 },
  ];
  for (let mIdx = 0; mIdx < months.length; mIdx++) {
    const { year, month } = months[mIdx];
    const scale = 0.85 + mIdx * 0.06 + (month === 11 ? 0.18 : 0); // Scales naturally with business growth & Nov promo
    for (const tpl of monthlyExpenseTemplates) {
      const id = nextExpenseId++;
      const amt = roundMoney((tpl.baseAmount * scale + (rng() - 0.35) * tpl.variance) * Math.max(0.25, scaleRatio));
      const day = Math.min(28, tpl.dayOfMonth);
      const expDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isPending = mIdx === months.length - 1 && (tpl.category === 'shipping' || tpl.category === 'admin');
      expenses.push({
        id,
        title: `${tpl.title} (${year}-${String(month).padStart(2, '0')})`,
        category: tpl.category,
        amount: Math.max(250, amt),
        expense_date: expDate,
        payment_status: isPending ? 'pending' : 'paid',
        supporting_doc_ref: `TEST-EXP-DOC-${String(id).padStart(4, '0')}`,
        transaction_ref: isPending ? '' : `TEST-EXP-TXN-${String(id).padStart(4, '0')}`,
        notes: isPending
          ? 'TEST synthetic accrued expense awaiting settlement'
          : 'TEST synthetic operating expense — isolated from production',
        is_test: true,
        idempotency_key: `TEST-EXP-IDEM-${id}`,
        created_at: `${expDate}T10:00:00.000Z`,
      });
    }
  }

  activityLogs.push({
    id: 1,
    user_id: 1,
    user_name: 'Simulation Engine [TEST]',
    action: 'sandbox.generate',
    entity_type: 'sandbox',
    entity_id: '1000-orders',
    details: 'Generated isolated 1,000-order, 440-customer, 72-expense 6-month synthetic dataset.',
    created_at: referenceNowIso,
  });

  notifications.push(
    {
      id: 1,
      type: 'low_stock',
      title: 'TEST Alert: Product Sold Out (2BS-EG01)',
      message: 'المعلم سلطان reached 0 units in the isolated Sandbox simulation.',
      link: '/admin/inventory',
      is_read: 0,
      created_at: referenceNowIso,
    },
    {
      id: 2,
      type: 'new_order',
      title: 'TEST Sandbox Ready — 1,000 Synthetic Orders',
      message: 'All 1,000 TEST orders, 440 TEST customers, and 72 TEST expenses are isolated from Production.',
      link: '/admin/reports',
      is_read: 0,
      created_at: referenceNowIso,
    }
  );

  // Keep inventoryLogs sorted newest-first as expected by AdminInventory
  inventoryLogs.reverse();

  return {
    seedVersion: productionDb.seedVersion,
    proofSecret: productionDb.proofSecret || crypto.randomBytes(32).toString('hex'),
    sandboxMeta: {
      generatedAt: referenceNowIso,
      costAssumptionNote:
        'SYNTHETIC TEST COST ASSUMPTIONS USED (38%–47% of sale price) because real product cost_price values are unset in the production catalog.',
      ordersTarget: orderCount,
      windowStart: windowStartIso.slice(0, 10),
      windowEnd: referenceNowIso.slice(0, 10),
    },
    nextIds: {
      user: 10,
      category: clonedCategories.reduce((m, c) => Math.max(m, c.id), 0) + 1,
      product: clonedProducts.reduce((m, p) => Math.max(m, p.id), 0) + 1,
      productImage: 200,
      productVariant: 200,
      customer: customers.length + 1,
      order: orders.length + 1,
      orderItem: nextOrderItemId,
      trackingEvent: nextTrackingEventId,
      coupon: clonedCoupons.reduce((m, c) => Math.max(m, c.id), 0) + 1,
      inventoryLog: nextInventoryLogId,
      newsletter: 1,
      notification: notifications.length + 1,
      activityLog: activityLogs.length + 1,
      expense: nextExpenseId,
      review: 1,
    },
    users: [],
    sessions: {},
    settings: clonedSettings,
    categories: clonedCategories,
    products: clonedProducts,
    homepageSections: JSON.parse(JSON.stringify(productionDb.homepageSections || [])),
    cmsPages: JSON.parse(JSON.stringify(productionDb.cmsPages || [])),
    coupons: clonedCoupons,
    customers,
    orders,
    expenses,
    reviews: [],
    inventoryLogs,
    newsletter: [],
    notifications,
    activityLogs,
  };
}
