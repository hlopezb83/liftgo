import { useId } from "react";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Tables } from "@/integrations/supabase/types";
import { formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { useCreditNoteForm } from "../../hooks/creditNotes/useCreditNoteForm";
import { CREDIT_NOTE_MOTIVES as MOTIVES } from "../../lib/creditNoteMotives";
import { CreditNoteLinesTable } from "./CreditNoteLinesTable";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: Tables<"invoices">;
  maxCreditable: number;
  /** H-5: importe ya declarado en complementos de pago (REP) vigentes. */
  repBacked?: number;
}

export function CreateCreditNoteDialog({ open, onOpenChange, invoice, maxCreditable, repBacked = 0 }: Props) {
  const motiveId = useId();
  const reasonId = useId();
  const currency = invoice.moneda || "MXN";
  const formatAmount = (amount: number) => formatCurrencyWithCode(amount, currency);
  const f = useCreditNoteForm(invoice, maxCreditable, () => onOpenChange(false));

  return (
    <FormDialog
      isPending={f.isPending}
      open={open}
      onOpenChange={(o) => { if (!o) f.reset(); onOpenChange(o); }}
      isDirty={f.isDirty}
      title="Nueva nota de Crédito"
      width="2xl"
      description={<>Factura {invoice.invoice_number}. Máximo acreditable:{" "}
        <span className="tabular-nums font-semibold">{formatAmount(maxCreditable)}</span>.
        {repBacked > 0.005 && (
          <> El tope descuenta {formatAmount(repBacked)} ya declarados en complementos de pago (REP) vigentes;
            para acreditar más, cancela primero esos complementos ante el SAT.</>
        )}{" "}
        El borrador NO modifica el saldo; éste se reduce únicamente al timbrar la nota de crédito.</>}
    >



        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor={motiveId}>Motivo *</Label>
              <Select value={f.motive} onValueChange={f.setMotive}>
                <SelectTrigger id={motiveId}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MOTIVES.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      <div className="flex flex-col">
                        <span>{m.label}</span>
                        <span className="text-xs text-muted-foreground">{m.desc}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor={reasonId}>Referencia interna *</Label>
              <Input
                id={reasonId}
                value={f.reason}
                onChange={(e) => f.setReason(e.target.value)}
                placeholder="Ej: Devolución equipo X el 15-mar"
              />
            </div>
          </div>

          <CreditNoteLinesTable lines={f.lines} onUpdate={f.updateLine} lineMax={f.lineMax} currency={currency} />

          <div className="flex justify-end">
            <div className="w-64 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal:</span>
                <span className="font-mono">{formatAmount(f.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">IVA ({f.taxRate}%):</span>
                <span className="font-mono">{formatAmount(f.taxAmount)}</span>
              </div>
              <div className="flex justify-between border-t pt-1 font-semibold">
                <span>Total NC:</span>
                <span className={`font-mono ${f.exceedsMax ? "text-destructive" : ""}`}>
                  {formatAmount(f.total)}
                </span>
              </div>
              {f.exceedsMax && (
                <p className="text-xs text-destructive">Excede el saldo acreditable disponible.</p>
              )}
            </div>
          </div>
        </div>

        <FormDialogFooter>
          <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={f.isPending} />
          <Button variant="secondary" onClick={() => f.submit(false)} disabled={!f.canSubmit}>
            Guardar borrador
          </Button>
          <Button onClick={() => f.submit(true)} disabled={!f.canSubmit}>
            {f.isPending ? "Procesando…" : "Guardar y timbrar"}
          </Button>
        </FormDialogFooter>
    </FormDialog>
  );
}
