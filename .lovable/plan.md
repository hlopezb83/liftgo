# Auditoría y corrección de claves SAT

## Hallazgos confirmados en el código
1. **Etiquetas dudosas en el menú de Clave SAT** (`satCatalogs.ts`). Varias descripciones no parecen coincidir con el catálogo oficial c_ClaveProdServ:
   - `78181501` aparece como «Alquiler de montacargas»; en el catálogo pertenece a la familia de mantenimiento/reparación de vehículos, no a renta.
   - `78181600` aparece como «Alquiler de equipo de transporte»; pertenece a otra familia de servicios vehiculares.
   - `81112100` aparece como «Servicios de mantenimiento de equipo»; en el catálogo es una clase de servicios de internet/informática.
   - `24101602` y `24101603` son claves de **bienes** (equipo de izaje), no de servicios; ofrecerlas en una factura de renta invita a errores.
2. **Nota de crédito usa clave de flete como respaldo**: `creditNoteSourceValidation.ts` cae a `78101803` (transporte de carga por carretera) cuando la factura origen no trae clave. Contradice la decisión de no facturar fletes.
3. **Unidad inconsistente en renta**: reservas, cotizaciones y formulario usan `DAY`; el motor recurrente usa `MON`. Puede ser válido, pero hay que confirmarlo como regla.
4. Valores ya correctos: renta `78121604`, logística `81141601`, seguro `84131500`.

## Pasos (en orden)
1. Verificar cada clave y descripción contra el catálogo oficial vigente del SAT, antes de cambiar nada.
2. Corregir las etiquetas mal escritas y retirar del menú las claves que no son de servicio o no aplican (78181501, 78181600, 81112100, 24101602, 24101603). Las facturas antiguas con esas claves se siguen mostrando con su código, aunque ya no estén en la lista.
3. Cambiar el respaldo de la nota de crédito de `78101803` a `78121604`, solo cuando la factura origen no tenga clave (lo normal es heredar la clave original).
4. Definir la regla de unidad: `DAY` para renta por días y `MON` para ciclos mensuales recurrentes, y documentarla.
5. Añadir pruebas: catálogo sin claves de bienes ni de flete, respaldo de nota de crédito = `78121604`, unidad según tipo de ciclo.
6. Consulta de solo lectura de facturas timbradas con `78181501`, `78181600`, `81112100`, `24101602`, `24101603` o `78101803` para saber cuáles podrían requerir sustitución (sin modificarlas).
7. Changelog (patch), y desplegar la función de notas de crédito solo con tu autorización y los procesos automáticos en pausa.

## Detalles técnicos
- Archivos: `src/lib/domain/satCatalogs.ts`, `supabase/functions/_shared/creditNoteSourceValidation.ts` (lo comparten varias funciones: requiere redeploy de las que lo importan), pruebas junto a las existentes, `CHANGELOG.md`.
- Sin migraciones ni cambios a facturas existentes.

## Ideas opcionales
- Validar en el servidor de timbrado que la clave pertenezca a una lista permitida de servicios.
