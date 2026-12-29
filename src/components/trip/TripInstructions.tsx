import { Check, ChevronDown, FileDown, X } from "lucide-react";

import PackingList from "@/components/trip/PackingList";
import { BackpackArt, PassportArt, SuitcaseArt } from "@/components/trip/TravelArt";
import { BAGS, CHINA_LIMITS, DO, DO_NOT, PASSPORT, POWER_BANK, POWER_BANK_CHINA, tripTraits } from "@/lib/travelEssentials";
import { instructionSections, isShortGuide, tripInstructions } from "@/lib/tripInstructions";

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group/part">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3.5 text-[15px] font-semibold focus-ring [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open/part:rotate-180" aria-hidden="true" />
      </summary>
      <div className="max-w-[70ch] space-y-4 pb-5">{children}</div>
    </details>
  );
}

/** The text's own number or dash hangs in the margin, so the eye finds the next rule. */
function Lines({ lines }: { lines: string[] }) {
  return (
    <div className="space-y-3 text-[14.5px]">
      {lines.map((line, index) => {
        const own = /^(\d+[.)]|[*•-])\s*(.+)$/.exec(line);
        return (
          <p key={index} className="flex gap-3">
            <span className="w-6 shrink-0 text-right font-semibold text-gold-text">{own && /\d/.test(own[1]) ? own[1] : "•"}</span>
            <span className="min-w-0">{own ? own[2] : line}</span>
          </p>
        );
      })}
    </div>
  );
}

const Heading = ({ children }: { children: React.ReactNode }) => <h3 className="text-[19px] font-semibold text-foreground">{children}</h3>;

/**
 * «Аяллын заавар» on a trip page: first what a traveller has to do, drawn and short (lib/travelEssentials.ts), then
 * the trip's own text (chatbot admin → Нөхцөл) in one closed fold, a subject a line. The PDF holds the general guide too.
 */
export default function TripInstructions({ trip }: { trip: Parameters<typeof tripTraits>[0] & { slug: string; sourceMetadata: Record<string, unknown> | null } }) {
  const { flies, china } = tripTraits(trip);
  const own = tripInstructions(trip.sourceMetadata);
  const sections = instructionSections(own);
  // Advice written for this very trip stands before the packing list; the long standard rules stand last.
  const short = isShortGuide(own);
  const ownFolds = sections.map((section, index) => (
    <Fold key={index} title={section.title ?? "Аялагчийн санамж"}><Lines lines={section.lines} /></Fold>
  ));

  return (
    <div className="space-y-12 text-[15px] leading-relaxed text-foreground">
      <div className="surface-night grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-5 overflow-hidden rounded-xl p-5 sm:gap-x-8 sm:p-8">
        <div>
          <h3 className="text-[20px] font-semibold leading-snug sm:text-[24px]">{PASSPORT.title}</h3>
          <p className="mt-2 max-w-[52ch]">{PASSPORT.text}</p>
        </div>
        <PassportArt className="w-24 sm:row-span-2 sm:w-36" />
        <div className="col-span-2 sm:col-span-1">
          <p className="font-semibold text-gold">{PASSPORT.childTitle}</p>
          {PASSPORT.child.map((line) => <p key={line} className="mt-1 max-w-[52ch]">{line}</p>)}
        </div>
      </div>

      {short && own.length > 0 && (
        <div>
          <Heading>Энэ аяллын зөвлөгөө</Heading>
          <div className="mt-3 divide-y divide-border border-y border-border">{ownFolds}</div>
        </div>
      )}

      {flies && (
        <div>
          <Heading>Юуг хаана нь хийх вэ?</Heading>
          <div className="mt-5 grid grid-cols-2 gap-5 sm:gap-10">
            {BAGS.map((bag) => (
              <div key={bag.key} className="sm:flex sm:items-start sm:gap-5">
                {bag.key === "checked"
                  ? <SuitcaseArt className="h-32 w-auto shrink-0" label={bag.weight} />
                  : <BackpackArt className="h-32 w-auto shrink-0" label={bag.weight} />}
                <div className="mt-3 min-w-0 sm:mt-1">
                  <p className="font-semibold">{bag.name}</p>
                  <ul className="mt-1.5 space-y-1.5 text-[14.5px] leading-snug">{bag.items.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5 text-[14.5px]">{POWER_BANK} {china && POWER_BANK_CHINA}</p>
        </div>
      )}

      <div>
        <Heading>Чемоданаа баглая</Heading>
        <div className="mt-4"><PackingList slug={trip.slug} /></div>
      </div>

      <div>
        <Heading>Хил дээр, замдаа</Heading>
        <div className="mt-3 grid gap-x-10 gap-y-3 sm:grid-cols-2">
          <ul className="space-y-3">
            {DO.map((line) => <li key={line} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-success" strokeWidth={2.75} aria-label="Болно" />{line}</li>)}
          </ul>
          <ul className="space-y-3">
            {DO_NOT.map((line) => <li key={line} className="flex gap-3"><X className="mt-0.5 h-5 w-5 shrink-0 text-destructive" strokeWidth={2.75} aria-label="Болохгүй" />{line}</li>)}
          </ul>
        </div>
        {china && (
          <p className="mt-6 rounded-lg bg-secondary px-4 py-3">
            <span className="font-semibold">Хятад руу нэг хүн авч орох дээд хэмжээ: </span>
            {CHINA_LIMITS.map((limit, index) => <span key={limit.label}>{index > 0 && ", "}{limit.label} <b className="whitespace-nowrap font-semibold">{limit.amount}</b></span>)}.
          </p>
        )}
      </div>

      <div>
        {!short && own.length > 0 && (
          <details className="group rounded-xl border border-border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl p-5 focus-ring [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-[17px] font-semibold">Аяллын бүрэн журам</span>
                <span className="mt-1 block text-[14px]">Хариуцлага, буцаалт, хил гаалийн дүрэм. Захиалахын өмнө нэг уншаарай.</span>
              </span>
              <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="divide-y divide-border border-t border-border px-5">{ownFolds}</div>
          </details>
        )}
        {/* A real file, not the print dialog: Messenger's own browser cannot print, and people forward it. */}
        <a href={`/api/trips/${encodeURIComponent(trip.slug)}/guide`} download className="mt-6 inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-[14px] font-semibold text-foreground hover:border-foreground/35 focus-ring print:hidden">
          <FileDown className="h-4 w-4" aria-hidden="true" />
          Зааврыг PDF-ээр татах
        </a>
      </div>
    </div>
  );
}
