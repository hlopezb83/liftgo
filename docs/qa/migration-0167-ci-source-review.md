# Migración 0167: permitir que `prepare_payment_complement` escriba `installment_number` y `prior_balance` durante `stamping`

El árbol Drizzle revisado pasa de `4f89c7fd1db46daf39c41999d23b536b778cd7cb`
a `e5107d7b9aacb18d5987cb21641b4237e41720b9`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0167_allow_prepare_payment_complement_during_stamping.sql` | `1797000000000` | `f094d9550d0214a725cefe10013d95d8396a14da40c001150d302b98bd1d47b5` |

La `0167` corrige el bloqueo introducido por `0165` al timbrar complementos de pago (REP):
- `claim_payment_rep_stamping` cambia `rep_cfdi_status` a `'stamping'` antes de invocar `prepare_payment_complement`, y el trigger `prevent_payment_mutation_when_rep_stamped()` bloqueaba la actualización interna de `installment_number` y `prior_balance`.
- `public.prepare_payment_complement(uuid)` ahora envuelve únicamente ese `UPDATE` con `set_config('app.rep_prepare_payment_id', p_payment_id::text, true)` y lo limpia inmediatamente después.
- `public.prevent_payment_mutation_when_rep_stamped()` sigue bloqueando incondicionalmente cualquier cambio a `amount`, `payment_date`, `currency`, `exchange_rate`, `payment_form_sat` e `invoice_id` mientras `rep_cfdi_status IN ('stamped', 'stamping')`, y cualquier cambio a `installment_number`/`prior_balance` cuando `'stamped'` o sin la GUC acotada al propio `OLD.id::text` cuando `'stamping'`.
- Conserva intactas las ACLs (`service_role` con `EXECUTE` en `prepare_payment_complement`; `PUBLIC`, `anon` y `authenticated` sin `EXECUTE` en ambas funciones).
