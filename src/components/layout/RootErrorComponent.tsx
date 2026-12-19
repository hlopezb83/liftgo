import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { ErrorDiagnostic } from "@/components/feedback/ErrorDiagnostic";
import { createLocalId } from "@/lib/ids/localId";
import { captureOperationalError } from "@/lib/observability/captureOperationalError";
import { reportLovableError } from "@/lib/observability/lovable-error-reporting";
import { clearStaleChunkReloadGuard, isStaleChunkMessage, recoverFromStaleChunk } from "@/lib/observability/staleChunkReload";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? "");
}

/** `errorComponent` de la ruta raíz de TanStack Router. */
export function RootErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const isChunkError = isStaleChunkMessage(errorMessage(error));
  const requestId = useMemo(() => {
    void error;
    return createLocalId();
  }, [error]);
  console.error(error);
  useEffect(() => {
    // Versión obsoleta tras publicar: la app se recarga sola y no se reporta.
    if (recoverFromStaleChunk(errorMessage(error))) return;
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    captureOperationalError(error, { phase: "route", errorCode: "INTERNAL_ERROR", requestId });
  }, [error, requestId]);
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4 max-w-sm text-center px-4">
        <h1 className="text-lg font-medium text-foreground">Esta página no cargó</h1>
        <p className="text-sm text-muted-foreground">
          {isChunkError
            ? "No se pudo cargar una parte de la app. La recarga automática se detuvo; puedes recargar manualmente. La captura sin guardar podría perderse."
            : "Ocurrió un error inesperado. Puedes reintentar o volver al inicio."}
        </p>
        <ErrorDiagnostic error={error} title="Esta página no cargó" phase="route" requestId={requestId} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground min-h-11 transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            onClick={() => {
              if (isChunkError) {
                clearStaleChunkReloadGuard();
                window.location.reload();
                return;
              }
              void router.invalidate();
              reset();
            }}
          >
            {isChunkError ? "Recargar app" : "Reintentar"}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input px-4 py-2 text-sm font-medium text-foreground min-h-11 transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Ir al inicio
          </a>
        </div>
      </div>
    </div>
  );
}
