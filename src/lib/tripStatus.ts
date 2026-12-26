import type { Departure, Trip } from "@/types/trip";
import { availability, upcomingDepartures } from "./departures";

/**
 * What a card or a trip header can truthfully say about booking a trip:
 * the next date that is still open, that every upcoming date is full, or
 * that no date is scheduled (staff arrange one on request).
 */
export type TripStatus =
  | { kind: "open"; departure: Departure; tight: boolean; label: string; openCount: number }
  | { kind: "full" }
  | { kind: "no-dates" };

export function tripStatus(trip: Pick<Trip, "departures" | "travelling">, now: number = Date.now()): TripStatus {
  // On the road: its last date is behind it, whatever the row still says («Дүүрсэн»).
  if (trip.travelling) return { kind: "no-dates" };
  const upcoming = upcomingDepartures(trip as Trip, now);
  const open = upcoming.filter((departure) => availability(departure).selectable);
  if (open.length) {
    const seats = availability(open[0]);
    return { kind: "open", departure: open[0], tight: seats.tone === "tight", label: seats.label, openCount: open.length };
  }
  return upcoming.length ? { kind: "full" } : { kind: "no-dates" };
}
