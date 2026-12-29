import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Clock, CornerDownLeft, FolderOpen, Search, ShoppingBag, Trash2, TrendingUp, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { MatchedProductThumb } from './MatchedProductThumb';
import { getLocalizedCategoryText, getLocalizedProductText } from '../i18n';
import {
  getHighlightSegments,
  getInlineCompletion,
  getKeywordSuggestions,
  getProductSuggestions,
} from '../utils/searchEngine';
import type { Product } from '../types';

const RECENT_SEARCHES_KEY = '13playx_recent_searches_v1';

function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string) {
  const clean = term.trim();
  if (!clean) return;
  try {
    const existing = readRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase());
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify([clean, ...existing].slice(0, 6)));
  } catch {
    // ignore storage errors
  }
}

export function HighlightText({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => getHighlightSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.highlight ? (
          <mark
            key={idx}
            className="bg-[#FF8E3C]/25 text-[#101828] font-bold rounded-[3px] px-0.5"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}

export function SearchOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { products, categories, navigate, addToCart, lang, t } = useStore();
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(readRecentSearches);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setRecentSearches(readRecentSearches());
      setActiveIndex(-1);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const keywordSuggestions = useMemo(
    () => getKeywordSuggestions(query, products, categories, lang, 7),
    [query, products, categories, lang]
  );

  const productSuggestions = useMemo(
    () => getProductSuggestions(query, products, lang, 6),
    [query, products, lang]
  );

  const inlineCompletion = useMemo(
    () => getInlineCompletion(query, keywordSuggestions),
    [query, keywordSuggestions]
  );

  const totalNavigable = keywordSuggestions.length + productSuggestions.length;

  useEffect(() => {
    setActiveIndex(-1);
  }, [query]);

  if (!open) return null;

  const commitSearch = (term: string) => {
    const clean = term.trim();
    if (clean) {
      saveRecentSearch(clean);
      setRecentSearches(readRecentSearches());
    }
    onClose();
    navigate(clean ? `/shop?search=${encodeURIComponent(clean)}` : '/shop');
  };

  const openProduct = (product: Product) => {
    if (query.trim()) {
      saveRecentSearch(query.trim());
    }
    onClose();
    navigate(`/product/${product.slug}`);
  };

  const clearRecent = () => {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
    setRecentSearches([]);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && inlineCompletion) {
      e.preventDefault();
      setQuery(inlineCompletion);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (totalNavigable > 0) {
        setActiveIndex((prev) => (prev + 1) % totalNavigable);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (totalNavigable > 0) {
        setActiveIndex((prev) => (prev <= 0 ? totalNavigable - 1 : prev - 1));
      }
      return;
    }
    if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      if (activeIndex < keywordSuggestions.length) {
        commitSearch(keywordSuggestions[activeIndex].term);
      } else {
        const prod = productSuggestions[activeIndex - keywordSuggestions.length];
        if (prod) openProduct(prod);
      }
    }
  };

  const hasQuery = query.trim().length > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-black/35 backdrop-blur-[2px] flex items-start justify-center pt-3 sm:pt-12 px-2.5 sm:px-6 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('searchBtn')}
    >
      <div
        className="w-full max-w-4xl rounded-none bg-white border border-neutral-200 shadow-ui-elevated overflow-hidden mb-6 flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-5rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Input Row (Zero squeezing on 320px + 16px mobile font to prevent iOS zoom) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitSearch(query);
          }}
          className="px-3.5 py-3 sm:px-6 sm:py-4 border-b border-neutral-200 bg-white flex items-center gap-2 sm:gap-3 shrink-0"
        >
          <Search className="hidden min-[400px]:block w-4 h-4 text-[#111111] shrink-0" strokeWidth={1.5} />
          <div className="relative flex-1 flex items-center min-w-0 border-b border-[#111111] pb-0.5">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder={t('searchPlaceholder')}
              autoComplete="off"
              className="w-full h-11 px-1 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 bg-transparent focus:outline-none min-w-0"
            />
            {inlineCompletion && inlineCompletion.toLowerCase() !== query.toLowerCase() && (
              <button
                type="button"
                onClick={() => setQuery(inlineCompletion)}
                className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#F4F5F7] hover:bg-neutral-200 text-xs font-medium text-[#111111] shrink-0 cursor-pointer"
                title={t('searchTabCompleteHint')}
              >
                <span className="truncate max-w-[140px]">{inlineCompletion}</span>
                <span className="text-[10px] font-mono text-neutral-500 border border-neutral-300 bg-white px-1">Tab</span>
              </button>
            )}
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label={t('aria.clearSearch')}
                className="w-9 h-9 flex items-center justify-center text-neutral-400 hover:text-[#111111] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            aria-label={t('searchBtn')}
            className="h-11 px-3.5 min-[420px]:px-5 rounded-none bg-[#111111] hover:bg-[#EC4858] text-white text-[11px] uppercase tracking-[0.14em] font-medium shrink-0 cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <Search className="w-4 h-4 min-[420px]:hidden" strokeWidth={1.6} />
            <span className="hidden min-[420px]:inline">{t('searchBtn')}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('aria.closeSearch')}
            className="w-11 h-11 border border-neutral-200 flex items-center justify-center text-neutral-500 hover:text-[#111111] hover:border-[#111111] cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </form>

        {/* Main Results Body */}
        <div className="flex-1 min-h-0 grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-neutral-200 overflow-y-auto">
          {/* Left Column: Suggestions, Recent & Collections */}
          <div className="lg:col-span-5 p-4 sm:p-6 bg-[#F7F8FA] space-y-5 sm:space-y-6">
            <div className="space-y-3">
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#111111]" />
                <span>{hasQuery ? t('searchSuggestionsTitle') : t('searchTrendingTitle')}</span>
              </p>

              {keywordSuggestions.length > 0 ? (
                <div className="divide-y divide-neutral-200/70">
                  {keywordSuggestions.map((item, idx) => {
                    const isFocused = activeIndex === idx;
                    return (
                      <div
                        key={item.term}
                        className={`flex items-center justify-between gap-2 px-2 py-2 transition-colors ${
                          isFocused ? 'bg-white text-[#111111]' : 'hover:bg-white text-neutral-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => commitSearch(item.term)}
                          className="flex-1 min-h-[38px] flex items-center gap-2.5 text-start min-w-0 cursor-pointer"
                        >
                          <Search
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isFocused ? 'text-[#EC4858]' : 'text-neutral-400'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className={`text-sm truncate ${isFocused ? 'font-semibold text-[#111111]' : 'font-normal'}`}>
                              <HighlightText text={item.term} query={query} />
                            </p>
                            {item.subtitle && (
                              <p className="text-[11px] truncate text-neutral-500">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              isFocused ? 'text-[#EC4858]' : 'text-neutral-400'
                            }`}
                          >
                            {item.productCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setQuery(item.term);
                              inputRef.current?.focus();
                            }}
                            aria-label={`${lang === 'ar' ? 'تعبئة' : 'Fill'} ${item.term}`}
                            className="w-9 h-9 flex items-center justify-center text-neutral-400 hover:text-[#111111] cursor-pointer"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-neutral-500 py-2">{t('searchNoResultsSub')}</p>
              )}
            </div>

            {!hasQuery && recentSearches.length > 0 && (
              <div className="pt-5 border-t border-neutral-200 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{t('searchRecentTitle')}</span>
                  </p>
                  <button
                    type="button"
                    onClick={clearRecent}
                    className="inline-flex items-center gap-1 min-h-[32px] text-[11px] font-medium text-neutral-500 hover:text-[#EC4858] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{t('searchClearRecent')}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setQuery(term)}
                      className="min-h-[36px] px-3 py-1.5 rounded-none bg-white border border-neutral-300 text-xs text-neutral-700 hover:border-[#111111] hover:text-[#111111] cursor-pointer transition-colors"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {categories.length > 0 && (
              <div className="pt-5 border-t border-neutral-200 space-y-3">
                <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400 flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{t('searchQuickCollections')}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
                      name_en: cat.name_en,
                      description_en: cat.description_en,
                    });
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/shop?category=${encodeURIComponent(cat.slug)}`);
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-none bg-white border border-neutral-300 text-xs font-medium text-[#111111] hover:bg-[#111111] hover:text-white hover:border-[#111111] cursor-pointer transition-colors"
                      >
                        {localizedCat.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Live Product Suggestions */}
          <div className="lg:col-span-7 p-4 sm:p-6 space-y-3.5 bg-white">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400">
                {t('searchProductsTitle')}
              </p>
              {hasQuery && productSuggestions.length > 0 && (
                <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  {productSuggestions.length} {t('searchMatchesCount')}
                </span>
              )}
            </div>

            {productSuggestions.length > 0 ? (
              <div className="divide-y divide-neutral-200/80">
                {productSuggestions.map((product, pIdx) => {
                  const localized = getLocalizedProductText(product, lang);
                  const matchedCat = categories.find((c) => c.slug === product.category_slug);
                  const localizedCat = product.category_name
                    ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', lang, {
                        name_en: matchedCat?.name_en,
                        description_en: matchedCat?.description_en,
                      }).name
                    : t('collectibleFallback');
                  const hasDiscount = product.sale_price !== null && product.sale_price < product.regular_price;
                  const finalPrice = hasDiscount ? product.sale_price! : product.regular_price;
                  const navIdx = keywordSuggestions.length + pIdx;
                  const isFocused = activeIndex === navIdx;

                  return (
                    <div
                      key={product.id}
                      onClick={() => openProduct(product)}
                      className={`group py-3 px-1.5 sm:px-2 transition-colors flex items-center gap-3 sm:gap-4 cursor-pointer ${
                        isFocused ? 'bg-[#F7F8FA]' : 'hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <MatchedProductThumb
                        src={product.main_image}
                        alt={localized.name}
                        className="w-14 h-14 sm:w-16 sm:h-16 p-1 sm:p-1.5 rounded-none border border-black/[0.06] overflow-hidden shrink-0"
                      />

                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-[11px] text-neutral-500 truncate">
                          {localizedCat} · <span className="font-mono">{product.sku}</span>
                        </p>
                        <h3 className="text-xs sm:text-sm font-medium text-[#111111] truncate">
                          <HighlightText text={localized.name} query={query} />
                        </h3>
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
                          <span className="text-xs sm:text-sm font-semibold text-[#111111]">
                            {finalPrice.toLocaleString()} {t('currency')}
                          </span>
                          {hasDiscount && (
                            <span className="text-xs text-neutral-400 line-through">
                              {product.regular_price.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={product.stock_quantity <= 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart(localized, 1);
                        }}
                        aria-label={t('searchQuickAdd')}
                        className="min-h-[42px] px-3 sm:px-3.5 rounded-none bg-[#111111] hover:bg-[#EC4858] text-white text-[11px] uppercase tracking-[0.14em] font-medium disabled:opacity-40 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden sm:inline">{t('searchQuickAdd')}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 px-4 text-center border border-neutral-200 bg-[#F7F8FA] space-y-2">
                <p className="font-display text-base font-medium text-[#111111]">{t('searchNoResultsTitle')}</p>
                <p className="text-xs text-neutral-500 max-w-sm mx-auto">{t('searchNoResultsSub')}</p>
              </div>
            )}
          </div>
        </div>

        {/* Footer Action Strip */}
        <div className="px-4 sm:px-5 py-3 bg-[#F7F8FA] border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0 pb-safe">
          <span className="hidden sm:inline-flex text-neutral-500 items-center gap-1.5">
            <CornerDownLeft className="w-3.5 h-3.5" />
            <span>{t('searchShortcutHint')}</span>
          </span>

          <button
            type="button"
            onClick={() => commitSearch(query)}
            className="min-h-[36px] text-[11px] uppercase tracking-[0.16em] font-medium text-[#111111] hover:text-[#EC4858] inline-flex items-center gap-1 cursor-pointer transition-colors ms-auto"
          >
            <span>{t('searchViewAllResults')}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
