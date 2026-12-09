import { describe, expect, it } from "vitest";
import {
  computePaymentDerivedState,
  INVALID_PAYMENT_DATE_MESSAGE,
  MAX_PAYMENT_AMOUNT,
  PAYMENT_CURRENCY_CHANGED,
  parseValidatedAmount,
  resolveInitialRate,
  validateAndBuildPaymentPatch,
  validatePaymentExchangeRate,
  validatePaymentSubmit,
  type EditablePaymentLike,
} from "../paymentValidation";

const basePayment: EditablePaymentLike = {
  id: "pay-1",
  invoice_id: "inv-1",
  amount: 100,
  exchange_rate: 1,
  payment_date: "2026-09-01",
  payment_method: "transfer",
  payment_form_sat: "03",
  reference_number: "REF-1",
  notes: "Nota",
};

describe("paymentValidation", () => {
  it("validatePaymentExchangeRate enforces MXN=1 and foreign rate > 0 && !== 1", () => {
    expect(validatePaymentExchangeRate(1, "MXN")).toEqual({ ok: true, rate: 1 });
    expect(validatePaymentExchangeRate(0, "MXN")).toEqual({ ok: true, rate: 1 });
    expect(validatePaymentExchangeRate(0, "USD")).toEqual({ ok: false, message: "Tipo de cambio inválido" });
    expect(validatePaymentExchangeRate("", "USD")).toEqual({ ok: false, message: "Tipo de cambio inválido" });
    expect(validatePaymentExchangeRate(1, "USD")).toEqual({
      ok: false,
      message: "El tipo de cambio no puede ser 1 para moneda extranjera.",
    });
    expect(validatePaymentExchangeRate("18.25", "USD")).toEqual({ ok: true, rate: 18.25 });
  });

  it("parseValidatedAmount enforces precision, max bound, and balance", () => {
    expect(parseValidatedAmount("0", 100)).toEqual({ ok: false, message: "Monto inválido" });
    expect(parseValidatedAmount("10.123", 100)).toEqual({
      ok: false,
      message: "El monto solo puede tener hasta 2 decimales.",
    });
    expect(parseValidatedAmount(String(MAX_PAYMENT_AMOUNT + 1), MAX_PAYMENT_AMOUNT + 100)).toEqual({
      ok: false,
      message: "El monto excede el máximo permitido ($99,999,999.99). Verifica la cantidad.",
    });
    expect(parseValidatedAmount("100.02", 100)).toEqual({
      ok: false,
      message: "El monto excede el saldo pendiente ($100.00). Ajusta la cantidad.",
    });
    expect(parseValidatedAmount("100.00", 100)).toEqual({ ok: true, amount: 100 });
  });

  it("validatePaymentSubmit returns typed errors without side effects", () => {
    expect(
      validatePaymentSubmit({
        currencyChanged: true,
        amount: "100",
        paymentDate: "2026-09-10",
        balanceRounded: 100,
        currency: "MXN",
        exchangeRate: "1",
        todayYmd: "2026-09-10",
      }),
    ).toEqual({ ok: false, message: PAYMENT_CURRENCY_CHANGED });

    expect(
      validatePaymentSubmit({
        currencyChanged: false,
        amount: "100",
        paymentDate: undefined,
        balanceRounded: 100,
        currency: "MXN",
        exchangeRate: "1",
        todayYmd: "2026-09-10",
      }),
    ).toEqual({ ok: false, message: INVALID_PAYMENT_DATE_MESSAGE });

    expect(
      validatePaymentSubmit({
        currencyChanged: false,
        amount: "100",
        paymentDate: "2026-09-11",
        balanceRounded: 100,
        currency: "MXN",
        exchangeRate: "1",
        todayYmd: "2026-09-10",
      }),
    ).toEqual({ ok: false, message: "La fecha del pago no puede ser futura." });

    expect(
      validatePaymentSubmit({
        currencyChanged: false,
        amount: "100",
        paymentDate: "2026-09-10",
        balanceRounded: 100,
        currency: "USD",
        exchangeRate: "19.5",
        todayYmd: "2026-09-10",
      }),
    ).toEqual({ ok: true, amt: 100, paymentDate: "2026-09-10", exch: 19.5 });
  });

  it("resolveInitialRate prefers MXN=1, then Banxico, then valid invoice rate", () => {
    expect(resolveInitialRate("MXN", 18, 19)).toBe("1");
    expect(resolveInitialRate("USD", 18, 19.2)).toBe("19.2");
    expect(resolveInitialRate("USD", 18, null)).toBe("18");
    expect(resolveInitialRate("USD", 1, null)).toBe("");
  });

  it("computePaymentDerivedState computes REP auto-stamp eligibility and balance block", () => {
    const state = computePaymentDerivedState({
      amount: "150",
      balance: 100,
      date: new Date(2026, 8, 1),
      invoiceIssuedAt: "2026-09-05",
      ppdStamped: true,
      serverBlock: null,
    });
    expect(state.exceedsBalance).toBe(true);
    expect(state.amountBlock?.code).toBe("payment_exceeds_balance");
    expect(state.isBeforeIssueDate).toBe(true);
    expect(state.canAutoStampRep).toBe(false);
  });

  it("validateAndBuildPaymentPatch preserves stamped REP fiscal fields and validates editable payments", () => {
    const stampedResult = validateAndBuildPaymentPatch(
      {
        amount: 999,
        date: new Date(2026, 8, 20),
        method: "cash",
        paymentFormSat: "01",
        exchangeRate: 1,
        reference: " NEW ",
        notes: " ",
      },
      basePayment,
      0,
      true,
      "MXN",
    );
    expect(stampedResult).toEqual({
      ok: true,
      patch: {
        id: "pay-1",
        invoice_id: "inv-1",
        amount: 100,
        payment_date: "2026-09-01",
        payment_method: "transfer",
        reference_number: "NEW",
        notes: null,
      },
    });

    const invalidFx = validateAndBuildPaymentPatch(
      {
        amount: 50,
        date: new Date(2026, 8, 2),
        method: "transfer",
        paymentFormSat: "03",
        exchangeRate: 1,
        reference: "",
        notes: "",
      },
      { ...basePayment, exchange_rate: 18 },
      100,
      false,
      "USD",
      "USD",
      18,
    );
    expect(invalidFx).toEqual({
      ok: false,
      message: "El tipo de cambio no puede ser 1 para moneda extranjera.",
    });
  });
});
