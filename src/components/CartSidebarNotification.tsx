import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { MatchedProductThumb } from './MatchedProductThumb';

const AUTO_DISMISS_MS = 4600;

export function CartSidebarNotification() {
  const {
    cartNotification,
    dismissCartNotification,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    navigate,
    t,
  } = useStore();

  const [paused, setPaused] = useState(false);
  const remainingRef = useRef<number>(AUTO_DISMISS_MS);
  const startedAtRef = useRef<number>(0);

  // Reset timer whenever a new item notification arrives
  useEffect(() => {
    if (!cartNotification) return;
    remainingRef.current = AUTO_DISMISS_MS;
    startedAtRef.current = Date.now();
    setPaused(false);
  }, [cartNotification?.id]);

  // Dismiss automatically if the full CartDrawer opens
  useEffect(() => {
    if (cartDrawerOpen && cartNotification) {
      dismissCartNotification();
    }
  }, [cartDrawerOpen, cartNotification, dismissCartNotification]);

  // Auto-dismiss countdown that pauses cleanly on hover/focus
  useEffect(() => {
    if (!cartNotification || paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      dismissCartNotification();
    }, Math.max(250, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [cartNotification, paused, dismissCartNotification]);

  if (!cartNotification || cartDrawerOpen) return null;

  return (
    <aside
      key={cartNotification.id}
      role="status"
      aria-live="polite"
      aria-label={t('addedToCartTitle')}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="cart-sidebar-notify-card cart-sidebar-notify-enter fixed top-16 sm:top-20 inset-x-3 sm:inset-x-auto sm:end-4 z-[130] sm:w-[376px] rounded-none bg-white text-[#111111] border border-neutral-300 shadow-ui-elevated overflow-hidden"
    >
      {/* Top Status Strip */}
      <div className="px-3.5 sm:px-4 py-2.5 bg-[#F7F8FA] border-b border-neutral-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0891B2]" />
          <span className="text-xs font-semibold text-[#111111] truncate">
            {t('addedToCartTitle')}
          </span>
          <span aria-hidden="true" className="text-neutral-300">·</span>
          <span className="text-[11px] font-mono text-neutral-500 tabular-nums shrink-0">
            {cartCount} {cartCount === 1 ? t('editionsSingular') : t('editionsPlural')}
          </span>
        </div>

        <button
          type="button"
          onClick={dismissCartNotification}
          aria-label={t('aria.close')}
          className="w-9 h-9 -me-1.5 flex items-center justify-center text-neutral-400 hover:text-[#111111] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Product Preview Row */}
      <div className="p-3.5 sm:p-4 flex items-center gap-3">
        <MatchedProductThumb
          asButton
          src={cartNotification.image}
          alt={cartNotification.name}
          onClick={() => {
            dismissCartNotification();
            navigate(`/product/${cartNotification.slug}`);
          }}
          className="w-14 h-14 sm:w-16 sm:h-16 p-1 rounded-none border border-black/[0.06] overflow-hidden shrink-0 cursor-pointer"
        />

        <div className="flex-1 min-w-0 space-y-1">
          <button
            type="button"
            onClick={() => {
              dismissCartNotification();
              navigate(`/product/${cartNotification.slug}`);
            }}
            className="text-start w-full cursor-pointer"
          >
            <h3 className="text-xs sm:text-sm font-medium text-[#111111] line-clamp-1 hover:text-[#EC4858] transition-colors">
              {cartNotification.name}
            </h3>
          </button>

          <p className="text-xs text-neutral-500 tabular-nums truncate">
            <span>{cartNotification.quantity} × {cartNotification.unitPrice.toLocaleString()} {t('currency')}</span>
            {cartNotification.variantLabel && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{cartNotification.variantLabel}</span>
              </>
            )}
          </p>

          <p className="text-xs text-neutral-600 tabular-nums">
            <span className="text-neutral-500">{t('subtotalLabel')}: </span>
            <span className="font-semibold text-[#111111]">
              {cartSubtotal.toLocaleString()} {t('currency')}
            </span>
          </p>
        </div>
      </div>

      {/* Action Footer */}
      <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            dismissCartNotification();
            setCartDrawerOpen(true);
          }}
          className="min-h-[44px] px-2.5 sm:px-3 rounded-none border border-[#111111] bg-white hover:bg-neutral-50 text-xs font-medium text-[#111111] inline-flex items-center justify-center gap-1.5 min-w-0 transition-colors cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span className="truncate">{t('viewCartBtn')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            dismissCartNotification();
            navigate('/checkout');
          }}
          className="min-h-[44px] px-2.5 sm:px-3 rounded-none bg-[#111111] hover:bg-[#EC4858] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 min-w-0 transition-colors cursor-pointer"
        >
          <span className="truncate">{t('proceedCheckout')}</span>
          <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
        </button>
      </div>

      {/* GPU-Composited Auto-Dismiss Progress Line */}
      <div className="h-[2px] w-full bg-neutral-100 overflow-hidden">
        <div
          className="cart-sidebar-progress-bar h-full w-full"
          style={{ background: 'var(--brand-gradient)' }}
        />
      </div>
    </aside>
  );
}
