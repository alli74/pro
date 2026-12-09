import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { useAdminApi, useAdminLiveSync } from './adminApi';
import { useStore } from '../context/StoreContext';
import { getOrderStatusLabel, getPaymentStatusLabel } from '../i18n';
import { formatOrderPaymentMethod } from '../components/OrderReportSheet';
import { sanitizeCsvCell } from '../utils/urlSafety';
import type { OrderStatus, PaymentStatus } from '../types';

const REPORT_COLUMN_LABELS: Record<string, { ar: string; en: string }> = {
  date: { ar: 'التاريخ', en: 'Date' },
  day: { ar: 'التاريخ', en: 'Date' },
  orders: { ar: 'عدد الطلبات', en: 'Orders' },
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
  orders_count: { ar: 'عدد الطلبات', en: 'Orders Count' },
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

type ReportTab = 'sales' | 'orders' | 'products' | 'customers' | 'inventory' | 'payments';

export function AdminReports() {
  const { adminFetch } = useAdminApi();
  const { showToast, lang } = useStore();
  const isAr = lang === 'ar';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState<ReportTab>('sales');
  const [data, setData] = useState<ReportsData | null>(null);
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
        setData(await adminFetch<ReportsData>(`/api/admin/reports?${qs.toString()}`));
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
    [adminFetch, from, to, showToast, isAr]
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
    : data.paymentMethods;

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
    a.download = `bimmypo-${tab}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<[ReportTab, string]> = [
    ['sales', isAr ? 'المبيعات' : 'Sales'],
    ['orders', isAr ? 'الطلبات' : 'Orders'],
    ['products', isAr ? 'الأكثر مبيعاً' : 'Best Sellers'],
    ['customers', isAr ? 'العملاء' : 'Customers'],
    ['inventory', isAr ? 'المخزون' : 'Inventory'],
    ['payments', isAr ? 'طرق الدفع' : 'Payments'],
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
            {isAr ? 'التقارير والتحليلات' : 'Reports & Analytics'}
          </h1>
          <p className="text-xs text-zinc-500">
            {isAr
              ? 'فلتر أداء المتجر حسب الفترة الزمنية وصدّر البيانات بصيغة CSV.'
              : 'Filter business metrics by date range and export live CSV spreadsheets.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            disabled={activeRows.length === 0}
            onClick={downloadCsv}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-40 shrink-0"
            style={{ backgroundColor: 'var(--brand-accent)' }}
          >
            <Download className="w-4 h-4" />
            <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Filters & Report Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl bg-white border border-zinc-200">
        <div className="overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 w-max">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  tab === key ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 text-xs">
          <input
            type="date"
            aria-label={isAr ? 'من تاريخ' : 'From date'}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full sm:w-auto h-9 px-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900"
          />
          <input
            type="date"
            aria-label={isAr ? 'إلى تاريخ' : 'To date'}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full sm:w-auto h-9 px-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900"
          />
          {(from || to) && (
            <button
              type="button"
              onClick={() => {
                setFrom('');
                setTo('');
              }}
              className="col-span-2 sm:col-span-1 h-9 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 font-semibold cursor-pointer"
            >
              {isAr ? 'مسح التاريخ' : 'Clear'}
            </button>
          )}
        </div>
      </div>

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
    </div>
  );
}
