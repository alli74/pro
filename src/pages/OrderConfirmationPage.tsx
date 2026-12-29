import React from 'react';
import { CheckCircle2, Clock, MessageCircle, Mic, Package } from 'lucide-react';
import type { Order } from '../types';
import { useStore } from '../context/StoreContext';
import { getGovernorateLabel, getOrderStatusLabel } from '../i18n';
import { formatOrderPaymentMethod } from '../components/OrderReportSheet';
import { buildCustomerFollowUpWhatsAppMessage, buildWhatsAppLink } from '../utils/whatsappMessaging';
import { orderHasVoiceProduct } from '../utils/productVoice';

export function OrderConfirmationPage({
  order,
  whatsappUrl,
  orderNumber,
}: {
  order: Order | null;
  whatsappUrl?: string;
  orderNumber: string;
}) {
  const { navigate, products, settings, lang, t, openWhatsappNotice } = useStore();
  const whatsappClean = (settings?.payment.whatsappNumber || '201554941515').replace(/\D/g, '');
  const orderHasVoice = order
    ? order.voice_status
      ? order.voice_status !== 'not_needed'
      : orderHasVoiceProduct(order.items || [], products)
    : false;

  const followUpText = buildCustomerFollowUpWhatsAppMessage(
    order?.order_number || orderNumber,
    order?.customer_name,
    settings?.general.storeName,
    'confirmation',
    lang
  );

  const fallbackWaUrl = whatsappUrl || buildWhatsAppLink(whatsappClean, followUpText);
  const isFullPayment = order?.payment_plan === 'full_100';
  const dueNow = order
    ? typeof order.amount_due_now === 'number' && order.amount_due_now >= 0
      ? Math.min(order.total_amount, order.amount_due_now)
      : isFullPayment
      ? order.total_amount
      : Math.round(order.total_amount * 0.5)
    : 0;
  const remainingAmount = order ? Math.max(0, order.total_amount - dueNow) : 0;

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-8 sm:py-14">
      <div className="p-4 sm:p-8 lg:p-10 rounded-none border border-neutral-200 bg-white space-y-6 sm:space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-neutral-100">
          <div className="flex items-center gap-2.5" dir="ltr">
            <img
              src={settings?.general.logoUrl || '/assets/aistudio/image_e5ac2ea5.png'}
              alt={`${settings?.general.storeName || '2b SAYS'} logo`}
              width={28}
              height={35}
              className="w-7 h-9 object-contain bg-[#F3F0EE] ring-1 ring-neutral-900/10 shrink-0"
            />
            <span className="font-editorial text-base font-semibold tracking-[0.14em] text-[#111111]">
              {settings?.general.storeName || '2b SAYS'}
            </span>
          </div>
          <span className="text-[11px] font-mono text-neutral-500 break-all">{order?.order_number || orderNumber}</span>
        </div>
        <div className="flex items-start gap-3.5 sm:gap-4 pb-5 sm:pb-6 border-b border-neutral-200">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-none bg-[#111111] text-white flex items-center justify-center shrink-0">
            {order?.payment_method === 'instapay' ? <Clock className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-mono tracking-[0.14em] uppercase text-neutral-500 break-all">
              {t('orderRefPrefix')} {order?.order_number || orderNumber}
            </p>
            <h1 className="font-display text-xl sm:text-3xl font-normal text-[#111111] mt-1 leading-snug">
              {order?.payment_method === 'instapay' ? t('orderPendingTitle') : t('orderRecordedTitle')}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 mt-1.5 leading-relaxed">
              {order?.payment_method === 'instapay' ? t('orderPendingDesc') : t('orderRecordedDesc')}
            </p>
          </div>
        </div>

        {order && (
          <>
            <div className="grid sm:grid-cols-2 gap-4 p-4 sm:p-5 bg-[#F7F8FA] border border-neutral-200 text-sm">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">{t('customerLabel')}</p>
                <p className="font-medium text-[#111111] mt-0.5 break-words">{order.customer_name}</p>
                <p className="text-neutral-600 tabular-nums">{order.phone}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">{t('deliveryAddressLabel')}</p>
                <p className="font-medium text-[#111111] mt-0.5 break-words">
                  {order.address}, {order.city}, {getGovernorateLabel(order.governorate, lang)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">{t('paymentMethodLabel')}</p>
                <p className="font-medium text-[#111111] mt-0.5">
                  {formatOrderPaymentMethod(order.payment_method, order.payment_method_label, lang)}
                </p>
                {order.payment_proof_url && (
                  <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                    {lang === 'ar' ? '✓ تم إرفاق صورة إيصال التحويل للمراجعة' : '✓ Transfer receipt attached for review'}
                  </p>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">{t('orderStatusLabel')}</p>
                <p className="font-medium text-[#111111] mt-0.5">{getOrderStatusLabel(order.order_status, lang)}</p>
              </div>
            </div>

            {order.items && order.items.length > 0 && (
              <div className="border border-neutral-200">
                <div className="px-4 py-3 bg-[#F7F8FA] border-b border-neutral-200 text-[11px] font-mono uppercase tracking-[0.16em] text-neutral-500">
                  {t('itemsOrderedTitle')}
                </div>
                <div className="divide-y divide-neutral-200/80">
                  {order.items.map((item) => (
                    <div key={item.id} className="px-4 py-3.5 flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-[#111111] break-words">{item.product_name}</p>
                        <p className="text-xs text-neutral-500 tabular-nums">
                          {item.product_sku}, {t('qtyShort')} {item.quantity}
                          {item.variant_label ? `, ${item.variant_label}` : ''}
                        </p>
                      </div>
                      <span className="font-semibold text-[#111111] tabular-nums shrink-0 whitespace-nowrap">
                        {item.line_total.toLocaleString()} {t('currency')}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="px-4 py-3.5 bg-[#F7F8FA] border-t border-neutral-200 space-y-1 text-sm tabular-nums">
                  <div className="flex justify-between text-neutral-600">
                    <span>{t('shippingLabel')}</span>
                    <span>
                      {order.shipping_cost === 0
                        ? t('freeLabel')
                        : `${order.shipping_cost.toLocaleString()} ${t('currency')}`}
                    </span>
                  </div>
                  {order.discount_amount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>
                        {t('couponDiscount')} ({order.coupon_code})
                      </span>
                      <span>
                        -{order.discount_amount.toLocaleString()} {t('currency')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-base text-[#111111] pt-1.5 border-t border-neutral-200">
                    <span>{t('totalShortLabel')}</span>
                    <span>
                      {order.total_amount.toLocaleString()} {t('currency')}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="p-5 bg-[#F7F8FA] border border-neutral-200 text-[#111111] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {orderHasVoice ? (
                  <Mic className="w-4 h-4 text-[var(--brand-accent)] mt-0.5 shrink-0" strokeWidth={1.6} />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[var(--brand-accent)] mt-0.5 shrink-0" strokeWidth={1.6} />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#111111]">
                    {orderHasVoice ? t('checkoutDepositTitle') : t('checkoutDepositTitleNoVoice')}
                  </p>
                  <p className="text-xs text-neutral-600 mt-0.5 leading-relaxed">
                    {orderHasVoice ? t('checkoutDepositSub') : t('checkoutDepositSubNoVoice')}
                  </p>
                </div>
              </div>
              <div className="text-start sm:text-end shrink-0 tabular-nums px-4 py-2.5 bg-white border border-neutral-200">
                <p className="text-[11px] font-medium text-[var(--brand-accent)]">
                  {isFullPayment ? t('paymentPlanFullTitle') : t('customNoticeDepositLabel')}
                </p>
                <p className="font-editorial text-xl font-medium text-[#111111]">
                  {dueNow.toLocaleString()} {t('currency')}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {t('customNoticeRemainingLabel')}:{' '}
                  {remainingAmount === 0
                    ? t('remainingOnDeliveryZero')
                    : `${remainingAmount.toLocaleString()} ${t('currency')}`}
                </p>
              </div>
            </div>
          </>
        )}

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
          {whatsappUrl ? (
            <a
              href={fallbackWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] font-semibold text-white transition-colors ${
                lang === 'ar' ? 'text-sm' : 'text-xs uppercase tracking-[0.14em]'
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{t('whatsappReadyToSendBtn')}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                openWhatsappNotice({
                  url: fallbackWaUrl,
                  totalAmount: order?.total_amount,
                  paymentPlan: order?.payment_plan,
                  hasVoiceProduct: orderHasVoice,
                })
              }
              className={`w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] font-semibold text-white transition-colors cursor-pointer ${
                lang === 'ar' ? 'text-sm' : 'text-xs uppercase tracking-[0.14em]'
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{t('followUpWhatsapp')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const targetOrder = order?.order_number || orderNumber;
              const qs = order?.phone
                ? `?order=${encodeURIComponent(targetOrder)}&phone=${encodeURIComponent(order.phone)}`
                : '';
              navigate(`/track-order${qs}`);
            }}
            className={`w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-none border border-[#111111] bg-white font-medium text-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer transition-colors ${
              lang === 'ar' ? 'text-sm' : 'text-xs uppercase tracking-[0.14em]'
            }`}
          >
            <Package className="w-4 h-4 shrink-0" />
            <span>{t('trackThisOrderBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="w-full sm:w-auto min-h-[44px] px-5 py-3 text-xs uppercase tracking-[0.14em] font-medium text-neutral-600 hover:text-[#111111] underline underline-offset-4 cursor-pointer transition-colors text-center"
          >
            {t('continueShopping')}
          </button>
        </div>
      </div>
    </div>
  );
}
