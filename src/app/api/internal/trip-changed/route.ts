import { handler, httpError, json, readJson } from "@/server/http";
import { isInternalRequest } from "@/server/internalRequest";
import { revalidateTrips } from "@/server/revalidate";
import { BRAND } from "@/lib/brand";
import { menuChangedSinceRender } from "@/server/siteNavCache";

export const dynamic = "force-dynamic";

const SLUG = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,199}$/u;

/**
 * The chatbot calls this after its projection rewrote trips here. Website
 * saves refresh their own pages; without this a chatbot edit would wait for
 * the daily page refresh while the bot already quotes the new facts.
 *
 * Only the named trips and the lists are refreshed, like a website save. The
 * chatbot can also publish, withdraw or recategorise a trip, which moves the
 * menu on every page; that is checked against the menu the pages were built
 * with, and then everything is refreshed. No slugs (an older chatbot, or an
 * unknown change) also refreshes everything.
 */
export const POST = handler(async (req: Request) => {
  if (!isInternalRequest(req)) throw httpError(401, "Unauthorized");
  const body = await readJson<{ slugs?: unknown }>(req);
  const slugs = (Array.isArray(body.slugs) ? body.slugs : [])
    .filter((slug): slug is string => typeof slug === "string" && SLUG.test(slug))
    .slice(0, 50);
  const menuChanged = !slugs.length || (await menuChangedSinceRender());
  // Both brands' websites are told; one of them announcing it is enough (server/siteState.ts).
  revalidateTrips(slugs, { menuChanged, announce: BRAND.isPrimary });
  return json({ ok: true, revalidated: slugs.length, everything: menuChanged });
});
