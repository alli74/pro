import React, { useEffect, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import {
  getGovernorateLabel,
  getOrderStatusLabel,
  getPaymentStatusLabel,
  translateStrict,
  type Lang,
  type TranslationKey,
} from '../i18n';
import { buildOrderQrPayload } from '../utils/orderReportPdf';
import type { Order, StoreSettings } from '../types';

export const PAYMENT_METHOD_OPTIONS: Array<{ value: string; ar: string; en: string }> = [
  { value: 'instapay', ar: 'إنستاباي (InstaPay)', en: 'InstaPay' },
  { value: 'vodafone_cash', ar: 'فودافون كاش', en: 'Vodafone Cash' },
  { value: 'cod', ar: 'الدفع عند الاستلام', en: 'Cash on Delivery' },
  { value: 'bank_transfer', ar: 'تحويل بنكي', en: 'Bank Transfer' },
  { value: 'card', ar: 'بطاقة بنكية', en: 'Card Payment' },
  { value: 'cash', ar: 'نقدي (كاش)', en: 'Cash' },
  { value: 'whatsapp', ar: 'تأكيد عبر واتساب', en: 'WhatsApp Confirmed' },
];

export function formatOrderPaymentMethod(
  method: string | undefined,
  customLabel: string | undefined,
  lang: Lang
): string {
  const trimmedCustom = (customLabel || '').trim();
  if (trimmedCustom) return trimmedCustom;
  const key = (method || '').trim().toLowerCase();
  const match = PAYMENT_METHOD_OPTIONS.find((opt) => opt.value === key);
  if (match) return lang === 'ar' ? match.ar : match.en;
  return method ? method.replace(/_/g, ' ') : lang === 'ar' ? 'غير محدد' : 'Not specified';
}

export function OrderReportSheet({
  order,
  settings,
  lang,
  sheetRef,
  onAssetsReady,
  hidePaymentStatus = false,
  sheetId = 'printable-order-report',
}: {
  order: Order;
  settings: StoreSettings | null;
  lang: Lang;
  sheetRef?: React.RefObject<HTMLDivElement | null>;
  onAssetsReady?: () => void;
  hidePaymentStatus?: boolean;
  sheetId?: string;
}) {
  const barcodeRef = useRef<SVGSVGElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const isAr = lang === 'ar';
  const t = (key: TranslationKey) => translateStrict(lang, key);
  const currency = t('currency');

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://2bsays.com';
  const qrPayload = useMemo(() => buildOrderQrPayload(order, lang, origin), [order, lang, origin]);

  useEffect(() => {
    if (barcodeRef.current) {
      try {
        JsBarcode(barcodeRef.current, order.order_number, {
          format: 'CODE128',
          displayValue: true,
          fontSize: 13,
          fontOptions: 'bold',
          font: 'JetBrains Mono, monospace',
          width: 2.2,
          height: 48,
          margin: 4,
          background: '#ffffff',
          lineColor: '#000000',
        });
      } catch {
        // fallback if barcode value contains unsupported characters
      }
    }

    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => {
        if (active) {
          setQrDataUrl(url);
          onAssetsReady?.();
        }
      })
      .catch(() => {
        if (active) {
          setQrDataUrl('');
          onAssetsReady?.();
        }
      });

    return () => {
      active = false;
    };
  }, [order.order_number, qrPayload, onAssetsReady]);

  const isFullPayment = order.payment_plan === 'full_100';
  const isPaymentVerified = order.payment_status === 'paid';
  const isOrderCancelled = order.order_status === 'cancelled';
  const isPaymentRefunded = order.payment_status === 'refunded' || order.order_status === 'refunded';
  const plannedAdvance =
    typeof order.amount_due_now === 'number' && order.amount_due_now >= 0
      ? Math.min(order.total_amount, order.amount_due_now)
      : isFullPayment
      ? order.total_amount
      : Math.round(order.total_amount * 0.5);
  const dueNow = isPaymentVerified ? plannedAdvance : 0;
  const executedPartialRefund =
    !isOrderCancelled && !isPaymentRefunded && order.refund_status === 'executed'
      ? Math.max(0, Math.min(order.total_amount, Number(order.refunded_amount || 0)))
      : 0;
  const remainingAmount =
    isOrderCancelled || isPaymentRefunded ? 0 : Math.max(0, order.total_amount - dueNow);
  const govLabel = getGovernorateLabel(order.governorate, lang);
  const statusLabel = getOrderStatusLabel(order.order_status, lang);
  const paymentLabel = getPaymentStatusLabel(order.payment_status, lang);
  const paymentMethodDisplay = formatOrderPaymentMethod(order.payment_method, order.payment_method_label, lang);

  const storeName = settings?.general.storeName || '2b SAYS';
  const storePhone = settings?.general.phone || '01554941515';
  const storeEmail = settings?.general.email || 'support@2bsays.com';
  const storeLogo = settings?.general.logoUrl || '/assets/aistudio/image_e5ac2ea5.png';

  const isTestOrder = Boolean(order.is_test || String(order.order_number || '').startsWith('TEST-'));
  const itemsCount = order.items?.length || 0;
  const compactItems = itemsCount > 5;

  return (
    <div
      id={sheetId}
      className="order-report-sheet"
      ref={sheetRef}
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        width: '794px',
        backgroundColor: '#ffffff',
        color: '#000000',
        border: '2px solid #000000',
        borderRadius: '0px',
        overflow: 'hidden',
        fontFamily: isAr ? 'Cairo, sans-serif' : 'Plus Jakarta Sans, sans-serif',
      }}
    >
      {/* Crisp Monochrome Top Rule */}
      <div style={{ height: '5px', backgroundColor: '#000000', width: '100%' }} />

      {isTestOrder && (
        <div
          style={{
            backgroundColor: '#111111',
            color: '#ffffff',
            textAlign: 'center',
            padding: '6px 16px',
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            borderBottom: '2px solid #000000',
          }}
        >
          {isAr
            ? 'فاتورة اختبار ومحاكاة (TEST) — ليست عملية بيع حقيقية'
            : 'TEST / SIMULATION INVOICE — SYNTHETIC RECORD — NOT A REAL SALE'}
        </div>
      )}

      {/* Monochrome Brand & Order Header — Pure White Background for Crisp B&W Printing */}
      <div
        style={{
          backgroundColor: '#ffffff',
          color: '#000000',
          padding: '14px 22px',
          borderBottom: '2px solid #000000',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <img
            src={storeLogo}
            alt={storeName}
            style={{
              width: '40px',
              height: '48px',
              borderRadius: '4px',
              objectFit: 'contain',
              backgroundColor: '#f3f0ee',
              border: '1.5px solid #000000',
              filter: 'grayscale(100%) contrast(1.25)',
            }}
          />
          <div>
            <div style={{ fontSize: '21px', fontWeight: 900, letterSpacing: '-0.02em', color: '#000000', lineHeight: 1.15 }}>
              {storeName}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#111111', marginTop: '2px' }}>
              {storePhone} &nbsp;|&nbsp; {storeEmail}
            </div>
          </div>
        </div>

        <div
          style={{
            textAlign: isAr ? 'left' : 'right',
            border: '2px solid #000000',
            padding: '6px 12px',
            backgroundColor: '#ffffff',
          }}
        >
          <div
            style={{
              fontSize: '10px',
              fontWeight: 800,
              color: '#000000',
              textTransform: 'uppercase',
              letterSpacing: isAr ? '0' : '0.06em',
            }}
          >
            {t('reportOfficialLabel')}
          </div>
          <div
            style={{
              fontSize: '17px',
              fontWeight: 900,
              fontFamily: 'JetBrains Mono, monospace',
              color: '#000000',
              marginTop: '1px',
              lineHeight: 1.2,
            }}
          >
            {order.order_number}
          </div>
          <div style={{ fontSize: '10.5px', color: '#111111', marginTop: '2px', fontWeight: 600 }}>
            {order.created_at.slice(0, 16)} &nbsp;/&nbsp; <strong style={{ color: '#000000' }}>{statusLabel}</strong>
          </div>
        </div>
      </div>

      {/* Compact Scannable Barcode & QR Code Strip — Pure B&W High Contrast */}
      <div
        style={{
          padding: '12px 22px',
          backgroundColor: '#ffffff',
          borderBottom: '1.5px solid #000000',
          display: 'grid',
          gridTemplateColumns: '1.45fr 0.55fr',
          alignItems: 'stretch',
          gap: '12px',
        }}
      >
        <div
          style={{
            padding: '8px 12px',
            backgroundColor: '#ffffff',
            border: '1.5px solid #000000',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#000000' }}>{t('reportBarcodeHint')}</span>
            <span
              style={{
                fontSize: '10px',
                fontFamily: 'JetBrains Mono, monospace',
                fontWeight: 800,
                color: '#000000',
                border: '1px solid #000000',
                padding: '0px 5px',
              }}
            >
              CODE-128
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '2px 0',
              backgroundColor: '#ffffff',
              overflow: 'hidden',
            }}
          >
            <svg ref={barcodeRef} style={{ width: '100%', maxWidth: '390px', height: 'auto', display: 'block' }} />
          </div>
          <div style={{ fontSize: '10px', color: '#111111', marginTop: '2px', lineHeight: 1.35, fontWeight: 600 }}>
            {t('reportQrHint')}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            padding: '8px 10px',
            backgroundColor: '#ffffff',
            border: '1.5px solid #000000',
            textAlign: 'center',
          }}
        >
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR ${order.order_number}`}
              style={{ width: '102px', height: '102px', display: 'block', imageRendering: 'pixelated' }}
            />
          )}
          <div style={{ fontSize: '10px', color: '#000000', lineHeight: 1.25 }}>
            <div style={{ fontWeight: 800, color: '#000000', fontSize: '10.5px' }}>
              {isAr ? 'امسح لعرض الطلب' : 'Scan Full Order'}
            </div>
            <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '9.5px', color: '#111111', fontWeight: 700, marginTop: '1px' }}>
              {order.order_number}
            </div>
          </div>
        </div>
      </div>

      {/* Main Compact Single-Page Body */}
      <div style={{ padding: '14px 22px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {/* Customer & Order Details */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div
            style={{
              padding: '10px 12px',
              border: '1.5px solid #000000',
              backgroundColor: '#ffffff',
            }}
          >
            <div
              style={{
                fontSize: '11.5px',
                fontWeight: 900,
                color: '#000000',
                paddingBottom: '5px',
                marginBottom: '6px',
                borderBottom: '1.5px solid #000000',
              }}
            >
              {t('reportCustomerSection')}
            </div>
            <div style={{ fontSize: '11px', lineHeight: 1.65, color: '#000000' }}>
              <div>
                <span style={{ fontWeight: 600 }}>{t('customerLabel')}: </span>
                <strong style={{ fontWeight: 800 }}>{order.customer_name}</strong>
              </div>
              <div>
                <span style={{ fontWeight: 600 }}>{t('phonePlaceholder')}: </span>
                <strong style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 800 }}>{order.phone}</strong>
              </div>
              <div>
                <span style={{ fontWeight: 600 }}>{isAr ? 'واتساب: ' : 'WhatsApp: '}</span>
                <strong style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 800 }}>
                  {order.whatsapp || order.phone}
                </strong>
              </div>
              <div>
                <span style={{ fontWeight: 600 }}>{t('deliveryAddressLabel')}: </span>
                <span style={{ fontWeight: 700 }}>
                  {order.address}, {order.city}, {govLabel}
                </span>
              </div>
              {order.notes && (
                <div
                  style={{
                    marginTop: '4px',
                    paddingTop: '4px',
                    borderTop: '1px dashed #000000',
                    color: '#000000',
                    fontWeight: 800,
                  }}
                >
                  {t('notesLabel')}: {order.notes}
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              padding: '10px 12px',
              border: '1.5px solid #000000',
              backgroundColor: '#ffffff',
            }}
          >
            <div
              style={{
                fontSize: '11.5px',
                fontWeight: 900,
                color: '#000000',
                paddingBottom: '5px',
                marginBottom: '6px',
                borderBottom: '1.5px solid #000000',
              }}
            >
              {t('reportOrderSection')}
            </div>
            <div style={{ fontSize: '11px', lineHeight: 1.65, color: '#000000' }}>
              <div>
                <span style={{ fontWeight: 600 }}>{t('orderStatusLabel')}: </span>
                <strong style={{ fontWeight: 800 }}>{statusLabel}</strong>
              </div>
              <div>
                <span style={{ fontWeight: 600 }}>{t('paymentMethodLabel')}: </span>
                <strong style={{ fontWeight: 800 }}>{paymentMethodDisplay}</strong>
                {!hidePaymentStatus && paymentLabel ? ` (${paymentLabel})` : ''}
              </div>
              {order.transaction_ref && (
                <div>
                  <span style={{ fontWeight: 600 }}>{t('transactionRefLabel')}: </span>
                  <strong style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 800 }}>{order.transaction_ref}</strong>
                </div>
              )}
              {order.shipping_carrier && (
                <div>
                  <span style={{ fontWeight: 600 }}>{t('trackCarrierLabel')}: </span>
                  <strong style={{ fontWeight: 800 }}>
                    {order.shipping_carrier}
                  </strong>
                </div>
              )}
              {order.tracking_code && (
                <div>
                  <span style={{ fontWeight: 600 }}>{t('trackWaybillLabel')}: </span>
                  <strong style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 800 }}>{order.tracking_code}</strong>
                </div>
              )}
              {order.tracking_note && (
                <div>
                  <span style={{ fontWeight: 600 }}>{t('trackUpdateNoteLabel')}: </span>
                  <span style={{ fontWeight: 700 }}>{order.tracking_note}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Itemized Products Table — Crisp B&W Grid */}
        <div style={{ border: '1.5px solid #000000', overflow: 'hidden', backgroundColor: '#ffffff' }}>
          <div
            style={{
              padding: '6px 12px',
              backgroundColor: '#ffffff',
              borderBottom: '2px solid #000000',
              fontSize: '11.5px',
              fontWeight: 900,
              color: '#000000',
            }}
          >
            {t('reportItemsSection')}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: compactItems ? '10.5px' : '11.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#ffffff', borderBottom: '1.5px solid #000000', color: '#000000' }}>
                <th style={{ padding: compactItems ? '5px 10px' : '7px 12px', textAlign: isAr ? 'right' : 'left', fontWeight: 900 }}>
                  {t('reportItemCol')}
                </th>
                <th style={{ padding: compactItems ? '5px 10px' : '7px 12px', textAlign: isAr ? 'left' : 'right', fontWeight: 900 }}>
                  {t('reportPriceCol')}
                </th>
                <th style={{ padding: compactItems ? '5px 10px' : '7px 12px', textAlign: 'center', fontWeight: 900 }}>
                  {t('reportQtyCol')}
                </th>
                <th style={{ padding: compactItems ? '5px 10px' : '7px 12px', textAlign: isAr ? 'left' : 'right', fontWeight: 900 }}>
                  {t('reportTotalCol')}
                </th>
              </tr>
            </thead>
            <tbody>
              {(order.items || []).map((item, idx) => (
                <tr
                  key={item.id}
                  style={{
                    borderBottom: idx < itemsCount - 1 ? '1px solid #000000' : 'none',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <td style={{ padding: compactItems ? '5px 10px' : '7px 12px' }}>
                    <div style={{ fontWeight: 800, color: '#000000' }}>{item.product_name}</div>
                    <div
                      style={{
                        fontSize: '10px',
                        color: '#222222',
                        fontFamily: 'JetBrains Mono, monospace',
                        fontWeight: 600,
                        marginTop: '1px',
                      }}
                    >
                      {item.product_sku}
                      {item.variant_label ? ` / ${item.variant_label}` : ''}
                    </div>
                  </td>
                  <td
                    style={{
                      padding: compactItems ? '5px 10px' : '7px 12px',
                      textAlign: isAr ? 'left' : 'right',
                      fontVariantNumeric: 'tabular-nums',
                      fontWeight: 700,
                      color: '#000000',
                    }}
                  >
                    {item.unit_price.toLocaleString()} {currency}
                  </td>
                  <td
                    style={{
                      padding: compactItems ? '5px 10px' : '7px 12px',
                      textAlign: 'center',
                      fontWeight: 900,
                      fontVariantNumeric: 'tabular-nums',
                      color: '#000000',
                    }}
                  >
                    {item.quantity}
                  </td>
                  <td
                    style={{
                      padding: compactItems ? '5px 10px' : '7px 12px',
                      textAlign: isAr ? 'left' : 'right',
                      fontWeight: 900,
                      color: '#000000',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {item.line_total.toLocaleString()} {currency}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Crystal-Clear Accounting & Cash-To-Collect Breakdown (Courier-Safe B&W) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.08fr', gap: '12px', alignItems: 'stretch' }}>
          {/* Step-by-Step Invoice Accounting */}
          <div
            style={{
              border: '1.5px solid #000000',
              backgroundColor: '#ffffff',
              color: '#000000',
              fontSize: '11px',
              fontVariantNumeric: 'tabular-nums',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                padding: '6px 12px',
                borderBottom: '1.5px solid #000000',
                fontSize: '11.5px',
                fontWeight: 900,
                color: '#000000',
              }}
            >
              {isAr ? 'تفاصيل الحساب' : 'Invoice Breakdown'}
            </div>
            <div style={{ padding: '9px 12px', display: 'flex', flexDirection: 'column', gap: '5px', flex: 1, justifyContent: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600 }}>{t('productsSubtotal')}</span>
                <strong style={{ fontWeight: 800 }}>
                  {order.subtotal.toLocaleString()} {currency}
                </strong>
              </div>
              {order.discount_amount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                  <span>
                    {t('couponDiscount')} ({order.coupon_code})
                  </span>
                  <span>
                    -{order.discount_amount.toLocaleString()} {currency}
                  </span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600 }}>{t('shippingLabel')}</span>
                <strong style={{ fontWeight: 800 }}>
                  {order.shipping_cost === 0 ? t('freeLabel') : `${order.shipping_cost.toLocaleString()} ${currency}`}
                </strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingTop: '5px',
                  marginTop: '2px',
                  borderTop: '1px solid #000000',
                  fontWeight: 800,
                }}
              >
                <span>{isAr ? 'إجمالي قيمة الطلب' : 'Total Order Value'}</span>
                <span>
                  {order.total_amount.toLocaleString()} {currency}
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingTop: '5px',
                  borderTop: '1px dashed #000000',
                  fontWeight: 900,
                }}
              >
                <span>
                  {isOrderCancelled
                    ? isAr
                      ? 'حالة الفاتورة'
                      : 'Invoice Status'
                    : isPaymentRefunded
                    ? isAr
                      ? 'حالة السداد'
                      : 'Payment Status'
                    : !isPaymentVerified
                    ? isAr
                      ? 'المدفوع المؤكد حتى الآن'
                      : 'Verified Paid So Far'
                    : dueNow === 0
                    ? isAr
                      ? 'المدفوع مسبقاً'
                      : 'Paid in Advance'
                    : isFullPayment || remainingAmount === 0
                    ? isAr
                      ? 'المدفوع مسبقاً (مؤكد بالكامل)'
                      : 'Verified Paid in Advance (100%)'
                    : isAr
                    ? 'المدفوع مسبقاً (ديبوزيت مؤكد)'
                    : 'Verified Paid in Advance (Deposit)'}
                </span>
                <span>
                  {isOrderCancelled
                    ? isAr
                      ? 'ملغاة'
                      : 'CANCELLED'
                    : isPaymentRefunded
                    ? isAr
                      ? 'تم الاسترداد'
                      : 'REFUNDED'
                    : !isPaymentVerified
                    ? `0 ${currency}`
                    : dueNow === 0
                    ? `0 ${currency}`
                    : `-${dueNow.toLocaleString()} ${currency}`}
                </span>
              </div>
              {executedPartialRefund > 0 && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    paddingTop: '4px',
                    borderTop: '1px dotted #000000',
                    fontWeight: 800,
                  }}
                >
                  <span>{isAr ? 'مبلغ مسترد جزئياً للعميل' : 'Partial Refund Issued'}</span>
                  <span>
                    -{executedPartialRefund.toLocaleString()} {currency}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Unmistakable Cash-To-Collect Box for Courier & Customer */}
          <div
            style={{
              border: '3px solid #000000',
              backgroundColor: '#ffffff',
              color: '#000000',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                padding: '6px 12px',
                borderBottom: '2px solid #000000',
                fontSize: '11.5px',
                fontWeight: 900,
                letterSpacing: isAr ? '0' : '0.04em',
              }}
            >
              {isOrderCancelled || isPaymentRefunded
                ? isAr
                  ? 'حالة الفاتورة'
                  : 'INVOICE STATUS'
                : !isPaymentVerified
                ? isAr
                  ? 'حالة الدفع (غير مؤكد بعد)'
                  : 'PAYMENT NOT YET VERIFIED'
                : isAr
                ? 'المطلوب تحصيله من العميل عند الاستلام'
                : 'AMOUNT TO COLLECT ON DELIVERY'}
            </div>

            <div
              style={{
                padding: '10px 12px',
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <div style={{ fontSize: '26px', fontWeight: 900, lineHeight: 1.1, color: '#000000' }}>
                {isOrderCancelled
                  ? isAr
                    ? 'ملغي'
                    : 'CANCELLED'
                  : isPaymentRefunded
                  ? isAr
                    ? 'مُسترد'
                    : 'REFUNDED'
                  : remainingAmount === 0
                  ? `0 ${currency}`
                  : `${remainingAmount.toLocaleString()} ${currency}`}
              </div>

              <div
                style={{
                  display: 'inline-block',
                  border: '1.5px solid #000000',
                  padding: '3px 10px',
                  fontSize: '10.5px',
                  fontWeight: 900,
                  color: '#000000',
                }}
              >
                {isOrderCancelled
                  ? isAr
                    ? 'طلب ملغي — فاتورة لاغية / لا يُحصّل أي مبلغ'
                    : 'CANCELLED — VOID / DO NOT COLLECT'
                  : isPaymentRefunded
                  ? isAr
                    ? 'تم رد المبلغ وإغلاق الفاتورة'
                    : 'ORDER REFUNDED — CLOSED'
                  : !isPaymentVerified
                  ? order.payment_status === 'rejected'
                    ? isAr
                      ? 'إيصال الدفع مرفوض — بانتظار إثبات سداد صالح'
                      : 'PAYMENT PROOF REJECTED — AWAITING VALID PAYMENT'
                    : order.payment_status === 'pending_verification'
                    ? isAr
                      ? 'إيصال الدفع قيد المراجعة — لم يُعتمد السداد بعد'
                      : 'PROOF UNDER REVIEW — PAYMENT NOT VERIFIED YET'
                    : isAr
                    ? 'بانتظار تأكيد الدفع من الإدارة'
                    : 'AWAITING ADMIN PAYMENT CONFIRMATION'
                  : remainingAmount === 0
                  ? isAr
                    ? 'مدفوع بالكامل (مؤكد) — لا يُحصّل أي مبلغ'
                    : 'VERIFIED PAID IN FULL — DO NOT COLLECT CASH'
                  : dueNow === 0
                  ? isAr
                    ? 'يُحصّل المبلغ بالكامل عند الاستلام (بدون عربون)'
                    : 'COLLECT FULL AMOUNT ON DELIVERY (NO DEPOSIT)'
                  : isAr
                  ? 'يُحصّل هذا المبلغ فقط (تم خصم الديبوزيت المؤكد)'
                  : 'COLLECT THIS AMOUNT ONLY (VERIFIED DEPOSIT DEDUCTED)'}
              </div>
            </div>
          </div>
        </div>

        {/* Single Clean Empty Handwritten Signature Box — Zero Links */}
        <div
          style={{
            marginTop: '2px',
            paddingTop: '10px',
            borderTop: '1.5px dashed #000000',
            display: 'flex',
            justifyContent: 'flex-end',
            fontSize: '11px',
            color: '#000000',
          }}
        >
          <div
            style={{
              width: '320px',
              padding: '10px 14px',
              border: '1.5px solid #000000',
              backgroundColor: '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '84px',
            }}
          >
            <div style={{ fontWeight: 900, color: '#000000', fontSize: '11.5px' }}>
              {isAr ? 'التوقيع' : 'Signature'}
            </div>
            <div style={{ borderTop: '1px dotted #000000', marginTop: '44px' }} />
          </div>
        </div>
      </div>
    </div>
  );
}
