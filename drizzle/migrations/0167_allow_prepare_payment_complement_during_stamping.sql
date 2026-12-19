-- 0167: Permite que prepare_payment_complement actualice installment_number y
-- prior_balance mientras rep_cfdi_status = 'stamping' mediante una GUC de
-- transacción acotada al propio payment_id, manteniendo bloqueados los demás
-- campos fiscales y cualquier mutación directa.

CREATE OR REPLACE FUNCTION public.prepare_payment_complement(p_payment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_payment payments%ROWTYPE;
  v_invoice invoices%ROWTYPE;
  v_prior_paid numeric := 0;
  v_prior_emissions integer := 0;
  v_installment integer;
  v_prior_balance numeric;
  v_credited numeric := 0;
  v_inv_currency text;
  v_pay_currency text;
  v_rate numeric;
  v_amount_dr numeric;
BEGIN
  IF p_payment_id IS NULL THEN
    RAISE EXCEPTION 'payment_id requerido';
  END IF;

  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment % no existe', p_payment_id;
  END IF;

  SELECT * INTO v_invoice FROM public.invoices WHERE id = v_payment.invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice % no existe', v_payment.invoice_id;
  END IF;

  v_inv_currency := upper(COALESCE(v_invoice.moneda, 'MXN'));
  v_pay_currency := upper(COALESCE(v_payment.currency, v_invoice.moneda, 'MXN'));
  v_rate := COALESCE(NULLIF(v_payment.exchange_rate, 0), NULLIF(v_invoice.tipo_cambio, 0));

  IF v_pay_currency <> v_inv_currency AND COALESCE(v_rate, 0) <= 0 THEN
    RAISE EXCEPTION 'Pago en % sin tipo de cambio para convertir a % (factura %)',
      v_pay_currency, v_inv_currency, v_invoice.id
      USING ERRCODE = 'check_violation';
  END IF;

  -- A1-5: monto del pago expresado en la moneda de la factura (MonedaDR).
  v_amount_dr := round(
    CASE
      WHEN v_pay_currency = v_inv_currency THEN v_payment.amount
      WHEN v_pay_currency = 'MXN' THEN v_payment.amount / v_rate
      ELSE v_payment.amount * v_rate
    END::numeric, 2);

  -- FIX-1 (ronda 3): el saldo anterior descuenta TODOS los pagos vigentes;
  -- un pago con REP CANCELADO contribuye 0 (su dinero vuelve a estar sin
  -- declarar y el re-timbrado parte del saldo completo previo a ese pago).
  SELECT
    COALESCE(SUM(
      CASE
        WHEN p.id = p_payment_id THEN 0
        WHEN p.rep_cfdi_status = 'cancelled' AND p.rep_cancelled_at IS NOT NULL THEN 0
        ELSE
          CASE
            WHEN upper(COALESCE(p.currency, v_inv_currency)) = v_inv_currency THEN p.amount
            WHEN upper(COALESCE(p.currency, v_inv_currency)) = 'MXN'
              THEN p.amount / NULLIF(COALESCE(NULLIF(p.exchange_rate, 0), NULLIF(v_invoice.tipo_cambio, 0)), 0)
            ELSE p.amount * COALESCE(NULLIF(p.exchange_rate, 0), NULLIF(v_invoice.tipo_cambio, 0))
          END
      END
    ), 0),
    COALESCE(SUM(
      CASE
        WHEN p.id = p_payment_id THEN 0
        WHEN p.rep_cfdi_status = 'stamped' AND p.rep_cancelled_at IS NULL THEN 1
        ELSE 0
      END
    ), 0)
  INTO v_prior_paid, v_prior_emissions
  FROM public.payments p
  WHERE p.invoice_id = v_invoice.id;

  -- 2A-4: criterio canonico de NC (mismo que v_invoices_with_balance).
  SELECT COALESCE(SUM(cn.total), 0) INTO v_credited
    FROM public.credit_notes cn
   WHERE cn.invoice_id = v_invoice.id
     AND cn.cfdi_status = 'stamped'
     AND COALESCE(cn.status, '') <> 'cancelled'
     AND COALESCE(cn.cancellation_status, '') <> 'accepted';

  -- Re-timbrado de un REP cancelado: se conserva la parcialidad original.
  IF v_payment.rep_cancelled_at IS NOT NULL AND v_payment.installment_number IS NOT NULL THEN
    v_installment := v_payment.installment_number;
  ELSE
    v_installment := v_prior_emissions + 1;
  END IF;

  v_prior_balance := GREATEST(
    round((v_invoice.total - COALESCE(v_prior_paid, 0) - v_credited)::numeric, 2), 0
  );

  IF v_amount_dr <= 0 OR v_amount_dr > v_prior_balance + 0.01 THEN
    RAISE EXCEPTION 'Monto inválido para complemento: pago=% %, saldo previo=% %',
      v_amount_dr, v_inv_currency, v_prior_balance, v_inv_currency;
  END IF;

  PERFORM set_config('app.rep_prepare_payment_id', p_payment_id::text, true);
  UPDATE public.payments SET
    installment_number = v_installment,
    prior_balance = v_prior_balance
  WHERE id = p_payment_id;
  PERFORM set_config('app.rep_prepare_payment_id', '', true);

  RETURN jsonb_build_object(
    'installment_number', v_installment,
    'prior_balance', v_prior_balance,
    'credited_amount', v_credited,
    'amount_in_invoice_currency', v_amount_dr,
    'invoice_id', v_invoice.id,
    'invoice_total', v_invoice.total,
    'invoice_currency', v_invoice.moneda,
    'invoice_exchange', v_invoice.tipo_cambio,
    'invoice_cfdi_uuid', v_invoice.cfdi_uuid,
    'invoice_tax_rate', v_invoice.tax_rate,
    'invoice_metodo_pago', v_invoice.metodo_pago,
    'invoice_cfdi_status', v_invoice.cfdi_status
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_payment_mutation_when_rep_stamped()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_core_changed boolean;
  v_prepare_changed boolean;
  v_prepare_authorized boolean;
BEGIN
  v_core_changed :=
    NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.payment_date IS DISTINCT FROM OLD.payment_date
    OR NEW.currency IS DISTINCT FROM OLD.currency
    OR NEW.exchange_rate IS DISTINCT FROM OLD.exchange_rate
    OR NEW.payment_form_sat IS DISTINCT FROM OLD.payment_form_sat
    OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id;

  v_prepare_changed :=
    NEW.installment_number IS DISTINCT FROM OLD.installment_number
    OR NEW.prior_balance IS DISTINCT FROM OLD.prior_balance;

  v_prepare_authorized :=
    OLD.rep_cfdi_status = 'stamping'
    AND current_setting('app.rep_prepare_payment_id', true) IS NOT DISTINCT FROM OLD.id::text;

  IF OLD.rep_cfdi_status = 'stamping' AND (
    v_core_changed
    OR (v_prepare_changed AND NOT v_prepare_authorized)
  ) THEN
    RAISE EXCEPTION 'No se pueden modificar los campos fiscales de un pago con REP en proceso de timbrado. Espera la respuesta del PAC.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.rep_cfdi_status = 'stamped' AND (v_core_changed OR v_prepare_changed) THEN
    RAISE EXCEPTION 'No se pueden modificar los campos fiscales de un pago con REP timbrado. Cancele el complemento primero.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.prepare_payment_complement(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_payment_complement(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.prevent_payment_mutation_when_rep_stamped() FROM PUBLIC, anon, authenticated;
