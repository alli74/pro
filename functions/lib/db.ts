import type { StoreSettings } from './types';

const FIGURINE_IMAGES = {
  ahwaBoss: '/src/assets/images/fig_ahwa_boss_base_1796463557698.jpg',
  tanteDrama: '/src/assets/images/fig_tante_drama_base_1796463559280.jpg',
  taxiPhilosopher: '/src/assets/images/fig_taxi_philosopher_base_1796463560721.jpg',
  trendCreator: '/src/assets/images/fig_trend_creator_base_1796463561386.jpg',
  mamaShibshib: '/src/assets/images/fig_mama_shibshib_base_1796463562806.jpg',
  shaabiStar: '/src/assets/images/fig_shaabi_star_base_1796463563422.jpg',
  tarabDiva: '/assets/aistudio/Glamorous_Arab_Performer_Figurine_on_Speaker_Base_e5280e51.png',
} as const;

const KEYCHAIN_IMAGES = {
  batman: '/src/assets/images/keychain_batman_3d_1796422835121.jpg',
  spiderman: '/src/assets/images/keychain_spiderman_3d_1796422836090.jpg',
  ironman: '/src/assets/images/keychain_ironman_3d_1796422838001.jpg',
  deadpool: '/src/assets/images/keychain_deadpool_3d_1796422840802.jpg',
  hulk: '/src/assets/images/keychain_hulk_3d_1796422840730.jpg',
} as const;

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  general: {
    storeName: '13PlayX',
    logoUrl: '/assets/aistudio/image_f3d125c1.png',
    tagline: 'مجسمات بالصوت وميداليات 3D',
    description:
      'مجسمات مصرية بالصوت وميداليات 3D تُصنع خصيصًا.',
    email: 'support@13playx.com',
    phone: '01554941515',
    whatsapp: '201554941515',
    instagram: 'https://instagram.com',
    facebook: 'https://facebook.com',
    tiktok: 'https://tiktok.com',
  },
  payment: {
    instapayEnabled: true,
    instapayNumber: '01554941515',
    instapayAccountName: 'أحمد',
    instapayHandle: 'alii27.9@instapay',
    instapayLink: 'https://ipn.eg/S/alii27.9/instapay/2xMzRS',
    instapayQrUrl: '/assets/aistudio/photo_2026-11-29_12-15-59_3f97bcb6.jpg',
    whatsappEnabled: true,
    whatsappNumber: '201554941515',
  },
  shipping: {
    defaultCost: 75,
    freeShippingThreshold: 4000,
    deliveryEstimate: 'التوصيل خلال 8–10 أيام عمل (تُصنع خصيصًا)',
    governorateRates: {
      Cairo: 65,
      Giza: 65,
      Alexandria: 75,
      Qalyubia: 75,
      Sharqia: 85,
      Dakahlia: 85,
      Gharbia: 85,
      Monufia: 85,
      Beheira: 90,
      'Port Said': 90,
      Suez: 90,
      Ismailia: 90,
      Fayoum: 95,
      'Beni Suef': 95,
      Minya: 105,
      Assiut: 110,
      Sohag: 115,
      Qena: 120,
      Luxor: 125,
      Aswan: 130,
      'Red Sea': 135,
      'South Sinai': 140,
      Matrouh: 135,
    },
  },
  appearance: {
    accentColor: '#A8F000',
    defaultTheme: 'light',
    displayFont: 'Cairo',
    bodyFont: 'Cairo',
    showDemoNotice: false,
  },
  seo: {
    metaTitle: '13PlayX | مجسمات مصرية تريند بالصوت وميداليات 3D',
    metaDescription:
      'تسوق مجسمات الشخصيات المصرية الكوميدية بقاعدة خشبية صوتية وميداليات الأبطال ثلاثية الأبعاد من استوديو 13PlayX مع توصيل لجميع محافظات مصر.',
    ogImage: FIGURINE_IMAGES.trendCreator,
  },
};

let initPromise: Promise<void> | null = null;

export async function ensureDatabaseInitialized(db: D1Database): Promise<void> {
  if (!initPromise) {
    initPromise = runSchemaAndSeed(db).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

async function runSchemaAndSeed(db: D1Database): Promise<void> {
  // Fast check: if media_chunks and store_settings already exist and settings are seeded, skip DDL
  try {
    const existingCheck = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('store_settings', 'media_chunks')")
      .all<{ name: string }>();
    if ((existingCheck.results?.length || 0) === 2) {
      const hasSettings = await db
        .prepare("SELECT key FROM store_settings WHERE key = 'store_settings'")
        .first<{ key: string }>();
      if (hasSettings) {
        const migFlag = await db
          .prepare("SELECT key FROM store_settings WHERE key = 'catalog_seed_v4'")
          .first<{ key: string }>();
        if (!migFlag) {
          await migrateLegacyDemoCatalogInD1(db);
        }
        return;
      }
    }
  } catch {
    // Proceed to full schema initialization
  }

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'order_manager', 'product_manager')),
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_login_at TEXT
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_visible INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        sku TEXT NOT NULL UNIQUE,
        category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        short_description TEXT NOT NULL DEFAULT '',
        full_description TEXT NOT NULL DEFAULT '',
        regular_price REAL NOT NULL,
        sale_price REAL,
        stock_quantity INTEGER NOT NULL DEFAULT 0,
        low_stock_threshold INTEGER NOT NULL DEFAULT 5,
        status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft', 'hidden')),
        is_featured INTEGER NOT NULL DEFAULT 0,
        is_new_arrival INTEGER NOT NULL DEFAULT 0,
        is_best_seller INTEGER NOT NULL DEFAULT 0,
        is_demo INTEGER NOT NULL DEFAULT 0,
        main_image TEXT NOT NULL DEFAULT '',
        specifications_json TEXT NOT NULL DEFAULT '[]',
        dimensions TEXT NOT NULL DEFAULT '',
        materials TEXT NOT NULL DEFAULT '',
        care_info TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        sales_count INTEGER NOT NULL DEFAULT 0,
        views_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS product_images (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        image_url TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_primary INTEGER NOT NULL DEFAULT 0
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS product_variants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        option_value TEXT NOT NULL,
        price_delta REAL NOT NULL DEFAULT 0,
        stock_quantity INTEGER NOT NULL DEFAULT 0,
        sku_suffix TEXT NOT NULL DEFAULT ''
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        whatsapp TEXT NOT NULL DEFAULT '',
        governorate TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        orders_count INTEGER NOT NULL DEFAULT 0,
        total_spent REAL NOT NULL DEFAULT 0,
        last_order_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_number TEXT NOT NULL UNIQUE,
        customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
        customer_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        whatsapp TEXT NOT NULL DEFAULT '',
        governorate TEXT NOT NULL,
        city TEXT NOT NULL,
        address TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        subtotal REAL NOT NULL,
        discount_amount REAL NOT NULL DEFAULT 0,
        coupon_code TEXT,
        shipping_cost REAL NOT NULL DEFAULT 0,
        total_amount REAL NOT NULL,
        payment_method TEXT NOT NULL CHECK (payment_method IN ('instapay', 'whatsapp')),
        payment_plan TEXT NOT NULL DEFAULT 'deposit_50',
        amount_due_now REAL NOT NULL DEFAULT 0,
        payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'pending_verification', 'paid', 'rejected', 'refunded')),
        order_status TEXT NOT NULL DEFAULT 'new' CHECK (order_status IN ('new', 'pending_payment', 'payment_pending_verification', 'paid', 'processing', 'ready_for_shipping', 'shipped', 'delivered', 'cancelled', 'refunded')),
        transaction_ref TEXT,
        payment_proof_url TEXT,
        internal_notes TEXT NOT NULL DEFAULT '',
        shipping_carrier TEXT NOT NULL DEFAULT '',
        tracking_code TEXT NOT NULL DEFAULT '',
        tracking_note TEXT NOT NULL DEFAULT '',
        pdf_report_url TEXT NOT NULL DEFAULT '',
        stock_deducted INTEGER NOT NULL DEFAULT 0,
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS order_tracking_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        actor_name TEXT NOT NULL DEFAULT '13PlayX Studio',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
        product_name TEXT NOT NULL,
        product_sku TEXT NOT NULL,
        product_image TEXT NOT NULL DEFAULT '',
        variant_label TEXT NOT NULL DEFAULT '',
        unit_price REAL NOT NULL,
        quantity INTEGER NOT NULL,
        line_total REAL NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        method TEXT NOT NULL,
        amount REAL NOT NULL,
        transaction_ref TEXT,
        proof_url TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        verified_at TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS coupons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
        discount_value REAL NOT NULL,
        min_order_amount REAL NOT NULL DEFAULT 0,
        max_uses INTEGER,
        used_count INTEGER NOT NULL DEFAULT 0,
        starts_at TEXT,
        expires_at TEXT,
        category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS inventory_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        change_amount INTEGER NOT NULL,
        previous_stock INTEGER NOT NULL,
        new_stock INTEGER NOT NULL,
        reason TEXT NOT NULL,
        reference_id TEXT NOT NULL DEFAULT '',
        actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS store_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS homepage_sections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        section_key TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL DEFAULT '',
        subtitle TEXT NOT NULL DEFAULT '',
        content_json TEXT NOT NULL DEFAULT '{}',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_visible INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS cms_pages (
        slug TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        body_markdown TEXT NOT NULL DEFAULT '',
        hero_image_url TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        link TEXT NOT NULL DEFAULT '',
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        user_name TEXT NOT NULL DEFAULT 'System',
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS media_files (
        id TEXT PRIMARY KEY,
        folder TEXT NOT NULL,
        filename TEXT NOT NULL,
        content_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        chunk_count INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS media_chunks (
        file_id TEXT NOT NULL REFERENCES media_files(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL,
        data_b64 TEXT NOT NULL,
        PRIMARY KEY (file_id, chunk_index)
      )
    `),
  ]);

  await seedIfEmpty(db);
}

async function migrateLegacyDemoCatalogInD1(db: D1Database): Promise<void> {
  try {
    const legacy = await db
      .prepare(
        "SELECT COUNT(*) as cnt FROM products WHERE slug IN ('cyber-beast-mk-iv', 'mecha-guardian-aegis-7', 'pixel-monster-voxel-x')"
      )
      .first<{ cnt: number }>();

    if ((legacy?.cnt || 0) > 0) {
      await db.batch([
        db.prepare(
          "DELETE FROM products WHERE slug IN ('cyber-beast-mk-iv', 'mecha-guardian-aegis-7', 'pixel-monster-voxel-x')"
        ),
        db.prepare(
          "DELETE FROM categories WHERE slug IN ('mecha-armor', 'cyber-beasts', 'designer-vinyl', 'scale-vehicles')"
        ),
        db.prepare("DELETE FROM homepage_sections"),
      ]);
    }

    // Refine seeded v2 Egyptian comedy names only when still matching old v2 seeded titles
    await db.batch([
      db
        .prepare("UPDATE products SET name = 'المعلم سلطان', is_best_seller = 0 WHERE slug = 'el-meallem-sultan' AND name = 'المعلم سلطان — ملك الروقان'")
      ,
      db
        .prepare("UPDATE products SET name = 'طنط إنشراح' WHERE slug = 'tante-ensherah' AND name = 'طنط إنشراح — رادار العمارة'")
      ,
      db
        .prepare("UPDATE products SET name = 'الأسطى رضا' WHERE slug = 'el-osta-reda' AND name = 'الأسطى رضا — فيلسوف الطريق'")
      ,
      db
        .prepare("UPDATE products SET name = 'كيمو تريند' WHERE slug = 'kimo-trend' AND name = 'كيمو تريند — نجم السوشيال'")
      ,
      db
        .prepare("UPDATE products SET name = 'الحاجة سعاد' WHERE slug = 'sett-el-kol' AND name = 'ست الكل — بطلة الشبشب الطائر'")
      ,
      db
        .prepare("UPDATE products SET name = 'حمادة أبو الدهب' WHERE slug = 'el-nigm-el-shaabi' AND name = 'ولّعها يا فنان — نجم الفرح الشعبي'")
      ,
      db
        .prepare("UPDATE products SET name = 'نجمة الطرب' WHERE slug = 'tarab-star-edition' AND name = 'نجمة الطرب — إصدار الاستوديو الخاص'")
      ,
      db
        .prepare("UPDATE coupons SET min_order_amount = 300 WHERE code = 'PLAY10' AND min_order_amount = 900")
      ,
    ]);

    // Ensure keychains category, 5 hero keychains, and keychains homepage section exist idempotently
    await seedCatalogAndSections(db, true);

    await db.batch([
      db.prepare("UPDATE homepage_sections SET sort_order = 5 WHERE section_key = 'keychains_collection'"),
      db.prepare("UPDATE homepage_sections SET sort_order = 6 WHERE section_key = 'best_sellers' AND sort_order = 5"),
      db.prepare("UPDATE homepage_sections SET sort_order = 7 WHERE section_key = 'featured_products' AND sort_order = 6"),
      db.prepare("UPDATE homepage_sections SET sort_order = 8 WHERE section_key = 'why_13playx' AND sort_order = 7"),
      db.prepare("UPDATE homepage_sections SET sort_order = 9 WHERE section_key = 'newsletter' AND sort_order = 8"),
    ]);

    // Sync v2/v3 seeded product copy, materials, tags, and low_stock_threshold so AR & EN localization match localStoreSeed.ts verbatim
    await db.batch([
      db
        .prepare(
          "UPDATE products SET materials = ?, tags_json = ? WHERE slug = 'el-meallem-sultan' AND materials = 'ريزن عالي الجودة وقاعدة خشبية طبيعية'"
        )
        .bind(
          'ريزن مدهون يدويًا وقاعدة خشب طبيعي',
          JSON.stringify(['المعلم سلطان', 'كوميدي', 'شاي بالنعناع', 'هدية', 'تريند'])
        ),
      db
        .prepare(
          "UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'tante-ensherah' AND short_description = 'أشهر رد فعل مصري بالنظارة وفنجان القهوة مع قاعدة صوتية خشبية.'"
        )
        .bind(
          'أشهر رد فعل مصري بالنظارة وفنجان القهوة على قاعدة صوتية خشبية.',
          'طنط إنشراح بالقفطان الفيروزي المطرز والنظارة وفنجان القهوة وضحكة الدهشة الشهيرة. هدية مضمونة الضحك للمكتب أو البيت مع إمكانية تسجيل صوتك على القاعدة الخشبية.'
        ),
      db
        .prepare(
          "UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'el-osta-reda' AND short_description = 'حركة الإيد المصرية الشهيرة والسبحة على قاعدة سماعة خشبية.'"
        )
        .bind(
          'بالكاب ونظارة الأفياتور والسبحة وحركة الإيد المصرية الشهيرة.',
          'الأسطى رضا بالكاب ونظارة الأفياتور والسبحة وحركة «اصبر بس أفهمك» اللي كل مصر عارفاها. هدية تحفة لأصحابك وللمكتب بجودة تلوين استوديو وقاعدة صوتية قابلة للشحن.'
        ),
      db
        .prepare(
          "UPDATE products SET short_description = ?, full_description = ?, tags_json = ? WHERE slug = 'kimo-trend' AND short_description = 'إصدار 13PlayX بالهودي الأسود والليموني مع موبايل ورينج لايت.'"
        )
        .bind(
          'صانع المحتوى بالهودي الأسود والليموني والموبايل مع رينج لايت.',
          'كيمو تريند بهودي 13PlayX الأسود والليموني، السماعة حول الرقبة والموبايل بالرينج لايت. مثالي لمكاتب الجيمينج والستريمرز مع إمكانية إضافة صوتك أو تريندك المفضل.',
          JSON.stringify(['كيمو تريند', 'تيك توك', 'سوشيال ميديا', 'جيمينج', 'كوميدي'])
        ),
      db
        .prepare(
          "UPDATE products SET short_description = ?, full_description = ?, tags_json = ? WHERE slug = 'sett-el-kol' AND short_description = 'أشهر لقطة في كل بيت مصري بالشبشب الأحمر والنظرة الحاسمة.'"
        )
        .bind(
          'ست الكل في أشهر لقطة بالشبشب الأحمر والمريلة على قاعدة صوتية.',
          'الحاجة سعاد — أحلى هدية كوميدية لعيد الأم أو لإخواتك وصحابك! تفاصيل المريلة المطرزة والنظارة والشبشب الأحمر الشهير فوق قاعدة خشبية صوتية تسجّل عليها رسالتك أو أشهر جُملها.',
          JSON.stringify(['الحاجة سعاد', 'ست الكل', 'ماما', 'الشبشب', 'البيت المصري'])
        ),
      db
        .prepare(
          "UPDATE products SET short_description = ?, full_description = ?, tags_json = ? WHERE slug = 'el-nigm-el-shaabi' AND short_description = 'بدلة ذهبي لامعة ومايك ذهبي وضحكة تشغّل أي قاعدة.'"
        )
        .bind(
          'نجم الفرح الشعبي بالبدلة الذهبي اللامعة والمايك على قاعدة صوتية.',
          'حمادة أبو الدهب نجم الأفراح الشعبية بجاكيت الترتر الذهبي والمايك والسلسلة الفرعونية ووقفة المسرح. مزوّد بقاعدة خشبية بسماعة عالية النقاء لأشهر الإفيهات أو صوتك الخاص.',
          JSON.stringify(['حمادة أبو الدهب', 'فرح شعبي', 'تريند', 'كوميدي', 'مايك'])
        ),
      db.prepare("UPDATE products SET low_stock_threshold = 4 WHERE slug IN ('el-nigm-el-shaabi', 'tarab-star-edition') AND low_stock_threshold = 5"),
      db.prepare("UPDATE products SET low_stock_threshold = 8 WHERE slug IN ('batman-3d-keychain', 'spiderman-3d-keychain') AND low_stock_threshold = 5"),
      db.prepare("UPDATE products SET low_stock_threshold = 6 WHERE slug IN ('ironman-3d-keychain', 'deadpool-3d-keychain', 'hulk-3d-keychain') AND low_stock_threshold = 5"),
    ]);

    // Sync legacy v1/v2 CMS pages (and replace deleted promo_workshop_banner hero image) without touching custom edits
    await db.batch([
      db
        .prepare(
          `UPDATE cms_pages
           SET subtitle = ?, body_markdown = ?, hero_image_url = ?
           WHERE slug = 'about-us'
             AND (
               hero_image_url LIKE '%promo_workshop_banner%'
               OR subtitle LIKE '%بلاستيكية%'
               OR subtitle = 'مجسمات شخصيات مصرية كوميدية مصنوعة يدويًا بقاعدة صوتية مدمجة.'
             )`
        )
        .bind(
          'مجسمات شخصيات مصرية كوميدية بالصوت وميداليات 3D فاخرة.',
          `بدأت فكرة 13PlayX لتقديم هدايا ومجسمات مختلفة بروح مصرية خفيفة الدم وجودة استوديو عالية.\n\nكل مجسم يُصب ويُلوّن بعناية ويقف على قاعدة خشبية طبيعية مزوّدة بسماعة مدمجة يمكنك تشغيل إفيهات كوميدية عليها أو إضافة تسجيلك الصوتي الخاص، كما نوفر تشكيلة مميزة من الميداليات ثلاثية الأبعاد لأشهر الأبطال.\n\nنراجع كل قطعة قبل التغليف والشحن لضمان وصولها كهدية مثالية لجميع محافظات مصر.`,
          FIGURINE_IMAGES.trendCreator
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = ?
           WHERE slug = 'contact-us' AND body_markdown LIKE '%أو التوافر؟%'`
        )
        .bind(
          `هل لديك استفسار عن المقاسات أو إضافة صوتك الخاص أو حالة طلبك؟\n\nواتساب وهاتف: 01554941515\nالبريد الإلكتروني: support@13playx.com\nساعات العمل: من السبت إلى الخميس، من 10 صباحًا حتى 8 مساءً بتوقيت القاهرة.\n\nيرجى تجهيز رقم الطلب عند التواصل معنا حتى نتمكن من مساعدتك بأسرع وقت.`
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = ?
           WHERE slug = 'terms-conditions' AND body_markdown LIKE '%نموذج تجريبي%'`
        )
        .bind(
          `جميع الأسعار في متجر 13PlayX معروضة بالجنيه المصري. يبدأ تجهيز المجسمات المخصصة بالصوت بعد تأكيد ديبوزيت 50% أو كامل المبلغ عبر إنستاباي.\n\nيتم تحديث المخزون تلقائيًا مع كل طلب مؤكد.`
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = ?
           WHERE slug = 'return-policy' AND body_markdown LIKE '%نقص في الملحقات%'`
        )
        .bind(
          `يرجى فحص الطرد عند الاستلام. في حال وصول أي مجسم بتلف ناتج عن الشحن أو مشكلة في الصوت، تواصل معنا عبر واتساب (01554941515) خلال 48 ساعة مع صور واضحة ليتم استبدال القطعة فورًا.\n\nيشترط للاسترجاع أن يكون المنتج غير مستخدم وفي عبوته الأصلية.`
        ),
    ]);

    // Sync stale v1/v2 store_settings strings & remove broken hero_collectibles_showcase ogImage (preserving contact/payment/shipping customizations)
    const settingsRow = await db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'")
      .first<{ value_json: string }>();
    if (settingsRow?.value_json) {
      try {
        const parsed = JSON.parse(settingsRow.value_json) as Partial<StoreSettings>;
        let changed = false;
        const general = { ...DEFAULT_STORE_SETTINGS.general, ...(parsed.general || {}) };
        if (
          !general.tagline ||
          general.tagline === 'مجسمات وتصميمات ألعاب بجودة استوديو' ||
          general.tagline.includes('بلاستيك')
        ) {
          general.tagline = DEFAULT_STORE_SETTINGS.general.tagline;
          changed = true;
        }
        if (
          !general.description ||
          general.description.includes('بلاستيكية') ||
          general.description.includes('الميكا')
        ) {
          general.description = DEFAULT_STORE_SETTINGS.general.description;
          changed = true;
        }

        const appearance = { ...DEFAULT_STORE_SETTINGS.appearance, ...(parsed.appearance || {}) };
        if (appearance.showDemoNotice !== false) {
          appearance.showDemoNotice = false;
          changed = true;
        }

        const seo = { ...DEFAULT_STORE_SETTINGS.seo, ...(parsed.seo || {}) };
        if (
          !seo.metaTitle ||
          seo.metaTitle === '13PlayX | متجر المجسمات وتصميمات الألعاب' ||
          seo.metaTitle === '13PlayX | مجسمات شخصيات مصرية تريند كوميدي بالصوت'
        ) {
          seo.metaTitle = DEFAULT_STORE_SETTINGS.seo.metaTitle;
          changed = true;
        }
        if (
          !seo.metaDescription ||
          seo.metaDescription.includes('الميكا') ||
          seo.metaDescription.includes('بلاستيكية') ||
          seo.metaDescription ===
            'تسوق مجسمات الشخصيات المصرية الكوميدية والتريند المصنوعة يدويًا بقاعدة خشبية صوتية مدمجة من استوديو 13PlayX مع توصيل لجميع محافظات مصر.'
        ) {
          seo.metaDescription = DEFAULT_STORE_SETTINGS.seo.metaDescription;
          changed = true;
        }
        if (
          !seo.ogImage ||
          seo.ogImage.includes('hero_collectibles_showcase') ||
          seo.ogImage.includes('promo_workshop_banner')
        ) {
          seo.ogImage = DEFAULT_STORE_SETTINGS.seo.ogImage;
          changed = true;
        }

        if (changed) {
          const nextSettings: StoreSettings = {
            general,
            payment: { ...DEFAULT_STORE_SETTINGS.payment, ...(parsed.payment || {}) },
            shipping: {
              ...DEFAULT_STORE_SETTINGS.shipping,
              ...(parsed.shipping || {}),
              governorateRates: {
                ...DEFAULT_STORE_SETTINGS.shipping.governorateRates,
                ...(parsed.shipping?.governorateRates || {}),
              },
            },
            appearance,
            seo,
          };
          await db
            .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, datetime('now'))")
            .bind(JSON.stringify(nextSettings))
            .run();
        }
      } catch {
        // Leave existing settings intact on parse failure
      }
    }

    // Guard hero & promo_banner section images against deleted legacy placeholders
    const sectionsCheck = await db
      .prepare("SELECT section_key, content_json FROM homepage_sections WHERE section_key IN ('hero', 'promo_banner')")
      .all<{ section_key: string; content_json: string }>();
    for (const s of sectionsCheck.results || []) {
      if (
        s.content_json.includes('hero_collectibles_showcase') ||
        s.content_json.includes('promo_workshop_banner')
      ) {
        try {
          const c = JSON.parse(s.content_json) as Record<string, unknown>;
          c.imageUrl =
            s.section_key === 'hero' ? FIGURINE_IMAGES.tarabDiva : FIGURINE_IMAGES.trendCreator;
          await db
            .prepare("UPDATE homepage_sections SET content_json = ?, updated_at = datetime('now') WHERE section_key = ?")
            .bind(JSON.stringify(c), s.section_key)
            .run();
        } catch {
          // ignore malformed JSON
        }
      }
    }

    await db.batch([
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json) VALUES ('catalog_seed_v2', 'true')"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json) VALUES ('catalog_seed_v3', 'true')"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json) VALUES ('catalog_seed_v4', 'true')"),
    ]);
  } catch {
    // Non-fatal: keep serving existing records
  }
}

async function seedIfEmpty(db: D1Database): Promise<void> {
  const settingsRow = await db.prepare('SELECT COUNT(*) as cnt FROM store_settings').first<{ cnt: number }>();
  if ((settingsRow?.cnt || 0) === 0) {
    await db
      .prepare('INSERT OR IGNORE INTO store_settings (key, value_json) VALUES (?, ?)')
      .bind('store_settings', JSON.stringify(DEFAULT_STORE_SETTINGS))
      .run();
  }

  await seedCatalogAndSections(db, false);

  await db.batch([
    db.prepare("INSERT OR IGNORE INTO store_settings (key, value_json) VALUES ('catalog_seed_v2', 'true')"),
    db.prepare("INSERT OR IGNORE INTO store_settings (key, value_json) VALUES ('catalog_seed_v3', 'true')"),
    db.prepare("INSERT OR IGNORE INTO store_settings (key, value_json) VALUES ('catalog_seed_v4', 'true')"),
  ]);

  const cmsRow = await db.prepare('SELECT COUNT(*) as cnt FROM cms_pages').first<{ cnt: number }>();
  if ((cmsRow?.cnt || 0) === 0) {
    await db.batch([
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'about-us',
          'عن 13PlayX',
          'مجسمات مصرية بالصوت وميداليات 3D تُصنع خصيصًا.',
          `نقدم في 13PlayX مجسمات كوميدية مصرية بقاعدة خشبية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، مع ميداليات 3D للأبطال.\n\nكل قطعة تُصنع وتُراجع خصيصًا قبل التغليف والشحن لجميع محافظات مصر.`,
          FIGURINE_IMAGES.trendCreator
        ),
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'contact-us',
          'تواصل معنا',
          'دعم مباشر عبر واتساب والهاتف والبريد.',
          `واتساب وهاتف: 01554941515\nالبريد: support@13playx.com\nالمواعيد: السبت إلى الخميس (10 ص – 8 م).\n\nيرجى تجهيز رقم الطلب عند التواصل.`,
          ''
        ),
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'privacy-policy',
          'سياسة الخصوصية',
          'حماية بيانات طلباتك في 13PlayX.',
          `نجمع البيانات الضرورية لتجهيز وتوصيل طلبك فقط ولا نشاركها مع أي جهة خارجية.`,
          ''
        ),
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'terms-conditions',
          'الشروط والأحكام',
          'شروط الطلب والتأكيد.',
          `الأسعار بالجنيه المصري. يبدأ تصنيع القطع المخصصة بعد تأكيد ديبوزيت 50% أو كامل المبلغ.`,
          ''
        ),
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'shipping-policy',
          'سياسة الشحن والتوصيل',
          'تُصنع خصيصًا — التوصيل خلال 8 إلى 10 أيام عمل.',
          `تُصنع جميع منتجات 13PlayX خصيصًا عند الطلب، وتستغرق مدة التجهيز والتوصيل من 8 إلى 10 أيام عمل لجميع محافظات مصر بعد تأكيد الطلب.\n\nالطلبات التي تتجاوز 4,000 ج.م تحصل على شحن مجاني تلقائيًا.`,
          ''
        ),
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'return-policy',
          'سياسة الاستبدال والاسترجاع',
          'استبدال سريع في حال وجود تلف شحن.',
          `افحص الطرد عند الاستلام. في حال وجود تلف شحن أو مشكلة بالصوت، تواصل عبر واتساب (01554941515) خلال 48 ساعة مع صور واضحة للاستبدال الفوري.`,
          ''
        ),
    ]);
  }

  const couponRow = await db.prepare('SELECT COUNT(*) as cnt FROM coupons').first<{ cnt: number }>();
  if ((couponRow?.cnt || 0) === 0) {
    await db
      .prepare('INSERT OR IGNORE INTO coupons (code, discount_type, discount_value, min_order_amount, max_uses, is_active) VALUES (?, ?, ?, ?, ?, ?)')
      .bind('PLAY10', 'percentage', 10, 300, 100, 1)
      .run();
  }
}

async function seedCatalogAndSections(db: D1Database, forceInsert: boolean): Promise<void> {
  const catRow = await db.prepare('SELECT COUNT(*) as cnt FROM categories').first<{ cnt: number }>();
  if (forceInsert || (catRow?.cnt || 0) === 0) {
    await db.batch([
      db
        .prepare('INSERT OR IGNORE INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('نجوم الكوميديا', 'comedy-icons', 'شخصيات الشارع والقهوة بالصوت.', FIGURINE_IMAGES.ahwaBoss, 1, 1),
      db
        .prepare('INSERT OR IGNORE INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('البيت المصري', 'egyptian-home', 'لقطات البيت المصري بقاعدة صوتية.', FIGURINE_IMAGES.mamaShibshib, 2, 1),
      db
        .prepare('INSERT OR IGNORE INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('تريندات السوشيال', 'viral-trends', 'شخصيات التريند مع تسجيل صوتك.', FIGURINE_IMAGES.trendCreator, 3, 1),
      db
        .prepare('INSERT OR IGNORE INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('الطرب والفرح الشعبي', 'shaabi-tarab', 'نجوم الطرب والأفراح بسماعة مدمجة.', FIGURINE_IMAGES.shaabiStar, 4, 1),
      db
        .prepare('INSERT OR IGNORE INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('ميداليات', 'keychains', 'ميداليات 3D للأبطال الخارقين.', KEYCHAIN_IMAGES.batman, 5, 1),
    ]);
  }

  const prodRow = await db.prepare('SELECT COUNT(*) as cnt FROM products').first<{ cnt: number }>();
  if (forceInsert || (prodRow?.cnt || 0) === 0) {
    const catsRes = await db.prepare('SELECT id, slug FROM categories').all<{ id: number; slug: string }>();
    const catMap = new Map((catsRes.results || []).map((c) => [c.slug, c.id]));

    const catalogProducts = [
      {
        name: 'المعلم سلطان',
        slug: 'el-meallem-sultan',
        sku: '13PX-EG01',
        categoryId: catMap.get('comedy-icons') || null,
        shortDesc: 'مجسم القهوة البلدي بكوباية الشاي بالنعناع على قاعدة خشبية بسماعة.',
        fullDesc:
          'المعلم سلطان بالصديري النبيتي المطرز وشنبه العريض وكوباية الشاي بالنعناع. مصبوب من ريزن عالي الجودة ومدهون يدويًا فوق قاعدة خشبية صوتية بإفيهات جاهزة أو بتسجيلك الصوتي الخاص.',
        regularPrice: 1450,
        salePrice: 1190,
        stock: 22,
        lowStockThreshold: 5,
        featured: 1,
        newArrival: 1,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.ahwaBoss,
        specs: [
          { label: 'الارتفاع', value: '18 سم مع القاعدة' },
          { label: 'القاعدة', value: 'خشب زان بسماعة وزرار تشغيل' },
        ],
        dimensions: '18 × 10 سم',
        materials: 'ريزن مدهون يدويًا وقاعدة خشب طبيعي',
        careInfo: 'يُمسح بقطعة قماش جافة ناعمة.',
        tags: ['المعلم سلطان', 'كوميدي', 'شاي بالنعناع', 'هدية', 'تريند'],
        salesCount: 94,
        viewsCount: 680,
        variants: [
          { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة', price_delta: 0, stock_quantity: 14, sku_suffix: '-STD' },
          { name: 'الصوت', option_value: 'إضافة صوتك الخاص', price_delta: 200, stock_quantity: 8, sku_suffix: '-VOC' },
        ],
      },
      {
        name: 'طنط إنشراح',
        slug: 'tante-ensherah',
        sku: '13PX-EG02',
        categoryId: catMap.get('egyptian-home') || null,
        shortDesc: 'أشهر رد فعل مصري بالنظارة وفنجان القهوة على قاعدة صوتية خشبية.',
        fullDesc:
          'طنط إنشراح بالقفطان الفيروزي المطرز والنظارة وفنجان القهوة وضحكة الدهشة الشهيرة. هدية مضمونة الضحك للمكتب أو البيت مع إمكانية تسجيل صوتك على القاعدة الخشبية.',
        regularPrice: 1490,
        salePrice: 1250,
        stock: 19,
        lowStockThreshold: 5,
        featured: 0,
        newArrival: 1,
        bestSeller: 1,
        mainImage: FIGURINE_IMAGES.tanteDrama,
        specs: [
          { label: 'الارتفاع', value: '19 سم مع القاعدة' },
          { label: 'القاعدة', value: 'خشب طبيعي بسماعة مدمجة' },
        ],
        dimensions: '19 × 10 سم',
        materials: 'ريزن مدهون يدويًا وقاعدة خشب طبيعي',
        careInfo: 'يُنظف بفرشاة ناعمة أو قماش جاف.',
        tags: ['طنط إنشراح', 'كوميدي', 'البيت المصري', 'قهوة', 'تريند'],
        salesCount: 112,
        viewsCount: 820,
        variants: [
          { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة', price_delta: 0, stock_quantity: 12, sku_suffix: '-STD' },
          { name: 'الصوت', option_value: 'إضافة صوتك الخاص', price_delta: 200, stock_quantity: 7, sku_suffix: '-VOC' },
        ],
      },
      {
        name: 'الأسطى رضا',
        slug: 'el-osta-reda',
        sku: '13PX-EG03',
        categoryId: catMap.get('comedy-icons') || null,
        shortDesc: 'بالكاب ونظارة الأفياتور والسبحة وحركة الإيد المصرية الشهيرة.',
        fullDesc:
          'الأسطى رضا بالكاب ونظارة الأفياتور والسبحة وحركة «اصبر بس أفهمك» اللي كل مصر عارفاها. هدية تحفة لأصحابك وللمكتب بجودة تلوين استوديو وقاعدة صوتية قابلة للشحن.',
        regularPrice: 1390,
        salePrice: 1150,
        stock: 16,
        lowStockThreshold: 5,
        featured: 1,
        newArrival: 1,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.taxiPhilosopher,
        specs: [
          { label: 'الارتفاع', value: '19 سم مع القاعدة' },
          { label: 'القاعدة', value: 'سماعة خشبية شحن USB-C' },
        ],
        dimensions: '19 × 10 سم',
        materials: 'ريزن متين وقاعدة خشبية بسماعة',
        careInfo: 'يُحفظ بعيدًا عن الماء والحرارة المباشرة.',
        tags: ['الأسطى رضا', 'تريند', 'كوميدي', 'شارع مصري'],
        salesCount: 76,
        viewsCount: 540,
        variants: [
          { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة', price_delta: 0, stock_quantity: 10, sku_suffix: '-STD' },
          { name: 'الصوت', option_value: 'إضافة صوتك الخاص', price_delta: 200, stock_quantity: 6, sku_suffix: '-VOC' },
        ],
      },
      {
        name: 'كيمو تريند',
        slug: 'kimo-trend',
        sku: '13PX-EG04',
        categoryId: catMap.get('viral-trends') || null,
        shortDesc: 'صانع المحتوى بالهودي الأسود والليموني والموبايل مع رينج لايت.',
        fullDesc:
          'كيمو تريند بهودي 13PlayX الأسود والليموني، السماعة حول الرقبة والموبايل بالرينج لايت. مثالي لمكاتب الجيمينج والستريمرز مع إمكانية إضافة صوتك أو تريندك المفضل.',
        regularPrice: 1550,
        salePrice: 1290,
        stock: 25,
        lowStockThreshold: 5,
        featured: 0,
        newArrival: 1,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.trendCreator,
        specs: [
          { label: 'الارتفاع', value: '19.5 سم مع القاعدة' },
          { label: 'القاعدة', value: 'خشب طبيعي بسماعة مدمجة' },
        ],
        dimensions: '19.5 × 10 سم',
        materials: 'ريزن تشطيب مطفي وقاعدة خشب طبيعي',
        careInfo: 'يُمسح بقطعة قماش جافة خالية من الوبر.',
        tags: ['كيمو تريند', 'تيك توك', 'سوشيال ميديا', 'جيمينج', 'كوميدي'],
        salesCount: 88,
        viewsCount: 710,
        variants: [
          { name: 'الصوت', option_value: 'إفيهات تريند جاهزة', price_delta: 0, stock_quantity: 15, sku_suffix: '-STD' },
          { name: 'الصوت', option_value: 'إضافة صوتك الخاص', price_delta: 200, stock_quantity: 10, sku_suffix: '-VOC' },
        ],
      },
      {
        name: 'الحاجة سعاد',
        slug: 'sett-el-kol',
        sku: '13PX-EG05',
        categoryId: catMap.get('egyptian-home') || null,
        shortDesc: 'ست الكل في أشهر لقطة بالشبشب الأحمر والمريلة على قاعدة صوتية.',
        fullDesc:
          'الحاجة سعاد — أحلى هدية كوميدية لعيد الأم أو لإخواتك وصحابك! تفاصيل المريلة المطرزة والنظارة والشبشب الأحمر الشهير فوق قاعدة خشبية صوتية تسجّل عليها رسالتك أو أشهر جُملها.',
        regularPrice: 1450,
        salePrice: 1190,
        stock: 20,
        lowStockThreshold: 5,
        featured: 1,
        newArrival: 0,
        bestSeller: 1,
        mainImage: FIGURINE_IMAGES.mamaShibshib,
        specs: [
          { label: 'الارتفاع', value: '19 سم مع القاعدة' },
          { label: 'القاعدة', value: 'خشب زان بزرار نحاسي وسماعة' },
        ],
        dimensions: '19 × 10 سم',
        materials: 'ريزن مدهون يدويًا وقاعدة خشب طبيعي',
        careInfo: 'يُمسح بقطعة قماش جافة ناعمة.',
        tags: ['الحاجة سعاد', 'ست الكل', 'ماما', 'الشبشب', 'البيت المصري'],
        salesCount: 145,
        viewsCount: 980,
        variants: [
          { name: 'الصوت', option_value: 'إفيهات البيت المصري', price_delta: 0, stock_quantity: 12, sku_suffix: '-STD' },
          { name: 'الصوت', option_value: 'إضافة صوتك الخاص', price_delta: 200, stock_quantity: 8, sku_suffix: '-VOC' },
        ],
      },
      {
        name: 'حمادة أبو الدهب',
        slug: 'el-nigm-el-shaabi',
        sku: '13PX-EG06',
        categoryId: catMap.get('shaabi-tarab') || null,
        shortDesc: 'نجم الفرح الشعبي بالبدلة الذهبي اللامعة والمايك على قاعدة صوتية.',
        fullDesc:
          'حمادة أبو الدهب نجم الأفراح الشعبية بجاكيت الترتر الذهبي والمايك والسلسلة الفرعونية ووقفة المسرح. مزوّد بقاعدة خشبية بسماعة عالية النقاء لأشهر الإفيهات أو صوتك الخاص.',
        regularPrice: 1650,
        salePrice: 1390,
        stock: 14,
        lowStockThreshold: 4,
        featured: 0,
        newArrival: 0,
        bestSeller: 1,
        mainImage: FIGURINE_IMAGES.shaabiStar,
        specs: [
          { label: 'الارتفاع', value: '20 سم مع القاعدة' },
          { label: 'القاعدة', value: 'خشب طبيعي بسماعة مدمجة' },
        ],
        dimensions: '20 × 10.5 سم',
        materials: 'ريزن بلمسة ذهبية معدنية وقاعدة خشب طبيعي',
        careInfo: 'يُنظف بفرشاة جافة للحفاظ على لمعة الذهبي.',
        tags: ['حمادة أبو الدهب', 'فرح شعبي', 'تريند', 'كوميدي', 'مايك'],
        salesCount: 103,
        viewsCount: 740,
        variants: [
          { name: 'الصوت', option_value: 'إفيهات وأجواء فرح', price_delta: 0, stock_quantity: 9, sku_suffix: '-STD' },
          { name: 'الصوت', option_value: 'إضافة صوتك الخاص', price_delta: 200, stock_quantity: 5, sku_suffix: '-VOC' },
        ],
      },
      {
        name: 'نجمة الطرب',
        slug: 'tarab-star-edition',
        sku: '13PX-EG07',
        categoryId: catMap.get('shaabi-tarab') || null,
        shortDesc: 'إصدار الاستوديو الخاص بالقفطان الأبيض المطرز وقاعدة صوتية خشبية.',
        fullDesc:
          'الإصدار الرئيسي من استوديو 13PlayX بتفاصيل القفطان الأبيض والتطريز الذهبي والإكسسوارات والابتسامة اللامعة، يقف على قاعدة خشبية بسماعة مدمجة تتيح إضافة رسالتك الصوتية الخاصة.',
        regularPrice: 1890,
        salePrice: 1590,
        stock: 12,
        lowStockThreshold: 4,
        featured: 1,
        newArrival: 0,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.tarabDiva,
        specs: [
          { label: 'الارتفاع', value: '22 سم مع القاعدة' },
          { label: 'القاعدة', value: 'خشب بلوط بسماعة وزرار تشغيل' },
        ],
        dimensions: '22 × 11 سم',
        materials: 'ريزن ساتان فاخر وقاعدة خشب طبيعي',
        careInfo: 'يُمسح بقطعة قماش جافة ناعمة.',
        tags: ['نجمة الطرب', 'إصدار خاص', 'قاعدة صوتية', 'هدية فاخرة'],
        salesCount: 86,
        viewsCount: 910,
        variants: [
          { name: 'الصوت', option_value: 'إصدار الصوت الجاهز', price_delta: 0, stock_quantity: 7, sku_suffix: '-STD' },
          { name: 'الصوت', option_value: 'إضافة صوتك الخاص', price_delta: 200, stock_quantity: 5, sku_suffix: '-VOC' },
        ],
      },
      {
        name: 'ميدالية باتمان 3D',
        slug: 'batman-3d-keychain',
        sku: '13PX-KC01',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية باتمان مجسمة أسود مطفي مع ستراب سيليكون وشعار الخفاش.',
        fullDesc:
          'ميدالية باتمان ثلاثية الأبعاد بتفاصيل البدلة السوداء المطفية والحزام الذهبي وحلقة معدن متينة مع ستراب سيليكون مقاوم للقطع — مثالية لمفاتيح السيارة والشنط.',
        regularPrice: 220,
        salePrice: 165,
        stock: 45,
        lowStockThreshold: 8,
        featured: 0,
        newArrival: 0,
        bestSeller: 1,
        mainImage: KEYCHAIN_IMAGES.batman,
        specs: [
          { label: 'المقاس', value: '6.5 سم (المجسم)' },
          { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
        ],
        dimensions: '6.5 × 4.5 سم',
        materials: 'PVC ثلاثي الأبعاد + معدن مطلي غير قابل للصدأ',
        careInfo: 'تُمسح بقطعة قماش مبللة بلطف.',
        tags: ['ميدالية', 'باتمان', 'أبطال خارقين', 'هدية', 'مفاتيح'],
        salesCount: 164,
        viewsCount: 890,
        variants: [
          { name: 'الإصدار', option_value: 'حلقة معدنية فقط', price_delta: 0, stock_quantity: 20, sku_suffix: '-RING' },
          { name: 'الإصدار', option_value: 'مع ستراب سيليكون وجنش', price_delta: 35, stock_quantity: 25, sku_suffix: '-STRAP' },
        ],
      },
      {
        name: 'ميدالية سبايدر مان 3D',
        slug: 'spiderman-3d-keychain',
        sku: '13PX-KC02',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية سبايدر مان بوضعية إطلاق الشبكة وستراب أحمر منقوش.',
        fullDesc:
          'ميدالية سبايدر مان مجسمة بألوان أحمر وأزرق لامعة وتفاصيل شبكة بارزة مع جنش معدني أسود وستراب سيليكون أحمر أنيق للمفاتيح وحقائب الظهر.',
        regularPrice: 220,
        salePrice: 165,
        stock: 42,
        lowStockThreshold: 8,
        featured: 0,
        newArrival: 0,
        bestSeller: 0,
        mainImage: KEYCHAIN_IMAGES.spiderman,
        specs: [
          { label: 'المقاس', value: '6.5 سم (المجسم)' },
          { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
        ],
        dimensions: '6.5 × 5 سم',
        materials: 'PVC ثلاثي الأبعاد + جنش معدن أسود',
        careInfo: 'تُمسح بقطعة قماش مبللة بلطف.',
        tags: ['ميدالية', 'سبايدر مان', 'أبطال خارقين', 'هدية', 'مفاتيح'],
        salesCount: 152,
        viewsCount: 840,
        variants: [
          { name: 'الإصدار', option_value: 'حلقة معدنية فقط', price_delta: 0, stock_quantity: 18, sku_suffix: '-RING' },
          { name: 'الإصدار', option_value: 'مع ستراب سيليكون وجنش', price_delta: 35, stock_quantity: 24, sku_suffix: '-STRAP' },
        ],
      },
      {
        name: 'ميدالية آيرون مان 3D',
        slug: 'ironman-3d-keychain',
        sku: '13PX-KC03',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية آيرون مان بلمعة معدنية أحمر وذهبي مع حلقة وجنش ذهبي.',
        fullDesc:
          'ميدالية آيرون مان ثلاثية الأبعاد بتشطيب ميتاليك أحمر وذهبي فاخر وتفاصيل مفاعل الصدر، مزوّدة بحلقة وجنش بلون ذهبي مطفي وستراب سيليكون نبيتي.',
        regularPrice: 240,
        salePrice: 185,
        stock: 36,
        lowStockThreshold: 6,
        featured: 0,
        newArrival: 0,
        bestSeller: 0,
        mainImage: KEYCHAIN_IMAGES.ironman,
        specs: [
          { label: 'المقاس', value: '6.5 سم (المجسم)' },
          { label: 'الخامة', value: 'ريزن PVC ميتاليك + معدن ذهبي' },
        ],
        dimensions: '6.5 × 4 سم',
        materials: 'PVC بلمسة معدنية + معدن مطلي ذهبي',
        careInfo: 'تُمسح بقطعة قماش جافة للحفاظ على اللمعة.',
        tags: ['ميدالية', 'آيرون مان', 'مارفل', 'أبطال خارقين', 'مفاتيح'],
        salesCount: 118,
        viewsCount: 670,
        variants: [
          { name: 'الإصدار', option_value: 'حلقة معدنية فقط', price_delta: 0, stock_quantity: 16, sku_suffix: '-RING' },
          { name: 'الإصدار', option_value: 'مع ستراب سيليكون وجنش', price_delta: 35, stock_quantity: 20, sku_suffix: '-STRAP' },
        ],
      },
      {
        name: 'ميدالية ديدبول 3D',
        slug: 'deadpool-3d-keychain',
        sku: '13PX-KC04',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية ديدبول الكوميدية بالسيفين وحبل مضفّر أحمر وأسود.',
        fullDesc:
          'ميدالية ديدبول المجسمة بالغمزة الكوميدية والسيوف المتقاطعة على الظهر مع جنش معدن داكن وستراب مضفّر متين بلونين أحمر وأسود.',
        regularPrice: 230,
        salePrice: 175,
        stock: 38,
        lowStockThreshold: 6,
        featured: 0,
        newArrival: 0,
        bestSeller: 0,
        mainImage: KEYCHAIN_IMAGES.deadpool,
        specs: [
          { label: 'المقاس', value: '6.5 سم (المجسم)' },
          { label: 'الخامة', value: 'PVC مطفي + ستراب مضفّر' },
        ],
        dimensions: '6.5 × 4.5 سم',
        materials: 'PVC ثلاثي الأبعاد + معدن مضاد للصدأ',
        careInfo: 'تُمسح بقطعة قماش جافة أو مبللة خفيفًا.',
        tags: ['ميدالية', 'ديدبول', 'كوميدي', 'أبطال خارقين', 'مفاتيح'],
        salesCount: 131,
        viewsCount: 720,
        variants: [
          { name: 'الإصدار', option_value: 'حلقة معدنية فقط', price_delta: 0, stock_quantity: 16, sku_suffix: '-RING' },
          { name: 'الإصدار', option_value: 'مع ستراب مضفّر وجنش', price_delta: 35, stock_quantity: 22, sku_suffix: '-STRAP' },
        ],
      },
      {
        name: 'ميدالية هالك 3D',
        slug: 'hulk-3d-keychain',
        sku: '13PX-KC05',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية هالك المجسمة بوقفة القوة مع جنش معدن وستراب أخضر.',
        fullDesc:
          'ميدالية هالك ثلاثية الأبعاد بتفاصيل العضلات والألوان الزاهية مع حلقة وجنش معدن متين وستراب سيليكون أخضر غامق — هدية شبابية مميزة ومناسبة لمفاتيح العربية والشنط.',
        regularPrice: 220,
        salePrice: 165,
        stock: 34,
        lowStockThreshold: 6,
        featured: 0,
        newArrival: 0,
        bestSeller: 0,
        mainImage: KEYCHAIN_IMAGES.hulk,
        specs: [
          { label: 'المقاس', value: '6.5 سم (المجسم)' },
          { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
        ],
        dimensions: '6.5 × 5.5 سم',
        materials: 'PVC ثلاثي الأبعاد + جنش معدن داكن',
        careInfo: 'تُمسح بقطعة قماش مبللة بلطف.',
        tags: ['ميدالية', 'هالك', 'أبطال خارقين', 'هدية', 'مفاتيح'],
        salesCount: 96,
        viewsCount: 580,
        variants: [
          { name: 'الإصدار', option_value: 'حلقة معدنية فقط', price_delta: 0, stock_quantity: 14, sku_suffix: '-RING' },
          { name: 'الإصدار', option_value: 'مع ستراب سيليكون وجنش', price_delta: 35, stock_quantity: 20, sku_suffix: '-STRAP' },
        ],
      },
    ];

    for (const p of catalogProducts) {
      const info = await db
        .prepare(`
          INSERT OR IGNORE INTO products (
            name, slug, sku, category_id, short_description, full_description,
            regular_price, sale_price, stock_quantity, low_stock_threshold, status,
            is_featured, is_new_arrival, is_best_seller, is_demo, main_image,
            specifications_json, dimensions, materials, care_info, tags_json, sales_count, views_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          p.name,
          p.slug,
          p.sku,
          p.categoryId,
          p.shortDesc,
          p.fullDesc,
          p.regularPrice,
          p.salePrice,
          p.stock,
          p.lowStockThreshold,
          'published',
          p.featured,
          p.newArrival,
          p.bestSeller,
          0,
          p.mainImage,
          JSON.stringify(p.specs),
          p.dimensions,
          p.materials,
          p.careInfo,
          JSON.stringify(p.tags),
          p.salesCount,
          p.viewsCount
        )
        .run();

      if (!info.meta.changes) continue;

      const productId = Number(info.meta.last_row_id);
      const subStmts: D1PreparedStatement[] = [
        db
          .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
          .bind(productId, p.mainImage, 0, 1),
      ];
      p.variants.forEach((v) => {
        subStmts.push(
          db
            .prepare(
              'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .bind(productId, v.name, v.option_value, v.price_delta, v.stock_quantity, v.sku_suffix)
        );
      });
      await db.batch(subStmts);
    }
  }

  const secRow = await db.prepare('SELECT COUNT(*) as cnt FROM homepage_sections').first<{ cnt: number }>();
  if (forceInsert || (secRow?.cnt || 0) === 0) {
    await db.batch([
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(
          'hero',
          'مجسمات مصرية تتكلم بصوتك',
          'شخصيات كوميدية على قاعدة صوتية وميداليات 3D تُصنع خصيصًا.',
          JSON.stringify({
            imageUrl: FIGURINE_IMAGES.tarabDiva,
            primaryCtaLabel: 'تسوق المجسمات',
            primaryCtaLink: '/shop',
            secondaryCtaLabel: 'الأكثر مبيعًا',
            secondaryCtaLink: '/shop?sort=best_selling',
            kicker: '13PlayX Studio · تُصنع خصيصًا',
          }),
          1,
          1
        ),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('categories', 'الأقسام', '', JSON.stringify({ maxItems: 5 }), 2, 1),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('new_arrivals', 'وصل حديثًا', '', JSON.stringify({ maxItems: 4 }), 3, 1),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(
          'promo_banner',
          'سجّل صوتك أو إفيهك على أي مجسم',
          'استخدم كود PLAY10 لخصم 10% على أول طلب.',
          JSON.stringify({
            imageUrl: FIGURINE_IMAGES.trendCreator,
            ctaLabel: 'تصفح العروض',
            ctaLink: '/shop?onSale=true',
            badgeText: 'صناعة خاصة بالصوت',
            promoCode: 'PLAY10',
          }),
          4,
          1
        ),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('keychains_collection', 'ميداليات الأبطال 3D', '', JSON.stringify({ maxItems: 5 }), 5, 1),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('best_sellers', 'الأكثر مبيعًا', '', JSON.stringify({ maxItems: 4 }), 6, 1),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind('featured_products', 'إصدارات مختارة', '', JSON.stringify({ maxItems: 4 }), 7, 1),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(
          'why_13playx',
          'لماذا 13PlayX',
          '',
          JSON.stringify({
            items: [
              { title: 'شخصيات مصرية', description: 'تلوين يدوي وتفاصيل كوميدية.' },
              { title: 'قاعدة بالصوت', description: 'إفيهات جاهزة أو صوتك الخاص.' },
              { title: 'تُصنع خصيصًا لك', description: 'تجهيز وتوصيل خلال 8–10 أيام عمل.' },
              { title: 'طلب سهل', description: 'ديبوزيت 50% إنستاباي أو واتساب.' },
            ],
          }),
          8,
          1
        ),
      db
        .prepare('INSERT OR IGNORE INTO homepage_sections (section_key, title, subtitle, content_json, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(
          'newsletter',
          'تنبيهات الإصدارات الجديدة',
          'اشترك ليصلك كل جديد فور نزوله.',
          JSON.stringify({ placeholder: 'اكتب بريدك الإلكتروني', buttonLabel: 'اشترك' }),
          9,
          1
        ),
    ]);
  }
}
