-- Assertion-only portable receipt for 0163_atomic_user_status_last_admin_lock.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
DECLARE
  v_signature text;
  v_role text;
BEGIN
  FOREACH v_signature IN ARRAY ARRAY[
    'public.assert_not_last_active_admin(uuid,uuid)',
    'public.assert_and_toggle_user_status(uuid,uuid,boolean,timestamptz)',
    'public.guard_profiles_last_active_admin()'
  ] LOOP
    IF to_regprocedure(v_signature) IS NULL THEN
      RAISE EXCEPTION 'receipt0163: missing %', v_signature;
    END IF;

    FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF has_function_privilege(v_role, v_signature, 'EXECUTE') IS NOT FALSE THEN
        RAISE EXCEPTION 'receipt0163: % must not have EXECUTE on %', v_role, v_signature;
      END IF;
    END LOOP;
  END LOOP;

  FOREACH v_signature IN ARRAY ARRAY[
    'public.assert_not_last_active_admin(uuid,uuid)',
    'public.assert_and_toggle_user_status(uuid,uuid,boolean,timestamptz)'
  ] LOOP
    IF has_function_privilege('service_role', v_signature, 'EXECUTE') IS NOT TRUE THEN
      RAISE EXCEPTION 'receipt0163: service_role must have EXECUTE on %', v_signature;
    END IF;
  END LOOP;
END
$receipt$;