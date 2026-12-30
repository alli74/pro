import type { VoiceStatus } from '../types';

export interface VoiceCheckableVariant {
  name?: string | null;
  option_value?: string | null;
  sku_suffix?: string | null;
}

export interface VoiceCheckableProduct {
  id?: number;
  slug?: string | null;
  sku?: string | null;
  name?: string | null;
  category_slug?: string | null;
  category_name?: string | null;
  short_description?: string | null;
  full_description?: string | null;
  materials?: string | null;
  tags?: string[] | null;
  variants?: VoiceCheckableVariant[] | null;
}

export interface VoiceCheckableOrderItem {
  product_id?: number | null;
  productId?: number | null;
  product_sku?: string | null;
  sku?: string | null;
  product_name?: string | null;
  name?: string | null;
  slug?: string | null;
  variant_label?: string | null;
  variantLabel?: string | null;
}

const NON_VOICE_CATEGORY_PATTERN =
  /keychain|ميدال|accessor|اكسسوار|إكسسوار|incense|مبخر|decor|ديكور|popcorn|فشار|holder|حامل|stand|mug|cup|coaster|ashtray/i;

const NON_VOICE_SKU_PREFIXES = ['2BS-KC', '2BS-INC', '2BS-ACC', '2BS-DEC', '2BS-HLD', '2BS-STN', '2BS-POP'];

const NON_VOICE_TEXT_PATTERN =
  /keychain|ميدالي|incense|مبخر|ash\s*catcher|وعاء\s*الرماد|popcorn|فشار|phone\s*stand|(?:hot\s*dog|sandwich)\s*holder|حامل\s*(?:موبايل|هاتف|سماعة|بخور|عيدان|ساندوتش|هوت\s*دوج)|coaster|ashtray|طفاي/i;

const VOICE_CHARACTER_CATEGORY_SLUGS = new Set([
  'comedy-icons',
  'egyptian-home',
  'viral-trends',
  'shaabi-tarab',
  'figurines',
  'characters',
  'custom-figurines',
  'talking-figurines',
]);

const VOICE_CHARACTER_CATEGORY_PATTERN =
  /شخصي|مجسم|كوميديا|البيت\s*المصري|تريند|شعبي|طرب|figurine|character/i;

const VOICE_VARIANT_SKU_PATTERN = /(?:^|[-_])(VOC|VOX|VOICE|AUDIO)(?:$|[-_])/i;
const VOICE_VARIANT_TEXT_PATTERN = /صوت|فويس|إفيه|voice|audio|talking/i;

const VOICE_FEATURE_TEXT_PATTERN =
  /قاعدة\s*(?:بلاستيكية\s*|خشبية\s*)?صوتية|سماعة\s*مدمجة|صوتك\s*الخاص|تسجيلك\s*الصوتي|بصوتك|صوت\s*مخصص|talking\s*(?:figurine|base)|audio\s*base|speaker\s*base|built-in[\w\s-]*speaker|voice\s*(?:message|recording|note|figurine|base)|custom\s*voice/i;

function isExcludedAsNonVoice(parts: {
  categorySlug?: string | null;
  categoryName?: string | null;
  sku?: string | null;
  slug?: string | null;
  name?: string | null;
}): boolean {
  const catSlug = String(parts.categorySlug || '').trim();
  const catName = String(parts.categoryName || '').trim();
  const skuUpper = String(parts.sku || '').trim().toUpperCase();
  const slug = String(parts.slug || '').trim();
  const name = String(parts.name || '').trim();

  if (catSlug && NON_VOICE_CATEGORY_PATTERN.test(catSlug)) return true;
  if (catName && NON_VOICE_CATEGORY_PATTERN.test(catName)) return true;
  if (skuUpper && NON_VOICE_SKU_PREFIXES.some((prefix) => skuUpper.startsWith(prefix))) return true;
  if (slug && NON_VOICE_TEXT_PATTERN.test(slug)) return true;
  if (name && NON_VOICE_TEXT_PATTERN.test(name)) return true;

  return false;
}

/**
 * Business rule for 2b SAYS:
 * ONLY talking character figurines support custom voice recording.
 * Keychains, incense holders, stands, popcorn buckets, and all accessories do NOT support custom voice.
 */
export function isVoiceEnabledProduct(product?: VoiceCheckableProduct | null): boolean {
  if (!product) return false;

  if (
    isExcludedAsNonVoice({
      categorySlug: product.category_slug,
      categoryName: product.category_name,
      sku: product.sku,
      slug: product.slug,
      name: product.name,
    })
  ) {
    return false;
  }

  const slugLower = String(product.slug || '').trim().toLowerCase();
  const skuUpper = String(product.sku || '').trim().toUpperCase();
  const catSlugLower = String(product.category_slug || '').trim().toLowerCase();
  const catName = String(product.category_name || '').trim();

  if (slugLower === 'custom-your-figurine') return true;
  if (skuUpper.startsWith('2BS-CUST') || skuUpper.startsWith('2BS-EG')) return true;
  if (catSlugLower && VOICE_CHARACTER_CATEGORY_SLUGS.has(catSlugLower)) return true;
  if (catName && VOICE_CHARACTER_CATEGORY_PATTERN.test(catName)) return true;

  if (Array.isArray(product.variants)) {
    for (const v of product.variants) {
      if (v.sku_suffix && VOICE_VARIANT_SKU_PATTERN.test(v.sku_suffix)) return true;
      if (v.name && VOICE_VARIANT_TEXT_PATTERN.test(v.name)) return true;
      if (v.option_value && VOICE_VARIANT_TEXT_PATTERN.test(v.option_value)) return true;
    }
  }

  const searchableText = [
    product.name || '',
    product.materials || '',
    product.short_description || '',
    product.full_description || '',
    ...(Array.isArray(product.tags) ? product.tags : []),
  ].join(' ');

  if (searchableText && VOICE_FEATURE_TEXT_PATTERN.test(searchableText)) {
    return true;
  }

  return false;
}

export function isVoiceEnabledOrderItem(
  item?: VoiceCheckableOrderItem | null,
  catalog?: VoiceCheckableProduct[] | null
): boolean {
  if (!item) return false;

  const itemProductId = item.product_id ?? item.productId ?? null;
  const itemSku = String(item.product_sku ?? item.sku ?? '').trim();
  const itemSlug = String(item.slug || '').trim().toLowerCase();
  const itemName = String(item.product_name ?? item.name ?? '').trim();
  const variantLabel = String(item.variant_label ?? item.variantLabel ?? '').trim();

  if (Array.isArray(catalog) && catalog.length > 0) {
    const matched = catalog.find(
      (p) =>
        (itemProductId !== null && itemProductId !== undefined && p.id === Number(itemProductId)) ||
        (itemSlug && String(p.slug || '').toLowerCase() === itemSlug) ||
        (itemSku && String(p.sku || '').toUpperCase() === itemSku.toUpperCase())
    );
    if (matched) {
      return isVoiceEnabledProduct(matched);
    }
  }

  if (
    isExcludedAsNonVoice({
      sku: itemSku,
      slug: itemSlug,
      name: itemName,
    })
  ) {
    return false;
  }

  const skuUpper = itemSku.toUpperCase();
  if (skuUpper.startsWith('2BS-CUST') || skuUpper.startsWith('2BS-EG')) return true;
  if (itemSlug === 'custom-your-figurine') return true;
  if (variantLabel && VOICE_VARIANT_TEXT_PATTERN.test(variantLabel)) return true;
  if (itemName && (/مجسم|شخصية|figurine|talking/i.test(itemName) || VOICE_FEATURE_TEXT_PATTERN.test(itemName))) {
    return true;
  }

  return false;
}

export function orderHasVoiceProduct(
  items?: VoiceCheckableOrderItem[] | null,
  catalog?: VoiceCheckableProduct[] | null
): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.some((item) => isVoiceEnabledOrderItem(item, catalog));
}

export function getDefaultVoiceStatusForItems(
  items?: VoiceCheckableOrderItem[] | null,
  catalog?: VoiceCheckableProduct[] | null
): VoiceStatus {
  return orderHasVoiceProduct(items, catalog) ? 'awaiting_audio' : 'not_needed';
}
