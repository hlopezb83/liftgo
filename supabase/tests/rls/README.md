# Pruebas SQL de RLS

Las suites de `supabase/tests/rls/` ejercitan policies contra Postgres real.
Son distintas de las pruebas RLS de Vitest que mockean al cliente y del ensayo
A/B Playwright de API, Storage y portal en `tests/multi-tenant-ab/`.

## CI

El job `rls` de `.github/workflows/validaciones-manuales.yml` usa una base local
efímera y se lanza manualmente con `suite=rls` o `all`. Reconstruye el historial
Supabase y el replay Drizzle antes de ejecutar los archivos SQL en modo estricto.
Consulta [docs/ci.md](../../../docs/ci.md) para las suites y
[docs/migrations.md](../../../docs/migrations.md) para el orden.

## Ejecución local

Requiere Docker, Supabase CLI, Python 3 y Postgres local iniciado por Supabase.
Ejecuta desde la raíz:
`supabase db reset --no-seed` no aplica el replay Drizzle que sí ejecuta CI; para
el esquema completo y actual, el procedimiento de referencia es el job `rls`.

```bash
supabase start
supabase db reset --no-seed
python3 scripts/run_sql_suites.py \
  --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres \
  --dir supabase/tests/rls \
  --junit reports/rls-db-junit.xml \
  --suite-name "RLS DB" \
  --mode strict
```

Al terminar, detén la instancia local cuando ya no la necesites. Nunca
reemplaces la URL local por Lovable Cloud u otra base compartida.

## Escribir una suite

- Mantén cada suite independiente, con roles, claims y datos de prueba explícitos.
- Usa `\ir fixtures/nombre.inc` para incluir la preparación común desde el archivo
  de la suite. El ejecutor de psql solo descubre archivos `.sql`.
- Comprueba accesos permitidos y denegados para cada tenant relevante; incluye
  lecturas y escrituras cuando aplique.
- Aísla cada caso en una transacción y revierte sus datos.
- No dependas de filas, UUID o cuentas de producción.
- Nombra casos para que el reporte identifique tabla, operación y resultado.

La lista de suites y tablas cubiertas vive en los archivos SQL para evitar
mantener un inventario duplicado que se desactualiza.
