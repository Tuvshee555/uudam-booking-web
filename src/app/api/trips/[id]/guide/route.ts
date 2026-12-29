import { brandPublicTrip } from "@/lib/brandTrip";
import { formatPhone } from "@/lib/contact";
import { tripTraits } from "@/lib/travelEssentials";
import { TRAVEL_GUIDE } from "@/lib/travelGuide";
import { formatTripTitle } from "@/lib/tripDisplay";
import { instructionSections, tripInstructions, type InstructionSection } from "@/lib/tripInstructions";
import { getContactPhones } from "@/server/contactPhones";
import { guidePdf } from "@/server/guidePdf";
import { clientIp, handler, httpError, rateLimit } from "@/server/http";
import { getTripRow } from "@/server/tripRow";

export const runtime = "nodejs";

/** The general travellers' guide, for a trip with no instructions of its own. */
const general = (): InstructionSection[] =>
  TRAVEL_GUIDE.flatMap((section) => section.groups.map((group) => ({ title: group.title ?? section.title, lines: group.lines })));

/** GET /api/trips/:slug/guide — «Аяллын заавар» of one trip as a PDF, from the text its page shows. */
export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  rateLimit(`guide:${clientIp(req)}`, { windowMs: 60 * 1000, max: 20 });
  const { id } = await params;
  const row = await getTripRow(id);
  if (!row) throw httpError(404, "Аялал олдсонгүй");

  const trip = brandPublicTrip(row);
  const own = tripInstructions(trip.sourceMetadata as Record<string, unknown> | null);
  const title = formatTripTitle(trip.title);
  const { phone } = await getContactPhones();
  const buffer = await guidePdf({ title, sections: own.length ? instructionSections(own) : general(), phone: formatPhone(phone), traits: tripTraits(trip) });

  const name = `Аяллын заавар - ${title}`.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 110).trim();
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="ayallyn-zaavar.pdf"; filename*=UTF-8''${encodeURIComponent(name)}.pdf`,
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
});
