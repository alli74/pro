import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Trash2, Upload, X } from 'lucide-react';
import { useAdminApi } from './adminApi';
import { useStore } from '../context/StoreContext';
import type {
  Expense,
  ExpenseCategory,
  ExpensePaymentStatus,
  FinanceIncome,
  FinanceIncomeCategory,
  FinanceIncomeStatus,
  PaymentMethod,
} from '../types';

export const EXPENSE_CATEGORY_META: Array<{
  value: ExpenseCategory;
  ar: string;
  en: string;
  barColor: string;
}> = [
  { value: 'ads', ar: 'التسويق والإعلانات', en: 'Marketing & Ads', barColor: '#2563EB' },
  { value: 'inventory_purchase', ar: 'شراء بضاعة / مخزون', en: 'Inventory Purchase', barColor: '#7C3AED' },
  { value: 'shipping', ar: 'الشحن والتوصيل', en: 'Shipping & Delivery', barColor: '#0284C7' },
  { value: 'packaging', ar: 'التغليف والكراتين', en: 'Packaging & Boxes', barColor: '#D97706' },
  { value: 'materials', ar: 'خامات وتصنيع', en: 'Production & Materials', barColor: '#059669' },
  { value: 'operations', ar: 'مصاريف تشغيلية', en: 'Operating Expenses', barColor: '#4F46E5' },
  { value: 'salaries', ar: 'رواتب ومستحقات الفريق', en: 'Team & Salaries', barColor: '#DB2777' },
  { value: 'software', ar: 'أدوات وبرامج واشتراكات', en: 'Software & Subscriptions', barColor: '#0D9488' },
  { value: 'admin', ar: 'مصاريف إدارية ومكتبية', en: 'Admin & Office', barColor: '#64748B' },
  { value: 'maintenance', ar: 'صيانة ومعدات', en: 'Maintenance & Equipment', barColor: '#EA580C' },
  { value: 'other', ar: 'مصاريف أخرى', en: 'Other Costs', barColor: '#52525B' },
];

export const INCOME_CATEGORY_META: Array<{
  value: FinanceIncomeCategory;
  ar: string;
  en: string;
}> = [
  { value: 'custom_order', ar: 'طلب خاص / تصميم مخصص', en: 'Custom Studio Order' },
  { value: 'wholesale', ar: 'مبيعات جملة / شركات', en: 'Wholesale / B2B' },
  { value: 'event_sales', ar: 'مبيعات معارض وإيفنتات', en: 'Event & Pop-up Sales' },
  { value: 'refund_received', ar: 'استرداد من مورد أو شحن', en: 'Supplier / Carrier Refund' },
  { value: 'other_income', ar: 'إيرادات أخرى للنشاط', en: 'Other Business Income' },
];

export const FINANCE_PAYMENT_METHODS: Array<{
  value: PaymentMethod;
  ar: string;
  en: string;
}> = [
  { value: 'cash', ar: 'كاش / نقدي', en: 'Cash' },
  { value: 'instapay', ar: 'إنستاباي (InstaPay)', en: 'InstaPay' },
  { value: 'vodafone_cash', ar: 'فودافون كاش', en: 'Vodafone Cash' },
  { value: 'bank_transfer', ar: 'تحويل بنكي', en: 'Bank Transfer' },
  { value: 'card', ar: 'بطاقة بنكية', en: 'Card' },
];

export function getExpenseCategoryLabel(cat: string, isAr: boolean): string {
  const found = EXPENSE_CATEGORY_META.find((c) => c.value === cat);
  return found ? (isAr ? found.ar : found.en) : cat;
}

export function getIncomeCategoryLabel(cat: string, isAr: boolean): string {
  const found = INCOME_CATEGORY_META.find((c) => c.value === cat);
  return found ? (isAr ? found.ar : found.en) : cat;
}

export function getPaymentMethodShortLabel(method: string | undefined, isAr: boolean): string {
  const found = FINANCE_PAYMENT_METHODS.find((m) => m.value === method);
  if (found) return isAr ? found.ar : found.en;
  if (method === 'cod') return isAr ? 'الدفع عند الاستلام' : 'Cash on Delivery';
  if (method === 'whatsapp') return isAr ? 'واتساب' : 'WhatsApp';
  return method || (isAr ? 'كاش' : 'Cash');
}

export function ExpenseModal({
  isAr,
  initial,
  onClose,
  onSaved,
  showToast,
}: {
  isAr: boolean;
  initial: Expense | null;
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { adminFetch } = useAdminApi();
  const [title, setTitle] = useState(initial?.title || '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState<ExpenseCategory>(initial?.category || 'ads');
  const [expenseDate, setExpenseDate] = useState(initial?.expense_date || new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initial?.payment_method || 'cash');
  const [paymentStatus, setPaymentStatus] = useState<ExpensePaymentStatus>(
    initial?.payment_status === 'pending' ? 'pending' : 'paid'
  );
  const [relatedOrderId, setRelatedOrderId] = useState(initial?.related_order_id || '');
  const [receiptUrl, setReceiptUrl] = useState(initial?.receipt_url || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setReceiptUrl(res.url);
      showToast(isAr ? 'تم رفع صورة الإيصال بنجاح.' : 'Receipt uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'فشل رفع الإيصال.' : 'Failed to upload receipt.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploading) return;
    const amt = Number(amount);
    if (!title.trim() || !Number.isFinite(amt) || amt <= 0) {
      showToast(isAr ? 'أدخل وصف المصروف ومبلغاً صحيحاً أكبر من صفر.' : 'Enter a description and valid positive amount.', 'error');
      return;
    }
    if (!expenseDate.trim()) {
      showToast(isAr ? 'يرجى تحديد تاريخ المصروف.' : 'Please select an expense date.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        amount: amt,
        category,
        expense_date: expenseDate,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        related_order_id: relatedOrderId.trim(),
        receipt_url: receiptUrl,
        notes: notes.trim(),
      };
      if (initial) {
        await adminFetch(`/api/admin/expenses/${initial.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(isAr ? 'تم تحديث المصروف بنجاح.' : 'Expense updated.', 'success');
      } else {
        await adminFetch('/api/admin/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(isAr ? 'تمت إضافة المصروف بنجاح.' : 'Expense recorded.', 'success');
      }
      onSaved();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر حفظ المصروف.' : 'Failed to save expense.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[1px]">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-neutral-200 w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-neutral-200 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#111111]">
              {initial
                ? isAr ? 'تعديل مصروف' : 'Edit Expense'
                : isAr ? 'إضافة مصروف (أموال صادرة)' : 'Add Expense (Money Out)'}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {isAr
                ? 'سجّل أي مصروف تشغيلي أو شراء مخزون أو تكلفة شحن أو تسويق.'
                : 'Record business expenses, shipping, marketing, packaging, or inventory purchases.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:p-5 pb-safe-lg sm:pb-5 space-y-4 overflow-y-auto overscroll-contain">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              {isAr ? 'الوصف / اسم المصروف *' : 'Description *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isAr ? 'مثال: إعلانات ميتا، شراء كراتين، شحن طلبات...' : 'e.g. Meta Ads, Packaging boxes, Courier fees...'}
              className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'المبلغ (ج.م) *' : 'Amount (EGP) *'}
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm font-semibold tabular-nums text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'التاريخ *' : 'Date *'}
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'الفئة' : 'Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                {EXPENSE_CATEGORY_META.map((c) => (
                  <option key={c.value} value={c.value}>
                    {isAr ? c.ar : c.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'طريقة الدفع' : 'Payment Method'}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                {FINANCE_PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {isAr ? m.ar : m.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {category === 'inventory_purchase' && (
            <div className="p-3 rounded-lg bg-violet-50 border border-violet-200 text-xs text-violet-900 leading-relaxed">
              {isAr
                ? 'شراء المخزون يُخصم من الكاش المتاح عند الدفع، ولا يُحتسب كمصروف مزدوج في صافي الربح لأن تكلفة المنتج تُحسب تلقائياً عند البيع.'
                : 'Inventory purchases reduce Available Cash when paid, and are tracked separately from Operating Expenses so product cost is never double-counted when items sell.'}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'حالة الدفع' : 'Payment Status'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentStatus('paid')}
                  className={`h-10 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    paymentStatus === 'paid'
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {isAr ? 'تم الدفع' : 'Paid'}
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus('pending')}
                  className={`h-10 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    paymentStatus === 'pending'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {isAr ? 'معلق / لم يُدفع' : 'Pending'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'رقم طلب مرتبط (اختياري)' : 'Related Order # (Optional)'}
              </label>
              <input
                type="text"
                value={relatedOrderId}
                onChange={(e) => setRelatedOrderId(e.target.value)}
                placeholder="2BS-..."
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm font-mono text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              {isAr ? 'إيصال / فاتورة (اختياري)' : 'Receipt / Invoice (Optional)'}
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file);
                e.target.value = '';
              }}
            />
            {receiptUrl ? (
              <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-neutral-200 bg-neutral-50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={receiptUrl}
                    alt="Receipt"
                    className="w-10 h-10 rounded-md object-cover border border-neutral-200 shrink-0"
                  />
                  <span className="text-xs font-medium text-neutral-700 truncate">
                    {isAr ? 'تم إرفاق صورة الإيصال' : 'Receipt image attached'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptUrl('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'حذف' : 'Remove'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="w-full h-10 px-3 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-700 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{uploading ? (isAr ? 'جارٍ الرفع...' : 'Uploading...') : isAr ? 'رفع صورة الإيصال' : 'Upload Receipt Image'}</span>
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              {isAr ? 'ملاحظات (اختياري)' : 'Notes (Optional)'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isAr ? 'تفاصيل إضافية أو اسم المورد...' : 'Additional details or vendor name...'}
              className="w-full p-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[44px] sm:h-10 px-4 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="flex-1 sm:flex-none min-h-[44px] sm:h-10 px-5 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{initial ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : isAr ? 'حفظ المصروف' : 'Save Expense'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function IncomeModal({
  isAr,
  initial,
  onClose,
  onSaved,
  showToast,
}: {
  isAr: boolean;
  initial: FinanceIncome | null;
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { adminFetch } = useAdminApi();
  const [title, setTitle] = useState(initial?.title || '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState<FinanceIncomeCategory>(initial?.category || 'other_income');
  const [incomeDate, setIncomeDate] = useState(initial?.income_date || new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initial?.payment_method || 'whatsapp');
  const [status, setStatus] = useState<FinanceIncomeStatus>(initial?.status || 'confirmed');
  const [relatedOrderId, setRelatedOrderId] = useState(initial?.related_order_id || '');
  const [receiptUrl, setReceiptUrl] = useState(initial?.receipt_url || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setReceiptUrl(res.url);
      showToast(isAr ? 'تم رفع الإيصال بنجاح.' : 'Receipt uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'فشل رفع الإيصال.' : 'Failed to upload receipt.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploading) return;
    const amt = Number(amount);
    if (!title.trim() || !Number.isFinite(amt) || amt <= 0) {
      showToast(isAr ? 'أدخل وصف الإيراد ومبلغاً صحيحاً أكبر من صفر.' : 'Enter a description and valid positive amount.', 'error');
      return;
    }
    if (!incomeDate.trim()) {
      showToast(isAr ? 'يرجى تحديد تاريخ الإيراد.' : 'Please select an income date.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        amount: amt,
        category,
        income_date: incomeDate,
        payment_method: paymentMethod,
        status,
        related_order_id: relatedOrderId.trim(),
        receipt_url: receiptUrl,
        notes: notes.trim(),
      };
      if (initial) {
        await adminFetch(`/api/admin/finance/incomes/${initial.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(isAr ? 'تم تحديث الإيراد بنجاح.' : 'Income updated.', 'success');
      } else {
        await adminFetch('/api/admin/finance/incomes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(isAr ? 'تم تسجيل الإيراد بنجاح.' : 'Income recorded.', 'success');
      }
      onSaved();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الإيراد.' : 'Failed to save income.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[1px]">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-neutral-200 w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-neutral-200 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#111111]">
              {initial
                ? isAr ? 'تعديل إيراد آخر' : 'Edit Other Income'
                : isAr ? 'إضافة إيراد آخر (أموال واردة)' : 'Add Other Income (Money In)'}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {isAr
                ? 'سجّل مبيعات المعارض أو طلبات الشركات أو أي أموال واردة خارج طلبات الموقع.'
                : 'Record event sales, B2B/wholesale payments, or other business income outside storefront orders.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:p-5 pb-safe-lg sm:pb-5 space-y-4 overflow-y-auto overscroll-contain">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              {isAr ? 'الوصف *' : 'Description *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isAr ? 'مثال: طلب جملة لشركة، مبيعات معرض كايرو...' : 'e.g. Corporate gift batch, Pop-up booth sales...'}
              className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'المبلغ (ج.م) *' : 'Amount (EGP) *'}
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm font-semibold tabular-nums text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'التاريخ *' : 'Date *'}
              </label>
              <input
                type="date"
                required
                value={incomeDate}
                onChange={(e) => setIncomeDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'نوع الإيراد' : 'Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FinanceIncomeCategory)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                {INCOME_CATEGORY_META.map((c) => (
                  <option key={c.value} value={c.value}>
                    {isAr ? c.ar : c.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'طريقة التحصيل' : 'Payment Method'}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                {FINANCE_PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {isAr ? m.ar : m.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'الحالة' : 'Status'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('confirmed')}
                  className={`h-10 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    status === 'confirmed'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {isAr ? 'تم التحصيل' : 'Confirmed'}
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('pending')}
                  className={`h-10 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    status === 'pending'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {isAr ? 'معلق' : 'Pending'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                {isAr ? 'رقم طلب مرتبط (اختياري)' : 'Related Order # (Optional)'}
              </label>
              <input
                type="text"
                value={relatedOrderId}
                onChange={(e) => setRelatedOrderId(e.target.value)}
                placeholder="2BS-..."
                className="w-full h-10 px-3 rounded-lg border border-neutral-200 bg-white text-sm font-mono text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              {isAr ? 'إثبات التحويل / إيصال (اختياري)' : 'Receipt / Proof (Optional)'}
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file);
                e.target.value = '';
              }}
            />
            {receiptUrl ? (
              <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-neutral-200 bg-neutral-50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={receiptUrl}
                    alt="Receipt"
                    className="w-10 h-10 rounded-md object-cover border border-neutral-200 shrink-0"
                  />
                  <span className="text-xs font-medium text-neutral-700 truncate">
                    {isAr ? 'تم إرفاق الإثبات' : 'Proof attached'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptUrl('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'حذف' : 'Remove'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="w-full h-10 px-3 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-700 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{uploading ? (isAr ? 'جارٍ الرفع...' : 'Uploading...') : isAr ? 'رفع صورة الإثبات' : 'Upload Receipt Image'}</span>
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              {isAr ? 'ملاحظات (اختياري)' : 'Notes (Optional)'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isAr ? 'أي تفاصيل إضافية...' : 'Any extra details...'}
              className="w-full p-3 rounded-lg border border-neutral-200 bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[44px] sm:h-10 px-4 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="flex-1 sm:flex-none min-h-[44px] sm:h-10 px-5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{initial ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : isAr ? 'حفظ الإيراد' : 'Save Income'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ReceiptPreviewModal({
  url,
  title,
  onClose,
}: {
  url: string;
  title: string;
  onClose: () => void;
}) {
  const { t } = useStore();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-neutral-200 max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-neutral-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ImageIcon className="w-4 h-4 text-neutral-500 shrink-0" />
            <span className="text-xs font-bold text-[#111111] truncate">{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('aria.close')}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 sm:p-4 bg-neutral-50 flex items-center justify-center max-h-[75dvh] overflow-auto overscroll-contain">
          <img src={url} alt={title} className="max-w-full max-h-[68dvh] rounded-lg object-contain border border-neutral-200 bg-white" />
        </div>
      </div>
    </div>
  );
}
