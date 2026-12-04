import * as Sentry from "@sentry/react";
import { createPrivacyOptions, PUBLIC_SENTRY_DSN, scrubData } from "./privacyOptions";
import { resolveSampleRate } from "./sampleRate";
import { recoverFromStaleChunk } from "./staleChunkReload";

const DEFAULT_SENTRY_TUNNEL = "/api/sentry-tunnel";

function isLoopbackDsn(dsn: string): boolean {
  try {
    const { hostname } = new URL(dsn);
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]" || hostname === "::1";
  } catch {
    return false;
  }
}

/** Llamada explícita desde instrument-client.ts, antes de hidratar la aplicación. */
export function initClientSentry(): void {
  const mode = import.meta.env.MODE;
  const environment = import.meta.env.VITE_SENTRY_ENVIRONMENT?.trim() || mode;
  const dsn = import.meta.env.VITE_SENTRY_DSN ?? PUBLIC_SENTRY_DSN;
  const forced = import.meta.env.VITE_SENTRY_FORCE === "1";
  const enabled = mode === "production" || forced;
  if (typeof window === "undefined" || !dsn || !enabled || mode === "test") return;
  try {
    if (Sentry.getClient()) return;
    const options = createClientSentryOptions(environment, dsn);
    if (isLoopbackDsn(dsn) && !forced) {
      options.enabled = false;
      options.beforeSend = () => null;
      options.sendClientReports = false;
      options.transport = () => ({
        send: () => Promise.resolve({ statusCode: 200 }),
        flush: () => Promise.resolve(true),
      });
    }
    Sentry.init(options);
    Sentry.setTag("app", "liftgo-erp");
  } catch { /* El monitoreo no interrumpe la hidratación del ERP. */ }
}

/**
 * Una pestaña abierta durante una publicación pide partes que ya no existen y
 * la app se recarga sola. Ese caso recuperado no es un incidente; si la guarda
 * de recargas se agota, el fallo persistente sí se reporta.
 */
function isRecoveredStaleChunkEvent(event: { message?: string; exception?: { values?: { value?: string }[] } }): boolean {
  const texts = [event.message, ...(event.exception?.values ?? []).map((value) => value.value)];
  return texts.some((text) => recoverFromStaleChunk(text));
}

function isOfflineNetworkEvent(event: { message?: string; exception?: { values?: { value?: string }[] } }): boolean {
  if (typeof navigator === "undefined" || navigator.onLine !== false) return false;
  const texts = [event.message, ...(event.exception?.values ?? []).map((value) => value.value)];
  return texts.some((text) => typeof text === "string" && /failed to fetch|networkerror|load failed/i.test(text));
}

export function createClientSentryOptions(environment: string, dsn: string): Sentry.BrowserOptions {
  const privacy = createPrivacyOptions();
  const rawTunnel = import.meta.env.VITE_SENTRY_TUNNEL;
  const tunnel = rawTunnel === undefined ? DEFAULT_SENTRY_TUNNEL : (rawTunnel.trim() || undefined);
  const tracesSampleRate = resolveSampleRate(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE, 0);
  return {
    dsn,
    tunnel,
    environment,
    release: `liftgo@${import.meta.env.VITE_APP_VERSION ?? "unknown"}`,
    ...privacy,
    beforeSend(event) {
      if (isRecoveredStaleChunkEvent(event) || isOfflineNetworkEvent(event)) return null;
      return privacy.beforeSend(event);
    },
    enhanceFetchErrorMessages: "report-only",
    // Trazas desactivadas por defecto (opt-in vía VITE_SENTRY_TRACES_SAMPLE_RATE para cuidar cuota del free tier);
    // Session Replay permanece desactivado para conservar privacidad estricta.
    tracesSampleRate,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    ignoreErrors: ["ResizeObserver loop limit exceeded", "ResizeObserver loop completed with undelivered notifications"],
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === "ui.input" || breadcrumb.category === "ui.click" || breadcrumb.category === "console") return null;
      return scrubData(breadcrumb) as typeof breadcrumb;
    },
  };
}

export { Sentry };
