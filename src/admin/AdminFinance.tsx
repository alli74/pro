import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit2,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  Undo2,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useAdminApi, useAdminLiveSync } from './adminApi';
import type { Expense, ExpenseCategory, Order } from '../types';

interface FinanceSummary {
  activeOrdersCount: number;
  grossSales: number;
  cashInHand: number;
  pendingCodWithCouriers: number;
  settledCodTotal: number;
  totalCogs: number;
  totalExpenses: number;
  netProfit: number;
  realizedNetProfit: number;
  expensesByCategory: Record<string, number>;
}

const EXPENSE_CATEGORIES: Array<{ value: ExpenseCategory; ar: string; en: string; color: string }> = [
  { value: 'ads', ar: 'إعلانات وتسويق', en: 'Ads & Marketing', color: 'bg-indigo-500' },
  { value: 'materials', ar: 'خامات وتصنيع', en: 'Materials & Production', color: 'bg-amber-500' },
  { value: 'packaging', ar: 'تغليف وعلب', en: 'Packaging & Boxes', color: 'bg-sky-500' },
  { value: 'shipping', ar: 'شحن ومرتجعات', en: 'Shipping & Returns', color: 'bg-rose-500' },
  { value: 'salaries', ar: 'مرتبات وعمولات', en: 'Salaries & Team', color: 'bg-emerald-500' },
  { value: 'other', ar: 'مصاريف أخرى', en: 'Other Expenses', color: 'bg-neutral-500' },
];

function getCategoryMeta(cat: string) {
  return EXPENSE_CATEGORIES.find((c) => c.value === cat) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}

export function AdminFinance() {
  const { adminFetch } = useAdminApi();
  const { lang, showToast } = useStore();
  const isAr = lang === 'ar';
  const cur = isAr ? 'ج.م' : 'EGP';

  const [tab, setTab] = useState<'cod' | 'expenses'>('cod');
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // COD filters
  const [codFilter, setCodFilter] = useState<'pending' | 'settled' | 'all'>('pending');
  const [codSearch, setCodSearch] = useState('');
  const [settlingId, setSettlingId] = useState<number | null>(null);

  // Expense form (supports Create & Edit)
  const [editingExpId, setEditingExpId] = useState<number | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('ads');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [sumRes, ordersRes, expRes] = await Promise.all([
          adminFetch<FinanceSummary>('/api/admin/finance/summary'),
          adminFetch<Order[]>('/api/admin/orders'),
          adminFetch<Expense[]>('/api/admin/expenses'),
        ]);
        setSummary(sumRes);
        setOrders(ordersRes);
        setExpenses(expRes);
      } catch (err) {
        if (!silent) {
          setFeedback({
            type: 'error',
            text: err instanceof Error ? err.message : isAr ? 'تعذر تحميل البيانات المالية.' : 'Failed to load financial data.',
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [adminFetch, isAr]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useAdminLiveSync(() => {
    void loadAll(true);
  }, 10000);

  const codOrders = useMemo(() => {
    const q = codSearch.trim().toLowerCase();
    return orders
      .filter((o) => !['cancelled', 'refunded'].includes(o.order_status))
      .map((o) => {
        const paidNow =
          o.amount_due_now !== undefined && Number(o.amount_due_now) >= 0
            ? Number(o.amount_due_now)
            : o.payment_plan === 'full_100'
            ? o.total_amount
            : Math.round(o.total_amount * 0.5);
        const remaining = Math.max(0, o.total_amount - paidNow);
        return { order: o, paidNow, remaining };
      })
      .filter(({ remaining }) => remaining > 0)
      .filter(({ order }) => {
        if (codFilter === 'pending') return !order.cod_settled;
        if (codFilter === 'settled') return Boolean(order.cod_settled);
        return true;
      })
      .filter(({ order }) => {
        if (!q) return true;
        return (
          order.order_number.toLowerCase().includes(q) ||
          order.customer_name.toLowerCase().includes(q) ||
          order.phone.toLowerCase().includes(q) ||
          (order.shipping_carrier || '').toLowerCase().includes(q) ||
          (order.governorate || '').toLowerCase().includes(q)
        );
      });
  }, [orders, codFilter, codSearch]);

  const toggleCodSettled = async (order: Order, nextSettled: boolean) => {
    setSettlingId(order.id);
    setFeedback(null);
    try {
      await adminFetch<Order>(`/api/admin/orders/${order.id}`, {
        method: 'PUT',
        body: JSON.stringify({ cod_settled: nextSettled }),
      });
      await loadAll(true);
      setFeedback({
        type: 'success',
        text: nextSettled
          ? isAr
            ? `تم تأكيد استلام تحصيل الطلب ${order.order_number} من شركة الشحن.`
            : `Marked COD settled for order ${order.order_number}.`
          : isAr
          ? `تم التراجع عن تسوية الطلب ${order.order_number}.`
          : `Reverted COD settlement for order ${order.order_number}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : isAr ? 'حدث خطأ أثناء التحديث.' : 'Update failed.',
      });
    } finally {
      setSettlingId(null);
    }
  };

  const resetExpenseForm = () => {
    setEditingExpId(null);
    setExpTitle('');
    setExpCategory('ads');
    setExpAmount('');
    setExpDate(new Date().toISOString().slice(0, 10));
    setExpNotes('');
  };

  const startEditExpense = (exp: Expense) => {
    setEditingExpId(exp.id);
    setExpTitle(exp.title);
    setExpCategory(exp.category);
    setExpAmount(String(exp.amount));
    setExpDate(exp.expense_date);
    setExpNotes(exp.notes || '');
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) {
      const msg = isAr ? 'يرجى إدخال وصف المصروف ومبلغ أكبر من صفر.' : 'Please enter an expense title and positive amount.';
      setFeedback({ type: 'error', text: msg });
      showToast(msg, 'error');
      return;
    }
    setSavingExp(true);
    setFeedback(null);
    try {
      const payload = {
        title: expTitle.trim(),
        category: expCategory,
        amount: amt,
        expense_date: expDate,
        notes: expNotes.trim(),
      };
      if (editingExpId) {
        await adminFetch<Expense>(`/api/admin/expenses/${editingExpId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await adminFetch<Expense>('/api/admin/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      const msg = editingExpId
        ? isAr
          ? 'تم تحديث المصروف بنجاح.'
          : 'Expense updated successfully.'
        : isAr
        ? 'تم تسجيل المصروف بنجاح.'
        : 'Expense recorded successfully.';
      resetExpenseForm();
      await loadAll(true);
      setFeedback({ type: 'success', text: msg });
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : isAr ? 'فشل حفظ المصروف.' : 'Failed to save expense.';
      setFeedback({ type: 'error', text: msg });
      showToast(msg, 'error');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/expenses/${id}`, { method: 'DELETE' });
      if (editingExpId === id) resetExpenseForm();
      await loadAll(true);
      const msg = isAr ? 'تم حذف المصروف.' : 'Expense deleted.';
      setFeedback({ type: 'success', text: msg });
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : isAr ? 'فشل حذف المصروف.' : 'Failed to delete expense.';
      setFeedback({ type: 'error', text: msg });
      showToast(msg, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#111111]">
            {isAr ? 'الخزينة، تحصيل الشحن وصافي الأرباح' : 'Treasury, Courier COD & Net Profit'}
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            {isAr
              ? 'تابع الكاش الفعلي في يدك، المبالغ المعلقة عند شركات الشحن، المصاريف اليومية، وصافي الربح الحقيقي.'
              : 'Track cash-in-hand, pending courier COD settlements, operating expenses, and true net profit.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث الأرقام' : 'Refresh'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[11px] underline cursor-pointer">
            {isAr ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-neutral-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">
              {isAr ? 'الكاش المستلم فعلياً (في الخزينة)' : 'Cash in Hand (Collected)'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <p className="font-display font-extrabold text-2xl text-[#111111] mt-2 tabular-nums">
            {(summary?.cashInHand ?? 0).toLocaleString()} <span className="text-xs font-bold text-neutral-500">{cur}</span>
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            {isAr
              ? `إجمالي المبيعات النشطة: ${(summary?.grossSales ?? 0).toLocaleString()} ${cur}`
              : `Gross active sales: ${(summary?.grossSales ?? 0).toLocaleString()} ${cur}`}
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">
              {isAr ? 'متبقي عند شركات الشحن (COD)' : 'Pending COD with Couriers'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </span>
          </div>
          <p className="font-display font-extrabold text-2xl text-amber-700 mt-2 tabular-nums">
            {(summary?.pendingCodWithCouriers ?? 0).toLocaleString()} <span className="text-xs font-bold text-amber-600">{cur}</span>
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            {isAr
              ? `تم تسويته سابقاً: ${(summary?.settledCodTotal ?? 0).toLocaleString()} ${cur}`
              : `Previously settled: ${(summary?.settledCodTotal ?? 0).toLocaleString()} ${cur}`}
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">
              {isAr ? 'تكلفة البضاعة + المصاريف' : 'COGS + Operating Expenses'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </span>
          </div>
          <p className="font-display font-extrabold text-2xl text-[#111111] mt-2 tabular-nums">
            {((summary?.totalCogs ?? 0) + (summary?.totalExpenses ?? 0)).toLocaleString()}{' '}
            <span className="text-xs font-bold text-neutral-500">{cur}</span>
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            {isAr
              ? `تكلفة القطع: ${(summary?.totalCogs ?? 0).toLocaleString()} • مصاريف: ${(summary?.totalExpenses ?? 0).toLocaleString()}`
              : `COGS: ${(summary?.totalCogs ?? 0).toLocaleString()} • Expenses: ${(summary?.totalExpenses ?? 0).toLocaleString()}`}
          </p>
        </div>

        <div className="bg-[#111111] text-white rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-300">
              {isAr ? 'صافي الربح الحقيقي' : 'True Net Profit'}
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                (summary?.netProfit ?? 0) >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {(summary?.netProfit ?? 0) >= 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
            </span>
          </div>
          <p className="font-display font-extrabold text-2xl mt-2 tabular-nums">
            {(summary?.netProfit ?? 0).toLocaleString()} <span className="text-xs font-bold text-neutral-400">{cur}</span>
          </p>
          <p className="text-[11px] text-neutral-300 mt-1">
            {isAr
              ? `الربح الكاش الفعلي (بعد استبعاد COD المعلق): ${(summary?.realizedNetProfit ?? 0).toLocaleString()} ${cur}`
              : `Realized cash profit: ${(summary?.realizedNetProfit ?? 0).toLocaleString()} ${cur}`}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-neutral-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('cod')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            tab === 'cod' ? 'bg-[#111111] text-white' : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>{isAr ? 'تسوية شركات الشحن (COD)' : 'Courier COD Settlement'}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('expenses')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            tab === 'expenses' ? 'bg-[#111111] text-white' : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          <span>{isAr ? 'دفتر المصاريف وتحليل الأرباح' : 'Expenses Ledger & Profit'}</span>
        </button>
      </div>

      {tab === 'cod' ? (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'pending', ar: 'معلقة عند الشحن', en: 'Pending COD' },
                  { id: 'settled', ar: 'تم تحصيلها', en: 'Settled' },
                  { id: 'all', ar: 'كل طلبات التحصيل', en: 'All COD Orders' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCodFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    codFilter === f.id
                      ? 'bg-[#111111] text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                  }`}
                >
                  {isAr ? f.ar : f.en}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={codSearch}
                onChange={(e) => setCodSearch(e.target.value)}
                placeholder={isAr ? 'بحث برقم الطلب أو العميل أو شركة الشحن...' : 'Search order, customer, carrier...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-neutral-200 text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="py-3 px-4 font-bold text-start">{isAr ? 'الطلب والعميل' : 'Order & Customer'}</th>
                  <th className="py-3 px-4 font-bold text-start">{isAr ? 'شركة الشحن / المحافظة' : 'Carrier / Gov'}</th>
                  <th className="py-3 px-4 font-bold text-start">{isAr ? 'إجمالي الفاتورة' : 'Total'}</th>
                  <th className="py-3 px-4 font-bold text-start">{isAr ? 'المدفوع مسبقاً' : 'Prepaid'}</th>
                  <th className="py-3 px-4 font-bold text-start">{isAr ? 'المطلوب من الشحن (COD)' : 'COD Amount'}</th>
                  <th className="py-3 px-4 font-bold text-start">{isAr ? 'حالة التسوية' : 'Settlement'}</th>
                  <th className="py-3 px-4 font-bold text-end">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {codOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-neutral-500">
                      {isAr
                        ? 'لا توجد طلبات تحصيل مطابقة لهذا الفلتر حالياً.'
                        : 'No COD orders match this filter.'}
                    </td>
                  </tr>
                ) : (
                  codOrders.map(({ order, paidNow, remaining }) => (
                    <tr key={order.id} className="hover:bg-neutral-50/70">
                      <td className="py-3.5 px-4">
                        <p className="font-mono font-bold text-[#111111]">{order.order_number}</p>
                        <p className="text-neutral-600 mt-0.5">{order.customer_name}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#111111]">{order.shipping_carrier || (isAr ? 'شحن قياسي' : 'Standard')}</p>
                        <p className="text-neutral-500">{order.governorate}</p>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-semibold">
                        {order.total_amount.toLocaleString()} {cur}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-emerald-700 font-semibold">
                        {paidNow.toLocaleString()} {cur}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-extrabold text-[#111111]">
                        {remaining.toLocaleString()} {cur}
                      </td>
                      <td className="py-3.5 px-4">
                        {order.cod_settled ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isAr ? 'تم التحصيل' : 'Settled'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 font-bold text-[11px]">
                            <Clock className="w-3.5 h-3.5" />
                            {isAr ? 'معلق عند الشحن' : 'Pending'}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-end">
                        <button
                          type="button"
                          disabled={settlingId === order.id}
                          onClick={() => void toggleCodSettled(order, !order.cod_settled)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                            order.cod_settled
                              ? 'border border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {order.cod_settled ? (
                            <>
                              <Undo2 className="w-3.5 h-3.5" />
                              <span>{isAr ? 'تراجع' : 'Undo'}</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isAr ? 'استلمت الكاش' : 'Mark Settled'}</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Add Expense + Category Breakdown */}
          <div className="lg:col-span-4 space-y-5">
            <form onSubmit={handleSaveExpense} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-[#111111] flex items-center gap-2">
                  {editingExpId ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>
                    {editingExpId
                      ? isAr
                        ? 'تعديل مصروف مسجل'
                        : 'Edit Expense'
                      : isAr
                      ? 'إضافة مصروف جديد'
                      : 'Record New Expense'}
                  </span>
                </h2>
                {editingExpId && (
                  <button
                    type="button"
                    onClick={resetExpenseForm}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 hover:text-[#111111] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
                  </button>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                  {isAr ? 'وصف المصروف *' : 'Expense Title *'}
                </label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder={isAr ? 'مثال: إعلان ميتا شهر مارس، علب تغليف...' : 'e.g. Meta Ads campaign, Gift boxes...'}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                    {isAr ? 'التصنيف' : 'Category'}
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white focus:outline-none focus:border-[#111111]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isAr ? c.ar : c.en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                    {isAr ? `المبلغ (${cur}) *` : `Amount (${cur}) *`}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="500"
                    className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:outline-none focus:border-[#111111]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                  {isAr ? 'التاريخ' : 'Date'}
                </label>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                  {isAr ? 'ملاحظات (اختياري)' : 'Notes (optional)'}
                </label>
                <input
                  type="text"
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  placeholder={isAr ? 'رقم الفاتورة أو تفاصيل إضافية...' : 'Receipt ref or details...'}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <button
                type="submit"
                disabled={savingExp}
                className="w-full py-2.5 rounded-xl bg-[#111111] text-white text-xs font-bold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {savingExp
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : editingExpId
                  ? isAr
                    ? 'حفظ التعديلات'
                    : 'Update Expense'
                  : isAr
                  ? 'حفظ المصروف'
                  : 'Save Expense'}
              </button>
            </form>

            {/* Category Breakdown */}
            <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#111111]">
                {isAr ? 'توزيع المصاريف حسب البند' : 'Expenses by Category'}
              </h3>
              <div className="space-y-2.5">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const val = summary?.expensesByCategory?.[cat.value] || 0;
                  const total = summary?.totalExpenses || 1;
                  const pct = summary?.totalExpenses ? Math.round((val / total) * 100) : 0;
                  return (
                    <div key={cat.value}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-neutral-700">{isAr ? cat.ar : cat.en}</span>
                        <span className="tabular-nums font-bold text-[#111111]">
                          {val.toLocaleString()} {cur} <span className="text-neutral-400 font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                        <div className={`h-full rounded-full ${cat.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-neutral-500 pt-2 border-t border-neutral-100">
                {isAr
                  ? 'ملاحظة: لحساب تكلفة البضاعة المباعة (COGS) بدقة، أدخل «تكلفة القطعة» داخل صفحة تعديل كل منتج.'
                  : 'Tip: Enter each product’s Unit Cost in the Products page for automatic COGS profit calculation.'}
              </p>
            </div>
          </div>

          {/* Right: Expenses Ledger */}
          <div className="lg:col-span-8 bg-white border border-neutral-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-[#111111]">
                {isAr ? `سجل المصاريف (${expenses.length})` : `Expenses Ledger (${expenses.length})`}
              </h2>
              <span className="text-xs font-bold text-rose-700 tabular-nums">
                {isAr ? 'الإجمالي:' : 'Total:'} {(summary?.totalExpenses ?? 0).toLocaleString()} {cur}
              </span>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-xs text-start">
                <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200">
                  <tr>
                    <th className="py-3 px-4 font-bold text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                    <th className="py-3 px-4 font-bold text-start">{isAr ? 'البند والوصف' : 'Item'}</th>
                    <th className="py-3 px-4 font-bold text-start">{isAr ? 'التصنيف' : 'Category'}</th>
                    <th className="py-3 px-4 font-bold text-start">{isAr ? 'المبلغ' : 'Amount'}</th>
                    <th className="py-3 px-4 font-bold text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {expenses.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-neutral-500">
                        {isAr ? 'لم يتم تسجيل أي مصاريف بعد.' : 'No expenses recorded yet.'}
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => {
                      const meta = getCategoryMeta(exp.category);
                      return (
                        <tr key={exp.id} className={`hover:bg-neutral-50/70 ${editingExpId === exp.id ? 'bg-amber-50/50' : ''}`}>
                          <td className="py-3 px-4 font-mono text-neutral-600">{exp.expense_date}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-[#111111]">{exp.title}</p>
                            {exp.notes && <p className="text-[11px] text-neutral-500 mt-0.5">{exp.notes}</p>}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-semibold text-[11px]">
                              <span className={`w-1.5 h-1.5 rounded-full ${meta.color}`} />
                              {isAr ? meta.ar : meta.en}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-bold text-rose-700 tabular-nums">
                            -{exp.amount.toLocaleString()} {cur}
                          </td>
                          <td className="py-3 px-4 text-end">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditExpense(exp)}
                                aria-label={isAr ? 'تعديل المصروف' : 'Edit expense'}
                                className="p-1.5 rounded-lg text-neutral-500 hover:text-[#111111] hover:bg-neutral-100 cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteExpense(exp.id)}
                                aria-label={isAr ? 'حذف المصروف' : 'Delete expense'}
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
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
        </div>
      )}
    </div>
  );
}
