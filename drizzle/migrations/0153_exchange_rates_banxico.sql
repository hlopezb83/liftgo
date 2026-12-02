-- Tipos de cambio oficiales Banxico (serie SF60653 · FIX/DOF) para
-- facturación recurrente en divisa extranjera y consulta operativa.
CREATE TABLE public.exchange_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_id text NOT NULL,
  currency text NOT NULL,
  rate_date date NOT NULL,
  rate numeric(12, 6) NOT NULL CHECK (rate > 0 AND rate <> 1),
  source text NOT NULL DEFAULT 'banxico',
  fetched_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (series_id, rate_date)
);

--> statement-breakpoint

CREATE INDEX idx_exchange_rates_lookup
  ON public.exchange_rates (currency, series_id, rate_date DESC);

--> statement-breakpoint

GRANT SELECT ON public.exchange_rates TO authenticated;
GRANT ALL ON public.exchange_rates TO service_role;

--> statement-breakpoint

ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;

--> statement-breakpoint

CREATE POLICY exchange_rates_authenticated_read
  ON public.exchange_rates
  FOR SELECT TO authenticated
  USING (true);

--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.get_effective_exchange_rate(
  p_currency text,
  p_date date DEFAULT current_date,
  p_series_id text DEFAULT 'SF60653'
)
RETURNS TABLE (
  series_id text,
  currency text,
  rate_date date,
  rate numeric,
  source text,
  fetched_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    er.series_id,
    er.currency,
    er.rate_date,
    er.rate,
    er.source,
    er.fetched_at
  FROM public.exchange_rates AS er
  WHERE er.currency = upper(trim(p_currency))
    AND er.series_id = p_series_id
    AND er.rate_date <= p_date
  ORDER BY er.rate_date DESC
  LIMIT 1;
$$;

--> statement-breakpoint

GRANT EXECUTE ON FUNCTION public.get_effective_exchange_rate(text, date, text)
  TO authenticated, service_role;
