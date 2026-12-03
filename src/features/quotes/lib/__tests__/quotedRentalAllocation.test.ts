import { describe, expect, it } from "vitest";
import { generateLineItemsFromModel } from "@/lib/domain/rentalCalculation";
import {
  allocateQuotedRentalLines,
  hasQuotedDiscount,
  type QuotedRentalBooking,
  type QuotedRentalUnit,
  type RentalQuoteSource,
} from "../quotedRentalAllocation";

const REVIEW_MSG =
  "No se puede reconstruir con certeza el descuento pactado. Revisa la cotización y las reservas antes de facturar.";

const ORG_ID = "org-1";
const QUOTE_ID = "quote-1";
const MODEL_A = "model-a";
const START = "2026-03-01";
const END = "2026-03-31";

function makeBooking(
  overrides: Partial<QuotedRentalBooking> & { id: string; forklift_id: string },
): QuotedRentalBooking {
  return {
    quote_id: QUOTE_ID,
    organization_id: ORG_ID,
    currency: "MXN",
    status: "confirmed",
    start_date: START,
    end_date: END,
    daily_rate: 500,
    weekly_rate: 2500,
    monthly_rate: 10000,
    ...overrides,
  };
}

describe("quotedRentalAllocation", () => {
  describe("hasQuotedDiscount", () => {
    it("returns false when only charge lines have a discount", () => {
      const quote: RentalQuoteSource = {
        id: QUOTE_ID,
        line_items: [
          { description: "Equipo — Renta mensual (x1)", discount: 0 },
          { description: "Flete", line_kind: "charge", discount: 15 },
        ],
        rental_meta: [{ modelId: MODEL_A, quantity: 1, discount: 0 }],
      };

      expect(hasQuotedDiscount(quote)).toBe(false);
    });

    it("returns true when a rental line or rental_meta has discount > 0", () => {
      expect(
        hasQuotedDiscount({
          id: QUOTE_ID,
          line_items: [
            { description: "Equipo — Renta mensual (x1)", discount: 10 },
          ],
        }),
      ).toBe(true);

      expect(
        hasQuotedDiscount({
          id: QUOTE_ID,
          line_items: [],
          rental_meta: [{ modelId: MODEL_A, quantity: 1, discount: 5 }],
        }),
      ).toBe(true);
    });
  });

  describe("allocateQuotedRentalLines", () => {
    const units: QuotedRentalUnit[] = [
      { id: "fk-1", equipment_model_id: MODEL_A },
      { id: "fk-2", equipment_model_id: MODEL_A },
      { id: "fk-3", equipment_model_id: MODEL_A },
    ];

    it("allocates single-unit rental lines preserving discount", () => {
      const generated = generateLineItemsFromModel(
        "Montacargas",
        500,
        2500,
        10000,
        START,
        END,
        1,
      );
      const quote: RentalQuoteSource = {
        id: QUOTE_ID,
        organization_id: ORG_ID,
        currency: "MXN",
        start_date: START,
        end_date: END,
        line_items: generated.map((line) => ({
          ...line,
          discount: 10,
          discount_type: "%" as const,
        })),
        rental_meta: [
          {
            modelId: MODEL_A,
            quantity: 1,
            dailyRate: 500,
            weeklyRate: 2500,
            monthlyRate: 10000,
            discount: 10,
          },
        ],
      };
      const booking = makeBooking({ id: "b-1", forklift_id: "fk-1" });

      const result = allocateQuotedRentalLines(
        quote,
        [booking],
        [booking],
        units,
      );

      expect(result).toHaveLength(generated.length);
      expect(result[0]?.unit_price).toBe(generated[0]?.unit_price);
      expect(result[0]?.discount_type).toBe("$");
      expect(result[0]?.discount).toBe(
        Number(((generated[0]?.total ?? 0) * 0.1).toFixed(2)),
      );
    });

    it("splits multi-unit rental and distributes odd-cent discount deterministically by booking ID", () => {
      const generated = generateLineItemsFromModel(
        "Montacargas",
        500,
        2500,
        10000,
        START,
        END,
        3,
      );
      // $10.00 discount across 3 units -> 333 cents base + 1 remainder cent to first 2? No: 1000 / 3 = 333 remainder 1.
      const quote: RentalQuoteSource = {
        id: QUOTE_ID,
        organization_id: ORG_ID,
        currency: "MXN",
        start_date: START,
        end_date: END,
        line_items: generated.map((line) => ({
          ...line,
          discount: 10,
          discount_type: "$" as const,
        })),
        rental_meta: [
          {
            modelId: MODEL_A,
            quantity: 3,
            dailyRate: 500,
            weeklyRate: 2500,
            monthlyRate: 10000,
            discount: 10,
          },
        ],
      };
      const b1 = makeBooking({ id: "b-1", forklift_id: "fk-1", quote_rental_line_index: 0 });
      const b2 = makeBooking({ id: "b-2", forklift_id: "fk-2", quote_rental_line_index: 0 });
      const b3 = makeBooking({ id: "b-3", forklift_id: "fk-3", quote_rental_line_index: 0 });
      const all = [b3, b1, b2];

      const firstOnly = allocateQuotedRentalLines(quote, [b1], all, units);
      const thirdOnly = allocateQuotedRentalLines(quote, [b3], all, units);

      expect(firstOnly[0]?.description).toContain("(x1)");
      expect(firstOnly[0]?.discount).toBe(3.34);
      expect(thirdOnly[0]?.discount).toBe(3.33);
    });

    it("fails closed with REVIEW error on mixed mapped/unmapped siblings or mismatched org/dates", () => {
      const generated = generateLineItemsFromModel(
        "Montacargas",
        500,
        2500,
        10000,
        START,
        END,
        2,
      );
      const quote: RentalQuoteSource = {
        id: QUOTE_ID,
        organization_id: ORG_ID,
        currency: "MXN",
        start_date: START,
        end_date: END,
        line_items: generated,
        rental_meta: [
          {
            modelId: MODEL_A,
            quantity: 2,
            dailyRate: 500,
            weeklyRate: 2500,
            monthlyRate: 10000,
          },
        ],
      };
      const mapped = makeBooking({
        id: "b-1",
        forklift_id: "fk-1",
        quote_rental_line_index: 0,
      });
      const unmapped = makeBooking({ id: "b-2", forklift_id: "fk-2" });

      expect(() =>
        allocateQuotedRentalLines(quote, [mapped], [mapped, unmapped], units),
      ).toThrow(REVIEW_MSG);

      expect(() =>
        allocateQuotedRentalLines(
          quote,
          [{ ...mapped, organization_id: "other-org" }],
          [{ ...mapped, organization_id: "other-org" }, unmapped],
          units,
        ),
      ).toThrow(REVIEW_MSG);

      expect(() =>
        allocateQuotedRentalLines(quote, [], [mapped], units),
      ).toThrow(REVIEW_MSG);
    });
  });
});
