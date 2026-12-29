import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Loader2, Printer, QrCode, Save, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { getPaymentStatusLabel, translateServerError } from '../i18n';
import { exportOrderElementToPdf } from '../utils/orderReportPdf';
import { OrderReportSheet, PAYMENT_METHOD_OPTIONS } from './OrderReportSheet';
import type { Order, PaymentPlan, PaymentStatus } from '../types';

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = [
  'paid',
  'pending',
  'pending_verification',
  'rejected',
  'refunded',
];

export function OrderReportModal({
  order,
  open,
  onClose,
  onOrderUpdated,
}: {
  order: Order | null;
  open: boolean;
  onClose: () => void;
  onOrderUpdated?: (updated: Order) => void;
}) {
  const { settings, lang, t, showToast, adminToken } = useStore();
  const isAr = lang === 'ar';
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedOrderNum, setCopiedOrderNum] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<string>('whatsapp');
  const [customMethodLabel, setCustomMethodLabel] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('pending');
  const [hidePaymentStatus, setHidePaymentStatus] = useState<boolean>(false);
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>('deposit_50');

  const initializedOrderIdRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      initializedOrderIdRef.current = null;
      return;
    }
    if (!order) return;
    if (initializedOrderIdRef.current === order.id) return;

    initializedOrderIdRef.current = order.id;
    setCopiedOrderNum(false);
    setPaymentMethod(order.payment_method || 'whatsapp');
    setCustomMethodLabel(order.payment_method_label || '');
    setPaymentStatus(order.payment_status || 'pending');
    setHidePaymentStatus(false);
    setPaymentPlan(order.payment_plan === 'full_100' ? 'full_100' : 'deposit_50');
  }, [open, order]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('printing-order-report');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('printing-order-report');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const effectiveOrder = useMemo<Order | null>(() => {
    if (!order) return null;
    const planChanged = paymentPlan !== (order.payment_plan === 'full_100' ? 'full_100' : 'deposit_50');
    const computedDueNow = planChanged
      ? paymentPlan === 'full_100'
        ? order.total_amount
        : Math.round(order.total_amount * 0.5)
      : order.amount_due_now;
    return {
      ...order,
      payment_method: paymentMethod,
      payment_method_label: customMethodLabel.trim() || undefined,
      payment_status: paymentStatus,
      payment_plan: paymentPlan,
      amount_due_now: computedDueNow,
    };
  }, [order, paymentMethod, customMethodLabel, paymentStatus, paymentPlan]);

  if (!open || !order || !effectiveOrder) return null;

  const hasUnsavedPaymentChanges =
    paymentMethod !== order.payment_method ||
    customMethodLabel.trim() !== (order.payment_method_label || '').trim() ||
    paymentStatus !== order.payment_status ||
    paymentPlan !== (order.payment_plan === 'full_100' ? 'full_100' : 'deposit_50');

  const handleSavePaymentDetails = async () => {
    if (saving || !adminToken) return;
    setSaving(true);
    try {
      const amountDueNow =
        effectiveOrder.amount_due_now !== undefined
          ? effectiveOrder.amount_due_now
          : paymentPlan === 'full_100'
          ? order.total_amount
          : Math.round(order.total_amount * 0.5);
      const res = await apiFetch(`/api/admin/orders/${order.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          payment_method: paymentMethod,
          payment_method_label: customMethodLabel.trim(),
          payment_status: paymentStatus,
          payment_plan: paymentPlan,
          amount_due_now: amountDueNow,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Failed to save payment details');
      }
      const updated = (await res.json()) as Order;
      onOrderUpdated?.(updated);
      showToast(isAr ? 'تم حفظ بيانات الدفع وتحديث التقرير.' : 'Payment details saved.');
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('errors.saveFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyOrderNumber = async () => {
    try {
      await navigator.clipboard.writeText(order.order_number);
      setCopiedOrderNum(true);
      showToast(t('orderNumberCopied'));
      setTimeout(() => setCopiedOrderNum(false), 2200);
    } catch {
      showToast(order.order_number, 'info');
    }
  };

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      if (sheetRef.current) {
        await exportOrderElementToPdf(sheetRef.current, order.order_number);
        showToast(t('reportPdfReadyToast'));
        return;
      }

      if (order.pdf_report_url && adminToken) {
        const res = await apiFetch(order.pdf_report_url, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `2b-SAYS-Order-${order.order_number}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          showToast(t('reportPdfReadyToast'));
        }
      }
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('errors.pdfExportFailed'), lang), 'error');
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div
      id="printable-order-report-portal"
      className="admin-shell fixed inset-0 z-[130] bg-zinc-950/75 backdrop-blur-sm flex items-start justify-center p-2 sm:p-6 pb-safe-lg overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('reportModalTitle')}
    >
      <div
        id="printable-order-report-dialog"
        className="w-full max-w-[860px] rounded-2xl bg-zinc-100 border border-zinc-300 shadow-2xl overflow-hidden my-2 sm:my-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Streamlined Admin Action Bar */}
        <div className="no-print bg-white border-b border-zinc-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ background: 'var(--brand-gradient)' }}
            >
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-zinc-950">{t('reportModalTitle')}</h2>
              <p className="text-[11px] font-mono text-zinc-500">{order.order_number}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyOrderNumber()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-white text-zinc-800 text-xs font-semibold hover:bg-zinc-50 cursor-pointer"
            >
              {copiedOrderNum ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedOrderNum ? t('copied') : t('copyOrderNumber')}</span>
            </button>

            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-bold text-xs text-white disabled:opacity-50 cursor-pointer hover:opacity-90"
              style={{ background: 'var(--brand-gradient)' }}
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{downloading ? t('reportGeneratingPdf') : t('reportDownloadPdf')}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('reportPrintBtn')}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('aria.close')}
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Payment Method & Status Editor Bar (Hidden on Print / PDF) */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="no-print bg-zinc-50 border-b border-zinc-200 px-4 sm:px-6 py-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-900">
              <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-600" />
              <span>
                {isAr ? 'تعديل طريقة وحالة الدفع في التقرير قبل الطباعة' : 'Edit Payment Method & Status for PDF'}
              </span>
            </div>

            {adminToken && (
              <button
                type="button"
                disabled={saving || !hasUnsavedPaymentChanges}
                onClick={() => void handleSavePaymentDetails()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-[11px] font-semibold hover:bg-zinc-800 disabled:opacity-40 cursor-pointer transition-opacity"
              >
                {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                <span>{isAr ? 'حفظ في الطلب' : 'Save to Order'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[10.5px] font-semibold text-zinc-600 mb-1">
                {isAr ? 'طريقة الدفع' : 'Payment Method'}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value);
                  setCustomMethodLabel('');
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                {PAYMENT_METHOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isAr ? opt.ar : opt.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold text-zinc-600 mb-1">
                {isAr ? 'نص مخصص (اختياري)' : 'Custom Label (Optional)'}
              </label>
              <input
                type="text"
                value={customMethodLabel}
                onChange={(e) => setCustomMethodLabel(e.target.value)}
                placeholder={isAr ? 'مثال: فودافون كاش / كاش...' : 'e.g. Vodafone Cash / Bank Transfer...'}
                className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold text-zinc-600 mb-1">
                {isAr ? 'حالة الدفع في الـ PDF' : 'Payment Status in PDF'}
              </label>
              <select
                value={hidePaymentStatus ? '__hide__' : paymentStatus}
                onChange={(e) => {
                  if (e.target.value === '__hide__') {
                    setHidePaymentStatus(true);
                  } else {
                    setHidePaymentStatus(false);
                    setPaymentStatus(e.target.value as PaymentStatus);
                  }
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                {PAYMENT_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {getPaymentStatusLabel(st, lang)}
                  </option>
                ))}
                <option value="__hide__">
                  {isAr ? 'إخفاء الحالة في الـ PDF' : 'Hide status in PDF'}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold text-zinc-600 mb-1">
                {isAr ? 'خطة الدفع والتحصيل' : 'Payment Plan'}
              </label>
              <select
                value={paymentPlan}
                onChange={(e) => setPaymentPlan(e.target.value as PaymentPlan)}
                className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                <option value="deposit_50">{isAr ? 'ديبوزيت 50% (والباقي عند الاستلام)' : '50% Deposit (50% COD)'}</option>
                <option value="full_100">{isAr ? 'مدفوع بالكامل 100% (0 عند الاستلام)' : '100% Paid in Full (0 COD)'}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Print-Ready A4 Sheet Preview */}
        <div id="printable-order-report-body" className="p-3 sm:p-6 overflow-x-auto flex justify-start md:justify-center">
          <OrderReportSheet
            order={effectiveOrder}
            settings={settings}
            lang={lang}
            sheetRef={sheetRef}
            hidePaymentStatus={hidePaymentStatus}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
