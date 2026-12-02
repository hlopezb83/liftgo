
import { useState } from "react";
import { ROUTES } from "@/app-routes/routes";
import { BlockedActionButton } from "@/components/feedback/BlockedActionButton";
import { EditIcon, DeliveryIcon, SuccessIcon, ErrorIcon, BookOpen, DeleteIcon, InvoiceIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useHasModuleAccess, useUserRole } from "@/features/users";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import type { Tables } from "@/integrations/supabase/types";
import { RoleGuard } from "@/layouts/RoleGuard";
import { toYMD } from "@/lib/date/toYMD";
import { describeBusinessBlock } from "@/lib/rules/businessBlocks";
import { canCancelAcceptedQuote, canConvertQuote, isQuoteEditable } from "@/lib/rules/quotes";
import { nowMty, parseDateLocal } from "@/lib/utils";
import { QuotePDFButton } from "./QuotePDFButton";
import { RejectQuoteDialog } from "./RejectQuoteDialog";
import type { QuoteLinkStatus } from "../hooks/quoteDetail/useQuoteDetailData";

interface Props {
  quote: Tables<"quotes">;
  isSale: boolean;
  alreadyConverted: boolean;
  /** Reserva ya creada desde esta cotización (si la relación ya está cargada). */
  linkedBookingId?: string | null;
  alreadyInvoiced: boolean;
  isConverting: boolean;
  isUpdatingStatus?: boolean;
  isDeleting?: boolean;
  canInvoice: boolean;
  invoiceBlockedReason?: string;
  draftInvoiceId?: string | null;
  bookingLinksStatus: QuoteLinkStatus;
  invoiceLinksStatus: QuoteLinkStatus;
  retryBookingLinks: () => void;
  retryInvoiceLinks: () => void;
  onSetStatus: (status: string, opts?: { rejectionReason?: string; onSuccess?: () => void }) => void;
  onConvertClick: () => void;
  onDelete: () => void;
}

function LinkReadState({ status, label, retry }: { status: QuoteLinkStatus; label: string; retry: () => void }) {
  if (status === "loading") return <span role="status" className="self-center text-sm">Verificando {label}…</span>;
  return <Button size="sm" variant="outline" onClick={retry}>Reintentar consulta de {label}</Button>;
}

function ConvertButton({ quote, isSale, alreadyConverted, linkedBookingId, isConverting, onConvertClick, status, retry }: {
  quote: Tables<"quotes">; isSale: boolean; alreadyConverted: boolean;
  linkedBookingId?: string | null; isConverting: boolean; onConvertClick: () => void;
  status: QuoteLinkStatus; retry: () => void;
}) {
  const navigate = useNavigateTransition();
  const canConvert = canConvertQuote(quote, { isSale, alreadyConverted });
  if (status !== "ready") {
    return canConvert || alreadyConverted ? <LinkReadState status={status} label="reservas" retry={retry} /> : null;
  }
  if (alreadyConverted) {
    // V26-08: se retira la CTA deshabilitada "Ya convertida a Reserva"
    // (redundante con el badge "Convertida" del encabezado) y la acción útil
    // —ir a la reserva— pasa a ser la principal. Si no hay reserva ligada
    // cargada, se conserva el aviso de estado en texto.
    if (!linkedBookingId) {
      return (
        <span className="text-sm text-muted-foreground self-center">
          Ya convertida a reserva
        </span>
      );
    }
    return (
      <Button size="sm" variant="default" onClick={() => navigate(ROUTES.bookings.detail(linkedBookingId), { state: { quoteReturnTo: ROUTES.quotes.detail(quote.id) } })}>
        <BookOpen className="h-4 w-4 mr-1" />Ver reserva
      </Button>
    );
  }
  if (!canConvert) return null;
  return (
    <Button size="sm" variant="default" onClick={onConvertClick} disabled={isConverting}>
      <BookOpen className="h-4 w-4 mr-1" />{isConverting ? "Creando reservas…" : "Convertir a Reserva"}
    </Button>
  );
}

function InvoiceButton({ quote, isSale, alreadyInvoiced, canInvoice, invoiceBlockedReason, draftInvoiceId, status, retry }: {
  quote: Tables<"quotes">; isSale: boolean; alreadyInvoiced: boolean; canInvoice: boolean;
  invoiceBlockedReason?: string; draftInvoiceId?: string | null;
  status: QuoteLinkStatus; retry: () => void;
}) {
  const navigate = useNavigateTransition();
  if (!isSale) return null;
  if (status !== "ready") return <LinkReadState status={status} label="facturas" retry={retry} />;
  // Bloque 3C: un borrador ligado NO bloquea; se retoma para no duplicar la factura.
  if (!alreadyInvoiced && draftInvoiceId) {
    return (
      <Button size="sm" variant="outline" onClick={() => navigate(`/invoices/${draftInvoiceId}/edit`)}>
        <InvoiceIcon className="h-4 w-4 mr-1" />Continuar factura
      </Button>
    );
  }
  if (alreadyInvoiced) {
    return (
      <Button size="sm" variant="outline" disabled className="opacity-70">
        <InvoiceIcon className="h-4 w-4 mr-1" />Ya facturada
      </Button>
    );
  }
  if (quote.status !== "accepted") return null;
  if (canInvoice) {
    return (
      <Button size="sm" variant="default" onClick={() => navigate(`/invoices/new?from_quote=${quote.id}`)}>
        <InvoiceIcon className="h-4 w-4 mr-1" />Facturar
      </Button>
    );
  }
  const reason = invoiceBlockedReason ?? "Asigna los equipos antes de facturar";
  const block = describeBusinessBlock("quote_sale_assignment_incomplete", { reason });
  return (
    <div className="max-w-xs space-y-1">
      <BlockedActionButton size="sm" block={block}>
        <InvoiceIcon className="h-4 w-4 mr-1" />Facturar
      </BlockedActionButton>
      <p className="text-xs text-muted-foreground">{reason}</p>
    </div>
  );
}

function DeleteDialog({ quoteNumber, onDelete, deemphasized, isDeleting }: {
  quoteNumber: string;
  onDelete: () => void;
  /** V26-08: en cotizaciones convertidas Eliminar baja de énfasis (mismo
   *  permiso y misma confirmación); en el resto no cambia nada. */
  deemphasized?: boolean;
  isDeleting?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <RoleGuard module="Cotizaciones" minAccess="full" fallback={null}>
      <Button
        size="sm"
        variant={deemphasized ? "outline" : "destructive"}
        className={deemphasized ? "text-destructive hover:text-destructive" : undefined}
        disabled={isDeleting}
        onClick={() => setOpen(true)}
      >
        <DeleteIcon className="h-4 w-4 mr-1" />Eliminar
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="¿Eliminar cotización?"
        description={`Esta acción no se puede deshacer. Se eliminará permanentemente la cotización ${quoteNumber}.`}
        confirmLabel="Eliminar"
        destructive
        loading={isDeleting}
        onConfirm={onDelete}
      />
    </RoleGuard>
  );
}

/**
 * N-R4-C / DB3-08: la válvula `accepted → cancelled` existe en DB pero no
 * tenía botón. Solo admin/administrativo (el guard SQL lo exige) y solo en
 * quotes aceptadas. Si tiene reservas confirmadas la DB rechaza el update y
 * el toast muestra el motivo exacto (useEntityMutation + translateDbError).
 */
function CancelQuoteButton({ quoteNumber, onCancel, isPending }: { quoteNumber: string; onCancel: () => void; isPending?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="text-destructive" disabled={isPending} onClick={() => setOpen(true)}>
        <ErrorIcon className="h-4 w-4 mr-1" />Cancelar cotización
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="¿Cancelar cotización aceptada?"
        description={`La cotización ${quoteNumber} pasará a estado Cancelada de forma irreversible (no podrá reactivarse ni convertirse). Solo es posible si no tiene reservas activas; si las tiene, la base de datos rechazará la operación y verás el motivo.`}
        confirmLabel="Cancelar cotización"
        destructive
        loading={isPending}
        onConfirm={onCancel}
      />
    </>
  );
}

export function QuoteDetailActions({
  quote, isSale, alreadyConverted, linkedBookingId, alreadyInvoiced, draftInvoiceId, isConverting,
  isUpdatingStatus, isDeleting,
  bookingLinksStatus, invoiceLinksStatus, retryBookingLinks, retryInvoiceLinks,
  canInvoice, invoiceBlockedReason,
  onSetStatus, onConvertClick, onDelete,
}: Props) {
  const navigate = useNavigateTransition();
  const { data: role } = useUserRole();
  const canWrite = useHasModuleAccess("Cotizaciones", "full");
  const canWriteInvoices = useHasModuleAccess("Facturas", "full");
  const isEditable = isQuoteEditable(quote);
  // BL-R8-19: rechazar pasa por diálogo de motivo (patrón "Perdido" del CRM).
  const [rejectOpen, setRejectOpen] = useState(false);
  return (
    <>
      <QuotePDFButton quoteId={quote.id} />
      {canWrite && isEditable && (
        <Button variant="outline" size="sm" onClick={() => navigate(`/quotes/${quote.id}/edit`)}>
          <EditIcon className="h-4 w-4 mr-1" />Editar
        </Button>
      )}
      {canWrite && quote.status === "draft" && (
        <Button size="sm" disabled={isUpdatingStatus} onClick={() => onSetStatus("sent")}>
          <DeliveryIcon className="h-4 w-4 mr-1" />Marcar Enviada
        </Button>
      )}
      {(canWrite || alreadyConverted) && (
        <ConvertButton
          quote={quote} isSale={isSale} alreadyConverted={alreadyConverted}
          linkedBookingId={linkedBookingId} isConverting={isConverting} onConvertClick={onConvertClick}
          status={bookingLinksStatus} retry={retryBookingLinks}
        />
      )}
      {canWriteInvoices && <InvoiceButton
        quote={quote} isSale={isSale} alreadyInvoiced={alreadyInvoiced}
        draftInvoiceId={draftInvoiceId}
        canInvoice={canInvoice} invoiceBlockedReason={invoiceBlockedReason}
        status={invoiceLinksStatus} retry={retryInvoiceLinks}
      />}
      {canWrite && quote.status === "sent" && (() => {
        // R7 Bloque 7: bloquear "Aceptar" si la cotización ya venció.
        const validUntil = quote.valid_until ? parseDateLocal(quote.valid_until) : null;
        // FIX B4: `new Date()` usaba el reloj/TZ del navegador; con un equipo mal
        // configurado la cotización se veía vencida un día antes. `nowMty()` fija
        // el "hoy" del negocio (America/Monterrey).
        const today = parseDateLocal(toYMD(nowMty()));
        const isExpired = !!validUntil && !!today && validUntil.getTime() < today.getTime();
        return (
          <>
            <BlockedActionButton
              size="sm"
              variant="default"
              disabled={isUpdatingStatus}
              block={isExpired ? describeBusinessBlock("quote_expired") : null}
              onClick={() => onSetStatus("accepted")}
            >
              <SuccessIcon className="h-4 w-4 mr-1" />Aceptar
            </BlockedActionButton>
            {/* DB3-06: el dominio de la BD usa 'rejected' (no 'declined'). */}
            <Button size="sm" variant="destructive" disabled={isUpdatingStatus} onClick={() => setRejectOpen(true)}>
              <ErrorIcon className="h-4 w-4 mr-1" />Rechazar
            </Button>
            <RejectQuoteDialog
              quoteNumber={quote.quote_number}
              open={rejectOpen}
              onOpenChange={setRejectOpen}
              isPending={isUpdatingStatus}
              onConfirm={(reason) => {
                onSetStatus("rejected", {
                  rejectionReason: reason,
                  onSuccess: () => setRejectOpen(false),
                });
              }}
            />
          </>
        );
      })()}
      {canWrite && canCancelAcceptedQuote(quote, role) && (
        <CancelQuoteButton quoteNumber={quote.quote_number} isPending={isUpdatingStatus} onCancel={() => onSetStatus("cancelled")} />
      )}
      <DeleteDialog quoteNumber={quote.quote_number} isDeleting={isDeleting} onDelete={onDelete} deemphasized={alreadyConverted} />
    </>
  );
}
