import { departureDateKey } from "./departureDate.js";
import { DESTINATIONS, tripDestinations } from "./destinations";

/**
 * The «Бүх аялал» file as data: trips grouped by place, one line per trip, its dates from today going
 * to the right, each date open, nearly full or full. Pure; departuresExportFile.ts draws it.
 */

export type ExportDeparture = { startDate: Date | string; status: string; seatsLeft: number | null };
export type ExportTrip = {
  title: string; country?: string | null; city?: string | null; destinations?: string[] | null;
  transportType?: string | null; departures: ExportDeparture[];
};

export type TravelKind = "direct" | "land_flight" | "land" | "cruise" | "none";
export type DateState = "open" | "few" | "full";
export type ExportDate = { day: string; state: DateState; note: string };
export type ExportLine = { kind: TravelKind; title: string; dates: ExportDate[] };
export type ExportPlace = { label: string; trips: ExportLine[] };

export const KIND_LABELS: Record<TravelKind, string> = {
  direct: "Шууд нислэг", land_flight: "Газар + нислэг", land: "Газрын аялал", cruise: "Круиз", none: "Аялал",
};
const KIND_ORDER = Object.keys(KIND_LABELS) as TravelKind[];
const KIND_BY_TYPE: Record<string, TravelKind> = { direct_flight: "direct", land_flight: "land_flight", land: "land", cruise: "cruise" };

/** This many seats or fewer is shown as nearly full, whether or not staff marked the date. */
const FEW_SEATS = 5;
const RANK: Record<DateState, number> = { open: 0, few: 1, full: 2 };
const OTHER = { key: "other", label: "Бусад" };

/** Words that are not names: staff type whole titles in capitals, and these go back to lower case. */
const COMMON = new Set(("АЯЛАЛ АЯЛЛЫН ХӨТӨЛБӨР ХӨТӨЛБӨРТЭЙ ХОТ ХОТЫН ХОТУУДЫН АРАЛ АРЛЫН ГАЗАР ГАЗРЫН НИСЛЭГ НИСЛЭГТЭЙ ХОСОЛСОН ШУУД ДАМЖИХ ДАМЖИН " +
  "ШИНЭ ОНЫ ЖИЛИЙН ХУДАЛДАА ХАЛУУН РАШААН ШИНЖИЛГЭЭТЭЙ ЭРҮҮЛ МЭНДИЙН БҮТЭН БИЕИЙН ТУСГАЙ ОРОЙН ЗООГТОЙ МАРШРУТ САРЫН ӨДӨР ӨДРИЙН ШӨНӨ").split(" "));
const ABBREVIATIONS = new Set(["МИАТ", "УБ"]);

/** A title typed in capitals, calmed down; everything else stays as typed. */
export function calmTitle(title: string): string {
  const text = title
    .replace(/\p{L}+/gu, (word) => {
      if (word.length < 2 || word !== word.toUpperCase() || ABBREVIATIONS.has(word)) return word;
      return COMMON.has(word) ? word.toLowerCase() : word[0] + word.slice(1).toLowerCase();
    })
    // One dash style between names; "2-р" and "Ө-1" stay as they are.
    .replace(/(?<=\p{L}{2})\s*[-–—•]+\s*(?=\p{L}{2})|\s+[-–—•]+\s*|\s*[-–—•]+\s+/gu, " – ")
    .replace(/([([])\s+/g, "$1")
    .replace(/\s+([)\]])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

/** The place a trip is listed under. Inner Mongolia is mostly the road to somewhere else, so it comes last. */
export function mainPlace<T extends { key: string }>(places: T[]): T | undefined {
  return places.find((place) => place.key !== "inner-mongolia") ?? places[0];
}

function dateOf(departure: ExportDeparture, day: string): ExportDate {
  const seats = departure.seatsLeft;
  if (departure.status === "SOLD_OUT" || (seats !== null && seats <= 0)) return { day, state: "full", note: "дүүрсэн" };
  const few = departure.status === "ALMOST_FULL" || (seats !== null && seats <= FEW_SEATS);
  return { day, state: few ? "few" : "open", note: seats !== null ? `${seats} суудал` : few ? "цөөн" : "суудалтай" };
}

/** A trip's bookable days from today, once each; a day sold twice shows its most open seats. */
function datesOf(trip: ExportTrip, today: string): ExportDate[] {
  const byDay = new Map<string, ExportDate>();
  for (const departure of trip.departures) {
    const day = departureDateKey(departure.startDate);
    if (day < today || ["CANCELLED", "DEPARTED", "PAUSED"].includes(departure.status)) continue;
    const date = dateOf(departure, day);
    const kept = byDay.get(day);
    if (!kept || RANK[date.state] < RANK[kept.state]) byDay.set(day, date);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export function departuresExport(trips: ExportTrip[], now: number): { today: string; places: ExportPlace[] } {
  const today = departureDateKey(new Date(now));
  const groups = new Map<string, ExportPlace>();
  for (const trip of trips) {
    const dates = datesOf(trip, today);
    if (!dates.length) continue;
    const place = mainPlace(tripDestinations(trip)) ?? OTHER;
    const group = groups.get(place.key) ?? { label: place.label, trips: [] };
    group.trips.push({ kind: KIND_BY_TYPE[trip.transportType ?? ""] ?? "none", title: calmTitle(trip.title), dates });
    groups.set(place.key, group);
  }
  const places = [...DESTINATIONS.map((destination) => destination.key), OTHER.key].flatMap((key) => groups.get(key) ?? []);
  for (const place of places) {
    place.trips.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.dates[0].day.localeCompare(b.dates[0].day) || a.title.localeCompare(b.title, "mn"));
  }
  return { today, places };
}
