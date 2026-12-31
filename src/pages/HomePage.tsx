import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, MessageCircle, Tag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { ProductCard } from '../components/ProductCard';
import { ResilientImage } from '../components/ResilientImage';
import HeroFigurine3D from '../components/HeroFigurine3D';
import {
  getLocalizedCategoryText,
  getLocalizedProductText,
  getLocalizedSectionText,
  getLocalizedStoreSettingText,
  translateServerError,
} from '../i18n';
import { DEFAULT_STORE_SETTINGS, FIGURINE_IMAGES } from '../lib/localStoreSeed';
import { useProductImageBackground } from '../utils/imageBgSampler';
import { isVoiceEnabledProduct } from '../utils/productVoice';
import { safeExternalHref } from '../utils/urlSafety';
import type { HomepageSection } from '../types';

function CategoryImageStage({
  src,
  alt,
  indexLabel,
  containerClassName,
  imageClassName,
}: {
  src?: string | null;
  alt: string;
  indexLabel?: string;
  containerClassName: string;
  imageClassName: string;
}) {
  const { match, handleSampled, stageStyle } = useProductImageBackground(src);
  return (
    <div className={containerClassName} style={stageStyle}>
      {indexLabel && (
        <span
          className={`absolute top-2.5 start-2.5 sm:top-3 sm:start-3 z-10 text-[10px] font-mono tabular-nums ${
            match?.isDark ? 'text-white/80' : 'text-neutral-500'
          }`}
        >
          {indexLabel}
        </span>
      )}
      <ResilientImage
        src={src}
        alt={alt}
        seamless
        onBackgroundSampled={handleSampled}
        className={imageClassName}
      />
    </div>
  );
}

export function HomePage() {
  const { homepageSections, categories, products, settings, addToCart, navigate, showToast, lang, t } =
    useStore();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [copiedPromoCode, setCopiedPromoCode] = useState(false);

  const resolveSafeCtaHref = (raw: string, fallback = '/shop'): string => {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    if (trimmed === 'whatsapp') return 'whatsapp';
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
    const ext = safeExternalHref(trimmed);
    return ext || fallback;
  };

  const spaLink = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (/^https?:\/\//i.test(to)) return;
    e.preventDefault();
    navigate(to);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      const res = await apiFetch('/api/store/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('newsletterFail'));
      setSubscribed(true);
      setNewsletterEmail('');
      showToast(t('newsletterSuccess'));
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('newsletterFail'), lang), 'error');
    } finally {
      setSubscribing(false);
    }
  };

  const publishedProducts = useMemo(
    () => products.filter((p) => !p.status || p.status === 'published'),
    [products]
  );

  const flagshipCustomProduct = useMemo(
    () => publishedProducts.find((p) => p.slug === 'custom-your-figurine') || null,
    [publishedProducts]
  );

  // Curate up to 3 published lookbook pieces for the interactive first-fold switcher
  const heroSlides = useMemo(() => {
    const heroSec = homepageSections.find((s) => s.section_key === 'hero');
    const rawCmsHeroImg =
      typeof heroSec?.content?.imageUrl === 'string' ? heroSec.content.imageUrl.trim() : '';
    const isCustomCmsHero =
      rawCmsHeroImg &&
      !rawCmsHeroImg.includes('hero_collectibles_showcase') &&
      !rawCmsHeroImg.includes('hero_bimmypo_sculpt_3d') &&
      !rawCmsHeroImg.includes('Glamorous_Arab_Performer_Figurine') &&
      !rawCmsHeroImg.includes('custom_blank_figurine_hero') &&
      !rawCmsHeroImg.includes('custom_figure_obsidian_gold_1797246602906.jpg');

    const figurinePool = publishedProducts.filter((p) => isVoiceEnabledProduct(p));
    const fallbackPool = figurinePool.length > 0 ? figurinePool : publishedProducts;
    const flagship = flagshipCustomProduct || fallbackPool[0] || null;
    const second =
      fallbackPool.find((p) => p.slug === 'tarab-star-edition' && p.id !== flagship?.id) ||
      fallbackPool.find((p) => p.id !== flagship?.id) ||
      null;
    const third =
      fallbackPool.find((p) => p.slug === 'kimo-trend' && p.id !== flagship?.id && p.id !== second?.id) ||
      fallbackPool.find((p) => p.id !== flagship?.id && p.id !== second?.id) ||
      null;

    const list: Array<{
      id: string;
      number: string;
      name: string;
      subtitle: string;
      price: number;
      image: string;
      href: string;
      supportsVoice: boolean;
    }> = [];

    if (flagship) {
      const loc = getLocalizedProductText(flagship, lang);
      const flagshipVoice = isVoiceEnabledProduct(flagship);
      const flagshipPrice =
        flagship.sale_price !== null && flagship.sale_price < flagship.regular_price
          ? flagship.sale_price
          : flagship.regular_price;
      const primaryHeroImg =
        isCustomCmsHero && flagship.slug === 'custom-your-figurine'
          ? rawCmsHeroImg
          : flagship.main_image || FIGURINE_IMAGES.customBlankHero;
      list.push({
        id: String(flagship.id),
        number: '01',
        name: loc.name,
        subtitle:
          flagship.slug === 'custom-your-figurine'
            ? lang === 'ar'
              ? 'نحت يدوي بصورتك وصوتك'
              : 'Sculpted From Your Photo & Voice'
            : flagshipVoice
            ? lang === 'ar'
              ? 'قاعدة صوتية مدمجة'
              : 'Built-in Audio Base'
            : lang === 'ar'
            ? 'تصميم 3D من استوديو 2b SAYS'
            : '3D Studio Collectible',
        price: Number(flagshipPrice),
        image: primaryHeroImg,
        href: `/product/${encodeURIComponent(flagship.slug)}`,
        supportsVoice: flagshipVoice,
      });
    }

    if (second) {
      const loc = getLocalizedProductText(second, lang);
      const secondVoice = isVoiceEnabledProduct(second);
      const secondPrice =
        second.sale_price !== null && second.sale_price < second.regular_price
          ? second.sale_price
          : second.regular_price;
      list.push({
        id: String(second.id),
        number: '02',
        name: loc.name,
        subtitle: secondVoice
          ? lang === 'ar'
            ? 'قاعدة صوتية مدمجة'
            : 'Built-in Audio Base'
          : lang === 'ar'
          ? 'تصميم 3D من استوديو 2b SAYS'
          : '3D Studio Collectible',
        price: Number(secondPrice),
        image: second.main_image,
        href: `/product/${encodeURIComponent(second.slug)}`,
        supportsVoice: secondVoice,
      });
    }

    if (third) {
      const loc = getLocalizedProductText(third, lang);
      const thirdVoice = isVoiceEnabledProduct(third);
      const thirdPrice =
        third.sale_price !== null && third.sale_price < third.regular_price
          ? third.sale_price
          : third.regular_price;
      list.push({
        id: String(third.id),
        number: '03',
        name: loc.name,
        subtitle: thirdVoice
          ? lang === 'ar'
            ? 'تلوين يدوي بصوت مخصص'
            : 'Hand-Painted with Custom Voice'
          : lang === 'ar'
          ? 'تصميم 3D من استوديو 2b SAYS'
          : '3D Studio Collectible',
        price: Number(thirdPrice),
        image: third.main_image,
        href: `/product/${encodeURIComponent(third.slug)}`,
        supportsVoice: thirdVoice,
      });
    }

    return list;
  }, [homepageSections, publishedProducts, flagshipCustomProduct, lang]);

  const safeHeroSlideIdx = heroSlideIdx < heroSlides.length ? heroSlideIdx : 0;
  const activeSlide = heroSlides[safeHeroSlideIdx] || null;

  const renderSection = (sec: HomepageSection) => {
    const localized = getLocalizedSectionText(
      sec.section_key,
      sec.title,
      sec.subtitle,
      sec.content || {},
      lang,
      { title_en: sec.title_en, subtitle_en: sec.subtitle_en }
    );
    const content = localized.content || {};

    switch (sec.section_key) {
      case 'hero': {
        const primaryLabel = String(
          content.primaryCtaLabel ||
            (lang === 'ar' ? 'أرسل صورتك وصوتك على واتساب' : 'Send Photo & Voice on WhatsApp')
        );
        const primaryLink = resolveSafeCtaHref(String(content.primaryCtaLink || 'whatsapp'), 'whatsapp');
        const secondaryLabel = String(
          content.secondaryCtaLabel || (lang === 'ar' ? 'تصفح التشكيلة' : 'Browse Collection')
        );
        const secondaryLink = resolveSafeCtaHref(String(content.secondaryCtaLink || '/shop'), '/shop');
        const kicker = String(
          content.kicker || (lang === 'ar' ? 'استوديو 2b SAYS للتصميم الخاص' : '2b SAYS CUSTOM STUDIO')
        );

        const customOrderPrice = flagshipCustomProduct
          ? Number(
              flagshipCustomProduct.sale_price !== null &&
                flagshipCustomProduct.sale_price < flagshipCustomProduct.regular_price
                ? flagshipCustomProduct.sale_price
                : flagshipCustomProduct.regular_price
            )
          : 1650;

        const handleHeroPrimary = () => {
          if (primaryLink === 'whatsapp' || primaryLink.startsWith('https://wa.me')) {
            if (flagshipCustomProduct && flagshipCustomProduct.stock_quantity > 0) {
              const localizedFlagship = getLocalizedProductText(flagshipCustomProduct, lang);
              const defaultVariant = flagshipCustomProduct.variants?.[0];
              addToCart(
                localizedFlagship,
                1,
                defaultVariant?.option_value,
                defaultVariant?.price_delta || 0,
                { silentNotification: true }
              );
              navigate('/checkout?method=whatsapp');
            } else if (flagshipCustomProduct) {
              navigate(`/product/${encodeURIComponent(flagshipCustomProduct.slug)}`);
            } else {
              navigate('/shop');
            }
          } else if (/^https?:\/\//i.test(primaryLink)) {
            window.location.assign(primaryLink);
          } else {
            navigate(primaryLink);
          }
        };

        const customSteps =
          lang === 'ar'
            ? [
                { num: '01', label: 'أرسل صورتك على واتساب' },
                { num: '02', label: 'أرسل تسجيلك الصوتي (10 ثواني)' },
                { num: '03', label: 'استلمه خلال 8 إلى 10 أيام' },
              ]
            : [
                { num: '01', label: 'Send Your Photo' },
                { num: '02', label: 'Send Voice Note (10 sec max)' },
                { num: '03', label: 'Delivered in 8 to 10 Days' },
              ];

        return (
          <section
            key={sec.id}
            className="relative bg-[#F7F8FA] text-[#111111] overflow-x-clip border-b border-neutral-200/90 pt-14 sm:pt-[72px]"
          >
            <div className="store-container pt-5 pb-7 sm:pt-9 sm:pb-11 lg:pt-12 lg:pb-14">
              {/* Adaptive Mobile-First Split: Stacked Editorial on <640px, Balanced 12-Col Split on 640px+ */}
              <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-6 sm:gap-7 lg:gap-10">
                {/* Editorial Campaign Copy Column */}
                <div className="sm:col-span-7 lg:col-span-6 flex flex-col justify-between space-y-3.5 sm:space-y-5 lg:space-y-6 min-w-0">
                  {/* Editorial Campaign Eyebrow */}
                  <div
                    className={`flex items-center gap-2.5 sm:gap-3 text-neutral-500 ${
                      lang === 'ar'
                        ? 'text-xs font-medium'
                        : 'text-[10px] sm:text-[11px] font-medium tracking-[0.18em] uppercase'
                    }`}
                  >
                    <span
                      className="w-6 sm:w-8 h-[2px] shrink-0"
                      style={{ background: 'var(--brand-gradient)' }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{kicker}</span>
                  </div>

                  {/* Commanding Fluid Display Headline */}
                  <h1
                    className={`font-display text-[#111111] text-balance max-w-2xl ${
                      lang === 'ar'
                        ? 'fluid-hero-ar font-bold'
                        : 'fluid-hero-en font-semibold'
                    }`}
                  >
                    {localized.title}
                  </h1>

                  {/* Crystal-Clear Custom Order Lead Copy */}
                  {localized.subtitle && (
                    <p className="text-[13.5px] sm:text-[15px] text-neutral-600 leading-relaxed max-w-xl font-normal">
                      {localized.subtitle}
                    </p>
                  )}

                  {/* Minimal 3-Step Hairline Custom Flow (Tablet & Desktop) */}
                  <div className="hidden sm:grid grid-cols-3 gap-3 lg:gap-4 pt-3 border-t border-neutral-200/90 max-w-xl">
                    {customSteps.map((step) => (
                      <div key={step.num} className="min-w-0">
                        <span className="block text-[10px] font-mono font-semibold tracking-[0.16em] text-[var(--brand-accent)] tabular-nums">
                          {step.num}
                        </span>
                        <p className="mt-1 text-xs lg:text-[13px] font-medium text-[#111111] leading-snug">
                          {step.label}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Tablet & Desktop Architectural CTAs */}
                  <div className="hidden sm:flex flex-wrap items-stretch gap-3 pt-1">
                    <div className="inline-flex items-stretch max-w-full">
                      <button
                        type="button"
                        onClick={handleHeroPrimary}
                        className={`inline-flex items-center justify-center gap-2.5 min-h-[48px] px-5 lg:px-6 py-3 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white transition-studio whitespace-nowrap cursor-pointer ${
                          lang === 'ar'
                            ? 'text-xs lg:text-[13px] font-semibold'
                            : 'text-[11px] uppercase tracking-[0.13em] font-semibold'
                        }`}
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                        <span>{primaryLabel}</span>
                      </button>
                      <div
                        className="flex flex-col justify-center px-3.5 lg:px-4 py-1.5 min-h-[48px] rounded-none bg-white border border-[#111111] border-s-0 shrink-0"
                        aria-label={
                          lang === 'ar'
                            ? `سعر الطلب المخصص ${customOrderPrice.toLocaleString()} ${t('currency')}`
                            : `Custom order price ${customOrderPrice.toLocaleString()} ${t('currency')}`
                        }
                      >
                        <span
                          className={
                            lang === 'ar'
                              ? 'text-[10px] leading-none text-neutral-500 font-medium whitespace-nowrap'
                              : 'text-[9px] leading-none uppercase tracking-[0.14em] text-neutral-500 font-medium whitespace-nowrap'
                          }
                        >
                          {lang === 'ar' ? 'سعر الطلب المخصص' : 'Custom Order'}
                        </span>
                        <span className="mt-1 text-[14px] lg:text-[15px] leading-none font-bold text-[#111111] tabular-nums whitespace-nowrap">
                          {customOrderPrice.toLocaleString()} {t('currency')}
                        </span>
                      </div>
                    </div>
                    <a
                      href={secondaryLink}
                      onClick={spaLink(secondaryLink)}
                      className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-6 lg:px-7 py-3 rounded-none border border-[#111111] bg-transparent text-[#111111] hover:bg-[#111111] hover:text-white transition-studio whitespace-nowrap shrink-0 ${
                        lang === 'ar'
                          ? 'text-xs lg:text-[13px] font-semibold'
                          : 'text-[11px] uppercase tracking-[0.14em] font-medium'
                      }`}
                    >
                      <span>{secondaryLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                    </a>
                  </div>

                  {/* Interactive Campaign Lookbook Switcher (Tablet md+ & Desktop) */}
                  {activeSlide && heroSlides.length > 1 && (
                    <div className="hidden md:block pt-4 border-t border-neutral-200/90 max-w-xl">
                      <div className="flex items-center justify-between gap-4 mb-2.5">
                        <span
                          className={
                            lang === 'ar'
                              ? 'text-[11px] font-medium text-neutral-500'
                              : 'text-[10px] font-medium uppercase tracking-[0.2em] text-neutral-400'
                          }
                        >
                          {lang === 'ar' ? 'نماذج من الاستوديو' : 'STUDIO EXAMPLES'}
                        </span>
                        <a
                          href={activeSlide.href}
                          onClick={spaLink(activeSlide.href)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#111111] hover:text-[var(--brand-accent)] underline underline-offset-4 transition-colors"
                        >
                          <span>{lang === 'ar' ? 'عرض القطعة' : 'VIEW PIECE'}</span>
                          <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                        </a>
                      </div>

                      <div className="grid grid-cols-3 gap-3 lg:gap-4">
                        {heroSlides.map((slide, idx) => {
                          const isCurrent = idx === safeHeroSlideIdx;
                          return (
                            <button
                              key={slide.id}
                              type="button"
                              onClick={() => setHeroSlideIdx(idx)}
                              className={`group text-start pt-2 pb-1 border-t transition-studio cursor-pointer ${
                                isCurrent
                                  ? 'border-[var(--brand-accent)]'
                                  : 'border-neutral-300/70 hover:border-[#111111]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`text-[10px] font-mono tabular-nums ${
                                    isCurrent ? 'text-[var(--brand-accent)] font-semibold' : 'text-neutral-400'
                                  }`}
                                >
                                  {slide.number}
                                </span>
                                <span className="text-[10px] font-mono tabular-nums text-neutral-500">
                                  {slide.price.toLocaleString()} {t('currency')}
                                </span>
                              </div>
                              <p
                                className={`mt-1 text-xs truncate transition-colors ${
                                  isCurrent
                                    ? 'text-[#111111] font-semibold'
                                    : 'text-neutral-500 group-hover:text-[#111111]'
                                }`}
                              >
                                {slide.name}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Seamless Open-Canvas 3D Hero Figurine */}
                <div className="sm:col-span-5 lg:col-span-6 flex flex-col items-center justify-center">
                  <div className="relative w-full max-w-[290px] sm:max-w-[360px] lg:max-w-[520px] h-[clamp(235px,36dvh,310px)] sm:h-[clamp(350px,46dvh,450px)] lg:h-[clamp(440px,56vh,560px)] flex flex-col items-center justify-center">
                    <HeroFigurine3D
                      key={activeSlide ? activeSlide.id : 'studio-hero-fallback'}
                      imageSrc={activeSlide ? activeSlide.image : FIGURINE_IMAGES.customBlankHero}
                      alt={
                        activeSlide
                          ? activeSlide.supportsVoice
                            ? lang === 'ar'
                              ? `${activeSlide.name}، مجسم 2b SAYS على قاعدة صوتية بلاستيكية`
                              : `${activeSlide.name}, 2b SAYS figurine on plastic speaker base`
                            : lang === 'ar'
                            ? `${activeSlide.name}، قطعة 3D من استوديو 2b SAYS`
                            : `${activeSlide.name}, 2b SAYS 3D studio piece`
                          : lang === 'ar'
                          ? 'مجسم 2b SAYS على قاعدة صوتية بلاستيكية'
                          : '2b SAYS figurine on plastic speaker base'
                      }
                      ariaLabel={
                        activeSlide
                          ? activeSlide.subtitle
                          : lang === 'ar'
                          ? 'استوديو 2b SAYS للتصميم الخاص'
                          : '2b SAYS Custom Studio'
                      }
                      lang={lang}
                      onActivate={() => navigate(activeSlide ? activeSlide.href : '/shop')}
                    />
                  </div>

                  {/* Mobile & Small-Tablet Studio Piece Switcher */}
                  {activeSlide && heroSlides.length > 1 && (
                    <div className="md:hidden w-full mt-2 pt-2.5 border-t border-neutral-200/80 grid grid-cols-3 gap-2">
                      {heroSlides.map((slide, idx) => {
                        const isCurrent = idx === safeHeroSlideIdx;
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            onClick={() => setHeroSlideIdx(idx)}
                            className={`text-start py-1.5 px-2 border transition-colors cursor-pointer min-h-[44px] flex flex-col justify-center ${
                              isCurrent
                                ? 'border-[#111111] bg-white'
                                : 'border-transparent bg-transparent text-neutral-500'
                            }`}
                          >
                            <span
                              className={`text-[10px] font-mono tabular-nums leading-none ${
                                isCurrent ? 'text-[var(--brand-accent)] font-semibold' : 'text-neutral-400'
                              }`}
                            >
                              {slide.number}
                            </span>
                            <span
                              className={`mt-1 text-[11px] truncate leading-tight ${
                                isCurrent ? 'text-[#111111] font-semibold' : 'text-neutral-500'
                              }`}
                            >
                              {slide.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Primary Conversion CTAs + 3-Step Strip */}
              <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="sm:hidden mt-5 space-y-4">
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-stretch w-full">
                    <button
                      type="button"
                      onClick={handleHeroPrimary}
                      className="flex-1 min-w-0 inline-flex items-center justify-center gap-2 min-h-[48px] px-3.5 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                      <span className="truncate">{primaryLabel}</span>
                    </button>
                    <div
                      className="flex flex-col items-center justify-center px-3 py-1.5 min-h-[48px] rounded-none bg-white border border-[#111111] border-s-0 shrink-0"
                      aria-label={
                        lang === 'ar'
                          ? `سعر الطلب المخصص ${customOrderPrice.toLocaleString()} ${t('currency')}`
                          : `Custom order price ${customOrderPrice.toLocaleString()} ${t('currency')}`
                      }
                    >
                      <span
                        className={
                          lang === 'ar'
                            ? 'text-[9px] leading-none text-neutral-500 font-medium whitespace-nowrap'
                            : 'text-[8px] leading-none uppercase tracking-[0.12em] text-neutral-500 font-medium whitespace-nowrap'
                        }
                      >
                        {lang === 'ar' ? 'سعر المخصص' : 'Custom'}
                      </span>
                      <span className="mt-1 text-[13px] leading-none font-bold text-[#111111] tabular-nums whitespace-nowrap">
                        {customOrderPrice.toLocaleString()} {t('currency')}
                      </span>
                    </div>
                  </div>
                  <a
                    href={secondaryLink}
                    onClick={spaLink(secondaryLink)}
                    className="w-full inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 py-2.5 rounded-none border border-[#111111] bg-transparent text-[#111111] text-xs font-semibold transition-colors"
                  >
                    <span>{secondaryLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                  </a>
                </div>

                <div className="grid grid-cols-3 gap-2.5 pt-3.5 border-t border-neutral-200">
                  {customSteps.map((step) => (
                    <div key={step.num} className="min-w-0">
                      <span className="block text-[10px] font-mono font-semibold text-[var(--brand-accent)] tabular-nums">
                        {step.num}
                      </span>
                      <span className="block text-[11px] font-medium text-[#111111] leading-snug mt-0.5">
                        {step.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Minimal Architectural Bottom Bar (Zero Pills) */}
              <div className="mt-6 sm:mt-9 lg:mt-10 pt-4 sm:pt-5 border-t border-neutral-200/90 flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4">
                <div className="flex flex-wrap items-center gap-x-3.5 sm:gap-x-4 gap-y-1.5 text-[11px] sm:text-xs text-neutral-500">
                  <span className="font-mono text-[#111111] font-medium tabular-nums">
                    {publishedProducts.length} {lang === 'ar' ? 'تصميم جاهز' : 'READY DESIGNS'}
                  </span>
                  <span className="w-px h-3 bg-neutral-300" aria-hidden="true" />
                  <span>
                    {settings?.shipping.deliveryEstimate?.trim() &&
                    settings.shipping.deliveryEstimate.trim() !== DEFAULT_STORE_SETTINGS.shipping.deliveryEstimate.trim()
                      ? getLocalizedStoreSettingText('deliveryEstimate', settings.shipping.deliveryEstimate, lang)
                      : lang === 'ar'
                      ? 'تُصنع خصيصًا خلال 8 إلى 10 أيام'
                      : 'MADE TO ORDER IN 8 TO 10 DAYS'}
                  </span>
                  <span className="w-px h-3 bg-neutral-300" aria-hidden="true" />
                  <span className="text-[var(--brand-accent)] font-medium">
                    {lang === 'ar' ? 'ديبوزيت 50% للتأكيد' : '50% DEPOSIT TO BEGIN'}
                  </span>
                </div>

                {categories.length > 0 && (
                  <div className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar pb-0.5">
                    {categories.slice(0, 5).map((cat) => {
                      const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
                        name_en: cat.name_en,
                        description_en: cat.description_en,
                      });
                      const catHref = `/shop?category=${encodeURIComponent(cat.slug)}`;
                      return (
                        <a
                          key={cat.id}
                          href={catHref}
                          onClick={spaLink(catHref)}
                          className={`whitespace-nowrap shrink-0 min-h-[36px] inline-flex items-center pb-0.5 border-b border-transparent hover:border-[#111111] text-neutral-600 hover:text-[#111111] transition-colors ${
                            lang === 'ar'
                              ? 'text-xs font-medium'
                              : 'text-[11px] uppercase tracking-[0.14em] font-medium'
                          }`}
                        >
                          {localizedCat.name}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'categories': {
        if (categories.length === 0) return null;
        const maxCats = Math.max(1, Number(content.maxItems || 5));
        const visibleCats = categories.slice(0, maxCats);
        const figurineCats = visibleCats.filter((c) => c.slug !== 'keychains');
        const keychainCat = visibleCats.find((c) => c.slug === 'keychains');

        return (
          <section key={sec.id} className="store-container store-section">
            <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-end justify-between gap-2.5 min-[420px]:gap-4 mb-7 sm:mb-10 pb-4 border-b border-neutral-200">
              <div className="space-y-1 min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
                  {lang === 'ar' ? 'الأقسام' : 'COLLECTIONS'}
                </p>
                <h2
                  className={`font-display text-[#111111] text-balance ${
                    lang === 'ar'
                      ? 'fluid-section-ar font-bold'
                      : 'fluid-section-en font-normal'
                  }`}
                >
                  {localized.title}
                </h2>
                {localized.subtitle && (
                  <p className="text-xs sm:text-sm text-neutral-500 max-w-xl">{localized.subtitle}</p>
                )}
              </div>
              <a
                href="/shop"
                onClick={spaLink('/shop')}
                className={`inline-flex items-center gap-2 min-h-[36px] pb-0.5 border-b border-[#111111] text-[#111111] hover:text-[var(--brand-accent)] hover:border-[var(--brand-accent)] whitespace-nowrap shrink-0 self-start min-[420px]:self-auto transition-colors ${
                  lang === 'ar'
                    ? 'text-xs sm:text-sm font-medium'
                    : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                }`}
              >
                <span>{t('viewAllCatalog')}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </a>
            </div>

            <div className="grid lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
              {/* Group 1: Unified Characters Collection Spotlight (or multi-tile grid if admin adds more categories) */}
              {figurineCats.length === 1 ? (
                (() => {
                  const charCat = figurineCats[0];
                  const localizedCat = getLocalizedCategoryText(charCat.slug, charCat.name, charCat.description, lang, {
                    name_en: charCat.name_en,
                    description_en: charCat.description_en,
                  });
                  const catHref = `/shop?category=${encodeURIComponent(charCat.slug)}`;
                  const charPreviewList = publishedProducts
                    .filter((p) => p.category_slug === charCat.slug && p.slug !== 'custom-your-figurine')
                    .slice(0, 4);
                  return (
                    <a
                      key={charCat.id}
                      href={catHref}
                      onClick={spaLink(catHref)}
                      className={`${
                        keychainCat ? 'lg:col-span-8' : 'lg:col-span-12'
                      } group grid grid-cols-1 sm:grid-cols-12 bg-white border border-black/[0.08] transition-colors hover:border-black/[0.2] overflow-hidden`}
                    >
                      <CategoryImageStage
                        src={charCat.image_url || flagshipCustomProduct?.main_image || FIGURINE_IMAGES.customBlankHero}
                        alt={`${localizedCat.name}, 2b SAYS`}
                        indexLabel="01"
                        containerClassName="sm:col-span-6 relative aspect-square sm:aspect-auto sm:min-h-[340px] overflow-hidden flex items-center justify-center p-5 sm:p-7 border-b sm:border-b-0 sm:border-e border-black/[0.06]"
                        imageClassName="w-full h-full max-h-[320px] object-contain transition-transform duration-300 ease-out group-hover:-translate-y-1.5"
                      />
                      <div className="sm:col-span-6 p-5 sm:p-7 lg:p-8 flex flex-col justify-between gap-5 bg-white">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
                            <span className="text-[var(--brand-accent)] font-semibold">
                              {lang === 'ar' ? 'المجسم المخصص وكل الشخصيات' : 'CUSTOM HERO & ALL CHARACTERS'}
                            </span>
                            {typeof charCat.product_count === 'number' && (
                              <span className="tabular-nums">({charCat.product_count})</span>
                            )}
                          </div>
                          <h3
                            className={`font-display text-[#111111] group-hover:text-[var(--brand-accent)] transition-colors ${
                              lang === 'ar'
                                ? 'text-2xl sm:text-[28px] font-bold leading-snug'
                                : 'text-2xl sm:text-3xl font-semibold tracking-tight leading-tight'
                            }`}
                          >
                            {localizedCat.name}
                          </h3>
                          {localizedCat.description && (
                            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                              {localizedCat.description}
                            </p>
                          )}

                          {charPreviewList.length > 0 && (
                            <div className="pt-2">
                              <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-400 mb-2">
                                {lang === 'ar' ? 'تشمل الشخصيات الجاهزة + المجسم المخصص' : 'INCLUDES CUSTOM + READY CHARACTERS'}
                              </p>
                              <div className="grid grid-cols-4 gap-2">
                                {charPreviewList.map((cp) => (
                                  <div
                                    key={cp.id}
                                    className="aspect-square bg-[#F7F8FA] border border-black/[0.06] p-1 flex items-center justify-center overflow-hidden"
                                  >
                                    <ResilientImage
                                      src={cp.main_image}
                                      alt={getLocalizedProductText(cp, lang).name}
                                      className="w-full h-full object-contain"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <span
                          className={`inline-flex items-center justify-between w-full min-h-[46px] px-5 bg-[#111111] group-hover:bg-[var(--brand-accent)] text-white transition-colors ${
                            lang === 'ar'
                              ? 'text-xs font-semibold'
                              : 'text-[11px] uppercase tracking-[0.16em] font-semibold'
                          }`}
                        >
                          <span>{lang === 'ar' ? 'تصفح كل الشخصيات' : 'SHOP ALL CHARACTERS'}</span>
                          <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                        </span>
                      </div>
                    </a>
                  );
                })()
              ) : figurineCats.length > 1 ? (
                <div className={`${keychainCat ? 'lg:col-span-8' : 'lg:col-span-12'} grid grid-cols-2 gap-3 sm:gap-5 lg:gap-6`}>
                  {figurineCats.map((cat, idx) => {
                    const localizedCat = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
                      name_en: cat.name_en,
                      description_en: cat.description_en,
                    });
                    const catHref = `/shop?category=${encodeURIComponent(cat.slug)}`;
                    return (
                      <a
                        key={cat.id}
                        href={catHref}
                        onClick={spaLink(catHref)}
                        className="group flex flex-col bg-white border border-black/[0.06] transition-colors hover:border-black/[0.14]"
                      >
                        <CategoryImageStage
                          src={cat.image_url}
                          alt={`${localizedCat.name}, 2b SAYS`}
                          indexLabel={String(idx + 1).padStart(2, '0')}
                          containerClassName="relative aspect-square overflow-hidden flex items-center justify-center p-3 sm:p-5"
                          imageClassName="w-full h-full object-contain transition-transform duration-300 ease-out group-hover:-translate-y-1"
                        />
                        <div className="px-3 sm:px-4 pt-2.5 sm:pt-3 pb-3.5 sm:pb-4 flex items-baseline justify-between gap-2 bg-white border-t border-black/[0.04]">
                          <div className="min-w-0">
                            <h3
                              className={`text-[#111111] group-hover:text-[var(--brand-accent)] transition-colors line-clamp-2 leading-snug ${
                                lang === 'ar'
                                  ? 'text-[13px] sm:text-base font-semibold'
                                  : 'text-xs sm:text-sm uppercase tracking-[0.06em] font-semibold'
                              }`}
                            >
                              {localizedCat.name}
                            </h3>
                            {localizedCat.description && (
                              <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5 line-clamp-1">
                                {localizedCat.description}
                              </p>
                            )}
                          </div>
                          {typeof cat.product_count === 'number' && (
                            <span className="text-[11px] font-mono text-neutral-400 tabular-nums shrink-0">
                              ({cat.product_count})
                            </span>
                          )}
                        </div>
                      </a>
                    );
                  })}
                </div>
              ) : null}

              {/* Group 2: 3D Keychains Adaptive Spotlight (Horizontal 2-Col on Tablet sm-md, Tall Column on Desktop lg+) */}
              {keychainCat &&
                (() => {
                  const localizedKeychain = getLocalizedCategoryText(
                    keychainCat.slug,
                    keychainCat.name,
                    keychainCat.description,
                    lang,
                    {
                      name_en: keychainCat.name_en,
                      description_en: keychainCat.description_en,
                    }
                  );
                  const kcHref = `/shop?category=${encodeURIComponent(keychainCat.slug)}`;
                  return (
                    <a
                      href={kcHref}
                      onClick={spaLink(kcHref)}
                      className={`${figurineCats.length > 0 ? 'lg:col-span-4 lg:flex lg:flex-col lg:justify-between' : 'lg:col-span-12'} group flex flex-col sm:grid sm:grid-cols-12 sm:items-center sm:gap-6 bg-white border border-black/[0.06] transition-colors hover:border-black/[0.14] p-5 sm:p-6 lg:p-8`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500 sm:hidden lg:flex w-full">
                        <span>{lang === 'ar' ? 'إكسسوارات 3D' : '3D ACCESSORIES'}</span>
                        {typeof keychainCat.product_count === 'number' && (
                          <span className="tabular-nums">({keychainCat.product_count})</span>
                        )}
                      </div>

                      <CategoryImageStage
                        src={keychainCat.image_url}
                        alt={`${localizedKeychain.name}, 2b SAYS`}
                        containerClassName="my-4 sm:my-0 lg:my-6 sm:col-span-5 lg:w-full lg:flex-1 flex items-center justify-center aspect-square sm:aspect-[4/3] lg:aspect-auto lg:min-h-[240px] p-3 overflow-hidden"
                        imageClassName="max-h-[260px] w-full h-full object-contain transition-transform duration-300 ease-out group-hover:-translate-y-1.5"
                      />

                      <div className="sm:col-span-7 lg:w-full space-y-4 pt-4 sm:pt-0 lg:pt-4 border-t sm:border-t-0 lg:border-t border-neutral-200">
                        <div className="hidden sm:flex lg:hidden items-center justify-between text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
                          <span>{lang === 'ar' ? 'إكسسوارات 3D' : '3D ACCESSORIES'}</span>
                          {typeof keychainCat.product_count === 'number' && (
                            <span className="tabular-nums">({keychainCat.product_count})</span>
                          )}
                        </div>
                        <div>
                          <h3
                            className={`font-display text-[#111111] ${
                              lang === 'ar'
                                ? 'text-xl font-bold'
                                : 'text-2xl font-semibold tracking-tight'
                            }`}
                          >
                            {localizedKeychain.name}
                          </h3>
                          {localizedKeychain.description && (
                            <p className="text-xs sm:text-sm text-neutral-600 mt-1 line-clamp-2 leading-relaxed">
                              {localizedKeychain.description}
                            </p>
                          )}
                        </div>

                        <span
                          className={`inline-flex items-center justify-between w-full min-h-[46px] px-5 bg-[#111111] group-hover:bg-[var(--brand-accent)] text-white transition-colors ${
                            lang === 'ar'
                              ? 'text-xs font-semibold'
                              : 'text-[11px] uppercase tracking-[0.16em] font-semibold'
                          }`}
                        >
                          <span>{lang === 'ar' ? 'تصفح الميداليات' : 'SHOP KEYCHAINS'}</span>
                          <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                        </span>
                      </div>
                    </a>
                  );
                })()}
            </div>
          </section>
        );
      }

      case 'new_arrivals': {
        const items = [...publishedProducts]
          .filter((p) => p.is_new_arrival)
          .sort((a, b) => (a.slug === 'custom-your-figurine' ? -1 : b.slug === 'custom-your-figurine' ? 1 : 0))
          .slice(0, Number(content.maxItems || 4));
        if (items.length === 0) return null;

        return (
          <section key={sec.id} className="bg-white border-t border-neutral-200/80">
            <div className="store-container store-section">
              <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-end justify-between gap-2.5 min-[420px]:gap-4 mb-7 sm:mb-10 pb-4 border-b border-neutral-200">
                <div className="space-y-1 min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--brand-accent)]">
                    {lang === 'ar' ? 'جديد الاستوديو' : 'NEW IN'}
                  </p>
                  <h2
                    className={`font-display text-[#111111] text-balance ${
                      lang === 'ar'
                        ? 'fluid-section-ar font-bold'
                        : 'fluid-section-en font-normal'
                    }`}
                  >
                    {localized.title}
                  </h2>
                  {localized.subtitle && (
                    <p className="text-xs sm:text-sm text-neutral-500 max-w-xl">{localized.subtitle}</p>
                  )}
                </div>
                <a
                  href="/shop?isNew=true"
                  onClick={spaLink('/shop?isNew=true')}
                  className={`inline-flex items-center gap-2 min-h-[36px] pb-0.5 border-b border-[#111111] text-[#111111] hover:text-[var(--brand-accent)] hover:border-[var(--brand-accent)] whitespace-nowrap shrink-0 self-start min-[420px]:self-auto transition-colors ${
                    lang === 'ar'
                      ? 'text-xs sm:text-sm font-medium'
                      : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                  }`}
                >
                  <span>{t('shopNew')}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </a>
              </div>
              <div className={`grid grid-cols-2 md:grid-cols-3 ${items.length <= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-x-3 sm:gap-x-5 lg:gap-x-6 gap-y-6 sm:gap-y-10 lg:gap-y-12`}>
                {items.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'promo_banner': {
        const badgeText = String(content.badgeText || '').trim();
        const promoCode = String(content.promoCode || '').trim().toUpperCase();
        const ctaLabel = String(content.ctaLabel || (lang === 'ar' ? 'تصفح العروض' : 'Explore Offers')).trim();
        const ctaLink = resolveSafeCtaHref(String(content.ctaLink || '/shop?onSale=true'), '/shop?onSale=true');
        if (!localized.title && !localized.subtitle && !promoCode) return null;

        const handleCopyPromo = async () => {
          if (!promoCode) return;
          try {
            await navigator.clipboard.writeText(promoCode);
            setCopiedPromoCode(true);
            showToast(lang === 'ar' ? `تم نسخ كود الخصم ${promoCode}` : `Promo code ${promoCode} copied`);
            setTimeout(() => setCopiedPromoCode(false), 2200);
          } catch {
            showToast(promoCode, 'info');
          }
        };

        return (
          <section key={sec.id} className="bg-[#111111] text-white border-y border-neutral-800">
            <div className="store-container store-section-compact flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2.5 max-w-2xl">
                {badgeText && (
                  <p className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--brand-accent)]">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span>{badgeText}</span>
                  </p>
                )}
                {localized.title && (
                  <h2
                    className={`font-display text-white text-balance ${
                      lang === 'ar'
                        ? 'fluid-section-ar font-bold'
                        : 'fluid-section-en font-normal'
                    }`}
                  >
                    {localized.title}
                  </h2>
                )}
                {localized.subtitle && (
                  <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">{localized.subtitle}</p>
                )}
              </div>

              <div className="flex flex-col min-[420px]:flex-row flex-wrap items-stretch min-[420px]:items-center gap-3 shrink-0">
                {promoCode && (
                  <button
                    type="button"
                    onClick={() => void handleCopyPromo()}
                    className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-5 border border-neutral-600 bg-white/5 hover:border-white text-white font-mono text-xs tracking-[0.18em] uppercase transition-colors cursor-pointer"
                  >
                    <span>{promoCode}</span>
                    {copiedPromoCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-neutral-400" />
                    )}
                  </button>
                )}
                {ctaLabel && (
                  <a
                    href={ctaLink === 'whatsapp' ? '/shop' : ctaLink}
                    onClick={spaLink(ctaLink === 'whatsapp' ? '/shop' : ctaLink)}
                    className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-7 bg-white hover:bg-[var(--brand-accent)] text-[#111111] hover:text-white transition-studio whitespace-nowrap ${
                      lang === 'ar'
                        ? 'text-xs font-semibold'
                        : 'text-[11px] uppercase tracking-[0.16em] font-semibold'
                    }`}
                  >
                    <span>{ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'keychains_collection': {
        const keychainsCat = categories.find((c) => c.slug === 'keychains');
        if (!keychainsCat) return null;
        const items = publishedProducts
          .filter(
            (p) =>
              p.category_slug === 'keychains' ||
              p.category_id === keychainsCat.id
          )
          .slice(0, Number(content.maxItems || 5));
        if (items.length === 0) return null;

        return (
          <section key={sec.id} className="bg-white border-b border-neutral-200/80">
            <div className="store-container store-section">
              <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-end justify-between gap-2.5 min-[420px]:gap-4 mb-7 sm:mb-10 pb-4 border-b border-neutral-200">
                <div className="space-y-1 min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
                    {lang === 'ar' ? 'إكسسوارات 3D' : '3D OBJECTS'}
                  </p>
                  <h2
                    className={`font-display text-[#111111] text-balance ${
                      lang === 'ar'
                        ? 'fluid-section-ar font-bold'
                        : 'fluid-section-en font-normal'
                    }`}
                  >
                    {localized.title}
                  </h2>
                  {localized.subtitle && (
                    <p className="text-xs sm:text-sm text-neutral-500 max-w-xl">{localized.subtitle}</p>
                  )}
                </div>
                <a
                  href="/shop?category=keychains"
                  onClick={spaLink('/shop?category=keychains')}
                  className={`inline-flex items-center gap-2 min-h-[36px] pb-0.5 border-b border-[#111111] text-[#111111] hover:text-[var(--brand-accent)] hover:border-[var(--brand-accent)] whitespace-nowrap shrink-0 self-start min-[420px]:self-auto transition-colors ${
                    lang === 'ar'
                      ? 'text-xs sm:text-sm font-medium'
                      : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                  }`}
                >
                  <span>{lang === 'ar' ? 'كل الميداليات' : 'ALL KEYCHAINS'}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </a>
              </div>
              <div
                className={`grid grid-cols-2 sm:grid-cols-3 ${
                  items.length >= 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                } gap-x-3 sm:gap-x-5 gap-y-6 sm:gap-y-10`}
              >
                {items.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'best_sellers': {
        const items = [...publishedProducts]
          .filter((p) => p.is_best_seller)
          .sort((a, b) => (a.slug === 'custom-your-figurine' ? -1 : b.slug === 'custom-your-figurine' ? 1 : 0))
          .slice(0, Number(content.maxItems || 4));
        if (items.length === 0) return null;

        return (
          <section key={sec.id} className="store-container store-section">
            <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-end justify-between gap-2.5 min-[420px]:gap-4 mb-7 sm:mb-10 pb-4 border-b border-neutral-200">
              <div className="space-y-1 min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
                  {lang === 'ar' ? 'الأكثر طلبًا' : 'MOST WANTED'}
                </p>
                <h2
                  className={`font-display text-[#111111] text-balance ${
                    lang === 'ar'
                      ? 'fluid-section-ar font-bold'
                      : 'fluid-section-en font-normal'
                  }`}
                >
                  {localized.title}
                </h2>
                {localized.subtitle && (
                  <p className="text-xs sm:text-sm text-neutral-500 max-w-xl">{localized.subtitle}</p>
                )}
              </div>
              <a
                href="/shop?isBestSeller=true"
                onClick={spaLink('/shop?isBestSeller=true')}
                className={`inline-flex items-center gap-2 min-h-[36px] pb-0.5 border-b border-[#111111] text-[#111111] hover:text-[var(--brand-accent)] hover:border-[var(--brand-accent)] whitespace-nowrap shrink-0 self-start min-[420px]:self-auto transition-colors ${
                  lang === 'ar'
                    ? 'text-xs sm:text-sm font-medium'
                    : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                }`}
              >
                <span>{t('viewBestSellers')}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </a>
            </div>
            <div className={`grid grid-cols-2 md:grid-cols-3 ${items.length <= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-x-3 sm:gap-x-5 lg:gap-x-6 gap-y-6 sm:gap-y-10 lg:gap-y-12`}>
              {items.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        );
      }

      case 'featured_products': {
        const items = [...publishedProducts]
          .filter((p) => p.is_featured)
          .sort((a, b) => (a.slug === 'custom-your-figurine' ? -1 : b.slug === 'custom-your-figurine' ? 1 : 0))
          .slice(0, Number(content.maxItems || 4));
        if (items.length === 0) return null;

        return (
          <section key={sec.id} className="store-container store-section border-t border-neutral-200/80">
            <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-end justify-between gap-2.5 min-[420px]:gap-4 mb-7 sm:mb-10 pb-4 border-b border-neutral-200">
              <div className="space-y-1 min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
                  {lang === 'ar' ? 'مختارات الاستوديو' : 'CURATED SELECTION'}
                </p>
                <h2
                  className={`font-display text-[#111111] text-balance ${
                    lang === 'ar'
                      ? 'fluid-section-ar font-bold'
                      : 'fluid-section-en font-normal'
                  }`}
                >
                  {localized.title}
                </h2>
                {localized.subtitle && (
                  <p className="text-xs sm:text-sm text-neutral-500 max-w-xl">{localized.subtitle}</p>
                )}
              </div>
              <a
                href="/shop"
                onClick={spaLink('/shop')}
                className={`inline-flex items-center gap-2 min-h-[36px] pb-0.5 border-b border-[#111111] text-[#111111] hover:text-[var(--brand-accent)] hover:border-[var(--brand-accent)] whitespace-nowrap shrink-0 self-start min-[420px]:self-auto transition-colors ${
                  lang === 'ar'
                    ? 'text-xs sm:text-sm font-medium'
                    : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                }`}
              >
                <span>{t('shopAll')}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </a>
            </div>
            <div className={`grid grid-cols-2 md:grid-cols-3 ${items.length <= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-x-3 sm:gap-x-5 lg:gap-x-6 gap-y-6 sm:gap-y-10 lg:gap-y-12`}>
              {items.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        );
      }

      case 'why_13playx': {
        const features = Array.isArray(content.items)
          ? (content.items as Array<{ title: string; description: string }>)
          : [];
        if (features.length === 0) return null;
        return (
          <section key={sec.id} className="bg-white border-t border-neutral-200 store-section">
            <div className="store-container">
              <div className="mb-8 sm:mb-10 space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
                  {lang === 'ar' ? 'الحرفية والجودة' : 'THE ATELIER STANDARD'}
                </p>
                <h2
                  className={`font-display text-[#111111] text-balance ${
                    lang === 'ar'
                      ? 'fluid-section-ar font-bold'
                      : 'fluid-section-en font-normal'
                  }`}
                >
                  {localized.title}
                </h2>
                {localized.subtitle && (
                  <p className="text-xs sm:text-sm text-neutral-500 max-w-xl">{localized.subtitle}</p>
                )}
              </div>

              {/* Architectural 1px Hairline Grid — crisp dividers across 1-col, 2x2 tablet, and 4-col desktop in both LTR & RTL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 border border-neutral-200">
                {features.map((f, idx) => (
                  <div
                    key={idx}
                    className="bg-white p-6 sm:p-7 lg:p-8 space-y-3"
                  >
                    <span className="block font-mono text-xs tracking-[0.18em] text-[var(--brand-accent)] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <h3 className="text-sm sm:text-base font-semibold text-[#111111] leading-snug">
                      {f.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                      {f.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'newsletter': {
        return (
          <section key={sec.id} className="bg-[#F7F8FA] border-t border-neutral-200">
            <div className="max-w-2xl mx-auto px-4 sm:px-6 store-section text-center space-y-5 sm:space-y-6">
              <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-neutral-400">
                {lang === 'ar' ? 'النشرة البريدية' : 'NEWSLETTER'}
              </p>
              <h2
                className={`font-display text-[#111111] text-balance ${
                  lang === 'ar'
                    ? 'fluid-section-ar font-bold'
                    : 'fluid-section-en font-normal'
                }`}
              >
                {localized.title}
              </h2>
              {localized.subtitle && (
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed max-w-md mx-auto">
                  {localized.subtitle}
                </p>
              )}

              {/* Bottom-Border Email Input (16px on mobile to prevent iOS auto-zoom) */}
              <form
                onSubmit={handleNewsletter}
                className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-end gap-3.5 sm:gap-4 max-w-lg mx-auto"
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder={String(content.placeholder || t('emailPlaceholder'))}
                  className="flex-1 min-h-[48px] px-1 bg-transparent border-0 border-b border-[#111111] rounded-none text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[var(--brand-accent)] transition-colors"
                />
                <button
                  type="submit"
                  disabled={subscribing}
                  className={`min-h-[48px] px-8 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-studio ${
                    lang === 'ar'
                      ? 'text-xs font-semibold'
                      : 'text-[11px] uppercase tracking-[0.18em] font-medium'
                  }`}
                >
                  {subscribed ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>{t('joined')}</span>
                    </>
                  ) : (
                    <span>{subscribing ? t('subscribing') : String(content.buttonLabel || t('subscribeBtn'))}</span>
                  )}
                </button>
              </form>
            </div>
          </section>
        );
      }

      default:
        return null;
    }
  };

  const firstSectionIsHero = homepageSections[0]?.section_key === 'hero';

  if (homepageSections.length === 0) {
    return (
      <div className="pt-24 pb-20 store-container text-center space-y-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111111]">
          {settings?.general.storeName || '2b SAYS'}
        </h1>
        <p className="text-sm text-neutral-600 max-w-md mx-auto">
          {lang === 'ar'
            ? 'تصفح جميع منتجاتنا المتاحة حاليًا في المتجر.'
            : 'Browse all currently available collectibles in our catalog.'}
        </p>
        <a
          href="/shop"
          onClick={spaLink('/shop')}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-7 bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-xs font-semibold transition-colors"
        >
          <span>{t('shopAll')}</span>
          <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
        </a>
      </div>
    );
  }

  return (
    <div className={firstSectionIsHero ? undefined : 'pt-14 sm:pt-[72px]'}>
      {homepageSections.map(renderSection)}
    </div>
  );
}
