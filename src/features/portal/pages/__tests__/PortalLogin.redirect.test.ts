import { describe, expect, it } from "vitest";
import { resolvePortalRedirect } from "../../lib/portalRedirect";

describe("resolvePortalRedirect", () => {
  it.each([
    "/portal",
    "/portal/invoices",
    "/portal/invoices/inv-1?tab=payments",
    "/portal/quotes/q-1#summary",
  ])("conserva destino interno del portal: %s", (target) => {
    expect(resolvePortalRedirect(target)).toBe(target);
  });

  it.each([
    null,
    "",
    "/",
    "/bookings",
    "/portalish",
    "//evil.example.com/portal",
    "https://evil.example.com/portal",
    "/portal/login",
    "/portal/login?redirect=%2Fportal",
    "/portal/login/callback",
  ])("rechaza destino inseguro o fuera de /portal: %s", (target) => {
    expect(resolvePortalRedirect(target)).toBe("/");
  });
});
