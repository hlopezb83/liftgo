-- Un cobro puede recibirse antes de emitir la factura a la que se aplica.
-- Se conserva la protección existente contra fechas futuras fuera de la ventana permitida.
CREATE OR REPLACE FUNCTION public.trg_payment_date_window()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_date > public.today_mty() + 7 THEN
    RAISE EXCEPTION
      'payment_date % no puede estar más de 7 días en el futuro.',
      NEW.payment_date
      USING ERRCODE = 'raise_exception';
  END IF;
  RETURN NEW;
END;
$$;

--> statement-breakpoint

DROP TRIGGER IF EXISTS trg_payments_payment_date_window ON public.payments;

--> statement-breakpoint

CREATE TRIGGER trg_payments_payment_date_window
BEFORE INSERT OR UPDATE OF payment_date, invoice_id ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.trg_payment_date_window();
