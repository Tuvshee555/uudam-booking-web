import writeExcelFile, { type Row } from "write-excel-file/node";

import { BRAND } from "@/lib/brand";
import { ulaanbaatarDay } from "@/lib/calendar";
import { formatPhone } from "@/lib/contact";
import { departureSchedule } from "@/lib/departureSchedule";
import { SITE_URL } from "@/lib/siteUrl";
import { getCachedTripSummaries } from "@/server/catalog";
import { getContactPhones } from "@/server/contactPhones";
import { clientIp, handler, rateLimit } from "@/server/http";

export const runtime = "nodejs";

const HEADINGS = ["Огноо", "Гараг", "Аялал", "Хугацаа", "Том хүний үнэ (₮)", "Хямдралгүй үнэ (₮)", "Төлөв", "Дэлгэрэнгүй"];
const WIDTHS = [12, 10, 58, 16, 19, 20, 34, 58];

/**
 * GET /api/departures/schedule?dest=… — the departures calendar as an Excel
 * file, for anyone. Made on request from the same public trip list as the
 * page. A real address rather than a file built in the browser: Facebook's and
 * Messenger's in-app browsers often do not save those.
 */
export const GET = handler(async (req: Request) => {
  rateLimit(`schedule:${clientIp(req)}`, { windowMs: 60 * 1000, max: 20 });

  const now = Date.now();
  const today = ulaanbaatarDay(now);
  const [trips, { phone }] = await Promise.all([getCachedTripSummaries(), getContactPhones()]);
  const rows = departureSchedule(trips, now, new URL(req.url).searchParams.get("dest"));

  const blank = HEADINGS.slice(1).map(() => null);
  const data: Row[] = [
    [{ value: `${BRAND.name} — аяллын хуваарь`, fontWeight: "bold", fontSize: 14, columnSpan: HEADINGS.length }, ...blank],
    [{ value: `${today}-ны байдлаар. Үнэ, суудал өөрчлөгдөж болно. Утас: ${formatPhone(phone)} · ${SITE_URL}`, textColor: "#666666", columnSpan: HEADINGS.length }, ...blank],
    HEADINGS.map((value) => ({ value, fontWeight: "bold" as const, textColor: "#ffffff", backgroundColor: BRAND.navyHex, wrap: true, alignVertical: "center" as const })),
    ...rows.map((row): Row => {
      const textColor = row.open ? undefined : "#999999";
      return [
        { value: new Date(`${row.day}T00:00:00Z`), type: Date, format: "yyyy-mm-dd", align: "left", textColor },
        { value: row.weekday, textColor },
        { value: row.title, textColor, wrap: true },
        { value: row.duration, textColor },
        row.price === null ? { value: "Тодруулна уу", align: "right", textColor } : { value: row.price, type: Number, format: "#,##0", textColor },
        row.originalPrice === null ? null : { value: row.originalPrice, type: Number, format: "#,##0", textColor: "#999999", textDecoration: { strikethrough: true } },
        { value: row.status, textColor },
        { value: `${SITE_URL}${row.path}`, textColor: "#1155cc" },
      ];
    }),
  ];

  const file = await writeExcelFile(data, {
    sheet: "Хуваарь",
    columns: WIDTHS.map((width) => ({ width })),
    orientation: "landscape",
    stickyRowsCount: 3,
  }).toBuffer();

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${BRAND.key}-schedule-${today}.xlsx"`,
      "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
    },
  });
});
