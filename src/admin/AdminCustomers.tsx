import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  MessageCircle,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { getOrderStatusLabel, translateServerError } from '../i18n';
import type { Customer, CustomerSegment } from '../types';

export function AdminCustomers() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const { showToast, lang, t } = useStore();
  const isAr = lang === 'ar';
  const canPii = can('customers.pii');
  const canSpend = can('customers.spend_metrics');
  const canEdit = can('customers.edit');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'vip' | 'returns' | 'blacklist'>('all');

  const [selected, setSelected] = useState<Customer | null>(null);
  const [draftSegment, setDraftSegment] = useState<CustomerSegment>('normal');
  const [draftNote, setDraftNote] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
        setCustomers(await adminFetch<Customer[]>(`/api/admin/customers${qs}`));
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : isAr ? 'تعذر تحميل العملاء.' : 'Failed to load customers.',
            'error'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adminFetch, search, showToast, isAr]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useAdminLiveSync(() => {
    void load(true);
  });

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (segmentFilter === 'vip') return c.segment === 'vip';
      if (segmentFilter === 'blacklist') return c.segment === 'blacklist';
      if (segmentFilter === 'returns') return Number(c.returned_orders_count || 0) > 0;
      return true;
    });
  }, [customers, segmentFilter]);

  const counts = useMemo(
    () => ({
      all: customers.length,
      vip: customers.filter((c) => c.segment === 'vip').length,
      returns: customers.filter((c) => Number(c.returned_orders_count || 0) > 0).length,
      blacklist: customers.filter((c) => c.segment === 'blacklist').length,
    }),
    [customers]
  );

  const openProfile = async (id: number) => {
    try {
      const full = await adminFetch<Customer>(`/api/admin/customers/${id}`);
      setSelected(full);
      setDraftSegment(full.segment || 'normal');
      setDraftNote(full.customer_note || '');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isAr ? 'تعذر تحميل ملف العميل.' : 'Unable to load customer profile.',
        'error'
      );
    }
  };

  const handleSaveCustomerProfile = async () => {
    if (!selected || savingProfile) return;
    setSavingProfile(true);
    try {
      const updated = await adminFetch<Customer>(`/api/admin/customers/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          segment: draftSegment,
          customer_note: draftNote.trim(),
        }),
      });
      setSelected(updated);
      setDraftSegment(updated.segment || 'normal');
      setDraftNote(updated.customer_note || '');
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === updated.id
            ? {
                ...c,
                segment: updated.segment,
                customer_note: updated.customer_note,
                returned_orders_count: updated.returned_orders_count,
              }
            : c
        )
      );
      showToast(isAr ? 'تم حفظ تصنيف وملاحظة العميل بنجاح.' : 'Customer tag & note saved.');
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('errors.saveFailed'),
        'error'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const hasUnsavedCustomerChanges = Boolean(
    selected &&
      (draftSegment !== (selected.segment || 'normal') ||
        draftNote.trim() !== (selected.customer_note || '').trim())
  );

  const toWhatsappUrl = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    if (!digits) return '';
    const normalized = digits.startsWith('0') ? `2${digits}` : digits;
    return `https://wa.me/${normalized}`;
  };

  const currencyLabel = isAr ? 'ج.م' : 'EGP';

  const renderBadges = (c: Customer) => (
    <span className="inline-flex items-center gap-1 flex-wrap">
      {c.segment === 'vip' && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
          <Crown className="w-2.5 h-2.5" />
          VIP
        </span>
      )}
      {c.segment === 'blacklist' && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[10px] font-bold">
          <ShieldAlert className="w-2.5 h-2.5" />
          {isAr ? 'محظور' : 'Blacklist'}
        </span>
      )}
      {Number(c.returned_orders_count || 0) > 0 && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
          <AlertTriangle className="w-2.5 h-2.5" />
          {isAr ? `مرتجعات (${c.returned_orders_count})` : `Returns (${c.returned_orders_count})`}
        </span>
      )}
    </span>
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
            {isAr ? 'العملاء، الـ VIP وسجل المرتجعات' : 'Customers, VIP & Returns Registry'}
          </h1>
          <p className="text-xs text-zinc-500">
            {isAr
              ? 'صنّف عملاءك (VIP / قائمة سوداء) وتابع سجل المرتجعات والتنبيهات التلقائية في صفحة الطلبات.'
              : 'Tag VIP or Blacklist customers and monitor return history with automatic order alerts.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث العملاء' : 'Refresh'}</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', ar: `الكل (${counts.all})`, en: `All (${counts.all})` },
              { id: 'vip', ar: `👑 VIP (${counts.vip})`, en: `👑 VIP (${counts.vip})` },
              { id: 'returns', ar: `⚠️ مرتجعات (${counts.returns})`, en: `⚠️ Returns (${counts.returns})` },
              { id: 'blacklist', ar: `🚫 محظورين (${counts.blacklist})`, en: `🚫 Blacklist (${counts.blacklist})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSegmentFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                segmentFilter === tab.id
                  ? 'bg-[#111111] text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              {isAr ? tab.ar : tab.en}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'ابحث بالاسم أو الهاتف أو واتساب...' : 'Search by name, phone, or WhatsApp...'}
            className="w-full h-10 sm:h-9 ps-9 pe-3 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-950 focus:outline-none"
          />
        </div>
      </div>

      {/* Mobile Customer Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
            {isAr ? 'جارٍ تحميل العملاء...' : 'Loading customers...'}
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white border border-zinc-200 text-xs text-zinc-500">
            {isAr ? 'لا يوجد عملاء مطابقون لهذا الفلتر.' : 'No customers match this filter.'}
          </div>
        ) : (
          filteredCustomers.map((c) => (
            <div key={c.id} className="p-3.5 rounded-xl bg-white border border-zinc-200 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="font-display font-bold text-sm text-zinc-950 truncate">{c.full_name}</p>
                    {renderBadges(c)}
                  </div>
                  {canPii ? (
                    <a href={`tel:${c.phone}`} dir="ltr" className="tabular-nums text-zinc-500 hover:underline inline-block">
                      {c.phone}
                    </a>
                  ) : (
                    <span dir="ltr" className="tabular-nums text-zinc-400 inline-block">
                      {c.phone}
                    </span>
                  )}
                  <p className="text-[11px] text-zinc-500">
                    {c.city}، {c.governorate}
                  </p>
                </div>
                <div className="text-end shrink-0 tabular-nums">
                  {canSpend && typeof c.total_spent === 'number' && (
                    <p className="font-extrabold text-sm text-zinc-950">
                      {c.total_spent.toLocaleString()} {currencyLabel}
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-500">
                    {c.orders_count} {isAr ? 'طلب' : 'order(s)'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => void openProfile(c.id)}
                  className="flex-1 min-h-[42px] rounded-lg bg-zinc-950 text-white font-bold cursor-pointer"
                >
                  {canEdit ? (isAr ? 'إدارة الملف والتصنيف' : 'Manage Profile') : isAr ? 'عرض الملف' : 'View Profile'}
                </button>
                {canPii && toWhatsappUrl(c.whatsapp || c.phone) && (
                  <a
                    href={toWhatsappUrl(c.whatsapp || c.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-3 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Customers Table */}
      <div className="hidden md:block rounded-xl bg-white border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
              <tr>
                <th className="p-3.5 text-start">{isAr ? 'العميل والتصنيف' : 'Customer & Tag'}</th>
                <th className="p-3.5 text-start">{isAr ? 'الهاتف' : 'Phone'}</th>
                <th className="p-3.5 text-start">{isAr ? 'المدينة' : 'City'}</th>
                <th className="p-3.5 text-end">{isAr ? 'الطلبات' : 'Orders'}</th>
                <th className="p-3.5 text-end">{isAr ? 'المرتجعات' : 'Returns'}</th>
                {canSpend && <th className="p-3.5 text-end">{isAr ? 'إجمالي الإنفاق' : 'Total Spent'}</th>}
                <th className="p-3.5 text-start">{isAr ? 'آخر طلب' : 'Last Order'}</th>
                <th className="p-3.5 text-end">{isAr ? 'الملف' : 'Profile'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-zinc-500">
                    {isAr ? 'جارٍ تحميل العملاء...' : 'Loading customers...'}
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-zinc-500">
                    {isAr ? 'لا يوجد عملاء مطابقون لهذا الفلتر.' : 'No customers match this filter.'}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50">
                    <td className="p-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-zinc-950">{c.full_name}</span>
                        {renderBadges(c)}
                      </div>
                      {c.customer_note && (
                        <p className="text-[11px] text-zinc-500 mt-0.5 truncate max-w-[260px]">{c.customer_note}</p>
                      )}
                    </td>
                    <td className="p-3.5 tabular-nums text-zinc-600" dir="ltr">
                      {c.phone}
                    </td>
                    <td className="p-3.5 text-zinc-600">
                      {c.city}، {c.governorate}
                    </td>
                    <td className="p-3.5 text-end tabular-nums font-semibold text-zinc-900">
                      {c.orders_count}
                    </td>
                    <td className="p-3.5 text-end tabular-nums font-bold">
                      <span className={Number(c.returned_orders_count || 0) > 0 ? 'text-rose-600' : 'text-zinc-400'}>
                        {Number(c.returned_orders_count || 0)}
                      </span>
                    </td>
                    {canSpend && (
                      <td className="p-3.5 text-end tabular-nums font-bold text-zinc-950">
                        {typeof c.total_spent === 'number' ? `${c.total_spent.toLocaleString()} ${currencyLabel}` : '—'}
                      </td>
                    )}
                    <td className="p-3.5 font-mono text-zinc-500">
                      {c.last_order_at ? c.last_order_at.slice(0, 10) : '-'}
                    </td>
                    <td className="p-3.5 text-end">
                      <button
                        type="button"
                        onClick={() => void openProfile(c.id)}
                        className="px-2.5 py-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer font-semibold"
                      >
                        {isAr ? 'إدارة الملف' : 'Manage'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Profile + VIP/Blacklist Management Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-2xl max-h-[92dvh] bg-white border border-zinc-200 rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                <User className="w-5 h-5 text-zinc-700 shrink-0" />
                <h2 className="font-display text-lg font-bold text-zinc-950 truncate">{selected.full_name}</h2>
                {renderBadges(selected)}
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={t('aria.close')}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 pb-safe-lg sm:pb-6 overflow-y-auto overscroll-contain space-y-5 text-xs">
              <div className="grid sm:grid-cols-3 gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
                <div>
                  <p className="text-zinc-500">{isAr ? 'التواصل' : 'Contact'}</p>
                  <p className="font-semibold text-zinc-950 mt-0.5 tabular-nums" dir="ltr">
                    {selected.phone}
                  </p>
                  <p className="text-zinc-500 tabular-nums" dir="ltr">
                    WA: {selected.whatsapp || selected.phone}
                  </p>
                  {canPii && toWhatsappUrl(selected.whatsapp || selected.phone) && (
                    <a
                      href={toWhatsappUrl(selected.whatsapp || selected.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-1.5 text-emerald-600 font-semibold hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{isAr ? 'مراسلة عبر واتساب' : 'Message on WhatsApp'}</span>
                    </a>
                  )}
                </div>
                <div>
                  <p className="text-zinc-500">{isAr ? 'العنوان' : 'Address'}</p>
                  <p className="text-zinc-900 mt-0.5">{selected.address}</p>
                  <p className="text-zinc-500">
                    {selected.city}، {selected.governorate}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">
                    {canSpend ? (isAr ? 'إجمالي الإنفاق' : 'Lifetime Spend') : isAr ? 'نشاط الطلبات' : 'Order Activity'}
                  </p>
                  {canSpend && typeof selected.total_spent === 'number' && (
                    <p className="font-display text-lg font-bold text-zinc-950 tabular-nums mt-0.5">
                      {selected.total_spent.toLocaleString()} {currencyLabel}
                    </p>
                  )}
                  <p className="text-zinc-500 tabular-nums mt-1">
                    {selected.orders_count} {isAr ? 'طلب مكتمل/نشط' : 'active'} ·{' '}
                    <span className={Number(selected.returned_orders_count || 0) > 0 ? 'text-rose-600 font-bold' : ''}>
                      {Number(selected.returned_orders_count || 0)} {isAr ? 'مرتجع/ملغي' : 'returned'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Segment & Note Editor — Only when user holds customers.edit */}
              {canEdit && (
              <div className="p-4 rounded-xl border border-zinc-200 space-y-3 bg-white">
                <p className="font-display font-bold text-sm text-zinc-950">
                  {isAr ? 'تصنيف العميل والملاحظات الداخلية' : 'Customer Tag & Internal Note'}
                </p>
                <div className="grid sm:grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'normal', ar: 'عميل عادي', en: 'Normal Customer' },
                      { value: 'vip', ar: '👑 عميل VIP مميز', en: '👑 VIP Customer' },
                      { value: 'blacklist', ar: '🚫 قائمة سوداء (Blacklist)', en: '🚫 Blacklist' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDraftSegment(opt.value)}
                      className={`h-10 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                        draftSegment === opt.value
                          ? opt.value === 'blacklist'
                            ? 'bg-red-600 border-red-600 text-white'
                            : opt.value === 'vip'
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : 'bg-[#111111] border-[#111111] text-white'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {isAr ? opt.ar : opt.en}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                    {isAr ? 'ملاحظة داخلية (تظهر كتنبيه تلقائي في الطلبات)' : 'Internal Note (Shown as alert in Orders)'}
                  </label>
                  <textarea
                    rows={2}
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    placeholder={
                      isAr
                        ? 'مثال: يفضل الدفع الكامل مقدماً / رفض الاستلام سابقاً / عميل دائم...'
                        : 'e.g. Require full prepayment / Repeat VIP buyer...'
                    }
                    className="w-full p-2.5 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-zinc-500">
                    {hasUnsavedCustomerChanges
                      ? isAr
                        ? 'توجد تعديلات غير محفوظة'
                        : 'Unsaved changes'
                      : isAr
                      ? 'تم الحفظ'
                      : 'Saved'}
                  </span>
                  <button
                    type="button"
                    disabled={savingProfile || !hasUnsavedCustomerChanges}
                    onClick={() => void handleSaveCustomerProfile()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:h-9 rounded-lg bg-[#111111] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingProfile ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التصنيف والملاحظة' : 'Save Tag & Note'}</span>
                  </button>
                </div>
              </div>
              )}

              <div>
                <h3 className="font-display text-sm font-bold text-zinc-950 mb-2">
                  {isAr ? 'سجل الطلبات' : 'Order History'}
                </h3>
                <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl">
                  {selected.orders?.map((o) => (
                    <div key={o.id} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-zinc-950">{o.order_number}</p>
                        <p className="text-zinc-500 truncate">
                          {getOrderStatusLabel(o.order_status, lang)} · {o.created_at.slice(0, 10)}
                        </p>
                      </div>
                      {canSpend && typeof o.total_amount === 'number' && (
                        <span className="font-bold tabular-nums text-zinc-950 shrink-0">
                          {o.total_amount.toLocaleString()} {currencyLabel}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
