import { handleStaleChunkPreloadError, recoverFromStaleChunk } from "./staleChunkReload";

let installed = false;

function rejectionMessage(event: PromiseRejectionEvent): string {
  return event.reason instanceof Error ? event.reason.message : String(event.reason ?? "");
}

/**
 * Listeners globales de recarga controlada ante chunks stale (portado de
 * main.tsx). La guarda de máx. 2 recargas por 30s vive en staleChunkReload.ts.
 * No-op fuera del navegador (SSR) e idempotente ante reinstalaciones.
 */
export function installStaleChunkRecovery(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("vite:preloadError", handleStaleChunkPreloadError);
  window.addEventListener("error", (event) => {
    recoverFromStaleChunk(event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    recoverFromStaleChunk(rejectionMessage(event));
  });
}
