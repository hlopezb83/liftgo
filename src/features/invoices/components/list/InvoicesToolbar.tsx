import { useId } from "react";
import { FiltersToolbar } from "@/components/filters/FiltersToolbar";
import { DateRangePickerField } from "@/components/forms/DateRangePickerField";
import { AddIcon, DownloadIcon, RefreshIcon, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RoleGuard } from "@/layouts/RoleGuard";
import { STATUS_LABELS } from "@/lib/constants";
import { INVOICE_CFDI_FILTERS, INVOICE_CFDI_LABELS, INVOICE_STATUS_FILTERS } from "../../lib/invoiceListFilters";
import type { DateRange } from "react-day-picker";

interface ActionsProps {
  onOpenPreview: () => void;
  onExport: () => void;
  onNew: () => void;
  showExport: boolean;
  exportPending?: boolean;
  showNew: boolean;
}

export function InvoicesActionsBar({ onOpenPreview, onExport, onNew, showExport, showNew, exportPending = false }: ActionsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <RoleGuard module="Facturas" minAccess="full" fallback={null}>
        <Button
          variant="outline"
          size="sm"
          className="min-w-11"
          onClick={onOpenPreview}
          aria-label="Generar recurrentes"
          title="Generar recurrentes"
        >
          <RefreshIcon className="h-4 w-4 sm:mr-1" />
          <span className="hidden sm:inline">Generar Recurrentes</span>
        </Button>
      </RoleGuard>
      {showExport && <Button variant="outline" size="sm" className="min-w-11" onClick={onExport} disabled={exportPending} aria-busy={exportPending} aria-label="Exportar CSV" title="Exportar CSV">
        <DownloadIcon className="h-4 w-4 sm:mr-1" />
        <span className="hidden sm:inline">Exportar CSV</span>
      </Button>}
      {showNew && <RoleGuard module="Facturas" minAccess="full" fallback={null}>
        <Button size="sm" onClick={onNew}><AddIcon className="h-4 w-4 mr-1" />Nueva factura</Button>
      </RoleGuard>}
    </div>
  );
}

interface FiltersProps {
  statusFilter: string;
  setStatusFilter: (v: string) => void;
  cfdiFilter: string;
  setCfdiFilter: (v: string) => void;
  dateRange: DateRange | undefined;
  setDateRange: (r: DateRange | undefined) => void;
  hasActive: boolean;
  onClear: () => void;
}

const STATUS_OPTIONS = INVOICE_STATUS_FILTERS.map((value) => ({
  value,
  label: STATUS_LABELS[value] ?? value,
}));

const FISCAL_OPTIONS = INVOICE_CFDI_FILTERS.map((value) => ({
  value,
  label: INVOICE_CFDI_LABELS[value],
}));

export function InvoicesFiltersBar({
  statusFilter,
  setStatusFilter,
  cfdiFilter,
  setCfdiFilter,
  dateRange,
  setDateRange,
  hasActive,
  onClear,
}: FiltersProps) {
  const fieldId = useId();
  const statusFacets = [
    { name: "collection", label: "Estado de cobro", value: statusFilter, onChange: setStatusFilter, options: STATUS_OPTIONS },
    { name: "fiscal", label: "Estado fiscal (CFDI)", value: cfdiFilter, onChange: setCfdiFilter, options: FISCAL_OPTIONS },
  ];

  return (
    <div className="space-y-3">
      <FiltersToolbar className="sm:items-end">
        {statusFacets.map(({ name, label, value, onChange, options }) => {
          const id = `${fieldId}-${name}`;
          return (
            <div key={name} className={`w-full space-y-2 ${name === "fiscal" ? "sm:w-56" : "sm:w-48"}`}>
              <Label htmlFor={id}>{label}</Label>
              <Select value={value} onValueChange={onChange}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        })}
        {/* V26-03: etiqueta visible + ancho suficiente para que dd/mm/aaaa se
            lea completo; los nombres accesibles pasan a ser
            "Fecha de emisión — inicio/fin" y "Abrir calendario de …". */}
        <div className="flex w-full min-w-0 items-end gap-1 sm:w-auto">
          <div className="min-w-0 flex-1 sm:w-80 sm:flex-none">
            <DateRangePickerField
              label="Fecha de emisión"
              dateRange={dateRange}
              onSelect={setDateRange}
              placeholder="Filtrar por fecha de emisión"
            />
          </div>
          {(dateRange?.from || dateRange?.to) && (
            <Button
              variant="ghost"
              size="sm"
              className="mb-0.5"
              aria-label="Quitar filtro de fecha de emisión"
              onClick={() => setDateRange(undefined)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        <FiltersToolbar.ClearAll visible={hasActive} onClick={onClear} />
      </FiltersToolbar>
    </div>
  );
}
