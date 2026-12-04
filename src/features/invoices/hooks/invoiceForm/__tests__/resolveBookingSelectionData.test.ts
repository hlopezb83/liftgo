import { describe, expect, it, vi } from "vitest";
import { loadBookingSelectionBundle, type BookingSelectionLoadArgs } from "../resolveBookingSelectionData";

const PRIMARY_BOOKING = {
  id: "bk-1",
  forklift_id: "fk-1",
  customer_id: "cust-1",
  customer_name: "Cliente 1",
  start_date: "2026-05-01",
  end_date: "2026-05-31",
  quote_id: null,
  daily_rate: 400,
  weekly_rate: 2000,
  monthly_rate: 7000,
};

function makeBaseArgs(overrides: Partial<BookingSelectionLoadArgs> = {}): BookingSelectionLoadArgs {
  return {
    selectedIds: ["bk-1"],
    bookings: [PRIMARY_BOOKING],
    customers: [{ id: "cust-1", name: "Cliente 1" }],
    forklifts: [
      {
        id: "fk-1",
        name: "Montacargas 1",
        model: "FG25",
        manufacturer: null,
        serial_number: null,
        equipment_model_id: null,
        daily_rate: 400,
        weekly_rate: 2000,
        monthly_rate: 7000,
      },
    ],
    quotes: [],
    loadQuoteCharges: vi.fn().mockResolvedValue({ complete: true, quotes: [] }),
    getCurrentLineItems: () => [],
    ...overrides,
  };
}

describe("resolveBookingSelectionData (loadBookingSelectionBundle)", () => {
  it("throws when any selected booking id is missing", async () => {
    await expect(
      loadBookingSelectionBundle(makeBaseArgs({ selectedIds: ["bk-1", "bk-missing"] }), () => true),
    ).rejects.toThrow("No se pudieron cargar todas las reservas seleccionadas.");
  });

  it("returns null if request becomes stale after quote sources, charges, or equipment loads", async () => {
    let check = 0;
    const args1 = makeBaseArgs({
      bookings: [{ ...PRIMARY_BOOKING, quote_id: "q-1" }],
      loadQuoteSources: vi.fn().mockResolvedValue([{ id: "q-1", line_items: [] }]),
      loadQuoteCharges: vi.fn().mockResolvedValue({
        complete: true,
        quotes: [{ quote_id: "q-1", legacy_review_required: false, lines: [] }],
      }),
    });
    expect(await loadBookingSelectionBundle(args1, () => ++check > 1 ? false : true)).toBeNull();

    check = 0;
    expect(await loadBookingSelectionBundle(args1, () => ++check === 2 ? false : true)).toBeNull();

    check = 0;
    expect(await loadBookingSelectionBundle(args1, () => ++check === 3 ? false : true)).toBeNull();
  });

  it("throws when a linked quote has non-array line_items", async () => {
    const args = makeBaseArgs({
      bookings: [{ ...PRIMARY_BOOKING, quote_id: "q-1" }],
      quotes: [{ id: "q-1", line_items: "corrupt" as never }],
    });

    await expect(loadBookingSelectionBundle(args, () => true)).rejects.toThrow(
      "No se pudieron verificar las partidas de la cotización.",
    );
  });

  it("loads equipment/customer/quotes conditionally and builds rental + preserved extra lines", async () => {
    const loadEquipment = vi.fn().mockResolvedValue([
      { id: "fk-1", name: "Montacargas 1", daily_rate: 400, weekly_rate: 2000, monthly_rate: 7000 },
    ]);
    const loadCustomer = vi.fn().mockResolvedValue({ id: "cust-1", name: "Cliente Cargado" });

    const bundle = await loadBookingSelectionBundle(
      makeBaseArgs({
        forklifts: undefined,
        customers: undefined,
        loadEquipment,
        loadCustomer,
        getCurrentLineItems: () => [
          {
            description: "Flete manual",
            quantity: 1,
            unit_price: 500,
            total: 500,
            clave_prod_serv: "78101800",
            clave_unidad: "E48",
            objeto_imp: "02",
            line_kind: "charge",
          },
        ],
      }),
      () => true,
    );

    expect(loadEquipment).toHaveBeenCalledWith(["fk-1"]);
    expect(loadCustomer).toHaveBeenCalledWith("cust-1");
    expect(bundle?.primaryCustomer).toEqual({ id: "cust-1", name: "Cliente Cargado" });
    expect(bundle?.rentalLines).toHaveLength(1);
    expect(bundle?.rentalLines[0].unit_price).toBe(7000);
  });
});
