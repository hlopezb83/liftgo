import { useState } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { HistoryIcon, ViewIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AuditLogDetailDialog } from "./auditTrail/AuditLogDetailDialog";
import { translateAction } from "./auditTrail/auditTrailConstants";
import type { AuditLog } from "../hooks/useAuditLogs";

interface AuditLogsQueryLike {
  data?: AuditLog[];
  isLoading: boolean;
  isError: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

interface EntityAuditHistoryCardProps {
  query: AuditLogsQueryLike;
  errorEntity: string;
  summarizeChanges: (log: AuditLog) => string[];
  formatDate: (iso: string) => string;
  canSeeAudit?: boolean;
  deniedMessage?: string;
}

export function EntityAuditHistoryCard({
  query,
  errorEntity,
  summarizeChanges,
  formatDate,
  canSeeAudit = true,
  deniedMessage = "No tienes permiso para ver el historial de cambios.",
}: EntityAuditHistoryCardProps) {
  const logs = query.data ?? [];
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<AuditLog | null>(null);

  const visible = expanded ? logs : logs.slice(0, 5);

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <HistoryIcon className="h-4 w-4 text-muted-foreground" />
            Historial de Cambios
          </CardTitle>
        </CardHeader>
        <CardContent>
          {canSeeAudit && query.isError && (
            <QueryErrorState
              bare
              entity={errorEntity}
              error={query.error}
              isRetrying={query.isFetching}
              onRetry={() => {
                void query.refetch();
              }}
            />
          )}
          {query.isLoading ? (
            <Skeleton className="h-24" />
          ) : !canSeeAudit ? (
            <p className="text-sm text-muted-foreground">{deniedMessage}</p>
          ) : logs.length === 0 && query.isSuccess ? (
            <p className="text-sm text-muted-foreground">Sin cambios registrados</p>
          ) : logs.length > 0 ? (
            <>
              <div className="space-y-3">
                {visible.map((log) => {
                  const changes = summarizeChanges(log);
                  return (
                    <div key={log.id} className="flex items-start gap-3 text-sm">
                      <div className="w-2 h-2 rounded-full bg-primary shrink-0 mt-1.5" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{translateAction(log.action)}</span>
                          {log.user_email && (
                            <span className="text-xs text-muted-foreground">por {log.user_email}</span>
                          )}
                          <span className="text-xs text-muted-foreground ml-auto whitespace-nowrap">
                            {formatDate(log.created_at)}
                          </span>
                        </div>
                        <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                          {changes.slice(0, 4).map((c, i) => (
                            <li key={i} className="truncate">{c}</li>
                          ))}
                          {changes.length > 4 && (
                            <li className="italic">+{changes.length - 4} más…</li>
                          )}
                        </ul>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        onClick={() => setSelected(log)}
                        aria-label="Ver detalle"
                      >
                        <ViewIcon className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>
              {logs.length > 5 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded ? "Ver menos" : `Ver ${logs.length - 5} más`}
                </Button>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>

      {selected && <AuditLogDetailDialog log={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
