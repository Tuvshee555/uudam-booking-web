"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Maximize2, Minimize2 } from "lucide-react";

import type { TripWeatherPlace } from "@/lib/weather";
import { cn } from "@/lib/utils";

export type RouteStop = TripWeatherPlace & {
  /** "1–3-р өдөр": when the traveller is here, if known. */
  days?: string;
};

// The map library is large: it loads only when the map comes near the screen.
const RouteMapCanvas = dynamic(() => import("./RouteMapCanvas"), { ssr: false });

/**
 * The way from Ulaanbaatar to every stop, on a map people use with their hands: a button for each city flies there,
 * another opens it over the whole screen. Same places as the weather (found in the trip text, editable in admin).
 */
export default function RouteMap({ stops: given }: { stops: RouteStop[] }) {
  // Another departure date brings the same stops again: the map must not start over for that.
  const key = JSON.stringify(given);
  const stops = useMemo(() => JSON.parse(key) as RouteStop[], [key]);
  const frame = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [full, setFull] = useState(false);
  /** Which stop the map shows; null is the whole way. `turn` lets the same button be pressed twice. */
  const [view, setView] = useState<{ stop: number | null; turn: number }>({ stop: null, turn: 0 });

  useEffect(() => {
    if (!frame.current) return;
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setNear(true); watcher.disconnect(); }
    }, { rootMargin: "500px" });
    watcher.observe(frame.current);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setFull(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener("keydown", onKey); };
  }, [full]);

  if (!stops.length) return null;
  const show = (stop: number | null) => setView((current) => ({ stop, turn: current.turn + 1 }));
  const chip = (active: boolean) => cn("inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold transition-colors focus-ring",
    active ? "bg-primary text-primary-foreground" : "border border-border bg-card text-foreground hover:border-primary");

  return (
    <div className={cn(full ? "fixed inset-0 z-[80] flex flex-col bg-background" : "isolate")}>
      <div ref={frame} className={cn("relative overflow-hidden bg-[#a9cfe0]", full ? "min-h-0 flex-1" : "h-[400px] rounded-2xl sm:h-[500px]")}>
        {near && <RouteMapCanvas stops={stops} view={view} full={full} onPick={show} />}
        <button type="button" onClick={() => setFull(!full)}
          className="absolute left-3 top-3 z-10 inline-flex h-11 items-center gap-2 rounded-full bg-navy-night px-4 text-[14px] font-semibold text-white shadow-lg transition-colors hover:bg-[#0d3357] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold">
          {full ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
          {full ? "Жижигрүүлэх" : "Бүтэн дэлгэцээр"}
        </button>
      </div>
      <div className={cn("no-scrollbar flex gap-2 overflow-x-auto", full ? "p-3" : "mt-3 pb-1")} role="group" aria-label="Газрын зураг дээр харах">
        <button type="button" aria-pressed={view.stop === null} onClick={() => show(null)} className={chip(view.stop === null)}>Бүх зам</button>
        {stops.map((stop, index) => (
          <button key={`${stop.lat},${stop.lon}`} type="button" aria-pressed={view.stop === index} onClick={() => show(index)} className={chip(view.stop === index)}>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold text-[12px] font-bold text-navy-night">{index + 1}</span>
            {stop.name}
            {stop.days && <span className="font-normal opacity-90">{stop.days}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
