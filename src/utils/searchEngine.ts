import { getLocalizedCategoryText, getLocalizedProductText, type Lang } from '../i18n';
import type { Category, Product } from '../types';

export interface KeywordSuggestion {
  term: string;
  subtitle?: string;
  matchType: 'prefix' | 'word' | 'contains' | 'fuzzy';
  productCount: number;
}

export interface TextHighlightSegment {
  text: string;
  highlight: boolean;
}

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;
const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0640]/g;

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSingleChar(ch: string): string {
  if (ARABIC_DIACRITICS_REGEX.test(ch)) {
    ARABIC_DIACRITICS_REGEX.lastIndex = 0;
    return '';
  }
  const lower = ch.toLowerCase();
  if ('أإآٱ'.includes(lower)) return 'ا';
  if (lower === 'ة') return 'ه';
  if (lower === 'ى') return 'ي';
  return lower;
}

/**
 * Safely splits `text` into highlighted and plain segments matching `query`
 * (including Arabic normalization like أ/إ/آ -> ا and case-insensitive English).
 */
export function getHighlightSegments(text: string, query: string): TextHighlightSegment[] {
  const normQuery = normalizeSearchText(query);
  if (!normQuery || !text) return [{ text, highlight: false }];

  // Build index map from normalized chars back to original string indices
  let normText = '';
  const origIndices: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const mapped = normalizeSingleChar(text[i]);
    if (mapped) {
      normText += mapped;
      origIndices.push(i);
    }
  }

  const tokens = Array.from(new Set(normQuery.split(' ').filter(Boolean))).sort((a, b) => b.length - a.length);
  const ranges: Array<[number, number]> = [];

  for (const token of tokens) {
    let searchFrom = 0;
    while (searchFrom < normText.length) {
      const idx = normText.indexOf(token, searchFrom);
      if (idx === -1) break;
      const origStart = origIndices[idx];
      const origEndIdx = idx + token.length - 1;
      const origEnd = (origIndices[origEndIdx] ?? origStart) + 1;
      ranges.push([origStart, origEnd]);
      searchFrom = idx + token.length;
    }
  }

  if (ranges.length === 0) return [{ text, highlight: false }];

  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    if (merged.length === 0 || start > merged[merged.length - 1][1]) {
      merged.push([start, end]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], end);
    }
  }

  const result: TextHighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      result.push({ text: text.slice(cursor, start), highlight: false });
    }
    result.push({ text: text.slice(start, end), highlight: true });
    cursor = end;
  }
  if (cursor < text.length) {
    result.push({ text: text.slice(cursor), highlight: false });
  }
  return result;
}

/**
 * Lightweight edit-distance check for short typo tolerance
 */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function isFuzzyWordMatch(query: string, word: string): boolean {
  if (query.length < 2 || word.length < 2) return false;
  if (word.startsWith(query)) return true;
  if (query.length >= 3) {
    const slice = word.slice(0, Math.min(word.length, query.length + 1));
    if (editDistance(query, slice) <= 1) return true;
    if (editDistance(query, word) <= (query.length >= 5 ? 2 : 1)) return true;
  }
  return false;
}

function getBilingualProductFields(product: Product) {
  const arVersion = getLocalizedProductText(product, 'ar');
  const enVersion = getLocalizedProductText(product, 'en');
  const arCat = product.category_name
    ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', 'ar').name
    : '';
  const enCat = product.category_name
    ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', 'en').name
    : '';

  return {
    arName: arVersion.name,
    enName: enVersion.name,
    arDesc: `${arVersion.short_description} ${arVersion.full_description}`,
    enDesc: `${enVersion.short_description} ${enVersion.full_description}`,
    sku: product.sku,
    slug: product.slug.replace(/-/g, ' '),
    tags: [...(arVersion.tags || []), ...(enVersion.tags || [])],
    categories: [arCat, enCat].filter(Boolean),
    variants: [...(arVersion.variants || []), ...(enVersion.variants || [])].map((v) => v.option_value),
  };
}

export function scoreProductMatch(product: Product, rawQuery: string, preferredLang: Lang): number {
  const q = normalizeSearchText(rawQuery);
  if (!q) return 0;

  const fields = getBilingualProductFields(product);
  const primaryName = normalizeSearchText(preferredLang === 'ar' ? fields.arName : fields.enName);
  const secondaryName = normalizeSearchText(preferredLang === 'ar' ? fields.enName : fields.arName);
  const skuNorm = normalizeSearchText(fields.sku);
  const slugNorm = normalizeSearchText(fields.slug);
  const catsNorm = fields.categories.map(normalizeSearchText);
  const tagsNorm = fields.tags.map(normalizeSearchText);
  const descNorm = normalizeSearchText(`${fields.arDesc} ${fields.enDesc} ${fields.variants.join(' ')}`);

  let score = 0;

  // Full query scoring
  if (primaryName === q || secondaryName === q || skuNorm === q) score += 200;
  else if (primaryName.startsWith(q)) score += 140;
  else if (secondaryName.startsWith(q)) score += 120;
  else if (primaryName.split(' ').some((w) => w.startsWith(q))) score += 105;
  else if (secondaryName.split(' ').some((w) => w.startsWith(q))) score += 90;
  else if (primaryName.includes(q) || secondaryName.includes(q)) score += 75;

  if (skuNorm.startsWith(q)) score += 110;
  else if (skuNorm.includes(q)) score += 65;

  if (slugNorm.includes(q)) score += 55;
  if (catsNorm.some((c) => c.startsWith(q))) score += 70;
  else if (catsNorm.some((c) => c.includes(q))) score += 45;

  if (tagsNorm.some((t) => t.startsWith(q))) score += 60;
  else if (tagsNorm.some((t) => t.includes(q))) score += 35;

  if (descNorm.includes(q)) score += 20;

  // Multi-word partial token bonus
  const tokens = q.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    const combined = `${primaryName} ${secondaryName} ${skuNorm} ${catsNorm.join(' ')} ${tagsNorm.join(' ')} ${descNorm}`;
    const matchedTokens = tokens.filter((tk) => combined.includes(tk));
    if (matchedTokens.length === tokens.length) {
      score += 60;
    } else if (matchedTokens.length > 0) {
      score += matchedTokens.length * 15;
    }
  }

  // Fuzzy fallback if direct substring score is 0
  if (score === 0 && q.length >= 2) {
    const words = `${primaryName} ${secondaryName} ${tagsNorm.join(' ')} ${catsNorm.join(' ')}`
      .split(/\s+/)
      .filter(Boolean);
    if (words.some((w) => isFuzzyWordMatch(q, w))) {
      score += 25;
    }
  }

  return score;
}

export function getProductSuggestions(
  query: string,
  products: Product[],
  lang: Lang,
  limit = 6
): Product[] {
  const q = normalizeSearchText(query);
  if (!q) {
    return [...products]
      .sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || b.sales_count - a.sales_count)
      .slice(0, limit);
  }

  return products
    .map((p) => ({ product: p, score: scoreProductMatch(p, q, lang) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.product.sales_count - a.product.sales_count)
    .slice(0, limit)
    .map((entry) => entry.product);
}

export function getKeywordSuggestions(
  rawQuery: string,
  products: Product[],
  categories: Category[],
  lang: Lang,
  limit = 7
): KeywordSuggestion[] {
  const q = normalizeSearchText(rawQuery);
  const queryHasArabic = ARABIC_CHAR_REGEX.test(rawQuery);
  const targetScriptLang: Lang = q
    ? queryHasArabic
      ? 'ar'
      : /[a-z]/i.test(rawQuery)
      ? 'en'
      : lang
    : lang;

  interface CandidateTerm {
    term: string;
    subtitle?: string;
    baseWeight: number;
  }

  const candidateMap = new Map<string, CandidateTerm>();
  const register = (term: string, baseWeight: number, subtitle?: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    const key = normalizeSearchText(clean);
    if (!key) return;
    const existing = candidateMap.get(key);
    if (!existing || baseWeight > existing.baseWeight) {
      candidateMap.set(key, { term: clean, subtitle: subtitle || existing?.subtitle, baseWeight });
    }
  };

  for (const cat of categories) {
    const localized = getLocalizedCategoryText(cat.slug, cat.name, cat.description, targetScriptLang);
    register(localized.name, 85, targetScriptLang === 'ar' ? 'تصنيف' : 'Collection');
  }

  for (const product of products) {
    const localized = getLocalizedProductText(product, targetScriptLang);
    const catName = product.category_name
      ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', targetScriptLang).name
      : undefined;

    // Full product title
    register(localized.name, 100, catName);

    // Meaningful individual words & 2-word prefixes from product title
    const titleWords = localized.name
      .split(/[\s/]+/)
      .map((w) => w.replace(/[()[\],.!?:;]/g, ''))
      .filter((w) => w.length >= 2);

    if (titleWords.length >= 2) {
      register(`${titleWords[0]} ${titleWords[1]}`, 88, localized.name);
    }
    for (const word of titleWords) {
      register(word, 74, catName);
    }

    // SKU & tags
    register(product.sku, 70, localized.name);
    for (const tag of localized.tags || []) {
      register(tag, 78, targetScriptLang === 'ar' ? 'وسم' : 'Tag');
    }

    // Specs & materials keywords (e.g. ABS, Vinyl, 1/12)
    for (const variant of localized.variants || []) {
      register(variant.option_value, 65, localized.name);
    }
  }

  const candidates = Array.from(candidateMap.values());

  // When query is empty, return curated popular terms
  if (!q) {
    return candidates
      .sort((a, b) => b.baseWeight - a.baseWeight)
      .slice(0, limit)
      .map((c) => ({
        term: c.term,
        subtitle: c.subtitle,
        matchType: 'prefix' as const,
        productCount: products.filter((p) => scoreProductMatch(p, c.term, targetScriptLang) > 0).length,
      }));
  }

  const scored: Array<KeywordSuggestion & { score: number }> = [];

  for (const c of candidates) {
    const normTerm = normalizeSearchText(c.term);
    if (normTerm === q) continue; // Don't suggest identical query text back as a completion unless useful

    const words = normTerm.split(/\s+/).filter(Boolean);
    let matchType: KeywordSuggestion['matchType'] | null = null;
    let score = c.baseWeight;

    if (normTerm.startsWith(q)) {
      matchType = 'prefix';
      score += 150;
    } else if (words.some((w) => w.startsWith(q))) {
      matchType = 'word';
      score += 110;
    } else if (normTerm.includes(q)) {
      matchType = 'contains';
      score += 70;
    } else if (q.length >= 2 && words.some((w) => isFuzzyWordMatch(q, w))) {
      matchType = 'fuzzy';
      score += 35;
    }

    if (matchType) {
      const productCount = products.filter((p) => scoreProductMatch(p, c.term, targetScriptLang) > 0).length;
      if (productCount > 0) {
        scored.push({
          term: c.term,
          subtitle: c.subtitle,
          matchType,
          productCount,
          score: score + productCount * 4,
        });
      }
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.term.length - b.term.length)
    .slice(0, limit)
    .map(({ score: _score, ...rest }) => rest);
}

export function getInlineCompletion(query: string, keywords: KeywordSuggestion[]): string {
  const trimmed = query;
  if (!trimmed.trim()) return '';
  const normQ = normalizeSearchText(trimmed);
  const top = keywords.find((k) => k.matchType === 'prefix' && normalizeSearchText(k.term).startsWith(normQ));
  if (!top) return '';
  if (top.term.toLowerCase().startsWith(trimmed.toLowerCase())) {
    return trimmed + top.term.slice(trimmed.length);
  }
  return '';
}
