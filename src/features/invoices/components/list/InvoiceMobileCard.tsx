import { Link, useLocation } from "@tanstack/react-router";
import { ChevronRightIcon } from "@/components/icons";
import { Card, CardContent } from "@/components/ui/card";
import { Untranslated } from "@/components/ui/Untranslated";
import type { Tables } from "@/integrations/supabase/types";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { InvoiceStatusBadges } from "../InvoiceStatusBadges";

export type InvoiceCardItem = Pick<Tables<"invoices">, "id" | "invoice_number" | "customer_name" | "status" | "cfdi_status" | "cancellation_status" | "issued_at" | "due_date" | "total" | "moneda">;

export function InvoiceMobileCard({ inv }: { inv: InvoiceCardItem }) {
  const backTo = useLocation({ select: (loc) => `${loc.pathname}${loc.searchStr}${loc.hash ? `#${loc.hash}` : ""}` });
  const moneda = inv.moneda ?? "MXN";
  return (
    <Link
      to="/invoices/$id"
      params={{ id: inv.id }}
      state={{ invoiceListBackTo: backTo }}
      aria-label={`Ver factura ${inv.invoice_number}${inv.customer_name ? ` de ${inv.customer_name}` : ""}`}
      className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card className="active:scale-[0.98] transition-transform">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-1">
            <Untranslated className="font-mono font-semibold text-sm">{inv.invoice_number}</Untranslated>
          </div>
          <p className="text-sm text-muted-foreground">
            {inv.customer_name ? <Untranslated>{inv.customer_name}</Untranslated> : "Sin cliente"}
          </p>
          <div className="mt-3">
            <InvoiceStatusBadges invoiceStatus={inv.status} cfdiStatus={inv.cfdi_status} cancellationStatus={inv.cancellation_status} />
          </div>
          <div className="flex flex-wrap gap-2 items-center justify-between mt-3 pt-3 border-t">
            <div className="text-xs text-muted-foreground">
              <span>{formatDateMty(inv.issued_at)}</span>
              {inv.due_date && <span> → {formatDateMty(inv.due_date)}</span>}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-sm font-semibold tabular-nums">{formatCurrency(Number(inv.total))}</span>
              {moneda !== "MXN" && (
                <span className="text-3xs font-medium text-muted-foreground bg-muted px-1 rounded">{moneda}</span>
              )}
              <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

