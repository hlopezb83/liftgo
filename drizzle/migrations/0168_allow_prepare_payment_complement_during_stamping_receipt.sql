-- Assertion-only portable receipt for 0167_allow_prepare_payment_complement_during_stamping.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
DECLARE
  v_sig text;
  v_def text;
BEGIN
  v_sig := 'public.prepare_payment_complement(uuid)';
  IF to_regprocedure(v_sig) IS NULL THEN
    RAISE EXCEPTION 'receipt0167: missing %', v_sig;
  END IF;
  IF has_function_privilege('anon', v_sig, 'EXECUTE') IS NOT FALSE THEN
    RAISE EXCEPTION 'receipt0167: anon must not have EXECUTE on %', v_sig;
  END IF;
  IF has_function_privilege('authenticated', v_sig, 'EXECUTE') IS NOT FALSE THEN
    RAISE EXCEPTION 'receipt0167: authenticated must not have EXECUTE on %', v_sig;
  END IF;
  IF has_function_privilege('service_role', v_sig, 'EXECUTE') IS NOT TRUE THEN
    RAISE EXCEPTION 'receipt0167: service_role must have EXECUTE on %', v_sig;
  END IF;
  v_def := pg_get_functiondef(to_regprocedure(v_sig));
  IF position('app.rep_prepare_payment_id' in v_def) = 0 THEN
    RAISE EXCEPTION 'receipt0167: % missing scoped prepare GUC', v_sig;
  END IF;

  v_sig := 'public.prevent_payment_mutation_when_rep_stamped()';
  IF to_regprocedure(v_sig) IS NULL THEN
    RAISE EXCEPTION 'receipt0167: missing %', v_sig;
  END IF;
  IF has_function_privilege('anon', v_sig, 'EXECUTE') IS NOT FALSE THEN
    RAISE EXCEPTION 'receipt0167: anon must not have EXECUTE on %', v_sig;
  END IF;
  IF has_function_privilege('authenticated', v_sig, 'EXECUTE') IS NOT FALSE THEN
    RAISE EXCEPTION 'receipt0167: authenticated must not have EXECUTE on %', v_sig;
  END IF;
  v_def := pg_get_functiondef(to_regprocedure(v_sig));
  IF position('app.rep_prepare_payment_id' in v_def) = 0 OR position('stamping' in v_def) = 0 THEN
    RAISE EXCEPTION 'receipt0167: % missing stamping/prepare GUC guard', v_sig;
  END IF;
END
$receipt$;
