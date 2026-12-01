-- Refacturación controlada de extensiones cuya factura quedó cancelada.

CREATE OR REPLACE FUNCTION public.extension_invoice_is_definitively_cancelled(p_invoice public.invoices)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE(p_invoice.status, '') = 'cancelled'
     AND (
       -- Nunca se timbró: no hay CFDI vigente ante el SAT.
       (p_invoice.cfdi_uuid IS NULL
        AND COALESCE(p_invoice.cfdi_status, 'none') IN ('none', 'cancelled'))
       -- Timbrada: el SAT ya aceptó la cancelación.
       OR (COALESCE(p_invoice.cfdi_status, '') = 'cancelled'
           AND COALESCE(p_invoice.cancellation_status, '') = 'accepted')
     );
$$;

CREATE OR REPLACE FUNCTION public.enforce_booking_extension_billing_lock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice public.invoices%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.invoice_id IS NOT NULL
     AND NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
  THEN
    -- Única salida: la liberación auditada (release_cancelled_extension_invoice)
    -- y solo si la factura anterior está cancelada de forma definitiva.
    IF NEW.invoice_id IS NULL
       AND COALESCE(current_setting('app.extension_billing_release', true), '') = OLD.id::text
    THEN
      SELECT * INTO v_invoice FROM public.invoices WHERE id = OLD.invoice_id;
      IF FOUND AND public.extension_invoice_is_definitively_cancelled(v_invoice) THEN
        NEW.billed_at := NULL;
        RETURN NEW;
      END IF;
    END IF;

    RAISE EXCEPTION 'La extension % ya fue facturada (factura %). Cancela esa factura antes de re-facturarla.',
      OLD.id, OLD.invoice_id
      USING ERRCODE = 'P0001';
  END IF;

  IF NEW.invoice_id IS NOT NULL AND NEW.billed_at IS NULL THEN
    NEW.billed_at := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_cancelled_extension_invoice(
  p_extension_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_reason text := NULLIF(btrim(COALESCE(p_reason, '')), '');
  v_extension public.booking_extensions%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT (
    public.has_role(v_uid, 'admin'::public.app_role)
    OR public.has_role(v_uid, 'administrativo'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Solo administración puede liberar una extensión para refacturarla.'
      USING ERRCODE = '42501';
  END IF;

  IF v_reason IS NULL OR char_length(v_reason) < 5 THEN
    RAISE EXCEPTION 'Indica el motivo de la liberación.' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_extension
  FROM public.booking_extensions
  WHERE id = p_extension_id
    AND public.organization_scope_matches(organization_id)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Extensión no encontrada o sin permisos para modificarla.' USING ERRCODE = '42501';
  END IF;

  IF v_extension.invoice_id IS NULL THEN
    RAISE EXCEPTION 'La extensión no tiene una factura ligada; ya se puede facturar.' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = v_extension.invoice_id
    AND organization_id = v_extension.organization_id;
  IF NOT FOUND OR NOT public.extension_invoice_is_definitively_cancelled(v_invoice) THEN
    RAISE EXCEPTION 'La factura ligada sigue vigente o su cancelación no está confirmada; la extensión no se puede liberar.'
      USING ERRCODE = '23514';
  END IF;

  PERFORM set_config('app.extension_billing_release', v_extension.id::text, true);
  UPDATE public.booking_extensions
     SET invoice_id = NULL,
         billed_at = NULL
   WHERE id = v_extension.id;
  PERFORM set_config('app.extension_billing_release', '', true);

  INSERT INTO public.audit_logs (
    table_name, record_id, action, old_data, new_data, changed_fields,
    user_id, source, organization_id
  ) VALUES (
    'booking_extensions', v_extension.id, 'ADMIN_CORRECTION',
    to_jsonb(v_extension),
    jsonb_build_object(
      'invoice_id', NULL,
      'billed_at', NULL,
      'released_invoice_id', v_invoice.id,
      'released_invoice_number', v_invoice.invoice_number,
      'reason', v_reason
    ),
    ARRAY['invoice_id', 'billed_at'],
    v_uid, 'user', v_extension.organization_id
  );

  RETURN jsonb_build_object(
    'extension_id', v_extension.id,
    'booking_id', v_extension.booking_id,
    'released_invoice_id', v_invoice.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.release_cancelled_extension_invoice(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_cancelled_extension_invoice(uuid, text) TO authenticated;

COMMENT ON FUNCTION public.release_cancelled_extension_invoice(uuid, text) IS
  'Libera una extensión cuya factura quedó cancelada de forma definitiva para poder refacturarla; deja evidencia en audit_logs.';