import { describe, expect, it } from "vitest";
import {
  APPROVAL_ACTION_LABELS,
  APPROVAL_STATUS_LABELS,
  APPROVAL_STATUSES,
  CURRENCIES,
  EXPENSE_CATEGORY_GROUPS,
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_SAT_OPTIONS,
  PAYMENT_METHODS,
  SUPPLIER_BILL_STATUS_LABELS,
  SUPPLIER_BILL_STATUSES,
} from "../supplierBillConstants";

describe("supplierBillConstants", () => {
  it("keeps status and approval status arrays aligned with their labels", () => {
    expect(Object.keys(APPROVAL_STATUS_LABELS).sort()).toEqual([...APPROVAL_STATUSES].sort());
    expect(Object.keys(SUPPLIER_BILL_STATUS_LABELS).sort()).toEqual([...SUPPLIER_BILL_STATUSES].sort());
    expect(Object.keys(APPROVAL_ACTION_LABELS)).toEqual([
      "requested",
      "approved",
      "rejected",
      "reapproval_requested",
    ]);
  });

  it("partitions every expense category across groups without duplicates or omissions", () => {
    const grouped = EXPENSE_CATEGORY_GROUPS.flatMap((g) => g.categories);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(new Set(grouped)).toEqual(new Set(Object.keys(EXPENSE_CATEGORY_LABELS)));
  });

  it("keeps payment method labels, SAT options, and currencies consistent", () => {
    for (const method of PAYMENT_METHODS) {
      expect(PAYMENT_METHOD_LABELS[method.value]).toBe(method.label);
    }
    expect(PAYMENT_METHOD_SAT_OPTIONS.map((o) => o.value)).toEqual(["PUE", "PPD"]);
    expect(CURRENCIES).toEqual(["MXN", "USD"]);
  });
});
