"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { SuitcaseArt } from "@/components/trip/TravelArt";
import { PACKING } from "@/lib/travelEssentials";
import { cn } from "@/lib/utils";

const keyOf = (slug: string) => `uudam.packed.${slug}`;

function read(slug: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(keyOf(slug)) ?? "[]");
    return Array.isArray(parsed) ? PACKING.map((item) => item.key).filter((key) => parsed.includes(key)) : [];
  } catch {
    return [];
  }
}

/** What to take, ticked off as it goes in the case. Kept in this browser, one list per trip. */
export default function PackingList({ slug }: { slug: string }) {
  const [packed, setPacked] = useState<string[]>([]);

  // After mount only: the server has no localStorage.
  useEffect(() => {
    const sync = () => setPacked(read(slug));
    sync();
  }, [slug]);

  const toggle = (key: string) => {
    const next = packed.includes(key) ? packed.filter((entry) => entry !== key) : [...packed, key];
    setPacked(next);
    try {
      localStorage.setItem(keyOf(slug), JSON.stringify(next));
    } catch {
      // Storage blocked: the ticks last until the page is closed.
    }
  };

  const done = packed.length === PACKING.length;
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-8">
      <div className="flex items-center gap-4 sm:w-32 sm:shrink-0 sm:flex-col sm:gap-2 sm:text-center print:hidden">
        <SuitcaseArt className="h-24 w-auto text-foreground sm:h-36" fill={packed.length / PACKING.length} />
        <p className="text-[14.5px] font-semibold text-foreground" aria-live="polite">
          {done ? "Бүгд бэлэн. Сайхан аялаарай!" : packed.length ? `${packed.length} / ${PACKING.length} бэлэн` : "Хийснээ дарж тэмдэглээрэй"}
        </p>
      </div>
      <ul className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 sm:gap-x-6">
        {PACKING.map((item) => {
          const checked = packed.includes(item.key);
          return (
            <li key={item.key}>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md py-1.5 text-[14.5px] leading-snug text-foreground sm:gap-3 sm:text-[15px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                <input type="checkbox" checked={checked} onChange={() => toggle(item.key)} className="peer sr-only" />
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors", checked ? "border-gold bg-gold" : "border-foreground/40 bg-card")} aria-hidden="true">
                  <Check className={cn("h-4 w-4 text-[hsl(211_58%_12%)] transition-transform duration-200 ease-out motion-reduce:transition-none", checked ? "scale-100" : "scale-0")} strokeWidth={3} />
                </span>
                <span className={cn(checked && "line-through decoration-foreground/50")}>{item.label}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
