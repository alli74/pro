import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getLocalizedCategoryText, getLocalizedStoreSettingText } from '../i18n';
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
    ? getLocalizedStoreSettingText('description', general!.description, lang)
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
      <div className="store-container py-12 sm:py-16 lg:py-20 pb-safe-lg">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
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
                  src={safeImageSrc(general?.logoUrl) || '/assets/aistudio/image_e5ac2ea5.png'}
                  alt={`${general?.storeName || '2b SAYS'} logo`}
                  width={40}
                  height={50}
                  className="w-9 h-11 sm:w-10 sm:h-12 rounded-none object-contain bg-[#F3F0EE] ring-1 ring-neutral-900/10 shrink-0"
                />
                <span className="font-editorial text-xl sm:text-2xl font-medium text-[#111111] tracking-[0.14em]">
                  {general?.storeName || '2b SAYS'}
                </span>
              </a>
              {general?.tagline?.trim() && (
                <p className="text-[11px] font-medium text-neutral-500 tracking-wide">
                  {getLocalizedStoreSettingText('tagline', general.tagline, lang)}
                </p>
              )}
            </div>
            <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed max-w-sm">{footerDesc}</p>
            <div className="flex flex-col items-start gap-2.5">
              <button
                type="button"
                onClick={() => openWhatsappNotice({ url: `https://wa.me/${whatsappClean}` })}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 sm:px-5 py-2.5 rounded-none text-[11px] uppercase tracking-[0.12em] font-medium text-[#111111] bg-white hover:bg-[#111111] hover:text-white border border-[#111111] transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                <span className="tabular-nums truncate">
                  {t('footerWhatsappBtn')} ({general?.phone || '01554941515'})
                </span>
              </button>
              {general?.email?.trim() && (
                <a
                  href={`mailto:${general.email.trim()}`}
                  dir="ltr"
                  className="inline-flex items-center min-h-[36px] text-xs font-mono text-neutral-500 hover:text-[#111111] transition-colors break-all"
                >
                  {general.email.trim()}
                </a>
              )}
            </div>
          </div>

          {/* Intelligent Multi-Column Link Grid (2 cols on mobile, 3 cols on tablet/desktop) */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-x-6 sm:gap-x-8 gap-y-8">
            {/* Collections */}
            <nav aria-label={t('footerCollections')}>
              <h2
                className={`text-neutral-400 mb-3.5 sm:mb-5 ${
                  lang === 'ar'
                    ? 'text-xs font-semibold'
                    : 'text-[10px] font-mono uppercase tracking-[0.22em]'
                }`}
              >
                {t('footerCollections')}
              </h2>
              <ul className="space-y-1.5 sm:space-y-2.5 text-xs sm:text-[13px]">
                <li>
                  <a
                    href="/shop"
                    onClick={spaLink('/shop')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('shopAll')}
                  </a>
                </li>
                {categories.slice(0, 5).map((cat) => {
                  const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
                    name_en: cat.name_en,
                    description_en: cat.description_en,
                  });
                  const catUrl = `/shop?category=${encodeURIComponent(cat.slug)}`;
                  return (
                    <li key={cat.id}>
                      <a
                        href={catUrl}
                        onClick={spaLink(catUrl)}
                        className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                      >
                        {localizedCat.name}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {/* Customer Care */}
            <nav aria-label={t('footerCare')}>
              <h2
                className={`text-neutral-400 mb-3.5 sm:mb-5 ${
                  lang === 'ar'
                    ? 'text-xs font-semibold'
                    : 'text-[10px] font-mono uppercase tracking-[0.22em]'
                }`}
              >
                {t('footerCare')}
              </h2>
              <ul className="space-y-1.5 sm:space-y-2.5 text-xs sm:text-[13px]">
                <li>
                  <a
                    href="/track-order"
                    rel="nofollow"
                    onClick={spaLink('/track-order')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('footerTrack')}
                  </a>
                </li>
                <li>
                  <a
                    href="/page/shipping-policy"
                    onClick={spaLink('/page/shipping-policy')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('footerShipping')}
                  </a>
                </li>
                <li>
                  <a
                    href="/page/return-policy"
                    onClick={spaLink('/page/return-policy')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('footerReturns')}
                  </a>
                </li>
                <li>
                  <a
                    href="/page/contact-us"
                    onClick={spaLink('/page/contact-us')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('footerContact')}
                  </a>
                </li>
              </ul>
            </nav>

            {/* Brand & Legal */}
            <nav aria-label={t('footerAboutTitle')} className="col-span-2 sm:col-span-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100">
              <h2
                className={`text-neutral-400 mb-3.5 sm:mb-5 ${
                  lang === 'ar'
                    ? 'text-xs font-semibold'
                    : 'text-[10px] font-mono uppercase tracking-[0.22em]'
                }`}
              >
                {t('footerAboutTitle')}
              </h2>
              <ul className="flex flex-wrap sm:flex-col gap-x-5 gap-y-1.5 sm:gap-y-2.5 text-xs sm:text-[13px]">
                <li>
                  <a
                    href="/page/about-us"
                    onClick={spaLink('/page/about-us')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('footerAbout')}
                  </a>
                </li>
                <li>
                  <a
                    href="/page/privacy-policy"
                    onClick={spaLink('/page/privacy-policy')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('footerPrivacy')}
                  </a>
                </li>
                <li>
                  <a
                    href="/page/terms-conditions"
                    onClick={spaLink('/page/terms-conditions')}
                    className="text-neutral-600 hover:text-[#111111] transition-colors inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5"
                  >
                    {t('footerTerms')}
                  </a>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        <div className="mt-10 sm:mt-14 pt-6 border-t border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-neutral-500">
          <p className="font-mono tracking-wide text-center sm:text-start">
            © {new Date().getFullYear()} {general?.storeName || '2b SAYS'}. {t('allRights')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-6 text-[11px] uppercase tracking-[0.16em] font-medium">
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
                      className="min-h-[36px] sm:min-h-0 inline-flex items-center hover:text-[#111111] transition-colors"
                    >
                      Instagram
                    </a>
                  )}
                  {facebookHref && (
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] sm:min-h-0 inline-flex items-center hover:text-[#111111] transition-colors"
                    >
                      Facebook
                    </a>
                  )}
                  {tiktokHref && (
                    <a
                      href={tiktokHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] sm:min-h-0 inline-flex items-center hover:text-[#111111] transition-colors"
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
