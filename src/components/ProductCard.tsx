import React from 'react';
import { Heart, Plus } from 'lucide-react';
import type { Product } from '../types';
import { useStore } from '../context/StoreContext';
import { getLocalizedCategoryText, getLocalizedProductText } from '../i18n';
import { ResilientImage } from './ResilientImage';
import { useProductImageBackground } from '../utils/imageBgSampler';

export function ProductCard({ product }: { product: Product }) {
  const { categories, navigate, addToCart, toggleWishlist, isWishlisted, settings, lang, t } = useStore();
  const { match: bgMatch, handleSampled, stageStyle } = useProductImageBackground(product.main_image);
  const isFlagshipCustom = product.slug === 'custom-your-figurine';
  const localizedProduct = getLocalizedProductText(product, lang);
  const matchedCat = categories.find((c) => c.slug === product.category_slug);
  const localizedCatName = product.category_name
    ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', lang, {
        name_en: matchedCat?.name_en,
        description_en: matchedCat?.description_en,
      }).name
    : isFlagshipCustom
      ? lang === 'ar'
        ? 'تصميم خاص بك'
        : 'Bespoke Studio'
      : t('collectibleFallback');

  const wishlisted = isWishlisted(product.id);
  const hasDiscount = product.sale_price !== null && product.sale_price < product.regular_price;
  const activePrice = hasDiscount ? product.sale_price! : product.regular_price;
  const discountPct = hasDiscount
    ? Math.round(((product.regular_price - product.sale_price!) / product.regular_price) * 100)
    : 0;
  const hasSizeVariants =
    Array.isArray(product.variants) &&
    product.variants.length > 1 &&
    product.variants.some((v) => /مقاس|حجم|size/i.test(String(v.name || '')));
  const variantPrices = hasSizeVariants
    ? (product.variants || []).map((v) => Math.max(0, activePrice + Number(v.price_delta || 0)))
    : [];
  const minVariantPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : activePrice;
  const maxVariantPrice = variantPrices.length > 0 ? Math.max(...variantPrices) : activePrice;
  const hasPriceRange = hasSizeVariants && maxVariantPrice > minVariantPrice;

  let statusLabel = '';
  if (product.stock_quantity <= 0) statusLabel = t('statusOutOfStock');
  else if (isFlagshipCustom) statusLabel = lang === 'ar' ? 'المنتج الرئيسي' : 'FLAGSHIP CUSTOM';
  else if (product.stock_quantity <= product.low_stock_threshold) statusLabel = t('statusLimited');
  else if (product.is_best_seller) statusLabel = t('statusBestSeller');
  else if (product.is_new_arrival) statusLabel = t('statusNewArrival');
  else if (product.is_demo && settings?.appearance.showDemoNotice !== false) statusLabel = t('statusDemo');

  const productHref = `/product/${encodeURIComponent(product.slug)}`;
  const handleProductNav = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(productHref);
  };

  const isDarkStage = Boolean(bgMatch?.isDark);

  return (
    <article className="group h-full flex flex-col bg-white border border-black/[0.06] transition-colors hover:border-black/[0.14]">
      {/* Exact Per-Product Matched Background Stage — blends seamlessly with each product image's own original background */}
      <div className="relative aspect-square overflow-hidden shrink-0" style={stageStyle}>
        <a
          href={productHref}
          onClick={handleProductNav}
          className="w-full h-full flex items-center justify-center p-3 min-[375px]:p-4 sm:p-5 focus-visible:outline-[#111111]"
          aria-label={localizedProduct.name}
        >
          <ResilientImage
            src={product.main_image}
            alt={`${localizedProduct.name}, ${localizedCatName}`}
            seamless
            onBackgroundSampled={handleSampled}
            className="w-full h-full object-contain transition-transform duration-300 ease-out group-hover:-translate-y-1"
          />
        </a>

        {/* Minimal Editorial Status Text (Unboxed Zero-Pill) */}
        {statusLabel && (
          <span
            className={`pointer-events-none absolute top-2.5 start-2.5 sm:top-3 sm:start-3 max-w-[calc(100%-3.5rem)] truncate text-[9.5px] sm:text-[10px] font-mono uppercase tracking-[0.14em] ${
              product.stock_quantity <= 0
                ? isDarkStage
                  ? 'text-red-300'
                  : 'text-red-600'
                : isFlagshipCustom
                  ? 'text-[var(--brand-accent)] font-semibold'
                  : product.stock_quantity <= product.low_stock_threshold
                    ? 'text-[var(--brand-accent)]'
                    : isDarkStage
                      ? 'text-white/85'
                      : 'text-neutral-500'
            }`}
          >
            {statusLabel}
          </span>
        )}

        {/* Accessible Wishlist Button (44px touch target on mobile, subtle unobtrusive visual) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          aria-label={t('navWishlist')}
          className={`absolute top-1 end-1 sm:top-1.5 sm:end-1.5 w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center transition-colors cursor-pointer ${
            wishlisted
              ? 'text-[var(--brand-accent)]'
              : isDarkStage
                ? 'text-white/85 hover:text-white'
                : 'text-neutral-500 hover:text-[#111111]'
          }`}
        >
          <Heart className={`w-[17px] h-[17px] ${wishlisted ? 'fill-current' : ''}`} strokeWidth={1.5} />
        </button>

        {/* Desktop Hover Slide-Up Quick-Add Bar */}
        <div className="hidden md:block absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 focus-within:translate-y-0 transition-transform duration-200 ease-out">
          <button
            type="button"
            disabled={product.stock_quantity <= 0}
            onClick={() => (hasSizeVariants ? navigate(productHref) : addToCart(localizedProduct, 1))}
            aria-label={
              product.stock_quantity > 0
                ? hasSizeVariants
                  ? lang === 'ar'
                    ? 'اختر المقاس'
                    : 'Choose Size'
                  : t('add')
                : t('soldOut')
            }
            className={`w-full h-11 bg-white/95 backdrop-blur-xs border-t border-neutral-200/80 text-[#111111] hover:bg-[#111111] hover:text-white hover:border-[#111111] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              lang === 'ar'
                ? 'text-xs font-semibold'
                : 'text-[11px] uppercase tracking-[0.16em] font-semibold'
            }`}
          >
            {!hasSizeVariants && <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />}
            <span>
              {product.stock_quantity > 0
                ? hasSizeVariants
                  ? lang === 'ar'
                    ? 'اختر المقاس'
                    : 'Choose Size'
                  : t('add')
                : t('soldOut')}
            </span>
          </button>
        </div>
      </div>

      {/* Crisp Editorial Card Meta + Uniform Card Height Alignment */}
      <div className="flex-1 px-3 sm:px-4 pt-3 pb-3.5 sm:pb-4 flex flex-col gap-1.5 bg-white border-t border-black/[0.04]">
        <div className="flex items-start justify-between gap-1.5 min-w-0">
          <a href={productHref} onClick={handleProductNav} className="text-start flex-1 min-w-0">
            <h3
              className={`text-[#111111] group-hover:text-[var(--brand-accent)] transition-colors line-clamp-2 min-h-[2.45em] leading-[1.28] ${
                lang === 'ar'
                  ? 'text-[12.5px] min-[375px]:text-[13.5px] sm:text-sm font-semibold'
                  : 'text-[11.5px] min-[375px]:text-xs sm:text-[13px] uppercase tracking-[0.04em] font-semibold'
              }`}
            >
              {localizedProduct.name}
            </h3>
          </a>

          {hasDiscount && (
            <span className="text-[10px] font-mono font-semibold text-[var(--brand-accent)] tabular-nums shrink-0 pt-0.5">
              -{discountPct}%
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 tabular-nums mt-auto pt-0.5">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
            <span className="text-[12.5px] sm:text-[13.5px] font-semibold text-[#111111] whitespace-nowrap">
              {hasPriceRange
                ? `${minVariantPrice.toLocaleString()} – ${maxVariantPrice.toLocaleString()} ${t('currency')}`
                : `${activePrice.toLocaleString()} ${t('currency')}`}
            </span>
            {hasDiscount && !hasPriceRange && (
              <span className="text-[11px] text-neutral-500 line-through whitespace-nowrap">
                {product.regular_price.toLocaleString()}
              </span>
            )}
          </div>
          <span className="hidden sm:inline text-[10px] text-neutral-500 truncate max-w-[46%]">
            {hasSizeVariants
              ? lang === 'ar'
                ? `${product.variants.length} مقاسات`
                : `${product.variants.length} Sizes`
              : localizedCatName}
          </span>
        </div>

        {/* Touch-Friendly Mobile & Tablet Add-to-Cart Action (Unobstructed Image + 44px Touch Target) */}
        <button
          type="button"
          disabled={product.stock_quantity <= 0}
          onClick={() => (hasSizeVariants ? navigate(productHref) : addToCart(localizedProduct, 1))}
          aria-label={
            product.stock_quantity > 0
              ? hasSizeVariants
                ? lang === 'ar'
                  ? 'اختر المقاس'
                  : 'Choose Size'
                : t('add')
              : t('soldOut')
          }
          className={`md:hidden mt-2 w-full min-h-[42px] px-2.5 rounded-none border border-[#111111] bg-white text-[#111111] active:bg-[#111111] active:text-white disabled:opacity-40 disabled:border-neutral-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            lang === 'ar'
              ? 'text-[11.5px] font-semibold'
              : 'text-[10.5px] uppercase tracking-[0.12em] font-semibold'
          }`}
        >
          {!hasSizeVariants && <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.7} />}
          <span className="truncate">
            {product.stock_quantity > 0
              ? hasSizeVariants
                ? lang === 'ar'
                  ? 'اختر المقاس'
                  : 'Choose Size'
                : t('add')
              : t('soldOut')}
          </span>
        </button>
      </div>
    </article>
  );
}
