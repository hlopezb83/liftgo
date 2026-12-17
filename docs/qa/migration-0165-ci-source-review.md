# Migración 0165: guardas CXP para facturas pagadas/canceladas y pagos con REP en `stamping`

El árbol Drizzle revisado pasa de `955f814b077a4817588982b165a7cdedd98979d4`
a `4f89c7fd1db46daf39c41999d23b536b778cd7cb`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0165_guard_cxp_approval_status_and_stamping_rep.sql` | `1796900000000` | `5fe4a6d9dbfb00322c72170a5bac730bafe0dfa5cb68635179f0f7bc6471b04c` |

La `0165` endurece:
- `public.approve_supplier_bill(uuid, text)`, `public.reject_supplier_bill(uuid, text)` y `public.request_bill_reapproval(uuid, text)` para rechazar con `check_violation` cualquier factura de proveedor con `status IN ('cancelled', 'paid')`, conservando todos los checks de rol, empresa, segregación de funciones, `FOR UPDATE`, bitácora y ACLs (`authenticated`, `service_role`; revocado de `PUBLIC`, `anon`).
- `public.prevent_payment_mutation_when_rep_stamped()` y `public.prevent_payment_delete_when_rep_stamped()` para bloquear ediciones fiscales o borrado también cuando `OLD.rep_cfdi_status = 'stamping'` (además de `'stamped'`), revocando `EXECUTE` de `PUBLIC`, `anon` y `authenticated`.
