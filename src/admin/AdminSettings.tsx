import React, { useEffect, useState } from 'react';
import { Save, Trash2, Upload } from 'lucide-react';
import { useAdminApi } from './adminApi';
import { useStore } from '../context/StoreContext';
import type { StoreSettings } from '../types';
import { safeImageSrc } from '../utils/urlSafety';

type SettingsTab = 'general' | 'payment' | 'shipping' | 'appearance' | 'seo' | 'newsletter';

export function AdminSettings() {
  const { adminFetch } = useAdminApi();
  const { showToast, refreshStore } = useStore();
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [subscribers, setSubscribers] = useState<Array<{ id: number; email: string; created_at: string }>>([]);
  const [tab, setTab] = useState<SettingsTab>('general');
  const [saving, setSaving] = useState(false);
  const [newGovName, setNewGovName] = useState('');
  const [newGovRate, setNewGovRate] = useState('80');

  useEffect(() => {
    Promise.all([
      adminFetch<StoreSettings>('/api/admin/settings'),
      adminFetch<Array<{ id: number; email: string; created_at: string }>>('/api/admin/newsletter'),
    ])
      .then(([s, subs]) => {
        setSettings(s);
        setSubscribers(subs);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Failed to load store settings.', 'error');
      });
  }, []);

  if (!settings) {
    return <div className="py-12 text-center text-sm text-zinc-500">Loading store settings...</div>;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await adminFetch<StoreSettings>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      await refreshStore();
      showToast('Store settings saved & applied live.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'logo' | 'og' | 'instapayQr') => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      if (target === 'logo') {
        setSettings({ ...settings, general: { ...settings.general, logoUrl: res.url } });
      } else if (target === 'og') {
        setSettings({ ...settings, seo: { ...settings.seo, ogImage: res.url } });
      } else {
        setSettings({ ...settings, payment: { ...settings.payment, instapayQrUrl: res.url } });
      }
      showToast('Image uploaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const deleteSubscriber = async (id: number) => {
    try {
      await adminFetch(`/api/admin/newsletter/${id}`, { method: 'DELETE' });
      setSubscribers((prev) => prev.filter((s) => s.id !== id));
      showToast('Subscriber removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove subscriber.', 'error');
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">Store Settings</h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Configure brand identity, InstaPay & WhatsApp, shipping matrix, colors, SEO, and subscribers.
        </p>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-max">
          {(
            [
              ['general', 'General'],
              ['payment', 'Payment (InstaPay / WA)'],
              ['shipping', 'Shipping Matrix'],
              ['appearance', 'Appearance'],
              ['seo', 'SEO'],
              ['newsletter', `Subscribers (${subscribers.length})`],
            ] as const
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
            <div className="p-8 text-center text-xs text-zinc-500">No newsletter subscribers yet.</div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
                {subscribers.map((sub) => (
                  <div key={sub.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-xs text-zinc-950 dark:text-white truncate">{sub.email}</p>
                      <p className="text-[11px] font-mono text-zinc-500 mt-0.5">{sub.created_at}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteSubscriber(sub.id)}
                      className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
                      aria-label={`Remove ${sub.email}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <table className="w-full text-start text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="p-3.5 text-start">Email Address</th>
                      <th className="p-3.5 text-start">Subscribed At</th>
                      <th className="p-3.5 text-end">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {subscribers.map((sub) => (
                      <tr key={sub.id}>
                        <td className="p-3.5 font-medium text-zinc-950 dark:text-white">{sub.email}</td>
                        <td className="p-3.5 font-mono text-zinc-500">{sub.created_at}</td>
                        <td className="p-3.5 text-end">
                          <button
                            type="button"
                            onClick={() => deleteSubscriber(sub.id)}
                            className="text-red-600 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="p-4 sm:p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-5 text-xs"
        >
          {tab === 'general' && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Store Name</label>
                <input
                  type="text"
                  value={settings.general.storeName}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, storeName: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Support Email</label>
                <input
                  type="email"
                  value={settings.general.email}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, email: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={settings.general.phone}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, phone: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">WhatsApp International</label>
                <input
                  type="text"
                  value={settings.general.whatsapp}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      general: { ...settings.general, whatsapp: e.target.value },
                      payment: { ...settings.payment, whatsappNumber: e.target.value },
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Store Tagline</label>
                <input
                  type="text"
                  value={settings.general.tagline}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, tagline: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Store Logo</label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  {safeImageSrc(settings.general.logoUrl) && (
                    <img
                      src={safeImageSrc(settings.general.logoUrl)}
                      alt="Logo"
                      className="w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-black object-cover shrink-0"
                    />
                  )}
                  <input
                    type="text"
                    value={settings.general.logoUrl}
                    onChange={(e) => setSettings({ ...settings, general: { ...settings.general, logoUrl: e.target.value } })}
                    className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                  />
                  <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogoUpload(e, 'logo')} />
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Store Description</label>
                <textarea
                  rows={3}
                  value={settings.general.description}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, description: e.target.value } })}
                  className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Instagram URL</label>
                <input
                  type="url"
                  value={settings.general.instagram}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, instagram: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Facebook URL</label>
                <input
                  type="url"
                  value={settings.general.facebook}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, facebook: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">TikTok URL</label>
                <input
                  type="url"
                  value={settings.general.tiktok}
                  onChange={(e) => setSettings({ ...settings, general: { ...settings.general, tiktok: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
            </div>
          )}

          {tab === 'payment' && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                <label className="flex items-center gap-2.5 font-semibold text-sm text-zinc-950 dark:text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.payment.instapayEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, payment: { ...settings.payment, instapayEnabled: e.target.checked } })
                    }
                  />
                  <span>Enable InstaPay Manual Transfer Verification</span>
                </label>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">InstaPay Phone Number</label>
                    <input
                      type="text"
                      value={settings.payment.instapayNumber}
                      onChange={(e) =>
                        setSettings({ ...settings, payment: { ...settings.payment, instapayNumber: e.target.value } })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Account Holder Name</label>
                    <input
                      type="text"
                      value={settings.payment.instapayAccountName}
                      onChange={(e) =>
                        setSettings({ ...settings, payment: { ...settings.payment, instapayAccountName: e.target.value } })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">InstaPay Address (IPA)</label>
                    <input
                      type="text"
                      value={settings.payment.instapayHandle ?? 'alii27.9@instapay'}
                      onChange={(e) =>
                        setSettings({ ...settings, payment: { ...settings.payment, instapayHandle: e.target.value } })
                      }
                      placeholder="username@instapay"
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">InstaPay Direct Payment Link</label>
                    <input
                      type="url"
                      value={settings.payment.instapayLink ?? 'https://ipn.eg/S/alii27.9/instapay/2xMzRS'}
                      onChange={(e) =>
                        setSettings({ ...settings, payment: { ...settings.payment, instapayLink: e.target.value } })
                      }
                      placeholder="https://ipn.eg/..."
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">InstaPay QR Code Image</label>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      {(() => {
                        const qrPreview = safeImageSrc(
                          settings.payment.instapayQrUrl || '/assets/aistudio/photo_2026-11-29_12-15-59_3f97bcb6.jpg'
                        );
                        return qrPreview ? (
                          <img
                            src={qrPreview}
                            alt="InstaPay QR Preview"
                            className="w-16 h-16 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white p-1 object-contain shrink-0"
                          />
                        ) : null;
                      })()}
                      <div className="flex-1 flex flex-col sm:flex-row gap-2 min-w-0">
                        <input
                          type="text"
                          value={settings.payment.instapayQrUrl ?? '/assets/aistudio/photo_2026-11-29_12-15-59_3f97bcb6.jpg'}
                          onChange={(e) =>
                            setSettings({ ...settings, payment: { ...settings.payment, instapayQrUrl: e.target.value } })
                          }
                          className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                        <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleLogoUpload(e, 'instapayQr')}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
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
                  <span>Enable Direct WhatsApp Ordering</span>
                </label>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    WhatsApp Number (International digits, e.g. 201554941515)
                  </label>
                  <input
                    type="text"
                    value={settings.payment.whatsappNumber}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        payment: { ...settings.payment, whatsappNumber: e.target.value },
                        general: { ...settings.general, whatsapp: e.target.value },
                      })
                    }
                    className="w-full max-w-sm h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'shipping' && (
            <div className="space-y-5">
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Default Rate (EGP)</label>
                  <input
                    type="number"
                    min={0}
                    value={settings.shipping.defaultCost}
                    onChange={(e) =>
                      setSettings({ ...settings, shipping: { ...settings.shipping, defaultCost: Number(e.target.value) } })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Free Shipping Over (EGP)</label>
                  <input
                    type="number"
                    min={0}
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
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Delivery Estimate</label>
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
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="font-semibold text-zinc-950 dark:text-white">Governorate Shipping Rates (EGP)</h3>
                  <div className="grid grid-cols-12 gap-2 w-full sm:w-auto">
                    <input
                      type="text"
                      value={newGovName}
                      onChange={(e) => setNewGovName(e.target.value)}
                      placeholder="New governorate..."
                      className="col-span-6 sm:w-44 h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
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
                      Add
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {Object.entries(settings.shipping.governorateRates).map(([gov, rate]) => (
                    <div
                      key={gov}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800"
                    >
                      <span className="truncate text-zinc-700 dark:text-zinc-300 flex-1 min-w-0 font-medium">{gov}</span>
                      <input
                        type="number"
                        min={0}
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
                        className="w-20 h-9 px-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-right tabular-nums text-zinc-950 dark:text-white shrink-0"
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
                        title="Remove Governorate"
                        aria-label={`Remove ${gov}`}
                        className="inline-flex items-center justify-center w-8 h-9 text-zinc-400 hover:text-red-500 cursor-pointer shrink-0"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="space-y-4">
              <div className="w-full max-w-sm">
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Brand Accent Color</label>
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
                <span>Show "Demo Preview" notice bar on storefront for sample catalog items</span>
              </label>
            </div>
          )}

          {tab === 'seo' && (
            <div className="space-y-4">
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Meta Title</label>
                <input
                  type="text"
                  value={settings.seo.metaTitle}
                  onChange={(e) => setSettings({ ...settings, seo: { ...settings.seo, metaTitle: e.target.value } })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Meta Description</label>
                <textarea
                  rows={3}
                  value={settings.seo.metaDescription}
                  onChange={(e) => setSettings({ ...settings, seo: { ...settings.seo, metaDescription: e.target.value } })}
                  className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Open Graph Share Image</label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  {safeImageSrc(settings.seo.ogImage) && (
                    <img
                      src={safeImageSrc(settings.seo.ogImage)}
                      alt="OG Preview"
                      className="w-14 h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 object-cover shrink-0"
                    />
                  )}
                  <input
                    type="text"
                    value={settings.seo.ogImage}
                    onChange={(e) => setSettings({ ...settings, seo: { ...settings.seo, ogImage: e.target.value } })}
                    className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                  />
                  <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogoUpload(e, 'og')} />
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer min-h-[42px]"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Store Settings'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
