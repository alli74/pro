import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, RefreshCw, Truck, Wallet } from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions, type AdminModuleKey } from './adminApi';
import { useStore } from '../context/StoreContext';
import { getOrderStatusLabel } from '../i18n';
import { formatOrderPaymentMethod } from '../components/OrderReportSheet';
import type { ActivityLog, FinanceSummary, Order } from '../types';
import { ResilientImage } from '../components/ResilientImage';

interface OverviewResponse {
  kpis: {
    totalSales?: number;
    paidRevenue?: number;
    totalOrders?: number;
    newOrders?: number;
    processingOrders?: number;
    completedOrders?: number;
    cancelledOrders?: number;
    totalProducts?: number;
    outOfStockProducts?: number;
    lowStockProducts?: number;
    totalCustomers?: number;
  };
  chartSeries: Array<{ day: string; orders?: number; revenue?: number }>;
  recentOrders: Order[];
  bestSellingProducts: Array<{
    id: number;
    name: string;
    sku: string;
    main_image: string;
    regular_price: number;
    sale_price: number | null;
    stock_quantity: number;
    sales_count: number;
  }>;
  lowStockAlerts: Array<{
    id: number;
    name: string;
    sku: string;
    stock_quantity: number;
    low_stock_threshold: number;
    main_image: string;
  }>;
  recentActivities: ActivityLog[];
}

export function AdminOverview({ onNavigateModule }: { onNavigateModule: (mod: AdminModuleKey) => void }) {
  const { adminFetch } = useAdminApi();
  const { can, canAny, canAccessModule } = useAdminPermissions();
  const { lang, t } = useStore();
  const canAccess = canAccessModule;
  const canFetchFinanceSnapshot = canAny([
    'finance.metrics.revenue',
    'finance.metrics.profit',
    'finance.metrics.cod',
  ]);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [finance, setFinance] = useState<Partial<FinanceSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const [res, fin] = await Promise.all([
        adminFetch<OverviewResponse>('/api/admin/overview'),
        canFetchFinanceSnapshot
          ? adminFetch<Partial<FinanceSummary>>('/api/admin/finance/summary').catch(() => null)
          : Promise.resolve(null),
      ]);
      setData(res);
      setFinance(fin);
    } catch (err) {
      if (!silent) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [adminFetch, canFetchFinanceSnapshot]);

  useEffect(() => {
    void load(false);
  }, [load]);

  useAdminLiveSync(() => {
    void load(true);
  }, 8000);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-zinc-200" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-zinc-200" />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="p-8 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-3">
        <p className="text-sm font-semibold text-red-600 dark:text-red-400">
          {loadError || 'Failed to load dashboard overview.'}
        </p>
        <button
          type="button"
          onClick={() => void load(false)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</span>
        </button>
      </div>
    );
  }

  const { kpis, chartSeries, recentOrders, bestSellingProducts, lowStockAlerts, recentActivities } = data;

  const isAr = lang === 'ar';
  const canSeeRevenue = can('overview.metrics.revenue') && typeof kpis.totalSales === 'number';
  const canSeeOrdersChart = (can('overview.metrics.orders') || can('orders.view')) && chartSeries.some((c) => typeof c.orders === 'number');
  const canSeeProductsSection = canAny(['overview.metrics.products', 'products.view', 'inventory.view']);
  const canSeeActivity = canAny(['overview.activity_feed', 'audit_logs.view']);

  const kpiCards: Array<{ label: string; value: string; target: AdminModuleKey }> = [];
  if (canSeeRevenue && typeof kpis.totalSales === 'number') {
    kpiCards.push({ label: isAr ? 'إجمالي المبيعات' : 'Total Sales Value', value: `${kpis.totalSales.toLocaleString()} ${t('currency')}`, target: 'finance' });
  }
  if (canSeeRevenue && typeof kpis.paidRevenue === 'number') {
    kpiCards.push({ label: isAr ? 'الإيرادات المؤكدة' : 'Verified Revenue', value: `${kpis.paidRevenue.toLocaleString()} ${t('currency')}`, target: 'finance' });
  }
  if (typeof kpis.totalOrders === 'number') {
    kpiCards.push({ label: isAr ? 'إجمالي الطلبات' : 'Total Orders', value: kpis.totalOrders.toLocaleString(), target: 'orders' });
  }
  if (typeof kpis.newOrders === 'number') {
    kpiCards.push({ label: isAr ? 'طلبات جديدة / معلقة' : 'New / Pending Orders', value: kpis.newOrders.toLocaleString(), target: 'orders' });
  }
  if (typeof kpis.processingOrders === 'number') {
    kpiCards.push({ label: isAr ? 'قيد التجهيز' : 'In Processing', value: kpis.processingOrders.toLocaleString(), target: 'tracking' });
  }
  if (typeof kpis.completedOrders === 'number') {
    kpiCards.push({ label: isAr ? 'طلبات مكتملة' : 'Completed Orders', value: kpis.completedOrders.toLocaleString(), target: 'orders' });
  }
  if (typeof kpis.cancelledOrders === 'number') {
    kpiCards.push({ label: isAr ? 'ملغاة / مسترجعة' : 'Cancelled / Refunded', value: kpis.cancelledOrders.toLocaleString(), target: 'orders' });
  }
  if (typeof kpis.totalProducts === 'number') {
    kpiCards.push({ label: isAr ? 'عدد المنتجات' : 'Catalog Products', value: kpis.totalProducts.toLocaleString(), target: 'products' });
  }
  if (typeof kpis.outOfStockProducts === 'number') {
    kpiCards.push({ label: isAr ? 'منتجات نفذت' : 'Out of Stock Items', value: kpis.outOfStockProducts.toLocaleString(), target: 'inventory' });
  }
  if (typeof kpis.totalCustomers === 'number') {
    kpiCards.push({ label: isAr ? 'عدد العملاء' : 'Total Customers', value: kpis.totalCustomers.toLocaleString(), target: 'customers' });
  }

  const availableCashValue =
    typeof finance?.availableCash === 'number'
      ? finance.availableCash
      : typeof finance?.cashInHand === 'number'
      ? finance.cashInHand
      : undefined;
  const showCashInHand = Boolean(finance && can('finance.metrics.revenue') && typeof availableCashValue === 'number');
  const showPendingCod = Boolean(finance && can('finance.metrics.cod') && typeof finance.pendingCodWithCouriers === 'number');
  const showNetProfit = Boolean(finance && can('finance.metrics.profit') && typeof finance.netProfit === 'number');
  const hasFinanceSnapshotCards = showCashInHand || showPendingCod || showNetProfit;

  const maxRevenue = Math.max(100, ...chartSeries.map((c) => Number(c.revenue || 0)));
  const maxOrders = Math.max(1, ...chartSeries.map((c) => Number(c.orders || 0)));

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display admin-page-title font-bold text-zinc-950">
            {isAr ? 'نظرة عامة على المتجر' : 'Dashboard Overview'}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isAr
              ? 'إحصائيات مباشرة للطلبات والمخزون والعملاء والأداء المالي.'
              : 'Live metrics calculated from orders, inventory, customers, and finance.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {finance && canAccess('finance') && (
            <button
              type="button"
              onClick={() => onNavigateModule('finance')}
              className="inline-flex items-center justify-center gap-2 px-3.5 min-h-[40px] sm:min-h-[38px] rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'الإدارة المالية' : 'Finance'}</span>
            </button>
          )}
          {canAccess('tracking') && (
            <button
              type="button"
              onClick={() => onNavigateModule('tracking')}
              className="inline-flex items-center justify-center gap-2 px-3.5 min-h-[40px] sm:min-h-[38px] rounded-lg bg-zinc-950 text-white text-xs font-bold hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'تتبع الطلبات' : 'Order Tracking'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void load(false)}
            className="inline-flex items-center justify-center gap-2 px-3.5 min-h-[40px] sm:min-h-[38px] rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Live Financial Snapshot (shown strictly for permitted financial metrics) */}
      {hasFinanceSnapshotCards && finance && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          {showCashInHand && typeof availableCashValue === 'number' && (
            <button
              type="button"
              onClick={() => onNavigateModule('finance')}
              className="text-start p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 hover:border-emerald-400 transition-colors cursor-pointer"
            >
              <p className="text-xs font-semibold text-emerald-800">{isAr ? 'الكاش المتاح فعلياً' : 'Available Cash'}</p>
              <p className="font-display text-xl font-extrabold text-emerald-950 tabular-nums mt-1">
                {availableCashValue.toLocaleString()} {t('currency')}
              </p>
            </button>
          )}
          {showPendingCod && typeof finance.pendingCodWithCouriers === 'number' && (
            <button
              type="button"
              onClick={() => onNavigateModule('finance')}
              className="text-start p-4 rounded-xl bg-amber-50/70 border border-amber-200 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <p className="text-xs font-semibold text-amber-800">
                {isAr ? 'معلق مع شركات الشحن (COD)' : 'Pending Courier COD'}
              </p>
              <p className="font-display text-xl font-extrabold text-amber-950 tabular-nums mt-1">
                {finance.pendingCodWithCouriers.toLocaleString()} {t('currency')}
              </p>
            </button>
          )}
          {showNetProfit && typeof finance.netProfit === 'number' && (
            <button
              type="button"
              onClick={() => onNavigateModule('finance')}
              className="text-start p-4 rounded-xl bg-[#111111] text-white hover:bg-zinc-900 transition-colors cursor-pointer"
            >
              <p className="text-xs font-semibold text-zinc-300">
                {isAr ? 'صافي الربح (بعد التكلفة والمصاريف)' : 'Net Profit (After Costs & Expenses)'}
              </p>
              <p className="font-display text-xl font-extrabold tabular-nums mt-1">
                {finance.netProfit.toLocaleString()} {t('currency')}
              </p>
            </button>
          )}
        </div>
      )}

      {/* 10 Real KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 min-[375px]:gap-3 sm:gap-4">
        {kpiCards.map((card) => {
          const allowed = canAccess(card.target);
          return (
            <button
              key={card.label}
              type="button"
              disabled={!allowed}
              onClick={() => {
                if (allowed) onNavigateModule(card.target);
              }}
              className={`text-start p-3 min-[375px]:p-3.5 sm:p-4 rounded-xl bg-white border border-zinc-200 transition-colors min-w-0 ${
                allowed ? 'hover:border-zinc-400 cursor-pointer' : 'cursor-default opacity-95'
              }`}
            >
              <p className="text-[11px] sm:text-xs text-zinc-500 line-clamp-1">{card.label}</p>
              <p className="font-display text-base min-[375px]:text-lg sm:text-xl font-bold text-zinc-950 tabular-nums mt-1.5 truncate">
                {card.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Sales & Orders Charts */}
      {(canSeeRevenue || canSeeOrdersChart) && (
        <div className="grid xl:grid-cols-12 gap-4 sm:gap-6">
          {canSeeRevenue && (
            <div className={`${canSeeOrdersChart ? 'xl:col-span-7' : 'xl:col-span-12'} p-4 sm:p-6 rounded-xl bg-white border border-zinc-200 min-w-0`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5 sm:mb-6">
                <div>
                  <h2 className="font-display text-base font-bold text-zinc-950">
                    {isAr ? 'إيرادات المبيعات (آخر 14 يومًا)' : 'Sales Revenue (Last 14 Days)'}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {isAr ? 'اضغط أو مرر على العمود لعرض التفاصيل' : 'Tap or hover any bar for details'}
                  </p>
                </div>
                {hoveredIdx !== null && chartSeries[hoveredIdx] && (
                  <div className="sm:text-end tabular-nums">
                    <p className="text-xs font-mono text-zinc-500">{chartSeries[hoveredIdx].day}</p>
                    <p className="text-sm font-bold text-zinc-950">
                      {Number(chartSeries[hoveredIdx].revenue || 0).toLocaleString()} {t('currency')}
                      {typeof chartSeries[hoveredIdx].orders === 'number'
                        ? ` (${chartSeries[hoveredIdx].orders} ${isAr ? 'طلب' : 'orders'})`
                        : ''}
                    </p>
                  </div>
                )}
              </div>

              {chartSeries.length === 0 ? (
                <div className="h-44 sm:h-48 flex items-center justify-center text-xs text-zinc-500 border border-dashed border-zinc-200 rounded-lg text-center px-4">
                  {isAr ? 'ستظهر أعمدة المبيعات هنا تلقائيًا عند تسجيل الطلبات.' : 'Orders placed will plot revenue bars here automatically.'}
                </div>
              ) : (
                <div className="overflow-x-auto pb-1">
                  <div className="h-44 sm:h-48 min-w-[420px] sm:min-w-0 flex items-end gap-1.5 sm:gap-2 pt-4">
                    {chartSeries.map((pt, idx) => {
                      const heightPct = Math.max(8, Math.round((Number(pt.revenue || 0) / maxRevenue) * 100));
                      return (
                        <div
                          key={pt.day}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          onClick={() => setHoveredIdx(idx)}
                          className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                        >
                          <div
                            className="w-full max-w-[36px] rounded-t-md transition-all"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: hoveredIdx === idx ? 'var(--brand-accent)' : '#18181B',
                            }}
                          />
                          <span className="text-[10px] font-mono text-zinc-400 mt-1.5 sm:mt-2 truncate max-w-full">
                            {pt.day.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {canSeeOrdersChart && (
            <div className={`${canSeeRevenue ? 'xl:col-span-5' : 'xl:col-span-12'} p-4 sm:p-6 rounded-xl bg-white border border-zinc-200 min-w-0`}>
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                {isAr ? 'معدل الطلبات اليومي' : 'Orders Volume Chart'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4 sm:mb-6">
                {isAr ? 'توزيع عدد الطلبات حسب اليوم' : 'Daily order count distribution'}
              </p>

              {chartSeries.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                  {isAr ? 'لا توجد طلبات مسجلة مؤخرًا.' : 'No recent orders recorded yet.'}
                </div>
              ) : (
                <div className="space-y-3 max-h-48 overflow-y-auto pe-1">
                  {chartSeries.map((pt) => (
                    <div key={pt.day} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-mono text-zinc-600 dark:text-zinc-400">{pt.day}</span>
                        <span className="font-semibold text-zinc-950 dark:text-white">
                          {Number(pt.orders || 0)} {isAr ? 'طلب' : 'orders'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.round((Number(pt.orders || 0) / maxOrders) * 100)}%`,
                            backgroundColor: 'var(--brand-accent)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Recent Orders + Low Stock Alerts */}
      <div className="grid xl:grid-cols-12 gap-4 sm:gap-6">
        {canAccess('orders') && (
          <div className="xl:col-span-7 p-4 sm:p-6 rounded-xl bg-white border border-zinc-200 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                {isAr ? 'أحدث الطلبات' : 'Recent Orders'}
              </h2>
              <div className="flex items-center gap-3">
                {canAccess('tracking') && (
                  <button
                    type="button"
                    onClick={() => onNavigateModule('tracking')}
                    className="text-xs font-semibold text-zinc-950 dark:text-white hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تتبع' : 'Track'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateModule('orders')}
                  className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isAr ? 'عرض الكل' : 'Manage All'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

          {recentOrders.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400 py-8 text-center">
              {isAr ? 'لا توجد طلبات مسجلة حتى الآن.' : 'No orders placed yet.'}
            </p>
          ) : (
            <>
              {/* Mobile Recent Orders Cards */}
              <div className="md:hidden space-y-2.5">
                {recentOrders.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => onNavigateModule('orders')}
                    className="w-full text-start p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/60 space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-950 dark:text-white">{ord.order_number}</span>
                      <span className="text-xs font-extrabold tabular-nums text-zinc-950 dark:text-white">
                        {ord.total_amount.toLocaleString()} {t('currency')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-zinc-600 dark:text-zinc-300 truncate">{ord.customer_name}</span>
                      <span className="px-2 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-semibold shrink-0">
                        {getOrderStatusLabel(ord.order_status, lang)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Desktop Recent Orders Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                    <tr>
                      <th className="py-2.5 pe-3 text-start">{isAr ? 'رقم الطلب' : 'Order ID'}</th>
                      <th className="py-2.5 pe-3 text-start">{isAr ? 'العميل' : 'Customer'}</th>
                      <th className="py-2.5 pe-3 text-start">{isAr ? 'الدفع' : 'Method'}</th>
                      <th className="py-2.5 pe-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="py-2.5 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {recentOrders.map((ord) => (
                      <tr
                        key={ord.id}
                        onClick={() => onNavigateModule('orders')}
                        className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                      >
                        <td className="py-3 pe-3 font-mono font-semibold text-zinc-950 dark:text-white">{ord.order_number}</td>
                        <td className="py-3 pe-3 text-zinc-700 dark:text-zinc-300">{ord.customer_name}</td>
                        <td className="py-3 pe-3 text-zinc-600">
                          {formatOrderPaymentMethod(ord.payment_method, ord.payment_method_label, lang)}
                        </td>
                        <td className="py-3 pe-3 text-zinc-800 dark:text-zinc-200">
                          {getOrderStatusLabel(ord.order_status, lang)}
                        </td>
                        <td className="py-3 text-end font-bold tabular-nums text-zinc-950 dark:text-white">
                          {ord.total_amount.toLocaleString()} {t('currency')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          </div>
        )}

        {canSeeProductsSection && (
          <div className={`${canAccess('orders') ? 'xl:col-span-5' : 'xl:col-span-12'} p-4 sm:p-6 rounded-xl bg-white border border-zinc-200 min-w-0`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>{isAr ? 'تنبيهات نقص المخزون' : 'Low Stock Alerts'}</span>
              </h2>
              {canAccess('inventory') && (
                <button
                  type="button"
                  onClick={() => onNavigateModule('inventory')}
                  className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:underline cursor-pointer"
                >
                  {isAr ? 'إدارة المخزون' : 'Inventory'}
                </button>
              )}
            </div>

            {lowStockAlerts.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400 py-8 text-center">
                {isAr ? 'مخزون جميع المنتجات في وضع جيد.' : 'All products are healthy in stock.'}
              </p>
            ) : (
              <div className="space-y-3">
                {lowStockAlerts.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-2 border-b border-zinc-100 dark:border-zinc-800 last:border-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                        <ResilientImage src={item.main_image} alt={item.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">{item.name}</p>
                        <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">{item.sku}</p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        item.stock_quantity <= 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {isAr ? `متبقي ${item.stock_quantity}` : `${item.stock_quantity} left`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Best Selling + Recent Activities */}
      {(canSeeProductsSection || canSeeActivity) && (
        <div className="grid xl:grid-cols-12 gap-4 sm:gap-6">
          {canSeeProductsSection && (
            <div className={`${canSeeActivity ? 'xl:col-span-6' : 'xl:col-span-12'} p-4 sm:p-6 rounded-xl bg-white border border-zinc-200 min-w-0`}>
              <h2 className="font-display text-base font-bold text-zinc-950 mb-4">
                {isAr ? 'المنتجات الأكثر مبيعًا' : 'Best Selling Products'}
              </h2>
              <div className="space-y-3">
                {bestSellingProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2 border-b border-zinc-100 last:border-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                        <ResilientImage src={p.main_image} alt={p.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 truncate">{p.name}</p>
                        <p className="text-[11px] text-zinc-500 tabular-nums">
                          {(p.sale_price ?? p.regular_price).toLocaleString()} {t('currency')} / {p.stock_quantity}{' '}
                          {isAr ? 'في المخزون' : 'in stock'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-zinc-950 tabular-nums shrink-0">
                      {p.sales_count} {isAr ? 'مبيعات' : 'sold'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {canSeeActivity && (
            <div className={`${canSeeProductsSection ? 'xl:col-span-6' : 'xl:col-span-12'} p-4 sm:p-6 rounded-xl bg-white border border-zinc-200 min-w-0`}>
              <h2 className="font-display text-base font-bold text-zinc-950 mb-4">
                {isAr ? 'سجل النشاط' : 'Recent Activity Log'}
              </h2>
              {recentActivities.length === 0 ? (
                <p className="text-sm text-zinc-500 py-8 text-center">
                  {isAr ? 'لا توجد حركات مسجلة بعد.' : 'No administrative actions recorded yet.'}
                </p>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto pe-1">
                  {recentActivities.map((act) => (
                    <div key={act.id} className="text-xs border-b border-zinc-100 pb-2.5 last:border-0">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-zinc-900 font-medium">
                        <span className="break-words min-w-0">
                          {act.user_name} / <span className="font-mono">{act.action}</span>
                        </span>
                        <span className="text-zinc-400 font-mono text-[11px] shrink-0">{act.created_at.slice(0, 16)}</span>
                      </div>
                      {act.details && <p className="text-zinc-500 mt-0.5 break-words">{act.details}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
