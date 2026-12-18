import { departuresExportFile } from "@/lib/departuresExportFile";
import { SITE_URL } from "@/lib/siteUrl";
import { requireAdmin } from "@/server/auth";
import { handler } from "@/server/http";
import { prisma } from "@/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/departures-export — staff only: the «Бүх аялал» Excel file, read fresh on each press. */
export const GET = handler(async (req: Request) => {
  await requireAdmin(req);
  const now = Date.now();
  const trips = await prisma.trip.findMany({
    select: {
      slug: true, title: true, isPublished: true, hotel: true, durationDays: true, durationNights: true,
      price: true, childPrice: true, infantPrice: true, sourceMetadata: true,
      departures: {
        // Two days back covers every time zone; the report keeps today (Ulaanbaatar) onwards.
        where: { startDate: { gte: new Date(now - 2 * 86_400_000) } },
        select: { startDate: true, endDate: true, status: true, seatsLeft: true, seatsTotal: true, price: true, childPrice: true, infantPrice: true, salePrice: true },
      },
    },
  });
  const { buffer, filename } = await departuresExportFile(trips, SITE_URL, now);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
});
