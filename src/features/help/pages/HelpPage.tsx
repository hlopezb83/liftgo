import { useState } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { PageContainer } from "@/components/layout/PageContainer";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserRole } from "@/hooks/rbac";
import { HelpPageHeader } from "../components/HelpPageHeader";
import { ManualSections } from "../components/ManualSections";
import { ManualEmptyCard, ManualGeneratingCard } from "../components/ManualStateCards";
import { useUserManual } from "../hooks/useUserManual";

export default function HelpPage() {
  const {
    manual, isLoading, isError, error, refetch, generate, isGenerating,
    versions, versionsIsLoading, versionsIsError, versionsError, refetchVersions,
    selectedVersion, setSelectedVersion,
  } = useUserManual();
  const { data: role } = useUserRole();
  const [search, setSearch] = useState("");
  const isAdmin = role === "admin";

  const query = search.toLowerCase();
  const filteredSections = (manual?.content ?? [])
    .map((section, index) => ({ ...section, id: `section-${index}` }))
    .filter((section) => section.title.toLowerCase().includes(query) || section.content.toLowerCase().includes(query));

  if (isLoading) {
    return (
      <PageContainer maxWidth="wide">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-10 w-full" />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </PageContainer>
    );
  }

  // A-02: si la query del manual falló, NO invitar a regenerar (ManualEmptyCard)
  // sobre un error de red — mostrar estado de error con reintento.
  if (isError) {
    return (
      <PageContainer maxWidth="wide">
        <QueryErrorState entity="el manual de usuario" error={error} onRetry={() => { void refetch(); }} />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="wide">
      <HelpPageHeader
        manualVersion={manual?.version}
        generatedAt={manual?.generated_at}
        versions={versions}
        selectedVersion={selectedVersion}
        onSelectVersion={setSelectedVersion}
        isAdmin={isAdmin}
        isGenerating={isGenerating}
        hasManual={!!manual}
        onGenerate={() => generate()}
      />

      {versionsIsLoading && (
        <p className="text-xs text-muted-foreground">Cargando versiones del manual…</p>
      )}
      {versionsIsError && (
        <QueryErrorState
          entity="las versiones del manual"
          error={versionsError}
          onRetry={() => { void refetchVersions(); }}
          bare
        />
      )}

      {isGenerating && <ManualGeneratingCard />}
      {!manual && !isGenerating && <ManualEmptyCard isAdmin={isAdmin} onGenerate={() => generate()} />}
      {manual && !isGenerating && (
        <ManualSections key={manual.id} search={search} onSearchChange={setSearch} sections={filteredSections} />
      )}
    </PageContainer>
  );
}
