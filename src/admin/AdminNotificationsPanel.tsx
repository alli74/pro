import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CreditCard,
  MailOpen,
  RefreshCw,
  ShoppingBag,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatRelativeNotificationTime,
  getNotificationCategory,
  getNotificationTimeBucket,
  localizeNotification,
  type NotificationTimeBucket,
} from '../lib/notificationUtils';
import type { AdminNotificationsResponse, NotificationItem } from '../types';

type FilterTab = 'all' | 'unread' | 'orders' | 'inventory' | 'reviews';

interface AdminNotificationsPanelProps {
  open: boolean;
  onClose: () => void;
  lang: 'ar' | 'en';
  notifications: NotificationItem[];
  counts: AdminNotificationsResponse['counts'];
  loading: boolean;
  busyAction: boolean;
  canOrders: boolean;
  canInventory: boolean;
  canReviews: boolean;
  onRefresh: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onToggleRead: (item: NotificationItem) => void;
  onMarkAllRead: (category?: 'all' | 'orders' | 'inventory' | 'reviews') => void;
  onDeleteOne: (id: number) => void;
  onClearScope: (scope: 'read' | 'all') => void;
}

const BUCKET_ORDER: NotificationTimeBucket[] = ['today', 'yesterday', 'earlier'];

export function AdminNotificationsPanel({
  open,
  onClose,
  lang,
  notifications,
  counts,
  loading,
  busyAction,
  canOrders,
  canInventory,
  canReviews,
  onRefresh,
  onSelectNotification,
  onToggleRead,
  onMarkAllRead,
  onDeleteOne,
  onClearScope,
}: AdminNotificationsPanelProps) {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClearAll(false);
      return;
    }
    const isMobileViewport = window.matchMedia('(max-width: 639px)').matches;
    const prevOverflow = document.body.style.overflow;
    if (isMobileViewport) {
      document.body.style.overflow = 'hidden';
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (isMobileViewport) {
        document.body.style.overflow = prevOverflow;
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const tabs = useMemo(() => {
    const list: Array<{ key: FilterTab; label: string; count: number }> = [
      { key: 'all', label: isAr ? 'الكل' : 'All', count: counts.all },
      { key: 'unread', label: isAr ? 'غير مقروء' : 'Unread', count: counts.unread },
    ];
    if (canOrders || counts.orders > 0) {
      list.push({ key: 'orders', label: isAr ? 'الطلبات' : 'Orders', count: counts.orders });
    }
    if (canInventory || counts.inventory > 0) {
      list.push({ key: 'inventory', label: isAr ? 'المخزون' : 'Stock', count: counts.inventory });
    }
    if (canReviews || counts.reviews > 0) {
      list.push({ key: 'reviews', label: isAr ? 'التقييمات' : 'Reviews', count: counts.reviews });
    }
    return list;
  }, [canInventory, canOrders, canReviews, counts, isAr]);

  const filtered = useMemo(() => {
    if (activeTab === 'all') return notifications;
    if (activeTab === 'unread') return notifications.filter((n) => !n.is_read);
    return notifications.filter((n) => getNotificationCategory(n.type, n.link) === activeTab);
  }, [activeTab, notifications]);

  const grouped = useMemo(() => {
    const map: Record<NotificationTimeBucket, NotificationItem[]> = {
      today: [],
      yesterday: [],
      earlier: [],
    };
    for (const item of filtered) {
      const bucket = getNotificationTimeBucket(item.created_at);
      map[bucket].push(item);
    }
    return BUCKET_ORDER.map((bucket) => ({
      bucket,
      items: map[bucket],
    })).filter((g) => g.items.length > 0);
  }, [filtered]);

  const readCount = Math.max(0, counts.all - counts.unread);
  const filteredUnreadCount = useMemo(() => filtered.filter((n) => !n.is_read).length, [filtered]);

  if (!open) return null;

  const bucketLabel = (b: NotificationTimeBucket): string => {
    if (b === 'today') return isAr ? 'اليوم' : 'Today';
    if (b === 'yesterday') return isAr ? 'أمس' : 'Yesterday';
    return isAr ? 'أقدم' : 'Earlier';
  };

  const getVisualMeta = (item: NotificationItem) => {
    const type = String(item.type || '').toLowerCase();
    const cat = getNotificationCategory(item.type, item.link);
    if (type === 'payment_proof_resubmitted') {
      return {
        icon: CreditCard,
        iconBoxClass: 'bg-rose-50 text-[#EC4858] border-rose-200',
        actionLabel: isAr ? 'مراجعة الإيصال' : 'Review proof',
      };
    }
    if (cat === 'orders') {
      return {
        icon: ShoppingBag,
        iconBoxClass: 'bg-neutral-100 text-[#111111] border-neutral-200',
        actionLabel: isAr ? 'فتح الطلب' : 'Open order',
      };
    }
    if (cat === 'inventory') {
      return {
        icon: AlertTriangle,
        iconBoxClass: 'bg-amber-50 text-amber-700 border-amber-200',
        actionLabel: isAr ? 'فحص المخزون' : 'Check stock',
      };
    }
    if (cat === 'reviews') {
      return {
        icon: Star,
        iconBoxClass: 'bg-sky-50 text-sky-700 border-sky-200',
        actionLabel: isAr ? 'مراجعة التقييم' : 'Review rating',
      };
    }
    return {
      icon: Bell,
      iconBoxClass: 'bg-neutral-100 text-neutral-700 border-neutral-200',
      actionLabel: isAr ? 'عرض التفاصيل' : 'View details',
    };
  };

  const NavArrow = isAr ? ArrowUpLeft : ArrowUpRight;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/15 sm:bg-transparent" onClick={onClose} />
      <section
        role="dialog"
        aria-label={isAr ? 'مركز الإشعارات' : 'Notifications center'}
        className="fixed sm:absolute top-14 sm:top-full sm:mt-2 inset-x-2.5 min-[375px]:inset-x-3 sm:inset-x-auto sm:end-0 sm:w-[420px] max-h-[calc(100dvh-4.5rem)] bg-white border border-neutral-200 rounded-xl shadow-xl z-50 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-neutral-200 flex items-center justify-between gap-2 bg-white shrink-0">
          <div className="min-w-0 flex items-center gap-2">
            <h2 className="font-display text-sm font-bold text-[#111111] truncate">
              {isAr ? 'الإشعارات' : 'Notifications'}
            </h2>
            <span className="text-[11px] font-semibold text-neutral-500 tabular-nums truncate">
              {counts.unread > 0
                ? isAr
                  ? `· ${counts.unread} غير مقروء`
                  : `· ${counts.unread} unread`
                : isAr
                ? '· الكل مقروء'
                : '· All caught up'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading || busyAction}
              title={isAr ? 'تحديث الإشعارات' : 'Refresh notifications'}
              aria-label={isAr ? 'تحديث الإشعارات' : 'Refresh notifications'}
              className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg border border-neutral-200 bg-white text-neutral-600 hover:text-[#111111] hover:bg-neutral-50 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {filteredUnreadCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onMarkAllRead(
                    activeTab === 'orders' || activeTab === 'inventory' || activeTab === 'reviews'
                      ? activeTab
                      : 'all'
                  )
                }
                disabled={busyAction}
                title={isAr ? 'تحديد الكل كمقروء' : 'Mark all as read'}
                aria-label={isAr ? 'تحديد الكل كمقروء' : 'Mark all as read'}
                className="h-9 sm:h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:text-[#111111] hover:bg-neutral-50 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isAr ? 'تحديد كمقروء' : 'Mark read'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg text-neutral-500 hover:text-[#111111] hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-3 pt-2 pb-0 border-b border-neutral-200 bg-neutral-50/70 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative px-2.5 pb-2.5 pt-1.5 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'text-[#111111]'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded ${
                      isActive
                        ? tab.key === 'unread' && tab.count > 0
                          ? 'bg-[#EC4858] text-white'
                          : 'bg-[#111111] text-white'
                        : 'bg-neutral-200/80 text-neutral-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                  {isActive && (
                    <span className="absolute inset-x-1 bottom-0 h-0.5 bg-[#111111] rounded-full" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notification Feed */}
        <div className="max-h-[min(62dvh,440px)] overflow-y-auto overscroll-contain bg-white flex-1">
          {loading && notifications.length === 0 ? (
            <div className="p-4 space-y-3">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="flex items-start gap-3 animate-pulse">
                  <div className="w-9 h-9 rounded-lg bg-neutral-100 shrink-0" />
                  <div className="flex-1 space-y-2 pt-0.5">
                    <div className="h-3 bg-neutral-100 rounded w-3/5" />
                    <div className="h-2.5 bg-neutral-100 rounded w-11/12" />
                    <div className="h-2 bg-neutral-100 rounded w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : grouped.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200 text-neutral-400 mx-auto flex items-center justify-center">
                <BellOff className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-[#111111]">
                {activeTab === 'unread'
                  ? isAr
                    ? 'لا توجد إشعارات غير مقروءة'
                    : 'No unread notifications'
                  : isAr
                  ? 'لا توجد إشعارات في هذا القسم'
                  : 'No notifications in this section'}
              </p>
              <p className="text-[11px] text-neutral-500 leading-relaxed max-w-[260px] mx-auto">
                {isAr
                  ? 'أي طلبات جديدة أو تنبيهات مخزون أو تقييمات فعّالة ستظهر هنا فورًا.'
                  : 'Active new orders, stock alerts, and pending reviews will appear here automatically.'}
              </p>
            </div>
          ) : (
            <div>
              {grouped.map((group) => (
                <div key={group.bucket}>
                  <div className="sticky top-0 z-10 px-4 py-1.5 bg-neutral-50/95 backdrop-blur-xs border-y border-neutral-100 text-[10px] font-bold uppercase tracking-wider text-neutral-500 flex items-center justify-between">
                    <span>{bucketLabel(group.bucket)}</span>
                    <span className="tabular-nums">{group.items.length}</span>
                  </div>
                  <div className="divide-y divide-neutral-100">
                    {group.items.map((item) => {
                      const localized = localizeNotification(item, lang);
                      const meta = getVisualMeta(item);
                      const Icon = meta.icon;
                      const isUnread = !item.is_read;
                      const relTime = formatRelativeNotificationTime(item.created_at, lang);

                      return (
                        <div
                          key={item.id}
                          className={`group relative px-4 py-3 transition-colors ${
                            isUnread ? 'bg-neutral-50/60 hover:bg-neutral-100/70' : 'bg-white hover:bg-neutral-50/80'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {/* Type Icon */}
                            <button
                              type="button"
                              onClick={() => onSelectNotification(item)}
                              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 cursor-pointer ${meta.iconBoxClass}`}
                              aria-label={localized.title}
                            >
                              <Icon className="w-4 h-4" />
                            </button>

                            {/* Main Body */}
                            <button
                              type="button"
                              onClick={() => onSelectNotification(item)}
                              className="flex-1 min-w-0 text-start cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isUnread && (
                                    <span
                                      className="w-2 h-2 rounded-full bg-[#EC4858] shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <p
                                    className={`text-xs truncate ${
                                      isUnread
                                        ? 'font-bold text-[#111111]'
                                        : 'font-semibold text-neutral-600'
                                    }`}
                                  >
                                    {localized.title}
                                  </p>
                                </div>
                                {relTime && (
                                  <span className="text-[10px] font-medium text-neutral-400 tabular-nums shrink-0">
                                    {relTime}
                                  </span>
                                )}
                              </div>

                              <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed line-clamp-2">
                                {localized.message}
                              </p>

                              <div className="mt-1.5 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {localized.referenceCode && (
                                    <span className="font-mono text-[10px] font-semibold text-neutral-500 bg-neutral-100 border border-neutral-200/80 px-1.5 py-0.5 rounded tabular-nums truncate">
                                      {localized.referenceCode}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-neutral-500 group-hover:text-[#111111] transition-colors">
                                    <span>{meta.actionLabel}</span>
                                    <NavArrow className="w-3 h-3" />
                                  </span>
                                </div>
                              </div>
                            </button>

                            {/* Quick Row Controls */}
                            <div className="flex flex-col items-center gap-1.5 sm:gap-1 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleRead(item);
                                }}
                                disabled={busyAction}
                                title={
                                  isUnread
                                    ? isAr
                                      ? 'تحديد كمقروء'
                                      : 'Mark as read'
                                    : isAr
                                    ? 'تحديد كغير مقروء'
                                    : 'Mark as unread'
                                }
                                aria-label={
                                  isUnread
                                    ? isAr
                                      ? 'تحديد كمقروء'
                                      : 'Mark as read'
                                    : isAr
                                    ? 'تحديد كغير مقروء'
                                    : 'Mark as unread'
                                }
                                className="w-8 h-8 sm:w-7 sm:h-7 rounded-md border border-neutral-200 bg-white text-neutral-500 hover:text-[#111111] hover:border-neutral-300 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                {isUnread ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <MailOpen className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteOne(item.id);
                                }}
                                disabled={busyAction}
                                title={isAr ? 'حذف الإشعار' : 'Delete notification'}
                                aria-label={isAr ? 'حذف الإشعار' : 'Delete notification'}
                                className="w-8 h-8 sm:w-7 sm:h-7 rounded-md border border-neutral-200 bg-white text-neutral-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {counts.all > 0 && (
          <div className="px-4 py-2.5 pb-safe border-t border-neutral-200 bg-neutral-50/80 flex items-center justify-between gap-2 shrink-0">
            {confirmClearAll ? (
              <div className="w-full flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-red-700">
                  {isAr ? 'تأكيد مسح جميع الإشعارات؟' : 'Clear all notifications?'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    disabled={busyAction}
                    className="h-7 px-2.5 rounded-md border border-neutral-300 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearAll(false);
                      onClearScope('all');
                    }}
                    disabled={busyAction}
                    className="h-7 px-2.5 rounded-md bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                  >
                    {isAr ? 'مسح الكل' : 'Confirm'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onClearScope('read')}
                  disabled={busyAction || readCount === 0}
                  className="text-[11px] font-semibold text-neutral-600 hover:text-[#111111] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {isAr
                    ? `مسح المقروء (${readCount})`
                    : `Clear read (${readCount})`}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  disabled={busyAction}
                  className="text-[11px] font-semibold text-neutral-500 hover:text-red-600 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {isAr ? 'مسح الكل' : 'Clear all'}
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}
