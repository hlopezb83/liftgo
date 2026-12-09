-- 0163: Cierra la carrera TOCTOU al desactivar usuarios administradores.
-- Serializa lectura/chequeo del último admin activo y actualización CAS de
-- profiles.is_active bajo locks FOR UPDATE ordenados por user_id dentro de la empresa.

CREATE OR REPLACE FUNCTION public.assert_not_last_active_admin(
  _target_user_id uuid,
  _organization_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_org uuid;
  v_is_admin boolean;
  v_active_other_admins integer;
BEGIN
  IF _target_user_id IS NULL THEN
    RAISE EXCEPTION 'target_user_id_required' USING ERRCODE = '22004';
  END IF;

  SELECT m.organization_id
    INTO v_org
    FROM public.organization_memberships m
   WHERE m.auth_user_id = _target_user_id
     AND (_organization_id IS NULL OR m.organization_id = _organization_id);

  IF _organization_id IS NOT NULL AND v_org IS NULL THEN
    RAISE EXCEPTION 'TARGET_NOT_IN_ORGANIZATION' USING ERRCODE = 'P0002';
  END IF;

  IF v_org IS NOT NULL THEN
    PERFORM 1
      FROM public.user_roles ur
      JOIN public.organization_memberships m
        ON m.auth_user_id = ur.user_id
      JOIN public.profiles p
        ON p.user_id = ur.user_id
     WHERE ur.role = 'admin'::public.app_role
       AND m.organization_id = v_org
     ORDER BY ur.user_id
     FOR UPDATE OF ur, m, p;
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.user_roles ur
     WHERE ur.user_id = _target_user_id
       AND ur.role = 'admin'::public.app_role
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN;
  END IF;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*)::int
    INTO v_active_other_admins
    FROM public.user_roles ur
    JOIN public.organization_memberships m
      ON m.auth_user_id = ur.user_id
    JOIN public.profiles p
      ON p.user_id = ur.user_id
   WHERE ur.role = 'admin'::public.app_role
     AND m.organization_id = v_org
     AND ur.user_id <> _target_user_id
     AND p.is_active IS TRUE;

  IF v_active_other_admins = 0 THEN
    RAISE EXCEPTION 'LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.'
      USING ERRCODE = 'check_violation';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.assert_not_last_active_admin(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_not_last_active_admin(uuid, uuid) TO service_role;

COMMENT ON FUNCTION public.assert_not_last_active_admin(uuid, uuid) IS
  'Bloquea filas admin de la empresa con FOR UPDATE y verifica que permanezca al menos otro admin activo (server-only).';

CREATE OR REPLACE FUNCTION public.assert_and_toggle_user_status(
  _target_user_id uuid,
  _organization_id uuid,
  _is_active boolean,
  _expected_updated_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_org uuid;
  v_prev_active boolean;
  v_prev_updated_at timestamptz;
  v_new_updated_at timestamptz;
  v_is_admin boolean;
  v_active_other_admins integer;
BEGIN
  IF _target_user_id IS NULL OR _is_active IS NULL THEN
    RAISE EXCEPTION 'target_user_and_status_required' USING ERRCODE = '22004';
  END IF;

  SELECT m.organization_id
    INTO v_org
    FROM public.organization_memberships m
   WHERE m.auth_user_id = _target_user_id
     AND (_organization_id IS NULL OR m.organization_id = _organization_id);

  IF _organization_id IS NOT NULL AND v_org IS NULL THEN
    RAISE EXCEPTION 'TARGET_NOT_IN_ORGANIZATION' USING ERRCODE = 'P0002';
  END IF;

  IF v_org IS NOT NULL THEN
    PERFORM set_config('app.organization_id', v_org::text, true);

    PERFORM 1
      FROM public.user_roles ur
      JOIN public.organization_memberships m
        ON m.auth_user_id = ur.user_id
      JOIN public.profiles p
        ON p.user_id = ur.user_id
     WHERE ur.role = 'admin'::public.app_role
       AND m.organization_id = v_org
     ORDER BY ur.user_id
     FOR UPDATE OF ur, m, p;
  END IF;

  SELECT p.is_active, p.updated_at
    INTO v_prev_active, v_prev_updated_at
    FROM public.profiles p
   WHERE p.user_id = _target_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF _expected_updated_at IS NOT NULL AND v_prev_updated_at IS DISTINCT FROM _expected_updated_at THEN
    RETURN jsonb_build_object(
      'status', 'superseded',
      'previous_is_active', v_prev_active,
      'is_active', v_prev_active,
      'updated_at', v_prev_updated_at
    );
  END IF;

  IF _is_active IS FALSE THEN
    SELECT EXISTS (
      SELECT 1
        FROM public.user_roles ur
       WHERE ur.user_id = _target_user_id
         AND ur.role = 'admin'::public.app_role
    ) INTO v_is_admin;

    IF v_is_admin THEN
      IF v_org IS NULL THEN
        RAISE EXCEPTION 'LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.'
          USING ERRCODE = 'check_violation';
      END IF;

      SELECT count(*)::int
        INTO v_active_other_admins
        FROM public.user_roles ur
        JOIN public.organization_memberships m
          ON m.auth_user_id = ur.user_id
        JOIN public.profiles p
          ON p.user_id = ur.user_id
       WHERE ur.role = 'admin'::public.app_role
         AND m.organization_id = v_org
         AND ur.user_id <> _target_user_id
         AND p.is_active IS TRUE;

      IF v_active_other_admins = 0 THEN
        RAISE EXCEPTION 'LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  v_new_updated_at := GREATEST(clock_timestamp(), v_prev_updated_at + interval '1 millisecond');

  UPDATE public.profiles
     SET is_active = _is_active,
         updated_at = v_new_updated_at
   WHERE user_id = _target_user_id;

  RETURN jsonb_build_object(
    'status', 'updated',
    'previous_is_active', v_prev_active,
    'is_active', _is_active,
    'updated_at', v_new_updated_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.assert_and_toggle_user_status(uuid, uuid, boolean, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_and_toggle_user_status(uuid, uuid, boolean, timestamptz) TO service_role;

COMMENT ON FUNCTION public.assert_and_toggle_user_status(uuid, uuid, boolean, timestamptz) IS
  'Verifica último admin activo con locks FOR UPDATE por empresa y aplica actualización CAS de profiles.is_active en una transacción (server-only).';

CREATE OR REPLACE FUNCTION public.guard_profiles_last_active_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_org uuid;
  v_active_other_admins integer;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.is_active IS NOT DISTINCT FROM OLD.is_active THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.user_roles ur
     WHERE ur.user_id = OLD.user_id
       AND ur.role = 'admin'::public.app_role
  ) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  SELECT m.organization_id
    INTO v_org
    FROM public.organization_memberships m
   WHERE m.auth_user_id = OLD.user_id;

  IF v_org IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  PERFORM 1
    FROM public.user_roles ur
    JOIN public.organization_memberships m
      ON m.auth_user_id = ur.user_id
    JOIN public.profiles p
      ON p.user_id = ur.user_id
   WHERE ur.role = 'admin'::public.app_role
     AND m.organization_id = v_org
   ORDER BY ur.user_id
   FOR UPDATE OF ur, m, p;

  SELECT count(*)::int
    INTO v_active_other_admins
    FROM public.user_roles ur
    JOIN public.organization_memberships m
      ON m.auth_user_id = ur.user_id
    JOIN public.profiles p
      ON p.user_id = ur.user_id
   WHERE ur.role = 'admin'::public.app_role
     AND m.organization_id = v_org
     AND ur.user_id <> OLD.user_id
     AND p.is_active IS TRUE;

  IF v_active_other_admins = 0 THEN
    RAISE EXCEPTION 'LAST_ACTIVE_ADMIN_CANNOT_BE_DEACTIVATED'
      USING HINT = 'Debe quedar al menos un administrador activo en la empresa.',
            ERRCODE = 'check_violation';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_profiles_last_active_admin() FROM PUBLIC, anon, authenticated;
