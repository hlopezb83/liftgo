-- 0165: Bloquea aprobación/rechazo/reaprobación de facturas CXP pagadas o canceladas
-- y protege pagos con REP en estado 'stamping' contra mutaciones o borrado concurrente.

CREATE OR REPLACE FUNCTION public.approve_supplier_bill(p_bill_id uuid, p_notes text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (select auth.uid());
  v_org uuid;
  v_status public.supplier_bill_approval_status;
  v_bill_status text;
  v_number TEXT;
  v_created_by uuid;
BEGIN
  IF NOT public.has_role(v_uid,'admin'::app_role) THEN
    RAISE EXCEPTION 'Solo administradores pueden aprobar facturas';
  END IF;

  v_org := public.current_internal_organization_id();
  IF v_org IS NULL OR NOT public.is_internal_member(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT approval_status, status::text, bill_number, created_by
    INTO v_status, v_bill_status, v_number, v_created_by
    FROM public.supplier_bills
   WHERE id = p_bill_id AND organization_id = v_org
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Factura no encontrada'; END IF;
  IF v_bill_status IN ('cancelled', 'paid') THEN
    RAISE EXCEPTION 'No se puede aprobar una factura en estado %', v_bill_status
      USING ERRCODE = 'check_violation';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'La factura no está pendiente de aprobación (estado: %)', v_status;
  END IF;

  -- Segregación de funciones: quien registró la factura no puede aprobarla.
  IF v_created_by IS NOT NULL AND v_created_by = v_uid THEN
    RAISE EXCEPTION 'No puedes aprobar una factura que tú mismo registraste. Debe aprobarla otro administrador.'
      USING ERRCODE = 'check_violation';
  END IF;

  PERFORM set_config('app.cxp_rpc', 'on', true);
  UPDATE public.supplier_bills
    SET approval_status = 'approved',
        approved_by = v_uid,
        approved_at = now(),
        approval_notes = p_notes,
        updated_at = now()
    WHERE id = p_bill_id AND organization_id = v_org;

  INSERT INTO public.supplier_bill_approvals(bill_id, actor_id, action, notes, organization_id)
    VALUES (p_bill_id, v_uid, 'approved', p_notes, v_org);

  INSERT INTO public.activity_feed(event_type, entity_type, entity_id, title, description, actor_id, organization_id)
  VALUES ('supplier_bill.approved','supplier_bill', p_bill_id,
    'Factura aprobada',
    'Factura ' || COALESCE(v_number,'') || ' aprobada para pago',
    v_uid, v_org);
END $function$;

CREATE OR REPLACE FUNCTION public.reject_supplier_bill(p_bill_id uuid, p_notes text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (select auth.uid());
  v_org uuid;
  v_status public.supplier_bill_approval_status;
  v_bill_status text;
  v_number TEXT;
BEGIN
  IF NOT public.has_role(v_uid,'admin'::app_role) THEN
    RAISE EXCEPTION 'Solo administradores pueden rechazar facturas';
  END IF;
  IF p_notes IS NULL OR length(trim(p_notes)) = 0 THEN
    RAISE EXCEPTION 'Las notas de rechazo son obligatorias';
  END IF;

  v_org := public.current_internal_organization_id();
  IF v_org IS NULL OR NOT public.is_internal_member(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT approval_status, status::text, bill_number INTO v_status, v_bill_status, v_number
    FROM public.supplier_bills
   WHERE id = p_bill_id AND organization_id = v_org
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Factura no encontrada'; END IF;
  IF v_bill_status IN ('cancelled', 'paid') THEN
    RAISE EXCEPTION 'No se puede rechazar una factura en estado %', v_bill_status
      USING ERRCODE = 'check_violation';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'La factura no está pendiente de aprobación (estado: %)', v_status;
  END IF;

  PERFORM set_config('app.cxp_rpc', 'on', true);
  UPDATE public.supplier_bills
    SET approval_status = 'rejected',
        approved_by = NULL,
        approved_at = NULL,
        rejected_by = v_uid,
        rejected_at = now(),
        approval_notes = p_notes,
        updated_at = now()
    WHERE id = p_bill_id AND organization_id = v_org;

  INSERT INTO public.supplier_bill_approvals(bill_id, actor_id, action, notes, organization_id)
    VALUES (p_bill_id, v_uid, 'rejected', p_notes, v_org);

  INSERT INTO public.activity_feed(event_type, entity_type, entity_id, title, description, actor_id, organization_id)
  VALUES ('supplier_bill.rejected','supplier_bill', p_bill_id,
    'Factura rechazada',
    'Factura ' || COALESCE(v_number,'') || ' rechazada: ' || p_notes,
    v_uid, v_org);
END $function$;

CREATE OR REPLACE FUNCTION public.request_bill_reapproval(p_bill_id uuid, p_notes text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (select auth.uid());
  v_org uuid;
  v_status public.supplier_bill_approval_status;
  v_bill_status text;
  v_number TEXT;
BEGIN
  IF NOT (public.has_role(v_uid,'admin'::app_role)
          OR public.has_role(v_uid,'administrativo'::app_role)) THEN
    RAISE EXCEPTION 'No tienes permisos para solicitar reaprobación';
  END IF;

  v_org := public.current_internal_organization_id();
  IF v_org IS NULL OR NOT public.is_internal_member(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT approval_status, status::text, bill_number
    INTO v_status, v_bill_status, v_number
    FROM public.supplier_bills
   WHERE id = p_bill_id AND organization_id = v_org
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Factura no encontrada'; END IF;
  IF v_bill_status IN ('cancelled', 'paid') THEN
    RAISE EXCEPTION 'No se puede solicitar reaprobación de una factura en estado %', v_bill_status
      USING ERRCODE = 'check_violation';
  END IF;
  IF v_status <> 'rejected' THEN
    RAISE EXCEPTION 'Solo facturas rechazadas pueden re-solicitar aprobación';
  END IF;

  PERFORM set_config('app.cxp_rpc', 'on', true);
  UPDATE public.supplier_bills
    SET approval_status = 'pending',
        approved_by = NULL,
        approved_at = NULL,
        updated_at = now()
    WHERE id = p_bill_id AND organization_id = v_org;

  INSERT INTO public.supplier_bill_approvals(bill_id, actor_id, action, notes, organization_id)
    VALUES (p_bill_id, v_uid, 'reapproval_requested', p_notes, v_org);

  INSERT INTO public.activity_feed(event_type, entity_type, entity_id, title, description, actor_id, organization_id)
  VALUES ('supplier_bill.reapproval_requested','supplier_bill', p_bill_id,
    'Reaprobación solicitada',
    'Factura ' || COALESCE(v_number,'') || ' enviada nuevamente a aprobación',
    v_uid, v_org);
END $function$;

REVOKE ALL ON FUNCTION public.approve_supplier_bill(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_supplier_bill(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reject_supplier_bill(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_supplier_bill(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.request_bill_reapproval(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_bill_reapproval(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.prevent_payment_mutation_when_rep_stamped()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $$
BEGIN
  IF OLD.rep_cfdi_status IN ('stamped', 'stamping') AND (
    NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.payment_date IS DISTINCT FROM OLD.payment_date
    OR NEW.currency IS DISTINCT FROM OLD.currency
    OR NEW.exchange_rate IS DISTINCT FROM OLD.exchange_rate
    OR NEW.payment_form_sat IS DISTINCT FROM OLD.payment_form_sat
    OR NEW.installment_number IS DISTINCT FROM OLD.installment_number
    OR NEW.prior_balance IS DISTINCT FROM OLD.prior_balance
    OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
  ) THEN
    IF OLD.rep_cfdi_status = 'stamping' THEN
      RAISE EXCEPTION 'No se pueden modificar los campos fiscales de un pago con REP en proceso de timbrado. Espera la respuesta del PAC.'
        USING ERRCODE = 'check_violation';
    END IF;
    RAISE EXCEPTION 'No se pueden modificar los campos fiscales de un pago con REP timbrado. Cancele el complemento primero.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_payment_delete_when_rep_stamped()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $$
BEGIN
  IF OLD.rep_cfdi_status = 'stamping' THEN
    RAISE EXCEPTION 'No se puede eliminar un pago con REP en proceso de timbrado. Espera la respuesta del PAC.'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.rep_cfdi_status = 'stamped' THEN
    RAISE EXCEPTION 'No se puede eliminar un pago con REP timbrado. Cancele el complemento primero.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_payment_mutation_when_rep_stamped() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_payment_delete_when_rep_stamped() FROM PUBLIC, anon, authenticated;
