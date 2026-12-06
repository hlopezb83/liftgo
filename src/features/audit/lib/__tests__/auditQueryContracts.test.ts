import { describe, expect, it } from "vitest";
import {
  auditKeys,
  buildLabel,
  normalizeJson,
  readAuditLogFilters,
  type LabelProjectionRow,
} from "../auditQueryContracts";

const emptyRow = (overrides?: Partial<LabelProjectionRow>): LabelProjectionRow => ({
  table_name: "bookings",
  new_name: null,
  new_booking: null,
  new_contract: null,
  new_invoice: null,
  new_quote: null,
  new_delivery: null,
  new_desc: null,
  old_name: null,
  old_booking: null,
  old_contract: null,
  old_invoice: null,
  old_quote: null,
  old_delivery: null,
  old_desc: null,
  new_full: null,
  old_full: null,
  new_email: null,
  old_email: null,
  new_role: null,
  old_role: null,
  ...overrides,
});

describe("auditQueryContracts", () => {
  it("defines auditKeys and normalizes filters and json payloads", () => {
    expect(auditKeys.all).toEqual(["audit"]);
    expect(readAuditLogFilters(undefined)).toEqual({ origin: "default" });
    expect(readAuditLogFilters({ table_name: "invoices", record_id: "r1", origin: "user" })).toEqual({
      table_name: "invoices",
      record_id: "r1",
      origin: "user",
    });
    expect(readAuditLogFilters({ origin: "invalid-origin" })).toEqual({ origin: "default" });

    expect(normalizeJson({ a: 1 })).toEqual({ a: 1 });
    expect(normalizeJson(null)).toBeNull();
    expect(normalizeJson("text")).toBeNull();
  });

  it("builds labels for user_roles, profiles, entity fields, truncation, and fallback ID", () => {
    expect(buildLabel(emptyRow({ table_name: "user_roles", new_role: "admin" }), "1234567890")).toContain("Rol:");
    expect(buildLabel(emptyRow({ table_name: "profiles", old_email: "ana@example.invalid" }), "1234567890")).toBe(
      "ana@example.invalid",
    );
    expect(buildLabel(emptyRow({ new_booking: "RES-001", old_name: "Old" }), "1234567890")).toBe("RES-001");
    expect(buildLabel(emptyRow({ new_desc: "A".repeat(40) }), "1234567890")).toBe("A".repeat(30));
    expect(buildLabel(emptyRow(), "abcdef12-3456")).toBe("abcdef12");
  });
});
