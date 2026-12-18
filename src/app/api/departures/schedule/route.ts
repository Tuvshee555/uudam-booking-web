import { formatPhone } from "@/lib/contact";
import { departuresExportFile } from "@/lib/departuresExportFile";
import { tripDestinations } from "@/lib/destinations";
import { SITE_URL } from "@/lib/siteUrl";
import { getScheduleTrips, getTripSummaries } from "@/server/catalog";
import { getContactPhones } from "@/server/contactPhones";
import { clientIp, handler, rateLimit } from "@/server/http";

export const runtime = "nodejs";

/**
 * GET /api/departures/schedule?dest=… — the public «Бүх аялал» Excel file: every bookable date, split into direct
 * flights, land + flight and the rest. A real address rather than a file built in the browser: Facebook's and
 * Messenger's in-app browsers often do not save those.
 */
export const GET = handler(async (req: Request) => {
  rateLimit(`schedule:${clientIp(req)}`, { windowMs: 60 * 1000, max: 20 });

  const dest = new URL(req.url).searchParams.get("dest");
  const [all, { phone }] = await Promise.all([getScheduleTrips(), getContactPhones()]);
  let trips = all;
  if (dest) {
    const wanted = new Set((await getTripSummaries()).filter((trip) => tripDestinations(trip).some((item) => item.key === dest)).map((trip) => trip.slug));
    trips = all.filter((trip) => wanted.has(trip.slug));
  }
  const note = `Үнэ, суудал өөрчлөгдөж болно. Утас: ${formatPhone(phone)}`;
  const { buffer, filename } = await departuresExportFile(trips, SITE_URL, Date.now(), "public", note);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
    },
  });
});
