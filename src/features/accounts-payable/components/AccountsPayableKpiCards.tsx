import { KpiTile } from "@/components/domain/KpiTile";
import { ClockIcon, WarnIcon, CalendarClock, SuccessIcon, ShieldAlert, FileWarning } from "@/components/icons";
import { formatCompactCurrency, formatCurrency } from "@/lib/format/formatCurrency";
import type { AccountsPayableKpis } from "../hooks/useAccountsPayableKpis";

interface Props {
  kpis: AccountsPayableKpis | undefined;
}

type Tone = "text-foreground" | "text-destructive" | "text-warning-text" | "text-success";

interface KpiItem {
  key: keyof AccountsPayableKpis;
  label: string;
  icon: typeof ClockIcon;
  tone: Tone;
  asCount?: boolean;
}

const ITEMS: readonly KpiItem[] = [
  { key: "totalPendiente", label: "Pendiente total", icon: ClockIcon, tone: "text-foreground" },
  { key: "totalVencido", label: "Vencido", icon: WarnIcon, tone: "text-destructive" },
  { key: "totalPorVencer", label: "Por vencer 7d", icon: CalendarClock, tone: "text-warning-text" },
  { key: "totalPorAprobar", label: "Por aprobar", icon: ShieldAlert, tone: "text-warning-text" },
  { key: "repPendientes", label: "REP pendientes", icon: FileWarning, tone: "text-warning-text", asCount: true },
  { key: "pagadoMesActual", label: "Pagado este mes", icon: SuccessIcon, tone: "text-success" },
] as const;

function countLabel(key: keyof AccountsPayableKpis, kpis: AccountsPayableKpis | undefined) {
  if (!kpis) return null;
  if (key === "totalPorAprobar" && kpis.countPorAprobar > 0) {
    return `${kpis.countPorAprobar} factura${kpis.countPorAprobar === 1 ? "" : "s"}`;
  }
  if (key === "repPendientes" && kpis.repPendientes > 0) {
    return `pago${kpis.repPendientes === 1 ? "" : "s"} PPD`;
  }
  return null;
}

export function AccountsPayableKpiCards({ kpis }: Props) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      {ITEMS.map(({ key, label, icon, tone, asCount }) => {
        const value = kpis?.[key];
        const display = value === undefined ? "—" : asCount ? String(value) : formatCompactCurrency(value);
        const detail = countLabel(key, kpis);
        return (
          <KpiTile
            key={key}
            label={label}
            icon={icon}
            iconColor={tone}
            className="[&>div]:p-3 sm:[&>div]:p-4"
            value={
              <span
                className={`${tone} whitespace-nowrap text-base sm:text-lg`}
                title={asCount || value === undefined ? undefined : formatCurrency(value)}
              >
                {display}
              </span>
            }
            hint={detail ? <p className="text-3xs text-muted-foreground">{detail}</p> : undefined}
          />
        );
      })}
    </div>
  );
}
