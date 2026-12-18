import { after } from "next/server";

import { formatPhone } from "@/lib/contact";
import { departuresExportFile } from "@/lib/departuresExportFile";
import { tripDestinations } from "@/lib/destinations";
import { getScheduleTrips, loadScheduleTrips } from "@/server/catalog";
import { getContactPhones } from "@/server/contactPhones";
import { clientIp, handler, rateLimit } from "@/server/http";
import { askSelfToRefresh } from "@/server/internalRequest";
import { revalidateSeatChanges } from "@/server/revalidate";
import { readSiteState } from "@/server/siteState";
import { releaseDueHolds } from "@/server/storefrontSweep";

export const runtime = "nodejs";

/**
 * GET /api/departures/schedule?dest=… — the «Бүх аялал» Excel file, for customers and for the admin button.
 * Built on every press. A real address rather than a file built in the browser: Facebook's and Messenger's
 * in-app browsers often do not save those.
 */
export const GET = handler(async (req: Request) => {
  rateLimit(`schedule:${clientIp(req)}`, { windowMs: 60 * 1000, max: 20 });

  // The kept copy of the trips serves only while nothing has been written to any trip or date since it was
  // read and no unpaid hold has run out (server/siteState.ts); otherwise the database is read now.
  const state = await readSiteState();
  if (state?.holdDue) revalidateSeatChanges(await releaseDueHolds());
  if (state && !state.current) after(() => askSelfToRefresh({ catchUp: true }).catch(() => false));
  const kept = state?.current && !state.holdDue;

  const [all, { phone }] = await Promise.all([kept ? getScheduleTrips() : loadScheduleTrips(), getContactPhones()]);
  const dest = new URL(req.url).searchParams.get("dest");
  const trips = dest ? all.filter((trip) => tripDestinations(trip).some((item) => item.key === dest)) : all;
  const onPhone = /Mobi|Android|iPhone|iPad/i.test(req.headers.get("user-agent") ?? "");
  const note = `Үнэ, суудал өөрчлөгдөж болно. Утас: ${formatPhone(phone)}`;
  const { buffer, filename } = await departuresExportFile(trips, Date.now(), note, !onPhone);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
