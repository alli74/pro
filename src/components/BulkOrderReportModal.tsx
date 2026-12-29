import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OrderReportSheet } from './OrderReportSheet';
import type { Order } from '../types';

export function BulkOrderReportModal({
  orders,
  open,
  onClose,
}: {
  orders: Order[];
  open: boolean;
  onClose: () => void;
}) {
  const { settings, lang, t } = useStore();
  const isAr = lang === 'ar';
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('printing-bulk-reports');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('printing-bulk-reports');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open || orders.length === 0) return null;

  return createPortal(
    <div
      id="printable-bulk-order-reports"
      className="admin-shell fixed inset-0 z-[135] bg-zinc-950/75 backdrop-blur-sm flex items-start justify-center p-2 sm:p-6 pb-safe-lg overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        id="printable-bulk-order-reports-dialog"
        className="w-full max-w-[860px] rounded-2xl bg-zinc-100 border border-zinc-300 shadow-2xl overflow-hidden my-2 sm:my-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print bg-white border-b border-zinc-200 px-3.5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-zinc-950">
              {isAr
                ? `طباعة جماعية (${orders.length} طلب — ورقة A4 لكل طلب)`
                : `Bulk Print (${orders.length} Orders — 1 A4 Sheet Each)`}
            </h2>
            <p className="text-[11px] text-zinc-500">
              {isAr
                ? 'تصميم أبيض وأسود فقط مخصص للطابعات الحرارية والليزر، كل فاتورة في صفحة مستقلة.'
                : 'Pure 2-color B&W layout optimized for laser printing — each order on its own A4 page.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-lg bg-zinc-950 text-white text-xs font-bold hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>{isAr ? `طباعة الكل (${orders.length})` : `Print All (${orders.length})`}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('aria.close')}
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          id="printable-bulk-order-reports-body"
          className="p-3 sm:p-6 space-y-6 flex flex-col items-start md:items-center overflow-x-auto"
        >
          {orders.map((ord) => (
            <div key={ord.id} className="bulk-print-page">
              <OrderReportSheet
                order={ord}
                settings={settings}
                lang={lang}
                sheetId={`printable-order-report-${ord.id}`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
