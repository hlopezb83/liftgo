import { formatCompactMxnAxis } from "@/lib/format/formatCurrency";

/**
 * Oleada 3 (C-7): tema de gráficas unificado.
 * - Paleta desde tokens (`hsl(var(--chart-*))`, `--destructive`, `--muted-foreground`).
 * - `tickFormatter` compacto para ejes Y de dinero.
 * - Props canónicas para <CartesianGrid> y ticks pequeños.
 */
export function formatCompactMxn(n: number | string): string {
  return formatCompactMxnAxis(n);
}

export const chartTick = { fontSize: 11 } as const;

export const chartGridProps = {
  strokeDasharray: "3 3",
  className: "stroke-border",
  vertical: false,
} as const;
