import type { Metadata } from "next";
import { Suspense } from "react";

import PageHero from "@/components/site/PageHero";
import { getTravellingGroups, getTravellingTrips, getTripSummaries } from "@/server/catalog";
import { renderTime } from "@/server/clock";
import { ulaanbaatarDay } from "@/lib/calendar";
import { upcomingDepartures } from "@/lib/departures";
import { canonicalPath } from "@/lib/locales";
import { shareMetadata } from "@/lib/seo";
import DeparturesPageClient from "./DeparturesPageClient";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Аяллын хуваарь",
  description:
    `${BRAND.shortName}-ийн ойрын хугацаанд хөдлөх бүх аялал хуанлиар. Хэзээ явахаа мэдэж байгаа бол өдрөө сонгоод тухайн өдөр гарах аяллуудыг харна уу.`,
  ...shareMetadata("/departures", `Аяллын хуваарь · ${BRAND.shortName}`, "Ойрын хугацаанд хөдлөх аяллуудыг хуанлиар харна уу."),
};

/**
 * Saving a trip, or a booking that fills or reopens a date, refreshes this
 * page at once (server/revalidate.ts). The daily cron (00:00 UTC, when dates
 * stored at UTC midnight roll over) moves "today" along: the calendar opens on
 * the current Ulaanbaatar month, and a group that has left shows as travelling until it is home.
 */
export const revalidate = 86400;

export default async function DeparturesPage() {
  const now = renderTime();
  const [onSale, closed, away] = await Promise.all([getTripSummaries(), getTravellingTrips(now), getTravellingGroups()]);
  const trips = [...onSale.filter((trip) => upcomingDepartures(trip, now).length > 0 || away[trip.id]), ...closed];
  const groups = Object.fromEntries(trips.flatMap((trip) => (away[trip.id] ? [[trip.id, away[trip.id]] as const] : [])));

  return (
    <>
      <PageHero
        compact
        crumbs={[{ label: "Нүүр", href: canonicalPath("") }, { label: "Хуваарь" }]}
        eyebrow="Хөдлөх хуваарь"
        title="Хэзээ явах вэ?"
        lede="Өдрөө сонгоход тухайн өдөр хөдлөх бүх аялал, тухайн огнооны үнийн хамт гарна. Дүүрсэн огноог зурааслан, одоо явж байгаа аяллыг онгоцоор тэмдэглэсэн."
      />
      <Suspense fallback={<div className="site-container h-[640px] animate-pulse pt-10" aria-busy="true" />}>
        <DeparturesPageClient trips={trips} groups={groups} today={ulaanbaatarDay(now)} now={now} />
      </Suspense>
    </>
  );
}
