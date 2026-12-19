# Migración 0169: bloquear `DELETE` de notas de crédito durante `stamping`

El árbol Drizzle revisado pasa de `e5107d7b9aacb18d5987cb21641b4237e41720b9`
a `b6540d839dd2e906d5a9b8a945c24fddb517addf`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0169_guard_credit_note_delete_during_stamping.sql` | `1797100000000` | `b06004739219b28c00d1bbb3aa2bbe5965dfcdbf084899635ff4374e861d3fb7` |

La `0169` alinea `public.guard_credit_note_delete()` con la guarda de `payments`:
- Añade `'stamping'` a la validación `OLD.cfdi_status IN ('stamping','stamped','cancelled')` para impedir el borrado mientras el PAC procesa el CFDI de egreso.
- Mantiene intacto el bypass para `service_role` / `auth.uid() IS NULL` y revoca `EXECUTE` de `PUBLIC`, `anon` y `authenticated`.
