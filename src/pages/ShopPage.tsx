import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Filter, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { ProductCard } from '../components/ProductCard';
import { ResilientImage } from '../components/ResilientImage';
import { HighlightText, saveRecentSearch } from '../components/SearchOverlay';
import { getLocalizedCategoryText, getLocalizedProductText } from '../i18n';
import { getKeywordSuggestions, getProductSuggestions, scoreProductMatch } from '../utils/searchEngine';
import type { Product } from '../types';

export function ShopPage() {
  const { categories, products: allProducts, route, navigate, lang, t } = useStore();

  const searchParams = new URLSearchParams(route.split('?')[1] || '');

  const [category, setCategory] = useState(searchParams.get('category') || 'all');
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
    setCategory(sp.get('category') || 'all');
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

  // Only query the backend if StoreContext bootstrap has no products yet.
  useEffect(() => {
    if (allProducts.length > 0) return;
    const controller = new AbortController();
    const load = async () => {
      setFetchingFallback(true);
      try {
        const res = await apiFetch('/api/store/products', { signal: controller.signal });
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
  }, [allProducts.length]);

  const baseCatalog = allProducts.length > 0 ? allProducts : fallbackItems;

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
    return getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang).name;
  }, [category, categories, lang]);

  const hasAnyFilter =
    category !== 'all' ||
    Boolean(search.trim()) ||
    Boolean(minPrice.trim()) ||
    Boolean(maxPrice.trim()) ||
    inStock ||
    isNew ||
    isBestSeller ||
    onSale;

  const filterSidebar = (
    <div className="space-y-7">
      {/* Category */}
      <div>
        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-3">
          {t('categoryLabel')}
        </h2>
        <div className="space-y-1">
          <a
            href="/shop"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              setMobileFiltersOpen(false);
              navigate('/shop');
            }}
            className={`w-full py-2 text-start text-xs sm:text-sm flex items-center justify-between transition-colors ${
              category === 'all'
                ? 'text-[#111111] font-semibold border-b border-[#111111]'
                : 'text-neutral-600 hover:text-[#111111]'
            }`}
          >
            <span>{t('allCollections')}</span>
          </a>
          <div className="pt-3 space-y-1">
            <p className="pb-1 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400">
              {lang === 'ar' ? 'المجسمات الصوتية' : 'AUDIO FIGURINES'}
            </p>
            {categories
              .filter((c) => c.slug !== 'keychains')
              .map((cat) => {
                const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang);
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
                    className={`w-full py-1.5 text-start text-xs sm:text-sm flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'text-[var(--brand-accent)] font-semibold'
                        : 'text-neutral-600 hover:text-[#111111]'
                    }`}
                  >
                    <span className="truncate">{localizedCat.name}</span>
                    {typeof cat.product_count === 'number' && (
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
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
            <div className="pt-4 mt-2 space-y-1 border-t border-neutral-200">
              <p className="pb-1 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400">
                {lang === 'ar' ? 'إكسسوارات 3D' : '3D ACCESSORIES'}
              </p>
              {categories
                .filter((c) => c.slug === 'keychains')
                .map((cat) => {
                  const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang);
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
                      className={`w-full py-1.5 text-start text-xs sm:text-sm flex items-center justify-between transition-colors ${
                        isSelected
                          ? 'text-[var(--brand-accent)] font-semibold'
                          : 'text-neutral-600 hover:text-[#111111]'
                      }`}
                    >
                      <span className="truncate">{localizedCat.name}</span>
                      {typeof cat.product_count === 'number' && (
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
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
            min={0}
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder={t('minPrice')}
            className="h-10 px-3 rounded-none bg-white border border-neutral-300 text-xs sm:text-sm text-[#111111] placeholder:text-neutral-400 tabular-nums focus:outline-none focus:border-[#111111] transition-colors"
          />
          <input
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder={t('maxPrice')}
            className="h-10 px-3 rounded-none bg-white border border-neutral-300 text-xs sm:text-sm text-[#111111] placeholder:text-neutral-400 tabular-nums focus:outline-none focus:border-[#111111] transition-colors"
          />
        </div>
      </div>

      {/* Quick Filters */}
      <div className="pt-5 border-t border-neutral-200">
        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-3">
          {t('highlightsLabel')}
        </h2>
        <div className="space-y-2 text-xs sm:text-sm text-neutral-700">
          <label className="flex items-center gap-2.5 cursor-pointer min-h-[30px]">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => setInStock(e.target.checked)}
              className="w-4 h-4 rounded-none accent-[#111111]"
            />
            <span>{t('inStockOnly')}</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer min-h-[30px]">
            <input
              type="checkbox"
              checked={isNew}
              onChange={(e) => setIsNew(e.target.checked)}
              className="w-4 h-4 rounded-none accent-[#111111]"
            />
            <span>{t('newArrivalsFilter')}</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer min-h-[30px]">
            <input
              type="checkbox"
              checked={isBestSeller}
              onChange={(e) => setIsBestSeller(e.target.checked)}
              className="w-4 h-4 rounded-none accent-[#111111]"
            />
            <span>{t('bestSellersFilter')}</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer min-h-[30px]">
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
          className="w-full min-h-[42px] py-2.5 px-4 rounded-none bg-white border border-[#111111] text-[11px] uppercase tracking-[0.16em] font-medium text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
        >
          {t('resetFilters')}
        </button>
      )}
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-neutral-200">
        <div className="space-y-1">
          <p
            className={
              lang === 'ar'
                ? 'text-xs font-medium text-neutral-400'
                : 'text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400'
            }
          >
            {lang === 'ar' ? 'كتالوج bimmypo' : 'BIMMYPO CATALOG'}
          </p>
          <h1
            className={`font-display text-[#111111] text-balance ${
              lang === 'ar'
                ? 'text-2xl sm:text-4xl font-bold'
                : 'text-3xl sm:text-5xl font-normal tracking-[-0.02em]'
            }`}
          >
            {activeCategoryName || t('catalogTitle')}
          </h1>
          <p className="text-xs text-neutral-500 pt-1 tabular-nums">
            {t('showingResults')} {items.length} {items.length === 1 ? t('editionsSingular') : t('editionsPlural')}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-none border border-[#111111] bg-white text-xs uppercase tracking-[0.14em] font-medium text-[#111111] cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5 shrink-0" />
            <span>{t('filters')}</span>
          </button>

          <select
            aria-label={t('sortNewest')}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="min-h-[42px] px-3.5 rounded-none border border-neutral-300 bg-white text-xs font-medium text-[#111111] focus:outline-none focus:border-[#111111] cursor-pointer"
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

      {/* Zara Minimal Underline Category Switcher Strip */}
      {categories.length > 0 && (
        <div className="pt-4 pb-1 flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-neutral-200/80">
          <a
            href="/shop"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              navigate('/shop');
            }}
            className={`pb-3 border-b-2 whitespace-nowrap shrink-0 inline-flex items-center transition-colors ${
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
            const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang);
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
                className={`pb-3 border-b-2 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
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
                  <span className={`font-mono text-[10px] ${active ? 'text-[var(--brand-accent)]' : 'text-neutral-400'}`}>
                    ({cat.product_count})
                  </span>
                )}
              </a>
            );
          })}
        </div>
      )}

      {/* Main Grid + Sidebar */}
      <div className="pt-7 sm:pt-9 grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 pe-6 border-e border-neutral-200/80">
          {filterSidebar}
        </aside>

        <div className="lg:col-span-9 space-y-7">
          {/* Zara Minimal Bottom-Border Live Search Bar */}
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
                className="w-full h-11 ps-8 pe-10 rounded-none bg-transparent text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setDropdownOpen(true);
                  }}
                  aria-label="Clear search"
                  className="absolute end-1 w-8 h-8 flex items-center justify-center text-neutral-400 hover:text-[#111111] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Live Letter & Product Suggestions Dropdown */}
            {dropdownOpen && (
              <div className="absolute start-0 end-0 top-full mt-2 z-[35] rounded-none bg-white border border-neutral-200 shadow-ui-elevated overflow-hidden grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-neutral-200">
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
                          className="w-full flex items-center justify-between gap-2 px-2 py-2.5 text-start text-xs hover:bg-white text-[#111111] transition-colors cursor-pointer"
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
                            <div className="w-12 h-12 p-1 bg-[#F4F5F7] border border-black/[0.05] overflow-hidden shrink-0">
                              <ResilientImage src={p.main_image} alt={localized.name} seamless className="w-full h-full object-contain" />
                            </div>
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
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{activeCategoryName}</span>
                  <X className="w-3 h-3 text-neutral-500" />
                </button>
              )}
              {inStock && (
                <button
                  type="button"
                  onClick={() => setInStock(false)}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('inStockOnly')}</span>
                  <X className="w-3 h-3 text-neutral-500" />
                </button>
              )}
              {isNew && (
                <button
                  type="button"
                  onClick={() => setIsNew(false)}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('newArrivalsFilter')}</span>
                  <X className="w-3 h-3 text-neutral-500" />
                </button>
              )}
              {isBestSeller && (
                <button
                  type="button"
                  onClick={() => setIsBestSeller(false)}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('bestSellersFilter')}</span>
                  <X className="w-3 h-3 text-neutral-500" />
                </button>
              )}
              {onSale && (
                <button
                  type="button"
                  onClick={() => setOnSale(false)}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-none bg-[#F7F8FA] border border-neutral-300 hover:border-[#111111] text-xs font-medium text-[#111111] cursor-pointer transition-colors"
                >
                  <span>{t('onSaleFilter')}</span>
                  <X className="w-3 h-3 text-neutral-500" />
                </button>
              )}
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-neutral-500 hover:text-[#111111] underline underline-offset-4 px-2 py-1 cursor-pointer"
              >
                {t('resetFilters')}
              </button>
            </div>
          )}

          {fetchingFallback && baseCatalog.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-10">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="animate-pulse space-y-3">
                  <div className="aspect-square bg-[#F4F5F7]" />
                  <div className="h-3 w-2/3 bg-neutral-200" />
                  <div className="h-3 w-1/3 bg-neutral-100" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center border border-neutral-200 bg-[#F7F8FA] px-6">
              <h2 className="font-display text-xl font-medium text-[#111111]">{t('noProductsFound')}</h2>
              <p className="text-sm text-neutral-500 mt-2 max-w-md mx-auto leading-relaxed">{t('noProductsSub')}</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-6 min-h-[44px] px-7 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-[11px] uppercase tracking-[0.16em] font-medium cursor-pointer transition-colors"
              >
                {t('resetFilters')}
              </button>
            </div>
          ) : (
            <section aria-labelledby="catalog-grid-heading">
              <h2 id="catalog-grid-heading" className="sr-only">
                {activeCategoryName || t('catalogTitle')}
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 sm:gap-x-6 gap-y-10 sm:gap-y-12">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Mobile Filter Sheet */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[2px]"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] bg-white border-e border-neutral-200 h-full p-6 overflow-y-auto shadow-ui-elevated">
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-neutral-200">
              <h2 className="text-xs uppercase tracking-[0.2em] font-medium text-[#111111]">{t('filterCatalog')}</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close"
                className="w-9 h-9 flex items-center justify-center text-neutral-500 hover:text-[#111111] cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={1.35} />
              </button>
            </div>
            {filterSidebar}
          </div>
        </div>
      )}
    </div>
  );
}
