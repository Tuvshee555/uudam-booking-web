import { dayTitle } from "./calendar";
import { departureDateKey } from "./departureDate.js";
import { canonicalPath } from "./locales";
import { formatTripDuration, formatTripTitle } from "./tripDisplay";

/**
 * «Бүх аялал» for staff: every departure date from today, one line each, hidden trips and cancelled dates included,
 * split by how the trip travels, with what is missing. Pure; the admin route turns it into an Excel file.
 */

type Row = Record<string, unknown>;
export type ExportDeparture = {
  startDate: Date | string; endDate: Date | string | null; status: string; seatsLeft: number | null; seatsTotal: number | null;
  price: number | null; childPrice: number | null; infantPrice: number | null; salePrice: number | null;
  /** Set once a date's sale is applied (dateDeals.ts): the regular fare the sale replaced. */
  originalPrice?: number | null;
};
export type ExportTrip = {
  slug: string; title: string; isPublished: boolean; hotel: string | null; durationDays: number; durationNights: number;
  price: number | null; childPrice: number | null; infantPrice: number | null; sourceMetadata: unknown; departures: ExportDeparture[];
};

export type TravelKind = "direct" | "land" | "other";
export type DateState = "open" | "few" | "full" | "paused" | "cancelled";
export const STATE_LABELS: Record<DateState, string> = {
  open: "Нээлттэй", few: "Цөөн суудал", full: "Дүүрсэн", paused: "Түр хаасан", cancelled: "Цуцлагдсан",
};

export type ExportLine = {
  kind: TravelKind; kindLabel: string; day: string; weekday: string; returnDay: string; title: string; duration: string;
  state: DateState; seatsLeft: number | null; seatsTotal: number | null; adult: number | null; child: number | null;
  infant: number | null; sale: number | null; regular: number | null; options: string; hotel: string; visible: boolean; missing: string; path: string;
};
export type MissingLine = { title: string; kindLabel: string; visible: boolean; missing: string; path: string };

const record = (value: unknown): Row => (value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {});
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.map(record) : []);
/** Below this a figure is not a published fare: a bare 0 means "not filled in" on the website too. */
const fare = (value: unknown): number | null => (typeof value === "number" && value >= 1000 ? value : null);
const FREE_NOTE = /үнэгүй/iu;

function travelKind(metadata: Row): { kind: TravelKind; label: string } {
  const type = String(metadata.transport_type || "");
  if (type === "direct_flight") return { kind: "direct", label: "Шууд нислэг" };
  if (type === "land_flight") return { kind: "land", label: "Газар нислэг хосолсон" };
  if (type === "land") return { kind: "other", label: "Газрын аялал" };
  if (type === "cruise") return { kind: "other", label: "Круиз" };
  return { kind: "other", label: "Төрөл бөглөөгүй" };
}

function stateOf(departure: ExportDeparture): DateState {
  if (departure.status === "CANCELLED") return "cancelled";
  if (departure.status === "SOLD_OUT") return "full";
  if (departure.status === "PAUSED") return "paused";
  if (departure.seatsLeft !== null && departure.seatsLeft <= 0) return "full";
  return departure.status === "ALMOST_FULL" ? "few" : "open";
}

/** The date's own price rows: its infant fare, and every choice when one date is sold at several prices. */
function dateRows(metadata: Row, day: string): Row[] {
  return rows(metadata.price_groups).filter((group) => Array.isArray(group.dates) && group.dates.includes(day));
}

/** A row's infant fare; 0 only when the row itself says the infant travels free (the website's own rule). */
function rowInfant(group: Row): number | null {
  const band = rows(group.passenger_prices).find((entry) => /нярай/iu.test(String(entry.label || "")));
  const saysFree = band ? band.free === true || FREE_NOTE.test(String(band.note || "")) : group.infant_price_free === true || FREE_NOTE.test(String(group.note || ""));
  if (saysFree && Number(band ? band.price : group.infant_price) === 0) return 0;
  return fare(band?.price) ?? fare(group.infant_price);
}

/** One line in one cell: two choices are named, more are given as their lowest and highest fare. */
function optionsText(groups: Row[]): string {
  const priced = groups.filter((group) => fare(group.adult_price) !== null);
  const amounts = priced.map((group) => Number(group.adult_price));
  if (new Set(amounts).size < 2) return "";
  const money = (value: number) => value.toLocaleString("en-US");
  if (priced.length > 2) return `${money(Math.min(...amounts))}–${money(Math.max(...amounts))} (${priced.length} сонголт)`;
  return priced.map((group) => `${String(group.hotel || group.label || "сонголт")}: ${money(Number(group.adult_price))}`).join(" · ");
}

/** The price rows cut down to what a line reads, for a cached copy of every trip. */
export function slimPriceRows(value: unknown) {
  return rows(value).map((group) => ({
    dates: group.dates, hotel: group.hotel, adult_price: group.adult_price, infant_price: group.infant_price,
    infant_price_free: group.infant_price_free, note: group.note,
    passenger_prices: rows(group.passenger_prices).filter((entry) => /нярай/iu.test(String(entry.label || ""))),
  }));
}

export function departuresExport(trips: ExportTrip[], now: number) {
  const today = departureDateKey(new Date(now));
  const lines: ExportLine[] = [];
  const missing: MissingLine[] = [];

  for (const trip of trips) {
    const metadata = record(trip.sourceMetadata);
    const { kind, label } = travelKind(metadata);
    const title = formatTripTitle(trip.title);
    const path = canonicalPath(`/trips/${trip.slug}`);
    const hotel = (trip.hotel || "").trim();
    const own: ExportLine[] = [];

    for (const departure of trip.departures) {
      const day = departureDateKey(departure.startDate);
      if (day < today || departure.status === "DEPARTED") continue;
      const groups = dateRows(metadata, day);
      const adult = fare(departure.price ?? trip.price);
      const child = fare(departure.childPrice ?? trip.childPrice);
      const infant = fare(departure.infantPrice ?? trip.infantPrice) ?? groups.map(rowInfant).find((value) => value !== null) ?? null;
      const sale = fare(departure.salePrice);
      const state = stateOf(departure);
      const stale = state === "full" && (departure.seatsLeft ?? 0) > 0;
      own.push({
        kind, kindLabel: label, day, weekday: dayTitle(day).split(", ")[1] ?? "",
        returnDay: departure.endDate ? departureDateKey(departure.endDate) : "",
        title, duration: formatTripDuration(trip.durationDays, trip.durationNights),
        state, seatsLeft: departure.seatsLeft, seatsTotal: departure.seatsTotal,
        adult, child, infant, sale: sale !== null && adult !== null && sale < adult ? sale : null,
        regular: adult !== null && (departure.originalPrice ?? 0) > adult ? departure.originalPrice! : null,
        options: optionsText(groups), hotel, visible: trip.isPublished, path,
        missing: [
          adult === null && "үнэ", child === null && "хүүхдийн үнэ", infant === null && "нярайн үнэ", !hotel && "буудал",
          stale && `дүүрсэн ч ${departure.seatsLeft} суудал бичээтэй`,
        ].filter(Boolean).join(", "),
      });
    }
    lines.push(...own);

    // One row per trip for what is missing; a hidden trip with nothing ahead is simply old.
    if (!own.length && !trip.isPublished) continue;
    const count = (test: (line: ExportLine) => boolean, what: string) => {
      const n = own.filter((line) => line.state !== "cancelled" && test(line)).length;
      return n ? `${what} (${n} огноо)` : "";
    };
    const gaps = [
      !own.length && "Ирэх гарах өдөр алга",
      label === "Төрөл бөглөөгүй" && "Нислэг / газрын төрөл",
      count((line) => line.adult === null, "Үнэ"),
      count((line) => line.child === null, "Хүүхдийн үнэ"),
      count((line) => line.infant === null, "Нярайн үнэ"),
      own.length > 0 && !hotel && "Буудал",
      count((line) => line.seatsLeft === null && (line.state === "open" || line.state === "few"), "Үлдсэн суудлын тоо"),
      count((line) => line.state === "full" && (line.seatsLeft ?? 0) > 0, "Дүүрсэн ч үлдсэн суудал бичээтэй"),
    ].filter(Boolean);
    if (gaps.length) missing.push({ title, kindLabel: label, visible: trip.isPublished, missing: gaps.join("; "), path });
  }

  lines.sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title, "mn"));
  missing.sort((a, b) => Number(b.visible) - Number(a.visible) || a.title.localeCompare(b.title, "mn"));
  return {
    today,
    direct: lines.filter((line) => line.kind === "direct"),
    land: lines.filter((line) => line.kind === "land"),
    other: lines.filter((line) => line.kind === "other"),
    missing,
  };
}
