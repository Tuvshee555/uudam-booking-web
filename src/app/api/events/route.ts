import { NextResponse } from "next/server";
import { BRAND } from "@/lib/brand";
import { prisma } from "@/server/prisma";
import { queueWrite } from "@/server/pendingWrites";
import { handler, httpError, rateLimit, readJson, safeText } from "@/server/http";

/** The only names the API will accept — an unbounded free-text metric name
 * would let a single bad client fill this table with anything. */
const EVENT_NAMES = new Set([
  "share_click",
  "brochure_download",
  "save_toggle",
  "phone_click",
  "messenger_click",
  "whatsapp_click",
  "email_click",
  "departure_select",
  "calendar_select",
  "search_submit",
  "filter_change",
  "category_select",
  "destination_select",
  "enquiry_start",
  "enquiry_submit",
  "contact_submit",
  "custom_trip_submit",
  "gift_submit",
  "booking_start",
  "booking_submit",
]);

/**
 * POST /api/events — fire-and-forget funnel signals.
 *
 * Never blocks or errors visibly: the caller uses `keepalive` fetch and
 * ignores the response. Rate limited per visitor rather than per IP, since
 * this fires far more often than an enquiry and a shared office IP shouldn't
 * throttle everyone behind it.
 */
export const POST = handler(async (req: Request) => {
  // Funnel rows feed the primary brand's admin reports: a secondary brand records none.
  if (!BRAND.analytics) return NextResponse.json({ ok: true, skipped: "brand" });
  const body = await readJson(req);

  const name = typeof body.name === "string" ? body.name : "";
  if (!EVENT_NAMES.has(name)) throw httpError(400, "Unknown event");

  const visitorId = safeText(body.visitorId, 64);
  if (!visitorId) throw httpError(400, "Missing visitorId");

  rateLimit(`event:${visitorId}`, { windowMs: 60 * 1000, max: 40 });

  const event = {
    id: crypto.randomUUID(),
    name,
    tripId: safeText(body.tripId, 60),
    visitorId,
    sessionId: safeText(body.sessionId, 64) ?? visitorId,
    properties:
      body.properties && typeof body.properties === "object" && JSON.stringify(body.properties).length <= 4000 ? body.properties : undefined,
  };
  // Waits on the shared notepad with the page views (server/pendingWrites.ts); without it, written here.
  if ((await queueWrite({ kind: "event", at: new Date().toISOString(), ...event })) === null) {
    await prisma.analyticsEvent.create({ data: event });
  }

  return NextResponse.json({ ok: true });
});
