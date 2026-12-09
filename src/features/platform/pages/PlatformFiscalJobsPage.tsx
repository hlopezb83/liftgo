import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { countLabel } from "@/lib/format/countLabel";
import { buildUpdatedSearchHref } from "@/lib/navigation/pageSearchSchemas";
import { PlatformFiscalJobCard } from "../components/PlatformFiscalJobCard";
import { PlatformFiscalJobDetail } from "../components/PlatformFiscalJobDetail";
import { PlatformFiscalJobFilters } from "../components/PlatformFiscalJobFilters";
import { usePlatformFiscalJobs } from "../hooks/usePlatformFiscalJobs";
import { healthDate } from "../hooks/usePlatformHealth";
import { fiscalJobsInputSchema, type FiscalJobsInput } from "../lib/platformFiscalJobs.types";

export default function PlatformFiscalJobsPage() {
  const rawSearch = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigateTransition();
  const parsedStatus = fiscalJobsInputSchema.safeParse({ status: rawSearch.status ?? null });
  const urlStatus = parsedStatus.success ? (parsedStatus.data.status ?? null) : null;
  const [filters, setFilters] = useState<FiscalJobsInput>({ search: "", offset: 0 });
  const [prevUrlStatus, setPrevUrlStatus] = useState(urlStatus);
  if (urlStatus !== prevUrlStatus) {
    setPrevUrlStatus(urlStatus);
    setFilters((prev) => ({ ...prev, offset: 0 }));
  }
  const effectiveFilters: FiscalJobsInput = { ...filters, status: urlStatus };
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const query = usePlatformFiscalJobs(effectiveFilters);
  return <>
    <PageHeader title="Trabajos fiscales" subtitle="Cola de Facturapi por empresa, documento y operación."
      actions={<Button variant="outline" className="min-h-11" disabled={query.isFetching} onClick={() => void query.refetch()}>Actualizar trabajos</Button>} />
    <PlatformFiscalJobFilters
      filters={effectiveFilters}
      search={search}
      onSearch={setSearch}
      onChange={(next) => {
        if (next.status !== urlStatus) {
          navigate(buildUpdatedSearchHref(rawSearch, { status: next.status || undefined }), { replace: true });
        }
        setFilters(next);
      }}
    />
    <p className="text-sm text-muted-foreground">Los estados describen la cola del ERP. Finalizado en cola no confirma por sí solo un CFDI timbrado o cancelado; un resultado incierto requiere conciliación.</p>
    {query.isError ? <QueryErrorState error={query.error} entity="los trabajos fiscales" onRetry={() => void query.refetch()} /> : query.isPending ? <Skeleton className="h-64" /> : <>
      <p className="text-xs text-muted-foreground">{countLabel(query.data.total, "trabajo", "trabajos")} · Consulta: {healthDate(query.data.observedAt)}</p>
      {query.data.rows.length > 0 ? <ul aria-label="Trabajos fiscales" className="divide-y rounded-xl border bg-card">
        {query.data.rows.map((job) => <PlatformFiscalJobCard key={job.id} job={job} onOpen={() => setSelected(job.id)} />)}</ul>
        : <div className="rounded-xl border border-dashed p-8 text-center"><h2 className="font-medium">No hay trabajos con estos filtros</h2>
          <p className="mt-2 text-sm text-muted-foreground">La cola registra fallos transitorios. Una cola vacía no acredita que todos los documentos fiscales estén conciliados.</p></div>}
      <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Página {(filters.offset ?? 0) / 25 + 1}</p>
        <div className="flex gap-2"><Button variant="outline" className="min-h-11" disabled={!filters.offset || query.isFetching} onClick={() => setFilters({ ...filters, offset: (filters.offset ?? 0) - 25 })}>Anterior</Button>
          <Button variant="outline" className="min-h-11" disabled={(filters.offset ?? 0) + 25 >= query.data.total || query.isFetching} onClick={() => setFilters({ ...filters, offset: (filters.offset ?? 0) + 25 })}>Siguiente</Button></div></div>
    </>}
    {selected && <PlatformFiscalJobDetail key={selected} jobId={selected} onClose={() => setSelected(null)} />}
  </>;
}
