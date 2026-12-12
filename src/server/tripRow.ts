import { cache } from "react";

import { prisma, withPrismaRetry } from "@/server/prisma";
import { pageData, TRIP_LISTS, tripTag } from "@/server/pageData";
import { TRIP_INCLUDE } from "@/server/tripInput";

/**
 * One trip as its public page needs it, dates as ISO strings. Serves the page, its live dates
 * (api/trips/[id]/availability) and its weather, so a visit to any of them reads the database
 * only after the trip changed (server/pageData.ts).
 */
async function loadTripRow(slug: string) {
  return withPrismaRetry(() =>
    prisma.trip.findFirst({
      where: { slug, OR: [{ isPublished: true }, { sourceMetadata: { path: ["publicInfoOnly"], equals: true } }] },
      include: {
        ...TRIP_INCLUDE,
        testimonials: {
          where: { isPublished: true },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
      },
    }),
  );
}

export const getTripRow = cache(pageData("trip-row", loadTripRow, (slug) => [tripTag(slug)]));

/** The chatbot asks about a trip by its own id; this finds the trip's page. */
async function loadTripSlugs() {
  return withPrismaRetry(() =>
    prisma.trip.findMany({
      where: { OR: [{ isPublished: true }, { sourceMetadata: { path: ["publicInfoOnly"], equals: true } }] },
      select: { id: true, slug: true, sourceTripId: true },
    }),
  );
}

export const getTripSlugs = pageData("trip-slugs", loadTripSlugs, () => [TRIP_LISTS]);

/**
 * A short fingerprint of every public trip, to find the ones written since the cached pages were
 * built: by the chatbot, the other brand's website or a script (server/storefrontSweep.ts).
 */
export async function readTripFingerprints(): Promise<Record<string, string>> {
  const rows = await withPrismaRetry(() => prisma.$queryRaw<Array<{ slug: string; print: string }>>`
    SELECT t.slug, md5(t."updatedAt"::text || COALESCE(
      (SELECT string_agg(to_jsonb(d)::text, '|' ORDER BY d.id) FROM "Departure" d WHERE d."tripId" = t.id), '')) AS print
    FROM "Trip" t
    WHERE t."isPublished" OR t."sourceMetadata"->>'publicInfoOnly' = 'true'`);
  return Object.fromEntries(rows.map((row) => [row.slug, row.print]));
}
