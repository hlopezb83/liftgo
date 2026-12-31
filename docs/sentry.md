# Monitoreo sencillo de LiftGo con Sentry

## Alcance

LiftGo usa Sentry para registrar errores del navegador y del servidor
TanStack Start/Nitro. Los SDK de React, Cloudflare, Deno y los plugins de build
están fijados en 11.30.0.

El perfil no instala la integración de rendimiento del router, no envía trazas
y no activa Replay. La variable antigua `VITE_SENTRY_REPLAY` no tiene efecto.
Se retiraron el módulo opcional de Replay y su dependencia directa; el SDK puede
mantener paquetes de Replay como dependencias transitivas, sin activarlos.

Las 22/22 Edge Functions activas de Lovable Cloud están instrumentadas con el
wrapper compartido `supabase/functions/_shared/edgeSentry.ts` (`wrapEdgeFunction`),
incluyendo `parse-csf` y `facturapi-webhook`. Los fallos internos de tareas
programadas se complementan con los logs nativos de Lovable Cloud y la ruta de
cron `/api/public/cron/sync-banxico-fx` (que también captura respuestas 5xx de
autenticación mal configurada o del disparo hacia Cloud).

## Captura y contexto

- `src/client.ts` importa `instrument-client.ts` antes de hidratar el ERP.
  `package.sideEffects` conserva el módulo de inicialización.
- El cliente se inicializa una sola vez en producción. Pruebas y desarrollo
  permanecen apagados; `VITE_SENTRY_FORCE=1` permite una prueba local deliberada.
  Un `VITE_SENTRY_DSN` explícitamente vacío lo desactiva.
- `release` usa `liftgo@<public/version.json>`. Ruta, flujo y espacio de trabajo
  se sincronizan en la raíz común de ERP, Plataforma y portal, sin tracing.
- `notifyError` registra incidentes técnicos mediante el capturador central.
  Validaciones, conflictos de negocio y warnings conservan su diagnóstico local.
  Los toasts mantienen error original, JSON copiable y detalles si falla Sentry.
  Cuando hay `requestId`, se adjunta como tag `request_id` para correlacionar el
  reporte de soporte con el evento de Sentry y `sentryEventId` en el reporte.
- No se manda a Sentry el reporte JSON completo, formulario ni respuesta cruda.
  Los filtros conocidos de ResizeObserver no ocultan fallos de chunks. Una
  versión obsoleta que la app recupera recargándose sola no se envía; si la
  guarda de recargas se agota, el fallo persistente sí se reporta.
- Una falla de red con el navegador sin conexión (`navigator.onLine === false`)
  no se envía; con conexión, la falla de red sí se reporta.
- Para las consultas observadas en Cuentas por pagar, `db.operation` identifica
  la lectura, `operation.status` conserva el estado HTTP y `auth.session_state`
  describe la sesión local al iniciar la consulta. `session_present` indica
  que el SDK tenía una sesión local. El estado HTTP describe la respuesta del servidor.

## Privacidad y separación empresarial

`dataCollection` desactiva datos automáticos de usuario, cookies, cabeceras,
cuerpos, filtros de URL, consultas, variables y entradas/salidas AI.
En SDK 11 no se usa la opción antigua `sendDefaultPii`.

Sólo se agrega ID de actor, empresa verificada, rol y espacio de trabajo.
No agregar nombre empresarial, RFC, correo ni claves fiscales. Cambiar de usuario
o empresa limpia breadcrumbs/contexto; cerrar sesión retira la identidad.
Las revisiones evitan que una limpieza tardía del espacio anterior borre la
identidad nueva. Plataforma no hereda una empresa del ERP.

`beforeSend` sanea errores; console y breadcrumbs de interacción se omiten.
Logs y métricas se descartan. El filtro de spans se conserva como defensa
si otro consumidor los genera, aunque el perfil de producción no los envía.

## Servidor

`@sentry/cloudflare` usa la API pública `wrapRequestHandler` y
AsyncLocalStorage. Nitro administra el worker; no agregar otro plugin
de Cloudflare, instrucciones Node `--import` ni un segundo servidor.

Cada solicitud tiene un scope independiente. Los guards agregan identidad sólo
después de verificarla, sin consultas adicionales ni confiar en headers/input
(incluyendo `validateSupplierRepFn`, `getIssuerBranding`,
`getOrganizationContext`, `getPlatformAccessFn`, `getPlatformOperatorStatusFn`
y `getPlatformSessionFn`, separando `workspace: "platform"` sin empresa de
`workspace: "organization"`). Se capturan SSR y server functions sin cambiar
sus respuestas, repetir mutaciones ni sustituir errores originales. Los errores
`{ error }` devueltos por Supabase en flujos auxiliares o de compensación
(`generateLink`, revocación de sesiones, limpiezas, actividad y carga de PDF)
se reportan explícitamente con `captureServerError`, los errores inesperados de
Auth/BD no se silencian como 400/409 esperados y `HttpError` preserva `cause`
para diagnósticos 5xx (siempre saneado por `scrubServerEvent`). Rechazos
esperados 4xx quedan fuera.

`/api/sentry-tunnel` lee el cuerpo en streaming con límite estricto de 256 KiB
(incluso sin `Content-Length`) y aplica un timeout de 5 s al reenvío. La respuesta
conserva `Retry-After` y `X-Sentry-Rate-Limits` para que el SDK respete la pausa
de cada categoría, incluso cuando Sentry devuelve HTTP 200.

El servidor acepta `SENTRY_DSN` del runtime y conserva el fallback público
del cliente; un DSN vacío lo desactiva. Usa `waitUntil` cuando existe y un
presupuesto acotado de 750 ms en el runtime fetch-only. La entrega es de mejor
esfuerzo; un fallo del transporte no debe bloquear la operación.

## Edge Functions de Cloud (22/22 instrumentadas)

Las 22/22 Edge Functions activas usan `wrapEdgeFunction` y `@sentry/deno`, declarado
como módulo ESM de `@sentry/deno@11.30.0` en `supabase/functions/deno.json`.
La opción `target=denonext&bundle` evita incluir las herramientas de compilación
de Sentry dentro de cada función. `deno.lock` fija por SHA-256 tanto el punto
de entrada como el módulo empaquetado. El SDK 11 requiere Deno >=2.8.3.
CI usa Deno 2.9.10, pero
eso no acredita la versión del runtime de Cloud (la observación histórica fue
Deno 2.1.4 y no se ha vuelto a verificar). Dependabot sigue excluyendo
actualizaciones automáticas de SDK Deno >=11. Véase
[CI](./ci.md#dependencias-de-funciones-cloud).
La entrada desplegada registró en su momento `liftgo.edge.sentry` con `active:true`.
OPTIONS sin PDF ni credenciales aprobó HTTP/CORS; esto no demuestra recepción
de un evento en la cuenta de Sentry.

`parse-csf` conserva permisos, rate limit, PDF, prompt, modelo y respuestas.
Actor, rol y organización verificada (`resolveCallerOrganization`) se adjuntan
después de Auth; nunca se deriva una empresa del PDF o payload.

El wrapper aísla Requests/jobs, descarta datos fiscales, documentos, prompt,
mensajes del proveedor y extras. Capturas y cleanup fallidos no repiten trabajo.
Cuando el runtime expone `EdgeRuntime.waitUntil`, el flush asíncrono usa un
presupuesto de 2000 ms (con cota de 2500 ms) para evitar cortes por TLS frío;
el envío alternativo síncrono mantiene un presupuesto de 500 ms (flush de 250 ms).
Un rechazo esperado 4xx no genera incidente; un 500 explícito prevalece sobre
un 4xx adjunto, y las respuestas 503 transitorias intencionales (como
`EVENT_BUSY`) pueden omitir la captura automática con `suppressStatusCapture()`.

El repositorio ya declara SDK Deno 11.30.0; antes de desplegar cambios en
funciones Cloud, verificar que el runtime sea compatible.
Si falla la importación, restaurar la entrada anterior y desplegarla.
`SENTRY_ENABLED=0` desactiva capturas tras importar, pero no corrige una
importación incompatible. No se requieren migraciones de datos.

## Cuenta y alerta

La revisión autorizada del 3 de octubre de 2026 confirmó:
- Recepción de LIFTGO-3, mecanismo `liftgo.server`, SDK 11.4.0 y
  release `liftgo@8.43.11`, correspondiente al fallo de acceso anterior.
- Alerta existente activa para prioridad alta y un disparo registrado.
  Esto acredita la regla, no entrega efectiva del correo al destinatario.
- Un error aceptado en 14 días, sin límites de cuota ni eventos inválidos.
- Ningún mapa de código subido en la vista Source Map Uploads.

Conservar una alerta sencilla. Si se necesita avisar de toda incidencia nueva
o regresión de producción, revisar el filtro de prioridad antes de crear
otra regla; no duplicar alertas para cada empresa.

## Mapas de código: opcionales

El DSN permite capturar errores sin token de administración.
`SENTRY_AUTH_TOKEN` se usa únicamente durante el build para subir mapas.

Los project secrets de Cloud son de runtime y no participan en el build.
Lovable documenta Build secrets sólo para Enterprise: los configura manualmente
el administrador del workspace y se comparten entre todos sus proyectos.

Los builds de producción incorporan Debug IDs en el JavaScript del navegador.
El build sin token entrega los assets sin mapas. Para una comprobación local,
ejecutar `SENTRY_LOCAL_SOURCEMAPS=1 bun run build` con los mismos inputs del
build de hosting sin token. Este modo conserva los mapas ocultos del cliente
y omite el envío de artefactos incluso si el proceso tiene token.

Antes de subir mapas, cotejar el `sourceSha256` de `/version.json` y comparar
los nombres, hashes SHA-256 y Debug IDs del JavaScript de `dist/client/assets`
con los archivos servidos. Una coincidencia del número de versión por sí sola
no identifica el build. Verificar los mapas con eventos reales que ya existan
y confirmar que el hosting no exponga archivos `.map`.

Nunca poner el token privado en una variable `VITE_*` ni en Git.

## Verificación

Las pruebas usan SDK real con transporte en memoria: incidentes saneados,
deduplicación, cambios A/B, logout, ausencia de spans/Replay y resiliencia.
SSR cubre concurrencia, plataforma, identidad anónima, streaming y transporte
fallido o detenido. Las pruebas Deno corren en CI con CLI 2.9.10 y aislamiento; no acreditan el runtime desplegado.

El smoke de producción usa DSN de loopback, bloquea red externa y comprueba
SDK activo, Replay apagado, hidratación e interacción del ERP/portal.
Para acreditar recepción real, usar un error controlado inocuo; no usar
timbrados, pagos ni documentos como sondas. No afirmar cobertura total de Cloud.

## Fuentes oficiales

- [Opciones del SDK React](https://docs.sentry.io/platforms/javascript/guides/react/configuration/options/)
- [Mapas con Vite](https://docs.sentry.io/platforms/javascript/guides/react/sourcemaps/uploading/vite/)
- [Migración SDK 11 y mínimos de runtime](https://github.com/getsentry/sentry-javascript/blob/11.7.0/MIGRATION.md)
- [Wrapper Cloudflare](https://github.com/getsentry/sentry-javascript/blob/11.7.0/packages/cloudflare/src/request.ts)
- [Lovable: Secrets](https://docs.lovable.dev/features/secrets)
- [Lovable: Build secrets](https://docs.lovable.dev/features/build-secrets)
- [Lovable: Logs](https://docs.lovable.dev/features/logs)
