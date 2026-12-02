-- Creación atómica de cliente con vínculo opcional a prospecto.
-- SECURITY INVOKER conserva RLS y permisos del usuario autenticado; si falla
-- el UPDATE en prospects, PostgreSQL revierte el INSERT en customers.
CREATE OR REPLACE FUNCTION public.create_customer_with_prospect_link(
  p_customer jsonb,
  p_prospect_id uuid DEFAULT NULL
)
RETURNS public.customers
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_customer public.customers;
  v_linked_id uuid;
BEGIN
  INSERT INTO public.customers (
    name, company, contact_person, email, phone, address, billing_address,
    tax_id, tax_rate, notes, rfc, razon_social, regimen_fiscal, uso_cfdi,
    domicilio_fiscal_cp, representante_legal, website
  )
  VALUES (
    p_customer->>'name',
    p_customer->>'company',
    p_customer->>'contact_person',
    p_customer->>'email',
    p_customer->>'phone',
    p_customer->>'address',
    p_customer->>'billing_address',
    p_customer->>'tax_id',
    COALESCE((p_customer->>'tax_rate')::numeric, 16),
    p_customer->>'notes',
    p_customer->>'rfc',
    p_customer->>'razon_social',
    p_customer->>'regimen_fiscal',
    p_customer->>'uso_cfdi',
    p_customer->>'domicilio_fiscal_cp',
    p_customer->>'representante_legal',
    p_customer->>'website'
  )
  RETURNING * INTO v_customer;

  IF p_prospect_id IS NOT NULL THEN
    UPDATE public.prospects
    SET customer_id = v_customer.id
    WHERE id = p_prospect_id
    RETURNING id INTO v_linked_id;

    IF v_linked_id IS NULL THEN
      RAISE EXCEPTION 'No se pudo vincular el prospecto al cliente'
        USING ERRCODE = 'P0002';
    END IF;
  END IF;

  RETURN v_customer;
END;
$$;

--> statement-breakpoint

REVOKE ALL ON FUNCTION public.create_customer_with_prospect_link(jsonb, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_customer_with_prospect_link(jsonb, uuid)
  TO authenticated;
