-- Facturapi 6 Fase 5: desactiva la función booleana temporal de preflight sin DROP.
CREATE OR REPLACE FUNCTION public.qa_fx6_elogistix_test_key_is_exclusive()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT false;
$function$;

--> statement-breakpoint

REVOKE ALL ON FUNCTION public.qa_fx6_elogistix_test_key_is_exclusive()
  FROM PUBLIC, anon, authenticated, service_role;
