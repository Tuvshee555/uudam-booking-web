import { after } from "next/server";
import { BRAND } from "@/lib/brand";

import { expireStaleHolds } from "./booking";
import { askSelfToRefresh } from "./internalRequest";
import { prisma } from "./prisma";
import { revalidateSeatChanges, revalidateStorefront, revalidateTrips } from "./revalidate";
import { menuChangedSinceRender } from "./siteNavCache";
import { changedTrips, claimCatchUp, clearHoldDue, markSynced, noteHoldDue, readSiteState, readTripPrints, releaseCatchUp, type SiteState } from "./siteState";
import { readTripFingerprints } from "./tripRow";

const CHECK_EVERY_MS = 60_000;
/** Without the shared notes the database itself is asked, as often as before. */
const BLIND_SWEEP_EVERY_MS = 5 * 60_000;
let lastCheck = 0;
let lastBlindSweep = 0;

/** Holds that ran out give their seats back; then the next one to run out is noted. */
export async function releaseDueHolds() {
  // Releasing holds writes shared rows: only the primary brand's deployment does it.
  if (!BRAND.isPrimary) return [];
  await clearHoldDue();
  const { seatChanges } = await expireStaleHolds();
  const next = await prisma.booking.findFirst({
    where: { status: "HELD", holdExpiresAt: { not: null } },
    orderBy: { holdExpiresAt: "asc" },
    select: { holdExpiresAt: true },
  });
  await noteHoldDue(next?.holdExpiresAt);
  return seatChanges;
}

/**
 * Somebody wrote a trip or a date since this brand's pages were built: the
 * chatbot, the other brand's website or a script. Finds which trips differ and
 * refreshes those, or everything when the menu moved.
 *
 * `refreshed`: what this site has just refreshed itself after its own save
 * ("all", or those trips), so its own change is not refreshed a second time.
 */
export async function catchUpWithTrips(state: SiteState, refreshed: "all" | string[] = []) {
  if (state.current || !(await claimCatchUp())) return;
  try {
    const before = await readTripPrints();
    const now = await readTripFingerprints();
    if (refreshed !== "all") {
      const changed = before ? changedTrips(before, now).filter((slug) => !refreshed.includes(slug)) : [];
      if (!before || (await menuChangedSinceRender())) revalidateStorefront({ announce: false });
      else if (changed.length) revalidateTrips(changed, { announce: false });
    }
    await markSynced(state.rev, now);
  } finally {
    await releaseCatchUp();
  }
}

/**
 * Changes nobody announces, caught behind ordinary page views because Hobby
 * crons run once a day: an unpaid hold that ran out, and trips written by
 * something other than this site. The shared notes (server/siteState.ts) say
 * whether there is anything to do, so a view with nothing new costs no query.
 */
export function sweepStorefrontSoon() {
  if (Date.now() - lastCheck < CHECK_EVERY_MS) return;
  lastCheck = Date.now();
  try {
    after(async () => {
      try {
        const state = await readSiteState();
        if (state) {
          if (state.current && !state.holdDue) return;
          if (await askSelfToRefresh({ catchUp: true })) return;
          if (state.holdDue) revalidateSeatChanges(await releaseDueHolds());
          await catchUpWithTrips(state);
          return;
        }
        if (Date.now() - lastBlindSweep < BLIND_SWEEP_EVERY_MS) return;
        lastBlindSweep = Date.now();
        revalidateSeatChanges(await releaseDueHolds());
        if (await menuChangedSinceRender()) revalidateStorefront({ announce: false });
      } catch (error) {
        console.error("Storefront sweep failed", error);
      }
    });
  } catch {
    // Outside a request (tests, scripts): nothing to piggyback on.
  }
}
