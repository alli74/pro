import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { getGovernorateLabel, getOrderStatusLabel, getPaymentStatusLabel, type Lang } from '../i18n';
import type { Order } from '../types';
import { getVerifiedTrackingLink } from './whatsappMessaging';

export function buildOrderTrackUrl(order: Order, origin: string): string {
  return `${origin}/track-order?order=${encodeURIComponent(order.order_number)}&phone=${encodeURIComponent(order.phone)}`;
}

/**
 * Compact, scannable payload encoded inside the PDF QR Code containing
 * complete customer, item, payment, deposit, and tracking details.
 */
export function buildOrderQrPayload(order: Order, _lang: Lang, origin: string): string {
  return buildOrderTrackUrl(order, origin);
}

/**
 * Complete, neatly structured WhatsApp report containing all customer,
 * order, 50% deposit, and tracking details.
 */
function formatPaymentMethodLocalized(method: string, lang: Lang): string {
  const key = String(method || '').toLowerCase();
  if (lang === 'en') {
    switch (key) {
      case 'instapay':
        return 'InstaPay';
      case 'whatsapp':
        return 'WhatsApp Confirmed';
      case 'cod':
      case 'cash':
        return 'Cash on Delivery';
      case 'vodafone_cash':
        return 'Vodafone Cash';
      case 'bank_transfer':
        return 'Bank Transfer';
      case 'card':
        return 'Card Payment';
      default:
        return method ? 'Electronic Transfer' : 'Not specified';
    }
  }
  switch (key) {
    case 'instapay':
      return 'إنستاباي';
    case 'whatsapp':
      return 'واتساب';
    case 'cod':
    case 'cash':
      return 'الدفع عند الاستلام';
    case 'vodafone_cash':
      return 'فودافون كاش';
    case 'bank_transfer':
      return 'تحويل بنكي';
    case 'card':
      return 'بطاقة بنكية';
    default:
      return method ? 'تحويل إلكتروني' : 'غير محدد';
  }
}

export function buildFullWhatsappReportText(order: Order, lang: Lang, origin: string): string {
  const isFullPayment = order.payment_plan === 'full_100';
  const dueNow =
    typeof order.amount_due_now === 'number' && order.amount_due_now >= 0
      ? Math.min(order.total_amount, order.amount_due_now)
      : isFullPayment
      ? order.total_amount
      : Math.round(order.total_amount * 0.5);
  const remainingAmount = Math.max(0, order.total_amount - dueNow);
  const gov = getGovernorateLabel(order.governorate, lang);
  const statusLabel = getOrderStatusLabel(order.order_status, lang);
  const paymentLabel = getPaymentStatusLabel(order.payment_status, lang);
  // Strictly gate tracking link so it is NEVER included before actual shipment with a valid tracking code
  const verifiedTrackUrl = getVerifiedTrackingLink(order, origin);

  if (lang === 'en') {
    const itemsText = (order.items || [])
      .map(
        (item, idx) =>
          `${idx + 1}. *${item.product_name}*${item.variant_label ? ` (${item.variant_label})` : ''}\n   SKU: ${item.product_sku} | Qty: ${item.quantity} | ${item.line_total.toLocaleString('en-US')} EGP`
      )
      .join('\n');

    return [
      `*2b SAYS Order Summary*`,
      `--------------------------------`,
      `*Order Number:* ${order.order_number}`,
      `*Date:* ${order.created_at.slice(0, 16)}`,
      `*Status:* ${statusLabel}`,
      ``,
      `*Customer & Delivery Details:*`,
      `- Name: ${order.customer_name}`,
      `- Phone: ${order.phone}`,
      `- WhatsApp: ${order.whatsapp || order.phone}`,
      `- Address: ${order.address}, ${order.city}, ${gov}`,
      order.notes ? `- Customer Notes: ${order.notes}` : '',
      ``,
      `*Items:*`,
      itemsText,
      ``,
      `*Payment & Financial Summary:*`,
      `- Subtotal: ${order.subtotal.toLocaleString('en-US')} EGP`,
      order.discount_amount > 0 ? `- Discount (${order.coupon_code || ''}): -${order.discount_amount.toLocaleString('en-US')} EGP` : '',
      `- Shipping: ${order.shipping_cost === 0 ? 'Free' : `${order.shipping_cost.toLocaleString('en-US')} EGP`}`,
      `- *Grand Total:* ${order.total_amount.toLocaleString('en-US')} EGP`,
      isFullPayment
        ? `- *Payment Plan:* Full Payment = ${dueNow.toLocaleString('en-US')} EGP`
        : `- *Payment Plan (50% Deposit to Start Production):* ${dueNow.toLocaleString('en-US')} EGP`,
      `- *Remaining on Delivery:* ${remainingAmount === 0 ? '0 EGP (Paid in Full)' : `${remainingAmount.toLocaleString('en-US')} EGP`}`,
      `- Payment Method: ${formatPaymentMethodLocalized(order.payment_method, 'en')} (${paymentLabel})`,
      order.transaction_ref ? `- Transfer Reference: ${order.transaction_ref}` : '',
      order.shipping_carrier ? `- Carrier: ${order.shipping_carrier}` : '',
      order.tracking_code ? `- Tracking Number: ${order.tracking_code}` : '',
      ...(verifiedTrackUrl ? ['', `*Shipment Tracking Link:*`, verifiedTrackUrl] : []),
    ]
      .filter((line) => line !== undefined && line !== null && line !== '')
      .join('\n');
  }

  const itemsText = (order.items || [])
    .map(
      (item, idx) =>
        `${idx + 1}. *${item.product_name}*${item.variant_label ? ` (${item.variant_label})` : ''}\n   الكود: ${item.product_sku} | الكمية: ${item.quantity} | ${item.line_total.toLocaleString('en-US')} ج.م`
    )
    .join('\n');

  return [
    `*ملخص طلب من 2b SAYS*`,
    `--------------------------------`,
    `*رقم الطلب:* ${order.order_number}`,
    `*التاريخ:* ${order.created_at.slice(0, 16)}`,
    `*الحالة:* ${statusLabel}`,
    ``,
    `*بيانات العميل والتوصيل:*`,
    `- الاسم: ${order.customer_name}`,
    `- الهاتف: ${order.phone}`,
    `- واتساب: ${order.whatsapp || order.phone}`,
    `- العنوان: ${order.address}، ${order.city}، ${gov}`,
    order.notes ? `- ملاحظات العميل: ${order.notes}` : '',
    ``,
    `*تفاصيل المنتجات:*`,
    itemsText,
    ``,
    `*الملخص المالي وخطة الدفع:*`,
    `- المجموع الفرعي: ${order.subtotal.toLocaleString('en-US')} ج.م`,
    order.discount_amount > 0 ? `- الخصم (${order.coupon_code || ''}): -${order.discount_amount.toLocaleString('en-US')} ج.م` : '',
    `- الشحن: ${order.shipping_cost === 0 ? 'مجاني' : `${order.shipping_cost.toLocaleString('en-US')} ج.م`}`,
    `- *الإجمالي الكلي:* ${order.total_amount.toLocaleString('en-US')} ج.م`,
    isFullPayment
      ? `- *خطة الدفع:* سداد المبلغ بالكامل = ${dueNow.toLocaleString('en-US')} ج.م`
      : `- *خطة الدفع (عربون 50% لبدء التجهيز):* ${dueNow.toLocaleString('en-US')} ج.م`,
    `- *المتبقي عند الاستلام:* ${remainingAmount === 0 ? '0 ج.م (مدفوع بالكامل)' : `${remainingAmount.toLocaleString('en-US')} ج.م`}`,
    `- طريقة الدفع: ${formatPaymentMethodLocalized(order.payment_method, 'ar')} (${paymentLabel})`,
    order.transaction_ref ? `- رقم مرجع التحويل: ${order.transaction_ref}` : '',
    order.shipping_carrier ? `- شركة الشحن: ${order.shipping_carrier}` : '',
    order.tracking_code ? `- رقم البوليصة: ${order.tracking_code}` : '',
    ...(verifiedTrackUrl ? ['', `*رابط متابعة الشحنة:*`, verifiedTrackUrl] : []),
  ]
    .filter((line) => line !== undefined && line !== null && line !== '')
    .join('\n');
}

let cachedFontEmbedCssPromise: Promise<string> | null = null;

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read font blob'));
    reader.readAsDataURL(blob);
  });
}

async function buildSafeFontEmbedCss(): Promise<string> {
  if (cachedFontEmbedCssPromise) return cachedFontEmbedCssPromise;

  cachedFontEmbedCssPromise = (async () => {
    try {
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
      const googleFontUrls = links
        .map((l) => l.href)
        .filter((href) => href.startsWith('https://fonts.googleapis.com/'));

      if (googleFontUrls.length === 0) return '';

      const cssParts = await Promise.all(
        googleFontUrls.map(async (sheetUrl) => {
          try {
            const res = await fetch(sheetUrl, { mode: 'cors', credentials: 'omit' });
            if (!res.ok) return '';
            let cssText = await res.text();
            const urlMatches = Array.from(cssText.matchAll(/url\(["']?([^"')]+)["']?\)/g));
            const uniqueUrls = Array.from(new Set(urlMatches.map((m) => m[1])));

            const replacements = await Promise.all(
              uniqueUrls.map(async (rawUrl) => {
                try {
                  const absUrl = rawUrl.startsWith('http') ? rawUrl : new URL(rawUrl, sheetUrl).href;
                  const fontRes = await fetch(absUrl, { mode: 'cors', credentials: 'omit' });
                  if (!fontRes.ok) return null;
                  const dataUrl = await blobToDataUrl(await fontRes.blob());
                  return dataUrl ? ([rawUrl, dataUrl] as const) : null;
                } catch {
                  return null;
                }
              })
            );

            for (const pair of replacements) {
              if (pair) {
                cssText = cssText.split(pair[0]).join(pair[1]);
              }
            }
            return cssText;
          } catch {
            return '';
          }
        })
      );

      return cssParts.filter(Boolean).join('\n');
    } catch {
      return '';
    }
  })();

  return cachedFontEmbedCssPromise;
}

async function buildOrderReportPdfDocument(element: HTMLElement): Promise<jsPDF> {
  const fontEmbedCSS = await buildSafeFontEmbedCss();

  const dataUrl = await toPng(element, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
    fontEmbedCSS,
  });

  const img = new Image();
  img.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to render order report image.'));
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 6;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;
  const scale = Math.min(maxWidth / img.width, maxHeight / img.height);
  const renderWidth = img.width * scale;
  const renderHeight = img.height * scale;
  const offsetX = (pageWidth - renderWidth) / 2;
  const offsetY = margin;

  pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, renderWidth, renderHeight, undefined, 'FAST');

  return pdf;
}

export async function exportOrderElementToPdfBlob(element: HTMLElement): Promise<Blob> {
  const pdf = await buildOrderReportPdfDocument(element);
  return pdf.output('blob');
}

export async function exportOrderElementToPdf(element: HTMLElement, orderNumber: string): Promise<void> {
  const pdf = await buildOrderReportPdfDocument(element);
  pdf.save(`2b-SAYS-Order-${orderNumber}.pdf`);
}
