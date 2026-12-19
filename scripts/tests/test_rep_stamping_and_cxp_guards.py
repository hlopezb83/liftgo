#!/usr/bin/env python3
"""Real PostgreSQL contract regression for migrations 0105/0165/0166/0167/0168.

Run on an explicitly selected local disposable PostgreSQL server:
  RUN_LOCAL_REP_GUARD_TESTS=1 PGHOST=127.0.0.1 PGPORT=... PGUSER=postgres \
    python3 scripts/tests/test_rep_stamping_and_cxp_guards.py

Also runs automatically under CI's RUN_LOCAL_OVERLAP_TESTS=1 contract harness.
Creates and drops its own randomly named database on loopback only.
"""
import json
import os
from pathlib import Path
import subprocess
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[2]
ORG = '16700000-0000-4000-8000-000000000001'
ADMIN_1 = '16700000-0000-4000-8000-000000000011'
ADMIN_2 = '16700000-0000-4000-8000-000000000012'
INV_1 = '16700000-0000-4000-8000-000000000101'
INV_2 = '16700000-0000-4000-8000-000000000102'
PAY_1 = '16700000-0000-4000-8000-000000000201'
PAY_2 = '16700000-0000-4000-8000-000000000202'
UUID_1 = '16700000-0000-4000-8000-000000000301'
UUID_2 = '16700000-0000-4000-8000-000000000302'
BILL_PENDING = '16700000-0000-4000-8000-000000000401'
BILL_REJECTED = '16700000-0000-4000-8000-000000000402'
BILL_PAID = '16700000-0000-4000-8000-000000000403'
BILL_CANCELLED = '16700000-0000-4000-8000-000000000404'


@unittest.skipUnless(
    os.getenv('RUN_LOCAL_OVERLAP_TESTS') == '1'
    or os.getenv('RUN_LOCAL_REP_GUARD_TESTS') == '1',
    'explicit local PostgreSQL opt-in required',
)
class RepStampingAndCxpGuardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.getenv('PGHOST') not in ('127.0.0.1', 'localhost', '::1'):
            raise RuntimeError('Only an explicitly selected loopback PostgreSQL server is allowed')
        cls.database = 'rep_cxp_0167_' + uuid.uuid4().hex
        server_env = {
            **os.environ,
            'PGHOSTADDR': '::1' if os.environ['PGHOST'] == '::1' else '127.0.0.1',
        }
        cls.env = {**server_env, 'PGDATABASE': cls.database}
        subprocess.run(['createdb', cls.database], env=server_env, check=True, timeout=15)
        cls.addClassCleanup(
            lambda: subprocess.run(
                ['dropdb', '--if-exists', cls.database],
                env=server_env,
                check=True,
                timeout=15,
            )
        )
        cls.sql('''
          DO $$ BEGIN
            IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
            IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
            IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
          END $$;
          CREATE SCHEMA auth;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
            SELECT NULLIF(current_setting('app.test_uid', true), '')::uuid;
          $$;
          CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
            SELECT CASE
              WHEN NULLIF(current_setting('app.test_jwt_role', true), '') IS NOT NULL
                THEN jsonb_build_object('role', current_setting('app.test_jwt_role', true))
              ELSE '{}'::jsonb
            END;
          $$;
          CREATE TYPE public.app_role AS ENUM ('admin','administrativo','auditor','ventas','dispatcher','mechanic','customer');
          CREATE TYPE public.supplier_bill_approval_status AS ENUM ('pending','approved','rejected');
          CREATE FUNCTION public.has_role(p_uid uuid, p_role public.app_role) RETURNS boolean LANGUAGE sql STABLE AS $$
            SELECT p_uid IS NOT NULL AND current_setting('app.test_role', true) = p_role::text;
          $$;
          CREATE FUNCTION public.current_internal_organization_id() RETURNS uuid LANGUAGE sql STABLE AS $$
            SELECT NULLIF(current_setting('app.test_org', true), '')::uuid;
          $$;
          CREATE FUNCTION public.is_internal_member(p_uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
            SELECT p_uid IS NOT NULL AND NULLIF(current_setting('app.test_org', true), '') IS NOT NULL;
          $$;
          CREATE TABLE public.invoices (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            total numeric(14,2) NOT NULL,
            moneda text,
            tipo_cambio numeric(14,6),
            cfdi_uuid uuid,
            tax_rate numeric(6,2),
            metodo_pago text,
            cfdi_status text
          );
          CREATE TABLE public.payments (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            invoice_id uuid NOT NULL REFERENCES public.invoices(id),
            amount numeric(14,2) NOT NULL,
            payment_date date NOT NULL,
            currency text,
            exchange_rate numeric(14,6),
            payment_form_sat text,
            installment_number integer,
            prior_balance numeric(14,2),
            rep_cfdi_status text NOT NULL DEFAULT 'pending',
            rep_cfdi_uuid uuid,
            rep_facturapi_id text,
            rep_stamping_started_at timestamptz,
            rep_lookup_attempts integer NOT NULL DEFAULT 0,
            rep_cancelled_at timestamptz,
            rep_error_message text,
            rep_xml_url text,
            rep_pdf_url text,
            notes text
          );
          CREATE TABLE public.credit_notes (
            id uuid PRIMARY KEY,
            invoice_id uuid NOT NULL,
            credit_note_number text,
            total numeric(14,2) NOT NULL,
            cfdi_uuid uuid,
            cfdi_status text,
            status text,
            cancellation_status text
          );
          CREATE TABLE public.supplier_bills (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            bill_number text,
            status text NOT NULL,
            approval_status public.supplier_bill_approval_status NOT NULL,
            approved_by uuid,
            approved_at timestamptz,
            rejected_by uuid,
            rejected_at timestamptz,
            approval_notes text,
            created_by uuid,
            updated_at timestamptz
          );
          CREATE TABLE public.supplier_bill_approvals (
            bill_id uuid NOT NULL,
            actor_id uuid NOT NULL,
            action text NOT NULL,
            notes text,
            organization_id uuid NOT NULL
          );
          CREATE TABLE public.activity_feed (
            event_type text NOT NULL,
            entity_type text NOT NULL,
            entity_id uuid NOT NULL,
            title text NOT NULL,
            description text,
            actor_id uuid,
            organization_id uuid NOT NULL
          );
          GRANT USAGE ON SCHEMA public TO authenticated, service_role;
          GRANT SELECT, INSERT, UPDATE, DELETE ON public.payments TO service_role;
        ''')
        for rel in (
            'drizzle/migrations/0105_rep_claim_reconciliation_only.sql',
            'drizzle/migrations/0165_guard_cxp_approval_status_and_stamping_rep.sql',
            'drizzle/migrations/0166_guard_cxp_approval_status_and_stamping_rep_receipt.sql',
            'drizzle/migrations/0167_allow_prepare_payment_complement_during_stamping.sql',
            'drizzle/migrations/0168_allow_prepare_payment_complement_during_stamping_receipt.sql',
            'drizzle/migrations/0169_guard_credit_note_delete_during_stamping.sql',
            'drizzle/migrations/0170_guard_credit_note_delete_during_stamping_receipt.sql',
        ):
            cls.sql((ROOT / rel).read_text(encoding='utf-8'))
        cls.sql('''
          CREATE TRIGGER trg_prevent_payment_mutation_stamped
            BEFORE UPDATE ON public.payments
            FOR EACH ROW EXECUTE FUNCTION public.prevent_payment_mutation_when_rep_stamped();
          CREATE TRIGGER trg_prevent_payment_delete_stamped
            BEFORE DELETE ON public.payments
            FOR EACH ROW EXECUTE FUNCTION public.prevent_payment_delete_when_rep_stamped();
          CREATE TRIGGER trg_guard_credit_note_delete
            BEFORE DELETE ON public.credit_notes
            FOR EACH ROW EXECUTE FUNCTION public.guard_credit_note_delete();
        ''')

    @classmethod
    def sql(cls, statement, fail=None):
        p = subprocess.run(
            ['psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', statement],
            env=cls.env,
            text=True,
            capture_output=True,
            timeout=15,
        )
        if fail:
            assert p.returncode != 0 and fail in p.stderr, (statement, p.returncode, p.stderr)
        else:
            assert p.returncode == 0, (statement, p.stderr)
        return p.stdout.strip()

    def setUp(self):
        self.sql(f'''
          TRUNCATE public.activity_feed, public.supplier_bill_approvals, public.supplier_bills,
                   public.credit_notes, public.payments, public.invoices;
          INSERT INTO public.invoices (id, organization_id, total, moneda, tipo_cambio, cfdi_uuid, tax_rate, metodo_pago, cfdi_status)
          VALUES
            ('{INV_1}', '{ORG}', 27840.00, 'MXN', 1, '{UUID_1}', 16, 'PPD', 'stamped'),
            ('{INV_2}', '{ORG}', 1000.00, 'MXN', 1, '{UUID_2}', 16, 'PPD', 'stamped');
          INSERT INTO public.payments (
            id, organization_id, invoice_id, amount, payment_date, currency, exchange_rate,
            payment_form_sat, installment_number, prior_balance, rep_cfdi_status, rep_cfdi_uuid, rep_facturapi_id
          ) VALUES
            ('{PAY_1}', '{ORG}', '{INV_1}', 8700.00, '2026-10-30', 'MXN', 1, '03', 1, 27840.00, 'stamped', '{UUID_1}', 'pac-rep-1'),
            ('{PAY_2}', '{ORG}', '{INV_1}', 19140.00, '2026-12-18', 'MXN', 1, '03', NULL, NULL, 'error', NULL, NULL);
          INSERT INTO public.supplier_bills (id, organization_id, bill_number, status, approval_status, created_by) VALUES
            ('{BILL_PENDING}', '{ORG}', 'CXP-1', 'pending', 'pending', '{ADMIN_1}'),
            ('{BILL_REJECTED}', '{ORG}', 'CXP-2', 'pending', 'rejected', '{ADMIN_1}'),
            ('{BILL_PAID}', '{ORG}', 'CXP-3', 'paid', 'pending', '{ADMIN_1}'),
            ('{BILL_CANCELLED}', '{ORG}', 'CXP-4', 'cancelled', 'rejected', '{ADMIN_1}');
        ''')

    def test_rep_claim_prepare_and_finalize_flow_succeeds(self):
        claim = self.sql(f"SELECT public.claim_payment_rep_stamping('{PAY_2}', 5);")
        self.assertEqual(claim, 'claimed')

        raw_prep = self.sql(f"SELECT public.prepare_payment_complement('{PAY_2}');")
        prep = json.loads(raw_prep)
        self.assertEqual(prep['installment_number'], 2)
        self.assertEqual(float(prep['prior_balance']), 19140.0)
        self.assertEqual(float(prep['amount_in_invoice_currency']), 19140.0)

        self.sql(f'''
          UPDATE public.payments
             SET rep_facturapi_id = 'pac-rep-2',
                 rep_cfdi_uuid = '{UUID_2}',
                 rep_cfdi_status = 'stamped',
                 rep_stamping_started_at = NULL,
                 rep_error_message = NULL
           WHERE id = '{PAY_2}'
             AND organization_id = '{ORG}'
             AND rep_cfdi_status = 'stamping';
        ''')
        row = self.sql(
            f"SELECT rep_cfdi_status || '|' || installment_number || '|' || prior_balance FROM public.payments WHERE id = '{PAY_2}';"
        )
        self.assertEqual(row, 'stamped|2|19140.00')

    def test_prepare_clears_guc_and_direct_mutations_during_stamping_fail(self):
        self.sql(f'''
          BEGIN;
          SELECT public.claim_payment_rep_stamping('{PAY_2}', 5);
          SELECT public.prepare_payment_complement('{PAY_2}');
          DO $$
          BEGIN
            IF COALESCE(current_setting('app.rep_prepare_payment_id', true), '') <> '' THEN
              RAISE EXCEPTION 'GUC was not cleared after prepare_payment_complement';
            END IF;
          END $$;
          COMMIT;
        ''')

        # All direct fiscal field updates while 'stamping' must fail with 23514.
        for update_expr in (
            "amount = 100.00",
            "payment_date = '2026-12-19'",
            "currency = 'USD'",
            "exchange_rate = 20.0",
            "payment_form_sat = '01'",
            f"invoice_id = '{INV_2}'",
            "installment_number = 9",
            "prior_balance = 500.00",
        ):
            with self.subTest(update_expr=update_expr):
                self.sql(
                    f"UPDATE public.payments SET {update_expr} WHERE id = '{PAY_2}';",
                    fail='en proceso de timbrado',
                )
        # Non-fiscal note updates must still succeed.
        self.sql(f"UPDATE public.payments SET notes = 'ok' WHERE id = '{PAY_2}';")
        # Deleting a payment in 'stamping' must fail.
        self.sql(
            f"DELETE FROM public.payments WHERE id = '{PAY_2}';",
            fail='en proceso de timbrado',
        )

    def test_stamped_payment_blocks_all_fiscal_mutations_and_delete(self):
        # Even if the scoped GUC is set manually, stamped payments remain immutable.
        for update_expr in (
            "installment_number = 9",
            "prior_balance = 1.00",
            "amount = 1.00",
        ):
            with self.subTest(update_expr=update_expr):
                self.sql(
                    f"BEGIN; SELECT set_config('app.rep_prepare_payment_id', '{PAY_1}', true); "
                    f"UPDATE public.payments SET {update_expr} WHERE id = '{PAY_1}'; COMMIT;",
                    fail='REP timbrado',
                )
        self.sql(
            f"DELETE FROM public.payments WHERE id = '{PAY_1}';",
            fail='REP timbrado',
        )

    def test_cxp_approval_rpcs_reject_paid_and_cancelled_bills(self):
        ctx = (
            f"SELECT set_config('app.test_uid', '{ADMIN_2}', true), "
            f"set_config('app.test_role', 'admin', true), "
            f"set_config('app.test_org', '{ORG}', true); "
        )
        for bill_id, expected_state in ((BILL_PAID, 'paid'), (BILL_CANCELLED, 'cancelled')):
            with self.subTest(bill_id=bill_id, state=expected_state):
                self.sql(
                    f"BEGIN; {ctx} SELECT public.approve_supplier_bill('{bill_id}', 'ok'); COMMIT;",
                    fail='23514',
                )
                self.sql(
                    f"BEGIN; {ctx} SELECT public.reject_supplier_bill('{bill_id}', 'motivo'); COMMIT;",
                    fail='23514',
                )
                self.sql(
                    f"BEGIN; {ctx} SELECT public.request_bill_reapproval('{bill_id}', 're'); COMMIT;",
                    fail='23514',
                )
        # Positive controls: pending bill can be approved by a different admin,
        # and rejected bill can request reapproval.
        self.sql(f"BEGIN; {ctx} SELECT public.approve_supplier_bill('{BILL_PENDING}', 'aprobada'); COMMIT;")
        self.sql(f"BEGIN; {ctx} SELECT public.request_bill_reapproval('{BILL_REJECTED}', 'corregida'); COMMIT;")
        self.assertEqual(
            self.sql(f"SELECT approval_status::text FROM public.supplier_bills WHERE id = '{BILL_PENDING}';"),
            'approved',
        )
        self.assertEqual(
            self.sql(f"SELECT approval_status::text FROM public.supplier_bills WHERE id = '{BILL_REJECTED}';"),
            'pending',
        )

    def test_credit_note_delete_blocked_during_stamping_for_authenticated(self):
        nc_stamping = '16900000-0000-4000-8000-000000000501'
        nc_draft = '16900000-0000-4000-8000-000000000502'
        self.sql(f'''
          INSERT INTO public.credit_notes (id, invoice_id, credit_note_number, total, cfdi_status, status) VALUES
            ('{nc_stamping}', '{INV_1}', 'NC-001', 100.00, 'stamping', 'draft'),
            ('{nc_draft}', '{INV_1}', 'NC-002', 100.00, 'pending', 'draft');
        ''')
        auth_ctx = (
            f"SELECT set_config('app.test_uid', '{ADMIN_2}', true), "
            "set_config('app.test_jwt_role', 'authenticated', true); "
        )
        self.sql(
            f"BEGIN; {auth_ctx} DELETE FROM public.credit_notes WHERE id = '{nc_stamping}'; COMMIT;",
            fail='42501',
        )
        self.sql(
            f"BEGIN; {auth_ctx} DELETE FROM public.credit_notes WHERE id = '{nc_draft}'; COMMIT;",
        )
        sr_ctx = "SELECT set_config('app.test_jwt_role', 'service_role', true); "
        self.sql(
            f"BEGIN; {sr_ctx} DELETE FROM public.credit_notes WHERE id = '{nc_stamping}'; COMMIT;",
        )
        self.assertEqual(self.sql("SELECT count(*) FROM public.credit_notes;"), '0')


if __name__ == '__main__':
    unittest.main()
