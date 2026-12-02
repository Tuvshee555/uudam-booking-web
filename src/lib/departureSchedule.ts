import type { Trip } from "@/types/trip";
import { dayTitle } from "@/lib/calendar";
import { departureDateKey } from "@/lib/departureDate";
import { availability, upcomingDepartures } from "@/lib/departures";
import { tripDestinations } from "@/lib/destinations";
import { canonicalPath } from "@/lib/locales";
import { hasKnownTripPrice } from "@/lib/pricing";
import { formatTripDuration, formatTripTitle } from "@/lib/tripDisplay";

export type ScheduleRow = {
  /** "2026-12-18", the Ulaanbaatar day. */
  day: string;
  weekday: string;
  title: string;
  duration: string;
  /** What an adult pays on this date; null when the fare is not set. */
  price: number | null;
  /** The regular fare, only while a sale on this date is in effect. */
  originalPrice: number | null;
  status: string;
  open: boolean;
  path: string;
};

/**
 * Every upcoming departure as the calendar page lists it: same dates, fares,
 * sales and seat labels. `dest` is the page's own destination filter.
 */
export function departureSchedule(trips: Trip[], now: number, dest: string | null = null): ScheduleRow[] {
  return trips
    .filter((trip) => !dest || tripDestinations(trip).some((destination) => destination.key === dest))
    .flatMap((trip) =>
      upcomingDepartures(trip, now).map((departure) => {
        const day = departureDateKey(departure.startDate);
        const seats = availability(departure);
        const fare = departure.price ?? trip.price;
        const price = hasKnownTripPrice(fare) ? fare : null;
        const regular = departure.originalPrice;
        return {
          day,
          weekday: dayTitle(day).split(", ")[1],
          title: formatTripTitle(trip.title),
          duration: formatTripDuration(trip.durationDays, trip.durationNights),
          price,
          originalPrice: seats.selectable && price !== null && typeof regular === "number" && price < regular ? regular : null,
          status: seats.label,
          open: seats.selectable,
          path: canonicalPath(`/trips/${trip.slug}`),
        };
      }),
    )
    .sort((a, b) => a.day.localeCompare(b.day) || Number(b.open) - Number(a.open));
}
