import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getLocalizedCategoryText } from '../i18n';
import { DEFAULT_STORE_SETTINGS } from '../lib/localStoreSeed';
import { safeExternalHref, safeImageSrc } from '../utils/urlSafety';

export function Footer() {
  const { settings, categories, navigate, lang, t, openWhatsappNotice } = useStore();
  const general = settings?.general;
  const whatsappClean = (general?.whatsapp || settings?.payment.whatsappNumber || '201554941515').replace(/\D/g, '');

  const isCustomDescription =
    Boolean(general?.description?.trim()) &&
    general?.description.trim() !== DEFAULT_STORE_SETTINGS.general.description.trim();

  const footerDesc = isCustomDescription
    ? general!.description
    : lang === 'en'
    ? t('footerDescDefault')
    : general?.description || t('footerDescDefault');

  const spaLink = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <footer className="bg-white text-neutral-600 border-t border-neutral-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <div className="space-y-1.5">
              <a
                href="/"
                onClick={spaLink('/')}
                dir="ltr"
                className="inline-flex items-center gap-3 py-0.5 group"
              >
                <img
                  src={safeImageSrc(general?.logoUrl) || '/assets/aistudio/photo_2026-12-07_15-35-39_a1e933b1.jpg'}
                  alt={`${general?.storeName || 'bimmypo'} logo`}
                  width={32}
                  height={32}
                  className="w-8 h-8 rounded-none object-cover bg-black ring-1 ring-neutral-900/15"
                />
                <span className="font-editorial text-2xl font-medium text-[#111111] tracking-[0.22em] uppercase">
                  {general?.storeName || 'bimmypo'}
                </span>
              </a>
              {general?.tagline?.trim() && (
                <p className="text-[11px] font-medium text-neutral-500 tracking-wide">
                  {general.tagline}
                </p>
              )}
            </div>
            <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed max-w-xs">{footerDesc}</p>
            <div className="flex flex-col items-start gap-2.5">
              <button
                type="button"
                onClick={() => openWhatsappNotice({ url: `https://wa.me/${whatsappClean}` })}
                className="inline-flex items-center gap-2.5 min-h-[42px] px-5 py-2.5 rounded-none text-[11px] uppercase tracking-[0.14em] font-medium text-[#111111] bg-white hover:bg-[#111111] hover:text-white border border-[#111111] transition-colors cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
                <span className="tabular-nums">
                  {t('footerWhatsappBtn')} ({general?.phone || '01554941515'})
                </span>
              </button>
              {general?.email?.trim() && (
                <a
                  href={`mailto:${general.email.trim()}`}
                  dir="ltr"
                  className="text-xs font-mono text-neutral-500 hover:text-[#111111] transition-colors"
                >
                  {general.email.trim()}
                </a>
              )}
            </div>
          </div>

          {/* Collections */}
          <nav aria-label={t('footerCollections')} className="lg:col-span-3">
            <h2
              className={`text-neutral-400 mb-5 ${
                lang === 'ar'
                  ? 'text-xs font-semibold'
                  : 'text-[10px] font-mono uppercase tracking-[0.22em]'
              }`}
            >
              {t('footerCollections')}
            </h2>
            <ul className="space-y-3 text-xs sm:text-[13px]">
              <li>
                <a
                  href="/shop"
                  onClick={spaLink('/shop')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('shopAll')}
                </a>
              </li>
              {categories.slice(0, 5).map((cat) => {
                const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang);
                const catUrl = `/shop?category=${encodeURIComponent(cat.slug)}`;
                return (
                  <li key={cat.id}>
                    <a
                      href={catUrl}
                      onClick={spaLink(catUrl)}
                      className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                    >
                      {localizedCat.name}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Customer Care */}
          <nav aria-label={t('footerCare')} className="lg:col-span-3">
            <h2
              className={`text-neutral-400 mb-5 ${
                lang === 'ar'
                  ? 'text-xs font-semibold'
                  : 'text-[10px] font-mono uppercase tracking-[0.22em]'
              }`}
            >
              {t('footerCare')}
            </h2>
            <ul className="space-y-3 text-xs sm:text-[13px]">
              <li>
                <a
                  href="/track-order"
                  rel="nofollow"
                  onClick={spaLink('/track-order')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('footerTrack')}
                </a>
              </li>
              <li>
                <a
                  href="/page/shipping-policy"
                  onClick={spaLink('/page/shipping-policy')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('footerShipping')}
                </a>
              </li>
              <li>
                <a
                  href="/page/return-policy"
                  onClick={spaLink('/page/return-policy')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('footerReturns')}
                </a>
              </li>
              <li>
                <a
                  href="/page/contact-us"
                  onClick={spaLink('/page/contact-us')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('footerContact')}
                </a>
              </li>
            </ul>
          </nav>

          {/* Brand & Legal */}
          <nav aria-label={t('footerAboutTitle')} className="lg:col-span-2">
            <h2
              className={`text-neutral-400 mb-5 ${
                lang === 'ar'
                  ? 'text-xs font-semibold'
                  : 'text-[10px] font-mono uppercase tracking-[0.22em]'
              }`}
            >
              {t('footerAboutTitle')}
            </h2>
            <ul className="space-y-3 text-xs sm:text-[13px]">
              <li>
                <a
                  href="/page/about-us"
                  onClick={spaLink('/page/about-us')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('footerAbout')}
                </a>
              </li>
              <li>
                <a
                  href="/page/privacy-policy"
                  onClick={spaLink('/page/privacy-policy')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('footerPrivacy')}
                </a>
              </li>
              <li>
                <a
                  href="/page/terms-conditions"
                  onClick={spaLink('/page/terms-conditions')}
                  className="text-neutral-600 hover:text-[#111111] transition-colors inline-block"
                >
                  {t('footerTerms')}
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-14 pt-6 border-t border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-neutral-500">
          <p className="font-mono tracking-wide">
            © {new Date().getFullYear()} {(general?.storeName || 'bimmypo').toUpperCase()}. {t('allRights')}
          </p>
          <div className="flex items-center gap-6 text-[11px] uppercase tracking-[0.16em] font-medium">
            {(() => {
              const instagramHref = safeExternalHref(general?.instagram);
              const facebookHref = safeExternalHref(general?.facebook);
              const tiktokHref = safeExternalHref(general?.tiktok);
              return (
                <>
                  {instagramHref && (
                    <a
                      href={instagramHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#111111] transition-colors"
                    >
                      Instagram
                    </a>
                  )}
                  {facebookHref && (
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#111111] transition-colors"
                    >
                      Facebook
                    </a>
                  )}
                  {tiktokHref && (
                    <a
                      href={tiktokHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#111111] transition-colors"
                    >
                      TikTok
                    </a>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      </div>
    </footer>
  );
}
