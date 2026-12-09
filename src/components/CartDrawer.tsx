import React, { useEffect } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from './ResilientImage';

export function CartDrawer() {
  const {
    cart,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    settings,
    navigate,
    lang,
    t,
  } = useStore();

  useEffect(() => {
    if (!cartDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCartDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cartDrawerOpen, setCartDrawerOpen]);

  if (!cartDrawerOpen) return null;

  const freeThreshold = settings?.shipping.freeShippingThreshold ?? 4000;
  const remainingForFree = Math.max(0, freeThreshold - cartSubtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-[2px]"
        onClick={() => setCartDrawerOpen(false)}
      />

      <aside
        aria-label={t('shoppingCartTitle')}
        className="relative w-full max-w-md bg-white border-s border-neutral-200 h-full shadow-ui-elevated flex flex-col"
      >
        {/* Header */}
        <div className="px-6 h-16 sm:h-[72px] border-b border-neutral-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#111111]" strokeWidth={1.5} />
            <h2
              className={`text-[#111111] ${
                lang === 'ar'
                  ? 'text-base font-bold'
                  : 'text-xs uppercase tracking-[0.2em] font-medium'
              }`}
            >
              {t('shoppingCartTitle')}{' '}
              <span className="font-mono text-neutral-400 tabular-nums">({cartCount})</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close"
            className="w-9 h-9 flex items-center justify-center text-neutral-500 hover:text-[#111111] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.35} />
          </button>
        </div>

        {/* Free Shipping Meter */}
        {cart.length > 0 && freeThreshold > 0 && (
          <div className="px-6 py-3.5 bg-[#F7F8FA] border-b border-neutral-200 text-xs">
            {remainingForFree === 0 ? (
              <p className="font-medium text-emerald-700">{t('freeShippingUnlocked')}</p>
            ) : (
              <p className="text-neutral-600 tabular-nums">
                {t('addMoreForFreePrefix')}{' '}
                <strong className="text-[#111111]">
                  {remainingForFree.toLocaleString()} {t('currency')}
                </strong>{' '}
                {t('addMoreForFreeSuffix')}
              </p>
            )}
            <div className="mt-2.5 h-[2px] w-full bg-neutral-200 overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, (cartSubtotal / freeThreshold) * 100)}%`,
                  background: remainingForFree === 0 ? '#111111' : 'var(--brand-gradient)',
                }}
              />
            </div>
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-neutral-200/80">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 bg-[#F4F5F7] border border-neutral-200 flex items-center justify-center text-neutral-500 mb-5">
                <ShoppingBag className="w-6 h-6" strokeWidth={1.4} />
              </div>
              <h3 className="font-display text-xl font-medium text-[#111111]">{t('cartEmptyTitle')}</h3>
              <p className="text-xs sm:text-sm text-neutral-500 mt-2 max-w-xs leading-relaxed">{t('cartEmptySub')}</p>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/shop');
                }}
                className="mt-6 min-h-[44px] px-7 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-[11px] uppercase tracking-[0.18em] font-medium transition-colors cursor-pointer"
              >
                {t('browseCatalogBtn')}
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div key={`${item.productId}-${item.variantLabel || 'default'}`} className="py-5 flex gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setCartDrawerOpen(false);
                    navigate(`/product/${item.slug}`);
                  }}
                  className="w-20 h-20 p-1.5 rounded-none bg-[#F4F5F7] border border-black/[0.05] overflow-hidden shrink-0 cursor-pointer"
                >
                  <ResilientImage src={item.image} alt={item.name} seamless className="w-full h-full object-contain" />
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCartDrawerOpen(false);
                          navigate(`/product/${item.slug}`);
                        }}
                        className="text-xs sm:text-sm font-medium text-[#111111] text-start line-clamp-1 hover:text-[var(--brand-accent)] transition-colors cursor-pointer"
                      >
                        {item.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.variantLabel)}
                        aria-label={`Remove ${item.name}`}
                        className="text-neutral-400 hover:text-[var(--brand-accent)] p-1 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                    {item.variantLabel && (
                      <p className="text-[11px] text-neutral-500 mt-0.5">{item.variantLabel}</p>
                    )}
                    <p className="text-[10px] font-mono text-neutral-400 mt-0.5">{item.sku}</p>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-neutral-300 bg-white">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.productId, item.variantLabel, item.quantity - 1)}
                        aria-label="Decrease"
                        className="w-8 h-8 flex items-center justify-center text-[#111111] hover:bg-neutral-100 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center text-xs font-mono text-[#111111] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.productId, item.variantLabel, item.quantity + 1)}
                        disabled={item.quantity >= item.maxStock}
                        aria-label="Increase"
                        className="w-8 h-8 flex items-center justify-center text-[#111111] hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="text-end tabular-nums">
                      <p className="text-xs sm:text-sm font-semibold text-[#111111]">
                        {(item.unitPrice * item.quantity).toLocaleString()} {t('currency')}
                      </p>
                      {item.quantity > 1 && (
                        <p className="text-[10px] text-neutral-400">
                          {item.unitPrice.toLocaleString()} {t('eachLabel')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (
          <div className="p-6 border-t border-neutral-200 bg-[#F7F8FA] space-y-4">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="text-neutral-600 uppercase tracking-[0.12em]">{t('subtotalLabel')}</span>
              <span className="font-editorial text-xl font-medium text-[#111111] tabular-nums">
                {cartSubtotal.toLocaleString()} {t('currency')}
              </span>
            </div>
            <p className="text-[11px] text-neutral-500">{t('shippingNoteAtCheckout')}</p>
            <button
              type="button"
              onClick={() => {
                setCartDrawerOpen(false);
                navigate('/checkout');
              }}
              className={`w-full min-h-[48px] py-3.5 px-6 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white transition-studio cursor-pointer ${
                lang === 'ar'
                  ? 'text-xs font-semibold'
                  : 'text-[11px] uppercase tracking-[0.18em] font-medium'
              }`}
            >
              {t('proceedCheckout')}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
