import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Package,
  PackageCheck,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { getGovernorateLabel, getOrderStatusLabel, getPaymentStatusLabel } from '../i18n';
import type { Order, OrderStatus } from '../types';
import { ResilientImage } from '../components/ResilientImage';
import { OrderReportModal } from '../components/OrderReportModal';
import { WhatsAppDispatchPanel } from './WhatsAppDispatchPanel';

const COURIER_PRESETS = ['Bosta', 'Aramex', 'Mylerz'];

const TRACKING_STAGES: Array<{
  key: 'paid' | 'processing' | 'ready_for_shipping' | 'shipped';
  stepNum: string;
  icon: React.ComponentType<{ className?: string }>;
  arLabel: string;
  enLabel: string;
  arHint: string;
  enHint: string;
  isFinal?: boolean;
}> = [
  {
    key: 'paid',
    stepNum: '02',
    icon: CheckCircle2,
    arLabel: 'تم تأكيد الطلب',
    enLabel: 'Order Confirmed',
    arHint: 'تم تأكيد الطلب ودخوله جدول العمل في الاستوديو',
    enHint: 'Order confirmed and queued in studio',
  },
  {
    key: 'processing',
    stepNum: '03',
    icon: Box,
    arLabel: 'جاري التنفيذ والتجهيز',
    enLabel: 'In Studio Production',
    arHint: 'جاري تنفيذ القطع ومراجعة التفاصيل داخل الاستوديو',
    enHint: 'Crafting and inspecting items in studio',
  },
  {
    key: 'ready_for_shipping',
    stepNum: '04',
    icon: PackageCheck,
    arLabel: 'تم التجهيز والتغليف',
    enLabel: 'Packed & Inspected',
    arHint: 'تم الفحص والتغليف والطلب جاهز للتسليم لشركة الشحن',
    enHint: 'Packed securely and ready for carrier handover',
  },
  {
    key: 'shipped',
    stepNum: '05',
    icon: Truck,
    arLabel: 'تم التسليم لشركة الشحن',
    enLabel: 'Handed Over to Carrier',
    arHint: 'المرحلة النهائية للاستوديو — يمكنك إرفاق رقم الشحنة أو تركه فارغاً',
    enHint: 'Final studio stage — attach an optional shipment number or leave blank',
    isFinal: true,
  },
];

function getStepIndex(status: OrderStatus): number {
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

export function AdminTracking() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const canEdit = can('orders.edit');
  const canExport = can('orders.export');
  const canPii = can('orders.customer_pii');
  const canNotes = can('orders.internal_notes');
  const { lang, t, showToast, navigate, refreshStore } = useStore();
  const isAr = lang === 'ar';

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [draftStatus, setDraftStatus] = useState<OrderStatus>('new');
  const [carrier, setCarrier] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [includeTrackingCode, setIncludeTrackingCode] = useState(false);
  const [trackingNote, setTrackingNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedOrderNum, setCopiedOrderNum] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const loadOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const rows = await adminFetch<Order[]>('/api/admin/orders');
      setOrders(rows);
      setSelectedId((prev) => {
        if (rows.length === 0) return null;
        if (prev && rows.some((r) => r.id === prev)) return prev;
        return rows[0].id;
      });
    } catch (err) {
      if (!silent) {
        showToast(err instanceof Error ? err.message : 'Failed to load orders', 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [adminFetch, showToast]);

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  useAdminLiveSync(() => {
    void loadOrders(true);
  }, 8000);

  const selectedOrder = useMemo(() => orders.find((o) => o.id === selectedId) || null, [orders, selectedId]);

  useEffect(() => {
    if (selectedOrder) {
      setDraftStatus(selectedOrder.order_status);
      setCarrier(selectedOrder.shipping_carrier || '');
      const savedCode = selectedOrder.tracking_code || '';
      setTrackingCode(savedCode);
      setIncludeTrackingCode(Boolean(savedCode.trim()));
      setTrackingNote(selectedOrder.tracking_note || '');
      setCopiedLink(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOrder?.id]);

  const counts = useMemo(() => {
    const pending = orders.filter((o) =>
      ['new', 'pending_payment', 'payment_pending_verification', 'paid'].includes(o.order_status)
    ).length;
    const processing = orders.filter((o) => o.order_status === 'processing').length;
    const prepared = orders.filter((o) => o.order_status === 'ready_for_shipping').length;
    const shipped = orders.filter((o) =>
      ['shipped', 'out_for_delivery', 'delivered'].includes(o.order_status)
    ).length;
    return { pending, processing, prepared, shipped };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      if (stageFilter === 'pending') {
        if (!['new', 'pending_payment', 'payment_pending_verification', 'paid'].includes(ord.order_status)) return false;
      } else if (stageFilter === 'shipped') {
        if (!['shipped', 'out_for_delivery', 'delivered'].includes(ord.order_status)) return false;
      } else if (stageFilter !== 'all') {
        if (ord.order_status !== stageFilter) return false;
      }

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          ord.order_number.toLowerCase().includes(q) ||
          ord.customer_name.toLowerCase().includes(q) ||
          ord.phone.toLowerCase().includes(q) ||
          (ord.tracking_code || '').toLowerCase().includes(q) ||
          (ord.shipping_carrier || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [orders, stageFilter, search]);

  const effectiveTrackingCode = includeTrackingCode ? trackingCode.trim() : '';

  const hasUnsavedChanges = Boolean(
    selectedOrder &&
      (draftStatus !== selectedOrder.order_status ||
        carrier.trim() !== (selectedOrder.shipping_carrier || '').trim() ||
        effectiveTrackingCode !== (selectedOrder.tracking_code || '').trim() ||
        trackingNote.trim() !== (selectedOrder.tracking_note || '').trim())
  );

  const applyTrackingUpdate = async () => {
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const updated = await adminFetch<Order>(`/api/admin/orders/${selectedOrder.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          order_status: draftStatus,
          shipping_carrier: carrier.trim(),
          tracking_code: effectiveTrackingCode,
          tracking_note: trackingNote.trim(),
        }),
      });
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setDraftStatus(updated.order_status);
      setCarrier(updated.shipping_carrier || '');
      const savedCode = updated.tracking_code || '';
      setTrackingCode(savedCode);
      setIncludeTrackingCode(Boolean(savedCode.trim()));
      setTrackingNote(updated.tracking_note || '');
      await refreshStore();
      showToast(
        isAr
          ? `تم تحديث مرحلة التتبع إلى: ${getOrderStatusLabel(updated.order_status, lang)}`
          : `Tracking updated to: ${getOrderStatusLabel(updated.order_status, lang)}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const buildCustomerTrackPath = (ord: Order) =>
    `/track-order?order=${encodeURIComponent(ord.order_number)}&phone=${encodeURIComponent(ord.phone)}`;

  const handleCopyOrderNumber = async (orderNumber: string) => {
    try {
      await navigator.clipboard.writeText(orderNumber);
      setCopiedOrderNum(true);
      showToast(t('orderNumberCopied'));
      setTimeout(() => setCopiedOrderNum(false), 2200);
    } catch {
      showToast(orderNumber, 'info');
    }
  };

  const handleCopyTrackLink = async (ord: Order) => {
    const fullUrl = `${window.location.origin}${buildCustomerTrackPath(ord)}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      showToast(isAr ? 'تم نسخ رابط تتبع الطلب.' : 'Customer tracking link copied.');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast(fullUrl, 'info');
    }
  };

  const summaryCards = [
    {
      key: 'pending',
      label: isAr ? 'بانتظار التنفيذ' : 'Awaiting Prep',
      count: counts.pending,
      icon: Clock,
    },
    {
      key: 'processing',
      label: isAr ? 'جاري التنفيذ' : 'In Production',
      count: counts.processing,
      icon: Box,
    },
    {
      key: 'ready_for_shipping',
      label: isAr ? 'تم التغليف' : 'Packed & Ready',
      count: counts.prepared,
      icon: PackageCheck,
    },
    {
      key: 'shipped',
      label: isAr ? 'تم التسليم لشركة الشحن' : 'Handed to Carrier',
      count: counts.shipped,
      icon: Truck,
    },
  ];

  const activeStep = selectedOrder ? getStepIndex(draftStatus) : -1;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
            {isAr ? 'تتبع مراحل الاستوديو والتسليم للشحن' : 'Studio Fulfillment & Carrier Handover'}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {isAr
              ? 'مراحل تتبع خاصة بالاستوديو فقط حتى التسليم لشركة الشحن، مع إمكانية إضافة رقم الشحنة أو تركه فارغاً.'
              : 'Studio-owned tracking stages ending at carrier handover, with an optional shipment number.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders(false)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isAr ? 'تحديث القائمة' : 'Refresh'}</span>
        </button>
      </div>

      {/* Stage Filter Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          const active = stageFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setStageFilter(active ? 'all' : card.key)}
              className={`p-4 rounded-xl border text-start transition-all cursor-pointer ${
                active
                  ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white shadow-sm'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium ${active ? 'opacity-80' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  {card.label}
                </span>
                <Icon className="w-4 h-4 shrink-0 opacity-80" />
              </div>
              <p className="font-display text-2xl font-extrabold tabular-nums mt-2">{card.count}</p>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Orders Queue */}
        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isAr ? 'ابحث برقم الطلب أو الهاتف أو رقم التتبع...' : 'Search order #, customer, phone, or tracking...'
                }
                className="w-full h-9 ps-9 pe-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { val: 'all', label: isAr ? 'الكل' : 'All' },
                { val: 'pending', label: isAr ? 'بانتظار التنفيذ' : 'Queued' },
                { val: 'processing', label: isAr ? 'جاري التنفيذ' : 'In Production' },
                { val: 'ready_for_shipping', label: isAr ? 'تم التغليف' : 'Packed' },
                { val: 'shipped', label: isAr ? 'تم التسليم لشركة الشحن' : 'Handed to Carrier' },
              ].map((pill) => (
                <button
                  key={pill.val}
                  type="button"
                  onClick={() => setStageFilter(pill.val)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    stageFilter === pill.val
                      ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[300px] lg:max-h-[640px] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
            {loading ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                {isAr ? 'جاري تحميل الطلبات...' : 'Loading orders...'}
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-500">
                {isAr ? 'لا توجد طلبات مطابقة.' : 'No orders match the current filter.'}
              </div>
            ) : (
              filteredOrders.map((ord) => {
                const isSelected = ord.id === selectedOrder?.id;
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedId(ord.id)}
                    className={`w-full p-4 text-start transition-colors cursor-pointer block ${
                      isSelected
                        ? 'bg-zinc-100/90 dark:bg-zinc-800/80'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-950 dark:text-white">
                        {ord.order_number}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          ord.order_status === 'out_for_delivery'
                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : ord.order_status === 'shipped'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            : ord.order_status === 'ready_for_shipping'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : ord.order_status === 'processing'
                            ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                            : ord.order_status === 'delivered'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {getOrderStatusLabel(ord.order_status, lang)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">{ord.customer_name}</span>
                      <span className="font-bold tabular-nums text-zinc-950 dark:text-white shrink-0">
                        {ord.total_amount.toLocaleString()} {t('currency')}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="truncate">
                        {ord.city}, {getGovernorateLabel(ord.governorate, lang)}
                      </span>
                      <span className="tabular-nums shrink-0">{ord.phone}</span>
                    </div>

                    {(ord.shipping_carrier || ord.tracking_code) && (
                      <div className="mt-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-700/60 flex items-center gap-2 text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {[ord.shipping_carrier, ord.tracking_code].filter(Boolean).join(' / ')}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Tracking Control Console */}
        <div className="lg:col-span-7 space-y-6">
          {!selectedOrder ? (
            <div className="p-12 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center text-sm text-zinc-500">
              {isAr ? 'اختر طلبًا من القائمة لتحديث حالة التتبع والشحن.' : 'Select an order from the list to manage tracking.'}
            </div>
          ) : (
            <div className="p-4 sm:p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-5 sm:space-y-6">
              {/* Order Summary Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-xl font-extrabold text-zinc-950 dark:text-white font-mono">
                      {selectedOrder.order_number}
                    </h2>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrderNumber(selectedOrder.order_number)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {copiedOrderNum ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{t('copyOrderNumber')}</span>
                    </button>
                    <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-zinc-950 text-white">
                      {getOrderStatusLabel(selectedOrder.order_status, lang)}
                    </span>
                    {selectedOrder.voice_status && selectedOrder.voice_status !== 'not_needed' && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          selectedOrder.voice_status === 'installed_tested'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : selectedOrder.voice_status === 'audio_received'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        🎙️{' '}
                        {selectedOrder.voice_status === 'installed_tested'
                          ? isAr
                            ? 'تم تركيب الصوت واختباره'
                            : 'Voice Tested ✓'
                          : selectedOrder.voice_status === 'audio_received'
                          ? isAr
                            ? 'تم استلام الصوت'
                            : 'Audio Received'
                          : isAr
                          ? 'بانتظار الصوت من العميل!'
                          : 'Awaiting Customer Audio!'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {selectedOrder.customer_name} / {selectedOrder.phone} / {selectedOrder.city},{' '}
                    {getGovernorateLabel(selectedOrder.governorate, lang)}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {canExport && (
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{t('reportBtnLabel')}</span>
                    </button>
                  )}

                  {canPii && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCopyTrackLink(selectedOrder)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isAr ? 'نسخ الرابط' : 'Copy Link'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(buildCustomerTrackPath(selectedOrder))}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{isAr ? 'معاينة التتبع' : 'Preview'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Visual Progress Bar — Mirrors Exact 5-Step Customer Studio Tracker */}
              <div className="p-3.5 sm:p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                  <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {isAr ? 'مسار التتبع الظاهر للعميل (5 مراحل خاصة بالاستوديو)' : 'Live Customer Studio Progress (5 Stages)'}
                  </p>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {activeStep >= 0 ? `${activeStep + 1}/5` : '—'}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1 sm:gap-2">
                  {[
                    { idx: 0, label: t('trackStepReceived'), icon: ClipboardCheck },
                    { idx: 1, label: t('trackStepConfirmed'), icon: CheckCircle2 },
                    { idx: 2, label: t('trackStepProcessing'), icon: Box },
                    { idx: 3, label: t('trackStepPrepared'), icon: PackageCheck },
                    { idx: 4, label: t('trackStepShipped'), icon: Truck },
                  ].map((step) => {
                    const Icon = step.icon;
                    const reached = activeStep >= step.idx;
                    const current = activeStep === step.idx;
                    return (
                      <div key={step.idx} className="flex flex-col items-center text-center gap-1.5 sm:gap-2">
                        <div
                          className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center border-2 transition-colors ${
                            current
                              ? 'border-zinc-950 dark:border-white text-white shadow-sm'
                              : reached
                              ? 'bg-zinc-950 dark:bg-white border-zinc-950 dark:border-white text-white dark:text-zinc-950'
                              : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-400'
                          }`}
                          style={current ? { backgroundColor: 'var(--brand-accent)' } : undefined}
                        >
                          <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>
                        <span
                          className={`text-[10px] sm:text-[11px] leading-tight font-semibold ${
                            reached ? 'text-zinc-950 dark:text-white' : 'text-zinc-400 dark:text-zinc-500'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Studio-Owned Tracking Stage Selector */}
              {canEdit ? (
                <>
                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-200">
                      {isAr ? 'اختر مرحلة الاستوديو (تنتهي بالتسليم لشركة الشحن)' : 'Select Studio Stage (Ends at Carrier Handover)'}
                    </label>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {TRACKING_STAGES.map((stage) => {
                        const Icon = stage.icon;
                        const isCurrent =
                          draftStatus === stage.key ||
                          (stage.key === 'shipped' &&
                            (draftStatus === 'out_for_delivery' || draftStatus === 'delivered'));
                        return (
                          <button
                            key={stage.key}
                            type="button"
                            disabled={saving}
                            onClick={() => setDraftStatus(stage.key)}
                            className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer disabled:opacity-50 flex items-start gap-3 ${
                              isCurrent
                                ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white shadow-sm'
                                : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-950 dark:hover:border-zinc-500 text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                isCurrent
                                  ? 'text-white'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                              }`}
                              style={isCurrent ? { backgroundColor: 'var(--brand-accent)' } : undefined}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold">{isAr ? stage.arLabel : stage.enLabel}</p>
                                <span className={`text-[10px] font-mono ${isCurrent ? 'opacity-75' : 'text-zinc-400'}`}>
                                  {stage.stepNum}
                                </span>
                              </div>
                              <p className={`text-[11px] mt-0.5 ${isCurrent ? 'opacity-80' : 'text-zinc-500 dark:text-zinc-400'}`}>
                                {isAr ? stage.arHint : stage.enHint}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Carrier Handover & Shipment Number Box */}
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-zinc-950 dark:text-white">
                          {isAr ? 'بيانات التسليم لشركة الشحن (اختياري)' : 'Carrier Handover Details (Optional)'}
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {isAr
                            ? 'اختر هل تريد إظهار رقم الشحنة للعميل عند التسليم أم الاكتفاء بتأكيد التسليم لشركة الشحن.'
                            : 'Choose whether to display a shipment number to the customer or show a clean handover confirmation without one.'}
                        </p>
                      </div>

                      {/* Explicit Optional Shipment Number Mode Switch */}
                      <div className="inline-flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIncludeTrackingCode(false);
                            setTrackingCode('');
                          }}
                          className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            !includeTrackingCode
                              ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                              : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950'
                          }`}
                        >
                          {isAr ? 'بدون رقم شحنة' : 'No Number'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIncludeTrackingCode(true)}
                          className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            includeTrackingCode
                              ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                              : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950'
                          }`}
                        >
                          {isAr ? 'إضافة رقم شحنة' : 'With Number'}
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      {includeTrackingCode && (
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                            {isAr ? 'رقم الشحنة للعميل' : 'Customer Shipment Number'}
                          </label>
                          <input
                            type="text"
                            value={trackingCode}
                            onChange={(e) => setTrackingCode(e.target.value)}
                            placeholder={isAr ? 'مثال: BST-904182' : 'e.g. BST-904182'}
                            dir="ltr"
                            className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-950 dark:text-white"
                          />
                        </div>
                      )}

                      <div className={!includeTrackingCode ? 'sm:col-span-2' : ''}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                            {isAr ? 'اسم شركة الشحن (اختياري)' : 'Shipping Carrier (Optional)'}
                          </label>
                          <div className="flex items-center gap-1">
                            {COURIER_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setCarrier(carrier === preset ? '' : preset)}
                                className={`px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                                  carrier === preset
                                    ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950'
                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                                }`}
                              >
                                {preset}
                              </button>
                            ))}
                            {carrier && (
                              <button
                                type="button"
                                onClick={() => setCarrier('')}
                                className="px-1.5 py-0.5 rounded text-[10px] font-medium text-zinc-400 hover:text-zinc-900 cursor-pointer"
                              >
                                {isAr ? 'مسح' : 'Clear'}
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={carrier}
                          onChange={(e) => setCarrier(e.target.value)}
                          placeholder={isAr ? 'اختياري — اتركه فارغاً أو اكتب اسم الشركة' : 'Optional — leave blank or enter carrier name'}
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Live Customer Preview of Handover Card */}
                    {['shipped', 'out_for_delivery', 'delivered'].includes(draftStatus) && (
                      <div className="p-3.5 rounded-lg bg-[#111111] text-white space-y-1.5">
                        <p className="text-[10px] text-neutral-400">
                          {isAr ? 'معاينة ما سيظهر للعميل في صفحة التتبع:' : 'Live preview on customer tracking page:'}
                        </p>
                        <p className="text-xs font-bold">
                          {isAr ? 'تم تسليم طلبك لشركة الشحن' : 'Handed Over to Shipping Carrier'}
                          {carrier.trim() ? ` · ${carrier.trim()}` : ''}
                        </p>
                        {effectiveTrackingCode ? (
                          <p className="text-xs text-neutral-300">
                            {isAr ? 'رقم شحنتك: ' : 'Your shipment number: '}
                            <span className="font-mono font-bold text-white" dir="ltr">
                              {effectiveTrackingCode}
                            </span>
                          </p>
                        ) : (
                          <p className="text-xs text-neutral-300">
                            {isAr
                              ? 'تم التسليم بنجاح بدون رقم تتبع — سيتواصل مندوب التوصيل مع العميل هاتفياً قبل الوصول.'
                              : 'Handed over cleanly without a waybill number — courier will call the customer directly.'}
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                        {isAr ? 'ملاحظة للعميل في صفحة التتبع (اختياري)' : 'Customer Studio Note (Optional)'}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={trackingNote}
                          onChange={(e) => setTrackingNote(e.target.value)}
                          placeholder={
                            isAr
                              ? 'مثال: تم تغليف المجسم بعناية وتسليمه لشركة الشحن اليوم'
                              : 'e.g. Carefully packed and handed over to carrier today'
                          }
                          className="flex-1 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={saving || !hasUnsavedChanges}
                          onClick={() => applyTrackingUpdate()}
                          className={`h-9 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 disabled:opacity-40 ${
                            hasUnsavedChanges
                              ? 'bg-[var(--brand-accent)] text-white hover:opacity-95 shadow-sm'
                              : 'bg-zinc-950 text-white'
                          }`}
                        >
                          {saving
                            ? isAr
                              ? 'جاري الحفظ...'
                              : 'Saving...'
                            : hasUnsavedChanges
                            ? isAr
                              ? 'حفظ التغييرات *'
                              : 'Save Changes *'
                            : isAr
                            ? 'تم الحفظ'
                            : 'Saved'}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (selectedOrder.shipping_carrier || selectedOrder.tracking_code || selectedOrder.tracking_note) ? (
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                  <h3 className="font-bold text-zinc-950 dark:text-white">
                    {isAr ? 'بيانات الشحن الحالية' : 'Current Courier Details'}
                  </h3>
                  <div className="flex flex-wrap items-center gap-4 text-zinc-600 dark:text-zinc-300">
                    {selectedOrder.shipping_carrier && <span>{selectedOrder.shipping_carrier}</span>}
                    {selectedOrder.tracking_code && <span className="font-mono font-semibold">{selectedOrder.tracking_code}</span>}
                  </div>
                  {selectedOrder.tracking_note && (
                    <p className="text-[11px] text-zinc-500">{selectedOrder.tracking_note}</p>
                  )}
                </div>
              ) : null}

              {/* Smart Status-Gated WhatsApp Communication Panel */}
              {canPii && (canEdit || canNotes) && (
                <WhatsAppDispatchPanel
                  order={selectedOrder}
                  hasUnsavedChanges={hasUnsavedChanges}
                  onOrderUpdated={(updated) => {
                    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                  }}
                />
              )}

              {/* Items + Timeline */}
              <div className="grid sm:grid-cols-2 gap-4">
                {/* Items */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-zinc-950 dark:text-white flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      <span>{isAr ? 'المنتجات المطلوبة' : 'Order Items'}</span>
                    </h3>
                    <span className="text-[11px] text-zinc-500">
                      {getPaymentStatusLabel(selectedOrder.payment_status, lang)}
                    </span>
                  </div>
                  <div className="space-y-2.5 max-h-48 overflow-y-auto">
                    {selectedOrder.items?.map((item) => (
                      <div key={item.id} className="flex items-center gap-2.5 text-xs">
                        <div className="w-9 h-9 rounded bg-zinc-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                          <ResilientImage src={item.product_image} alt={item.product_name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{item.product_name}</p>
                          <p className="text-[11px] text-zinc-500">
                            {item.quantity} × {item.unit_price.toLocaleString()} {t('currency')}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tracking History Timeline */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                  <h3 className="text-xs font-bold text-zinc-950 dark:text-white">{t('trackTimelineTitle')}</h3>
                  <div className="space-y-3 max-h-48 overflow-y-auto pe-1">
                    {!selectedOrder.tracking_events || selectedOrder.tracking_events.length === 0 ? (
                      <p className="text-xs text-zinc-500">{isAr ? 'لا يوجد سجل تحديثات بعد.' : 'No events logged yet.'}</p>
                    ) : (
                      selectedOrder.tracking_events.map((ev) => (
                        <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                          <span
                            className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                            style={{ backgroundColor: 'var(--brand-accent)' }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-zinc-950 dark:text-white">
                                {getOrderStatusLabel(ev.status, lang)}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                                {ev.created_at.slice(0, 16)}
                              </span>
                            </div>
                            {ev.note && <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">{ev.note}</p>}
                            <p className="text-[10px] text-zinc-400 mt-0.5">{ev.actor_name}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {canExport && (
        <OrderReportModal
          order={selectedOrder}
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          onOrderUpdated={(updated) => {
            setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
          }}
        />
      )}
    </div>
  );
}
