import React, { useEffect, useState } from 'react';
import {
  Box,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  MessageCircle,
  Package,
  PackageCheck,
  PackageSearch,
  Truck,
  Upload,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { ProductCard } from '../components/ProductCard';
import { MatchedProductThumb } from '../components/MatchedProductThumb';
import {
  getGovernorateLabel,
  getLocalizedCmsPage,
  getOrderStatusLabel,
  getPaymentStatusLabel,
  translateServerError,
} from '../i18n';
import { getPolicyFaqItems } from '../utils/seo';
import { buildCustomerFollowUpWhatsAppMessage, buildWhatsAppLink } from '../utils/whatsappMessaging';
import { orderHasVoiceProduct } from '../utils/productVoice';
import type { CmsPage, Order, OrderStatus } from '../types';

function getStudioTrackerStep(status: OrderStatus): number {
  switch (status) {
    case 'new':
    case 'pending_payment':
    case 'payment_pending_verification':
      return 0;
    case 'paid':
      return 1;
    case 'processing':
      return 2;
    case 'ready_for_shipping':
      return 3;
    case 'shipped':
    case 'out_for_delivery':
    case 'delivered':
      return 4;
    default:
      return -1;
  }
}

function getCustomerStudioHeadline(order: Order, lang: 'ar' | 'en'): { title: string; subtitle: string } {
  const isAr = lang === 'ar';
  switch (order.order_status) {
    case 'new':
      return {
        title: isAr ? 'تم استلام طلبك بنجاح' : 'Order Received',
        subtitle: isAr
          ? 'تم تسجيل طلبك في استوديو 2b SAYS وجارٍ مراجعة تفاصيله للتأكيد.'
          : 'Your order is recorded with 2b SAYS Studio and is being reviewed for confirmation.',
      };
    case 'pending_payment':
      return {
        title: isAr ? 'بانتظار تأكيد الدفع' : 'Awaiting Payment',
        subtitle: isAr
          ? 'بمجرد تأكيد الدفع ينتقل طلبك مباشرة إلى مرحلة التنفيذ في الاستوديو.'
          : 'Once payment is confirmed, your piece enters studio production immediately.',
      };
    case 'payment_pending_verification':
      return {
        title: isAr ? 'جارٍ مراجعة إيصال التحويل' : 'Verifying Transfer Receipt',
        subtitle: isAr
          ? 'استلمنا بيانات التحويل ويقوم فريقنا بمراجعتها الآن لاعتماد الطلب.'
          : 'We have received your transfer details and our team is verifying them now.',
      };
    case 'paid':
      return {
        title: isAr ? 'تم تأكيد طلبك' : 'Order Confirmed',
        subtitle: isAr
          ? 'تم اعتماد طلبك ودخل جدول التجهيز الخاص بالاستوديو.'
          : 'Your order is confirmed and scheduled into our studio queue.',
      };
    case 'processing':
      return {
        title: isAr ? 'جاري التنفيذ والتجهيز في الاستوديو' : 'In Studio Production',
        subtitle: isAr
          ? 'يعمل فريقنا حالياً على تجهيز قطعتك والاهتمام بكل تفصيلة فيها بدقة.'
          : 'Our artisans are actively crafting and inspecting every detail of your piece.',
      };
    case 'ready_for_shipping':
      return {
        title: isAr ? 'تم التجهيز والتغليف بنجاح' : 'Packed & Inspected',
        subtitle: isAr
          ? 'اجتاز طلبك الفحص النهائي وتم تغليفه بعناية استعداداً لتسليمه لشركة الشحن.'
          : 'Your order passed final inspection and is securely packed for carrier handover.',
      };
    case 'shipped':
    case 'out_for_delivery':
    case 'delivered':
      return {
        title: isAr ? 'تم التسليم لشركة الشحن' : 'Handed Over to Carrier',
        subtitle: isAr
          ? 'اكتملت جميع مراحل الاستوديو وتم تسليم طلبك لشركة الشحن بنجاح.'
          : 'All studio stages are complete and your order has been handed over to the carrier.',
      };
    default:
      return {
        title: getOrderStatusLabel(order.order_status, lang),
        subtitle: '',
      };
  }
}

function getCustomerTimelineStatusLabel(status: OrderStatus, lang: 'ar' | 'en'): string {
  if (status === 'out_for_delivery' || status === 'delivered') {
    return getOrderStatusLabel('shipped', lang);
  }
  return getOrderStatusLabel(status, lang);
}

export function TrackOrderPage() {
  const { lang, t, products, settings, route, showToast, openWhatsappNotice } = useStore();
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [replacementRef, setReplacementRef] = useState('');
  const [resubmittingProof, setResubmittingProof] = useState(false);

  const fetchOrder = async (ordNum: string, ph: string) => {
    if (!ordNum.trim() || !ph.trim()) return;
    setLoading(true);
    setError('');
    setOrder(null);
    try {
      const res = await apiFetch(
        `/api/store/orders/track/${encodeURIComponent(ordNum.trim())}?phone=${encodeURIComponent(ph.trim())}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order not found.');
      setOrder(data);
    } catch (err) {
      setError(translateServerError(err instanceof Error ? err.message : 'Unable to locate order.', lang));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const qOrder = qs.get('order') || '';
    const qPhone = qs.get('phone') || '';
    if (qOrder) setOrderNumber(qOrder);
    if (qPhone) setPhone(qPhone);
    if (qOrder && qPhone) {
      fetchOrder(qOrder, qPhone);
    }
  }, [route]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetchOrder(orderNumber, phone);
  };

  const handleCopyTrackingCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      showToast(t('trackCodeCopied'));
      setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      showToast(code, 'info');
    }
  };

  const handleReplacementProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !order) return;
    setResubmittingProof(true);
    try {
      const fd = new FormData();
      fd.append('file', file, file.name);
      const upRes = await apiFetch('/api/store/upload-proof', { method: 'POST', body: fd });
      const upData = await upRes.json();
      if (!upRes.ok) throw new Error(upData.error || 'Upload failed.');

      const subRes = await apiFetch(`/api/store/orders/${encodeURIComponent(order.order_number)}/payment-proof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.trim() || order.phone,
          paymentProofUrl: upData.url,
          transactionRef: replacementRef.trim() || undefined,
        }),
      });
      const subData = await subRes.json();
      if (!subRes.ok) throw new Error(subData.error || 'Unable to submit replacement proof.');
      setOrder(subData.order || subData);
      setReplacementRef('');
      showToast(
        lang === 'ar'
          ? 'تم رفع إيصال الدفع البديل وإرساله للمراجعة بنجاح.'
          : 'Replacement payment proof uploaded and submitted for review.'
      );
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : 'Unable to upload proof.', lang), 'error');
    } finally {
      setResubmittingProof(false);
      e.target.value = '';
    }
  };

  const whatsappClean = (settings?.payment.whatsappNumber || '201554941515')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, '');
  const stepIndex = order ? getStudioTrackerStep(order.order_status) : -1;
  const isCancelled = Boolean(order && ['cancelled', 'refunded'].includes(order.order_status));
  const isHandedOverToCarrier = Boolean(
    order && ['shipped', 'out_for_delivery', 'delivered'].includes(order.order_status)
  );
  const cleanTrackingCode = String(order?.tracking_code || '').trim();
  const cleanCarrier = String(order?.shipping_carrier || '').trim();
  const cleanTrackingNote = String(order?.tracking_note || '').trim();
  const headline = order ? getCustomerStudioHeadline(order, lang) : null;

  const steps = [
    { idx: 0, num: '01', label: t('trackStepReceived'), icon: ClipboardCheck },
    { idx: 1, num: '02', label: t('trackStepConfirmed'), icon: CheckCircle2 },
    { idx: 2, num: '03', label: t('trackStepProcessing'), icon: Box },
    { idx: 3, num: '04', label: t('trackStepPrepared'), icon: PackageCheck },
    { idx: 4, num: '05', label: t('trackStepShipped'), icon: Truck },
  ];

  // Collapse duplicate/internal post-handover events so the customer sees a clean studio log
  const visibleTimelineEvents = (() => {
    if (!order?.tracking_events || order.tracking_events.length === 0) return [];
    const seenHandover = { done: false };
    return order.tracking_events.filter((ev) => {
      if (ev.status === 'out_for_delivery' || ev.status === 'delivered') {
        if (seenHandover.done) return false;
        seenHandover.done = true;
        return !order.tracking_events?.some((other) => other.status === 'shipped');
      }
      if (ev.status === 'shipped') {
        seenHandover.done = true;
      }
      return true;
    });
  })();

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-8 sm:py-14 space-y-6">
      {/* Lookup Card */}
      <div className="p-4 sm:p-7 lg:p-8 rounded-none border border-neutral-200 bg-white space-y-5 sm:space-y-6">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-none bg-[#111111] text-white flex items-center justify-center shrink-0">
            <PackageSearch className="w-4 h-4" strokeWidth={1.6} />
          </div>
          <div className="min-w-0">
            <h1 className="font-display fluid-page-title font-normal text-[#111111]">{t('trackTitle')}</h1>
            <p className="text-xs text-neutral-500 mt-0.5">{t('trackSub')}</p>
          </div>
        </div>

        <form onSubmit={handleLookup} className="grid sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder={t('orderIdPlaceholder')}
            className="sm:col-span-5 min-h-[46px] px-3.5 rounded-none bg-white border border-neutral-300 text-base sm:text-sm font-mono text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111]"
          />
          <input
            type="tel"
            inputMode="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('phonePlaceholder')}
            className="sm:col-span-4 min-h-[46px] px-3.5 rounded-none bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 tabular-nums focus:outline-none focus:border-[#111111]"
          />
          <button
            type="submit"
            disabled={loading}
            className="sm:col-span-3 min-h-[46px] px-4 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-xs tracking-[0.06em] font-medium disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap"
          >
            {loading ? t('checkingStatus') : t('checkStatusBtn')}
          </button>
        </form>

        {error && <p className="text-sm text-red-600 font-medium">{error}</p>}
      </div>

      {/* Live Studio Tracking Dossier */}
      {order && headline && (
        <div className="p-4 sm:p-7 lg:p-8 rounded-none border border-neutral-200 bg-white space-y-7 sm:space-y-8">
          {/* Header Row */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 sm:pb-6 border-b border-neutral-200">
            <div className="space-y-1.5 max-w-xl">
              <div className="flex items-center flex-wrap gap-2 text-xs text-neutral-500">
                <span className="font-mono font-medium text-[#111111]">{order.order_number}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {t('trackOrderDateLabel')}: {order.created_at.slice(0, 10)}
                </span>
                {!isCancelled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-neutral-600">
                      {lang === 'ar' ? `المرحلة ${stepIndex + 1} من 5` : `Stage ${stepIndex + 1} of 5`}
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-2xl sm:text-[28px] font-normal text-[#111111] leading-snug">
                {headline.title}
              </h2>
              {headline.subtitle && <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">{headline.subtitle}</p>}
            </div>

            <div className="text-end tabular-nums shrink-0">
              <p className="text-xs text-neutral-500">{t('totalShortLabel')}</p>
              <p className="font-editorial text-xl sm:text-2xl font-medium text-[#111111] mt-0.5">
                {order.total_amount.toLocaleString()} {t('currency')}
              </p>
            </div>
          </div>

          {/* 5-Step Studio Progress Track */}
          {isCancelled ? (
            <div className="p-4 bg-red-50 border border-red-200 flex items-center gap-3 text-red-800">
              <XCircle className="w-5 h-5 shrink-0" />
              <span className="text-sm font-semibold">{getOrderStatusLabel(order.order_status, lang)}</span>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs font-medium text-neutral-500">{t('trackStudioBadge')}</p>

              {/* Desktop Horizontal Connected Stepper */}
              <div className="hidden sm:block pt-2 pb-1">
                <div className="relative">
                  {/* Connecting Track Line */}
                  <div className="absolute top-[22px] inset-x-[10%] h-[1px] bg-neutral-200" aria-hidden="true" />
                  <div
                    className="absolute top-[22px] start-[10%] h-[1.5px] bg-[#111111] transition-all duration-500"
                    style={{ width: `${Math.max(0, Math.min(4, stepIndex)) * 20}%` }}
                    aria-hidden="true"
                  />

                  <div className="grid grid-cols-5 gap-2 relative z-10">
                    {steps.map((step) => {
                      const Icon = step.icon;
                      const reached = stepIndex >= step.idx;
                      const isCurrent = stepIndex === step.idx;
                      const isFinalDone = step.idx === 4 && isHandedOverToCarrier;
                      return (
                        <div key={step.idx} className="flex flex-col items-center text-center gap-2.5">
                          <div
                            className={`w-11 h-11 rounded-none flex items-center justify-center border transition-all ${
                              isFinalDone
                                ? 'bg-[#111111] border-[#111111] text-white'
                                : isCurrent
                                ? 'bg-[var(--brand-accent)] border-[var(--brand-accent)] text-white'
                                : reached
                                ? 'bg-[#111111] border-[#111111] text-white'
                                : 'bg-white border-neutral-300 text-neutral-400'
                            }`}
                          >
                            {reached && !isCurrent && !isFinalDone ? (
                              <Check className="w-4 h-4" strokeWidth={2} />
                            ) : (
                              <Icon className="w-4 h-4" strokeWidth={1.6} />
                            )}
                          </div>
                          <div className="space-y-0.5 px-1">
                            <span className="block text-[10px] font-mono tabular-nums text-neutral-400">{step.num}</span>
                            <span
                              className={`block text-xs leading-snug ${
                                isCurrent || isFinalDone
                                  ? 'font-semibold text-[#111111]'
                                  : reached
                                  ? 'font-medium text-neutral-700'
                                  : 'font-normal text-neutral-400'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Mobile Vertical Editorial Stepper (Zero Squishing) */}
              <div className="sm:hidden space-y-0 border-s border-neutral-200 ms-4 ps-5">
                {steps.map((step) => {
                  const Icon = step.icon;
                  const reached = stepIndex >= step.idx;
                  const isCurrent = stepIndex === step.idx;
                  const isFinalDone = step.idx === 4 && isHandedOverToCarrier;
                  return (
                    <div key={step.idx} className="relative pb-5 last:pb-0 flex items-center justify-between gap-3">
                      <span
                        className={`w-8 h-8 -start-[37px] absolute flex items-center justify-center border ${
                          isFinalDone
                            ? 'bg-[#111111] border-[#111111] text-white'
                            : isCurrent
                            ? 'bg-[var(--brand-accent)] border-[var(--brand-accent)] text-white'
                            : reached
                            ? 'bg-[#111111] border-[#111111] text-white'
                            : 'bg-white border-neutral-300 text-neutral-400'
                        }`}
                      >
                        {reached && !isCurrent && !isFinalDone ? (
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        ) : (
                          <Icon className="w-3.5 h-3.5" strokeWidth={1.6} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`text-xs block ${
                            isCurrent || isFinalDone
                              ? 'font-semibold text-[#111111]'
                              : reached
                              ? 'font-medium text-neutral-700'
                              : 'text-neutral-400'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-neutral-400 shrink-0">{step.num}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Replacement Payment Proof Banner (Pre-Handover Only) */}
          {!isCancelled &&
            !isHandedOverToCarrier &&
            (order.payment_status === 'rejected' ||
              (order.payment_status === 'pending' && order.payment_method === 'instapay')) && (
              <div className="p-4 sm:p-5 border border-amber-300 bg-amber-50/70 space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-amber-950">
                    {order.payment_status === 'rejected'
                      ? lang === 'ar'
                        ? 'تم رفض إيصال التحويل السابق — يرجى رفع إيصال بديل واضح'
                        : 'Previous payment proof was rejected — please upload a replacement receipt'
                      : lang === 'ar'
                      ? 'بانتظار إثبات الدفع — ارفع صورة أو ملف إيصال التحويل'
                      : 'Awaiting payment proof — upload your transfer receipt'}
                  </p>
                  <p className="text-xs text-amber-900/80">
                    {lang === 'ar'
                      ? 'بمجرد الرفع ستتحول حالة الدفع إلى «قيد المراجعة» ليقوم فريق 2b SAYS بالتحقق والاعتماد.'
                      : 'Once uploaded, payment status moves to Under Review for 2b SAYS verification.'}
                  </p>
                </div>
                <div className="grid sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={replacementRef}
                    onChange={(e) => setReplacementRef(e.target.value)}
                    placeholder={lang === 'ar' ? 'رقم مرجع التحويل الجديد (اختياري)' : 'New transfer reference (optional)'}
                    className="sm:col-span-6 min-h-[44px] px-3 bg-white border border-amber-300 text-base sm:text-xs font-mono text-[#111111]"
                  />
                  <label className="sm:col-span-6 min-h-[44px] px-3 bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {resubmittingProof
                        ? lang === 'ar'
                          ? 'جاري الرفع...'
                          : 'Uploading...'
                        : lang === 'ar'
                        ? 'رفع إيصال بديل'
                        : 'Upload Replacement Proof'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                      disabled={resubmittingProof}
                      className="hidden"
                      onChange={handleReplacementProofUpload}
                    />
                  </label>
                </div>
              </div>
            )}

          {/* Final Studio Milestone: Carrier Handover Focal Card */}
          {!isCancelled && isHandedOverToCarrier && (
            <div className="p-6 sm:p-7 bg-[#111111] text-white space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-neutral-400">{t('trackHandoverKicker')}</p>
                  <h3 className="font-display text-xl sm:text-2xl font-normal text-white">
                    {t('trackHandoverTitle')}
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-xl">
                    {cleanTrackingCode ? t('trackHandoverWithCodeSub') : t('trackHandoverNoCodeSub')}
                  </p>
                </div>
                <div className="w-11 h-11 bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                  <Truck className="w-5 h-5 text-white" strokeWidth={1.6} />
                </div>
              </div>

              {/* Optional Shipment Number Highlight Box (Only shown if admin entered one) */}
              {cleanTrackingCode && (
                <div className="p-4 bg-white/[0.07] border border-white/15 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] text-neutral-400">{t('trackWaybillLabel')}</p>
                    <p className="text-base sm:text-xl font-mono font-semibold tracking-wider text-white tabular-nums select-all break-all" dir="ltr">
                      {cleanTrackingCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyTrackingCode(cleanTrackingCode)}
                    className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-white text-[#111111] hover:bg-neutral-200 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? t('copied') : t('trackCopyCode')}</span>
                  </button>
                </div>
              )}

              {/* Optional Carrier Name & Studio Note (Rendered cleanly only when provided) */}
              {(cleanCarrier || cleanTrackingNote) && (
                <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-white/10 text-xs">
                  {cleanCarrier && (
                    <div className="space-y-0.5">
                      <p className="text-neutral-400">{t('trackCarrierLabel')}</p>
                      <p className="text-sm font-medium text-white">{cleanCarrier}</p>
                    </div>
                  )}
                  {cleanTrackingNote && (
                    <div className={`space-y-0.5 ${!cleanCarrier ? 'sm:col-span-2' : ''}`}>
                      <p className="text-neutral-400">{t('trackUpdateNoteLabel')}</p>
                      <p className="text-sm text-neutral-200 leading-relaxed">{cleanTrackingNote}</p>
                    </div>
                  )}
                </div>
              )}

              {cleanTrackingCode && (
                <p className="text-xs text-neutral-400 pt-1">{t('trackHandoverFooterNote')}</p>
              )}
            </div>
          )}

          {/* Pre-Handover Studio Note (Shown cleanly before carrier handover if admin added a note) */}
          {!isCancelled && !isHandedOverToCarrier && cleanTrackingNote && (
            <div className="p-4 sm:p-5 bg-[#F7F8FA] border border-neutral-200 space-y-1">
              <p className="text-[11px] font-medium text-neutral-500">{t('trackUpdateNoteLabel')}</p>
              <p className="text-sm text-[#111111] leading-relaxed">{cleanTrackingNote}</p>
            </div>
          )}

          {/* Studio Timeline + Delivery Details */}
          <div className="grid sm:grid-cols-2 gap-6">
            <div className="space-y-3.5">
              <h3 className="text-xs font-semibold text-[#111111]">{t('trackTimelineTitle')}</h3>
              <div className="space-y-3.5 border-s border-neutral-300 ps-4">
                {visibleTimelineEvents.length > 0 ? (
                  visibleTimelineEvents.map((ev, idx) => (
                    <div key={ev.id} className="relative">
                      <span
                        className={`w-2 h-2 absolute -start-[21px] top-1.5 ${
                          idx === 0 ? 'bg-[var(--brand-accent)]' : 'bg-neutral-400'
                        }`}
                      />
                      <p className="text-xs font-semibold text-[#111111]">
                        {getCustomerTimelineStatusLabel(ev.status, lang)}
                      </p>
                      {ev.note && <p className="text-xs text-neutral-600 mt-0.5 leading-relaxed">{ev.note}</p>}
                      <p className="text-[11px] font-mono tabular-nums text-neutral-400 mt-0.5">
                        {ev.created_at.slice(0, 16)}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="relative">
                    <span className="w-2 h-2 absolute -start-[21px] top-1.5 bg-[var(--brand-accent)]" />
                    <p className="text-xs font-semibold text-[#111111]">
                      {getCustomerTimelineStatusLabel(order.order_status, lang)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-neutral-400 mt-0.5">
                      {order.updated_at.slice(0, 16)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-4 bg-[#F7F8FA] border border-neutral-200 space-y-2.5">
                <div>
                  <p className="text-neutral-500">{t('deliveryAddressLabel')}</p>
                  <p className="font-semibold text-[#111111] mt-0.5">{order.customer_name}</p>
                  <p className="text-neutral-600 mt-0.5">
                    {order.address}, {order.city}, {getGovernorateLabel(order.governorate, lang)}
                  </p>
                </div>

                <div className="pt-2 border-t border-neutral-200 grid grid-cols-2 gap-2 tabular-nums">
                  <div>
                    <span className="text-neutral-500 block">{t('phonePlaceholder')}</span>
                    <a href={`tel:${order.phone}`} className="font-mono font-medium text-[#111111] hover:underline">
                      {order.phone}
                    </a>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">WhatsApp</span>
                    <span className="font-mono font-medium text-[#111111]">{order.whatsapp || order.phone}</span>
                  </div>
                </div>

                {order.notes && (
                  <div className="pt-2 border-t border-neutral-200">
                    <span className="text-neutral-500 block">{t('notesLabel')}</span>
                    <p className="text-amber-800 font-medium mt-0.5">{order.notes}</p>
                  </div>
                )}

                <div className="pt-2 border-t border-neutral-200 flex items-center justify-between">
                  <span className="text-neutral-500">{t('paymentMethodLabel')}</span>
                  <span className="font-medium text-[#111111]">
                    {order.payment_method === 'whatsapp'
                      ? lang === 'ar'
                        ? 'واتساب'
                        : 'WhatsApp'
                      : order.payment_method === 'cod'
                      ? lang === 'ar'
                        ? 'الدفع عند الاستلام'
                        : 'Cash on Delivery'
                      : order.payment_method === 'instapay'
                      ? lang === 'ar'
                        ? 'إنستاباي'
                        : 'InstaPay'
                      : order.payment_method}{' '}
                    ({getPaymentStatusLabel(order.payment_status, lang)})
                  </span>
                </div>

                {order.transaction_ref && (
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-500">{t('transactionRefLabel')}</span>
                    <span className="font-mono font-medium text-[#111111]">{order.transaction_ref}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  openWhatsappNotice({
                    url: buildWhatsAppLink(
                      whatsappClean,
                      buildCustomerFollowUpWhatsAppMessage(
                        order.order_number,
                        order.customer_name,
                        settings?.general.storeName,
                        'tracking',
                        lang
                      )
                    ),
                    totalAmount: order.total_amount,
                    paymentPlan: order.payment_plan,
                    hasVoiceProduct: order.voice_status
                      ? order.voice_status !== 'not_needed'
                      : orderHasVoiceProduct(order.items || [], products),
                  })
                }
                className="w-full min-h-[46px] px-4 rounded-none border border-[#111111] bg-white text-xs font-medium text-[#111111] hover:bg-[#111111] hover:text-white flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{t('trackNeedHelp')}</span>
              </button>
            </div>
          </div>

          {order.items && order.items.length > 0 && (
            <div className="border border-neutral-200">
              <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-neutral-200 text-[11px] font-mono uppercase tracking-[0.14em] text-neutral-500 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" />
                <span>{t('itemsOrderedTitle')}</span>
              </div>
              <div className="divide-y divide-neutral-200/80">
                {order.items.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <MatchedProductThumb
                        src={item.product_image}
                        alt={item.product_name}
                        className="w-11 h-11 p-1 border border-black/[0.06] overflow-hidden shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-[#111111] truncate">{item.product_name}</p>
                        <p className="text-[11px] text-neutral-500 tabular-nums">
                          {item.product_sku}, {item.unit_price.toLocaleString()} {t('currency')} × {item.quantity}
                          {item.variant_label ? `, ${item.variant_label}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-semibold text-[#111111] tabular-nums shrink-0">
                      {item.line_total.toLocaleString()} {t('currency')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(() => {
            const isFull = order.payment_plan === 'full_100';
            const dueNow =
              typeof order.amount_due_now === 'number' && order.amount_due_now >= 0
                ? Math.min(order.total_amount, order.amount_due_now)
                : isFull
                ? order.total_amount
                : Math.round(order.total_amount * 0.5);
            const remaining = Math.max(0, order.total_amount - dueNow);

            return (
              <div className="grid sm:grid-cols-2 gap-4 text-xs tabular-nums">
                <div className="p-4 bg-[#F7F8FA] border border-neutral-200 text-[#111111] space-y-2.5 flex flex-col justify-between">
                  <p className="text-[11px] font-semibold text-[var(--brand-accent)]">
                    {isFull ? t('paymentPlanFullTitle') : t('paymentPlanDepositTitle')}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-neutral-200">
                    <div>
                      <span className="text-[11px] text-neutral-500 block">
                        {isFull ? t('paymentPlanFullTitle') : t('customNoticeDepositLabel')}
                      </span>
                      <span className="text-base font-semibold text-[#111111]">
                        {dueNow.toLocaleString()} {t('currency')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-neutral-500 block">{t('customNoticeRemainingLabel')}</span>
                      <span className="text-base font-semibold text-[#111111]">
                        {remaining === 0 ? t('remainingOnDeliveryZero') : `${remaining.toLocaleString()} ${t('currency')}`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-[#F7F8FA] border border-neutral-200 space-y-2">
                  <div className="flex justify-between text-neutral-600">
                    <span>{t('productsSubtotal')}</span>
                    <span className="font-medium text-[#111111]">
                      {order.subtotal.toLocaleString()} {t('currency')}
                    </span>
                  </div>
                  {order.discount_amount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>
                        {t('couponDiscount')} {order.coupon_code ? `(${order.coupon_code})` : ''}
                      </span>
                      <span>
                        -{order.discount_amount.toLocaleString()} {t('currency')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-neutral-600">
                    <span>{t('shippingLabel')}</span>
                    <span className="font-medium text-[#111111]">
                      {order.shipping_cost === 0 ? t('freeLabel') : `${order.shipping_cost.toLocaleString()} ${t('currency')}`}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-neutral-200 flex justify-between text-sm font-semibold text-[#111111]">
                    <span>{t('totalAmountLabel')}</span>
                    <span>
                      {order.total_amount.toLocaleString()} {t('currency')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

export function WishlistPage() {
  const { products, wishlist, navigate, lang, t } = useStore();
  const saved = products.filter((p) => wishlist.includes(p.id));

  return (
    <div className="store-container py-8 sm:py-12 lg:py-14">
      <div className="pb-5 sm:pb-6 border-b border-neutral-200 mb-7 sm:mb-8">
        <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
          {lang === 'ar' ? 'المحفوظات' : 'SAVED PIECES'}
        </p>
        <h1 className="font-display fluid-page-title font-normal text-[#111111] mt-1">{t('wishlistTitle')}</h1>
        <p className="text-xs text-neutral-500 mt-1 tabular-nums">
          {saved.length} {t('savedItemsCount')}
        </p>
      </div>

      {saved.length === 0 ? (
        <div className="py-14 sm:py-16 px-4 text-center border border-neutral-200 bg-[#F7F8FA]">
          <h2 className="font-display text-xl font-medium text-[#111111]">{t('wishlistEmptyTitle')}</h2>
          <p className="text-sm text-neutral-500 mt-1.5">{t('wishlistEmptySub')}</p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-6 min-h-[46px] px-7 py-3 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-[11px] uppercase tracking-[0.16em] font-medium cursor-pointer transition-colors"
          >
            {t('browseCatalogBtn')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-5 lg:gap-x-6 gap-y-6 sm:gap-y-10">
          {saved.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}

const cmsPageCache = new Map<string, CmsPage>();

export function clearCmsPageCache(slug?: string) {
  if (slug) {
    cmsPageCache.delete(slug);
  } else {
    cmsPageCache.clear();
  }
}

export function CmsPageView({ slug }: { slug: string }) {
  const { navigate, lang, t, storeVersion, settings } = useStore();
  const [page, setPage] = useState<CmsPage | null>(() => cmsPageCache.get(slug) || null);
  const [loading, setLoading] = useState(!cmsPageCache.has(slug));

  useEffect(() => {
    const cached = cmsPageCache.get(slug);
    if (cached) {
      setPage(cached);
      setLoading(false);
    }

    let active = true;
    const load = async () => {
      if (!cached) setLoading(true);
      try {
        const res = await apiFetch(`/api/store/pages/${encodeURIComponent(slug)}?_ts=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
        });
        if (res.ok && active) {
          const data: CmsPage = await res.json();
          cmsPageCache.set(slug, data);
          setPage(data);
        } else if (active) {
          cmsPageCache.delete(slug);
          setPage(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug, storeVersion]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 animate-pulse space-y-4">
        <div className="h-8 w-1/2 bg-neutral-200" />
        <div className="h-4 w-3/4 bg-neutral-100" />
        <div className="h-48 w-full bg-[#F4F5F7] mt-6" />
      </div>
    );
  }

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-2xl font-medium text-[#111111]">{t('pageNotFound')}</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-6 px-7 py-3 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-[11px] uppercase tracking-[0.16em] font-medium cursor-pointer transition-colors"
        >
          {t('backHome')}
        </button>
      </div>
    );
  }

  const localizedPage = getLocalizedCmsPage(page, lang);
  const faqItems = getPolicyFaqItems(page.slug, lang, settings);

  const renderMarkdownBlocks = (markdown: string) => {
    const paragraphs = markdown
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    return paragraphs.map((block, idx) => {
      if (block.startsWith('### ')) {
        return (
          <h3 key={idx} className="font-display text-lg font-medium text-[#111111] pt-3">
            {block.slice(4).trim()}
          </h3>
        );
      }
      if (block.startsWith('## ') || block.startsWith('# ')) {
        const text = block.startsWith('## ') ? block.slice(3).trim() : block.slice(2).trim();
        return (
          <h2 key={idx} className="font-display text-xl sm:text-2xl font-normal text-[#111111] pt-4">
            {text}
          </h2>
        );
      }
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length > 0 && lines.every((l) => l.startsWith('- ') || l.startsWith('* '))) {
        return (
          <ul key={idx} className="list-disc ps-5 space-y-2 text-neutral-600 text-sm sm:text-base">
            {lines.map((l, liIdx) => (
              <li key={liIdx}>{l.slice(2).trim()}</li>
            ))}
          </ul>
        );
      }
      return (
        <p key={idx} className="text-sm sm:text-base text-neutral-600 leading-relaxed whitespace-pre-line">
          {block}
        </p>
      );
    });
  };

  const spaLink = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-14 lg:py-16 space-y-7 sm:space-y-8">
      <header className="space-y-3 border-b border-neutral-200 pb-6">
        <nav aria-label={t('aria.breadcrumb')} className="text-[11px] text-neutral-500 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <a href="/" onClick={spaLink('/')} className="hover:text-[#111111] min-h-[36px] inline-flex items-center shrink-0 transition-colors">
            {t('navHome')}
          </a>
          <span aria-hidden="true" className="text-neutral-300 shrink-0">/</span>
          <span className="text-[#111111] font-medium truncate">{localizedPage.title}</span>
        </nav>
        <h1 className="font-display fluid-page-title font-normal text-[#111111] tracking-tight text-balance">
          {localizedPage.title}
        </h1>
        {localizedPage.subtitle && <p className="text-sm sm:text-base text-neutral-600">{localizedPage.subtitle}</p>}
      </header>

      {page.hero_image_url && (
        <MatchedProductThumb
          src={page.hero_image_url}
          alt={`${localizedPage.title}, 2b SAYS`}
          className="aspect-[16/9] max-h-[380px] w-full rounded-none overflow-hidden border border-black/[0.06] p-4 flex items-center justify-center"
        />
      )}

      <section className="space-y-5">{renderMarkdownBlocks(localizedPage.body_markdown)}</section>

      {faqItems.length > 0 && (
        <section className="pt-8 border-t border-neutral-200 space-y-5">
          <h2 className="font-display text-2xl font-normal text-[#111111]">
            {lang === 'ar' ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}
          </h2>
          <div className="divide-y divide-neutral-200 border-y border-neutral-200">
            {faqItems.map((faq, idx) => (
              <div key={idx} className="py-5 space-y-2">
                <h3 className="text-sm sm:text-base font-semibold text-[#111111]">{faq.question}</h3>
                <p className="text-sm text-neutral-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
