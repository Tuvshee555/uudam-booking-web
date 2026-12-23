"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";

import { BRAND } from "@/lib/brand";
import { CONTACT, formatPhone } from "@/lib/contact";
import { availability, upcomingDepartures } from "@/lib/departures";
import { departureDateKey } from "@/lib/departureDate";
import { ulaanbaatarDay } from "@/lib/calendar";
import { ageBandsFor, formatMnt, hasKnownTripPrice, passengerFareLabel, resolvePrices, INFANT_FARE_ASK } from "@/lib/pricing";
import { formatAdultOption, formatPassengerOption, hasVariablePricing } from "@/lib/tripPriceOptions";
import { formatDayList, priceTableBlocks } from "@/lib/tripPriceTable";
import { formatHotelName } from "@/lib/hotelLinks";
import { dayMealView, syncedMealsByDay } from "@/lib/itineraryMeals";
import { tripGalleryImages } from "@/lib/tripMedia";
import { introText, oneParagraph, remarksBeyondTable, withoutFileRemarks } from "@/lib/printSheet";
import { tripInstructions } from "@/lib/tripInstructions";
import type { CheckupList } from "@/lib/healthCheckup";
import type { Trip } from "@/types/trip";
import { useContactPhones } from "@/components/site/ContactProvider";

const subscribeNothing = () => () => {};

/** A table of the PDF: a header row and plain rows. */
type Table = { head: string[]; rows: Array<{ key: string; cells: ReactNode[] }>; amounts: number[] };

/**
 * One table for every bookable date: dates that cost the same share a row
 * (hotel and package rows stay apart, under their dates).
 */
function priceTable(trip: Trip, now: number): Table {
  const departures = upcomingDepartures(trip, now);
  const bands = ageBandsFor(trip.sourceMetadata);
  const year = Number(ulaanbaatarDay(now).slice(0, 4));
  const amounts: number[] = [];
  const money = (value: number | null | undefined) => {
    if (typeof value === "number") amounts.push(value);
  };

  if (hasVariablePricing(trip)) {
    const blocks = priceTableBlocks(trip, departures);
    const columns = [...new Map(blocks.flatMap((block) => block.bands).map((band) => [band.key, band])).values()];
    const hotel = blocks.some((block) => block.showHotel);
    const pack = blocks.some((block) => block.showPackage);
    const option = !hotel && !pack && blocks.some((block) => block.rows.length > 1);
    const single = blocks.some((block) => block.showSingle);
    const head = [
      "Хөдлөх өдөр",
      ...(hotel ? ["Буудал"] : []),
      ...(pack ? ["Багц"] : []),
      ...(option ? ["Сонголт"] : []),
      `Том хүн${bands.adult ? ` (${bands.adult})` : ""}`,
      ...columns.map((band) => band.label),
      ...(single ? ["Ганц өрөө"] : []),
    ];
    const rows = blocks.flatMap((block) =>
      block.rows.filter((row) => row.available).map((row, index) => {
        money(row.adult);
        money(row.singleSupplement);
        row.passengers.forEach((passenger) => money(passenger.price));
        return {
          key: `${block.key}-${row.key}`,
          cells: [
            index === 0 ? formatDayList(block.days, year) : "",
            ...(hotel ? [formatHotelName(row.hotel)] : []),
            ...(pack ? [row.packageLabel || "—"] : []),
            ...(option ? [row.rowLabel || "—"] : []),
            formatAdultOption(row),
            ...columns.map((band) => {
              const fare = row.passengers.find((passenger) => passenger.key === band.key);
              return fare ? formatPassengerOption(fare) : "—";
            }),
            ...(single ? [row.singleSupplement ? `+${formatMnt(row.singleSupplement)}` : "—"] : []),
          ],
        };
      }),
    );
    return { head, rows, amounts };
  }

  const groups = new Map<string, { days: string[]; cells: string[] }>();
  for (const departure of departures) {
    if (!availability(departure).selectable) continue;
    const prices = resolvePrices(trip, departure);
    money(prices.adult);
    money(prices.child);
    money(prices.infant);
    const cells = [
      hasKnownTripPrice(prices.adult) ? formatMnt(prices.adult) : "Үнэ лавлах",
      passengerFareLabel(trip.sourceMetadata, "child", prices.child),
      passengerFareLabel(trip.sourceMetadata, "infant", prices.infant),
    ];
    const group = groups.get(cells.join("|"));
    if (group) group.days.push(departureDateKey(departure.startDate));
    else groups.set(cells.join("|"), { days: [departureDateKey(departure.startDate)], cells });
  }
  return {
    head: ["Хөдлөх өдөр", `Том хүн${bands.adult ? ` (${bands.adult})` : ""}`, `Хүүхэд${bands.child ? ` (${bands.child})` : ""}`, `Нярай${bands.infant ? ` (${bands.infant})` : ""}`],
    rows: [...groups.entries()].map(([key, group]) => ({ key, cells: [formatDayList(group.days, year), ...group.cells] })),
    amounts,
  };
}

/** «Суудал дүүрсэн: …», «4 суудал үлдсэн: …» — each seat state once, with its dates. */
function seatLines(trip: Trip, now: number): string[] {
  const year = Number(ulaanbaatarDay(now).slice(0, 4));
  const byLabel = new Map<string, string[]>();
  for (const departure of upcomingDepartures(trip, now)) {
    const { label, tone } = availability(departure);
    if (tone === "open" && !/\d/.test(label)) continue;
    byLabel.set(label, [...(byLabel.get(label) ?? []), departureDateKey(departure.startDate)]);
  }
  return [...byLabel].map(([label, days]) => `${label}: ${formatDayList(days, year)}`);
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-1 mt-3 border-b pb-0.5 text-[11pt] font-bold uppercase tracking-wide" style={{ color: BRAND.navyHex, borderColor: BRAND.goldHex, breakAfter: "avoid" }}>
      {children}
    </h2>
  );
}

function Lines({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="font-bold">{title}</p>
      <ul>
        {items.map((item) => <li key={item}>• {oneParagraph(item)}</li>)}
      </ul>
    </div>
  );
}

/**
 * The trip's downloaded PDF: a few A4 pages, hidden on screen. Printing shows
 * this and nothing else of the page (globals.css, [data-print-sheet]).
 */
export default function TripPrintSheet({
  trip,
  title,
  facts,
  about,
  checkupLists,
  hotels,
  notes,
}: {
  trip: Trip;
  title: string;
  /** Duration, places, kind of trip. */
  facts: string[];
  about: string;
  checkupLists: CheckupList[];
  hotels: string[];
  /** The site-wide note and this trip's own. */
  notes: string[];
}) {
  // Built in the browser only: the server HTML carries the trip once, not twice.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [now] = useState(() => Date.now());
  const phones = useContactPhones();
  if (!mounted) return null;

  const table = priceTable(trip, now);
  const shown = new Set(table.amounts);
  const photos = tripGalleryImages(trip).slice(0, 3);
  const meals = syncedMealsByDay(trip.sourceMetadata, trip.itinerary);
  const remarks = remarksBeyondTable([...trip.childPriceNotes, ...trip.extraFees, ...trip.roomPrices], shown);
  const numbers = [phones.phone, ...phones.otherPhones].filter(Boolean).map(formatPhone).join(", ");
  // Hotels the price table already names are not listed a second time.
  const stay = table.head.includes("Буудал") ? [] : [...new Set((hotels.length ? hotels : [trip.hotel ?? ""]).map(withoutFileRemarks).filter(Boolean))];
  const intro = introText(about, trip.summary);
  const instructions = tripInstructions(trip.sourceMetadata);

  return (
    <div data-print-sheet className="hidden bg-white text-[9.5pt] leading-snug text-neutral-900 print:block">
      <div className="flex items-center justify-between gap-4 border-b-2 pb-1.5" style={{ borderColor: BRAND.navyHex }}>
        <p className="text-[12pt] font-bold" style={{ color: BRAND.navyHex }}>{BRAND.name}</p>
        <p className="font-semibold">Утас: {numbers}</p>
      </div>

      <h1 className="mt-2 text-[17pt] font-bold leading-tight" style={{ color: BRAND.navyHex }}>{title}</h1>
      <p className="mt-0.5 font-semibold">{facts.filter(Boolean).join(" · ")}</p>
      {intro && <p className="mt-1">{intro}</p>}

      {photos.length > 0 && (
        <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${photos.length}, minmax(0, 1fr))` }}>
          {photos.map((src) => (
            <div key={src} className="relative h-[34mm] overflow-hidden rounded">
              <Image src={src} alt="" fill sizes="320px" className="object-cover" />
            </div>
          ))}
        </div>
      )}

      <Heading>Үнэ ба огноо (нэг хүн)</Heading>
      {table.rows.length > 0 ? (
        <table className="w-full border-collapse text-left text-[9pt]">
          <thead>
            <tr>
              {table.head.map((label) => <th key={label} className="border border-neutral-300 bg-neutral-100 px-1.5 py-0.5 align-top font-bold">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.key} style={{ breakInside: "avoid" }}>
                {row.cells.map((cell, index) => <td key={index} className="border border-neutral-300 px-1.5 py-0.5 align-top tabular-nums">{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Боломжтой огноо, үнийг ажилтнаас лавлана уу.</p>
      )}
      {seatLines(trip, now).map((line) => <p key={line} className="mt-0.5 font-semibold">{line}</p>)}
      {table.head.every((label) => !/нярай/i.test(label)) && <p className="mt-0.5">Нярай хүүхдийн үнэ: {INFANT_FARE_ASK}.</p>}
      {remarks.map((line) => <p key={line} className="mt-0.5">{line}</p>)}

      {trip.itinerary.length > 0 && (
        <>
          <Heading>Өдөр тутмын хөтөлбөр</Heading>
          {trip.itinerary.map((day, index) => {
            const included = dayMealView(day.meals, meals[index]).slots.filter((slot) => slot.state === "included").map((slot) => slot.label.toLowerCase());
            const extra = [included.length ? `Хоол: ${included.join(", ")}` : "", day.accommodation ? `Буудал: ${withoutFileRemarks(day.accommodation)}` : ""].filter(Boolean).join(" · ");
            return (
              <div key={day.id} className="mb-1" style={{ breakInside: "avoid" }}>
                <p className="font-bold">
                  <span style={{ color: BRAND.navyHex }}>{day.dayNumber || index + 1}-р өдөр.</span> {day.title}
                  {extra && <span className="font-normal text-neutral-500"> — {extra}</span>}
                </p>
                {day.description && <p>{oneParagraph(day.description)}</p>}
              </div>
            );
          })}
        </>
      )}

      {checkupLists.length > 0 && (
        <>
          <Heading>Шинжилгээ</Heading>
          {checkupLists.map((list) => (
            <div key={list.title} className="mb-1">
              <p className="font-bold">{list.title}</p>
              {list.groups.map((group) => (
                <p key={group.title}>
                  {group.title && <span className="font-semibold">{group.title}: </span>}
                  {[...group.items.map((item) => (item.detail ? `${item.label} (${item.detail})` : item.label)), ...group.notes].join(", ")}
                </p>
              ))}
              {list.notes.map((note) => <p key={note}>{note}</p>)}
            </div>
          ))}
        </>
      )}

      {(trip.included.length > 0 || trip.excluded.length > 0) && (
        <>
          <Heading>Үнийн багц</Heading>
          <div className="grid grid-cols-2 gap-4">
            <Lines title="Багтсан" items={trip.included} />
            <Lines title="Багтаагүй" items={trip.excluded} />
          </div>
        </>
      )}

      {(stay.length > 0 || notes.length > 0 || trip.requirements || trip.cancellationPolicy || trip.meetingPoint) && (
        <>
          <Heading>Анхаарах зүйл</Heading>
          {stay.length > 0 && <p><span className="font-bold">Буудал:</span> {stay.join("; ")}</p>}
          {trip.meetingPoint && <p><span className="font-bold">Цугларах цэг:</span> {trip.meetingPoint}</p>}
          {trip.requirements && <p><span className="font-bold">Бичиг баримт:</span> {oneParagraph(trip.requirements)}</p>}
          {notes.map((note) => <p key={note}>{oneParagraph(note)}</p>)}
          {trip.cancellationPolicy && <p><span className="font-bold">Цуцлалт, буцаалт:</span> {oneParagraph(trip.cancellationPolicy)}</p>}
        </>
      )}

      {instructions.length > 0 && (
        <>
          <Heading>Аяллын заавар</Heading>
          {instructions.map((line, index) => <p key={index}>{line}</p>)}
        </>
      )}

      <p className="mt-3 border-t border-neutral-300 pt-1 text-[8.5pt] text-neutral-600" style={{ breakInside: "avoid" }}>
        Эцсийн үнийг захиалга баталгаажих үед ажилтан тодруулна. {numbers} · {CONTACT.address} · {BRAND.productionUrl.replace(/^https?:\/\//, "")}
      </p>
    </div>
  );
}
