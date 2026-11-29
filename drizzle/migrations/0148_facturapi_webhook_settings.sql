CREATE TABLE public.facturapi_webhook_settings (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('test', 'live')),
  facturapi_organization_id text NOT NULL CHECK (length(facturapi_organization_id) BETWEEN 1 AND 128),
  webhook_id text NOT NULL CHECK (length(webhook_id) BETWEEN 1 AND 128),
  signing_secret text NOT NULL CHECK (length(signing_secret) BETWEEN 1 AND 1024),
  PRIMARY KEY (organization_id, mode),
  UNIQUE (facturapi_organization_id, mode)
);

ALTER TABLE public.facturapi_webhook_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.facturapi_webhook_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.facturapi_webhook_settings TO service_role;
CREATE POLICY facturapi_webhook_settings_service
  ON public.facturapi_webhook_settings FOR ALL TO service_role
  USING (true) WITH CHECK (true);

ALTER TABLE public.credit_notes
  ADD COLUMN facturapi_env text CHECK (facturapi_env IN ('test', 'live'));

ALTER TABLE public.payments
  ADD COLUMN rep_facturapi_env text CHECK (rep_facturapi_env IN ('test', 'live'));

COMMENT ON COLUMN public.credit_notes.facturapi_env IS
  'Facturapi environment bound to the issuance of this credit note. NULL when unverified.';
COMMENT ON COLUMN public.payments.rep_facturapi_env IS
  'Facturapi environment bound to the issuance of this REP. NULL when unverified.';


-- These values are PAC provenance. A browser may edit a draft or record a
-- payment but cannot choose the historical key used for a fiscal operation.
CREATE FUNCTION public.guard_facturapi_document_environment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_before text;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    v_before := to_jsonb(OLD) ->> TG_ARGV[0];
  END IF;
  IF (to_jsonb(NEW) ->> TG_ARGV[0]) IS DISTINCT FROM v_before THEN
    RAISE EXCEPTION 'El ambiente fiscal sólo se fija durante el procesamiento del CFDI.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_facturapi_document_environment()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_invoice_facturapi_env
  BEFORE INSERT OR UPDATE OF facturapi_env ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.guard_facturapi_document_environment('facturapi_env');
CREATE TRIGGER trg_guard_credit_note_facturapi_env
  BEFORE INSERT OR UPDATE OF facturapi_env ON public.credit_notes
  FOR EACH ROW EXECUTE FUNCTION public.guard_facturapi_document_environment('facturapi_env');
CREATE TRIGGER trg_guard_rep_facturapi_env
  BEFORE INSERT OR UPDATE OF rep_facturapi_env ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.guard_facturapi_document_environment('rep_facturapi_env');
