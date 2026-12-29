import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AR_TRANSLATIONS } from '../src/i18n/ar';
import { EN_TRANSLATIONS } from '../src/i18n/en';
import {
  translateStrict,
  translateServerError,
  getLocalizedCmsPage,
  getLocalizedStoreSettingText,
  hasEnglishTranslation,
} from '../src/i18n';
import { formatCurrency, formatDate, formatNumber } from '../src/i18n/format';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const DB_PATH = path.join(ROOT, '.data', 'bimmypo-db.json');
const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const SKIP_LIVE = process.argv.includes('--static-only');

const results = [];
let failures = 0;

function check(name, passed, detail = '') {
  results.push({ name, passed, detail });
  if (!passed) failures++;
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`[${icon}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (/\.(ts|tsx|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function extractPlaceholders(str) {
  const matches = [...String(str).matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map((m) => m[1]);
  return [...new Set(matches)].sort();
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// ============================================================
// 1. DICTIONARY PARITY, PLACEHOLDERS & SCRIPT PURITY
// ============================================================
console.log('\n=== 1. DICTIONARY PARITY & INTEGRITY ===');

const arKeys = Object.keys(AR_TRANSLATIONS);
const enKeys = Object.keys(EN_TRANSLATIONS);
const arSet = new Set(arKeys);
const enSet = new Set(enKeys);

const missingInAr = enKeys.filter((k) => !arSet.has(k));
const missingInEn = arKeys.filter((k) => !enSet.has(k));
const emptyInAr = arKeys.filter((k) => !String(AR_TRANSLATIONS[k] ?? '').trim());
const emptyInEn = enKeys.filter((k) => !String(EN_TRANSLATIONS[k] ?? '').trim());

check(
  'Dictionary key count & 100% parity (ar.ts <-> en.ts)',
  missingInAr.length === 0 && missingInEn.length === 0,
  `ar=${arKeys.length}, en=${enKeys.length}, missingInAr=${missingInAr.length}, missingInEn=${missingInEn.length}`
);
check(
  'No empty translation values',
  emptyInAr.length === 0 && emptyInEn.length === 0,
  `emptyAr=${emptyInAr.length}, emptyEn=${emptyInEn.length}`
);

const placeholderMismatches = [];
for (const k of enKeys) {
  if (!arSet.has(k)) continue;
  const enPh = extractPlaceholders(EN_TRANSLATIONS[k]);
  const arPh = extractPlaceholders(AR_TRANSLATIONS[k]);
  if (JSON.stringify(enPh) !== JSON.stringify(arPh)) {
    placeholderMismatches.push(`${k}: en=[${enPh}] ar=[${arPh}]`);
  }
}
check(
  'Interpolation placeholder parity across all keys',
  placeholderMismatches.length === 0,
  placeholderMismatches.length ? placeholderMismatches.slice(0, 5).join('; ') : `all ${enKeys.length} keys match`
);

// Check EN dictionary has zero stray Arabic characters (excluding intentional language switcher button)
const ALLOWED_AR_IN_EN_KEYS = new Set(['langSwitchBtn', 'lang.ar', 'lang.switchToAr', 'lang.arabicNative']);
const arabicLeaksInEn = enKeys.filter((k) => {
  if (ALLOWED_AR_IN_EN_KEYS.has(k)) return false;
  return /[\u0600-\u06FF]/.test(String(EN_TRANSLATIONS[k]));
});
check(
  'Zero stray Arabic script inside en.ts dictionary',
  arabicLeaksInEn.length === 0,
  arabicLeaksInEn.length ? arabicLeaksInEn.slice(0, 10).join(', ') : '0 Arabic leaks'
);

// Check AR dictionary contains Arabic script (excluding intentional brand/code/abbr-only keys)
const ALLOWED_LATIN_ONLY_AR_KEYS = new Set([
  'brand.name',
  'lang.en',
  'lang.switchToEn',
  'lang.englishNative',
  'admin.coupons.codePlaceholder',
  'admin.products.skuPlaceholder',
  'admin.settings.whatsappPlaceholder',
  'admin.settings.emailPlaceholder',
  'admin.settings.instagramPlaceholder',
  'admin.settings.facebookPlaceholder',
  'admin.settings.tiktokPlaceholder',
  'admin.cms.slugPlaceholder',
  'common.en',
  'common.ar',
  'common.egp',
  'common.sku',
  'common.pdf',
  'common.csv',
  'common.cod',
]);
const nonArabicInAr = arKeys.filter((k) => {
  if (ALLOWED_LATIN_ONLY_AR_KEYS.has(k)) return false;
  const val = String(AR_TRANSLATIONS[k]);
  // Strip interpolation placeholders, digits, punctuation, and approved brand/technical tokens
  const stripped = val
    .replace(/\{[a-zA-Z0-9_]+\}/g, '')
    .replace(/\b(2b\s*SAYS|WhatsApp|Instagram|Facebook|TikTok|Bosta|PLA|USB-C|PDF|CSV|COD|SKU|SEO|VIP|BI|URL|QR|ID|EN|AR|EGP|JSON|PNG|JPG|WEBP|MB|KB|AM|PM|RTL|LTR|HTTP|HTTPS|OK|N\/A)\b/gi, '')
    .replace(/[\d\s.,:;!?@#%&*()[\]{}<>\/\\|'"`~+=_–—\-•·…→←↑↓×÷±%$£€+]/g, '');
  if (!stripped) return false;
  return !/[\u0600-\u06FF]/.test(val);
});
check(
  'Arabic dictionary keys contain genuine Arabic translations',
  nonArabicInAr.length === 0,
  nonArabicInAr.length ? `${nonArabicInAr.length} keys: ${nonArabicInAr.slice(0, 8).join(', ')}` : '100% Arabic verified'
);

// ============================================================
// 2. RUNTIME HELPER UNIT TESTS
// ============================================================
console.log('\n=== 2. RUNTIME I18N & FORMATTING HELPERS ===');

const arHome = translateStrict('ar', 'navHome');
const enHome = translateStrict('en', 'navHome');
check('translateStrict returns Arabic in ar mode', /[\u0600-\u06FF]/.test(arHome), `"${arHome}"`);
check('translateStrict returns English in en mode', /^[A-Za-z\s]+$/.test(enHome), `"${enHome}"`);

const missingAr = translateStrict('ar', '__missing_test_key__');
check(
  'translateStrict never falls back to English silently in Arabic mode',
  missingAr === '[[ar:__missing_test_key__]]',
  `returned "${missingAr}"`
);

const errArKnown = translateServerError('Product not found.', 'ar');
const errEnKnown = translateServerError('Product not found.', 'en');
const errArUnknown = translateServerError('Unexpected raw English backend failure 999', 'ar');
check(
  'translateServerError maps known backend errors in Arabic',
  /[\u0600-\u06FF]/.test(errArKnown) && !/Product not found/i.test(errArKnown),
  `"${errArKnown}"`
);
check(
  'translateServerError maps known backend errors in English',
  !/[\u0600-\u06FF]/.test(errEnKnown) && errEnKnown === 'Product not found.',
  `"${errEnKnown}"`
);
check(
  'translateServerError blocks raw English leaks for unknown errors in Arabic mode',
  /[\u0600-\u06FF]/.test(errArUnknown) && !/Unexpected raw English/i.test(errArUnknown),
  `"${errArUnknown}"`
);

const curAr = formatCurrency(1600, 'ar');
const curEn = formatCurrency(1600, 'en');
check('formatCurrency renders Arabic currency (ج.م)', curAr.includes('ج.م'), `"${curAr}"`);
check('formatCurrency renders English currency (EGP)', curEn.includes('EGP'), `"${curEn}"`);

const dateAr = formatDate('2026-12-29T10:00:00Z', 'ar');
const dateEn = formatDate('2026-12-29T10:00:00Z', 'en');
check('formatDate formats locale-aware Arabic and English dates', dateAr.length > 0 && dateEn.length > 0 && dateAr !== dateEn, `ar="${dateAr}" | en="${dateEn}"`);

const numAr = formatNumber(12345, 'ar');
const numEn = formatNumber(12345, 'en');
check('formatNumber produces valid locale formatted numbers', numAr.length > 0 && numEn.length > 0, `ar="${numAr}" | en="${numEn}"`);

const locCmsEn = getLocalizedCmsPage(
  { slug: 'custom', title: 'عنوان عربي', title_en: 'English Title', subtitle: 'فرعي', subtitle_en: 'Sub', body_markdown: 'نص', body_markdown_en: 'Body' },
  'en'
);
const locCmsAr = getLocalizedCmsPage(
  { slug: 'custom', title: 'عنوان عربي', title_en: 'English Title', subtitle: 'فرعي', subtitle_en: 'Sub', body_markdown: 'نص', body_markdown_en: 'Body' },
  'ar'
);
check(
  'getLocalizedCmsPage selects *_en in English mode and Arabic in Arabic mode',
  locCmsEn.title === 'English Title' && locCmsAr.title === 'عنوان عربي',
  `en="${locCmsEn.title}" | ar="${locCmsAr.title}"`
);
const settingEn = getLocalizedStoreSettingText('deliveryEstimate', 'التوصيل خلال 8 إلى 10 أيام عمل عبر بوسطة', 'en');
check(
  'getLocalizedStoreSettingText localizes seeded Arabic deliveryEstimate in English mode',
  !/[\u0600-\u06FF]/.test(settingEn) && settingEn.includes('8'),
  `"${settingEn}"`
);
check(
  'hasEnglishTranslation detects explicit *_en and missing translations accurately',
  hasEnglishTranslation('product', { name: 'مجسم', name_en: 'Figurine' }) === true &&
    hasEnglishTranslation('product', { name: 'مجسم جديد فقط' }) === false,
  'true/false verified'
);

// ============================================================
// 3. CODEBASE KEY USAGE & STATIC LEAK AUDIT
// ============================================================
console.log('\n=== 3. CODEBASE KEY USAGE & RTL/LTR CSS AUDIT ===');

const allSrcFiles = walkFiles(SRC_DIR);
const usedKeys = new Set();
const missingUsedKeys = [];

const tCallRe = /(?<![a-zA-Z0-9_$.])(?:t|translateStrict)\(\s*(?:(?:'ar'|'en'|"ar"|"en"|language|lang)\s*,\s*)?['"]([a-zA-Z][a-zA-Z0-9_.-]+)['"]/g;

for (const file of allSrcFiles) {
  const rel = path.relative(ROOT, file);
  if (rel.startsWith('src/i18n')) continue;
  const content = fs.readFileSync(file, 'utf8');
  for (const m of content.matchAll(tCallRe)) {
    const key = m[1];
    if (!key.includes('.')) continue;
    usedKeys.add(key);
    if (!arSet.has(key) || !enSet.has(key)) {
      missingUsedKeys.push(`${rel}: ${key}`);
    }
  }
}

check(
  'All t(...) keys referenced in src/ exist in both ar.ts & en.ts',
  missingUsedKeys.length === 0,
  missingUsedKeys.length ? missingUsedKeys.slice(0, 10).join('; ') : `${usedKeys.size} unique static keys verified`
);

// Physical directional CSS scan (excluding geometric left-1/2 centering)
const physicalCssLeaks = [];
const physRe = /(?:^|[\s"'`:])((?:-?(?:ml|mr|pl|pr|left|right)-(?:auto|px|full|\d+(?:\.\d+)?|\[[^\]]+\]|1\/2))|text-(?:left|right)|border-[lr](?:-\d+)?)(?=[\s"'`}]|$)/g;
for (const file of allSrcFiles) {
  const rel = path.relative(ROOT, file);
  if (rel.startsWith('src/i18n') || rel === 'src/lib/localApi.ts') continue;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, idx) => {
    for (const m of line.matchAll(physRe)) {
      const cls = m[1];
      if (cls === 'left-1/2' && rel === 'src/components/HeroFigurine3D.tsx') continue;
      physicalCssLeaks.push(`${rel}:${idx + 1} (${cls})`);
    }
  });
}
check(
  'Zero unintended physical directional CSS classes across src/',
  physicalCssLeaks.length === 0,
  physicalCssLeaks.length ? physicalCssLeaks.slice(0, 10).join(', ') : '100% logical CSS (ms/me/ps/pe/start/end/text-start/text-end)'
);

// Directional arrow/chevron icon RTL flip audit
const unflippedIcons = [];
for (const file of allSrcFiles) {
  const rel = path.relative(ROOT, file);
  if (!rel.endsWith('.tsx')) continue;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, idx) => {
    if (/<(ChevronLeft|ChevronRight|ArrowLeft|ArrowRight)\b/.test(line) && !line.includes('rtl:rotate-180')) {
      unflippedIcons.push(`${rel}:${idx + 1}`);
    }
  });
}
check(
  'All directional Arrow/Chevron icons include rtl:rotate-180',
  unflippedIcons.length === 0,
  unflippedIcons.length ? unflippedIcons.join(', ') : 'all directional icons RTL-aware'
);

// ============================================================
// 4. LIVE API MULTILINGUAL DB PERSISTENCE & ZERO-DATA-LOSS TEST
// ============================================================
async function runLiveApiTests() {
  if (SKIP_LIVE) {
    console.log('\n=== 4. LIVE API TESTS (SKIPPED via --static-only) ===');
    return;
  }
  console.log(`\n=== 4. LIVE API MULTILINGUAL DB PERSISTENCE (${BASE_URL}) ===`);

  const dbExists = fs.existsSync(DB_PATH);
  if (!dbExists) {
    check('Production DB file exists before test', false, `Missing ${DB_PATH}`);
    return;
  }
  const originalDbBytes = fs.readFileSync(DB_PATH);
  const originalHash = sha256(originalDbBytes);
  console.log(`  Backed up ${DB_PATH} (SHA-256: ${originalHash.slice(0, 16)}..., ${originalDbBytes.length} bytes)`);

  try {
    // 4a. Check untouched production catalog including Safi
    const bootRes = await fetch(`${BASE_URL}/api/store/bootstrap`);
    check('GET /api/store/bootstrap responds 200', bootRes.status === 200, `status=${bootRes.status}`);
    const bootData = await bootRes.json();
    const products = Array.isArray(bootData.products) ? bootData.products : [];
    const safi = products.find((p) => p.id === 14 && p.slug === 'safi');
    check(
      'Production catalog intact (14 products including Safi id=14 price=1600)',
      products.length === 14 && !!safi && Number(safi.regular_price) === 1600,
      `count=${products.length}, safi=${safi ? `${safi.name} (${safi.regular_price})` : 'MISSING'}`
    );

    // 4b. Authenticate admin session (temporary setup if fresh)
    const statusRes = await fetch(`${BASE_URL}/api/admin/auth/status`);
    const statusData = await statusRes.json();
    let token = '';
    let cookie = '';

    if (statusData.needsSetup) {
      const setupRes = await fetch(`${BASE_URL}/api/admin/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'QA I18n Admin',
          email: 'qa-i18n@2bsays.test',
          password: 'QaStrongPassword!2026',
        }),
      });
      const setCookie = setupRes.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const setupJson = await setupRes.json();
      token = setupJson.token || '';
      check('Temporary admin setup succeeded for live DB test', setupRes.status === 200 || setupRes.status === 201, `status=${setupRes.status}`);
    } else {
      check('Admin auth status check', false, 'Admin already configured; cannot run write test without credentials');
      return;
    }

    const authHeaders = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    };

    // 4c. Create product with *_en fields & verify persistence
    const prodCreateRes = await fetch(`${BASE_URL}/api/admin/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'مجسم اختبار ثنائي اللغة',
        name_en: 'Bilingual QA Figurine',
        sku: 'QA-I18N-001',
        short_description: 'وصف قصير بالعربية',
        short_description_en: 'Short English description',
        full_description: 'وصف كامل بالعربية',
        full_description_en: 'Full English description',
        dimensions: '15 سم',
        dimensions_en: '15 cm',
        materials: 'بلاستيك PLA',
        materials_en: 'PLA Plastic',
        care_info: 'تنظيف بقطعة قماش جافة',
        care_info_en: 'Wipe with a dry cloth',
        regular_price: 950,
        stock_quantity: 5,
        status: 'published',
      }),
    });
    const createdProd = await prodCreateRes.json();
    check(
      'POST /api/admin/products persists all 6 *_en fields',
      prodCreateRes.status === 201 &&
        createdProd.name_en === 'Bilingual QA Figurine' &&
        createdProd.short_description_en === 'Short English description' &&
        createdProd.full_description_en === 'Full English description' &&
        createdProd.dimensions_en === '15 cm' &&
        createdProd.materials_en === 'PLA Plastic' &&
        createdProd.care_info_en === 'Wipe with a dry cloth',
      `status=${prodCreateRes.status}, id=${createdProd.id}`
    );

    // 4d. Update product *_en fields
    const prodPutRes = await fetch(`${BASE_URL}/api/admin/products/${createdProd.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        name: createdProd.name,
        name_en: 'Updated Bilingual Figurine',
        sku: createdProd.sku,
        regular_price: 950,
        stock_quantity: 5,
        short_description_en: 'Updated short English copy',
      }),
    });
    const updatedProd = await prodPutRes.json();
    check(
      'PUT /api/admin/products/:id updates *_en fields',
      prodPutRes.status === 200 &&
        updatedProd.name_en === 'Updated Bilingual Figurine' &&
        updatedProd.short_description_en === 'Updated short English copy',
      `status=${prodPutRes.status}`
    );

    // 4e. Create & update Category with *_en fields
    const catCreateRes = await fetch(`${BASE_URL}/api/admin/categories`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'تصنيف اختبار',
        name_en: 'QA English Category',
        description: 'وصف التصنيف',
        description_en: 'English category description',
      }),
    });
    const createdCat = await catCreateRes.json();
    check(
      'POST /api/admin/categories persists name_en & description_en',
      catCreateRes.status === 201 &&
        createdCat.name_en === 'QA English Category' &&
        createdCat.description_en === 'English category description',
      `status=${catCreateRes.status}, id=${createdCat.id}`
    );

    // 4f. Update CMS page with *_en fields & verify public GET
    const cmsPutRes = await fetch(`${BASE_URL}/api/admin/cms/qa-bilingual-page`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'صفحة اختبار',
        title_en: 'QA Bilingual Page',
        subtitle: 'عنوان فرعي',
        subtitle_en: 'English Subtitle',
        body_markdown: 'محتوى عربي',
        body_markdown_en: 'English markdown body',
      }),
    });
    const cmsPubRes = await fetch(`${BASE_URL}/api/store/pages/qa-bilingual-page`);
    const cmsPub = await cmsPubRes.json();
    check(
      'PUT /api/admin/cms/:slug persists title_en, subtitle_en & body_markdown_en to public storefront API',
      cmsPutRes.status === 200 &&
        cmsPubRes.status === 200 &&
        cmsPub.title_en === 'QA Bilingual Page' &&
        cmsPub.subtitle_en === 'English Subtitle' &&
        cmsPub.body_markdown_en === 'English markdown body',
      `putStatus=${cmsPutRes.status}, getStatus=${cmsPubRes.status}`
    );

    // 4g. Update Homepage section with *_en fields & verify in /api/store/bootstrap
    const hpListRes = await fetch(`${BASE_URL}/api/admin/homepage`, { headers: authHeaders });
    const hpSections = await hpListRes.json();
    const modifiedSections = hpSections.map((s) =>
      s.section_key === 'hero'
        ? { ...s, title_en: 'QA Hero English Title', subtitle_en: 'QA Hero English Subtitle' }
        : s
    );
    const hpPutRes = await fetch(`${BASE_URL}/api/admin/homepage`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ sections: modifiedSections }),
    });
    const bootAfterRes = await fetch(`${BASE_URL}/api/store/bootstrap`);
    const bootAfter = await bootAfterRes.json();
    const heroAfter = (bootAfter.homepageSections || []).find((s) => s.section_key === 'hero');
    const prodAfter = (bootAfter.products || []).find((p) => p.id === createdProd.id);
    const catAfter = (bootAfter.categories || []).find((c) => c.id === createdCat.id);
    check(
      'GET /api/store/bootstrap exposes persisted *_en fields for products, categories & homepage sections',
      hpPutRes.status === 200 &&
        heroAfter?.title_en === 'QA Hero English Title' &&
        heroAfter?.subtitle_en === 'QA Hero English Subtitle' &&
        prodAfter?.name_en === 'Updated Bilingual Figurine' &&
        catAfter?.name_en === 'QA English Category',
      `hpPut=${hpPutRes.status}`
    );
  } finally {
    // Always restore production DB byte-for-byte
    fs.writeFileSync(DB_PATH, originalDbBytes);
    const restoredHash = sha256(fs.readFileSync(DB_PATH));
    check(
      'Production DB restored byte-for-byte (SHA-256 verified)',
      restoredHash === originalHash,
      `orig=${originalHash.slice(0, 16)}... restored=${restoredHash.slice(0, 16)}...`
    );
  }
}

await runLiveApiTests();

console.log('\n============================================================');
console.log(`SUMMARY: ${results.length - failures}/${results.length} PASSED, ${failures} FAILED`);
console.log('============================================================\n');
process.exit(failures > 0 ? 1 : 0);
