-- Assertion-only portable receipt for 0165_guard_cxp_approval_status_and_stamping_rep.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
DECLARE
  v_signature text;
  v_def text;
BEGIN
  FOREACH v_signature IN ARRAY ARRAY[
    'public.approve_supplier_bill(uuid,text)',
    'public.reject_supplier_bill(uuid,text)',
    'public.request_bill_reapproval(uuid,text)'
  ] LOOP
    IF to_regprocedure(v_signature) IS NULL THEN
      RAISE EXCEPTION 'receipt0165: missing %', v_signature;
    END IF;
    IF has_function_privilege('anon', v_signature, 'EXECUTE') IS NOT FALSE THEN
      RAISE EXCEPTION 'receipt0165: anon must not have EXECUTE on %', v_signature;
    END IF;
    IF has_function_privilege('authenticated', v_signature, 'EXECUTE') IS NOT TRUE THEN
      RAISE EXCEPTION 'receipt0165: authenticated must have EXECUTE on %', v_signature;
    END IF;
    v_def := pg_get_functiondef(to_regprocedure(v_signature));
    IF position('cancelled' in v_def) = 0 OR position('paid' in v_def) = 0 THEN
      RAISE EXCEPTION 'receipt0165: % missing terminal bill status guard', v_signature;
    END IF;
  END LOOP;

  FOREACH v_signature IN ARRAY ARRAY[
    'public.prevent_payment_mutation_when_rep_stamped()',
    'public.prevent_payment_delete_when_rep_stamped()'
  ] LOOP
    IF to_regprocedure(v_signature) IS NULL THEN
      RAISE EXCEPTION 'receipt0165: missing %', v_signature;
    END IF;
    IF has_function_privilege('anon', v_signature, 'EXECUTE') IS NOT FALSE THEN
      RAISE EXCEPTION 'receipt0165: anon must not have EXECUTE on %', v_signature;
    END IF;
    IF has_function_privilege('authenticated', v_signature, 'EXECUTE') IS NOT FALSE THEN
      RAISE EXCEPTION 'receipt0165: authenticated must not have EXECUTE on %', v_signature;
    END IF;
    v_def := pg_get_functiondef(to_regprocedure(v_signature));
    IF position('stamping' in v_def) = 0 THEN
      RAISE EXCEPTION 'receipt0165: % missing stamping REP guard', v_signature;
    END IF;
  END LOOP;
END
$receipt$;