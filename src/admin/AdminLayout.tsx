import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  ExternalLink,
  FileText,
  FolderTree,
  Globe,
  LayoutDashboard,
  LayoutTemplate,
  Lock,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Truck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { TranslationKey } from '../i18n';
import {
  useAdminApi,
  useAdminLiveSync,
  useAdminPermissions,
  type AdminModuleKey,
} from './adminApi';
import { getRoleDisplayName } from '../lib/rbac';
import { extractOrderNumberFromNotification } from '../lib/notificationUtils';
import { AdminNotificationsPanel } from './AdminNotificationsPanel';
import type { AdminNotificationsResponse, NotificationItem } from '../types';

const AdminOverview = lazy(() => import('./AdminOverview').then((m) => ({ default: m.AdminOverview })));
const AdminProducts = lazy(() => import('./AdminProducts').then((m) => ({ default: m.AdminProducts })));
const AdminCategories = lazy(() => import('./AdminCategories').then((m) => ({ default: m.AdminCategories })));
const AdminOrders = lazy(() => import('./AdminOrders').then((m) => ({ default: m.AdminOrders })));
const AdminTracking = lazy(() => import('./AdminTracking').then((m) => ({ default: m.AdminTracking })));
const AdminCustomers = lazy(() => import('./AdminCustomers').then((m) => ({ default: m.AdminCustomers })));
const AdminInventory = lazy(() => import('./AdminInventory').then((m) => ({ default: m.AdminInventory })));
const AdminHomepageBuilder = lazy(() => import('./AdminHomepageBuilder').then((m) => ({ default: m.AdminHomepageBuilder })));
const AdminCmsPages = lazy(() => import('./AdminCmsPages').then((m) => ({ default: m.AdminCmsPages })));
const AdminCoupons = lazy(() => import('./AdminCoupons').then((m) => ({ default: m.AdminCoupons })));
const AdminSettings = lazy(() => import('./AdminSettings').then((m) => ({ default: m.AdminSettings })));
const AdminUsers = lazy(() => import('./AdminUsers').then((m) => ({ default: m.AdminUsers })));
const AdminReports = lazy(() => import('./AdminReports').then((m) => ({ default: m.AdminReports })));
const AdminFinance = lazy(() => import('./AdminFinance').then((m) => ({ default: m.AdminFinance })));
const AdminReviews = lazy(() => import('./AdminReviews').then((m) => ({ default: m.AdminReviews })));

const NAV_ITEMS: Array<{ key: AdminModuleKey; labelKey: TranslationKey; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', labelKey: 'adminOverview', icon: LayoutDashboard },
  { key: 'orders', labelKey: 'adminOrders', icon: ShoppingCart },
  { key: 'tracking', labelKey: 'adminTracking', icon: Truck },
  { key: 'finance', labelKey: 'adminFinance', icon: Wallet },
  { key: 'products', labelKey: 'adminProducts', icon: Package },
  { key: 'reviews', labelKey: 'adminReviews', icon: Star },
  { key: 'categories', labelKey: 'adminCategories', icon: FolderTree },
  { key: 'inventory', labelKey: 'adminInventory', icon: Boxes },
  { key: 'customers', labelKey: 'adminCustomers', icon: Users },
  { key: 'coupons', labelKey: 'adminCoupons', icon: Tag },
  { key: 'homepage', labelKey: 'adminHomepage', icon: LayoutTemplate },
  { key: 'cms', labelKey: 'adminCms', icon: FileText },
  { key: 'reports', labelKey: 'adminReports', icon: BarChart3 },
  { key: 'settings', labelKey: 'adminSettings', icon: Settings },
  { key: 'users', labelKey: 'adminUsers', icon: UserCog },
];

export function AdminLayout() {
  const {
    adminUser,
    logoutAdmin,
    refreshAdminSession,
    navigate,
    refreshStore,
    route,
    settings,
    toggleLang,
    lang,
    t,
    showToast,
  } = useStore();
  const { adminFetch } = useAdminApi();
  const { can, canAccessModule } = useAdminPermissions();
  const isAr = lang === 'ar';

  const resolveModuleFromRoute = (r: string): AdminModuleKey => {
    const clean = r.split('?')[0];
    if (clean.startsWith('/admin/')) {
      const seg = clean.slice('/admin/'.length) as AdminModuleKey;
      if (NAV_ITEMS.some((i) => i.key === seg)) return seg;
    }
    return 'overview';
  };

  const [activeMod, setActiveMod] = useState<AdminModuleKey>(() => resolveModuleFromRoute(route));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mobileQuickStripRef = React.useRef<HTMLDivElement | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifCounts, setNotifCounts] = useState<AdminNotificationsResponse['counts']>({
    all: 0,
    unread: 0,
    orders: 0,
    inventory: 0,
    reviews: 0,
    other: 0,
  });
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [totalOrdersCount, setTotalOrdersCount] = useState(0);
  const [pendingReviewsCount, setPendingReviewsCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const permittedNav = useMemo(
    () => NAV_ITEMS.filter((item) => canAccessModule(item.key)),
    [canAccessModule]
  );

  const selectModule = useCallback(
    (mod: AdminModuleKey) => {
      setActiveMod(mod);
      const targetPath = mod === 'overview' ? '/admin' : `/admin/${mod}`;
      if (route.split('?')[0] !== targetPath) {
        navigate(targetPath);
      }
    },
    [navigate, route]
  );

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  useEffect(() => {
    void refreshAdminSession();
  }, [refreshAdminSession]);

  // Lock body scroll and support Escape key when mobile sidebar drawer is open
  useEffect(() => {
    if (!sidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sidebarOpen]);

  // Keep active tab scrolled into view inside the mobile quick-access strip
  useEffect(() => {
    const strip = mobileQuickStripRef.current;
    if (!strip) return;
    const activeBtn = strip.querySelector<HTMLButtonElement>(`[data-admin-tab="${activeMod}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeMod]);

  useEffect(() => {
    const nextMod = resolveModuleFromRoute(route);
    const cleanRoute = route.split('?')[0];
    // If user lands on /admin root without overview.view, open their first permitted module automatically
    if (cleanRoute === '/admin' && !canAccessModule('overview') && permittedNav.length > 0) {
      const firstAllowed = permittedNav[0].key;
      setActiveMod(firstAllowed);
      navigate(`/admin/${firstAllowed}`);
      return;
    }
    setActiveMod((prev) => (prev === nextMod ? prev : nextMod));
  }, [route, canAccessModule, permittedNav, navigate]);

  const canLoadOverviewMeta = can('overview.view');
  const canViewNotifications = can('overview.notifications');

  const applyNotifResponse = useCallback((res: AdminNotificationsResponse) => {
    const list = Array.isArray(res.notifications) ? res.notifications : [];
    setNotifications(list);
    if (res.counts) {
      setNotifCounts(res.counts);
    } else {
      const unread = list.filter((n) => !n.is_read).length;
      setNotifCounts({
        all: list.length,
        unread,
        orders: 0,
        inventory: 0,
        reviews: 0,
        other: 0,
      });
    }
  }, []);

  const loadNotificationsOnly = useCallback(
    async (showSpinner = false) => {
      if (!canViewNotifications) {
        setNotifications([]);
        setNotifCounts({ all: 0, unread: 0, orders: 0, inventory: 0, reviews: 0, other: 0 });
        return;
      }
      if (showSpinner) setNotifLoading(true);
      try {
        const res = await adminFetch<AdminNotificationsResponse>('/api/admin/notifications');
        applyNotifResponse(res);
      } catch {
        // ignore transient network failure
      } finally {
        if (showSpinner) setNotifLoading(false);
      }
    },
    [adminFetch, applyNotifResponse, canViewNotifications]
  );

  const loadHeaderMeta = useCallback(async () => {
    const tasks: Array<Promise<void>> = [];
    if (canViewNotifications) {
      tasks.push(loadNotificationsOnly(false));
    } else {
      setNotifications([]);
      setNotifCounts({ all: 0, unread: 0, orders: 0, inventory: 0, reviews: 0, other: 0 });
    }
    if (canLoadOverviewMeta) {
      tasks.push(
        adminFetch<{
          kpis?: { totalOrders?: number; newOrders?: number; pendingReviews?: number };
        }>('/api/admin/overview')
          .then((res) => {
            setTotalOrdersCount(Number(res.kpis?.totalOrders || 0));
            setPendingReviewsCount(Number(res.kpis?.pendingReviews || 0));
          })
          .catch(() => {
            // ignore transient failure
          })
      );
    } else {
      setTotalOrdersCount(0);
      setPendingReviewsCount(0);
    }
    await Promise.all(tasks);
  }, [adminFetch, canLoadOverviewMeta, canViewNotifications, loadNotificationsOnly]);

  useEffect(() => {
    void loadHeaderMeta();
  }, [activeMod, loadHeaderMeta]);

  useAdminLiveSync(() => {
    void loadHeaderMeta();
    void refreshAdminSession();
  }, 25000);

  const unreadCount = notifCounts.unread;

  const handleToggleNotifPanel = () => {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next) void loadNotificationsOnly(true);
      return next;
    });
  };

  const handleMarkAllRead = async (category?: 'all' | 'orders' | 'inventory' | 'reviews') => {
    if (!canViewNotifications || notifBusy) return;
    setNotifBusy(true);
    try {
      const res = await adminFetch<AdminNotificationsResponse>('/api/admin/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ category: category || 'all', isRead: true }),
      });
      applyNotifResponse(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر تحديث الإشعارات.' : 'Failed to update notifications.', 'error');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleToggleSingleRead = async (n: NotificationItem) => {
    if (!canViewNotifications || notifBusy) return;
    setNotifBusy(true);
    try {
      const res = await adminFetch<AdminNotificationsResponse>('/api/admin/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ id: n.id, isRead: !n.is_read }),
      });
      applyNotifResponse(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر تحديث حالة الإشعار.' : 'Failed to update notification.', 'error');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleDeleteNotification = async (id: number) => {
    if (!canViewNotifications || notifBusy) return;
    setNotifBusy(true);
    try {
      const res = await adminFetch<AdminNotificationsResponse>(`/api/admin/notifications/${id}`, {
        method: 'DELETE',
      });
      applyNotifResponse(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر حذف الإشعار.' : 'Failed to delete notification.', 'error');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleClearNotifications = async (scope: 'read' | 'all') => {
    if (!canViewNotifications || notifBusy) return;
    setNotifBusy(true);
    try {
      const res = await adminFetch<AdminNotificationsResponse>(
        `/api/admin/notifications?scope=${encodeURIComponent(scope)}`,
        { method: 'DELETE' }
      );
      applyNotifResponse(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isAr ? 'تعذر مسح الإشعارات.' : 'Failed to clear notifications.', 'error');
    } finally {
      setNotifBusy(false);
    }
  };

  const role = adminUser?.role || 'custom';
  const roleLabel = getRoleDisplayName(role, isAr, adminUser?.custom_role_id);
  const currentLabelKey = NAV_ITEMS.find((i) => i.key === activeMod)?.labelKey || 'adminOverview';

  const handleNotificationClick = (n: NotificationItem) => {
    setNotifOpen(false);
    if (!n.is_read && canViewNotifications) {
      // Optimistically mark single notification read and sync with server
      setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, is_read: 1 } : item)));
      setNotifCounts((prev) => ({ ...prev, unread: Math.max(0, prev.unread - 1) }));
      void adminFetch<AdminNotificationsResponse>('/api/admin/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ id: n.id, isRead: true }),
      })
        .then(applyNotifResponse)
        .catch(() => {
          // non-fatal
        });
    }

    const link = (n.link || '').trim();
    if (link.startsWith('/admin/')) {
      const [pathPart] = link.split('?');
      const seg = pathPart.slice('/admin/'.length).split('/')[0] as AdminModuleKey;
      if (NAV_ITEMS.some((i) => i.key === seg) && canAccessModule(seg)) {
        setActiveMod(seg);
        if (seg === 'orders' && !link.includes('order=')) {
          const ordNum = extractOrderNumberFromNotification(n);
          navigate(ordNum ? `/admin/orders?order=${encodeURIComponent(ordNum)}` : link);
        } else {
          navigate(link);
        }
        return;
      }
    }
    if (n.type === 'new_review' && canAccessModule('reviews')) {
      selectModule('reviews');
    } else if (n.type === 'low_stock' && canAccessModule('inventory')) {
      selectModule('inventory');
    } else if (canAccessModule('orders')) {
      const ordNum = extractOrderNumberFromNotification(n);
      setActiveMod('orders');
      navigate(ordNum ? `/admin/orders?order=${encodeURIComponent(ordNum)}` : '/admin/orders');
    }
  };

  const renderRestrictedView = () => {
    const firstAllowed = permittedNav[0];
    return (
      <div className="max-w-lg mx-auto my-12 bg-white border border-neutral-200 rounded-2xl p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-neutral-100 border border-neutral-200 text-neutral-600 mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-bold text-[#111111]">
            {isAr ? 'الوصول مقيد حسب الصلاحيات' : 'Access Restricted'}
          </h2>
          <p className="text-xs text-neutral-600 leading-relaxed">
            {isAr
              ? 'حسابك لا يمتلك صلاحية الدخول إلى هذا القسم. تواصل مع المدير العام إذا كنت بحاجة إلى توسيع صلاحياتك.'
              : 'Your account does not have permission to view this workspace. Contact a Super Admin if you need access.'}
          </p>
        </div>
        {firstAllowed ? (
          <button
            type="button"
            onClick={() => selectModule(firstAllowed.key)}
            className="inline-flex items-center justify-center px-5 h-10 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            {isAr ? `الانتقال إلى ${t(firstAllowed.labelKey)}` : `Go to ${t(firstAllowed.labelKey)}`}
          </button>
        ) : (
          <button
            type="button"
            onClick={logoutAdmin}
            className="inline-flex items-center justify-center px-5 h-10 rounded-lg border border-neutral-300 text-neutral-700 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
          >
            {t('adminSignOut')}
          </button>
        )}
      </div>
    );
  };

  const renderModule = () => {
    if (!canAccessModule(activeMod)) {
      return renderRestrictedView();
    }
    switch (activeMod) {
      case 'overview':
        return <AdminOverview onNavigateModule={selectModule} />;
      case 'products':
        return <AdminProducts />;
      case 'reviews':
        return <AdminReviews />;
      case 'categories':
        return <AdminCategories />;
      case 'orders':
        return <AdminOrders />;
      case 'tracking':
        return <AdminTracking />;
      case 'finance':
        return <AdminFinance />;
      case 'customers':
        return <AdminCustomers />;
      case 'inventory':
        return <AdminInventory />;
      case 'homepage':
        return <AdminHomepageBuilder />;
      case 'cms':
        return <AdminCmsPages />;
      case 'coupons':
        return <AdminCoupons />;
      case 'settings':
        return <AdminSettings />;
      case 'users':
        return <AdminUsers />;
      case 'reports':
        return <AdminReports />;
      default:
        return renderRestrictedView();
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-e border-neutral-200 pt-safe">
      <div className="h-14 sm:h-16 px-4 xl:px-5 border-b border-neutral-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={settings?.general.logoUrl || '/assets/aistudio/image_e5ac2ea5.png'}
            alt="2b SAYS"
            className="w-8 h-10 rounded-lg bg-[#F3F0EE] object-contain ring-1 ring-neutral-200 shrink-0"
          />
          <div className="min-w-0">
            <span className="font-display font-bold text-base text-[#111111] block leading-none truncate">
              {settings?.general.storeName || '2b SAYS'}
            </span>
            <span className="text-[11px] text-neutral-500 block mt-0.5 truncate">{t('adminSub')}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label={isAr ? 'إغلاق القائمة' : 'Close menu'}
          className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Mobile Staff Identity Card (since top-bar staff info is compact on phones) */}
      {adminUser && (
        <div className="lg:hidden px-4 py-3 border-b border-neutral-100 bg-neutral-50/70 shrink-0">
          <p className="text-xs font-bold text-[#111111] truncate">{adminUser.name}</p>
          <p className="text-[11px] text-neutral-500 truncate mt-0.5">{roleLabel}</p>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto p-3 space-y-1 overscroll-contain">
        {permittedNav.map((item) => {
          const Icon = item.icon;
          const isActive = activeMod === item.key;
          const badgeCount =
            item.key === 'orders'
              ? totalOrdersCount
              : item.key === 'reviews'
              ? pendingReviewsCount
              : 0;
          const showBadge = badgeCount > 0;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                selectModule(item.key);
                setSidebarOpen(false);
              }}
              className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#111111] text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-[#111111]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t(item.labelKey)}</span>
              </span>
              {showBadge && (
                <span
                  className={`min-w-[20px] h-5 px-1.5 rounded-md text-[10px] font-bold tabular-nums flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-[#EC4858] text-white' : 'bg-[#FFF1F2] text-[#EC4858]'
                  }`}
                >
                  {badgeCount.toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 pb-safe-lg border-t border-neutral-200 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            void refreshStore(true);
            navigate('/');
          }}
          className="w-full min-h-[44px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-[#111111] cursor-pointer"
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('adminViewStore')}</span>
        </button>
        <button
          type="button"
          onClick={logoutAdmin}
          className="w-full min-h-[44px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('adminSignOut')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-shell min-h-[100dvh] bg-[#F7F8FA] text-[#111111] flex overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 xl:w-64 shrink-0 sticky top-0 h-[100dvh] no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-[84vw] max-w-[310px] h-[100dvh] z-10 shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 backdrop-blur border-b border-neutral-200 px-2.5 min-[375px]:px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 pt-safe no-print">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={isAr ? 'فتح القائمة' : 'Open menu'}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-neutral-500 min-w-0">
              <span className="hidden sm:inline shrink-0">{settings?.general.storeName || '2b SAYS'}</span>
              <span className="hidden sm:inline shrink-0">/</span>
              <span className="font-display font-bold text-sm sm:text-xs text-[#111111] truncate">
                {t(currentLabelKey)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t('langSwitchAria')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] sm:min-h-[36px] rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{t('langSwitchBtn')}</span>
            </button>

            {/* Notifications (shown only when user has notification permission) */}
            {canViewNotifications && (
              <div className="relative">
                <button
                  type="button"
                  onClick={handleToggleNotifPanel}
                  aria-label={t('adminNotifications')}
                  aria-expanded={notifOpen}
                  className={`relative w-10 h-10 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    notifOpen
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-md bg-[#EC4858] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                <AdminNotificationsPanel
                  open={notifOpen}
                  onClose={() => setNotifOpen(false)}
                  lang={lang}
                  notifications={notifications}
                  counts={notifCounts}
                  loading={notifLoading}
                  busyAction={notifBusy}
                  canOrders={canAccessModule('orders')}
                  canInventory={canAccessModule('inventory') || canAccessModule('products')}
                  canReviews={canAccessModule('reviews')}
                  onRefresh={() => void loadNotificationsOnly(true)}
                  onSelectNotification={handleNotificationClick}
                  onToggleRead={(item) => void handleToggleSingleRead(item)}
                  onMarkAllRead={(cat) => void handleMarkAllRead(cat)}
                  onDeleteOne={(id) => void handleDeleteNotification(id)}
                  onClearScope={(scope) => void handleClearNotifications(scope)}
                />
              </div>
            )}

            {/* Staff Badge */}
            <div className="hidden sm:flex items-center gap-2 ps-2 border-s border-neutral-200 max-w-[180px]">
              <div className="text-end min-w-0">
                <p className="text-xs font-semibold text-[#111111] leading-none truncate">{adminUser?.name}</p>
                <p className="text-[11px] text-neutral-500 mt-0.5 truncate">{roleLabel}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile 1-Tap Module Quick Strip */}
        <div
          ref={mobileQuickStripRef}
          className="lg:hidden hide-on-short-landscape bg-white border-b border-neutral-200 px-2.5 min-[375px]:px-3 py-2 overflow-x-auto no-scrollbar no-print"
        >
          <div className="flex items-center gap-1.5 w-max">
            {permittedNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeMod === item.key;
              const badgeCount =
                item.key === 'orders'
                  ? totalOrdersCount
                  : item.key === 'reviews'
                  ? pendingReviewsCount
                  : 0;
              const showBadge = badgeCount > 0;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-admin-tab={item.key}
                  onClick={() => selectModule(item.key)}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#111111] text-white shadow-xs'
                      : 'bg-neutral-100 text-neutral-600 hover:text-[#111111]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t(item.labelKey)}</span>
                  {showBadge && (
                    <span className="min-w-[16px] h-4 px-1 rounded-md bg-[#EC4858] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                      {badgeCount.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Module Viewport */}
        <main className="flex-1 p-3 min-[375px]:p-4 sm:p-6 xl:p-8 pb-safe-lg max-w-[1520px] w-full mx-auto min-w-0">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-20 text-xs font-semibold text-neutral-500">
                <span className="inline-block w-4 h-4 rounded-full border-2 border-neutral-300 border-t-[#111111] animate-spin me-2.5" />
                {isAr ? 'جاري تحميل القسم...' : 'Loading module...'}
              </div>
            }
          >
            {renderModule()}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
