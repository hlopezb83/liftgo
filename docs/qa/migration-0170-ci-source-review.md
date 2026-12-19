# Migración 0170: recibo de `guard_credit_note_delete` durante `stamping`

El árbol Drizzle revisado pasa de `e5107d7b9aacb18d5987cb21641b4237e41720b9`
a `b6540d839dd2e906d5a9b8a945c24fddb517addf`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0169_guard_credit_note_delete_during_stamping.sql` | `1797100000000` | `b06004739219b28c00d1bbb3aa2bbe5965dfcdbf084899635ff4374e861d3fb7` |
| `0170_guard_credit_note_delete_during_stamping_receipt.sql` | `1797100000001` | `a88baef4fea305da5faa93cd900b6da3b36699c308ea0f2fb48991202e71120b` |

El recibo `0170` usa `DO $receipt$` (sólo aserciones, sin DDL/DML/ACL ni `PUBLIC`) y verifica:
- Existencia y ACLs de `public.guard_credit_note_delete()` (`anon` y `authenticated` sin `EXECUTE`) y presencia de `'stamping'` en `pg_get_functiondef`.
