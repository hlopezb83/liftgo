import { MoneyIcon } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Tables } from "@/integrations/supabase/types";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { useCanSeeFinancialCosts } from "../../hooks/useCanSeeFinancialCosts";

interface ForkliftRatesCardProps {
  forklift: Tables<"forklifts">;
}

export function ForkliftRatesCard({ forklift }: ForkliftRatesCardProps) {
  // H-9: tarifas y costo de adquisición sólo para roles con acceso financiero.
  const canSeeCosts = useCanSeeFinancialCosts();
  if (!canSeeCosts) return null;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2"><MoneyIcon className="h-4 w-4" /> Tarifas de Renta</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex justify-between"><span className="text-sm text-muted-foreground">Diaria</span><span className="font-semibold tabular-nums">{formatCurrency(forklift.daily_rate || 0)}</span></div>
        <div className="flex justify-between"><span className="text-sm text-muted-foreground">Semanal</span><span className="font-semibold tabular-nums">{formatCurrency(forklift.weekly_rate || 0)}</span></div>
        <div className="flex justify-between"><span className="text-sm text-muted-foreground">Mensual</span><span className="font-semibold tabular-nums">{formatCurrency(forklift.monthly_rate || 0)}</span></div>
        <div className="border-t pt-3 flex justify-between"><span className="text-sm text-muted-foreground">Costo de Adquisición</span><span className="font-semibold tabular-nums">{forklift.acquisition_cost == null ? "—" : formatCurrency(Number(forklift.acquisition_cost))}</span></div>
      </CardContent>
    </Card>
  );
}
