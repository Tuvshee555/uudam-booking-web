import { prisma } from "./prisma";
import { pageData, TRIP_LISTS } from "./pageData";
import { brandPublicTrip } from "@/lib/brandTrip";
import type { SearchableTrip } from "@/lib/tripAdvisor";

export type { SearchableTrip } from "@/lib/tripAdvisor";
export { searchTrips } from "@/lib/tripAdvisor";

/**
 * The published catalog as the on-site advisor reads it — the same Trip and
 * Departure rows the pages render, never a copy. Kept until a trip is saved
 * (server/pageData.ts), like the lists on the pages.
 */
export const loadSearchableTrips: () => Promise<SearchableTrip[]> = pageData("trip-search", () =>
    prisma.trip.findMany({
      where: { isPublished: true },
      take: 120,
      select: {
        id: true,
        slug: true,
        title: true,
        summary: true,
        price: true,
        image: true,
        country: true,
        city: true,
        destinations: true,
        durationDays: true,
        durationNights: true,
        category: { select: { categoryName: true } },
        categories: { select: { categoryName: true } },
        departures: {
          where: { startDate: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, status: { notIn: ["CANCELLED", "DEPARTED"] } },
          orderBy: { startDate: "asc" },
          // salePrice: the advisor quotes a date's sale fare, as the pages do (lib/dateDeals.ts).
          select: { id: true, startDate: true, price: true, status: true, seatsLeft: true, salePrice: true, isFeatured: true },
        },
      },
    }).then((trips) => trips.map(brandPublicTrip)), () => [TRIP_LISTS]);
