"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";

import { availability } from "@/lib/departures";
import { departureDateKey } from "@/lib/departureDate";
import { dayTitle, WEEKDAYS_MN } from "@/lib/calendar";
import type { Departure } from "@/types/trip";
import { formatMnt } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { FeaturedChip, SaleChip, WasPrice, dateSale } from "./DateDeal";

function monthKey(value: string) { return departureDateKey(value).slice(0, 7); }
function millions(value: number) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 1_000_000);
}

/**
 * The trip's own departure calendar, and the one place its dates and prices are shown: a tab for
 * every month with a date, each date with its fare, the cheapest ones in green, full ones named.
 */
export default function DepartureDatePicker({
  departures,
  selectedId,
  onSelect,
  fareOf,
}: {
  departures: Departure[];
  selectedId: string | null;
  onSelect: (departure: Departure) => void;
  /** The lowest adult fare of a date, null when it is not published. */
  fareOf: (departure: Departure) => number | null;
}) {
  const months = [...new Set(departures.map((departure) => monthKey(departure.startDate)))].sort();
  const selected = departures.find((departure) => departure.id === selectedId);
  const [shownMonth, setShownMonth] = useState(() => selected ? monthKey(selected.startDate) : months[0] || "");
  const current = months.includes(shownMonth) ? shownMonth : months[0];
  const tabs = useRef<HTMLDivElement>(null);

  // A date picked elsewhere can be months ahead: bring its tab into the strip, never scrolling the page.
  useEffect(() => {
    const strip = tabs.current;
    const tab = strip?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (strip && tab) strip.scrollLeft = tab.offsetLeft - strip.offsetLeft - (strip.clientWidth - tab.clientWidth) / 2;
  }, [current]);

  if (!current) {
    return (
      <p className="rounded-lg bg-secondary/70 p-4 text-[13.5px] leading-relaxed text-foreground">
        Энэ аялалд одоогоор товлосон огноо алга. Хүссэн огноогоо ажилтанд хэлээрэй, боломжтой огноог тодруулж өгнө.
      </p>
    );
  }
  const [year, month] = current.split("-").map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leading = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const open = departures.filter((departure) => availability(departure).selectable);
  const fares = open.map(fareOf).filter((value): value is number => value !== null);
  const cheapest = fares.length ? Math.min(...fares) : null;
  // Worth pointing out only when some date costs more.
  const marksCheapest = cheapest !== null && fares.some((value) => value > cheapest);
  const hasTight = open.some((departure) => availability(departure).tone === "tight");
  const hasSale = open.some((departure) => dateSale(departure));
  const hasFeatured = open.some((departure) => departure.isFeatured === true);
  const seats = selected ? availability(selected) : null;
  const sale = selected && seats?.selectable ? dateSale(selected) : null;
  const byDay = new Map(departures.filter((departure) => monthKey(departure.startDate) === current)
    .map((departure) => [Number(departureDateKey(departure.startDate).slice(8, 10)), departure]));

  return (
    <div>
      <div ref={tabs} role="group" aria-label="Сар сонгох" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-1">
        {months.map((key, index) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === current}
            onClick={() => setShownMonth(key)}
            className={cn("h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold tabular-nums transition-colors focus-ring",
              key === current ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground hover:bg-border")}
          >
            {Number(key.slice(5))}-р сар
            {index > 0 && key.slice(0, 4) !== months[index - 1].slice(0, 4) && <span className="ml-1 font-normal opacity-80">{key.slice(0, 4)}</span>}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[12px] font-semibold text-muted-foreground" aria-hidden="true">
        {WEEKDAYS_MN.map((day) => <span key={day} className="py-1">{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: leading }, (_, i) => <span key={`blank-${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const day = i + 1;
          const departure = byDay.get(day);
          if (!departure) return <span key={day} className="flex h-10 items-center justify-center text-[13px] tabular-nums text-muted-foreground/55">{day}</span>;
          const state = availability(departure);
          const fare = fareOf(departure);
          const active = departure.id === selectedId;
          const full = !state.selectable;
          const daySale = full ? null : dateSale(departure);
          const featured = !full && departure.isFeatured === true;
          const low = marksCheapest && !full && fare === cheapest;
          return (
            <button key={day} type="button" disabled={full} onClick={() => onSelect(departure)} aria-pressed={active}
              className={cn("relative flex h-[52px] flex-col items-center justify-center rounded-lg border leading-none transition-colors focus-ring",
                active ? "border-primary bg-primary text-primary-foreground"
                  : full ? "cursor-not-allowed border-transparent bg-secondary text-muted-foreground"
                    : "border-border bg-card text-foreground hover:border-primary",
                featured && !active && "border-gold ring-1 ring-inset ring-gold")}
            >
              {state.tone === "tight" && <span aria-hidden="true" className={cn("absolute right-1 top-1 h-1.5 w-1.5 rounded-full", active ? "bg-gold" : "bg-warning")} />}
              {daySale && daySale.percent > 0 && (
                <span aria-hidden="true" className={cn("absolute left-0.5 top-0.5 text-[9px] font-bold tabular-nums", active ? "text-primary-foreground" : "text-destructive")}>−{daySale.percent}%</span>
              )}
              <span className={cn("text-[15px] font-bold tabular-nums", full && "font-semibold line-through")}>{day}</span>
              <span className={cn("mt-1 text-[11px] tabular-nums", full ? "text-[9.5px]" : "font-semibold",
                active ? "" : daySale ? "text-destructive" : low ? "text-success" : full ? "" : "text-muted-foreground")}>
                {full ? "Дүүрсэн" : fare ? millions(fare) : "Лавлах"}
              </span>
              <span className="sr-only">
                {`, ${dayTitle(departureDateKey(departure.startDate))}, ${state.label}${fare ? `, нэг том хүн ${formatMnt(fare)}` : ""}${low ? ", хамгийн хямд" : ""}${daySale ? `, хямдрал, хуучин үнэ ${formatMnt(daySale.original)}` : ""}${featured ? ", онцлох огноо" : ""}`}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
        <span>Нэг том хүний үнэ, сая ₮</span>
        {marksCheapest && [...byDay.values()].some((departure) => availability(departure).selectable && fareOf(departure) === cheapest) && <span className="font-semibold text-success">Хамгийн хямд</span>}
        {hasTight && <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-warning" /> Цөөн суудал</span>}
        {hasSale && <span className="flex items-center gap-1.5"><span aria-hidden="true" className="text-[11px] font-bold text-destructive">−%</span> Хямдрал</span>}
        {hasFeatured && <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px] border border-gold ring-1 ring-inset ring-gold" /> Онцлох</span>}
      </p>
      {selected && seats?.selectable && (
        <div role="status" className="mt-3 rounded-lg bg-secondary px-3.5 py-3">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14.5px] font-semibold text-foreground">
            {dayTitle(departureDateKey(selected.startDate))}
            {selected.endDate && (
              <>
                <ArrowRight className="h-4 w-4 text-gold-text" aria-label="буцах" />
                {dayTitle(departureDateKey(selected.endDate))}
              </>
            )}
          </p>
          <p className={cn("mt-1 text-[13px] font-semibold", seats.tone === "tight" ? "text-warning" : "text-success")}>{seats.label}</p>
          {(sale || selected.isFeatured === true) && (
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
              {selected.isFeatured === true && <FeaturedChip />}
              {sale && <><WasPrice value={sale.original} /><SaleChip percent={sale.percent} /></>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
