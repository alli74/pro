import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Filter, MessageCircle, Search, Sparkles, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { ProductCard } from '../components/ProductCard';
import { MatchedProductThumb } from '../components/MatchedProductThumb';
import { ResilientImage } from '../components/ResilientImage';
import { HighlightText, saveRecentSearch } from '../components/SearchOverlay';
import { getLocalizedCategoryText, getLocalizedProductText } from '../i18n';
import { getKeywordSuggestions, getProductSuggestions, scoreProductMatch } from '../utils/searchEngine';
import { useProductImageBackground } from '../utils/imageBgSampler';
import type { Product } from '../types';

const LEGACY_CHARACTER_CATEGORY_SLUGS = new Set([
  'comedy-icons',
  'egyptian-home',
  'viral-trends',
  'shaabi-tarab',
]);

function normalizeCategorySlug(raw: string | null): string {
  const val = (raw || '').trim();
  if (!val || val === 'all') return 'all';
  if (LEGACY_CHARACTER_CATEGORY_SLUGS.has(val)) return 'characters';
  return val;
}

function PinnedCustomHeroCard({ product }: { product: Product }) {
  const { navigate, addToCart, lang, t } = useStore();
  const localized = getLocalizedProductText(product, lang);
  const { handleSampled, stageStyle } = useProductImageBackground(product.main_image);
  const hasDiscount = product.sale_price !== null && product.sale_price < product.regular_price;
  const finalPrice = hasDiscount ? product.sale_price! : product.regular_price;
  const productUrl = `/product/${encodeURIComponent(product.slug)}`;

  const handleDirectOrder = () => {
    if (product.stock_quantity > 0) {
      const defaultVariant = product.variants?.[0];
      addToCart(localized, 1, defaultVariant?.option_value, defaultVariant?.price_delta || 0, {
        silentNotification: true,
      });
      navigate('/checkout?method=whatsapp');
    } else {
      navigate(productUrl);
    }
  };

  return (
    <div className="mb-7 sm:mb-9 border border-neutral-900/15 bg-[#F7F8FA] overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
        {/* Seamless Studio Visual Stage */}
        <a
          href={productUrl}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            navigate(productUrl);
          }}
          className="md:col-span-5 relative flex items-center justify-center p-5 sm:p-7 min-h-[240px] sm:min-h-[290px] overflow-hidden group border-b md:border-b-0 md:border-e border-neutral-200/90"
          style={stageStyle}
        >
          <span
            className={`absolute top-3 start-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#111111] text-white ${
              lang === 'ar'
                ? 'text-[10px] font-semibold'
                : 'text-[9px] font-mono uppercase tracking-[0.16em] font-semibold'
            }`}
          >
            <Sparkles className="w-3 h-3 text-[var(--brand-accent)] shrink-0" />
            <span>{lang === 'ar' ? 'المجسم الرئيسي' : 'HERO PIECE'}</span>
          </span>
          <ResilientImage
            src={product.main_image}
            alt={localized.name}
            seamless
            onBackgroundSampled={handleSampled}
            className="w-full max-w-[260px] h-[220px] sm:h-[260px] object-contain transition-transform duration-300 ease-out group-hover:-translate-y-1"
          />
        </a>

        {/* Editorial Hero Copy & Direct Conversion CTAs */}
        <div className="md:col-span-7 p-5 sm:p-7 lg:p-8 flex flex-col justify-between gap-4 bg-white">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className="w-6 h-[2px] shrink-0"
                style={{ background: 'var(--brand-gradient)' }}
                aria-hidden="true"
              />
              <span
                className={
                  lang === 'ar'
                    ? 'text-[11px] font-semibold text-[var(--brand-accent)]'
                    : 'text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--brand-accent)] font-semibold'
                }
              >
                {lang === 'ar' ? 'تصميم خاص بصورتك وصوتك' : 'CUSTOM STUDIO · YOUR PHOTO & VOICE'}
              </span>
            </div>

            <a
              href={productUrl}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                navigate(productUrl);
              }}
              className="block group"
            >
              <h3
                className={`font-display text-[#111111] group-hover:text-[var(--brand-accent)] transition-colors text-balance ${
                  lang === 'ar'
                    ? 'text-xl sm:text-2xl lg:text-[26px] font-bold leading-snug'
                    : 'text-xl sm:text-2xl lg:text-[26px] font-semibold tracking-tight leading-tight'
                }`}
              >
                {localized.name}
              </h3>
            </a>

            {localized.short_description && (
              <p className="text-xs sm:text-[13.5px] text-neutral-600 leading-relaxed line-clamp-3">
                {localized.short_description}
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-neutral-200/80 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-0.5 tabular-nums">
              <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-neutral-400">
                {lang === 'ar' ? 'سعر الطلب المخصص' : 'CUSTOM ORDER'}
              </span>
              <div className="flex items-baseline gap-2.5">
                <span className="text-xl sm:text-2xl font-bold text-[#111111]">
                  {finalPrice.toLocaleString()} {t('currency')}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-neutral-400 line-through">
                    {product.regular_price.toLocaleString()} {t('currency')}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDirectOrder}
                className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 bg-[#111111] hover:bg-[var(--brand-accent)] text-white transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'ar'
                    ? 'text-xs font-semibold'
                    : 'text-[11px] uppercase tracking-[0.14em] font-semibold'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'اطلب مجسمك الآن' : 'ORDER CUSTOM'}</span>
              </button>
              <a
                href={productUrl}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigate(productUrl);
                }}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 border border-[#111111] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors whitespace-nowrap ${
                  lang === 'ar'
                    ? 'text-xs font-semibold'
                    : 'text-[11px] uppercase tracking-[0.14em] font-medium'
                }`}
              >
                <span>{lang === 'ar' ? 'التفاصيل' : 'DETAILS'}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShopPage() {
  const { categories, products: allProducts, loading: storeLoading, storeVersion, route, navigate, lang, t } = useStore();

  const searchParams = new URLSearchParams(route.split('?')[1] || '');

  const [category, setCategory] = useState(() => normalizeCategorySlug(searchParams.get('category')));
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [inStock, setInStock] = useState(false);
  const [isNew, setIsNew] = useState(searchParams.get('isNew') === 'true');
  const [isBestSeller, setIsBestSeller] = useState(searchParams.get('isBestSeller') === 'true');
  const [onSale, setOnSale] = useState(searchParams.get('onSale') === 'true');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');

  const [fallbackItems, setFallbackItems] = useState<Product[]>([]);
  const [fetchingFallback, setFetchingFallback] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sp = new URLSearchParams(route.split('?')[1] || '');
    setCategory(normalizeCategorySlug(sp.get('category')));
    setSearch(sp.get('search') || '');
    setIsNew(sp.get('isNew') === 'true');
    setIsBestSeller(sp.get('isBestSeller') === 'true');
    setOnSale(sp.get('onSale') === 'true');
    if (sp.get('sort')) setSort(sp.get('sort')!);
  }, [route]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileFiltersOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileFiltersOpen]);

  // Only query the backend if StoreContext bootstrap has not loaded yet.
  useEffect(() => {
    if (!storeLoading || allProducts.length > 0) {
      setFallbackItems([]);
      return;
    }
    const controller = new AbortController();
    const load = async () => {
      setFetchingFallback(true);
      try {
        const res = await apiFetch(`/api/store/products?_ts=${Date.now()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (res.ok) {
          setFallbackItems(await res.json());
        }
      } catch {
        // ignore abort
      } finally {
        setFetchingFallback(false);
      }
    };
    load();
    return () => controller.abort();
  }, [allProducts.length, storeLoading, storeVersion]);

  const baseCatalog = !storeLoading || allProducts.length > 0 ? allProducts : fallbackItems;

  const items = useMemo(() => {
    const min = minPrice.trim() !== '' && !Number.isNaN(Number(minPrice)) ? Number(minPrice) : null;
    const max = maxPrice.trim() !== '' && !Number.isNaN(Number(maxPrice)) ? Number(maxPrice) : null;

    const filtered = baseCatalog.filter((p) => {
      if (p.status && p.status !== 'published') return false;
      if (category !== 'all' && p.category_slug !== category) return false;
      const effectivePrice = p.sale_price !== null && p.sale_price < p.regular_price ? p.sale_price : p.regular_price;
      if (min !== null && effectivePrice < min) return false;
      if (max !== null && effectivePrice > max) return false;
      if (inStock && p.stock_quantity <= 0) return false;
      if (isNew && !p.is_new_arrival) return false;
      if (isBestSeller && !p.is_best_seller) return false;
      if (onSale && !(p.sale_price !== null && p.sale_price < p.regular_price)) return false;
      return true;
    });

    const q = search.trim();
    if (q) {
      return filtered
        .map((p) => ({ product: p, score: scoreProductMatch(p, q, lang) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.product);
    }

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      // Keep the Custom Figurine pinned first on default browsing & inside Characters
      if (sort === 'newest' || sort === 'popular' || sort === 'best_selling') {
        if (a.slug === 'custom-your-figurine' && b.slug !== 'custom-your-figurine') return -1;
        if (b.slug === 'custom-your-figurine' && a.slug !== 'custom-your-figurine') return 1;
      }
      const priceA = a.sale_price !== null && a.sale_price < a.regular_price ? a.sale_price : a.regular_price;
      const priceB = b.sale_price !== null && b.sale_price < b.regular_price ? b.sale_price : b.regular_price;
      switch (sort) {
        case 'oldest':
          return a.id - b.id;
        case 'price_asc':
          return priceA - priceB;
        case 'price_desc':
          return priceB - priceA;
        case 'best_selling':
          return (b.sales_count || 0) - (a.sales_count || 0) || b.id - a.id;
        case 'popular':
          return (b.views_count || 0) - (a.views_count || 0) || (b.sales_count || 0) - (a.sales_count || 0);
        case 'newest':
        default:
          return b.created_at.localeCompare(a.created_at) || b.id - a.id;
      }
    });
    return sorted;
  }, [baseCatalog, category, minPrice, maxPrice, inStock, isNew, isBestSeller, onSale, search, sort, lang]);

  const pinnedHeroProduct = useMemo(() => {
    if (search.trim()) return null;
    if (sort === 'price_asc' || sort === 'price_desc') return null;
    return items.find((p) => p.slug === 'custom-your-figurine') || null;
  }, [items, search, sort]);

  const gridItems = useMemo(() => {
    if (!pinnedHeroProduct) return items;
    return items.filter((p) => p.id !== pinnedHeroProduct.id);
  }, [items, pinnedHeroProduct]);

  const liveKeywords = useMemo(
    () => getKeywordSuggestions(search, baseCatalog, categories, lang, 6),
    [search, baseCatalog, categories, lang]
  );

  const liveProducts = useMemo(
    () => getProductSuggestions(search, baseCatalog, lang, 4),
    [search, baseCatalog, lang]
  );

  const resetFilters = () => {
    setCategory('all');
    setSearch('');
    setMinPrice('');
    setMaxPrice('');
    setInStock(false);
    setIsNew(false);
    setIsBestSeller(false);
    setOnSale(false);
    setSort('newest');
    setDropdownOpen(false);
    navigate('/shop');
  };

  const activeCategoryName = useMemo(() => {
    if (category === 'all') return '';
    const cat = categories.find((c) => c.slug === category);
    if (!cat) return category;
    return getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
      name_en: cat.name_en,
      description_en: cat.description_en,
    }).name;
  }, [category, categories, lang]);

  const activeFilterCount =
    (category !== 'all' ? 1 : 0) +
    (minPrice.trim() ? 1 : 0) +
    (maxPrice.trim() ? 1 : 0) +
    (inStock ? 1 : 0) +
    (isNew ? 1 : 0) +
    (isBestSeller ? 1 : 0) +
    (onSale ? 1 : 0);

  const hasAnyFilter = activeFilterCount > 0 || Boolean(search.trim());

  const filterSidebar = (
    <div className="space-y-6">
      {/* Category */}
      <div>
        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-3">
          {t('categoryLabel')}
        </h2>
        <div className="space-y-0.5">
          <a
            href="/shop"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              setMobileFiltersOpen(false);
              navigate('/shop');
            }}
            className={`w-full min-h-[42px] lg:min-h-0 py-2 text-start text-sm lg:text-xs xl:text-sm flex items-center justify-between transition-colors ${
              category === 'all'
                ? 'text-[#111111] font-semibold border-b border-[#111111]'
                : 'text-neutral-600 hover:text-[#111111]'
            }`}
          >
            <span>{t('allCollections')}</span>
          </a>
          <div className="pt-3 space-y-0.5">
            <p className="pb-1 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400">
              {lang === 'ar' ? 'المجسمات الصوتية' : 'AUDIO FIGURINES'}
            </p>
            {categories
              .filter((c) => c.slug !== 'keychains')
              .map((cat) => {
                const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
                  name_en: cat.name_en,
                  description_en: cat.description_en,
                });
                const catUrl = `/shop?category=${encodeURIComponent(cat.slug)}`;
                const isSelected = category === cat.slug;
                return (
                  <a
                    key={cat.id}
                    href={catUrl}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      setMobileFiltersOpen(false);
                      navigate(catUrl);
                    }}
                    className={`w-full min-h-[42px] lg:min-h-0 py-1.5 text-start text-sm lg:text-xs xl:text-sm flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'text-[var(--brand-accent)] font-semibold'
                        : 'text-neutral-600 hover:text-[#111111]'
                    }`}
                  >
                    <span className="truncate">{localizedCat.name}</span>
                    {typeof cat.product_count === 'number' && (
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          isSelected ? 'text-[var(--brand-accent)]' : 'text-neutral-400'
                        }`}
                      >
                        {cat.product_count}
                      </span>
                    )}
                  </a>
                );
              })}
          </div>
          {categories.some((c) => c.slug === 'keychains') && (
            <div className="pt-4 mt-2 space-y-0.5 border-t border-neutral-200">
              <p className="pb-1 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400">
                {lang === 'ar' ? 'إكسسوارات 3D' : '3D ACCESSORIES'}
              </p>
              {categories
                .filter((c) => c.slug === 'keychains')
                .map((cat) => {
                  const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
                    name_en: cat.name_en,
                    description_en: cat.description_en,
                  });
                  const catUrl = `/shop?category=${encodeURIComponent(cat.slug)}`;
                  const isSelected = category === cat.slug;
                  return (
                    <a
                      key={cat.id}
                      href={catUrl}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        setMobileFiltersOpen(false);
                        navigate(catUrl);
                      }}
                      className={`w-full min-h-[42px] lg:min-h-0 py-1.5 text-start text-sm lg:text-xs xl:text-sm flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'text-[var(--brand-accent)] font-semibold'
                          : 'text-neutral-600 hover:text-[#111111]'
                      }`}
                    >
                      <span className="truncate">{localizedCat.name}</span>
                      {typeof cat.product_count === 'number' && (
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            isSelected ? 'text-[var(--brand-accent)]' : 'text-neutral-400'
                          }`}
                        >
                          {cat.product_count}
                        </span>
                      )}
                    </a>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* Price Range */}
      <div className="pt-5 border-t border-neutral-200">
        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-3">
          {t('priceRangeLabel')}
        </h2>
        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder={t('minPrice')}
            className="min-h-[44px] px-3 rounded-none bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 tabular-nums focus:outline-none focus:border-[#111111] transition-colors"
          />
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder={t('maxPrice')}
            className="min-h-[44px] px-3 rounded-none bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 tabular-nums focus:outline-none focus:border-[#111111] transition-colors"
          />
        </div>
      </div>

      {/* Quick Filters */}
      <div className="pt-5 border-t border-neutral-200">
        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-3">
          {t('highlightsLabel')}
        </h2>
        <div className="space-y-1 text-sm lg:text-xs xl:text-sm text-neutral-700">
          <label className="flex items-center gap-3 cursor-pointer min-h-[40px] lg:min-h-[32px]">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => setInStock(e.target.checked)}
              className="w-4 h-4 rounded-none accent-[#111111]"
            />
            <span>{t('inStockOnly')}</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer min-h-[40px] lg:min-h-[32px]">
            <input
              type="checkbox"
              checked={isNew}
              onChange={(e) => setIsNew(e.target.checked)}
              className="w-4 h-4 rounded-none accent-[#111111]"
            />
            <span>{t('newArrivalsFilter')}</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer min-h-[40px] lg:min-h-[32px]">
            <input
              type="checkbox"
              checked={isBestSeller}
              onChange={(e) => setIsBestSeller(e.target.checked)}
              className="w-4 h-4 rounded-none accent-[#111111]"
            />
            <span>{t('bestSellersFilter')}</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer min-h-[40px] lg:min-h-[32px]">
            <input
              type="checkbox"
              checked={onSale}
              onChange={(e) => setOnSale(e.target.checked)}
              className="w-4 h-4 rounded-none accent-[#111111]"
            />
            <span>{t('onSaleFilter')}</span>
          </label>
        </div>
      </div>

      {hasAnyFilter && (
        <button
          type="button"
          onClick={resetFilters}
          className="w-full min-h-[44px] py-2.5 px-4 rounded-none bg-white border border-[#111111] text-[11px] uppercase tracking-[0.16em] font-medium text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
        >
          {t('resetFilters')}
        </button>
      )}
    </div>
  );

  return (
    <div className="store-container py-6 sm:py-10 lg:py-12">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 sm:pb-6 border-b border-neutral-200">
        <div className="space-y-1 min-w-0">
          <p
            className={
              lang === 'ar'
                ? 'text-xs font-medium text-neutral-400'
                : 'text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400'
            }
          >
            {lang === 'ar' ? 'كتالوج 2b SAYS' : '2b SAYS CATALOG'}
          </p>
          <h1
            className={`font-display text-[#111111] text-balance fluid-page-title ${
              lang === 'ar' ? 'font-bold' : 'font-normal tracking-[-0.02em]'
            }`}
          >
            {activeCategoryName || t('catalogTitle')}
          </h1>
          <p className="text-xs text-neutral-500 pt-1 tabular-nums">
            {t('showingResults')} {items.length} {items.length === 1 ? t('editionsSingular') : t('editionsPlural')}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-none border border-[#111111] bg-white text-xs uppercase tracking-[0.12em] font-medium text-[#111111] cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('filters')}</span>
            {activeFilterCount > 0 && (
              <span className="font-mono text-[11px] text-[var(--brand-accent)] tabular-nums">
                ({activeFilterCount})
              </span>
            )}
          </button>

          <select
            aria-label={t('sortNewest')}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="min-h-[44px] px-3 sm:px-3.5 rounded-none border border-neutral-300 bg-white text-base sm:text-xs font-medium text-[#111111] focus:outline-none focus:border-[#111111] cursor-pointer min-w-0"
          >
            <option value="newest">{t('sortNewest')}</option>
            <option value="oldest">{t('sortOldest')}</option>
            <option value="price_asc">{t('sortPriceAsc')}</option>
            <option value="price_desc">{t('sortPriceDesc')}</option>
            <option value="best_selling">{t('sortBestSelling')}</option>
            <option value="popular">{t('sortPopular')}</option>
          </select>
        </div>
      </div>

      {/* Minimal Underline Category Switcher Strip */}
      {categories.length > 0 && (
        <div className="pt-2 flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar border-b border-neutral-200/80">
          <a
            href="/shop"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              navigate('/shop');
            }}
            className={`min-h-[44px] py-2.5 border-b-2 whitespace-nowrap shrink-0 inline-flex items-center transition-colors ${
              lang === 'ar'
                ? 'text-xs font-semibold'
                : 'text-[11px] uppercase tracking-[0.16em] font-medium'
            } ${
              category === 'all'
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-neutral-500 hover:text-[#111111]'
            }`}
          >
            {t('allCollections')}
          </a>
          {categories.map((cat) => {
            const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
              name_en: cat.name_en,
              description_en: cat.description_en,
            });
            const catUrl = `/shop?category=${encodeURIComponent(cat.slug)}`;
            const active = category === cat.slug;
            return (
              <a
                key={cat.id}
                href={catUrl}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigate(catUrl);
                }}
                className={`min-h-[44px] py-2.5 border-b-2 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                  lang === 'ar'
                    ? 'text-xs font-semibold'
                    : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                } ${
                  active
                    ? 'border-[var(--brand-accent)] text-[#111111]'
                    : 'border-transparent text-neutral-500 hover:text-[#111111]'
                }`}
              >
                <span>{localizedCat.name}</span>
                {typeof cat.product_count === 'number' && (
                  <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-[var(--brand-accent)]' : 'text-neutral-400'}`}>
                    ({cat.product_count})
                  </span>
                )}
              </a>
            );
          })}
        </div>
      )}

      {/* Main Grid + Sidebar */}
      <div className="pt-6 sm:pt-9 grid lg:grid-cols-12 gap-7 lg:gap-10 items-start">
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 pe-6 border-e border-neutral-200/80">
          {filterSidebar}
        </aside>

        <div className="lg:col-span-9 space-y-6 sm:space-y-7 min-w-0">
          {/* Minimal Bottom-Border Live Search Bar */}
          <div ref={searchBoxRef} className="relative z-20">
            <div className="relative flex items-center border-b border-[#111111]">
              <Search className="w-4 h-4 text-[#111111] absolute start-1 pointer-events-none" strokeWidth={1.5} />
              <input
                type="text"
                value={search}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setDropdownOpen(false);
                  if (e.key === 'Enter' && search.trim()) {
                    saveRecentSearch(search.trim());
                    setDropdownOpen(false);
                  }
                }}
                placeholder={t('searchPlaceholder')}
                autoComplete="off"
                className="w-full h-12 ps-8 pe-11 rounded-none bg-transparent text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setDropdownOpen(true);
                  }}
                  aria-label={t('aria.clearSearch')}
                  className="absolute end-0 w-11 h-11 flex items-center justify-center text-neutral-400 hover:text-[#111111] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Live Letter & Product Suggestions Dropdown */}
            {dropdownOpen && (
              <div className="absolute start-0 end-0 top-full mt-2 z-[35] rounded-none bg-white border border-neutral-200 shadow-ui-elevated max-h-[62dvh] overflow-y-auto grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-neutral-200">
                <div className="md:col-span-5 p-4 bg-[#F7F8FA] space-y-2">
                  <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 px-1">
                    {search.trim() ? t('searchSuggestionsTitle') : t('searchTrendingTitle')}
                  </p>
                  {liveKeywords.length > 0 ? (
                    <div className="divide-y divide-neutral-200/70">
                      {liveKeywords.map((kw) => (
                        <button
                          key={kw.term}
                          type="button"
                          onClick={() => {
                            setSearch(kw.term);
                            saveRecentSearch(kw.term);
                            setDropdownOpen(false);
                          }}
                          className="w-full min-h-[42px] flex items-center justify-between gap-2 px-2 py-2 text-start text-xs hover:bg-white text-[#111111] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            <span className="truncate font-medium">
                              <HighlightText text={kw.term} query={search} />
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-400 tabular-nums shrink-0">
                            <span>{kw.productCount}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-neutral-500 px-1 py-2">{t('searchNoResultsSub')}</p>
                  )}
                </div>

                <div className="md:col-span-7 p-4 bg-white space-y-2">
                  <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 px-1">
                    {t('searchProductsTitle')}
                  </p>
                  {liveProducts.length > 0 ? (
                    <div className="divide-y divide-neutral-200/70">
                      {liveProducts.map((p) => {
                        const localized = getLocalizedProductText(p, lang);
                        const hasDiscount = p.sale_price !== null && p.sale_price < p.regular_price;
                        const finalPrice = hasDiscount ? p.sale_price! : p.regular_price;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              if (search.trim()) saveRecentSearch(search.trim());
                              setDropdownOpen(false);
                              navigate(`/product/${p.slug}`);
                            }}
                            className="w-full flex items-center gap-3 py-2.5 px-1 hover:bg-[#F7F8FA] text-start transition-colors cursor-pointer"
                          >
                            <MatchedProductThumb
                              src={p.main_image}
                              alt={localized.name}
                              className="w-12 h-12 p-1 border border-black/[0.06] overflow-hidden shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-[#111111] truncate">
                                <HighlightText text={localized.name} query={search} />
                              </p>
                              <p className="text-[10px] font-mono text-neutral-400 truncate">{p.sku}</p>
                            </div>
                            <span className="text-xs font-semibold text-[#111111] tabular-nums shrink-0">
                              {finalPrice.toLocaleString()} {t('currency')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-neutral-500 px-1 py-4">{t('searchNoResultsTitle')}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Dismissible Filter Controls */}
          {hasAnyFilter && (
            <div className="flex flex-wrap items-center gap-2">
              {category !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCategory('all')}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{activeCategoryName}</span>
                  <X className="w-3.5 h-3.5 text-neutral-500" />
                </button>
              )}
              {inStock && (
                <button
                  type="button"
                  onClick={() => setInStock(false)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('inStockOnly')}</span>
                  <X className="w-3.5 h-3.5 text-neutral-500" />
                </button>
              )}
              {isNew && (
                <button
                  type="button"
                  onClick={() => setIsNew(false)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('newArrivalsFilter')}</span>
                  <X className="w-3.5 h-3.5 text-neutral-500" />
                </button>
              )}
              {isBestSeller && (
                <button
                  type="button"
                  onClick={() => setIsBestSeller(false)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('bestSellersFilter')}</span>
                  <X className="w-3.5 h-3.5 text-neutral-500" />
                </button>
              )}
              {onSale && (
                <button
                  type="button"
                  onClick={() => setOnSale(false)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('onSaleFilter')}</span>
                  <X className="w-3.5 h-3.5 text-neutral-500" />
                </button>
              )}
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[36px] text-xs font-medium text-neutral-500 hover:text-[#111111] underline underline-offset-4 px-2 py-1 cursor-pointer"
              >
                {t('resetFilters')}
              </button>
            </div>
          )}

          {fetchingFallback && baseCatalog.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-6 sm:gap-y-10">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="animate-pulse space-y-3">
                  <div className="aspect-square bg-[#F4F5F7]" />
                  <div className="h-3 w-2/3 bg-neutral-200" />
                  <div className="h-3 w-1/3 bg-neutral-100" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-14 sm:py-16 text-center border border-neutral-200 bg-[#F7F8FA] px-5">
              <h2 className="font-display text-xl font-medium text-[#111111]">{t('noProductsFound')}</h2>
              <p className="text-sm text-neutral-500 mt-2 max-w-md mx-auto leading-relaxed">{t('noProductsSub')}</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-6 min-h-[46px] px-7 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-[11px] uppercase tracking-[0.16em] font-medium cursor-pointer transition-colors"
              >
                {t('resetFilters')}
              </button>
            </div>
          ) : (
            <section aria-labelledby="catalog-grid-heading">
              <h2 id="catalog-grid-heading" className="sr-only">
                {activeCategoryName || t('catalogTitle')}
              </h2>
              {pinnedHeroProduct && <PinnedCustomHeroCard product={pinnedHeroProduct} />}
              {gridItems.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-x-3 sm:gap-x-5 lg:gap-x-6 gap-y-6 sm:gap-y-10 lg:gap-y-12">
                  {gridItems.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Filter Drawer (100dvh + Safe Area + Live Result Count CTA) */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative w-80 max-w-[88vw] bg-white border-e border-neutral-200 h-[100dvh] flex flex-col shadow-ui-elevated">
            <div className="flex items-center justify-between px-5 h-14 border-b border-neutral-200 shrink-0 pt-safe">
              <h2 className="text-xs uppercase tracking-[0.18em] font-semibold text-[#111111]">{t('filterCatalog')}</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label={t('aria.close')}
                className="w-11 h-11 -me-2 flex items-center justify-center text-neutral-500 hover:text-[#111111] cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={1.35} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {filterSidebar}
            </div>
            <div className="px-5 pt-3 pb-safe-lg border-t border-neutral-200 bg-[#F7F8FA] shrink-0">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full min-h-[48px] px-5 bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer tabular-nums"
              >
                {lang === 'ar'
                  ? `عرض النتائج (${items.length})`
                  : `Show Results (${items.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
