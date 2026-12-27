import { cache } from "react";
import type { Prisma } from "@prisma/client";

import { prisma, withPrismaRetry } from "@/server/prisma";
import { TRIP_INCLUDE } from "@/server/tripInput";
import { tripCountsByCategory } from "@/server/categoryCounts";
import { pageData, TRIP_LISTS } from "@/server/pageData";
import type { CategoryNode, Trip } from "@/types/trip";
import { summaryFields } from "@/lib/publicTrip";
import { brandCopy, brandPublicTrip } from "@/lib/brandTrip";
import type { ExportTrip } from "@/lib/departuresExport";
import { BRAND } from "@/lib/brand";
import { destinationCounts } from "@/lib/destinations";
import { formatCategoryName } from "@/lib/tripDisplay";
import { type SiteNav } from "@/lib/siteNav";
import { finishedTrips, onSale } from "@/server/onSale";
import { departedGroups, type TravellingGroup } from "@/lib/travellingGroups";
import { departureDateKey } from "@/lib/departureDate";
import { addDays, isTravelling, travelWindow } from "@/lib/travellingTrip";
import { ulaanbaatarDay } from "@/lib/calendar";

/**
 * Server-side reads of the public catalogue, shaped exactly like the API
 * responses so pages can seed their client queries with them.
 *
 * `NextResponse.json` turns Dates into ISO strings and the client `Trip` type
 * expects strings, so every result goes through the same JSON round-trip the
 * wire would have applied. Without that the hydrated value and a later refetch
 * would disagree.
 */

/** Departures that ended more than two days ago never reach a card. */
const PAST_GRACE_MS = 2 * 24 * 60 * 60 * 1000;

const SUMMARY_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  country: true,
  city: true,
  region: true,
  destinations: true,
  durationDays: true,
  durationNights: true,
  minTravelers: true,
  maxTravelers: true,
  difficulty: true,
  transport: true,
  languages: true,
  season: true,
  image: true,
  video: true,
  videos: true,
  price: true,
  oldPrice: true,
  discount: true,
  childPrice: true,
  infantPrice: true,
  singleSupplement: true,
  currency: true,
  sourceTripId: true,
  foodIncluded: true,
  brochurePdfUrl: true,
  categoryId: true,
  isFeatured: true,
  isPublished: true,
  salesCount: true,
  avgRating: true,
  reviewCount: true,
  createdAt: true,
  updatedAt: true,
  // Cards, filters and search read a category's id and name and a tag's
  // name, never a category's description, image or place in the tree.
  category: { select: { id: true, categoryName: true, slug: true } },
  categories: { select: { id: true, categoryName: true, slug: true }, orderBy: { categoryName: "asc" } },
  tags: { select: { id: true, name: true, slug: true }, orderBy: { name: "asc" } },
} satisfies Prisma.TripSelect;

async function loadSummaries(where: Prisma.TripWhereInput): Promise<Trip[]> {
  const cutoff = new Date(Date.now() - PAST_GRACE_MS);
  const rows = await withPrismaRetry(() =>
    prisma.trip.findMany({
      where,
      select: {
        ...SUMMARY_SELECT,
        // What a card, the filters and the calendar read off a date: when,
        // the fare, and whether it is still bookable (availability() in
        // lib/departures). End dates, child and infant fares and seat totals
        // belong to the trip page, which loads the full trip; carrying them
        // here sent every list page all 239 dates in full. A date's sale and
        // «Онцлох» flag (lib/dateDeals.ts) set the card's price and badges.
        departures: {
          where: { startDate: { gte: cutoff }, status: { notIn: ["CANCELLED", "DEPARTED"] } },
          orderBy: { startDate: "asc" },
          select: { id: true, startDate: true, price: true, status: true, seatsLeft: true, salePrice: true, isFeatured: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  );
  if (!rows.length) return [];

  // The card reads four small keys of sourceMetadata, which for some trips is
  // hundreds of kilobytes; pull just those keys instead of the whole column.
  const ids = rows.map((row) => row.id);
  // Keep this key list in step with SUMMARY_METADATA_KEYS.
  const metadataRows = await withPrismaRetry(() =>
    prisma.$queryRaw<{ id: string; metadata: Record<string, unknown> | null }[]>`
      SELECT id, jsonb_strip_nulls(jsonb_build_object(
        'marketingBadge', "sourceMetadata"->'marketingBadge',
        'marketing_badge', "sourceMetadata"->'marketing_badge',
        'seats_left', "sourceMetadata"->'seats_left',
        'seats_total', "sourceMetadata"->'seats_total'
      )) AS metadata
      FROM "Trip" WHERE id = ANY(${ids})`,
  );
  const metadata = new Map(metadataRows.map((row) => [row.id, row.metadata]));

  // brandPublicTrip: the secondary brand's fares and name; the same object on uudamtravel.mn.
  return JSON.parse(JSON.stringify(rows.map((row) => brandPublicTrip(summaryFields(row, metadata.get(row.id) ?? null))))) as Trip[];
}

/**
 * Every published trip as a card-sized record — the catalogue, the home page,
 * the calendar, saved trips and the public JSON API read this. Kept until a
 * save expires it for every server at once (server/pageData.ts); an in-memory
 * copy would outlive the save and be baked into pages.
 */
export const getTripSummaries = cache(pageData("trip-summaries", async () => loadSummaries(await onSale()), () => [TRIP_LISTS]));

/** Closed trips whose last group is not home yet. Trips staff hid are never publicInfoOnly, so they stay hidden. */
async function loadTravellingTrips(): Promise<Trip[]> {
  const ended = await finishedTrips();
  const today = ulaanbaatarDay();
  const windows = new Map(ended.flatMap((row) => {
    const window = travelWindow(row.departed, row.days);
    return window && window.until >= today ? [[row.id, window] as const] : [];
  }));
  if (!windows.size) return [];
  const trips = await loadSummaries({ id: { in: [...windows.keys()] } });
  return trips
    .map((trip) => ({ ...trip, travelling: windows.get(trip.id) }))
    .sort((a, b) => (a.travelling?.until ?? "").localeCompare(b.travelling?.until ?? ""));
}

const readTravellingTrips = cache(pageData("travelling-trips", loadTravellingTrips, () => [TRIP_LISTS]));

/** The trips on the road today, the ones coming home first. The kept rows are checked against today on every read. */
export async function getTravellingTrips(now = Date.now()): Promise<Trip[]> {
  return (await readTravellingTrips()).filter((trip) => isTravelling(trip.travelling, now));
}

/** Every public trip's groups that left and may still be away, by trip id: the calendar checks them against today. */
async function loadTravellingGroups(): Promise<Record<string, TravellingGroup[]>> {
  const rows = await withPrismaRetry(() =>
    prisma.$queryRaw<{ id: string; days: number | null; listed: unknown; departures: { start: string; status: string }[] }[]>`
      SELECT t.id, t."durationDays" AS days, t."sourceMetadata"->'departure_dates_resolved' AS listed,
        json_agg(json_build_object('start', to_char(d."startDate", 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'status', d.status::text) ORDER BY d."startDate") AS departures
      FROM "Trip" t JOIN "Departure" d ON d."tripId" = t.id
      WHERE (t."isPublished" OR t."sourceMetadata"->>'publicInfoOnly' = 'true')
        AND d."startDate" > now() - interval '90 days'
      GROUP BY t.id`,
  );
  const today = ulaanbaatarDay();
  const soon = addDays(today, 2);
  return Object.fromEntries(rows.flatMap((row) => {
    const listed = Array.isArray(row.listed) ? row.listed.map((entry) => String((entry as { ymd?: unknown } | null)?.ymd ?? "")) : [];
    const groups = departedGroups(row.departures.map((entry) => ({ ...entry, day: departureDateKey(entry.start) })), listed, row.days)
      .filter((group) => group.until >= today && group.from <= soon);
    return groups.length ? [[row.id, groups] as const] : [];
  }));
}

export const getTravellingGroups = cache(pageData("travelling-groups", loadTravellingGroups, () => [TRIP_LISTS]));

/** What the public «Бүх аялал» file reads: every published trip with its bookable dates, at this brand's fares. */
/** The published trips and their bookable dates, with only what the «Бүх аялал» file prints: the kept copy stays small. */
export async function loadScheduleTrips(): Promise<ExportTrip[]> {
  const where = await onSale();
  const rows = await withPrismaRetry(() =>
    prisma.trip.findMany({
      where,
      select: {
        id: true, title: true, country: true, city: true, destinations: true,
        departures: {
          where: { startDate: { gte: new Date(Date.now() - PAST_GRACE_MS) }, status: { notIn: ["CANCELLED", "DEPARTED", "PAUSED"] } },
          orderBy: { startDate: "asc" },
          select: { startDate: true, status: true, seatsLeft: true },
        },
      },
    }),
  );
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  // Only the one key the file needs: sourceMetadata can be hundreds of kilobytes a trip.
  const typeRows = await withPrismaRetry(() =>
    prisma.$queryRaw<{ id: string; type: string | null }[]>`
      SELECT id, "sourceMetadata"->>'transport_type' AS type FROM "Trip" WHERE id = ANY(${ids})`,
  );
  const types = new Map(typeRows.map((row) => [row.id, row.type]));
  return rows.map(({ id, title, departures, ...place }) => ({ ...place, title: brandCopy(title), transportType: types.get(id), departures }));
}

/** Kept like the trip lists: a download does not wake the database until a save changes a trip. */
export const getScheduleTrips = pageData("schedule-trips", loadScheduleTrips, () => [TRIP_LISTS]);

/**
 * A category plus every trip filed under it *or any descendant category* —
 * browsing "Ази" also shows trips filed under "Ази > Япон". Shared by
 * GET /api/categories/:id/trips and the category page's server fetch, so the
 * descendant walk exists in exactly one place rather than two copies that can
 * silently drift.
 */
export async function getCategoryWithTrips(
  idOrSlug: string,
  { includeDrafts = false }: { includeDrafts?: boolean } = {},
) {
  const categories = await prisma.category.findMany({
    select: { id: true, parentId: true, categoryName: true, slug: true, description: true, image: true },
  });

  const target = categories.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
  if (!target) return null;

  // Breadth-first walk down the tree collecting every descendant id.
  const ids = new Set([target.id]);
  const queue = [target.id];

  while (queue.length) {
    const current = queue.shift();
    for (const category of categories) {
      if (category.parentId === current && !ids.has(category.id)) {
        ids.add(category.id);
        queue.push(category.id);
      }
    }
  }

  const inCategory: Prisma.TripWhereInput = {
    OR: [
      { categoryId: { in: Array.from(ids) } },
      { categories: { some: { id: { in: Array.from(ids) } } } },
    ],
  };

  const category = {
    id: target.id,
    categoryName: target.categoryName,
    slug: target.slug,
    description: target.description,
    image: target.image,
  };

  if (includeDrafts) {
    // Drafts are an admin view and keep staff-only fields.
    const trips = await prisma.trip.findMany({ where: inCategory, include: TRIP_INCLUDE, orderBy: { createdAt: "desc" } });
    return { category, trips: JSON.parse(JSON.stringify(trips)) as Trip[] };
  }

  return { category, trips: await loadSummaries({ ...inCategory, ...(await onSale()) }) };
}

/** The same for visitors, kept until a trip or category changes. */
export const getPublicCategoryWithTrips = pageData("category-trips", (idOrSlug: string) => getCategoryWithTrips(idOrSlug), () => [TRIP_LISTS]);

/**
 * Recent published testimonials for the homepage's reviews section — mixed
 * across trips rather than scoped to one, unlike the per-trip list a trip
 * page already renders from `trip.testimonials`. Capped at 9: this is a
 * trust signal, not an archive.
 */
export const getPublishedTestimonials = pageData("testimonials", loadTestimonials, () => [TRIP_LISTS]);

async function loadTestimonials() {
  // Reviews were written about the primary brand: a secondary brand shows none (lib/brand.ts).
  if (!BRAND.testimonials) return [];
  const rows = await prisma.testimonial.findMany({
    where: { isPublished: true },
    orderBy: { createdAt: "desc" },
    take: 9,
    select: {
      id: true,
      authorName: true,
      rating: true,
      comment: true,
      travelDate: true,
      trip: { select: { title: true, slug: true } },
    },
  });

  return JSON.parse(JSON.stringify(rows)) as (Omit<(typeof rows)[number], "travelDate"> & {
    travelDate: string | null;
  })[];
}

/** The categories as they are in the database now; pages use getCategoryTree below. */
export async function loadCategoryTree(): Promise<CategoryNode[]> {
  const all = await prisma.category.findMany({
    select: {
      id: true,
      categoryName: true,
      slug: true,
      description: true,
      image: true,
      parentId: true,
    },
    orderBy: { categoryName: "asc" },
  });
  const tripCounts = await tripCountsByCategory({ publishedOnly: true });

  const byId = new Map<string, CategoryNode>();
  const roots: CategoryNode[] = [];

  for (const category of all) {
    byId.set(category.id, {
      id: category.id,
      categoryName: category.categoryName,
      slug: category.slug,
      description: category.description,
      image: category.image,
      parentId: category.parentId,
      tripCount: tripCounts.get(category.id) ?? 0,
      children: [],
    });
  }

  for (const category of all) {
    const node = byId.get(category.id);
    if (!node) continue;

    const parent = category.parentId ? byId.get(category.parentId) : null;

    // A node whose parent row is missing is promoted to root rather than
    // dropped, so a broken parentId can never hide trips from the menu.
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  return roots;
}

/** Mirrors GET /api/categories/tree (the public read), including its orphan-promotion rule. */
export const getCategoryTree = cache(pageData("category-tree", loadCategoryTree, () => [TRIP_LISTS]));

function flatten(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

/** What the header menu, footer and mobile drawer list: only categories and places with trips in them. */
export function siteNavFrom(trips: Trip[], categories: CategoryNode[]): SiteNav {
  return {
    tripCount: trips.length,
    categories: flatten(categories)
      .filter((category) => category.tripCount > 0)
      .sort((a, b) => b.tripCount - a.tripCount)
      .map((category) => ({
        id: category.id,
        slug: category.slug ?? category.id,
        name: formatCategoryName(category.categoryName),
        count: category.tripCount,
        image: category.image,
      })),
    destinations: destinationCounts(trips),
  };
}

export async function getSiteNav(): Promise<SiteNav> {
  const [trips, categories] = await Promise.all([getTripSummaries(), getCategoryTree()]);
  return siteNavFrom(trips, categories);
}
