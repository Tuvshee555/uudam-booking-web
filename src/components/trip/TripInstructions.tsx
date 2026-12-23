import { ChevronDown } from "lucide-react";

import { TRAVEL_GUIDE } from "@/lib/travelGuide";

/**
 * «Аяллын заавар» on a trip page: the trip's own instructions first (one paragraph a line), then the general
 * travellers' guide, one folded section per question so a phone page stays short.
 */
export default function TripInstructions({ own }: { own: string[] }) {
  return (
    <div className="space-y-5 text-[15px] leading-relaxed text-foreground">
      {own.length > 0 && <div className="space-y-3">{own.map((line, index) => <p key={index}>{line}</p>)}</div>}
      <div className="divide-y divide-border border-y border-border">
        {TRAVEL_GUIDE.map((section) => (
          <details key={section.title} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              {section.title}
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-4 pb-5">
              {section.groups.map((group, index) => (
                <div key={group.title ?? index}>
                  {group.title && <p className="mb-1.5 font-medium">{group.title}</p>}
                  <ul className="list-disc space-y-1.5 pl-5 text-[14.5px]">{group.lines.map((line) => <li key={line}>{line}</li>)}</ul>
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
