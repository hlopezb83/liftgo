import { describe, expect, it } from "vitest";
import { organizationReadiness } from "../organizationReadiness";
import type { PlatformOrganizationDetail } from "../platformOrganizationDetail.types";

const baseDetail = (): PlatformOrganizationDetail => ({
  organization: {
    id: "10000000-0000-4000-8000-000000000001",
    name: "LiftGo Norte",
    slug: "liftgo-norte",
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
  },
  can_suspend: true,
  settings: {
    records: 1,
    razon_social: "LiftGo Norte SA de CV",
    rfc: "XAXX010101000",
    regimen_fiscal: "601",
    postal_code: "64000",
    maintenance_buffer_days: 7,
    updated_at: "2026-01-01T00:00:00Z",
  },
  billing: {
    mode: "live",
    key_configured: true,
  },
  administrators: [
    {
      user_id: "20000000-0000-4000-8000-000000000001",
      full_name: "Admin QA",
      email: "admin@example.invalid",
      is_active: true,
    },
  ],
  catalogs: {
    models_enabled: 2,
    global_models_enabled: 3,
    parts_enabled: 5,
    global_parts_enabled: 4,
  },
  templates: [
    {
      definition_id: "30000000-0000-4000-8000-000000000001",
      name: "Contrato estándar",
      document_type: "rental_contract",
      version_id: "40000000-0000-4000-8000-000000000001",
      version: 1,
      is_active: true,
      is_current: true,
    },
  ],
  active_bank_accounts: 1,
  counters: [{ document_type: "quote", next_value: "1" }],
  checked_at: "2026-01-01T00:00:00Z",
});

describe("organizationReadiness", () => {
  it("reports all 8 indicators ready for a fully configured organization", () => {
    const items = organizationReadiness(baseDetail());
    expect(items).toHaveLength(8);
    expect(items.every((item) => item.ready)).toBe(true);
    expect(items.filter((item) => item.required).map((item) => item.id)).toEqual([
      "admin",
      "fiscal",
      "billing",
      "models",
      "templates",
      "folios",
    ]);
    expect(items.filter((item) => !item.required).map((item) => item.id)).toEqual([
      "parts",
      "banks",
    ]);
  });

  it("flags duplicate fiscal settings, missing billing mode, duplicate templates, and invalid counters", () => {
    const detail = baseDetail();
    detail.administrators[0].is_active = false;
    detail.settings.records = 2;
    detail.billing = { mode: null, key_configured: false };
    detail.catalogs.global_models_enabled = 0;
    detail.templates.push({
      ...detail.templates[0],
      version_id: "40000000-0000-4000-8000-000000000002",
      version: 2,
    });
    detail.counters = [{ document_type: "quote", next_value: "0" }];
    detail.catalogs.global_parts_enabled = 0;
    detail.active_bank_accounts = 0;

    const byId = Object.fromEntries(organizationReadiness(detail).map((i) => [i.id, i]));
    expect(byId.admin.ready).toBe(false);
    expect(byId.fiscal.ready).toBe(false);
    expect(byId.fiscal.description).toContain("configuraciones duplicadas");
    expect(byId.billing.ready).toBe(false);
    expect(byId.models.ready).toBe(false);
    expect(byId.templates.ready).toBe(false);
    expect(byId.templates.description).toContain("más de una asignación activa");
    expect(byId.folios.ready).toBe(false);
    expect(byId.parts.ready).toBe(false);
    expect(byId.banks.ready).toBe(false);
  });
});
