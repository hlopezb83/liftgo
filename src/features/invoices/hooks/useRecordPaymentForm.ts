import { useState } from "react";
import { useEffectiveExchangeRate } from "@/hooks/useEffectiveExchangeRate";
import { toYMD } from "@/lib/format/dateFormats";
import { BANXICO_DOF_SERIES_ID } from "@/lib/fx/exchangeRateRpc";
import { roundMoney } from "@/lib/money";
import {
  describeBusinessBlock,
  resolveBusinessBlock,
  type BusinessBlock,
} from "@/lib/rules/businessBlocks";
import { notifyError, notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { nowMty } from "@/lib/utils";
import { satCodeForMethod } from "../lib/paymentMethods";
import { useStampPaymentComplement } from "./cfdi/usePaymentComplement";
import { isPaymentFormDirty, type PaymentFormSnapshot } from "./paymentFormDirty";
import { useCreatePayment } from "./usePayments";

/** L-7: monto máximo de un pago individual (anti-capturas erróneas). */
const MAX_PAYMENT_AMOUNT = 99_999_999.99;
const INVALID_PAYMENT_DATE_MESSAGE = "Captura una fecha válida para el pago.";

function validPaymentDateKey(date: Date | undefined): string | undefined {
  return date && Number.isFinite(date.getTime()) ? toYMD(date) : undefined;
}

interface Args {
  open: boolean;
  balance: number;
  ppdStamped: boolean;
  invoiceId: string;
  /** C-1: divisa de la factura. El pago se fuerza a coincidir. Default "MXN". */
  invoiceCurrency?: string | null;
  /** R7 Bloque 14: tipo de cambio de la factura para prellenar el TC del pago. */
  invoiceExchangeRate?: number | null;
  /** N-34: Fecha de emisión de la factura (YYYY-MM-DD) para distinguir cobros previos. */
  invoiceIssuedAt?: string | null;
  onOpenChange: (open: boolean) => void;
}

function initialPaymentDraft(balance: number, exchangeRate: string, ppdStamped: boolean): PaymentFormSnapshot {
  return {
    amount: balance.toFixed(2),
    date: nowMty(),
    method: "transfer",
    paymentFormSat: satCodeForMethod("transfer"),
    exchangeRate,
    reference: "",
    notes: "",
    stampRep: ppdStamped,
  };
}

const PAYMENT_CURRENCY_CHANGED = "Cambió la moneda de la factura. Vuelve a abrir el registro de pago para capturar en la moneda actual.";

function validInvoiceExchangeRate(currency: string, rate: number | null | undefined): rate is number {
  return currency !== "MXN" && typeof rate === "number" && Number.isFinite(rate) && rate > 0 && rate !== 1;
}

function resolveInitialRate(currency: string, invoiceExchangeRate: number | null | undefined, banxicoRate: number | null): string {
  if (currency === "MXN") return "1";
  if (banxicoRate !== null) return String(banxicoRate);
  if (validInvoiceExchangeRate(currency, invoiceExchangeRate)) return String(invoiceExchangeRate);
  return "";
}

function parseValidatedAmount(rawAmount: string, balanceRounded: number): number | null {
  const trimmedAmount = rawAmount.trim();
  const rawAmt = Number(trimmedAmount);
  if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
    notifyValidation({ message: "Monto inválido" });
    return null;
  }
  if (/\.\d{3,}$/.test(trimmedAmount)) {
    notifyValidation({ message: "El monto solo puede tener hasta 2 decimales." });
    return null;
  }
  const amt = roundMoney(rawAmt);
  if (!amt || amt <= 0) {
    notifyValidation({ message: "Monto inválido" });
    return null;
  }
  if (amt > MAX_PAYMENT_AMOUNT) {
    notifyValidation({ message: "El monto excede el máximo permitido ($99,999,999.99). Verifica la cantidad." });
    return null;
  }
  if (amt - balanceRounded > 0.01) {
    notifyValidation({ message: `El monto excede el saldo pendiente ($${balanceRounded.toFixed(2)}). Ajusta la cantidad.` });
    return null;
  }
  return amt;
}

function validatePaymentSubmit(params: {
  currencyChanged: boolean;
  amount: string;
  paymentDate: string | undefined;
  balanceRounded: number;
  currency: string;
  exchangeRate: string;
}): { amt: number; paymentDate: string; exch: number } | null {
  if (params.currencyChanged) {
    notifyValidation({ message: PAYMENT_CURRENCY_CHANGED });
    return null;
  }
  const amt = parseValidatedAmount(params.amount, params.balanceRounded);
  if (amt === null) return null;
  if (!params.paymentDate) {
    notifyValidation({ message: INVALID_PAYMENT_DATE_MESSAGE });
    return null;
  }
  if (params.paymentDate > toYMD(nowMty())) {
    notifyValidation({ message: "La fecha del pago no puede ser futura." });
    return null;
  }
  if (params.currency === "MXN") return { amt, paymentDate: params.paymentDate, exch: 1 };
  const parsed = Number(params.exchangeRate);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed === 1) {
    notifyValidation({ message: parsed === 1 ? "El tipo de cambio no puede ser 1 para moneda extranjera." : "Tipo de cambio inválido" });
    return null;
  }
  return { amt, paymentDate: params.paymentDate, exch: parsed };
}

function computePaymentDerivedState(params: {
  amount: string;
  balance: number;
  date: Date | undefined;
  invoiceIssuedAt?: string | null;
  ppdStamped: boolean;
  serverBlock: BusinessBlock | null;
}) {
  const balanceRounded = roundMoney(params.balance);
  const parsedAmount = roundMoney(Number(params.amount));
  const exceedsBalance = Number.isFinite(parsedAmount) && parsedAmount - balanceRounded > 0.01;
  const amountBlock: BusinessBlock | null = exceedsBalance
    ? describeBusinessBlock("payment_exceeds_balance", {
        reason: `El monto es mayor que el saldo pendiente ($${balanceRounded.toFixed(2)}).`,
      })
    : params.serverBlock;
  const paymentDate = validPaymentDateKey(params.date);
  const isBeforeIssueDate = Boolean(paymentDate && params.invoiceIssuedAt && paymentDate < params.invoiceIssuedAt.slice(0, 10));
  return {
    balanceRounded,
    exceedsBalance,
    amountBlock,
    paymentDate,
    isBeforeIssueDate,
    canAutoStampRep: params.ppdStamped && !isBeforeIssueDate,
    dateError: paymentDate ? undefined : INVALID_PAYMENT_DATE_MESSAGE,
  };
}

export function useRecordPaymentForm({ open, balance, ppdStamped, invoiceId, invoiceCurrency, invoiceExchangeRate, invoiceIssuedAt, onOpenChange }: Args) {
  const lockedCurrency = (invoiceCurrency ?? "MXN").toUpperCase();
  const initialRateBase = resolveInitialRate(lockedCurrency, invoiceExchangeRate, null);
  const [session, setSession] = useState(() => {
    const initial = initialPaymentDraft(balance, initialRateBase, ppdStamped);
    return { open, invoiceId, currency: lockedCurrency, initial, draft: initial, exchangeRateEdited: false };
  });
  const [serverBlock, setServerBlock] = useState<BusinessBlock | null>(null);
  const createPayment = useCreatePayment();
  const stampComplement = useStampPaymentComplement();
  const banxicoFx = useEffectiveExchangeRate({
    currency: lockedCurrency,
    date: session.draft.date,
    seriesId: BANXICO_DOF_SERIES_ID,
    enabled: open && lockedCurrency !== "MXN",
  });

  const resolvedInitialRate = resolveInitialRate(lockedCurrency, invoiceExchangeRate, banxicoFx.rate);

  if (open !== session.open || invoiceId !== session.invoiceId) {
    if (open) {
      const initial = initialPaymentDraft(balance, resolvedInitialRate, ppdStamped);
      setSession({ open, invoiceId, currency: lockedCurrency, initial, draft: initial, exchangeRateEdited: false });
      setServerBlock(null);
    } else {
      setSession({ ...session, open, invoiceId });
    }
  } else if (
    open
    && lockedCurrency !== "MXN"
    && !session.exchangeRateEdited
    && banxicoFx.rate !== null
    && session.draft.exchangeRate !== String(banxicoFx.rate)
  ) {
    const nextRate = String(banxicoFx.rate);
    setSession((current) => ({
      ...current,
      initial: { ...current.initial, exchangeRate: nextRate },
      draft: { ...current.draft, exchangeRate: nextRate },
    }));
  }

  const { amount, date, method, paymentFormSat, exchangeRate, reference, notes, stampRep } = session.draft;
  const currency = session.currency;
  const currencyChanged = currency !== lockedCurrency;
  const patchDraft = (patch: Partial<PaymentFormSnapshot>) =>
    setSession((current) => ({ ...current, draft: { ...current.draft, ...patch } }));
  const { balanceRounded, exceedsBalance, amountBlock, paymentDate, isBeforeIssueDate, canAutoStampRep, dateError } =
    computePaymentDerivedState({ amount, balance, date, invoiceIssuedAt, ppdStamped, serverBlock });

  const handleSubmit = async () => {
    setServerBlock(null);
    const validated = validatePaymentSubmit({
      currencyChanged,
      amount,
      paymentDate,
      balanceRounded,
      currency,
      exchangeRate,
    });
    if (!validated) return;
    const { amt, paymentDate: validDate, exch } = validated;

    createPayment.mutate(
      {
        invoice_id: invoiceId,
        amount: amt,
        payment_date: validDate,
        payment_method: method,
        payment_form_sat: paymentFormSat,
        currency,
        exchange_rate: exch,
        reference_number: reference || null,
        notes: notes || null,
      },
      {
        onSuccess: async (created) => {
          notifySuccess("Pago registrado");
          if (canAutoStampRep && stampRep && created?.id) {
            stampComplement.mutate(created.id);
          }
          onOpenChange(false);
        },
        onError: (err) => {
          // Carrera: otro pago consumió el saldo. Se muestra el mismo bloque
          // explicable en vez de un toast técnico.
          const block = resolveBusinessBlock(err);
          if (block) {
            setServerBlock(block);
            return;
          }
          notifyError({ error: err });
        },
      },
    );
  };

  return {
    amount, setAmount: (value: string) => patchDraft({ amount: value }),
    date, setDate: (value?: Date) => patchDraft({ date: value }),
    method, setMethod: (value: string) => patchDraft({ method: value, paymentFormSat: satCodeForMethod(value) }),
    paymentFormSat, setPaymentFormSat: (value: string) => patchDraft({ paymentFormSat: value }),
    currency, lockedCurrency, setCurrency: (_value: string) => {},
    exchangeRate,
    setExchangeRate: (value: string) =>
      setSession((current) => ({
        ...current,
        exchangeRateEdited: true,
        draft: { ...current.draft, exchangeRate: value },
      })),
    banxicoRate: banxicoFx.rate,
    banxicoRateDate: banxicoFx.rateDate,
    applySuggestedRate: () =>
      setSession((current) =>
        banxicoFx.rate !== null
          ? {
            ...current,
            exchangeRateEdited: false,
            draft: { ...current.draft, exchangeRate: String(banxicoFx.rate) },
          }
          : current,
      ),
    reference, setReference: (value: string) => patchDraft({ reference: value }),
    notes, setNotes: (value: string) => patchDraft({ notes: value }),
    stampRep, setStampRep: (value: boolean) => patchDraft({ stampRep: value }),
    createPayment, stampComplement, handleSubmit,
    isDirty: isPaymentFormDirty(session.draft, session.initial),
    amountBlock, exceedsBalance, dateError, isBeforeIssueDate, canAutoStampRep,
    currencyError: currencyChanged ? PAYMENT_CURRENCY_CHANGED : null,
  };
}
