-- Assertion-only portable receipt for 0161_user_delete_set_null_fks.
-- UTF-8 with LF; no DDL, DML, ACL changes or ledger writes.
DO $receipt$
DECLARE
  v_count integer;
  v_role text;
BEGIN
  WITH expected(conrelid, conname) AS (
    VALUES
      ('public.bank_statement_imports'::regclass, 'bank_statement_imports_imported_by_fkey'::name),
      ('public.bank_statement_lines'::regclass, 'bank_statement_lines_matched_by_fkey'::name),
      ('public.customers'::regclass, 'customers_deleted_by_fkey'::name),
      ('public.damage_records'::regclass, 'damage_records_deleted_by_fkey'::name),
      ('public.damage_records'::regclass, 'damage_records_reported_by_fkey'::name),
      ('public.forklifts'::regclass, 'forklifts_deleted_by_fkey'::name),
      ('public.maintenance_logs'::regclass, 'maintenance_logs_deleted_by_fkey'::name),
      ('public.part_stock_adjustments'::regclass, 'part_stock_adjustments_adjusted_by_fkey'::name),
      ('public.prospects'::regclass, 'prospects_created_by_fkey'::name),
      ('public.suppliers'::regclass, 'suppliers_deleted_by_fkey'::name)
  )
  SELECT count(*)
    INTO v_count
    FROM expected e
    JOIN pg_constraint c
      ON c.conrelid = e.conrelid
     AND c.conname = e.conname
   WHERE c.contype = 'f'
     AND c.confdeltype = 'n'
     AND c.confrelid = 'auth.users'::regclass
     AND c.confkey = ARRAY[
       (SELECT a.attnum
          FROM pg_attribute a
         WHERE a.attrelid = 'auth.users'::regclass
           AND a.attname = 'id'
           AND NOT a.attisdropped)
     ]::smallint[];

  IF v_count <> 10 THEN
    RAISE EXCEPTION 'receipt0161: expected 10 ON DELETE SET NULL FKs to auth.users(id), found %', v_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_attribute a
     WHERE a.attrelid = 'public.part_stock_adjustments'::regclass
       AND a.attname = 'adjusted_by'
       AND NOT a.attisdropped
       AND a.attnotnull = false
  ) THEN
    RAISE EXCEPTION 'receipt0161: public.part_stock_adjustments.adjusted_by must be nullable';
  END IF;

  IF to_regprocedure('public.discard_internal_user(uuid,uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'receipt0161: missing public.discard_internal_user(uuid,uuid,uuid)';
  END IF;

  IF has_function_privilege(
    'service_role',
    'public.discard_internal_user(uuid,uuid,uuid)',
    'EXECUTE'
  ) IS NOT TRUE THEN
    RAISE EXCEPTION 'receipt0161: service_role must have EXECUTE on discard_internal_user';
  END IF;

  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF has_function_privilege(
      v_role,
      'public.discard_internal_user(uuid,uuid,uuid)',
      'EXECUTE'
    ) IS NOT FALSE THEN
      RAISE EXCEPTION 'receipt0161: % must not have EXECUTE on discard_internal_user', v_role;
    END IF;
  END LOOP;
END
$receipt$;