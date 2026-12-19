from workflow_source import workflow_job
"""Guardas que permiten quitar el reset sin aceptar una base restaurada o incompleta."""

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import contextlib
import hashlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
import unittest.mock as mock
import tomllib

spec = spec_from_file_location("ci_database", Path(__file__).parents[1] / "ci_database.py")
ci = module_from_spec(spec)
spec.loader.exec_module(ci)


class LocalCiDatabaseTests(unittest.TestCase):
    def test_receipt133_retains_exact_source_identity(self):
        root = Path(__file__).parents[2]
        self.assertEqual(ci.SOURCE_TREES, {
            "supabase/migrations": "3e3575f5ff6d509ecdd624ae7fc1772508b5dce6",
            "drizzle/migrations": "b6540d839dd2e906d5a9b8a945c24fddb517addf",
        })
        migrations = root / "drizzle/migrations"
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][133], {
            "idx": 133, "version": "7", "when": 1794173743361,
            "tag": "0133_control0132_verified_release", "breakpoints": True,
        })
        for name, expected in {
            "0132_inventory_server_page.sql": "f670704eee1b2bd41393240962b08b0e3237998868a8457fc10cb46ac23276a2",
            "0133_control0132_verified_release.sql": "00e33f75ffe7b626ce4e582621ca6560e3a8d34ff20eaf33638f396de7b9aa92",
        }.items():
            with self.subTest(source=name):
                self.assertEqual(hashlib.sha256((migrations / name).read_bytes()).hexdigest(), expected)
        snapshot = json.loads((migrations / "meta/0133_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"], "23f0bfcb-7b26-46ff-b617-e034f69c9986")
        self.assertEqual(snapshot["prevId"], json.loads((migrations / "meta/0131_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_receipt133_old_source_tree_pin_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree 9cd9e112058206028074d60be1bc919c2258c9ff\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_qa134_has_exact_source_identity_and_snapshot_chain(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        sql = migrations / "0134_qa_fx6_test_key_exclusive.sql"
        self.assertEqual(hashlib.sha256(sql.read_bytes()).hexdigest(),
                         "14fa5d91e379333cf995fc7da130502a765d324bc9db1c1e0f5a1b72446eb374")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][134], {
            "idx": 134, "version": "7", "when": 1794291446347,
            "tag": "0134_qa_fx6_test_key_exclusive", "breakpoints": True,
        })
        snapshot = json.loads((migrations / "meta/0134_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0133_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_qa134_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree 9f580d5bfd5344aab55f1cec3a2338526b34cd35\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_inventory142_has_exact_source_identity_and_snapshot_chain(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        sql = migrations / "0142_0142_inventory_low_stock_filter.sql"
        self.assertEqual(hashlib.sha256(sql.read_bytes()).hexdigest(),
                         "710d52246c3de495f487992932a081c0172b0c9de8f23233ef625621a7140687")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][142], {
            "idx": 142, "version": "7", "when": 1794524319237,
            "tag": "0142_0142_inventory_low_stock_filter", "breakpoints": True,
        })
        snapshot = json.loads((migrations / "meta/0142_snapshot.json").read_text())
        self.assertEqual(snapshot["id"], "fe00535c-9e38-420c-8b85-5af65357866d")
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0138_snapshot.json").read_text())["id"])
        self.assertEqual(snapshot["version"], "7")
        self.assertEqual(snapshot["dialect"], "postgresql")
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})
        self.assertEqual(snapshot["_meta"], {"columns": {}, "schemas": {}, "tables": {}})

    def test_inventory142_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree 6408a4d74bb180047a379980ea79e0eb851db0e3\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_deposit143_has_exact_source_identity_and_journal_entry(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        sql = migrations / "0143_contract_deposit_concurrency.sql"
        self.assertEqual(hashlib.sha256(sql.read_bytes()).hexdigest(),
                         "25cb5062c9bbd4c1b5f49c6c1b57730c6ad396a7fc25e1573a1fbeb3373fcae1")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][143], {
            "idx": 143, "version": "7", "when": 1794542400000,
            "tag": "0143_contract_deposit_concurrency", "breakpoints": True,
        })

    def test_deposit143_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree 214482342a44fa8c79ce7092454b463035319e3b\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_deliveries144_has_exact_source_identity_and_journal_entry(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        sql = migrations / "0144_deliveries_server_page.sql"
        self.assertEqual(hashlib.sha256(sql.read_bytes()).hexdigest(),
                         "93f91bd0a0b7f34370aaec88fa6436ef850b57ceaa7dfcb931d88e1db96f266e")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][144], {
            "idx": 144, "version": "7", "when": 1794542400001,
            "tag": "0144_deliveries_server_page", "breakpoints": True,
        })

    def test_deliveries144_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree b335ac252ed357de4487da78d951d36ee2503c63\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_archive145_has_exact_source_identity_and_journal_entry(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        self.assertEqual(hashlib.sha256((migrations / "0145_archived_maintenance_children.sql").read_bytes()).hexdigest(),
                         "4db9b1d1c171a7549d7e36fe1117bedd0da194d9224067d2d406c88d8ec0bb9f")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][145], {
            "idx": 145, "version": "7", "when": 1794542400002,
            "tag": "0145_archived_maintenance_children", "breakpoints": True,
        })

    def test_archive145_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree ef9d72b05a227a0bdc50bd68632cc89f802f78e7\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_consumption146_has_exact_source_identity_and_journal_entry(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        self.assertEqual(hashlib.sha256((migrations / "0146_maintenance_part_quantity.sql").read_bytes()).hexdigest(),
                         "4f601870406b9bf08ee37fb555ad9a61ca605f0c26adc4cc310f1d3a9a515515")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][146], {
            "idx": 146, "version": "7", "when": 1794542400003,
            "tag": "0146_maintenance_part_quantity", "breakpoints": True,
        })

    def test_consumption146_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree a6d4f8c07af1f2f3997a9f631eb687540d944b8b\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_stock147_has_exact_source_identity_and_journal_entry(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        self.assertEqual(hashlib.sha256((migrations / "0147_maintenance_stock_options.sql").read_bytes()).hexdigest(),
                         "cb7af2b2b6bd3232424f4e2bafd1ccaa5e26205874a0fa7fd5309a1d3f0cbb58")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][147], {
            "idx": 147, "version": "7", "when": 1794542400004,
            "tag": "0147_maintenance_stock_options", "breakpoints": True,
        })

    def test_stock147_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree e71152572b72f71a594fdff6328a2211bba5045e\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, self.assertRaises(ValueError):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_webhook148_has_exact_source_identity_and_journal_entry(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        self.assertEqual(hashlib.sha256((migrations / "0148_facturapi_webhook_settings.sql").read_bytes()).hexdigest(),
                         "b39f5960fcf12ad382674fc12b8711cb26253b602798d3a771fbd30f07a254ae")
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        self.assertEqual(journal["entries"][148], {
            "idx": 148, "version": "7", "when": 1794542400005,
            "tag": "0148_facturapi_webhook_settings", "breakpoints": True,
        })

    def test_webhook148_previous_reviewed_tree_fails_before_sql_inspection(self):
        old_trees = [
            "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
            "040000 tree 516f3b388f1bc955828b7486c2918b51b65eab0e\tdrizzle/migrations",
        ]
        with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                mock.patch.object(ci, "check_http_sources") as inspect_sql, \
                self.assertRaisesRegex(ValueError, "Canonical migration trees changed"):
            ci.preflight_sources()
        self.assertEqual(commands.call_count, 1)
        inspect_sql.assert_not_called()

    def test_migrations_149_to_156_have_exact_source_identity_and_journal_entries(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        journal = json.loads((migrations / "meta/_journal.json").read_text())
        for idx, when, tag, digest in [
            (149, 1796073788458, "0149_payments_updated_at",
             "ad867e227cf440d4911a22233d57558f1e7c5f8f238586ba362b6a4091753756"),
            (150, 1796075775746, "0150_extension_billing_release",
             "eb1ddef0be83580db3c14b9a758d5d93c0f4ccda62416957d030f0ec58496ef7"),
            (151, 1796077029723, "0151_extension_rebill_authorizations",
             "74bef1a7f541240d83354f8cb43e5ac75f64d3631ed4f9fde1c28229d649c434"),
            (152, 1796081285937, "0152_allow_payment_before_invoice",
             "d607e2af419b96fd5fc72c8af73bd2ff8203546c27a8cf12f51f6b03d7ecb7c4"),
            (153, 1796166000000, "0153_exchange_rates_banxico",
             "003dd7bfb00a5dbfbaba18a20510e136cfab99fb0309f7ad1d1d679eb1a8c9de"),
            (154, 1796172364573, "0154_exchange_rates_banxico_receipt",
             "c3942257a5b74ef64e42aca2e94031c4e3c2e0f72f9287d01d7e437eee59b2ee"),
            (155, 1796250000000, "0155_create_customer_with_prospect_link",
             "dc402ecc68ed87720df95b40444090f74f6e0996969e8eb9a6f4b945585dd611"),
            (156, 1796250000001, "0156_create_customer_with_prospect_link_receipt",
             "a4946f81272dd97c7c3a770f80c56e0d66b61ef48bf1b3c9e108375d4521053f"),
            (157, 1796300000000, "0157_multi_org_coverage_hardening",
             "f5c036c031bef2a2ce8c3b35a28fc63d7508c074636813dd4ac6cd23d2c25579"),
            (158, 1796300000001, "0158_multi_org_coverage_hardening_receipt",
             "ad376ac25c3ef754c5708edb97e48244ef9044c2ab96b094a3a949fe89cecd1c"),
            (159, 1796350000000, "0159_disable_qa_fx6_preview_fn",
             "3617da13201e84b518238300a2479a06683e11b73a190ec119381b9cb680aaf2"),
            (160, 1796350000001, "0160_disable_qa_fx6_preview_fn_receipt",
             "e5f3fac5d43b3da36473f4bbe345569df2efdcd44fd8f666c9d9f354ea17baf4"),
            (161, 1796360000000, "0161_user_delete_set_null_fks",
             "4a72591df62887e4dd8dfb0acf9a52f5bb37fa719df8fd122cb6a7eb08a7dbbc"),
            (162, 1796360000001, "0162_user_delete_set_null_fks_receipt",
             "3f47866d3418d512fcb01bbe53b52f435274de74e1fd0ed4f7befee9b39f1fc6"),
            (163, 1796370000000, "0163_atomic_user_status_last_admin_lock",
             "65263f170a85c44d1cb4f87b48fdefea22a998a56f942cafaf589857d89da893"),
            (164, 1796840146107, "0164_atomic_user_status_last_admin_lock_receipt",
             "2cb96a9ec0156f9c775e8436c4eaa0c6cf01da344d3d3168fbb671d09c33069f"),
            (165, 1796900000000, "0165_guard_cxp_approval_status_and_stamping_rep",
             "5fe4a6d9dbfb00322c72170a5bac730bafe0dfa5cb68635179f0f7bc6471b04c"),
            (166, 1796900000001, "0166_guard_cxp_approval_status_and_stamping_rep_receipt",
             "b0f5ceab7e4cf1c519e14a92db4796b4eee2069c345d7b1fd297554df6f8176e"),
            (167, 1797000000000, "0167_allow_prepare_payment_complement_during_stamping",
             "f094d9550d0214a725cefe10013d95d8396a14da40c001150d302b98bd1d47b5"),
            (168, 1797000000001, "0168_allow_prepare_payment_complement_during_stamping_receipt",
             "095c795790660ab79571cdbc3e6faf2859017242244d5e6fce72937e867492de"),
            (169, 1797100000000, "0169_guard_credit_note_delete_during_stamping",
             "b06004739219b28c00d1bbb3aa2bbe5965dfcdbf084899635ff4374e861d3fb7"),
            (170, 1797100000001, "0170_guard_credit_note_delete_during_stamping_receipt",
             "a88baef4fea305da5faa93cd900b6da3b36699c308ea0f2fb48991202e71120b"),
        ]:
            with self.subTest(source=tag):
                self.assertEqual(hashlib.sha256((migrations / f"{tag}.sql").read_bytes()).hexdigest(), digest)
                self.assertEqual(journal["entries"][idx], {
                    "idx": idx, "version": "7", "when": when, "tag": tag, "breakpoints": True,
                })
        self.assertEqual(len(journal["entries"]), 171)

    def test_receipt158_is_utf8_lf_and_links_to_previous_snapshot(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        data = (migrations / "0158_multi_org_coverage_hardening_receipt.sql").read_bytes()
        self.assertNotIn(b"\r", data)
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        sql = data.decode("utf-8")
        self.assertIn("DO $receipt$", sql)
        self.assertIn("$receipt$;", sql)
        snapshot = json.loads((migrations / "meta/0158_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0156_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_receipt160_is_utf8_lf_assertion_only_and_links_to_previous_snapshot(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        data = (migrations / "0160_disable_qa_fx6_preview_fn_receipt.sql").read_bytes()
        self.assertNotIn(b"\r", data)
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        sql = data.decode("utf-8")
        self.assertIn("DO $receipt$", sql)
        self.assertIn("$receipt$;", sql)
        sql_checked = sql.replace("ON DELETE SET NULL", "")
        for forbidden in ["CREATE ", "ALTER ", "DROP ", "GRANT ", "REVOKE ",
                          "INSERT ", "UPDATE ", "DELETE ", "__drizzle_migrations"]:
            self.assertNotIn(forbidden, sql_checked)
        snapshot = json.loads((migrations / "meta/0160_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0158_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_receipt162_is_utf8_lf_assertion_only_and_links_to_previous_snapshot(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        data = (migrations / "0162_user_delete_set_null_fks_receipt.sql").read_bytes()
        self.assertNotIn(b"\r", data)
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        sql = data.decode("utf-8")
        self.assertIn("DO $receipt$", sql)
        self.assertIn("$receipt$;", sql)
        sql_checked = sql.replace("ON DELETE SET NULL", "")
        for forbidden in ["CREATE ", "ALTER ", "DROP ", "GRANT ", "REVOKE ",
                          "INSERT ", "UPDATE ", "DELETE ", "__drizzle_migrations"]:
            self.assertNotIn(forbidden, sql_checked)
        snapshot = json.loads((migrations / "meta/0162_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0160_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_receipt164_is_utf8_lf_assertion_only_and_links_to_previous_snapshot(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        data = (migrations / "0164_atomic_user_status_last_admin_lock_receipt.sql").read_bytes()
        self.assertNotIn(b"\r", data)
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        sql = data.decode("utf-8")
        self.assertIn("DO $receipt$", sql)
        self.assertIn("$receipt$;", sql)
        for forbidden in ["CREATE ", "ALTER ", "DROP ", "GRANT ", "REVOKE ",
                          "INSERT ", "UPDATE ", "DELETE ", "__drizzle_migrations", "PUBLIC"]:
            self.assertNotIn(forbidden, sql)
        snapshot = json.loads((migrations / "meta/0164_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0162_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_receipt166_is_utf8_lf_assertion_only_and_links_to_previous_snapshot(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        data = (migrations / "0166_guard_cxp_approval_status_and_stamping_rep_receipt.sql").read_bytes()
        self.assertNotIn(b"\r", data)
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        sql = data.decode("utf-8")
        self.assertIn("DO $receipt$", sql)
        self.assertIn("$receipt$;", sql)
        for forbidden in ["CREATE ", "ALTER ", "DROP ", "GRANT ", "REVOKE ",
                          "INSERT ", "UPDATE ", "DELETE ", "__drizzle_migrations", "PUBLIC"]:
            self.assertNotIn(forbidden, sql)
        snapshot = json.loads((migrations / "meta/0166_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0164_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_receipt168_is_utf8_lf_assertion_only_and_links_to_previous_snapshot(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        data = (migrations / "0168_allow_prepare_payment_complement_during_stamping_receipt.sql").read_bytes()
        self.assertNotIn(b"\r", data)
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        sql = data.decode("utf-8")
        self.assertIn("DO $receipt$", sql)
        self.assertIn("$receipt$;", sql)
        for forbidden in ["CREATE ", "ALTER ", "DROP ", "GRANT ", "REVOKE ",
                          "INSERT ", "UPDATE ", "DELETE ", "__drizzle_migrations", "PUBLIC"]:
            self.assertNotIn(forbidden, sql)
        snapshot = json.loads((migrations / "meta/0168_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0166_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_receipt170_is_utf8_lf_assertion_only_and_links_to_previous_snapshot(self):
        migrations = Path(__file__).parents[2] / "drizzle/migrations"
        data = (migrations / "0170_guard_credit_note_delete_during_stamping_receipt.sql").read_bytes()
        self.assertNotIn(b"\r", data)
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        sql = data.decode("utf-8")
        self.assertIn("DO $receipt$", sql)
        self.assertIn("$receipt$;", sql)
        for forbidden in ["CREATE ", "ALTER ", "DROP ", "GRANT ", "REVOKE ",
                          "INSERT ", "UPDATE ", "DELETE ", "__drizzle_migrations", "PUBLIC"]:
            self.assertNotIn(forbidden, sql)
        snapshot = json.loads((migrations / "meta/0170_snapshot.json").read_text())
        self.assertEqual(snapshot["prevId"],
                         json.loads((migrations / "meta/0168_snapshot.json").read_text())["id"])
        for field in ["tables", "enums", "schemas", "views", "sequences", "roles", "policies"]:
            self.assertEqual(snapshot[field], {})

    def test_previous_reviewed_tree_fails_before_sql_inspection(self):
        for old_drizzle_tree in (
            "a820fe1f976c4e863656ea0be508db3ee101f7e4",
            "97b78d9c35afa9f984423059c17fd421a028926d",
            "671b6ed5f5806483ea164f795f69ea3a0bdae984",
            "955f814b077a4817588982b165a7cdedd98979d4",
            "4f89c7fd1db46daf39c41999d23b536b778cd7cb",
            "e5107d7b9aacb18d5987cb21641b4237e41720b9",
        ):
            old_trees = [
                "040000 tree 3e3575f5ff6d509ecdd624ae7fc1772508b5dce6\tsupabase/migrations",
                f"040000 tree {old_drizzle_tree}\tdrizzle/migrations",
            ]
            with mock.patch.object(ci, "command_lines", return_value=old_trees) as commands, \
                    mock.patch.object(ci, "check_http_sources") as inspect_sql, \
                    self.assertRaisesRegex(ValueError, "Canonical migration trees changed"):
                ci.preflight_sources()
            self.assertEqual(commands.call_count, 1)
            inspect_sql.assert_not_called()

    def test_remote_and_non_ci_destinations_are_rejected(self):
        for env in ({}, {"DB_URL": ci.LOCAL_DB_URL},
                    {"GITHUB_ACTIONS": "true", "DB_URL": "postgresql://remote/postgres"}):
            with self.subTest(env=env), self.assertRaises(ValueError):
                ci.require_local_ci(env)
        ci.require_local_ci({"GITHUB_ACTIONS": "true", "DB_URL": ci.LOCAL_DB_URL})

    def test_empty_runner_is_required_without_deleting_anything(self):
        ci.assert_pristine("local", ["other_volume"], ["unrelated"])
        for volumes, containers in [
            (["supabase_db_local"], []), ([], ["supabase_auth_local"]),
            ([], ["supabase_db_local"]),
        ]:
            with self.subTest(volumes=volumes, containers=containers), self.assertRaises(ValueError):
                ci.assert_pristine("local", volumes, containers)

    def test_seed_is_disabled_without_changing_other_settings(self):
        for content in [
            'project_id = "local"\n[auth]\nenabled = true\n',
            'project_id = "local"\n[db.seed]\nenabled = true\nsql_paths = ["./seed.sql"]\n',
            'project_id = "local"\n[db.seed]\nsql_paths = ["./seed.sql"]\n[auth]\nenabled = true\n',
        ]:
            with self.subTest(content=content):
                before = tomllib.loads(content)
                result = ci.disable_seed(content)
                after = tomllib.loads(result)
                self.assertFalse(after["db"]["seed"]["enabled"])
                self.assertEqual(after.get("auth"), before.get("auth"))
                self.assertEqual(after["db"]["seed"].get("sql_paths"),
                                 before.get("db", {}).get("seed", {}).get("sql_paths"))
                self.assertEqual(ci.disable_seed(result), result)

    def test_unrecognized_seed_format_fails_closed(self):
        with self.assertRaises(ValueError):
            ci.disable_seed('project_id = "local"\n[db]\nseed = { enabled = true }\n')

    def test_migrations_are_compared_by_version_not_only_count(self):
        ci.verify_versions(["001_first.sql", "002_next.sql"], ["002", "001"])
        for applied in [[], ["001"], ["001", "003"], ["001", "002", "003"], ["001", "001"]]:
            with self.subTest(applied=applied), self.assertRaises(ValueError):
                ci.verify_versions(["001_first.sql", "002_next.sql"], applied)

    def test_empty_duplicate_and_malformed_histories_are_rejected(self):
        for files in [[], ["001_first.sql", "001_again.sql"], ["bad.sql"]]:
            with self.subTest(files=files), self.assertRaises(ValueError):
                ci.verify_versions(files, ["001"])


class GuardedBootstrapTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.config = Path(self.directory.name) / "config.toml"
        self.backup = Path(self.directory.name) / "backup.toml"
        self.replay = b'project_id = "local"\n[db.seed]\nenabled = false\n'
        self.config.write_bytes(self.replay)

    @staticmethod
    def row(off=True):
        return {"name": "cron.launch_active_jobs", "setting": "off" if off else "on",
                "source": "configuration file" if off else "default",
                "sourcefile": ci.DB_DATA_DIRECTORY + "/postgresql.auto.conf" if off else None,
                "pending_restart": False, "context": "sighup", "data_directory": ci.DB_DATA_DIRECTORY,
                "postmaster_started_at": "2026-10-29T21:00:00"}

    def run_guard(self, profile="rls", fail_at=None, row_change=None, reload_value="t", *, check_sources=False,
                  identity_change=None, admin_fail=None, ownership_error=None, later_row_change=None, change_after_history=False):
        events = []
        state = {"off": False, "query": 0}
        self.admin_operations = []
        self.normal_sql = []

        def run(command, **kwargs):
            if command[:2] == ["supabase", "start"]:
                events.append("start")
                config = tomllib.loads(self.config.read_text())
                self.assertIs(config["db"]["migrations"]["enabled"], False)
                self.assertIs(config["db"]["seed"]["enabled"], False)
                self.assertEqual(command, ["supabase", "start", "-x", ci.START_EXCLUDES[profile]])
                self.assertTrue(self.backup.exists())
            elif command == ["supabase", "migration", "up", "--local"]:
                self.assertEqual(self.admin_operations, ["identity", "cron-off", "reload", "verify"])
                events.append("history")
                self.assertEqual(self.config.read_bytes(), self.replay)
                self.assertEqual(self.backup.read_bytes(), self.replay)
            else:
                self.fail("Unexpected runtime command in mock: " + repr(command))
            if fail_at == events[-1]:
                raise subprocess.CalledProcessError(1, command)
            return subprocess.CompletedProcess(command, 0)

        def psql(sql):
            self.normal_sql.append(sql)
            if sql == ci.EMPTY_BOOTSTRAP:
                events.append("empty")
            elif sql == ci.CRON_QUERY:
                events.append("observation")
                state["query"] += 1
                if fail_at == "sql-timeout":
                    raise subprocess.TimeoutExpired(["psql"], 15)
                if fail_at == "missing-guc":
                    return []
                row = self.row(state["off"])
                if row_change:
                    row.update(row_change)
                if state["query"] > 1 and later_row_change and (not change_after_history or "history" in events):
                    row.update(later_row_change(state["query"]) if callable(later_row_change) else later_row_change)
                return [json.dumps(row)]
            else:
                self.fail("Unexpected SQL through the normal postgres connection")
            if fail_at == events[-1]:
                raise subprocess.CalledProcessError(1, ["psql"])
            return []

        def admin(container_id, operation):
            self.assertEqual(container_id, "a" * 64)
            self.assertNotIn("history", events)
            self.admin_operations.append(operation)
            if operation == admin_fail:
                raise subprocess.TimeoutExpired(["docker", "exec"], 15)
            if operation == "identity":
                identity = {"current_user": "supabase_admin", "session_user": "supabase_admin", "rolsuper": True,
                            "database": "postgres", "data_directory": ci.DB_DATA_DIRECTORY,
                            "postmaster_started_at": self.row()["postmaster_started_at"]}
                identity.update(identity_change or {})
                return [json.dumps(identity)]
            if operation == "cron-off":
                events.append("alter")
                state["off"] = True
            elif operation == "reload":
                events.append("reload")
                if fail_at == "interrupt":
                    raise KeyboardInterrupt()
                return [reload_value]
            elif operation == "verify":
                return [json.dumps(self.row())]
            else:
                self.fail("Unexpected privileged operation")
            if fail_at == events[-1]:
                raise subprocess.CalledProcessError(1, ["psql"])
            return []

        source_check = contextlib.nullcontext() if check_sources else mock.patch.object(ci, "check_http_sources")
        with source_check, mock.patch.object(ci.subprocess, "run", side_effect=run), mock.patch.object(ci, "psql", side_effect=psql), \
                mock.patch.object(ci, "owned_db_container", return_value="a" * 64, side_effect=ownership_error), \
                mock.patch.object(ci, "admin_cron_command", side_effect=admin), mock.patch.object(ci.time, "sleep"):
            try:
                ci.start_guarded(profile, self.config, self.backup)
            finally:
                self.events = events
        return events

    @contextlib.contextmanager
    def runner_pipeline(self, source_mutation=None):
        """Real Git/source/patcher pipeline; only Docker, Supabase and SQL mocked."""
        root = Path(__file__).parents[2]
        fixture = Path(self.directory.name) / "checkout"
        git_dir = subprocess.check_output(["git", "-C", str(root), "rev-parse", "--path-format=absolute", "--git-common-dir"], text=True).strip()
        revision = subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip()
        # Temporary repository reads the existing local objects directly. This
        # also works with shallow checkouts, without clone's upload-pack shell.
        subprocess.run(["git", "init", "--quiet", str(fixture)], check=True, capture_output=True)
        (fixture / ".git/objects/info/alternates").write_text(
            (Path(git_dir) / "objects").as_posix() + "\n", encoding="utf-8", newline="\n")
        update = subprocess.run(["git", "-C", str(fixture), "update-ref", "--no-deref", "HEAD", revision], capture_output=True)
        self.assertEqual(update.returncode, 0, update.stderr.decode("utf-8", errors="replace"))
        subprocess.run(["git", "-C", str(fixture), "-c", "core.autocrlf=false", "restore", "--source=HEAD", "--worktree", "--",
                        *ci.SOURCE_TREES, "scripts/patch_legacy_migrations.py", "supabase/config.toml"],
                       check=True, capture_output=True)
        with contextlib.chdir(fixture):
            if source_mutation is not None:
                source_mutation()
            ci.preflight_sources()  # Real canonical trees, file bytes and patcher pin.
            originals = {name: (Path("supabase/migrations") / name).read_bytes() for name in ci.HTTP_SOURCES}
            legacy_spec = spec_from_file_location("legacy_pipeline", Path("scripts/patch_legacy_migrations.py"))
            legacy = module_from_spec(legacy_spec)
            legacy_spec.loader.exec_module(legacy)
            read_text, write_text = Path.read_text, Path.write_text
            # Match the Ubuntu runner's UTF-8/LF filesystem I/O on Windows too;
            # the actual pinned patcher main and all transformations run unchanged.
            with mock.patch.object(sys, "argv", ["patch_legacy_migrations.py"]), contextlib.redirect_stdout(io.StringIO()), \
                    mock.patch.object(Path, "read_text", lambda path: read_text(path, encoding="utf-8")), \
                    mock.patch.object(Path, "write_text", lambda path, text: write_text(path, text, encoding="utf-8", newline="\n")):
                self.assertEqual(legacy.main(), 0)
            for name, before in originals.items():
                after = (Path("supabase/migrations") / name).read_bytes()
                self.assertEqual(ci.re.findall(rb"\$cmd\$(.*?)\$cmd\$", before, ci.re.S),
                                 ci.re.findall(rb"\$cmd\$(.*?)\$cmd\$", after, ci.re.S))
            with self.assertRaises(ValueError):
                ci.check_http_sources()  # The canonical phase never accepts runner bytes.
            ci.check_http_sources(after_patching=True)
            env = {"GITHUB_ACTIONS": "true", "DB_URL": ci.LOCAL_DB_URL}
            with mock.patch.dict(ci.os.environ, env), mock.patch.object(sys, "argv", ["ci_database.py", "prepare"]), \
                    mock.patch.object(ci, "command_lines", return_value=[]) as docker, contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(ci.main(), 0)
                self.assertEqual([call.args[0] for call in docker.call_args_list], [
                    ["docker", "volume", "ls", "--format", "{{.Name}}"],
                    ["docker", "ps", "-a", "--format", "{{.Names}}"],
                ])
            self.config = Path("supabase/config.toml").resolve()
            self.backup = Path("supabase/config.toml.ci-runtime-backup").resolve()
            self.replay = self.config.read_bytes()
            yield fixture

    def test_real_runner_pipeline_rejects_reviewed_source_drift_before_patching(self):
        paths = [
            "drizzle/migrations/0134_qa_fx6_test_key_exclusive.sql",
            "drizzle/migrations/meta/0134_snapshot.json",
            "drizzle/migrations/0142_0142_inventory_low_stock_filter.sql",
            "drizzle/migrations/meta/0142_snapshot.json",
            "drizzle/migrations/0143_contract_deposit_concurrency.sql",
            "drizzle/migrations/0144_deliveries_server_page.sql",
            "drizzle/migrations/0145_archived_maintenance_children.sql",
            "drizzle/migrations/0146_maintenance_part_quantity.sql",
            "drizzle/migrations/0148_facturapi_webhook_settings.sql",
            "drizzle/migrations/0149_payments_updated_at.sql",
            "drizzle/migrations/0150_extension_billing_release.sql",
            "drizzle/migrations/0151_extension_rebill_authorizations.sql",
            "drizzle/migrations/0152_allow_payment_before_invoice.sql",
            "drizzle/migrations/0153_exchange_rates_banxico.sql",
            "drizzle/migrations/0154_exchange_rates_banxico_receipt.sql",
            "drizzle/migrations/0155_create_customer_with_prospect_link.sql",
            "drizzle/migrations/0156_create_customer_with_prospect_link_receipt.sql",
            "drizzle/migrations/0157_multi_org_coverage_hardening.sql",
            "drizzle/migrations/0159_disable_qa_fx6_preview_fn.sql",
            "drizzle/migrations/0160_disable_qa_fx6_preview_fn_receipt.sql",
            "drizzle/migrations/0161_user_delete_set_null_fks.sql",
            "drizzle/migrations/0162_user_delete_set_null_fks_receipt.sql",
            "drizzle/migrations/0163_atomic_user_status_last_admin_lock.sql",
            "drizzle/migrations/0164_atomic_user_status_last_admin_lock_receipt.sql",
            "drizzle/migrations/0165_guard_cxp_approval_status_and_stamping_rep.sql",
            "drizzle/migrations/0166_guard_cxp_approval_status_and_stamping_rep_receipt.sql",
            "drizzle/migrations/0167_allow_prepare_payment_complement_during_stamping.sql",
            "drizzle/migrations/0168_allow_prepare_payment_complement_during_stamping_receipt.sql",
            "drizzle/migrations/0169_guard_credit_note_delete_during_stamping.sql",
            "drizzle/migrations/0170_guard_credit_note_delete_during_stamping_receipt.sql",
            "drizzle/migrations/meta/_journal.json",
        ]
        for name in paths:
            def mutate(name=name):
                path = Path(name)
                path.write_bytes(path.read_bytes() + b"\n ")
            with self.subTest(source=name), self.assertRaisesRegex(ValueError, "Canonical source bytes changed"):
                with self.runner_pipeline(source_mutation=mutate):
                    self.fail("Source drift reached the replay pipeline")

    def test_real_runner_pipeline_accepts_only_exact_patcher_output(self):
        with self.runner_pipeline():
            for profile in ("rls", "ab"):
                with self.subTest(profile=profile):
                    events = self.run_guard(profile, check_sources=True)
                    self.assertEqual(events[:5], ["start", "empty", "observation", "alter", "reload"])
                    self.assertEqual(events[-2:], ["history", "observation"])
                    self.assertEqual(self.config.read_bytes(), self.replay)
                    self.assertFalse(self.backup.exists())

    def test_stock147_source_drift_is_rejected_before_patching(self):
        def mutate():
            path = Path("drizzle/migrations/0147_maintenance_stock_options.sql")
            path.write_bytes(path.read_bytes() + b"\n ")
        with self.assertRaisesRegex(ValueError, "Canonical source bytes changed"):
            with self.runner_pipeline(source_mutation=mutate):
                self.fail("Stock147 source drift reached the replay pipeline")

    def test_real_runner_pipeline_rejects_unexpected_changes_before_start(self):
        with self.runner_pipeline():
            for name in ci.HTTP_SOURCES:
                path = Path("supabase/migrations") / name
                runner = path.read_bytes()
                canonical = (Path(__file__).parents[2] / path).read_bytes()
                mutations = [runner + b"\n-- unexpected runner edit\n"]
                if runner != canonical:
                    mutations.append(canonical)  # Wrong phase is not an alternative hash.
                for data in mutations:
                    path.write_bytes(data)
                    with self.subTest(file=name, canonical=data == canonical), self.assertRaises(ValueError):
                        self.run_guard(check_sources=True)
                    self.assertEqual(self.events, [])
                    self.assertFalse(self.backup.exists())
                path.write_bytes(runner)
            unknown = Path("drizzle/migrations/9999_unknown.sql")
            for sql in ("SELECT net.http_get('x');", "ALTER SYSTEM SET cron.launch_active_jobs='on';"):
                unknown.write_text(sql, encoding="utf-8")
                with self.subTest(sql=sql), self.assertRaises(ValueError):
                    self.run_guard(check_sources=True)
                self.assertEqual(self.events, [])
                self.assertFalse(self.backup.exists())
            unknown.unlink()

    def test_successful_order_and_exact_recovery_with_both_profiles(self):
        for profile in ("rls", "ab"):
            with self.subTest(profile=profile):
                events = self.run_guard(profile)
                self.assertEqual(events[:5], ["start", "empty", "observation", "alter", "reload"])
                self.assertEqual(events[5:7], ["observation", "observation"])
                self.assertEqual(events[-2:], ["history", "observation"])
                self.assertEqual(self.config.read_bytes(), self.replay)
                self.assertFalse(self.backup.exists())
                self.assertEqual(self.admin_operations, ["identity", "cron-off", "reload", "verify"])
                self.assertEqual(set(self.normal_sql), {ci.EMPTY_BOOTSTRAP, ci.CRON_QUERY})

    def test_administrator_dispatch_has_only_fixed_operations_and_exact_argv(self):
        self.assertEqual(set(ci.ADMIN_SQL), {"identity", "cron-off", "reload", "verify"})
        for operation in ci.ADMIN_SQL:
            with self.subTest(operation=operation), mock.patch.object(ci, "command_lines", return_value=[]) as lines:
                ci.admin_cron_command("a" * 64, operation)
                self.assertEqual(lines.call_args.args[0], [
                    "docker", "exec", "a" * 64, "psql", "-h127.0.0.1", "-p5432", "-U", "supabase_admin",
                    "-dpostgres", "-X", "-w", "-vON_ERROR_STOP=1", "-Atc", ci.ADMIN_SQL[operation],
                ])
                self.assertEqual(lines.call_args.kwargs, {"timeout": 15})
        for container, operation in (("a" * 64, "SELECT 1"), ("a" * 64, "identity; DROP ROLE postgres"), ("--other", "identity")):
            with self.subTest(container=container, operation=operation), mock.patch.object(ci, "command_lines") as lines, self.assertRaises(ValueError):
                ci.admin_cron_command(container, operation)
            lines.assert_not_called()
        self.assertEqual(ci.ADMIN_SQL["cron-off"], "ALTER SYSTEM SET cron.launch_active_jobs = 'off'")
        self.assertEqual(ci.ADMIN_SQL["reload"], "SELECT pg_reload_conf()")

    def test_container_binding_requires_fresh_owned_running_image_and_loopback_port(self):
        created = ci.datetime.fromisoformat("2026-10-29T00:00:00+00:00")
        metadata = {"id": "a" * 64, "name": "/supabase_db_local", "image": ci.DB_IMAGE, "image_id": ci.DB_IMAGE_ID,
                    "project": "local", "compose_project": "local", "running": True, "created": created.isoformat(),
                    "ports": [{"HostIp": "0.0.0.0", "HostPort": "54322"}]}
        image = {"id": metadata["image_id"], "tags": [ci.DB_IMAGE], "os": "linux", "architecture": "amd64"}

        def inspect(container=metadata, observed_image=image):
            return mock.patch.object(ci, "command_lines", side_effect=[[json.dumps(container)], [json.dumps(observed_image)]])

        with mock.patch.object(ci.time, "time", return_value=created.timestamp() + 1):
            with inspect() as lines:
                self.assertEqual(ci.owned_db_container("local", created.timestamp() - 1), "a" * 64)
                self.assertEqual([call.args[0] for call in lines.call_args_list], [
                    ["docker", "inspect", "--type", "container", "--format", ci.CONTAINER_VIEW, "supabase_db_local"],
                    ["docker", "image", "inspect", "--format", ci.IMAGE_VIEW, metadata["image_id"]],
                ])
                self.assertTrue(all(call.kwargs == {"timeout": 15} for call in lines.call_args_list))
                self.assertNotIn(".Config.Env", ci.CONTAINER_VIEW)
            for change in ({"id": "short"}, {"name": "/supabase_db_other"}, {"project": "other"}, {"compose_project": "other"},
                           {"running": False}, {"image": "postgres:17"}, {"image_id": "sha256:" + "b" * 64},
                           {"created": "2000-01-01T00:00:00Z"},
                           {"created": "not-a-date"}, {"created": None}, {"ports": None},
                           {"ports": [{"HostIp": "127.0.0.1", "HostPort": "54323"}]},
                           {"ports": [{"HostIp": "192.0.2.1", "HostPort": "54322"}]}):
                with self.subTest(container=change), inspect({**metadata, **change}), self.assertRaises(ValueError):
                    ci.owned_db_container("local", created.timestamp() - 1)
            for change in ({"id": "sha256:" + "c" * 64}, {"tags": ["postgres:17"]}, {"os": "windows"}, {"architecture": "arm64"}):
                with self.subTest(image=change), inspect(observed_image={**image, **change}), self.assertRaises(ValueError):
                    ci.owned_db_container("local", created.timestamp() - 1)
            for rows in ([], ["{}", "{}"], ["[]"]):
                with self.subTest(rows=rows), mock.patch.object(ci, "command_lines", return_value=rows), self.assertRaises((ValueError, KeyError)):
                    ci.owned_db_container("local", created.timestamp() - 1)

    def test_wrong_administrator_identity_never_alters_or_runs_history(self):
        for change in ({"current_user": "postgres"}, {"session_user": "postgres"}, {"rolsuper": False}, {"rolsuper": "true"},
                       {"database": "other"}, {"data_directory": "/other"}, {"postmaster_started_at": "another-cluster"}):
            with self.subTest(identity=change), self.assertRaises(ValueError):
                self.run_guard(identity_change=change)
            self.assertEqual(self.admin_operations, ["identity"])
            self.assertNotIn("history", self.events)
            self.assertEqual(self.config.read_bytes(), self.replay)
            self.assertFalse(self.backup.exists())

    def test_administrator_or_inspect_failure_never_falls_back_or_runs_history(self):
        for operation in ci.ADMIN_SQL:
            with self.subTest(operation=operation), self.assertRaises(subprocess.TimeoutExpired):
                self.run_guard(admin_fail=operation)
            self.assertNotIn("history", self.events)
            self.assertEqual(set(self.normal_sql), {ci.EMPTY_BOOTSTRAP, ci.CRON_QUERY})
            self.assertEqual(self.config.read_bytes(), self.replay)
            self.assertFalse(self.backup.exists())
        with self.assertRaises(subprocess.TimeoutExpired):
            self.run_guard(ownership_error=subprocess.TimeoutExpired(["docker", "inspect"], 15))
        self.assertEqual(self.admin_operations, [])
        self.assertNotIn("history", self.events)
        self.assertEqual(self.config.read_bytes(), self.replay)

    def test_changed_normal_connection_identity_blocks_replay_or_fails_final_gate(self):
        for change in ({"data_directory": "/other", "sourcefile": "/other/postgresql.auto.conf"},
                       {"postmaster_started_at": "another-cluster"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.run_guard(later_row_change=change)
            self.assertNotIn("history", self.events)
            self.assertEqual(self.config.read_bytes(), self.replay)
            self.assertFalse(self.backup.exists())
        with self.assertRaises(ValueError):
            self.run_guard(later_row_change=lambda query: {"postmaster_started_at": "transient-other-cluster"} if query == 2 else {})
        self.assertEqual(self.normal_sql.count(ci.CRON_QUERY), 2)
        self.assertNotIn("history", self.events)
        self.assertEqual(self.config.read_bytes(), self.replay)
        with self.assertRaises(ValueError):
            self.run_guard(later_row_change={"postmaster_started_at": "another-cluster"}, change_after_history=True)
        self.assertIn("history", self.events)
        self.assertEqual(self.config.read_bytes(), self.replay)
        self.assertFalse(self.backup.exists())

    def test_failure_never_applies_history_and_restores_config(self):
        for failure in ("start", "empty", "missing-guc", "alter", "interrupt"):
            with self.subTest(failure=failure), self.assertRaises((ValueError, subprocess.CalledProcessError, KeyboardInterrupt)):
                self.run_guard(fail_at=failure)
            self.assertNotIn("history", self.events)
            self.assertEqual(self.config.read_bytes(), self.replay)
            self.assertFalse(self.backup.exists())

    def test_reload_rejection_never_applies_history(self):
        with self.assertRaises(ValueError):
            self.run_guard(reload_value="f")
        self.assertNotIn("history", self.events)
        self.assertEqual(self.config.read_bytes(), self.replay)

    def test_unsupported_or_never_off_image_fails_closed(self):
        for change in ({"context": "postmaster"}, {"pending_restart": "false"},
                       {"setting": "on"}, {"source": "session"},
                       {"pending_restart": True}, {"sourcefile": "/elsewhere.conf"}, {"sourcefile": None}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.run_guard(row_change=change)
            self.assertNotIn("history", self.events)
            self.assertEqual(self.config.read_bytes(), self.replay)

    def test_history_failure_still_leaves_exact_replay_config(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.run_guard(fail_at="history")
        self.assertEqual(self.config.read_bytes(), self.replay)
        self.assertFalse(self.backup.exists())

    def test_restore_failure_prevents_history_and_retains_backup(self):
        with mock.patch.object(ci, "restore_config", side_effect=OSError("fixture restore failed")), self.assertRaises(OSError):
            self.run_guard()
        self.assertNotIn("history", self.events)
        self.assertEqual(self.backup.read_bytes(), self.replay)
        ci.restore_config(self.config, self.backup)
        self.assertEqual(self.config.read_bytes(), self.replay)

    def test_stale_backup_is_not_overwritten(self):
        self.backup.write_bytes(b"previous attempt")
        with mock.patch.object(ci.subprocess, "run") as run, self.assertRaises(ValueError):
            ci.start_guarded("rls", self.config, self.backup)
        run.assert_not_called()
        self.assertEqual(self.backup.read_bytes(), b"previous attempt")

    def test_bootstrap_copy_does_not_mutate_exact_replay_bytes(self):
        for replay in (self.replay, self.replay + b"[db.migrations]\nenabled = true\nschema_paths = []\n"):
            result = ci.bootstrap_config(replay)
            parsed = tomllib.loads(result.decode())
            self.assertIs(parsed["db"]["migrations"]["enabled"], False)
            self.assertIs(parsed["db"]["seed"]["enabled"], False)
            self.assertEqual(parsed["project_id"], "local")

    def test_ambiguous_or_unsafe_replay_config_is_rejected(self):
        for replay in (b'project_id="local"\n', b'project_id="local"\n[db.seed]\nenabled=true\n',
                       self.replay + b'[db]\nmigrations={enabled=true}\n',
                       self.replay + b'[db.migrations]\nenabled=false\n'):
            with self.subTest(replay=replay), self.assertRaises(ValueError):
                ci.bootstrap_config(replay)

    def test_profile_services_remain_distinct_and_closed(self):
        self.assertEqual(ci.START_EXCLUDES["rls"], "studio,imgproxy,logflare,vector,edge-runtime,realtime,storage-api,mailpit,postgres-meta,supavisor,kong,postgrest")
        self.assertEqual(ci.START_EXCLUDES["ab"], "studio,imgproxy,logflare,vector,edge-runtime,realtime,mailpit,postgres-meta,supavisor")
        with self.assertRaises(ValueError):
            ci.start_guarded("catalog", self.config, self.backup)

    def test_psql_arguments_have_no_shell_and_errors_are_blocking(self):
        with mock.patch.object(ci, "command_lines", return_value=["t"]) as lines:
            self.assertEqual(ci.psql("SELECT pg_reload_conf()"), ["t"])
        self.assertEqual(lines.call_args.args[0], ["psql", ci.LOCAL_DB_URL, "-X", "-v", "ON_ERROR_STOP=1", "-Atc", "SELECT pg_reload_conf()"])
        self.assertEqual(lines.call_args.kwargs["timeout"], 15)
        self.assertTrue(ci.EMPTY_BOOTSTRAP.endswith("END; $guard$;"))

    def test_separate_cleanup_recovers_an_interrupted_bootstrap(self):
        self.backup.write_bytes(self.replay)
        self.config.write_bytes(ci.bootstrap_config(self.replay))
        ci.restore_config(self.config, self.backup)

    def test_backup_survives_release_for_recovery_during_history(self):
        self.backup.write_bytes(self.replay)
        self.config.write_bytes(ci.bootstrap_config(self.replay))
        ci.restore_config(self.config, self.backup, keep_backup=True)
        self.assertEqual(self.config.read_bytes(), self.replay)
        self.assertEqual(self.backup.read_bytes(), self.replay)
        ci.restore_config(self.config, self.backup)
        self.assertEqual(self.config.read_bytes(), self.replay)
        self.assertFalse(self.backup.exists())

    def test_incomplete_or_foreign_backup_cannot_replace_current_config(self):
        for backup in (self.replay.rstrip(b"\n"), self.replay.replace(b'"local"', b'"other-project"')):
            self.backup.write_bytes(backup)
            with self.subTest(backup=backup), self.assertRaises(ValueError):
                ci.restore_config(self.config, self.backup)
            self.assertEqual(self.config.read_bytes(), self.replay)
            self.assertEqual(self.backup.read_bytes(), backup)

    def test_failed_backup_publication_leaves_config_intact_and_no_runtime(self):
        with mock.patch.object(ci, "publish_backup", side_effect=OSError("fixture publication failure")), mock.patch.object(ci, "check_http_sources"), mock.patch.object(ci.subprocess, "run") as run, self.assertRaises(OSError):
            ci.start_guarded("rls", self.config, self.backup)
        run.assert_not_called()
        self.assertEqual(self.config.read_bytes(), self.replay)
        self.assertFalse(self.backup.exists())
        self.assertEqual(list(self.config.parent.glob(".ci-db-*")), [])

    def test_backup_publication_does_not_overwrite_a_stale_file(self):
        self.backup.write_bytes(b"foreign backup")
        with self.assertRaises(OSError):
            ci.write_atomic(self.backup, self.replay, exclusive=True)
        self.assertEqual(self.backup.read_bytes(), b"foreign backup")

    def test_changed_database_port_is_rejected_before_start(self):
        self.config.write_bytes(self.replay + b"[db]\nport=54323\n")
        with mock.patch.object(ci, "check_http_sources"), mock.patch.object(ci.subprocess, "run") as run, self.assertRaises(ValueError):
            ci.start_guarded("rls", self.config, self.backup)
        run.assert_not_called()
        self.assertFalse(self.backup.exists())

    def test_psql_timeout_restores_config_and_never_runs_history(self):
        with self.assertRaises(subprocess.TimeoutExpired):
            self.run_guard(fail_at="sql-timeout")
        self.assertNotIn("history", self.events)
        self.assertEqual(self.config.read_bytes(), self.replay)
        self.assertFalse(self.backup.exists())
        self.assertEqual(self.config.read_bytes(), self.replay)
        ci.restore_config(self.config, self.backup)


class SourceAndWorkflowTests(unittest.TestCase):
    def assert_cli_image_registry_scope(self, text):
        # Explicitly match setup-cli's GHCR mirror and the ownership guard.
        job_env = text.split("\n    env:\n", 1)[1].split("\n    steps:\n", 1)[0]
        expected = "      SUPABASE_INTERNAL_IMAGE_REGISTRY: ghcr.io"
        self.assertIn(expected, job_env.splitlines())
        self.assertEqual(text.count("SUPABASE_INTERNAL_IMAGE_REGISTRY:"), 1)
        self.assertEqual(ci.DB_IMAGE, "ghcr.io/supabase/postgres:17.4.1.068")
        self.assertLess(text.index(expected), text.index("      - name: Setup Supabase CLI"))

    def test_workflows_pin_cli_registry_to_exact_owned_database_image(self):
        for filename in ("rls-db-tests.yml", "multi-tenant-ab.yml"):
            text = workflow_job({"rls-db-tests.yml": "rls", "multi-tenant-ab.yml": "multiempresa"}[filename])
            with self.subTest(workflow=filename):
                self.assert_cli_image_registry_scope(text)
                for invalid in (
                    text.replace("      SUPABASE_INTERNAL_IMAGE_REGISTRY: ghcr.io\n", ""),
                    text.replace("SUPABASE_INTERNAL_IMAGE_REGISTRY: ghcr.io", "SUPABASE_INTERNAL_IMAGE_REGISTRY: public.ecr.aws"),
                ):
                    with self.assertRaises(AssertionError):
                        self.assert_cli_image_registry_scope(invalid)

    def assert_ab_project_marker_scope(self, text):
        # Source contract: the CLI reads SUPABASE_PROJECT_ID as a TOML override.
        # Keep it only in the Playwright step, never in job/global/GITHUB_ENV.
        marker = "SUPABASE_PROJECT_ID: local-ab-ephemeral"
        self.assertEqual(text.count("\n          " + marker + "\n"), 1)
        import re
        assignments = re.findall(r"(?m)^\s*SUPABASE_PROJECT_ID:\s*.*$", text)
        self.assertEqual(len(assignments), 1)
        steps = text.split("\n      - name: ")
        gate = next(step for step in steps if step.startswith("Ejecutar gate A/B (datos + Storage + portal)\n"))
        self.assertIn("        env:\n          " + marker + "\n", gate)
        self.assertIn("        run: bun run test:multitenant-ab", gate)
        for step in steps:
            if step is not gate:
                self.assertNotRegex(step, r"(?m)^\s*SUPABASE_PROJECT_ID:")
        export = next(step for step in steps if step.startswith("Exportar credenciales locales efímeras\n"))
        self.assertNotIn("SUPABASE_PROJECT_ID=", export)
        self.assertIn("      VITE_SUPABASE_PROJECT_ID: local-ab-ephemeral", text)
        dev_vars = next(step for step in steps if step.startswith("Crear .dev.vars efímero para Wrangler\n"))
        self.assertIn('echo "SUPABASE_PROJECT_ID=local-ab-ephemeral"', dev_vars)

    def test_ab_application_project_marker_cannot_override_cli_container_identity(self):
        text = workflow_job("multiempresa")
        self.assert_ab_project_marker_scope(text)
        # Prove the old global setting and a future GITHUB_ENV leak are rejected.
        old_global = text.replace("          SUPABASE_PROJECT_ID: local-ab-ephemeral\n", "")
        old_global = old_global.replace("      VITE_SUPABASE_PROJECT_ID: local-ab-ephemeral\n",
                                        "      VITE_SUPABASE_PROJECT_ID: local-ab-ephemeral\n      SUPABASE_PROJECT_ID: local-ab-ephemeral\n")
        leaked = text.replace('            echo "SUPABASE_URL=$API_URL"',
                              '            echo "SUPABASE_PROJECT_ID=local-ab-ephemeral"\n            echo "SUPABASE_URL=$API_URL"')
        for invalid in (old_global, leaked):
            with self.subTest(global_override=invalid is old_global), self.assertRaises(AssertionError):
                self.assert_ab_project_marker_scope(invalid)

    def test_real_reviewed_http_files_are_only_stored_commands(self):
        # Reads source bytes only; no SQL, services or subprocess are executed.
        root = Path(__file__).parents[2]
        ci.check_http_sources(root)

    def test_changed_http_file_or_unknown_direct_call_is_rejected(self):
        root = Path(__file__).parents[2]
        with tempfile.TemporaryDirectory() as directory:
            fixture = Path(directory)
            (fixture / "supabase/migrations").mkdir(parents=True)
            (fixture / "drizzle/migrations").mkdir(parents=True)
            for name in ci.HTTP_SOURCES:
                (fixture / "supabase/migrations" / name).write_bytes((root / "supabase/migrations" / name).read_bytes())
            ci.check_http_sources(fixture)
            unknown = fixture / "drizzle/migrations/9999_unknown.sql"
            for sql in ("DO $$ BEGIN PERFORM net.http_post(url := 'x'); END $$;",
                        "SELECT net.http_get('x');", "ALTER SYSTEM SET cron.launch_active_jobs='on';"):
                unknown.write_text(sql, encoding="utf-8")
                with self.subTest(sql=sql), self.assertRaises(ValueError):
                    ci.check_http_sources(fixture)
            unknown.unlink()
            first = fixture / "supabase/migrations" / next(iter(ci.HTTP_SOURCES))
            first.write_bytes(first.read_bytes() + b"\nSELECT net.http_post('x');\n")
            with self.assertRaises(ValueError):
                ci.check_http_sources(fixture)

    def test_unreviewed_source_tree_is_rejected_before_reading_or_running_sql(self):
        with mock.patch.object(ci, "command_lines", return_value=[]), mock.patch.object(ci, "check_http_sources") as check, self.assertRaises(ValueError):
            ci.preflight_sources()
        check.assert_not_called()

    def assert_sensitive_gate_trigger_contract(self, text):
        suite = "rls" if "\n  rls:" in text else "multiempresa"
        condition = "    if: github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && (inputs.suite == '" + suite + "' || inputs.suite == 'all'))"
        self.assertIn(condition, text.split("\njobs:\n", 1)[1].split("\n    env:\n", 1)[0].splitlines())
        events = text.split("\non:\n", 1)[1].split("\npermissions:\n", 1)[0]
        self.assertIn("  workflow_dispatch:", events)
        self.assertIn("  schedule:", events)
        for event in ("  pull_request:", "  push:"):
            self.assertNotIn(event, events)
        self.assertIn("        default: browser", events)
        self.assertIn("cancel-in-progress: false", text)
        self.assertNotIn("${{ secrets.", text)

    def test_sensitive_database_gates_require_manual_suite_selection(self):
        for suite, minutes in (("rls", 25), ("multiempresa", 35)):
            text = workflow_job(suite)
            with self.subTest(suite=suite):
                self.assert_sensitive_gate_trigger_contract(text)
                self.assertIn(f"    timeout-minutes: {minutes}", text)
                condition = next(line for line in text.splitlines() if line.startswith("    if:"))
                for invalid in (
                    text.replace(condition, "    if: always()"),
                    text.replace("  workflow_dispatch:", "  push:\n  workflow_dispatch:"),
                    text.replace("default: browser", "default: all"),
                ):
                    with self.assertRaises(AssertionError):
                        self.assert_sensitive_gate_trigger_contract(invalid)

    def test_workflows_wire_preflight_bootstrap_replay_and_cleanup_in_order(self):
        for filename, profile in (("rls-db-tests.yml", "rls"), ("multi-tenant-ab.yml", "ab")):
            text = workflow_job({"rls-db-tests.yml": "rls", "multi-tenant-ab.yml": "multiempresa"}[filename])
            with self.subTest(workflow=filename):
                self.assertLess(text.index("ci_database.py preflight"), text.index("run: python3 scripts/patch_legacy_migrations.py"))
                self.assertLess(text.index("ci_database.py prepare"), text.index("ci_database.py start-guarded --profile " + profile))
                self.assertLess(text.index("ci_database.py start-guarded --profile " + profile), text.index("ci_database.py verify"))
                self.assertIn("ci_database.py check-cron-off", text)
                self.assertIn("ci_database.py restore-config", text)
                self.assertIn("trap 'cron_bootstrap_status=$?; trap - EXIT;", text)
                self.assertIn('restore-config || cron_bootstrap_status=1; exit "$cron_bootstrap_status"', text)
                self.assertIn("test_ci_database.py", text)
                self.assertNotRegex(text, r"(?m)^\s+supabase start(?:\s|$)")
                self.assertIn("bun scripts/ci-drizzle-replay.mjs prepare", text)
                self.assertIn("bunx drizzle-kit migrate --config=drizzle.ci.config.ts", text)
                self.assertIn("bun scripts/ci-drizzle-replay.mjs verify", text)
                self.assertIn("supabase stop --no-backup || true", text)
        rls = workflow_job("rls")
        ab = workflow_job("multiempresa")
        self.assertIn("--mode strict", rls)
        self.assertIn("--mode smoke", rls)
        self.assertIn("bun run test:multitenant-ab", ab)


if __name__ == "__main__":
    unittest.main()
