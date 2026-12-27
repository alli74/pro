import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  Filter,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { formatOrderPaymentMethod } from '../components/OrderReportSheet';
import { computeOrderFinancialBreakdown, getSimplePaymentStage } from '../lib/businessIntelligence';
import { sanitizeCsvCell } from '../utils/urlSafety';
import {
  EXPENSE_CATEGORY_META,
  ExpenseModal,
  getExpenseCategoryLabel,
  getIncomeCategoryLabel,
  getPaymentMethodShortLabel,
  IncomeModal,
  ReceiptPreviewModal,
} from './FinanceEntryModals';
import type {
  Expense,
  FinanceIncome,
  FinanceSummary,
  Order,
  PaginatedOrdersResponse,
  SimplePaymentStage,
} from '../types';

type FinanceTab = 'overview' | 'money_in' | 'money_out' | 'payments' | 'reports';
type ChartPeriod = 'daily' | 'weekly' | 'monthly';

const PAYMENT_STAGE_META: Record<
  SimplePaymentStage,
  { ar: string; en: string; cls: string }
> = {
  payment_confirmed: {
    ar: 'تم تأكيد الدفع',
    en: 'Payment Confirmed',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  partially_paid: {
    ar: 'مدفوع جزئياً (متبقي شحن)',
    en: 'Partially Paid',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  receipt_uploaded: {
    ar: 'تم رفع الإيصال',
    en: 'Receipt Uploaded',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  under_review: {
    ar: 'قيد المراجعة',
    en: 'Under Review',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  awaiting_payment: {
    ar: 'بانتظار الدفع',
    en: 'Awaiting Payment',
    cls: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  unpaid: {
    ar: 'غير مدفوع',
    en: 'Unpaid',
    cls: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  },
  payment_rejected: {
    ar: 'الدفع مرفوض',
    en: 'Payment Rejected',
    cls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  refunded: {
    ar: 'مسترجع',
    en: 'Refunded',
    cls: 'bg-zinc-100 text-zinc-700 border-zinc-300',
  },
};

function fmtMoney(value: number | undefined | null, cur: string): string {
  const n = Number(value || 0);
  return `${n.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${cur}`;
}

export function AdminFinance() {
  const { adminFetch } = useAdminApi();
  const { can, canAny } = useAdminPermissions();
  const { lang, showToast } = useStore();
  const isAr = lang === 'ar';
  const cur = isAr ? 'ج.م' : 'EGP';

  const canRevenue = can('finance.metrics.revenue');
  const canProfit = can('finance.metrics.profit');
  const canCod = can('finance.metrics.cod');
  const canCodSettle = can('finance.cod_settle');
  const canViewAllExpenses = can('finance.expenses.view_all');
  const canViewAnyExpenses = canAny([
    'finance.expenses.view_all',
    'finance.expenses.view_own',
    'finance.expenses.create',
  ]);
  const canCreateExpense = can('finance.expenses.create');
  const canEditExpense = can('finance.expenses.edit');
  const canDeleteExpense = can('finance.expenses.delete');
  const canManageIncome = canRevenue && canCreateExpense;
  const canEditIncome = canRevenue && canEditExpense;
  const canDeleteIncome = canRevenue && canDeleteExpense;
  const canViewOrders = can('orders.view');
  const canViewPaymentDetails = can('orders.payment_details');
  const canApprovePayment = can('orders.approve_payment');
  const canExport = canAny(['finance.export', 'reports.export']);
  const canFetchSummary = canAny([
    'finance.view',
    'finance.metrics.revenue',
    'finance.metrics.profit',
    'finance.metrics.cod',
  ]);
  const canViewProductCosts = canProfit || can('products.view_cost');

  const availableTabs = useMemo(() => {
    const list: Array<{ id: FinanceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [];
    if (canFetchSummary || canViewAllExpenses) {
      list.push({ id: 'overview', label: isAr ? 'نظرة عامة' : 'Overview', icon: Wallet });
    }
    if (canRevenue || canCod) {
      list.push({ id: 'money_in', label: isAr ? 'الأموال الواردة' : 'Money In', icon: ArrowDownLeft });
    }
    if (canViewAnyExpenses) {
      list.push({ id: 'money_out', label: isAr ? 'المصاريف والصادر' : 'Money Out', icon: ArrowUpRight });
    }
    if (canViewOrders) {
      list.push({ id: 'payments', label: isAr ? 'المدفوعات' : 'Payments', icon: CreditCard });
    }
    if (canRevenue || canProfit || canViewAllExpenses) {
      list.push({ id: 'reports', label: isAr ? 'التقارير' : 'Reports', icon: BarChart3 });
    }
    return list;
  }, [canFetchSummary, canViewAllExpenses, canRevenue, canCod, canViewAnyExpenses, canViewOrders, canProfit, isAr]);

  const [tab, setTab] = useState<FinanceTab>(() => availableTabs[0]?.id || 'overview');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>('monthly');
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);

  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<FinanceIncome[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Money In (COD) filters & selection
  const [codFilter, setCodFilter] = useState<'pending' | 'settled' | 'all'>('pending');
  const [codSearch, setCodSearch] = useState('');
  const [selectedCodIds, setSelectedCodIds] = useState<number[]>([]);
  const [settlingIds, setSettlingIds] = useState<number[]>([]);
  const [moneyInSearch, setMoneyInSearch] = useState('');

  // Money Out / Expenses filters
  const [outView, setOutView] = useState<'all' | 'operating' | 'inventory' | 'refunds'>('all');
  const [expSearch, setExpSearch] = useState('');
  const [expCatFilter, setExpCatFilter] = useState('all');
  const [expStatusFilter, setExpStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');

  // Payments tab filters
  const [paymentStageFilter, setPaymentStageFilter] = useState<'all' | SimplePaymentStage>('all');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  // Modals
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<FinanceIncome | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<{ url: string; title: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === tab)) {
      setTab(availableTabs[0].id);
    }
  }, [availableTabs, tab]);

  const loadAll = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (dateFrom) qs.set('from', dateFrom);
        if (dateTo) qs.set('to', dateTo);

        const [sumOutcome, ordOutcome, expOutcome, incOutcome] = await Promise.allSettled([
          canFetchSummary
            ? adminFetch<FinanceSummary>(`/api/admin/finance/summary?${qs.toString()}`)
            : Promise.resolve(null),
          canViewOrders
            ? adminFetch<PaginatedOrdersResponse | Order[]>('/api/admin/orders?limit=500')
            : Promise.resolve([] as Order[]),
          canViewAnyExpenses
            ? adminFetch<Expense[]>('/api/admin/expenses')
            : Promise.resolve([] as Expense[]),
          canRevenue
            ? adminFetch<FinanceIncome[]>('/api/admin/finance/incomes')
            : Promise.resolve([] as FinanceIncome[]),
        ]);

        const failedErrors: string[] = [];
        if (sumOutcome.status === 'fulfilled') setSummary(sumOutcome.value);
        else failedErrors.push(sumOutcome.reason instanceof Error ? sumOutcome.reason.message : 'Summary failed');

        if (ordOutcome.status === 'fulfilled') {
          const ordRes = ordOutcome.value;
          setOrders(Array.isArray(ordRes) ? ordRes : ordRes?.items || []);
        } else {
          failedErrors.push(ordOutcome.reason instanceof Error ? ordOutcome.reason.message : 'Orders failed');
        }

        if (expOutcome.status === 'fulfilled') {
          setExpenses(Array.isArray(expOutcome.value) ? expOutcome.value : []);
        } else {
          failedErrors.push(expOutcome.reason instanceof Error ? expOutcome.reason.message : 'Expenses failed');
        }

        if (incOutcome.status === 'fulfilled') {
          setIncomes(Array.isArray(incOutcome.value) ? incOutcome.value : []);
        } else {
          failedErrors.push(incOutcome.reason instanceof Error ? incOutcome.reason.message : 'Incomes failed');
        }

        if (failedErrors.length > 0 && !silent) {
          showToast(
            failedErrors[0] || (isAr ? 'تعذر تحميل بعض البيانات المالية.' : 'Failed to load financial data.'),
            'error'
          );
        }
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : isAr ? 'تعذر تحميل البيانات المالية.' : 'Failed to load financial data.',
            'error'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adminFetch, canFetchSummary, canViewOrders, canViewAnyExpenses, canRevenue, dateFrom, dateTo, isAr, showToast]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useAdminLiveSync(() => {
    void loadAll(true);
  }, 15000);

  // Filter helper for date range on client-side lists
  const inDateRange = useCallback(
    (isoDate: string | undefined | null) => {
      const d = (isoDate || '').slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    },
    [dateFrom, dateTo]
  );

  const rangedOrders = useMemo(() => orders.filter((o) => inDateRange(o.created_at)), [orders, inDateRange]);
  const rangedExpenses = useMemo(() => expenses.filter((e) => inDateRange(e.expense_date)), [expenses, inDateRange]);
  const rangedIncomes = useMemo(() => incomes.filter((i) => inDateRange(i.income_date)), [incomes, inDateRange]);

  // Quick date presets
  const applyPreset = (preset: 'all' | 'this_month' | 'last_30') => {
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const today = new Date();
    const toStr = today.toISOString().slice(0, 10);
    if (preset === 'this_month') {
      const fromStr = `${toStr.slice(0, 7)}-01`;
      setDateFrom(fromStr);
      setDateTo(toStr);
    } else {
      const past = new Date(today.getTime() - 29 * 86400_000);
      setDateFrom(past.toISOString().slice(0, 10));
      setDateTo(toStr);
    }
  };

  // COD Orders
  const codOrders = useMemo(() => {
    return rangedOrders
      .map((order) => ({ order, fin: computeOrderFinancialBreakdown(order) }))
      .filter(({ fin }) => fin.isActive && fin.remainingCod > 0);
  }, [rangedOrders]);

  const filteredCodOrders = useMemo(() => {
    const q = codSearch.trim().toLowerCase();
    return codOrders.filter(({ order, fin }) => {
      if (codFilter === 'pending' && fin.codSettled) return false;
      if (codFilter === 'settled' && !fin.codSettled) return false;
      if (q) {
        const hay = `${order.order_number} ${order.customer_name} ${order.phone} ${order.shipping_carrier} ${order.tracking_code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [codOrders, codFilter, codSearch]);

  const pendingCodList = useMemo(() => codOrders.filter(({ fin }) => !fin.codSettled), [codOrders]);

  const setCodSettlement = async (orderIds: number[], settled: boolean) => {
    if (orderIds.length === 0) return;
    setSettlingIds((prev) => Array.from(new Set([...prev, ...orderIds])));
    try {
      for (const id of orderIds) {
        await adminFetch(`/api/admin/orders/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ cod_settled: settled }),
        });
      }
      setSelectedCodIds((prev) => prev.filter((id) => !orderIds.includes(id)));
      showToast(
        settled
          ? isAr
            ? `تم تأكيد استلام الكاش لـ ${orderIds.length} طلب.`
            : `Confirmed cash received for ${orderIds.length} order(s).`
          : isAr
          ? 'تم إعادة الطلب إلى حالة معلق لدى شركة الشحن.'
          : 'Reverted order to pending courier COD.',
        'success'
      );
      await loadAll(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'فشل تحديث حالة التحصيل.' : 'Failed to update COD status.', 'error');
    } finally {
      setSettlingIds((prev) => prev.filter((id) => !orderIds.includes(id)));
    }
  };

  // Direct order payment confirm / reject
  const handlePaymentDecision = async (order: Order, nextPaymentStatus: 'paid' | 'rejected') => {
    setUpdatingOrderId(order.id);
    try {
      const nextOrderStatus =
        nextPaymentStatus === 'paid' &&
        (order.order_status === 'new' ||
          order.order_status === 'pending_payment' ||
          order.order_status === 'payment_pending_verification')
          ? 'paid'
          : order.order_status;
      await adminFetch(`/api/admin/orders/${order.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          payment_status: nextPaymentStatus,
          order_status: nextOrderStatus,
        }),
      });
      showToast(
        nextPaymentStatus === 'paid'
          ? isAr
            ? `تم تأكيد دفع الطلب ${order.order_number}.`
            : `Payment confirmed for ${order.order_number}.`
          : isAr
          ? `تم رفض الدفع للطلب ${order.order_number}.`
          : `Payment rejected for ${order.order_number}.`,
        nextPaymentStatus === 'paid' ? 'success' : 'info'
      );
      await loadAll(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر تحديث حالة الدفع.' : 'Failed to update payment.', 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Expense quick actions
  const toggleExpensePaid = async (exp: Expense) => {
    if (updatingOrderId !== null) return;
    setUpdatingOrderId(-exp.id);
    const nextStatus = exp.payment_status === 'pending' ? 'paid' : 'pending';
    try {
      await adminFetch(`/api/admin/expenses/${exp.id}`, {
        method: 'PUT',
        body: JSON.stringify({ payment_status: nextStatus }),
      });
      showToast(
        nextStatus === 'paid'
          ? isAr ? 'تم تعليم المصروف كمدفوع.' : 'Expense marked as paid.'
          : isAr ? 'تم تعليم المصروف كمعلق.' : 'Expense marked as pending.',
        'success'
      );
      await loadAll(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'فشل تحديث المصروف.' : 'Failed to update expense.', 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const deleteExpense = async (id: number) => {
    await adminFetch(`/api/admin/expenses/${id}`, { method: 'DELETE' });
    showToast(isAr ? 'تم حذف المصروف.' : 'Expense deleted.', 'success');
    await loadAll(true);
  };

  // Other income quick actions
  const markIncomeConfirmed = async (inc: FinanceIncome) => {
    if (updatingOrderId !== null) return;
    setUpdatingOrderId(-100000 - inc.id);
    try {
      await adminFetch(`/api/admin/finance/incomes/${inc.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: inc.status === 'pending' ? 'confirmed' : 'pending' }),
      });
      showToast(
        inc.status === 'pending'
          ? isAr ? 'تم تأكيد استلام الإيراد.' : 'Income marked as confirmed.'
          : isAr ? 'تم تحويل الإيراد إلى معلق.' : 'Income marked as pending.',
        'success'
      );
      await loadAll(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر تحديث الإيراد.' : 'Failed to update income.', 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const deleteIncome = async (id: number) => {
    await adminFetch(`/api/admin/finance/incomes/${id}`, { method: 'DELETE' });
    showToast(isAr ? 'تم حذف سجل الإيراد.' : 'Income record deleted.', 'success');
    await loadAll(true);
  };

  // Filtered Expenses & Refunded Orders for Money Out tab
  const filteredExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return rangedExpenses.filter((e) => {
      if (outView === 'operating' && e.category === 'inventory_purchase') return false;
      if (outView === 'inventory' && e.category !== 'inventory_purchase') return false;
      if (expCatFilter !== 'all' && e.category !== expCatFilter) return false;
      const st = e.payment_status === 'pending' ? 'pending' : 'paid';
      if (expStatusFilter !== 'all' && st !== expStatusFilter) return false;
      if (q) {
        const hay = `${e.title} ${e.notes} ${e.related_order_id || ''} ${getExpenseCategoryLabel(e.category, isAr)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rangedExpenses, outView, expCatFilter, expStatusFilter, expSearch, isAr]);

  const refundedOrders = useMemo(() => {
    return rangedOrders
      .map((order) => ({ order, fin: computeOrderFinancialBreakdown(order) }))
      .filter(({ fin }) => fin.executedRefund > 0)
      .sort((a, b) => (b.order.refunded_at || b.order.updated_at || '').localeCompare(a.order.refunded_at || a.order.updated_at || ''));
  }, [rangedOrders]);

  // Customer confirmed payments for Money In tab
  const recentOrderMoneyIn = useMemo(() => {
    const q = moneyInSearch.trim().toLowerCase();
    return rangedOrders
      .map((order) => ({ order, fin: computeOrderFinancialBreakdown(order) }))
      .filter(({ fin }) => fin.confirmedPaidGross > 0)
      .filter(({ order }) => {
        if (!q) return true;
        return `${order.order_number} ${order.customer_name} ${order.payment_method} ${order.transaction_ref || ''}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 60);
  }, [rangedOrders, moneyInSearch]);

  // Payments tab stage counts & filtered orders
  const paymentStageCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const o of rangedOrders) {
      if (o.order_status === 'cancelled') continue;
      counts.all += 1;
      const st = getSimplePaymentStage(o);
      counts[st] = (counts[st] || 0) + 1;
    }
    return counts;
  }, [rangedOrders]);

  const filteredPaymentOrders = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return rangedOrders
      .filter((o) => o.order_status !== 'cancelled')
      .map((order) => ({
        order,
        stage: getSimplePaymentStage(order),
        fin: computeOrderFinancialBreakdown(order),
      }))
      .filter(({ order, stage }) => {
        if (paymentStageFilter !== 'all' && stage !== paymentStageFilter) return false;
        if (q) {
          const hay = `${order.order_number} ${order.customer_name} ${order.phone} ${order.transaction_ref || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [rangedOrders, paymentStageFilter, paymentSearch]);

  // Chart data derived from FinanceSummary
  const chartRows = useMemo(() => {
    if (!summary) return [];
    if (chartPeriod === 'daily') {
      return (summary.dailySales || []).slice(-14).map((d) => ({
        label: d.date.slice(5),
        fullLabel: d.date,
        orders: d.orders,
        sales: d.sales,
        moneyIn: d.moneyIn,
        moneyOut: d.moneyOut,
      }));
    }
    if (chartPeriod === 'weekly') {
      return (summary.weeklySales || []).slice(-12).map((w) => ({
        label: w.weekStart.slice(5),
        fullLabel: w.weekStart,
        orders: w.orders,
        sales: w.sales,
        moneyIn: w.moneyIn,
        moneyOut: w.moneyOut,
      }));
    }
    return (summary.monthlySales || []).map((m) => ({
      label: m.month,
      fullLabel: m.month,
      orders: m.orders,
      sales: m.sales,
      moneyIn: m.moneyIn,
      moneyOut: m.moneyOut,
    }));
  }, [summary, chartPeriod]);

  const chartMaxValue = useMemo(() => {
    return Math.max(
      100,
      ...chartRows.flatMap((r) => [r.sales, r.moneyIn, r.moneyOut])
    );
  }, [chartRows]);

  // Export CSV from Reports tab
  const exportFinanceCsv = () => {
    if (!summary || !canExport) return;
    const rows: string[][] = [
      [isAr ? 'البند المالي' : 'Metric', isAr ? 'القيمة (ج.م)' : 'Amount (EGP)'],
    ];
    if (canRevenue) {
      rows.push([isAr ? 'إجمالي المبيعات (صافي بعد الخصم والمرتجع)' : 'Total Net Sales', String(summary.grossSales ?? 0)]);
      rows.push([isAr ? 'إجمالي الخصومات' : 'Total Discounts', String(summary.totalDiscounts ?? 0)]);
      rows.push([isAr ? 'إجمالي الأموال المحصلة' : 'Total Money Collected', String(summary.totalMoneyCollected ?? summary.cashInflows ?? 0)]);
      rows.push([isAr ? 'إيرادات أخرى مؤكدة' : 'Other Confirmed Income', String(summary.otherIncomeConfirmedTotal ?? 0)]);
      rows.push([isAr ? 'المرتجعات المدفوعة' : 'Refunds Paid', String(summary.totalRefunded ?? 0)]);
      rows.push([isAr ? 'المدفوعات المعلقة (العملاء)' : 'Pending Customer Payments', String(summary.pendingPaymentsTotal ?? 0)]);
    }
    if (canCod) {
      rows.push([isAr ? 'كاش معلق لدى شركات الشحن (COD)' : 'Pending Courier COD', String(summary.pendingCodWithCouriers ?? 0)]);
      rows.push([isAr ? 'كاش الشحن المحصل' : 'Settled Courier COD', String(summary.settledCodTotal ?? 0)]);
    }
    if (canRevenue) {
      rows.push([isAr ? 'إجمالي المبالغ المستحقة' : 'Total Outstanding Amounts', String(summary.outstandingBalance ?? 0)]);
    }
    if (canProfit) {
      rows.push([isAr ? 'تكلفة المنتجات المباعة' : 'Cost of Products Sold', String(summary.totalCogs ?? 0)]);
    }
    if (canViewAllExpenses) {
      rows.push([isAr ? 'إجمالي المصاريف التشغيلية' : 'Total Business Expenses', String(summary.totalExpenses ?? 0)]);
      rows.push([isAr ? 'مشتريات المخزون (منفصلة عن تكلفة المبيعات)' : 'Inventory Purchases (Separate from COGS)', String(summary.inventoryPurchasesTotal ?? 0)]);
    }
    if (canProfit) {
      rows.push([isAr ? 'صافي الربح' : 'Net Profit', String(summary.netProfit ?? 0)]);
    }
    if (canRevenue && canViewAllExpenses) {
      rows.push([isAr ? 'الكاش المتاح فعلياً' : 'Available Cash', String(summary.availableCash ?? summary.expectedCashBalance ?? 0)]);
    }

    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${sanitizeCsvCell(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2b-SAYS-finance-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !summary && expenses.length === 0 && orders.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 rounded-xl bg-neutral-200/70" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-neutral-200/70" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-neutral-200/70" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="admin-page-title font-display font-bold text-[#111111]">
            {isAr ? 'الإدارة المالية' : 'Finance'}
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            {isAr
              ? 'ملخص واضح للمبيعات والأموال الواردة والمصاريف والمدفوعات وصافي الربح بدون أي تعقيد.'
              : 'Simple, clear control over your sales, cash flow, expenses, payments, and profit.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageIncome && (
            <button
              type="button"
              onClick={() => {
                setEditingIncome(null);
                setIncomeModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:h-9 px-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'إضافة إيراد' : 'Add Income'}</span>
            </button>
          )}
          {canCreateExpense && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:h-9 px-3.5 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'إضافة مصروف' : 'Add Expense'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadAll(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:h-9 px-3 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs + Clean Date Filter Strip */}
      <div className="bg-white border border-neutral-200 rounded-xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 w-max">
            {availableTabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 min-h-[38px] sm:h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'bg-[#111111] text-white' : 'text-neutral-600 hover:bg-neutral-100 hover:text-[#111111]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => applyPreset('all')}
            className={`min-h-[36px] sm:h-8 px-2.5 rounded-lg font-semibold cursor-pointer ${
              !dateFrom && !dateTo ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
            }`}
          >
            {isAr ? 'الكل' : 'All'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('this_month')}
            className="min-h-[36px] sm:h-8 px-2.5 rounded-lg font-semibold bg-neutral-100 text-neutral-600 hover:bg-neutral-200 cursor-pointer"
          >
            {isAr ? 'هذا الشهر' : 'This Month'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('last_30')}
            className="min-h-[36px] sm:h-8 px-2.5 rounded-lg font-semibold bg-neutral-100 text-neutral-600 hover:bg-neutral-200 cursor-pointer"
          >
            {isAr ? 'آخر 30 يوم' : '30 Days'}
          </button>
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
            <input
              type="date"
              aria-label={isAr ? 'من تاريخ' : 'From date'}
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full sm:w-auto min-h-[38px] sm:h-8 px-2 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-neutral-800"
            />
            <input
              type="date"
              aria-label={isAr ? 'إلى تاريخ' : 'To date'}
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full sm:w-auto min-h-[38px] sm:h-8 px-2 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-neutral-800"
            />
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: OVERVIEW                                                   */}
      {/* ================================================================= */}
      {tab === 'overview' && summary && (
        <div className="space-y-6">
          {/* Missing Product Cost Warning (never silently hide missing costs) */}
          {canProfit && (summary.missingCostItemsCount || 0) > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 space-y-1">
                <p className="font-bold">
                  {isAr
                    ? `تنبيه: توجد ${summary.missingCostItemsCount} قطعة مباعة بدون تكلفة شراء مسجلة`
                    : `Missing product cost data on ${summary.missingCostItemsCount} sold unit(s)`}
                </p>
                <p className="text-amber-800">
                  {isAr
                    ? 'لضمان دقة صافي الربح، أضف تكلفة الشراء لهذه المنتجات من صفحة المنتجات: '
                    : 'To keep Net Profit accurate, add unit cost prices for these products in the Products page: '}
                  <span className="font-semibold">{(summary.missingCostProductNames || []).join('، ')}</span>
                </p>
              </div>
            </div>
          )}

          {/* Hero 4 Business Numbers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {canRevenue && (
              <div className="bg-white border border-neutral-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-neutral-500">
                  {isAr ? 'إجمالي المبيعات' : 'Total Sales'}
                </p>
                <p className="font-display text-2xl font-bold text-[#111111] tabular-nums mt-1.5">
                  {fmtMoney(summary.grossSales, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1.5">
                  {isAr
                    ? `صافي المبيعات لـ ${summary.activeOrdersCount} طلب بعد الخصم والمرتجعات`
                    : `Net sales across ${summary.activeOrdersCount} active orders after discounts & returns`}
                </p>
              </div>
            )}

            {canRevenue && (
              <div className="bg-white border border-neutral-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-neutral-500">
                  {isAr ? 'إجمالي الأموال المحصلة' : 'Total Money Collected'}
                </p>
                <p className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
                  {fmtMoney(summary.totalMoneyCollected ?? summary.cashInflows, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1.5">
                  {isAr
                    ? 'المدفوعات المؤكدة من العملاء وكاش الشحن المستلم وأي إيرادات أخرى'
                    : 'Confirmed customer payments, settled COD, and confirmed other income'}
                </p>
              </div>
            )}

            {canProfit && (
              <div className="bg-white border border-neutral-200 rounded-xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-500">
                    {isAr ? 'صافي الربح' : 'Net Profit'}
                  </p>
                  <span className="text-[11px] font-bold tabular-nums text-neutral-600">
                    {summary.netMarginPct ?? 0}%
                  </span>
                </div>
                <p
                  className={`font-display text-2xl font-bold tabular-nums mt-1.5 ${
                    (summary.netProfit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {fmtMoney(summary.netProfit, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1.5">
                  {isAr
                    ? 'صافي المبيعات − تكلفة المنتجات المباعة − مصاريف النشاط'
                    : 'Net Sales − Product Costs − Business Expenses'}
                </p>
              </div>
            )}

            {canRevenue && canViewAllExpenses && (
              <div className="bg-[#111111] text-white rounded-xl p-5">
                <p className="text-xs font-semibold text-neutral-300">
                  {isAr ? 'الكاش المتاح فعلياً' : 'Available Cash'}
                </p>
                <p className="font-display text-2xl font-bold tabular-nums mt-1.5">
                  {fmtMoney(summary.availableCash ?? summary.expectedCashBalance, cur)}
                </p>
                <p className="text-[11px] text-neutral-400 mt-1.5">
                  {isAr
                    ? 'الأموال المحصلة − المدفوع فعلياً (لا يشمل الطلبات المعلقة)'
                    : 'Money Collected − Money Out Paid (excludes pending orders)'}
                </p>
              </div>
            )}
          </div>

          {/* Secondary 5 Essential Business Numbers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {(canRevenue || canCod) && (
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">
                  {isAr ? 'مدفوعات معلقة' : 'Pending Payments'}
                </p>
                <p className="font-display text-lg font-bold text-amber-700 tabular-nums mt-1">
                  {fmtMoney(
                    (canRevenue ? summary.pendingPaymentsTotal || 0 : 0) +
                      (canCod ? summary.pendingCodWithCouriers || 0 : 0) +
                      (canRevenue ? summary.otherIncomePendingTotal || 0 : 0),
                    cur
                  )}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  {isAr ? 'تحويلات بانتظار المراجعة أو كاش مع شركات الشحن' : 'Awaiting payment, review, or courier COD'}
                </p>
              </div>
            )}

            {canRevenue && (
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">
                  {isAr ? 'مبالغ مستحقة لم تُحصّل' : 'Outstanding Amounts'}
                </p>
                <p className="font-display text-lg font-bold text-[#111111] tabular-nums mt-1">
                  {fmtMoney(summary.outstandingBalance, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  {isAr ? 'إجمالي المبالغ التي لم تدخل خزينتك بعد' : 'Total amount still owed to your business'}
                </p>
              </div>
            )}

            {canProfit && (
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">
                  {isAr ? 'تكلفة المنتجات المباعة' : 'Cost of Products Sold'}
                </p>
                <p className="font-display text-lg font-bold text-[#111111] tabular-nums mt-1">
                  {fmtMoney(summary.totalCogs, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  {isAr ? 'تكلفة القطع المباعة فعلياً فقط' : 'Actual unit cost of sold items only'}
                </p>
              </div>
            )}

            {canViewAllExpenses && (
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">
                  {isAr ? 'إجمالي المصاريف' : 'Total Expenses'}
                </p>
                <p className="font-display text-lg font-bold text-rose-600 tabular-nums mt-1">
                  {fmtMoney(summary.totalExpenses, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                  {isAr
                    ? `مدفوع: ${fmtMoney(summary.paidExpensesTotal, cur)} • معلق: ${fmtMoney(summary.pendingExpensesTotal, cur)}`
                    : `Paid: ${fmtMoney(summary.paidExpensesTotal, cur)} • Pending: ${fmtMoney(summary.pendingExpensesTotal, cur)}`}
                </p>
              </div>
            )}

            {canRevenue && (
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">
                  {isAr ? 'المرتجعات المدفوعة' : 'Refunds'}
                </p>
                <p className="font-display text-lg font-bold text-rose-600 tabular-nums mt-1">
                  {fmtMoney(summary.totalRefunded, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  {isAr
                    ? `${summary.fullRefundedOrdersCount || 0} طلب مسترجع بالكامل`
                    : `${summary.fullRefundedOrdersCount || 0} fully refunded order(s)`}
                </p>
              </div>
            )}
          </div>

          {/* Clear Profit & Cash Flow Explanations Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {canProfit && canRevenue && (
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#111111]">
                    {isAr ? 'كيف يُحسب صافي الربح؟' : 'How Net Profit Is Calculated'}
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {isAr
                      ? 'الربح يُحسب من المبيعات الفعلية بعد خصم تكلفة المنتجات المباعة ومصاريف التشغيل.'
                      : 'Transparent breakdown from order sales to true net profit.'}
                  </p>
                </div>

                <div className="divide-y divide-neutral-100 text-xs tabular-nums">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-600">{isAr ? 'قيمة المنتجات + الشحن' : 'Order Subtotal + Shipping'}</span>
                    <span className="font-semibold text-[#111111]">
                      {fmtMoney((summary.grossMerchandiseValue || 0) + (summary.shippingRevenue || 0), cur)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-600">{isAr ? 'ناقص: الخصومات والكوبونات' : 'Less: Discounts & Coupons'}</span>
                    <span className="font-semibold text-rose-600">− {fmtMoney(summary.totalDiscounts, cur)}</span>
                  </div>
                  {(summary.partialRefundsExecuted || 0) > 0 && (
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-neutral-600">{isAr ? 'ناقص: المرتجعات الجزئية' : 'Less: Partial Refunds'}</span>
                      <span className="font-semibold text-rose-600">− {fmtMoney(summary.partialRefundsExecuted, cur)}</span>
                    </div>
                  )}
                  <div className="py-2.5 flex items-center justify-between bg-neutral-50/70 px-2 rounded">
                    <span className="font-bold text-[#111111]">{isAr ? '= صافي المبيعات' : '= Net Sales'}</span>
                    <span className="font-bold text-[#111111]">{fmtMoney(summary.grossSales, cur)}</span>
                  </div>
                  {(summary.otherIncomeConfirmedTotal || 0) > 0 && (
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-neutral-600">{isAr ? 'زائد: إيرادات نشاط أخرى مؤكدة' : 'Plus: Confirmed Other Income'}</span>
                      <span className="font-semibold text-emerald-700">+ {fmtMoney(summary.otherIncomeConfirmedTotal, cur)}</span>
                    </div>
                  )}
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-600">{isAr ? 'ناقص: تكلفة المنتجات المباعة' : 'Less: Cost of Products Sold'}</span>
                    <span className="font-semibold text-rose-600">− {fmtMoney(summary.totalCogs, cur)}</span>
                  </div>
                  {canViewAllExpenses && (
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-neutral-600">{isAr ? 'ناقص: مصاريف التشغيل' : 'Less: Business Expenses'}</span>
                      <span className="font-semibold text-rose-600">− {fmtMoney(summary.totalExpenses, cur)}</span>
                    </div>
                  )}
                  <div className="pt-3 flex items-center justify-between text-sm">
                    <span className="font-bold text-[#111111]">{isAr ? '= صافي الربح' : '= Net Profit'}</span>
                    <span className={`font-display font-bold ${(summary.netProfit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {fmtMoney(summary.netProfit, cur)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {canRevenue && canViewAllExpenses && (
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#111111]">
                    {isAr ? 'كيف يُحسب الكاش المتاح؟' : 'How Available Cash Is Calculated'}
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {isAr
                      ? 'الفرق الفعلي بين الأموال التي دخلت يدك والأموال التي دفعتها بالفعل.'
                      : 'Actual confirmed money received minus actual money paid out.'}
                  </p>
                </div>

                <div className="divide-y divide-neutral-100 text-xs tabular-nums">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-600">{isAr ? 'الأموال الواردة المؤكدة (طلبات + إيرادات أخرى)' : 'Total Money In (Confirmed)'}</span>
                    <span className="font-semibold text-emerald-700">+ {fmtMoney(summary.totalMoneyCollected ?? summary.cashInflows, cur)}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-600">{isAr ? 'ناقص: مصاريف مدفوعة فعلياً' : 'Less: Paid Business Expenses'}</span>
                    <span className="font-semibold text-rose-600">− {fmtMoney(summary.paidExpensesTotal, cur)}</span>
                  </div>
                  {(summary.paidInventoryPurchasesTotal || 0) > 0 && (
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-neutral-600">{isAr ? 'ناقص: مشتريات مخزون مدفوعة' : 'Less: Paid Inventory Purchases'}</span>
                      <span className="font-semibold text-rose-600">− {fmtMoney(summary.paidInventoryPurchasesTotal, cur)}</span>
                    </div>
                  )}
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-600">{isAr ? 'ناقص: مرتجعات مدفوعة للعملاء' : 'Less: Refunds Actually Paid'}</span>
                    <span className="font-semibold text-rose-600">− {fmtMoney(summary.totalRefunded, cur)}</span>
                  </div>
                  <div className="pt-3 flex items-center justify-between text-sm">
                    <span className="font-bold text-[#111111]">{isAr ? '= الكاش المتاح فعلياً' : '= Available Cash'}</span>
                    <span className="font-display font-bold text-[#111111]">
                      {fmtMoney(summary.availableCash ?? summary.expectedCashBalance, cur)}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-[11px] text-neutral-600">
                  {isAr
                    ? `ملاحظة: لديك ${fmtMoney(summary.totalPendingAll ?? summary.outstandingBalance, cur)} مبالغ معلقة لم تُحصّل بعد، ولا يتم إضافتها إلى الكاش المتاح إلا بعد تأكيد استلامها.`
                    : `Note: ${fmtMoney(summary.totalPendingAll ?? summary.outstandingBalance, cur)} in pending payments and unsettled COD is excluded from Available Cash until actually received.`}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Sales & Cash Movement Chart */}
          {canRevenue && (
            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#111111]">
                    {isAr ? 'المبيعات وحركة الأموال' : 'Sales & Cash Movement'}
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {isAr
                      ? 'مقارنة المبيعات بالأموال الواردة والصادرة حسب الفترة.'
                      : 'Compare sales against actual Money In and Money Out over time.'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="hidden md:flex items-center gap-3 text-[11px] font-semibold text-neutral-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#111111]" />
                      {isAr ? 'المبيعات' : 'Sales'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                      {isAr ? 'الوارد' : 'Money In'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                      {isAr ? 'الصادر' : 'Money Out'}
                    </span>
                  </div>

                  <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 bg-neutral-50">
                    {(['daily', 'weekly', 'monthly'] as ChartPeriod[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setChartPeriod(p);
                          setHoveredChartIdx(null);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          chartPeriod === p ? 'bg-white text-[#111111] shadow-xs' : 'text-neutral-500 hover:text-[#111111]'
                        }`}
                      >
                        {p === 'daily' ? (isAr ? 'يومي' : 'Daily') : p === 'weekly' ? (isAr ? 'أسبوعي' : 'Weekly') : isAr ? 'شهري' : 'Monthly'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {hoveredChartIdx !== null && chartRows[hoveredChartIdx] && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-neutral-50 border border-neutral-200 text-xs tabular-nums">
                  <span className="font-mono font-bold text-[#111111]">{chartRows[hoveredChartIdx].fullLabel}</span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      {isAr ? 'المبيعات:' : 'Sales:'}{' '}
                      <strong className="text-[#111111]">{fmtMoney(chartRows[hoveredChartIdx].sales, cur)}</strong>
                    </span>
                    <span>
                      {isAr ? 'الوارد:' : 'Money In:'}{' '}
                      <strong className="text-emerald-700">{fmtMoney(chartRows[hoveredChartIdx].moneyIn, cur)}</strong>
                    </span>
                    <span>
                      {isAr ? 'الصادر:' : 'Money Out:'}{' '}
                      <strong className="text-rose-600">{fmtMoney(chartRows[hoveredChartIdx].moneyOut, cur)}</strong>
                    </span>
                    <span className="text-neutral-500">
                      {chartRows[hoveredChartIdx].orders} {isAr ? 'طلب' : 'orders'}
                    </span>
                  </div>
                </div>
              )}

              {chartRows.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-lg">
                  {isAr ? 'لا توجد حركات مالية في الفترة المحددة.' : 'No financial activity in the selected period.'}
                </div>
              ) : (
                <div className="h-52 flex items-end gap-2 sm:gap-3 pt-4 overflow-x-auto">
                  {chartRows.map((row, idx) => {
                    const salesH = Math.max(4, Math.round((row.sales / chartMaxValue) * 100));
                    const inH = Math.max(4, Math.round((row.moneyIn / chartMaxValue) * 100));
                    const outH = Math.max(row.moneyOut > 0 ? 4 : 0, Math.round((row.moneyOut / chartMaxValue) * 100));
                    const isHovered = hoveredChartIdx === idx;
                    return (
                      <div
                        key={row.fullLabel}
                        onMouseEnter={() => setHoveredChartIdx(idx)}
                        onMouseLeave={() => setHoveredChartIdx(null)}
                        onClick={() => setHoveredChartIdx(idx)}
                        className={`flex-1 min-w-[44px] h-full flex flex-col items-center justify-end cursor-pointer rounded-lg px-1 transition-colors ${
                          isHovered ? 'bg-neutral-50' : ''
                        }`}
                      >
                        <div className="w-full flex-1 flex items-end justify-center gap-1 pb-2">
                          <div
                            className="w-2.5 sm:w-3 rounded-t-sm bg-[#111111] transition-all"
                            style={{ height: `${salesH}%` }}
                          />
                          <div
                            className="w-2.5 sm:w-3 rounded-t-sm bg-emerald-600 transition-all"
                            style={{ height: `${inH}%` }}
                          />
                          <div
                            className="w-2.5 sm:w-3 rounded-t-sm bg-rose-500 transition-all"
                            style={{ height: `${outH}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-neutral-500 truncate max-w-full">
                          {row.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: MONEY IN                                                   */}
      {/* ================================================================= */}
      {tab === 'money_in' && (
        <div className="space-y-6">
          {/* Money In KPI Strip */}
          {summary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {canRevenue && (
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-neutral-500">{isAr ? 'إجمالي الأموال الواردة' : 'Total Money Collected'}</p>
                  <p className="font-display text-xl font-bold text-emerald-700 tabular-nums mt-1">
                    {fmtMoney(summary.totalMoneyCollected ?? summary.cashInflows, cur)}
                  </p>
                </div>
              )}
              {canCod && (
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-neutral-500">{isAr ? 'كاش الشحن المستلم' : 'Courier COD Collected'}</p>
                  <p className="font-display text-xl font-bold text-[#111111] tabular-nums mt-1">
                    {fmtMoney(summary.settledCodTotal, cur)}
                  </p>
                </div>
              )}
              {canCod && (
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-neutral-500">{isAr ? 'كاش معلق مع شركات الشحن' : 'Pending Courier COD'}</p>
                  <p className="font-display text-xl font-bold text-amber-700 tabular-nums mt-1">
                    {fmtMoney(summary.pendingCodWithCouriers, cur)}
                  </p>
                </div>
              )}
              {canRevenue && (
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-neutral-500">{isAr ? 'إيرادات نشاط أخرى مؤكدة' : 'Other Business Income'}</p>
                  <p className="font-display text-xl font-bold text-[#111111] tabular-nums mt-1">
                    {fmtMoney(summary.otherIncomeConfirmedTotal, cur)}
                  </p>
                  {(summary.otherIncomePendingTotal || 0) > 0 && (
                    <p className="text-[11px] text-amber-700 mt-0.5 tabular-nums">
                      {isAr ? `معلق: ${fmtMoney(summary.otherIncomePendingTotal, cur)}` : `Pending: ${fmtMoney(summary.otherIncomePendingTotal, cur)}`}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Courier COD Cash Collection Section */}
          {canCod && canViewOrders && (
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-neutral-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-neutral-700" />
                  <div>
                    <h2 className="font-display text-sm font-bold text-[#111111]">
                      {isAr ? 'تحصيل كاش الدفع عند الاستلام (شركات الشحن)' : 'Cash on Delivery (COD) Collection'}
                    </h2>
                    <p className="text-xs text-neutral-500">
                      {isAr
                        ? 'اضغط على "تأكيد استلام الكاش" فقط بعد استلام المبلغ فعلياً من شركة الشحن.'
                        : 'Mark orders as cash received only after the courier has settled the cash with you.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canCodSettle && selectedCodIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          title: isAr ? 'تأكيد استلام الكاش الجماعي' : 'Confirm Bulk Cash Receipt',
                          message: isAr
                            ? `هل استلمت فعلياً الكاش من شركة الشحن لعدد ${selectedCodIds.length} طلب؟`
                            : `Have you actually received the courier cash for ${selectedCodIds.length} selected order(s)?`,
                          confirmLabel: isAr ? 'نعم، تم استلام الكاش' : 'Yes, Cash Received',
                          onConfirm: async () => {
                            await setCodSettlement(selectedCodIds, true);
                          },
                        })
                      }
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isAr ? `تأكيد استلام (${selectedCodIds.length})` : `Confirm Cash (${selectedCodIds.length})`}
                      </span>
                    </button>
                  )}

                  <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 bg-neutral-50 text-xs">
                    {([
                      ['pending', isAr ? `معلق (${pendingCodList.length})` : `Pending (${pendingCodList.length})`],
                      ['settled', isAr ? 'تم الاستلام' : 'Received'],
                      ['all', isAr ? 'الكل' : 'All'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setCodFilter(key);
                          setSelectedCodIds([]);
                        }}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                          codFilter === key ? 'bg-white text-[#111111] shadow-xs' : 'text-neutral-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={codSearch}
                      onChange={(e) => setCodSearch(e.target.value)}
                      placeholder={isAr ? 'بحث برقم الطلب أو العميل...' : 'Search order or customer...'}
                      className="h-8 ps-8 pe-3 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-[#111111] w-48 focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>
              </div>

              {filteredCodOrders.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  {codFilter === 'pending'
                    ? isAr
                      ? 'لا توجد مبالغ COD معلقة لدى شركات الشحن حالياً.'
                      : 'No pending courier COD amounts right now.'
                    : isAr
                    ? 'لا توجد طلبات مطابقة للبحث.'
                    : 'No matching COD orders found.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                      <tr>
                        {canCodSettle && codFilter !== 'settled' && (
                          <th className="p-3 w-10">
                            <input
                              type="checkbox"
                              aria-label="Select all"
                              checked={
                                filteredCodOrders.filter((x) => !x.fin.codSettled).length > 0 &&
                                filteredCodOrders
                                  .filter((x) => !x.fin.codSettled)
                                  .every((x) => selectedCodIds.includes(x.order.id))
                              }
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedCodIds(filteredCodOrders.filter((x) => !x.fin.codSettled).map((x) => x.order.id));
                                } else {
                                  setSelectedCodIds([]);
                                }
                              }}
                              className="rounded border-neutral-300 cursor-pointer"
                            />
                          </th>
                        )}
                        <th className="p-3 text-start font-semibold">{isAr ? 'الطلب' : 'Order'}</th>
                        <th className="p-3 text-start font-semibold">{isAr ? 'العميل' : 'Customer'}</th>
                        <th className="p-3 text-start font-semibold">{isAr ? 'شركة الشحن' : 'Courier'}</th>
                        <th className="p-3 text-end font-semibold">{isAr ? 'المبلغ المستحق عند الاستلام' : 'COD Amount'}</th>
                        <th className="p-3 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                        {canCodSettle && <th className="p-3 text-end font-semibold">{isAr ? 'الإجراء' : 'Action'}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 tabular-nums">
                      {filteredCodOrders.slice(0, 50).map(({ order, fin }) => {
                        const busy = settlingIds.includes(order.id);
                        return (
                          <tr key={order.id} className="hover:bg-neutral-50/70">
                            {canCodSettle && codFilter !== 'settled' && (
                              <td className="p-3">
                                {!fin.codSettled && (
                                  <input
                                    type="checkbox"
                                    checked={selectedCodIds.includes(order.id)}
                                    onChange={(e) => {
                                      setSelectedCodIds((prev) =>
                                        e.target.checked ? [...prev, order.id] : prev.filter((id) => id !== order.id)
                                      );
                                    }}
                                    className="rounded border-neutral-300 cursor-pointer"
                                  />
                                )}
                              </td>
                            )}
                            <td className="p-3">
                              <span className="font-mono font-bold text-[#111111] block">{order.order_number}</span>
                              <span className="text-[11px] text-neutral-400">{(order.created_at || '').slice(0, 10)}</span>
                            </td>
                            <td className="p-3 font-medium text-neutral-800">{order.customer_name}</td>
                            <td className="p-3 text-neutral-600">{order.shipping_carrier || '—'}</td>
                            <td className="p-3 text-end font-bold text-[#111111]">{fmtMoney(fin.remainingCod, cur)}</td>
                            <td className="p-3">
                              {fin.codSettled ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold text-[11px]">
                                  <Check className="w-3 h-3" />
                                  {isAr ? 'تم استلام الكاش' : 'Cash Received'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 font-semibold text-[11px]">
                                  {isAr ? 'معلق لدى الشحن' : 'With Courier'}
                                </span>
                              )}
                            </td>
                            {canCodSettle && (
                              <td className="p-3 text-end">
                                {fin.codSettled ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      setConfirmAction({
                                        title: isAr ? 'التراجع عن تأكيد استلام الكاش' : 'Undo Cash Receipt',
                                        message: isAr
                                          ? `هل تريد إعادة الطلب ${order.order_number} إلى حالة معلق لدى شركة الشحن؟`
                                          : `Move order ${order.order_number} back to pending courier COD?`,
                                        confirmLabel: isAr ? 'تراجع' : 'Revert to Pending',
                                        danger: true,
                                        onConfirm: async () => {
                                          await setCodSettlement([order.id], false);
                                        },
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>{isAr ? 'تراجع' : 'Undo'}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      setConfirmAction({
                                        title: isAr ? 'تأكيد استلام الكاش' : 'Confirm Cash Received',
                                        message: isAr
                                          ? `تأكيد استلام مبلغ ${fmtMoney(fin.remainingCod, cur)} للطلب ${order.order_number} وإضافته إلى الكاش المتاح؟`
                                          : `Confirm receiving ${fmtMoney(fin.remainingCod, cur)} for order ${order.order_number} and add it to Available Cash?`,
                                        confirmLabel: isAr ? 'تأكيد الاستلام' : 'Confirm Received',
                                        onConfirm: async () => {
                                          await setCodSettlement([order.id], true);
                                        },
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] text-white text-[11px] font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                                  >
                                    {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                                    <span>{isAr ? 'تأكيد استلام الكاش' : 'Confirm Cash Received'}</span>
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Other Business Income Section */}
          {canRevenue && (
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#111111]">
                    {isAr ? 'إيرادات أخرى للنشاط' : 'Other Business Income'}
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {isAr
                      ? 'طلبات الشركات، مبيعات المعارض، أو أي أموال واردة خارج طلبات المتجر.'
                      : 'Custom studio orders, wholesale batches, event sales, or other non-storefront income.'}
                  </p>
                </div>
                {canManageIncome && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingIncome(null);
                      setIncomeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تسجيل إيراد جديد' : 'Add Other Income'}</span>
                  </button>
                )}
              </div>

              {rangedIncomes.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  {isAr ? 'لا توجد إيرادات إضافية مسجلة في هذه الفترة.' : 'No other business income recorded in this period.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                      <tr>
                        <th className="p-3 text-start font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                        <th className="p-3 text-start font-semibold">{isAr ? 'الوصف' : 'Description'}</th>
                        <th className="p-3 text-start font-semibold">{isAr ? 'النوع' : 'Category'}</th>
                        <th className="p-3 text-start font-semibold">{isAr ? 'الطريقة' : 'Method'}</th>
                        <th className="p-3 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                        <th className="p-3 text-end font-semibold">{isAr ? 'المبلغ' : 'Amount'}</th>
                        <th className="p-3 text-end font-semibold">{isAr ? 'إجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 tabular-nums">
                      {rangedIncomes.map((inc) => (
                        <tr key={inc.id} className="hover:bg-neutral-50/70">
                          <td className="p-3 font-mono text-neutral-600">{inc.income_date}</td>
                          <td className="p-3">
                            <span className="font-semibold text-[#111111] block">{inc.title}</span>
                            {inc.notes && <span className="text-[11px] text-neutral-500">{inc.notes}</span>}
                          </td>
                          <td className="p-3 text-neutral-700">{getIncomeCategoryLabel(inc.category, isAr)}</td>
                          <td className="p-3 text-neutral-600">{getPaymentMethodShortLabel(inc.payment_method, isAr)}</td>
                          <td className="p-3">
                            <button
                              type="button"
                              disabled={!canEditIncome}
                              onClick={() => void markIncomeConfirmed(inc)}
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                inc.status === 'confirmed'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              } ${canEditIncome ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                            >
                              {inc.status === 'confirmed' ? (isAr ? 'تم التحصيل' : 'Confirmed') : isAr ? 'معلق' : 'Pending'}
                            </button>
                          </td>
                          <td className="p-3 text-end font-bold text-emerald-700">+{fmtMoney(inc.amount, cur)}</td>
                          <td className="p-3 text-end">
                            <div className="inline-flex items-center gap-1">
                              {inc.receipt_url && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewReceipt({ url: inc.receipt_url!, title: inc.title })}
                                  aria-label="View receipt"
                                  className="p-1.5 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-[#111111] cursor-pointer"
                                >
                                  <Receipt className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canEditIncome && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingIncome(inc);
                                    setIncomeModalOpen(true);
                                  }}
                                  aria-label="Edit"
                                  className="p-1.5 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-[#111111] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDeleteIncome && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmAction({
                                      title: isAr ? 'حذف الإيراد' : 'Delete Income Record',
                                      message: isAr ? `هل تريد حذف "${inc.title}" نهائياً؟` : `Delete "${inc.title}" permanently?`,
                                      confirmLabel: isAr ? 'حذف' : 'Delete',
                                      danger: true,
                                      onConfirm: async () => {
                                        await deleteIncome(inc.id);
                                      },
                                    })
                                  }
                                  aria-label="Delete"
                                  className="p-1.5 rounded-md text-neutral-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Confirmed Customer Payments From Orders */}
          {canRevenue && canViewOrders && (
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#111111]">
                    {isAr ? 'مدفوعات العملاء المؤكدة (مرتبطة بالطلبات)' : 'Confirmed Customer Payments (Auto-Linked from Orders)'}
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {isAr
                      ? 'تُحدَّث تلقائياً فور تأكيد الدفع أو استلام كاش الشحن — لا حاجة للإدخال المكرر.'
                      : 'Updated automatically when customer payments or COD settlements are confirmed.'}
                  </p>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={moneyInSearch}
                    onChange={(e) => setMoneyInSearch(e.target.value)}
                    placeholder={isAr ? 'بحث في المدفوعات...' : 'Search payments...'}
                    className="h-8 ps-8 pe-3 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-[#111111] w-52 focus:outline-none focus:border-[#111111]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                    <tr>
                      <th className="p-3 text-start font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'رقم الطلب' : 'Order #'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'العميل' : 'Customer'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'طريقة الدفع' : 'Method'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'المبلغ المحصل' : 'Collected'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 tabular-nums">
                    {recentOrderMoneyIn.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-neutral-500">
                          {isAr ? 'لا توجد مدفوعات مؤكدة مطابقة.' : 'No confirmed customer payments found.'}
                        </td>
                      </tr>
                    ) : (
                      recentOrderMoneyIn.map(({ order, fin }) => (
                        <tr key={order.id} className="hover:bg-neutral-50/70">
                          <td className="p-3 font-mono text-neutral-600">{(order.created_at || '').slice(0, 10)}</td>
                          <td className="p-3 font-mono font-bold text-[#111111]">{order.order_number}</td>
                          <td className="p-3 text-neutral-800">{order.customer_name}</td>
                          <td className="p-3 text-neutral-600">
                            {formatOrderPaymentMethod(order.payment_method, order.payment_method_label, lang)}
                          </td>
                          <td className="p-3 text-end font-bold text-emerald-700">+{fmtMoney(fin.collectedCash, cur)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: MONEY OUT & EXPENSES                                       */}
      {/* ================================================================= */}
      {tab === 'money_out' && (
        <div className="space-y-6">
          {/* Summary Strip */}
          {summary && canViewAllExpenses && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">{isAr ? 'مصاريف التشغيل' : 'Business Expenses'}</p>
                <p className="font-display text-xl font-bold text-rose-600 tabular-nums mt-1">
                  {fmtMoney(summary.totalExpenses, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
                  {isAr ? `مدفوع: ${fmtMoney(summary.paidExpensesTotal, cur)}` : `Paid: ${fmtMoney(summary.paidExpensesTotal, cur)}`}
                </p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">{isAr ? 'مصاريف معلقة' : 'Pending Expenses'}</p>
                <p className="font-display text-xl font-bold text-amber-700 tabular-nums mt-1">
                  {fmtMoney((summary.pendingExpensesTotal || 0) + (summary.pendingInventoryPurchasesTotal || 0), cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {isAr ? 'لم تُخصم من الكاش المتاح بعد' : 'Not deducted from Available Cash yet'}
                </p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">{isAr ? 'مشتريات مخزون وبضاعة' : 'Inventory Purchases'}</p>
                <p className="font-display text-xl font-bold text-violet-700 tabular-nums mt-1">
                  {fmtMoney(summary.inventoryPurchasesTotal, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {isAr ? 'تُحسب كتكلفة منتج عند البيع لمنع التكرار' : 'Tracked separately from COGS until sold'}
                </p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-neutral-500">{isAr ? 'مرتجعات مدفوعة للعملاء' : 'Refunds Actually Paid'}</p>
                <p className="font-display text-xl font-bold text-[#111111] tabular-nums mt-1">
                  {fmtMoney(summary.totalRefunded, cur)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {isAr ? `${refundedOrders.length} عملية استرداد` : `${refundedOrders.length} refunded order(s)`}
                </p>
              </div>
            </div>
          )}

          {/* Monthly Expense Summary & Category Breakdown */}
          {summary && canViewAllExpenses && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-7 bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <h2 className="font-display text-sm font-bold text-[#111111]">
                  {isAr ? 'توزيع المصاريف حسب الفئة' : 'Expenses by Category'}
                </h2>
                {Object.keys(summary.expensesByCategory || {}).length === 0 ? (
                  <p className="text-xs text-neutral-500 py-4">{isAr ? 'لا توجد مصاريف في الفترة المحددة.' : 'No expenses recorded in this period.'}</p>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(summary.expensesByCategory)
                      .sort((a, b) => b[1] - a[1])
                      .map(([cat, amt]) => {
                        const totalAll = Math.max(1, (summary.totalExpenses || 0) + (summary.inventoryPurchasesTotal || 0));
                        const pct = Math.round((amt / totalAll) * 100);
                        const meta = EXPENSE_CATEGORY_META.find((c) => c.value === cat);
                        return (
                          <div key={cat} className="space-y-1">
                            <div className="flex items-center justify-between text-xs tabular-nums">
                              <span className="font-semibold text-neutral-800">
                                {getExpenseCategoryLabel(cat, isAr)}
                                {cat === 'inventory_purchase' && (
                                  <span className="ms-1.5 text-[10px] font-medium text-violet-700">
                                    ({isAr ? 'خارج تكلفة المبيعات' : 'Separate from COGS'})
                                  </span>
                                )}
                              </span>
                              <span className="font-bold text-[#111111]">
                                {fmtMoney(amt, cur)} <span className="text-neutral-400 font-normal">({pct}%)</span>
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${Math.max(2, pct)}%`, backgroundColor: meta?.barColor || '#111111' }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              <div className="xl:col-span-5 bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <h2 className="font-display text-sm font-bold text-[#111111]">
                  {isAr ? 'ملخص المصاريف الشهري' : 'Monthly Expense Summary'}
                </h2>
                {(summary.expensesByMonth || []).length === 0 ? (
                  <p className="text-xs text-neutral-500 py-4">{isAr ? 'لا توجد بيانات شهرية.' : 'No monthly expense data.'}</p>
                ) : (
                  <div className="divide-y divide-neutral-100 text-xs tabular-nums max-h-64 overflow-y-auto">
                    {(summary.expensesByMonth || []).map((m) => (
                      <div key={m.month} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-[#111111] block">{m.month}</span>
                          {m.inventoryPurchases > 0 && (
                            <span className="text-[11px] text-violet-700">
                              {isAr ? `مخزون: ${fmtMoney(m.inventoryPurchases, cur)}` : `Inventory: ${fmtMoney(m.inventoryPurchases, cur)}`}
                            </span>
                          )}
                        </div>
                        <div className="text-end">
                          <span className="font-bold text-[#111111] block">{fmtMoney(m.total, cur)}</span>
                          {m.pending > 0 && (
                            <span className="text-[11px] text-amber-700">
                              {isAr ? `معلق: ${fmtMoney(m.pending, cur)}` : `Pending: ${fmtMoney(m.pending, cur)}`}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Expenses & Refunds Table */}
          <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-neutral-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ['all', isAr ? 'كل المصاريف' : 'All Expenses'],
                  ['operating', isAr ? 'مصاريف تشغيلية' : 'Operating'],
                  ['inventory', isAr ? 'شراء مخزون' : 'Inventory Purchases'],
                  ...(canRevenue && canViewOrders ? ([['refunds', isAr ? `المرتجعات (${refundedOrders.length})` : `Refunds Paid (${refundedOrders.length})`]] as const) : []),
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOutView(key)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                      outView === key ? 'bg-[#111111] text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {outView !== 'refunds' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={expSearch}
                      onChange={(e) => setExpSearch(e.target.value)}
                      placeholder={isAr ? 'بحث في المصاريف...' : 'Search expenses...'}
                      className="h-8 ps-8 pe-3 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-[#111111] w-44 focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <select
                    value={expCatFilter}
                    onChange={(e) => setExpCatFilter(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-neutral-700"
                  >
                    <option value="all">{isAr ? 'كل الفئات' : 'All Categories'}</option>
                    {EXPENSE_CATEGORY_META.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isAr ? c.ar : c.en}
                      </option>
                    ))}
                  </select>
                  <select
                    value={expStatusFilter}
                    onChange={(e) => setExpStatusFilter(e.target.value as 'all' | 'paid' | 'pending')}
                    className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-neutral-700"
                  >
                    <option value="all">{isAr ? 'الكل (مدفوع/معلق)' : 'All Statuses'}</option>
                    <option value="paid">{isAr ? 'مدفوع' : 'Paid'}</option>
                    <option value="pending">{isAr ? 'معلق' : 'Pending'}</option>
                  </select>
                </div>
              )}
            </div>

            {outView === 'refunds' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                    <tr>
                      <th className="p-3 text-start font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'رقم الطلب' : 'Order #'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'العميل' : 'Customer'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'النوع / السبب' : 'Type / Reason'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'المبلغ المسترد' : 'Refund Paid'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 tabular-nums">
                    {refundedOrders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-neutral-500">
                          {isAr ? 'لا توجد مرتجعات مدفوعة في هذه الفترة.' : 'No refunds paid in this period.'}
                        </td>
                      </tr>
                    ) : (
                      refundedOrders.map(({ order, fin }) => (
                        <tr key={order.id} className="hover:bg-neutral-50/70">
                          <td className="p-3 font-mono text-neutral-600">{(order.refunded_at || order.updated_at || '').slice(0, 10)}</td>
                          <td className="p-3 font-mono font-bold text-[#111111]">{order.order_number}</td>
                          <td className="p-3 text-neutral-800">{order.customer_name}</td>
                          <td className="p-3 text-neutral-600">
                            {fin.isFullRefunded ? (isAr ? 'استرداد كامل' : 'Full Refund') : isAr ? 'استرداد جزئي' : 'Partial Refund'}
                            {order.refund_reason ? ` — ${order.refund_reason}` : ''}
                          </td>
                          <td className="p-3 text-end font-bold text-rose-600">−{fmtMoney(fin.executedRefund, cur)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                    <tr>
                      <th className="p-3 text-start font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'الوصف' : 'Description'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'الفئة' : 'Category'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'الدفع' : 'Method'}</th>
                      <th className="p-3 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'المبلغ' : 'Amount'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'إجراءات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 tabular-nums">
                    {filteredExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-neutral-500">
                          {isAr ? 'لا توجد مصاريف مطابقة للبحث.' : 'No matching expenses found.'}
                        </td>
                      </tr>
                    ) : (
                      filteredExpenses.map((exp) => {
                        const isPending = exp.payment_status === 'pending';
                        return (
                          <tr key={exp.id} className="hover:bg-neutral-50/70">
                            <td className="p-3 font-mono text-neutral-600 whitespace-nowrap">{exp.expense_date}</td>
                            <td className="p-3">
                              <span className="font-semibold text-[#111111] block">{exp.title}</span>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
                                {exp.related_order_id && <span className="font-mono">{exp.related_order_id}</span>}
                                {exp.notes && <span className="truncate max-w-[260px]">{exp.notes}</span>}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <span
                                className={`text-xs font-medium ${
                                  exp.category === 'inventory_purchase' ? 'text-violet-700 font-semibold' : 'text-neutral-700'
                                }`}
                              >
                                {getExpenseCategoryLabel(exp.category, isAr)}
                              </span>
                            </td>
                            <td className="p-3 text-neutral-600 whitespace-nowrap">
                              {getPaymentMethodShortLabel(exp.payment_method, isAr)}
                            </td>
                            <td className="p-3">
                              <button
                                type="button"
                                disabled={!canEditExpense}
                                onClick={() => void toggleExpensePaid(exp)}
                                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                  isPending
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                } ${canEditExpense ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                              >
                                {isPending ? (isAr ? 'معلق' : 'Pending') : isAr ? 'مدفوع' : 'Paid'}
                              </button>
                            </td>
                            <td className="p-3 text-end font-bold text-rose-600 whitespace-nowrap">
                              −{fmtMoney(exp.amount, cur)}
                            </td>
                            <td className="p-3 text-end whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {exp.receipt_url && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewReceipt({ url: exp.receipt_url!, title: exp.title })}
                                    aria-label="View receipt"
                                    className="p-1.5 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-[#111111] cursor-pointer"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canEditExpense && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingExpense(exp);
                                      setExpenseModalOpen(true);
                                    }}
                                    aria-label="Edit"
                                    className="p-1.5 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-[#111111] cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canDeleteExpense && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmAction({
                                        title: isAr ? 'حذف المصروف' : 'Delete Expense',
                                        message: isAr ? `هل تريد حذف مصروف "${exp.title}"؟` : `Delete expense "${exp.title}"?`,
                                        confirmLabel: isAr ? 'حذف' : 'Delete',
                                        danger: true,
                                        onConfirm: async () => {
                                          await deleteExpense(exp.id);
                                        },
                                      })
                                    }
                                    aria-label="Delete"
                                    className="p-1.5 rounded-md text-neutral-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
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
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: SIMPLE PAYMENT TRACKING                                    */}
      {/* ================================================================= */}
      {tab === 'payments' && canViewOrders && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-600 flex items-center gap-2.5">
            <Filter className="w-4 h-4 text-neutral-500 shrink-0" />
            <span>
              {isAr
                ? 'رفع صورة الإيصال ينقل الطلب إلى "تم رفع الإيصال / قيد المراجعة" ولا يُحتسب كأموال محصلة إلا بعد التأكيد اليدوي من مسؤول مخوّل.'
                : 'Uploading a payment receipt moves an order to Receipt Uploaded / Under Review — money is only counted as collected after authorized confirmation.'}
            </span>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ['all', isAr ? 'الكل' : 'All'],
                  ['receipt_uploaded', isAr ? 'تم رفع الإيصال' : 'Receipt Uploaded'],
                  ['under_review', isAr ? 'قيد المراجعة' : 'Under Review'],
                  ['awaiting_payment', isAr ? 'بانتظار الدفع' : 'Awaiting Payment'],
                  ['unpaid', isAr ? 'غير مدفوع' : 'Unpaid'],
                  ['partially_paid', isAr ? 'مدفوع جزئياً' : 'Partially Paid'],
                  ['payment_confirmed', isAr ? 'تم تأكيد الدفع' : 'Payment Confirmed'],
                  ['payment_rejected', isAr ? 'مرفوض' : 'Payment Rejected'],
                  ['refunded', isAr ? 'مسترجع' : 'Refunded'],
                ] as Array<['all' | SimplePaymentStage, string]>).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPaymentStageFilter(key)}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                      paymentStageFilter === key
                        ? 'bg-[#111111] text-white'
                        : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    }`}
                  >
                    {label} ({paymentStageCounts[key] || 0})
                  </button>
                ))}
              </div>

              <div className="relative shrink-0">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  placeholder={isAr ? 'رقم الطلب أو اسم العميل...' : 'Order # or customer...'}
                  className="h-8 ps-8 pe-3 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-[#111111] w-full md:w-52 focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                  <tr>
                    <th className="p-3 text-start font-semibold">{isAr ? 'الطلب' : 'Order'}</th>
                    <th className="p-3 text-start font-semibold">{isAr ? 'العميل' : 'Customer'}</th>
                    <th className="p-3 text-start font-semibold">{isAr ? 'الطريقة' : 'Method'}</th>
                    <th className="p-3 text-end font-semibold">{isAr ? 'الإجمالي' : 'Total'}</th>
                    <th className="p-3 text-end font-semibold">{isAr ? 'المحصل' : 'Collected'}</th>
                    <th className="p-3 text-start font-semibold">{isAr ? 'حالة الدفع' : 'Payment Status'}</th>
                    <th className="p-3 text-end font-semibold">{isAr ? 'الإجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 tabular-nums">
                  {filteredPaymentOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-neutral-500">
                        {isAr ? 'لا توجد مدفوعات مطابقة للتصفية الحالية.' : 'No payments match the current filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredPaymentOrders.slice(0, 80).map(({ order, stage, fin }) => {
                      const meta = PAYMENT_STAGE_META[stage];
                      const busy = updatingOrderId === order.id || settlingIds.includes(order.id);
                      const needsPrepayAction =
                        stage === 'receipt_uploaded' ||
                        stage === 'under_review' ||
                        stage === 'awaiting_payment' ||
                        stage === 'unpaid';
                      return (
                        <tr key={order.id} className="hover:bg-neutral-50/70">
                          <td className="p-3">
                            <span className="font-mono font-bold text-[#111111] block">{order.order_number}</span>
                            <span className="text-[11px] text-neutral-400">{(order.created_at || '').slice(0, 10)}</span>
                          </td>
                          <td className="p-3">
                            <span className="font-medium text-neutral-800 block">{order.customer_name}</span>
                            {canViewPaymentDetails && order.transaction_ref && (
                              <span className="text-[11px] font-mono text-neutral-400">Ref: {order.transaction_ref}</span>
                            )}
                          </td>
                          <td className="p-3 text-neutral-600">
                            {formatOrderPaymentMethod(order.payment_method, order.payment_method_label, lang)}
                          </td>
                          <td className="p-3 text-end font-semibold text-[#111111]">{fmtMoney(fin.total, cur)}</td>
                          <td className="p-3 text-end font-bold text-emerald-700">{fmtMoney(fin.collectedCash, cur)}</td>
                          <td className="p-3">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.cls}`}>
                              {isAr ? meta.ar : meta.en}
                            </span>
                          </td>
                          <td className="p-3 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canViewPaymentDetails && order.payment_proof_url && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewReceipt({
                                      url: order.payment_proof_url!,
                                      title: `${order.order_number} — ${order.customer_name}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{isAr ? 'الإيصال' : 'Receipt'}</span>
                                </button>
                              )}

                              {needsPrepayAction && canApprovePayment && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      setConfirmAction({
                                        title: isAr ? 'تأكيد استلام الدفع' : 'Confirm Customer Payment',
                                        message: isAr
                                          ? `تأكيد استلام مبلغ ${fmtMoney(fin.dueNow, cur)} للطلب ${order.order_number}؟`
                                          : `Confirm receiving ${fmtMoney(fin.dueNow, cur)} for order ${order.order_number}?`,
                                        confirmLabel: isAr ? 'تأكيد الدفع' : 'Confirm Payment',
                                        onConfirm: async () => {
                                          await handlePaymentDecision(order, 'paid');
                                        },
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>{isAr ? 'تأكيد' : 'Confirm'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      setConfirmAction({
                                        title: isAr ? 'رفض الدفع' : 'Reject Payment',
                                        message: isAr
                                          ? `رفض إثبات الدفع للطلب ${order.order_number}؟`
                                          : `Reject payment proof for order ${order.order_number}?`,
                                        confirmLabel: isAr ? 'رفض الدفع' : 'Reject',
                                        danger: true,
                                        onConfirm: async () => {
                                          await handlePaymentDecision(order, 'rejected');
                                        },
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                                  >
                                    <XCircle className="w-3 h-3" />
                                    <span>{isAr ? 'رفض' : 'Reject'}</span>
                                  </button>
                                </>
                              )}

                              {stage === 'partially_paid' && canCodSettle && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      title: isAr ? 'تأكيد استلام باقي المبلغ (COD)' : 'Confirm Remaining COD',
                                      message: isAr
                                        ? `تأكيد استلام المتبقي ${fmtMoney(fin.remainingCod, cur)} للطلب ${order.order_number}؟`
                                        : `Confirm remaining ${fmtMoney(fin.remainingCod, cur)} COD for ${order.order_number}?`,
                                      confirmLabel: isAr ? 'تأكيد الاستلام' : 'Confirm COD',
                                      onConfirm: async () => {
                                        await setCodSettlement([order.id], true);
                                      },
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#111111] text-white text-[11px] font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{isAr ? 'تحصيل COD' : 'Settle COD'}</span>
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
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: SIMPLE FINANCIAL REPORTS                                   */}
      {/* ================================================================= */}
      {tab === 'reports' && summary && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-neutral-200 rounded-xl p-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#111111]">
                {isAr ? 'التقارير المالية السريعة' : 'Simple Financial Reports'}
              </h2>
              <p className="text-xs text-neutral-500">
                {isAr
                  ? 'ملخص المبيعات والأرباح والمنتجات الأكثر مبيعاً وطرق الدفع وحركة الكاش.'
                  : 'Sales trends, profit overview, best-selling products, payment methods, pending amounts, and cash movement.'}
              </p>
            </div>
            {canExport && (
              <button
                type="button"
                onClick={exportFinanceCsv}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:opacity-90 cursor-pointer self-start sm:self-auto"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تصدير ملخص CSV' : 'Export Summary CSV'}</span>
              </button>
            )}
          </div>

          {/* Sales Trend Table (Daily / Weekly / Monthly) */}
          {canRevenue && (
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-neutral-200 flex items-center justify-between gap-3">
                <h3 className="font-display text-sm font-bold text-[#111111]">
                  {isAr ? 'تقرير المبيعات وحركة الكاش' : 'Sales & Cash Movement Report'}
                </h3>
                <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 bg-neutral-50 text-xs">
                  {(['daily', 'weekly', 'monthly'] as ChartPeriod[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setChartPeriod(p)}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        chartPeriod === p ? 'bg-white text-[#111111] shadow-xs' : 'text-neutral-500'
                      }`}
                    >
                      {p === 'daily' ? (isAr ? 'يومي' : 'Daily') : p === 'weekly' ? (isAr ? 'أسبوعي' : 'Weekly') : isAr ? 'شهري' : 'Monthly'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                    <tr>
                      <th className="p-3 text-start font-semibold">{isAr ? 'الفترة' : 'Period'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'الطلبات' : 'Orders'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'المبيعات' : 'Sales'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'الأموال الواردة' : 'Money In'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'الأموال الصادرة' : 'Money Out'}</th>
                      {chartPeriod === 'monthly' && canProfit && (
                        <th className="p-3 text-end font-semibold">{isAr ? 'صافي الربح' : 'Net Profit'}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 tabular-nums">
                    {(chartPeriod === 'monthly'
                      ? [...(summary.monthlySales || [])].reverse()
                      : [...chartRows].reverse()
                    ).map((row) => {
                      const label = 'month' in row ? row.month : row.fullLabel;
                      const netP = 'netProfit' in row ? row.netProfit : undefined;
                      return (
                        <tr key={label} className="hover:bg-neutral-50/70">
                          <td className="p-3 font-mono font-bold text-[#111111]">{label}</td>
                          <td className="p-3 text-end">{row.orders}</td>
                          <td className="p-3 text-end font-semibold">{fmtMoney(row.sales, cur)}</td>
                          <td className="p-3 text-end text-emerald-700 font-semibold">{fmtMoney(row.moneyIn, cur)}</td>
                          <td className="p-3 text-end text-rose-600">{fmtMoney(row.moneyOut, cur)}</td>
                          {chartPeriod === 'monthly' && canProfit && (
                            <td className={`p-3 text-end font-bold ${(netP || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {fmtMoney(netP, cur)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Payment Methods Breakdown + Pending & Refund Summary */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {canRevenue && (
              <div className="xl:col-span-7 bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-neutral-200">
                  <h3 className="font-display text-sm font-bold text-[#111111]">
                    {isAr ? 'توزيع طرق الدفع' : 'Payment Methods Breakdown'}
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                      <tr>
                        <th className="p-3 text-start font-semibold">{isAr ? 'الطريقة' : 'Method'}</th>
                        <th className="p-3 text-end font-semibold">{isAr ? 'الطلبات' : 'Orders'}</th>
                        <th className="p-3 text-end font-semibold">{isAr ? 'المبيعات' : 'Sales'}</th>
                        <th className="p-3 text-end font-semibold">{isAr ? 'محصل' : 'Collected'}</th>
                        <th className="p-3 text-end font-semibold">{isAr ? 'معلق' : 'Pending'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 tabular-nums">
                      {(summary.paymentMethodsBreakdown || []).map((pm) => (
                        <tr key={pm.method} className="hover:bg-neutral-50/70">
                          <td className="p-3 font-semibold text-[#111111]">{getPaymentMethodShortLabel(pm.method, isAr)}</td>
                          <td className="p-3 text-end">{pm.ordersCount}</td>
                          <td className="p-3 text-end font-semibold">{fmtMoney(pm.totalSales, cur)}</td>
                          <td className="p-3 text-end text-emerald-700 font-semibold">{fmtMoney(pm.collected, cur)}</td>
                          <td className="p-3 text-end text-amber-700">{fmtMoney(pm.pending, cur)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {canRevenue && (
              <div className="xl:col-span-5 bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#111111]">
                  {isAr ? 'ملخص المعلقات والمرتجعات' : 'Pending Payments & Refunds Summary'}
                </h3>
                <div className="divide-y divide-neutral-100 text-xs tabular-nums">
                  <div className="py-2 flex justify-between">
                    <span className="text-neutral-600">{isAr ? 'بانتظار الدفع من العميل' : 'Awaiting Customer Payment'}</span>
                    <span className="font-semibold text-amber-700">{fmtMoney(summary.awaitingPaymentTotal, cur)}</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-neutral-600">{isAr ? 'إيصالات قيد المراجعة' : 'Receipts Under Review'}</span>
                    <span className="font-semibold text-indigo-700">{fmtMoney(summary.awaitingVerificationTotal, cur)}</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-neutral-600">{isAr ? 'مدفوعات مرفوضة' : 'Rejected Payments'}</span>
                    <span className="font-semibold text-rose-600">{fmtMoney(summary.rejectedPaymentsTotal, cur)}</span>
                  </div>
                  {canCod && (
                    <div className="py-2 flex justify-between">
                      <span className="text-neutral-600">{isAr ? 'معلق لدى شركات الشحن (COD)' : 'Pending Courier COD'}</span>
                      <span className="font-semibold text-amber-700">{fmtMoney(summary.pendingCodWithCouriers, cur)}</span>
                    </div>
                  )}
                  <div className="py-2 flex justify-between">
                    <span className="text-neutral-600">{isAr ? 'مرتجعات كاملة مدفوعة' : 'Full Refunds Paid'}</span>
                    <span className="font-semibold text-rose-600">{fmtMoney(summary.fullRefundsExecuted, cur)}</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-neutral-600">{isAr ? 'مرتجعات جزئية مدفوعة' : 'Partial Refunds Paid'}</span>
                    <span className="font-semibold text-rose-600">{fmtMoney(summary.partialRefundsExecuted, cur)}</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-neutral-600">{isAr ? 'طلبات ملغاة (مستبعدة من المبيعات)' : 'Cancelled Orders (Excluded)'}</span>
                    <span className="font-semibold text-neutral-700">{summary.cancelledOrdersCount || 0}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Best-Selling Products */}
          {canRevenue && (summary.bestSellingProducts || []).length > 0 && (
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-neutral-200">
                <h3 className="font-display text-sm font-bold text-[#111111]">
                  {isAr ? 'المنتجات الأكثر مبيعاً' : 'Best-Selling Products'}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                    <tr>
                      <th className="p-3 text-start font-semibold">{isAr ? 'المنتج' : 'Product'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'القطع المباعة' : 'Units Sold'}</th>
                      <th className="p-3 text-end font-semibold">{isAr ? 'المبيعات' : 'Sales'}</th>
                      {canViewProductCosts && (
                        <>
                          <th className="p-3 text-end font-semibold">{isAr ? 'تكلفة البضاعة' : 'Product Cost'}</th>
                          <th className="p-3 text-end font-semibold">{isAr ? 'الربح' : 'Profit'}</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 tabular-nums">
                    {(summary.bestSellingProducts || []).map((p) => (
                      <tr key={p.productId} className="hover:bg-neutral-50/70">
                        <td className="p-3">
                          <span className="font-semibold text-[#111111] block">{p.name}</span>
                          <span className="text-[11px] font-mono text-neutral-400">{p.sku}</span>
                        </td>
                        <td className="p-3 text-end font-bold">{p.unitsSold}</td>
                        <td className="p-3 text-end font-semibold">{fmtMoney(p.sales, cur)}</td>
                        {canViewProductCosts && (
                          <>
                            <td className="p-3 text-end text-neutral-600">
                              {p.missingCost ? (
                                <span className="text-amber-700 font-semibold">{isAr ? 'التكلفة غير محددة' : 'Missing cost'}</span>
                              ) : (
                                fmtMoney(p.cost, cur)
                              )}
                            </td>
                            <td className="p-3 text-end font-bold text-emerald-700">
                              {p.missingCost ? '—' : fmtMoney(p.profit, cur)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {expenseModalOpen && (
        <ExpenseModal
          isAr={isAr}
          initial={editingExpense}
          onClose={() => {
            setExpenseModalOpen(false);
            setEditingExpense(null);
          }}
          onSaved={() => void loadAll(true)}
          showToast={showToast}
        />
      )}

      {incomeModalOpen && (
        <IncomeModal
          isAr={isAr}
          initial={editingIncome}
          onClose={() => {
            setIncomeModalOpen(false);
            setEditingIncome(null);
          }}
          onSaved={() => void loadAll(true)}
          showToast={showToast}
        />
      )}

      {previewReceipt && (
        <ReceiptPreviewModal
          url={previewReceipt.url}
          title={previewReceipt.title}
          onClose={() => setPreviewReceipt(null)}
        />
      )}

      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[1px]"
          onClick={() => !confirmBusy && setConfirmAction(null)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl border border-neutral-200 max-w-md w-full p-5 pb-safe-lg sm:pb-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-[#111111]">{confirmAction.title}</h3>
              <p className="text-xs text-neutral-600 leading-relaxed">{confirmAction.message}</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmAction(null)}
                className="flex-1 sm:flex-none min-h-[44px] sm:h-9 px-4 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmAction.onConfirm();
                    setConfirmAction(null);
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : isAr ? 'تعذر تنفيذ العملية.' : 'Action failed.', 'error');
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`flex-1 sm:flex-none min-h-[44px] sm:h-9 px-4 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5 ${
                  confirmAction.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#111111] hover:opacity-90'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmAction.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
