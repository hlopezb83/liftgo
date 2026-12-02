# Migración 0155: creación atómica de cliente con vínculo a prospecto

El árbol Drizzle revisado pasa de
`d3a3142232e532a1f276d2a485b118c06a69569d` a
`8fe30b613fd01dae664aff0925dc863671cf0561`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta agrega únicamente la migración `0155_create_customer_with_prospect_link.sql`
y su entrada de journal (`idx: 155`, `version: "7"`, `breakpoints: true`).
Todos los archivos SQL, entradas y snapshots previos permanecen intactos.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0155_create_customer_with_prospect_link.sql` | `1796250000000` | `dc402ecc68ed87720df95b40444090f74f6e0996969e8eb9a6f4b945585dd611` |

La función `public.create_customer_with_prospect_link(jsonb, uuid)` se define
con `SECURITY INVOKER` y `SET search_path = public`, con `EXECUTE` exclusivo
para `authenticated` (revocado a `PUBLIC` y `anon`). Al ejecutarse dentro de
una sola transacción SQL bajo las políticas RLS del usuario autenticado, un
fallo al vincular `public.prospects` revierte automáticamente el `INSERT` en
`public.customers` sin requerir compensación cliente ni `soft_delete_customer`.
No ejecuta DML de negocio, HTTP ni crons durante la instalación.
