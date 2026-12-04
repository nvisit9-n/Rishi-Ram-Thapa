import firebaseConfig from '../../firebase-applet-config.json';

const ANALYTICS_CONSENT_KEY = 'rishi_analytics_consent_v1';

export type AnalyticsConsentState = 'granted' | 'denied';

export interface AnalyticsRuntimeConfig {
  measurementId: string;
  ga4ScriptConfigured: boolean;
  reportingApiConfigured: boolean;
  consent: AnalyticsConsentState;
  doNotTrack: boolean;
  active: boolean;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let initializedMeasurementId = '';
let lastTrackedRoute = '';
let lastTrackedTimestamp = 0;

export function getConfiguredMeasurementId(): string {
  const fromEnv = (import.meta.env?.VITE_GA4_MEASUREMENT_ID as string | undefined)?.trim() || '';
  const fromFirebase =
    ((firebaseConfig as { measurementId?: string }).measurementId || '').trim();
  const candidate = fromEnv || fromFirebase;
  return /^G-[A-Z0-9]{6,16}$/i.test(candidate) ? candidate : '';
}

export function isDoNotTrackEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.doNotTrack === '1' || (window as { doNotTrack?: string }).doNotTrack === '1';
}

export function getAnalyticsConsent(): AnalyticsConsentState {
  if (typeof window === 'undefined') return 'granted';
  try {
    const val = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return val === 'denied' ? 'denied' : 'granted';
  } catch {
    return 'granted';
  }
}

export function setAnalyticsConsent(next: AnalyticsConsentState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, next);
  } catch {
    // Ignore storage write errors
  }
  const measurementId = getConfiguredMeasurementId();
  if (measurementId) {
    (window as unknown as Record<string, boolean>)[`ga-disable-${measurementId}`] =
      next === 'denied';
  }
}

export function getAnalyticsRuntimeConfig(): AnalyticsRuntimeConfig {
  const measurementId = getConfiguredMeasurementId();
  const consent = getAnalyticsConsent();
  const doNotTrack = isDoNotTrackEnabled();
  const ga4ScriptConfigured = Boolean(measurementId);
  return {
    measurementId,
    ga4ScriptConfigured,
    reportingApiConfigured: false, // Requires server-side GA4 Data API proxy or OAuth analytics.readonly
    consent,
    doNotTrack,
    active: ga4ScriptConfigured && consent === 'granted' && !doNotTrack,
  };
}

/**
 * Normalizes SPA paths for analytics so query strings / potential PII are stripped
 * and private admin routes are excluded from public visitor metrics.
 */
export function sanitizePathForAnalytics(pathname: string): string | null {
  const clean = (pathname || '/').split('?')[0].split('#')[0].trim() || '/';
  if (clean.startsWith('/admin')) {
    return null;
  }
  return clean;
}

export function resetAnalyticsDeduplicationForTest(): void {
  lastTrackedRoute = '';
  lastTrackedTimestamp = 0;
}

export function initAnalyticsIfPermitted(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const cfg = getAnalyticsRuntimeConfig();
  if (!cfg.active) return false;

  if (initializedMeasurementId === cfg.measurementId) return true;

  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }

  window.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  window.gtag('js', new Date());
  window.gtag('config', cfg.measurementId, {
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_flags: 'SameSite=Lax;Secure',
  });

  const scriptId = 'ga4-gtag-script';
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cfg.measurementId)}`;
    document.head.appendChild(script);
  }

  initializedMeasurementId = cfg.measurementId;
  return true;
}

/**
 * Tracks a deduplicated SPA route view when GA4 is configured, consented, and not an admin path.
 * Returns true if an analytics event was emitted (or accepted in dry-run tests).
 */
export function trackPageView(
  pathname: string,
  title: string,
  options: { now?: number; emitter?: (event: { page_path: string; page_title: string }) => void } = {}
): boolean {
  const safePath = sanitizePathForAnalytics(pathname);
  if (!safePath) return false;

  const now = options.now ?? Date.now();
  // Prevent React.StrictMode double-invocation or rapid duplicate same-path triggers within 800ms
  if (safePath === lastTrackedRoute && now - lastTrackedTimestamp < 800) {
    return false;
  }

  if (options.emitter) {
    lastTrackedRoute = safePath;
    lastTrackedTimestamp = now;
    options.emitter({ page_path: safePath, page_title: title });
    return true;
  }

  if (!initAnalyticsIfPermitted() || !window.gtag) {
    return false;
  }

  lastTrackedRoute = safePath;
  lastTrackedTimestamp = now;
  window.gtag('event', 'page_view', {
    page_path: safePath,
    page_title: title,
  });
  return true;
}
