-- Assertion-only portable receipt for 0169_guard_credit_note_delete_during_stamping.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
DECLARE
  v_sig text;
  v_def text;
BEGIN
  v_sig := 'public.guard_credit_note_delete()';
  IF to_regprocedure(v_sig) IS NULL THEN
    RAISE EXCEPTION 'receipt0169: missing %', v_sig;
  END IF;
  IF has_function_privilege('anon', v_sig, 'EXECUTE') IS NOT FALSE THEN
    RAISE EXCEPTION 'receipt0169: anon must not have EXECUTE on %', v_sig;
  END IF;
  IF has_function_privilege('authenticated', v_sig, 'EXECUTE') IS NOT FALSE THEN
    RAISE EXCEPTION 'receipt0169: authenticated must not have EXECUTE on %', v_sig;
  END IF;
  v_def := pg_get_functiondef(to_regprocedure(v_sig));
  IF position('stamping' in v_def) = 0 THEN
    RAISE EXCEPTION 'receipt0169: % missing stamping delete guard', v_sig;
  END IF;
END
$receipt$;
