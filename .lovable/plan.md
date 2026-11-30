# Liberación asistida al cancelar una factura ligada a una extensión

## Objetivo

Que quien cancela una factura decida en ese mismo momento si el periodo se va a volver a facturar. Si dice que sí, la extensión se libera sola en cuanto el SAT confirma la cancelación, sin tener que entrar después a la reserva. Si dice que no, todo sigue como hoy: el botón manual «Liberar» queda como respaldo.

## Cómo se verá para el usuario

1. Al cancelar una factura que está ligada a una extensión de reserva, el diálogo de cancelación muestra una casilla nueva:
   «Al confirmarse la cancelación ante el SAT, liberar la extensión para volver a facturarla».
   - Marcada por defecto con los motivos 01 y 02 (factura con errores).
   - Desmarcada por defecto con los motivos 03 y 04 (la operación no se llevó a cabo / factura global), porque ahí normalmente no se vuelve a cobrar.
   - El usuario siempre puede cambiarla. Si la marca, se le pide un motivo breve (se precarga con el motivo SAT elegido).
   - La casilla no aparece en facturas sin extensión ligada.
2. En la tarjeta Extensiones de la reserva, mientras el SAT no responde, la extensión muestra «Se liberará al confirmarse la cancelación» en lugar de solo «Facturada».
3. Cuando el SAT acepta la cancelación (de inmediato, por aviso del proveedor o por la revisión automática), la extensión queda lista para facturar de nuevo y queda registro en bitácora de quién lo autorizó, cuándo y por qué.
4. Si el SAT rechaza la cancelación, la autorización se descarta y la extensión sigue bloqueada; la factura sigue vigente.
5. Nunca se emite una factura nueva en automático: solo se desbloquea el periodo.

## Reglas que se mantienen

- Solo administración puede autorizar la liberación (mismos roles que el botón manual).
- Solo se libera con cancelación definitiva; pendiente o incierta no libera nada.
- La factura cancelada y su historial no se modifican.
- El botón manual de liberación sigue disponible para casos donde no se marcó la casilla.

## Pasos de construcción

1. Base de datos (una migración):
   - Tabla nueva de autorizaciones de refacturación: factura, extensión, quién autorizó, motivo, fecha, y estado (pendiente, aplicada, descartada).
   - Función para registrar la autorización, con validación de rol y de empresa, que solo acepta facturas con extensión ligada.
   - Disparador sobre facturas: cuando una factura pasa a cancelada definitiva y tiene una autorización pendiente, libera la extensión usando la misma lógica auditada que hoy usa el botón manual y marca la autorización como aplicada. Si la cancelación es rechazada, la marca como descartada.
   - Al estar en la base de datos cubre los tres caminos por los que llega la respuesta del SAT sin tocar ni redesplegar las funciones de timbrado.
2. Diálogo de cancelación: casilla, motivo y registro de la autorización antes de enviar la cancelación. Si la cancelación falla de forma definitiva, se descarta la autorización.
3. Tarjeta Extensiones: mostrar el estado «se liberará al confirmarse» y refrescar al liberarse.
4. Pruebas puntuales: valores por defecto de la casilla por motivo, que no aparezca sin extensión, y texto del estado en la tarjeta. La lógica de base de datos se valida en CI con base efímera, nunca contra producción.
5. Changelog (versión menor), AGENTS.md y roadmap.

## Detalles técnicos

- Reutilizar `extension_invoice_is_definitively_cancelled` y refactorizar el cuerpo de `release_cancelled_extension_invoice` a un helper interno que reciba actor y motivo, para que el RPC manual y el disparador compartan la misma ruta y la misma entrada en `audit_logs` (`ADMIN_CORRECTION`, `source` distinguiendo liberación automática autorizada).
- Tabla `extension_rebill_authorizations` con RLS: lectura por organización, sin escritura directa de clientes (solo vía RPC `SECURITY DEFINER`); `GRANT` explícitos; índice único parcial por extensión en estado pendiente.
- Disparador `AFTER UPDATE OF status, cfdi_status, cancellation_status ON invoices`, que fija `app.extension_billing_release` como lo exige `enforce_booking_extension_billing_lock`.
- Primer paso de implementación: confirmar en `cancel-cfdi/handler.ts` y `_shared/facturapi/reconciliation/document.ts` qué valores exactos quedan en `status`, `cfdi_status` y `cancellation_status` al aceptar y al rechazar, para que el disparador reaccione a ambos.
- RPC nuevo llamado mediante contrato tipado local hasta que se regeneren los tipos.
- Cliente: `CancelCfdiDialog.tsx`, `cancelCfdiSchema.ts`, `useCancelCfdi.ts`, `BookingExtensionsCard.tsx`, `extensionBilling.ts`.
- La migración se aplica en producción al crearse; requiere tu aprobación explícita en ese paso. No requiere redesplegar funciones ni pausar crons.

## Fuera de alcance

- Liberar el periodo base de una reserva (sin extensión) o periodos del motor recurrente.
- Crear o timbrar la factura sustituta automáticamente.
- Cancelaciones de REP y notas de crédito.

## Ideas opcionales

- Aviso en pantalla al usuario que autorizó cuando la extensión quede liberada.
- Enlace directo «Facturar ahora» en la tarjeta Extensiones tras la liberación.
