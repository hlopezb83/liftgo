import { parseISO } from "date-fns";
import { toYMD } from "@/lib/date/toYMD";
import { formatCurrencyWithCode } from "@/lib/format/formatCurrency";
import { roundMoney } from "@/lib/money";
import { roundCurrencyAmount } from "@/lib/money/paymentCurrency";
import { describeBusinessBlock, type BusinessBlock } from "@/lib/rules/businessBlocks";
import { nowMty } from "@/lib/utils";
import { validateEditPaymentAmount } from "../components/invoice-detail/validateEditPaymentAmount";

/** L-7: monto máximo de un pago individual (anti-capturas erróneas). */
export const MAX_PAYMENT_AMOUNT = 99_999_999.99;
export const INVALID_PAYMENT_DATE_MESSAGE = "Captura una fecha válida para el pago.";
export const PAYMENT_CURRENCY_CHANGED =
  "Cambió la moneda de la factura. Vuelve a abrir el registro de pago para capturar en la moneda actual.";

type ValidationOutcome<T> = ({ ok: true } & T) | { ok: false; message: string };

export interface EditablePaymentLike {
  id: string;
  invoice_id: string;
  amount: number;
  exchange_rate: number | null;
  payment_date: string;
  payment_method: string | null;
  payment_form_sat: string | null;
  reference_number: string | null;
  notes: string | null;
}

interface EditPaymentFormValues {
  amount: number;
  date: Date;
  method: string;
  paymentFormSat: string;
  exchangeRate: number;
  reference: string;
  notes: string;
}

/** Validates a payment exchange rate for MXN or foreign-currency payments. */
export function validatePaymentExchangeRate(
  rawRate: number | string,
  currency: string,
): ValidationOutcome<{ rate: number }> {
  if (currency.toUpperCase() === "MXN") return { ok: true, rate: 1 };
  const parsed = Number(rawRate);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { ok: false, message: "Tipo de cambio inválido" };
  }
  if (parsed === 1) {
    return { ok: false, message: "El tipo de cambio no puede ser 1 para moneda extranjera." };
  }
  return { ok: true, rate: parsed };
}

function resolveValidatedExchangeRate(
  rawRate: number,
  payment: Pick<EditablePaymentLike, "exchange_rate">,
  isRepStamped: boolean,
  paymentCurrency: string,
): ({ ok: true; rate: number | null }) | { ok: false; message: string } {
  if (isRepStamped) return { ok: true, rate: payment.exchange_rate };
  return validatePaymentExchangeRate(rawRate, paymentCurrency);
}

export function buildPaymentResetValues(
  payment: EditablePaymentLike,
  paymentCurrency: string,
): EditPaymentFormValues {
  return {
    amount: payment.amount,
    date: parseISO(payment.payment_date),
    method: payment.payment_method || "transfer",
    paymentFormSat: payment.payment_form_sat ?? "",
    exchangeRate: paymentCurrency === "MXN" ? 1 : Number(payment.exchange_rate ?? 1),
    reference: payment.reference_number || "",
    notes: payment.notes || "",
  };
}

function buildEditPaymentValidationError(
  validation: Extract<ReturnType<typeof validateEditPaymentAmount>, { ok: false }>,
  paymentCurrency: string,
): string {
  if ("reason" in validation) {
    return "No se puede validar el monto sin un tipo de cambio válido del pago y la factura. Revisa los tipos de cambio.";
  }
  return `El monto convertido excede el saldo disponible. Referencia en moneda de pago: ${formatCurrencyWithCode(validation.maxAllowed, paymentCurrency)} ${paymentCurrency}. Ajusta la cantidad.`;
}

export function validateAndBuildPaymentPatch(
  values: EditPaymentFormValues,
  payment: EditablePaymentLike,
  balance: number,
  isRepStamped: boolean,
  paymentCurrency: string,
  invoiceCurrency?: string | null,
  invoiceExchangeRate?: number | string | null,
): ValidationOutcome<{ patch: Record<string, unknown> }> {
  const amount = isRepStamped ? payment.amount : roundCurrencyAmount(values.amount);
  if (amount === null) {
    return { ok: false, message: "Ingresa un monto válido." };
  }
  const fx = resolveValidatedExchangeRate(values.exchangeRate, payment, isRepStamped, paymentCurrency);
  if (!fx.ok) return fx;
  const validation = validateEditPaymentAmount(values.amount, balance, payment.amount, isRepStamped, {
    invoiceCurrency,
    invoiceExchangeRate,
    paymentCurrency,
    paymentExchangeRate: fx.rate,
    originalPaymentExchangeRate: payment.exchange_rate,
  });
  if (!validation.ok) {
    return { ok: false, message: buildEditPaymentValidationError(validation, paymentCurrency) };
  }
  const satChanged =
    !isRepStamped && Boolean(values.paymentFormSat) && values.paymentFormSat !== payment.payment_form_sat;
  return {
    ok: true,
    patch: {
      id: payment.id,
      invoice_id: payment.invoice_id,
      amount,
      payment_date: isRepStamped ? payment.payment_date : (toYMD(values.date) ?? ""),
      payment_method: isRepStamped ? payment.payment_method : values.method,
      ...(!isRepStamped ? { exchange_rate: fx.rate ?? 1 } : {}),
      ...(satChanged ? { payment_form_sat: values.paymentFormSat } : {}),
      reference_number: values.reference.trim() || null,
      notes: values.notes.trim() || null,
    },
  };
}

function validPaymentDateKey(date: Date | undefined): string | undefined {
  return date && Number.isFinite(date.getTime()) ? toYMD(date) : undefined;
}

function validInvoiceExchangeRate(
  currency: string,
  rate: number | null | undefined,
): rate is number {
  return currency !== "MXN" && typeof rate === "number" && Number.isFinite(rate) && rate > 0 && rate !== 1;
}

export function resolveInitialRate(
  currency: string,
  invoiceExchangeRate: number | null | undefined,
  banxicoRate: number | null,
): string {
  if (currency === "MXN") return "1";
  if (banxicoRate !== null) return String(banxicoRate);
  if (validInvoiceExchangeRate(currency, invoiceExchangeRate)) return String(invoiceExchangeRate);
  return "";
}

export function parseValidatedAmount(
  rawAmount: string,
  balanceRounded: number,
): ValidationOutcome<{ amount: number }> {
  const trimmedAmount = rawAmount.trim();
  const rawAmt = Number(trimmedAmount);
  if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
    return { ok: false, message: "Monto inválido" };
  }
  if (/\.\d{3,}$/.test(trimmedAmount)) {
    return { ok: false, message: "El monto solo puede tener hasta 2 decimales." };
  }
  const amt = roundMoney(rawAmt);
  if (!amt || amt <= 0) {
    return { ok: false, message: "Monto inválido" };
  }
  if (amt > MAX_PAYMENT_AMOUNT) {
    return { ok: false, message: "El monto excede el máximo permitido ($99,999,999.99). Verifica la cantidad." };
  }
  if (amt - balanceRounded > 0.01) {
    return { ok: false, message: `El monto excede el saldo pendiente ($${balanceRounded.toFixed(2)}). Ajusta la cantidad.` };
  }
  return { ok: true, amount: amt };
}

export function validatePaymentSubmit(params: {
  currencyChanged: boolean;
  amount: string;
  paymentDate: string | undefined;
  balanceRounded: number;
  currency: string;
  exchangeRate: string;
  todayYmd?: string;
}): ValidationOutcome<{ amt: number; paymentDate: string; exch: number }> {
  if (params.currencyChanged) {
    return { ok: false, message: PAYMENT_CURRENCY_CHANGED };
  }
  const parsedAmount = parseValidatedAmount(params.amount, params.balanceRounded);
  if (!parsedAmount.ok) return parsedAmount;
  if (!params.paymentDate) {
    return { ok: false, message: INVALID_PAYMENT_DATE_MESSAGE };
  }
  const todayYmd = params.todayYmd ?? toYMD(nowMty());
  if (params.paymentDate > todayYmd) {
    return { ok: false, message: "La fecha del pago no puede ser futura." };
  }
  const fx = validatePaymentExchangeRate(params.exchangeRate, params.currency);
  if (!fx.ok) return fx;
  return { ok: true, amt: parsedAmount.amount, paymentDate: params.paymentDate, exch: fx.rate };
}

export function computePaymentDerivedState(params: {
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
  const isBeforeIssueDate = Boolean(
    paymentDate && params.invoiceIssuedAt && paymentDate < params.invoiceIssuedAt.slice(0, 10),
  );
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
