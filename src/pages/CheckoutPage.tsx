import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, CreditCard, ExternalLink, Image as ImageIcon, Loader2, MessageCircle, Mic, ShieldCheck, ShoppingBag, Tag, Upload, X, ZoomIn } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { MatchedProductThumb } from '../components/MatchedProductThumb';
import { getGovernorateLabel } from '../i18n';
import { buildCheckoutCustomerWhatsAppMessage, buildWhatsAppLink } from '../utils/whatsappMessaging';
import { compressTransferProofImage, formatFileSize } from '../utils/imageCompress';
import { safeExternalHref, safeImageSrc } from '../utils/urlSafety';
import type { Order, PaymentMethod, PaymentPlan } from '../types';

export function CheckoutPage({ onOrderCreated }: { onOrderCreated: (order: Order, whatsappUrl?: string) => void }) {
  const { cart, cartSubtotal, settings, route, clearCart, refreshStore, showToast, navigate, lang, t, openWhatsappNotice } = useStore();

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

  const requestedMethod = useMemo(() => {
    const qs = route.split('?')[1] || '';
    return new URLSearchParams(qs).get('method');
  }, [route]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() => {
    if (requestedMethod === 'whatsapp' && settings?.payment.whatsappEnabled !== false) {
      return 'whatsapp';
    }
    return settings?.payment.instapayEnabled !== false ? 'instapay' : 'whatsapp';
  });
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>('deposit_50');
  const [transactionRef, setTransactionRef] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofStats, setProofStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
    savingsPercent: number;
  } | null>(null);
  const [proofPreviewOpen, setProofPreviewOpen] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const instapayEnabled = settings?.payment.instapayEnabled !== false;
  const whatsappEnabled = settings?.payment.whatsappEnabled !== false;
  const noPaymentEnabled = !instapayEnabled && !whatsappEnabled;

  useEffect(() => {
    if (!proofPreviewOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProofPreviewOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [proofPreviewOpen]);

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

  useEffect(() => {
    if (paymentMethod === 'instapay' && !instapayEnabled && whatsappEnabled) {
      setPaymentMethod('whatsapp');
    } else if (paymentMethod === 'whatsapp' && !whatsappEnabled && instapayEnabled) {
      setPaymentMethod('instapay');
    }
  }, [instapayEnabled, whatsappEnabled, paymentMethod]);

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

  const instapayNumber = settings?.payment.instapayNumber || '01554941515';
  const instapayOwner = settings?.payment.instapayAccountName || 'أحمد';
  const instapayHandle = settings?.payment.instapayHandle || 'alii27.9@instapay';
  const rawInstapayLink = settings?.payment.instapayLink || 'https://ipn.eg/S/alii27.9/instapay/2xMzRS';
  const safeInstapayLink =
    safeExternalHref(rawInstapayLink) || 'https://ipn.eg/S/alii27.9/instapay/2xMzRS';
  const rawInstapayQrUrl =
    settings?.payment.instapayQrUrl || '/assets/aistudio/photo_2026-11-29_12-15-59_3f97bcb6.jpg';
  const safeInstapayQrUrl =
    safeImageSrc(rawInstapayQrUrl) || '/assets/aistudio/photo_2026-11-29_12-15-59_3f97bcb6.jpg';
  const whatsappNumber = (settings?.payment.whatsappNumber || settings?.general.whatsapp || '201554941515').replace(/\D/g, '');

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
      showToast(err instanceof Error ? err.message : 'Coupon error', 'error');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const fd = new FormData();
      let originalBytes = file.size;
      let compressedBytes = file.size;
      let savingsPercent = 0;

      if (isPdf) {
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(lang === 'ar' ? 'حجم ملف PDF يجب ألا يتجاوز 5 ميجابايت.' : 'PDF receipt exceeds 5MB limit.');
        }
        fd.append('file', file, file.name);
      } else {
        const compressed = await compressTransferProofImage(file, {
          maxDimension: 1400,
          targetMaxBytes: 220 * 1024,
          maxInputBytes: 25 * 1024 * 1024,
        });
        originalBytes = compressed.originalBytes;
        compressedBytes = compressed.compressedBytes;
        savingsPercent = compressed.savingsPercent;
        fd.append('file', compressed.file, compressed.file.name);
      }

      const res = await apiFetch('/api/store/upload-proof', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setProofUrl(data.url);
      setProofStats({ originalBytes, compressedBytes, savingsPercent });
      showToast(
        isPdf
          ? lang === 'ar'
            ? `تم رفع إيصال التحويل (PDF) بنجاح (${formatFileSize(compressedBytes, lang)}).`
            : `PDF receipt uploaded (${formatFileSize(compressedBytes, lang)}).`
          : lang === 'ar'
          ? `تم ضغط ورفع صورة التحويل بنجاح (${formatFileSize(compressedBytes, lang)}).`
          : `Receipt compressed & uploaded (${formatFileSize(compressedBytes, lang)}).`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذر رفع الإيصال، يرجى المحاولة بملف آخر.'
          : 'Unable to upload receipt.',
        'error'
      );
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(instapayNumber);
      setCopiedNumber(true);
      showToast(t('numberCopiedToast'));
      setTimeout(() => setCopiedNumber(false), 2500);
    } catch {
      showToast(`${t('copyManuallyToast')} ${instapayNumber}`, 'info');
    }
  };

  const handleCopyHandle = async () => {
    try {
      await navigator.clipboard.writeText(instapayHandle);
      setCopiedHandle(true);
      showToast(t('instapayHandleCopiedToast'));
      setTimeout(() => setCopiedHandle(false), 2500);
    } catch {
      showToast(`${t('copyManuallyToast')} ${instapayHandle}`, 'info');
    }
  };

  const submitOrder = async () => {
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
          paymentMethod,
          paymentPlan,
          transactionRef: transactionRef.trim() || null,
          paymentProofUrl: proofUrl || null,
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

      const waMsg = buildCheckoutCustomerWhatsAppMessage(createdOrder, settings?.general.storeName);
      const waUrl = buildWhatsAppLink(whatsappNumber, waMsg);

      try {
        window.sessionStorage.removeItem('2bs_checkout_idem_v1');
      } catch {
        // ignore
      }
      clearCart();
      await refreshStore();
      onOrderCreated(createdOrder, waUrl);
      if (paymentMethod === 'whatsapp') {
        showToast(t('whatsappOpenHint'), 'info');
      }
      navigate(`/order-confirmation/${encodeURIComponent(createdOrder.order_number)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Checkout failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noPaymentEnabled) {
      showToast(
        lang === 'ar'
          ? 'طرق الدفع غير مفعلة حاليًا. يرجى التواصل مع خدمة العملاء.'
          : 'Checkout payment methods are temporarily unavailable.',
        'error'
      );
      return;
    }
    if (uploadingProof) {
      showToast(
        lang === 'ar' ? 'انتظر لحظة حتى يكتمل رفع صورة التحويل...' : 'Please wait for the receipt upload to finish...',
        'info'
      );
      return;
    }
    if (paymentMethod === 'instapay' && !transactionRef.trim() && !proofUrl) {
      showToast(t('enterInstapayRefError'), 'error');
      return;
    }

    if (paymentMethod === 'whatsapp') {
      openWhatsappNotice({
        totalAmount: grandTotal,
        paymentPlan,
        confirmLabel: t('customNoticeConfirmOrder'),
        onConfirm: () => {
          void submitOrder();
        },
      });
      return;
    }

    await submitOrder();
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
            {settings?.general.storeName || '2b SAYS'} · CHECKOUT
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

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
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

          {/* Payment Method Selection */}
          <section className="p-4 sm:p-6 lg:p-7 rounded-none border border-neutral-200 bg-white space-y-5">
            <h2 className="text-xs uppercase tracking-[0.18em] font-semibold text-[#111111]">{t('step2Title')}</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              {instapayEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('instapay')}
                  className={`p-4 min-h-[60px] rounded-none border text-start transition-colors cursor-pointer flex items-start gap-3 ${
                    paymentMethod === 'instapay'
                      ? 'border-[#111111] bg-[#F7F8FA]'
                      : 'border-neutral-200 bg-white hover:border-neutral-400'
                  }`}
                >
                  <CreditCard className="w-4 h-4 text-[#111111] mt-0.5 shrink-0" strokeWidth={1.5} />
                  <div>
                    <p className="font-semibold text-sm text-[#111111]">{t('instapayTitle')}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{t('instapaySub')}</p>
                  </div>
                </button>
              )}

              {whatsappEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('whatsapp')}
                  className={`p-4 rounded-none border text-start transition-colors cursor-pointer flex items-start gap-3 ${
                    paymentMethod === 'whatsapp'
                      ? 'border-[#111111] bg-[#F7F8FA]'
                      : 'border-neutral-200 bg-white hover:border-neutral-400'
                  }`}
                >
                  <MessageCircle className="w-4 h-4 text-[#111111] mt-0.5 shrink-0" strokeWidth={1.5} />
                  <div>
                    <p className="font-semibold text-sm text-[#111111]">{t('whatsappOrderTitle')}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{t('whatsappOrderSub')}</p>
                  </div>
                </button>
              )}
            </div>
            {noPaymentEnabled && (
              <div className="p-4 border border-amber-200 bg-amber-50 text-xs text-amber-800">
                {lang === 'ar'
                  ? 'لا توجد وسيلة دفع مفعّلة حاليًا من إعدادات المتجر.'
                  : 'No payment methods are currently enabled in Store Settings.'}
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

            {paymentMethod === 'instapay' && instapayEnabled && (
              <div className="p-4 sm:p-5 rounded-none bg-[#F7F8FA] text-[#111111] border border-neutral-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200">
                  <div className="space-y-1">
                    <p className="text-xs text-neutral-500">
                      {paymentPlan === 'full_100' ? t('paymentPlanFullTitle') : t('instapayDepositOption')}
                    </p>
                    <p className="font-editorial text-2xl font-medium text-[var(--brand-accent)] tabular-nums">
                      {amountDueNow.toLocaleString()} {t('currency')}
                    </p>
                    <p className="text-[11px] text-neutral-500 tabular-nums">
                      {paymentPlan === 'full_100'
                        ? `${t('customNoticeRemainingLabel')}: ${t('remainingOnDeliveryZero')}`
                        : `${t('instapayFullTotalOption')}: ${grandTotal.toLocaleString()} ${t('currency')}`}
                    </p>
                  </div>
                  <div className="text-start sm:text-end">
                    <p className="text-xs text-neutral-500">{t('accountHolderLabel')}</p>
                    <p className="font-semibold text-base text-[#111111] mt-0.5">{instapayOwner}</p>
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 rounded-none bg-white border border-neutral-200 space-y-4">
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                    <div className="bg-[#F7F8FA] p-2.5 border border-neutral-200 shrink-0">
                      <img
                        src={safeInstapayQrUrl}
                        alt="InstaPay QR Code"
                        className="w-32 h-32 sm:w-40 sm:h-40 object-contain"
                      />
                    </div>

                    <div className="flex-1 w-full min-w-0 space-y-3 text-center sm:text-start">
                      <div>
                        <p className="text-xs font-semibold text-[#111111]">{t('instapayScanOrOpen')}</p>
                        <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">{t('instapayQrHint')}</p>
                      </div>

                      <a
                        href={safeInstapayLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-xs font-medium text-white transition-colors"
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>{t('instapayOpenLinkBtn')}</span>
                      </a>

                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F7F8FA] border border-neutral-200 text-start">
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] text-neutral-500">{t('instapayHandleLabel')}</p>
                          <p dir="ltr" className="font-mono text-xs sm:text-sm font-medium text-[#111111] truncate mt-0.5">
                            {instapayHandle}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyHandle}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-none bg-white border border-neutral-300 hover:border-[#111111] text-[11px] font-medium text-[#111111] cursor-pointer shrink-0 transition-colors"
                        >
                          {copiedHandle ? <Check className="w-3.5 h-3.5 text-[#0891B2]" /> : <Copy className="w-3.5 h-3.5 text-neutral-500" />}
                          <span>{copiedHandle ? t('copied') : t('instapayCopyHandleBtn')}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-neutral-200">
                    <div className="min-w-0">
                      <p className="text-xs text-neutral-500">{t('instapayNumberLabel')}</p>
                      <p dir="ltr" className="font-mono text-base sm:text-lg font-medium tracking-wider text-[#111111] tabular-nums mt-0.5">
                        {instapayNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyNumber}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-xs font-medium text-white cursor-pointer shrink-0 transition-colors"
                    >
                      {copiedNumber ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedNumber ? t('copied') : t('copyNumber')}</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-neutral-600 leading-relaxed break-words">
                  {paymentPlan === 'full_100' ? t('instapayFullHint') : t('instapayDepositHint')} (
                  <strong className="text-[#111111]">
                    {instapayHandle} / {instapayNumber} / {instapayOwner}
                  </strong>
                  )
                </p>

                <div className="grid sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                      {t('transactionRefLabel')}
                    </label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="IPN-482910"
                      className="w-full min-h-[46px] px-3 rounded-none bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                      {t('uploadProofLabel')}
                    </label>
                    <label
                      className={`min-h-[46px] px-3 rounded-none bg-white border border-dashed text-xs font-medium text-[#111111] flex items-center justify-center gap-2 transition-colors ${
                        uploadingProof
                          ? 'border-neutral-300 opacity-70 cursor-wait'
                          : 'border-neutral-400 hover:border-[#111111] cursor-pointer'
                      }`}
                    >
                      {uploadingProof ? (
                        <Loader2 className="w-4 h-4 text-[var(--brand-accent)] animate-spin shrink-0" />
                      ) : (
                        <Upload className="w-4 h-4 text-neutral-500 shrink-0" />
                      )}
                      <span className="truncate">
                        {uploadingProof
                          ? lang === 'ar'
                            ? 'جاري ضغط ورفع الصورة...'
                            : 'Compressing & uploading...'
                          : proofUrl
                          ? lang === 'ar'
                            ? 'تغيير صورة التحويل'
                            : 'Replace Receipt Image'
                          : t('chooseImage')}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                        disabled={uploadingProof}
                        className="hidden"
                        onChange={handleProofUpload}
                      />
                    </label>
                    <p className="text-[10.5px] text-neutral-500 mt-1">
                      {lang === 'ar'
                        ? 'يدعم صور JPG / PNG / WEBP وملفات PDF حتى 5 ميجابايت.'
                        : 'Supports JPG, PNG, WEBP images and PDF receipts up to 5MB.'}
                    </p>
                  </div>
                </div>

                {proofUrl && (
                  <div className="flex items-center gap-3 p-3 bg-white border border-emerald-200">
                    {proofUrl.split('?')[0].toLowerCase().endsWith('.pdf') || proofUrl.startsWith('data:application/pdf') ? (
                      <a
                        href={proofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-16 h-16 bg-[#F7F8FA] border border-neutral-200 flex flex-col items-center justify-center shrink-0 text-[10px] font-bold text-[#111111]"
                      >
                        <span>PDF</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setProofPreviewOpen(true)}
                        className="relative w-16 h-16 bg-[#F7F8FA] border border-neutral-200 overflow-hidden shrink-0 group cursor-pointer"
                        title={lang === 'ar' ? 'اضغط للتكبير' : 'Click to zoom'}
                      >
                        <img src={proofUrl} alt="Transfer proof" className="w-full h-full object-contain" />
                        <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <ZoomIn className="w-4 h-4" />
                        </span>
                      </button>
                    )}
                    <div className="flex-1 min-w-0 text-xs space-y-1">
                      <p className="font-semibold text-emerald-700 flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('proofAttached')}</span>
                      </p>
                      {proofStats && (
                        <p className="text-[11px] text-neutral-500 tabular-nums">
                          {proofStats.savingsPercent > 5
                            ? lang === 'ar'
                              ? `تم تقليل الحجم تلقائياً: ${formatFileSize(proofStats.originalBytes, lang)} ← ${formatFileSize(proofStats.compressedBytes, lang)} (وفرنا ${proofStats.savingsPercent}%)`
                              : `Auto-optimized: ${formatFileSize(proofStats.originalBytes, lang)} → ${formatFileSize(proofStats.compressedBytes, lang)} (-${proofStats.savingsPercent}%)`
                            : lang === 'ar'
                            ? `الحجم النهائي: ${formatFileSize(proofStats.compressedBytes, lang)}`
                            : `Final size: ${formatFileSize(proofStats.compressedBytes, lang)}`}
                        </p>
                      )}
                      <div className="flex items-center gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setProofPreviewOpen(true)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#111111] hover:underline cursor-pointer"
                        >
                          <ImageIcon className="w-3 h-3" />
                          <span>{lang === 'ar' ? 'معاينة الإيصال' : 'Preview'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProofUrl('');
                            setProofStats(null);
                          }}
                          className="text-[11px] text-neutral-500 hover:text-[var(--brand-accent)] underline cursor-pointer"
                        >
                          {t('removeBtn')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'whatsapp' && whatsappEnabled && (
              <div className="p-5 rounded-none bg-[#F7F8FA] border border-neutral-200 space-y-2 text-sm text-neutral-700">
                <p className="font-semibold text-[#111111]">{t('whatsappMethodTitle')}</p>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {t('whatsappMethodDesc')} ({settings?.payment.whatsappNumber || settings?.general.phone || '01554941515'})
                </p>
              </div>
            )}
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

          {/* Custom Voice & 50% Deposit Note */}
          <div className="p-4 rounded-none bg-white border border-neutral-200 space-y-3">
            <div className="flex items-start gap-2.5">
              <Mic className="w-4 h-4 text-[var(--brand-accent)] shrink-0 mt-0.5" strokeWidth={1.6} />
              <div>
                <p className="text-xs font-semibold text-[#111111]">{t('checkoutDepositTitle')}</p>
                <p className="text-[11px] text-neutral-600 mt-0.5 leading-relaxed">{t('checkoutDepositSub')}</p>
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
            disabled={submitting || uploadingProof || noPaymentEnabled}
            className="w-full min-h-[48px] py-3.5 px-6 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-xs uppercase tracking-[0.16em] font-medium text-white cursor-pointer disabled:opacity-50 transition-studio"
          >
            {uploadingProof
              ? lang === 'ar'
                ? 'جاري رفع صورة التحويل...'
                : 'Uploading receipt...'
              : submitting
              ? t('processingOrder')
              : paymentMethod === 'instapay'
              ? t('submitInstapayOrder')
              : t('submitWhatsappOrder')}
          </button>

          <div className="flex items-center justify-center gap-2 text-xs text-neutral-500">
            <ShieldCheck className="w-4 h-4 text-neutral-400" strokeWidth={1.5} />
            <span>{t('serverVerifiedNote')}</span>
          </div>
        </aside>
      </form>

      {/* In-App Full Receipt Preview Lightbox */}
      {proofPreviewOpen && proofUrl && (
        <div
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setProofPreviewOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-w-2xl w-full bg-white border border-neutral-200 p-3 sm:p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200">
              <p className="text-xs font-semibold text-[#111111]">
                {lang === 'ar' ? 'معاينة صورة تحويل InstaPay' : 'InstaPay Transfer Receipt Preview'}
              </p>
              <button
                type="button"
                onClick={() => setProofPreviewOpen(false)}
                className="w-11 h-11 flex items-center justify-center border border-neutral-200 text-neutral-600 hover:text-[#111111] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[75dvh] overflow-auto bg-[#F7F8FA] flex items-center justify-center p-2">
              <img src={proofUrl} alt="InstaPay Transfer Proof" className="max-h-[70dvh] w-auto object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
