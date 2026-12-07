import { FiltersToolbar } from "@/components/filters/FiltersToolbar";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { capitalize, formatMtyDate } from "@/lib/utils";
import {
  EXPENSE_CATEGORY_LABELS, EXPENSE_CATEGORY_GROUPS,
  SUPPLIER_BILL_STATUSES, SUPPLIER_BILL_STATUS_LABELS,
  APPROVAL_STATUSES, APPROVAL_STATUS_LABELS,
} from "../lib/supplierBillConstants";
import { SUPPLIER_REP_STATUSES, SUPPLIER_REP_STATUS_LABELS } from "../lib/supplierRepConstants";
import type { useAccountsPayableFilters } from "../hooks/useAccountsPayableFilters";

interface Supplier { id: string; name: string }

interface Props {
  filters: ReturnType<typeof useAccountsPayableFilters>;
  suppliers: Supplier[] | undefined;
}

export function SupplierBillsFilters({ filters: f, suppliers }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <Select value={f.status} onValueChange={(v) => f.set("status", v as typeof f.status)}>
        <SelectTrigger className="w-full" aria-label="Estado de cuenta por pagar"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos los estatus</SelectItem>
          {SUPPLIER_BILL_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>{SUPPLIER_BILL_STATUS_LABELS[s]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={f.supplierId} onValueChange={(v) => f.set("supplierId", v)}>
        <SelectTrigger className="w-full" aria-label="Proveedor"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos los proveedores</SelectItem>
          {(suppliers ?? []).map((s) => (
            <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={f.month} onValueChange={(v) => f.set("month", v)}>
        <SelectTrigger className="w-full" aria-label="Mes"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos los meses</SelectItem>
          {f.availableMonths.map((m) => (
            <SelectItem key={m} value={m}>
              {capitalize(formatMtyDate(m + "-15", "MMM yyyy"))}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={f.category} onValueChange={(v) => f.set("category", v as typeof f.category)}>
        <SelectTrigger className="w-full" aria-label="Categoría de gasto"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todas las categorías</SelectItem>
          {EXPENSE_CATEGORY_GROUPS.map((g) => (
            <SelectGroup key={g.label}>
              <SelectLabel>{g.label}</SelectLabel>
              {g.categories.map((v) => (
                <SelectItem key={v} value={v}>{EXPENSE_CATEGORY_LABELS[v]}</SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      <Select value={f.approval} onValueChange={(v) => f.set("approval", v as typeof f.approval)}>
        <SelectTrigger className="w-full" aria-label="Aprobación"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todas aprobaciones</SelectItem>
          {APPROVAL_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>{APPROVAL_STATUS_LABELS[s]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={f.rep} onValueChange={(v) => f.set("rep", v as typeof f.rep)}>
        <SelectTrigger className="w-full" aria-label="Estado REP"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">REP: Todos</SelectItem>
          {SUPPLIER_REP_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>REP: {SUPPLIER_REP_STATUS_LABELS[s]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {f.hasActive && (
        <div className="sm:col-span-2 xl:col-span-3 flex justify-end">
          <FiltersToolbar.ClearAll visible={f.hasActive} onClick={f.reset} />
        </div>
      )}
    </div>
  );
}
