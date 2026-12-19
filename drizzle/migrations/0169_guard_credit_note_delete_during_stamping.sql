-- 0169: Paridad de borrado en credit_notes: bloquea DELETE cuando
-- cfdi_status = 'stamping' (además de 'stamped' y 'cancelled'), manteniendo
-- el bypass para service_role / auth.uid() IS NULL y ACLs cerradas.

CREATE OR REPLACE FUNCTION public.guard_credit_note_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role text;
BEGIN
  BEGIN v_jwt_role := auth.jwt() ->> 'role'; EXCEPTION WHEN OTHERS THEN v_jwt_role := NULL; END;
  IF v_jwt_role = 'service_role' OR (select auth.uid()) IS NULL THEN
    RETURN OLD;
  END IF;
  IF OLD.cfdi_uuid IS NOT NULL
     OR OLD.cfdi_status IN ('stamping','stamped','cancelled')
     OR OLD.status IN ('stamped','cancelled') THEN
    RAISE EXCEPTION 'No se puede eliminar la nota de crédito % (en proceso de timbrado, timbrada o cancelada). Usa el flujo de cancelación fiscal.', OLD.credit_note_number
      USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_credit_note_delete() FROM PUBLIC, anon, authenticated;
