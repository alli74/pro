import React, { useEffect } from 'react';
import { MessageCircle, Mic, ShieldCheck, Sparkles, X } from 'lucide-react';
import { translateStrict, type Lang, type TranslationKey } from '../i18n';
import type { PaymentPlan } from '../types';
import { safeExternalHref } from '../utils/urlSafety';

export interface CustomOrderNoticeState {
  url?: string;
  totalAmount?: number;
  paymentPlan?: PaymentPlan;
  productName?: string;
  confirmLabel?: string;
  hasVoiceProduct?: boolean;
  onConfirm?: () => void;
}

export function CustomOrderNoticeModal({
  notice,
  lang,
  onClose,
}: {
  notice: CustomOrderNoticeState | null;
  lang: Lang;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!notice) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [notice, onClose]);

  if (!notice) return null;

  const t = (key: TranslationKey) => translateStrict(lang, key);
  const showVoiceCopy = notice.hasVoiceProduct !== false;
  const hasAmount = typeof notice.totalAmount === 'number' && notice.totalAmount > 0;
  const isFullPayment = notice.paymentPlan === 'full_100';
  const dueNow = hasAmount
    ? isFullPayment
      ? notice.totalAmount!
      : Math.round(notice.totalAmount! * 0.5)
    : 0;
  const remainingAmount = hasAmount ? Math.max(0, notice.totalAmount! - dueNow) : 0;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-order-notice-title"
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-none bg-white border border-neutral-200 shadow-ui-elevated"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Clean Alabaster Header */}
        <div className="bg-[#F7F8FA] text-[#111111] px-4 sm:px-6 py-4 sm:py-5 border-b border-neutral-200 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('customNoticeBack')}
            className="absolute top-3 end-3 sm:top-4 sm:end-4 w-10 h-10 rounded-none bg-white border border-neutral-300 hover:border-[#111111] text-neutral-600 hover:text-[#111111] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3 sm:gap-3.5 pe-11">
            <div className="w-10 h-10 rounded-none bg-[#111111] flex items-center justify-center text-white shrink-0">
              {showVoiceCopy ? (
                <Mic className="w-4 h-4" strokeWidth={1.6} />
              ) : (
                <Sparkles className="w-4 h-4" strokeWidth={1.6} />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
                {showVoiceCopy ? t('customNoticeKicker') : t('customNoticeKickerAccessory')}
              </p>
              <h2 id="custom-order-notice-title" className="font-display text-base sm:text-xl font-semibold text-[#111111] mt-0.5 leading-snug">
                {t('customNoticeTitle')}
              </h2>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 pb-safe-lg space-y-5">
          {notice.productName && (
            <div className="px-3.5 py-2.5 bg-[#F7F8FA] border border-neutral-200 text-xs font-medium text-[#111111] truncate">
              {notice.productName}
            </div>
          )}

          <p className="text-sm text-neutral-600 leading-relaxed">
            {showVoiceCopy ? t('customNoticeBody') : t('customNoticeBodyAccessory')}
          </p>

          {/* 3 Clean Editorial Highlights */}
          <div className="divide-y divide-neutral-200 border-y border-neutral-200">
            <div className="flex items-start gap-3 py-3">
              <Sparkles className="w-4 h-4 text-[#EC4858] mt-0.5 shrink-0" strokeWidth={1.6} />
              <div>
                <p className="text-xs font-semibold text-[#111111]">
                  {showVoiceCopy ? t('customNoticePoint1Title') : t('customNoticePoint1TitleAccessory')}
                </p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {showVoiceCopy ? t('customNoticePoint1Desc') : t('customNoticePoint1DescAccessory')}
                </p>
              </div>
            </div>

            {showVoiceCopy ? (
              <div className="flex items-start gap-3 py-3">
                <Mic className="w-4 h-4 text-[#0891B2] mt-0.5 shrink-0" strokeWidth={1.6} />
                <div>
                  <p className="text-xs font-semibold text-[#111111]">{t('customNoticePoint2Title')}</p>
                  <p className="text-xs text-neutral-600 mt-0.5">{t('customNoticePoint2Desc')}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 py-3">
                <ShieldCheck className="w-4 h-4 text-[#0891B2] mt-0.5 shrink-0" strokeWidth={1.6} />
                <div>
                  <p className="text-xs font-semibold text-[#111111]">{t('customNoticeNoVoiceTitle')}</p>
                  <p className="text-xs text-neutral-600 mt-0.5">{t('customNoticeNoVoiceDesc')}</p>
                </div>
              </div>
            )}

            <div className="flex items-start gap-3 py-3">
              <ShieldCheck className="w-4 h-4 text-[#111111] mt-0.5 shrink-0" strokeWidth={1.6} />
              <div>
                <p className="text-xs font-semibold text-[#111111]">{t('customNoticePoint3Title')}</p>
                <p className="text-xs text-neutral-600 mt-0.5">{t('customNoticePoint3Desc')}</p>
              </div>
            </div>
          </div>

          {/* Exact 50% Deposit Calculation */}
          {hasAmount && (
            <div className="p-4 bg-[#F7F8FA] border border-neutral-200 text-[#111111] space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>{t('customNoticeTotalLabel')}</span>
                <span className="font-medium text-[#111111]">
                  {notice.totalAmount!.toLocaleString()} {t('currency')}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-semibold py-2.5 border-y border-neutral-200">
                <span className="text-[#EC4858]">
                  {isFullPayment ? t('paymentPlanFullTitle') : t('customNoticeDepositLabel')}
                </span>
                <span className="font-editorial text-lg font-medium text-[#111111]">
                  {dueNow.toLocaleString()} {t('currency')}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>{t('customNoticeRemainingLabel')}</span>
                <span className="font-medium text-neutral-700">
                  {remainingAmount === 0
                    ? t('remainingOnDeliveryZero')
                    : `${remainingAmount.toLocaleString()} ${t('currency')}`}
                </span>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-36 shrink-0 min-h-[48px] py-3 px-5 rounded-none border border-[#111111] bg-white text-sm font-medium text-[#111111] hover:bg-neutral-50 inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              {t('customNoticeBack')}
            </button>

            {notice.onConfirm ? (
              <button
                type="button"
                onClick={() => {
                  const fn = notice.onConfirm;
                  onClose();
                  fn?.();
                }}
                className="w-full sm:flex-1 shrink-0 min-h-[48px] py-3.5 px-6 rounded-none bg-[#111111] hover:bg-[#EC4858] text-sm font-semibold text-white inline-flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{notice.confirmLabel || t('customNoticeConfirmOrder')}</span>
              </button>
            ) : (
              <a
                href={safeExternalHref(notice.url) || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="w-full sm:flex-1 shrink-0 min-h-[48px] py-3.5 px-6 rounded-none bg-[#111111] hover:bg-[#EC4858] text-sm font-semibold text-white inline-flex items-center justify-center gap-2.5 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{t('customNoticeContinueWa')}</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
