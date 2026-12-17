import React from 'react';
import { Heart, Plus } from 'lucide-react';
import type { Product } from '../types';
import { useStore } from '../context/StoreContext';
import { getLocalizedCategoryText, getLocalizedProductText } from '../i18n';
import { ResilientImage } from './ResilientImage';
import { useProductImageBackground } from '../utils/imageBgSampler';

export function ProductCard({ product }: { product: Product }) {
  const { navigate, addToCart, toggleWishlist, isWishlisted, settings, lang, t } = useStore();
  const { match: bgMatch, handleSampled, stageStyle } = useProductImageBackground(product.main_image);
  const isFlagshipCustom = product.slug === 'custom-your-figurine';
  const localizedProduct = getLocalizedProductText(product, lang);
  const localizedCatName = product.category_name
    ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', lang).name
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
    <article className="group flex flex-col bg-white border border-black/[0.06] transition-colors hover:border-black/[0.14]">
      {/* Exact Per-Product Matched Background Stage — blends seamlessly with each product image's own original background */}
      <div className="relative aspect-square overflow-hidden" style={stageStyle}>
        <a
          href={productHref}
          onClick={handleProductNav}
          className="w-full h-full flex items-center justify-center p-4 sm:p-5 focus-visible:outline-[#111111]"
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
            className={`pointer-events-none absolute top-3 start-3 text-[10px] font-mono uppercase tracking-[0.16em] ${
              product.stock_quantity <= 0
                ? isDarkStage
                  ? 'text-red-300'
                  : 'text-red-600'
                : isFlagshipCustom
                  ? 'text-[var(--brand-accent)] font-semibold'
                  : product.stock_quantity <= product.low_stock_threshold
                    ? 'text-[var(--brand-accent)]'
                    : isDarkStage
                      ? 'text-white/80'
                      : 'text-neutral-500'
            }`}
          >
            {statusLabel}
          </span>
        )}

        {/* Minimal Wishlist Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          aria-label={t('navWishlist')}
          className={`absolute top-2.5 end-2.5 w-8 h-8 flex items-center justify-center transition-colors cursor-pointer ${
            wishlisted
              ? 'text-[var(--brand-accent)]'
              : isDarkStage
                ? 'text-white/80 hover:text-white'
                : 'text-neutral-500 hover:text-[#111111]'
          }`}
        >
          <Heart className={`w-[17px] h-[17px] ${wishlisted ? 'fill-current' : ''}`} strokeWidth={1.45} />
        </button>

        {/* Zara Signature Desktop Slide-Up Quick-Add Bar */}
        <div className="hidden sm:block absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 focus-within:translate-y-0 transition-transform duration-300 ease-out">
          <button
            type="button"
            disabled={product.stock_quantity <= 0}
            onClick={() => addToCart(localizedProduct, 1)}
            aria-label={product.stock_quantity > 0 ? t('add') : t('soldOut')}
            className={`w-full h-11 bg-white/95 backdrop-blur-xs border-t border-neutral-200/80 text-[#111111] hover:bg-[#111111] hover:text-white hover:border-[#111111] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              lang === 'ar'
                ? 'text-xs font-semibold'
                : 'text-[11px] uppercase tracking-[0.16em] font-semibold'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
            <span>{product.stock_quantity > 0 ? t('add') : t('soldOut')}</span>
          </button>
        </div>

        {/* Clean Mobile Quick-Add Corner Trigger */}
        <button
          type="button"
          disabled={product.stock_quantity <= 0}
          onClick={() => addToCart(localizedProduct, 1)}
          aria-label={product.stock_quantity > 0 ? t('add') : t('soldOut')}
          className="sm:hidden absolute bottom-2.5 end-2.5 w-8 h-8 bg-white/90 border border-neutral-300/80 text-[#111111] active:bg-[#111111] active:text-white disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </div>

      {/* Crisp Editorial Card Meta */}
      <div className="px-3.5 sm:px-4 pt-3 pb-4 flex flex-col gap-1 bg-white border-t border-black/[0.04]">
        <div className="flex items-baseline justify-between gap-2 min-w-0">
          <a href={productHref} onClick={handleProductNav} className="text-start flex-1 min-w-0">
            <h3
              className={`text-[#111111] group-hover:text-[var(--brand-accent)] transition-colors truncate ${
                lang === 'ar'
                  ? 'text-[13px] sm:text-sm font-semibold'
                  : 'text-xs sm:text-[13px] uppercase tracking-[0.04em] font-semibold'
              }`}
            >
              {localizedProduct.name}
            </h3>
          </a>

          {hasDiscount && (
            <span className="text-[10px] font-mono text-[var(--brand-accent)] tabular-nums shrink-0">
              -{discountPct}%
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-2 tabular-nums">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xs sm:text-[13px] font-semibold text-[#111111] whitespace-nowrap">
              {activePrice.toLocaleString()} {t('currency')}
            </span>
            {hasDiscount && (
              <span className="text-[11px] text-neutral-500 line-through whitespace-nowrap">
                {product.regular_price.toLocaleString()}
              </span>
            )}
          </div>
          <span className="hidden sm:inline text-[10px] text-neutral-500 truncate">
            {localizedCatName}
          </span>
        </div>
      </div>
    </article>
  );
}
