-- Assertion-only portable receipt for 0157_multi_org_coverage_hardening.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'facturapi_webhook_settings'
      AND c.relforcerowsecurity IS TRUE
  ) THEN
    RAISE EXCEPTION 'receipt0157: facturapi_webhook_settings must have FORCE ROW LEVEL SECURITY';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'facturapi_webhook_settings'
      AND policyname = 'facturapi webhook settings deny clients'
      AND permissive = 'RESTRICTIVE'
  ) THEN
    RAISE EXCEPTION 'receipt0157: missing restrictive facturapi webhook settings deny clients policy';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'extension_rebill_authorizations'
      AND policyname = 'org_scope_isolation'
      AND permissive = 'RESTRICTIVE'
  ) THEN
    RAISE EXCEPTION 'receipt0157: missing restrictive org_scope_isolation policy';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid = to_regclass('public.extension_rebill_authorizations')
      AND tgname = 'trg_organization_write_context'
      AND tgisinternal IS FALSE
  ) THEN
    RAISE EXCEPTION 'receipt0157: missing trg_organization_write_context trigger';
  END IF;
END
$receipt$;
