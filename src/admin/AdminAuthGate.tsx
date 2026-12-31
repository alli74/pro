import React, { useCallback, useEffect, useState } from 'react';
import { Globe, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { translateServerError } from '../i18n';

export function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const { adminToken, setAdminSession, navigate, settings, toggleLang, lang, t } = useStore();
  const isAr = lang === 'ar';
  const [checking, setChecking] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const checkStatus = useCallback(async () => {
    setChecking(true);
    setStatusError('');
    try {
      const res = await apiFetch('/api/admin/auth/status');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || 'Unable to reach admin server.');
      setNeedsSetup(Boolean(data.needsSetup));
      setEnvPasscodeConfigured(Boolean(data.envPasscodeConfigured));
    } catch (err) {
      setStatusError(
        translateServerError(err instanceof Error ? err.message : '', lang) ||
          (isAr ? 'تعذر الاتصال بخادم لوحة التحكم.' : 'Unable to reach admin server.')
      );
    } finally {
      setChecking(false);
    }
  }, [isAr, lang]);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    void checkStatus();
  }, [checkStatus]);

  if (adminToken) {
    return <>{children}</>;
  }

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Setup failed.');
      setAdminSession(data.token, data.user);
    } catch (err) {
      setError(
        translateServerError(err instanceof Error ? err.message : '', lang) ||
          (isAr ? 'تعذر إنشاء حساب المشرف.' : 'Unable to claim admin account.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid credentials.');
      setAdminSession(data.token, data.user);
    } catch (err) {
      setError(
        translateServerError(err instanceof Error ? err.message : '', lang) ||
          (isAr ? 'فشل تسجيل الدخول.' : 'Sign-in failed.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full min-h-[46px] px-3.5 rounded-lg bg-white border border-neutral-300 text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors';

  return (
    <div className="admin-shell min-h-[100dvh] bg-[#F7F8FA] text-[#111111] flex flex-col items-center justify-center p-3 min-[375px]:p-4 sm:p-6 pt-safe pb-safe-lg">
      <div className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl p-4 min-[375px]:p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-[375px]:gap-3 min-w-0">
            <img
              src={settings?.general.logoUrl || '/assets/aistudio/image_e5ac2ea5.png'}
              alt="2b SAYS"
              className="w-9 h-11 min-[375px]:w-10 min-[375px]:h-12 rounded-lg bg-[#F3F0EE] object-contain ring-1 ring-neutral-200 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-display text-base min-[375px]:text-lg sm:text-xl font-bold tracking-tight text-[#111111] truncate">
                {t('adminTitle')}
              </h1>
              <p className="text-xs text-neutral-500 truncate">{t('adminSub')}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t('langSwitchAria')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] sm:min-h-[36px] rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t('langSwitchBtn')}</span>
            </button>
            <div className="hidden min-[375px]:flex w-9 h-9 rounded-lg bg-[#F7F8FA] border border-neutral-200 items-center justify-center text-neutral-500">
              <Lock className="w-4 h-4" />
            </div>
          </div>
        </div>

        {checking ? (
          <div className="py-10 text-center text-sm text-neutral-500">{t('adminSecurityCheck')}</div>
        ) : statusError ? (
          <div className="py-6 text-center space-y-4">
            <p className="text-sm font-medium text-red-600">{statusError}</p>
            <button
              type="button"
              onClick={() => void checkStatus()}
              className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg bg-[#111111] text-white text-xs font-semibold hover:bg-[var(--brand-accent)] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('retry')}</span>
            </button>
          </div>
        ) : needsSetup ? (
          <form onSubmit={handleSetup} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#9F1239] flex items-start gap-2.5 leading-relaxed">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--brand-accent)]" />
              <span>{t('adminFirstSetupNotice')}</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">{t('adminNameLabel')}</label>
              <input
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: أحمد' : 'e.g. Ahmed'}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">{t('adminEmailLabel')}</label>
              <input
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@2bsays.com"
                dir="ltr"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">{t('adminPasswordLabel')}</label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-lg font-display font-semibold text-sm text-white cursor-pointer disabled:opacity-50 transition-colors hover:opacity-95"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              {submitting ? t('adminClaimingBtn') : t('adminClaimBtn')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            {envPasscodeConfigured && (
              <p className="text-xs text-neutral-600 bg-[#F7F8FA] border border-neutral-200 rounded-lg px-3 py-2">
                {t('adminEnvPasscodeHint')}
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">{t('adminEmailLabel')}</label>
              <input
                type="email"
                required={!envPasscodeConfigured}
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@2bsays.com"
                dir="ltr"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">{t('adminPasscodeLabel')}</label>
              <input
                type="password"
                required
                maxLength={128}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-lg font-display font-semibold text-sm text-white cursor-pointer disabled:opacity-50 transition-colors hover:opacity-95"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              {submitting ? t('adminSigningInBtn') : t('adminSignInBtn')}
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-neutral-200 text-center">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center justify-center min-h-[40px] px-3 text-xs font-medium text-neutral-500 hover:text-[#111111] cursor-pointer"
          >
            {t('adminBackStore')}
          </button>
        </div>
      </div>
    </div>
  );
}
