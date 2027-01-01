import type { Prisma } from "@prisma/client";

import { prisma, withPrismaRetry } from "@/server/prisma";

export type FinishedTrip = { id: string; days: number | null; departed: string | null };

/**
 * Trips closed because their last date passed (publicInfoOnly) and off the lists. A closed trip staff publish again is
 * not among them: «Сайтад харагдана» means listed and found by search, with or without a date (owner, 2027-01-01).
 */
export function finishedTrips(): Promise<FinishedTrip[]> {
  return withPrismaRetry(() => prisma.$queryRaw<FinishedTrip[]>`
    SELECT t.id, t."durationDays" AS days,
      t."sourceMetadata"->'connectedSource'->'poster'->'public_archive'->>'departure_date' AS departed
    FROM "Trip" t
    WHERE t."sourceMetadata"->>'publicInfoOnly' = 'true' AND NOT t."isPublished"`);
}

/** What every public list, count and search shows: exactly the trips the admin marks «Сайтад харагдана». */
export const ON_SALE = { isPublished: true } satisfies Prisma.TripWhereInput;
