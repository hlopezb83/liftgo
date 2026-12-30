-- RLS: quotes (portal read)
-- Guard: cliente A NO ve cotizaciones de cliente B.
BEGIN;

\ir fixtures/active_organization.inc


INSERT INTO auth.users (id, email, created_at, updated_at)
VALUES
  ('a1111111-1111-4111-8111-111111111111', 'a@test.local', now(), now()),
  ('b2222222-2222-4222-8222-222222222222', 'b@test.local', now(), now())
ON CONFLICT DO NOTHING;

-- Las cuentas creadas sin app_metadata no reciben perfil/rol del trigger 0055.
-- Preparar aquí cuentas de portal reales antes de comprobar la lectura RLS.
INSERT INTO public.profiles (user_id, full_name, is_active) VALUES
  ('a1111111-1111-4111-8111-111111111111', 'Portal A', true),
  ('b2222222-2222-4222-8222-222222222222', 'Portal B', true)
ON CONFLICT (user_id) DO UPDATE SET is_active = true;

INSERT INTO public.user_roles (user_id, role) VALUES
  ('a1111111-1111-4111-8111-111111111111', 'customer'),
  ('b2222222-2222-4222-8222-222222222222', 'customer')
ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;

INSERT INTO public.customers (id, name, user_id) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'A', 'a1111111-1111-4111-8111-111111111111'),
  ('c2222222-2222-4222-8222-222222222222', 'B', 'b2222222-2222-4222-8222-222222222222')
ON CONFLICT DO NOTHING;

INSERT INTO public.quotes (id, customer_id, quote_number, status, total, subtotal, tax_amount)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111', 'COT-A-1', 'draft', 100, 100, 0),
  ('22222222-2222-4222-8222-222222222222', 'c2222222-2222-4222-8222-222222222222', 'COT-B-1', 'draft', 100, 100, 0)
ON CONFLICT DO NOTHING;


\ir fixtures/internal_memberships.inc

\ir fixtures/portal_access.inc


SET LOCAL role = 'authenticated';
SET LOCAL request.jwt.claims TO '{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}';

DO $$
DECLARE
  visible_count INT;
BEGIN
  SELECT COUNT(*) INTO visible_count FROM public.quotes
   WHERE id IN ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
  IF visible_count <> 1 THEN
    RAISE EXCEPTION 'RLS BREACH: user A ve % cotizaciones (esperado 1)', visible_count;
  END IF;
END $$;

ROLLBACK;
