// eslint-disable-next-line liftgo/no-unwrapped-navigation
import { Link } from "@tanstack/react-router";
import { ROUTES } from "@/app-routes/routes";
import { BlockedActionButton } from "@/components/feedback/BlockedActionButton";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { HistoryIcon, InvoiceIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useHasFinancialAccess, useHasModuleAccess } from "@/features/users";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { formatDateMty } from "@/lib/format/dateFormats";
import { useLocation } from "@/lib/router-compat";
import { describeBusinessBlock } from "@/lib/rules/businessBlocks";
import { extensionBillableRange, extensionBillingBadgeLabel, linkedInvoiceDefinitivelyCancelled, type ExtensionLinkedInvoice } from "../../lib/extensionBilling";
import { ExtensionReleaseAction } from "./ExtensionReleaseAction";

interface Extension {
  id: string;
  original_end_date: string;
  new_end_date: string;
  created_at: string | null;
  reason?: string | null;
  invoice_id?: string | null;
  billed_at?: string | null;
  pending_invoice_id?: string | null;
  booking_id?: string | null;
  /** Estado fiscal de la factura ligada; ausente = no verificado (se conserva el bloqueo). */
  invoice?: ExtensionLinkedInvoice | null;
}

interface Props {
  extensions: Extension[];
  billingChecking?: boolean;
  billingError?: boolean;
  onRetryBilling?: () => void;
  /** Extensiones con liberación autorizada al cancelar su factura (pendiente del SAT). */
  releaseAuthorizedIds?: ReadonlySet<string>;
  /** Los días adicionales se incluyen al generar el borrador mensual de la reserva. */
  recurringBilling?: boolean | null;
}

function ExtensionBillAction({
  extId,
  releasableBookingId,
  isBilled,
  isPendingIssue,
  billingUnavailable,
}: {
  extId: string;
  releasableBookingId: string | null;
  isBilled: boolean;
  isPendingIssue: boolean;
  billingUnavailable: boolean;
}) {
  if (releasableBookingId) {
    return <ExtensionReleaseAction extensionId={extId} bookingId={releasableBookingId} disabled={billingUnavailable} />;
  }
  if (isBilled || isPendingIssue || billingUnavailable) {
    return (
      <BlockedActionButton
        disabled={billingUnavailable}
        block={isBilled || isPendingIssue ? describeBusinessBlock("extension_already_billed") : null}
        size="sm"
        variant="outline"
      >
        <InvoiceIcon className="mr-2 h-4 w-4" /> Facturar extensión
      </BlockedActionButton>
    );
  }
  return (
    <Button asChild size="sm" variant="outline">
      <Link to={ROUTES.invoices.new} search={{ extension_id: extId }}>
        <InvoiceIcon className="mr-2 h-4 w-4" /> Facturar extensión
      </Link>
    </Button>
  );
}

/** Estado de cobro de una extensión, derivado de sus vínculos con facturas. */
function billingView(ext: Extension) {
  const invoiceId = ext.invoice_id ?? null;
  const isBilled = !!invoiceId;
  // La cancelación fiscal no desliga la extensión: se libera de forma
  // explícita y auditada, solo con cancelación definitiva.
  const invoiceCancelled = isBilled && linkedInvoiceDefinitivelyCancelled(ext.invoice);
  // Bloque 1 · G: reservada a una factura en borrador — pendiente de
  // emisión, todavía no cuenta como facturada.
  const pendingInvoiceId = ext.pending_invoice_id ?? null;
  const isPendingIssue = !isBilled && !!pendingInvoiceId;
  const releasableBookingId = invoiceCancelled ? ext.booking_id ?? null : null;
  return { invoiceId, pendingInvoiceId, isBilled, isPendingIssue, invoiceCancelled, releasableBookingId };
}

export function BookingExtensionsCard({ extensions, releaseAuthorizedIds, recurringBilling, billingChecking = false, billingError = false, onRetryBilling }: Props) {
  const navigate = useNavigateTransition();
  const location = useLocation();
  const canSeeFinancials = useHasFinancialAccess();
  const canInvoice = useHasModuleAccess("Facturas", "full");
  const showBilling = canSeeFinancials && !recurringBilling;
  const billingUnavailable = billingChecking || billingError;

  const isReleaseAuthorized = (extensionId: string) => releaseAuthorizedIds?.has(extensionId) === true;

  if (!extensions.length && !billingChecking && !billingError) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <HistoryIcon className="h-4 w-4 text-muted-foreground" /> Extensiones
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {billingError && onRetryBilling ? (
          <QueryErrorState bare entity="las extensiones de la reserva" isRetrying={billingChecking} onRetry={onRetryBilling} />
        ) : billingChecking ? (
          <p role="status" className="text-sm text-muted-foreground">Cargando extensiones…</p>
        ) : null}
        {extensions.length > 0 && canSeeFinancials && recurringBilling && (
          <p className="text-xs text-muted-foreground">
            Los días adicionales de esta reserva se incluyen al generar el borrador
            del periodo mensual correspondiente.
          </p>
        )}
        {extensions.map((ext) => {
          const range = extensionBillableRange(ext.original_end_date, ext.new_end_date);
          const { invoiceId, pendingInvoiceId, isBilled, isPendingIssue, invoiceCancelled, releasableBookingId } = billingView(ext);
          // La acción permitida por permisos permanece visible: si ya está
          // facturada se muestra deshabilitada con el motivo, junto al enlace
          // directo a la factura existente.
          const showBillAction = !recurringBilling && !!range && canInvoice;
          return (
            <div key={ext.id} className="p-3 rounded-lg bg-muted/40 text-sm space-y-1.5">
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Fin anterior</dt>
                  <dd>{formatDateMty(ext.original_end_date)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Nuevo fin</dt>
                  <dd>{formatDateMty(ext.new_end_date)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Registrada</dt>
                  <dd>{formatDateMty(ext.created_at)}</dd>
                </div>
              </dl>
              {ext.reason && <p className="text-xs">{ext.reason}</p>}
              {showBilling && range && (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={isBilled && !invoiceCancelled ? "secondary" : "outline"}>
                    {extensionBillingBadgeLabel({ isBilled, isPendingIssue, invoiceCancelled, releaseAuthorized: isReleaseAuthorized(ext.id), days: range.days })}
                  </Badge>
                  {(invoiceId || pendingInvoiceId) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        navigate(ROUTES.invoices.detail((invoiceId ?? pendingInvoiceId) as string), { state: { bookingInvoiceBackTo: `${location.pathname}${location.search}`, bookingReturnState: location.state } })
                      }
                    >
                      Ver factura
                    </Button>
                  )}


                  {showBillAction && (
                    <ExtensionBillAction
                      extId={ext.id}
                      releasableBookingId={releasableBookingId}
                      isBilled={isBilled}
                      isPendingIssue={isPendingIssue}
                      billingUnavailable={billingUnavailable}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
