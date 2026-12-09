
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { EmptyState } from "@/components/feedback/EmptyState";
import { TrendingUpIcon, TrendingDownIcon, RemoveIcon, ChartIcon } from "@/components/icons";
// Oleada 3 (C-7): grid y ticks unificados.
import { chartGridProps, chartTick } from "@/lib/charts/chartTheme";
import {
  computeUtilizationTrend,
  type MonthlyUtilizationItem,
  type UtilizationTrendDirection,
} from "../lib/utilizationTrend";
import { ReportChartCard } from "./ReportChartCard";

interface RevenueItem {
  name: string;
  revenue: number;
}

interface UtilizationChartsProps {
  monthlyUtilization: MonthlyUtilizationItem[];
  revenuePerUnit?: RevenueItem[];
}

const TREND_STYLE: Record<UtilizationTrendDirection, { icon: typeof TrendingUpIcon; cls: string }> = {
  up: { icon: TrendingUpIcon, cls: "text-success" },
  down: { icon: TrendingDownIcon, cls: "text-destructive" },
  flat: { icon: RemoveIcon, cls: "text-muted-foreground" },
};

export function UtilizationCharts({ monthlyUtilization }: UtilizationChartsProps) {
  const { points, direction, labelText } = computeUtilizationTrend(monthlyUtilization);
  const trendStyle = TREND_STYLE[direction];
  const TrendIcon = trendStyle.icon;

  return (
    <ReportChartCard
      title="Ocupación operativa — últimos 6 meses (%)"
      icon={TrendingUpIcon}
      iconColor="text-primary"
      iconBg="bg-primary/10"
      footer={<p className="text-xs text-muted-foreground">Incluye reservas confirmadas. Si aún no hay entrega cerrada, cuenta desde la fecha prevista; por ello puede diferir del uso físico en la ficha del equipo. La variación de la tendencia se expresa en puntos porcentuales (p.p.).</p>}
      action={
        monthlyUtilization.length >= 2 ? (
          <div className={`flex items-center gap-1.5 text-xs font-medium ${trendStyle.cls}`}>
            <TrendIcon className="h-3.5 w-3.5" />
            <span>Tendencia: {labelText}</span>
          </div>
        ) : null
      }
    >
      {points.length > 0 ? (
        <ResponsiveContainer width="100%" height={220}>
          <ComposedChart data={points} barSize={24}>
            <CartesianGrid {...chartGridProps} />
            <XAxis dataKey="month_label" tick={chartTick} />
            <YAxis domain={[0, 100]} tick={chartTick} tickFormatter={(v) => `${v}%`} />
            <Tooltip formatter={(v) => `${Number(v)}%`} />
            <Bar dataKey="utilization" name="Utilización" fill="hsl(var(--status-rented))" radius={[4, 4, 0, 0]} />
            <Line type="monotone" dataKey="trend" name="Tendencia" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <EmptyState
          icon={ChartIcon}
          title="Sin datos de utilización"
          subtitle="Este gráfico usa las reservas confirmadas del periodo mostrado."
        />
      )}
    </ReportChartCard>
  );
}
