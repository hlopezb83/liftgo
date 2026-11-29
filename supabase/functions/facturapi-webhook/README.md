# Webhooks de Facturapi

El receptor usa `POST /functions/v1/facturapi-webhook`. Suscríbelo a
`invoice.status_updated` e `invoice.cancellation_status_updated`. Facturapi
mantiene suscripciones distintas en Test y Live. La URL pública autentica cada
evento con `Facturapi-Signature` y su cuerpo UTF-8 original, usando el SDK
oficial. La configuración de empresa y ambiente viene de la vinculación privada
registrada en LiftGo.

El receptor consulta el documento vigente en Facturapi antes de conciliar. Solo
actualiza facturas, notas de crédito o REP ya vinculados al ID recibido dentro
de la empresa. Si una cancelación ya fue aceptada, un evento anterior de
timbrado no revierte ese estado. La bitácora `webhook_events` guarda
identificadores y metadatos de procesamiento. La firma, el secreto y el
contenido del CFDI permanecen fuera de esa bitácora.

El cron existente sigue recuperando timbrados y consulta por GET los estados de
cancelaciones pendientes en empresas con webhook vinculado. Los reintentos por
entrega reutilizan el mismo ID de evento.

## Prueba aislada en Test

1. Despliega la función en un proyecto de staging con base de datos propia.
   Configura `FACTURAPI_WEBHOOK_TEST_ONLY=true` en sus funciones. Usa una
   empresa, credenciales y documentos de prueba.
2. Registra en el panel Test de Facturapi una suscripción habilitada a los dos
   eventos con la URL HTTPS del receptor de staging. Vincula el ID del webhook
   desde la tarjeta PAC de esa empresa en LiftGo. El servidor obtiene el secreto
   de la suscripción.
3. Para probar el timbrado asíncrono, prepara en Test un borrador y vincula
   previamente su ID de Facturapi a una factura de prueba en LiftGo con
   `cfdi_status=stamping` y `facturapi_env=test`. Timbra el borrador en Test con
   `async: true`. Así el registro local ya existe cuando llega el evento.
   Comprueba el UUID, el estado timbrado y el XML en el proyecto aislado.
4. Solicita la cancelación del CFDI de prueba en Test. Espera el evento y
   comprueba en LiftGo que el estado corresponde a la respuesta vigente del PAC.
   Si repites la entrega del mismo evento, el recibo ya procesado devuelve
   `DUPLICATE` y conserva el estado.
5. Registra solo los IDs de los eventos, ambiente, versión de la rama y
   resultados de la prueba. Mantén las llaves y secretos fuera de la evidencia.

Las pruebas Deno usan el SDK real para validar firmas y dobles locales para
Facturapi y Supabase. Se pueden ejecutar sin permisos de red después de
descargar las dependencias.

```sh
deno test --frozen --cached-only --config supabase/functions/deno.json supabase/functions/facturapi-webhook/handler_test.ts supabase/functions/facturapi-webhook/reconcile_test.ts
```

- [Eventos, suscripciones y firma en Facturapi](https://docs.facturapi.io/api/#tag/Webhooks)
- [Facturación asíncrona](https://docs.facturapi.io/docs/guides/invoices/async-invoices/)
- [Estados de cancelación](https://docs.facturapi.io/docs/guides/invoices/cancelaciones/)
