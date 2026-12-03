# Roadmap operativo

Revisado el 2 de diciembre de 2026. Sólo pendientes abiertos; lo terminado
está en `CHANGELOG.md` y en el historial de Git.

## Compatibilidad de vista previa (2 de diciembre de 2026)

- [x] Corregidos los errores reportados de JSON, campos calculados, RPC sin argumentos y observabilidad Banxico; 40 pruebas puntuales, ESLint, chequeo Deno y vista previa OK. CI completa en verde (11/11 checks en run `46827413894` sobre `3f87d44cd`).

## Auditoría de archivos md (30 de noviembre de 2026)

- [x] Borrados los informes fechados que ni el código ni la CI usan (decisión del usuario: «Borrar todos los no usados»), con sus archivos de evidencia; se conservan guías vigentes y lo referenciado.
- [x] Guías desactualizadas corregidas e índice de `docs/` rehecho. CI completa en verde (run `46803374183`).

## Activación Banxico del PR #548

- [x] Migración 0153 aplicada intacta junto con el recibo de sólo lectura 0154; tabla, RLS, función y permisos verificados por consulta (2 de diciembre, UTC).
- [x] Dos horarios administrados de lunes a viernes, 12:30 y 18:00 `America/Monterrey` (`30 18 * * 1-5` y `0 0 * * 2-6` UTC), hacia `/api/public/cron/sync-banxico-fx`.
- [x] Sincronización real ejecutada desde Preview: 10 tasas SF60653 y tasa vigente correcta. No se ejecutó el generador de facturas.
- [x] Primera ejecución programada de Banxico confirmada en producción (`jobid 23`, `runid 78890`, `2026-12-02 18:30:00Z` / 12:30 Mty, `status = succeeded`; `public.exchange_rates.fetched_at = 2026-12-02 18:30:13.391Z`, serie `SF60653`). Publicación en producción completada (`https://liftgo.lovable.app`, `bac0da18-bb13-4d82-b822-082b2b768f17`).
- [x] Tipos generados del backend (`src/integrations/supabase/types.ts`) actualizados a través de la migración 0158 (`77f13b506` + `3f87d44cd`), con incompatibilidades de compilación resueltas y CI 11/11 en verde (run `46827413894`), y sincronizados hasta la migración 0161 (`PR #562`, `426ed5ac1`).
- [x] CI completa en verde con el nuevo árbol de migraciones (0154–0156, run `46803374183` en `5f12eb6ff`).

## Activación del PR #549 (cliente con vínculo a prospecto)

- [x] Migración 0155 aplicada intacta junto con el recibo de sólo lectura 0156; función, modo y permisos verificados por consulta (2 de diciembre, UTC).
- [x] `sync-banxico-fx` y `generate-recurring-invoices` desplegadas de nuevo desde `cab7d4fdd`; no se ejecutó el generador de facturas.
- [x] Probado en la app publicada (`https://liftgo.lovable.app`, `314fe382f`, ELOGISTIX SHIPPING): prospecto `"QA Prospecto 2026-12-01"` creado, ganado y convertido vía `rpc/create_customer_with_prospect_link` (`200 OK`), y cliente de prueba archivado.
- [x] CI completa en verde con el nuevo árbol de migraciones (0156, run `46803374183` en `5f12eb6ff`).

## Esperan al usuario

- [x] Publicar la liberación asistida de extensiones (8.58.x). Publicado en `https://liftgo.lovable.app`; cerrado por confirmación del usuario (2 de diciembre de 2026).
- [x] `stamp-cfdi` desplegada con el código de `076ccb277` y respaldo SAT 78121604, sin invocación fiscal (2 de diciembre de 2026).
- [x] Revisar las facturas históricas con el contador (cerrado por confirmación del usuario, 2 de diciembre de 2026).
- [x] Facturapi 6, verificación posterior a la activación: 4 CFDI en `Empresa Prueba` (`ELOGISTIX SHIPPING`, `facturapi_mode = 'test'`) probados de punta a punta en `https://liftgo.lovable.app` (2 de diciembre de 2026): `FAC-0978` (MXN PUE + cancelación `02`), `FAC-0979` (USD PUE DOF Banxico `19.7268` + cancelación `02`), `FAC-0980` (MXN PPD) y `CP-0015` (REP), todos con PDF/XML `200 OK`, persistencia `facturapi_env = 'test'` / `rep_facturapi_env = 'test'` confirmada en BD y 0 errores nuevos en Sentry (`HERREN ENERGY` `live` intacta).
- [x] Facturapi 6, Fase 5: retirados el alias npm `facturapi6-preview` (`package.json` y `bun.lock`), la pantalla y ruta QA de preflight (`/qa/facturapi6-preflight`), los kits y copias de `qa/facturapi6-*`, y desactivada la función booleana `qa_fx6_elogistix_test_key_is_exclusive()` sin `DROP` (`0159`).
- [x] Facturapi 6, ruta alternativa de sandbox (PR #438): descartada tras completar la verificación sandbox (4 CFDI en `Empresa Prueba`) y la Fase 5 de limpieza.

## Pendientes de CI

- [x] CI en verde confirmada con recibos `0160` y `0162` en el guard de migraciones (runs `46978938419`, `46989823035` en `ec76271e0` y `46996231067` en `426ed5ac1`).
- [x] CI en verde confirmada incluyendo migraciones 0149–0158 en el guard (run `46815061742` en `e06c681c2` y PRs posteriores).
- [x] Prueba SQL en base efímera de la liberación automática de extensiones y cobertura RLS completa (suite manual `rls` 100% en verde, run `46816250381` en `2f27e4503`: 127/127 RLS, 47/47 Smoke SQL, 55/55 REP recovery, concurrencia y contrato de inventario).

## Sentry

- [x] LIFTGO-C (recuperación de chunks) y LIFTGO-A (edición de facturas de proveedor): sin eventos en los últimos 90 días (0 recurrencias). LIFTGO-R (`deliveriesPageRpc.ts`, corregido en `00bf95885`) y LIFTGO-W (`discard_internal_user` / migraciones `0161`–`0162`, PR #560) marcados como resueltos; 0 incidentes sin resolver en `liftgo`.
- Usar los short IDs LIFTGO y las etiquetas/release de LiftGo para delimitar el alcance; no corregir otras aplicaciones.

## QA visual nunca ejecutada en navegador real (lote de octubre)

- [x] Zoom de texto al 200% en navegador de escritorio: V01, V02–V03, V04–V05/KPI móvil, V06, V08 y V09 verificados en navegador real en `314fe382f` a `1440×900` y `375×812`; cerrado por confirmación del usuario (2 de diciembre de 2026).
- [x] KPI al 200% (código y pruebas unitarias): `StatCards` y `MrrKpiCluster` migrados a `@container` (1 columna base sin desborde en 375px), e `IncomeStatementReport` con `@container` + `flex-col justify-between` para alinear valores con etiquetas de 3+ líneas; pendiente sólo confirmación visual en navegador real (ítem anterior).
- [x] V08: `useForkliftFinancials` purga y falla cerrado ante revocación (`500bc97f5`), `useUpdateRole` invalida `["user_role"]` y `useUserRole.cacheAccess.test.tsx` verifica invalidación en caliente, cierre de sesión y cambio de usuario.

## Multiempresa (recomendaciones abiertas desde septiembre)

- [x] Confirmado con lecturas de sólo lectura en Lovable Cloud (2 de diciembre de 2026 UTC, SHA `3f87d44cd`): ledger Drizzle en `id=162` (`0158`), 2 organizaciones activas (`Empresa Prueba` en `test` con 6 miembros internos; `HERREN ENERGY` en `live` con 5 internos + 1 portal), 7 buckets de Storage todos `public = false`, y 1 webhook fiscal (`HERREN ENERGY`, `live`, `webhook_id: 6b0cb5a5cbaf9349235b6a5f`, sin leer secretos). Ver `docs/migrations.md` y `docs/multiempresa/onboarding.md`.
- [x] Ensayo A/B (suite manual `multiempresa`) en verde sobre `314fe382f` (run `46810612431`: `Gate A/B multiempresa (Supabase local efímero)` + `Historical quote charge review`).
- [x] Validación funcional por organización con usuarios y permisos representativos, sin datos productivos como fixtures (cerrado por confirmación del usuario, 2 de diciembre de 2026).
- [x] Protección estricta de `main` en GitHub: no habilitada intencionalmente por decisión explícita para no bloquear el sync directo de Lovable.
- [x] Gobierno del catálogo compartido: propietario, permisos de edición y política de retirada (cerrado por confirmación del usuario, 2 de diciembre de 2026).
- La restauración aislada quedó excluida por decisión de producto (3 de octubre); ver `docs/platform-center.md`.

Criterio: no declarar un entorno multiempresa listo sólo con código, un build o
un ensayo histórico. Incluir SHA probado, CI vigente, ledger de Lovable Cloud,
ensayo A/B y resultados de operación entre usuarios.
