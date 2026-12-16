import { useMemo, useState } from "react";
import { DocumentIcon, SearchIcon } from "@/components/icons";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { renderSafeMarkdown } from "../lib/markdown";

interface Section { id: string; title: string; content: string }
interface Props {
  search: string;
  onSearchChange: (v: string) => void;
  sections: Section[];
}

export function ManualSections({ search, onSearchChange, sections }: Props) {
  const [openSections, setOpenSections] = useState<string[]>([]);
  const renderedById = useMemo(
    () => new Map(sections.map((section) => [section.id, renderSafeMarkdown(section.content)])),
    [sections],
  );
  return (
    <>
      <div className="relative">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar en el manual…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Buscar en el manual"
          className="pl-9"
        />
      </div>

      {sections.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">
          No se encontraron secciones que coincidan con "{search}"
        </p>
      ) : (
        <Accordion type="multiple" value={openSections} onValueChange={setOpenSections} className="space-y-2">
          {sections.map((section) => (
            <AccordionItem
              key={section.id}
              value={section.id}
              className="border rounded-lg px-4 bg-card"
            >
              <AccordionTrigger className="text-left font-semibold">
                <span className="flex items-center gap-2">
                  <DocumentIcon className="h-4 w-4 text-primary shrink-0" />
                  {section.title}
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <div dangerouslySetInnerHTML={{ __html: renderedById.get(section.id) ?? "" }} />
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </>
  );
}
