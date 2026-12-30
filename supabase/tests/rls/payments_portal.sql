-- RLS: payments — cliente del portal solo ve pagos de SUS facturas.
-- FIX-R2-04: chequeo de BREACH fuera del handler (ver invoices.sql).
BEGIN;

\ir fixtures/active_organization.inc


INSERT INTO auth.users (id, email, created_at, updated_at) VALUES
  ('22222222-0000-4000-8000-00000000000a', 'clienteA@test.local', now(), now()),
  ('22222222-0000-4000-8000-00000000000b', 'clienteB@test.local', now(), now())
ON CONFLICT DO NOTHING;

INSERT INTO public.user_roles (user_id, role) VALUES
  ('22222222-0000-4000-8000-00000000000a', 'customer'),
  ('22222222-0000-4000-8000-00000000000b', 'customer')
ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;

INSERT INTO public.customers (id, name, user_id) VALUES
  ('22222222-0000-4000-8000-0000000000a1', 'Cliente A RLS', '22222222-0000-4000-8000-00000000000a'),
  ('22222222-0000-4000-8000-0000000000b1', 'Cliente B RLS', '22222222-0000-4000-8000-00000000000b');

INSERT INTO public.invoices (id, invoice_number, customer_id, customer_name, subtotal, tax_amount, total, status, line_items) VALUES
  ('22222222-0000-4000-8000-0000000000a2', 'FAC-RLS-A', '22222222-0000-4000-8000-0000000000a1', 'Cliente A RLS', 1000, 0, 1000, 'sent',
   '[{"description":"Renta RLS A","quantity":1,"unit_price":1000,"amount":1000}]'::jsonb),
  ('22222222-0000-4000-8000-0000000000b2', 'FAC-RLS-B', '22222222-0000-4000-8000-0000000000b1', 'Cliente B RLS', 900, 0, 900, 'sent',
   '[{"description":"Renta RLS B","quantity":1,"unit_price":900,"amount":900}]'::jsonb);

INSERT INTO public.payments (id, invoice_id, amount) VALUES
  ('22222222-0000-4000-8000-0000000000a3', '22222222-0000-4000-8000-0000000000a2', 500),
  ('22222222-0000-4000-8000-0000000000b3', '22222222-0000-4000-8000-0000000000b2', 900);


\ir fixtures/internal_memberships.inc

\ir fixtures/portal_access.inc


SET LOCAL role = 'authenticated';
SET LOCAL request.jwt.claims TO '{"sub":"22222222-0000-4000-8000-00000000000a","role":"authenticated"}';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.payments
              WHERE id = '22222222-0000-4000-8000-0000000000b3') THEN
    RAISE EXCEPTION 'RLS BREACH: cliente A ve pagos del cliente B';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.payments
                  WHERE id = '22222222-0000-4000-8000-0000000000a3') THEN
    RAISE EXCEPTION 'RLS ROTA: cliente A no ve sus propios pagos';
  END IF;

  DECLARE v_blocked boolean := false;
  BEGIN
    BEGIN
      INSERT INTO public.payments (invoice_id, amount)
      VALUES ('22222222-0000-4000-8000-0000000000a2', 1);
    EXCEPTION WHEN insufficient_privilege THEN
      v_blocked := true;
    END;
    IF NOT v_blocked THEN
      RAISE EXCEPTION 'RLS BREACH: cliente pudo registrar un pago';
    END IF;
    RAISE NOTICE 'OK: cliente no inserta pagos';
  END;
END $$;

ROLLBACK;
