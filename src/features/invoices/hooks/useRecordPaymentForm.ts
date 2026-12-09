import { useEffect, useEffectEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useEffectiveExchangeRate } from "@/hooks/useEffectiveExchangeRate";
import { BANXICO_DOF_SERIES_ID } from "@/lib/fx/exchangeRateRpc";
import { resolveBusinessBlock, type BusinessBlock } from "@/lib/rules/businessBlocks";
import { notifyError, notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { nowMty } from "@/lib/utils";
import { satCodeForMethod } from "../lib/paymentMethods";
import {
  computePaymentDerivedState,
  PAYMENT_CURRENCY_CHANGED,
  resolveInitialRate,
  validatePaymentSubmit,
} from "../lib/paymentValidation";
import { useStampPaymentComplement } from "./cfdi/usePaymentComplement";
import { isPaymentFormDirty, type PaymentFormSnapshot } from "./paymentFormDirty";
import { useCreatePayment } from "./usePayments";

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

interface PaymentFormState extends PaymentFormSnapshot {
  sessionCurrency: string;
  exchangeRateEdited: boolean;
  serverBlock: BusinessBlock | null;
  baselineExchangeRate: string;
  baselineAmount: string;
  baselineDate?: Date;
  baselineMethod: string;
  baselinePaymentFormSat: string;
  baselineReference: string;
  baselineNotes: string;
  baselineStampRep: boolean;
}

function initialPaymentFormState(
  balance: number,
  exchangeRate: string,
  ppdStamped: boolean,
  currency: string,
): PaymentFormState {
  const date = nowMty();
  const method = "transfer";
  const paymentFormSat = satCodeForMethod(method);
  const amount = balance.toFixed(2);
  return {
    amount,
    date,
    method,
    paymentFormSat,
    exchangeRate,
    reference: "",
    notes: "",
    stampRep: ppdStamped,
    sessionCurrency: currency,
    exchangeRateEdited: false,
    serverBlock: null,
    baselineAmount: amount,
    baselineDate: date,
    baselineMethod: method,
    baselinePaymentFormSat: paymentFormSat,
    baselineExchangeRate: exchangeRate,
    baselineReference: "",
    baselineNotes: "",
    baselineStampRep: ppdStamped,
  };
}

function pickDraftSnapshot(
  watched: Partial<PaymentFormState>,
  defaults: { balance: number; initialRateBase: string; ppdStamped: boolean },
  banxicoStr: string | null,
): PaymentFormSnapshot {
  return {
    amount: watched.amount ?? defaults.balance.toFixed(2),
    date: watched.date,
    method: watched.method ?? "transfer",
    paymentFormSat: watched.paymentFormSat ?? satCodeForMethod("transfer"),
    exchangeRate: banxicoStr ?? watched.exchangeRate ?? defaults.initialRateBase,
    reference: watched.reference ?? "",
    notes: watched.notes ?? "",
    stampRep: watched.stampRep ?? defaults.ppdStamped,
  };
}

function pickBaselineSnapshot(
  watched: Partial<PaymentFormState>,
  defaults: { balance: number; initialRateBase: string; ppdStamped: boolean },
  banxicoStr: string | null,
): PaymentFormSnapshot {
  return {
    amount: watched.baselineAmount ?? defaults.balance.toFixed(2),
    date: watched.baselineDate,
    method: watched.baselineMethod ?? "transfer",
    paymentFormSat: watched.baselinePaymentFormSat ?? satCodeForMethod("transfer"),
    exchangeRate: banxicoStr ?? watched.baselineExchangeRate ?? defaults.initialRateBase,
    reference: watched.baselineReference ?? "",
    notes: watched.baselineNotes ?? "",
    stampRep: watched.baselineStampRep ?? defaults.ppdStamped,
  };
}

function buildSnapshots(
  watched: Partial<PaymentFormState>,
  defaults: { balance: number; initialRateBase: string; ppdStamped: boolean },
  banxicoFx: { enabled: boolean; rate: number | null },
) {
  const useBanxicoRate = banxicoFx.enabled && !watched.exchangeRateEdited && banxicoFx.rate !== null;
  const banxicoStr = useBanxicoRate ? String(banxicoFx.rate) : null;
  return {
    draft: pickDraftSnapshot(watched, defaults, banxicoStr),
    baseline: pickBaselineSnapshot(watched, defaults, banxicoStr),
  };
}

function submitPaymentVariables(
  invoiceId: string,
  currency: string,
  amt: number,
  paymentDate: string,
  exch: number,
  current: PaymentFormState,
) {
  return {
    invoice_id: invoiceId,
    amount: amt,
    payment_date: paymentDate,
    payment_method: current.method,
    payment_form_sat: current.paymentFormSat,
    currency,
    exchange_rate: exch,
    reference_number: current.reference || null,
    notes: current.notes || null,
  };
}

export function useRecordPaymentForm({ open, balance, ppdStamped, invoiceId, invoiceCurrency, invoiceExchangeRate, invoiceIssuedAt, onOpenChange }: Args) {
  const lockedCurrency = (invoiceCurrency ?? "MXN").toUpperCase();
  const initialRateBase = resolveInitialRate(lockedCurrency, invoiceExchangeRate, null);

  const form = useForm<PaymentFormState>({
    defaultValues: initialPaymentFormState(balance, initialRateBase, ppdStamped, lockedCurrency),
  });
  const watched = useWatch({ control: form.control }) as PaymentFormState;

  const createPayment = useCreatePayment();
  const stampComplement = useStampPaymentComplement();
  const fxEnabled = open && lockedCurrency !== "MXN";
  const banxicoFx = useEffectiveExchangeRate({
    currency: lockedCurrency,
    date: watched.date,
    seriesId: BANXICO_DOF_SERIES_ID,
    enabled: fxEnabled,
  });

  const resolvedInitialRate = resolveInitialRate(lockedCurrency, invoiceExchangeRate, banxicoFx.rate);

  const resetSession = useEffectEvent(() => {
    form.reset(initialPaymentFormState(balance, resolvedInitialRate, ppdStamped, lockedCurrency));
  });

  useEffect(() => {
    if (!open) return;
    resetSession();
  }, [open, invoiceId]);

  const { draft, baseline } = buildSnapshots(
    watched,
    { balance, initialRateBase, ppdStamped },
    { enabled: fxEnabled, rate: banxicoFx.rate },
  );
  const { amount, date, method, paymentFormSat, exchangeRate, reference, notes, stampRep } = draft;
  const currency = watched.sessionCurrency ?? lockedCurrency;
  const currencyChanged = currency !== lockedCurrency;

  const setField = <K extends keyof PaymentFormState>(key: K, value: PaymentFormState[K]) => {
    form.setValue(key, value as never);
  };

  const { exceedsBalance, amountBlock, isBeforeIssueDate, canAutoStampRep, dateError } =
    computePaymentDerivedState({
      amount,
      balance,
      date,
      invoiceIssuedAt,
      ppdStamped,
      serverBlock: watched.serverBlock ?? null,
    });

  const handleSubmit = async () => {
    setField("serverBlock", null);
    const current = form.getValues();
    const currentExchangeRate =
      fxEnabled && !current.exchangeRateEdited && banxicoFx.rate !== null
        ? String(banxicoFx.rate)
        : current.exchangeRate;
    const currentDerived = computePaymentDerivedState({
      amount: current.amount,
      balance,
      date: current.date,
      invoiceIssuedAt,
      ppdStamped,
      serverBlock: null,
    });
    const validated = validatePaymentSubmit({
      currencyChanged,
      amount: current.amount,
      paymentDate: currentDerived.paymentDate,
      balanceRounded: currentDerived.balanceRounded,
      currency,
      exchangeRate: currentExchangeRate,
    });
    if (!validated.ok) {
      notifyValidation({ message: validated.message });
      return;
    }
    const { amt, paymentDate: validDate, exch } = validated;

    createPayment.mutate(
      submitPaymentVariables(invoiceId, currency, amt, validDate, exch, current),
      {
        onSuccess: async (created) => {
          notifySuccess("Pago registrado");
          if (currentDerived.canAutoStampRep && current.stampRep && created?.id) {
            stampComplement.mutate(created.id);
          }
          onOpenChange(false);
        },
        onError: (err) => {
          const block = resolveBusinessBlock(err);
          if (block) {
            setField("serverBlock", block);
            return;
          }
          notifyError({ error: err });
        },
      },
    );
  };

  return {
    amount, setAmount: (value: string) => setField("amount", value),
    date, setDate: (value?: Date) => setField("date", value),
    method,
    setMethod: (value: string) => {
      setField("method", value);
      setField("paymentFormSat", satCodeForMethod(value));
    },
    paymentFormSat, setPaymentFormSat: (value: string) => setField("paymentFormSat", value),
    currency, lockedCurrency, setCurrency: (_value: string) => {},
    exchangeRate,
    setExchangeRate: (value: string) => {
      setField("exchangeRateEdited", true);
      setField("exchangeRate", value);
    },
    banxicoRate: banxicoFx.rate,
    banxicoRateDate: banxicoFx.rateDate,
    applySuggestedRate: () => {
      if (banxicoFx.rate === null) return;
      setField("exchangeRateEdited", false);
      setField("exchangeRate", String(banxicoFx.rate));
    },
    reference, setReference: (value: string) => setField("reference", value),
    notes, setNotes: (value: string) => setField("notes", value),
    stampRep, setStampRep: (value: boolean) => setField("stampRep", value),
    createPayment, stampComplement, handleSubmit,
    isDirty: isPaymentFormDirty(draft, baseline),
    amountBlock, exceedsBalance, dateError, isBeforeIssueDate, canAutoStampRep,
    currencyError: currencyChanged ? PAYMENT_CURRENCY_CHANGED : null,
  };
}
