-- Assertion-only portable receipt for 0159_disable_qa_fx6_preview_fn.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
DECLARE
  v_role text;
BEGIN
  IF to_regprocedure('public.qa_fx6_elogistix_test_key_is_exclusive()') IS NULL THEN
    RAISE EXCEPTION 'receipt0159: missing qa_fx6_elogistix_test_key_is_exclusive()';
  END IF;

  IF public.qa_fx6_elogistix_test_key_is_exclusive() IS NOT FALSE THEN
    RAISE EXCEPTION 'receipt0159: qa_fx6_elogistix_test_key_is_exclusive() must return false';
  END IF;

  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF has_function_privilege(
      v_role,
      'public.qa_fx6_elogistix_test_key_is_exclusive()',
      'EXECUTE'
    ) THEN
      RAISE EXCEPTION 'receipt0159: % must not have EXECUTE on qa_fx6_elogistix_test_key_is_exclusive()', v_role;
    END IF;
  END LOOP;
END
$receipt$;