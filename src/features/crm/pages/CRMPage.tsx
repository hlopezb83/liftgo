import { useState } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { usePageActions } from "@/contexts/pageActions";
import { useCrmQuoteNumbers } from "@/features/quotes";
import { useHasModuleAccess } from "@/features/users";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { sumMoney } from "@/lib/money";
import { CRMKanbanGrid } from "../components/CRMKanbanGrid";
import { CRMPageDialogs } from "../components/CRMPageDialogs";
import { CRMToolbar } from "../components/CRMToolbar";
import { useCRMFilters } from "../hooks/useCRMFilters";
import { useCRMMetrics } from "../hooks/useCRMMetrics";
import { useCRMPageDialogs } from "../hooks/useCRMPageDialogs";
import { useProspectGuard } from "../hooks/useProspectGuard";
import { useProspects, useCreateProspect, useUpdateProspect, useDeleteProspect, useMoveProspectStage, type Prospect } from "../hooks/useProspects";
import { ACTIVE_STAGES } from "../lib/constants";
import { STAGES_REQUIRING_DEAL_VALUE } from "../lib/prospectFormSchema";
import { resolveDropTarget } from "../lib/resolveDropTarget";
import type { DragEndEvent } from "@dnd-kit/core";

export default function CRMPage() {
  const { data: prospects = [], isLoading, isError, error, isFetching, refetch } = useProspects();
  const quoteNumbers = useCrmQuoteNumbers(prospects.flatMap((prospect) => prospect.quoteId ? [prospect.quoteId] : []));
  const quotes = quoteNumbers.isError ? [] : (quoteNumbers.data ?? []);
  const { canCloseDeal, assertCanClose } = useProspectGuard();
  const canWrite = useHasModuleAccess("CRM / Prospectos", "full");
  const createProspect = useCreateProspect();
  const updateProspect = useUpdateProspect();
  const moveProspectStage = useMoveProspectStage();
  const deleteProspect = useDeleteProspect();
  const { data: metrics } = useCRMMetrics();
  const dialogs = useCRMPageDialogs();

  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");

  const activeProspects = prospects.filter(
    (p) => p.stage !== "cerrado_ganado" && p.stage !== "cerrado_perdido",
  );

  const { filters, update, reset, filtered, hasActive } = useCRMFilters(activeProspects);

  const quoteMap = new Map(quotes.map((q) => [q.id, q.quote_number]));

  const creatorMap = new Map<string, string>();
  activeProspects.forEach((p) => {
    if (p.createdBy && p.createdByName) creatorMap.set(p.createdBy, p.createdByName);
  });
  const creators: [string, string][] = [...creatorMap.entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );

  // `stagesData` es dep de `pipelineTotal` (y se pasa al Kanban). Mantenemos
  // memo manual para blindar la identidad ante remounts del subtree.
  const stagesData = ACTIVE_STAGES.map((s) => {
        const items = filtered
          .filter((p) => p.stage === s.key)
          .sort((a, b) => a.stageOrder - b.stageOrder);
        return { ...s, items, total: sumMoney(items.map((p) => p.dealValue ?? 0)) };
      });

  const pipelineTotal = sumMoney(stagesData.map((c) => c.total));

  const openCreate = (stage: string) => {
    if (!canWrite) return;
    if (stage === "cerrado_ganado" && !assertCanClose("create")) return;
    dialogs.setEditingProspect(null);
    dialogs.setDefaultStage(stage);
    dialogs.setOverrideStage(undefined);
    dialogs.setDialogOpen(true);
  };

  usePageActions({ onNew: canWrite ? () => openCreate("nuevo_prospecto") : undefined, newLabel: canWrite ? "Nuevo prospecto" : undefined });

  const openEdit = (p: Prospect) => {
    if (!canWrite) return;
    dialogs.setEditingProspect(p);
    dialogs.setOverrideStage(undefined);
    dialogs.setDialogOpen(true);
  };

  const onDragEnd = (event: DragEndEvent) => {
    if (!canWrite) return;
    const target = resolveDropTarget(event, stagesData);

    if (!target) return;
    const { draggableId, newStage, newIndex } = target;

    const prospect = prospects.find((p) => p.id === draggableId);

    // R23-bajo 3: etapas que exigen valor de trato > 0 pasan por el diálogo cuando
    // el prospecto todavía no lo tiene; de lo contrario el movimiento fallaría en BD.
    const needsDealValue =
      STAGES_REQUIRING_DEAL_VALUE.includes(newStage) && (prospect?.dealValue ?? 0) <= 0;

    if (newStage === "cerrado_ganado" || needsDealValue) {
      // Cerrar ganado exige datos adicionales y permiso: sigue pasando por el diálogo.
      if (newStage === "cerrado_ganado" && !assertCanClose("move")) return;
      if (!prospect) return;
      dialogs.setEditingProspect(prospect);
      dialogs.setOverrideStage(newStage);
      dialogs.setDialogOpen(true);
      return;
    }

    // B-11 + R23-H: mismo camino optimista para reordenar dentro de la columna
    // y para mover entre columnas — antes el reorder usaba un update plano
    // sin optimismo ni reindexado.
    moveProspectStage.mutate({ id: draggableId, newStage, newIndex });
  };

  if (isError) {
    return (
      <PageTransition>
        <PageContainer>
          <PageHeader title="CRM" />
          <QueryErrorState entity="los prospectos" error={error} onRetry={() => refetch()} isRetrying={isFetching} />
        </PageContainer>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
        <div className="flex flex-col h-[calc(100dvh-3rem)]">
          <CRMToolbar
            filters={filters}
            update={update}
            reset={reset}
            hasActive={hasActive}
            creators={creators}
            density={density}
            setDensity={setDensity}
            metrics={metrics}
            onCreate={() => openCreate("nuevo_prospecto")}
            canCreate={canWrite}
            filteredCount={filtered.length}
            pipelineTotalLabel={formatCurrency(pipelineTotal)}
          />

          {quoteNumbers.isError && (
            <p role="alert" className="px-4 text-sm text-destructive">
              No se pudieron cargar los folios vinculados. <button type="button" className="underline" onClick={() => { void quoteNumbers.refetch(); }}>Reintentar</button>
            </p>
          )}
          <div className="flex-1 relative">
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-background to-transparent z-10" />
            <div className="h-full overflow-x-auto p-4 scroll-smooth">
              <CRMKanbanGrid
                isLoading={isLoading}
                stagesData={stagesData}
                pipelineTotal={pipelineTotal}
                density={density}
                quoteMap={quoteMap}
                onDragEnd={onDragEnd}
                onAdd={openCreate}
                canWrite={canWrite}
                onCardClick={dialogs.setDetailProspect}
              />
            </div>
          </div>
        </div>

        <CRMPageDialogs
          dialogs={dialogs}
          quoteMap={quoteMap}
          canCloseDeal={canCloseDeal}
          assertCanClose={assertCanClose}
          openEdit={openEdit}
          // R24-C: el diálogo hace `await onSave(...)` — con `mutate` el await
          // resolvía al instante y el modal cerraba con el INSERT en vuelo.
          onCreate={async (data) => { await createProspect.mutateAsync(data); }}
          onUpdate={async (id, data) => { await updateProspect.mutateAsync({ id, ...data }); }}
          onDelete={async (id) => { await deleteProspect.mutateAsync(id); }}
          isPending={createProspect.isPending || updateProspect.isPending || deleteProspect.isPending}
        />
      </PageTransition>
  );
}
