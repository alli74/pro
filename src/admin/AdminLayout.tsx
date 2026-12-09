import React, { useCallback, useEffect, useState } from 'react';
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
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Tag,
  Truck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { TranslationKey } from '../i18n';
import { canAccessModule, useAdminApi, useAdminLiveSync, type AdminModuleKey } from './adminApi';
import { AdminOverview } from './AdminOverview';
import { AdminProducts } from './AdminProducts';
import { AdminCategories } from './AdminCategories';
import { AdminOrders } from './AdminOrders';
import { AdminTracking } from './AdminTracking';
import { AdminCustomers } from './AdminCustomers';
import { AdminInventory } from './AdminInventory';
import { AdminHomepageBuilder } from './AdminHomepageBuilder';
import { AdminCmsPages } from './AdminCmsPages';
import { AdminCoupons } from './AdminCoupons';
import { AdminSettings } from './AdminSettings';
import { AdminUsers } from './AdminUsers';
import { AdminReports } from './AdminReports';
import { AdminFinance } from './AdminFinance';
import type { AdminRole, NotificationItem } from '../types';

const NAV_ITEMS: Array<{ key: AdminModuleKey; labelKey: TranslationKey; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', labelKey: 'adminOverview', icon: LayoutDashboard },
  { key: 'orders', labelKey: 'adminOrders', icon: ShoppingCart },
  { key: 'tracking', labelKey: 'adminTracking', icon: Truck },
  { key: 'finance', labelKey: 'adminFinance', icon: Wallet },
  { key: 'products', labelKey: 'adminProducts', icon: Package },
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

function getRoleLabel(role: AdminRole, isAr: boolean): string {
  if (!isAr) return role.replace(/_/g, ' ');
  switch (role) {
    case 'super_admin':
      return 'المدير العام';
    case 'admin':
      return 'مشرف المتجر';
    case 'order_manager':
      return 'مدير الطلبات';
    case 'product_manager':
      return 'مدير المنتجات';
    default:
      return role;
  }
}

export function AdminLayout() {
  const { adminUser, logoutAdmin, navigate, refreshStore, route, settings, toggleLang, lang, t } = useStore();
  const { adminFetch } = useAdminApi();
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
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const selectModule = (mod: AdminModuleKey) => {
    setActiveMod(mod);
    const targetPath = mod === 'overview' ? '/admin' : `/admin/${mod}`;
    if (route.split('?')[0] !== targetPath) {
      navigate(targetPath);
    }
  };

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  useEffect(() => {
    const nextMod = resolveModuleFromRoute(route);
    setActiveMod((prev) => (prev === nextMod ? prev : nextMod));
  }, [route]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await adminFetch<{
        notifications: NotificationItem[];
        kpis?: { newOrders?: number };
      }>('/api/admin/overview');
      setNotifications(res.notifications || []);
      setPendingOrdersCount(Number(res.kpis?.newOrders || 0));
    } catch {
      // ignore if user lacks overview permission
    }
  }, [adminFetch]);

  useEffect(() => {
    void loadNotifications();
  }, [activeMod, loadNotifications]);

  useAdminLiveSync(() => {
    void loadNotifications();
  }, 8000);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markNotificationsRead = async () => {
    try {
      await adminFetch('/api/admin/notifications/read', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      // ignore transient network failure
    }
  };

  const role = adminUser?.role || 'admin';
  const permittedNav = NAV_ITEMS.filter((item) => canAccessModule(role, item.key));
  const currentLabelKey = NAV_ITEMS.find((i) => i.key === activeMod)?.labelKey || 'adminOverview';

  const handleNotificationClick = (n: NotificationItem) => {
    setNotifOpen(false);
    const link = (n.link || '').trim();
    if (link.startsWith('/admin/')) {
      const seg = link.slice('/admin/'.length).split('/')[0] as AdminModuleKey;
      if (NAV_ITEMS.some((i) => i.key === seg) && canAccessModule(role, seg)) {
        selectModule(seg);
        return;
      }
    }
    if (n.type === 'low_stock' && canAccessModule(role, 'inventory')) {
      selectModule('inventory');
    } else if (canAccessModule(role, 'orders')) {
      selectModule('orders');
    }
  };

  const renderModule = () => {
    if (!canAccessModule(role, activeMod)) {
      return <AdminOverview onNavigateModule={selectModule} />;
    }
    switch (activeMod) {
      case 'overview':
        return <AdminOverview onNavigateModule={selectModule} />;
      case 'products':
        return <AdminProducts />;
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
        return <AdminOverview onNavigateModule={selectModule} />;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-e border-neutral-200">
      <div className="h-16 px-5 border-b border-neutral-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={settings?.general.logoUrl || '/assets/aistudio/photo_2026-12-07_15-35-39_a1e933b1.jpg'}
            alt="bimmypo"
            className="w-8 h-8 rounded-lg bg-black object-cover shrink-0"
          />
          <div className="min-w-0">
            <span className="font-display font-bold text-base text-[#111111] block leading-none truncate">
              {settings?.general.storeName || 'bimmypo'}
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
          const showBadge = item.key === 'orders' && pendingOrdersCount > 0;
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
                  className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold tabular-nums flex items-center justify-center ${
                    isActive ? 'bg-[#EC4858] text-white' : 'bg-[#FFF1F2] text-[#EC4858]'
                  }`}
                >
                  {pendingOrdersCount}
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
              <span className="hidden sm:inline shrink-0">{settings?.general.storeName || 'bimmypo'}</span>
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

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={t('adminNotifications')}
                className="relative w-9 h-9 rounded-lg border border-neutral-200 bg-white flex items-center justify-center text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-[#EC4858] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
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

            {/* Staff Badge */}
            <div className="hidden sm:flex items-center gap-2 ps-2 border-s border-neutral-200">
              <div className="text-end">
                <p className="text-xs font-semibold text-[#111111] leading-none">{adminUser?.name}</p>
                <p className="text-[11px] text-neutral-500 capitalize mt-0.5">{getRoleLabel(role, isAr)}</p>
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
              const showBadge = item.key === 'orders' && pendingOrdersCount > 0;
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
                    <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#EC4858] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                      {pendingOrdersCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Module Viewport */}
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto min-w-0">
          {renderModule()}
        </main>
      </div>
    </div>
  );
}
