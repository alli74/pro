import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getLocalizedProductText,
  translateServerError,
  translateStrict,
  type Lang,
  type TranslationKey,
} from '../i18n';
import { apiFetch, DB_STORAGE_KEY, STORE_SYNC_CHANNEL, STORE_SYNC_TS_KEY } from '../lib/localApi';
import type {
  AdminRole,
  CartItem,
  Category,
  CmsPage,
  HomepageSection,
  PermissionKey,
  PermissionOverrides,
  Product,
  StoreSettings,
} from '../types';
import { CustomOrderNoticeModal, type CustomOrderNoticeState } from '../components/CustomOrderNoticeModal';
import { CartSidebarNotification } from '../components/CartSidebarNotification';
import { applyRouteSeo } from '../utils/seo';
import { trackPageView } from '../utils/analytics';
import { safeHexColor } from '../utils/urlSafety';
import { clearCmsPageCache } from '../pages/SecondaryPages';

export interface AdminUserSession {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  custom_role_id?: string | null;
  permission_overrides?: PermissionOverrides;
  permissions?: PermissionKey[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface CartNotificationItem {
  id: string;
  productId: number;
  slug: string;
  name: string;
  image: string;
  quantity: number;
  unitPrice: number;
  variantLabel?: string;
}

export interface AddToCartOptions {
  openDrawer?: boolean;
  silentNotification?: boolean;
}

interface StoreContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;

  settings: StoreSettings | null;
  categories: Category[];
  homepageSections: HomepageSection[];
  products: Product[];
  cmsPages: Array<Pick<CmsPage, 'slug' | 'title' | 'subtitle'>>;
  loading: boolean;
  error: string | null;
  storeVersion: number;
  refreshStore: (forceFresh?: boolean) => Promise<void>;

  // SPA Router
  route: string;
  navigate: (to: string) => void;

  // Cart
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  cartNotification: CartNotificationItem | null;
  dismissCartNotification: () => void;
  addToCart: (
    product: Product,
    quantity?: number,
    variantLabel?: string,
    variantDelta?: number,
    options?: AddToCartOptions
  ) => void;
  updateCartQuantity: (productId: number, variantLabel: string | undefined, quantity: number) => void;
  removeFromCart: (productId: number, variantLabel?: string) => void;
  clearCart: () => void;

  // Wishlist
  wishlist: number[];
  toggleWishlist: (productId: number) => void;
  isWishlisted: (productId: number) => boolean;

  // Toasts
  showToast: (text: string, type?: ToastMessage['type']) => void;

  // Custom Order & 50% Deposit Pre-Contact Modal
  openWhatsappNotice: (options: CustomOrderNoticeState) => void;

  // Admin Auth (kept strictly in React memory)
  adminToken: string | null;
  adminUser: AdminUserSession | null;
  setAdminSession: (token: string, user: AdminUserSession) => void;
  refreshAdminSession: () => Promise<void>;
  logoutAdmin: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = '13playx_cart_v1';
const WISHLIST_STORAGE_KEY = '13playx_wishlist_v1';
const LANG_STORAGE_KEY = '13playx_lang_v2';

function readStoredLang(): Lang {
  try {
    const queryLang = new URLSearchParams(window.location.search).get('lang');
    if (queryLang === 'ar' || queryLang === 'en') return queryLang;
    const raw = localStorage.getItem(LANG_STORAGE_KEY);
    return raw === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

function readStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readStoredWishlist(): number[] {
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readStoredLang);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [homepageSections, setHomepageSections] = useState<HomepageSection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cmsPages, setCmsPages] = useState<Array<Pick<CmsPage, 'slug' | 'title' | 'subtitle'>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storeVersion, setStoreVersion] = useState(0);

  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [cart, setCart] = useState<CartItem[]>(readStoredCart);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cartNotification, setCartNotification] = useState<CartNotificationItem | null>(null);
  const [wishlist, setWishlist] = useState<number[]>(readStoredWishlist);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [whatsappNotice, setWhatsappNotice] = useState<CustomOrderNoticeState | null>(null);

  // Admin session strictly in React memory
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUserSession | null>(null);

  const setLang = useCallback((nextLang: Lang) => {
    setLangState(nextLang);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLang]);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string => {
      return translateStrict(lang, key, params);
    },
    [lang]
  );

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    applyRouteSeo({
      route,
      lang,
      loading,
      settings,
      categories,
      products,
      cmsPages,
    });
  }, [route, lang, loading, settings, categories, products, cmsPages]);

  useEffect(() => {
    if (loading) return;
    trackPageView(route, document.title);
  }, [route, loading]);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  const refreshSeqRef = React.useRef(0);
  const lastRefreshAtRef = React.useRef(0);

  const refreshStore = useCallback(async (_forceFresh = true) => {
    const seq = ++refreshSeqRef.current;
    try {
      setError(null);
      const bootstrapUrl = `/api/store/bootstrap?_ts=${Date.now()}`;
      const res = await apiFetch(bootstrapUrl, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });
      if (!res.ok) throw new Error('Failed to load storefront data.');
      const data = await res.json();
      if (seq !== refreshSeqRef.current) return;
      lastRefreshAtRef.current = Date.now();
      const freshProducts: Product[] = (Array.isArray(data.products) ? data.products : []).filter(
        (p: Product) => !p.status || p.status === 'published'
      );
      setSettings(data.settings);
      setCategories(data.categories || []);
      setHomepageSections(data.homepageSections || []);
      setProducts(freshProducts);
      setCmsPages(data.cmsPages || []);
      clearCmsPageCache();
      setStoreVersion((v) => v + 1);

      // Reconcile cart items with latest published products, pricing, and stock
      setCart((prev) => {
        if (prev.length === 0) return prev;
        let changed = false;
        const next: CartItem[] = [];
        for (const item of prev) {
          const fresh = freshProducts.find((p) => p.id === item.productId);
          if (!fresh || fresh.stock_quantity <= 0) {
            changed = true;
            continue;
          }
          let variantDelta = 0;
          if (item.variantLabel && fresh.variants?.length) {
            const target = item.variantLabel.trim().toLowerCase();
            let matched = fresh.variants.find((v) => v.option_value.trim().toLowerCase() === target);
            if (!matched) {
              const enLocalized = getLocalizedProductText(fresh, 'en');
              const enIdx = (enLocalized.variants || []).findIndex(
                (v) => v.option_value.trim().toLowerCase() === target
              );
              if (enIdx >= 0 && fresh.variants[enIdx]) {
                matched = fresh.variants[enIdx];
              }
            }
            if (matched) variantDelta = Number(matched.price_delta || 0);
          }
          const basePrice = fresh.sale_price !== null && fresh.sale_price < fresh.regular_price
            ? fresh.sale_price
            : fresh.regular_price;
          const nextUnitPrice = basePrice + variantDelta;
          const nextRegularPrice = fresh.regular_price + variantDelta;
          const nextQty = Math.min(item.quantity, fresh.stock_quantity);
          if (
            item.name !== fresh.name ||
            item.slug !== fresh.slug ||
            item.sku !== fresh.sku ||
            item.image !== fresh.main_image ||
            item.unitPrice !== nextUnitPrice ||
            item.regularPrice !== nextRegularPrice ||
            item.maxStock !== fresh.stock_quantity ||
            item.quantity !== nextQty
          ) {
            changed = true;
            next.push({
              ...item,
              name: fresh.name,
              slug: fresh.slug,
              sku: fresh.sku,
              image: fresh.main_image,
              unitPrice: nextUnitPrice,
              regularPrice: nextRegularPrice,
              maxStock: fresh.stock_quantity,
              quantity: nextQty,
            });
          } else {
            next.push(item);
          }
        }
        return changed ? next : prev;
      });

      const accent = safeHexColor(data.settings?.appearance?.accentColor);
      document.documentElement.style.setProperty('--brand-accent', accent);
      const isDefaultAccent = accent.toLowerCase() === '#ec4858';
      document.documentElement.style.setProperty(
        '--brand-gradient',
        isDefaultAccent
          ? 'linear-gradient(135deg, #2EC4D6 0%, #3F9AF5 32%, #EC4858 68%, #FF9F43 100%)'
          : `linear-gradient(135deg, ${accent} 0%, ${accent} 100%)`
      );
    } catch (err) {
      if (seq !== refreshSeqRef.current) return;
      const rawMsg = err instanceof Error ? err.message : 'Unable to connect to store server.';
      setError(translateServerError(rawMsg, lang));
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoading(false);
      }
    }
  }, [lang]);

  useEffect(() => {
    void refreshStore(true);
  }, [refreshStore]);

  // Live sync storefront whenever admin writes in this tab or another browser tab,
  // when the user switches back to the storefront tab, or periodically across devices.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastFocusRefresh = 0;
    const scheduleRefresh = (forceFresh = true, delayMs = 20) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshStore(forceFresh);
      }, delayMs);
    };

    const isOnAdminRoute = () =>
      typeof window !== 'undefined' &&
      (window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/'));

    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_STORAGE_KEY || e.key === STORE_SYNC_TS_KEY) {
        scheduleRefresh(true, 10);
      }
    };
    const onDbUpdated = () => {
      scheduleRefresh(true, 10);
    };
    const refreshOnReturn = () => {
      if (typeof window === 'undefined' || isOnAdminRoute()) return;
      const now = Date.now();
      if (now - lastFocusRefresh < 300) return;
      lastFocusRefresh = now;
      scheduleRefresh(true, 10);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshOnReturn();
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('bimmypo:db-updated', onDbUpdated);
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', onVisibilityChange);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(STORE_SYNC_CHANNEL);
        channel.onmessage = () => scheduleRefresh(true, 10);
      } catch {
        channel = null;
      }
    }

    // Background live sync for edits made from another device or incognito window
    const livePoll = setInterval(() => {
      if (document.visibilityState === 'visible' && !isOnAdminRoute()) {
        if (Date.now() - lastRefreshAtRef.current >= 9000) {
          void refreshStore(true);
        }
      }
    }, 10000);

    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(livePoll);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('bimmypo:db-updated', onDbUpdated);
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      channel?.close();
    };
  }, [refreshStore]);

  // Force-refresh storefront whenever navigating away from /admin back to storefront routes,
  // or gently refresh when navigating across storefront pages after >1.5s.
  const prevWasAdminRef = React.useRef<boolean>(
    typeof window !== 'undefined' &&
      (window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/'))
  );
  useEffect(() => {
    const cleanPath = route.split('?')[0] || '/';
    const isAdminRoute = cleanPath === '/admin' || cleanPath.startsWith('/admin/');
    if (prevWasAdminRef.current && !isAdminRoute) {
      void refreshStore(true);
    } else if (!isAdminRoute && lastRefreshAtRef.current > 0 && Date.now() - lastRefreshAtRef.current > 1500) {
      void refreshStore(true);
    }
    prevWasAdminRef.current = isAdminRoute;
  }, [route, refreshStore]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to === window.location.pathname + window.location.search) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', to);
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore storage quota errors
    }
  }, [wishlist]);

  const addToCart = useCallback(
    (
      product: Product,
      quantity = 1,
      variantLabel?: string,
      variantDelta = 0,
      options?: AddToCartOptions
    ) => {
      if (product.stock_quantity <= 0) {
        showToast(t('outOfStockError'), 'error');
        return;
      }
      const addedQty = Math.min(product.stock_quantity, Math.max(1, quantity));
      const baseUnitPrice = (product.sale_price ?? product.regular_price) + variantDelta;
      setCart((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === product.id && (i.variantLabel || '') === (variantLabel || '')
        );
        if (idx >= 0) {
          const updated = [...prev];
          const nextQty = Math.min(product.stock_quantity, updated[idx].quantity + addedQty);
          updated[idx] = { ...updated[idx], quantity: nextQty, unitPrice: baseUnitPrice, maxStock: product.stock_quantity };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            slug: product.slug,
            name: product.name,
            sku: product.sku,
            image: product.main_image,
            unitPrice: baseUnitPrice,
            regularPrice: product.regular_price + variantDelta,
            variantLabel,
            quantity: addedQty,
            maxStock: product.stock_quantity,
          },
        ];
      });
      if (options?.openDrawer) {
        setCartNotification(null);
        setCartDrawerOpen(true);
      } else if (!options?.silentNotification) {
        setCartNotification({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          slug: product.slug,
          name: product.name,
          image: product.main_image,
          quantity: addedQty,
          unitPrice: baseUnitPrice,
          variantLabel,
        });
      }
    },
    [showToast, t]
  );

  const dismissCartNotification = useCallback(() => {
    setCartNotification(null);
  }, []);

  const updateCartQuantity = useCallback((productId: number, variantLabel: string | undefined, quantity: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId && (item.variantLabel || '') === (variantLabel || '')) {
            if (quantity <= 0) return null;
            return { ...item, quantity: Math.min(item.maxStock, quantity) };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  }, []);

  const removeFromCart = useCallback((productId: number, variantLabel?: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && (item.variantLabel || '') === (variantLabel || '')))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    (productId: number) => {
      setWishlist((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast(t('removedFromWishlist'), 'info');
          return prev.filter((id) => id !== productId);
        }
        showToast(t('savedToWishlist'));
        return [...prev, productId];
      });
    },
    [showToast, t]
  );

  const isWishlisted = useCallback((productId: number) => wishlist.includes(productId), [wishlist]);

  const setAdminSession = useCallback((token: string, user: AdminUserSession) => {
    setAdminToken(token);
    setAdminUser(user);
  }, []);

  const logoutAdmin = useCallback(() => {
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    setAdminUser(null);
    if (tokenToRevoke) {
      void apiFetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
      }).catch(() => undefined);
    }
  }, [adminToken]);

  const refreshAdminSession = useCallback(async () => {
    if (!adminToken) return;
    try {
      const res = await apiFetch('/api/admin/auth/me', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAdminUser(null);
        showToast(
          lang === 'ar'
            ? 'تم تحديث صلاحياتك أو انتهت الجلسة. يرجى تسجيل الدخول مرة أخرى.'
            : 'Your permissions were updated or your session expired. Please sign in again.',
          'info'
        );
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data?.user) {
        setAdminUser(data.user as AdminUserSession);
      }
    } catch {
      // ignore transient network errors
    }
  }, [adminToken, lang, showToast]);

  const openWhatsappNotice = useCallback((options: CustomOrderNoticeState) => {
    setWhatsappNotice(options);
  }, []);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t,
        settings,
        categories,
        homepageSections,
        products,
        cmsPages,
        loading,
        error,
        storeVersion,
        refreshStore,
        route,
        navigate,
        cart,
        cartCount,
        cartSubtotal,
        cartDrawerOpen,
        setCartDrawerOpen,
        cartNotification,
        dismissCartNotification,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        wishlist,
        toggleWishlist,
        isWishlisted,
        showToast,
        openWhatsappNotice,
        adminToken,
        adminUser,
        setAdminSession,
        refreshAdminSession,
        logoutAdmin,
      }}
    >
      {children}
      <CustomOrderNoticeModal notice={whatsappNotice} lang={lang} onClose={() => setWhatsappNotice(null)} />
      <CartSidebarNotification />
      {/* Non-intrusive Toast Stack (top-end below header so bottom CTAs are never covered) */}
      <div className="fixed top-20 end-4 z-[90] flex flex-col gap-2 pointer-events-none max-w-sm w-[calc(100vw-2rem)] sm:w-full">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto px-4 py-3 rounded-xl border text-sm font-medium shadow-ui-elevated backdrop-blur-md transition-studio ${
              toast.type === 'error'
                ? 'bg-red-50/95 text-red-900 border-red-200'
                : 'bg-white/95 text-[#101828] border-slate-200/90'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  toast.type === 'error'
                    ? 'bg-red-500'
                    : toast.type === 'info'
                    ? 'bg-slate-400'
                    : 'bg-[#0891B2]'
                }`}
                aria-hidden="true"
              />
              <span>{toast.text}</span>
            </div>
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
