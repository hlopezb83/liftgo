import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { UserIcon, CalendarIcon, DuplicateIcon, SuccessIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateMty } from "@/lib/format/dateFormats";
import { copyWithFeedback } from "@/lib/ui/copyWithFeedback";
import { formatStoredCfdiError } from "../../lib/formatStoredCfdiError";


type Props = {
  customerId?: string | null;
  customerName: string | null;
  rfc: string | null;
  issuedAt: string;
  dueDate: string;
  paidAt: string | null;
  cfdiUuid: string | null;
  cfdiErrorMessage: string | null;
  showCfdiError: boolean;
};

export function InvoiceSummaryCards({
  customerId,
  customerName,
  rfc,
  issuedAt,
  dueDate,
  paidAt,
  cfdiUuid,
  cfdiErrorMessage,
  showCfdiError,
}: Props) {
  const [rfcCopied, setRfcCopied] = useState(false);

  const handleCopyRfc = async () => {
    if (!rfc) return;
    if (!await copyWithFeedback(rfc, "RFC", "RFC copiado al portapapeles")) return;
    setRfcCopied(true);
    setTimeout(() => setRfcCopied(false), 1500);
  };

  return (
    <>
      {cfdiUuid ? null : null}


      {showCfdiError && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="py-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-destructive">Error de timbrado</p>
            <p className="text-sm text-destructive/90 mt-1 whitespace-pre-wrap break-words">{formatStoredCfdiError(cfdiErrorMessage)}</p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-muted-foreground" /> Cliente
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {customerId && customerName ? (
              <Link
                to="/customers/$id"
                params={{ id: customerId }}
                className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:underline"
              >
                {customerName}
              </Link>
            ) : (
              <p className="font-medium">{customerName || "—"}</p>
            )}
            {rfc && (
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">RFC:</span>
                <span className="font-mono select-all">{rfc}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="iconSm"
                  onClick={handleCopyRfc}
                  aria-label="Copiar RFC"
                  title="Copiar RFC"
                >
                  {rfcCopied ? <SuccessIcon className="h-3.5 w-3.5 text-success" /> : <DuplicateIcon className="h-3.5 w-3.5" />}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-muted-foreground" /> Fechas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p><span className="text-muted-foreground">Emitida:</span> {formatDateMty(issuedAt)}</p>
            <p><span className="text-muted-foreground">Vencimiento:</span> {formatDateMty(dueDate)}</p>
            {paidAt && <p><span className="text-muted-foreground">Pagada:</span> {formatDateMty(paidAt)}</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
