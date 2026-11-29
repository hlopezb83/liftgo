import { Button } from "@/components/ui/button";
import type { MouseEvent } from "react";

interface Props {
  label: string;
  sections: readonly { id: string; label: string }[];
}

function jumpToSection(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();

  const heading = document.getElementById(event.currentTarget.hash.slice(1));
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: "start" });
}

export function SettingsSectionLinks({ label, sections }: Props) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1">
      {sections.map(({ id, label: sectionLabel }) => (
        <Button key={id} asChild variant="link" size="sm" className="min-h-11 px-2 sm:min-h-0">
          <a href={`#${id}`} onClick={jumpToSection}>{sectionLabel}</a>
        </Button>
      ))}
    </nav>
  );
}