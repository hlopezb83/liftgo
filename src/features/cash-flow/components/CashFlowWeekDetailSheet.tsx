import { ArrowDownCircle, ArrowUpCircle } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { formatDateMty } from "@/lib/format/dateFormats";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { sumMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CashFlowBucket, CashFlowItem } from "../lib/cashFlowUtils";
import type { ComponentProps } from "react";

interface Props {
  bucket: CashFlowBucket | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCloseAutoFocus?: ComponentProps<typeof SheetContent>["onCloseAutoFocus"];
}

function Section({ title, items, kind, onClick }: { title: string; items: CashFlowItem[]; kind: "in" | "out"; onClick: (it: CashFlowItem) => void }) {
  const Icon = kind === "in" ? ArrowDownCircle : ArrowUpCircle;
  const total = sumMoney(items.map((i) => i.amountMxn));
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className={cn("text-sm font-semibold flex items-center gap-1", kind === "in" ? "text-success" : "text-destructive")}>
          <Icon className="h-4 w-4" />{title} ({items.length})
        </h3>
        <span className="font-mono text-sm font-bold">{formatCurrency(total)}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground italic">Sin movimientos</p>
      ) : (
        <ul className="space-y-1">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onClick(it)}
                className="w-full h-auto flex items-center justify-between gap-3 text-left rounded-md border p-2 text-xs font-normal"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{it.isProjected ? "Proyectado (renta recurrente)" : it.number}</p>
                  <p className="whitespace-normal text-muted-foreground [overflow-wrap:anywhere]">{it.partyName}</p>
                  <p className="whitespace-normal text-muted-foreground">Vence {formatDateMty(it.dueDate)}</p>
                </div>
                <span className="font-mono font-bold shrink-0">{formatCurrency(it.amountMxn)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CashFlowWeekDetailSheet({ bucket, open, onOpenChange, onCloseAutoFocus }: Props) {
  const navigate = useNavigateTransition();
  const inflows = bucket?.items.filter((i) => i.kind === "in") ?? [];
  const outflows = bucket?.items.filter((i) => i.kind === "out") ?? [];
  const go = (it: CashFlowItem) => {
    onOpenChange(false);
    navigate(it.navigatePath);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg overflow-y-auto" onCloseAutoFocus={onCloseAutoFocus}>
        <SheetHeader>
          <SheetTitle>
            {bucket?.label} <span className="text-muted-foreground font-normal text-sm">— {bucket?.rangeLabel}</span>
          </SheetTitle>
        </SheetHeader>
        {bucket && (
          <div className="mt-4 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
              <div><p className="text-3xs uppercase text-muted-foreground">Neto</p><p className={cn("font-mono font-bold", bucket.net < 0 && "text-destructive")}>{formatCurrency(bucket.net)}</p></div>
              <div><p className="text-3xs uppercase text-muted-foreground">Acumulado</p><p className={cn("font-mono font-bold", bucket.cumulative < 0 && "text-destructive")}>{formatCurrency(bucket.cumulative)}</p></div>
              <div><p className="text-3xs uppercase text-muted-foreground">Movimientos</p><p className="font-mono font-bold">{bucket.items.length}</p></div>
            </div>
            <Separator />
            <Section title="Por cobrar" items={inflows} kind="in" onClick={go} />
            <Separator />
            <Section title="Por pagar" items={outflows} kind="out" onClick={go} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
