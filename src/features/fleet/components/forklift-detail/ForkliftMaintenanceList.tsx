import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { MaintenanceIcon } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Tables } from "@/integrations/supabase/types";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrency } from "@/lib/format/formatCurrency";


interface ForkliftMaintenanceListProps {
  logs: Tables<"maintenance_logs">[] | undefined;
  isLoading: boolean;
  isError: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  error?: unknown;
  onRetry: () => void;
}

export function ForkliftMaintenanceList({ logs, isLoading, isError, isSuccess, isFetching, error, onRetry }: ForkliftMaintenanceListProps) {
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><MaintenanceIcon className="h-4 w-4" /> Historial de Mantenimiento</CardTitle></CardHeader>
      <CardContent>
        {isError && <QueryErrorState bare entity="el historial de mantenimiento" error={error} isRetrying={isFetching} onRetry={onRetry} />}
        {isLoading && <p role="status" className="text-sm text-muted-foreground">Cargando historial de mantenimiento…</p>}
        {logs && logs.length > 0 ? (
          <div className="space-y-2">
            {logs.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-sm border-b border-border pb-2 last:border-0 last:pb-0">
                <div>
                  <span className="font-medium">{m.service_type}</span>
                  {m.performed_by && <span className="text-muted-foreground ml-2">por {m.performed_by}</span>}
                  {m.description && <p className="text-xs text-muted-foreground mt-0.5">{m.description}</p>}
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs text-muted-foreground">{formatDateMty(m.performed_at)}</span>
                  {m.cost ? <p className="text-xs font-medium tabular-nums">{formatCurrency(m.cost)}</p> : null}
                </div>
              </div>
            ))}
          </div>
        ) : isSuccess ? (
          <p className="text-sm text-muted-foreground">Sin registros de mantenimiento</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
