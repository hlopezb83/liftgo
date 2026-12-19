import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorDiagnostic } from "@/components/feedback/ErrorDiagnostic";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDofRateDate } from "@/hooks/useEffectiveExchangeRate";
import { translatePgError } from "@/lib/errors/pgErrorCatalog";
import { PlatformIntegrationCard } from "../components/PlatformIntegrationCard";
import { usePlatformCapabilities } from "../hooks/usePlatformAccess";
import {
  healthDate,
  useCheckPlatformIntegration,
  useLatestBanxicoRate,
  usePlatformIntegrations,
  useSyncBanxicoFx,
} from "../hooks/usePlatformHealth";
import { INTEGRATION_STATUS_LABELS } from "../lib/platformHealth.types";

function BanxicoIntegrationCard({ canCheck }: { canCheck: boolean }) {
  const banxicoQuery = useLatestBanxicoRate();
  const syncBanxico = useSyncBanxicoFx();
  const banxicoDateLabel = formatDofRateDate(banxicoQuery.data?.rate_date);

  let statusText = "Sin tipo de cambio sincronizado en exchange_rates.";
  if (banxicoQuery.isPending) {
    statusText = "Consultando último tipo de cambio sincronizado…";
  } else if (banxicoQuery.isError) {
    statusText = "No se pudo consultar el último tipo de cambio sincronizado.";
  } else if (banxicoQuery.data) {
    statusText = `Último TC USD/MXN: ${banxicoQuery.data.rate.toFixed(4)} · Fecha DOF: ${banxicoDateLabel ?? banxicoQuery.data.rate_date} · Sincronizado: ${healthDate(banxicoQuery.data.fetched_at)}`;
  }

  return (
    <section aria-label="Banxico DOF (SF60653)" className="rounded-xl border bg-card p-4 sm:p-6 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Banxico DOF (SF60653)</h2>
          <p
            role={banxicoQuery.isError ? "alert" : undefined}
            className={banxicoQuery.isError ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
          >
            {statusText}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {banxicoQuery.isError && (
            <Button
              type="button"
              variant="outline"
              disabled={banxicoQuery.isFetching}
              onClick={() => { void banxicoQuery.refetch(); }}
            >
              Reintentar
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={!canCheck || syncBanxico.isPending}
            onClick={() => syncBanxico.mutate()}
          >
            {syncBanxico.isPending ? "Sincronizando…" : "Sincronizar ahora"}
          </Button>
        </div>
      </div>
      {syncBanxico.isError && (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-destructive">
            {(() => {
              const t = translatePgError(syncBanxico.error, "No se pudo sincronizar Banxico DOF.");
              return t.matched ? t.message : "No se pudo sincronizar Banxico DOF.";
            })()}
          </p>
          <ErrorDiagnostic error={syncBanxico.error} title="No se pudo sincronizar Banxico DOF" phase="banxico-sync" />
        </div>
      )}
      {syncBanxico.isSuccess && (
        <p role="status" className="text-sm text-muted-foreground">
          Sincronización Banxico DOF completada.
        </p>
      )}
    </section>
  );
}

export default function PlatformIntegrationsPage() {
  const { can } = usePlatformCapabilities();
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [offset, setOffset] = useState(0);
  const query = usePlatformIntegrations(search, offset);
  const check = useCheckPlatformIntegration();
  return <>
    <PageHeader title="Integraciones por empresa" subtitle="Facturapi: configuración, conexión y cola fiscal."
      actions={<><Button asChild variant="outline"><Link to="/platform/fiscal-jobs">Ver trabajos fiscales</Link></Button>
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Actualizar listado</Button></>} />
    <BanxicoIntegrationCard canCheck={can("integrations.check")} />
    <div className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
      <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => {
        event.preventDefault(); setSearch(draft.trim()); setOffset(0); check.reset();
      }}>
        <div className="flex-1 space-y-2"><Label htmlFor="integration-search">Buscar empresa</Label>
          <Input id="integration-search" value={draft} maxLength={100} onChange={(event) => setDraft(event.target.value)} /></div>
        <Button type="submit" variant="outline">Buscar</Button>
      </form>
      <p className="text-sm text-muted-foreground">Una llave configurada no confirma la conexión. Cada comprobación consulta Facturapi sin emitir documentos; no valida RFC, certificados ni capacidad de timbrado. Se permite una comprobación por minuto y empresa.</p>
    </div>
    {check.isError && <div role="alert" className="space-y-3 rounded-lg border border-destructive/40 p-4 text-sm">
      <p>{(() => {
        const t = translatePgError(check.error, "No se pudo comprobar. Actualiza antes de repetir.");
        return t.matched ? t.message : "No se pudo comprobar. Actualiza antes de repetir.";
      })()}</p>
      <ErrorDiagnostic error={check.error} title="No se pudo comprobar la integración" phase="integration-check" />
    </div>}
    {check.isSuccess && <p role="status" className="rounded-lg border bg-muted p-4 text-sm">Resultado: {INTEGRATION_STATUS_LABELS[check.data.status]}.</p>}
    {query.isError ? <QueryErrorState error={query.error} entity="las integraciones" onRetry={() => void query.refetch()} isRetrying={query.isFetching} />
      : query.isPending ? <Skeleton className="h-56 w-full" /> : <>
        <p className="text-xs text-muted-foreground">{query.data.total} empresas · Consulta a la base: {healthDate(query.data.observedAt)}</p>
        <ul aria-label="Integraciones de Facturapi" className="space-y-4">{query.data.rows.map((row) => <PlatformIntegrationCard key={row.id} row={row} observedAt={query.data.observedAt}
          canCheck={can("integrations.check")} checking={check.isPending && check.variables === row.id} disabled={check.isPending}
          onCheck={() => check.mutate(row.id)} />)}</ul>
        {query.data.rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No hay empresas que coincidan con esta búsqueda.</p>}
        <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Página {offset / 25 + 1}</p>
          <div className="flex gap-2"><Button variant="outline" disabled={offset === 0 || query.isFetching} onClick={() => setOffset(offset - 25)}>Anterior</Button>
            <Button variant="outline" disabled={offset + 25 >= query.data.total || query.isFetching} onClick={() => setOffset(offset + 25)}>Siguiente</Button></div></div>
      </>}
  </>;
}
