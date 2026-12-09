// Privacy-respecting analytics loader activated ONLY when environment variables are explicitly configured.

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

let gaInitialized = false;
let clarityInitialized = false;

export function initAnalyticsOnce() {
  const gaId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim();
  const clarityId = (import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined)?.trim();

  if (gaId && !gaInitialized && /^G-[A-Z0-9]+$/i.test(gaId)) {
    gaInitialized = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', gaId, { send_page_view: false });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.appendChild(script);
  }

  if (clarityId && !clarityInitialized && /^[a-z0-9]+$/i.test(clarityId)) {
    clarityInitialized = true;
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`;
    window.clarity =
      window.clarity ||
      function clarityStub(...args: unknown[]) {
        ((window.clarity as { q?: unknown[] }).q = (window.clarity as { q?: unknown[] }).q || []).push(args);
      };
    document.head.appendChild(script);
  }
}

export function trackPageView(route: string, title: string) {
  const pathname = route.split('?')[0] || '/';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return;

  initAnalyticsOnce();

  const gaId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim();
  if (gaId && typeof window.gtag === 'function') {
    window.gtag('event', 'page_view', {
      page_title: title,
      page_location: window.location.href,
      page_path: route,
    });
  }
}
