import { Link } from "@tanstack/react-router";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { ChevronDownIcon, ChevronRightIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getPaymentMethodLabel } from "@/features/invoices";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { usePortalInvoicePayments } from "../../hooks/useCustomerPortal";

interface PortalPayment {
  id: string;
  invoice_id: string | null;
  payment_date: string;
  payment_method: string | null;
  reference_number: string | null;
  amount: number | string;
}

interface PortalInvoiceRow {
  inv: {
    id: string;
    invoice_number: string;
    issued_at: string;
    due_date: string | null;
    total: number | string;
    status: string;
  };
  payments: PortalPayment[];
  paid: number;
  balance: number;
  /** R6-B2: moneda del documento para mostrar badge USD/MXN. */
  moneda?: string;
}

interface Props {
  rows: PortalInvoiceRow[];
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
  onlyBalance?: boolean;
}

function PaymentDetailTable({ payments, currency }: { payments: PortalPayment[]; currency: string }) {
  if (payments.length === 0) {
    return <p className="text-xs text-muted-foreground">Sin pagos aplicados.</p>;
  }
  return (
    <Table className="text-xs">
      <TableHeader>
        <TableRow>
          <TableHead>Fecha</TableHead>
          <TableHead>Método</TableHead>
          <TableHead>Referencia</TableHead>
          <TableHead className="text-right">Monto</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {payments.map((p) => (
          <TableRow key={p.id}>
            <TableCell>{formatDateMty(p.payment_date)}</TableCell>
            <TableCell>{getPaymentMethodLabel(p.payment_method)}</TableCell>
            <TableCell>{p.reference_number ?? "—"}</TableCell>
            <TableCell className="text-right font-mono tabular-nums">
              {formatCurrencyWithCode(Number(p.amount), currency)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function InvoiceRow({ row, isOpen, onToggle }: { row: PortalInvoiceRow; isOpen: boolean; onToggle: () => void }) {
  const r = row;
  const currency = r.moneda || "MXN";
  const paymentsQuery = usePortalInvoicePayments(r.inv.id, isOpen);
  return (
    <>
      <TableRow>
        <TableCell className="px-2 no-print">
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            onClick={onToggle}
            aria-expanded={isOpen}
            aria-label={isOpen ? `Ocultar pagos de ${r.inv.invoice_number}` : `Ver pagos de ${r.inv.invoice_number}`}
          >
            {isOpen ? <ChevronDownIcon className="h-4 w-4" /> : <ChevronRightIcon className="h-4 w-4" />}
          </Button>
        </TableCell>
        <TableCell className="font-mono font-medium">
          <span className="inline-flex items-center gap-2">
            {r.inv.invoice_number}
            {r.moneda && r.moneda !== "MXN" && (
              <span className="rounded border px-1.5 py-0.5 text-3xs font-mono text-muted-foreground">
                {r.moneda}
              </span>
            )}
          </span>
        </TableCell>
        <TableCell className="hidden md:table-cell">{formatDateMty(r.inv.issued_at)}</TableCell>
        <TableCell>{r.inv.due_date ? formatDateMty(r.inv.due_date) : "—"}</TableCell>
        <TableCell className="text-right font-mono tabular-nums">{formatCurrencyWithCode(Number(r.inv.total), currency)}</TableCell>
        <TableCell className="hidden md:table-cell text-right font-mono tabular-nums text-success">{formatCurrencyWithCode(r.paid, currency)}</TableCell>
        <TableCell
          className={`text-right font-mono tabular-nums ${r.balance > 0 ? "text-destructive" : ""}`}
        >
          {formatCurrencyWithCode(r.balance, currency)}
        </TableCell>
        <TableCell><StatusBadge status={r.inv.status} /></TableCell>
        <TableCell className="text-right no-print">
          {r.balance > 0 && (
            <Button size="sm" variant="outline" asChild>
              <Link to="/portal/invoices/$id/pago" params={{ id: r.inv.id }}>Pagar</Link>
            </Button>
          )}
        </TableCell>
      </TableRow>
      {isOpen && (
        <TableRow className="bg-muted/30">
          <TableCell colSpan={9} className="px-6 py-3">
            {paymentsQuery.isLoading ? (
              <p className="text-xs text-muted-foreground">Cargando pagos…</p>
            ) : paymentsQuery.isError ? (
              <div className="flex items-center gap-2 text-xs text-destructive">
                <span>No se pudieron cargar los pagos.</span>
                <Button type="button" size="sm" variant="outline" onClick={() => { void paymentsQuery.refetch(); }}>
                  Reintentar
                </Button>
              </div>
            ) : (
              <PaymentDetailTable payments={(paymentsQuery.data ?? []) as PortalPayment[]} currency={currency} />
            )}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

export function PortalInvoicesTable({ rows, expanded, onToggle, onlyBalance = false }: Props) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8 no-print" />
          <TableHead>Factura #</TableHead>
          <TableHead className="hidden md:table-cell">Emisión</TableHead>
          <TableHead>Vencimiento</TableHead>
          <TableHead className="text-right">Total</TableHead>
          <TableHead className="hidden md:table-cell text-right">Pagado</TableHead>
          <TableHead className="text-right">Saldo</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead className="no-print" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && (
          <TableRow>
            <TableCell colSpan={9} className="text-center py-6 text-muted-foreground">
              {onlyBalance ? "No tienes facturas con saldo pendiente." : "Aún no tienes facturas. Tu estado de cuenta se llenará cuando se emita la primera."}
            </TableCell>
          </TableRow>
        )}
        {rows.map((r) => (
          <InvoiceRow
            key={r.inv.id}
            row={r}
            isOpen={!!expanded[r.inv.id]}
            onToggle={() => onToggle(r.inv.id)}
          />
        ))}
      </TableBody>
    </Table>
  );
}
