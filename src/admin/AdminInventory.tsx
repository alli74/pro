import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, RefreshCw, X } from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from '../components/ResilientImage';
import type { InventoryLog } from '../types';

interface InventoryProductRow {
  id: number;
  name: string;
  sku: string;
  main_image: string;
  stock_quantity: number;
  low_stock_threshold: number;
  cost_price?: number;
  status: string;
  category_name: string | null;
}

export function AdminInventory() {
  const { adminFetch } = useAdminApi();
  const { can, canAny } = useAdminPermissions();
  const { showToast, refreshStore, lang } = useStore();
  const isAr = lang === 'ar';
  const canAdjust = can('inventory.adjust');
  const canViewValuation = canAny(['inventory.valuation', 'products.view_cost']);
  const [products, setProducts] = useState<InventoryProductRow[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState<InventoryProductRow | null>(null);
  const [newStock, setNewStock] = useState(0);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [reason, setReason] = useState('Stock Restock');

  const load = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const data = await adminFetch<{ products: InventoryProductRow[]; logs: InventoryLog[] }>(
          '/api/admin/inventory'
        );
        setProducts(data.products);
        setLogs(data.logs);
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : isAr ? 'تعذر تحميل المخزون.' : 'Failed to load inventory.',
            'error'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adminFetch, showToast, isAr]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useAdminLiveSync(() => {
    void load(true);
  });

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting || saving) return;
    if (!Number.isFinite(newStock) || newStock < 0) {
      showToast(isAr ? 'أدخل كمية مخزون صحيحة (0 فأكثر).' : 'Enter a valid stock quantity (0 or more).', 'error');
      return;
    }
    if (!Number.isFinite(lowStockThreshold) || lowStockThreshold < 0) {
      showToast(isAr ? 'أدخل حد تنبيه صحيح (0 فأكثر).' : 'Enter a valid alert threshold (0 or more).', 'error');
      return;
    }
    if (!reason.trim()) {
      showToast(isAr ? 'يرجى كتابة سبب تعديل المخزون.' : 'Please enter a reason for the stock adjustment.', 'error');
      return;
    }
    setSaving(true);
    try {
      await adminFetch('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          productId: adjusting.id,
          newStock: Math.floor(newStock),
          lowStockThreshold: Math.floor(lowStockThreshold),
          reason: reason.trim(),
        }),
      });
      showToast(isAr ? `تم تحديث مخزون ${adjusting.sku}.` : `Stock updated for ${adjusting.sku}.`);
      setAdjusting(null);
      await load(true);
      await refreshStore(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isAr ? 'تعذر تعديل المخزون.' : 'Failed to adjust stock.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const getStockState = (p: InventoryProductRow) => {
    if (p.stock_quantity <= 0) {
      return {
        key: 'out',
        label: isAr ? 'نفد المخزون' : 'Out of Stock',
        badge: 'bg-red-100 text-red-700',
        text: 'text-red-600',
      };
    }
    if (p.stock_quantity <= p.low_stock_threshold) {
      return {
        key: 'low',
        label: isAr ? 'مخزون منخفض' : 'Low Stock',
        badge: 'bg-amber-100 text-amber-700',
        text: 'text-amber-600',
      };
    }
    return {
      key: 'ok',
      label: isAr ? 'متوفر' : 'Healthy',
      badge: 'bg-emerald-100 text-emerald-700',
      text: 'text-emerald-600',
    };
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
            {isAr ? 'إدارة المخزون' : 'Inventory Control'}
          </h1>
          <p className="text-xs text-zinc-500">
            {isAr
              ? 'راقب الكميات المتاحة وعدّل حدود التنبيه وتابع حركات الخصم التلقائي مع الطلبات.'
              : 'Monitor stock thresholds, adjust unit counts, and review automatic order-linked stock movements.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 px-3.5 min-h-[40px] sm:min-h-[38px] rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث المخزون' : 'Refresh'}</span>
        </button>
      </div>

      {/* Mobile Inventory Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
            {isAr ? 'جارٍ تحميل المخزون...' : 'Loading inventory...'}
          </div>
        ) : products.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
            {isAr ? 'لا توجد منتجات في المخزون.' : 'No products found in inventory.'}
          </div>
        ) : (
          products.map((p) => {
            const state = getStockState(p);
            return (
              <div
                key={p.id}
                className="p-3.5 rounded-xl bg-white border border-zinc-200 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                    <ResilientImage src={p.main_image} alt={p.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-zinc-950 truncate">{p.name}</p>
                    <p className="text-[11px] font-mono text-zinc-500 truncate">
                      {p.sku} · {p.category_name || '-'}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${state.badge}`}>
                    {state.label}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 text-xs tabular-nums">
                  <div>
                    <span className="text-zinc-500">{isAr ? 'المتوفر: ' : 'Stock: '}</span>
                    <strong className="text-zinc-950">{p.stock_quantity}</strong>
                    <span className="text-zinc-400 ms-2">
                      ({isAr ? 'تنبيه ≤' : 'Alert ≤'} {p.low_stock_threshold})
                    </span>
                  </div>
                  {canAdjust && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdjusting(p);
                        setNewStock(p.stock_quantity);
                        setLowStockThreshold(p.low_stock_threshold ?? 5);
                        setReason(isAr ? 'إعادة تزويد المخزون' : 'Stock Restock');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-lg bg-zinc-950 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{isAr ? 'تعديل' : 'Adjust'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Inventory Table */}
      <div className="hidden md:block rounded-xl bg-white border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
              <tr>
                <th className="p-3.5 text-start">{isAr ? 'المنتج' : 'Product'}</th>
                <th className="p-3.5 text-start">SKU</th>
                <th className="p-3.5 text-start">{isAr ? 'القسم' : 'Category'}</th>
                <th className="p-3.5 text-end">{isAr ? 'الكمية المتاحة' : 'Available Stock'}</th>
                <th className="p-3.5 text-end">{isAr ? 'حد التنبيه' : 'Alert Threshold'}</th>
                {canViewValuation && (
                  <th className="p-3.5 text-end">{isAr ? 'قيمة المخزون (التكلفة)' : 'Stock Valuation'}</th>
                )}
                <th className="p-3.5 text-start">{isAr ? 'الحالة' : 'State'}</th>
                {canAdjust && <th className="p-3.5 text-end">{isAr ? 'تعديل' : 'Adjust'}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={6 + (canViewValuation ? 1 : 0) + (canAdjust ? 1 : 0)} className="p-8 text-center text-zinc-500">
                    {isAr ? 'جارٍ تحميل المخزون...' : 'Loading inventory...'}
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={6 + (canViewValuation ? 1 : 0) + (canAdjust ? 1 : 0)} className="p-8 text-center text-zinc-500">
                    {isAr ? 'لا توجد منتجات في المخزون.' : 'No products found in inventory.'}
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const state = getStockState(p);
                  return (
                    <tr key={p.id} className="hover:bg-zinc-50">
                      <td className="p-3.5 flex items-center gap-3">
                        <div className="w-9 h-9 rounded bg-zinc-100 overflow-hidden shrink-0">
                          <ResilientImage src={p.main_image} alt={p.name} className="w-full h-full object-cover" />
                        </div>
                        <span className="font-semibold text-zinc-950">{p.name}</span>
                      </td>
                      <td className="p-3.5 font-mono text-zinc-500">{p.sku}</td>
                      <td className="p-3.5 text-zinc-600">{p.category_name || '-'}</td>
                      <td className="p-3.5 text-end font-bold tabular-nums text-zinc-950">
                        {p.stock_quantity}
                      </td>
                      <td className="p-3.5 text-end tabular-nums text-zinc-500">{p.low_stock_threshold}</td>
                      {canViewValuation && (
                        <td className="p-3.5 text-end tabular-nums font-semibold text-zinc-800">
                          {typeof p.cost_price === 'number'
                            ? `${(p.cost_price * p.stock_quantity).toLocaleString()} ${isAr ? 'ج.م' : 'EGP'}`
                            : '—'}
                        </td>
                      )}
                      <td className="p-3.5">
                        <span className={`font-semibold ${state.text}`}>{state.label}</span>
                      </td>
                      {canAdjust && (
                        <td className="p-3.5 text-end">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjusting(p);
                              setNewStock(p.stock_quantity);
                              setLowStockThreshold(p.low_stock_threshold ?? 5);
                              setReason(isAr ? 'إعادة تزويد المخزون' : 'Stock Restock');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>{isAr ? 'تعديل' : 'Adjust'}</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Movement Log */}
      <div className="p-4 sm:p-6 rounded-xl bg-white border border-zinc-200">
        <h2 className="font-display text-base font-bold text-zinc-950 mb-4">
          {isAr ? 'سجل حركات المخزون' : 'Stock Movement History'}
        </h2>
        {logs.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4">
            {isAr
              ? 'لم يتم تسجيل تعديلات أو خصومات مخزون بعد.'
              : 'No stock adjustments or order deductions recorded yet.'}
          </p>
        ) : (
          <>
            <div className="md:hidden space-y-2.5">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="p-3 rounded-xl border border-zinc-200 bg-zinc-50/50 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-950 truncate">{l.product_name}</span>
                    <span
                      dir="ltr"
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        l.change_amount < 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {l.change_amount > 0 ? `+${l.change_amount}` : l.change_amount} → {l.new_stock}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span className="truncate">{l.reason}</span>
                    <span className="font-mono shrink-0">{l.created_at.slice(0, 10)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-zinc-200 text-zinc-500">
                  <tr>
                    <th className="py-2 pe-3 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                    <th className="py-2 pe-3 text-start">{isAr ? 'المنتج' : 'Product'}</th>
                    <th className="py-2 pe-3 text-end">{isAr ? 'التغيير' : 'Change'}</th>
                    <th className="py-2 pe-3 text-end">{isAr ? 'الرصيد الجديد' : 'New Stock'}</th>
                    <th className="py-2 pe-3 text-start">{isAr ? 'السبب' : 'Reason'}</th>
                    <th className="py-2 text-start">{isAr ? 'المرجع' : 'Reference'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pe-3 font-mono text-zinc-500">{l.created_at.slice(0, 16)}</td>
                      <td className="py-2.5 pe-3 font-medium text-zinc-900">
                        {l.product_name} <span className="font-mono text-zinc-400">({l.product_sku})</span>
                      </td>
                      <td
                        dir="ltr"
                        className={`py-2.5 pe-3 text-end font-mono font-bold tabular-nums ${
                          l.change_amount < 0 ? 'text-red-600' : 'text-emerald-600'
                        }`}
                      >
                        {l.change_amount > 0 ? `+${l.change_amount}` : l.change_amount}
                      </td>
                      <td className="py-2.5 pe-3 text-end tabular-nums text-zinc-800">{l.new_stock}</td>
                      <td className="py-2.5 pe-3 text-zinc-600">{l.reason}</td>
                      <td className="py-2.5 font-mono text-zinc-500">{l.reference_id || l.actor_name || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {adjusting && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleAdjust}
            noValidate
            className="w-full max-w-sm max-h-[92dvh] overflow-y-auto bg-white border border-zinc-200 rounded-t-2xl sm:rounded-2xl p-4 sm:p-6 pb-safe-lg space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-zinc-950">
                {isAr ? 'تعديل المخزون' : 'Adjust Stock'}
              </h3>
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-zinc-500">
              {adjusting.name} ({adjusting.sku}) · {isAr ? 'الحالي:' : 'Current:'}{' '}
              <strong>{adjusting.stock_quantity}</strong>
            </p>
            <div className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  {isAr ? 'الكمية الجديدة' : 'New Stock Quantity'}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={newStock}
                  onChange={(e) => setNewStock(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-sm tabular-nums text-zinc-950"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  {isAr ? 'حد التنبيه' : 'Alert Threshold'}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-sm tabular-nums text-zinc-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                {isAr ? 'السبب' : 'Reason'}
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-sm text-zinc-950"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="flex-1 sm:flex-none px-4 min-h-[44px] sm:min-h-[40px] rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-none px-4 min-h-[44px] sm:min-h-[40px] rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {saving ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : isAr ? 'حفظ المخزون' : 'Save Stock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
