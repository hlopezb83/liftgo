import { describe, expect, it } from "vitest";
import { resolveLoginRedirect } from "../login";

describe("resolveLoginRedirect", () => {
  it.each([
    "/bookings",
    "/quotes?status=sent",
    "/invoices/123#items",
  ])("conserva destino interno seguro: %s", (target) => {
    expect(resolveLoginRedirect(target)).toBe(target);
  });

  it.each([
    null,
    "",
    "//evil.example.com",
    "https://evil.example.com",
    "/login",
    "/login?redirect=%2Fbookings",
    "/login#hash",
    "/login/extra",
  ])("rechaza open redirects y bucles hacia /login: %s", (target) => {
    expect(resolveLoginRedirect(target)).toBe("/");
  });
});
