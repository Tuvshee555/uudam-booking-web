import { ulaanbaatarDay } from "./calendar";

/**
 * A trip whose last group has left but is not home yet. The chatbot closes a trip on its departure day (nothing left
 * to sell), which took it off the website's lists while its travellers still needed the programme (owner,
 * 2026-12-26). Until the return day it stays in the lists as «Одоо явж байна»; after it only its link works.
 */
export type TravelWindow = { from: string; until: string };

/** "2026 оны 12 сарын 25", as the chatbot's sync writes a past date (chatbot endedTrip.ts pastDate), to "2026-12-25". */
export function pastDateKey(text: unknown): string | null {
  const match = typeof text === "string" ? /^(\d{4}) оны (\d{1,2}) сарын (\d{1,2})$/.exec(text.trim()) : null;
  if (!match) return null;
  const key = `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
  const date = new Date(`${key}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === key ? key : null;
}

/** "2030-12-31" and 1 is "2031-01-01". */
export function addDays(day: string, count: number): string {
  return new Date(new Date(`${day}T00:00:00Z`).getTime() + count * 86_400_000).toISOString().slice(0, 10);
}

/** First and last day of the trip's last group. Null when either is unknown: a return day is never guessed. */
export function travelWindow(departureDate: unknown, days: unknown): TravelWindow | null {
  const from = pastDateKey(departureDate);
  if (!from || typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 90) return null;
  return { from, until: addDays(from, days - 1) };
}

/** From the departure day to the return day, both included, in Ulaanbaatar. */
export function isTravelling(window: TravelWindow | null | undefined, now: number): boolean {
  if (!window) return false;
  const today = ulaanbaatarDay(now);
  return window.from <= today && today <= window.until;
}
