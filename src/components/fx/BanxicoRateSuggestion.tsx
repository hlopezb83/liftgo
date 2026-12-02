import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function formatBanxicoDofDate(rateDate: string | null | undefined): string | null {
  if (!rateDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rateDate);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : rateDate;
}

interface BanxicoRateSuggestionProps {
  visible: boolean;
  rate: number | null;
  dofDateLabel: string | null;
  watchedRate: unknown;
  onUseSuggested: (rate: number) => void;
}

/** Muestra el tipo de cambio DOF de Banxico y permite aplicarlo cuando difiere. */
export function BanxicoRateSuggestion({
  visible,
  rate,
  dofDateLabel,
  watchedRate,
  onUseSuggested,
}: BanxicoRateSuggestionProps) {
  if (!visible || rate === null || !dofDateLabel) return null;
  const matches = Number(watchedRate) === rate;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <Badge variant="secondary" className="font-normal">
        DOF Banxico · {dofDateLabel}: {rate.toFixed(4)}
      </Badge>
      {!matches && (
        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => onUseSuggested(rate)}>
          Usar sugerido
        </Button>
      )}
    </div>
  );
}
