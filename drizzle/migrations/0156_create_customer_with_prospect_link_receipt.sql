-- Assertion-only receipt for 0155_create_customer_with_prospect_link.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
BEGIN
  IF to_regprocedure('public.create_customer_with_prospect_link(jsonb,uuid)') IS NULL THEN
    RAISE EXCEPTION 'receipt0155: missing public.create_customer_with_prospect_link(jsonb,uuid)';
  END IF;

  IF (SELECT p.prosecdef FROM pg_catalog.pg_proc p
      WHERE p.oid = to_regprocedure('public.create_customer_with_prospect_link(jsonb,uuid)'))
     IS NOT DISTINCT FROM true THEN
    RAISE EXCEPTION 'receipt0155: create_customer_with_prospect_link is not SECURITY INVOKER';
  END IF;

  IF NOT has_function_privilege('authenticated',
       'public.create_customer_with_prospect_link(jsonb,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'receipt0155: authenticated cannot execute create_customer_with_prospect_link';
  END IF;

  IF has_function_privilege('anon',
       'public.create_customer_with_prospect_link(jsonb,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'receipt0155: anon can execute create_customer_with_prospect_link';
  END IF;
END
$receipt$;