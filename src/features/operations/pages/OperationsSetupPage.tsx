import { useId, useState } from "react";
import { SettingsIcon, FleetIcon, MaintenanceIcon, DocumentIcon, SecurityIcon, CompanyIcon, ShieldAlert } from "@/components/icons";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHasModuleAccess } from "@/features/users";
import { RoleGuard } from "@/layouts/RoleGuard";
import { ContractTemplateTab } from "../components/ContractTemplateTab";
import { CxpApprovalTab } from "../components/CxpApprovalTab";
import { DriversTab } from "../components/DriversTab";
import { EquipmentModelsTab } from "../components/EquipmentModelsTab";
import { FiscalDataTab } from "../components/FiscalDataTab";
import { MaintenancePoliciesTab } from "../components/MaintenancePoliciesTab";
import { MechanicsTab } from "../components/MechanicsTab";

const sections = [
  { value: "equipment", label: "Modelos de equipo", icon: SettingsIcon, requiresFull: false },
  { value: "drivers", label: "Conductores", icon: FleetIcon, requiresFull: false },
  { value: "mechanics", label: "Mecánicos", icon: MaintenanceIcon, requiresFull: false },
  { value: "policies", label: "Pólizas de mantenimiento", icon: SecurityIcon, requiresFull: true },
  { value: "contract-template", label: "Plantilla de contrato", icon: DocumentIcon, requiresFull: true },
  { value: "fiscal", label: "Datos fiscales", icon: CompanyIcon, requiresFull: true },
  { value: "cxp-approval", label: "Aprobaciones CxP", icon: ShieldAlert, requiresFull: true },
];

export default function OperationsSetupPage() {
  const hasFullConfig = useHasModuleAccess("Configuración", "full");
  const visibleSections = sections.filter((s) => !s.requiresFull || hasFullConfig);
  const [section, setSection] = useState("equipment");
  const activeSection = visibleSections.some((s) => s.value === section) ? section : "equipment";
  const selectorId = useId();

  return (
    <PageContainer maxWidth="wide">
      <PageHeader
        title="Configuración de operaciones"
        subtitle="Administra los catálogos operativos y los ajustes de tu empresa."
      />
      <Tabs value={activeSection} onValueChange={setSection} orientation="vertical" className="mt-6 lg:grid lg:grid-cols-[220px_1fr] lg:gap-6">
        <div className="space-y-2 lg:hidden">
          <Label htmlFor={selectorId}>Sección de configuración</Label>
          <Select value={activeSection} onValueChange={setSection}>
            <SelectTrigger id={selectorId} className="min-h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {visibleSections.map(({ value, label }) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <TabsList
          aria-label="Secciones de configuración"
          className="hidden h-auto lg:flex lg:flex-col lg:items-stretch lg:self-start"
        >
          {visibleSections.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="justify-start gap-2 whitespace-normal text-left">
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="min-w-0">
          <TabsContent value="equipment" className="mt-4 lg:mt-0"><EquipmentModelsTab /></TabsContent>
          <TabsContent value="drivers" className="mt-4 lg:mt-0"><DriversTab /></TabsContent>
          <TabsContent value="mechanics" className="mt-4 lg:mt-0"><MechanicsTab /></TabsContent>
          <TabsContent value="policies" className="mt-4 lg:mt-0">
            <RoleGuard module="Configuración" minAccess="full" fallback={null}>
              <MaintenancePoliciesTab />
            </RoleGuard>
          </TabsContent>
          <TabsContent value="contract-template" className="mt-4 lg:mt-0">
            <RoleGuard module="Configuración" minAccess="full" fallback={null}>
              <ContractTemplateTab />
            </RoleGuard>
          </TabsContent>
          <TabsContent value="fiscal" className="mt-4 lg:mt-0">
            <RoleGuard module="Configuración" minAccess="full" fallback={null}>
              <FiscalDataTab />
            </RoleGuard>
          </TabsContent>
          <TabsContent value="cxp-approval" className="mt-4 lg:mt-0">
            <RoleGuard module="Configuración" minAccess="full" fallback={null}>
              <CxpApprovalTab />
            </RoleGuard>
          </TabsContent>
        </div>
      </Tabs>
    </PageContainer>
  );
}
