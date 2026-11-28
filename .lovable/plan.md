# Aviso más claro cuando el PAC no confirma una cancelación

## Problema
Cuando el PAC no confirma si canceló, hoy sale un toast rojo "Error al cancelar" con código INTERNAL_ERROR. Parece una falla, aunque el sistema actuó bien: dejó la cancelación como **pendiente** y pide no reintentar. El usuario puede asustarse o volver a cancelar.

## Cambio propuesto
Para este caso (código PAC_UNCERTAIN), el toast:
- Será de **aviso** (ámbar), no de error.
- Título: "Cancelación en verificación".
- Texto: "El PAC no confirmó el resultado. La factura quedó con cancelación pendiente y el sistema consultará su estado automáticamente. No vuelvas a cancelar; revisa en unos minutos."
- Duración más larga para que alcance a leerse.
- No ofrecerá "Reportar error" ni mandará el aviso a Sentry, porque no es una falla.
- La factura se refresca al momento para que se vea "Cancelación pendiente".

Los demás errores de cancelación se ven igual que ahora.

## Detalles técnicos
- `useCancelCfdi.ts`: añadir `onError` que detecta `error.code === "PAC_UNCERTAIN"`, llama a `notifyWarning({ title, description, duration })`, invalida `invoiceKeys.detail(invoiceId)` y devuelve `true` para saltarse el toast genérico.
- `errorCatalog.ts`: registrar `PAC_UNCERTAIN` para que no se clasifique como INTERNAL_ERROR.
- Prueba focal: con PAC_UNCERTAIN se muestra el aviso y no el error genérico.
- Changelog patch.

## Ideas opcionales
- Usar el mismo aviso en REP y notas de crédito, que ya devuelven PAC_UNCERTAIN.
