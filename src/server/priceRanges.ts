import { cache } from "react";

import { prisma, withPrismaRetry } from "@/server/prisma";
import { pageData, TRIP_LISTS } from "@/server/pageData";
import { priceRangesFrom, PRICES, type PriceRange } from "@/lib/catalogFilters";

/** The staff-defined bands, kept until one is saved. */
export const getPriceBands = pageData("price-bands", () =>
  withPrismaRetry(() => prisma.priceBand.findMany({ orderBy: { sortOrder: "asc" } })), () => [TRIP_LISTS]);

/**
 * The catalogue's price filter: staff-defined bands if any, else the default
 * ranges. Read once per render, like the trip list (see getTripSummaries).
 */
export const getPriceRanges = cache(async (): Promise<PriceRange[]> => {
  try {
    return priceRangesFrom(await getPriceBands());
  } catch (error) {
    console.error("Price bands unavailable:", error);
    return PRICES;
  }
});
