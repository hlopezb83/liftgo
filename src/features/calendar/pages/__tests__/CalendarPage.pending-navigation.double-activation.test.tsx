import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mountPendingRouter } from "./CalendarPage.pending-navigation.fixture";

describe("N5 repeated activation during a pending booking route", () => {
  it("keeps the November origin if the same outgoing Gantt event is activated twice", async () => {
    const { router, pendingLoader, release } = mountPendingRouter("booking");
    const sourceUrl = "/calendar?date=2026-11-18&view=gantt&range=month";
    const capture = (phase: string) => {
      const snapshot = { phase, url: router.state.location.href, origin: (router.state.location.state as { calendarReturnTo?: string }).calendarReturnTo };
      if (process.env.LIFTGO_AUDIT_SNAPSHOTS === "1") process.stdout.write(`N5_DOUBLE_ACTIVATION_SNAPSHOT ${JSON.stringify(snapshot)}\n`);
      return snapshot;
    };
    await screen.findByRole("heading", { name: "Calendario de Disponibilidad" });
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    await waitFor(() => expect(router.state.location.href).toBe(sourceUrl));
    capture("source");
    try {
      fireEvent.click(screen.getByRole("button", { name: "Abrir reserva Cliente noviembre" }));
      await waitFor(() => expect(pendingLoader).toHaveBeenCalled());
      expect(capture("first-activation-pending")).toMatchObject({ url: "/bookings/bk-november", origin: sourceUrl });
      // The outgoing calendar remains visible and can receive a second click.
      fireEvent.click(screen.getByRole("button", { name: "Abrir reserva Cliente noviembre" }));
      await act(async () => {});
      expect.soft(capture("second-activation-pending")).toMatchObject({ url: "/bookings/bk-november", origin: sourceUrl });
    } finally {
      await act(async () => release());
    }
    await screen.findByRole("heading", { name: "RSV-0014" });
    capture("detail-settled");
    fireEvent.click(screen.getByRole("button", { name: "Volver" }));
    await act(async () => {});
    expect(capture("returned")).toMatchObject({ url: sourceUrl });
  });
});
