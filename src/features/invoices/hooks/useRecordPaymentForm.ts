import { useState } from "react";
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
    if (!validated.ok) {
      notifyValidation({ message: validated.message });
      return;
    }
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
