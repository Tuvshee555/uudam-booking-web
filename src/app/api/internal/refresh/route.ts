import { handler, httpError, json, readJson } from "@/server/http";
import { isInternalRequest } from "@/server/internalRequest";
import { readSiteState } from "@/server/siteState";
import { catchUpWithTrips, releaseDueHolds } from "@/server/storefrontSweep";
import { revalidateSeatChanges } from "@/server/revalidate";
import { warmPageData } from "@/server/warmPageData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST — this site calling itself (server/internalRequest.ts).
 *
 * { catchUp: true }: release holds that ran out and refresh trips written by somebody else.
 * { slugs } or {}: this site has just refreshed these trips (or everything) after a save. Read
 * their rows again and note the save as seen, while the database is still awake.
 */
export const POST = handler(async (req: Request) => {
  if (!isInternalRequest(req)) throw httpError(401, "Unauthorized");
  const body = await readJson<{ catchUp?: unknown; slugs?: unknown }>(req);
  if (body.catchUp === true) {
    const state = await readSiteState();
    if (!state) return json({ ok: true, skipped: "no shared state" });
    if (state.holdDue) revalidateSeatChanges(await releaseDueHolds());
    await catchUpWithTrips(state);
    return json({ ok: true });
  }
  const slugs = Array.isArray(body.slugs) ? body.slugs.filter((slug): slug is string => typeof slug === "string").slice(0, 100) : null;
  const state = await readSiteState();
  const trips = await warmPageData(slugs);
  if (state) await catchUpWithTrips(state, slugs ?? "all");
  return json({ ok: true, trips });
});
