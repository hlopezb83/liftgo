import { parseISO, addDays, startOfDay } from "date-fns";
import { TrendingUpIcon, ArrowRight, CalendarIcon } from "@/components/icons";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { Link } from "@/lib/router-compat-ui";
import { nowMty } from "@/lib/utils";
import { amountInMxn, countFxMissing } from "../lib/collectionForecast";

interface OverdueInvoice {
  id: string;
  invoice_number: string;
  total: number;
  /** Saldo pendiente en moneda de la factura. */
  balance?: number | null;
  /** Saldo pendiente ya convertido a MXN (preferido). */
  balance_mxn?: number | null;
  moneda?: string | null;
  tipo_cambio?: number | null;
  /** H-2: factura en divisa sin tipo de cambio capturado. */
  fx_missing?: boolean | null;
  due_date: string | null;
}

interface UpcomingInvoiceLike extends OverdueInvoice {
  due_date: string | null;
}

interface CollectionForecastProps {
  /** Facturas vencidas (ya en mora) */
  overdueInvoices: OverdueInvoice[];
  /** Facturas con vencimiento próximo (no pagadas, due_date futuro) — opcional */
  upcomingInvoices?: UpcomingInvoiceLike[];
}

/**
 * Widget de pronóstico de cobranza.
 * Calcula el monto esperado a cobrar en los próximos 7 y 30 días,
 * incluyendo facturas vencidas (cobranza inmediata) + próximas a vencer.
 */
export function CollectionForecast({
  overdueInvoices,
  upcomingInvoices = [],
}: CollectionForecastProps) {
  const forecast = (() => {
    const today = nowMty();
    // FIX-FE-07: comparar por día calendario. parseISO(due_date) es 00:00 y
    // nowMty() trae hora: las facturas que vencen HOY quedaban fuera del
    // pronóstico (y no son "overdue" hasta mañana → invisibles un día).
    const todayStart = startOfDay(today);
    const in7 = addDays(today, 7);
    const in30 = addDays(today, 30);

    const overdueTotal = overdueInvoices.reduce((sum, inv) => sum + amountInMxn(inv), 0);

    const within7 = upcomingInvoices
      .filter((inv) => {
        if (!inv.due_date) return false;
        const due = parseISO(inv.due_date);
        return due >= todayStart && due <= in7;
      })
      .reduce((sum, inv) => sum + amountInMxn(inv), 0);

    const within30 = upcomingInvoices
      .filter((inv) => {
        if (!inv.due_date) return false;
        const due = parseISO(inv.due_date);
        return due >= todayStart && due <= in30;
      })
      .reduce((sum, inv) => sum + amountInMxn(inv), 0);

    const expected7 = overdueTotal + within7;
    const expected30 = overdueTotal + within30;

    return {
      overdueTotal,
      expected7,
      expected30,
      overdueCount: overdueInvoices.length,
      // H-2: facturas en divisa sin TC quedan fuera de los importes.
      fxMissingCount: countFxMissing(overdueInvoices) + countFxMissing(upcomingInvoices),
      upcoming7Count: upcomingInvoices.filter((inv) => {
        if (!inv.due_date) return false;
        const due = parseISO(inv.due_date);
        return due >= todayStart && due <= in7;
      }).length,
    };
  })();

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-success/10">
              <TrendingUpIcon className="h-4 w-4 text-success" />
            </div>
            <h3 className="text-sm font-semibold">Cobranza por vencimiento</h3>
          </div>
          <Link
            to="/invoices?status=overdue"
            className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1 touch:min-h-11 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ver facturas <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr_1fr] gap-4 items-start">
          <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3">
            <p className="text-xs text-muted-foreground mb-1">Saldo vencido</p>
            <p className="text-2xl font-bold tabular-nums text-destructive leading-tight">
              {formatCurrency(forecast.overdueTotal)}
            </p>
            <Link
              to="/invoices?status=overdue"
              className="text-2xs text-destructive hover:underline mt-1 inline-flex items-center gap-1 touch:min-h-11 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {forecast.overdueCount} factura{forecast.overdueCount === 1 ? "" : "s"} vencida{forecast.overdueCount === 1 ? "" : "s"}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
              <CalendarIcon className="h-3 w-3" /> Próximos 7 días
            </p>
            <p className="text-base font-semibold tabular-nums text-foreground/80">{formatCurrency(forecast.expected7)}</p>
            <p className="text-3xs text-muted-foreground mt-0.5">
              Saldo vencido + {forecast.upcoming7Count} por vencer
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
              <CalendarIcon className="h-3 w-3" /> Próximos 30 días
            </p>
            <p className="text-base font-semibold tabular-nums text-foreground/80">
              {formatCurrency(forecast.expected30)}
            </p>
            <p className="text-3xs text-muted-foreground mt-0.5">Saldo vencido + vencimientos a 30 días</p>
          </div>
        </div>

        <p className="mt-3 text-3xs text-muted-foreground">
          Los periodos incluyen el saldo vencido y se superponen. No confirman la fecha de cobro.
        </p>
        {forecast.fxMissingCount > 0 && (
          <p className="mt-3 text-3xs text-muted-foreground">
            {forecast.fxMissingCount} factura{forecast.fxMissingCount === 1 ? "" : "s"} en divisa sin tipo de
            cambio {forecast.fxMissingCount === 1 ? "quedó" : "quedaron"} fuera del pronóstico.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
