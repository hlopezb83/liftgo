-- Assertion-only receipt for 0153_exchange_rates_banxico.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
BEGIN
  IF to_regclass('public.exchange_rates') IS NULL THEN
    RAISE EXCEPTION 'receipt0153: missing public.exchange_rates';
  END IF;

  IF (SELECT c.relrowsecurity FROM pg_catalog.pg_class c
      WHERE c.oid = to_regclass('public.exchange_rates')) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'receipt0153: row level security is not enabled on public.exchange_rates';
  END IF;

  IF to_regprocedure('public.get_effective_exchange_rate(text,date,text)') IS NULL THEN
    RAISE EXCEPTION 'receipt0153: missing public.get_effective_exchange_rate(text,date,text)';
  END IF;

  IF NOT has_function_privilege('authenticated',
       'public.get_effective_exchange_rate(text,date,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'receipt0153: authenticated cannot execute get_effective_exchange_rate';
  END IF;

  IF NOT has_function_privilege('service_role',
       'public.get_effective_exchange_rate(text,date,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'receipt0153: service_role cannot execute get_effective_exchange_rate';
  END IF;
END
$receipt$;