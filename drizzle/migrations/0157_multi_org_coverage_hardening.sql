-- Hardening multiempresa sobre tablas recientes (0148 y 0151) para cerrar
-- los 5 hallazgos detectados por supabase/tests/rls/multi_org_scope_coverage.sql.

ALTER TABLE public.facturapi_webhook_settings FORCE ROW LEVEL SECURITY;

--> statement-breakpoint

CREATE POLICY "facturapi webhook settings deny clients"
  ON public.facturapi_webhook_settings
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

--> statement-breakpoint

CREATE POLICY org_scope_isolation
  ON public.extension_rebill_authorizations
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (public.organization_scope_matches(organization_id))
  WITH CHECK (public.organization_scope_matches(organization_id));

--> statement-breakpoint

CREATE TRIGGER trg_organization_write_context
  BEFORE INSERT OR UPDATE ON public.extension_rebill_authorizations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_organization_write_context();
