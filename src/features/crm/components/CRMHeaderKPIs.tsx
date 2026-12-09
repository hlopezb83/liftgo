import { Link } from "@tanstack/react-router";
import { TrendingUpIcon, TrophyIcon, ArrowRight } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format/formatCurrency";
import type { CRMMetrics } from "../hooks/useCRMMetrics";

interface Props {
  metrics: CRMMetrics;
}

export function CRMHistoryLink({ className }: { className?: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className={className}>
      <Link to="/crm/cerrados">
        Ver historial <ArrowRight className="h-3.5 w-3.5 ml-1" />
      </Link>
    </Button>
  );
}

export function CRMHeaderKPIs({ metrics }: Props) {
  return (
    <div className="flex items-center gap-4 flex-wrap text-xs">
      <div className="flex items-center gap-1.5">
        <span className="text-muted-foreground">Prospectos activos:</span>
        <span className="font-semibold tabular-nums">
          {metrics.activeCount} · {formatCurrency(metrics.activeTotal)}
        </span>
      </div>
      <div className="h-4 w-px bg-border" />
      <div className="flex items-center gap-1.5">
        <TrendingUpIcon className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-muted-foreground">Cierres ganados (30 días):</span>
        <span className="font-semibold tabular-nums">{metrics.winRate30d}%</span>
      </div>
      <div className="h-4 w-px bg-border" />
      <div className="flex items-center gap-1.5">
        <TrophyIcon className="h-3.5 w-3.5 text-success" />
        <span className="text-muted-foreground">Ganados este mes:</span>
        <span className="font-semibold tabular-nums">
          {metrics.wonCountMTD} · {formatCurrency(metrics.wonTotalMTD)}
        </span>
      </div>
      <CRMHistoryLink className="h-7 text-xs ml-auto" />
    </div>
  );
}
