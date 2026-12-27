import { ChevronDown, FileDown } from "lucide-react";

import { TRAVEL_GUIDE } from "@/lib/travelGuide";
import { isInstructionHeading } from "@/lib/tripInstructions";

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-4 pb-5">{children}</div>
    </details>
  );
}

/**
 * «Аяллын заавар» on a trip page: the trip's own instructions (chatbot admin → Нөхцөл), then the general travellers'
 * guide. A short note shows open; a long one folds like the guide's questions, so a phone page stays short.
 */
export default function TripInstructions({ own, slug }: { own: string[]; slug: string }) {
  const ownText = (
    <div className="space-y-2.5 text-[14.5px]">
      {own.map((line, index) => (isInstructionHeading(line) ? <p key={index} className="pt-2 font-semibold">{line}</p> : <p key={index}>{line}</p>))}
    </div>
  );
  return (
    <div className="space-y-5 text-[15px] leading-relaxed text-foreground">
      {own.length > 0 && own.length <= 5 && ownText}
      <div className="divide-y divide-border border-y border-border">
        {own.length > 5 && <Fold title="Аялагчийн санамж">{ownText}</Fold>}
        {TRAVEL_GUIDE.map((section) => (
          <Fold key={section.title} title={section.title}>
            {section.groups.map((group, index) => (
              <div key={group.title ?? index}>
                {group.title && <p className="mb-1.5 font-medium">{group.title}</p>}
                <ul className="list-disc space-y-1.5 pl-5 text-[14.5px]">{group.lines.map((line) => <li key={line}>{line}</li>)}</ul>
              </div>
            ))}
          </Fold>
        ))}
      </div>
      {/* A real file, not the print dialog: Messenger's own browser cannot print, and people forward it. */}
      <a href={`/api/trips/${encodeURIComponent(slug)}/guide`} download className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-[14px] font-semibold text-foreground hover:border-foreground/35 focus-ring print:hidden">
        <FileDown className="h-4 w-4" aria-hidden="true" />
        Зааврыг PDF-ээр татах
      </a>
    </div>
  );
}
