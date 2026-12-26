import type { Prisma } from "@prisma/client";

import { prisma, withPrismaRetry } from "@/server/prisma";

export type FinishedTrip = { id: string; days: number | null; departed: string | null };

/**
 * Trips the chatbot closed because their last date passed (publicInfoOnly) and that have no date ahead. Judged by
 * that, not by isPublished alone: a save in the admin can publish such a trip again with nothing to sell (2026-12-24),
 * and it then stood among the trips on sale for good. A new date puts it back on sale at once.
 */
export function finishedTrips(): Promise<FinishedTrip[]> {
  return withPrismaRetry(() => prisma.$queryRaw<FinishedTrip[]>`
    SELECT t.id, t."durationDays" AS days,
      t."sourceMetadata"->'connectedSource'->'poster'->'public_archive'->>'departure_date' AS departed
    FROM "Trip" t
    WHERE t."sourceMetadata"->>'publicInfoOnly' = 'true'
      AND (NOT t."isPublished" OR NOT EXISTS (
        SELECT 1 FROM "Departure" d
        WHERE d."tripId" = t.id AND d."startDate" >= now() AND d.status::text NOT IN ('CANCELLED', 'DEPARTED')))`);
}

/** Published trips that are not finished: what every public list and count shows. */
export async function onSale(): Promise<Prisma.TripWhereInput> {
  return { isPublished: true, id: { notIn: (await finishedTrips()).map((trip) => trip.id) } };
}
