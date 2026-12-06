import { useRef, useState } from "react";
import { useLiftgoTable } from "@/components/dataTable/v2";
import { SearchBar } from "@/components/forms/SearchBar";
import { FileClock } from "@/components/icons";
import { ListPageLayout } from "@/components/layout/ListPageLayout";
import { usePageActions } from "@/contexts/pageActions";
import { useSuppliers } from "@/features/suppliers";
import { useHasModuleAccess } from "@/features/users";
import { useToggleDialog } from "@/hooks/useDialogState";
import { capitalize, formatMtyDate } from "@/lib/utils";
import { AccountsPayableActions } from "../components/AccountsPayableActions";
import { AccountsPayableKpiCards } from "../components/AccountsPayableKpiCards";
import { restorePaymentActionsFocus } from "../components/paymentActionsFocus";
import { PaymentBatchDialogs } from "../components/PaymentBatchDialogs";
import {
  useSupplierBillColumns,
  renderSupplierBillMobileCard,
} from "../components/supplierBillColumns";
import { SupplierBillDetailSheet } from "../components/SupplierBillDetailSheet";
import { SupplierBillFormDialog } from "../components/SupplierBillFormDialog";
import { SupplierBillsFilters } from "../components/SupplierBillsFilters";
import { useAccountsPayableBillPage } from "../hooks/useAccountsPayableBillPage";
import { useAccountsPayableFilters } from "../hooks/useAccountsPayableFilters";
import { useAccountsPayableSummary } from "../hooks/useAccountsPayableSummary";
import {
  useAccountsPayableTableState,
  useClampAccountsPayablePage,
} from "../hooks/useAccountsPayableTableState";
import { useCanManagePaymentBatches } from "../hooks/useCanManagePaymentBatches";
import {
  useReleasablePaymentLocksCount,
  useReleaseStalePaymentLocks,
  STALE_LOCK_HOURS,
} from "../hooks/useReleaseStalePaymentLocks";
import {
  EXPENSE_CATEGORY_LABELS,
  SUPPLIER_BILL_STATUS_LABELS,
  APPROVAL_STATUS_LABELS,
} from "../lib/supplierBillConstants";
import { SUPPLIER_REP_STATUS_LABELS } from "../lib/supplierRepConstants";
import type { AccountsPayableKpis } from "../hooks/useAccountsPayableKpis";
import type { AccountsPayableBillRow } from "../lib/accountsPayableRpc";

function buildPayablesActiveFilterLabels(
  f: ReturnType<typeof useAccountsPayableFilters>,
  suppliers: { id: string; name: string }[] | undefined,
): string[] {
  const labels: string[] = [];
  if (f.status !== "all") labels.push(`Estatus: ${SUPPLIER_BILL_STATUS_LABELS[f.status]}`);
  if (f.supplierId !== "all") {
    const name = suppliers?.find((s) => s.id === f.supplierId)?.name ?? f.supplierId;
    labels.push(`Proveedor: ${name}`);
  }
  if (f.month !== "all") {
    labels.push(`Mes: ${capitalize(formatMtyDate(f.month + "-15", "MMM yyyy"))}`);
  }
  if (f.category !== "all") labels.push(`Categoría: ${EXPENSE_CATEGORY_LABELS[f.category]}`);
  if (f.approval !== "all") labels.push(`Aprobación: ${APPROVAL_STATUS_LABELS[f.approval]}`);
  if (f.rep !== "all") {
    const repLabel = SUPPLIER_REP_STATUS_LABELS[f.rep as keyof typeof SUPPLIER_REP_STATUS_LABELS] ?? f.rep;
    labels.push(`REP: ${repLabel}`);
  }
  return labels;
}

function resolvePayablesError(primary: unknown, fallback: unknown) {
  return primary ?? fallback;
}

export default function CuentasPorPagarPage() {
  const summary = useAccountsPayableSummary();
  const { data: suppliers } = useSuppliers();
  const f = useAccountsPayableFilters([], {
    mode: "server",
    availableMonths: summary.availableMonths,
    supplierIds: suppliers?.map((supplier) => supplier.id),
  });
  const createDialog = useToggleDialog();
  const exportDialog = useToggleDialog();
  const batchesDialog = useToggleDialog();
  const moreActionsRef = useRef<HTMLButtonElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tableState = useAccountsPayableTableState(f.filterKey);
  const { pagination, sorting } = tableState;
  const sort = sorting[0];
  const pageQuery = useAccountsPayableBillPage({
    search: f.search,
    status: f.status,
    supplierId: f.supplierId,
    category: f.category,
    month: f.month,
    approval: f.approval,
    rep: f.rep,
    pageIndex: pagination.pageIndex,
    pageSize: pagination.pageSize,
    sortBy: sort?.id ?? "issue_date",
    sortDesc: sort?.desc ?? true,
    enabled: !f.isStale,
  });
  const isLoading = summary.isLoading || pageQuery.isLoading || f.isStale;
  const isError = summary.isError || pageQuery.isError;
  const refetch = () => Promise.all([summary.refetch(), pageQuery.refetch()]);
  const totalCount = pageQuery.data?.totalCount;
  const pageCount = Math.ceil((totalCount ?? 0) / pagination.pageSize);
  const tablePagination = {
    ...pagination,
    pageIndex: clampTablePageIndex(pagination.pageIndex, pageCount, totalCount),
  };

  useClampAccountsPayablePage(totalCount, pageCount, pagination, tableState.onPaginationChange);

  const releaseLocks = useReleaseStalePaymentLocks();
  // R7-12: el conteo viene del RPC (universo completo + las mismas
  // precondiciones del barrido), no de las filas visibles de la página.
  const { data: releasableLocks = 0 } = useReleasablePaymentLocksCount();

  const canCreate = useHasModuleAccess("Facturas de Proveedor", "full");
  const canManageBatches = useCanManagePaymentBatches(canCreate);
  const createActions = buildCreateActions(canCreate, createDialog.openDialog);
  usePageActions({ ...createActions, newLabel: "Nueva factura de proveedor" });

  const columns = useSupplierBillColumns<AccountsPayableBillRow>();
  const table = useLiftgoTable<AccountsPayableBillRow>({
    data: pageQuery.data?.items,
    columns,
    getRowId: (b) => b.id,
    resetKey: f.filterKey,
    controlledPagination: tablePagination,
    onControlledPaginationChange: tableState.onPaginationChange,
    pageCount,
    controlledSorting: sorting,
    onControlledSortingChange: tableState.onSortingChange,
    manualSorting: true,
  });

  return (
    <>
      <ListPageLayout<AccountsPayableBillRow>
        title="Facturas de Proveedor"
        subtitle="Facturas de proveedores y su seguimiento de pago"
        totalCount={pageQuery.data?.totalCount}
        rowCount={pageQuery.data?.totalCount}
        actions={<AccountsPayableActions
          moreActionsRef={moreActionsRef}
          releasableLocks={releasableLocks}
          isReleasing={releaseLocks.isPending}
          canManageBatches={canManageBatches}
          onCreate={createDialog.openDialog}
          onExport={exportDialog.openDialog}
          onBatches={batchesDialog.openDialog}
          onRelease={() => releaseLocks.mutate(STALE_LOCK_HOURS)}
        />}
        notice={
          <div className="space-y-4">
            <AccountsPayableKpiCards kpis={summary.kpis} />
            <FxMissingBillsNotice isError={isError} kpis={summary.kpis} />
          </div>
        }
        search={
          <SearchBar
            value={f.search}
            onChange={(v) => f.set("search", v)}
            placeholder="Folio, UUID, proveedor o descripción…"
            aria-label="Buscar facturas de proveedor"
            className="w-full sm:max-w-md"
          />
        }
        stackedControls
        filters={<SupplierBillsFilters filters={f} suppliers={suppliers} />}
        activeFilterLabels={buildPayablesActiveFilterLabels(f, suppliers)}
        isLoading={isLoading}
        isError={isError}
        error={resolvePayablesError(pageQuery.error, summary.error)}
        onRetry={() => { void refetch(); }}
        table={table}
        rowAction={{ columnId: "bill_number", label: (b) => `Ver factura de proveedor ${b.bill_number}` }}
        onRowClick={(b) => setSelectedId(b.id)}
        hasActiveFilters={f.hasActive}
        onClearFilters={f.reset}
        emptyMessage="Sin cuentas por pagar registradas"
        emptyIcon={FileClock}
        emptyActionLabel={createActions.emptyActionLabel}
        onEmptyAction={createActions.onEmptyAction}
        skeletonColumns={8}
        mobileCardRender={(b) => renderSupplierBillMobileCard(b, setSelectedId)}
      />

      <SupplierBillFormDialog open={createDialog.open} onOpenChange={createDialog.setOpen} />
      <PaymentBatchDialogs canManage={canManageBatches} exportDialog={exportDialog} batchesDialog={batchesDialog}
        onCloseAutoFocus={(event) => restorePaymentActionsFocus(event, moreActionsRef.current)} />
      <SupplierBillDetailSheet
        onCloseAutoFocus={(event) => restorePaymentActionsFocus(event, moreActionsRef.current)}
        billId={selectedId}
        open={selectedId !== null}
        onOpenChange={(o) => { if (!o) setSelectedId(null); }}
      />
    </>
  );
}

function buildCreateActions(enabled: boolean, onCreate: () => void) {
  if (!enabled) return { onNew: undefined, emptyActionLabel: undefined, onEmptyAction: undefined };
  return { onNew: onCreate, emptyActionLabel: "Nueva cuenta", onEmptyAction: onCreate };
}

function clampTablePageIndex(pageIndex: number, pageCount: number, totalCount: number | undefined) {
  if (totalCount === undefined) return pageIndex;
  return Math.min(pageIndex, Math.max(0, pageCount - 1));
}

function FxMissingBillsNotice({ isError, kpis }: { isError: boolean; kpis: AccountsPayableKpis | undefined }) {
  const count = kpis?.fxMissingCount;
  if (isError || count === undefined || count === 0) return null;
  const singular = count === 1;
  return (
    <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-muted-foreground">
      {count} factura{singular ? "" : "s"} de proveedor en divisa sin tipo de cambio {singular ? "no suma" : "no suman"} a los totales en MXN.
      Captura el tipo de cambio en la factura para incluirla.
    </p>
  );
}
