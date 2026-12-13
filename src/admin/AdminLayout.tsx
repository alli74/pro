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
import type { NotificationItem } from '../types';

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
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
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
  const canViewNotifications = can('overview.view') && can('overview.notifications');

  const loadNotifications = useCallback(async () => {
    if (!canLoadOverviewMeta) {
      setNotifications([]);
      setTotalOrdersCount(0);
      setPendingReviewsCount(0);
      return;
    }
    try {
      const res = await adminFetch<{
        notifications: NotificationItem[];
        kpis?: { totalOrders?: number; newOrders?: number; pendingReviews?: number };
      }>('/api/admin/overview');
      setNotifications(canViewNotifications ? res.notifications || [] : []);
      setTotalOrdersCount(Number(res.kpis?.totalOrders || 0));
      setPendingReviewsCount(Number(res.kpis?.pendingReviews || 0));
    } catch {
      // ignore if user lacks overview permission or transient failure
    }
  }, [adminFetch, canLoadOverviewMeta, canViewNotifications]);

  useEffect(() => {
    void loadNotifications();
  }, [activeMod, loadNotifications]);

  useAdminLiveSync(() => {
    void loadNotifications();
    void refreshAdminSession();
  }, 25000);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markNotificationsRead = async () => {
    if (!canViewNotifications) return;
    try {
      await adminFetch('/api/admin/notifications/read', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      // ignore transient network failure
    }
  };

  const role = adminUser?.role || 'custom';
  const roleLabel = getRoleDisplayName(role, isAr, adminUser?.custom_role_id);
  const currentLabelKey = NAV_ITEMS.find((i) => i.key === activeMod)?.labelKey || 'adminOverview';

  const handleNotificationClick = (n: NotificationItem) => {
    setNotifOpen(false);
    const link = (n.link || '').trim();
    if (link.startsWith('/admin/')) {
      const seg = link.slice('/admin/'.length).split('/')[0] as AdminModuleKey;
      if (NAV_ITEMS.some((i) => i.key === seg) && canAccessModule(seg)) {
        selectModule(seg);
        return;
      }
    }
    if (n.type === 'new_review' && canAccessModule('reviews')) {
      selectModule('reviews');
    } else if (n.type === 'low_stock' && canAccessModule('inventory')) {
      selectModule('inventory');
    } else if (canAccessModule('orders')) {
      selectModule('orders');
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
    <div className="flex flex-col h-full bg-white border-e border-neutral-200">
      <div className="h-16 px-5 border-b border-neutral-200 flex items-center justify-between">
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
          aria-label="Close menu"
          className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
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
                  className={`min-w-[20px] h-5 px-1.5 rounded-md text-[10px] font-bold tabular-nums flex items-center justify-center ${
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

      <div className="p-3 border-t border-neutral-200 space-y-1">
        <button
          type="button"
          onClick={() => {
            void refreshStore();
            navigate('/');
          }}
          className="w-full min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-[#111111] cursor-pointer"
        >
          <ExternalLink className="w-4 h-4" />
          <span>{t('adminViewStore')}</span>
        </button>
        <button
          type="button"
          onClick={logoutAdmin}
          className="w-full min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('adminSignOut')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#111111] flex overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-[82vw] max-w-[300px] h-full z-10 shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 backdrop-blur border-b border-neutral-200 px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer shrink-0"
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
              className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t('langSwitchBtn')}</span>
            </button>

            {/* Notifications (shown only when user has notification permission) */}
            {canViewNotifications && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label={t('adminNotifications')}
                  className="relative w-9 h-9 rounded-lg border border-neutral-200 bg-white flex items-center justify-center text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-md bg-[#EC4858] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                    <div className="fixed sm:absolute top-16 sm:top-full sm:mt-2 inset-x-3 sm:inset-x-auto sm:end-0 sm:w-80 bg-white border border-neutral-200 rounded-xl shadow-xl p-3 z-50">
                      <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                        <span className="text-xs font-bold text-[#111111]">{t('adminNotifications')}</span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markNotificationsRead}
                            className="text-[11px] font-semibold text-neutral-500 hover:text-[#111111] cursor-pointer"
                          >
                            {t('adminMarkAllRead')}
                          </button>
                        )}
                      </div>
                      <div className="max-h-64 overflow-y-auto divide-y divide-neutral-100">
                        {notifications.length === 0 ? (
                          <p className="py-6 text-center text-xs text-neutral-500">{t('adminNoNotifications')}</p>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleNotificationClick(n)}
                              className="w-full text-start py-2.5 px-1.5 rounded-lg hover:bg-neutral-50 transition-colors text-xs cursor-pointer"
                            >
                              <p className={`font-semibold ${n.is_read ? 'text-neutral-500' : 'text-[#111111]'}`}>
                                {n.title}
                              </p>
                              <p className="text-neutral-500 mt-0.5">{n.message}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Staff Badge */}
            <div className="hidden sm:flex items-center gap-2 ps-2 border-s border-neutral-200">
              <div className="text-end">
                <p className="text-xs font-semibold text-[#111111] leading-none">{adminUser?.name}</p>
                <p className="text-[11px] text-neutral-500 mt-0.5">{roleLabel}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile 1-Tap Module Quick Strip */}
        <div className="lg:hidden bg-white border-b border-neutral-200 px-3 py-2 overflow-x-auto no-scrollbar no-print">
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
                  onClick={() => selectModule(item.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#111111] text-white shadow-xs'
                      : 'bg-neutral-100 text-neutral-600'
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
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto min-w-0">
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
