import { after } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";

import type { SeatChange } from "@/server/booking";
import { ARTICLES, PAGE_DATA, TRIP_LISTS, tripTag } from "@/server/pageData";
import { markTripsChanged } from "@/server/siteState";
import { askSelfToRefresh } from "@/server/internalRequest";

/**
 * Storefront pages are cached for a day (see the `revalidate` exports) and
 * refreshed when what they show changes. Each helper below expires the rows
 * that changed and, with them, every page built from those rows (they share
 * tags: server/pageData.ts). The next visitor gets the new version, never the
 * old one.
 *
 * Tags, not revalidatePath, wherever only some rows changed: an expired path
 * also refuses every older row it reads, so one trip's page would read the
 * menu and the settings from the database again.
 *
 * The rows are read again straight away (warmSoon) while the database is
 * awake from the save itself, so those next visits do not wake it one by one.
 *
 * `announce`: the change was made here, so the other brand's website is told
 * through the shared revision (server/siteState.ts). Off when this site is
 * only catching up with a change somebody else made.
 */

const expire = (tag: string) => revalidateTag(tag, { expire: 0 });

function soon(work: () => Promise<unknown>) {
  const safely = () => work().catch((error) => console.warn("After-save refresh failed:", error instanceof Error ? error.message : error));
  try {
    after(safely);
  } catch {
    // Outside a request (tests, scripts): nothing to run it behind.
  }
}

/** Reads the expired rows again, in a request of its own (see askSelfToRefresh). Null: every trip. */
function warmSoon(slugs: string[] | null) {
  soon(async () => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await askSelfToRefresh(slugs ? { slugs } : {});
  });
}

/**
 * Every page — for what every page shows: the menu (categories, trip counts,
 * destinations) and site settings. Also the daily refresh that moves "today"
 * along (departures that have left, sales that have ended).
 */
export function revalidateStorefront({ announce = true } = {}) {
  expire("site-nav");
  expire(PAGE_DATA);
  // Pages that read no rows of their own (static copy) still carry "today" and the menu.
  revalidatePath("/[locale]", "layout");
  if (announce) soon(markTripsChanged);
  warmSoon(null);
}

/**
 * Trips changed: their own pages, every page that lists trips, and the
 * sitemap — but not the other trip pages, which never show this trip. When
 * the change also moved the menu (see menuFieldsChanged in lib/siteNav), the
 * menu is on every page, so everything is refreshed.
 */
export function revalidateTrips(slugs: Iterable<string>, { menuChanged = false, announce = true } = {}) {
  if (menuChanged) {
    revalidateStorefront({ announce });
    return;
  }
  const changed = [...new Set(slugs)];
  expire(TRIP_LISTS);
  for (const slug of changed) expire(tripTag(slug));
  if (announce) soon(markTripsChanged);
  warmSoon(changed);
}

/** Something many trips show, such as a tag's name: every trip page and every list, not the menu. */
export function revalidateAllTrips() {
  expire(PAGE_DATA);
  warmSoon(null);
}

/** The catalogue's filters (price bands): the trip list and the category pages. */
export function revalidateCatalogFilters() {
  expire(TRIP_LISTS);
  warmSoon([]);
}

/** Articles of the «Танин мэдэхүй» and guide sections: their lists and pages. */
export function revalidateArticles() {
  expire(ARTICLES);
  warmSoon([]);
}

/** A trip's weather places. */
export function revalidateTripWeather(slug: string) {
  expire(tripTag(slug));
  warmSoon([slug]);
}

/**
 * After a booking, a cancellation or an expired hold: the trip's own page
 * always (it carries the booking panel), and the lists only when a date
 * flipped between bookable and sold out — the only seat fact a list shows.
 */
export function revalidateSeatChanges(changes: Iterable<SeatChange | null | undefined>) {
  const moved = [...changes].filter((change): change is SeatChange => Boolean(change));
  if (!moved.length) return;
  const slugs = [...new Set(moved.map((change) => change.slug))];
  if (moved.some((change) => change.availabilityChanged)) {
    revalidateTrips(slugs);
    return;
  }
  for (const slug of slugs) expire(tripTag(slug));
  soon(markTripsChanged);
  warmSoon(slugs);
}
