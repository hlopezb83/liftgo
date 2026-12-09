import { ReactNode } from "react";
import { BackIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { readSessionParams } from "@/hooks/filters/sessionStorage";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import type { HistoryState } from "@tanstack/react-router";

interface DetailPageHeaderProps {
  title: string;
  subtitle?: string;
  badges?: ReactNode;
  backTo: string;
  /** Carry only the caller's validated return context to the destination. */
  backState?: HistoryState;
  /** Disable cached filters when backTo is the exact captured origin. */
  restoreListFilters?: boolean;
  actions?: ReactNode;
  /** Acción primaria, se muestra primero en la barra de acciones. */
  primaryAction?: ReactNode;
}

/**
 * v7.302.2: el regreso pasa a ser un botón con etiqueta ("← Volver") en su
 * propio renglón, igual que en `FormPageHeader`, para que detalle y edición se
 * lean como la misma familia y el título quede alineado con las tarjetas.
 */
export function DetailPageHeader({ title, subtitle, badges, backTo, backState, actions, primaryAction, restoreListFilters = true }: DetailPageHeaderProps) {
  const navigate = useNavigateTransition();

  const handleBack = () => {
    if (!restoreListFilters || /[?#]/.test(backTo)) {
      if (backState === undefined) navigate(backTo);
      else navigate(backTo, { state: backState });
      return;
    }
    // F4: reutiliza el guard try/catch centralizado en sessionStorage.ts.
    const savedParams = readSessionParams(backTo).toString();
    navigate(savedParams ? `${backTo}?${savedParams}` : backTo);
  };

  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleBack}
        aria-label="Volver"
        className="-ml-2 h-7 max-md:h-11 px-2 text-muted-foreground hover:text-foreground"
      >
        <BackIcon className="h-3.5 w-3.5 mr-1" />
        Volver
      </Button>
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start lg:justify-between">
        <div className="min-w-0 lg:flex-1 lg:min-w-[20rem]">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight line-clamp-2" title={title}>{title}</h1>
          {subtitle && <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2" title={typeof subtitle === "string" ? subtitle : undefined}>{subtitle}</p>}
          {badges && <div className="flex items-center gap-2 flex-wrap mt-1">{badges}</div>}
        </div>
        {(primaryAction || actions) && (
          <div className="flex min-w-0 gap-2 flex-wrap items-center">
            {primaryAction}
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
