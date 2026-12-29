import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Link2,
  Lock,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAdminApi } from './adminApi';
import { useStore } from '../context/StoreContext';
import { translateServerError } from '../i18n';
import type { Order, WhatsAppMessageStage } from '../types';
import {
  buildWhatsAppLink,
  evaluateOrderWhatsAppState,
  parseCustomerName,
  type BuiltWhatsAppMessage,
  type LifecycleStageKey,
} from '../utils/whatsappMessaging';

function openExternalLinkSafely(url: string): void {
  if (!url || !url.startsWith('https://wa.me/')) return;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function WhatsAppDispatchPanel({
  order,
  hasUnsavedChanges = false,
  onOrderUpdated,
}: {
  order: Order;
  hasUnsavedChanges?: boolean;
  onOrderUpdated: (updated: Order) => void;
}) {
  const { adminFetch } = useAdminApi();
  const { lang, settings, showToast } = useStore();
  const isAr = lang === 'ar';

  const [sendingStage, setSendingStage] = useState<WhatsAppMessageStage | null>(null);
  const [previewStage, setPreviewStage] = useState<LifecycleStageKey | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const storeName = settings?.general.storeName || '2b SAYS';

  const evaluation = useMemo(
    () =>
      evaluateOrderWhatsAppState(order, {
        storeName,
        origin,
        hasUnsavedChanges,
      }),
    [order, storeName, origin, hasUnsavedChanges]
  );

  const parsedName = useMemo(() => parseCustomerName(order.customer_name), [order.customer_name]);
  const recipientPhone = order.whatsapp || order.phone;

  const activeStageItem = useMemo(() => {
    if (previewStage) {
      const found = evaluation.stages.find((s) => s.stage === previewStage);
      if (found) return found;
    }
    return (
      evaluation.recommended ||
      evaluation.stages.find((s) => s.stage === evaluation.currentStage) ||
      evaluation.stages[0]
    );
  }, [evaluation, previewStage]);

  const handleCopyMessage = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      showToast(isAr ? 'تم نسخ نص الرسالة.' : 'Message text copied.');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast(isAr ? 'تعذر النسخ التلقائي.' : 'Unable to copy automatically.', 'error');
    }
  };

  const handleDispatch = async (msg: BuiltWhatsAppMessage) => {
    if (hasUnsavedChanges) {
      showToast(
        isAr
          ? 'احفظ تعديلات الطلب أولاً قبل إرسال رسالة واتساب للعميل.'
          : 'Please save your order changes first before sending a WhatsApp message.',
        'error'
      );
      return;
    }

    const waUrl = buildWhatsAppLink(recipientPhone, msg.body);
    if (!waUrl) {
      showToast(isAr ? 'رقم هاتف العميل غير صالح للإرسال عبر واتساب.' : 'Customer WhatsApp phone number is missing.', 'error');
      return;
    }

    setSendingStage(msg.stage);
    try {
      const updated = await adminFetch<Order>(`/api/admin/orders/${order.id}/whatsapp-log`, {
        method: 'POST',
        body: JSON.stringify({
          stage: msg.stage,
          included_tracking_link: msg.includedTrackingLink,
          message_hash: msg.hash,
          message_preview: msg.body,
        }),
      });
      onOrderUpdated(updated);
      openExternalLinkSafely(waUrl);
      showToast(
        isAr
          ? `تم تسجيل الرسالة وفتح واتساب (${msg.titleAr}).`
          : `WhatsApp message logged & opened (${msg.titleEn}).`
      );
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) ||
          (isAr ? 'تعذر إرسال تحديث واتساب.' : 'Unable to dispatch WhatsApp update.'),
        'error'
      );
    } finally {
      setSendingStage(null);
    }
  };

  return (
    <div className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 space-y-3.5 no-print">
      {/* Header & Smart Personalization Metadata */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
            <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>
              {isAr ? 'نظام التواصل الذكي عبر واتساب' : 'Smart WhatsApp Customer Communication'}
            </span>
          </p>
          <p className="text-[11px] text-emerald-900/75 dark:text-emerald-300/80 mt-0.5">
            {isAr
              ? `مرتبط بالطلب ${order.order_number} • التخصيص: الاسم الكامل للتأكيد الأول (${parsedName.hasName ? parsedName.fullName : 'تحية عامة'}) والاسم الأول للمتابعات (${parsedName.hasName ? parsedName.firstName : 'تحية عامة'})`
              : `Bound to ${order.order_number} • Full name on first confirmation (${parsedName.hasName ? parsedName.fullName : 'Friendly fallback'}), first name on updates (${parsedName.hasName ? parsedName.firstName : 'Friendly fallback'})`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          {evaluation.canSendTrackingLink ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300">
              <Link2 className="w-3 h-3" />
              <span>
                {String(order.tracking_code || '').trim()
                  ? isAr
                    ? `رابط التتبع جاهز (${order.tracking_code})`
                    : `Tracking Ready (${order.tracking_code})`
                  : isAr
                  ? 'رابط التتبع جاهز (بدون رقم شحنة)'
                  : 'Tracking Ready (No Number)'}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              <Lock className="w-3 h-3" />
              <span>{isAr ? 'يتفعّل عند التسليم لشركة الشحن' : 'Active on Carrier Handover'}</span>
            </span>
          )}
        </div>
      </div>

      {/* Unsaved Draft Guard Warning */}
      {hasUnsavedChanges && (
        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span className="font-medium">
            {isAr
              ? 'لديك تعديلات غير محفوظة على الطلب. اضغط «حفظ» أولاً حتى يتم إرسال الرسالة المتوافقة مع الحالة الفعلية.'
              : 'You have unsaved changes on this order. Save first so WhatsApp messages match the committed status.'}
          </span>
        </div>
      )}

      {/* Lifecycle Stage Selector Pills (Strict Order Timing & Anti-Duplicate States) */}
      <div className="flex flex-wrap gap-1.5">
        {evaluation.stages.map((item) => {
          const isSelected = activeStageItem?.stage === item.stage;
          const isReady = item.state === 'ready' || item.state === 'ready_tracking_update';
          const isSent = item.state === 'sent';
          const isLocked = item.state === 'locked' || item.state === 'skipped' || item.state === 'blocked_unsaved';
          return (
            <button
              key={item.stage}
              type="button"
              onClick={() => setPreviewStage(item.stage)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                  : isReady
                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                  : isSent
                  ? 'bg-emerald-100/80 text-emerald-900 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-800'
                  : isLocked
                  ? 'bg-white/70 dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400'
                  : 'bg-white text-zinc-700 border-zinc-200'
              }`}
            >
              {isSent ? (
                <CheckCircle2 className="w-3 h-3 shrink-0" />
              ) : isReady ? (
                <Send className="w-3 h-3 shrink-0" />
              ) : (
                <Lock className="w-3 h-3 shrink-0 opacity-70" />
              )}
              <span>{isAr ? item.message.titleAr : item.message.titleEn}</span>
              {item.state === 'ready_tracking_update' && (
                <span className="px-1 rounded bg-white/20 text-[10px]">{isAr ? '+رابط' : '+Link'}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Stage Message Preview & Guarded Dispatch Bar */}
      {activeStageItem && (
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-emerald-200/90 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-zinc-950 dark:text-white">
                  {isAr ? activeStageItem.message.titleAr : activeStageItem.message.titleEn}
                </span>
                {activeStageItem.state === 'ready' || activeStageItem.state === 'ready_tracking_update' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    {activeStageItem.state === 'ready_tracking_update'
                      ? isAr
                        ? 'تحديث رابط التتبع جاهز'
                        : 'Tracking Link Update Ready'
                      : isAr
                      ? 'جاهز للإرسال الآن'
                      : 'Eligible to Send'}
                  </span>
                ) : activeStageItem.state === 'sent' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                    <Check className="w-3 h-3" />
                    {isAr ? 'تم الإرسال (منع التكرار)' : 'Already Sent (Duplicate Blocked)'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[10px] font-semibold">
                    <Lock className="w-3 h-3" />
                    {isAr ? 'مقفول حسب الحالة' : 'Blocked by Status'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {isAr ? activeStageItem.reasonAr : activeStageItem.reasonEn}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyMessage(activeStageItem.stage, activeStageItem.message.body)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {copiedId === activeStageItem.stage ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === activeStageItem.stage ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
              </button>

              <button
                type="button"
                disabled={
                  sendingStage !== null ||
                  (activeStageItem.state !== 'ready' && activeStageItem.state !== 'ready_tracking_update')
                }
                onClick={() => void handleDispatch(activeStageItem.message)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {sendingStage === activeStageItem.stage
                    ? isAr
                      ? 'جاري التسجيل...'
                      : 'Logging...'
                    : isAr
                    ? 'إرسال عبر واتساب'
                    : 'Send via WhatsApp'}
                </span>
              </button>
            </div>
          </div>

          {/* Message Preview Box */}
          <pre
            dir="rtl"
            className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 text-start"
          >
            {activeStageItem.message.body}
          </pre>

          {/* Tracking Link Status Hint for Shipped / Out for Delivery */}
          {(activeStageItem.stage === 'shipped' || activeStageItem.stage === 'out_for_delivery') &&
            !activeStageItem.message.includedTrackingLink &&
            (evaluation.trackingLinkBlockerEn || evaluation.trackingLinkBlockerAr) && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? evaluation.trackingLinkBlockerAr : evaluation.trackingLinkBlockerEn}</span>
              </p>
            )}

          {activeStageItem.lastSentLog && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? `آخر إرسال لهذه المرحلة: ${activeStageItem.lastSentLog.sent_at.slice(0, 16).replace('T', ' ')} بواسطة ${activeStageItem.lastSentLog.actor_name}`
                  : `Last sent: ${activeStageItem.lastSentLog.sent_at.slice(0, 16).replace('T', ' ')} by ${activeStageItem.lastSentLog.actor_name}`}
              </span>
            </p>
          )}
        </div>
      )}

      {/* Contextual Utility Messages (Pre-Ship Only) */}
      {evaluation.utilities.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-300/80">
            {isAr ? 'رسائل متابعة مساعدة:' : 'Quick Follow-ups:'}
          </span>
          {evaluation.utilities.map((util) => (
            <button
              key={util.stage}
              type="button"
              disabled={sendingStage !== null || hasUnsavedChanges}
              onClick={() => void handleDispatch(util.message)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-600 hover:text-white disabled:opacity-40 text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <MessageCircle className="w-3 h-3" />
              <span>{isAr ? util.message.titleAr : util.message.titleEn}</span>
              {util.alreadySent && <Check className="w-3 h-3 text-emerald-600" />}
            </button>
          ))}
        </div>
      )}

      {/* Sent Message Audit History */}
      {evaluation.sentLogs.length > 0 && (
        <div className="pt-1 border-t border-emerald-200/70 dark:border-emerald-900/50">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="w-full flex items-center justify-between text-[11px] font-semibold text-emerald-900 dark:text-emerald-300 cursor-pointer"
          >
            <span>
              {isAr
                ? `سجل رسائل واتساب المرسلة لهذا الطلب (${evaluation.sentLogs.length})`
                : `Sent WhatsApp History for this Order (${evaluation.sentLogs.length})`}
            </span>
            {historyOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {historyOpen && (
            <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto">
              {evaluation.sentLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">{log.stage}</span>
                    {log.included_tracking_link && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                        {log.tracking_code_at_send
                          ? isAr
                            ? `+تتبع (${log.tracking_code_at_send})`
                            : `+Track (${log.tracking_code_at_send})`
                          : isAr
                          ? '+رابط تتبع'
                          : '+Track Link'}
                      </span>
                    )}
                    <span className="text-zinc-500">
                      {isAr ? `بواسطة ${log.actor_name}` : `by ${log.actor_name}`}
                    </span>
                  </div>
                  <span className="font-mono text-zinc-400">{log.sent_at.slice(0, 16).replace('T', ' ')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
