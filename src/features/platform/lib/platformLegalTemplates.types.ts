import { z } from "zod";
import type { ChecklistSection, ContractClause } from "@/lib/domain/contractTypes";
import type { SerializableValue } from "./platformCatalog.types";

export interface LegalTemplateContent {
  body_text?: string | null;
  intro_text: string | null;
  declarations_landlord: string[];
  declarations_tenant: string[];
  clauses: ContractClause[];
  checklist_sections: ChecklistSection[];
  pagare_text: string | null;
}

export interface PlatformLegalTemplateRow {
  id: string;
  template_key: string;
  document_type: string;
  name: string;
  description: string | null;
  is_active: boolean;
  current_version_id: string | null;
  current_version: number | null;
  checksum_sha256: string | null;
  content: LegalTemplateContent;
  change_summary: string | null;
  version_count: number;
  assignment_count: number;
  active_organization_count: number;
  updated_at: string;
}

export interface PlatformLegalTemplateVersion {
  id: string;
  definition_id: string;
  version: number;
  checksum_sha256: string;
  content: LegalTemplateContent;
  change_summary: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
}

export interface PlatformLegalTemplateAssignment {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  organization_is_active: boolean;
  version_id: string | null;
  version: number | null;
  checksum_sha256: string | null;
  local_overrides: Record<string, SerializableValue>;
  assignment_is_active: boolean;
  updated_at: string | null;
}

export interface PublishLegalTemplateVersionInput {
  definition_id: string;
  expected_version_id?: string | null;
  content: LegalTemplateContent;
  change_summary: string;
  assign_all_active: boolean;
}

export interface PublishLegalTemplateVersionResult {
  version_id: string;
  version: number;
  checksum_sha256: string;
}

export interface AssignLegalTemplateVersionInput {
  organization_id: string;
  definition_id: string;
  version_id: string;
}

export const legalTemplateIdInputSchema = z.object({
  id: z.uuid("Plantilla inválida"),
});

export const legalTemplateDefinitionIdInputSchema = z.object({
  definition_id: z.uuid("Plantilla inválida"),
});

const legalTemplateContentSchema = z.object({
  body_text: z.string().nullable().optional(),
  intro_text: z.string().nullable().default(null),
  declarations_landlord: z.array(z.string()).default([]),
  declarations_tenant: z.array(z.string()).default([]),
  clauses: z.array(z.object({ title: z.string(), body: z.string() })).default([]),
  checklist_sections: z.array(z.object({ title: z.string(), items: z.array(z.string()) })).default([]),
  pagare_text: z.string().nullable().default(null),
});

export const publishLegalTemplateVersionInputSchema = z.object({
  definition_id: z.uuid("Plantilla inválida"),
  expected_version_id: z.uuid("Versión base inválida").nullable().optional(),
  content: legalTemplateContentSchema,
  change_summary: z
    .string()
    .trim()
    .min(1, "El resumen del cambio debe tener entre 1 y 500 caracteres")
    .max(500, "El resumen del cambio debe tener entre 1 y 500 caracteres"),
  assign_all_active: z.boolean(),
});

export const assignLegalTemplateVersionInputSchema = z.object({
  organization_id: z.uuid("Asignación legal inválida"),
  definition_id: z.uuid("Asignación legal inválida"),
  version_id: z.uuid("Asignación legal inválida"),
});
