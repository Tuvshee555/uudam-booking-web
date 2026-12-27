import { addDays } from "./travellingTrip";
import type { TravelWindow } from "./travellingTrip";

/** One group of a trip that is away: when it left and its last day. `start` is the stored departure time. */
export type TravellingGroup = TravelWindow & { start: string };

const LIVE = new Set(["OPEN", "ALMOST_FULL", "SOLD_OUT", "DEPARTED"]);

/**
 * The dates of a trip that groups really left on (owner, 2026-12-27: the calendar shows who is travelling now).
 *
 * The chatbot's sync marks every past date CANCELLED, the same mark a date staff took off gets. So such a date counts
 * only when it is on the trip's own date list, or when the trip's dates come from a weekly rule (it sells dates that
 * are not on the list) and the date a week later is real too. A paused date never counts: nobody knows it left.
 */
export function departedGroups(
  departures: { day: string; start: string; status: string }[],
  listedDays: string[],
  days: number | null,
): TravellingGroup[] {
  if (days === null || !Number.isInteger(days) || days < 1 || days > 90) return [];
  const listed = new Set(listedDays);
  const live = new Set(departures.filter((row) => LIVE.has(row.status)).map((row) => row.day));
  const cancelled = new Set(departures.filter((row) => row.status === "CANCELLED").map((row) => row.day));
  const weekly = [...live].some((day) => !listed.has(day));
  const real = (day: string): boolean =>
    live.has(day) || (cancelled.has(day) && (listed.has(day) || (weekly && real(addDays(day, 7)))));
  const seen = new Set<string>();
  return departures
    .filter((row) => row.status !== "PAUSED" && real(row.day) && !seen.has(row.day) && Boolean(seen.add(row.day)))
    .map((row) => ({ start: row.start, from: row.day, until: addDays(row.day, days - 1) }));
}

/** Left already, by the same clock that takes the date off sale (isUpcoming in lib/departures), and not home yet. */
export function isAway(group: TravellingGroup, today: string, now: number): boolean {
  return new Date(group.start).getTime() < now && group.from <= today && today <= group.until;
}
