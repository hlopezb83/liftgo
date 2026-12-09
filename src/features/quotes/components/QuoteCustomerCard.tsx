import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { DuplicateIcon, SuccessIcon, UserIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { copyWithFeedback } from "@/lib/ui/copyWithFeedback";

interface Props {
  customerId?: string | null;
  customerName: string | null | undefined;
  rfc?: string | null;
  cp?: string | null;
}

export function QuoteCustomerCard({ customerId, customerName, rfc, cp }: Props) {
  const [rfcCopied, setRfcCopied] = useState(false);

  const handleCopyRfc = async () => {
    if (!rfc) return;
    if (!await copyWithFeedback(rfc, "RFC", "RFC copiado al portapapeles")) return;
    setRfcCopied(true);
    setTimeout(() => setRfcCopied(false), 1500);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <UserIcon className="h-4 w-4 text-muted-foreground" /> Cliente
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        {customerId && customerName ? (
          <Link
            to="/customers/$id"
            params={{ id: customerId }}
            className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:underline"
          >
            {customerName}
          </Link>
        ) : (
          <p className="font-medium">{customerName ?? "—"}</p>
        )}
        {rfc && (
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <span>RFC:</span>
            <span className="font-mono select-all text-foreground">{rfc}</span>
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
        {cp && <p className="text-sm text-muted-foreground">C.P. {cp}</p>}
      </CardContent>
    </Card>
  );
}

