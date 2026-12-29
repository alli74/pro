import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useAdminApi } from './adminApi';
import { PAYMENT_METHOD_OPTIONS } from '../components/OrderReportSheet';
import { getGovernorateLabel, getOrderStatusLabel, getPaymentStatusLabel, translateServerError } from '../i18n';
import { getDefaultVoiceStatusForItems, orderHasVoiceProduct } from '../utils/productVoice';
import type { Order, OrderSource, OrderStatus, PaymentPlan, PaymentStatus, Product, VoiceStatus } from '../types';

interface DraftLineItem {
  key: string;
  product_id: number | null;
  product_name: string;
  product_sku: string;
  product_image: string;
  variant_label: string;
  unit_price: number;
  quantity: number;
}

const ORDER_SOURCES: Array<{ value: OrderSource; ar: string; en: string }> = [
  { value: 'whatsapp', ar: 'واتساب (WhatsApp)', en: 'WhatsApp' },
  { value: 'instagram', ar: 'إنستجرام (Instagram)', en: 'Instagram' },
  { value: 'tiktok', ar: 'تيك توك (TikTok)', en: 'TikTok' },
  { value: 'phone', ar: 'مكالمة هاتفية', en: 'Phone Call' },
  { value: 'website', ar: 'الموقع الإلكتروني', en: 'Website' },
];

const VOICE_OPTIONS: Array<{ value: VoiceStatus; ar: string; en: string }> = [
  { value: 'awaiting_audio', ar: 'بانتظار إرسال الصوت من العميل', en: 'Awaiting Customer Audio' },
  { value: 'audio_received', ar: 'تم استلام الصوت (جاري التركيب)', en: 'Audio Received' },
  { value: 'installed_tested', ar: 'تم تركيب الصوت واختباره ✓', en: 'Installed & Tested ✓' },
  { value: 'not_needed', ar: 'بدون صوت مخصص', en: 'No Custom Voice' },
];

const ORDER_STATUS_LIST: OrderStatus[] = [
  'new',
  'pending_payment',
  'payment_pending_verification',
  'paid',
  'processing',
  'ready_for_shipping',
  'shipped',
  'out_for_delivery',
  'delivered',
];

const PAYMENT_STATUS_LIST: PaymentStatus[] = ['pending', 'pending_verification', 'paid'];

export function ManualOrderModal({
  open,
  onClose,
  onCreated,
  catalogProducts,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (order: Order) => void;
  catalogProducts: Product[];
}) {
  const { adminFetch } = useAdminApi();
  const { settings, lang, showToast } = useStore();
  const isAr = lang === 'ar';
  const cur = isAr ? 'ج.م' : 'EGP';

  const governorates = useMemo(() => {
    const rates = settings?.shipping?.governorateRates || { Cairo: 97, Giza: 97, Alexandria: 102 };
    return Object.keys(rates);
  }, [settings]);

  const getGovShipping = (gov: string) => {
    const rates = settings?.shipping?.governorateRates || {};
    return typeof rates[gov] === 'number' ? rates[gov] : settings?.shipping?.defaultCost ?? 70;
  };

  const [orderSource, setOrderSource] = useState<OrderSource>('whatsapp');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [governorate, setGovernorate] = useState(governorates[0] || 'Cairo');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');

  const [selectedProdId, setSelectedProdId] = useState<string>(
    catalogProducts[0] ? String(catalogProducts[0].id) : ''
  );
  const [items, setItems] = useState<DraftLineItem[]>(() => {
    const p = catalogProducts[0];
    if (!p) return [];
    return [
      {
        key: `init-${Date.now()}`,
        product_id: p.id,
        product_name: p.name,
        product_sku: p.sku,
        product_image: p.main_image || '',
        variant_label: p.variants?.[0]?.option_value || '',
        unit_price: (p.sale_price ?? p.regular_price) + (p.variants?.[0]?.price_delta || 0),
        quantity: 1,
      },
    ];
  });

  const [shippingCost, setShippingCost] = useState<number>(() => getGovShipping(governorates[0] || 'Cairo'));
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>('whatsapp');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('processing');
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>('deposit_50');
  const [customPaidNow, setCustomPaidNow] = useState<string>('');
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>(() =>
    getDefaultVoiceStatusForItems(items, catalogProducts)
  );
  const [voiceNote, setVoiceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const wasOpenRef = useRef(false);
  const autoSeededRef = useRef(false);
  const voiceTouchedRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const defaultGov = governorates[0] || 'Cairo';
      const firstProd = catalogProducts[0];
      autoSeededRef.current = Boolean(firstProd);
      setOrderSource('whatsapp');
      setCustomerName('');
      setPhone('');
      setWhatsapp('');
      setGovernorate(defaultGov);
      setCity('');
      setAddress('');
      setNotes('');
      setInternalNotes('');
      setShippingCost(getGovShipping(defaultGov));
      setDiscountAmount(0);
      setPaymentMethod('whatsapp');
      setPaymentStatus('paid');
      setOrderStatus('processing');
      setPaymentPlan('deposit_50');
      setCustomPaidNow('');
      voiceTouchedRef.current = false;
      setVoiceStatus(
        firstProd
          ? getDefaultVoiceStatusForItems([{ product_id: firstProd.id, product_sku: firstProd.sku, product_name: firstProd.name }], catalogProducts)
          : 'not_needed'
      );
      setVoiceNote('');
      setSelectedProdId(firstProd ? String(firstProd.id) : '');
      setItems(
        firstProd
          ? [
              {
                key: `init-${Date.now()}`,
                product_id: firstProd.id,
                product_name: firstProd.name,
                product_sku: firstProd.sku,
                product_image: firstProd.main_image || '',
                variant_label: firstProd.variants?.[0]?.option_value || '',
                unit_price: (firstProd.sale_price ?? firstProd.regular_price) + (firstProd.variants?.[0]?.price_delta || 0),
                quantity: 1,
              },
            ]
          : []
      );
    }
    wasOpenRef.current = open;
  }, [open, governorates, catalogProducts]);

  useEffect(() => {
    if (!open || catalogProducts.length === 0) return;
    if (!selectedProdId) {
      setSelectedProdId(String(catalogProducts[0].id));
    }
    if (!autoSeededRef.current && items.length === 0) {
      autoSeededRef.current = true;
      const p = catalogProducts[0];
      setItems([
        {
          key: `sync-${Date.now()}`,
          product_id: p.id,
          product_name: p.name,
          product_sku: p.sku,
          product_image: p.main_image || '',
          variant_label: p.variants?.[0]?.option_value || '',
          unit_price: (p.sale_price ?? p.regular_price) + (p.variants?.[0]?.price_delta || 0),
          quantity: 1,
        },
      ]);
    }
  }, [open, catalogProducts, selectedProdId, items.length]);

  const orderHasVoiceItems = useMemo(
    () => orderHasVoiceProduct(items, catalogProducts),
    [items, catalogProducts]
  );

  useEffect(() => {
    if (!open) return;
    if (!voiceTouchedRef.current) {
      setVoiceStatus(orderHasVoiceItems ? 'awaiting_audio' : 'not_needed');
    }
  }, [open, orderHasVoiceItems]);

  if (!open) return null;

  const subtotal = items.reduce((s, it) => s + it.unit_price * it.quantity, 0);
  const safeDiscount = Math.max(0, Math.min(subtotal, Number(discountAmount) || 0));
  const safeShipping = Math.max(0, Number(shippingCost) || 0);
  const totalAmount = Math.max(0, subtotal - safeDiscount + safeShipping);
  const computedPaidNow =
    customPaidNow.trim() !== '' && Number.isFinite(Number(customPaidNow))
      ? Math.max(0, Math.min(totalAmount, Math.round(Number(customPaidNow))))
      : paymentPlan === 'full_100'
      ? totalAmount
      : Math.round(totalAmount * 0.5);
  const codRemaining = Math.max(0, totalAmount - computedPaidNow);

  const handleAddCatalogProduct = () => {
    const p = catalogProducts.find((c) => c.id === Number(selectedProdId));
    if (!p) return;
    const firstVar = p.variants?.[0];
    setItems((prev) => [
      ...prev,
      {
        key: `${p.id}-${Date.now()}-${Math.random()}`,
        product_id: p.id,
        product_name: p.name,
        product_sku: p.sku,
        product_image: p.main_image || '',
        variant_label: firstVar?.option_value || '',
        unit_price: (p.sale_price ?? p.regular_price) + (firstVar?.price_delta || 0),
        quantity: 1,
      },
    ]);
  };

  const handleAddCustomItem = () => {
    setItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random()}`,
        product_id: null,
        product_name: isAr ? 'منتج مخصص' : 'Custom Item',
        product_sku: 'CUSTOM',
        product_image: '',
        variant_label: '',
        unit_price: 250,
        quantity: 1,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      showToast(isAr ? 'يرجى إدخال اسم العميل والهاتف والعنوان.' : 'Customer name, phone, and address are required.', 'error');
      return;
    }
    if (items.length === 0) {
      showToast(isAr ? 'أضف منتجاً واحداً على الأقل للطلب.' : 'Add at least one product to the order.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const created = await adminFetch<Order>('/api/admin/orders', {
        method: 'POST',
        body: JSON.stringify({
          order_source: orderSource,
          customer_name: customerName.trim(),
          phone: phone.trim(),
          whatsapp: whatsapp.trim() || phone.trim(),
          governorate,
          city: city.trim(),
          address: address.trim(),
          notes: notes.trim(),
          internal_notes: internalNotes.trim(),
          items: items.map((it) => ({
            product_id: it.product_id,
            product_name: it.product_name,
            product_sku: it.product_sku,
            product_image: it.product_image,
            variant_label: it.variant_label,
            unit_price: it.unit_price,
            quantity: it.quantity,
          })),
          shipping_cost: safeShipping,
          discount_amount: safeDiscount,
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          order_status: orderStatus,
          payment_plan: paymentPlan,
          amount_due_now: computedPaidNow,
          voice_status: voiceStatus,
          voice_note: voiceNote.trim(),
        }),
      });
      showToast(isAr ? `تم إنشاء الطلب ${created.order_number} بنجاح!` : `Order ${created.order_number} created!`);
      onCreated(created);
      onClose();
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) ||
          (isAr ? 'تعذر إنشاء الطلب.' : 'Failed to create order.'),
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !submitting && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[94dvh] bg-white border border-neutral-200 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-neutral-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base sm:text-lg text-[#111111] truncate">
              {isAr ? 'إنشاء طلب يدوي جديد (واتساب / سوشيال)' : 'Create Manual Order (WhatsApp / Social)'}
            </h2>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              {isAr
                ? 'يتم خصم المخزون وتوليد رقم الطلب والباركود وفاتورة الـ PDF تلقائياً.'
                : 'Automatically deducts stock, registers customer, and generates barcode & PDF invoice.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-10 h-10 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-500 hover:text-[#111111] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-5 text-xs">
          {/* Source & Customer Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'مصدر الطلب' : 'Order Source'}</label>
              <select
                value={orderSource}
                onChange={(e) => setOrderSource(e.target.value as OrderSource)}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
              >
                {ORDER_SOURCES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {isAr ? s.ar : s.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'اسم العميل *' : 'Customer Name *'}</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={isAr ? 'الاسم بالكامل' : 'Full name'}
                className="w-full h-9 px-3 rounded-lg border border-neutral-300"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'رقم الهاتف *' : 'Phone *'}</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
                dir="ltr"
                className="w-full h-9 px-3 rounded-lg border border-neutral-300"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'رقم الواتساب' : 'WhatsApp'}</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder={isAr ? 'نفس الهاتف إذا تُرك فارغاً' : 'Same as phone if blank'}
                dir="ltr"
                className="w-full h-9 px-3 rounded-lg border border-neutral-300"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'المحافظة *' : 'Governorate *'}</label>
              <select
                value={governorate}
                onChange={(e) => {
                  const g = e.target.value;
                  setGovernorate(g);
                  setShippingCost(getGovShipping(g));
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
              >
                {governorates.map((g) => (
                  <option key={g} value={g}>
                    {getGovernorateLabel(g, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'المدينة / المنطقة' : 'City / Area'}</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={isAr ? 'مدينة نصر، المعادي...' : 'Nasr City, Maadi...'}
                className="w-full h-9 px-3 rounded-lg border border-neutral-300"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'العنوان التفصيلي *' : 'Full Address *'}</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={isAr ? 'الشارع، رقم العمارة، الدور، الشقة، علامة مميزة...' : 'Street, building, floor, landmark...'}
                className="w-full h-9 px-3 rounded-lg border border-neutral-300"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'ملاحظات العميل (تظهر بالـ PDF)' : 'Customer Notes'}</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isAr ? 'تغليف هدية / ميعاد توصيل...' : 'Gift wrap / delivery note...'}
                className="w-full h-9 px-3 rounded-lg border border-neutral-300"
              />
            </div>
          </div>

          {/* Items Picker */}
          <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#111111]">{isAr ? 'المنتجات في الطلب' : 'Order Items'}</span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="h-8 px-2.5 rounded-lg border border-neutral-300 bg-white text-xs max-w-[220px]"
                >
                  {catalogProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({(p.sale_price ?? p.regular_price).toLocaleString()} {cur})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddCatalogProduct}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-[#111111] text-white font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة منتج' : 'Add Product'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddCustomItem}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-neutral-300 bg-white text-neutral-800 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'بند مخصص' : 'Custom Item'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {items.map((item, idx) => (
                <div
                  key={item.key}
                  className="grid grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-lg border border-neutral-200"
                >
                  <input
                    type="text"
                    value={item.product_name}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, product_name: e.target.value } : x))
                      )
                    }
                    placeholder={isAr ? 'اسم المنتج' : 'Item name'}
                    className="col-span-12 sm:col-span-4 h-8 px-2 rounded border border-neutral-200 font-semibold"
                  />
                  <input
                    type="text"
                    value={item.variant_label}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, variant_label: e.target.value } : x))
                      )
                    }
                    placeholder={isAr ? 'اللون / الصوت / المقاس' : 'Variant'}
                    className="col-span-5 sm:col-span-3 h-8 px-2 rounded border border-neutral-200"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={item.unit_price}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, unit_price: Math.max(0, Number(e.target.value) || 0) } : x))
                      )
                    }
                    title={isAr ? 'السعر' : 'Unit Price'}
                    className="col-span-3 sm:col-span-2 h-8 px-2 rounded border border-neutral-200 tabular-nums"
                  />
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) } : x))
                      )
                    }
                    title={isAr ? 'الكمية' : 'Qty'}
                    className="col-span-3 sm:col-span-2 h-8 px-2 rounded border border-neutral-200 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 h-8 flex items-center justify-center text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {items.length === 0 && (
                <p className="text-center text-neutral-500 py-3">
                  {isAr ? 'أضف منتجاً واحداً على الأقل.' : 'Add at least one item.'}
                </p>
              )}
            </div>
          </div>

          {/* Payment, Voice & Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'تكلفة الشحن' : 'Shipping Cost'}</label>
              <input
                type="number"
                min={0}
                step="any"
                value={shippingCost}
                onChange={(e) => setShippingCost(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'قيمة الخصم' : 'Discount'}</label>
              <input
                type="number"
                min={0}
                step="any"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'خطة الدفع' : 'Payment Plan'}</label>
              <select
                value={paymentPlan}
                onChange={(e) => {
                  setPaymentPlan(e.target.value as PaymentPlan);
                  setCustomPaidNow('');
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
              >
                <option value="deposit_50">{isAr ? 'ديبوزيت 50% والباقي عند الاستلام' : '50% Deposit + 50% COD'}</option>
                <option value="full_100">{isAr ? 'مدفوع بالكامل 100% (0 عند الاستلام)' : '100% Full Paid (0 COD)'}</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">
                {isAr ? 'المبلغ المدفوع مقدماً (عربون مخصص)' : 'Exact Prepaid Amount (Optional)'}
              </label>
              <input
                type="number"
                min={0}
                max={totalAmount}
                step="any"
                value={customPaidNow}
                onChange={(e) => setCustomPaidNow(e.target.value)}
                placeholder={`${computedPaidNow}`}
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'طريقة الدفع' : 'Payment Method'}</label>
              <select
                value={paymentMethod}
                onChange={(e) => {
                  const nextMethod = e.target.value;
                  setPaymentMethod(nextMethod);
                  if (nextMethod === 'cod') {
                    setPaymentPlan('deposit_50');
                    setCustomPaidNow('0');
                    setPaymentStatus('pending');
                  }
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
              >
                {PAYMENT_METHOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isAr ? opt.ar : opt.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'حالة الدفع' : 'Payment Status'}</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
              >
                {PAYMENT_STATUS_LIST.map((st) => (
                  <option key={st} value={st}>
                    {getPaymentStatusLabel(st, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'حالة الطلب المبدئية' : 'Initial Order Status'}</label>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
              >
                {ORDER_STATUS_LIST.map((st) => (
                  <option key={st} value={st}>
                    {getOrderStatusLabel(st, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'حالة الصوت المخصص 🎙️' : 'Custom Voice Status 🎙️'}</label>
              <select
                value={voiceStatus}
                onChange={(e) => {
                  voiceTouchedRef.current = true;
                  setVoiceStatus(e.target.value as VoiceStatus);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {isAr ? v.ar : v.en}
                  </option>
                ))}
              </select>
              {!orderHasVoiceItems && (
                <p className="text-[11px] text-neutral-500 mt-1">
                  {isAr
                    ? 'الإكسسوارات والميداليات بدون صوت مخصص (الصوت للشخصيات فقط).'
                    : 'Accessories and keychains do not have custom voice (characters only).'}
                </p>
              )}
            </div>
            <div>
              <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'ملاحظة الصوت' : 'Voice Note'}</label>
              <input
                type="text"
                value={voiceNote}
                onChange={(e) => setVoiceNote(e.target.value)}
                disabled={!orderHasVoiceItems && voiceStatus === 'not_needed'}
                placeholder={
                  orderHasVoiceItems
                    ? isAr
                      ? 'رسالة عيد ميلاد (10 ثواني فقط)...'
                      : 'Birthday voice note (10s max)...'
                    : isAr
                    ? 'غير متاح للإكسسوارات والميداليات'
                    : 'Not applicable for accessories & keychains'
                }
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 disabled:bg-neutral-100 disabled:text-neutral-400"
              />
            </div>
          </div>

          {/* Live Financial Summary */}
          <div className="p-4 rounded-xl bg-[#111111] text-white grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
            <div>
              <p className="text-[11px] text-neutral-400">{isAr ? 'الإجمالي الكلي' : 'Grand Total'}</p>
              <p className="font-display font-bold text-base mt-0.5">
                {totalAmount.toLocaleString()} {cur}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-neutral-400">{isAr ? 'المدفوع مقدماً' : 'Prepaid Now'}</p>
              <p className="font-display font-bold text-base text-emerald-400 mt-0.5">
                {computedPaidNow.toLocaleString()} {cur}
              </p>
            </div>
            <div className="col-span-2 bg-white/10 rounded-lg py-1.5 px-3">
              <p className="text-[11px] text-amber-300 font-bold">
                {isAr ? 'المطلوب تحصيله عند الاستلام (COD)' : 'Amount to Collect on Delivery (COD)'}
              </p>
              <p className="font-display font-extrabold text-lg mt-0.5">
                {codRemaining.toLocaleString()} {cur}
              </p>
            </div>
          </div>

          <div>
            <label className="block font-bold text-neutral-700 mb-1">{isAr ? 'ملاحظات داخلية للإدارة' : 'Internal Staff Notes'}</label>
            <input
              type="text"
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder={isAr ? 'لا تظهر للعميل...' : 'Visible to staff only...'}
              className="w-full h-9 px-3 rounded-lg border border-neutral-300"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 pb-safe-lg border-t border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="flex-1 sm:flex-none px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-neutral-300 bg-white text-xs font-bold text-neutral-700 cursor-pointer"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 sm:flex-none px-5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#111111] text-white text-xs font-bold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? isAr
                ? 'جاري الإنشاء...'
                : 'Creating...'
              : isAr
              ? 'إنشاء الطلب الآن'
              : 'Create Order'}
          </button>
        </div>
      </form>
    </div>
  );
}
