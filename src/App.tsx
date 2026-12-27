import React, { Suspense, lazy, useState } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Header } from './components/Header';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import type { Order } from './types';
import { safeDecodeUriSegment } from './utils/urlSafety';

const ShopPage = lazy(() => import('./pages/ShopPage').then((m) => ({ default: m.ShopPage })));
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrderConfirmationPage = lazy(() =>
  import('./pages/OrderConfirmationPage').then((m) => ({ default: m.OrderConfirmationPage }))
);
const CmsPageView = lazy(() => import('./pages/SecondaryPages').then((m) => ({ default: m.CmsPageView })));
const TrackOrderPage = lazy(() => import('./pages/SecondaryPages').then((m) => ({ default: m.TrackOrderPage })));
const WishlistPage = lazy(() => import('./pages/SecondaryPages').then((m) => ({ default: m.WishlistPage })));
const AdminAuthGate = lazy(() => import('./admin/AdminAuthGate').then((m) => ({ default: m.AdminAuthGate })));
const AdminLayout = lazy(() => import('./admin/AdminLayout').then((m) => ({ default: m.AdminLayout })));

function RouteFallback({ admin = false }: { admin?: boolean }) {
  if (admin) {
    return (
      <div className="min-h-screen bg-[#0D0F12] flex flex-col items-center justify-center gap-4 p-6">
        <img
          src="/assets/aistudio/image_e5ac2ea5.png"
          alt="2b SAYS"
          width={48}
          height={60}
          className="w-12 h-[60px] rounded-lg bg-[#F3F0EE] object-contain p-1 shadow-md"
        />
        <div className="w-6 h-6 border-2 border-neutral-700 border-t-[#A8F000] rounded-full animate-spin" />
      </div>
    );
  }
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16 space-y-8">
      <div className="flex flex-col items-center justify-center gap-3 py-6">
        <img
          src="/assets/aistudio/image_e5ac2ea5.png"
          alt="2b SAYS"
          width={44}
          height={55}
          className="w-11 h-14 object-contain bg-[#F3F0EE] ring-1 ring-neutral-900/10"
        />
        <span className="font-editorial text-sm tracking-[0.16em] text-neutral-500">2b SAYS</span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 animate-pulse">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="aspect-[4/5] bg-[#F4F5F7]" />
        ))}
      </div>
    </div>
  );
}

function NotFoundPage() {
  const { navigate, lang, t } = useStore();
  const spaLink = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-24 text-center space-y-5">
      <p className="text-[11px] font-mono tracking-[0.25em] text-neutral-400">404</p>
      <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] tracking-tight">
        {t('pageNotFound')}
      </h1>
      <p className="text-sm sm:text-base text-neutral-600 leading-relaxed max-w-md mx-auto">
        {lang === 'ar'
          ? 'الرابط الذي تحاول الوصول إليه غير موجود أو تم نقله. يمكنك العودة للرئيسية أو تصفح المنتجات المتاحة.'
          : 'The page you are looking for does not exist or may have moved. Browse the catalog or return home.'}
      </p>
      <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
        <a
          href="/"
          onClick={spaLink('/')}
          className="min-h-[46px] px-7 py-2.5 rounded-none bg-[#111111] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[var(--brand-accent)] transition-colors inline-flex items-center justify-center"
        >
          {t('backHome')}
        </a>
        <a
          href="/shop"
          onClick={spaLink('/shop')}
          className="min-h-[46px] px-7 py-2.5 rounded-none border border-[#111111] bg-white text-[#111111] text-xs uppercase tracking-[0.16em] font-medium hover:bg-[#111111] hover:text-white transition-colors inline-flex items-center justify-center"
        >
          {t('browseCatalogBtn')}
        </a>
      </div>
    </section>
  );
}

function AppRouter() {
  const { route, loading, error, refreshStore, settings, lang, t } = useStore();
  const [lastOrder, setLastOrder] = useState<{ order: Order; whatsappUrl?: string } | null>(null);

  const pathname = route.split('?')[0] || '/';

  // Admin Portal Route (/admin) — lazy-loaded so storefront visitors never download admin or PDF/barcode bundles
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <Suspense fallback={<RouteFallback admin />}>
        <AdminAuthGate>
          <AdminLayout />
        </AdminAuthGate>
      </Suspense>
    );
  }

  const renderStorefrontPage = () => {
    if (loading) {
      return (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-24 animate-pulse space-y-10">
          <div className="h-[440px] bg-[#F4F5F7]" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[4/5] bg-[#F4F5F7]" />
            ))}
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="font-display text-2xl font-semibold text-[#111111]">{t('unableToLoadStore')}</h1>
          <p className="text-sm text-neutral-500">{error}</p>
          <button
            type="button"
            onClick={() => void refreshStore(true)}
            className="px-6 py-3 rounded-none bg-[#111111] text-white text-xs uppercase tracking-[0.16em] font-medium hover:bg-[var(--brand-accent)] transition-colors cursor-pointer"
          >
            {t('retry')}
          </button>
        </div>
      );
    }

    if (pathname === '/' || pathname === '') {
      return <HomePage />;
    }
    if (pathname === '/shop') {
      return <ShopPage />;
    }
    if (pathname.startsWith('/product/')) {
      const slug = safeDecodeUriSegment(pathname.slice('/product/'.length));
      return <ProductDetailPage slug={slug} />;
    }
    if (pathname === '/checkout') {
      return (
        <CheckoutPage
          onOrderCreated={(order, whatsappUrl) => {
            setLastOrder({ order, whatsappUrl });
          }}
        />
      );
    }
    if (pathname.startsWith('/order-confirmation/')) {
      const orderNumber = safeDecodeUriSegment(pathname.slice('/order-confirmation/'.length));
      return (
        <OrderConfirmationPage
          order={lastOrder?.order?.order_number === orderNumber ? lastOrder.order : null}
          whatsappUrl={lastOrder?.whatsappUrl}
          orderNumber={orderNumber}
        />
      );
    }
    if (pathname === '/track-order') {
      return <TrackOrderPage />;
    }
    if (pathname === '/wishlist') {
      return <WishlistPage />;
    }
    if (pathname.startsWith('/page/')) {
      const slug = safeDecodeUriSegment(pathname.slice('/page/'.length));
      return <CmsPageView slug={slug} />;
    }

    return <NotFoundPage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Header />
      {settings?.appearance?.showDemoNotice && (
        <div
          role="note"
          className={`${pathname === '/' || pathname === '' ? 'mt-16 sm:mt-[72px]' : ''} bg-[#111111] text-white text-center px-4 py-2 text-[11px] font-medium tracking-wide border-b border-neutral-800`}
        >
          {lang === 'ar'
            ? 'تنبيه عرض تجريبي: هذه النسخة في وضع المعاينة من إعدادات المتجر.'
            : 'Demo Preview Notice: Storefront demo notice mode is currently enabled in Admin Settings.'}
        </div>
      )}
      <main className="flex-1">
        <Suspense fallback={<RouteFallback />}>{renderStorefrontPage()}</Suspense>
      </main>
      <Footer />
      <CartDrawer />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}
