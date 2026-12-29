import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Edit3,
  Eye,
  FileText,
  MessageCircle,
  Mic,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Truck,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { getGovernorateLabel, getOrderStatusLabel, getPaymentStatusLabel, translateServerError } from '../i18n';
import { OrderReportModal } from '../components/OrderReportModal';
import { BulkOrderReportModal } from '../components/BulkOrderReportModal';
import { ManualOrderModal } from './ManualOrderModal';
import { WhatsAppDispatchPanel } from './WhatsAppDispatchPanel';
import { formatOrderPaymentMethod, PAYMENT_METHOD_OPTIONS } from '../components/OrderReportSheet';
import { safeImageSrc, safeProofSrc, sanitizeCsvCell } from '../utils/urlSafety';
import type {
  Customer,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  PaginatedOrdersResponse,
  PaymentPlan,
  PaymentStatus,
  Product,
  RefundStatus,
  VoiceStatus,
} from '../types';

const PAYMENT_STATUSES: PaymentStatus[] = ['paid', 'pending', 'pending_verification', 'rejected', 'refunded'];

const ORDER_STATUSES: OrderStatus[] = [
  'new',
  'pending_payment',
  'payment_pending_verification',
  'paid',
  'processing',
  'ready_for_shipping',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'refunded',
];

const VOICE_STATUS_META: Record<
  VoiceStatus,
  { ar: string; en: string; badgeClass: string }
> = {
  not_needed: {
    ar: 'بدون صوت مخصص',
    en: 'No Custom Voice',
    badgeClass: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  },
  awaiting_audio: {
    ar: 'بانتظار الصوت 🎙️',
    en: 'Awaiting Audio 🎙️',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  audio_received: {
    ar: 'تم استلام الصوت',
    en: 'Audio Received',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  installed_tested: {
    ar: 'تم تركيب واختبار الصوت ✓',
    en: 'Voice Tested ✓',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

const ORDER_SOURCES: Array<{ value: OrderSource; ar: string; en: string }> = [
  { value: 'website', ar: 'الموقع الإلكتروني', en: 'Website' },
  { value: 'whatsapp', ar: 'واتساب', en: 'WhatsApp' },
  { value: 'instagram', ar: 'إنستجرام', en: 'Instagram' },
  { value: 'tiktok', ar: 'تيك توك', en: 'TikTok' },
  { value: 'phone', ar: 'مكالمة هاتفية', en: 'Phone Call' },
];

interface EditableLineItem {
  key: string;
  id?: number;
  product_id: number | null;
  product_name: string;
  product_sku: string;
  product_image: string;
  variant_label: string;
  unit_price: number;
  quantity: number;
}

function getOrderCodAmount(ord: Order): number {
  const paid =
    Number(ord.amount_due_now) >= 0 && ord.amount_due_now !== undefined
      ? Number(ord.amount_due_now)
      : ord.payment_plan === 'full_100'
      ? ord.total_amount
      : Math.round(ord.total_amount * 0.5);
  return Math.max(0, ord.total_amount - paid);
}

function csvEscape(value: string | number | null | undefined): string {
  const str = sanitizeCsvCell(String(value ?? ''));
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminOrders() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const { showToast, refreshStore, lang, t, products: storeProducts, settings, route } = useStore();
  const isAr = lang === 'ar';
  const cur = t('currency');
  const canCreate = can('orders.create');
  const canEdit = can('orders.edit');
  const canApprovePayment = can('orders.approve_payment');
  const canRefund = can('orders.refunds');
  const canDelete = can('orders.delete');
  const canExport = can('orders.export');
  const canNotes = can('orders.internal_notes');
  const canPii = can('orders.customer_pii');
  const canPaymentDetails = can('orders.payment_details');
  const canCodSettle = can('finance.cod_settle');
  const canCustomersView = can('customers.view');
  const canProductsView = can('products.view');

  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedOrderNum, setCopiedOrderNum] = useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [voiceFilter, setVoiceFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalOrdersCount, setTotalOrdersCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Multi-select for Bulk Print & Shipping CSV Export
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkPrintOpen, setBulkPrintOpen] = useState(false);

  // Modals
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [reportOrder, setReportOrder] = useState<Order | null>(null);
  const [proofLightboxUrl, setProofLightboxUrl] = useState<string | null>(null);
  const [proofZoom, setProofZoom] = useState<number>(1);
  const [deleteTargetOrder, setDeleteTargetOrder] = useState<Order | null>(null);
  const [confirmTestDelete, setConfirmTestDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const pendingDeepLinkOrderRef = useRef<string | null>(null);
  const lastConsumedRouteRef = useRef<string>('');

  // Explicit Save Draft States (NEVER overwritten by background polling)
  const [editingOrderBody, setEditingOrderBody] = useState(false);
  const [internalNotes, setInternalNotes] = useState('');
  const [shippingCarrier, setShippingCarrier] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [trackingNote, setTrackingNote] = useState('');
  const [draftOrderStatus, setDraftOrderStatus] = useState<OrderStatus>('new');
  const [draftPaymentMethod, setDraftPaymentMethod] = useState<string>('whatsapp');
  const [draftPaymentStatus, setDraftPaymentStatus] = useState<PaymentStatus>('pending');
  const [draftVoiceStatus, setDraftVoiceStatus] = useState<VoiceStatus>('not_needed');
  const [draftVoiceNote, setDraftVoiceNote] = useState('');
  const [draftCodSettled, setDraftCodSettled] = useState(false);

  // Full Order Edit Drafts
  const [draftCustomerName, setDraftCustomerName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftWhatsapp, setDraftWhatsapp] = useState('');
  const [draftGovernorate, setDraftGovernorate] = useState('');
  const [draftCity, setDraftCity] = useState('');
  const [draftAddress, setDraftAddress] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftOrderSource, setDraftOrderSource] = useState<OrderSource>('website');
  const [draftShippingCost, setDraftShippingCost] = useState<number>(0);
  const [draftDiscountAmount, setDraftDiscountAmount] = useState<number>(0);
  const [draftPaymentPlan, setDraftPaymentPlan] = useState<PaymentPlan>('deposit_50');
  const [draftAmountDueNow, setDraftAmountDueNow] = useState<string>('');
  const [draftItems, setDraftItems] = useState<EditableLineItem[]>([]);
  const [addEditProdId, setAddEditProdId] = useState<string>('');
  const [refundAmountInput, setRefundAmountInput] = useState<string>('');
  const [refundStatusInput, setRefundStatusInput] = useState<RefundStatus>('executed');
  const [refundReasonInput, setRefundReasonInput] = useState<string>('');

  const [updating, setUpdating] = useState(false);

  const catalogProducts = useMemo(
    () => (adminProducts.length > 0 ? adminProducts : storeProducts),
    [adminProducts, storeProducts]
  );

  const governorates = useMemo(() => {
    const rates = settings?.shipping?.governorateRates || { Cairo: 97, Giza: 97, Alexandria: 102 };
    return Object.keys(rates);
  }, [settings]);

  const customerMap = useMemo(() => {
    const byId = new Map<number, Customer>();
    const byPhone = new Map<string, Customer>();
    for (const c of customers) {
      byId.set(c.id, c);
      if (c.phone) byPhone.set(c.phone.trim(), c);
    }
    return { byId, byPhone };
  }, [customers]);

  const getCustomerForOrder = useCallback(
    (ord: Order): Customer | undefined => {
      if (ord.customer_id && customerMap.byId.has(ord.customer_id)) {
        return customerMap.byId.get(ord.customer_id);
      }
      return customerMap.byPhone.get(ord.phone.trim());
    },
    [customerMap]
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('search', search.trim());
        if (statusFilter !== 'all') qs.set('status', statusFilter);
        if (paymentStatusFilter !== 'all') qs.set('paymentStatus', paymentStatusFilter);
        if (paymentFilter !== 'all') qs.set('paymentMethod', paymentFilter);
        if (voiceFilter !== 'all') qs.set('voiceStatus', voiceFilter);
        if (dateFrom) qs.set('dateFrom', dateFrom);
        if (dateTo) qs.set('dateTo', dateTo);
        qs.set('sort', sortBy);
        qs.set('paginated', '1');
        qs.set('page', String(page));
        qs.set('limit', '25');

        const [ordersPayload, custRows] = await Promise.all([
          adminFetch<PaginatedOrdersResponse | Order[]>(`/api/admin/orders?${qs.toString()}`),
          canCustomersView
            ? adminFetch<Customer[]>('/api/admin/customers').catch(() => [] as Customer[])
            : Promise.resolve([] as Customer[]),
        ]);
        const rows = Array.isArray(ordersPayload) ? ordersPayload : ordersPayload.items || [];
        const total = Array.isArray(ordersPayload) ? rows.length : ordersPayload.total ?? rows.length;
        const pages = Array.isArray(ordersPayload) ? 1 : ordersPayload.totalPages ?? 1;
        setOrders(rows);
        setTotalOrdersCount(total);
        setTotalPages(pages);
        if (custRows.length > 0) setCustomers(custRows);
        setSelectedOrder((prev) => (prev ? rows.find((r) => r.id === prev.id) || prev : null));
      } catch (err) {
        if (!silent) {
          showToast(
            translateServerError(err instanceof Error ? err.message : '', lang) || t('errors.requestFailed'),
            'error'
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [adminFetch, canCustomersView, dateFrom, dateTo, lang, page, paymentFilter, paymentStatusFilter, search, showToast, sortBy, statusFilter, t, voiceFilter]
  );

  useEffect(() => {
    if (route === lastConsumedRouteRef.current) return;
    const qIdx = route.indexOf('?');
    if (qIdx === -1) return;
    const params = new URLSearchParams(route.slice(qIdx + 1));
    const targetOrder = (params.get('order') || '').trim();
    if (!targetOrder) return;
    lastConsumedRouteRef.current = route;
    pendingDeepLinkOrderRef.current = targetOrder.toUpperCase();
    setStatusFilter('all');
    setPaymentStatusFilter('all');
    setPaymentFilter('all');
    setVoiceFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
    setSearch(targetOrder);
  }, [route]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, paymentStatusFilter, paymentFilter, voiceFilter, dateFrom, dateTo, sortBy]);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    if (!canProductsView) {
      if (storeProducts[0]) setAddEditProdId((prev) => prev || String(storeProducts[0].id));
      return;
    }
    adminFetch<Product[]>('/api/admin/products')
      .then((list) => {
        setAdminProducts(list);
        if (list[0]) setAddEditProdId((prev) => prev || String(list[0].id));
      })
      .catch(() => {
        if (storeProducts[0]) setAddEditProdId((prev) => prev || String(storeProducts[0].id));
      });
  }, [adminFetch, canProductsView, storeProducts]);

  useAdminLiveSync(() => {
    void load(true);
  }, 8000);

  const filteredOrders = useMemo(() => {
    if (voiceFilter === 'all') return orders;
    return orders.filter((o) => (o.voice_status || 'awaiting_audio') === voiceFilter);
  }, [orders, voiceFilter]);

  const selectedOrdersList = useMemo(
    () => orders.filter((o) => selectedIds.includes(o.id)),
    [orders, selectedIds]
  );

  const allVisibleSelected =
    filteredOrders.length > 0 && filteredOrders.every((o) => selectedIds.includes(o.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(filteredOrders.map((o) => o.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredOrders.map((o) => o.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExportShippingCsv = () => {
    if (!canExport) return;
    const list = selectedOrdersList.length > 0 ? selectedOrdersList : filteredOrders;
    if (list.length === 0) {
      showToast(isAr ? 'لا توجد طلبات للتصدير.' : 'No orders to export.', 'error');
      return;
    }
    const headers = [
      'Order Number',
      'Customer Name',
      ...(canPii ? ['Phone', 'WhatsApp'] : []),
      'Governorate',
      'City',
      ...(canPii ? ['Address'] : []),
      'Items Summary',
      'Total Pieces',
      'Grand Total (EGP)',
      'Prepaid Deposit (EGP)',
      'COD Amount To Collect (EGP)',
      'Voice Status',
      'Order Status',
      'Customer Notes',
    ];
    const rows = list.map((ord) => {
      const paid =
        ord.amount_due_now !== undefined
          ? Number(ord.amount_due_now)
          : ord.payment_plan === 'full_100'
          ? ord.total_amount
          : Math.round(ord.total_amount * 0.5);
      const cod = Math.max(0, ord.total_amount - paid);
      const itemsText = (ord.items || [])
        .map((it) => `${it.product_name}${it.variant_label ? ` (${it.variant_label})` : ''} x${it.quantity}`)
        .join(' | ');
      const totalPcs = (ord.items || []).reduce((s, i) => s + i.quantity, 0);
      const voiceLabel = VOICE_STATUS_META[ord.voice_status || 'not_needed']?.ar || '';
      return [
        ord.order_number,
        ord.customer_name,
        ...(canPii ? [ord.phone, ord.whatsapp || ord.phone] : []),
        ord.governorate,
        ord.city || '',
        ...(canPii ? [ord.address] : []),
        itemsText,
        totalPcs,
        ord.total_amount,
        paid,
        cod,
        voiceLabel,
        getOrderStatusLabel(ord.order_status, lang),
        ord.notes || '',
      ]
        .map(csvEscape)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(csvEscape).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2b-SAYS-shipping-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(
      isAr
        ? `تم تصدير شيت الشحن لعدد ${list.length} طلب بنجاح!`
        : `Exported shipping sheet for ${list.length} order(s)!`
    );
  };

  const syncDraftsFromOrder = (ord: Order) => {
    setEditingOrderBody(false);
    setInternalNotes(ord.internal_notes || '');
    setShippingCarrier(ord.shipping_carrier || '');
    setTrackingCode(ord.tracking_code || '');
    setTrackingNote(ord.tracking_note || '');
    setDraftOrderStatus(ord.order_status);
    setDraftPaymentMethod(ord.payment_method);
    setDraftPaymentStatus(ord.payment_status);
    setDraftVoiceStatus(ord.voice_status || 'not_needed');
    setDraftVoiceNote(ord.voice_note || '');
    setDraftCodSettled(Boolean(ord.cod_settled));

    setDraftCustomerName(ord.customer_name || '');
    setDraftPhone(ord.phone || '');
    setDraftWhatsapp(ord.whatsapp || ord.phone || '');
    setDraftGovernorate(ord.governorate || 'Cairo');
    setDraftCity(ord.city || '');
    setDraftAddress(ord.address || '');
    setDraftNotes(ord.notes || '');
    setDraftOrderSource(ord.order_source || 'website');
    setDraftShippingCost(Number(ord.shipping_cost || 0));
    setDraftDiscountAmount(Number(ord.discount_amount || 0));
    setDraftPaymentPlan(ord.payment_plan === 'full_100' ? 'full_100' : 'deposit_50');
    setDraftAmountDueNow(
      ord.amount_due_now !== undefined ? String(ord.amount_due_now) : ''
    );
    setDraftItems(
      (ord.items || []).map((it: OrderItem, idx: number) => ({
        key: `${it.id || idx}-${it.product_sku}`,
        id: it.id,
        product_id: it.product_id,
        product_name: it.product_name,
        product_sku: it.product_sku,
        product_image: it.product_image || '',
        variant_label: it.variant_label || '',
        unit_price: Number(it.unit_price || 0),
        quantity: Number(it.quantity || 1),
      }))
    );
    setRefundAmountInput(ord.refunded_amount && ord.refunded_amount > 0 ? String(ord.refunded_amount) : '');
    setRefundStatusInput(
      ord.refund_status && ord.refund_status !== 'none' ? ord.refund_status : 'executed'
    );
    setRefundReasonInput(ord.refund_reason || '');
  };

  const openOrder = useCallback((ord: Order) => {
    setSelectedOrder(ord);
    syncDraftsFromOrder(ord);
  }, []);

  useEffect(() => {
    const targetCode = pendingDeepLinkOrderRef.current;
    if (!targetCode || orders.length === 0) return;
    const match = orders.find((o) => String(o.order_number || '').trim().toUpperCase() === targetCode);
    if (match) {
      pendingDeepLinkOrderRef.current = null;
      openOrder(match);
    }
  }, [orders, openOrder]);

  const editedSubtotal = useMemo(
    () => draftItems.reduce((s, it) => s + it.unit_price * it.quantity, 0),
    [draftItems]
  );
  const editedTotal = useMemo(
    () => Math.max(0, editedSubtotal - Math.min(editedSubtotal, draftDiscountAmount) + draftShippingCost),
    [editedSubtotal, draftDiscountAmount, draftShippingCost]
  );
  const editedPaidNow = useMemo(() => {
    if (draftAmountDueNow.trim() !== '' && Number.isFinite(Number(draftAmountDueNow))) {
      return Math.max(0, Math.min(editedTotal, Math.round(Number(draftAmountDueNow))));
    }
    return draftPaymentPlan === 'full_100' ? editedTotal : Math.round(editedTotal * 0.5);
  }, [draftAmountDueNow, draftPaymentPlan, editedTotal]);
  const editedCodRemaining = Math.max(0, editedTotal - editedPaidNow);

  const itemsModified = useMemo(() => {
    if (!selectedOrder) return false;
    const orig = selectedOrder.items || [];
    if (orig.length !== draftItems.length) return true;
    return draftItems.some((d, i) => {
      const o = orig[i];
      return (
        d.product_name !== o.product_name ||
        d.variant_label !== (o.variant_label || '') ||
        d.unit_price !== o.unit_price ||
        d.quantity !== o.quantity ||
        d.product_id !== o.product_id
      );
    });
  }, [selectedOrder, draftItems]);

  const hasUnsavedOrderChanges = Boolean(
    selectedOrder &&
      ((canEdit &&
        (draftOrderStatus !== selectedOrder.order_status ||
          draftPaymentMethod !== selectedOrder.payment_method ||
          draftVoiceStatus !== (selectedOrder.voice_status || 'not_needed') ||
          draftVoiceNote !== (selectedOrder.voice_note || '') ||
          shippingCarrier !== (selectedOrder.shipping_carrier || '') ||
          trackingCode !== (selectedOrder.tracking_code || '') ||
          trackingNote !== (selectedOrder.tracking_note || '') ||
          draftGovernorate !== (selectedOrder.governorate || '') ||
          draftCity !== (selectedOrder.city || '') ||
          draftNotes !== (selectedOrder.notes || '') ||
          draftOrderSource !== (selectedOrder.order_source || 'website') ||
          draftShippingCost !== Number(selectedOrder.shipping_cost || 0) ||
          draftDiscountAmount !== Number(selectedOrder.discount_amount || 0) ||
          draftPaymentPlan !== (selectedOrder.payment_plan === 'full_100' ? 'full_100' : 'deposit_50') ||
          (draftAmountDueNow !== '' &&
            Number(draftAmountDueNow) !== Number(selectedOrder.amount_due_now ?? -1)) ||
          itemsModified ||
          (canPii &&
            (draftCustomerName !== (selectedOrder.customer_name || '') ||
              draftPhone !== (selectedOrder.phone || '') ||
              draftWhatsapp !== (selectedOrder.whatsapp || selectedOrder.phone || '') ||
              draftAddress !== (selectedOrder.address || ''))))) ||
        (canApprovePayment && draftPaymentStatus !== selectedOrder.payment_status) ||
        (canCodSettle && draftCodSettled !== Boolean(selectedOrder.cod_settled)) ||
        (canNotes && internalNotes !== (selectedOrder.internal_notes || '')))
  );

  const updateOrder = async (extraPayload: Record<string, unknown> = {}) => {
    if (!selectedOrder || updating) return;
    if (editingOrderBody && draftItems.length === 0) {
      showToast(isAr ? 'يجب أن يحتوي الطلب على منتج واحد على الأقل.' : 'Order must have at least one item.', 'error');
      return;
    }
    setUpdating(true);
    try {
      const methodChanged = draftPaymentMethod !== selectedOrder.payment_method;
      const bodyPayload: Record<string, unknown> = {
        expected_updated_at: selectedOrder.updated_at,
      };
      if (canEdit) {
        bodyPayload.order_status = draftOrderStatus;
        bodyPayload.payment_method = draftPaymentMethod;
        if (methodChanged) bodyPayload.payment_method_label = '';
        bodyPayload.voice_status = draftVoiceStatus;
        bodyPayload.voice_note = draftVoiceNote;
        bodyPayload.shipping_carrier = shippingCarrier;
        bodyPayload.tracking_code = trackingCode;
        bodyPayload.tracking_note = trackingNote;
        bodyPayload.governorate = draftGovernorate;
        bodyPayload.city = draftCity.trim();
        bodyPayload.notes = draftNotes.trim();
        bodyPayload.order_source = draftOrderSource;
        bodyPayload.shipping_cost = draftShippingCost;
        bodyPayload.discount_amount = draftDiscountAmount;
        bodyPayload.payment_plan = draftPaymentPlan;
        bodyPayload.amount_due_now = editedPaidNow;
        if (canPii) {
          bodyPayload.customer_name = draftCustomerName.trim() || selectedOrder.customer_name;
          bodyPayload.phone = draftPhone.trim() || selectedOrder.phone;
          bodyPayload.whatsapp = draftWhatsapp.trim() || draftPhone.trim() || selectedOrder.phone;
          bodyPayload.address = draftAddress.trim() || selectedOrder.address;
        }
        if (itemsModified) {
          bodyPayload.items = draftItems.map((it) => ({
            id: it.id,
            product_id: it.product_id,
            product_name: it.product_name,
            product_sku: it.product_sku,
            product_image: it.product_image,
            variant_label: it.variant_label,
            unit_price: it.unit_price,
            quantity: it.quantity,
          }));
        }
      }
      if (canApprovePayment && draftPaymentStatus !== selectedOrder.payment_status) {
        bodyPayload.payment_status = draftPaymentStatus;
      }
      if (canCodSettle && draftCodSettled !== Boolean(selectedOrder.cod_settled)) {
        bodyPayload.cod_settled = draftCodSettled;
      }
      if (canNotes && internalNotes !== (selectedOrder.internal_notes || '')) {
        bodyPayload.internal_notes = internalNotes;
      }
      Object.assign(bodyPayload, extraPayload);

      const updated = await adminFetch<Order>(`/api/admin/orders/${selectedOrder.id}`, {
        method: 'PUT',
        body: JSON.stringify(bodyPayload),
      });
      setSelectedOrder(updated);
      syncDraftsFromOrder(updated);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      showToast(isAr ? 'تم حفظ جميع تعديلات الطلب بنجاح.' : 'Order changes saved.');
      await refreshStore(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update failed';
      showToast(msg, 'error');
      if (/another session|already approved|already rejected|already been executed/i.test(msg)) {
        await load(true);
      }
    } finally {
      setUpdating(false);
    }
  };

  const handleCopyOrderNumber = async (orderNumber: string) => {
    try {
      await navigator.clipboard.writeText(orderNumber);
      setCopiedOrderNum(orderNumber);
      showToast(t('orderNumberCopied'));
      setTimeout(() => setCopiedOrderNum((prev) => (prev === orderNumber ? null : prev)), 2000);
    } catch {
      showToast(orderNumber, 'info');
    }
  };

  const isOrderIncomplete = (ord: Order) =>
    ['new', 'pending_payment', 'payment_pending_verification', 'cancelled', 'refunded'].includes(ord.order_status) ||
    ['pending', 'pending_verification', 'rejected', 'refunded'].includes(ord.payment_status);

  const promptDeleteOrder = (ord: Order) => {
    if (!canDelete) return;
    setConfirmTestDelete(false);
    setDeleteTargetOrder(ord);
  };

  const handleConfirmDeleteOrder = async () => {
    if (!deleteTargetOrder || !canDelete || deleting) return;
    const incomplete = isOrderIncomplete(deleteTargetOrder);
    if (!incomplete && !confirmTestDelete) return;
    setDeleting(true);
    try {
      await adminFetch(`/api/admin/orders/${deleteTargetOrder.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmTestOrder: !incomplete && confirmTestDelete }),
      });
      if (selectedOrder?.id === deleteTargetOrder.id) setSelectedOrder(null);
      if (reportOrder?.id === deleteTargetOrder.id) setReportOrder(null);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTargetOrder.id));
      setDeleteTargetOrder(null);
      showToast(t('orderDeletedToast'));
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('errors.requestFailed'),
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const renderCustomerBadges = (ord: Order) => {
    const cust = getCustomerForOrder(ord);
    if (!cust) return null;
    const returnsCount = Number(cust.returned_orders_count || 0);
    return (
      <span className="inline-flex items-center gap-1 flex-wrap">
        {cust.segment === 'vip' && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
            <Crown className="w-2.5 h-2.5" />
            VIP
          </span>
        )}
        {cust.segment === 'blacklist' && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[10px] font-bold">
            <ShieldAlert className="w-2.5 h-2.5" />
            {isAr ? 'محظور' : 'Blacklist'}
          </span>
        )}
        {returnsCount > 0 && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
            <AlertTriangle className="w-2.5 h-2.5" />
            {isAr ? `مرتجعات (${returnsCount})` : `Returns (${returnsCount})`}
          </span>
        )}
      </span>
    );
  };

  const selectedOrderCustomer = selectedOrder ? getCustomerForOrder(selectedOrder) : undefined;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display admin-page-title font-bold text-zinc-950">
              {isAr ? 'إدارة الطلبات' : 'Orders Management'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-md bg-zinc-950 text-white text-xs font-bold tabular-nums">
              {totalOrdersCount.toLocaleString()} {isAr ? 'طلب' : 'orders'}
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isAr
              ? 'إنشاء طلبات يدوية، تتبع الصوت المخصص، طباعة جماعية، شيت الشحن، ورسائل واتساب جاهزة.'
              : 'Manual orders, custom voice tracking, bulk PDF print, shipping sheets, and 1-click WhatsApp templates.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] sm:min-h-[38px] rounded-lg bg-[#111111] text-white text-xs font-bold hover:bg-neutral-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'إنشاء طلب يدوي' : 'New Manual Order'}</span>
            </button>
          )}
          {canExport && (
            <button
              type="button"
              onClick={handleExportShippingCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] sm:min-h-[38px] rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'شيت الشحن Excel' : 'Shipping CSV'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void load(false)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] sm:min-h-[38px] rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5 sm:gap-3 p-3 sm:p-4 rounded-xl bg-white border border-zinc-200">
        <div className="relative col-span-full lg:flex-1 lg:min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              const trimmed = val.trim().toUpperCase();
              if ((trimmed.startsWith('2BS-') || trimmed.startsWith('13PX-')) && trimmed.length >= 9) {
                const exact = orders.find((o) => o.order_number.toUpperCase() === trimmed);
                if (exact) openOrder(exact);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && search.trim()) {
                const trimmed = search.trim().toUpperCase();
                const exact =
                  orders.find((o) => o.order_number.toUpperCase() === trimmed) ||
                  (filteredOrders.length === 1 ? filteredOrders[0] : undefined);
                if (exact) openOrder(exact);
              }
            }}
            placeholder={
              isAr
                ? 'ابحث أو امسح الباركود برقم الطلب أو الاسم أو الهاتف...'
                : 'Order ID (or scan barcode), customer name, or phone...'
            }
            className="w-full h-10 sm:h-9 ps-9 pe-3 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-950 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900"
        >
          <option value="all">{isAr ? 'كل الحالات' : 'All Order Statuses'}</option>
          <option value="incomplete">{t('filterIncompleteOrders')}</option>
          {ORDER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {getOrderStatusLabel(st, lang)}
            </option>
          ))}
        </select>

        <select
          value={voiceFilter}
          onChange={(e) => setVoiceFilter(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900"
        >
          <option value="all">{isAr ? '🎙️ كل حالات الصوت' : '🎙️ All Voice Stages'}</option>
          <option value="awaiting_audio">{isAr ? 'بانتظار الصوت من العميل' : 'Awaiting Audio'}</option>
          <option value="audio_received">{isAr ? 'تم استلام الصوت' : 'Audio Received'}</option>
          <option value="installed_tested">{isAr ? 'تم التركيب والاختبار ✓' : 'Installed & Tested'}</option>
          <option value="not_needed">{isAr ? 'بدون صوت مخصص' : 'No Custom Voice'}</option>
        </select>

        <select
          value={paymentStatusFilter}
          onChange={(e) => setPaymentStatusFilter(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900"
        >
          <option value="all">{isAr ? 'كل حالات الدفع' : 'All Payment Statuses'}</option>
          {PAYMENT_STATUSES.map((ps) => (
            <option key={ps} value={ps}>
              {getPaymentStatusLabel(ps, lang)}
            </option>
          ))}
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900"
        >
          <option value="all">{isAr ? 'كل طرق الدفع' : 'All Payment Methods'}</option>
          {PAYMENT_METHOD_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {isAr ? opt.ar : opt.en}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'highest' | 'lowest')}
          className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900"
        >
          <option value="newest">{isAr ? 'الأحدث أولاً' : 'Newest First'}</option>
          <option value="oldest">{isAr ? 'الأقدم أولاً' : 'Oldest First'}</option>
          <option value="highest">{isAr ? 'الأعلى قيمة' : 'Highest Total'}</option>
          <option value="lowest">{isAr ? 'الأقل قيمة' : 'Lowest Total'}</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900"
        />
      </div>

      {/* Bulk Action Bar (Appears when 1+ orders selected) */}
      {canExport && selectedIds.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-[#111111] text-white flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold">
            {isAr
              ? `تم تحديد ${selectedIds.length} طلب`
              : `${selectedIds.length} order(s) selected`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBulkPrintOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-[#111111] text-xs font-bold hover:bg-neutral-100 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isAr ? `طباعة جماعية PDF (${selectedIds.length})` : `Bulk Print PDFs (${selectedIds.length})`}</span>
            </button>
            <button
              type="button"
              onClick={handleExportShippingCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isAr ? `تصدير شيت الشحن (${selectedIds.length})` : `Export Shipping Sheet (${selectedIds.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 rounded-lg text-xs text-neutral-300 hover:text-white cursor-pointer"
            >
              {isAr ? 'إلغاء التحديد' : 'Clear'}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Orders Card View */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
            {isAr ? 'جاري تحميل الطلبات...' : 'Loading orders...'}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
            {isAr ? 'لا توجد طلبات مطابقة.' : 'No orders found matching your filters.'}
          </div>
        ) : (
          filteredOrders.map((ord) => {
            const voiceMeta = ord.voice_status && ord.voice_status !== 'not_needed' ? VOICE_STATUS_META[ord.voice_status] : null;
            return (
              <div
                key={ord.id}
                className={`p-3.5 rounded-xl bg-white border space-y-3 ${
                  selectedIds.includes(ord.id) ? 'border-[#111111] ring-1 ring-[#111111]' : 'border-zinc-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(ord.id)}
                      onChange={() => toggleSelectOne(ord.id)}
                      className="w-4 h-4 rounded border-zinc-300 cursor-pointer"
                    />
                    <span className="font-mono text-sm font-bold text-zinc-950 truncate">{ord.order_number}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrderNumber(ord.order_number)}
                      aria-label={t('copyOrderNumber')}
                      className="p-1 rounded border border-zinc-200 text-zinc-500 hover:text-zinc-950 cursor-pointer shrink-0"
                    >
                      {copiedOrderNum === ord.order_number ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500 shrink-0">{ord.created_at.slice(0, 10)}</span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-zinc-950 truncate">{ord.customer_name}</p>
                      {renderCustomerBadges(ord)}
                    </div>
                    {canPii ? (
                      <a href={`tel:${ord.phone}`} className="tabular-nums text-zinc-500 underline-offset-2 hover:underline block">
                        {ord.phone}
                      </a>
                    ) : (
                      <span className="tabular-nums text-zinc-400 block" dir="ltr">
                        {ord.phone}
                      </span>
                    )}
                  </div>
                  <div className="text-end shrink-0 tabular-nums">
                    <p className="font-extrabold text-sm text-zinc-950">
                      {ord.total_amount.toLocaleString()} {cur}
                    </p>
                    <p className="text-[11px] text-amber-700 font-semibold">
                      {isAr ? 'COD:' : 'COD:'} {getOrderCodAmount(ord).toLocaleString()} {cur}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-800 font-semibold">
                    {getOrderStatusLabel(ord.order_status, lang)}
                  </span>
                  {voiceMeta && (
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${voiceMeta.badgeClass}`}>
                      {isAr ? voiceMeta.ar : voiceMeta.en}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => openOrder(ord)}
                    className="flex-1 min-h-[42px] rounded-lg bg-zinc-950 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{canEdit ? (isAr ? 'إدارة الطلب' : 'Manage') : isAr ? 'عرض الطلب' : 'View'}</span>
                  </button>
                  {canExport && (
                    <button
                      type="button"
                      onClick={() => setReportOrder(ord)}
                      className="min-h-[42px] px-3.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                  )}
                  {canDelete && isOrderIncomplete(ord) && (
                    <button
                      type="button"
                      onClick={() => promptDeleteOrder(ord)}
                      aria-label={t('deleteOrderBtn')}
                      className="min-h-[42px] min-w-[42px] px-3 rounded-lg border border-red-200 text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl bg-white border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
              <tr>
                <th className="p-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    aria-label={isAr ? 'تحديد الكل' : 'Select all'}
                    className="w-4 h-4 rounded border-zinc-300 cursor-pointer"
                  />
                </th>
                <th className="p-3.5 text-start">{isAr ? 'رقم الطلب' : 'Order ID'}</th>
                <th className="p-3.5 text-start">{isAr ? 'العميل' : 'Customer'}</th>
                <th className="p-3.5 text-start">{isAr ? 'الهاتف' : 'Phone'}</th>
                <th className="p-3.5 text-start">{isAr ? 'الصوت المخصص' : 'Voice'}</th>
                <th className="p-3.5 text-start">{isAr ? 'الدفع والتحصيل' : 'Payment / COD'}</th>
                <th className="p-3.5 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="p-3.5 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                <th className="p-3.5 text-end">{isAr ? 'الإجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-zinc-500">
                    {isAr ? 'جاري تحميل الطلبات...' : 'Loading orders...'}
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-zinc-500">
                    {isAr ? 'لا توجد طلبات مطابقة للبحث أو الفلتر.' : 'No orders found matching your filters.'}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const voiceMeta = VOICE_STATUS_META[ord.voice_status || 'not_needed'];
                  const cod = getOrderCodAmount(ord);
                  return (
                    <tr
                      key={ord.id}
                      className={`hover:bg-zinc-50 ${selectedIds.includes(ord.id) ? 'bg-zinc-50/90' : ''}`}
                    >
                      <td className="p-3.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(ord.id)}
                          onChange={() => toggleSelectOne(ord.id)}
                          className="w-4 h-4 rounded border-zinc-300 cursor-pointer"
                        />
                      </td>
                      <td className="p-3.5 font-mono font-bold text-zinc-950">
                        <div className="inline-flex items-center gap-1.5">
                          <span dir="ltr">{ord.order_number}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyOrderNumber(ord.order_number)}
                            title={t('copyOrderNumber')}
                            className="p-1 rounded border border-zinc-200 text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer"
                          >
                            {copiedOrderNum === ord.order_number ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        <span className="block text-[10px] font-normal text-zinc-400 mt-0.5">
                          {ord.created_at.slice(0, 10)}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-zinc-900">{ord.customer_name}</span>
                          {renderCustomerBadges(ord)}
                        </div>
                        <span className="block text-[11px] text-zinc-400">{ord.governorate}</span>
                      </td>
                      <td className="p-3.5 tabular-nums text-zinc-600" dir="ltr">
                        {ord.phone}
                      </td>
                      <td className="p-3.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-bold ${voiceMeta.badgeClass}`}>
                          {isAr ? voiceMeta.ar : voiceMeta.en}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span className="font-semibold text-zinc-800 block">
                          {formatOrderPaymentMethod(ord.payment_method, ord.payment_method_label, lang)}
                        </span>
                        <span className="block text-[11px] text-zinc-500 tabular-nums">
                          {getPaymentStatusLabel(ord.payment_status, lang)}
                          {cod > 0 ? ` · COD ${cod.toLocaleString()} ${cur}` : ` · ${isAr ? 'مدفوع بالكامل' : 'Full Paid'}`}
                        </span>
                      </td>
                      <td className="p-3.5 font-semibold text-zinc-800">
                        {getOrderStatusLabel(ord.order_status, lang)}
                      </td>
                      <td className="p-3.5 text-end font-bold tabular-nums text-zinc-950">
                        {ord.total_amount.toLocaleString()} {cur}
                      </td>
                      <td className="p-3.5 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {canExport && (
                            <button
                              type="button"
                              onClick={() => setReportOrder(ord)}
                              title={t('reportModalTitle')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openOrder(ord)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{canEdit ? (isAr ? 'إدارة' : 'Manage') : isAr ? 'عرض' : 'View'}</span>
                          </button>
                          {canDelete && isOrderIncomplete(ord) && (
                            <button
                              type="button"
                              onClick={() => promptDeleteOrder(ord)}
                              title={t('deleteOrderBtn')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      {totalOrdersCount > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white border border-zinc-200 text-xs">
          <span className="text-zinc-600 tabular-nums">
            {isAr
              ? `عرض ${filteredOrders.length} طلب في هذه الصفحة من إجمالي ${totalOrdersCount.toLocaleString()} طلب (صفحة ${page} من ${totalPages})`
              : `Showing ${filteredOrders.length} orders on this page out of ${totalOrdersCount.toLocaleString()} matching (Page ${page} of ${totalPages})`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
            >
              {isAr ? 'السابق' : 'Previous'}
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
            >
              {isAr ? 'التالي' : 'Next'}
            </button>
          </div>
        </div>
      )}

      {/* Order Details, WhatsApp Templates, Voice Production & Full Order Editor Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-4xl max-h-[94dvh] bg-white border border-zinc-200 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-lg font-bold text-zinc-950 font-mono">
                      {selectedOrder.order_number}
                    </h2>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrderNumber(selectedOrder.order_number)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                    >
                      {copiedOrderNum === selectedOrder.order_number ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{t('copyOrderNumber')}</span>
                    </button>
                    {renderCustomerBadges(selectedOrder)}
                  </div>
                  <p className="text-xs text-zinc-500 font-mono mt-0.5">{selectedOrder.created_at}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                  className="sm:hidden w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-950 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setEditingOrderBody((v) => !v)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                      editingOrderBody
                        ? 'bg-amber-50 border-amber-400 text-amber-900'
                        : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{editingOrderBody ? (isAr ? 'إخفاء تعديل المنتجات' : 'Hide Full Editor') : isAr ? 'تعديل الطلب والمنتجات' : 'Edit Order & Items'}</span>
                  </button>
                )}
                {canExport && (
                  <button
                    type="button"
                    onClick={() => setReportOrder(selectedOrder)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تقرير PDF وباركود' : 'PDF Report'}</span>
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => promptDeleteOrder(selectedOrder)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('deleteOrderBtn')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="hidden sm:block p-1.5 text-zinc-500 hover:text-zinc-950 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-sm">
              {/* Automatic Customer Risk / VIP Alert Banner */}
              {selectedOrderCustomer &&
                (selectedOrderCustomer.segment === 'blacklist' ||
                  selectedOrderCustomer.segment === 'vip' ||
                  Number(selectedOrderCustomer.returned_orders_count || 0) > 0 ||
                  selectedOrderCustomer.customer_note) && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      selectedOrderCustomer.segment === 'blacklist'
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : Number(selectedOrderCustomer.returned_orders_count || 0) > 0
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-amber-50/70 border-amber-200 text-amber-950'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold">
                        {selectedOrderCustomer.segment === 'blacklist'
                          ? isAr
                            ? '⚠️ تنبيه: هذا العميل مُدرج في القائمة السوداء (Blacklist)!'
                            : '⚠️ Warning: This customer is Blacklisted!'
                          : selectedOrderCustomer.segment === 'vip'
                          ? isAr
                            ? '👑 عميل VIP مميز — أولوية قصوى في التجهيز والتعامل'
                            : '👑 VIP Customer — Priority handling'
                          : isAr
                          ? `⚠️ تنبيه: للعميل ${selectedOrderCustomer.returned_orders_count} طلب مرتجع/ملغي سابقاً`
                          : `⚠️ Alert: Customer has ${selectedOrderCustomer.returned_orders_count} prior returned/cancelled order(s)`}
                      </p>
                      {selectedOrderCustomer.customer_note && (
                        <p className="text-[11px] opacity-90">
                          {isAr ? 'ملاحظة ملف العميل:' : 'Customer Note:'} {selectedOrderCustomer.customer_note}
                        </p>
                      )}
                    </div>
                  </div>
                )}

              {/* Smart Status-Gated WhatsApp Communication Panel */}
              {canPii && (canEdit || canNotes) && (
                <WhatsAppDispatchPanel
                  order={selectedOrder}
                  hasUnsavedChanges={hasUnsavedOrderChanges}
                  onOrderUpdated={(updated) => {
                    setSelectedOrder(updated);
                    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                  }}
                />
              )}

              {/* Customer, Address & Full Order Editor */}
              {canEdit && editingOrderBody ? (
                <div className="p-4 rounded-xl bg-amber-50/40 border border-amber-300 space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-amber-950">
                      {isAr ? 'وضع تعديل بيانات الطلب والمنتجات بالكامل (اضغط «حفظ التعديلات» بالأسفل لتثبيت التغيير)' : 'Full Order Editing Mode (Click Save Changes below to commit)'}
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'اسم العميل' : 'Customer Name'}</label>
                      <input
                        type="text"
                        value={draftCustomerName}
                        onChange={(e) => setDraftCustomerName(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'الهاتف' : 'Phone'}</label>
                      <input
                        type="text"
                        value={draftPhone}
                        onChange={(e) => setDraftPhone(e.target.value)}
                        dir="ltr"
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'واتساب' : 'WhatsApp'}</label>
                      <input
                        type="text"
                        value={draftWhatsapp}
                        onChange={(e) => setDraftWhatsapp(e.target.value)}
                        dir="ltr"
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'المحافظة' : 'Governorate'}</label>
                      <select
                        value={draftGovernorate}
                        onChange={(e) => setDraftGovernorate(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
                      >
                        {!governorates.includes(draftGovernorate) && draftGovernorate && (
                          <option value={draftGovernorate}>{draftGovernorate}</option>
                        )}
                        {governorates.map((g) => (
                          <option key={g} value={g}>
                            {getGovernorateLabel(g, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'المدينة' : 'City'}</label>
                      <input
                        type="text"
                        value={draftCity}
                        onChange={(e) => setDraftCity(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'مصدر الطلب' : 'Order Source'}</label>
                      <select
                        value={draftOrderSource}
                        onChange={(e) => setDraftOrderSource(e.target.value as OrderSource)}
                        className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
                      >
                        {ORDER_SOURCES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {isAr ? s.ar : s.en}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'العنوان' : 'Address'}</label>
                      <input
                        type="text"
                        value={draftAddress}
                        onChange={(e) => setDraftAddress(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'ملاحظات العميل' : 'Customer Notes'}</label>
                      <input
                        type="text"
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white"
                      />
                    </div>
                  </div>

                  {/* Editable Line Items */}
                  <div className="space-y-2 pt-2 border-t border-amber-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-neutral-900">{isAr ? 'تعديل المنتجات والكميات والأسعار' : 'Edit Line Items'}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={addEditProdId}
                          onChange={(e) => setAddEditProdId(e.target.value)}
                          className="h-8 px-2 rounded-lg border border-neutral-300 bg-white max-w-[200px]"
                        >
                          {catalogProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({(p.sale_price ?? p.regular_price).toLocaleString()})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const p = catalogProducts.find((x) => x.id === Number(addEditProdId));
                            if (!p) return;
                            setDraftItems((prev) => [
                              ...prev,
                              {
                                key: `add-${p.id}-${Date.now()}`,
                                product_id: p.id,
                                product_name: p.name,
                                product_sku: p.sku,
                                product_image: p.main_image || '',
                                variant_label: p.variants?.[0]?.option_value || '',
                                unit_price: p.sale_price ?? p.regular_price,
                                quantity: 1,
                              },
                            ]);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-[#111111] text-white font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isAr ? 'إضافة' : 'Add'}</span>
                        </button>
                      </div>
                    </div>

                    {draftItems.map((it, idx) => (
                      <div key={it.key} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-neutral-200">
                        <input
                          type="text"
                          value={it.product_name}
                          onChange={(e) =>
                            setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, product_name: e.target.value } : x)))
                          }
                          className="col-span-12 sm:col-span-4 h-8 px-2 rounded border border-neutral-200 font-semibold"
                        />
                        <input
                          type="text"
                          value={it.variant_label}
                          onChange={(e) =>
                            setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, variant_label: e.target.value } : x)))
                          }
                          placeholder={isAr ? 'متغير' : 'Variant'}
                          className="col-span-5 sm:col-span-3 h-8 px-2 rounded border border-neutral-200"
                        />
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={it.unit_price}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, unit_price: Math.max(0, Number(e.target.value) || 0) } : x))
                            )
                          }
                          className="col-span-3 sm:col-span-2 h-8 px-2 rounded border border-neutral-200 tabular-nums"
                        />
                        <input
                          type="number"
                          min={1}
                          value={it.quantity}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) } : x
                              )
                            )
                          }
                          className="col-span-3 sm:col-span-2 h-8 px-2 rounded border border-neutral-200 tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-1 h-8 flex items-center justify-center text-neutral-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Shipping, Discount, Deposit */}
                  <div className="grid sm:grid-cols-4 gap-3 pt-2 border-t border-amber-200">
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'الشحن' : 'Shipping'}</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={draftShippingCost}
                        onChange={(e) => setDraftShippingCost(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'الخصم' : 'Discount'}</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={draftDiscountAmount}
                        onChange={(e) => setDraftDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'خطة الدفع' : 'Payment Plan'}</label>
                      <select
                        value={draftPaymentPlan}
                        onChange={(e) => {
                          const plan = e.target.value as PaymentPlan;
                          setDraftPaymentPlan(plan);
                          setDraftAmountDueNow(
                            String(plan === 'full_100' ? editedTotal : Math.round(editedTotal * 0.5))
                          );
                        }}
                        className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
                      >
                        <option value="deposit_50">{isAr ? 'ديبوزيت 50%' : '50% Deposit'}</option>
                        <option value="full_100">{isAr ? 'مدفوع بالكامل 100%' : '100% Full'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'المدفوع فعلياً (عربون)' : 'Prepaid Amount'}</label>
                      <input
                        type="number"
                        min={0}
                        max={editedTotal}
                        step="any"
                        value={draftAmountDueNow}
                        onChange={(e) => setDraftAmountDueNow(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-neutral-300 bg-white tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#111111] text-white tabular-nums">
                    <span>
                      {isAr ? 'الإجمالي بعد التعديل:' : 'New Total:'}{' '}
                      <strong>
                        {editedTotal.toLocaleString()} {cur}
                      </strong>
                    </span>
                    <span>
                      {isAr ? 'المدفوع:' : 'Paid:'}{' '}
                      <strong className="text-emerald-400">
                        {editedPaidNow.toLocaleString()} {cur}
                      </strong>
                    </span>
                    <span>
                      {isAr ? 'المطلوب عند الاستلام (COD):' : 'Remaining COD:'}{' '}
                      <strong className="text-amber-300">
                        {editedCodRemaining.toLocaleString()} {cur}
                      </strong>
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  {/* Read-Only Customer & Address Card */}
                  <div className="grid sm:grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
                    <div>
                      <p className="text-xs text-zinc-500">{isAr ? 'بيانات العميل' : 'Customer Details'}</p>
                      <p className="font-bold text-zinc-950 mt-0.5">{selectedOrder.customer_name}</p>
                      <p className="text-xs text-zinc-600 tabular-nums">
                        {isAr ? 'الهاتف:' : 'Phone:'} <span dir="ltr">{selectedOrder.phone}</span>
                      </p>
                      <p className="text-xs text-zinc-600 tabular-nums">
                        {isAr ? 'واتساب:' : 'WhatsApp:'} <span dir="ltr">{selectedOrder.whatsapp}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500">{isAr ? 'عنوان الشحن' : 'Shipping Destination'}</p>
                      <p className="font-medium text-zinc-900 mt-0.5">{selectedOrder.address}</p>
                      <p className="text-xs text-zinc-600">
                        {selectedOrder.city}, {selectedOrder.governorate}
                      </p>
                      {selectedOrder.notes && (
                        <p className="text-xs text-amber-700 mt-1">
                          {isAr ? 'ملاحظة:' : 'Note:'} {selectedOrder.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Order Line Items Table */}
                  <div className="border border-zinc-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                        <tr>
                          <th className="p-3 text-start">{isAr ? 'المنتج' : 'Item'}</th>
                          <th className="p-3 text-end">{isAr ? 'السعر' : 'Price'}</th>
                          <th className="p-3 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                          <th className="p-3 text-end">{isAr ? 'الإجمالي' : 'Line Total'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {selectedOrder.items?.map((item) => (
                          <tr key={item.id}>
                            <td className="p-3">
                              <p className="font-semibold text-zinc-950">{item.product_name}</p>
                              <p className="text-[11px] font-mono text-zinc-400">
                                {item.product_sku} {item.variant_label ? `/ ${item.variant_label}` : ''}
                              </p>
                            </td>
                            <td className="p-3 text-end tabular-nums text-zinc-700">
                              {item.unit_price.toLocaleString()} {cur}
                            </td>
                            <td className="p-3 text-end tabular-nums text-zinc-700">{item.quantity}</td>
                            <td className="p-3 text-end font-bold tabular-nums text-zinc-950">
                              {item.line_total.toLocaleString()} {cur}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="p-4 bg-zinc-50 border-t border-zinc-200 space-y-1 text-xs tabular-nums">
                      <div className="flex justify-between text-zinc-600">
                        <span>{isAr ? 'المجموع الفرعي' : 'Subtotal'}</span>
                        <span>{selectedOrder.subtotal.toLocaleString()} {cur}</span>
                      </div>
                      {selectedOrder.discount_amount > 0 && (
                        <div className="flex justify-between text-emerald-600">
                          <span>{isAr ? 'الخصم' : 'Discount'} {selectedOrder.coupon_code ? `(${selectedOrder.coupon_code})` : ''}</span>
                          <span>-{selectedOrder.discount_amount.toLocaleString()} {cur}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-zinc-600">
                        <span>{isAr ? 'الشحن' : 'Shipping'}</span>
                        <span>{selectedOrder.shipping_cost.toLocaleString()} {cur}</span>
                      </div>
                      <div className="flex justify-between font-display font-bold text-base text-zinc-950 pt-1">
                        <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                        <span>{selectedOrder.total_amount.toLocaleString()} {cur}</span>
                      </div>
                      <div className="flex justify-between text-amber-800 font-bold pt-1 border-t border-zinc-200">
                        <span>{isAr ? 'المطلوب تحصيله عند الاستلام (COD)' : 'COD Amount to Collect'}</span>
                        <span>{getOrderCodAmount(selectedOrder).toLocaleString()} {cur}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* InstaPay / Transfer Proof Verification Panel */}
              {(canPaymentDetails || canApprovePayment) && (selectedOrder.payment_method === 'instapay' || Boolean(selectedOrder.payment_proof_url)) && (
                <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50/60 space-y-3 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-zinc-950">
                        {isAr ? 'التحقق من إيصال التحويل (InstaPay)' : 'InstaPay / Transfer Proof Verification'}
                      </p>
                      <p className="text-xs text-zinc-600 font-mono mt-0.5">
                        {Number(selectedOrder.amount_due_now ?? selectedOrder.total_amount).toLocaleString()} {cur} /{' '}
                        {canPaymentDetails && (
                          <>
                            {isAr ? 'المرجع:' : 'Ref:'} {selectedOrder.transaction_ref || (isAr ? 'غير مرفق' : 'Not provided')} /{' '}
                          </>
                        )}
                        <span className="font-semibold text-zinc-900">{getPaymentStatusLabel(selectedOrder.payment_status, lang)}</span>
                      </p>
                    </div>
                    {canApprovePayment && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={
                            updating ||
                            selectedOrder.payment_status === 'paid' ||
                            ['cancelled', 'refunded'].includes(selectedOrder.order_status)
                          }
                          onClick={() => void updateOrder({ paymentAction: 'approve' })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-45 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isAr ? 'اعتماد الدفع' : 'Approve Payment'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            updating ||
                            selectedOrder.payment_status === 'rejected' ||
                            ['cancelled', 'refunded'].includes(selectedOrder.order_status)
                          }
                          onClick={() => void updateOrder({ paymentAction: 'reject' })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-45 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{isAr ? 'رفض الإيصال' : 'Reject Proof'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {canPaymentDetails && selectedOrder.duplicate_proof_warning && (
                    <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {isAr ? 'تحذير: احتمال تكرار إيصال التحويل' : 'Duplicate Receipt Warning'}
                        </p>
                        <p className="text-[11px] mt-0.5">{selectedOrder.duplicate_proof_warning}</p>
                      </div>
                    </div>
                  )}
                  {canPaymentDetails && safeProofSrc(selectedOrder.payment_proof_url) && (() => {
                    const safeProofUrl = safeProofSrc(selectedOrder.payment_proof_url);
                    const isPdfProof =
                      safeProofUrl.split('?')[0].toLowerCase().endsWith('.pdf') ||
                      safeProofUrl.startsWith('data:application/pdf');
                    return (
                    <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-white border border-zinc-200">
                      {isPdfProof ? (
                        <a
                          href={safeProofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-32 h-36 bg-zinc-100 rounded-lg border border-zinc-200 flex flex-col items-center justify-center gap-2 shrink-0 text-zinc-800 hover:bg-zinc-200/70 transition-colors"
                        >
                          <FileText className="w-8 h-8 text-red-600" />
                          <span className="text-[11px] font-bold">{isAr ? 'إيصال PDF' : 'PDF Receipt'}</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setProofZoom(1);
                            setProofLightboxUrl(safeProofUrl || null);
                          }}
                          className="relative w-32 h-36 bg-zinc-100 rounded-lg border border-zinc-200 overflow-hidden shrink-0 group cursor-pointer"
                          title={isAr ? 'اضغط لتكبير الإيصال بالكامل' : 'Click to zoom full receipt'}
                        >
                          <img
                            src={safeProofUrl}
                            alt="InstaPay Transfer Proof"
                            className="w-full h-full object-contain"
                          />
                          <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <ZoomIn className="w-5 h-5" />
                          </span>
                        </button>
                      )}
                      <div className="space-y-2 text-xs">
                        <p className="font-semibold text-zinc-900">
                          {isPdfProof
                            ? isAr
                              ? 'ملف إيصال التحويل المرفق من العميل (PDF)'
                              : 'Customer Uploaded Transfer Receipt (PDF)'
                            : isAr
                            ? 'صورة إيصال التحويل المرفقة من العميل'
                            : 'Customer Uploaded Transfer Receipt'}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {isPdfProof
                            ? isAr
                              ? 'افتح ملف الـ PDF أو قم بتحميله لمراجعة المبلغ ورقم المرجع قبل الاعتماد.'
                              : 'Open or download the PDF receipt to verify the amount and reference before approving.'
                            : isAr
                            ? 'اضغط على الصورة لعرضها بالحجم الكامل والتأكد من المبلغ ورقم المرجع.'
                            : 'Click the receipt to inspect full-size with zoom before approving.'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {isPdfProof ? (
                            <a
                              href={safeProofUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>{isAr ? 'فتح ملف الإيصال (PDF)' : 'Open PDF Receipt'}</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setProofZoom(1);
                                setProofLightboxUrl(safeProofUrl || null);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                              <span>{isAr ? 'تكبير الإيصال' : 'Inspect Full Size'}</span>
                            </button>
                          )}
                          <a
                            href={safeProofUrl}
                            download={`proof-${selectedOrder.order_number}${isPdfProof ? '.pdf' : ''}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-zinc-800 text-xs font-semibold hover:bg-zinc-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{isAr ? 'تحميل الإيصال' : 'Download'}</span>
                          </a>
                        </div>
                      </div>
                    </div>
                    );
                  })()}
                </div>
              )}

              {/* Partial / Full Refund Management Panel */}
              {(() => {
                const dueNowVal =
                  selectedOrder.amount_due_now !== undefined
                    ? Number(selectedOrder.amount_due_now)
                    : selectedOrder.payment_plan === 'full_100'
                    ? selectedOrder.total_amount
                    : Math.round(selectedOrder.total_amount * 0.5);
                const remCodVal = Math.max(0, selectedOrder.total_amount - dueNowVal);
                const confirmedPaidVal =
                  (selectedOrder.payment_status === 'paid' ? dueNowVal : 0) +
                  (remCodVal > 0 && selectedOrder.cod_settled ? remCodVal : 0);
                const hasExistingRefund = Number(selectedOrder.refunded_amount || 0) > 0;
                if ((!canRefund && !hasExistingRefund) || (confirmedPaidVal <= 0 && !hasExistingRefund)) return null;
                return (
                  <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 space-y-3 no-print">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-rose-950">
                          {isAr ? 'إدارة الاسترداد الجزئي أو الكلي (Refunds)' : 'Partial / Full Refund Management'}
                        </p>
                        <p className="text-[11px] text-rose-800 mt-0.5 tabular-nums">
                          {isAr
                            ? `إجمالي المدفوع المؤكد: ${confirmedPaidVal.toLocaleString()} ${cur}`
                            : `Confirmed Paid: ${confirmedPaidVal.toLocaleString()} ${cur}`}
                          {hasExistingRefund && (
                            <>
                              {' · '}
                              {isAr
                                ? `مسترد حالياً: ${Number(selectedOrder.refunded_amount || 0).toLocaleString()} ${cur} (${selectedOrder.refund_status})`
                                : `Refunded: ${Number(selectedOrder.refunded_amount || 0).toLocaleString()} ${cur} (${selectedOrder.refund_status})`}
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    {canRefund && selectedOrder.order_status !== 'refunded' && confirmedPaidVal > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                        <div>
                          <label className="block text-[11px] font-bold text-rose-900 mb-1">
                            {isAr ? `مبلغ الاسترداد (${cur})` : `Refund Amount (${cur})`}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={confirmedPaidVal}
                            step="0.01"
                            value={refundAmountInput}
                            onChange={(e) => setRefundAmountInput(e.target.value)}
                            placeholder={String(confirmedPaidVal)}
                            className="w-full h-9 px-3 rounded-lg border border-rose-200 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-rose-900 mb-1">
                            {isAr ? 'مرحلة الاسترداد' : 'Refund Stage'}
                          </label>
                          <select
                            value={refundStatusInput}
                            onChange={(e) => setRefundStatusInput(e.target.value as RefundStatus)}
                            className="w-full h-9 px-2.5 rounded-lg border border-rose-200 bg-white text-xs"
                          >
                            <option value="requested">{isAr ? 'مطلوب (Requested)' : 'Requested'}</option>
                            <option value="approved">{isAr ? 'معتمد (Approved)' : 'Approved'}</option>
                            <option value="executed">{isAr ? 'منفذ (Executed)' : 'Executed'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-rose-900 mb-1">
                            {isAr ? 'سبب الاسترداد' : 'Reason'}
                          </label>
                          <input
                            type="text"
                            value={refundReasonInput}
                            onChange={(e) => setRefundReasonInput(e.target.value)}
                            placeholder={isAr ? 'مثال: تعديل سعر / إرجاع جزئي...' : 'e.g. Partial return...'}
                            className="w-full h-9 px-3 rounded-lg border border-rose-200 bg-white text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={updating || !refundAmountInput || Number(refundAmountInput) <= 0}
                          onClick={() =>
                            void updateOrder({
                              refund_amount: Number(refundAmountInput),
                              refund_status: refundStatusInput,
                              refund_reason: refundReasonInput.trim(),
                            })
                          }
                          className="h-9 px-3 rounded-lg bg-rose-700 text-white text-xs font-bold hover:bg-rose-800 disabled:opacity-45 cursor-pointer"
                        >
                          {isAr ? 'تسجيل الاسترداد' : 'Record Refund'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Custom Voice Production Stage (Explicit Save Only!) */}
              {canEdit && (
                <div className="p-4 rounded-xl border border-zinc-200 space-y-3 no-print">
                  <p className="text-xs font-bold text-zinc-950 flex items-center gap-1.5">
                    <Mic className="w-4 h-4 text-[#EC4858]" />
                    <span>{isAr ? 'حالة تجهيز الصوت المخصص (Voice Module)' : 'Custom Voice Production Status'}</span>
                  </p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <select
                      value={draftVoiceStatus}
                      onChange={(e) => setDraftVoiceStatus(e.target.value as VoiceStatus)}
                      className="h-9 px-3 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                    >
                      {(Object.keys(VOICE_STATUS_META) as VoiceStatus[]).map((k) => (
                        <option key={k} value={k}>
                          {isAr ? VOICE_STATUS_META[k].ar : VOICE_STATUS_META[k].en}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={draftVoiceNote}
                      onChange={(e) => setDraftVoiceNote(e.target.value)}
                      placeholder={isAr ? 'ملاحظة الصوت (بحد أقصى 10 ثواني — مثال: تهنئة بصوت الأب)...' : 'Voice clip details (10 seconds max)...'}
                      className="h-9 px-3 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                    />
                  </div>
                </div>
              )}

              {/* Studio-Owned Tracking & Carrier Handover Panel */}
              {canEdit && (
                <div className="p-4 rounded-xl border border-zinc-200 space-y-3.5 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-zinc-950 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" />
                        <span>{isAr ? 'مراحل تتبع الاستوديو والتسليم لشركة الشحن' : 'Studio Tracking & Carrier Handover'}</span>
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {isAr
                          ? 'آخر مرحلة تظهر للعميل هي «تم التسليم لشركة الشحن»، مع إمكانية إضافة رقم الشحنة أو تركه فارغاً.'
                          : 'Customer tracking ends at Handed Over to Carrier, with an optional shipment number.'}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-zinc-700">
                      {getOrderStatusLabel(draftOrderStatus, lang)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { status: 'paid', label: isAr ? '02 · تم تأكيد الطلب' : '02 · Confirmed' },
                        { status: 'processing', label: isAr ? '03 · جاري التنفيذ' : '03 · In Production' },
                        { status: 'ready_for_shipping', label: isAr ? '04 · تم التغليف' : '04 · Packed' },
                        { status: 'shipped', label: isAr ? '05 · تم التسليم لشركة الشحن' : '05 · Handed to Carrier' },
                      ] as const
                    ).map((btn) => {
                      const active =
                        draftOrderStatus === btn.status ||
                        (btn.status === 'shipped' &&
                          (draftOrderStatus === 'out_for_delivery' || draftOrderStatus === 'delivered'));
                      return (
                        <button
                          key={btn.status}
                          type="button"
                          disabled={updating}
                          onClick={() => setDraftOrderStatus(btn.status)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-zinc-950 text-white border-zinc-950'
                              : 'bg-zinc-50 text-zinc-700 border-zinc-300 hover:border-zinc-950'
                          }`}
                        >
                          {btn.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[10px] font-semibold text-zinc-500 mb-1">
                        {isAr ? 'رقم الشحنة للعميل (اختياري)' : 'Shipment Number (Optional)'}
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={trackingCode}
                          onChange={(e) => setTrackingCode(e.target.value)}
                          placeholder={isAr ? 'اتركه فارغاً أو أضف الرقم' : 'Leave blank or enter number'}
                          dir="ltr"
                          className="w-full h-9 px-3 pe-7 rounded-lg border border-zinc-300 bg-white text-xs font-mono text-zinc-950"
                        />
                        {trackingCode && (
                          <button
                            type="button"
                            onClick={() => setTrackingCode('')}
                            aria-label={isAr ? 'مسح رقم الشحنة' : 'Clear shipment number'}
                            className="absolute end-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-zinc-500 mb-1">
                        {isAr ? 'شركة الشحن (اختياري)' : 'Shipping Carrier (Optional)'}
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={shippingCarrier}
                          onChange={(e) => setShippingCarrier(e.target.value)}
                          placeholder={isAr ? 'اختياري (مثال: بوسطة)' : 'Optional (e.g. Bosta)'}
                          className="w-full h-9 px-3 pe-7 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                        />
                        {shippingCarrier && (
                          <button
                            type="button"
                            onClick={() => setShippingCarrier('')}
                            aria-label={isAr ? 'مسح شركة الشحن' : 'Clear carrier'}
                            className="absolute end-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-zinc-500 mb-1">
                        {isAr ? 'ملاحظة للعميل (اختياري)' : 'Customer Note (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={trackingNote}
                        onChange={(e) => setTrackingNote(e.target.value)}
                        placeholder={isAr ? 'تظهر في صفحة التتبع' : 'Shown on tracking page'}
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Status, Payment, COD Settlement & Explicit Save Footer */}
              {(canEdit || canApprovePayment || canNotes || canCodSettle) && (
                <div className="p-4 rounded-xl border border-zinc-200 space-y-4 no-print">
                  <div className="grid sm:grid-cols-2 gap-4">
                    {canEdit && (
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          {isAr ? 'حالة الطلب' : 'Order Status'}
                        </label>
                        <select
                          value={draftOrderStatus}
                          onChange={(e) => setDraftOrderStatus(e.target.value as OrderStatus)}
                          disabled={updating}
                          className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                        >
                          <optgroup label={isAr ? 'مراحل تتبع الاستوديو (تظهر للعميل)' : 'Studio Tracking Stages (Customer-Facing)'}>
                            {(['new', 'pending_payment', 'payment_pending_verification', 'paid', 'processing', 'ready_for_shipping', 'shipped'] as OrderStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {getOrderStatusLabel(st, lang)}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label={isAr ? 'إغلاق داخلي وحالات خاصة' : 'Internal Closure & Exceptions'}>
                            {draftOrderStatus === 'out_for_delivery' && (
                              <option value="out_for_delivery">
                                {getOrderStatusLabel('out_for_delivery', lang)}
                              </option>
                            )}
                            <option value="delivered">
                              {isAr ? 'مكتمل (إغلاق داخلي / تحصيل)' : 'Completed (Internal / Settled)'}
                            </option>
                            <option value="cancelled">{getOrderStatusLabel('cancelled', lang)}</option>
                            <option value="refunded">{getOrderStatusLabel('refunded', lang)}</option>
                          </optgroup>
                        </select>
                      </div>
                    )}

                    {canEdit && (
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          {isAr ? 'طريقة الدفع' : 'Payment Method'}
                        </label>
                        <select
                          value={draftPaymentMethod}
                          onChange={(e) => setDraftPaymentMethod(e.target.value)}
                          disabled={updating}
                          className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                        >
                          {PAYMENT_METHOD_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {isAr ? opt.ar : opt.en}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {canApprovePayment && (
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          {isAr ? 'حالة الدفع' : 'Payment Status'}
                        </label>
                        <select
                          value={draftPaymentStatus}
                          onChange={(e) => setDraftPaymentStatus(e.target.value as PaymentStatus)}
                          disabled={updating}
                          className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                        >
                          {PAYMENT_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {getPaymentStatusLabel(st, lang)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {canNotes && (
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          {isAr ? 'ملاحظات داخلية للإدارة' : 'Internal Staff Notes'}
                        </label>
                        <input
                          type="text"
                          value={internalNotes}
                          onChange={(e) => setInternalNotes(e.target.value)}
                          placeholder={isAr ? 'ملاحظة داخلية لفريق العمل...' : 'Internal staff note...'}
                          className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-xs text-zinc-950"
                        />
                      </div>
                    )}
                  </div>

                  {canCodSettle && editedCodRemaining > 0 && (
                    <label className="flex items-center gap-2.5 p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftCodSettled}
                        onChange={(e) => setDraftCodSettled(e.target.checked)}
                        className="w-4 h-4 rounded border-neutral-400"
                      />
                      <span className="font-semibold text-neutral-800">
                        {isAr
                          ? `تم استلام مبلغ التحصيل (${editedCodRemaining.toLocaleString()} ${cur}) من شركة الشحن وإضافته للكاش المتاح`
                          : `COD (${editedCodRemaining.toLocaleString()} ${cur}) received from courier into available cash`}
                      </span>
                    </label>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 pb-safe border-t border-zinc-200">
                    <span className="text-xs text-zinc-500">
                      {hasUnsavedOrderChanges
                        ? isAr
                          ? 'توجد تعديلات غير محفوظة — اضغط حفظ لتطبيقها'
                          : 'Unsaved changes — click Save to apply'
                        : isAr
                        ? 'كل البيانات محفوظة'
                        : 'All changes saved'}
                    </span>
                    <button
                      type="button"
                      disabled={updating || !hasUnsavedOrderChanges}
                      onClick={() => void updateOrder({})}
                      className="w-full sm:w-auto px-5 min-h-[44px] sm:min-h-[40px] rounded-lg bg-zinc-950 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {updating ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التعديلات' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Order Modal */}
      <ManualOrderModal
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        catalogProducts={catalogProducts}
        onCreated={(created) => {
          setOrders((prev) => [created, ...prev]);
          void load(true);
          void refreshStore(true);
          openOrder(created);
        }}
      />

      {/* Single Order PDF Report Modal */}
      <OrderReportModal
        order={reportOrder}
        open={Boolean(reportOrder)}
        onClose={() => setReportOrder(null)}
        onOrderUpdated={(updated) => {
          setReportOrder(updated);
          setSelectedOrder((prev) => {
            if (prev?.id === updated.id) {
              syncDraftsFromOrder(updated);
              return updated;
            }
            return prev;
          });
          setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        }}
      />

      {/* Bulk Print Multiple Orders Modal */}
      <BulkOrderReportModal
        orders={selectedOrdersList}
        open={bulkPrintOpen}
        onClose={() => setBulkPrintOpen(false)}
      />

      {/* Delete Incomplete / Test Order Modal */}
      {canDelete && deleteTargetOrder && (
        <div
          className="fixed inset-0 z-[140] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTargetOrder(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-zinc-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-zinc-950">
                    {t('deleteOrderConfirmTitle')}
                  </h3>
                  <p className="text-xs font-mono text-zinc-500 mt-0.5">{deleteTargetOrder.order_number}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTargetOrder(null)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 leading-relaxed">
              {isOrderIncomplete(deleteTargetOrder) ? t('deleteIncompleteDesc') : t('deleteCompletedTestDesc')}
            </p>

            {!isOrderIncomplete(deleteTargetOrder) && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmTestDelete}
                  onChange={(e) => setConfirmTestDelete(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400"
                />
                <span className="font-medium">{t('confirmIsTestOrderLabel')}</span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTargetOrder(null)}
                className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                {t('customNoticeBack')}
              </button>
              <button
                type="button"
                disabled={deleting || (!isOrderIncomplete(deleteTargetOrder) && !confirmTestDelete)}
                onClick={() => void handleConfirmDeleteOrder()}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-45 cursor-pointer"
              >
                {deleting ? '...' : t('confirmDeleteAction')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Zoomable Transfer Proof Lightbox Modal */}
      {proofLightboxUrl && (
        <div
          className="fixed inset-0 z-[150] bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 no-print"
          onClick={() => setProofLightboxUrl(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-3xl max-h-[92dvh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3.5 sm:px-4 py-3 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-zinc-950 truncate">
                {isAr ? 'مراجعة إيصال التحويل' : 'Inspect Transfer Receipt'}{' '}
                {selectedOrder ? `— ${selectedOrder.order_number}` : ''}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setProofZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                  title={isAr ? 'تصغير' : 'Zoom Out'}
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono font-bold text-zinc-700 w-11 text-center tabular-nums">
                  {Math.round(proofZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setProofZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                  title={isAr ? 'تكبير' : 'Zoom In'}
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <a
                  href={safeImageSrc(proofLightboxUrl) || '#'}
                  download={`proof-${selectedOrder?.order_number || 'receipt'}`}
                  className="inline-flex items-center gap-1 px-2.5 h-9 sm:h-8 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden min-[375px]:inline">{isAr ? 'تحميل' : 'Download'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setProofLightboxUrl(null)}
                  className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer"
                  aria-label={t('aria.close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-zinc-100 p-3 sm:p-4 pb-safe flex items-center justify-center">
              <img
                src={safeImageSrc(proofLightboxUrl)}
                alt="Transfer Receipt Full Size"
                style={{ transform: `scale(${proofZoom})`, transformOrigin: 'center center' }}
                className="max-h-[72dvh] w-auto object-contain transition-transform duration-150 rounded shadow-sm bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
