# Cambio en la base de datos: liberación asistida de extensiones

Este cambio se aplica directo en la base de datos en uso (la misma de la app publicada). No modifica ni borra ningún dato existente y no toca facturas ni reservas.

## Qué agrega

- Un registro nuevo de **autorizaciones de refacturación**: qué factura, qué extensión, quién autorizó, el motivo y su estado (pendiente, aplicada o descartada).
- Al confirmarse la cancelación de una factura que tiene una autorización pendiente, la extensión se libera sola con la misma lógica y bitácora del botón «Liberar para refacturar».
- Si el SAT rechaza la cancelación, o la solicitud no llega a enviarse, la autorización se descarta y la extensión sigue bloqueada.
- Si la liberación automática fallara por cualquier razón, **no detiene** el guardado del estado de la factura: queda anotado y el botón manual sigue disponible.

## Quién puede hacer qué

- Autorizar o retirar una autorización: solo administración (admin y administrativo), dentro de su propia empresa.
- Ver las autorizaciones: admin, administrativo y auditor de la misma empresa.
- Nadie puede escribir en ese registro directamente desde la app; solo a través de las funciones controladas.

## Qué cambia de lo existente

- El botón manual «Liberar para refacturar» conserva las mismas reglas y mensajes; internamente ahora comparte el núcleo con la liberación automática.
- Se agrega una reacción al cambio de estado de las facturas. Solo actúa cuando existe una autorización pendiente para esa factura; en cualquier otro caso no hace nada.

## Qué no hace

- No emite ni timbra facturas.
- No requiere volver a desplegar las funciones de timbrado ni pausar procesos automáticos.

## SQL exacto

```sql
-- Liberación asistida: quien cancela una factura ligada a una extensión puede
-- autorizar por adelantado que la extensión se libere en cuanto la cancelación
-- quede confirmada. Nunca emite facturas; solo desbloquea el periodo.

CREATE TABLE public.extension_rebill_authorizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  extension_id uuid NOT NULL REFERENCES public.booking_extensions(id) ON DELETE CASCADE,
  authorized_by uuid NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CONSTRAINT extension_rebill_authorizations_status_check
    CHECK (status IN ('pending', 'applied', 'discarded')),
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE UNIQUE INDEX extension_rebill_authorizations_pending_extension_uniq
  ON public.extension_rebill_authorizations (extension_id) WHERE status = 'pending';
CREATE INDEX extension_rebill_authorizations_pending_invoice_idx
  ON public.extension_rebill_authorizations (invoice_id) WHERE status = 'pending';
CREATE INDEX extension_rebill_authorizations_extension_idx
  ON public.extension_rebill_authorizations (extension_id);
CREATE INDEX extension_rebill_authorizations_invoice_idx
  ON public.extension_rebill_authorizations (invoice_id);
CREATE INDEX extension_rebill_authorizations_organization_idx
  ON public.extension_rebill_authorizations (organization_id);

-- Solo lectura para la app; toda escritura pasa por las funciones de abajo.
GRANT SELECT ON public.extension_rebill_authorizations TO authenticated;
GRANT ALL ON public.extension_rebill_authorizations TO service_role;

ALTER TABLE public.extension_rebill_authorizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extension_rebill_authorizations FORCE ROW LEVEL SECURITY;

CREATE POLICY extension_rebill_authorizations_backoffice_read
  ON public.extension_rebill_authorizations
  FOR SELECT TO authenticated
  USING (
    (SELECT public.organization_scope_matches(organization_id))
    AND (
      public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.has_role((SELECT auth.uid()), 'administrativo'::public.app_role)
      OR public.has_role((SELECT auth.uid()), 'auditor'::public.app_role)
    )
  );

-- Núcleo único de la liberación: lo usan el botón manual y la liberación
-- autorizada al cancelar. No es invocable desde la app.
CREATE OR REPLACE FUNCTION public.apply_extension_billing_release(
  p_extension_id uuid,
  p_actor uuid,
  p_reason text,
  p_source text,
  p_expected_invoice_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_extension public.booking_extensions%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
BEGIN
  SELECT * INTO v_extension
  FROM public.booking_extensions
  WHERE id = p_extension_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Extensión no encontrada o sin permisos para modificarla.' USING ERRCODE = '42501';
  END IF;

  IF v_extension.invoice_id IS NULL THEN
    RAISE EXCEPTION 'La extensión no tiene una factura ligada; ya se puede facturar.' USING ERRCODE = '23514';
  END IF;

  IF p_expected_invoice_id IS NOT NULL
     AND v_extension.invoice_id IS DISTINCT FROM p_expected_invoice_id THEN
    RAISE EXCEPTION 'La extensión ya está ligada a otra factura.' USING ERRCODE = '23514';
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
      'reason', p_reason,
      'release_mode', CASE WHEN p_source = 'user' THEN 'manual' ELSE 'authorized_on_cancellation' END
    ),
    ARRAY['invoice_id', 'billed_at'],
    p_actor, p_source, v_extension.organization_id
  );

  UPDATE public.extension_rebill_authorizations
     SET status = 'applied',
         resolved_at = now(),
         resolution_note = CASE WHEN p_source = 'user'
           THEN 'Extensión liberada manualmente.'
           ELSE 'Extensión liberada al confirmarse la cancelación.' END
   WHERE extension_id = v_extension.id
     AND status = 'pending';

  RETURN jsonb_build_object(
    'extension_id', v_extension.id,
    'booking_id', v_extension.booking_id,
    'released_invoice_id', v_invoice.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_extension_billing_release(uuid, uuid, text, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- Botón manual: mismas validaciones de siempre; delega en el núcleo.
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

  IF NOT EXISTS (
    SELECT 1 FROM public.booking_extensions
    WHERE id = p_extension_id
      AND public.organization_scope_matches(organization_id)
  ) THEN
    RAISE EXCEPTION 'Extensión no encontrada o sin permisos para modificarla.' USING ERRCODE = '42501';
  END IF;

  RETURN public.apply_extension_billing_release(p_extension_id, v_uid, v_reason, 'user', NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.release_cancelled_extension_invoice(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_cancelled_extension_invoice(uuid, text) TO authenticated;

-- Registra (o retira) la autorización al momento de cancelar la factura.
CREATE OR REPLACE FUNCTION public.set_extension_rebill_authorization(
  p_invoice_id uuid,
  p_authorize boolean,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_reason text := NULLIF(btrim(COALESCE(p_reason, '')), '');
  v_invoice public.invoices%ROWTYPE;
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL OR NOT (
    public.has_role(v_uid, 'admin'::public.app_role)
    OR public.has_role(v_uid, 'administrativo'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Solo administración puede autorizar la refacturación de una extensión.'
      USING ERRCODE = '42501';
  END IF;

  -- El bloqueo de la factura ordena esta autorización frente a la respuesta del SAT.
  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id
    AND public.organization_scope_matches(organization_id)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura no encontrada o sin permisos.' USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(p_authorize, false) THEN
    UPDATE public.extension_rebill_authorizations
       SET status = 'discarded',
           resolved_at = now(),
           resolution_note = 'Autorización retirada.'
     WHERE invoice_id = v_invoice.id
       AND status = 'pending';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN jsonb_build_object('authorized', 0, 'discarded', v_count);
  END IF;

  IF v_reason IS NULL OR char_length(v_reason) < 5 THEN
    RAISE EXCEPTION 'Indica el motivo de la refacturación.' USING ERRCODE = '23514';
  END IF;

  IF public.extension_invoice_is_definitively_cancelled(v_invoice) THEN
    RAISE EXCEPTION 'La factura ya está cancelada; libera la extensión desde la reserva.'
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.extension_rebill_authorizations (
    organization_id, invoice_id, extension_id, authorized_by, reason
  )
  SELECT e.organization_id, v_invoice.id, e.id, v_uid, v_reason
  FROM public.booking_extensions e
  WHERE e.invoice_id = v_invoice.id
    AND e.organization_id = v_invoice.organization_id
  ON CONFLICT (extension_id) WHERE status = 'pending'
  DO UPDATE SET invoice_id = EXCLUDED.invoice_id,
                authorized_by = EXCLUDED.authorized_by,
                reason = EXCLUDED.reason,
                resolution_note = NULL,
                created_at = now();
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'La factura no tiene una extensión de reserva ligada.' USING ERRCODE = '23514';
  END IF;

  RETURN jsonb_build_object('authorized', v_count, 'discarded', 0);
END;
$$;

REVOKE ALL ON FUNCTION public.set_extension_rebill_authorization(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_extension_rebill_authorization(uuid, boolean, text) TO authenticated;

-- Al confirmarse la cancelación aplica la autorización; si el SAT la rechaza o
-- la solicitud no llegó a enviarse, la descarta. Nunca detiene el guardado del
-- estado fiscal de la factura: un fallo queda anotado y la extensión sigue
-- disponible para el botón manual.
CREATE OR REPLACE FUNCTION public.apply_extension_rebill_authorizations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.extension_rebill_authorizations
    WHERE invoice_id = NEW.id AND status = 'pending'
  ) THEN
    RETURN NULL;
  END IF;

  IF public.extension_invoice_is_definitively_cancelled(NEW) THEN
    FOR v_auth IN
      SELECT id, extension_id, authorized_by, reason
      FROM public.extension_rebill_authorizations
      WHERE invoice_id = NEW.id AND status = 'pending'
      FOR UPDATE
    LOOP
      BEGIN
        PERFORM public.apply_extension_billing_release(
          v_auth.extension_id, v_auth.authorized_by, v_auth.reason, 'system', NEW.id
        );
      EXCEPTION WHEN OTHERS THEN
        UPDATE public.extension_rebill_authorizations
           SET resolution_note = left('No se pudo liberar automáticamente: ' || SQLERRM, 500)
         WHERE id = v_auth.id;
      END;
    END LOOP;
  ELSIF COALESCE(NEW.cancellation_status, 'none') IN ('rejected', 'expired')
     OR (COALESCE(OLD.cancellation_status, 'none') = 'pending'
         AND COALESCE(NEW.cancellation_status, 'none') = 'none') THEN
    UPDATE public.extension_rebill_authorizations
       SET status = 'discarded',
           resolved_at = now(),
           resolution_note = 'La cancelación no se concretó (' || COALESCE(NEW.cancellation_status, 'none') || ').'
     WHERE invoice_id = NEW.id AND status = 'pending';
  END IF;

  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'apply_extension_rebill_authorizations(%): %', NEW.id, SQLERRM;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_extension_rebill_authorizations()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_apply_extension_rebill_authorizations
  AFTER UPDATE OF status, cfdi_status, cancellation_status ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.apply_extension_rebill_authorizations();

COMMENT ON TABLE public.extension_rebill_authorizations IS
  'Autorizaciones para liberar una extensión en cuanto la cancelación de su factura quede confirmada.';
```
