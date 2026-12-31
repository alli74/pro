import React, { useEffect, useState } from 'react';
import { ExternalLink, Lock, Save, Trash2, Upload } from 'lucide-react';
import { isConflictError, useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { formatDateTime, getGovernorateLabel, translateServerError } from '../i18n';
import type { StoreSettings } from '../types';
import { normalizeSocialUrl, safeExternalHref, safeImageSrc, type SocialPlatform } from '../utils/urlSafety';

type SettingsTab = 'general' | 'payment' | 'shipping' | 'appearance' | 'seo' | 'newsletter';

export function AdminSettings() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const canViewSettings = can('settings.view');
  const canEditSettings = can('settings.edit');
  const canPaymentConfig = can('settings.payment_config');
  const canViewNewsletter = can('newsletter.view');
  const canDeleteNewsletter = can('newsletter.delete');
  const canAccessSettingsTabs = canViewSettings || canEditSettings || canPaymentConfig;
  const { showToast, refreshStore, lang, t } = useStore();
  const isAr = lang === 'ar';
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [subscribers, setSubscribers] = useState<Array<{ id: number; email: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<SettingsTab>(canAccessSettingsTabs ? 'general' : 'newsletter');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingSubId, setDeletingSubId] = useState<number | null>(null);
  const [newGovName, setNewGovName] = useState('');
  const [newGovRate, setNewGovRate] = useState('80');
  const settingsSnapshotRef = React.useRef<string>('');
  const settingsRef = React.useRef<StoreSettings | null>(null);
  settingsRef.current = settings;

  const loadSettings = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [s, subs] = await Promise.all([
        canAccessSettingsTabs ? adminFetch<StoreSettings>('/api/admin/settings') : Promise.resolve(null),
        canViewNewsletter
          ? adminFetch<Array<{ id: number; email: string; created_at: string }>>('/api/admin/newsletter')
          : Promise.resolve([]),
      ]);
      if (s && (!silent || JSON.stringify(settingsRef.current) === settingsSnapshotRef.current)) {
        setSettings(s);
        settingsSnapshotRef.current = JSON.stringify(s);
      }
      setSubscribers(subs);
    } catch (err) {
      if (!silent) {
        showToast(
          translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.settings.loadFailed'),
          'error'
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings(false);
  }, [canAccessSettingsTabs, canViewNewsletter, lang]);

  useAdminLiveSync(() => {
    if (!saving && !uploading) {
      void loadSettings(true);
    }
  });

  useEffect(() => {
    if (!canAccessSettingsTabs && canViewNewsletter && tab !== 'newsletter') {
      setTab('newsletter');
    } else if (!canViewNewsletter && tab === 'newsletter' && canAccessSettingsTabs) {
      setTab('general');
    }
  }, [canAccessSettingsTabs, canViewNewsletter, tab]);

  if (loading || (canAccessSettingsTabs && !settings)) {
    return <div className="py-12 text-center text-sm text-zinc-500">{t('admin.settings.loading')}</div>;
  }

  const canSaveActiveTab = tab === 'payment' ? canPaymentConfig : canEditSettings;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || !canSaveActiveTab || saving || uploading) return;

    const payload: Partial<StoreSettings> = {};
    if (canEditSettings) {
      const ig = normalizeSocialUrl(settings.general.instagram, 'instagram');
      if (ig.error) {
        showToast(`Instagram: ${translateServerError(ig.error, lang)}`, 'error');
        return;
      }
      const fb = normalizeSocialUrl(settings.general.facebook, 'facebook');
      if (fb.error) {
        showToast(`Facebook: ${translateServerError(fb.error, lang)}`, 'error');
        return;
      }
      const tt = normalizeSocialUrl(settings.general.tiktok, 'tiktok');
      if (tt.error) {
        showToast(`TikTok: ${translateServerError(tt.error, lang)}`, 'error');
        return;
      }

      const normalizedGeneral = {
        ...settings.general,
        email: settings.general.email.trim(),
        phone: settings.general.phone.trim(),
        whatsapp: settings.general.whatsapp.trim(),
        logoUrl: settings.general.logoUrl.trim(),
        instagram: ig.url,
        facebook: fb.url,
        tiktok: tt.url,
      };

      payload.general = normalizedGeneral;
      payload.shipping = settings.shipping;
      payload.appearance = settings.appearance;
      payload.seo = {
        ...settings.seo,
        ogImage: settings.seo.ogImage.trim(),
      };
    }
    if (canPaymentConfig) {
      payload.payment = {
        whatsappEnabled: settings.payment.whatsappEnabled,
        whatsappNumber: settings.payment.whatsappNumber.trim(),
        instapayEnabled: false,
      } as StoreSettings['payment'];
    }

    setSaving(true);
    try {
      const updated = await adminFetch<StoreSettings>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...payload,
          expected_updated_at: settings.updated_at || undefined,
        }),
      });
      setSettings(updated);
      settingsSnapshotRef.current = JSON.stringify(updated);
      await refreshStore(true);
      showToast(t('admin.settings.saved'));
    } catch (err) {
      if (isConflictError(err)) {
        const currentSettings = (err.payload as { current?: StoreSettings } | undefined)?.current;
        if (currentSettings) {
          setSettings(currentSettings);
          settingsSnapshotRef.current = JSON.stringify(currentSettings);
        } else {
          void loadSettings(false);
        }
        showToast(
          isAr
            ? 'تم تعديل إعدادات المتجر من جهاز آخر. تم تحميل أحدث نسخة لمنع فقدان التعديلات.'
            : 'Store settings were updated from another device. Latest version loaded to prevent overwriting.',
          'error'
        );
      } else {
        showToast(
          translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.settings.saveFailed'),
          'error'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSocialBlur = (platform: SocialPlatform) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const result = normalizeSocialUrl(prev.general[platform], platform);
      if (result.error) return prev;
      if (result.url === prev.general[platform]) return prev;
      return { ...prev, general: { ...prev.general, [platform]: result.url } };
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'logo' | 'og' | 'instapayQr') => {
    const file = e.target.files?.[0];
    if (!file || !settings || uploading) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setSettings((prev) => {
        if (!prev) return prev;
        if (target === 'logo') {
          return { ...prev, general: { ...prev.general, logoUrl: res.url } };
        }
        if (target === 'og') {
          return { ...prev, seo: { ...prev.seo, ogImage: res.url } };
        }
        return { ...prev, payment: { ...prev.payment, instapayQrUrl: res.url } };
      });
      showToast(target === 'og' ? t('admin.settings.ogUploaded') : t('admin.settings.logoUploaded'));
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.settings.uploadFailed'),
        'error'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const deleteSubscriber = async (id: number) => {
    if (deletingSubId !== null) return;
    setDeletingSubId(id);
    try {
      await adminFetch(`/api/admin/newsletter/${id}`, { method: 'DELETE' });
      setSubscribers((prev) => prev.filter((s) => s.id !== id));
      showToast(t('admin.settings.subscriberRemoved'));
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.settings.removeFailed'),
        'error'
      );
    } finally {
      setDeletingSubId(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="admin-page-title font-display font-bold text-zinc-950 dark:text-white">
          {t('admin.settings.title')}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {t('admin.settings.subtitle')}
        </p>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-max">
          {(
            [
              ...(canAccessSettingsTabs
                ? ([
                    ['general', t('admin.settings.tabGeneral')],
                    ['payment', t('admin.settings.tabPayment')],
                    ['shipping', t('admin.settings.tabShipping')],
                    ['appearance', t('admin.settings.tabAppearanceOnly')],
                    ['seo', t('admin.settings.tabSeo')],
                  ] as const)
                : []),
              ...(canViewNewsletter
                ? ([['newsletter', t('admin.settings.newsletterTitle', { count: subscribers.length })]] as const)
                : []),
            ] as ReadonlyArray<readonly [SettingsTab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[38px] ${
                tab === key
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'newsletter' ? (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          {subscribers.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">{t('admin.settings.noSubscribers')}</div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
                {subscribers.map((sub) => (
                  <div key={sub.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-xs text-zinc-950 dark:text-white truncate" dir="ltr">
                        {sub.email}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-500 mt-0.5 tabular-nums">
                        {formatDateTime(sub.created_at, lang)}
                      </p>
                    </div>
                    {canDeleteNewsletter && (
                      <button
                        type="button"
                        onClick={() => deleteSubscriber(sub.id)}
                        disabled={deletingSubId === sub.id}
                        className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0 disabled:opacity-40"
                        aria-label={t('admin.settings.removeGovAria', { name: sub.email })}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="p-3.5 text-start">{t('admin.settings.colEmail')}</th>
                      <th className="p-3.5 text-start">{t('admin.settings.colSubscribedAt')}</th>
                      {canDeleteNewsletter && <th className="p-3.5 text-end">{t('admin.settings.colAction')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {subscribers.map((sub) => (
                      <tr key={sub.id}>
                        <td className="p-3.5 font-medium text-zinc-950 dark:text-white" dir="ltr">
                          {sub.email}
                        </td>
                        <td className="p-3.5 font-mono text-zinc-500 tabular-nums">
                          {formatDateTime(sub.created_at, lang)}
                        </td>
                        {canDeleteNewsletter && (
                          <td className="p-3.5 text-end">
                            <button
                              type="button"
                              onClick={() => deleteSubscriber(sub.id)}
                              disabled={deletingSubId === sub.id}
                              aria-label={t('admin.settings.removeGovAria', { name: sub.email })}
                              className="text-red-600 hover:text-red-500 cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : settings ? (
        <form
          onSubmit={handleSave}
          noValidate
          className="p-4 sm:p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-5 text-xs"
        >
          {tab === 'general' && (
            <fieldset disabled={!canEditSettings} className="grid sm:grid-cols-2 gap-4 min-w-0">
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.storeName')}
                </label>
                <input
                  type="text"
                  value={settings.general.storeName}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, storeName: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.supportEmail')}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={settings.general.email}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, email: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.phoneLabel')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={settings.general.phone}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, phone: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.whatsappNumber')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={settings.general.whatsapp}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      general: { ...settings.general, whatsapp: e.target.value },
                      ...(canPaymentConfig
                        ? { payment: { ...settings.payment, whatsappNumber: e.target.value } }
                        : {}),
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.tagline')}
                </label>
                <input
                  type="text"
                  value={settings.general.tagline}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, tagline: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.logoUrl')}
                </label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  {safeImageSrc(settings.general.logoUrl) && (
                    <img
                      src={safeImageSrc(settings.general.logoUrl)}
                      alt={settings.general.storeName || '2b SAYS'}
                      className="w-10 h-12 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-[#F3F0EE] object-contain shrink-0"
                    />
                  )}
                  <input
                    type="text"
                    dir="ltr"
                    value={settings.general.logoUrl}
                    onChange={(e) => setSettings({ ...settings, general: { ...settings.general, logoUrl: e.target.value } })}
                    className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                  />
                  {canEditSettings && (
                    <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t('common.upload')}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogoUpload(e, 'logo')} />
                    </label>
                  )}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.footerDesc')}
                </label>
                <textarea
                  rows={3}
                  value={settings.general.description}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, description: e.target.value } })}
                  className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300">
                    {t('admin.settings.instagramLabel')}
                  </label>
                  {safeExternalHref(settings.general.instagram) && (
                    <a
                      href={safeExternalHref(settings.general.instagram) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    >
                      <span>{t('admin.settings.openLink')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="url"
                  dir="ltr"
                  placeholder="https://instagram.com/2bsays"
                  value={settings.general.instagram}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, instagram: e.target.value } })}
                  onBlur={() => handleSocialBlur('instagram')}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300">
                    {t('admin.settings.facebookLabel')}
                  </label>
                  {safeExternalHref(settings.general.facebook) && (
                    <a
                      href={safeExternalHref(settings.general.facebook) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    >
                      <span>{t('admin.settings.openLink')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="url"
                  dir="ltr"
                  placeholder="https://facebook.com/2bsays"
                  value={settings.general.facebook}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, facebook: e.target.value } })}
                  onBlur={() => handleSocialBlur('facebook')}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300">
                    {t('admin.settings.tiktokLabel')}
                  </label>
                  {safeExternalHref(settings.general.tiktok) && (
                    <a
                      href={safeExternalHref(settings.general.tiktok) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    >
                      <span>{t('admin.settings.openLink')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="url"
                  dir="ltr"
                  placeholder="https://tiktok.com/@2bsays"
                  value={settings.general.tiktok}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, tiktok: e.target.value } })}
                  onBlur={() => handleSocialBlur('tiktok')}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
                <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {t('admin.settings.socialHint')}
                </p>
              </div>
            </fieldset>
          )}

          {tab === 'payment' && (
            <div className="space-y-4">
              {!canPaymentConfig && (
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300 text-xs font-medium">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>{t('admin.settings.paymentReadOnlyBanner')}</span>
                </div>
              )}
              <fieldset disabled={!canPaymentConfig} className="space-y-6 min-w-0">
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                  <p className="text-xs font-bold text-zinc-950 dark:text-white">
                    {t('admin.settings.paymentBannerTitle')}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {t('admin.settings.paymentBannerDesc')}
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                  <label className="flex items-center gap-2.5 font-semibold text-sm text-zinc-950 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.payment.whatsappEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, payment: { ...settings.payment, whatsappEnabled: e.target.checked } })
                      }
                    />
                    <span>{t('admin.settings.whatsappEnabled')}</span>
                  </label>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.settings.whatsappPayNumber')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settings.payment.whatsappNumber}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          payment: { ...settings.payment, whatsappNumber: e.target.value },
                          ...(canEditSettings ? { general: { ...settings.general, whatsapp: e.target.value } } : {}),
                        })
                      }
                      className="w-full max-w-sm h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                    />
                  </div>
                </div>
              </fieldset>
            </div>
          )}

          {tab === 'shipping' && (
            <fieldset disabled={!canEditSettings} className="space-y-5 min-w-0">
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.settings.defaultShippingCost')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={settings.shipping.defaultCost}
                    onChange={(e) =>
                      setSettings({ ...settings, shipping: { ...settings.shipping, defaultCost: Number(e.target.value) } })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.settings.freeShippingThreshold')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={settings.shipping.freeShippingThreshold}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        shipping: { ...settings.shipping, freeShippingThreshold: Number(e.target.value) },
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.settings.deliveryEstimate')}
                  </label>
                  <input
                    type="text"
                    value={settings.shipping.deliveryEstimate}
                    onChange={(e) =>
                      setSettings({ ...settings, shipping: { ...settings.shipping, deliveryEstimate: e.target.value } })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-zinc-950 dark:text-white">
                      {t('admin.settings.bostaTitle')}
                    </p>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      {t('admin.settings.bostaDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        shipping: {
                          ...settings.shipping,
                          defaultCost: 97,
                          governorateRates: {
                            Cairo: 97,
                            Giza: 97,
                            Alexandria: 102,
                            Qalyubia: 110,
                            Sharqia: 110,
                            Dakahlia: 110,
                            Gharbia: 110,
                            Monufia: 110,
                            Beheira: 110,
                            'Kafr El Sheikh': 110,
                            Damietta: 110,
                            'Port Said': 110,
                            Suez: 110,
                            Ismailia: 110,
                            Fayoum: 124,
                            'Beni Suef': 124,
                            Minya: 124,
                            Assiut: 124,
                            Sohag: 124,
                            Qena: 124,
                            Luxor: 124,
                            Aswan: 124,
                            'Red Sea': 124,
                            Matrouh: 124,
                            'South Sinai': 124,
                            'North Sinai': 124,
                            'New Valley': 124,
                          },
                        },
                      })
                    }
                    className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                  >
                    {t('admin.settings.applyBostaBtn')}
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="font-semibold text-zinc-950 dark:text-white">
                    {t('admin.settings.governorateRatesTitle')}
                  </h3>
                  <div className="grid grid-cols-12 gap-2 w-full sm:w-auto">
                    <input
                      type="text"
                      value={newGovName}
                      onChange={(e) => setNewGovName(e.target.value)}
                      placeholder={t('admin.settings.newGovPlaceholder')}
                      className="col-span-6 sm:w-44 h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={newGovRate}
                      onChange={(e) => setNewGovRate(e.target.value)}
                      className="col-span-3 sm:w-20 h-9 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const gov = newGovName.trim();
                        const rateNum = Math.max(0, Number(newGovRate) || 0);
                        if (!gov) return;
                        setSettings({
                          ...settings,
                          shipping: {
                            ...settings.shipping,
                            governorateRates: { ...settings.shipping.governorateRates, [gov]: rateNum },
                          },
                        });
                        setNewGovName('');
                      }}
                      className="col-span-3 h-9 px-3 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold cursor-pointer"
                    >
                      {t('admin.settings.addGovBtn')}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2.5 sm:gap-3">
                  {Object.entries(settings.shipping.governorateRates).map(([gov, rate]) => {
                    const displayGov = getGovernorateLabel(gov, lang);
                    return (
                      <div
                        key={gov}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800"
                      >
                        <span className="truncate text-zinc-700 dark:text-zinc-300 flex-1 min-w-0 font-medium">
                          {displayGov}
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={rate}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              shipping: {
                                ...settings.shipping,
                                governorateRates: {
                                  ...settings.shipping.governorateRates,
                                  [gov]: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-20 h-9 px-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-end tabular-nums text-zinc-950 dark:text-white shrink-0"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...settings.shipping.governorateRates };
                            delete next[gov];
                            setSettings({
                              ...settings,
                              shipping: { ...settings.shipping, governorateRates: next },
                            });
                          }}
                          title={t('admin.settings.removeGovAria', { name: displayGov })}
                          aria-label={t('admin.settings.removeGovAria', { name: displayGov })}
                          className="inline-flex items-center justify-center w-8 h-9 text-zinc-400 hover:text-red-500 cursor-pointer shrink-0"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </fieldset>
          )}

          {tab === 'appearance' && (
            <fieldset disabled={!canEditSettings} className="space-y-4 min-w-0">
              <div className="w-full max-w-sm">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.accentColor')}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={settings.appearance.accentColor}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        appearance: { ...settings.appearance, accentColor: e.target.value },
                      })
                    }
                    className="w-12 h-10 rounded cursor-pointer border border-zinc-300 shrink-0"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={settings.appearance.accentColor}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        appearance: { ...settings.appearance, accentColor: e.target.value },
                      })
                    }
                    className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.appearance.showDemoNotice}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      appearance: { ...settings.appearance, showDemoNotice: e.target.checked },
                    })
                  }
                />
                <span>{t('admin.settings.showDemoBadges')}</span>
              </label>
            </fieldset>
          )}

          {tab === 'seo' && (
            <fieldset disabled={!canEditSettings} className="space-y-4 min-w-0">
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.metaTitle')}
                </label>
                <input
                  type="text"
                  value={settings.seo.metaTitle}
                  onChange={(e) => setSettings({ ...settings, seo: { ...settings.seo, metaTitle: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.metaDesc')}
                </label>
                <textarea
                  rows={3}
                  value={settings.seo.metaDescription}
                  onChange={(e) => setSettings({ ...settings, seo: { ...settings.seo, metaDescription: e.target.value } })}
                  className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.settings.ogImage')}
                </label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  {safeImageSrc(settings.seo.ogImage) && (
                    <img
                      src={safeImageSrc(settings.seo.ogImage)}
                      alt={isAr ? 'معاينة صورة المشاركة' : 'OG Preview'}
                      className="w-14 h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 object-cover shrink-0"
                    />
                  )}
                  <input
                    type="text"
                    dir="ltr"
                    value={settings.seo.ogImage}
                    onChange={(e) => setSettings({ ...settings, seo: { ...settings.seo, ogImage: e.target.value } })}
                    className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                  />
                  {canEditSettings && (
                    <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t('common.upload')}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogoUpload(e, 'og')} />
                    </label>
                  )}
                </div>
              </div>
            </fieldset>
          )}

          {canSaveActiveTab ? (
            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
              <button
                type="submit"
                disabled={saving || uploading}
                className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-50 min-h-[42px]"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                <Save className="w-4 h-4" />
                <span>
                  {uploading
                    ? t('admin.settings.uploadingImage')
                    : saving
                    ? t('admin.settings.savingBtn')
                    : t('admin.settings.saveBtn')}
                </span>
              </button>
            </div>
          ) : (
            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2 text-xs text-zinc-500">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{t('admin.settings.noPermissionBanner')}</span>
            </div>
          )}
        </form>
      ) : null}
    </div>
  );
}
