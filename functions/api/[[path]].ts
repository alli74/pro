import {
  authenticateAdminRequest,
  getHmacSecret,
  hashPassword,
  jsonResponse,
  signAuthToken,
  timingSafeEqualStrings,
  verifyPassword,
} from '../lib/auth';
import { ensureDatabaseInitialized } from '../lib/db';
import {
  computeShippingCost,
  createNotification,
  deleteMediaFromD1,
  getStoreSettings,
  hydrateHomepageSection,
  hydrateOrder,
  hydrateOrders,
  hydrateProduct,
  hydrateProducts,
  logActivity,
  readMediaFromD1,
  saveMediaToD1,
  slugify,
  validateCouponForSubtotal,
} from '../lib/helpers';
import type {
  AdminRole,
  Coupon,
  Env,
  OrderStatus,
  PaymentStatus,
  Product,
  StoreSettings,
} from '../lib/types';

const ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  'new',
  'pending_payment',
  'payment_pending_verification',
  'paid',
  'processing',
  'ready_for_shipping',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'refunded',
];

const ALLOWED_ROLES: AdminRole[] = ['super_admin', 'admin', 'order_manager', 'product_manager'];

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PROOF_PATH_RE = /^\/uploads\/proofs\/[a-zA-Z0-9._-]+$/;

function hasValidImageSignature(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false;
  if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mime === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

async function handleImageUpload(
  request: Request,
  db: D1Database,
  folder: 'products' | 'proofs'
): Promise<Response> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ error: 'Invalid multipart form data.' }, 400);
  }

  const file = formData.get('file');
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return jsonResponse({ error: 'No valid image uploaded (JPG, PNG, WEBP up to 5MB).' }, 400);
  }

  const allowedTypes: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const ext = allowedTypes[file.type];
  if (!ext) {
    return jsonResponse({ error: 'Only JPG, PNG, and WEBP images are allowed.' }, 400);
  }

  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length === 0) {
    return jsonResponse({ error: 'Uploaded image is empty.' }, 400);
  }
  if (bytes.length > 5 * 1024 * 1024) {
    return jsonResponse({ error: 'Image exceeds 5MB limit.' }, 400);
  }
  if (!hasValidImageSignature(bytes, file.type)) {
    return jsonResponse({ error: 'Uploaded file content does not match an allowed image format.' }, 400);
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  await saveMediaToD1(db, `${folder}/${filename}`, folder, filename, file.type, bytes);
  return jsonResponse({ url: `/uploads/${folder}/${filename}` });
}

async function parseCouponInput(
  db: D1Database,
  b: Record<string, unknown>,
  fallback?: Coupon
) {
  const code = String(b.code ?? fallback?.code ?? '').trim().toUpperCase();
  if (!code) throw new Error('Coupon code is required.');

  const rawType = String(b.discount_type ?? fallback?.discount_type ?? 'percentage');
  const discountType: 'percentage' | 'fixed' = rawType === 'fixed' ? 'fixed' : 'percentage';

  const discountValue = Number(b.discount_value ?? fallback?.discount_value);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new Error('Discount value must be greater than 0.');
  }
  if (discountType === 'percentage' && discountValue > 100) {
    throw new Error('Percentage discount cannot exceed 100%.');
  }

  const minOrderAmount =
    b.min_order_amount !== undefined ? Number(b.min_order_amount) : Number(fallback?.min_order_amount ?? 0);
  if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
    throw new Error('Minimum order amount cannot be negative.');
  }

  let maxUses: number | null = null;
  const maxUsesRaw = b.max_uses !== undefined ? b.max_uses : fallback?.max_uses;
  if (maxUsesRaw !== null && maxUsesRaw !== undefined && maxUsesRaw !== '') {
    const parsedMax = Math.floor(Number(maxUsesRaw));
    if (!Number.isFinite(parsedMax) || parsedMax < 1) {
      throw new Error('Max uses must be at least 1 or left blank for unlimited.');
    }
    maxUses = parsedMax;
  }

  const startsAtRaw = b.starts_at !== undefined ? b.starts_at : fallback?.starts_at;
  const expiresAtRaw = b.expires_at !== undefined ? b.expires_at : fallback?.expires_at;
  const startsAt = startsAtRaw ? String(startsAtRaw).trim().slice(0, 10) : null;
  const expiresAt = expiresAtRaw ? String(expiresAtRaw).trim().slice(0, 10) : null;
  if (startsAt && expiresAt && expiresAt < startsAt) {
    throw new Error('End date cannot be earlier than start date.');
  }

  const catRaw = b.category_id !== undefined ? b.category_id : fallback?.category_id;
  const categoryId = catRaw ? Number(catRaw) : null;
  if (categoryId !== null) {
    const catExists = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(categoryId).first<{ id: number }>();
    if (!catExists) {
      throw new Error('Selected category no longer exists.');
    }
  }

  const prodRaw = b.product_id !== undefined ? b.product_id : fallback?.product_id;
  const productId = prodRaw ? Number(prodRaw) : null;
  if (productId !== null) {
    const prodExists = await db.prepare('SELECT id FROM products WHERE id = ?').bind(productId).first<{ id: number }>();
    if (!prodExists) {
      throw new Error('Selected product no longer exists.');
    }
  }

  const activeRaw = b.is_active !== undefined ? b.is_active : fallback?.is_active ?? 1;
  const isActive = activeRaw === false || activeRaw === 0 || activeRaw === '0' ? 0 : 1;

  return {
    code,
    discountType,
    discountValue,
    minOrderAmount,
    maxUses,
    startsAt,
    expiresAt,
    categoryId,
    productId,
    isActive,
  };
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const urlObj = new URL(request.url);
  const method = request.method.toUpperCase();
  const pathname = urlObj.pathname;

  try {
    // Health endpoint (also acts as Cloudflare runtime detector for frontend apiFetch)
    if (method === 'GET' && pathname === '/api/health') {
      if (!env.DB) {
        return jsonResponse(
          {
            ok: false,
            runtime: 'cloudflare-pages-missing-db',
            error: 'Cloudflare D1 database binding "DB" is not configured in Pages Settings -> Bindings.',
          },
          503,
          { 'X-13PlayX-Runtime': 'cloudflare-pages-missing-db' }
        );
      }
      await ensureDatabaseInitialized(env.DB);
      return jsonResponse({ ok: true, runtime: 'cloudflare-pages-d1' });
    }

    if (!env.DB) {
      return jsonResponse(
        {
          error:
            'قاعدة البيانات D1 غير مربوطة بعد. من لوحة Cloudflare Pages -> Settings -> Bindings أضف قاعدة D1 باسم المتغير DB بدون أي تعديل على الكود.',
        },
        503,
        { 'X-13PlayX-Runtime': 'cloudflare-pages-missing-db' }
      );
    }

    const db = env.DB;
    await ensureDatabaseInitialized(db);

    // ==========================================
    // STOREFRONT PUBLIC API
    // ==========================================

    if (method === 'GET' && pathname === '/api/store/bootstrap') {
      const settings = await getStoreSettings(db);
      const [categoriesRes, sectionsRes, productsRes, cmsRes] = await db.batch([
        db.prepare(`
          SELECT c.*, COUNT(p.id) as product_count
          FROM categories c
          LEFT JOIN products p ON p.category_id = c.id AND p.status = 'published'
          WHERE c.is_visible = 1
          GROUP BY c.id
          ORDER BY c.sort_order ASC, c.id ASC
        `),
        db.prepare('SELECT * FROM homepage_sections WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC'),
        db.prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE p.status = 'published'
          ORDER BY p.created_at DESC, p.id DESC
        `),
        db.prepare('SELECT slug, title, subtitle FROM cms_pages ORDER BY slug ASC'),
      ]);

      const homepageSections = ((sectionsRes.results || []) as Array<Record<string, unknown>>).map(hydrateHomepageSection);
      const products = await hydrateProducts(db, (productsRes.results || []) as Array<Record<string, unknown>>);

      return jsonResponse({
        settings,
        categories: categoriesRes.results || [],
        homepageSections,
        products,
        cmsPages: cmsRes.results || [],
      });
    }

    if (method === 'GET' && pathname === '/api/store/products') {
      const q = urlObj.searchParams;
      const category = q.get('category');
      const search = q.get('search')?.trim() || '';
      const minPrice = q.get('minPrice');
      const maxPrice = q.get('maxPrice');
      const inStock = q.get('inStock');
      const isNew = q.get('isNew');
      const isBestSeller = q.get('isBestSeller');
      const onSale = q.get('onSale');
      const sort = q.get('sort') || 'newest';

      const where: string[] = [`p.status = 'published'`];
      const params: Array<string | number> = [];

      if (category && category !== 'all') {
        where.push('c.slug = ?');
        params.push(category);
      }
      if (search) {
        where.push('(p.name LIKE ? OR p.short_description LIKE ? OR p.sku LIKE ? OR p.tags_json LIKE ? OR c.name LIKE ?)');
        const like = `%${search}%`;
        params.push(like, like, like, like, like);
      }
      if (minPrice !== null && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
        where.push('COALESCE(p.sale_price, p.regular_price) >= ?');
        params.push(Number(minPrice));
      }
      if (maxPrice !== null && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
        where.push('COALESCE(p.sale_price, p.regular_price) <= ?');
        params.push(Number(maxPrice));
      }
      if (inStock === 'true') {
        where.push('p.stock_quantity > 0');
      }
      if (isNew === 'true') {
        where.push('p.is_new_arrival = 1');
      }
      if (isBestSeller === 'true') {
        where.push('p.is_best_seller = 1');
      }
      if (onSale === 'true') {
        where.push('p.sale_price IS NOT NULL AND p.sale_price < p.regular_price');
      }

      let orderBy = 'p.created_at DESC, p.id DESC';
      if (sort === 'oldest') orderBy = 'p.created_at ASC, p.id ASC';
      else if (sort === 'price_asc') orderBy = 'COALESCE(p.sale_price, p.regular_price) ASC';
      else if (sort === 'price_desc') orderBy = 'COALESCE(p.sale_price, p.regular_price) DESC';
      else if (sort === 'best_selling') orderBy = 'p.sales_count DESC, p.id DESC';
      else if (sort === 'popular') orderBy = 'p.views_count DESC, p.sales_count DESC';

      const sql = `
        SELECT p.*, c.name as category_name, c.slug as category_slug
        FROM products p
        LEFT JOIN categories c ON c.id = p.category_id
        WHERE ${where.join(' AND ')}
        ORDER BY ${orderBy}
      `;
      const rowsRes = await db.prepare(sql).bind(...params).all<Record<string, unknown>>();
      const hydrated = await hydrateProducts(db, rowsRes.results || []);
      return jsonResponse(hydrated);
    }

    if (method === 'GET' && pathname.startsWith('/api/store/products/')) {
      const slug = decodeURIComponent(pathname.slice('/api/store/products/'.length));
      const row = await db
        .prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE p.slug = ? AND p.status = 'published'
        `)
        .bind(slug)
        .first<Record<string, unknown>>();

      if (!row) {
        return jsonResponse({ error: 'Product not found' }, 404);
      }

      const productId = Number(row.id);
      const categoryId = row.category_id !== null && row.category_id !== undefined ? Number(row.category_id) : null;

      await db.prepare('UPDATE products SET views_count = views_count + 1 WHERE id = ?').bind(productId).run();
      row.views_count = Number(row.views_count || 0) + 1;

      const product = await hydrateProduct(db, row);

      const relatedRes = await db
        .prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE p.status = 'published' AND p.id != ? AND (p.category_id IS ? OR p.is_best_seller = 1)
          ORDER BY CASE WHEN p.category_id IS ? THEN 0 ELSE 1 END, p.sales_count DESC
          LIMIT 4
        `)
        .bind(product.id, categoryId, categoryId)
        .all<Record<string, unknown>>();

      const related = await hydrateProducts(db, relatedRes.results || []);
      return jsonResponse({ product, related });
    }

    if (method === 'GET' && pathname.startsWith('/api/store/pages/')) {
      const slug = decodeURIComponent(pathname.slice('/api/store/pages/'.length));
      const page = await db.prepare('SELECT * FROM cms_pages WHERE slug = ?').bind(slug).first();
      if (!page) {
        return jsonResponse({ error: 'Page not found' }, 404);
      }
      return jsonResponse(page);
    }

    if (method === 'POST' && pathname === '/api/store/newsletter') {
      const b = await readJsonBody(request);
      const email = String(b.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
      }
      await db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').bind(email).run();
      return jsonResponse({ success: true, message: 'Subscribed to 13PlayX drop notifications.' });
    }

    if (method === 'POST' && pathname === '/api/store/coupons/validate') {
      const b = await readJsonBody(request);
      const code = String(b.code || '');
      const items = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];
      if (items.length === 0) {
        return jsonResponse({ error: 'Cart is empty.' }, 400);
      }

      let subtotal = 0;
      const productIds: number[] = [];
      const categoryIds: Array<number | null> = [];

      for (const item of items) {
        const pid = Number(item.productId);
        if (!Number.isFinite(pid) || pid <= 0) continue;
        const prod = await db
          .prepare("SELECT id, category_id, regular_price, sale_price FROM products WHERE id = ? AND status = 'published'")
          .bind(pid)
          .first<{ id: number; category_id: number | null; regular_price: number; sale_price: number | null }>();
        if (!prod) continue;
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        let unitPrice = prod.sale_price ?? prod.regular_price;
        const variantLabel = item.variantLabel ? String(item.variantLabel).trim() : '';
        if (variantLabel) {
          const v = await db
            .prepare('SELECT price_delta FROM product_variants WHERE product_id = ? AND option_value = ?')
            .bind(prod.id, variantLabel)
            .first<{ price_delta: number }>();
          if (v) unitPrice += Number(v.price_delta);
        }
        subtotal += unitPrice * qty;
        productIds.push(prod.id);
        categoryIds.push(prod.category_id);
      }

      const result = await validateCouponForSubtotal(db, code, subtotal, productIds, categoryIds);
      if (!result.valid) {
        return jsonResponse({ error: result.error }, 400);
      }

      return jsonResponse({
        valid: true,
        code: result.coupon?.code,
        discountType: result.coupon?.discount_type,
        discountValue: result.coupon?.discount_value,
        discountAmount: result.discountAmount,
      });
    }

    if (method === 'POST' && pathname === '/api/store/upload-proof') {
      return await handleImageUpload(request, db, 'proofs');
    }

    if (method === 'POST' && pathname === '/api/store/orders') {
      const body = await readJsonBody(request);
      const customerName = String(body.customerName || '').trim();
      const phone = String(body.phone || '').trim();
      const whatsapp = String(body.whatsapp || phone).trim();
      const governorate = String(body.governorate || '').trim();
      const city = String(body.city || '').trim();
      const address = String(body.address || '').trim();
      const notes = String(body.notes || '').trim();
      const paymentMethod =
        body.paymentMethod === 'instapay' ? 'instapay' : body.paymentMethod === 'whatsapp' ? 'whatsapp' : null;
      const paymentPlan = body.paymentPlan === 'full_100' ? 'full_100' : 'deposit_50';
      const transactionRef = body.transactionRef ? String(body.transactionRef).trim() : null;
      const paymentProofUrl = body.paymentProofUrl ? String(body.paymentProofUrl).trim() : null;
      const couponCode = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
      const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;
      const itemsInput = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];

      if (!customerName || !phone || !governorate || !city || !address || !paymentMethod) {
        return jsonResponse({ error: 'Please complete all required customer and payment fields.' }, 400);
      }
      if (itemsInput.length === 0) {
        return jsonResponse({ error: 'Your cart is empty.' }, 400);
      }
      if (paymentMethod === 'instapay' && !transactionRef && !paymentProofUrl) {
        return jsonResponse({ error: 'Please enter the InstaPay transaction reference or upload transfer proof.' }, 400);
      }
      if (
        paymentProofUrl &&
        !(SAFE_PROOF_PATH_RE.test(paymentProofUrl) && !paymentProofUrl.includes('..')) &&
        !SAFE_RASTER_DATA_IMAGE_RE.test(paymentProofUrl)
      ) {
        return jsonResponse({ error: 'Invalid payment proof URL.' }, 400);
      }

      if (idempotencyKey) {
        const existing = await db
          .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
          .bind(idempotencyKey)
          .first<Record<string, unknown>>();
        if (existing) {
          return jsonResponse({ order: await hydrateOrder(db, existing), duplicate: true });
        }
      }

      const settings = await getStoreSettings(db);
      if (paymentMethod === 'instapay' && !settings.payment.instapayEnabled) {
        return jsonResponse({ error: 'InstaPay payment is currently disabled.' }, 400);
      }
      if (paymentMethod === 'whatsapp' && !settings.payment.whatsappEnabled) {
        return jsonResponse({ error: 'WhatsApp ordering is currently disabled.' }, 400);
      }

      let subtotal = 0;
      const resolvedItems: Array<{
        productId: number;
        name: string;
        sku: string;
        image: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        previousStock: number;
        categoryId: number | null;
      }> = [];

      for (const item of itemsInput) {
        const productId = Number(item.productId);
        const qty = Math.floor(Number(item.quantity));
        const variantLabel = item.variantLabel ? String(item.variantLabel).trim() : '';

        if (!productId || !Number.isFinite(qty) || qty < 1) {
          return jsonResponse({ error: 'Invalid cart item quantity.' }, 400);
        }
        const prod = await db
          .prepare(
            "SELECT id, name, sku, category_id, regular_price, sale_price, stock_quantity, main_image FROM products WHERE id = ? AND status = 'published'"
          )
          .bind(productId)
          .first<{
            id: number;
            name: string;
            sku: string;
            category_id: number | null;
            regular_price: number;
            sale_price: number | null;
            stock_quantity: number;
            main_image: string;
          }>();

        if (!prod) {
          return jsonResponse({ error: 'One or more products in your cart are no longer available.' }, 400);
        }
        if (prod.stock_quantity < qty) {
          return jsonResponse(
            { error: `Insufficient stock for "${prod.name}". Available: ${prod.stock_quantity}.` },
            400
          );
        }

        let unitPrice = prod.sale_price !== null && prod.sale_price !== undefined ? prod.sale_price : prod.regular_price;
        if (variantLabel) {
          const variant = await db
            .prepare('SELECT price_delta FROM product_variants WHERE product_id = ? AND option_value = ?')
            .bind(productId, variantLabel)
            .first<{ price_delta: number }>();
          if (variant) unitPrice += Number(variant.price_delta);
        }

        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        resolvedItems.push({
          productId,
          name: prod.name,
          sku: prod.sku,
          image: prod.main_image || '',
          variantLabel,
          unitPrice,
          quantity: qty,
          lineTotal,
          previousStock: prod.stock_quantity,
          categoryId: prod.category_id,
        });
      }

      let discountAmount = 0;
      let appliedCouponId: number | null = null;
      let appliedCouponCode: string | null = null;

      if (couponCode) {
        const couponRes = await validateCouponForSubtotal(
          db,
          couponCode,
          subtotal,
          resolvedItems.map((i) => i.productId),
          resolvedItems.map((i) => i.categoryId)
        );
        if (!couponRes.valid) {
          return jsonResponse({ error: couponRes.error || 'Invalid coupon.' }, 400);
        }
        discountAmount = couponRes.discountAmount;
        appliedCouponId = couponRes.coupon?.id || null;
        appliedCouponCode = couponRes.coupon?.code || null;
      }

      const subtotalAfterDiscount = Math.max(0, subtotal - discountAmount);
      const shippingCost = computeShippingCost(governorate, subtotalAfterDiscount, settings);
      const totalAmount = subtotalAfterDiscount + shippingCost;

      // Upsert customer
      const existingCustomer = await db
        .prepare('SELECT id FROM customers WHERE phone = ?')
        .bind(phone)
        .first<{ id: number }>();

      let customerId: number;
      if (existingCustomer) {
        customerId = existingCustomer.id;
        await db
          .prepare(`
            UPDATE customers
            SET full_name = ?, whatsapp = ?, governorate = ?, city = ?, address = ?,
                orders_count = orders_count + 1, total_spent = total_spent + ?, last_order_at = datetime('now')
            WHERE id = ?
          `)
          .bind(customerName, whatsapp, governorate, city, address, totalAmount, customerId)
          .run();
      } else {
        const custRes = await db
          .prepare(`
            INSERT INTO customers (full_name, phone, whatsapp, governorate, city, address, orders_count, total_spent, last_order_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
          `)
          .bind(customerName, phone, whatsapp, governorate, city, address, totalAmount)
          .run();
        customerId = Number(custRes.meta.last_row_id);
      }

      const orderNumber = `13PX-${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-6)}`;
      const paymentStatus: PaymentStatus = paymentMethod === 'instapay' ? 'pending_verification' : 'pending';
      const orderStatus: OrderStatus = paymentMethod === 'instapay' ? 'payment_pending_verification' : 'new';
      const amountDueNow = paymentPlan === 'full_100' ? totalAmount : Math.round(totalAmount * 0.5);

      let orderId: number;
      try {
        const orderInsert = await db
          .prepare(`
            INSERT INTO orders (
              order_number, customer_id, customer_name, phone, whatsapp, governorate, city, address, notes,
              subtotal, discount_amount, coupon_code, shipping_cost, total_amount,
              payment_method, payment_plan, amount_due_now, payment_status, order_status,
              transaction_ref, payment_proof_url, stock_deducted, idempotency_key
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
          `)
          .bind(
            orderNumber,
            customerId,
            customerName,
            phone,
            whatsapp,
            governorate,
            city,
            address,
            notes,
            subtotal,
            discountAmount,
            appliedCouponCode,
            shippingCost,
            totalAmount,
            paymentMethod,
            paymentPlan,
            amountDueNow,
            paymentStatus,
            orderStatus,
            transactionRef,
            paymentProofUrl,
            idempotencyKey
          )
          .run();
        orderId = Number(orderInsert.meta.last_row_id);
      } catch (insertErr) {
        if (idempotencyKey) {
          const existing = await db
            .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
            .bind(idempotencyKey)
            .first<Record<string, unknown>>();
          if (existing) {
            return jsonResponse({ order: await hydrateOrder(db, existing), duplicate: true });
          }
        }
        return jsonResponse(
          { error: insertErr instanceof Error ? insertErr.message : 'Unable to place order.' },
          400
        );
      }

      const batchStmts: D1PreparedStatement[] = [];
      for (const item of resolvedItems) {
        const newStock = Math.max(0, item.previousStock - item.quantity);
        batchStmts.push(
          db
            .prepare(`
              INSERT INTO order_items (
                order_id, product_id, product_name, product_sku, product_image, variant_label, unit_price, quantity, line_total
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .bind(
              orderId,
              item.productId,
              item.name,
              item.sku,
              item.image,
              item.variantLabel,
              item.unitPrice,
              item.quantity,
              item.lineTotal
            ),
          db
            .prepare(
              "UPDATE products SET stock_quantity = MAX(0, stock_quantity - ?), sales_count = sales_count + ?, updated_at = datetime('now') WHERE id = ?"
            )
            .bind(item.quantity, item.quantity, item.productId),
          db
            .prepare(`
              INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id)
              VALUES (?, ?, ?, ?, 'Order Placed', ?)
            `)
            .bind(item.productId, -item.quantity, item.previousStock, newStock, orderNumber)
        );
        if (newStock <= 5) {
          batchStmts.push(
            db
              .prepare('INSERT INTO notifications (type, title, message, link) VALUES (?, ?, ?, ?)')
              .bind(
                'low_stock',
                'Low Stock Alert',
                `${item.name} (${item.sku}) has ${newStock} unit(s) left.`,
                '/admin/inventory'
              )
          );
        }
      }

      batchStmts.push(
        db
          .prepare(`
            INSERT INTO payments (order_id, method, amount, transaction_ref, proof_url, status)
            VALUES (?, ?, ?, ?, ?, ?)
          `)
          .bind(orderId, paymentMethod, amountDueNow, transactionRef, paymentProofUrl, paymentStatus),
        db
          .prepare(`
            INSERT INTO order_tracking_events (order_id, status, note, actor_name)
            VALUES (?, ?, '', '13PlayX System')
          `)
          .bind(orderId, orderStatus)
      );

      if (appliedCouponId) {
        batchStmts.push(db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').bind(appliedCouponId));
      }

      await db.batch(batchStmts);

      const planText = paymentPlan === 'full_100' ? '100% Full Payment' : '50% Deposit';
      await createNotification(
        db,
        'new_order',
        `New Order ${orderNumber}`,
        `${customerName} placed an order for ${totalAmount.toLocaleString()} EGP (${planText}) via ${paymentMethod.toUpperCase()}.`,
        '/admin/orders'
      );
      await logActivity(
        db,
        null,
        customerName,
        'order_created',
        'order',
        orderNumber,
        `Total: ${totalAmount} EGP (${planText}, ${paymentMethod})`
      );

      const createdRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<Record<string, unknown>>();
      if (!createdRow) {
        return jsonResponse({ error: 'Order created but could not be loaded.' }, 500);
      }
      return jsonResponse({ order: await hydrateOrder(db, createdRow) }, 201);
    }

    const orderPdfPostMatch = pathname.match(/^\/api\/store\/orders\/([^/]+)\/pdf$/);
    if (method === 'POST' && orderPdfPostMatch) {
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return jsonResponse({ error: 'Order number and verification key are required.' }, 400);
      }

      const orderNumber = decodeURIComponent(orderPdfPostMatch[1]).trim();
      const idempotencyKey = String(formData.get('idempotencyKey') || '').trim();
      const file = formData.get('file');

      if (!orderNumber || !idempotencyKey) {
        return jsonResponse({ error: 'Order number and verification key are required.' }, 400);
      }

      const row = await db
        .prepare('SELECT id, order_number, idempotency_key FROM orders WHERE UPPER(order_number) = UPPER(?)')
        .bind(orderNumber)
        .first<{ id: number; order_number: string; idempotency_key: string | null }>();

      if (!row || !row.idempotency_key || !timingSafeEqualStrings(row.idempotency_key, idempotencyKey)) {
        return jsonResponse({ error: 'Unauthorized report upload.' }, 403);
      }

      if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
        return jsonResponse({ error: 'Missing PDF file payload.' }, 400);
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length < 16) {
        return jsonResponse({ error: 'Missing PDF file payload.' }, 400);
      }
      if (bytes.length > 12 * 1024 * 1024) {
        return jsonResponse({ error: 'PDF exceeds 12MB limit.' }, 400);
      }
      if (bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
        return jsonResponse({ error: 'Invalid PDF file format.' }, 400);
      }

      const safeOrderNumber = row.order_number.replace(/[^A-Za-z0-9-_]/g, '');
      const filename = `13PlayX-Order-${safeOrderNumber}.pdf`;
      await saveMediaToD1(db, `reports/${filename}`, 'reports', filename, 'application/pdf', bytes);

      const pdfReportUrl = `/api/admin/orders/${row.id}/pdf`;
      await db
        .prepare("UPDATE orders SET pdf_report_url = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(pdfReportUrl, row.id)
        .run();

      return jsonResponse({ pdf_report_url: pdfReportUrl });
    }

    if (method === 'GET' && pathname.startsWith('/api/store/orders/track/')) {
      const orderNumber = decodeURIComponent(pathname.slice('/api/store/orders/track/'.length)).trim();
      const phone = (urlObj.searchParams.get('phone') || '').trim();
      if (!orderNumber || !phone) {
        return jsonResponse({ error: 'Order number and phone number are required.' }, 400);
      }

      const row = await db
        .prepare('SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?) AND phone = ?')
        .bind(orderNumber, phone)
        .first<Record<string, unknown>>();

      if (!row) {
        return jsonResponse({ error: 'No matching order found. Verify your order number and phone.' }, 404);
      }

      const hydrated = await hydrateOrder(db, row);
      return jsonResponse({ ...hydrated, internal_notes: '' });
    }

    // ==========================================
    // ADMIN AUTHENTICATION & SETUP
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/auth/status') {
      const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
      const envPasscodeConfigured = Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim());
      return jsonResponse({
        needsSetup: !envPasscodeConfigured && (countRow?.cnt || 0) === 0,
        envPasscodeConfigured,
      });
    }

    if (method === 'POST' && pathname === '/api/admin/auth/setup') {
      if (env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim()) {
        return jsonResponse({ error: 'Admin access is managed by environment passcode.' }, 403);
      }
      const existingCount = await db.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
      if ((existingCount?.cnt || 0) > 0) {
        return jsonResponse({ error: 'Admin account already initialized.' }, 403);
      }

      const b = await readJsonBody(request);
      const name = String(b.name || 'Ahmed').trim();
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Please provide a valid admin email.' }, 400);
      }
      if (password.length < 6) {
        return jsonResponse({ error: 'Password must be at least 6 characters.' }, 400);
      }

      const hash = await hashPassword(password);
      const res = await db
        .prepare(
          "INSERT INTO users (email, name, password_hash, role, is_active, last_login_at) VALUES (?, ?, ?, 'super_admin', 1, datetime('now'))"
        )
        .bind(email, name || 'Super Admin', hash)
        .run();

      const id = Number(res.meta.last_row_id);
      const user = { id, email, name: name || 'Super Admin', role: 'super_admin' as AdminRole };
      const secret = await getHmacSecret(env, db);
      const token = await signAuthToken(user, secret);
      await logActivity(db, id, user.name, 'admin_bootstrap', 'user', String(id), 'Initial Super Admin claimed');

      return jsonResponse({ token, user }, 201);
    }

    if (method === 'POST' && pathname === '/api/admin/auth/login') {
      const b = await readJsonBody(request);
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');

      // Optional Cloudflare Pages Secret passcode fallback
      if (
        env.ADMIN_PASSCODE &&
        env.ADMIN_PASSCODE.trim() &&
        password &&
        timingSafeEqualStrings(password, env.ADMIN_PASSCODE.trim()) &&
        !email
      ) {
        const superUser = await db
          .prepare("SELECT id, email, name, role, is_active FROM users WHERE role = 'super_admin' AND is_active = 1 ORDER BY id ASC LIMIT 1")
          .first<{ id: number; email: string; name: string; role: AdminRole; is_active: number }>();
        const user = superUser
          ? { id: superUser.id, email: superUser.email, name: superUser.name, role: superUser.role }
          : { id: 0, email: 'owner@13playx.com', name: 'Store Owner', role: 'super_admin' as AdminRole };
        const secret = await getHmacSecret(env, db);
        const token = await signAuthToken(user, secret);
        return jsonResponse({ token, user });
      }

      const userRow = await db
        .prepare('SELECT id, email, name, password_hash, role, is_active FROM users WHERE LOWER(email) = ?')
        .bind(email)
        .first<{
          id: number;
          email: string;
          name: string;
          password_hash: string;
          role: AdminRole;
          is_active: number;
        }>();

      if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
        return jsonResponse({ error: 'Invalid email or password.' }, 401);
      }
      if (!userRow.is_active) {
        return jsonResponse({ error: 'This staff account has been disabled.' }, 403);
      }

      await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").bind(userRow.id).run();
      const user = { id: userRow.id, email: userRow.email, name: userRow.name, role: userRow.role };
      const secret = await getHmacSecret(env, db);
      const token = await signAuthToken(user, secret);
      await logActivity(db, user.id, user.name, 'admin_login', 'user', String(user.id), 'Signed in to Admin Dashboard');

      return jsonResponse({ token, user });
    }

    if (method === 'GET' && pathname === '/api/admin/auth/me') {
      const auth = await authenticateAdminRequest(request, env, db);
      if ('error' in auth) return auth.error;
      return jsonResponse({
        user: {
          id: auth.user.id,
          email: auth.user.email,
          name: auth.user.name,
          role: auth.user.role,
        },
      });
    }

    // ==========================================
    // ADMIN OVERVIEW & NOTIFICATIONS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/overview') {
      const auth = await authenticateAdminRequest(request, env, db, 'overview:read');
      if ('error' in auth) return auth.error;

      const [
        kpiRow,
        productsStats,
        customersCountRow,
        chartSeriesRes,
        recentOrdersRes,
        bestSellingRes,
        lowStockAlertsRes,
        activitiesRes,
        notificationsRes,
      ] = await db.batch([
        db.prepare(`
          SELECT
            COUNT(*) as totalOrders,
            COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN total_amount ELSE 0 END), 0) as totalSales,
            COALESCE(SUM(CASE WHEN payment_status = 'paid' AND order_status NOT IN ('cancelled', 'refunded') THEN total_amount ELSE 0 END), 0) as paidRevenue,
            SUM(CASE WHEN order_status IN ('new', 'pending_payment', 'payment_pending_verification') THEN 1 ELSE 0 END) as newOrders,
            SUM(CASE WHEN order_status IN ('paid', 'processing', 'ready_for_shipping', 'shipped') THEN 1 ELSE 0 END) as processingOrders,
            SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END) as completedOrders,
            SUM(CASE WHEN order_status IN ('cancelled', 'refunded') THEN 1 ELSE 0 END) as cancelledOrders
          FROM orders
        `),
        db.prepare(`
          SELECT
            COUNT(*) as totalProducts,
            SUM(CASE WHEN stock_quantity <= 0 THEN 1 ELSE 0 END) as outOfStockProducts,
            SUM(CASE WHEN stock_quantity > 0 AND stock_quantity <= low_stock_threshold THEN 1 ELSE 0 END) as lowStockProducts
          FROM products
        `),
        db.prepare('SELECT COUNT(*) as totalCustomers FROM customers'),
        db.prepare(`
          SELECT substr(created_at, 1, 10) as day,
                 COUNT(*) as orders,
                 COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN total_amount ELSE 0 END), 0) as revenue
          FROM orders
          WHERE substr(created_at, 1, 10) >= date('now', '-14 days')
          GROUP BY substr(created_at, 1, 10)
          ORDER BY day ASC
        `),
        db.prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 6'),
        db.prepare(`
          SELECT id, name, sku, main_image, regular_price, sale_price, stock_quantity, sales_count
          FROM products ORDER BY sales_count DESC, id ASC LIMIT 5
        `),
        db.prepare(`
          SELECT id, name, sku, stock_quantity, low_stock_threshold, main_image
          FROM products WHERE stock_quantity <= low_stock_threshold ORDER BY stock_quantity ASC LIMIT 6
        `),
        db.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC, id DESC LIMIT 10'),
        db.prepare('SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT 15'),
      ]);

      const k = (kpiRow.results?.[0] || {}) as Record<string, unknown>;
      const ps = (productsStats.results?.[0] || {}) as Record<string, unknown>;
      const cc = (customersCountRow.results?.[0] || {}) as Record<string, unknown>;
      const recentOrders = await hydrateOrders(db, (recentOrdersRes.results || []) as Array<Record<string, unknown>>);

      return jsonResponse({
        kpis: {
          totalSales: Number(k.totalSales || 0),
          paidRevenue: Number(k.paidRevenue || 0),
          totalOrders: Number(k.totalOrders || 0),
          newOrders: Number(k.newOrders || 0),
          processingOrders: Number(k.processingOrders || 0),
          completedOrders: Number(k.completedOrders || 0),
          cancelledOrders: Number(k.cancelledOrders || 0),
          totalProducts: Number(ps.totalProducts || 0),
          outOfStockProducts: Number(ps.outOfStockProducts || 0),
          lowStockProducts: Number(ps.lowStockProducts || 0),
          totalCustomers: Number(cc.totalCustomers || 0),
        },
        chartSeries: chartSeriesRes.results || [],
        recentOrders,
        bestSellingProducts: bestSellingRes.results || [],
        lowStockAlerts: lowStockAlertsRes.results || [],
        recentActivities: activitiesRes.results || [],
        notifications: notificationsRes.results || [],
      });
    }

    if (method === 'POST' && pathname === '/api/admin/notifications/read') {
      const auth = await authenticateAdminRequest(request, env, db);
      if ('error' in auth) return auth.error;
      await db.prepare('UPDATE notifications SET is_read = 1 WHERE is_read = 0').run();
      return jsonResponse({ success: true });
    }

    // ==========================================
    // ADMIN IMAGE UPLOAD
    // ==========================================

    if (method === 'POST' && pathname === '/api/admin/upload') {
      const auth = await authenticateAdminRequest(request, env, db);
      if ('error' in auth) return auth.error;
      if (!['super_admin', 'admin', 'product_manager'].includes(auth.user.role)) {
        return jsonResponse({ error: 'Insufficient permissions to upload store media.' }, 403);
      }
      return await handleImageUpload(request, db, 'products');
    }

    // ==========================================
    // ADMIN PRODUCTS MANAGEMENT
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/products') {
      const auth = await authenticateAdminRequest(request, env, db);
      if ('error' in auth) return auth.error;
      if (!['super_admin', 'admin', 'product_manager', 'order_manager'].includes(auth.user.role)) {
        return jsonResponse({ error: 'Insufficient permissions.' }, 403);
      }

      const search = urlObj.searchParams.get('search')?.trim() || '';
      const categoryId = urlObj.searchParams.get('categoryId');
      const status = urlObj.searchParams.get('status');

      const where: string[] = ['1=1'];
      const params: Array<string | number> = [];

      if (search) {
        where.push('(p.name LIKE ? OR p.sku LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }
      if (categoryId && categoryId !== 'all') {
        where.push('p.category_id = ?');
        params.push(Number(categoryId));
      }
      if (status && status !== 'all') {
        where.push('p.status = ?');
        params.push(status);
      }

      const rowsRes = await db
        .prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE ${where.join(' AND ')}
          ORDER BY p.updated_at DESC, p.id DESC
        `)
        .bind(...params)
        .all<Record<string, unknown>>();

      return jsonResponse(await hydrateProducts(db, rowsRes.results || []));
    }

    if (method === 'POST' && pathname === '/api/admin/products/bulk') {
      const auth = await authenticateAdminRequest(request, env, db, 'products:manage');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
      const action = String(b.action || '');
      if (ids.length === 0) return jsonResponse({ error: 'No products selected.' }, 400);
      if (!['publish', 'hide', 'approve_live', 'delete'].includes(action)) {
        return jsonResponse({ error: 'Invalid bulk action.' }, 400);
      }

      const stmts: D1PreparedStatement[] = [];
      const ID_CHUNK = 80;
      for (let i = 0; i < ids.length; i += ID_CHUNK) {
        const chunk = ids.slice(i, i + ID_CHUNK);
        const placeholders = chunk.map(() => '?').join(',');
        if (action === 'publish') {
          stmts.push(
            db
              .prepare(`UPDATE products SET status = 'published', updated_at = datetime('now') WHERE id IN (${placeholders})`)
              .bind(...chunk)
          );
        } else if (action === 'hide') {
          stmts.push(
            db
              .prepare(`UPDATE products SET status = 'hidden', updated_at = datetime('now') WHERE id IN (${placeholders})`)
              .bind(...chunk)
          );
        } else if (action === 'approve_live') {
          stmts.push(
            db
              .prepare(
                `UPDATE products SET is_demo = 0, status = 'published', updated_at = datetime('now') WHERE id IN (${placeholders})`
              )
              .bind(...chunk)
          );
        } else if (action === 'delete') {
          stmts.push(db.prepare(`DELETE FROM products WHERE id IN (${placeholders})`).bind(...chunk));
        }
      }

      if (stmts.length > 0) {
        await db.batch(stmts);
      }

      await logActivity(db, auth.user.id, auth.user.name, `bulk_${action}`, 'product', ids.join(','), `${ids.length} products`);
      return jsonResponse({ success: true });
    }

    if (method === 'POST' && pathname === '/api/admin/products') {
      const auth = await authenticateAdminRequest(request, env, db, 'products:manage');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const name = String(b.name || '').trim();
      const sku = String(b.sku || '').trim();
      if (!name || !sku) {
        return jsonResponse({ error: 'Product name and SKU are required.' }, 400);
      }

      const skuExists = await db.prepare('SELECT id FROM products WHERE LOWER(sku) = LOWER(?)').bind(sku).first();
      if (skuExists) {
        return jsonResponse({ error: 'A product with this SKU already exists.' }, 400);
      }

      const baseSlug = slugify(String(b.slug || name));
      const slugExists = await db.prepare('SELECT id FROM products WHERE slug = ?').bind(baseSlug).first();
      const slug = slugExists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

      const regularPrice = Number(b.regular_price);
      const salePrice =
        b.sale_price !== null && b.sale_price !== '' && b.sale_price !== undefined ? Number(b.sale_price) : null;
      if (Number.isNaN(regularPrice) || regularPrice < 0) {
        return jsonResponse({ error: 'Valid regular price is required.' }, 400);
      }
      if (salePrice !== null && (Number.isNaN(salePrice) || salePrice < 0)) {
        return jsonResponse({ error: 'Invalid sale price.' }, 400);
      }

      const imagesInput: string[] = Array.isArray(b.images) ? (b.images as string[]).filter(Boolean) : [];
      const mainImage = String(b.main_image || imagesInput[0] || '');
      const status = ['published', 'draft', 'hidden'].includes(String(b.status))
        ? (String(b.status) as Product['status'])
        : 'published';

      const info = await db
        .prepare(`
          INSERT INTO products (
            name, slug, sku, category_id, short_description, full_description,
            regular_price, sale_price, stock_quantity, low_stock_threshold, status,
            is_featured, is_new_arrival, is_best_seller, is_demo, main_image,
            specifications_json, dimensions, materials, care_info, tags_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          name,
          slug,
          sku,
          b.category_id ? Number(b.category_id) : null,
          String(b.short_description || ''),
          String(b.full_description || ''),
          regularPrice,
          salePrice,
          Math.max(0, Math.floor(Number(b.stock_quantity) || 0)),
          Math.max(0, Math.floor(Number(b.low_stock_threshold) || 5)),
          status,
          b.is_featured ? 1 : 0,
          b.is_new_arrival ? 1 : 0,
          b.is_best_seller ? 1 : 0,
          b.is_demo ? 1 : 0,
          mainImage,
          JSON.stringify(Array.isArray(b.specifications) ? b.specifications : []),
          String(b.dimensions || ''),
          String(b.materials || ''),
          String(b.care_info || ''),
          JSON.stringify(Array.isArray(b.tags) ? b.tags : [])
        )
        .run();

      const productId = Number(info.meta.last_row_id);
      const subStmts: D1PreparedStatement[] = [];
      const allImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;

      allImages.forEach((url, idx) => {
        subStmts.push(
          db
            .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
            .bind(productId, url, idx, idx === 0 ? 1 : 0)
        );
      });

      if (Array.isArray(b.variants)) {
        for (const v of b.variants as Array<Record<string, unknown>>) {
          if (v.option_value) {
            subStmts.push(
              db
                .prepare(
                  'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
                )
                .bind(
                  productId,
                  String(v.name || 'Option'),
                  String(v.option_value),
                  Number(v.price_delta) || 0,
                  Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
                  String(v.sku_suffix || '')
                )
            );
          }
        }
      }

      if (subStmts.length > 0) {
        await db.batch(subStmts);
      }

      await logActivity(db, auth.user.id, auth.user.name, 'product_created', 'product', String(productId), `${name} (${sku})`);
      const createdRow = await db
        .prepare(
          'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?'
        )
        .bind(productId)
        .first<Record<string, unknown>>();

      if (!createdRow) return jsonResponse({ error: 'Product created but not found.' }, 500);
      return jsonResponse(await hydrateProduct(db, createdRow), 201);
    }

    const dupProductMatch = pathname.match(/^\/api\/admin\/products\/(\d+)\/duplicate$/);
    if (method === 'POST' && dupProductMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'products:manage');
      if ('error' in auth) return auth.error;

      const id = Number(dupProductMatch[1]);
      const existing = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<Record<string, unknown>>();
      if (!existing) return jsonResponse({ error: 'Product not found.' }, 404);

      const newSlug = `${String(existing.slug)}-copy-${Date.now().toString().slice(-4)}`;
      const newSku = `${String(existing.sku)}-C${Date.now().toString().slice(-3)}`;

      const info = await db
        .prepare(`
          INSERT INTO products (
            name, slug, sku, category_id, short_description, full_description,
            regular_price, sale_price, stock_quantity, low_stock_threshold, status,
            is_featured, is_new_arrival, is_best_seller, is_demo, main_image,
            specifications_json, dimensions, materials, care_info, tags_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          `${String(existing.name)} (Copy)`,
          newSlug,
          newSku,
          existing.category_id !== undefined ? (existing.category_id as number | null) : null,
          String(existing.short_description || ''),
          String(existing.full_description || ''),
          Number(existing.regular_price),
          existing.sale_price !== undefined ? (existing.sale_price as number | null) : null,
          Number(existing.stock_quantity || 0),
          Number(existing.low_stock_threshold ?? 5),
          Number(existing.is_featured || 0),
          Number(existing.is_new_arrival || 0),
          Number(existing.is_best_seller || 0),
          String(existing.main_image || ''),
          String(existing.specifications_json || '[]'),
          String(existing.dimensions || ''),
          String(existing.materials || ''),
          String(existing.care_info || ''),
          String(existing.tags_json || '[]')
        )
        .run();

      const newId = Number(info.meta.last_row_id);
      const [imgsRes, varsRes] = await db.batch([
        db.prepare('SELECT image_url, sort_order, is_primary FROM product_images WHERE product_id = ?').bind(id),
        db.prepare('SELECT name, option_value, price_delta, stock_quantity, sku_suffix FROM product_variants WHERE product_id = ?').bind(id),
      ]);

      const subStmts: D1PreparedStatement[] = [];
      for (const im of (imgsRes.results || []) as Array<Record<string, unknown>>) {
        subStmts.push(
          db
            .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
            .bind(newId, String(im.image_url), Number(im.sort_order || 0), Number(im.is_primary || 0))
        );
      }
      for (const v of (varsRes.results || []) as Array<Record<string, unknown>>) {
        subStmts.push(
          db
            .prepare(
              'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .bind(
              newId,
              String(v.name),
              String(v.option_value),
              Number(v.price_delta || 0),
              Number(v.stock_quantity || 0),
              String(v.sku_suffix || '')
            )
        );
      }
      if (subStmts.length > 0) {
        await db.batch(subStmts);
      }

      await logActivity(db, auth.user.id, auth.user.name, 'product_duplicated', 'product', String(newId), `Duplicated from #${id}`);
      const row = await db
        .prepare(
          'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?'
        )
        .bind(newId)
        .first<Record<string, unknown>>();
      if (!row) return jsonResponse({ error: 'Duplicated product not found.' }, 500);
      return jsonResponse(await hydrateProduct(db, row), 201);
    }

    const productIdMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
    if (productIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'products:manage');
      if ('error' in auth) return auth.error;
      const id = Number(productIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Product not found.' }, 404);

        const b = await readJsonBody(request);
        const name = String(b.name ?? existing.name).trim();
        const sku = String(b.sku ?? existing.sku).trim();
        const slug = slugify(String(b.slug ?? existing.slug));

        const dupSku = await db.prepare('SELECT id FROM products WHERE LOWER(sku) = LOWER(?) AND id != ?').bind(sku, id).first();
        if (dupSku) return jsonResponse({ error: 'A product with this SKU already exists.' }, 400);
        const dupSlug = await db.prepare('SELECT id FROM products WHERE slug = ? AND id != ?').bind(slug, id).first();
        if (dupSlug) return jsonResponse({ error: 'A product with this slug already exists.' }, 400);

        const regularPrice = Number(b.regular_price ?? existing.regular_price);
        if (Number.isNaN(regularPrice) || regularPrice < 0) {
          return jsonResponse({ error: 'Valid regular price is required.' }, 400);
        }

        const salePrice =
          b.sale_price !== undefined
            ? b.sale_price !== null && b.sale_price !== ''
              ? Number(b.sale_price)
              : null
            : existing.sale_price !== undefined
            ? (existing.sale_price as number | null)
            : null;
        if (salePrice !== null && (Number.isNaN(salePrice) || salePrice < 0)) {
          return jsonResponse({ error: 'Invalid sale price.' }, 400);
        }

        const stockQty = Math.max(0, Math.floor(Number(b.stock_quantity ?? existing.stock_quantity)));
        const prevStock = Number(existing.stock_quantity);
        const lowThreshold = Math.max(0, Math.floor(Number(b.low_stock_threshold ?? existing.low_stock_threshold)));
        const mainImage = String(b.main_image ?? existing.main_image ?? '');
        const imagesInput: string[] | null = Array.isArray(b.images) ? (b.images as string[]).filter(Boolean) : null;
        const categoryId =
          b.category_id !== undefined
            ? b.category_id
              ? Number(b.category_id)
              : null
            : existing.category_id !== undefined
            ? (existing.category_id as number | null)
            : null;
        const status = ['published', 'draft', 'hidden'].includes(String(b.status))
          ? String(b.status)
          : String(existing.status);

        const stmts: D1PreparedStatement[] = [
          db
            .prepare(`
              UPDATE products SET
                name = ?, slug = ?, sku = ?, category_id = ?, short_description = ?, full_description = ?,
                regular_price = ?, sale_price = ?, stock_quantity = ?, low_stock_threshold = ?, status = ?,
                is_featured = ?, is_new_arrival = ?, is_best_seller = ?, is_demo = ?, main_image = ?,
                specifications_json = ?, dimensions = ?, materials = ?, care_info = ?, tags_json = ?,
                updated_at = datetime('now')
              WHERE id = ?
            `)
            .bind(
              name,
              slug,
              sku,
              categoryId,
              String(b.short_description ?? existing.short_description ?? ''),
              String(b.full_description ?? existing.full_description ?? ''),
              regularPrice,
              salePrice,
              stockQty,
              lowThreshold,
              status,
              b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured || 0),
              b.is_new_arrival !== undefined ? (b.is_new_arrival ? 1 : 0) : Number(existing.is_new_arrival || 0),
              b.is_best_seller !== undefined ? (b.is_best_seller ? 1 : 0) : Number(existing.is_best_seller || 0),
              b.is_demo !== undefined ? (b.is_demo ? 1 : 0) : Number(existing.is_demo || 0),
              mainImage,
              b.specifications !== undefined
                ? JSON.stringify(b.specifications)
                : String(existing.specifications_json || '[]'),
              String(b.dimensions ?? existing.dimensions ?? ''),
              String(b.materials ?? existing.materials ?? ''),
              String(b.care_info ?? existing.care_info ?? ''),
              b.tags !== undefined ? JSON.stringify(b.tags) : String(existing.tags_json || '[]'),
              id
            ),
        ];

        if (imagesInput) {
          stmts.push(db.prepare('DELETE FROM product_images WHERE product_id = ?').bind(id));
          const allImages = mainImage ? [mainImage, ...imagesInput.filter((u) => u !== mainImage)] : imagesInput;
          allImages.forEach((url, idx) => {
            stmts.push(
              db
                .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
                .bind(id, url, idx, idx === 0 ? 1 : 0)
            );
          });
        }

        if (Array.isArray(b.variants)) {
          stmts.push(db.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(id));
          for (const v of b.variants as Array<Record<string, unknown>>) {
            if (v.option_value) {
              stmts.push(
                db
                  .prepare(
                    'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
                  )
                  .bind(
                    id,
                    String(v.name || 'Option'),
                    String(v.option_value),
                    Number(v.price_delta) || 0,
                    Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
                    String(v.sku_suffix || '')
                  )
              );
            }
          }
        }

        if (stockQty !== prevStock) {
          stmts.push(
            db
              .prepare(
                "INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, 'Product Edited', '', ?)"
              )
              .bind(id, stockQty - prevStock, prevStock, stockQty, auth.user.id || null)
          );
        }

        await db.batch(stmts);
        await logActivity(db, auth.user.id, auth.user.name, 'product_updated', 'product', String(id), `${name} (${sku})`);

        const row = await db
          .prepare(
            'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?'
          )
          .bind(id)
          .first<Record<string, unknown>>();
        if (!row) return jsonResponse({ error: 'Product not found after update.' }, 404);
        return jsonResponse(await hydrateProduct(db, row));
      }

      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, name, sku FROM products WHERE id = ?').bind(id).first<{ id: number; name: string; sku: string }>();
        if (!existing) return jsonResponse({ error: 'Product not found.' }, 404);
        await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
        await logActivity(db, auth.user.id, auth.user.name, 'product_deleted', 'product', String(id), `${existing.name} (${existing.sku})`);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN CATEGORIES MANAGEMENT
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/categories') {
      const auth = await authenticateAdminRequest(request, env, db);
      if ('error' in auth) return auth.error;
      const rows = await db
        .prepare(`
          SELECT c.*, COUNT(p.id) as product_count
          FROM categories c
          LEFT JOIN products p ON p.category_id = c.id
          GROUP BY c.id
          ORDER BY c.sort_order ASC, c.id ASC
        `)
        .all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'POST' && pathname === '/api/admin/categories') {
      const auth = await authenticateAdminRequest(request, env, db, 'categories:manage');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const name = String(b.name || '').trim();
      if (!name) return jsonResponse({ error: 'Category name is required.' }, 400);

      const baseSlug = slugify(String(b.slug || name));
      const dup = await db.prepare('SELECT id FROM categories WHERE slug = ?').bind(baseSlug).first();
      const slug = dup ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
      const isVisible = b.is_visible === false || b.is_visible === 0 || b.is_visible === '0' ? 0 : 1;
      const sortOrder = Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : 0;

      const res = await db
        .prepare('INSERT INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(name, slug, String(b.description || ''), String(b.image_url || ''), sortOrder, isVisible)
        .run();

      const catId = Number(res.meta.last_row_id);
      await logActivity(db, auth.user.id, auth.user.name, 'category_created', 'category', String(catId), name);
      const created = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(catId).first();
      return jsonResponse(created, 201);
    }

    const categoryIdMatch = pathname.match(/^\/api\/admin\/categories\/(\d+)$/);
    if (categoryIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'categories:manage');
      if ('error' in auth) return auth.error;
      const id = Number(categoryIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Category not found.' }, 404);

        const b = await readJsonBody(request);
        const name = String(b.name ?? existing.name).trim();
        if (!name) return jsonResponse({ error: 'Category name is required.' }, 400);
        const slug = slugify(String(b.slug ?? existing.slug));

        const dup = await db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?').bind(slug, id).first();
        if (dup) return jsonResponse({ error: 'Another category already uses this URL slug.' }, 400);

        const isVisible =
          b.is_visible !== undefined
            ? b.is_visible === false || b.is_visible === 0 || b.is_visible === '0'
              ? 0
              : 1
            : Number(existing.is_visible ?? 1);
        const sortOrder = Number.isFinite(Number(b.sort_order ?? existing.sort_order))
          ? Number(b.sort_order ?? existing.sort_order)
          : Number(existing.sort_order || 0);

        await db
          .prepare('UPDATE categories SET name = ?, slug = ?, description = ?, image_url = ?, sort_order = ?, is_visible = ? WHERE id = ?')
          .bind(
            name,
            slug,
            String(b.description ?? existing.description ?? ''),
            String(b.image_url ?? existing.image_url ?? ''),
            sortOrder,
            isVisible,
            id
          )
          .run();

        await logActivity(db, auth.user.id, auth.user.name, 'category_updated', 'category', String(id), name);
        return jsonResponse(await db.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first());
      }

      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, name FROM categories WHERE id = ?').bind(id).first<{ id: number; name: string }>();
        if (!existing) return jsonResponse({ error: 'Category not found.' }, 404);
        await db.batch([
          db.prepare('UPDATE products SET category_id = NULL WHERE category_id = ?').bind(id),
          db.prepare('DELETE FROM categories WHERE id = ?').bind(id),
        ]);
        await logActivity(db, auth.user.id, auth.user.name, 'category_deleted', 'category', String(id), existing.name);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN ORDERS MANAGEMENT
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/orders') {
      const auth = await authenticateAdminRequest(request, env, db, 'orders:manage');
      if ('error' in auth) return auth.error;

      const q = urlObj.searchParams;
      const search = q.get('search')?.trim() || '';
      const status = q.get('status');
      const paymentMethod = q.get('paymentMethod');
      const dateFrom = q.get('dateFrom');
      const dateTo = q.get('dateTo');

      const where: string[] = ['1=1'];
      const params: Array<string | number> = [];

      if (search) {
        where.push('(order_number LIKE ? OR customer_name LIKE ? OR phone LIKE ?)');
        const like = `%${search}%`;
        params.push(like, like, like);
      }
      if (status === 'incomplete') {
        where.push(
          "(order_status IN ('new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded') OR payment_status IN ('pending', 'pending_verification', 'rejected', 'refunded'))"
        );
      } else if (status && status !== 'all') {
        where.push('order_status = ?');
        params.push(status);
      }
      if (paymentMethod && paymentMethod !== 'all') {
        where.push('payment_method = ?');
        params.push(paymentMethod);
      }
      if (dateFrom) {
        where.push('substr(created_at, 1, 10) >= ?');
        params.push(dateFrom);
      }
      if (dateTo) {
        where.push('substr(created_at, 1, 10) <= ?');
        params.push(dateTo);
      }

      const rowsRes = await db
        .prepare(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY created_at DESC, id DESC`)
        .bind(...params)
        .all<Record<string, unknown>>();

      return jsonResponse(await hydrateOrders(db, rowsRes.results || []));
    }

    const orderPdfGetMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/pdf$/);
    if (method === 'GET' && orderPdfGetMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'orders:manage');
      if ('error' in auth) return auth.error;

      const id = Number(orderPdfGetMatch[1]);
      const row = await db
        .prepare('SELECT id, order_number FROM orders WHERE id = ?')
        .bind(id)
        .first<{ id: number; order_number: string }>();
      if (!row) return jsonResponse({ error: 'Order not found.' }, 404);

      const safeOrderNumber = row.order_number.replace(/[^A-Za-z0-9-_]/g, '');
      const filename = `13PlayX-Order-${safeOrderNumber}.pdf`;
      const media = await readMediaFromD1(db, `reports/${filename}`);
      if (!media) {
        return jsonResponse({ error: 'Stored PDF report not found for this order.' }, 404);
      }

      const body = media.bytes.buffer.slice(
        media.bytes.byteOffset,
        media.bytes.byteOffset + media.bytes.byteLength
      ) as ArrayBuffer;

      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-13PlayX-Runtime': 'cloudflare-pages-d1',
        },
      });
    }

    const orderIdMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)$/);
    if (orderIdMatch) {
      const id = Number(orderIdMatch[1]);

      if (method === 'PUT') {
        const auth = await authenticateAdminRequest(request, env, db, 'orders:manage');
        if ('error' in auth) return auth.error;

        const existing = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Order not found.' }, 404);

        const b = await readJsonBody(request);
        const rawStatus = String(b.order_status ?? existing.order_status) as OrderStatus;
        if (!ALLOWED_ORDER_STATUSES.includes(rawStatus)) {
          return jsonResponse({ error: 'Invalid order status.' }, 400);
        }

        let finalOrderStatus = rawStatus;
        let finalPaymentStatus = String(b.payment_status ?? existing.payment_status) as PaymentStatus;
        const internalNotes = String(b.internal_notes ?? existing.internal_notes ?? '');
        const shippingCarrier = String(b.shipping_carrier ?? existing.shipping_carrier ?? '').trim();
        const trackingCode = String(b.tracking_code ?? existing.tracking_code ?? '').trim();
        const trackingNote = String(b.tracking_note ?? existing.tracking_note ?? '').trim();
        const paymentAction = b.paymentAction as 'approve' | 'reject' | undefined;

        const stmts: D1PreparedStatement[] = [];
        const validActorId = auth.user.id > 0 ? auth.user.id : null;

        if (paymentAction === 'approve') {
          finalPaymentStatus = 'paid';
          if (['new', 'pending_payment', 'payment_pending_verification'].includes(finalOrderStatus)) {
            finalOrderStatus = 'paid';
          }
          stmts.push(
            db
              .prepare("UPDATE payments SET status = 'paid', verified_by = ?, verified_at = datetime('now') WHERE order_id = ?")
              .bind(validActorId, id)
          );
        } else if (paymentAction === 'reject') {
          finalPaymentStatus = 'rejected';
          finalOrderStatus = 'pending_payment';
          stmts.push(
            db
              .prepare("UPDATE payments SET status = 'rejected', verified_by = ?, verified_at = datetime('now') WHERE order_id = ?")
              .bind(validActorId, id)
          );
        }

        let stockDeductedFlag = Number(existing.stock_deducted || 0);
        if (['cancelled', 'refunded'].includes(finalOrderStatus) && stockDeductedFlag === 1) {
          const itemsRes = await db
            .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
            .bind(id)
            .all<{ product_id: number | null; quantity: number }>();

          for (const item of itemsRes.results || []) {
            if (item.product_id) {
              const prod = await db
                .prepare('SELECT stock_quantity FROM products WHERE id = ?')
                .bind(item.product_id)
                .first<{ stock_quantity: number }>();
              if (prod) {
                const newStock = prod.stock_quantity + item.quantity;
                stmts.push(
                  db
                    .prepare(
                      "UPDATE products SET stock_quantity = stock_quantity + ?, sales_count = MAX(0, sales_count - ?), updated_at = datetime('now') WHERE id = ?"
                    )
                    .bind(item.quantity, item.quantity, item.product_id),
                  db
                    .prepare(
                      'INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
                    )
                    .bind(
                      item.product_id,
                      item.quantity,
                      prod.stock_quantity,
                      newStock,
                      `Order ${finalOrderStatus}`,
                      String(existing.order_number),
                      validActorId
                    )
                );
              }
            }
          }
          stockDeductedFlag = 0;
        }

        const statusChanged = finalOrderStatus !== String(existing.order_status);
        const noteChanged = trackingNote !== String(existing.tracking_note || '');
        const carrierChanged =
          shippingCarrier !== String(existing.shipping_carrier || '') ||
          trackingCode !== String(existing.tracking_code || '');

        stmts.push(
          db
            .prepare(`
              UPDATE orders SET
                order_status = ?, payment_status = ?, internal_notes = ?,
                shipping_carrier = ?, tracking_code = ?, tracking_note = ?,
                stock_deducted = ?, updated_at = datetime('now')
              WHERE id = ?
            `)
            .bind(
              finalOrderStatus,
              finalPaymentStatus,
              internalNotes,
              shippingCarrier,
              trackingCode,
              trackingNote,
              stockDeductedFlag,
              id
            )
        );

        if (statusChanged || noteChanged || carrierChanged) {
          const autoParts: string[] = [];
          if (shippingCarrier) autoParts.push(shippingCarrier);
          if (trackingCode) autoParts.push(`#${trackingCode}`);
          const eventNote = trackingNote || autoParts.join(' / ');
          stmts.push(
            db
              .prepare('INSERT INTO order_tracking_events (order_id, status, note, actor_name) VALUES (?, ?, ?, ?)')
              .bind(id, finalOrderStatus, eventNote, auth.user.name)
          );
        }

        await db.batch(stmts);

        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          paymentAction ? `payment_${paymentAction}` : 'order_updated',
          'order',
          String(existing.order_number),
          `Status: ${finalOrderStatus}, Payment: ${finalPaymentStatus}${trackingCode ? `, Tracking: ${trackingCode}` : ''}`
        );

        const updatedRow = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!updatedRow) return jsonResponse({ error: 'Order not found.' }, 404);
        return jsonResponse(await hydrateOrder(db, updatedRow));
      }

      if (method === 'DELETE') {
        const auth = await authenticateAdminRequest(request, env, db);
        if ('error' in auth) return auth.error;
        if (auth.user.role !== 'super_admin') {
          return jsonResponse(
            { error: 'Only the store owner (Super Admin) can delete incomplete or test orders.' },
            403
          );
        }

        const existing = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'Order not found.' }, 404);

        const b = await readJsonBody(request);
        const confirmTestOrder = b.confirmTestOrder === true || urlObj.searchParams.get('test') === '1';
        const isIncomplete =
          ['new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded'].includes(
            String(existing.order_status)
          ) || ['pending', 'pending_verification', 'rejected', 'refunded'].includes(String(existing.payment_status));

        if (!isIncomplete && !confirmTestOrder) {
          return jsonResponse(
            { error: 'This order appears completed. Confirm it is a test order to delete it.' },
            400
          );
        }

        const stmts: D1PreparedStatement[] = [];
        const validActorId = auth.user.id > 0 ? auth.user.id : null;
        const orderNumber = String(existing.order_number);

        if (Number(existing.stock_deducted || 0) === 1) {
          const itemsRes = await db
            .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
            .bind(id)
            .all<{ product_id: number | null; quantity: number }>();

          for (const item of itemsRes.results || []) {
            if (item.product_id) {
              const prod = await db
                .prepare('SELECT stock_quantity FROM products WHERE id = ?')
                .bind(item.product_id)
                .first<{ stock_quantity: number }>();
              if (prod) {
                const newStock = prod.stock_quantity + item.quantity;
                stmts.push(
                  db
                    .prepare(
                      "UPDATE products SET stock_quantity = stock_quantity + ?, sales_count = MAX(0, sales_count - ?), updated_at = datetime('now') WHERE id = ?"
                    )
                    .bind(item.quantity, item.quantity, item.product_id),
                  db
                    .prepare(
                      "INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, 'Deleted Incomplete/Test Order', ?, ?)"
                    )
                    .bind(item.product_id, item.quantity, prod.stock_quantity, newStock, orderNumber, validActorId)
                );
              }
            }
          }
        }

        if (existing.coupon_code) {
          stmts.push(
            db
              .prepare('UPDATE coupons SET used_count = MAX(0, used_count - 1) WHERE code = ?')
              .bind(String(existing.coupon_code))
          );
        }
        if (existing.customer_id) {
          stmts.push(
            db
              .prepare(
                'UPDATE customers SET orders_count = MAX(0, orders_count - 1), total_spent = MAX(0, total_spent - ?) WHERE id = ?'
              )
              .bind(Number(existing.total_amount || 0), Number(existing.customer_id))
          );
        }

        stmts.push(db.prepare('DELETE FROM orders WHERE id = ?').bind(id));
        await db.batch(stmts);

        const safeOrderNumber = orderNumber.replace(/[^A-Za-z0-9-_]/g, '');
        await deleteMediaFromD1(db, `reports/13PlayX-Order-${safeOrderNumber}.pdf`);

        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          'order_deleted',
          'order',
          orderNumber,
          isIncomplete ? `Deleted incomplete order (${String(existing.order_status)})` : 'Deleted test order by Super Admin'
        );

        return jsonResponse({ success: true, deletedOrderNumber: orderNumber });
      }
    }

    // ==========================================
    // ADMIN CUSTOMERS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/customers') {
      const auth = await authenticateAdminRequest(request, env, db, 'customers:read');
      if ('error' in auth) return auth.error;
      const search = (urlObj.searchParams.get('search') || '').trim();
      let rowsRes;
      if (search) {
        const like = `%${search}%`;
        rowsRes = await db
          .prepare(
            'SELECT * FROM customers WHERE full_name LIKE ? OR phone LIKE ? OR whatsapp LIKE ? ORDER BY last_order_at DESC, id DESC'
          )
          .bind(like, like, like)
          .all();
      } else {
        rowsRes = await db.prepare('SELECT * FROM customers ORDER BY last_order_at DESC, id DESC').all();
      }
      return jsonResponse(rowsRes.results || []);
    }

    const customerIdMatch = pathname.match(/^\/api\/admin\/customers\/(\d+)$/);
    if (method === 'GET' && customerIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'customers:read');
      if ('error' in auth) return auth.error;
      const id = Number(customerIdMatch[1]);
      const customer = await db.prepare('SELECT * FROM customers WHERE id = ?').bind(id).first<Record<string, unknown>>();
      if (!customer) return jsonResponse({ error: 'Customer not found.' }, 404);
      const ordersRes = await db
        .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
        .bind(id)
        .all<Record<string, unknown>>();
      const orders = await hydrateOrders(db, ordersRes.results || []);
      return jsonResponse({ ...customer, orders });
    }

    // ==========================================
    // ADMIN INVENTORY
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/inventory') {
      const auth = await authenticateAdminRequest(request, env, db, 'inventory:manage');
      if ('error' in auth) return auth.error;

      const [productsRes, logsRes] = await db.batch([
        db.prepare(`
          SELECT p.id, p.name, p.sku, p.main_image, p.stock_quantity, p.low_stock_threshold, p.status, c.name as category_name
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          ORDER BY p.stock_quantity ASC, p.id ASC
        `),
        db.prepare(`
          SELECT l.*, p.name as product_name, p.sku as product_sku, u.name as actor_name
          FROM inventory_logs l
          LEFT JOIN products p ON p.id = l.product_id
          LEFT JOIN users u ON u.id = l.actor_id
          ORDER BY l.created_at DESC, l.id DESC
          LIMIT 50
        `),
      ]);
      return jsonResponse({ products: productsRes.results || [], logs: logsRes.results || [] });
    }

    if (method === 'POST' && pathname === '/api/admin/inventory/adjust') {
      const auth = await authenticateAdminRequest(request, env, db, 'inventory:manage');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const productId = Number(b.productId);
      const rawStock = Number(b.newStock);
      const reason = String(b.reason || 'Manual Adjustment').trim() || 'Manual Adjustment';
      const hasThreshold = b.lowStockThreshold !== undefined && b.lowStockThreshold !== '';
      const rawThreshold = hasThreshold ? Number(b.lowStockThreshold) : null;

      if (!Number.isInteger(productId) || productId <= 0) {
        return jsonResponse({ error: 'Valid product ID is required.' }, 400);
      }
      if (!Number.isFinite(rawStock) || rawStock < 0) {
        return jsonResponse({ error: 'Stock quantity must be zero or greater.' }, 400);
      }
      if (rawThreshold !== null && (!Number.isFinite(rawThreshold) || rawThreshold < 0)) {
        return jsonResponse({ error: 'Low stock threshold must be zero or greater.' }, 400);
      }

      const prod = await db
        .prepare('SELECT id, sku, stock_quantity, low_stock_threshold FROM products WHERE id = ?')
        .bind(productId)
        .first<{ id: number; sku: string; stock_quantity: number; low_stock_threshold: number }>();
      if (!prod) return jsonResponse({ error: 'Product not found.' }, 404);

      const newStock = Math.max(0, Math.floor(rawStock));
      const nextThreshold = rawThreshold !== null ? Math.floor(rawThreshold) : prod.low_stock_threshold;
      const delta = newStock - prod.stock_quantity;
      const validActorId = auth.user.id > 0 ? auth.user.id : null;

      const stmts: D1PreparedStatement[] = [
        db
          .prepare("UPDATE products SET stock_quantity = ?, low_stock_threshold = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(newStock, nextThreshold, productId),
      ];
      if (delta !== 0) {
        stmts.push(
          db
            .prepare(
              "INSERT INTO inventory_logs (product_id, change_amount, previous_stock, new_stock, reason, reference_id, actor_id) VALUES (?, ?, ?, ?, ?, '', ?)"
            )
            .bind(productId, delta, prod.stock_quantity, newStock, reason, validActorId)
        );
      }
      await db.batch(stmts);

      await logActivity(
        db,
        auth.user.id,
        auth.user.name,
        'inventory_adjusted',
        'product',
        String(productId),
        `${prod.sku}: ${prod.stock_quantity} -> ${newStock} (Alert: ${nextThreshold})`
      );
      return jsonResponse({ success: true, newStock, lowStockThreshold: nextThreshold });
    }

    // ==========================================
    // ADMIN HOMEPAGE BUILDER & CMS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/homepage') {
      const auth = await authenticateAdminRequest(request, env, db, 'homepage:manage');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC').all<Record<string, unknown>>();
      return jsonResponse((rows.results || []).map(hydrateHomepageSection));
    }

    if (method === 'PUT' && pathname === '/api/admin/homepage') {
      const auth = await authenticateAdminRequest(request, env, db, 'homepage:manage');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const sections = Array.isArray(b.sections) ? (b.sections as Array<Record<string, unknown>>) : [];
      const stmts = sections.map((sec, index) =>
        db
          .prepare(`
            UPDATE homepage_sections
            SET title = ?, subtitle = ?, content_json = ?, sort_order = ?, is_visible = ?, updated_at = datetime('now')
            WHERE section_key = ?
          `)
          .bind(
            String(sec.title || ''),
            String(sec.subtitle || ''),
            JSON.stringify(sec.content || {}),
            Number(sec.sort_order ?? index + 1),
            sec.is_visible ? 1 : 0,
            String(sec.section_key || '')
          )
      );
      if (stmts.length > 0) {
        await db.batch(stmts);
      }

      await logActivity(db, auth.user.id, auth.user.name, 'homepage_updated', 'homepage', 'layout', 'Updated homepage sections');
      const rows = await db.prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC').all<Record<string, unknown>>();
      return jsonResponse((rows.results || []).map(hydrateHomepageSection));
    }

    if (method === 'GET' && pathname === '/api/admin/cms') {
      const auth = await authenticateAdminRequest(request, env, db, 'cms:manage');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM cms_pages ORDER BY slug ASC').all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'PUT' && pathname.startsWith('/api/admin/cms/')) {
      const auth = await authenticateAdminRequest(request, env, db, 'cms:manage');
      if ('error' in auth) return auth.error;
      const slug = slugify(decodeURIComponent(pathname.slice('/api/admin/cms/'.length)));
      const b = await readJsonBody(request);
      const title = String(b.title || '').trim();
      if (!title) return jsonResponse({ error: 'Page title is required.' }, 400);

      await db
        .prepare(`
          INSERT INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url, updated_at)
          VALUES (?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(slug) DO UPDATE SET
            title = excluded.title,
            subtitle = excluded.subtitle,
            body_markdown = excluded.body_markdown,
            hero_image_url = excluded.hero_image_url,
            updated_at = datetime('now')
        `)
        .bind(slug, title, String(b.subtitle || '').trim(), String(b.body_markdown || ''), String(b.hero_image_url || ''))
        .run();

      await logActivity(db, auth.user.id, auth.user.name, 'cms_updated', 'cms_page', slug, title);
      return jsonResponse(await db.prepare('SELECT * FROM cms_pages WHERE slug = ?').bind(slug).first());
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/cms/')) {
      const auth = await authenticateAdminRequest(request, env, db, 'cms:manage');
      if ('error' in auth) return auth.error;
      const slug = slugify(decodeURIComponent(pathname.slice('/api/admin/cms/'.length)));
      const protectedSlugs = new Set(['about-us', 'contact-us', 'privacy-policy', 'terms-conditions', 'shipping-policy', 'return-policy']);
      if (protectedSlugs.has(slug)) {
        return jsonResponse({ error: 'Core storefront policy pages cannot be deleted.' }, 400);
      }
      const existing = await db.prepare('SELECT slug, title FROM cms_pages WHERE slug = ?').bind(slug).first<{ slug: string; title: string }>();
      if (!existing) {
        return jsonResponse({ error: 'CMS page not found.' }, 404);
      }
      await db.prepare('DELETE FROM cms_pages WHERE slug = ?').bind(slug).run();
      await logActivity(db, auth.user.id, auth.user.name, 'cms_deleted', 'cms_page', slug, existing.title || slug);
      return jsonResponse({ ok: true, slug });
    }

    // ==========================================
    // ADMIN COUPONS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/coupons') {
      const auth = await authenticateAdminRequest(request, env, db, 'coupons:manage');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM coupons ORDER BY created_at DESC, id DESC').all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'POST' && pathname === '/api/admin/coupons') {
      const auth = await authenticateAdminRequest(request, env, db, 'coupons:manage');
      if ('error' in auth) return auth.error;

      try {
        const b = await readJsonBody(request);
        const parsed = await parseCouponInput(db, b);
        const dup = await db.prepare('SELECT id FROM coupons WHERE UPPER(code) = ?').bind(parsed.code).first();
        if (dup) {
          return jsonResponse({ error: `Coupon code "${parsed.code}" already exists.` }, 400);
        }

        const res = await db
          .prepare(`
            INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_uses, starts_at, expires_at, category_id, product_id, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .bind(
            parsed.code,
            parsed.discountType,
            parsed.discountValue,
            parsed.minOrderAmount,
            parsed.maxUses,
            parsed.startsAt,
            parsed.expiresAt,
            parsed.categoryId,
            parsed.productId,
            parsed.isActive
          )
          .run();

        await logActivity(
          db,
          auth.user.id,
          auth.user.name,
          'coupon_created',
          'coupon',
          parsed.code,
          `${parsed.discountValue} (${parsed.discountType})`
        );
        return jsonResponse(await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(Number(res.meta.last_row_id)).first(), 201);
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : 'Failed to create coupon.' }, 400);
      }
    }

    const couponIdMatch = pathname.match(/^\/api\/admin\/coupons\/(\d+)$/);
    if (couponIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'coupons:manage');
      if ('error' in auth) return auth.error;
      const id = Number(couponIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first<Coupon>();
        if (!existing) return jsonResponse({ error: 'Coupon not found.' }, 404);

        try {
          const b = await readJsonBody(request);
          const parsed = await parseCouponInput(db, b, existing);
          const dup = await db
            .prepare('SELECT id FROM coupons WHERE UPPER(code) = ? AND id != ?')
            .bind(parsed.code, id)
            .first();
          if (dup) {
            return jsonResponse({ error: `Another coupon already uses code "${parsed.code}".` }, 400);
          }

          await db
            .prepare(`
              UPDATE coupons SET
                code = ?, discount_type = ?, discount_value = ?, min_order_amount = ?, max_uses = ?,
                starts_at = ?, expires_at = ?, category_id = ?, product_id = ?, is_active = ?
              WHERE id = ?
            `)
            .bind(
              parsed.code,
              parsed.discountType,
              parsed.discountValue,
              parsed.minOrderAmount,
              parsed.maxUses,
              parsed.startsAt,
              parsed.expiresAt,
              parsed.categoryId,
              parsed.productId,
              parsed.isActive,
              id
            )
            .run();

          await logActivity(db, auth.user.id, auth.user.name, 'coupon_updated', 'coupon', String(id), parsed.code);
          return jsonResponse(await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first());
        } catch (err) {
          return jsonResponse({ error: err instanceof Error ? err.message : 'Failed to update coupon.' }, 400);
        }
      }

      if (method === 'DELETE') {
        const existing = await db.prepare('SELECT id, code FROM coupons WHERE id = ?').bind(id).first<{ id: number; code: string }>();
        if (!existing) return jsonResponse({ error: 'Coupon not found.' }, 404);
        await db.prepare('DELETE FROM coupons WHERE id = ?').bind(id).run();
        await logActivity(db, auth.user.id, auth.user.name, 'coupon_deleted', 'coupon', String(id), existing.code);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN SETTINGS & NEWSLETTER
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/settings') {
      const auth = await authenticateAdminRequest(request, env, db, 'settings:manage');
      if ('error' in auth) return auth.error;
      return jsonResponse(await getStoreSettings(db));
    }

    if (method === 'PUT' && pathname === '/api/admin/settings') {
      const auth = await authenticateAdminRequest(request, env, db, 'settings:manage');
      if ('error' in auth) return auth.error;

      const current = await getStoreSettings(db);
      const incoming = (await readJsonBody(request)) as Partial<StoreSettings>;
      const rawPayment = { ...current.payment, ...(incoming.payment || {}) };

      if (rawPayment.instapayLink && !/^https?:\/\//i.test(rawPayment.instapayLink.trim())) {
        return jsonResponse({ error: 'InstaPay payment link must start with https:// or http://' }, 400);
      }
      if (
        rawPayment.instapayQrUrl &&
        !/^(https?:\/\/|\/uploads\/|\/assets\/)/i.test(rawPayment.instapayQrUrl.trim()) &&
        !SAFE_RASTER_DATA_IMAGE_RE.test(rawPayment.instapayQrUrl.trim())
      ) {
        return jsonResponse({ error: 'Invalid InstaPay QR image path or URL.' }, 400);
      }

      const merged: StoreSettings = {
        general: { ...current.general, ...(incoming.general || {}) },
        payment: rawPayment,
        shipping: {
          ...current.shipping,
          ...(incoming.shipping || {}),
          governorateRates: incoming.shipping?.governorateRates || current.shipping.governorateRates,
        },
        appearance: { ...current.appearance, ...(incoming.appearance || {}) },
        seo: { ...current.seo, ...(incoming.seo || {}) },
      };

      await db
        .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, datetime('now'))")
        .bind(JSON.stringify(merged))
        .run();

      await logActivity(
        db,
        auth.user.id,
        auth.user.name,
        'settings_updated',
        'settings',
        'store_settings',
        'Updated store settings'
      );
      return jsonResponse(merged);
    }

    if (method === 'GET' && pathname === '/api/admin/newsletter') {
      const auth = await authenticateAdminRequest(request, env, db, 'settings:manage');
      if ('error' in auth) return auth.error;
      const rows = await db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all();
      return jsonResponse(rows.results || []);
    }

    const newsletterIdMatch = pathname.match(/^\/api\/admin\/newsletter\/(\d+)$/);
    if (method === 'DELETE' && newsletterIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'settings:manage');
      if ('error' in auth) return auth.error;
      await db.prepare('DELETE FROM newsletter_subscribers WHERE id = ?').bind(Number(newsletterIdMatch[1])).run();
      return jsonResponse({ success: true });
    }

    // ==========================================
    // ADMIN USERS & ROLES
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/users') {
      const auth = await authenticateAdminRequest(request, env, db, 'users:manage');
      if ('error' in auth) return auth.error;
      const rows = await db
        .prepare('SELECT id, email, name, role, is_active, created_at, last_login_at FROM users ORDER BY id ASC')
        .all();
      return jsonResponse(rows.results || []);
    }

    if (method === 'POST' && pathname === '/api/admin/users') {
      const auth = await authenticateAdminRequest(request, env, db, 'users:manage');
      if ('error' in auth) return auth.error;

      const b = await readJsonBody(request);
      const email = String(b.email || '').trim().toLowerCase();
      const name = String(b.name || '').trim();
      const password = String(b.password || '');
      const role = String(b.role || 'admin') as AdminRole;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || password.length < 6) {
        return jsonResponse({ error: 'Name, valid email, and password (6+ chars) are required.' }, 400);
      }
      if (!ALLOWED_ROLES.includes(role)) {
        return jsonResponse({ error: 'Invalid role selected.' }, 400);
      }

      const dup = await db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').bind(email).first();
      if (dup) return jsonResponse({ error: 'A staff account with this email already exists.' }, 400);

      const hash = await hashPassword(password);
      const res = await db
        .prepare('INSERT INTO users (email, name, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)')
        .bind(email, name, hash, role)
        .run();

      const newId = Number(res.meta.last_row_id);
      await logActivity(db, auth.user.id, auth.user.name, 'staff_created', 'user', String(newId), `${email} (${role})`);
      return jsonResponse(
        await db.prepare('SELECT id, email, name, role, is_active, created_at, last_login_at FROM users WHERE id = ?').bind(newId).first(),
        201
      );
    }

    const userIdMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (userIdMatch) {
      const auth = await authenticateAdminRequest(request, env, db, 'users:manage');
      if ('error' in auth) return auth.error;
      const id = Number(userIdMatch[1]);

      if (method === 'PUT') {
        const existing = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<Record<string, unknown>>();
        if (!existing) return jsonResponse({ error: 'User not found.' }, 404);

        const b = await readJsonBody(request);
        const role = String(b.role ?? existing.role) as AdminRole;
        if (!ALLOWED_ROLES.includes(role)) {
          return jsonResponse({ error: 'Invalid role selected.' }, 400);
        }

        const isActive =
          b.is_active !== undefined
            ? b.is_active === false || b.is_active === 0 || b.is_active === '0'
              ? 0
              : 1
            : Number(existing.is_active ?? 1);
        const name = String(b.name ?? existing.name).trim();
        if (!name) return jsonResponse({ error: 'Staff name is required.' }, 400);

        if (String(existing.role) === 'super_admin' && (role !== 'super_admin' || isActive === 0)) {
          const otherSuper = await db
            .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin' AND is_active = 1 AND id != ?")
            .bind(id)
            .first<{ cnt: number }>();
          if ((otherSuper?.cnt || 0) === 0) {
            return jsonResponse({ error: 'At least one active Super Admin account must remain.' }, 400);
          }
        }

        const newPassword = b.password ? String(b.password) : '';
        if (newPassword) {
          if (newPassword.length < 6) {
            return jsonResponse({ error: 'Password must be at least 6 characters.' }, 400);
          }
          const hash = await hashPassword(newPassword);
          await db
            .prepare('UPDATE users SET name = ?, role = ?, is_active = ?, password_hash = ? WHERE id = ?')
            .bind(name, role, isActive, hash, id)
            .run();
        } else {
          await db
            .prepare('UPDATE users SET name = ?, role = ?, is_active = ? WHERE id = ?')
            .bind(name, role, isActive, id)
            .run();
        }

        await logActivity(db, auth.user.id, auth.user.name, 'staff_updated', 'user', String(id), `${name} (${role})`);
        return jsonResponse(
          await db.prepare('SELECT id, email, name, role, is_active, created_at, last_login_at FROM users WHERE id = ?').bind(id).first()
        );
      }

      if (method === 'DELETE') {
        if (auth.user.id === id) {
          return jsonResponse({ error: 'You cannot delete your own active session account.' }, 400);
        }
        const existing = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<{ id: number; email: string; role: string }>();
        if (!existing) return jsonResponse({ error: 'User not found.' }, 404);
        if (existing.role === 'super_admin') {
          const otherSuper = await db
            .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin' AND is_active = 1 AND id != ?")
            .bind(id)
            .first<{ cnt: number }>();
          if ((otherSuper?.cnt || 0) === 0) {
            return jsonResponse({ error: 'Cannot delete the only active Super Admin account.' }, 400);
          }
        }
        await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
        await logActivity(db, auth.user.id, auth.user.name, 'staff_deleted', 'user', String(id), existing.email);
        return jsonResponse({ success: true });
      }
    }

    // ==========================================
    // ADMIN REPORTS
    // ==========================================

    if (method === 'GET' && pathname === '/api/admin/reports') {
      const auth = await authenticateAdminRequest(request, env, db, 'reports:read');
      if ('error' in auth) return auth.error;

      const from = urlObj.searchParams.get('from') || '2000-01-01';
      const to = urlObj.searchParams.get('to') || '2099-12-31';

      const [salesRes, statusRes, paymentRes, topProductsRes, customersRes, inventoryRes] = await db.batch([
        db
          .prepare(`
            SELECT substr(created_at, 1, 10) as date,
                   COUNT(*) as orders_count,
                   COALESCE(SUM(subtotal), 0) as gross_subtotal,
                   COALESCE(SUM(discount_amount), 0) as total_discounts,
                   COALESCE(SUM(shipping_cost), 0) as total_shipping,
                   COALESCE(SUM(CASE WHEN order_status NOT IN ('cancelled', 'refunded') THEN total_amount ELSE 0 END), 0) as net_revenue
            FROM orders
            WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?
            GROUP BY substr(created_at, 1, 10)
            ORDER BY date DESC
          `)
          .bind(from, to),
        db
          .prepare(`
            SELECT order_status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as amount
            FROM orders
            WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?
            GROUP BY order_status
          `)
          .bind(from, to),
        db
          .prepare(`
            SELECT payment_method, payment_status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as amount
            FROM orders
            WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?
            GROUP BY payment_method, payment_status
          `)
          .bind(from, to),
        db
          .prepare(`
            SELECT oi.product_name, oi.product_sku, SUM(oi.quantity) as units_sold, COALESCE(SUM(oi.line_total), 0) as revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            WHERE substr(o.created_at, 1, 10) >= ? AND substr(o.created_at, 1, 10) <= ?
              AND o.order_status NOT IN ('cancelled', 'refunded')
            GROUP BY oi.product_name, oi.product_sku
            ORDER BY units_sold DESC
            LIMIT 20
          `)
          .bind(from, to),
        db.prepare(
          'SELECT full_name, phone, governorate, orders_count, total_spent, last_order_at FROM customers ORDER BY total_spent DESC LIMIT 50'
        ),
        db.prepare(`
          SELECT p.name, p.sku, COALESCE(c.name, '') as category_name, p.stock_quantity, p.low_stock_threshold, p.regular_price, p.sale_price, p.status
          FROM products p
          LEFT JOIN categories c ON c.id = p.category_id
          ORDER BY p.stock_quantity ASC
        `),
      ]);

      return jsonResponse({
        salesByDay: salesRes.results || [],
        ordersSummary: statusRes.results || [],
        paymentMethods: paymentRes.results || [],
        topProducts: topProductsRes.results || [],
        customersReport: customersRes.results || [],
        inventoryReport: inventoryRes.results || [],
      });
    }

    return jsonResponse({ error: `API route not found: ${method} ${pathname}` }, 404);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error.' },
      500
    );
  }
};
