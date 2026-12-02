import { useMemo } from "react";
import { type ColumnDef } from "@/components/dataTable/v2";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Untranslated } from "@/components/ui/Untranslated";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { EXPENSE_CATEGORY_LABELS, SUPPLIER_BILL_STATUS_LABELS, APPROVAL_STATUS_LABELS } from "../lib/supplierBillConstants";
import type { AccountsPayableBillRow } from "../lib/accountsPayableRpc";

type SupplierBillTableRow = Pick<AccountsPayableBillRow,
  "id" | "bill_number" | "suppliers" | "issue_date" | "due_date" | "total" | "balance" | "currency" | "status" | "approval_status" | "category">;

export function useSupplierBillColumns<T extends SupplierBillTableRow = SupplierBillTableRow>(): ColumnDef<T>[] {
  return useMemo<ColumnDef<T>[]>(() => [
    {
      id: "bill_number", header: "Folio", accessorKey: "bill_number",
      cell: ({ row }) => <Untranslated className="font-mono font-medium whitespace-nowrap">{row.original.bill_number}</Untranslated>,
    },
    {
      id: "supplier", header: "Proveedor",
      accessorFn: (b) => b.suppliers?.name ?? "",
      cell: ({ row }) => row.original.suppliers?.name ? <Untranslated>{row.original.suppliers.name}</Untranslated> : <span>—</span>,
    },
    {
      id: "issue_date", header: "Emisión", accessorKey: "issue_date",
      cell: ({ row }) => formatDateMty(row.original.issue_date),
    },
    {
      id: "due_date", header: "Vence",
      accessorFn: (b) => b.due_date ?? "",
      // FIX A7: sin fecha de vencimiento la factura se veía como si estuviera
      // al corriente; ahora se marca para que se capture.
      cell: ({ row }) => row.original.due_date
        ? formatDateMty(row.original.due_date)
        : <span className="text-warning-text">Sin vencimiento</span>,
    },
    {
      id: "total", header: "Total", accessorKey: "total", meta: { kind: "money" },
      cell: ({ row }) => <span className="font-mono">{formatCurrencyWithCode(Number(row.original.total), row.original.currency)}</span>,
    },
    {
      id: "balance", header: "Saldo", accessorKey: "balance", meta: { kind: "money" },
      cell: ({ row }) => (
        <span className={`font-mono font-semibold ${Number(row.original.balance) > 0 ? "text-foreground" : "text-muted-foreground"}`}>
          {formatCurrencyWithCode(Number(row.original.balance), row.original.currency)}
        </span>
      ),
    },
    {
      id: "status", header: "Estatus", accessorKey: "status",
      cell: ({ row }) => (
        <StatusBadge status={row.original.status} label={SUPPLIER_BILL_STATUS_LABELS[row.original.status]} />
      ),
    },
    {
      id: "approval_status", header: "Aprobación", accessorKey: "approval_status",
      cell: ({ row }) => {
        const s = row.original.approval_status;
        if (s === "not_required") return <span className="text-xs text-muted-foreground">—</span>;
        // R9-P2: una factura ya pagada (o cancelada) no puede seguir "Por aprobar".
        // Cuando el approval_status quedó huérfano en 'pending', la fila mentía.
        if (s === "pending" && (row.original.status === "paid" || row.original.status === "cancelled")) {
          return <span className="text-xs text-muted-foreground">—</span>;
        }
        // Oleada 1 (A-3): mismo pill que el resto de la app (StatusBadge).
        // Mapeo a estados canónicos con estilo definido en StatusBadge.
        const canonical = s === "pending" ? "pending" : s === "approved" ? "accepted" : "rejected";
        return <StatusBadge status={canonical} label={APPROVAL_STATUS_LABELS[s]} />;
      },
    },
    {
      id: "category", header: "Categoría",
      accessorFn: (b) => b.category ?? "",
      cell: ({ row }) => row.original.category ? EXPENSE_CATEGORY_LABELS[row.original.category] : "—",
    },
  ], []);
}

export function renderSupplierBillMobileCard(
  b: SupplierBillTableRow,
  onClick: (id: string) => void,
) {
  return (
    <Card className="relative hover:border-primary/50 transition-colors focus-within:ring-2 focus-within:ring-ring">
      <button
        type="button"
        onClick={() => onClick(b.id)}
        aria-label={`Ver factura de proveedor ${b.bill_number}`}
        className="absolute inset-0 rounded-lg focus-visible:outline-none"
      />
      <CardContent className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <Untranslated className="font-mono font-medium whitespace-nowrap">{b.bill_number}</Untranslated>
          <StatusBadge status={b.status} label={SUPPLIER_BILL_STATUS_LABELS[b.status]} />
        </div>
        <p className="text-sm">{b.suppliers?.name ? <Untranslated>{b.suppliers.name}</Untranslated> : "—"}</p>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Saldo</span>
          <span className="font-mono font-semibold">{formatCurrencyWithCode(Number(b.balance), b.currency)}</span>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{b.due_date ? `Vence: ${formatDateMty(b.due_date)}` : "Sin vencimiento"}</span>
          <span>{formatCurrencyWithCode(Number(b.total), b.currency)}</span>
        </div>
      </CardContent>
    </Card>
  );
}
