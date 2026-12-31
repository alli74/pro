import type { StoreSettings } from './types';

const FIGURINE_IMAGES = {
  customBlankHero: '/src/assets/images/custom_figure_obsidian_gold_1797246602906.png',
  customBlankAngle: '/src/assets/images/custom_figure_pearl_sculpture_1797246605416.png',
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

const SAFI_IMAGES = [
  '/src/assets/images/product_safi_01.jpg',
  '/src/assets/images/product_safi_02.jpg',
  '/src/assets/images/product_safi_03.jpg',
  '/src/assets/images/product_safi_04.jpg',
  '/src/assets/images/product_safi_05.jpg',
  '/src/assets/images/product_safi_06.jpg',
] as const;

const SAMURAI_INCENSE_IMAGES = [
  '/assets/aistudio/01_Ecom_Hero_15deg_f31e521b.png',
  '/assets/aistudio/02_Ecom_Front_EyeLevel_17a9d9a7.png',
  '/assets/aistudio/03_Ecom_Right_15deg_9b9bd648.png',
  '/assets/aistudio/04_Ecom_Bottom_Logo_2bSAYS_5be46efb.png',
  '/assets/aistudio/05_Ecom_Detail_Samurai_Armor_043439d9.png',
  '/assets/aistudio/06_Ecom_Detail_Open_Hilt_244f4764.png',
] as const;

const DACHSHUND_HOLDER_IMAGES = [
  '/assets/aistudio/01_Main_Hero_With_HotDog_1200x1200_bfdaceaf.png',
  '/assets/aistudio/03_Empty_SideProfile_1200x1200_efdb447f.png',
  '/assets/aistudio/04_Empty_TopView_1200x1200_610fb464.png',
  '/assets/aistudio/05_Lifestyle_Dining_Table_1200x1200_c83c075d.png',
  '/assets/aistudio/06_Family_Friends_4Holders_1200x1200_6b06831d.png',
  '/assets/aistudio/08_Premium_Serving_Experience_1200x1200_46f444a6.png',
] as const;

const SPIDERMAN_POPCORN_IMAGES = [
  '/assets/aistudio/Gemini_Generated_Image_200ab598.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__1__6da9b63a.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__2__92244809.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__3__ad9f0777.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__4__bd8a477b.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__5__d0fef068.jpeg',
] as const;

const BATMAN_POPCORN_IMAGES = [
  '/assets/aistudio/Gemini_Generated_Image__7__8403d43a.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__8__2e2dd9d1.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__9__2aaed320.jpeg',
  '/assets/aistudio/Gemini_Generated_Image__11__3bdaf88b.jpeg',
] as const;

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  general: {
    storeName: '2b SAYS',
    logoUrl: '/assets/aistudio/image_e5ac2ea5.png',
    tagline: 'Toys & Games — مجسمات بالصوت وميداليات 3D',
    description:
      'استوديو 2b SAYS لمجسمات مصرية مرسومة يدويًا بالصوت وميداليات ثلاثية الأبعاد، تُصنع خصيصًا عند الطلب.',
    email: 'support@2bsays.com',
    phone: '01554941515',
    whatsapp: '201554941515',
    instagram: 'https://instagram.com',
    facebook: 'https://facebook.com',
    tiktok: 'https://tiktok.com',
  },
  payment: {
    instapayEnabled: false,
    instapayNumber: '01554941515',
    instapayAccountName: 'أحمد',
    instapayHandle: 'alii27.9@instapay',
    instapayLink: 'https://ipn.eg/S/alii27.9/instapay/2xMzRS',
    instapayQrUrl: '/assets/aistudio/photo_2026-11-29_12-15-59_3f97bcb6.jpg',
    whatsappEnabled: true,
    whatsappNumber: '201554941515',
  },
  shipping: {
    defaultCost: 97,
    freeShippingThreshold: 4000,
    deliveryEstimate: 'تُصنع خصيصًا وتُشحن عبر بوسطة (Bosta) خلال 8 إلى 10 أيام عمل',
    governorateRates: {
      Cairo: 97,
      Giza: 97,
      Alexandria: 102,
      Qalyubia: 110,
      Sharqia: 110,
      Dakahlia: 110,
      Gharbia: 110,
      Monufia: 110,
      Beheira: 110,
      'Kafr El Sheikh': 110,
      Damietta: 110,
      'Port Said': 110,
      Suez: 110,
      Ismailia: 110,
      Fayoum: 124,
      'Beni Suef': 124,
      Minya: 124,
      Assiut: 124,
      Sohag: 124,
      Qena: 124,
      Luxor: 124,
      Aswan: 124,
      'Red Sea': 124,
      Matrouh: 124,
      'South Sinai': 124,
      'North Sinai': 124,
      'New Valley': 124,
    },
  },
  appearance: {
    accentColor: '#EC4858',
    defaultTheme: 'light',
    displayFont: 'Poppins',
    bodyFont: 'Poppins',
    showDemoNotice: false,
  },
  seo: {
    metaTitle: '2b SAYS | مجسمات مصرية بالصوت وميداليات 3D',
    metaDescription:
      'مجسمات مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية وميداليات أبطال ثلاثية الأبعاد، تُصنع خصيصًا في استوديو 2b SAYS مع توصيل لجميع محافظات مصر.',
    ogImage: FIGURINE_IMAGES.customBlankHero,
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

async function ensureProductionSchemaUpgrades(db: D1Database): Promise<void> {
  const flag = await db
    .prepare("SELECT key FROM store_settings WHERE key = 'schema_v5_optimized'")
    .first<{ key: string }>()
    .catch(() => null);
  if (flag) return;

  // Idempotent column upgrades for existing D1 databases deployed before v5
  const alterStatements = [
    "ALTER TABLE products ADD COLUMN cost_price REAL NOT NULL DEFAULT 0",
    "ALTER TABLE customers ADD COLUMN returned_orders_count INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE customers ADD COLUMN segment TEXT NOT NULL DEFAULT 'normal'",
    "ALTER TABLE customers ADD COLUMN customer_note TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN payment_method_label TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN voice_status TEXT NOT NULL DEFAULT 'awaiting_audio'",
    "ALTER TABLE orders ADD COLUMN voice_note TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN cod_settled INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN cod_settled_at TEXT",
    "ALTER TABLE orders ADD COLUMN order_source TEXT NOT NULL DEFAULT 'storefront'",
    "ALTER TABLE orders ADD COLUMN whatsapp_logs_json TEXT NOT NULL DEFAULT '[]'",
  ];

  for (const sql of alterStatements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'other',
        amount REAL NOT NULL,
        expense_date TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_categories_visible_sort ON categories(is_visible, sort_order, id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_products_status_created ON products(status, created_at DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_products_category_status ON products(category_id, status)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_products_stock ON products(stock_quantity, status)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_products_sales ON products(sales_count DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images(product_id, is_primary DESC, sort_order ASC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_product_variants_product ON product_variants(product_id, id ASC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(order_status, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders(payment_status, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id, id ASC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items(product_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_order_tracking_order ON order_tracking_events(order_id, created_at DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_inventory_logs_created ON inventory_logs(created_at DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_inventory_logs_product ON inventory_logs(product_id, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_notifications_read_created ON notifications(is_read, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_customers_last_order ON customers(last_order_at DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_homepage_visible_sort ON homepage_sections(is_visible, sort_order, id)'),
    db.prepare(
      "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('schema_v5_optimized', 'true', datetime('now'))"
    ),
  ]);
}

async function ensureReviewsSchemaUpgrade(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS product_reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        customer_name TEXT NOT NULL,
        avatar_id TEXT NOT NULL DEFAULT 'avatar_leo',
        rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_reviews_product_status ON product_reviews(product_id, status, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_reviews_status_created ON product_reviews(status, created_at DESC)'),
  ]);
  try {
    await db.prepare("ALTER TABLE product_reviews ADD COLUMN avatar_id TEXT NOT NULL DEFAULT 'avatar_leo'").run();
  } catch {
    // Column already exists
  }
  await db
    .prepare(
      "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('reviews_schema_v2', 'true', datetime('now'))"
    )
    .run();
}

async function ensureFinanceSchemaUpgrade(db: D1Database): Promise<void> {
  const alterStatements = [
    "ALTER TABLE orders ADD COLUMN refunded_amount REAL NOT NULL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN refund_status TEXT NOT NULL DEFAULT 'none'",
    "ALTER TABLE orders ADD COLUMN refund_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN refunded_at TEXT",
    "ALTER TABLE orders ADD COLUMN payment_proof_hash TEXT",
    "ALTER TABLE orders ADD COLUMN duplicate_proof_warning TEXT",
    "ALTER TABLE orders ADD COLUMN invoice_ref TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN payment_verified_at TEXT",
    "ALTER TABLE orders ADD COLUMN fulfilled_at TEXT",
    "ALTER TABLE orders ADD COLUMN delivered_at TEXT",
    "ALTER TABLE orders ADD COLUMN inventory_returned INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE expenses ADD COLUMN idempotency_key TEXT",
    "ALTER TABLE expenses ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'paid'",
    "ALTER TABLE expenses ADD COLUMN supporting_doc_ref TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE expenses ADD COLUMN transaction_ref TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN session_revoked_at INTEGER NOT NULL DEFAULT 0",
  ];
  for (const sql of alterStatements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS journal_entries (
        id TEXT PRIMARY KEY,
        entry_number TEXT NOT NULL UNIQUE,
        transaction_date TEXT NOT NULL,
        posting_date TEXT NOT NULL,
        reference_number TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL,
        description_ar TEXT NOT NULL DEFAULT '',
        source_module TEXT NOT NULL DEFAULT 'manual',
        source_id TEXT NOT NULL DEFAULT '',
        source_key TEXT UNIQUE,
        currency TEXT NOT NULL DEFAULT 'EGP',
        status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'reversed')),
        reversed_by_entry_id TEXT,
        reverses_entry_id TEXT,
        created_by TEXT NOT NULL DEFAULT 'Admin',
        approved_by TEXT,
        total_debit REAL NOT NULL,
        total_credit REAL NOT NULL,
        lines_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS bank_reconciliation_matches (
        id TEXT PRIMARY KEY,
        account_code TEXT NOT NULL,
        journal_entry_id TEXT NOT NULL,
        entry_number TEXT NOT NULL DEFAULT '',
        statement_ref TEXT NOT NULL DEFAULT '',
        statement_date TEXT NOT NULL,
        matched_amount REAL NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        matched_by TEXT NOT NULL DEFAULT 'Admin',
        matched_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(account_code, journal_entry_id)
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS bank_statement_snapshots (
        account_code TEXT PRIMARY KEY,
        statement_date TEXT NOT NULL,
        statement_balance REAL NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        updated_by TEXT NOT NULL DEFAULT 'Admin',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_idempotency ON expenses(idempotency_key) WHERE idempotency_key IS NOT NULL'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_proof_hash ON orders(payment_proof_hash)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON journal_entries(transaction_date DESC, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_reconciliation_account ON bank_reconciliation_matches(account_code, statement_date DESC)'),
    db.prepare(
      "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('finance_schema_v4', 'true', datetime('now'))"
    ),
  ]);
}

async function ensureRbacSchemaUpgrade(db: D1Database): Promise<void> {
  const userAlters = [
    "ALTER TABLE users ADD COLUMN custom_role_id TEXT",
    "ALTER TABLE users ADD COLUMN permission_overrides_json TEXT NOT NULL DEFAULT '{\"granted\":[],\"revoked\":[]}'",
    "ALTER TABLE users ADD COLUMN session_revoked_at INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE expenses ADD COLUMN created_by_user_id INTEGER",
    "ALTER TABLE expenses ADD COLUMN created_by_name TEXT NOT NULL DEFAULT ''",
  ];
  for (const sql of userAlters) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS custom_roles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        name_ar TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        description_ar TEXT NOT NULL DEFAULT '',
        permissions_json TEXT NOT NULL DEFAULT '[]',
        is_system INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS security_audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        user_name TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        severity TEXT NOT NULL DEFAULT 'info',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_security_audit_logs_created ON security_audit_logs(created_at DESC, id DESC)'),
    db.prepare(
      "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('rbac_schema_v1', 'true', datetime('now'))"
    ),
  ]);
}

async function ensureRbacSchemaV2Upgrade(db: D1Database): Promise<void> {
  try {
    await db.prepare('ALTER TABLE custom_roles ADD COLUMN is_system INTEGER NOT NULL DEFAULT 0').run();
  } catch {
    // Column already exists
  }
  await db
    .prepare(
      "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('rbac_schema_v2', 'true', datetime('now'))"
    )
    .run();
}

async function ensureStartupFinanceSchemaUpgrade(db: D1Database): Promise<void> {
  const expenseAlters = [
    "ALTER TABLE expenses ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cash'",
    "ALTER TABLE expenses ADD COLUMN receipt_url TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE expenses ADD COLUMN related_order_id TEXT NOT NULL DEFAULT ''",
  ];
  for (const sql of expenseAlters) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS finance_incomes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'other_income',
        amount REAL NOT NULL,
        income_date TEXT NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'pending')),
        related_order_id TEXT NOT NULL DEFAULT '',
        receipt_url TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by_user_id INTEGER,
        created_by_name TEXT NOT NULL DEFAULT '',
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_finance_incomes_date ON finance_incomes(income_date DESC, id DESC)'),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_incomes_idempotency ON finance_incomes(idempotency_key) WHERE idempotency_key IS NOT NULL'),
    db.prepare(
      "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('startup_finance_v1', 'true', datetime('now'))"
    ),
  ]);
}

async function ensureBrandFullParityV3(db: D1Database): Promise<void> {
  try {
    const doneFlag = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'brand_full_parity_v3'")
      .first<{ key: string }>()
      .catch(() => null);
    if (doneFlag) return;

    const settingsRow = await db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'")
      .first<{ value_json: string }>();

    if (settingsRow?.value_json) {
      try {
        const parsed = JSON.parse(settingsRow.value_json) as Partial<StoreSettings>;
        const general = { ...DEFAULT_STORE_SETTINGS.general, ...(parsed.general || {}) };
        const shipping = {
          ...DEFAULT_STORE_SETTINGS.shipping,
          ...(parsed.shipping || {}),
          governorateRates: {
            ...DEFAULT_STORE_SETTINGS.shipping.governorateRates,
            ...(parsed.shipping?.governorateRates || {}),
          },
        };
        const appearance = { ...DEFAULT_STORE_SETTINGS.appearance, ...(parsed.appearance || {}) };
        const seo = { ...DEFAULT_STORE_SETTINGS.seo, ...(parsed.seo || {}) };
        let changed = false;

        if ((appearance.accentColor || '').toUpperCase() === '#A8F000') {
          appearance.accentColor = '#EC4858';
          changed = true;
        }
        if ((appearance.displayFont || '') === 'Cairo') {
          appearance.displayFont = 'Poppins';
          changed = true;
        }
        if ((appearance.bodyFont || '') === 'Cairo') {
          appearance.bodyFont = 'Poppins';
          changed = true;
        }
        if (general.description === 'استوديو 2b SAYS لمجسمات مصرية بالصوت وميداليات 3D تُصنع خصيصًا.') {
          general.description = DEFAULT_STORE_SETTINGS.general.description;
          changed = true;
        }
        if (shipping.deliveryEstimate === 'تُصنع خصيصًا وتُشحن عبر بوسطة (Bosta) خلال 8–10 أيام عمل') {
          shipping.deliveryEstimate = DEFAULT_STORE_SETTINGS.shipping.deliveryEstimate;
          changed = true;
        }
        if (seo.metaTitle === '2b SAYS | مجسمات مصرية تريند بالصوت وميداليات 3D') {
          seo.metaTitle = DEFAULT_STORE_SETTINGS.seo.metaTitle;
          changed = true;
        }
        if (
          seo.metaDescription ===
          'تسوق مجسمات الشخصيات المصرية الكوميدية بقاعدة خشبية صوتية وميداليات الأبطال ثلاثية الأبعاد من استوديو 2b SAYS مع توصيل لجميع محافظات مصر.'
        ) {
          seo.metaDescription = DEFAULT_STORE_SETTINGS.seo.metaDescription;
          changed = true;
        }

        if (changed) {
          const nextSettings: StoreSettings = {
            general,
            payment: { ...DEFAULT_STORE_SETTINGS.payment, ...(parsed.payment || {}) },
            shipping,
            appearance,
            seo,
          };
          await db
            .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, datetime('now'))")
            .bind(JSON.stringify(nextSettings))
            .run();
        }
      } catch {
        // Keep existing settings if JSON parse fails
      }
    }

    const statements: D1PreparedStatement[] = [
      // Homepage sections (match SEEDED_AR_SECTIONS in src/i18n.ts character-for-character)
      db
        .prepare(
          `UPDATE homepage_sections
           SET title = ?, subtitle = ?, content_json = ?, is_visible = 1, updated_at = datetime('now')
           WHERE section_key = 'hero' AND title = 'مجسمات مصرية تتكلم بصوتك'`
        )
        .bind(
          'اصنع مجسمك الخاص بالصوت الذي تختاره',
          'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي على واتساب، وسنصنعه خصيصًا لك.',
          JSON.stringify({
            imageUrl: FIGURINE_IMAGES.tarabDiva,
            primaryCtaLabel: 'أرسل صورتك وصوتك على واتساب',
            primaryCtaLink: 'whatsapp',
            secondaryCtaLabel: 'تصفح التشكيلة',
            secondaryCtaLink: '/shop',
            kicker: 'استوديو 2b SAYS للتصميم الخاص',
          })
        ),
      db
        .prepare(
          `UPDATE homepage_sections
           SET title = ?, subtitle = ?, content_json = ?, is_visible = 0, updated_at = datetime('now')
           WHERE section_key = 'promo_banner' AND title = 'سجّل صوتك أو إفيهك على أي مجسم'`
        )
        .bind(
          'أضف صوتك الخاص على أي مجسم',
          'استخدم كود PLAY10 عند الدفع لخصم 10% على أول طلب.',
          JSON.stringify({
            imageUrl: FIGURINE_IMAGES.trendCreator,
            ctaLabel: 'تصفح العروض',
            ctaLink: '/shop?onSale=true',
            badgeText: 'قاعدة بالصوت الخاص',
            promoCode: 'PLAY10',
          })
        ),
      db
        .prepare(
          `UPDATE homepage_sections
           SET content_json = ?, updated_at = datetime('now')
           WHERE section_key = 'why_13playx' AND content_json LIKE '%"title":"شخصيات مصرية"%'`
        )
        .bind(
          JSON.stringify({
            items: [
              { title: 'تفاصيل مرسومة يدويًا', description: 'شخصيات مصرية بلمسة كوميدية وتشطيب استوديو متقن.' },
              { title: 'قاعدة بلاستيكية بالصوت', description: 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص.' },
              { title: 'تُصنع خصيصًا لك', description: 'نجهز كل قطعة عند الطلب مع توصيل خلال 8 إلى 10 أيام عمل.' },
              { title: 'تأكيد ودفع سهل عبر واتساب', description: 'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.' },
            ],
          })
        ),
      db
        .prepare(
          `UPDATE homepage_sections
           SET subtitle = ?, content_json = ?, updated_at = datetime('now')
           WHERE section_key = 'newsletter' AND subtitle = 'اشترك ليصلك كل جديد فور نزوله.'`
        )
        .bind(
          'اشترك ليصلك إشعار فور طرح شخصيات جديدة.',
          JSON.stringify({ placeholder: 'أدخل بريدك الإلكتروني', buttonLabel: 'اشترك' })
        ),

      // Categories (match SEEDED_AR_CATEGORIES in src/i18n.ts)
      db
        .prepare("UPDATE categories SET description = ? WHERE slug = 'comedy-icons' AND description = 'شخصيات الشارع والقهوة بالصوت.'")
        .bind('شخصيات الشارع والقهوة المصرية بصوت مدمج.'),
      db
        .prepare("UPDATE categories SET description = ? WHERE slug = 'egyptian-home' AND description = 'لقطات البيت المصري بقاعدة صوتية.'")
        .bind('مواقف ولقطات لا تُنسى من قلب البيت المصري.'),
      db
        .prepare("UPDATE categories SET description = ? WHERE slug = 'viral-trends' AND description = 'شخصيات التريند مع تسجيل صوتك.'")
        .bind('شخصيات التريند وصنّاع المحتوى بلمسة كوميدية.'),
      db
        .prepare("UPDATE categories SET name = 'الطرب والأفراح', description = ? WHERE slug = 'shaabi-tarab' AND (name = 'الطرب والفرح الشعبي' OR description = 'نجوم الطرب والأفراح بسماعة مدمجة.')")
        .bind('نجوم الطرب والأفراح الشعبية بقاعدة صوتية.'),
      db
        .prepare("UPDATE categories SET name = 'ميداليات 3D', description = ? WHERE slug = 'keychains' AND (name = 'ميداليات' OR description = 'ميداليات 3D للأبطال الخارقين.')")
        .bind('ميداليات مجسمة للأبطال الخارقين للمفاتيح والشنط.'),

      // Products (match SEEDED_AR_PRODUCTS in src/i18n.ts so EN & AR translations resolve 100% cleanly)
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'el-meallem-sultan' AND short_description = 'مجسم القهوة البلدي بكوباية الشاي بالنعناع على قاعدة خشبية بسماعة.'")
        .bind(
          'شخصية القهوة البلدي بكوب الشاي بالنعناع فوق قاعدة بلاستيكية صوتية.',
          'يطل المعلم سلطان بالصديري النبيتي المطرز وشاربه المميز وكوب الشاي بالنعناع الساخن. قطعة من الريزن المرسوم يدويًا فوق قاعدة بلاستيكية بسماعة مدمجة، متاحة بإفيهات جاهزة أو بتسجيلك الصوتي الخاص.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'tante-ensherah' AND short_description = 'أشهر رد فعل مصري بالنظارة وفنجان القهوة على قاعدة صوتية خشبية.'")
        .bind(
          'النظارة المنخفضة وفنجان القهوة في أشهر رد فعل مصري كوميدي.',
          'تجمع طنط إنشراح بين القفطان الفيروزي المطرز وفنجان القهوة ونظرة الدهشة الشهيرة. قطعة مرسومة يدويًا على قاعدة بلاستيكية بسماعة، تناسب المكتب والمنزل بإفيهات جاهزة أو برسالتك الصوتية.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'el-osta-reda' AND short_description = 'بالكاب ونظارة الأفياتور والسبحة وحركة الإيد المصرية الشهيرة.'")
        .bind(
          'الكاب ونظارة الأفياتور والسبحة وحركة اليد المصرية الشهيرة.',
          'يجسد الأسطى رضا روح الحكي في شوارع القاهرة بالكاب ونظارة الأفياتور والسبحة وحركته المعهودة. مرسوم يدويًا بتشطيب استوديو فوق قاعدة بلاستيكية صوتية قابلة لإعادة الشحن.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'kimo-trend' AND short_description = 'صانع المحتوى بالهودي الأسود والليموني والموبايل مع رينج لايت.'")
        .bind(
          'صانع المحتوى بالهودي الأسود والليموني والهاتف مع إضاءة الرينج لايت.',
          'يظهر كيمو تريند بهودي 2b SAYS والسماعة حول الرقبة والهاتف المزود برينج لايت. قطعة مثالية لمكاتب الجيمينج وصنّاع المحتوى، مع إمكانية اختيار أصوات التريند الجاهزة أو تسجيل صوتك.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'sett-el-kol' AND short_description = 'ست الكل في أشهر لقطة بالشبشب الأحمر والمريلة على قاعدة صوتية.'")
        .bind(
          'ست الكل في أشهر لقطة مصرية بالمريلة المزهرة والشبشب الأحمر.',
          'تستحضر الحاجة سعاد أجواء البيت المصري بتفاصيل المريلة المطرزة والنظارة والشبشب الأحمر المرفوع. هدية دافئة وخفيفة الظل فوق قاعدة بلاستيكية صوتية يمكنك تسجيل رسالتك عليها أو اختيار أشهر جُملها.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'el-nigm-el-shaabi' AND short_description = 'نجم الفرح الشعبي بالبدلة الذهبي اللامعة والمايك على قاعدة صوتية.'")
        .bind(
          'نجم الفرح الشعبي بالجاكيت الذهبي اللامع والمايكروفون.',
          'ينقل حمادة أبو الدهب بهجة الأفراح الشعبية بجاكيت الترتر الذهبي والمايكروفون والسلسلة ووقفة المسرح. مزود بقاعدة بلاستيكية بسماعة نقية لتشغيل الإفيهات الاحتفالية أو صوتك الخاص.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'tarab-star-edition' AND short_description = 'إصدار الاستوديو الخاص بالقفطان الأبيض المطرز وقاعدة صوتية خشبية.'")
        .bind(
          'الإصدار الخاص من استوديو 2b SAYS بالقفطان الأبيض المطرز على قاعدة بلاستيكية صوتية.',
          'القطعة الرئيسية في تشكيلة 2b SAYS بتفاصيل القفطان الأبيض والتطريز الذهبي الدقيق، تقف على قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة لتشغيل صوت الاستوديو أو رسالتك الخاصة.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'batman-3d-keychain' AND short_description = 'ميدالية باتمان مجسمة أسود مطفي مع ستراب سيليكون وشعار الخفاش.'")
        .bind(
          'ميدالية باتمان مجسمة باللون الأسود المطفي مع ستراب سيليكون وشعار الخفاش.',
          'ميدالية باتمان ثلاثية الأبعاد بتفاصيل البدلة السوداء المطفية والحزام الذهبي، مزودة بحلقة معدنية متينة وستراب سيليكون مقاوم للقطع. اختيار عملي وأنيق لمفاتيح السيارة والحقائب.'
        ),
      db
        .prepare("UPDATE products SET full_description = ? WHERE slug = 'spiderman-3d-keychain' AND full_description LIKE '%جنش معدني أسود%'")
        .bind(
          'ميدالية سبايدر مان المجسمة بألوان أحمر وأزرق لامعة وتفاصيل شبكة بارزة، تأتي مع مشبك معدني أسود وستراب سيليكون أحمر للمفاتيح وحقائب الظهر.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'ironman-3d-keychain' AND short_description = 'ميدالية آيرون مان بلمعة معدنية أحمر وذهبي مع حلقة وجنش ذهبي.'")
        .bind(
          'ميدالية آيرون مان بلمسة معدنية حمراء وذهبية مع مشبك ذهبي.',
          'ميدالية آيرون مان ثلاثية الأبعاد بتشطيب معدني أحمر وذهبي وتفاصيل مفاعل الصدر، مزودة بحلقة ومشبك ذهبي مطفي مع ستراب سيليكون بلون نبيتي.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'deadpool-3d-keychain' AND short_description = 'ميدالية ديدبول الكوميدية بالسيفين وحبل مضفّر أحمر وأسود.'")
        .bind(
          'ميدالية ديدبول المجسمة بالسيفين وحبل مضفّر باللونين الأحمر والأسود.',
          'ميدالية ديدبول المجسمة بالغمزة الكوميدية والسيوف المتقاطعة على الظهر، مرفقة بمشبك معدني داكن وستراب مضفّر متين باللونين الأحمر والأسود.'
        ),
      db
        .prepare("UPDATE products SET short_description = ?, full_description = ? WHERE slug = 'hulk-3d-keychain' AND short_description = 'ميدالية هالك المجسمة بوقفة القوة مع جنش معدن وستراب أخضر.'")
        .bind(
          'ميدالية هالك المجسمة بوقفة القوة مع مشبك معدني وستراب أخضر.',
          'ميدالية هالك ثلاثية الأبعاد بتفاصيل واضحة ولون أخضر زاهٍ، تأتي مع حلقة ومشبك معدني متين وستراب سيليكون أخضر داكن مناسب لمفاتيح السيارة والحقائب.'
        ),

      // CMS Pages
      db
        .prepare("UPDATE cms_pages SET subtitle = ?, body_markdown = ? WHERE slug = 'about-us' AND subtitle = 'مجسمات مصرية بالصوت وميداليات 3D تُصنع خصيصًا.'")
        .bind(
          'مجسمات مصرية مرسومة يدويًا بالصوت وميداليات ثلاثية الأبعاد، تُصنع خصيصًا عند الطلب.',
          'نبتكر في 2b SAYS مجسمات كوميدية مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، إلى جانب تشكيلة ميداليات ثلاثية الأبعاد للأبطال.\n\nتُصنع كل قطعة عند الطلب وتُراجع يدويًا قبل التغليف الواقي والشحن إلى جميع محافظات مصر.'
        ),
      db
        .prepare("UPDATE cms_pages SET subtitle = ?, body_markdown = ? WHERE slug = 'contact-us' AND subtitle = 'دعم مباشر عبر واتساب والهاتف والبريد.'")
        .bind(
          'فريقنا متاح لمساعدتك عبر واتساب أو الهاتف أو البريد الإلكتروني.',
          'واتساب والهاتف: 01554941515\nالبريد الإلكتروني: support@2bsays.com\nمواعيد العمل: من السبت إلى الخميس، من 10 صباحًا حتى 8 مساءً بتوقيت القاهرة.\n\nيرجى مشاركة رقم الطلب عند الاستفسار عن طلب قائم.'
        ),
      db
        .prepare("UPDATE cms_pages SET subtitle = ?, body_markdown = ? WHERE slug = 'shipping-policy' AND subtitle = 'تُصنع خصيصًا وتصلك خلال 8–10 أيام عمل.'")
        .bind(
          'تُصنع خصيصًا وتصلك خلال 8 إلى 10 أيام عمل.',
          'تُصنع جميع قطع 2b SAYS خصيصًا عند الطلب. تستغرق مدة التجهيز والتوصيل من 8 إلى 10 أيام عمل إلى جميع محافظات مصر بعد تأكيد الطلب.\n\nالطلبات التي تتجاوز 4,000 ج.م تحصل تلقائيًا على شحن مجاني.'
        ),

      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('brand_full_parity_v3', 'true', datetime('now'))"),
    ];

    await db.batch(statements);
  } catch {
    // Non-fatal parity sync guard
  }
}

async function ensureFlagshipCustomFigurineV4(db: D1Database): Promise<void> {
  try {
    const doneFlag = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'flagship_custom_figurine_v4'")
      .first<{ key: string }>()
      .catch(() => null);
    if (doneFlag) return;

    const existing = await db
      .prepare("SELECT id FROM products WHERE slug = 'custom-your-figurine'")
      .first<{ id: number }>();

    if (!existing) {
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
          'مجسمك الخاص بشكلك',
          'custom-your-figurine',
          '2BS-CUST01',
          null,
          'المنتج الرئيسي من 2b SAYS — مجسم يُنحت ويُلوّن يدويًا بشكلك وملابسك المفضلة فوق قاعدة بلاستيكية صوتية بتسجيلك الخاص.',
          'النموذج المصمت المعروض يمثّل القالب الفني الفاخر الذي ينحت عليه فنانو استوديو 2b SAYS ملامحك الحقيقية وملابسك وتفاصيلك بدقة عالية، ليقف فوق قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة وزر تشغيل يحفظ صوتك أو رسالتك الصوتية للأبد.\n\nبعد تأكيد الطلب، أرسل لنا صورتك الواضحة والتسجيل الصوتي عبر واتساب، وسيتولى فريق النحت والتلوين اليدوي تنفيذ مجسمك الفريد ومراجعة تفاصيله قبل الشحن خلال 8 إلى 10 أيام عمل.',
          1950,
          1650,
          50,
          5,
          'published',
          1,
          1,
          1,
          0,
          FIGURINE_IMAGES.customBlankHero,
          JSON.stringify([
            { label: 'الارتفاع', value: '21 سم شامل القاعدة' },
            { label: 'التخصيص', value: 'نحت يدوي كامل لملامحك وملابسك من صورتك' },
            { label: 'القاعدة', value: 'قاعدة بلاستيكية متينة بسماعة مدمجة وزر تشغيل' },
            { label: 'مدة التنفيذ', value: '8 إلى 10 أيام عمل بعد إرسال الصورة والصوت' },
          ]),
          '21 × 10.5 سم',
          'ريزن فني فاخر مرسوم يدويًا وقاعدة بلاستيكية صوتية متينة',
          'يُمسح بلطف بقطعة قماش جافة وناعمة بعيدًا عن الماء والحرارة المباشرة.',
          JSON.stringify(['مجسم بشكلك', 'تصميم خاص', 'مجسم مخصص', 'هدية فاخرة', 'بصوتك', 'المنتج الرئيسي']),
          240,
          1450
        )
        .run();

      const insertedId = Number(info.meta.last_row_id || 0);
      const targetId =
        insertedId > 0
          ? insertedId
          : (
              await db
                .prepare("SELECT id FROM products WHERE slug = 'custom-your-figurine'")
                .first<{ id: number }>()
            )?.id || 0;

      if (targetId > 0) {
        const imgCount = await db
          .prepare('SELECT COUNT(*) as cnt FROM product_images WHERE product_id = ?')
          .bind(targetId)
          .first<{ cnt: number }>();
        const varCount = await db
          .prepare('SELECT COUNT(*) as cnt FROM product_variants WHERE product_id = ?')
          .bind(targetId)
          .first<{ cnt: number }>();
        const subStmts: D1PreparedStatement[] = [];
        if ((imgCount?.cnt || 0) === 0) {
          subStmts.push(
            db
              .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
              .bind(targetId, FIGURINE_IMAGES.customBlankHero, 0, 1),
            db
              .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
              .bind(targetId, FIGURINE_IMAGES.customBlankAngle, 1, 0)
          );
        }
        if ((varCount?.cnt || 0) === 0) {
          subStmts.push(
            db
              .prepare(
                'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
              )
              .bind(targetId, 'التخصيص', 'مجسم بشكلك + صوتك الخاص', 0, 30, '-VOX'),
            db
              .prepare(
                'INSERT INTO product_variants (product_id, name, option_value, price_delta, stock_quantity, sku_suffix) VALUES (?, ?, ?, ?, ?, ?)'
              )
              .bind(targetId, 'التخصيص', 'بشكلك وصوتك + علبة إهداء فاخرة', 250, 20, '-LUX')
          );
        }
        if (subStmts.length > 0) {
          await db.batch(subStmts);
        }
      }
    }

    // Update hero imageUrl to the new flagship blank alabaster figurine only if still on a previous default
    const heroRow = await db
      .prepare("SELECT content_json FROM homepage_sections WHERE section_key = 'hero'")
      .first<{ content_json: string }>();
    if (heroRow?.content_json) {
      try {
        const content = JSON.parse(heroRow.content_json) as Record<string, unknown>;
        const curImg = typeof content.imageUrl === 'string' ? content.imageUrl.trim() : '';
        const isPreviousDefault =
          !curImg ||
          curImg.includes('Glamorous_Arab_Performer_Figurine') ||
          curImg.includes('hero_bimmypo_sculpt_3d') ||
          curImg.includes('hero_collectibles_showcase');
        if (isPreviousDefault) {
          content.imageUrl = FIGURINE_IMAGES.customBlankHero;
          await db
            .prepare("UPDATE homepage_sections SET content_json = ?, updated_at = datetime('now') WHERE section_key = 'hero'")
            .bind(JSON.stringify(content))
            .run();
        }
      } catch {
        // Ignore malformed hero JSON
      }
    }

    await db
      .prepare(
        "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('flagship_custom_figurine_v4', 'true', datetime('now'))"
      )
      .run();
  } catch {
    // Non-fatal flagship migration guard
  }
}

async function ensureFlagshipCustomFigurineArtV5(db: D1Database): Promise<void> {
  try {
    const doneFlag = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'flagship_custom_figurine_art_v5'")
      .first<{ key: string }>()
      .catch(() => null);
    if (doneFlag) return;

    await db.batch([
      db
        .prepare(
          `UPDATE products
           SET main_image = ?, updated_at = datetime('now')
           WHERE slug = 'custom-your-figurine'
             AND (main_image = '' OR main_image LIKE '%custom_blank_figurine_hero%')`
        )
        .bind(FIGURINE_IMAGES.customBlankHero),
      db
        .prepare(
          `UPDATE product_images
           SET image_url = ?
           WHERE image_url LIKE '%custom_blank_figurine_hero%'`
        )
        .bind(FIGURINE_IMAGES.customBlankHero),
      db
        .prepare(
          `UPDATE product_images
           SET image_url = ?
           WHERE image_url LIKE '%custom_blank_figurine_angle%'`
        )
        .bind(FIGURINE_IMAGES.customBlankAngle),
    ]);

    const heroRow = await db
      .prepare("SELECT content_json FROM homepage_sections WHERE section_key = 'hero'")
      .first<{ content_json: string }>();
    if (heroRow?.content_json) {
      try {
        const content = JSON.parse(heroRow.content_json) as Record<string, unknown>;
        const curImg = typeof content.imageUrl === 'string' ? content.imageUrl.trim() : '';
        if (!curImg || curImg.includes('custom_blank_figurine_hero') || curImg.includes('Glamorous_Arab_Performer_Figurine')) {
          content.imageUrl = FIGURINE_IMAGES.customBlankHero;
          await db
            .prepare("UPDATE homepage_sections SET content_json = ?, updated_at = datetime('now') WHERE section_key = 'hero'")
            .bind(JSON.stringify(content))
            .run();
        }
      } catch {
        // Ignore malformed hero JSON
      }
    }

    const settingsRow = await db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'")
      .first<{ value_json: string }>();
    if (settingsRow?.value_json) {
      try {
        const parsed = JSON.parse(settingsRow.value_json) as Partial<StoreSettings>;
        if (parsed.seo && typeof parsed.seo.ogImage === 'string' && parsed.seo.ogImage.includes('custom_blank_figurine_hero')) {
          parsed.seo.ogImage = FIGURINE_IMAGES.customBlankHero;
          await db
            .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, datetime('now'))")
            .bind(JSON.stringify(parsed))
            .run();
        }
      } catch {
        // Ignore malformed settings JSON
      }
    }

    await db
      .prepare(
        "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('flagship_custom_figurine_art_v5', 'true', datetime('now'))"
      )
      .run();
  } catch {
    // Non-fatal art upgrade guard
  }
}

async function ensureFlagshipCustomFigurineTransparentV6(db: D1Database): Promise<void> {
  try {
    const doneFlag = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'flagship_custom_figurine_png_v6'")
      .first<{ key: string }>()
      .catch(() => null);
    if (doneFlag) return;

    await db.batch([
      db
        .prepare(
          `UPDATE products
           SET main_image = ?, updated_at = datetime('now')
           WHERE slug = 'custom-your-figurine'
             AND (main_image = '' OR main_image LIKE '%custom_figure_obsidian_gold%.jpg' OR main_image LIKE '%custom_blank_figurine_hero%')`
        )
        .bind(FIGURINE_IMAGES.customBlankHero),
      db
        .prepare(
          `UPDATE product_images
           SET image_url = ?
           WHERE image_url LIKE '%custom_figure_obsidian_gold%.jpg' OR image_url LIKE '%custom_blank_figurine_hero%'`
        )
        .bind(FIGURINE_IMAGES.customBlankHero),
      db
        .prepare(
          `UPDATE product_images
           SET image_url = ?
           WHERE image_url LIKE '%custom_figure_pearl_sculpture%.jpg' OR image_url LIKE '%custom_blank_figurine_angle%'`
        )
        .bind(FIGURINE_IMAGES.customBlankAngle),
    ]);

    const heroRow = await db
      .prepare("SELECT content_json FROM homepage_sections WHERE section_key = 'hero'")
      .first<{ content_json: string }>();
    if (heroRow?.content_json) {
      try {
        const content = JSON.parse(heroRow.content_json) as Record<string, unknown>;
        const curImg = typeof content.imageUrl === 'string' ? content.imageUrl.trim() : '';
        if (
          !curImg ||
          curImg.includes('custom_figure_obsidian_gold_1797246602906.jpg') ||
          curImg.includes('custom_blank_figurine_hero') ||
          curImg.includes('Glamorous_Arab_Performer_Figurine')
        ) {
          content.imageUrl = FIGURINE_IMAGES.customBlankHero;
          await db
            .prepare("UPDATE homepage_sections SET content_json = ?, updated_at = datetime('now') WHERE section_key = 'hero'")
            .bind(JSON.stringify(content))
            .run();
        }
      } catch {
        // Ignore malformed hero JSON
      }
    }

    const settingsRow = await db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'")
      .first<{ value_json: string }>();
    if (settingsRow?.value_json) {
      try {
        const parsed = JSON.parse(settingsRow.value_json) as Partial<StoreSettings>;
        if (
          parsed.seo &&
          typeof parsed.seo.ogImage === 'string' &&
          (parsed.seo.ogImage.includes('custom_figure_obsidian_gold_1797246602906.jpg') ||
            parsed.seo.ogImage.includes('custom_blank_figurine_hero'))
        ) {
          parsed.seo.ogImage = FIGURINE_IMAGES.customBlankHero;
          await db
            .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, datetime('now'))")
            .bind(JSON.stringify(parsed))
            .run();
        }
      } catch {
        // Ignore malformed settings JSON
      }
    }

    await db
      .prepare(
        "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('flagship_custom_figurine_png_v6', 'true', datetime('now'))"
      )
      .run();
  } catch {
    // Non-fatal transparent PNG upgrade guard
  }
}

async function ensurePlasticBaseCopyV7(db: D1Database): Promise<void> {
  try {
    const doneFlag = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'plastic_base_copy_v7'")
      .first<{ key: string }>()
      .catch(() => null);
    if (doneFlag) return;

    // Safely update seeded wooden/oak base references to durable plastic audio base across existing D1 databases.
    // Strictly scoped to the 8 seeded figurine slugs, seeded homepage sections, About CMS page, and default SEO text.
    // Never modifies 'safi', user-created products, orders, or custom edits that do not mention wood/oak/beech.
    const statements: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE products
           SET short_description = ?, full_description = ?, materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'custom-your-figurine'
             AND (short_description LIKE '%خشب%' OR full_description LIKE '%خشب%' OR materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%' OR short_description LIKE '%بلوط%' OR full_description LIKE '%بلوط%')`
        )
        .bind(
          'المنتج الرئيسي من 2b SAYS — مجسم يُنحت ويُلوّن يدويًا بشكلك وملابسك المفضلة فوق قاعدة بلاستيكية صوتية بتسجيلك الخاص.',
          'النموذج المصمت المعروض يمثّل القالب الفني الفاخر الذي ينحت عليه فنانو استوديو 2b SAYS ملامحك الحقيقية وملابسك وتفاصيلك بدقة عالية، ليقف فوق قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة وزر تشغيل يحفظ صوتك أو رسالتك الصوتية للأبد.\n\nبعد تأكيد الطلب، أرسل لنا صورتك الواضحة والتسجيل الصوتي عبر واتساب، وسيتولى فريق النحت والتلوين اليدوي تنفيذ مجسمك الفريد ومراجعة تفاصيله قبل الشحن خلال 8 إلى 10 أيام عمل.',
          'ريزن فني فاخر مرسوم يدويًا وقاعدة بلاستيكية صوتية متينة',
          JSON.stringify([
            { label: 'الارتفاع', value: '21 سم شامل القاعدة' },
            { label: 'التخصيص', value: 'نحت يدوي كامل لملامحك وملابسك من صورتك' },
            { label: 'القاعدة', value: 'قاعدة بلاستيكية متينة بسماعة مدمجة وزر تشغيل' },
            { label: 'مدة التنفيذ', value: '8 إلى 10 أيام عمل بعد إرسال الصورة والصوت' },
          ])
        ),
      db
        .prepare(
          `UPDATE products
           SET short_description = ?, full_description = ?, materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'el-meallem-sultan'
             AND (short_description LIKE '%خشب%' OR full_description LIKE '%خشب%' OR materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%' OR specifications_json LIKE '%زان%')`
        )
        .bind(
          'شخصية القهوة البلدي بكوب الشاي بالنعناع فوق قاعدة بلاستيكية صوتية.',
          'يطل المعلم سلطان بالصديري النبيتي المطرز وشاربه المميز وكوب الشاي بالنعناع الساخن. قطعة من الريزن المرسوم يدويًا فوق قاعدة بلاستيكية بسماعة مدمجة، متاحة بإفيهات جاهزة أو بتسجيلك الصوتي الخاص.',
          'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
          JSON.stringify([
            { label: 'الارتفاع', value: '18 سم شامل القاعدة' },
            { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
          ])
        ),
      db
        .prepare(
          `UPDATE products
           SET short_description = ?, full_description = ?, materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'tante-ensherah'
             AND (short_description LIKE '%خشب%' OR full_description LIKE '%خشب%' OR materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%')`
        )
        .bind(
          'النظارة المنخفضة وفنجان القهوة في أشهر رد فعل مصري كوميدي.',
          'تجمع طنط إنشراح بين القفطان الفيروزي المطرز وفنجان القهوة ونظرة الدهشة الشهيرة. قطعة مرسومة يدويًا على قاعدة بلاستيكية بسماعة، تناسب المكتب والمنزل بإفيهات جاهزة أو برسالتك الصوتية.',
          'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
          JSON.stringify([
            { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
            { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
          ])
        ),
      db
        .prepare(
          `UPDATE products
           SET short_description = ?, full_description = ?, materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'el-osta-reda'
             AND (short_description LIKE '%خشب%' OR full_description LIKE '%خشب%' OR materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%')`
        )
        .bind(
          'الكاب ونظارة الأفياتور والسبحة وحركة اليد المصرية الشهيرة.',
          'يجسد الأسطى رضا روح الحكي في شوارع القاهرة بالكاب ونظارة الأفياتور والسبحة وحركته المعهودة. مرسوم يدويًا بتشطيب استوديو فوق قاعدة بلاستيكية صوتية قابلة لإعادة الشحن.',
          'ريزن متين وقاعدة بلاستيكية صوتية',
          JSON.stringify([
            { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
            { label: 'القاعدة', value: 'قاعدة بلاستيكية صوتية قابلة للشحن عبر USB-C' },
          ])
        ),
      db
        .prepare(
          `UPDATE products
           SET materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'kimo-trend'
             AND (materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%')`
        )
        .bind(
          'ريزن بتشطيب مطفي وقاعدة بلاستيكية صوتية',
          JSON.stringify([
            { label: 'الارتفاع', value: '19.5 سم شامل القاعدة' },
            { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
          ])
        ),
      db
        .prepare(
          `UPDATE products
           SET full_description = ?, materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'sett-el-kol'
             AND (full_description LIKE '%خشب%' OR materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%' OR specifications_json LIKE '%زان%')`
        )
        .bind(
          'تستحضر الحاجة سعاد أجواء البيت المصري بتفاصيل المريلة المطرزة والنظارة والشبشب الأحمر المرفوع. هدية دافئة وخفيفة الظل فوق قاعدة بلاستيكية صوتية يمكنك تسجيل رسالتك عليها أو اختيار أشهر جُملها.',
          'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
          JSON.stringify([
            { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
            { label: 'القاعدة', value: 'بلاستيك متين بسماعة وزر تشغيل' },
          ])
        ),
      db
        .prepare(
          `UPDATE products
           SET full_description = ?, materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'el-nigm-el-shaabi'
             AND (full_description LIKE '%خشب%' OR materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%')`
        )
        .bind(
          'ينقل حمادة أبو الدهب بهجة الأفراح الشعبية بجاكيت الترتر الذهبي والمايكروفون والسلسلة ووقفة المسرح. مزود بقاعدة بلاستيكية بسماعة نقية لتشغيل الإفيهات الاحتفالية أو صوتك الخاص.',
          'ريزن بلمسة ذهبية معدنية وقاعدة بلاستيكية صوتية',
          JSON.stringify([
            { label: 'الارتفاع', value: '20 سم شامل القاعدة' },
            { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
          ])
        ),
      db
        .prepare(
          `UPDATE products
           SET short_description = ?, full_description = ?, materials = ?, specifications_json = ?, updated_at = datetime('now')
           WHERE slug = 'tarab-star-edition'
             AND (short_description LIKE '%خشب%' OR short_description LIKE '%بلوط%' OR full_description LIKE '%خشب%' OR full_description LIKE '%بلوط%' OR materials LIKE '%خشب%' OR specifications_json LIKE '%خشب%' OR specifications_json LIKE '%بلوط%')`
        )
        .bind(
          'الإصدار الخاص من استوديو 2b SAYS بالقفطان الأبيض المطرز على قاعدة بلاستيكية صوتية.',
          'القطعة الرئيسية في تشكيلة 2b SAYS بتفاصيل القفطان الأبيض والتطريز الذهبي الدقيق، تقف على قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة لتشغيل صوت الاستوديو أو رسالتك الخاصة.',
          'ريزن بتشطيب ساتان وقاعدة بلاستيكية صوتية',
          JSON.stringify([
            { label: 'الارتفاع', value: '22 سم شامل القاعدة' },
            { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
          ])
        ),
      db
        .prepare(
          `UPDATE homepage_sections
           SET subtitle = ?, updated_at = datetime('now')
           WHERE section_key = 'hero' AND subtitle LIKE '%خشبية%'`
        )
        .bind(
          'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي على واتساب، وسنصنعه خصيصًا لك.'
        ),
      db
        .prepare(
          `UPDATE homepage_sections
           SET content_json = REPLACE(content_json, 'قاعدة خشبية بالصوت', 'قاعدة بلاستيكية بالصوت'), updated_at = datetime('now')
           WHERE section_key = 'why_13playx' AND content_json LIKE '%قاعدة خشبية بالصوت%'`
        ),
      db
        .prepare(
          `UPDATE homepage_sections
           SET content_json = REPLACE(
             REPLACE(content_json, 'تأكيد سهل وسريع', 'تأكيد ودفع سهل عبر واتساب'),
             'ابدأ التنفيذ بديبوزيت 50% عبر إنستاباي أو مباشرة على واتساب.',
             'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.'
           ), updated_at = datetime('now')
           WHERE section_key = 'why_13playx' AND content_json LIKE '%إنستاباي%'`
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = REPLACE(body_markdown, 'عبر إنستاباي', 'عبر واتساب'), updated_at = datetime('now')
           WHERE slug = 'terms-conditions' AND body_markdown LIKE '%إنستاباي%'`
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = ?, updated_at = datetime('now')
           WHERE slug = 'about-us' AND body_markdown LIKE '%خشب%'`
        )
        .bind(
          'نبتكر في 2b SAYS مجسمات كوميدية مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، إلى جانب تشكيلة ميداليات ثلاثية الأبعاد للأبطال.\n\nتُصنع كل قطعة عند الطلب وتُراجع يدويًا قبل التغليف الواقي والشحن إلى جميع محافظات مصر.'
        ),
    ];

    await db.batch(statements);

    // Update SEO/general metaDescription if it still carries wooden-base copy
    const settingsRow = await db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'")
      .first<{ value_json: string }>();
    if (settingsRow?.value_json && (settingsRow.value_json.includes('خشب') || /wooden/i.test(settingsRow.value_json))) {
      try {
        const parsed = JSON.parse(settingsRow.value_json) as Partial<StoreSettings>;
        let changed = false;
        if (parsed.seo?.metaDescription && (parsed.seo.metaDescription.includes('خشب') || /wooden/i.test(parsed.seo.metaDescription))) {
          parsed.seo.metaDescription = DEFAULT_STORE_SETTINGS.seo.metaDescription;
          changed = true;
        }
        if (parsed.general?.description && (parsed.general.description.includes('خشب') || /wooden/i.test(parsed.general.description))) {
          parsed.general.description = parsed.general.description
            .replace(/قواعد خشبية صوتية/g, 'قواعد بلاستيكية صوتية')
            .replace(/قاعدة خشبية صوتية/g, 'قاعدة بلاستيكية صوتية')
            .replace(/wooden speaker bases/gi, 'plastic audio speaker bases');
          changed = true;
        }
        if (changed) {
          await db
            .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, datetime('now'))")
            .bind(JSON.stringify(parsed))
            .run();
        }
      } catch {
        // Keep existing settings on parse error
      }
    }

    await db
      .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('plastic_base_copy_v7', 'true', datetime('now'))")
      .run();
  } catch {
    // Non-fatal plastic base copy migration guard
  }
}

async function ensureWhatsappOnlyCheckoutV1(db: D1Database): Promise<void> {
  try {
    await db.batch([
      db
        .prepare(
          `UPDATE homepage_sections
           SET content_json = REPLACE(
             REPLACE(content_json, 'تأكيد سهل وسريع', 'تأكيد ودفع سهل عبر واتساب'),
             'ابدأ التنفيذ بديبوزيت 50% عبر إنستاباي أو مباشرة على واتساب.',
             'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.'
           ), updated_at = datetime('now')
           WHERE section_key = 'why_13playx' AND content_json LIKE '%إنستاباي%'`
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = REPLACE(body_markdown, 'عبر إنستاباي', 'عبر واتساب'), updated_at = datetime('now')
           WHERE slug = 'terms-conditions' AND body_markdown LIKE '%إنستاباي%'`
        ),
    ]);

    const settingsRow = await db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'")
      .first<{ value_json: string }>();
    if (settingsRow?.value_json) {
      try {
        const parsed = JSON.parse(settingsRow.value_json) as Partial<StoreSettings>;
        if (parsed.payment && parsed.payment.instapayEnabled !== false) {
          parsed.payment.instapayEnabled = false;
          await db
            .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('store_settings', ?, datetime('now'))")
            .bind(JSON.stringify(parsed))
            .run();
        }
      } catch {
        // Keep existing settings on parse error
      }
    }

    await db
      .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('whatsapp_only_checkout_v1', 'true', datetime('now'))")
      .run();
  } catch {
    // Non-fatal WhatsApp-only checkout migration guard
  }
}

async function ensureVoiceDuration10sV1(db: D1Database): Promise<void> {
  try {
    await db.batch([
      db
        .prepare(
          `UPDATE homepage_sections
           SET subtitle = 'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي (10 ثواني فقط) على واتساب، وسنصنعه خصيصًا لك.', updated_at = datetime('now')
           WHERE section_key = 'hero' AND subtitle = 'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي على واتساب، وسنصنعه خصيصًا لك.'`
        ),
      db
        .prepare(
          `UPDATE homepage_sections
           SET content_json = REPLACE(
             content_json,
             'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص.',
             'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص (حتى 10 ثواني).'
           ), updated_at = datetime('now')
           WHERE section_key = 'why_13playx' AND content_json LIKE '%اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص.%'`
        ),
    ]);

    await db
      .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('voice_duration_10s_v1', 'true', datetime('now'))")
      .run();
  } catch {
    // Non-fatal 10-second voice copy migration guard
  }
}

async function ensureMultilingualSchemaUpgrade(db: D1Database): Promise<void> {
  const alterStatements = [
    "ALTER TABLE categories ADD COLUMN name_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE categories ADD COLUMN description_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN name_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN short_description_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN full_description_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN dimensions_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN materials_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE products ADD COLUMN care_info_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE homepage_sections ADD COLUMN title_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE homepage_sections ADD COLUMN subtitle_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE cms_pages ADD COLUMN title_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE cms_pages ADD COLUMN subtitle_en TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE cms_pages ADD COLUMN body_markdown_en TEXT NOT NULL DEFAULT ''",
  ];
  for (const sql of alterStatements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists — safe no-op
    }
  }
  try {
    await db
      .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('i18n_schema_v1', 'true', datetime('now'))")
      .run();
  } catch {
    // Non-fatal migration marker guard
  }
}

async function ensureSyncSchemaUpgrade(db: D1Database): Promise<void> {
  try {
    await db.prepare("ALTER TABLE categories ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''").run();
  } catch {
    // Column already exists
  }
  try {
    await db
      .prepare("UPDATE categories SET updated_at = COALESCE(NULLIF(updated_at, ''), created_at, datetime('now')) WHERE updated_at = '' OR updated_at IS NULL")
      .run();
  } catch {
    // Non-fatal backfill guard
  }
  const now = new Date().toISOString();
  try {
    await db
      .prepare("INSERT OR IGNORE INTO store_settings (key, value_json, updated_at) VALUES ('sync_meta_v1', json_object('version', 1, 'updatedAt', ?), ?)")
      .bind(now, now)
      .run();
    await db
      .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('sync_schema_v1', 'true', datetime('now'))")
      .run();
  } catch {
    // Non-fatal migration marker guard
  }
}

async function runSchemaAndSeed(db: D1Database): Promise<void> {
  // Fast check: if media_chunks and store_settings already exist and settings are seeded, skip DDL
  try {
    const existingCheck = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('store_settings', 'media_chunks')")
      .all<{ name: string }>();
    if ((existingCheck.results?.length || 0) === 2) {
      const flags = await db
        .prepare("SELECT key FROM store_settings WHERE key IN ('store_settings', 'catalog_seed_v4', 'schema_v5_optimized', 'brand_2bsays_v1', 'brand_full_parity_v3', 'flagship_custom_figurine_v4', 'flagship_custom_figurine_art_v5', 'flagship_custom_figurine_png_v6', 'plastic_base_copy_v7', 'whatsapp_only_checkout_v1', 'voice_duration_10s_v1', 'reviews_schema_v2', 'finance_schema_v4', 'rbac_schema_v1', 'rbac_schema_v2', 'startup_finance_v1', 'i18n_schema_v1', 'sync_schema_v1', 'samurai_incense_v1', 'dachshund_holder_v1', 'dachshund_3d_copy_v2', 'spiderman_popcorn_v1', 'spiderman_popcorn_copy_v2', 'unified_characters_v7', 'batman_popcorn_v1')")
        .all<{ key: string }>();
      const keys = new Set((flags.results || []).map((r) => r.key));
      if (keys.has('store_settings')) {
        if (!keys.has('catalog_seed_v4')) {
          await migrateLegacyDemoCatalogInD1(db);
        }
        if (!keys.has('schema_v5_optimized')) {
          await ensureProductionSchemaUpgrades(db);
        }
        if (!keys.has('brand_2bsays_v1')) {
          await migrateBrandIdentityTo2bSays(db);
        }
        if (!keys.has('brand_full_parity_v3')) {
          await ensureBrandFullParityV3(db);
        }
        if (!keys.has('flagship_custom_figurine_v4')) {
          await ensureFlagshipCustomFigurineV4(db);
        }
        if (!keys.has('flagship_custom_figurine_art_v5')) {
          await ensureFlagshipCustomFigurineArtV5(db);
        }
        if (!keys.has('flagship_custom_figurine_png_v6')) {
          await ensureFlagshipCustomFigurineTransparentV6(db);
        }
        if (!keys.has('plastic_base_copy_v7')) {
          await ensurePlasticBaseCopyV7(db);
        }
        if (!keys.has('whatsapp_only_checkout_v1')) {
          await ensureWhatsappOnlyCheckoutV1(db);
        }
        if (!keys.has('voice_duration_10s_v1')) {
          await ensureVoiceDuration10sV1(db);
        }
        if (!keys.has('reviews_schema_v2')) {
          await ensureReviewsSchemaUpgrade(db);
        }
        if (!keys.has('finance_schema_v4')) {
          await ensureFinanceSchemaUpgrade(db);
        }
        if (!keys.has('rbac_schema_v1')) {
          await ensureRbacSchemaUpgrade(db);
        }
        if (!keys.has('rbac_schema_v2')) {
          await ensureRbacSchemaV2Upgrade(db);
        }
        if (!keys.has('startup_finance_v1')) {
          await ensureStartupFinanceSchemaUpgrade(db);
        }
        if (!keys.has('i18n_schema_v1')) {
          await ensureMultilingualSchemaUpgrade(db);
        }
        if (!keys.has('samurai_incense_v1')) {
          await ensureSamuraiIncenseProductV1(db);
        }
        if (!keys.has('dachshund_holder_v1') || !keys.has('dachshund_3d_copy_v2')) {
          await ensureDachshundHolderProductV1(db);
        }
        if (!keys.has('spiderman_popcorn_v1') || !keys.has('spiderman_popcorn_copy_v2')) {
          await ensureSpidermanPopcornProductV1(db);
        }
        if (!keys.has('unified_characters_v7')) {
          await ensureUnifiedCharactersCategoryV7(db);
        }
        if (!keys.has('batman_popcorn_v1')) {
          await ensureBatmanPopcornProductV1(db);
        }
        if (!keys.has('sync_schema_v1')) {
          await ensureSyncSchemaUpgrade(db);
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
        role TEXT NOT NULL DEFAULT 'admin',
        custom_role_id TEXT,
        permission_overrides_json TEXT NOT NULL DEFAULT '{"granted":[],"revoked":[]}',
        is_active INTEGER NOT NULL DEFAULT 1,
        session_revoked_at INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_login_at TEXT
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS custom_roles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        name_ar TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        description_ar TEXT NOT NULL DEFAULT '',
        permissions_json TEXT NOT NULL DEFAULT '[]',
        is_system INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS security_audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        user_name TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        severity TEXT NOT NULL DEFAULT 'info',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        name_en TEXT NOT NULL DEFAULT '',
        slug TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        description_en TEXT NOT NULL DEFAULT '',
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
        name_en TEXT NOT NULL DEFAULT '',
        slug TEXT NOT NULL UNIQUE,
        sku TEXT NOT NULL UNIQUE,
        category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        short_description TEXT NOT NULL DEFAULT '',
        short_description_en TEXT NOT NULL DEFAULT '',
        full_description TEXT NOT NULL DEFAULT '',
        full_description_en TEXT NOT NULL DEFAULT '',
        regular_price REAL NOT NULL,
        sale_price REAL,
        cost_price REAL NOT NULL DEFAULT 0,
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
        dimensions_en TEXT NOT NULL DEFAULT '',
        materials TEXT NOT NULL DEFAULT '',
        materials_en TEXT NOT NULL DEFAULT '',
        care_info TEXT NOT NULL DEFAULT '',
        care_info_en TEXT NOT NULL DEFAULT '',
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
        returned_orders_count INTEGER NOT NULL DEFAULT 0,
        total_spent REAL NOT NULL DEFAULT 0,
        segment TEXT NOT NULL DEFAULT 'normal',
        customer_note TEXT NOT NULL DEFAULT '',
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
        payment_method TEXT NOT NULL DEFAULT 'instapay',
        payment_method_label TEXT NOT NULL DEFAULT '',
        payment_plan TEXT NOT NULL DEFAULT 'deposit_50',
        amount_due_now REAL NOT NULL DEFAULT 0,
        payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'pending_verification', 'paid', 'rejected', 'refunded')),
        order_status TEXT NOT NULL DEFAULT 'new' CHECK (order_status IN ('new', 'pending_payment', 'payment_pending_verification', 'paid', 'processing', 'ready_for_shipping', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'refunded')),
        transaction_ref TEXT,
        payment_proof_url TEXT,
        payment_proof_hash TEXT,
        duplicate_proof_warning TEXT,
        refunded_amount REAL NOT NULL DEFAULT 0,
        refund_status TEXT NOT NULL DEFAULT 'none',
        refund_reason TEXT NOT NULL DEFAULT '',
        refunded_at TEXT,
        internal_notes TEXT NOT NULL DEFAULT '',
        shipping_carrier TEXT NOT NULL DEFAULT '',
        tracking_code TEXT NOT NULL DEFAULT '',
        tracking_note TEXT NOT NULL DEFAULT '',
        pdf_report_url TEXT NOT NULL DEFAULT '',
        voice_status TEXT NOT NULL DEFAULT 'awaiting_audio',
        voice_note TEXT NOT NULL DEFAULT '',
        cod_settled INTEGER NOT NULL DEFAULT 0,
        cod_settled_at TEXT,
        order_source TEXT NOT NULL DEFAULT 'storefront',
        whatsapp_logs_json TEXT NOT NULL DEFAULT '[]',
        stock_deducted INTEGER NOT NULL DEFAULT 0,
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'other',
        amount REAL NOT NULL,
        expense_date TEXT NOT NULL,
        payment_status TEXT NOT NULL DEFAULT 'paid',
        payment_method TEXT NOT NULL DEFAULT 'cash',
        receipt_url TEXT NOT NULL DEFAULT '',
        related_order_id TEXT NOT NULL DEFAULT '',
        supporting_doc_ref TEXT NOT NULL DEFAULT '',
        transaction_ref TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by_user_id INTEGER,
        created_by_name TEXT NOT NULL DEFAULT '',
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS finance_incomes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'other_income',
        amount REAL NOT NULL,
        income_date TEXT NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        status TEXT NOT NULL DEFAULT 'confirmed',
        related_order_id TEXT NOT NULL DEFAULT '',
        receipt_url TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by_user_id INTEGER,
        created_by_name TEXT NOT NULL DEFAULT '',
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS order_tracking_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        actor_name TEXT NOT NULL DEFAULT '2b SAYS Studio',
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
        title_en TEXT NOT NULL DEFAULT '',
        subtitle TEXT NOT NULL DEFAULT '',
        subtitle_en TEXT NOT NULL DEFAULT '',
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
        title_en TEXT NOT NULL DEFAULT '',
        subtitle TEXT NOT NULL DEFAULT '',
        subtitle_en TEXT NOT NULL DEFAULT '',
        body_markdown TEXT NOT NULL DEFAULT '',
        body_markdown_en TEXT NOT NULL DEFAULT '',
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
      CREATE TABLE IF NOT EXISTS product_reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        customer_name TEXT NOT NULL,
        avatar_id TEXT NOT NULL DEFAULT 'avatar_leo',
        rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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

  await ensureProductionSchemaUpgrades(db);
  await ensureReviewsSchemaUpgrade(db);
  await ensureFinanceSchemaUpgrade(db);
  await ensureRbacSchemaUpgrade(db);
  await ensureRbacSchemaV2Upgrade(db);
  await ensureStartupFinanceSchemaUpgrade(db);
  await ensureMultilingualSchemaUpgrade(db);
  await seedIfEmpty(db);
  await ensureBrandFullParityV3(db);
  await ensureFlagshipCustomFigurineV4(db);
  await ensureFlagshipCustomFigurineArtV5(db);
  await ensureFlagshipCustomFigurineTransparentV6(db);
  await ensurePlasticBaseCopyV7(db);
  await ensureSamuraiIncenseProductV1(db);
  await ensureDachshundHolderProductV1(db);
  await ensureSpidermanPopcornProductV1(db);
  await ensureUnifiedCharactersCategoryV7(db);
  await ensureBatmanPopcornProductV1(db);
}

async function ensureSamuraiIncenseProductV1(db: D1Database): Promise<void> {
  try {
    const doneV6 = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'samurai_polish_v6'")
      .first<{ key: string }>()
      .catch(() => null);
    if (doneV6) return;

    const specs = [
      { label: 'المقاس', value: '25 × 5 × 10.3 سم' },
      { label: 'اللون والتشطيب', value: 'أسود مطفي / ساتان' },
      { label: 'الخامة', value: 'بلاستيك PLA عالي الجودة مطبوع ثلاثي الأبعاد' },
      { label: 'التصميم', value: 'قطعة واحدة متماسكة مع وعاء مدمج لالتقاط الرماد' },
    ];
    const tags = ['مبخرة', 'مبخرة ساموراي', 'حامل بخور', 'ديكور مكتب', 'أسود مطفي', 'هدية'];
    const nameAr = 'مبخرة الساموراي';
    const nameEn = 'Samurai Incense Holder';
    const shortAr =
      'مبخرة فنية لمحارب ساموراي يحمل عود البخور كسيف كاتانا فوق قاعدة طويلة تلتقط الرماد بالكامل.';
    const shortEn =
      'Sculpted matte-black Samurai warrior incense holder with an elongated ash-catcher tray for clean, effortless use.';
    const fullAr =
      'أضف لمسة فنية يابانية مميزة لمكتبك أو منزلك مع مبخرة الساموراي. يجسّد التصميم محارب ساموراي يحمل عود البخور كأنه سيف كاتانا فوق قاعدة بيضاوية طويلة تلتقط الرماد بالكامل وتحافظ على نظافة المكان.\n\nأبرز المميزات:\n• تفاصيل فنية دقيقة لدرع وخوذة الساموراي.\n• قطعة واحدة متماسكة لثبات ومتانة عالية.\n• فتحة مفتوحة من الجهتين لسهولة تركيب وتنظيف عود البخور.\n• قاعدة طويلة بحافة مرتفعة تمنع تناثر الرماد.\n• تشطيب أسود مطفي أنيق يناسب المكاتب والديكور العصري.';
    const fullEn =
      'Elevate your desk or living space with the Samurai Incense Holder. Sculpted with intricate Japanese armor details, the warrior holds your incense stick aloft like a katana blade over a sleek elongated tray that catches ash cleanly.\n\nKey Highlights:\n• Detailed sculpted Japanese Samurai armor and helmet.\n• Solid one-piece construction for lasting stability.\n• Open through-hole grip for effortless mounting and cleaning.\n• Elongated ash-catcher tray with raised rim to keep surfaces clean.\n• Sleek matte satin black finish tailored for modern desks and rooms.';
    const dimsAr = '25 × 5 × 10.3 سم';
    const dimsEn = '25 × 5 × 10.3 cm';
    const matAr = 'بلاستيك PLA عالي الجودة — أسود مطفي ساتان';
    const matEn = 'High-quality 3D-printed PLA — Matte Satin Black';
    const careAr =
      'تُفرّغ القاعدة من الرماد بعد أن يبرد تمامًا وتُمسح بقطعة قماش ناعمة. يُحفظ بعيدًا عن اللهب المباشر والحرارة العالية.';
    const careEn =
      'Empty cooled ash after use and wipe gently with a soft cloth. Keep away from open flames and high heat.';

    const existing = await db
      .prepare("SELECT id FROM products WHERE slug = 'samurai-incense-holder'")
      .first<{ id: number }>()
      .catch(() => null);

    if (!existing) {
      const info = await db
        .prepare(`
          INSERT OR IGNORE INTO products (
            name, name_en, slug, sku, category_id,
            short_description, short_description_en,
            full_description, full_description_en,
            regular_price, sale_price, stock_quantity, low_stock_threshold, status,
            is_featured, is_new_arrival, is_best_seller, is_demo, main_image,
            specifications_json, dimensions, dimensions_en,
            materials, materials_en, care_info, care_info_en,
            tags_json, sales_count, views_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          nameAr,
          nameEn,
          'samurai-incense-holder',
          '2BS-INC01',
          null,
          shortAr,
          shortEn,
          fullAr,
          fullEn,
          350,
          null,
          15,
          5,
          'published',
          0,
          1,
          0,
          0,
          SAMURAI_INCENSE_IMAGES[0],
          JSON.stringify(specs),
          dimsAr,
          dimsEn,
          matAr,
          matEn,
          careAr,
          careEn,
          JSON.stringify(tags),
          0,
          0
        )
        .run();

      if (info.meta.changes) {
        const productId = Number(info.meta.last_row_id);
        await db.batch(
          SAMURAI_INCENSE_IMAGES.map((imgUrl, idx) =>
            db
              .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
              .bind(productId, imgUrl, idx, idx === 0 ? 1 : 0)
          )
        );
      }
    } else {
      await db
        .prepare(`
          UPDATE products
          SET name = ?, name_en = ?,
              short_description = ?, short_description_en = ?,
              full_description = ?, full_description_en = ?,
              specifications_json = ?,
              dimensions = ?, dimensions_en = ?,
              materials = ?, materials_en = ?,
              care_info = ?, care_info_en = ?,
              tags_json = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        .bind(
          nameAr,
          nameEn,
          shortAr,
          shortEn,
          fullAr,
          fullEn,
          JSON.stringify(specs),
          dimsAr,
          dimsEn,
          matAr,
          matEn,
          careAr,
          careEn,
          JSON.stringify(tags),
          existing.id
        )
        .run();
    }

    await db.batch([
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('samurai_incense_v1', 'true', datetime('now'))"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('samurai_polish_v6', 'true', datetime('now'))"),
    ]);
  } catch {
    // Non-fatal one-time product seed guard
  }
}

async function ensureDachshundHolderProductV1(db: D1Database): Promise<void> {
  try {
    const doneV6 = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'dachshund_polish_v6'")
      .first<{ key: string }>()
      .catch(() => null);
    if (doneV6) return;

    const specs = [
      { label: 'المقاس', value: '24.2 × 7.9 × 8.1 سم (يناسب ساندوتش حتى 18 سم)' },
      { label: 'اللون', value: 'بني كستنائي غامق مع تفاصيل سوداء' },
      { label: 'الخامة', value: 'بلاستيك PLA فاخر بتشطيب مطفي ساتان ناعم' },
      { label: 'القاعدة', value: 'مسطحة بالكامل لثبات ممتاز على الأطباق والسفرة' },
    ];
    const tags = ['حامل هوت دوج', 'حامل ساندوتشات', 'داشهند', 'ديكور سفرة', 'بني كستنائي', 'هدية'];
    const nameAr = 'حامل هوت دوج داشهند';
    const nameEn = 'Dachshund Hot Dog Holder';
    const shortAr =
      'حامل هوت دوج أنيق على شكل كلب داشهند يثبّت الساندوتش بثبات وأناقة على السفرة بدون فوضى.';
    const shortEn =
      'A charming Dachshund-shaped hot dog holder that keeps your sandwich upright, neat, and mess-free on the table.';
    const fullAr =
      'ارتقِ بطريقة تقديم سفرتك مع حامل الهوت دوج بتصميم كلب الداشهند الجذاب. مصمّم بانحناءات ناعمة وملامح وجه معبّرة وتجويف مريح يثبّت الساندوتش بثبات وأناقة — مثالي للوجبات العائلية وتجمّعات الأصدقاء أو كهدية مميزة.\n\nأبرز المميزات:\n• تجويف مريح يثبّت ساندوتشات الهوت دوج والفينو بدون ما تقع أو تبهدل الطبق.\n• قاعدة مسطحة لثبات ممتاز على الأطباق والسفرة.\n• تفاصيل وجه سوداء بارزة تمنحه شكلاً أنيقاً ولافتاً.\n• تشطيب مطفي ساتان ناعم وعالي الدقة.';
    const fullEn =
      'Elevate your table presentation with this charming Dachshund-shaped hot dog holder. Crafted with smooth sculptural curves, expressive facial details, and a contoured cavity that cradles your sandwich neatly and securely—perfect for family meals, gatherings with friends, or as a fun, memorable gift.\n\nKey Highlights:\n• Contoured cavity keeps hot dogs and rolls upright, neat, and mess-free.\n• Fully flat base for solid stability on plates and dining tables.\n• Crisp contrasting jet-black facial accents for a clean, standout look.\n• Smooth matte-satin 3D-printed finish.';
    const dimensionsAr = '24.2 × 7.9 × 8.1 سم (يناسب ساندوتش حتى 18 سم)';
    const dimensionsEn = '24.2 × 7.9 × 8.1 cm (fits sandwiches up to 18 cm)';
    const materialsAr = 'بلاستيك PLA فاخر مطبوع ثلاثي الأبعاد — بني كستنائي غامق بتشطيب مطفي ناعم';
    const materialsEn = 'Premium 3D-printed PLA — Warm Chestnut Dark Brown with matte-satin finish';
    const careAr =
      'يُفضّل وضع ورقة زبدة أو منديل تقديم أسفل الساندوتش، ويُغسل يدويًا بماء فاتر وصابون لطيف دون غسالة أطباق أو ميكروويف.';
    const careEn =
      'Recommended with parchment liner paper under hot sandwiches. Hand-wash gently with lukewarm water and mild soap; not dishwasher or microwave safe.';

    const existing = await db
      .prepare("SELECT id FROM products WHERE slug = 'dachshund-hotdog-holder'")
      .first<{ id: number }>()
      .catch(() => null);

    if (!existing) {
      const info = await db
        .prepare(`
          INSERT OR IGNORE INTO products (
            name, name_en, slug, sku, category_id,
            short_description, short_description_en,
            full_description, full_description_en,
            regular_price, sale_price, stock_quantity, low_stock_threshold, status,
            is_featured, is_new_arrival, is_best_seller, is_demo, main_image,
            specifications_json, dimensions, dimensions_en,
            materials, materials_en, care_info, care_info_en,
            tags_json, sales_count, views_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          nameAr,
          nameEn,
          'dachshund-hotdog-holder',
          '2BS-HLD01',
          null,
          shortAr,
          shortEn,
          fullAr,
          fullEn,
          650,
          550,
          30,
          5,
          'published',
          0,
          1,
          0,
          0,
          DACHSHUND_HOLDER_IMAGES[0],
          JSON.stringify(specs),
          dimensionsAr,
          dimensionsEn,
          materialsAr,
          materialsEn,
          careAr,
          careEn,
          JSON.stringify(tags),
          0,
          0
        )
        .run();

      if (info.meta.changes) {
        const productId = Number(info.meta.last_row_id);
        await db.batch(
          DACHSHUND_HOLDER_IMAGES.map((imgUrl, idx) =>
            db
              .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
              .bind(productId, imgUrl, idx, idx === 0 ? 1 : 0)
          )
        );
      }
    } else {
      await db.batch([
        db
          .prepare(`
            UPDATE products
            SET name = ?, name_en = ?,
                short_description = ?, short_description_en = ?,
                full_description = ?, full_description_en = ?,
                regular_price = ?, sale_price = ?,
                main_image = ?,
                specifications_json = ?,
                dimensions = ?, dimensions_en = ?,
                materials = ?, materials_en = ?,
                care_info = ?, care_info_en = ?,
                tags_json = ?, updated_at = datetime('now')
            WHERE id = ?
          `)
          .bind(
            nameAr,
            nameEn,
            shortAr,
            shortEn,
            fullAr,
            fullEn,
            650,
            550,
            DACHSHUND_HOLDER_IMAGES[0],
            JSON.stringify(specs),
            dimensionsAr,
            dimensionsEn,
            materialsAr,
            materialsEn,
            careAr,
            careEn,
            JSON.stringify(tags),
            existing.id
          ),
        db.prepare('DELETE FROM product_images WHERE product_id = ?').bind(existing.id),
        db.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(existing.id),
        ...DACHSHUND_HOLDER_IMAGES.map((imgUrl, idx) =>
          db
            .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
            .bind(existing.id, imgUrl, idx, idx === 0 ? 1 : 0)
        ),
      ]);
    }

    // Also polish Safi product copy & dimensions if present in D1
    const existingSafi = await db
      .prepare("SELECT id FROM products WHERE slug = 'safi'")
      .first<{ id: number }>()
      .catch(() => null);
    if (existingSafi) {
      const safiSpecs = [
        { label: 'المقاس', value: 'الارتفاع 15.2 سم × قطر القاعدة 12.6 سم' },
        { label: 'التثبيت', value: 'نظام مغناطيسي مخفي قابل للفك والتركيب بسهولة' },
        { label: 'الصوت والشحن', value: 'سماعة مدمجة وزر تشغيل جانبي مع شحن USB-C' },
        { label: 'اللون والتشطيب', value: 'تشطيب يدوي فاخر وقاعدة بني داكن مطفي' },
      ];
      await db
        .prepare(`
          UPDATE products
          SET short_description = ?, short_description_en = ?,
              full_description = ?, full_description_en = ?,
              specifications_json = ?,
              dimensions = ?, dimensions_en = ?,
              materials = ?, materials_en = ?,
              care_info = ?, care_info_en = ?,
              updated_at = datetime('now')
          WHERE id = ?
        `)
        .bind(
          'مجسم كاريكاتير ثلاثي الأبعاد بتشطيب يدوي فاخر، يثبت مغناطيسيًا فوق قاعدة صوتية دائرية قابلة للشحن عبر USB-C.',
          'A bespoke hand-finished 3D caricature figurine mounted magnetically on a sleek matte dark brown USB-C rechargeable talking base.',
          'حوّل لحظاتك المميزة إلى قطعة تذكارية فريدة مع مجسم Safi الناطق من 2b SAYS. مصمّم بعناية بتفاصيل وجه معبّرة وألوان يدوية أنيقة فوق قاعدة صوتية دائرية باللون البني الداكن المطفي.\n\nيثبت المجسم بسلاسة على القاعدة بنظام تثبيت مغناطيسي مخفي يمنحه ثباتاً قوياً مع سهولة الفك والتركيب، وبضغطة زر واحدة على جانب القاعدة يُشغّل رسالتك الصوتية الخاصة بصوت نقي عبر بطارية قابلة للشحن بـ USB-C.',
          'Turn unforgettable moments into a one-of-a-kind keepsake with this custom collectible talking figurine by 2b SAYS. Sculpted with expressive details and hand-finished tones, it pairs effortlessly with our signature matte dark brown circular audio base.\n\nThe figurine attaches seamlessly via a hidden magnetic mount for secure display and easy removal. Press the side button to play your personal voice message through the built-in speaker, powered by a USB-C rechargeable battery.',
          JSON.stringify(safiSpecs),
          'الارتفاع 15.2 سم × قطر القاعدة 12.6 سم',
          '15.2 cm height × 12.6 cm base diameter',
          'تشطيب فني يدوي وقاعدة صوتية دائرية قابلة للشحن عبر USB-C',
          'Hand-finished sculpted figurine with USB-C rechargeable circular audio base',
          'يُمسح بلطف بقطعة قماش ناعمة وجافة دون استخدام الماء أو الكحول، ويُحفظ بعيدًا عن أشعة الشمس المباشرة والحرارة العالية. يُشحن بكابل USB-C ويُفصل بعد اكتمال الشحن.',
          'Dust gently with a soft dry cloth without water or alcohol, and display indoors away from direct sunlight and heat. Recharge via USB-C and unplug once charged.',
          existingSafi.id
        )
        .run();
    }

    await db.batch([
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('dachshund_holder_v1', 'true', datetime('now'))"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('dachshund_3d_copy_v2', 'true', datetime('now'))"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('dachshund_images_v3', 'true', datetime('now'))"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('dachshund_copy_v4', 'true', datetime('now'))"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('dachshund_chestnut_v5', 'true', datetime('now'))"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('dachshund_polish_v6', 'true', datetime('now'))"),
    ]);
  } catch {
    // Non-fatal one-time product seed guard
  }
}

async function ensureSpidermanPopcornProductV1(db: D1Database): Promise<void> {
  try {
    const done = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'spiderman_popcorn_copy_v2'")
      .first<{ key: string }>()
      .catch(() => null);
    if (done) return;

    const specs = [
      { label: 'المقاس الخارجي', value: '13 × 16 × 12.6 سم' },
      { label: 'السعة الداخلية', value: '1.3 لتر تقريباً (مثالية لحصة فشار وسناكس مشبعة)' },
      { label: 'الخامة', value: 'بلاستيك PLA فاخر عالي الجودة مطبوع ثلاثي الأبعاد بتشطيب ناعم ومتين' },
      { label: 'التصميم', value: 'تصميم داخلي أملس لسهولة التنظيف وقاعدة ثابتة ومريحة' },
    ];
    const tags = ['بولة فشار', 'علبة فشار', 'سبايدر مان', 'سهرات الأفلام', 'أبطال خارقين', 'ديكور غرفة', 'هدية'];
    const nameAr = 'بولة فشار سبايدر مان';
    const nameEn = 'Spider-Man Popcorn Bowl';
    const shortAr =
      'بولة فشار سبايدر مان بتصميم ثلاثي الأبعاد فخم وتفاصيل محفورة بدقة عالية، مثالية لسهرات الأفلام والسناكس أو كقطعة ديكور مميزة.';
    const shortEn =
      'Premium 3D-printed Spider-Man Head Popcorn Bowl with crisply engraved web lines and a smooth, easy-to-clean interior—perfect for movie nights and snacks.';
    const fullAr =
      'عيش أجواء السينما في بيتك مع بولة فشار سبايدر مان بتصميم ثلاثي الأبعاد فخم وتفاصيل محفورة بدقة عالية ولمسة نهائية ناعمة جداً. مثالية لسهرات الأفلام، تقديم الفشار والسناكس، أو كقطعة ديكور مميزة على مكتبك أو في غرفة المعيشة، وهدية رائعة لكل عشاق سبايدر مان. تصميم داخلي أملس تماماً لسهولة التنظيف وقاعدة ثابتة ومريحة للاستخدام اليومي.';
    const fullEn =
      'Bring movie-theater energy to your living room with this premium 3D-printed Spider-Man Head Popcorn Bowl. Featuring crisply engraved iconic web lines, bold sculpted black-and-white eyes, and a glass-smooth, easy-to-clean interior, it’s perfect for movie nights, popcorn, and snacks — or as a standout collectible display piece and gift for any Spider-Man fan.';
    const dimsAr = '13 × 16 × 12.6 سم (السعة الداخلية: 1.3 لتر تقريباً)';
    const dimsEn = '13 × 16 × 12.6 cm (Internal Capacity: Approx. 1.3 Liters)';
    const matAr = 'بلاستيك PLA فاخر عالي الجودة مطبوع ثلاثي الأبعاد بتشطيب ناعم ومتين';
    const matEn = 'Premium High-Quality 3D-Printed PLA Plastic with a smooth, durable satin finish';
    const careAr =
      'يُغسل يدويًا بماء فاتر وصابون لطيف، ويُفضّل وضع ورقة زبدة أو كيس تقديم مع الفشار الساخن. غير مناسب لغسالة الأطباق أو الميكروويف.';
    const careEn =
      'Hand-wash gently with lukewarm water and mild soap; optional liner paper recommended for hot popcorn. Not dishwasher or microwave safe.';

    const existing = await db
      .prepare("SELECT id FROM products WHERE slug = 'spiderman-popcorn-bucket'")
      .first<{ id: number }>()
      .catch(() => null);

    if (!existing) {
      const inserted = await db
        .prepare(`
          INSERT INTO products (
            name, name_en, slug, sku, category_id,
            short_description, short_description_en,
            full_description, full_description_en,
            regular_price, sale_price, stock_quantity, low_stock_threshold,
            status, is_featured, is_new_arrival, is_best_seller, is_demo,
            main_image, specifications_json,
            dimensions, dimensions_en,
            materials, materials_en,
            care_info, care_info_en,
            tags_json, sales_count, views_count, created_at, updated_at
          ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 0, 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, datetime('now'), datetime('now'))
        `)
        .bind(
          nameAr,
          nameEn,
          'spiderman-popcorn-bucket',
          '2BS-POP01',
          shortAr,
          shortEn,
          fullAr,
          fullEn,
          650,
          550,
          20,
          5,
          SPIDERMAN_POPCORN_IMAGES[0],
          JSON.stringify(specs),
          dimsAr,
          dimsEn,
          matAr,
          matEn,
          careAr,
          careEn,
          JSON.stringify(tags)
        )
        .run();

      const productId = Number(inserted.meta?.last_row_id || 0);
      if (productId > 0) {
        await db.batch(
          SPIDERMAN_POPCORN_IMAGES.map((imgUrl, idx) =>
            db
              .prepare(
                'INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)'
              )
              .bind(productId, imgUrl, idx, idx === 0 ? 1 : 0)
          )
        );
      }
    } else {
      await db
        .prepare(`
          UPDATE products
          SET name = ?, name_en = ?,
              short_description = ?, short_description_en = ?,
              full_description = ?, full_description_en = ?,
              specifications_json = ?,
              dimensions = ?, dimensions_en = ?,
              materials = ?, materials_en = ?,
              care_info = ?, care_info_en = ?,
              tags_json = ?,
              updated_at = datetime('now')
          WHERE id = ?
        `)
        .bind(
          nameAr,
          nameEn,
          shortAr,
          shortEn,
          fullAr,
          fullEn,
          JSON.stringify(specs),
          dimsAr,
          dimsEn,
          matAr,
          matEn,
          careAr,
          careEn,
          JSON.stringify(tags),
          existing.id
        )
        .run();
    }

    await db.batch([
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('spiderman_popcorn_v1', 'true', datetime('now'))"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('spiderman_popcorn_copy_v2', 'true', datetime('now'))"),
    ]);
  } catch {
    // Non-fatal one-time product seed guard
  }
}

async function ensureUnifiedCharactersCategoryV7(db: D1Database): Promise<void> {
  try {
    const done = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'unified_characters_v7'")
      .first<{ key: string }>();
    if (done) return;

    let charsCat = await db
      .prepare("SELECT id FROM categories WHERE slug = 'characters'")
      .first<{ id: number }>();

    if (!charsCat) {
      const firstOld = await db
        .prepare("SELECT id FROM categories WHERE slug IN ('comedy-icons', 'egyptian-home', 'viral-trends', 'shaabi-tarab') ORDER BY sort_order ASC, id ASC LIMIT 1")
        .first<{ id: number }>();
      if (firstOld) {
        await db
          .prepare(
            "UPDATE categories SET slug = 'characters', name = 'الشخصيات', name_en = 'Characters', description = 'المجسم المخصص وكل الشخصيات الصوتية المرسومة يدويًا في مكان واحد.', description_en = 'Custom talking figurines and all hand-painted voice characters in one collection.', image_url = ?, sort_order = 1, is_visible = 1 WHERE id = ?"
          )
          .bind(FIGURINE_IMAGES.customBlankHero, firstOld.id)
          .run();
        charsCat = { id: firstOld.id };
      } else {
        await db
          .prepare(
            "INSERT OR IGNORE INTO categories (name, name_en, slug, description, description_en, image_url, sort_order, is_visible) VALUES ('الشخصيات', 'Characters', 'characters', 'المجسم المخصص وكل الشخصيات الصوتية المرسومة يدويًا في مكان واحد.', 'Custom talking figurines and all hand-painted voice characters in one collection.', ?, 1, 1)"
          )
          .bind(FIGURINE_IMAGES.customBlankHero)
          .run();
        charsCat = await db
          .prepare("SELECT id FROM categories WHERE slug = 'characters'")
          .first<{ id: number }>();
      }
    }

    if (charsCat) {
      await db.batch([
        db
          .prepare(
            "UPDATE products SET category_id = ? WHERE category_id IN (SELECT id FROM categories WHERE slug IN ('comedy-icons', 'egyptian-home', 'viral-trends', 'shaabi-tarab')) OR slug IN ('custom-your-figurine', 'safi', 'el-meallem-sultan', 'tante-ensherah', 'el-osta-reda', 'kimo-trend', 'sett-el-kol', 'el-nigm-el-shaabi', 'tarab-star-edition')"
          )
          .bind(charsCat.id),
        db.prepare(
          "DELETE FROM categories WHERE slug IN ('comedy-icons', 'egyptian-home', 'viral-trends', 'shaabi-tarab')"
        ),
        db.prepare("UPDATE categories SET sort_order = 2 WHERE slug = 'keychains' AND sort_order > 2"),
      ]);
    }

    await db
      .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('unified_characters_v7', 'true', datetime('now'))")
      .run();
  } catch {
    // Non-fatal category consolidation guard
  }
}

async function ensureBatmanPopcornProductV1(db: D1Database): Promise<void> {
  try {
    const done = await db
      .prepare("SELECT key FROM store_settings WHERE key = 'batman_popcorn_v1'")
      .first<{ key: string }>()
      .catch(() => null);
    if (done) return;

    const specs = [
      { label: 'المقاس الخارجي', value: 'العرض 13.1 × العمق 16.1 × ارتفاع البولة 12.6 سم' },
      { label: 'الارتفاع الكلي مع الأذنين', value: '18 سم' },
      { label: 'السعة الداخلية', value: '1.47 لتر' },
      {
        label: 'الخامة والتشطيب',
        value: 'بلاستيك PLA عالي الجودة بتشطيب فائق النعومة من الداخل والخارج لسهولة التنظيف',
      },
    ];
    const tags = ['بولة فشار', 'باتمان', 'فارس الظلام', 'سهرات الأفلام', 'أبطال خارقين', 'ديكور غرفة', 'هدية'];
    const nameAr = 'بولة فشار باتمان';
    const nameEn = 'Batman Head Popcorn Bowl';
    const shortAr =
      'بولة فشار ثلاثية الأبعاد على شكل رأس باتمان بتفاصيل قناع "فارس الظلام" الأيقونية، مثالية لسهرات الأفلام والسناكس أو كقطعة ديكور مميزة.';
    const shortEn =
      'Batman Head 3D Printed Popcorn Bowl — Dark Knight Edition with sculpted cowl details and an ultra-smooth interior for movie nights and snacks.';
    const fullAr =
      'حوّل سهرة الأفلام لتجربة سينمائية فريدة مع بولة الفشار المصممة على شكل رأس باتمان بتفاصيل قناع "فارس الظلام" الأيقونية، والخطوط المحفورة الدقيقة، وتشطيب فائق النعومة من الداخل والخارج لسهولة التنظيف. تصميم عصري متين ومثالي لتقديم الفشار والسناكس في ليالي الأفلام، أو كقطعة ديكور مميزة وهدية رائعة لعشاق باتمان والأبطال الخارقين.';
    const fullEn =
      'Elevate your movie nights with this iconic Batman Head Popcorn Bowl, crafted with precision sculpted cowl details, clean engraved armor lines, and an ultra-smooth interior for effortless cleaning. Stylish, durable, and functional—perfect for serving popcorn and snacks during movie marathons, or as a bold collectible gift for Batman and DC fans.';
    const dimsAr =
      'العرض 13.1 × العمق 16.1 × ارتفاع البولة 12.6 سم (الارتفاع الكلي مع الأذنين: 18 سم) — السعة الداخلية: 1.47 لتر';
    const dimsEn =
      'Width 13.1 × Depth 16.1 × Bowl Height 12.6 cm (Total height with ears: 18.0 cm) · Capacity: 1.47 Liters';
    const matAr = 'بلاستيك PLA عالي الجودة (طباعة ثلاثية الأبعاد احترافية بتشطيب ناعم ومتين)';
    const matEn = 'Premium 3D-Printed PLA Plastic (smooth, lightweight, and durable finish)';
    const careAr =
      'يُغسل يدويًا بماء فاتر وصابون لطيف، ويُفضّل وضع ورقة زبدة أو كيس تقديم مع الفشار الساخن. غير مناسب لغسالة الأطباق أو الميكروويف.';
    const careEn =
      'Hand-wash gently with lukewarm water and mild soap; optional liner paper recommended for hot popcorn. Not dishwasher or microwave safe.';

    const existing = await db
      .prepare("SELECT id FROM products WHERE slug = 'batman-popcorn-bowl'")
      .first<{ id: number }>()
      .catch(() => null);

    if (!existing) {
      const inserted = await db
        .prepare(`
          INSERT INTO products (
            name, name_en, slug, sku, category_id,
            short_description, short_description_en,
            full_description, full_description_en,
            regular_price, sale_price, stock_quantity, low_stock_threshold,
            status, is_featured, is_new_arrival, is_best_seller, is_demo,
            main_image, specifications_json,
            dimensions, dimensions_en,
            materials, materials_en,
            care_info, care_info_en,
            tags_json, sales_count, views_count, created_at, updated_at
          ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 0, 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, datetime('now'), datetime('now'))
        `)
        .bind(
          nameAr,
          nameEn,
          'batman-popcorn-bowl',
          '2BS-POP02',
          shortAr,
          shortEn,
          fullAr,
          fullEn,
          650,
          550,
          20,
          5,
          BATMAN_POPCORN_IMAGES[0],
          JSON.stringify(specs),
          dimsAr,
          dimsEn,
          matAr,
          matEn,
          careAr,
          careEn,
          JSON.stringify(tags)
        )
        .run();

      const productId = Number(inserted.meta?.last_row_id || 0);
      if (productId > 0) {
        await db.batch(
          BATMAN_POPCORN_IMAGES.map((imgUrl, idx) =>
            db
              .prepare(
                'INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)'
              )
              .bind(productId, imgUrl, idx, idx === 0 ? 1 : 0)
          )
        );
      }
    }

    await db
      .prepare("INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('batman_popcorn_v1', 'true', datetime('now'))")
      .run();
  } catch {
    // Non-fatal one-time product seed guard
  }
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
          'كيمو تريند بهودي 2b SAYS الأسود والليموني، السماعة حول الرقبة والموبايل بالرينج لايت. مثالي لمكاتب الجيمينج والستريمرز مع إمكانية إضافة صوتك أو تريندك المفضل.',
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
          `بدأت فكرة 2b SAYS لتقديم هدايا ومجسمات مختلفة بروح مصرية خفيفة الدم وجودة استوديو عالية.\n\nكل مجسم يُصب ويُلوّن بعناية ويقف على قاعدة خشبية طبيعية مزوّدة بسماعة مدمجة يمكنك تشغيل إفيهات كوميدية عليها أو إضافة تسجيلك الصوتي الخاص، كما نوفر تشكيلة مميزة من الميداليات ثلاثية الأبعاد لأشهر الأبطال.\n\nنراجع كل قطعة قبل التغليف والشحن لضمان وصولها كهدية مثالية لجميع محافظات مصر.`,
          FIGURINE_IMAGES.trendCreator
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = ?
           WHERE slug = 'contact-us' AND body_markdown LIKE '%أو التوافر؟%'`
        )
        .bind(
          `هل لديك استفسار عن المقاسات أو إضافة صوتك الخاص أو حالة طلبك؟\n\nواتساب وهاتف: 01554941515\nالبريد الإلكتروني: support@2bsays.com\nساعات العمل: من السبت إلى الخميس، من 10 صباحًا حتى 8 مساءً بتوقيت القاهرة.\n\nيرجى تجهيز رقم الطلب عند التواصل معنا حتى نتمكن من مساعدتك بأسرع وقت.`
        ),
      db
        .prepare(
          `UPDATE cms_pages
           SET body_markdown = ?
           WHERE slug = 'terms-conditions' AND body_markdown LIKE '%نموذج تجريبي%'`
        )
        .bind(
          `جميع الأسعار في متجر 2b SAYS معروضة بالجنيه المصري. لا يوجد دفع إلكتروني داخل الموقع؛ يبدأ تجهيز المجسمات المخصصة بالصوت بعد تأكيد الطلب وترتيب ديبوزيت 50% أو كامل المبلغ عبر واتساب.\n\nيتم تحديث المخزون تلقائيًا مع كل طلب مؤكد.`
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

async function migrateBrandIdentityTo2bSays(db: D1Database): Promise<void> {
  try {
    const settingsRow = await db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_settings'")
      .first<{ value_json: string }>();

    if (settingsRow?.value_json) {
      try {
        const parsed = JSON.parse(settingsRow.value_json) as Partial<StoreSettings>;
        const general = { ...DEFAULT_STORE_SETTINGS.general, ...(parsed.general || {}) };
        const seo = { ...DEFAULT_STORE_SETTINGS.seo, ...(parsed.seo || {}) };
        let changed = false;

        if (!general.storeName || /^(13playx|bimmypo)$/i.test(general.storeName.trim())) {
          general.storeName = '2b SAYS';
          changed = true;
        }
        if (
          !general.logoUrl ||
          general.logoUrl.includes('photo_2026-12-07') ||
          general.logoUrl.includes('image_f3d125c1')
        ) {
          general.logoUrl = DEFAULT_STORE_SETTINGS.general.logoUrl;
          changed = true;
        }
        if (!general.email || /@(13playx|bimmypo)\.com$/i.test(general.email.trim())) {
          general.email = 'support@2bsays.com';
          changed = true;
        }
        if (general.description && /(13PlayX|bimmypo)/i.test(general.description)) {
          general.description = general.description.replace(/13PlayX|bimmypo/gi, '2b SAYS');
          changed = true;
        }
        if (seo.metaTitle && /(13PlayX|bimmypo)/i.test(seo.metaTitle)) {
          seo.metaTitle = seo.metaTitle.replace(/13PlayX|bimmypo/gi, '2b SAYS');
          changed = true;
        }
        if (seo.metaDescription && /(13PlayX|bimmypo)/i.test(seo.metaDescription)) {
          seo.metaDescription = seo.metaDescription.replace(/13PlayX|bimmypo/gi, '2b SAYS');
          changed = true;
        }
        if (
          !seo.ogImage ||
          seo.ogImage.includes('photo_2026-12-07') ||
          seo.ogImage.includes('image_f3d125c1')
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
            appearance: { ...DEFAULT_STORE_SETTINGS.appearance, ...(parsed.appearance || {}) },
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

    await db.batch([
      db.prepare("UPDATE products SET full_description = REPLACE(REPLACE(full_description, '13PlayX', '2b SAYS'), 'bimmypo', '2b SAYS') WHERE full_description LIKE '%13PlayX%' OR full_description LIKE '%bimmypo%'"),
      db.prepare("UPDATE cms_pages SET body_markdown = REPLACE(REPLACE(REPLACE(body_markdown, 'support@13playx.com', 'support@2bsays.com'), '13PlayX', '2b SAYS'), 'bimmypo', '2b SAYS') WHERE body_markdown LIKE '%13PlayX%' OR body_markdown LIKE '%13playx%' OR body_markdown LIKE '%bimmypo%'"),
      db.prepare("UPDATE homepage_sections SET title = REPLACE(REPLACE(title, '13PlayX', '2b SAYS'), 'bimmypo', '2b SAYS'), subtitle = REPLACE(REPLACE(subtitle, '13PlayX', '2b SAYS'), 'bimmypo', '2b SAYS'), content_json = REPLACE(REPLACE(content_json, '13PlayX', '2b SAYS'), 'bimmypo', '2b SAYS') WHERE title LIKE '%13PlayX%' OR subtitle LIKE '%13PlayX%' OR content_json LIKE '%13PlayX%' OR title LIKE '%bimmypo%' OR subtitle LIKE '%bimmypo%' OR content_json LIKE '%bimmypo%'"),
      db.prepare("INSERT OR REPLACE INTO store_settings (key, value_json) VALUES ('brand_2bsays_v1', 'true')"),
    ]);
  } catch {
    // Non-fatal brand migration guard
  }
}

async function seedIfEmpty(db: D1Database): Promise<void> {
  const settingsRow = await db
    .prepare("SELECT key FROM store_settings WHERE key = 'store_settings'")
    .first<{ key: string }>();
  if (!settingsRow) {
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
          'عن 2b SAYS',
          'مجسمات مصرية بالصوت وميداليات 3D تُصنع خصيصًا.',
          `نبتكر في 2b SAYS مجسمات كوميدية مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، إلى جانب تشكيلة ميداليات ثلاثية الأبعاد للأبطال.\n\nتُصنع كل قطعة عند الطلب وتُراجع يدويًا قبل التغليف الواقي والشحن إلى جميع محافظات مصر.`,
          FIGURINE_IMAGES.trendCreator
        ),
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'contact-us',
          'تواصل معنا',
          'دعم مباشر عبر واتساب والهاتف والبريد.',
          `واتساب وهاتف: 01554941515\nالبريد: support@2bsays.com\nالمواعيد: السبت إلى الخميس (10 ص – 8 م).\n\nيرجى تجهيز رقم الطلب عند التواصل.`,
          ''
        ),
      db
        .prepare('INSERT OR IGNORE INTO cms_pages (slug, title, subtitle, body_markdown, hero_image_url) VALUES (?, ?, ?, ?, ?)')
        .bind(
          'privacy-policy',
          'سياسة الخصوصية',
          'حماية بيانات طلباتك في 2b SAYS.',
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
          `تُصنع جميع منتجات 2b SAYS خصيصًا عند الطلب، وتستغرق مدة التجهيز والتوصيل من 8 إلى 10 أيام عمل لجميع محافظات مصر بعد تأكيد الطلب.\n\nالطلبات التي تتجاوز 4,000 ج.م تحصل على شحن مجاني تلقائيًا.`,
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
        .prepare('INSERT OR IGNORE INTO categories (name, name_en, slug, description, description_en, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(
          'الشخصيات',
          'Characters',
          'characters',
          'المجسم المخصص وكل الشخصيات الصوتية المرسومة يدويًا في مكان واحد.',
          'Custom talking figurines and all hand-painted voice characters in one collection.',
          FIGURINE_IMAGES.customBlankHero,
          1,
          1
        ),
      db
        .prepare('INSERT OR IGNORE INTO categories (name, name_en, slug, description, description_en, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(
          'ميداليات 3D',
          '3D Keychains',
          'keychains',
          'ميداليات مجسمة للأبطال الخارقين للمفاتيح والشنط.',
          'Sculpted 3D superhero keychains for keys and bags.',
          KEYCHAIN_IMAGES.batman,
          2,
          1
        ),
    ]);
  }

  const prodRow = await db.prepare('SELECT COUNT(*) as cnt FROM products').first<{ cnt: number }>();
  if (forceInsert || (prodRow?.cnt || 0) === 0) {
    const catsRes = await db.prepare('SELECT id, slug FROM categories').all<{ id: number; slug: string }>();
    const catMap = new Map((catsRes.results || []).map((c) => [c.slug, c.id]));

    const catalogProducts: Array<{
      name: string;
      slug: string;
      sku: string;
      categoryId: number | null;
      shortDesc: string;
      fullDesc: string;
      regularPrice: number;
      salePrice: number | null;
      stock: number;
      lowStockThreshold: number;
      featured: number;
      newArrival: number;
      bestSeller: number;
      mainImage: string;
      extraImages?: string[];
      specs: Array<{ label: string; value: string }>;
      dimensions: string;
      materials: string;
      careInfo: string;
      tags: string[];
      salesCount: number;
      viewsCount: number;
      variants: Array<{
        name: string;
        option_value: string;
        price_delta: number;
        stock_quantity: number;
        sku_suffix: string;
      }>;
    }> = [
      {
        name: 'مجسمك الخاص بشكلك',
        slug: 'custom-your-figurine',
        sku: '2BS-CUST01',
        categoryId: catMap.get('characters') || null,
        shortDesc:
          'المنتج الرئيسي من 2b SAYS — مجسم يُنحت ويُلوّن يدويًا بشكلك وملابسك المفضلة فوق قاعدة بلاستيكية صوتية بتسجيلك الخاص.',
        fullDesc:
          'النموذج المصمت المعروض يمثّل القالب الفني الفاخر الذي ينحت عليه فنانو استوديو 2b SAYS ملامحك الحقيقية وملابسك وتفاصيلك بدقة عالية، ليقف فوق قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة وزر تشغيل يحفظ صوتك أو رسالتك الصوتية (بحد أقصى 10 ثواني).\n\nبعد تأكيد الطلب، أرسل لنا صورتك الواضحة والتسجيل الصوتي (10 ثواني فقط) عبر واتساب، وسيتولى فريق النحت والتلوين اليدوي تنفيذ مجسمك الفريد ومراجعة تفاصيله قبل الشحن خلال 8 إلى 10 أيام عمل.',
        regularPrice: 1950,
        salePrice: 1650,
        stock: 50,
        lowStockThreshold: 5,
        featured: 1,
        newArrival: 1,
        bestSeller: 1,
        mainImage: FIGURINE_IMAGES.customBlankHero,
        extraImages: [FIGURINE_IMAGES.customBlankAngle],
        specs: [
          { label: 'الارتفاع', value: '21 سم شامل القاعدة' },
          { label: 'التخصيص', value: 'نحت يدوي كامل لملامحك وملابسك من صورتك' },
          { label: 'القاعدة', value: 'قاعدة بلاستيكية متينة بسماعة مدمجة وزر تشغيل' },
          { label: 'مدة التسجيل الصوتي', value: '10 ثواني فقط' },
          { label: 'مدة التنفيذ', value: '8 إلى 10 أيام عمل بعد إرسال الصورة والصوت' },
        ],
        dimensions: '21 × 10.5 سم',
        materials: 'ريزن فني فاخر مرسوم يدويًا وقاعدة بلاستيكية صوتية متينة',
        careInfo: 'يُمسح بلطف بقطعة قماش جافة وناعمة بعيدًا عن الماء والحرارة المباشرة.',
        tags: ['مجسم بشكلك', 'تصميم خاص', 'مجسم مخصص', 'هدية فاخرة', 'بصوتك', 'المنتج الرئيسي'],
        salesCount: 240,
        viewsCount: 1450,
        variants: [
          { name: 'التخصيص', option_value: 'مجسم بشكلك + صوتك الخاص (10 ثواني)', price_delta: 0, stock_quantity: 30, sku_suffix: '-VOX' },
          { name: 'التخصيص', option_value: 'بشكلك وصوتك (10 ثواني) + علبة إهداء فاخرة', price_delta: 250, stock_quantity: 20, sku_suffix: '-LUX' },
        ],
      },
      {
        name: 'Safi',
        slug: 'safi',
        sku: '2BS-6641',
        categoryId: catMap.get('characters') || null,
        shortDesc:
          'A bespoke hand-finished 3D caricature figurine mounted magnetically on a sleek matte dark brown USB-C rechargeable talking base by 2b SAYS.',
        fullDesc:
          'Turn unforgettable moments into a one-of-a-kind luxury keepsake with this custom collectible talking figurine by 2b SAYS — TOYS & GAMES. Expertly sculpted to capture true-to-life facial identity, expressive hair details, and chic everyday styling, each figurine is finished in rich hand-painted tones and pairs effortlessly with our signature matte dark brown circular audio base.\n\nDesigned for both display and emotion, the figurine attaches seamlessly via a hidden dual neodymium magnetic mount—keeping it firmly upright while allowing effortless placement and removal. Press the tactile side button to play your personal voice message through the built-in high-clarity speaker, powered by an internal USB Type-C rechargeable battery for clean, cord-free enjoyment.',
        regularPrice: 1600,
        salePrice: null,
        stock: 1,
        lowStockThreshold: 5,
        featured: 0,
        newArrival: 1,
        bestSeller: 0,
        mainImage: SAFI_IMAGES[0],
        extraImages: [...SAFI_IMAGES.slice(1)],
        specs: [],
        dimensions:
          'Overall Assembled Size: 15.2 cm (H) × 12.6 cm (Ø) (152 × 126 mm) Figurine Size: 12.1 cm (H) × 5.5 cm (W) × 4.8 cm (D) (121 × 54.8 × 47.5 mm) Circular Audio Base: 12.6 cm (Diameter) × 3.1 cm (Height) (126 × 31 mm) Mounting: Dual flush neodymium magnetic mount (detachable & secure) Power & Audio: Built-in speaker, tactile side button, rechargeable via USB Type-C',
        materials: 'PLA',
        careInfo:
          "Gentle Cleaning: Dust lightly using a soft, dry microfiber cloth or a clean soft-bristle brush. Avoid water, alcohol, perfumes, or abrasive cleaners on both the figurine and the matte base. Keep Away from Heat & Sunlight: Display indoors away from direct sunlight, radiators, or high temperatures (above 45°C) to preserve the finish, colors, and structure. Safe USB-C Charging: Charge using a standard 5V / 1A USB Type-C cable and adapter. Do not press the play button or operate the device while the charger is connected, and unplug once charging is complete. Magnetic Handling: Lift and place the figurine gently straight up and down onto the magnetic base—avoid dropping or snapping it forcefully to protect the shoes and base surface. Moisture Protection: Keep the audio base, speaker perforations, and USB-C port completely dry at all times. Collectible Notice: This is a handcrafted decorative collectible, not a children's toy. Keep out of reach of small children due to delicate details and internal neodymium magnets.",
        tags: [],
        salesCount: 0,
        viewsCount: 1,
        variants: [],
      },
      {
        name: 'المعلم سلطان',
        slug: 'el-meallem-sultan',
        sku: '2BS-EG01',
        categoryId: catMap.get('characters') || null,
        shortDesc: 'شخصية القهوة البلدي بكوب الشاي بالنعناع فوق قاعدة بلاستيكية صوتية.',
        fullDesc:
          'يطل المعلم سلطان بالصديري النبيتي المطرز وشاربه المميز وكوب الشاي بالنعناع الساخن. قطعة من الريزن المرسوم يدويًا فوق قاعدة بلاستيكية بسماعة مدمجة، متاحة بإفيهات جاهزة أو بتسجيلك الصوتي الخاص.',
        regularPrice: 1450,
        salePrice: 1190,
        stock: 22,
        lowStockThreshold: 5,
        featured: 1,
        newArrival: 1,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.ahwaBoss,
        specs: [
          { label: 'الارتفاع', value: '18 سم شامل القاعدة' },
          { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
        ],
        dimensions: '18 × 10 سم',
        materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
        careInfo: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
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
        sku: '2BS-EG02',
        categoryId: catMap.get('characters') || null,
        shortDesc: 'النظارة المنخفضة وفنجان القهوة في أشهر رد فعل مصري كوميدي.',
        fullDesc:
          'تجمع طنط إنشراح بين القفطان الفيروزي المطرز وفنجان القهوة ونظرة الدهشة الشهيرة. قطعة مرسومة يدويًا على قاعدة بلاستيكية بسماعة، تناسب المكتب والمنزل بإفيهات جاهزة أو برسالتك الصوتية.',
        regularPrice: 1490,
        salePrice: 1250,
        stock: 19,
        lowStockThreshold: 5,
        featured: 0,
        newArrival: 1,
        bestSeller: 1,
        mainImage: FIGURINE_IMAGES.tanteDrama,
        specs: [
          { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
          { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
        ],
        dimensions: '19 × 10 سم',
        materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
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
        sku: '2BS-EG03',
        categoryId: catMap.get('characters') || null,
        shortDesc: 'الكاب ونظارة الأفياتور والسبحة وحركة اليد المصرية الشهيرة.',
        fullDesc:
          'يجسد الأسطى رضا روح الحكي في شوارع القاهرة بالكاب ونظارة الأفياتور والسبحة وحركته المعهودة. مرسوم يدويًا بتشطيب استوديو فوق قاعدة بلاستيكية صوتية قابلة لإعادة الشحن.',
        regularPrice: 1390,
        salePrice: 1150,
        stock: 16,
        lowStockThreshold: 5,
        featured: 1,
        newArrival: 1,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.taxiPhilosopher,
        specs: [
          { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
          { label: 'القاعدة', value: 'قاعدة بلاستيكية صوتية قابلة للشحن عبر USB-C' },
        ],
        dimensions: '19 × 10 سم',
        materials: 'ريزن متين وقاعدة بلاستيكية صوتية',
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
        sku: '2BS-EG04',
        categoryId: catMap.get('characters') || null,
        shortDesc: 'صانع المحتوى بالهودي الأسود والليموني والهاتف مع إضاءة الرينج لايت.',
        fullDesc:
          'يظهر كيمو تريند بهودي 2b SAYS والسماعة حول الرقبة والهاتف المزود برينج لايت. قطعة مثالية لمكاتب الجيمينج وصنّاع المحتوى، مع إمكانية اختيار أصوات التريند الجاهزة أو تسجيل صوتك.',
        regularPrice: 1550,
        salePrice: 1290,
        stock: 25,
        lowStockThreshold: 5,
        featured: 0,
        newArrival: 1,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.trendCreator,
        specs: [
          { label: 'الارتفاع', value: '19.5 سم شامل القاعدة' },
          { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
        ],
        dimensions: '19.5 × 10 سم',
        materials: 'ريزن بتشطيب مطفي وقاعدة بلاستيكية صوتية',
        careInfo: 'يُمسح بقطعة قماش جافة وخالية من الوبر.',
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
        sku: '2BS-EG05',
        categoryId: catMap.get('characters') || null,
        shortDesc: 'ست الكل في أشهر لقطة مصرية بالمريلة المزهرة والشبشب الأحمر.',
        fullDesc:
          'تستحضر الحاجة سعاد أجواء البيت المصري بتفاصيل المريلة المطرزة والنظارة والشبشب الأحمر المرفوع. هدية دافئة وخفيفة الظل فوق قاعدة بلاستيكية صوتية يمكنك تسجيل رسالتك عليها أو اختيار أشهر جُملها.',
        regularPrice: 1450,
        salePrice: 1190,
        stock: 20,
        lowStockThreshold: 5,
        featured: 1,
        newArrival: 0,
        bestSeller: 1,
        mainImage: FIGURINE_IMAGES.mamaShibshib,
        specs: [
          { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
          { label: 'القاعدة', value: 'بلاستيك متين بسماعة وزر تشغيل' },
        ],
        dimensions: '19 × 10 سم',
        materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
        careInfo: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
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
        sku: '2BS-EG06',
        categoryId: catMap.get('characters') || null,
        shortDesc: 'نجم الفرح الشعبي بالجاكيت الذهبي اللامع والمايكروفون.',
        fullDesc:
          'ينقل حمادة أبو الدهب بهجة الأفراح الشعبية بجاكيت الترتر الذهبي والمايكروفون والسلسلة ووقفة المسرح. مزود بقاعدة بلاستيكية بسماعة نقية لتشغيل الإفيهات الاحتفالية أو صوتك الخاص.',
        regularPrice: 1650,
        salePrice: 1390,
        stock: 14,
        lowStockThreshold: 4,
        featured: 0,
        newArrival: 0,
        bestSeller: 1,
        mainImage: FIGURINE_IMAGES.shaabiStar,
        specs: [
          { label: 'الارتفاع', value: '20 سم شامل القاعدة' },
          { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
        ],
        dimensions: '20 × 10.5 سم',
        materials: 'ريزن بلمسة ذهبية معدنية وقاعدة بلاستيكية صوتية',
        careInfo: 'يُنظف بفرشاة جافة للحفاظ على اللمعة المعدنية.',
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
        sku: '2BS-EG07',
        categoryId: catMap.get('characters') || null,
        shortDesc: 'الإصدار الخاص من استوديو 2b SAYS بالقفطان الأبيض المطرز على قاعدة بلاستيكية صوتية.',
        fullDesc:
          'القطعة الرئيسية في تشكيلة 2b SAYS بتفاصيل القفطان الأبيض والتطريز الذهبي الدقيق، تقف على قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة لتشغيل صوت الاستوديو أو رسالتك الخاصة.',
        regularPrice: 1890,
        salePrice: 1590,
        stock: 12,
        lowStockThreshold: 4,
        featured: 1,
        newArrival: 0,
        bestSeller: 0,
        mainImage: FIGURINE_IMAGES.tarabDiva,
        specs: [
          { label: 'الارتفاع', value: '22 سم شامل القاعدة' },
          { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
        ],
        dimensions: '22 × 11 سم',
        materials: 'ريزن بتشطيب ساتان وقاعدة بلاستيكية صوتية',
        careInfo: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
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
        sku: '2BS-KC01',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية باتمان مجسمة باللون الأسود المطفي مع ستراب سيليكون وشعار الخفاش.',
        fullDesc:
          'ميدالية باتمان ثلاثية الأبعاد بتفاصيل البدلة السوداء المطفية والحزام الذهبي، مزودة بحلقة معدنية متينة وستراب سيليكون مقاوم للقطع. اختيار عملي وأنيق لمفاتيح السيارة والحقائب.',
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
        sku: '2BS-KC02',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية سبايدر مان بوضعية إطلاق الشبكة وستراب أحمر منقوش.',
        fullDesc:
          'ميدالية سبايدر مان المجسمة بألوان أحمر وأزرق لامعة وتفاصيل شبكة بارزة، تأتي مع مشبك معدني أسود وستراب سيليكون أحمر للمفاتيح وحقائب الظهر.',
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
        sku: '2BS-KC03',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية آيرون مان بلمسة معدنية حمراء وذهبية مع مشبك ذهبي.',
        fullDesc:
          'ميدالية آيرون مان ثلاثية الأبعاد بتشطيب معدني أحمر وذهبي وتفاصيل مفاعل الصدر، مزودة بحلقة ومشبك ذهبي مطفي مع ستراب سيليكون بلون نبيتي.',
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
        sku: '2BS-KC04',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية ديدبول المجسمة بالسيفين وحبل مضفّر باللونين الأحمر والأسود.',
        fullDesc:
          'ميدالية ديدبول المجسمة بالغمزة الكوميدية والسيوف المتقاطعة على الظهر، مرفقة بمشبك معدني داكن وستراب مضفّر متين باللونين الأحمر والأسود.',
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
        sku: '2BS-KC05',
        categoryId: catMap.get('keychains') || null,
        shortDesc: 'ميدالية هالك المجسمة بوقفة القوة مع مشبك معدني وستراب أخضر.',
        fullDesc:
          'ميدالية هالك ثلاثية الأبعاد بتفاصيل واضحة ولون أخضر زاهٍ، تأتي مع حلقة ومشبك معدني متين وستراب سيليكون أخضر داكن مناسب لمفاتيح السيارة والحقائب.',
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
      (p.extraImages || []).forEach((extraImg, idx) => {
        subStmts.push(
          db
            .prepare('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)')
            .bind(productId, extraImg, idx + 1, 0)
        );
      });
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
          'اصنع مجسمك الخاص بالصوت الذي تختاره',
          'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي (10 ثواني فقط) على واتساب، وسنصنعه خصيصًا لك.',
          JSON.stringify({
            imageUrl: FIGURINE_IMAGES.customBlankHero,
            primaryCtaLabel: 'أرسل صورتك وصوتك على واتساب',
            primaryCtaLink: 'whatsapp',
            secondaryCtaLabel: 'تصفح التشكيلة',
            secondaryCtaLink: '/shop',
            kicker: 'استوديو 2b SAYS للتصميم الخاص',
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
          'أضف صوتك الخاص على أي مجسم',
          'استخدم كود PLAY10 عند الدفع لخصم 10% على أول طلب.',
          JSON.stringify({
            imageUrl: FIGURINE_IMAGES.trendCreator,
            ctaLabel: 'تصفح العروض',
            ctaLink: '/shop?onSale=true',
            badgeText: 'قاعدة بالصوت الخاص',
            promoCode: 'PLAY10',
          }),
          4,
          0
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
          'لماذا 2b SAYS',
          '',
          JSON.stringify({
            items: [
              { title: 'تفاصيل مرسومة يدويًا', description: 'شخصيات مصرية بلمسة كوميدية وتشطيب استوديو متقن.' },
              { title: 'قاعدة بلاستيكية بالصوت', description: 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص (حتى 10 ثواني).' },
              { title: 'تُصنع خصيصًا لك', description: 'نجهز كل قطعة عند الطلب مع توصيل خلال 8 إلى 10 أيام عمل.' },
              { title: 'تأكيد ودفع سهل عبر واتساب', description: 'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.' },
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
          'اشترك ليصلك إشعار فور طرح شخصيات جديدة.',
          JSON.stringify({ placeholder: 'أدخل بريدك الإلكتروني', buttonLabel: 'اشترك' }),
          9,
          1
        ),
    ]);
  }
}
