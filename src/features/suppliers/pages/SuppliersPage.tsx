import { Link, useLocation } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { FiltersToolbar } from "@/components/filters/FiltersToolbar";
import { PlusCircle, DownloadIcon, ChevronRightIcon, SupplierIcon } from "@/components/icons";
import { ListPageLayout } from "@/components/layout/ListPageLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePageActions } from "@/contexts/pageActions";
import { useTableFilters } from "@/hooks/filters/useTableFilters";
import { useTableViewState } from "@/hooks/filters/useTableViewState";
import { useHasModuleAccess } from "@/hooks/rbac";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { RoleGuard } from "@/layouts/RoleGuard";
import { exportToCsv } from "@/lib/exportCsv";
import { LIST_PAGE_LIMIT } from "@/lib/supabase/constants";
import { notifyError } from "@/lib/ui/appFeedback";
import { SupplierFormDialog } from "../components/SupplierFormDialog";
import { useSuppliersIncremental, SUPPLIER_CATEGORIES } from "../hooks/useSuppliers";
import type { Supplier } from "../hooks/useSuppliers";

const EMPTY_SUPPLIERS: Supplier[] = [];
const SUPPLIER_FACETS = {
  q: { type: "text" as const, fields: ["name", "rfc", "email", "contact_person"] as (keyof Supplier)[] },
};

const SUPPLIER_COLUMNS: ColumnDef<Supplier>[] = [
  {
    id: "name",
    header: "Nombre",
    accessorKey: "name",
    cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
  },
  {
    id: "rfc",
    header: "RFC",
    accessorFn: (s) => s.rfc || "",
    cell: ({ row }) => <span className="font-mono text-sm">{row.original.rfc || "—"}</span>,
  },
  {
    id: "category",
    header: "Categoría",
    accessorFn: (s) => s.category || "",
    cell: ({ row }) =>
      row.original.category ? (
        <Badge variant="outline">
          {SUPPLIER_CATEGORIES[row.original.category] || row.original.category}
        </Badge>
      ) : (
        "—"
      ),
  },
  {
    id: "email",
    header: "Correo",
    accessorFn: (s) => s.email || "",
    cell: ({ row }) => row.original.email || "—",
  },
  {
    id: "phone",
    header: "Teléfono",
    accessorFn: (s) => s.phone || "",
    cell: ({ row }) => row.original.phone || "—",
  },
];

function renderSupplierActions(showExport: boolean, showCreate: boolean, onExport: () => void, onCreate: () => void) {
  if (!showExport && !showCreate) return null;
  return (
    <div className="flex gap-2">
      {showExport && <Button variant="outline" size="sm" onClick={onExport}>
        <DownloadIcon className="h-4 w-4 mr-1" />Exportar CSV
      </Button>}
      {showCreate && <RoleGuard module="Proveedores" minAccess="full" fallback={null}>
        <Button onClick={onCreate} size="sm">
          <PlusCircle className="h-4 w-4 mr-1" />Nuevo proveedor
        </Button>
      </RoleGuard>}
    </div>
  );
}

function buildSupplierBackTo(location: { pathname: string; searchStr?: string; hash?: string }) {
  const search = location.searchStr ? (location.searchStr.startsWith("?") ? location.searchStr : `?${location.searchStr}`) : "";
  const hash = location.hash ? (location.hash.startsWith("#") ? location.hash : `#${location.hash}`) : "";
  return `${location.pathname}${search}${hash}`;
}

export default function SuppliersPage() {
  const supplierPages = useSuppliersIncremental();
  const { isLoading, isError, refetch } = supplierPages;
  const suppliers = useMemo(
    () => supplierPages.data?.pages.flatMap((page) => page.slice(0, LIST_PAGE_LIMIT)) ?? EMPTY_SUPPLIERS,
    [supplierPages.data],
  );
  const navigate = useNavigateTransition();
  const location = useLocation();
  const detailState = { supplierListBackTo: buildSupplierBackTo(location) };
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const canWrite = useHasModuleAccess("Proveedores", "full");

  const { values, set, reset, hasActive, filtered } = useTableFilters<Supplier, typeof SUPPLIER_FACETS>({
    items: suppliers,
    facets: SUPPLIER_FACETS,
  });

  const table = useLiftgoTable<Supplier>({
    ...useTableViewState(filtered.length),
    data: filtered,
    columns: SUPPLIER_COLUMNS,
    getRowId: (s) => s.id,
  });
  const showEmptyCreate = !isLoading && !isError && suppliers.length === 0 && !hasActive;
  const showExport = filtered.length > 0 && !supplierPages.hasNextPage;

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  usePageActions({ onNew: canWrite ? openCreate : undefined, newLabel: canWrite ? "Nuevo proveedor" : undefined });



  const handleExport = () => {
    void (async () => {
      try {
        await exportToCsv(
          "proveedores.csv",
          filtered.map((s) => ({
            Nombre: s.name,
            RFC: s.rfc || "",
            Categoría: SUPPLIER_CATEGORIES[s.category || ""] || s.category || "",
            Correo: s.email || "",
            Teléfono: s.phone || "",
            Contacto: s.contact_person || "",
          })),
        );
      } catch (error) {
        notifyError({ title: "No se pudo exportar el CSV", error });
      }
    })();
  };

  return (
    <>
      <ListPageLayout
        title="Proveedores"
        subtitle={supplierPages.hasNextPage ? `${suppliers.length}+ proveedores cargados` : `${suppliers.length} proveedores registrados`}
        notice={
          supplierPages.hasNextPage ? <p className="text-xs text-muted-foreground">La búsqueda incluye los proveedores cargados. Usa «Cargar más» para ampliar la lista; la exportación estará disponible al cargar todos.</p> : null
        }
        actions={renderSupplierActions(showExport, canWrite && !showEmptyCreate, handleExport, openCreate)}
        filters={
          <FiltersToolbar>
            <FiltersToolbar.Search
              value={values.q}
              onChange={(v) => set("q", v)}
              placeholder="Buscar por nombre, RFC, correo…"
            />
            <FiltersToolbar.ClearAll visible={hasActive} onClick={reset} />
          </FiltersToolbar>
        }
        isLoading={isLoading}
        isError={isError} error={supplierPages.error}
        hasMoreRows={supplierPages.hasNextPage}
        loadMore={{ hasMore: supplierPages.hasNextPage, isLoading: supplierPages.isFetchingNextPage,
          onClick: () => { void supplierPages.fetchNextPage(); }, loaded: suppliers.length }}
        onRetry={() => { void refetch(); }}
        table={table}
        rowAction={{ columnId: "name", label: (s) => `Ver proveedor ${s.name}`, to: (s) => `/suppliers/${s.id}`, state: () => detailState }}
        onRowClick={(s) => navigate(`/suppliers/${s.id}`, { state: detailState })}
        hasActiveFilters={hasActive}
        onClearFilters={reset}
        emptyIcon={SupplierIcon}
        emptyMessage="No se encontraron proveedores"
        emptyActionLabel={canWrite ? "Nuevo proveedor" : undefined}
        onEmptyAction={canWrite ? openCreate : undefined}
        mobileCardRender={(s) => (
          <Link
            to="/suppliers/$id"
            params={{ id: s.id }}
            state={detailState as never}
            aria-label={`Ver proveedor ${s.name}`}
            className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold">{s.name}</span>
                  <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
                </div>
                {s.category && (
                  <Badge variant="outline" className="mb-1">
                    {SUPPLIER_CATEGORIES[s.category] || s.category}
                  </Badge>
                )}
                <div className="text-sm text-muted-foreground space-y-0.5">
                  {s.rfc && <p className="font-mono">{s.rfc}</p>}
                  {s.email && <p>{s.email}</p>}
                  {s.phone && <p>{s.phone}</p>}
                </div>
              </CardContent>
            </Card>
          </Link>
        )}
      />

      {canWrite && <SupplierFormDialog open={dialogOpen} onOpenChange={setDialogOpen} supplier={editing} />}
    </>
  );
}
