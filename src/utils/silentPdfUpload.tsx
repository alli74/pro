import React from 'react';
import { createRoot } from 'react-dom/client';
import { OrderReportSheet } from '../components/OrderReportSheet';
import { exportOrderElementToPdfBlob } from './orderReportPdf';
import { apiFetch } from '../lib/localApi';
import type { Lang } from '../i18n';
import type { Order, StoreSettings } from '../types';

/**
 * Silently renders the print-ready A4 Order Report (with Code-128 Barcode + QR Code),
 * converts it to a PDF Blob, and delivers it straight to the Admin Dashboard endpoint.
 */
export async function generateAndUploadOrderPdf(
  order: Order,
  settings: StoreSettings | null,
  lang: Lang,
  idempotencyKey: string
): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.pointerEvents = 'none';
  container.style.zIndex = '-1';
  document.body.appendChild(container);

  const root = createRoot(container);

  try {
    const sheetRef = React.createRef<HTMLDivElement>();

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = setTimeout(done, 1500);
      root.render(
        <OrderReportSheet
          order={order}
          settings={settings}
          lang={lang}
          sheetRef={sheetRef}
          onAssetsReady={() => {
            clearTimeout(timer);
            setTimeout(done, 120);
          }}
        />
      );
    });

    if (document.fonts?.ready) {
      await document.fonts.ready.catch(() => undefined);
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const element = sheetRef.current;
    if (!element) return null;

    const blob = await exportOrderElementToPdfBlob(element);
    const fd = new FormData();
    fd.append('file', blob, `bimmypo-Order-${order.order_number}.pdf`);
    fd.append('idempotencyKey', idempotencyKey);

    const res = await apiFetch(`/api/store/orders/${encodeURIComponent(order.order_number)}/pdf`, {
      method: 'POST',
      body: fd,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { pdf_report_url?: string };
    return data.pdf_report_url || null;
  } catch {
    return null;
  } finally {
    root.unmount();
    container.remove();
  }
}
