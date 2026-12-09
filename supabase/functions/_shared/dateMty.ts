const MONTERREY_TZ = "America/Monterrey";

function monterreyParts(
  date: Date,
  withTime: boolean,
): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MONTERREY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime
      ? {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }
      : {}),
  }).formatToParts(date);

  const out: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  return out;
}

/** Calendario YYYY-MM-DD en zona America/Monterrey. */
export function formatMonterreyYmd(date: Date = new Date()): string {
  const parts = monterreyParts(date, false);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Mes YYYY-MM en zona America/Monterrey. */
export function currentMonthMonterrey(date: Date = new Date()): string {
  return formatMonterreyYmd(date).slice(0, 7);
}

/** Date UTC cuyos componentes calendario/hora reflejan America/Monterrey. */
export function nowInMonterrey(date: Date = new Date()): Date {
  const parts = monterreyParts(date, true);
  return new Date(
    Date.UTC(
      Number(parts.year ?? "0"),
      Number(parts.month ?? "1") - 1,
      Number(parts.day ?? "1"),
      Number(parts.hour ?? "0"),
      Number(parts.minute ?? "0"),
      Number(parts.second ?? "0"),
    ),
  );
}
