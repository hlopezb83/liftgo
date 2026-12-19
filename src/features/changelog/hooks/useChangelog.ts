import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { notifyError } from "@/lib/ui/appFeedback";
import { changelogQueries } from "../lib/queryKeys";

export function useChangelog() {
  const query = useQuery({
    ...changelogQueries.list(),
    gcTime: Infinity,
    retry: 2,
    meta: { silent: true },
  });
  const lastNotifiedError = useRef<unknown>(null);
  useEffect(() => {
    if (!query.error) {
      lastNotifiedError.current = null;
      return;
    }
    if (lastNotifiedError.current === query.error) return;
    lastNotifiedError.current = query.error;
    notifyError({ error: query.error, title: "No se pudo cargar el historial de cambios" });
  }, [query.error]);
  return query;
}

/**
 * Histórico completo (`/changelog.json`, ~650 KB). Solo se activa cuando el
 * usuario pide ver todas las versiones desde `/changelog`.
 */
export function useChangelogArchive(enabled: boolean) {
  const query = useQuery({
    ...changelogQueries.list({ scope: "archive" }),
    enabled,
    gcTime: Infinity,
    retry: 1,
    meta: { silent: true },
  });
  const lastNotifiedError = useRef<unknown>(null);
  useEffect(() => {
    if (!query.error) {
      lastNotifiedError.current = null;
      return;
    }
    if (lastNotifiedError.current === query.error) return;
    lastNotifiedError.current = query.error;
    notifyError({ error: query.error, title: "No se pudo cargar el historial completo" });
  }, [query.error]);
  return query;
}


export function useChangelogEntry(version: string | null, enabled = true) {
  return useQuery({
    ...changelogQueries.detail(version ?? ""),
    enabled: enabled && !!version,
    gcTime: Infinity,
    retry: 1,
  });
}

/**
 * R-Perf P0-3.3: la versión que se muestra en el sidebar viene de
 * `VITE_APP_VERSION` (inyectado en build desde public/version.json — 72B),
 * NO de `useChangelog()` (que descarga 132 KB gz solo para leer `data[0].version`).
 * `useChangelog` queda restringido a `/changelog` y al contexto de feedback.
 */
export function useCurrentVersion(): string | null {
  const v = import.meta.env.VITE_APP_VERSION as string | undefined;
  if (v && v !== "unknown") return v;
  // Fallback defensivo si el prebuild no corrió (dev local sin gen-version).
  return null;
}
