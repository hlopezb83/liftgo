import { assertEquals } from "@std/assert";
import {
  currentMonthMonterrey,
  formatMonterreyYmd,
  nowInMonterrey,
} from "./dateMty.ts";

Deno.test("dateMty: formatMonterreyYmd respeta desfase UTC-6 sin off-by-one", () => {
  // 2026-12-02T03:30:00Z corresponde a 2026-12-01 21:30 en America/Monterrey.
  const instant = new Date("2026-12-02T03:30:00.000Z");
  assertEquals(formatMonterreyYmd(instant), "2026-12-01");
  assertEquals(currentMonthMonterrey(instant), "2026-12");
});

Deno.test("dateMty: currentMonthMonterrey evita salto anticipado en cambio de mes UTC", () => {
  // 2026-07-01T02:00:00Z aún es 2026-06-30 20:00 en Monterrey.
  const instant = new Date("2026-07-01T02:00:00.000Z");
  assertEquals(formatMonterreyYmd(instant), "2026-06-30");
  assertEquals(currentMonthMonterrey(instant), "2026-06");
});

Deno.test("dateMty: nowInMonterrey proyecta hora local en campos UTC", () => {
  const instant = new Date("2026-12-02T06:15:30.000Z");
  const mty = nowInMonterrey(instant);
  assertEquals(mty.toISOString(), "2026-12-02T00:15:30.000Z");
});
