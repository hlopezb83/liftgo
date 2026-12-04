import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UseFormReturn } from "react-hook-form";
import type { InvoiceFormValues } from "../../../lib/invoiceFormSchema";
import type { Customer } from "../invoiceFormBuilders";
import type { InvoiceRentalEquipment } from "../useInvoiceRentalEquipment";
import {
  applyInitialBillingPeriod,
  applyPrimaryCustomer,
  applySelectedCustomer,
  buildLinesForBooking,
  type InvoiceHandlerBooking,
} from "../bookingRentalLines";

function makeFormStub(values: Partial<Record<string, unknown>> = {}) {
  const setValue = vi.fn();
  const getValues = vi.fn((key?: string) => (key ? values[key] : values));
  return {
    form: { setValue, getValues } as unknown as UseFormReturn<InvoiceFormValues>,
    setValue,
    getValues,
  };
}

const FORKLIFT: InvoiceRentalEquipment = {
  id: "fk-1",
  name: "Montacargas A",
  model: "FG25",
  manufacturer: null,
  serial_number: null,
  equipment_model_id: null,
  daily_rate: 500,
  weekly_rate: 2500,
  monthly_rate: 8000,
};

const BASE_BOOKING: InvoiceHandlerBooking = {
  id: "bk-1",
  forklift_id: "fk-1",
  start_date: "2026-01-01",
  end_date: "2026-01-31",
  customer_id: "cust-1",
  customer_name: "Empresa Uno",
};

describe("bookingRentalLines", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("buildLinesForBooking", () => {
    it("returns empty array when forklift is not found", () => {
      expect(buildLinesForBooking(BASE_BOOKING, [])).toEqual([]);
      expect(buildLinesForBooking(BASE_BOOKING, undefined)).toEqual([]);
    });

    it("builds calendar and anniversary pending_billing_period lines with E48 unit", () => {
      const calendarLines = buildLinesForBooking(
        {
          ...BASE_BOOKING,
          monthly_rate: 9000,
          pending_billing_period: { start: "2026-02-01", end: "2026-02-14" },
        },
        [FORKLIFT],
      );
      expect(calendarLines).toHaveLength(1);
      expect(calendarLines[0].clave_unidad).toBe("E48");
      expect(calendarLines[0].description).toContain("febrero 2026 (14 días)");
      expect(calendarLines[0].unit_price).toBe(4500);

      const anniversaryLines = buildLinesForBooking(
        {
          ...BASE_BOOKING,
          monthly_rate: 9000,
          pending_billing_period: { start: "2026-02-10", end: "2026-03-09" },
          pending_billing_cycle: "anniversary",
        },
        [FORKLIFT],
      );
      expect(anniversaryLines).toHaveLength(1);
      expect(anniversaryLines[0].clave_unidad).toBe("E48");
      expect(anniversaryLines[0].description).toContain("10/02/2026 al 09/03/2026");
    });

    it("throws when pending_billing_period has invalid monthly rate", () => {
      expect(() =>
        buildLinesForBooking(
          {
            ...BASE_BOOKING,
            monthly_rate: null,
            pending_billing_period: { start: "2026-02-01", end: "2026-02-10" },
          },
          [{ ...FORKLIFT, monthly_rate: null as unknown as number }],
        ),
      ).toThrow("La reserva recurrente no tiene una tarifa mensual válida.");
    });

    it("truncates multi-month recurring_billing to first prorated calendar month", () => {
      const lines = buildLinesForBooking(
        {
          ...BASE_BOOKING,
          start_date: "2026-01-16",
          end_date: "2026-03-31",
          recurring_billing: true,
        },
        [FORKLIFT],
      );
      expect(lines).toHaveLength(1);
      expect(lines[0].clave_unidad).toBe("DAY");
      expect(lines[0].description).toContain("días al precio diario");
    });

    it("uses full rental line items with SAT unit for non-recurring bookings", () => {
      const lines = buildLinesForBooking(
        {
          ...BASE_BOOKING,
          start_date: "2026-01-01",
          end_date: "2026-01-31",
          recurring_billing: false,
        },
        [FORKLIFT],
      );
      expect(lines).toHaveLength(1);
      expect(lines[0].clave_unidad).toBe("MON");
      expect(lines[0].unit_price).toBe(8000);
    });
  });

  describe("applyPrimaryCustomer & applySelectedCustomer", () => {
    it("sets primary customer fields and applies CFDI patch only when customer id matches", () => {
      const { form, setValue } = makeFormStub();
      const customer: Customer = {
        id: "cust-1",
        name: "Empresa Uno",
        rfc: "EUN010101AAA",
        uso_cfdi: "G01",
        tax_rate: 8,
      };
      applyPrimaryCustomer(form, BASE_BOOKING, customer);
      expect(setValue).toHaveBeenCalledWith("customerName", "Empresa Uno", { shouldDirty: true });
      expect(setValue).toHaveBeenCalledWith("customerId", "cust-1", { shouldDirty: true });
      expect(setValue).toHaveBeenCalledWith("cfdi.usoCfdi", "G01", { shouldDirty: true });
      expect(setValue).toHaveBeenCalledWith("taxRate", 8, { shouldDirty: true });

      setValue.mockClear();
      applyPrimaryCustomer(form, BASE_BOOKING, { ...customer, id: "other" });
      expect(setValue).not.toHaveBeenCalledWith("taxRate", 8, { shouldDirty: true });
    });

    it("resets receiver defaults when selecting a customer with missing fiscal fields", () => {
      const { form, setValue } = makeFormStub();
      applySelectedCustomer(form, [{ id: "cust-2", name: "Cliente Dos" }], "cust-2");
      expect(setValue).toHaveBeenCalledWith("customerId", "cust-2", { shouldDirty: true });
      expect(setValue).toHaveBeenCalledWith("customerName", "Cliente Dos", { shouldDirty: true });
      expect(setValue).toHaveBeenCalledWith("cfdi.usoCfdi", "G03", { shouldDirty: true });
      expect(setValue).toHaveBeenCalledWith("taxRate", 16, { shouldDirty: true });
    });
  });

  describe("applyInitialBillingPeriod", () => {
    it("does nothing when billingPeriodStart is already set or first booking is missing", () => {
      const existing = makeFormStub({ billingPeriodStart: "2026-01-01" });
      applyInitialBillingPeriod(existing.form, BASE_BOOKING);
      expect(existing.setValue).not.toHaveBeenCalled();

      const empty = makeFormStub();
      applyInitialBillingPeriod(empty.form, undefined);
      expect(empty.setValue).not.toHaveBeenCalled();
    });

    it("prefills billingPeriodStart and billingPeriodEnd when unset", () => {
      const { form, setValue } = makeFormStub({ issueDate: "2026-01-05" });
      applyInitialBillingPeriod(form, BASE_BOOKING);
      expect(setValue).toHaveBeenCalledWith("billingPeriodStart", "2026-01-01", { shouldDirty: true });
      expect(setValue).toHaveBeenCalledWith("billingPeriodEnd", "2026-01-31", { shouldDirty: true });
    });
  });
});
