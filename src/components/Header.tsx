import React, { useEffect, useState } from 'react';
import { ArrowRight, Globe, Heart, LayoutDashboard, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getLocalizedCategoryText } from '../i18n';
import { SearchOverlay } from './SearchOverlay';

export function Header() {
  const { settings, categories, route, navigate, cartCount, setCartDrawerOpen, wishlist, adminToken, lang, toggleLang, t } =
    useStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const storeName = settings?.general.storeName || '2b SAYS';
  const logoUrl = settings?.general.logoUrl || '/assets/aistudio/image_e5ac2ea5.png';
  const pathname = route.split('?')[0] || '/';
  const isHome = pathname === '/' || pathname === '';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  const navLinks = [
    { label: t('navHome'), to: '/' },
    { label: t('navShop'), to: '/shop' },
    { label: t('navNewArrivals'), to: '/shop?isNew=true' },
    { label: t('navTrackOrder'), to: '/track-order' },
    { label: t('navAbout'), to: '/page/about-us' },
  ];

  const drawerLinks = [
    { label: t('navHome'), to: '/' },
    { label: t('navShop'), to: '/shop' },
    { label: t('navNewArrivals'), to: '/shop?isNew=true' },
    { label: t('navBestSellers'), to: '/shop?isBestSeller=true' },
    { label: t('navTrackOrder'), to: '/track-order' },
    { label: t('navAbout'), to: '/page/about-us' },
  ];

  const spaLink = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <>
      <header
        className={`${isHome ? 'fixed inset-x-0 top-0' : 'sticky top-0'} z-40 pt-safe transition-studio ${
          scrolled || !isHome
            ? 'bg-white/95 backdrop-blur-md border-b border-neutral-200/90'
            : 'bg-[#F7F8FA]/85 backdrop-blur-xs border-b border-transparent'
        }`}
      >
        <div className="store-container h-14 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
          {/* Zone 1: Menu Trigger + Editorial Wordmark */}
          <div className="flex items-center gap-1.5 min-[375px]:gap-2.5 sm:gap-4 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={lang === 'ar' ? 'القائمة' : 'Open menu'}
              className="-ms-2 w-11 h-11 flex items-center justify-center text-[#111111] hover:text-[var(--brand-accent)] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-[21px] h-[21px]" strokeWidth={1.35} />
            </button>

            <a
              href="/"
              onClick={spaLink('/')}
              dir="ltr"
              className="flex items-center gap-2 min-[375px]:gap-2.5 sm:gap-3 whitespace-nowrap shrink-0 group py-1"
            >
              <img
                src={logoUrl}
                alt={`${storeName} logo`}
                width={36}
                height={44}
                className="w-7 h-9 min-[375px]:w-8 min-[375px]:h-10 sm:w-9 sm:h-11 rounded-none object-contain bg-[#F3F0EE] ring-1 ring-neutral-900/10 group-hover:ring-[var(--brand-accent)] transition-studio shrink-0"
              />
              <span className="font-editorial text-[15px] min-[375px]:text-[18px] sm:text-[22px] font-semibold tracking-[0.11em] sm:tracking-[0.14em] leading-none text-[#111111] group-hover:text-[var(--brand-accent)] transition-colors">
                {storeName}
              </span>
            </a>
          </div>

          {/* Zone 2: Editorial Navigation (Visible from 1024px+ so small laptops never lose top nav) */}
          <nav
            className={`hidden lg:flex items-center gap-5 xl:gap-8 min-w-0 ${
              lang === 'ar'
                ? 'text-[13px] font-medium'
                : 'text-[11px] font-medium uppercase tracking-[0.15em]'
            }`}
            aria-label={t('aria.mainNav')}
          >
            {navLinks.map((link) => {
              const active = route === link.to;
              const isNoFollow = link.to === '/track-order';
              return (
                <a
                  key={link.to}
                  href={link.to}
                  rel={isNoFollow ? 'nofollow' : undefined}
                  onClick={spaLink(link.to)}
                  className={`group relative whitespace-nowrap shrink-0 h-[72px] inline-flex items-center transition-colors ${
                    active ? 'text-[#111111]' : 'text-neutral-600 hover:text-[#111111]'
                  }`}
                >
                  <span>{link.label}</span>
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-[1.5px] transition-transform duration-300 origin-center ${
                      active
                        ? 'scale-x-100 bg-[var(--brand-accent)]'
                        : 'scale-x-0 group-hover:scale-x-100 bg-[#111111]'
                    }`}
                  />
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Search + Utilities + Shopping Bag */}
          <div className="flex items-center gap-1 min-[375px]:gap-2 sm:gap-4 xl:gap-5 shrink-0">
            {/* Tablet/Desktop Signature Underline Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label={t('searchBtn')}
              className="hidden md:inline-flex items-center justify-between gap-6 xl:gap-10 pb-1 pt-0.5 min-h-[36px] border-b border-[#111111] hover:border-[var(--brand-accent)] text-[#111111] hover:text-[var(--brand-accent)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span
                className={
                  lang === 'ar'
                    ? 'text-xs font-medium'
                    : 'text-[11px] uppercase tracking-[0.18em] font-medium'
                }
              >
                {t('searchBtn')}
              </span>
              <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            </button>

            {/* Mobile Search Icon (44x44 touch target) */}
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label={t('searchBtn')}
              className="md:hidden w-11 h-11 flex items-center justify-center text-[#111111] hover:text-[var(--brand-accent)] transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>

            {/* Language Switch */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t('langSwitchAria')}
              title={t('langSwitchAria')}
              className={`hidden sm:inline-flex items-center justify-center min-h-[44px] px-1.5 text-[#111111] hover:text-[var(--brand-accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'ar'
                  ? 'text-[11px] font-medium uppercase tracking-[0.16em]'
                  : 'text-xs font-semibold'
              }`}
            >
              {t('langSwitchBtn')}
            </button>

            {/* Wishlist */}
            <a
              href="/wishlist"
              rel="nofollow"
              onClick={spaLink('/wishlist')}
              aria-label={t('navWishlist')}
              title={t('navWishlist')}
              className={`hidden sm:inline-flex relative items-center justify-center min-w-[40px] min-h-[44px] gap-1 transition-colors shrink-0 ${
                route === '/wishlist' ? 'text-[var(--brand-accent)]' : 'text-[#111111] hover:text-[var(--brand-accent)]'
              }`}
            >
              <Heart className="w-[17px] h-[17px]" strokeWidth={1.45} />
              {wishlist.length > 0 && (
                <span className="text-[10px] font-mono tabular-nums font-medium">
                  ({wishlist.length})
                </span>
              )}
            </a>

            {/* Admin Portal (when authenticated) */}
            {adminToken && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                aria-label={t('navAdmin')}
                title={t('navAdmin')}
                className="hidden xl:inline-flex items-center gap-1.5 min-h-[44px] text-[11px] uppercase tracking-[0.14em] font-medium text-neutral-600 hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                <span>{t('navAdmin')}</span>
              </button>
            )}

            {/* Shopping Bag Trigger (44px mobile touch height) */}
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={t('cart')}
              className={`h-11 sm:h-10 px-3 min-[375px]:px-3.5 sm:px-4 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-studio active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'ar'
                  ? 'text-xs font-semibold'
                  : 'text-[11px] uppercase tracking-[0.14em] font-medium'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
              <span className="hidden sm:inline">{t('cart')}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-95">
                ({cartCount})
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Smart Live Search Overlay */}
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Full-Height Editorial Navigation Drawer (Desktop & Mobile) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[110] flex">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            aria-label={lang === 'ar' ? 'قائمة التنقل' : 'Editorial navigation menu'}
            className="relative w-[370px] max-w-[90vw] bg-white text-[#111111] border-e border-neutral-200 h-[100dvh] shadow-ui-elevated flex flex-col overflow-y-auto"
          >
            {/* Drawer Header */}
            <div className="px-5 sm:px-8 h-14 sm:h-[72px] border-b border-neutral-200 flex items-center justify-between shrink-0 pt-safe">
              <button
                type="button"
                onClick={() => {
                  navigate('/');
                  setDrawerOpen(false);
                }}
                dir="ltr"
                className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer py-1"
              >
                <img
                  src={logoUrl}
                  alt={storeName}
                  className="w-7 h-9 sm:w-8 sm:h-10 rounded-none bg-[#F3F0EE] object-contain ring-1 ring-neutral-900/10"
                />
                <span className="font-editorial text-lg font-semibold tracking-[0.14em] text-[#111111]">
                  {storeName}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t('aria.close')}
                className="w-11 h-11 -me-2 flex items-center justify-center text-neutral-500 hover:text-[#111111] cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" strokeWidth={1.35} />
              </button>
            </div>

            {/* Bottom-Border Search Trigger inside Drawer */}
            <div className="px-5 sm:px-8 pt-5 pb-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setSearchOpen(true);
                }}
                className="w-full min-h-[44px] pb-2 border-b border-[#111111] text-start flex items-center justify-between gap-3 text-neutral-500 hover:text-[#111111] transition-colors cursor-pointer"
              >
                <span
                  className={`truncate ${
                    lang === 'ar'
                      ? 'text-xs font-medium'
                      : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                  }`}
                >
                  {t('searchPlaceholder')}
                </span>
                <Search className="w-4 h-4 text-[#111111] shrink-0" strokeWidth={1.4} />
              </button>
            </div>

            {/* Collections Index */}
            {categories.length > 0 && (
              <div className="px-5 sm:px-8 py-4 border-b border-neutral-200/80">
                <p
                  className={`pb-2.5 text-neutral-400 ${
                    lang === 'ar'
                      ? 'text-[11px] font-semibold'
                      : 'text-[10px] font-mono uppercase tracking-[0.22em]'
                  }`}
                >
                  {t('navCategories')}
                </p>
                <div className="divide-y divide-neutral-100">
                  {categories.map((cat, idx) => {
                    const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
                      name_en: cat.name_en,
                      description_en: cat.description_en,
                    });
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          navigate(`/shop?category=${encodeURIComponent(cat.slug)}`);
                          setDrawerOpen(false);
                        }}
                        className="group w-full min-h-[46px] py-2.5 text-start flex items-center justify-between gap-3 text-[#111111] hover:text-[var(--brand-accent)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-baseline gap-3 min-w-0">
                          <span className="text-[10px] font-mono text-neutral-400 tabular-nums shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`truncate ${
                              lang === 'ar'
                                ? 'text-[15px] font-semibold'
                                : 'font-display text-base font-medium tracking-[0.02em]'
                            }`}
                          >
                            {localizedCat.name}
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          {typeof cat.product_count === 'number' && (
                            <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                              {cat.product_count}
                            </span>
                          )}
                          <ArrowRight className="w-3.5 h-3.5 text-neutral-300 group-hover:text-[var(--brand-accent)] rtl:rotate-180 transition-colors" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary Navigation Links */}
            <div className="px-5 sm:px-8 py-4 space-y-0.5">
              {drawerLinks.map((link) => {
                const active = route === link.to;
                return (
                  <button
                    key={link.to}
                    type="button"
                    onClick={() => {
                      navigate(link.to);
                      setDrawerOpen(false);
                    }}
                    className={`w-full min-h-[44px] py-2 text-start flex items-center justify-between transition-colors cursor-pointer ${
                      lang === 'ar'
                        ? 'text-sm font-medium'
                        : 'text-xs uppercase tracking-[0.16em] font-medium'
                    } ${active ? 'text-[var(--brand-accent)]' : 'text-neutral-600 hover:text-[#111111]'}`}
                  >
                    <span>{link.label}</span>
                    {active && <span className="w-4 h-[1.5px] bg-[var(--brand-accent)]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            {/* Bottom Utility Footer */}
            <div className="mt-auto px-5 sm:px-8 pt-4 pb-safe-lg border-t border-neutral-200 bg-[#F7F8FA] space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    navigate('/wishlist');
                    setDrawerOpen(false);
                  }}
                  className="min-h-[44px] px-3 rounded-none bg-white border border-neutral-300 text-xs font-medium text-[#111111] hover:border-[#111111] flex items-center justify-between cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Heart className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                    <span className="truncate">{t('navWishlist')}</span>
                  </span>
                  <span className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">{wishlist.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleLang();
                    setDrawerOpen(false);
                  }}
                  className="min-h-[44px] px-3 rounded-none bg-white border border-neutral-300 text-xs font-medium text-[#111111] hover:border-[#111111] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
                </button>
              </div>

              {adminToken && (
                <button
                  type="button"
                  onClick={() => {
                    navigate('/admin');
                    setDrawerOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 rounded-none bg-[#111111] text-white text-xs uppercase tracking-[0.14em] font-medium hover:bg-[var(--brand-accent)] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>{t('navAdmin')}</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
