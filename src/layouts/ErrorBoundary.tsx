import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorDiagnostic } from "@/components/feedback/ErrorDiagnostic";
import { WarnIcon, RefreshIcon, HomeIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { createLocalId } from "@/lib/ids/localId";
import { captureOperationalError } from "@/lib/observability/captureOperationalError";
import { Sentry } from "@/lib/observability/sentry";
import {
  clearStaleChunkReloadGuard,
  isStaleChunkMessage,
  recoverFromStaleChunk,
} from "@/lib/observability/staleChunkReload";
import { redactDiagnosticText } from "@/lib/ui/errorReportJson";

interface Props {
  children: ReactNode;
  /** UI alternativa para errores acotados (ej. dentro de un módulo). */
  fallback?: ReactNode;
  /** "app" ocupa pantalla completa; "route" se queda dentro del shell. */
  scope?: "app" | "route";
  /** Etiqueta humana del módulo/ruta, ej. "Flota". */
  routeLabel?: string;
  /** Destino del botón "Ir al inicio". Default "/". */
  homeHref?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  isChunkError: boolean;
  requestId: string | null;
}

/**
 * Captura errores de render en el subárbol y muestra una UI minimalista
 * industrial con acciones de recuperación. Evita pantalla en blanco global.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null, isChunkError: false, requestId: null };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      isChunkError: isStaleChunkMessage(error?.message ?? ""),
      requestId: createLocalId(),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ErrorBoundary]", error, info.componentStack);
    // M-22: la guarda anti-bucle vive en `@/lib/staleChunkReload`. Una versión
    // obsoleta que se recarga sola no es incidente; si se rinde, sí se reporta.
    if (recoverFromStaleChunk(error?.message)) return;
    Sentry.withScope((scope) => {
      scope.setTag("scope", this.props.scope ?? "app");
      if (this.props.routeLabel) scope.setTag("routeLabel", this.props.routeLabel);
      scope.setContext("react", { componentStack: info.componentStack });
      captureOperationalError(error, {
        phase: "render",
        errorCode: "INTERNAL_ERROR",
        requestId: this.state.requestId ?? undefined,
      });
    });
  }

  private handleReload = (): void => {
    // Recarga manual explícita del usuario: se permite siempre.
    clearStaleChunkReloadGuard();
    window.location.reload();
  };

  private handleGoHome = (): void => {
    window.location.href = this.props.homeHref ?? "/";
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    const { scope = "app", routeLabel, homeHref } = this.props;
    const { isChunkError, error, requestId } = this.state;

    const title = isChunkError
      ? "No se pudo cargar una parte de la app"
      : routeLabel
        ? `No se pudo cargar el módulo ${routeLabel}`
        : "Algo salió mal";

    const description = isChunkError
      ? "La recarga automática se detuvo. Puedes refrescar la app manualmente; la captura sin guardar podría perderse."
      : "Se produjo un error inesperado. Intenta refrescar la app o volver al inicio. Si el problema persiste, contacta al administrador.";

    const containerCls =
      scope === "route"
        ? "min-h-[60vh] flex items-center justify-center p-6"
        : "min-h-screen flex items-center justify-center bg-background p-6";

    return (
      <div className={containerCls}>
        <div className="max-w-md w-full bg-card border border-border rounded-lg p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="rounded-full bg-destructive/10 p-2">
              <WarnIcon className="h-5 w-5 text-destructive" />
            </div>
            <h1 className="text-lg font-semibold text-foreground">{title}</h1>
          </div>
          <p className="text-sm text-muted-foreground mb-6">{description}</p>
          {error?.message && !isChunkError && (
            <details className="mb-6">
              <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                Ver detalles técnicos
              </summary>
              <pre className="mt-2 text-xs bg-muted p-3 rounded overflow-auto max-h-32 text-muted-foreground font-mono whitespace-pre-wrap break-words">
                {redactDiagnosticText(error.message)}
              </pre>
            </details>
          )}
          {error && (
            <div className="mb-4">
              <ErrorDiagnostic error={error} title={title} phase="render" requestId={requestId ?? undefined} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={this.handleReload} className="flex-1" variant="default">
              <RefreshIcon className="h-4 w-4 mr-2" />
              Refrescar app
            </Button>
            {(scope === "app" || Boolean(homeHref)) && (
              <Button onClick={this.handleGoHome} className="flex-1" variant="outline">
                <HomeIcon className="h-4 w-4 mr-2" />
                Ir al inicio
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
