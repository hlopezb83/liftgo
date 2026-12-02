-- 0161: Permite eliminar usuarios internos sin violar FKs heredadas ON DELETE NO ACTION
-- ni disparar bloqueos de inmutabilidad en registros históricos archivados/cerrados.
-- Conserva la auditoría histórica dejando NULL en las referencias de usuario eliminado.

-- 1. Convertir a ON DELETE SET NULL las 10 FKs hacia auth.users(id) que tenían NO ACTION ('a').
ALTER TABLE public.bank_statement_imports
  DROP CONSTRAINT IF EXISTS bank_statement_imports_imported_by_fkey,
  ADD CONSTRAINT bank_statement_imports_imported_by_fkey
    FOREIGN KEY (imported_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.bank_statement_lines
  DROP CONSTRAINT IF EXISTS bank_statement_lines_matched_by_fkey,
  ADD CONSTRAINT bank_statement_lines_matched_by_fkey
    FOREIGN KEY (matched_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_deleted_by_fkey,
  ADD CONSTRAINT customers_deleted_by_fkey
    FOREIGN KEY (deleted_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.damage_records
  DROP CONSTRAINT IF EXISTS damage_records_deleted_by_fkey,
  ADD CONSTRAINT damage_records_deleted_by_fkey
    FOREIGN KEY (deleted_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  DROP CONSTRAINT IF EXISTS damage_records_reported_by_fkey,
  ADD CONSTRAINT damage_records_reported_by_fkey
    FOREIGN KEY (reported_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.forklifts
  DROP CONSTRAINT IF EXISTS forklifts_deleted_by_fkey,
  ADD CONSTRAINT forklifts_deleted_by_fkey
    FOREIGN KEY (deleted_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.maintenance_logs
  DROP CONSTRAINT IF EXISTS maintenance_logs_deleted_by_fkey,
  ADD CONSTRAINT maintenance_logs_deleted_by_fkey
    FOREIGN KEY (deleted_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.part_stock_adjustments
  ALTER COLUMN adjusted_by DROP NOT NULL;

ALTER TABLE public.part_stock_adjustments
  DROP CONSTRAINT IF EXISTS part_stock_adjustments_adjusted_by_fkey,
  ADD CONSTRAINT part_stock_adjustments_adjusted_by_fkey
    FOREIGN KEY (adjusted_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.prospects
  DROP CONSTRAINT IF EXISTS prospects_created_by_fkey,
  ADD CONSTRAINT prospects_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.suppliers
  DROP CONSTRAINT IF EXISTS suppliers_deleted_by_fkey,
  ADD CONSTRAINT suppliers_deleted_by_fkey
    FOREIGN KEY (deleted_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. Marcar contexto transaccional en discard_internal_user para que los triggers
-- de inmutabilidad permitan exclusivamente el ON DELETE SET NULL del usuario eliminado.
CREATE OR REPLACE FUNCTION public.discard_internal_user(
  p_caller_id uuid,
  p_user_id uuid,
  p_organization_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF p_caller_id IS NULL OR p_user_id IS NULL OR p_organization_id IS NULL THEN
    RAISE EXCEPTION 'Parámetros incompletos' USING ERRCODE = '22023';
  END IF;
  IF p_caller_id = p_user_id THEN
    RAISE EXCEPTION 'No puedes eliminar tu propia cuenta' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_memberships m
    JOIN public.user_roles r ON r.user_id = m.auth_user_id AND r.role = 'admin'::public.app_role
    WHERE m.auth_user_id = p_caller_id AND m.organization_id = p_organization_id
      AND m.member_type = 'internal'
  ) THEN
    RAISE EXCEPTION 'El solicitante no administra esta empresa' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_memberships m
    WHERE m.auth_user_id = p_user_id AND m.organization_id = p_organization_id
      AND m.member_type = 'internal'
  ) THEN
    RAISE EXCEPTION 'Usuario fuera de la empresa' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.organization_memberships m
             WHERE m.auth_user_id = p_user_id AND m.organization_id <> p_organization_id) THEN
    RAISE EXCEPTION 'El usuario pertenece también a otra empresa' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.platform_operators po WHERE po.auth_user_id = p_user_id) THEN
    RAISE EXCEPTION 'No se puede eliminar a un operador de plataforma' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.organization_id', p_organization_id::text, true);
  PERFORM set_config('app.discard_internal_user', p_user_id::text, true);

  DELETE FROM public.user_roles WHERE user_id = p_user_id;
  DELETE FROM public.profiles WHERE user_id = p_user_id;
  DELETE FROM public.organization_memberships WHERE auth_user_id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.discard_internal_user(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.discard_internal_user(uuid, uuid, uuid) TO service_role;
COMMENT ON FUNCTION public.discard_internal_user(uuid, uuid, uuid) IS
  'Baja atómica de personal interno con contexto de empresa y cascada SET NULL (server-only).';

-- 3. Permitir únicamente nulificar deleted_by/reported_by en daños archivados durante discard_internal_user.
CREATE OR REPLACE FUNCTION public.guard_archived_damage_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_setting('app.e2e_seed', true) = 'on'
     OR current_setting('app.e2e_teardown', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF OLD.deleted_at IS NOT NULL THEN
    IF NEW.deleted_at IS NOT NULL THEN
      IF current_user = (SELECT pg_get_userbyid(proowner) FROM pg_proc
           WHERE oid = 'public.void_return_inspection(uuid,text)'::regprocedure)
         AND current_setting('app.return_void_inspection', true) = OLD.inspection_id::text
         AND OLD.inspection_id IS NOT NULL AND NEW.inspection_id IS NULL
         AND public.is_internal_member(auth.uid()) AND public.has_role(auth.uid(), 'admin'::public.app_role)
         AND OLD.organization_id = public.current_internal_organization_id()
         AND (to_jsonb(NEW) - ARRAY['inspection_id','updated_at'])
             IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['inspection_id','updated_at']) THEN
        RETURN NEW;
      END IF;
      IF current_user = (SELECT pg_get_userbyid(proowner) FROM pg_proc
           WHERE oid = 'public.discard_internal_user(uuid,uuid,uuid)'::regprocedure)
         AND NULLIF(current_setting('app.discard_internal_user', true), '') IS NOT NULL
         AND (to_jsonb(NEW) - ARRAY['deleted_by','reported_by','updated_at'])
             IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['deleted_by','reported_by','updated_at'])
         AND (NEW.deleted_by IS NOT DISTINCT FROM OLD.deleted_by
              OR (OLD.deleted_by::text = current_setting('app.discard_internal_user', true) AND NEW.deleted_by IS NULL))
         AND (NEW.reported_by IS NOT DISTINCT FROM OLD.reported_by
              OR (OLD.reported_by::text = current_setting('app.discard_internal_user', true) AND NEW.reported_by IS NULL)) THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'Un daño archivado es inmutable; restáuralo antes de editarlo.'
        USING ERRCODE = '23514';
    END IF;
    IF current_setting('app.damage_restore', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'Usa restore_damage_record para restaurar un daño archivado.'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- 4. Permitir únicamente nulificar deleted_by en órdenes cerradas/canceladas durante discard_internal_user.
CREATE OR REPLACE FUNCTION public.guard_closed_maintenance_header()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_allowed text[] := ARRAY['updated_at'];
BEGIN
  IF OLD.work_status NOT IN ('completed', 'cancelled') THEN RETURN NEW; END IF;

  IF current_setting('app.maintenance_reopen_rpc', true) = 'on'
     AND public.has_role(v_uid, 'admin'::public.app_role)
     AND public.is_internal_member(v_uid)
     AND OLD.organization_id = public.current_internal_organization_id()
     AND NEW.work_status = 'in_progress' THEN
    v_allowed := v_allowed || ARRAY['work_status'];
  ELSIF current_setting('app.maintenance_archive_rpc', true) = 'on'
     AND public.is_internal_member(v_uid)
     AND OLD.organization_id = public.current_internal_organization_id()
     AND (public.has_role(v_uid, 'admin'::public.app_role)
          OR (OLD.work_status = 'cancelled' AND public.has_role(v_uid, 'administrativo'::public.app_role))) THEN
    v_allowed := v_allowed || ARRAY['deleted_at', 'deleted_by'];
  ELSIF current_setting('app.maintenance_restore_rpc', true) = 'on'
     AND public.has_role(v_uid, 'admin'::public.app_role)
     AND public.is_internal_member(v_uid)
     AND OLD.organization_id = public.current_internal_organization_id() THEN
    v_allowed := v_allowed || ARRAY['deleted_at', 'deleted_by'];
  ELSIF current_user = (SELECT pg_get_userbyid(proowner) FROM pg_proc
         WHERE oid = 'public.discard_internal_user(uuid,uuid,uuid)'::regprocedure)
     AND current_setting('app.discard_internal_user', true) = OLD.deleted_by::text
     AND NEW.deleted_by IS NULL THEN
    v_allowed := v_allowed || ARRAY['deleted_by'];
  END IF;

  IF (to_jsonb(NEW) - v_allowed) IS DISTINCT FROM (to_jsonb(OLD) - v_allowed) THEN
    RAISE EXCEPTION 'La orden está cerrada o cancelada. Un administrador debe reabrirla antes de modificar el servicio o sus costos.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;
