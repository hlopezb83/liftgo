# Migración 0166: recibo de guardas CXP y REP en `stamping`

El árbol Drizzle revisado pasa de `955f814b077a4817588982b165a7cdedd98979d4`
a `4f89c7fd1db46daf39c41999d23b536b778cd7cb`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0165_guard_cxp_approval_status_and_stamping_rep.sql` | `1796900000000` | `5fe4a6d9dbfb00322c72170a5bac730bafe0dfa5cb68635179f0f7bc6471b04c` |
| `0166_guard_cxp_approval_status_and_stamping_rep_receipt.sql` | `1796900000001` | `b0f5ceab7e4cf1c519e14a92db4796b4eee2069c345d7b1fd297554df6f8176e` |

El recibo `0166` usa `DO $receipt$` (sólo aserciones, sin DDL/DML/ACL ni `PUBLIC`) y verifica:
- Existencia y ACLs de las 3 RPCs CXP (`authenticated` con `EXECUTE`, `anon` sin `EXECUTE`) y presencia de los estados `'cancelled'` y `'paid'` en `pg_get_functiondef`.
- Existencia y ACLs de ambas funciones trigger de pagos (`anon` y `authenticated` sin `EXECUTE`) y presencia de `'stamping'` en `pg_get_functiondef`.
