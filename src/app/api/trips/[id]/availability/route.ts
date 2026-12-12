import { after, NextResponse } from "next/server";

import { prisma, withPrismaRetry } from "@/server/prisma";
import { expireStaleHolds } from "@/server/booking";
import { askSelfToRefresh } from "@/server/internalRequest";
import { readSiteState } from "@/server/siteState";
import { releaseDueHolds } from "@/server/storefrontSweep";
import { getTripRow } from "@/server/tripRow";
import { clientIp, handler, httpError, rateLimit } from "@/server/http";
import { revalidateSeatChanges, revalidateTrips } from "@/server/revalidate";
import { departureDigest } from "@/lib/departureDigest";
import { BRAND } from "@/lib/brand";
import { brandPublicTrip } from "@/lib/brandTrip";

type Ctx = { params: Promise<{ id: string }> };

/** Per server instance: a forged or replayed `seen` cannot make this rebuild pages over and over. */
const lastRefresh = new Map<string, number>();
const REFRESH_EVERY_MS = 10 * 60_000;

/**
 * GET /api/trips/:slug/availability?seen=<digest> — public. One trip's dates
 * as they are in the database right now, for the booking panel.
 *
 * The trip page is cached for up to a day and refreshed whenever this app or
 * the chatbot reports a change. This covers what was not reported: a hold that
 * ran out is released first (so the panel shows the seat as free), and when
 * `seen` — the dates the cached page was built with — differs from the
 * database, the trip's pages and the lists are refreshed for the next visitor.
 *
 * The booking itself never trusts this or the page: POST /api/bookings checks
 * the seats again under a row lock. Cached by the CDN for 20 seconds per page
 * version, so a busy page costs one function call every 20 seconds at most.
 */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  rateLimit(`availability:${clientIp(req)}`, { windowMs: 60_000, max: 30 });

  const { id } = await ctx.params;
  const seen = new URL(req.url).searchParams.get("seen");

  // Nothing was written to any trip or date since the kept rows were read, and no hold has run
  // out (server/siteState.ts): they are what the database would answer, without waking it.
  const state = await readSiteState();
  if (state?.current && !state.holdDue) {
    const row = await getTripRow(id);
    if (row?.isPublished) return answer(row.slug, brandPublicTrip(row).departures, seen);
  }
  if (state?.holdDue) revalidateSeatChanges(await releaseDueHolds());
  if (state && !state.current) after(() => askSelfToRefresh({ catchUp: true }).catch(() => false));

  const trip = await withPrismaRetry(() =>
    prisma.trip.findFirst({ where: { OR: [{ id }, { slug: id }], isPublished: true }, select: { id: true, slug: true, price: true, childPrice: true } }),
  );
  if (!trip) throw httpError(404, "Аялал олдсонгүй");

  // Releasing expired holds writes shared rows: only the primary brand's deployment does it.
  const { seatChanges } = BRAND.isPrimary && !state ? await expireStaleHolds({ tripId: trip.id }) : { seatChanges: [] };
  revalidateSeatChanges(seatChanges);

  // The same fares the page shows (lib/brandTrip.ts), so the digest matches the page's. The trip's
  // own fares go along: a date on sale with no fare of its own is compared with them (lib/dateDeals.ts).
  const departures = brandPublicTrip({
    price: trip.price,
    childPrice: trip.childPrice,
    departures: JSON.parse(JSON.stringify(
      await withPrismaRetry(() => prisma.departure.findMany({ where: { tripId: trip.id }, orderBy: { startDate: "asc" } })),
    )),
  }).departures;
  return answer(trip.slug, departures, seatChanges.length ? null : seen);
});

/** The dates, and a refresh of the cached page when it was built with other ones. */
function answer(slug: string, departures: Parameters<typeof departureDigest>[0], seen: string | null) {
  const digest = departureDigest(departures);
  if (seen && seen !== digest && Date.now() - (lastRefresh.get(slug) ?? 0) > REFRESH_EVERY_MS) {
    lastRefresh.set(slug, Date.now());
    revalidateTrips([slug], { announce: false });
  }
  const res = NextResponse.json({ departures, digest });
  res.headers.set("Cache-Control", "public, max-age=0, s-maxage=20");
  return res;
}
