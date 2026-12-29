import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma, withPrismaRetry } from "@/server/prisma";
import { requireAdmin } from "@/server/auth";
import { handler, json, publicCache, readJson, safeText } from "@/server/http";
import { revalidateTrips } from "@/server/revalidate";
import { menuFieldsChanged } from "@/lib/siteNav";
import { queueTripSync, deliverTripSync } from "@/server/tripSyncQueue";
import { sweepTripSyncSoon } from "@/server/tripSyncSweep";
import { getTravellingTrips, getTripSummaries } from "@/server/catalog";
import { searchTrips } from "@/lib/tripSearch";
import {
  TRIP_INCLUDE,
  assertFaresNotNegative,
  assertTitle,
  normalizeDepartures,
  normalizeItinerary,
  reconcilePricing,
  slugify,
  toDifficulty,
  toOptionalBoolean,
  toOptionalInt,
  toMediaJson,
  toOptionalJsonObject,
  toOptionalNumber,
  toStringArray,
  toCategoryConnect,
  toTagConnect,
  toVideoUrl,
  toVideoUrls,
  uniqueSlug,
} from "@/server/tripInput";

/** GET /api/trips — public catalog. */
export const GET = handler(async (req: Request) => {
  sweepTripSyncSoon({ onlyIfWaiting: new URL(req.url).searchParams.get("all") !== "true" });
  const url = new URL(req.url);
  const categoryId = url.searchParams.get("category");
  const featured = url.searchParams.get("featured");
  const search = url.searchParams.get("search")?.trim();
  const includeUnpublished = url.searchParams.get("all") === "true";

  // Admin list views ask for everything, including drafts; that response is
  // user-specific enough that it must not be cached or CDN-shared.
  if (includeUnpublished) {
    await requireAdmin(req);

    const trips = await prisma.trip.findMany({
      include: TRIP_INCLUDE,
      orderBy: { createdAt: "desc" },
    });

    return json(trips);
  }

  // Trips on the road (not bookable), for the search box: apart, so nothing that sells or counts trips picks them up.
  if (url.searchParams.get("travelling") === "true") return publicCache(NextResponse.json(await getTravellingTrips()));

  // Card-sized records: the full trip (itinerary, fare tables) is served by
  // /api/trips/[id] to the one page that draws it.
  const listed = (await getTripSummaries()).filter((trip) =>
    (!categoryId || trip.categoryId === categoryId || trip.categories.some((category) => category.id === categoryId)) &&
    (featured !== "true" || trip.isFeatured));
  const trips = search ? searchTrips(listed, search).items : listed;

  return publicCache(NextResponse.json(trips));
});

/** POST /api/trips — create a trip (admin). */
export const POST = handler(async (req: Request) => {
  await requireAdmin(req);

  const body = await readJson(req);
  const title = assertTitle(body.title);
  assertFaresNotNegative(body);

  const { price, oldPrice, discount } = reconcilePricing(body);

  const image = safeText(body.image, 800) ?? "";
  const hasPublicMinimum = Boolean(image) && typeof price === "number" && price > 0;

  const slug = await uniqueSlug(
    typeof body.slug === "string" && body.slug.trim()
      ? slugify(body.slug)
      : slugify(title),
  );

  const sourceTripId = safeText(body.sourceTripId, 120) || `trip-web-${crypto.randomUUID()}`;
  const categoryIds = Array.isArray(body.categoryIds)
    ? body.categoryIds.filter((entry: unknown): entry is string => typeof entry === "string" && entry.length > 0)
    : (safeText(body.categoryId, 60) ? [safeText(body.categoryId, 60)!] : []);
  const trip = await withPrismaRetry(() => prisma.$transaction(async (tx) => {
    const saved = await tx.trip.create({
    data: {
      title,
      slug,
      summary: safeText(body.summary, 400),
      description: safeText(body.description, 20_000) ?? "",

      country: safeText(body.country, 120),
      city: safeText(body.city, 120),
      region: safeText(body.region, 120),
      destinations: toStringArray(body.destinations),
      meetingPoint: safeText(body.meetingPoint, 400),
      latitude: toOptionalNumber(body.latitude) ?? null,
      longitude: toOptionalNumber(body.longitude) ?? null,
      mapUrl: safeText(body.mapUrl, 800),

      durationDays: toOptionalInt(body.durationDays) ?? 1,
      durationNights: toOptionalInt(body.durationNights) ?? 0,
      minTravelers: toOptionalInt(body.minTravelers) ?? 1,
      maxTravelers: toOptionalInt(body.maxTravelers) ?? null,
      difficulty: toDifficulty(body.difficulty) ?? "EASY",
      transport: toStringArray(body.transport),
      languages: toStringArray(body.languages),
      season: safeText(body.season, 120),

      highlights: toStringArray(body.highlights),
      included: toStringArray(body.included),
      excluded: toStringArray(body.excluded),
      requirements: safeText(body.requirements, 4000),
      cancellationPolicy: safeText(body.cancellationPolicy, 4000),
      importantNotes: toStringArray(body.importantNotes, 80),

      image,
      extraImages: toStringArray(body.extraImages),
      video: toVideoUrl(body.video) ?? null,
      videos: toVideoUrls(body.videos) ?? [],
      hotelMedia: toMediaJson(body.hotelMedia),
      travelerMedia: toMediaJson(body.travelerMedia),

      price: price ?? 0,
      oldPrice: oldPrice ?? null,
      discount: discount ?? 0,
      childPrice: toOptionalNumber(body.childPrice) ?? null,
      infantPrice: toOptionalNumber(body.infantPrice) ?? null,
      singleSupplement: toOptionalNumber(body.singleSupplement) ?? null,
      sourceTripId,
      sourceMetadata: toOptionalJsonObject(body.sourceMetadata) as Prisma.InputJsonValue | undefined,
      hotel: safeText(body.hotel, 400),
      foodIncluded: toOptionalBoolean(body.foodIncluded) ?? null,
      departureRule: safeText(body.departureRule, 1000),
      extraFees: toStringArray(body.extraFees, 80),
      roomPrices: toStringArray(body.roomPrices, 120),
      childPriceNotes: toStringArray(body.childPriceNotes, 80),
      brochurePdfUrl: safeText(body.brochurePdfUrl, 1000),

      categoryId: categoryIds[0] ?? null,
      isFeatured: Boolean(body.isFeatured),
      // Website DB requires image/price columns, but staff often need to
      // create the shared chatbot/poster record before those facts are known.
      // Save the row as a draft until it has the public minimum instead of
      // blocking sync or inventing a complete public trip.
      isPublished: body.isPublished === undefined ? hasPublicMinimum : Boolean(body.isPublished) && hasPublicMinimum,

      categories: toCategoryConnect(categoryIds),
      tags: toTagConnect(body.tagIds),
      itinerary: { create: normalizeItinerary(body.itinerary) },
      departures: { create: normalizeDepartures(body.departures) },
    },
    include: TRIP_INCLUDE,
    });
    return queueTripSync(tx, saved);
  }));
  await deliverTripSync(trip.id);

  // A new published trip changes the menu (counts, destinations) on every
  // page; a draft only needs its own address and the lists.
  revalidateTrips([trip.slug], { menuChanged: menuFieldsChanged(null, trip) });

  return json(await withPrismaRetry(() => prisma.trip.findUnique({ where: { id: trip.id }, include: TRIP_INCLUDE })), { status: 201 });
});
