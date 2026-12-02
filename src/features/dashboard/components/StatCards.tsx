import { KpiTile } from "@/components/domain/KpiTile";
import { type LucideIcon } from "@/components/icons";

interface StatCard {
  label: string;
  value: string | number;
  icon: LucideIcon;
  /** Text color token, e.g. "text-primary" | "text-status-available" */
  color: string;
  /** Optional tinted background token. Defaults to bg derived from color. */
  bgColor?: string;
}

interface StatCardsProps {
  cards: StatCard[];
  columns?: 4 | 5;
}

export function StatCards({ cards, columns = 5 }: StatCardsProps) {
  return (
    <div className="@container">
      <div className={`grid grid-cols-1 gap-4 @min-[20rem]:grid-cols-2 @min-[20rem]:[&>*:last-child:nth-child(odd)]:col-span-2 @min-[48rem]:[&>*:last-child:nth-child(odd)]:col-span-1 ${columns === 4 ? "@min-[60rem]:grid-cols-4" : "@min-[48rem]:grid-cols-3 @min-[64rem]:grid-cols-5"}`}>
        {cards.map((card) => (
          <KpiTile
            key={card.label}
            label={card.label}
            value={card.value}
            icon={card.icon}
            iconColor={card.color}
            iconBg={card.bgColor}
          />
        ))}
      </div>
    </div>
  );
}

