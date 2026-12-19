# Migración 0168: recibo de `prepare_payment_complement` durante `stamping`

El árbol Drizzle revisado pasa de `4f89c7fd1db46daf39c41999d23b536b778cd7cb`
a `e5107d7b9aacb18d5987cb21641b4237e41720b9`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0167_allow_prepare_payment_complement_during_stamping.sql` | `1797000000000` | `f094d9550d0214a725cefe10013d95d8396a14da40c001150d302b98bd1d47b5` |
| `0168_allow_prepare_payment_complement_during_stamping_receipt.sql` | `1797000000001` | `095c795790660ab79571cdbc3e6faf2859017242244d5e6fce72937e867492de` |

El recibo `0168` usa `DO $receipt$` (sólo aserciones, sin DDL/DML/ACL ni `PUBLIC`) y verifica:
- Existencia y ACLs de `public.prepare_payment_complement(uuid)` (`service_role` con `EXECUTE`, `anon` y `authenticated` sin `EXECUTE`) y presencia de `'app.rep_prepare_payment_id'` en `pg_get_functiondef`.
- Existencia y ACLs de `public.prevent_payment_mutation_when_rep_stamped()` (`anon` y `authenticated` sin `EXECUTE`) y presencia de `'app.rep_prepare_payment_id'` y `'stamping'` en `pg_get_functiondef`.
