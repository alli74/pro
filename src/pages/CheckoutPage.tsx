import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MessageCircle, Mic, ShieldCheck, ShoppingBag, Tag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { MatchedProductThumb } from '../components/MatchedProductThumb';
import { getGovernorateLabel, translateServerError } from '../i18n';
import { buildCheckoutCustomerWhatsAppMessage, buildWhatsAppLink } from '../utils/whatsappMessaging';
import { orderHasVoiceProduct } from '../utils/productVoice';
import { safeImageSrc } from '../utils/urlSafety';
import type { Order, PaymentPlan } from '../types';

export function CheckoutPage({ onOrderCreated }: { onOrderCreated: (order: Order, whatsappUrl?: string) => void }) {
  const { cart, products, cartSubtotal, settings, clearCart, refreshStore, showToast, navigate, lang, t, openWhatsappNotice } = useStore();
  const cartHasVoiceProduct = useMemo(() => orderHasVoiceProduct(cart, products), [cart, products]);

  const governorates = useMemo(() => {
    const rates = settings?.shipping.governorateRates || { Cairo: 97, Giza: 97, Alexandria: 102 };
    return Object.keys(rates);
  }, [settings]);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [governorate, setGovernorate] = useState(governorates[0] || 'Cairo');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>('deposit_50');

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const whatsappEnabled = settings?.payment.whatsappEnabled !== false;
  const noPaymentEnabled = !whatsappEnabled;

  useEffect(() => {
    if (governorates.length > 0 && !governorates.includes(governorate)) {
      setGovernorate(governorates[0]);
    }
  }, [governorates, governorate]);

  const cartSignature = useMemo(
    () => cart.map((i) => `${i.productId}:${i.variantLabel || ''}:${i.quantity}:${i.unitPrice}`).join('|'),
    [cart]
  );

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => {
    const gen = () => `2bs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    if (typeof window === 'undefined') return gen();
    try {
      const saved = window.sessionStorage.getItem('2bs_checkout_idem_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { sig?: string; key?: string };
        if (parsed?.sig === cartSignature && parsed?.key) return parsed.key;
      }
      const next = gen();
      window.sessionStorage.setItem('2bs_checkout_idem_v1', JSON.stringify({ sig: cartSignature, key: next }));
      return next;
    } catch {
      return gen();
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !cartSignature) return;
    try {
      const saved = window.sessionStorage.getItem('2bs_checkout_idem_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { sig?: string; key?: string };
        if (parsed?.sig === cartSignature && parsed?.key) {
          if (parsed.key !== idempotencyKey) setIdempotencyKey(parsed.key);
          return;
        }
      }
      const next = `2bs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem('2bs_checkout_idem_v1', JSON.stringify({ sig: cartSignature, key: next }));
      setIdempotencyKey(next);
    } catch {
      // ignore storage errors
    }
  }, [cartSignature, idempotencyKey]);
  const lastCouponCartSigRef = useRef<string>(cartSignature);

  useEffect(() => {
    if (appliedCoupon && lastCouponCartSigRef.current !== cartSignature) {
      setAppliedCoupon(null);
      showToast(
        lang === 'ar'
          ? 'تم تحديث السلة، يرجى إعادة تطبيق كود الخصم.'
          : 'Cart updated — please re-apply your coupon code.',
        'error'
      );
    }
    lastCouponCartSigRef.current = cartSignature;
  }, [cartSignature, appliedCoupon, lang, showToast]);

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#101828]">{t('cartEmptyTitle')}</h1>
        <p className="text-sm text-slate-500 mt-2">{t('cartEmptySub')}</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-6 py-3 rounded-xl bg-[#101828] text-white shadow-ui-xs text-sm font-semibold hover:bg-slate-800 cursor-pointer"
        >
          {t('browseCatalogBtn')}
        </button>
      </div>
    );
  }

  const discountAmount = appliedCoupon?.discountAmount || 0;
  const subtotalAfterDiscount = Math.max(0, cartSubtotal - discountAmount);
  const freeThreshold = settings?.shipping.freeShippingThreshold ?? 4000;
  const govRate = settings?.shipping.governorateRates[governorate] ?? settings?.shipping.defaultCost ?? 97;
  const shippingCost = freeThreshold > 0 && subtotalAfterDiscount >= freeThreshold ? 0 : govRate;
  const grandTotal = subtotalAfterDiscount + shippingCost;
  const depositAmount = Math.round(grandTotal * 0.5);
  const remainingDepositBalance = grandTotal - depositAmount;
  const amountDueNow = paymentPlan === 'full_100' ? grandTotal : depositAmount;
  const remainingAmount = Math.max(0, grandTotal - amountDueNow);

  const toAsciiDigits = (v: string) =>
    v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  const whatsappNumber = toAsciiDigits(settings?.payment.whatsappNumber || settings?.general.whatsapp || '201554941515').replace(/\D/g, '');

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setCouponLoading(true);
    try {
      const res = await apiFetch('/api/store/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: couponInput.trim(),
          items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity, variantLabel: i.variantLabel || '' })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Coupon error');
      setAppliedCoupon({ code: data.code, discountAmount: data.discountAmount });
      showToast(`${t('couponAppliedToast')} ${data.code} (-${data.discountAmount.toLocaleString()} ${t('currency')})`);
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : 'Coupon error', lang), 'error');
    } finally {
      setCouponLoading(false);
    }
  };

  const submitOrder = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/store/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          phone,
          whatsapp: whatsapp || phone,
          governorate,
          city,
          address,
          notes,
          couponCode: appliedCoupon?.code || null,
          paymentMethod: 'whatsapp',
          paymentPlan,
          transactionRef: null,
          paymentProofUrl: null,
          idempotencyKey,
          items: cart.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            variantLabel: i.variantLabel || '',
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Checkout failed.');

      const createdOrder: Order = data.order;

      const { generateAndUploadOrderPdf } = await import('../utils/silentPdfUpload');
      const [pdfUrl] = await Promise.all([
        generateAndUploadOrderPdf(createdOrder, settings, lang, idempotencyKey),
      ]);
      if (pdfUrl) {
        createdOrder.pdf_report_url = pdfUrl;
      }

      const waMsg = buildCheckoutCustomerWhatsAppMessage(createdOrder, settings?.general.storeName, lang);
      const waUrl = buildWhatsAppLink(whatsappNumber, waMsg);

      try {
        window.sessionStorage.removeItem('2bs_checkout_idem_v1');
      } catch {
        // ignore
      }
      clearCart();
      await refreshStore(true);
      onOrderCreated(createdOrder, waUrl);
      showToast(t('whatsappOpenHint'), 'info');
      navigate(`/order-confirmation/${encodeURIComponent(createdOrder.order_number)}`);
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : 'Checkout failed.', lang), 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noPaymentEnabled) {
      showToast(
        lang === 'ar'
          ? 'استقبال الطلبات عبر واتساب متوقف مؤقتًا. يرجى التواصل مع خدمة العملاء.'
          : 'WhatsApp ordering is temporarily unavailable.',
        'error'
      );
      return;
    }
    if (!customerName.trim()) {
      showToast(lang === 'ar' ? 'يرجى إدخال الاسم بالكامل.' : 'Please enter your full name.', 'error');
      return;
    }
    const normalizedPhoneDigits = toAsciiDigits(phone).replace(/\D/g, '');
    if (normalizedPhoneDigits.length < 8) {
      showToast(lang === 'ar' ? 'يرجى إدخال رقم هاتف صحيح.' : 'Please enter a valid phone number.', 'error');
      return;
    }
    if (!governorate.trim() || !city.trim() || !address.trim()) {
      showToast(
        lang === 'ar'
          ? 'يرجى إدخال المحافظة والمدينة والعنوان التفصيلي.'
          : 'Please complete governorate, city, and street address.',
        'error'
      );
      return;
    }

    openWhatsappNotice({
      totalAmount: grandTotal,
      paymentPlan,
      hasVoiceProduct: cartHasVoiceProduct,
      confirmLabel: t('customNoticeConfirmOrder'),
      onConfirm: () => {
        void submitOrder();
      },
    });
  };

  const inputClass =
    'w-full min-h-[46px] px-3.5 rounded-none bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors';

  const totalItemCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <div className="store-container py-6 sm:py-10 lg:py-12 pb-16">
      <div className="pb-5 sm:pb-6 border-b border-neutral-200 mb-6 sm:mb-8">
        <div className="flex items-center gap-2.5 mb-2">
          <img
            src={safeImageSrc(settings?.general.logoUrl) || '/assets/aistudio/image_e5ac2ea5.png'}
            alt={`${settings?.general.storeName || '2b SAYS'} logo`}
            width={24}
            height={30}
            className="w-6 h-[30px] object-contain bg-[#F3F0EE] ring-1 ring-neutral-900/10 shrink-0"
          />
          <p className="text-[10px] font-mono tracking-[0.2em] text-neutral-500">
            {settings?.general.storeName || '2b SAYS'} · {lang === 'ar' ? 'إتمام الطلب' : 'CHECKOUT'}
          </p>
        </div>
        <h1 className="font-display fluid-page-title font-normal text-[#111111] tracking-tight mt-1">{t('checkoutTitle')}</h1>
        <p className="text-xs sm:text-sm text-neutral-500 mt-1">{t('checkoutSub')}</p>
      </div>

      {/* Mobile Collapsible Order Summary Accordion (Immediate total visibility at top of checkout) */}
      <div className="lg:hidden mb-6 border border-neutral-200 bg-[#F7F8FA]">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen((v) => !v)}
          aria-expanded={mobileSummaryOpen}
          className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-start cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <ShoppingBag className="w-4 h-4 text-[#111111] shrink-0" strokeWidth={1.6} />
            <span className="text-xs font-semibold text-[#111111] truncate">
              {t('orderSummaryTitle')} ({totalItemCount})
            </span>
            <ChevronDown
              className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform duration-200 ${
                mobileSummaryOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
          <span className="font-editorial text-base font-semibold text-[#111111] tabular-nums shrink-0">
            {grandTotal.toLocaleString()} {t('currency')}
          </span>
        </button>

        {mobileSummaryOpen && (
          <div className="px-4 pb-4 pt-1 border-t border-neutral-200 space-y-3 bg-white">
            <div className="divide-y divide-neutral-200 max-h-60 overflow-y-auto">
              {cart.map((item) => (
                <div key={`mob-${item.productId}-${item.variantLabel || 'def'}`} className="py-2.5 flex items-center gap-3">
                  <MatchedProductThumb
                    src={item.image}
                    alt={item.name}
                    className="w-12 h-12 p-1 rounded-none border border-black/[0.06] overflow-hidden shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-[#111111] truncate">{item.name}</p>
                    <p className="text-[11px] text-neutral-500 tabular-nums">
                      {t('qtyShort')} {item.quantity} {item.variantLabel ? `/ ${item.variantLabel}` : ''}
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-[#111111] tabular-nums shrink-0">
                    {(item.unitPrice * item.quantity).toLocaleString()} {t('currency')}
                  </p>
                </div>
              ))}
            </div>
            <div className="pt-2.5 border-t border-neutral-200 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-neutral-600">
                <span>{t('shippingLabel')} ({getGovernorateLabel(governorate, lang)})</span>
                <span className="font-medium text-[#111111]">
                  {shippingCost === 0 ? t('freeLabel') : `${shippingCost.toLocaleString()} ${t('currency')}`}
                </span>
              </div>
              <div className="flex justify-between text-[var(--brand-accent)] font-medium">
                <span>{paymentPlan === 'full_100' ? t('paymentPlanFullTitle') : t('customNoticeDepositLabel')}</span>
                <span>{amountDueNow.toLocaleString()} {t('currency')}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="grid lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
        {/* Left: Customer & Payment */}
        <div className="lg:col-span-7 space-y-6 sm:space-y-8 min-w-0">
          {/* Customer Details */}
          <section className="p-4 sm:p-6 lg:p-7 rounded-none border border-neutral-200 bg-white space-y-5">
            <h2 className="text-xs uppercase tracking-[0.18em] font-semibold text-[#111111]">{t('step1Title')}</h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('fullNameLabel')}</label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t('fullNamePlaceholder')}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('phoneLabel')}</label>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01xxxxxxxxx"
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('whatsappLabel')}</label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder={t('whatsappPlaceholder')}
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('governorateLabel')}</label>
                <select
                  value={governorate}
                  onChange={(e) => setGovernorate(e.target.value)}
                  className={inputClass}
                >
                  {governorates.map((gov) => (
                    <option key={gov} value={gov}>
                      {getGovernorateLabel(gov, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('cityLabel')}</label>
                <input
                  type="text"
                  required
                  autoComplete="address-level2"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={t('cityPlaceholder')}
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('addressLabel')}</label>
                <input
                  type="text"
                  required
                  autoComplete="street-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={t('addressPlaceholder')}
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('notesLabel')}</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('notesPlaceholder')}
                  className="w-full p-3.5 rounded-none bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors"
                />
              </div>
            </div>
          </section>

          {/* WhatsApp Confirmation & Payment Plan */}
          <section className="p-4 sm:p-6 lg:p-7 rounded-none border border-neutral-200 bg-white space-y-5">
            <h2 className="text-xs uppercase tracking-[0.18em] font-semibold text-[#111111]">{t('step2Title')}</h2>

            {whatsappEnabled ? (
              <div className="p-4 sm:p-5 rounded-none bg-[#F7F8FA] border border-[#111111] flex items-start gap-3.5">
                <div className="w-10 h-10 bg-[#111111] text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" strokeWidth={1.6} />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-sm text-[#111111]">{t('whatsappMethodTitle')}</p>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {t('whatsappMethodDesc')}
                  </p>
                  <p dir="ltr" className="text-xs font-mono font-semibold text-[#111111] pt-0.5 tabular-nums inline-block">
                    WhatsApp: {settings?.general.phone || settings?.payment.whatsappNumber || '01554941515'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 border border-amber-200 bg-amber-50 text-xs text-amber-800">
                {lang === 'ar'
                  ? 'الطلب عبر واتساب متوقف مؤقتًا من إعدادات المتجر.'
                  : 'WhatsApp ordering is currently paused in Store Settings.'}
              </div>
            )}

            {/* Payment Plan Selector */}
            <div className="pt-5 border-t border-neutral-200 space-y-3">
              <div>
                <p className="text-xs font-semibold text-[#111111]">{t('paymentPlanTitle')}</p>
                <p className="text-[11px] text-neutral-500 mt-0.5">{t('checkoutPaymentPlanNote')}</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 tabular-nums">
                <button
                  type="button"
                  onClick={() => setPaymentPlan('deposit_50')}
                  className={`p-4 rounded-none border text-start transition-colors cursor-pointer space-y-1.5 ${
                    paymentPlan === 'deposit_50'
                      ? 'border-[#111111] bg-[#F7F8FA]'
                      : 'border-neutral-200 bg-white hover:border-neutral-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#111111]">
                      {t('paymentPlanDepositTitle')}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[#111111]">50%</span>
                  </div>
                  <p className="text-xs text-neutral-500">{t('paymentPlanDepositSub')}</p>
                  <p className="text-sm font-semibold text-[#111111] pt-1">
                    {depositAmount.toLocaleString()} {t('currency')}{' '}
                    <span className="text-[11px] font-normal text-neutral-500">
                      (+{remainingDepositBalance.toLocaleString()} {t('currency')})
                    </span>
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentPlan('full_100')}
                  className={`p-4 rounded-none border text-start transition-colors cursor-pointer space-y-1.5 ${
                    paymentPlan === 'full_100'
                      ? 'border-[#111111] bg-[#F7F8FA]'
                      : 'border-neutral-200 bg-white hover:border-neutral-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#111111]">
                      {t('paymentPlanFullTitle')}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[var(--brand-accent)]">100%</span>
                  </div>
                  <p className="text-xs text-neutral-500">{t('paymentPlanFullSub')}</p>
                  <p className="text-sm font-semibold text-[#111111] pt-1">
                    {grandTotal.toLocaleString()} {t('currency')}
                  </p>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 p-4 sm:p-6 lg:p-7 rounded-none border border-neutral-200 bg-[#F7F8FA] space-y-5 lg:sticky lg:top-24 min-w-0">
          <h2 className="text-xs uppercase tracking-[0.18em] font-semibold text-[#111111]">{t('orderSummaryTitle')}</h2>

          <div className="divide-y divide-neutral-200 max-h-80 overflow-y-auto pe-1">
            {cart.map((item) => (
              <div key={`${item.productId}-${item.variantLabel || 'def'}`} className="py-3.5 flex items-center gap-3">
                <MatchedProductThumb
                  src={item.image}
                  alt={item.name}
                  className="w-14 h-14 p-1 rounded-none border border-black/[0.06] overflow-hidden shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#111111] truncate">{item.name}</p>
                  <p className="text-xs text-neutral-500 tabular-nums">
                    {t('qtyShort')} {item.quantity} {item.variantLabel ? `/ ${item.variantLabel}` : ''}
                  </p>
                </div>
                <p className="text-sm font-semibold text-[#111111] tabular-nums shrink-0">
                  {(item.unitPrice * item.quantity).toLocaleString()} {t('currency')}
                </p>
              </div>
            ))}
          </div>

          {/* Coupon Input */}
          <div className="pt-4 border-t border-neutral-200">
            <label className="block text-xs font-medium text-neutral-600 mb-1.5">{t('discountCouponLabel')}</label>
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Tag className="w-3.5 h-3.5 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder={t('couponPlaceholder')}
                  className="w-full min-h-[46px] ps-9 pe-3 rounded-none bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] uppercase focus:outline-none focus:border-[#111111]"
                />
              </div>
              <button
                type="button"
                disabled={couponLoading}
                onClick={handleApplyCoupon}
                className="min-h-[46px] px-4 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-[11px] uppercase tracking-[0.14em] font-medium cursor-pointer shrink-0 transition-colors"
              >
                {couponLoading ? '...' : t('applyCoupon')}
              </button>
            </div>
            {appliedCoupon && (
              <div className="mt-2 flex items-center justify-between text-xs text-emerald-700 font-medium">
                <span>
                  {t('appliedCouponText')} {appliedCoupon.code}
                </span>
                <button type="button" onClick={() => setAppliedCoupon(null)} className="min-h-[32px] underline text-neutral-500 cursor-pointer">
                  {t('removeBtn')}
                </button>
              </div>
            )}
          </div>

          {/* Totals */}
          <div className="pt-4 border-t border-neutral-200 space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-neutral-600">
              <span>{t('productsSubtotal')}</span>
              <span className="font-medium text-[#111111]">
                {cartSubtotal.toLocaleString()} {t('currency')}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>{t('couponDiscount')}</span>
                <span>
                  -{discountAmount.toLocaleString()} {t('currency')}
                </span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600">
              <span>
                {t('shippingLabel')} ({getGovernorateLabel(governorate, lang)})
              </span>
              <span className="font-medium text-[#111111]">
                {shippingCost === 0 ? t('freeLabel') : `${shippingCost.toLocaleString()} ${t('currency')}`}
              </span>
            </div>
            <div className="pt-3 border-t border-neutral-200 flex justify-between items-baseline">
              <span className="text-xs uppercase tracking-[0.14em] font-semibold text-[#111111]">{t('totalAmountLabel')}</span>
              <span className="font-editorial font-medium text-2xl text-[#111111]">
                {grandTotal.toLocaleString()} {t('currency')}
              </span>
            </div>
          </div>

          {/* Deposit & Voice Eligibility Note */}
          <div className="p-4 rounded-none bg-white border border-neutral-200 space-y-3">
            <div className="flex items-start gap-2.5">
              {cartHasVoiceProduct ? (
                <Mic className="w-4 h-4 text-[var(--brand-accent)] shrink-0 mt-0.5" strokeWidth={1.6} />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[var(--brand-accent)] shrink-0 mt-0.5" strokeWidth={1.6} />
              )}
              <div>
                <p className="text-xs font-semibold text-[#111111]">
                  {cartHasVoiceProduct ? t('checkoutDepositTitle') : t('checkoutDepositTitleNoVoice')}
                </p>
                <p className="text-[11px] text-neutral-600 mt-0.5 leading-relaxed">
                  {cartHasVoiceProduct ? t('checkoutDepositSub') : t('checkoutDepositSubNoVoice')}
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-neutral-200 grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div>
                <p className="text-[10px] font-medium text-[var(--brand-accent)]">
                  {paymentPlan === 'full_100' ? t('paymentPlanFullTitle') : t('customNoticeDepositLabel')}
                </p>
                <p className="font-semibold text-sm text-[#111111] mt-0.5">
                  {amountDueNow.toLocaleString()} {t('currency')}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-neutral-500">{t('customNoticeRemainingLabel')}</p>
                <p className="font-semibold text-sm text-[#111111] mt-0.5">
                  {remainingAmount === 0
                    ? t('remainingOnDeliveryZero')
                    : `${remainingAmount.toLocaleString()} ${t('currency')}`}
                </p>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || noPaymentEnabled}
            className="w-full min-h-[48px] py-3.5 px-6 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-xs uppercase tracking-[0.16em] font-medium text-white cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-studio"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{submitting ? t('processingOrder') : t('submitWhatsappOrder')}</span>
          </button>

          <div className="flex items-center justify-center gap-2 text-xs text-neutral-500">
            <ShieldCheck className="w-4 h-4 text-neutral-400" strokeWidth={1.5} />
            <span>{t('serverVerifiedNote')}</span>
          </div>
        </aside>
      </form>
    </div>
  );
}
