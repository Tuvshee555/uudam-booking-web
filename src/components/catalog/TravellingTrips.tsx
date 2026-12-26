import TripCard from "@/components/trip/TripCard";
import type { Trip } from "@/types/trip";

/**
 * Trips whose last group is on the road (lib/travellingTrip.ts), under the ones on sale: their travellers still look
 * for the programme. Not bookable, and gone from here after the return day.
 */
export default function TravellingTrips({ trips }: { trips: Trip[] }) {
  if (!trips.length) return null;
  return (
    <section id="travelling" aria-labelledby="travelling-title" className="mt-16 scroll-mt-32 border-t border-border pt-10">
      <h2 id="travelling-title" className="display-3 text-foreground">Одоо явж байгаа аялал</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">Эдгээр аялал хөдөлсөн тул захиалга авахгүй. Хөтөлбөрийг аялал дуустал эндээс үзнэ.</p>
      <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-5 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-12">
        {trips.map((trip) => (
          <li key={trip.id}>
            <TripCard trip={trip} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 45vw, 30vw" />
          </li>
        ))}
      </ul>
    </section>
  );
}
