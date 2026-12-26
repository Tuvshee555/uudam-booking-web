import type { Metadata } from "next";
import { Suspense } from "react";

import PageHero from "@/components/site/PageHero";
import { Download } from "lucide-react";
import CatalogBrowser from "@/components/catalog/CatalogBrowser";
import CatalogSkeleton from "@/components/catalog/CatalogSkeleton";
import { getTravellingTrips, getTripSummaries } from "@/server/catalog";
import { getPriceRanges } from "@/server/priceRanges";
import { renderTime } from "@/server/clock";
import { destinationCounts } from "@/lib/destinations";
import { ulaanbaatarDay } from "@/lib/calendar";
import { canonicalPath } from "@/lib/locales";
import { shareMetadata } from "@/lib/seo";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Бүх аялал",
  description:
    `${BRAND.shortName}-ийн бүх аяллын багц нэг дороос. Чиглэл, хөдлөх сар, үнэ, хугацаагаар шүүж өөрт тохирох аяллаа олоорой.`,
  ...shareMetadata("/trips", `Бүх аялал · ${BRAND.shortName}`, "Чиглэл, хөдлөх сар, үнэ, хугацаагаар шүүж өөрт тохирох аяллаа олоорой."),
};

/**
 * Saving a trip, or a booking that fills or reopens a date, refreshes this
 * page at once (server/revalidate.ts); the daily cron moves the "upcoming"
 * cut-off along. The day is a safety net.
 */
export const revalidate = 86400;

export default async function TripsPage() {
  const now = renderTime();
  const [trips, prices, travelling] = await Promise.all([getTripSummaries(), getPriceRanges(), getTravellingTrips(now)]);
  const places = destinationCounts(trips);

  return (
    <>
      <PageHero
        compact
        crumbs={[{ label: "Нүүр", href: canonicalPath("") }, { label: "Аялалууд" }]}
        eyebrow="Аяллын каталог"
        title="Бүх аялал"
        lede={`${trips.length} аяллын багц, ${places.length} чиглэл. Чиглэл, хөдлөх сар, үнэ, хугацаагаар шүүж өөрт тохирохоо олоорой.`}
      >
        {/* A real link: Messenger's in-app browser does not save files built on the page. */}
        <a
          href="/api/departures/schedule"
          download
          className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:border-foreground/30 focus-ring"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Бүх аялал татах (Excel)
        </a>
      </PageHero>
      <Suspense fallback={<CatalogSkeleton />}>
        <CatalogBrowser initialTrips={trips} travelling={travelling} prices={prices} now={now} currentYear={Number(ulaanbaatarDay(now).slice(0, 4))} />
      </Suspense>
    </>
  );
}
