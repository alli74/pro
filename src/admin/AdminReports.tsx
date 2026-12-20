import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { getOrderStatusLabel, getPaymentStatusLabel } from '../i18n';
import { formatOrderPaymentMethod } from '../components/OrderReportSheet';
import { sanitizeCsvCell } from '../utils/urlSafety';
import type {
  BusinessIntelligenceReport,
  OrderStatus,
  PaymentStatus,
} from '../types';

const REPORT_COLUMN_LABELS: Record<string, { ar: string; en: string }> = {
  date: { ar: 'التاريخ', en: 'Date' },
  day: { ar: 'التاريخ', en: 'Date' },
  orders: { ar: 'عدد الطلبات', en: 'Orders' },
  orders_count: { ar: 'عدد الطلبات', en: 'Orders Count' },
  gross_subtotal: { ar: 'المجموع قبل الخصم', en: 'Gross Subtotal' },
  total_discounts: { ar: 'إجمالي الخصومات', en: 'Discounts' },
  total_shipping: { ar: 'إجمالي الشحن', en: 'Shipping' },
  net_revenue: { ar: 'صافي الإيرادات', en: 'Net Revenue' },
  revenue: { ar: 'الإيرادات', en: 'Revenue' },
  order_status: { ar: 'حالة الطلب', en: 'Order Status' },
  payment_status: { ar: 'حالة الدفع', en: 'Payment Status' },
  count: { ar: 'العدد', en: 'Count' },
  total: { ar: 'الإجمالي', en: 'Total' },
  amount: { ar: 'الإجمالي', en: 'Amount' },
  payment_method: { ar: 'طريقة الدفع', en: 'Payment Method' },
  name: { ar: 'المنتج', en: 'Product' },
  product_name: { ar: 'المنتج', en: 'Product' },
  sku: { ar: 'الكود (SKU)', en: 'SKU' },
  product_sku: { ar: 'الكود (SKU)', en: 'SKU' },
  category_name: { ar: 'التصنيف', en: 'Category' },
  regular_price: { ar: 'السعر الأصلي', en: 'Regular Price' },
  sale_price: { ar: 'سعر الخصم', en: 'Sale Price' },
  sold: { ar: 'المبيعات', en: 'Units Sold' },
  units_sold: { ar: 'الكمية المباعة', en: 'Units Sold' },
  stock: { ar: 'المخزون', en: 'Stock' },
  stock_quantity: { ar: 'المخزون الحالي', en: 'Stock Qty' },
  low_stock_threshold: { ar: 'حد التنبيه', en: 'Alert Threshold' },
  status: { ar: 'الحالة', en: 'Status' },
  full_name: { ar: 'اسم العميل', en: 'Customer Name' },
  phone: { ar: 'رقم الهاتف', en: 'Phone' },
  governorate: { ar: 'المحافظة', en: 'Governorate' },
  total_spent: { ar: 'إجمالي المشتريات', en: 'Total Spent' },
  last_order_at: { ar: 'آخر طلب', en: 'Last Order' },
};

interface ReportsData {
  salesByDay: Array<Record<string, unknown>>;
  ordersSummary: Array<Record<string, unknown>>;
  paymentMethods: Array<Record<string, unknown>>;
  topProducts: Array<Record<string, unknown>>;
  customersReport: Array<Record<string, unknown>>;
  inventoryReport: Array<Record<string, unknown>>;
}

type ReportTab = 'bi' | 'sales' | 'orders' | 'products' | 'customers' | 'inventory' | 'payments';

export function AdminReports() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const { showToast, lang } = useStore();
  const isAr = lang === 'ar';
  const cur = isAr ? 'ج.م' : 'EGP';
  const canFinancialMetrics = can('reports.financial_metrics');
  const canExport = can('reports.export');

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState<ReportTab>(() => (canFinancialMetrics ? 'bi' : 'orders'));
  const [data, setData] = useState<ReportsData | null>(null);
  const [bi, setBi] = useState<BusinessIntelligenceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const qs = new URLSearchParams();
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        const [reportsRes, biRes] = await Promise.all([
          adminFetch<ReportsData>(`/api/admin/reports?${qs.toString()}`),
          canFinancialMetrics
            ? adminFetch<BusinessIntelligenceReport>(`/api/admin/intelligence?${qs.toString()}`).catch(() => null)
            : Promise.resolve(null),
        ]);
        setData(reportsRes);
        setBi(biRes);
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : isAr ? 'تعذر تحميل التقارير.' : 'Failed to load reports.',
            'error'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adminFetch, from, to, showToast, isAr, canFinancialMetrics]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useAdminLiveSync(() => {
    void load(true);
  });

  const activeRows: Array<Record<string, unknown>> = !data
    ? []
    : tab === 'sales'
    ? data.salesByDay
    : tab === 'orders'
    ? data.ordersSummary
    : tab === 'products'
    ? data.topProducts
    : tab === 'customers'
    ? data.customersReport
    : tab === 'inventory'
    ? data.inventoryReport
    : tab === 'payments'
    ? data.paymentMethods
    : [];

  const getColumnLabel = (col: string) => {
    const entry = REPORT_COLUMN_LABELS[col];
    if (entry) return isAr ? entry.ar : entry.en;
    return col.replace(/_/g, ' ');
  };

  const formatCellValue = (col: string, val: unknown): string => {
    if (val === null || val === undefined || val === '') return '-';
    if (col === 'order_status') return getOrderStatusLabel(String(val) as OrderStatus, lang);
    if (col === 'payment_status') return getPaymentStatusLabel(String(val) as PaymentStatus, lang);
    if (col === 'payment_method') return formatOrderPaymentMethod(String(val), undefined, lang);
    if (col === 'status' && isAr) {
      if (val === 'published') return 'منشور';
      if (val === 'draft') return 'مسودة';
      if (val === 'hidden') return 'مخفي';
    }
    if (typeof val === 'number') return val.toLocaleString();
    return String(val);
  };

  const downloadCsv = () => {
    if (tab === 'bi' && bi) {
      const blob = new Blob([JSON.stringify(bi, null, 2)], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `2b-SAYS-intelligence-${bi.environment}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    if (activeRows.length === 0) return;
    const headers = Object.keys(activeRows[0]);
    const csvLines = [
      headers.map((h) => `"${sanitizeCsvCell(getColumnLabel(h)).replace(/"/g, '""')}"`).join(','),
      ...activeRows.map((row) =>
        headers.map((h) => `"${sanitizeCsvCell(formatCellValue(h, row[h])).replace(/"/g, '""')}"`).join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2b-SAYS-${tab}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<[ReportTab, string]> = [
    ...(canFinancialMetrics ? ([['bi', isAr ? 'الذكاء الإداري (BI)' : 'Executive BI']] as Array<[ReportTab, string]>) : []),
    ['sales', isAr ? 'النشاط اليومي' : 'Daily Activity'],
    ['orders', isAr ? 'الطلبات' : 'Orders'],
    ['products', isAr ? 'الأكثر مبيعاً' : 'Best Sellers'],
    ['customers', isAr ? 'العملاء' : 'Customers'],
    ['inventory', isAr ? 'المخزون' : 'Inventory'],
    ['payments', isAr ? 'طرق الدفع' : 'Payments'],
  ];

  const stockRiskBadge = (risk: string) => {
    switch (risk) {
      case 'out_of_stock':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'critical':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'low':
        return 'bg-yellow-50 text-yellow-800 border-yellow-200';
      case 'slow_mover':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      default:
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="admin-page-title font-display font-bold text-zinc-950">
            {isAr ? 'التقارير والذكاء الإداري' : 'Reports & Business Intelligence'}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isAr
              ? 'تحليل شامل للمبيعات والأرباح والعملاء والمخزون وكفاءة التشغيل.'
              : 'Executive sales, profitability, customer retention, inventory, and operational SLA analytics.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          {canExport && (
            <button
              type="button"
              disabled={tab === 'bi' ? !bi : activeRows.length === 0}
              onClick={downloadCsv}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-40 shrink-0"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <Download className="w-4 h-4" />
              <span>{tab === 'bi' ? (isAr ? 'تصدير JSON' : 'Export BI JSON') : isAr ? 'تصدير CSV' : 'Export CSV'}</span>
            </button>
          )}
        </div>
      </div>

      {!canFinancialMetrics && (
        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-600">
          {isAr
            ? 'أنت تستعرض التقارير التشغيلية فقط — تم إخفاء الإيرادات والأرباح وتكاليف المنتجات وفقاً لصلاحيات حسابك.'
            : 'Operational report scope — revenue, profit margins, and cost columns are restricted by your role permissions.'}
        </div>
      )}

      {/* Filters & Report Tabs */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl bg-white border border-zinc-200">
        <div className="overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 w-max">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  tab === key ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:flex items-center gap-2 text-xs">
          <input
            type="date"
            aria-label={isAr ? 'من تاريخ' : 'From date'}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full sm:w-auto min-h-[40px] sm:h-9 px-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900"
          />
          <input
            type="date"
            aria-label={isAr ? 'إلى تاريخ' : 'To date'}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full sm:w-auto min-h-[40px] sm:h-9 px-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900"
          />
          {(from || to) && (
            <button
              type="button"
              onClick={() => {
                setFrom('');
                setTo('');
              }}
              className="min-[400px]:col-span-2 sm:col-span-1 min-h-[40px] sm:h-9 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 font-semibold cursor-pointer"
            >
              {isAr ? 'مسح التاريخ' : 'Clear'}
            </button>
          )}
        </div>
      </div>

      {/* Executive Business Intelligence View */}
      {tab === 'bi' ? (
        loading || !bi ? (
          <div className="p-12 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
            {isAr ? 'جارٍ حساب تحليلات الذكاء الإداري...' : 'Computing executive business intelligence...'}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Measurement Transparency Banner */}
            {(bi.measurementNotes.costAssumptionNote || !bi.measurementNotes.visitorTrackingAvailable) && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <p className="font-bold text-slate-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>{isAr ? 'ملاحظات دقة القياس والافتراضات' : 'Measurement Methodology & Assumptions'}</span>
                </p>
                {bi.measurementNotes.costAssumptionNote && <p>{bi.measurementNotes.costAssumptionNote}</p>}
                <p className="text-slate-500">
                  {isAr
                    ? 'المقاييس غير المقاسة (لم يتم اختلاقها): معدل التحويل للزوار، وتكلفة الاستحواذ الإعلاني CAC/ROAS (لعدم وجود بيكسل زيارات).'
                    : `Unmeasured metrics (never fabricated): ${bi.measurementNotes.unavailableMetrics.join(' • ')}`}
                </p>
              </div>
            )}

            {/* Top Executive KPI Grid */}
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <div className="p-4 rounded-xl bg-white border border-zinc-200">
                <span className="text-[11px] font-semibold text-zinc-500">
                  {isAr ? 'صافي الإيرادات / متوسط الطلب' : 'Net Revenue / AOV'}
                </span>
                <p className="font-display text-xl font-extrabold text-zinc-950 tabular-nums mt-1">
                  {bi.salesPerformance.netRevenue.toLocaleString()} {cur}
                </p>
                <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                  {isAr
                    ? `AOV: ${bi.salesPerformance.averageOrderValue.toLocaleString()} ${cur} • ${bi.salesPerformance.totalOrders.toLocaleString()} طلب`
                    : `AOV: ${bi.salesPerformance.averageOrderValue.toLocaleString()} ${cur} • ${bi.salesPerformance.totalOrders.toLocaleString()} orders`}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white border border-zinc-200">
                <span className="text-[11px] font-semibold text-zinc-500">
                  {isAr ? 'صافي الربح / نسبة التحصيل' : 'Net Profit / Collection Rate'}
                </span>
                <p className="font-display text-xl font-extrabold text-emerald-700 tabular-nums mt-1">
                  {bi.financialPerformance.netProfit.toLocaleString()} {cur}
                </p>
                <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                  {isAr
                    ? `هامش صافي: ${bi.financialPerformance.netMarginPct ?? 0}% • تحصيل: ${bi.financialPerformance.collectionRatePct}%`
                    : `Net Margin: ${bi.financialPerformance.netMarginPct ?? 0}% • Collected: ${bi.financialPerformance.collectionRatePct}%`}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white border border-zinc-200">
                <span className="text-[11px] font-semibold text-zinc-500">
                  {isAr ? 'معدل الشراء المتكرر / CLV' : 'Repeat Rate / Window CLV'}
                </span>
                <p className="font-display text-xl font-extrabold text-zinc-950 tabular-nums mt-1">
                  {bi.customerAnalytics.repeatPurchaseRatePct}%
                </p>
                <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                  {isAr
                    ? `CLV: ${bi.customerAnalytics.clvObservationWindow.toLocaleString()} ${cur} • ${bi.customerAnalytics.returningCustomers} عميل متكرر`
                    : `CLV: ${bi.customerAnalytics.clvObservationWindow.toLocaleString()} ${cur} • ${bi.customerAnalytics.returningCustomers} returning`}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white border border-zinc-200">
                <span className="text-[11px] font-semibold text-zinc-500">
                  {isAr ? 'معدل التسليم / الإلغاء / الاسترجاع' : 'Fulfillment / Cancel / Refund'}
                </span>
                <p className="font-display text-xl font-extrabold text-zinc-950 tabular-nums mt-1">
                  {bi.operationalPerformance.fulfillmentRatePct}%
                </p>
                <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                  {isAr
                    ? `إلغاء: ${bi.operationalPerformance.cancellationRatePct}% • استرجاع: ${bi.operationalPerformance.refundRatePct}% • متأخر: ${bi.operationalPerformance.delayedOrdersCount}`
                    : `Cancel: ${bi.operationalPerformance.cancellationRatePct}% • Refund: ${bi.operationalPerformance.refundRatePct}% • Delayed: ${bi.operationalPerformance.delayedOrdersCount}`}
                </p>
              </div>
            </div>

            {/* Monthly Sales Growth & Operational SLAs */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-7 rounded-xl bg-white border border-zinc-200 overflow-hidden">
                <div className="p-4 border-b border-zinc-200 flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-zinc-950 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    <span>{isAr ? 'اتجاه المبيعات الشهري والنمو (MoM)' : 'Monthly Sales Trend & MoM Growth'}</span>
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                      <tr>
                        <th className="p-3 text-start font-bold">{isAr ? 'الشهر' : 'Month'}</th>
                        <th className="p-3 text-start font-bold">{isAr ? 'الطلبات' : 'Orders'}</th>
                        <th className="p-3 text-start font-bold">{isAr ? 'المكتملة' : 'Delivered'}</th>
                        <th className="p-3 text-start font-bold">{isAr ? 'صافي الإيراد' : 'Net Revenue'}</th>
                        <th className="p-3 text-start font-bold">{isAr ? 'المحصل كاش' : 'Collected'}</th>
                        <th className="p-3 text-end font-bold">{isAr ? 'النمو الشهري' : 'MoM Growth'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 tabular-nums">
                      {bi.salesPerformance.monthlyTrend.map((m) => (
                        <tr key={m.month} className="hover:bg-zinc-50">
                          <td className="p-3 font-mono font-bold text-zinc-900">{m.month}</td>
                          <td className="p-3">{m.orders.toLocaleString()}</td>
                          <td className="p-3">{m.completedOrders.toLocaleString()}</td>
                          <td className="p-3 font-semibold">{m.netRevenue.toLocaleString()} {cur}</td>
                          <td className="p-3 text-emerald-700">{m.collectedCash.toLocaleString()} {cur}</td>
                          <td className="p-3 text-end font-bold">
                            {m.momGrowthPct === null ? (
                              <span className="text-zinc-400">—</span>
                            ) : (
                              <span className={m.momGrowthPct >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                                {m.momGrowthPct >= 0 ? '+' : ''}
                                {m.momGrowthPct}%
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="xl:col-span-5 rounded-xl bg-white border border-zinc-200 p-4 space-y-4">
                <h2 className="font-display text-sm font-bold text-zinc-950 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4" />
                  <span>{isAr ? 'مؤشرات الأداء التشغيلي والعملاء' : 'Operational SLAs & Customer Segments'}</span>
                </h2>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2.5 text-center text-xs">
                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-100">
                    <span className="text-[10px] text-zinc-500 block">{isAr ? 'متوسط تأكيد الدفع' : 'Avg Verify'}</span>
                    <strong className="text-sm font-extrabold text-zinc-950 tabular-nums">
                      {bi.operationalPerformance.avgPaymentVerificationHours ?? '—'}h
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-100">
                    <span className="text-[10px] text-zinc-500 block">{isAr ? 'متوسط التجهيز' : 'Avg Process'}</span>
                    <strong className="text-sm font-extrabold text-zinc-950 tabular-nums">
                      {bi.operationalPerformance.avgOrderProcessingHours ?? '—'}h
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-100">
                    <span className="text-[10px] text-zinc-500 block">{isAr ? 'متوسط التسليم' : 'Avg Delivery'}</span>
                    <strong className="text-sm font-extrabold text-zinc-950 tabular-nums">
                      {bi.operationalPerformance.avgDeliveryHours ?? '—'}h
                    </strong>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs border-t border-zinc-100 pt-3 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isAr ? 'عملاء جدد (طلب واحد)' : 'First-Time Buyers (1 active)'}</span>
                    <strong>{bi.customerAnalytics.newCustomers}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isAr ? 'عملاء متكررون (+2 طلب)' : 'Returning Buyers (2+ active)'}</span>
                    <strong>{bi.customerAnalytics.returningCustomers}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isAr ? 'عملاء دائمون (+4 طلبات)' : 'Frequent Buyers (4+ active)'}</span>
                    <strong>{bi.customerAnalytics.frequentBuyers}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isAr ? 'معدل رفض الإيصالات' : 'Payment Rejection Rate'}</span>
                    <strong className="text-rose-600">{bi.operationalPerformance.paymentRejectionRatePct}%</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isAr ? 'طلبات بمشاكل توصيل' : 'Delivery Issue Orders'}</span>
                    <strong className="text-amber-700">{bi.operationalPerformance.deliveryIssueOrdersCount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isAr ? 'أثر الخصومات على المبيعات' : 'Discount Impact on GMV'}</span>
                    <strong>{bi.financialPerformance.discountImpactPct}%</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Product Profitability, Turnover & Stock Risk Table */}
            <div className="rounded-xl bg-white border border-zinc-200 overflow-hidden">
              <div className="p-4 border-b border-zinc-200">
                <h2 className="font-display text-sm font-bold text-zinc-950">
                  {isAr ? 'ربحية المنتجات ومعدل دوران المخزون' : 'Product Profitability, Turnover & Stock Risk'}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                    <tr>
                      <th className="p-3 text-start font-bold">{isAr ? 'المنتج' : 'Product'}</th>
                      <th className="p-3 text-start font-bold">{isAr ? 'المباع' : 'Units'}</th>
                      <th className="p-3 text-start font-bold">{isAr ? 'الإيراد' : 'Revenue'}</th>
                      <th className="p-3 text-start font-bold">{isAr ? 'التكلفة التقديرية' : 'COGS'}</th>
                      <th className="p-3 text-start font-bold">{isAr ? 'مجمل الربح' : 'Gross Profit'}</th>
                      <th className="p-3 text-start font-bold">{isAr ? 'الهامش' : 'Margin'}</th>
                      <th className="p-3 text-start font-bold">{isAr ? 'المخزون' : 'Stock'}</th>
                      <th className="p-3 text-start font-bold">{isAr ? 'الدوران' : 'Turnover'}</th>
                      <th className="p-3 text-end font-bold">{isAr ? 'الحالة' : 'Risk'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {bi.productPerformance.map((p) => (
                      <tr key={p.productId} className="hover:bg-zinc-50">
                        <td className="p-3">
                          <span className="font-bold text-zinc-900 block">{p.name}</span>
                          <span className="text-[10px] font-mono text-zinc-500">{p.sku}</span>
                        </td>
                        <td className="p-3 font-bold">{p.unitsSold}</td>
                        <td className="p-3 font-semibold">{p.grossRevenue.toLocaleString()} {cur}</td>
                        <td className="p-3 text-zinc-600">{p.estimatedCogs.toLocaleString()} {cur}</td>
                        <td className="p-3 font-semibold text-emerald-700">{p.grossProfit.toLocaleString()} {cur}</td>
                        <td className="p-3">{p.grossMarginPct}%</td>
                        <td className="p-3 font-bold">{p.currentStock}</td>
                        <td className="p-3">{p.inventoryTurnover}x</td>
                        <td className="p-3 text-end">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${stockRiskBadge(p.stockRisk)}`}>
                            {p.stockRisk.replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      ) : (
        <>
          {/* Mobile Cards View */}
          <div className="md:hidden space-y-3">
            {loading ? (
              <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
                {isAr ? 'جارٍ تحميل التقرير...' : 'Loading analytics report...'}
              </div>
            ) : activeRows.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
                {isAr
                  ? 'لا توجد بيانات لهذا التقرير في الفترة المحددة.'
                  : 'No records found for this report in the selected period.'}
              </div>
            ) : (
              activeRows.map((row, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-white border border-zinc-200 space-y-2 text-xs"
                >
                  {Object.entries(row).map(([col, val]) => (
                    <div
                      key={col}
                      className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-1.5 last:border-0 last:pb-0"
                    >
                      <span className="text-zinc-500">{getColumnLabel(col)}</span>
                      <span className="font-semibold tabular-nums text-zinc-950 text-end">
                        {formatCellValue(col, val)}
                      </span>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl bg-white border border-zinc-200 overflow-hidden">
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-12 text-center text-xs text-zinc-500">
                  {isAr ? 'جارٍ تحميل التقرير...' : 'Loading analytics report...'}
                </div>
              ) : activeRows.length === 0 ? (
                <div className="p-12 text-center text-xs text-zinc-500">
                  {isAr
                    ? 'لا توجد بيانات لهذا التقرير في الفترة المحددة.'
                    : 'No records found for this report in the selected period.'}
                </div>
              ) : (
                <table className="w-full text-start text-xs">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                    <tr>
                      {Object.keys(activeRows[0]).map((col) => (
                        <th key={col} className="p-3.5 text-start font-bold">
                          {getColumnLabel(col)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {activeRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-zinc-50">
                        {Object.entries(row).map(([col, val], cIdx) => (
                          <td key={cIdx} className="p-3.5 tabular-nums text-zinc-800">
                            {formatCellValue(col, val)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
