import { handler, httpError, json, rateLimit } from "@/server/http";
import { sendEmail } from "@/server/mail";
import { SITE_URL } from "@/lib/siteUrl";
import { buildTripHealthReport } from "@/server/tripHealthReport";
import { retryDueTripSyncs } from "@/server/tripSyncQueue";
import { flushPendingWrites } from "@/server/pendingWrites";
import { releaseDueHolds } from "@/server/storefrontSweep";
import { revalidateStorefront } from "@/server/revalidate";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

function escape(value: string) {
  return value.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
}

/**
 * Daily (vercel.json cron, 08:00 Ulaanbaatar): refreshes the storefront for
 * the new day, and emails the office when a published trip shows a
 * customer-facing error, so problems are found before customers find them. Vercel sends CRON_SECRET as a bearer token when it is
 * set; without it only Vercel's cron agent is accepted, at most hourly.
 */
export const GET = handler(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (secret ? req.headers.get("authorization") !== `Bearer ${secret}` : !/^vercel-cron\//.test(req.headers.get("user-agent") || "")) {
    throw httpError(401, "Unauthorized");
  }
  rateLimit("cron:trip-health", { windowMs: 3_600_000, max: 1 });

  // A secondary brand only moves its own cached pages to today; the sync queue, holds and the
  // health email are the primary brand's (one report, one owner of the shared rows).
  if (!BRAND.isPrimary) {
    revalidateStorefront({ announce: false });
    return json({ brand: BRAND.key, refreshed: true });
  }

  // Queued website edits are retried before the report, so it lists only real problems.
  const sync = await retryDueTripSyncs(10).catch((error) => { console.error("Trip sync retry failed", error); return null; });

  // The daily storefront refresh. Pages are otherwise rebuilt only when what
  // they show changes, so this is what moves "today" along: dates stored at
  // midnight UTC leave the calendar and cards now, ended sales lose their
  // badge. Holds that ran out go back on sale first.
  const holds = await releaseDueHolds().catch((error) => { console.error("Hold sweep failed", error); return null; });
  revalidateStorefront({ announce: false });
  // Page views and error lines waiting on the shared notepad, while the database is awake anyway.
  const written = await flushPendingWrites();
  const report = await buildTripHealthReport();
  const to = process.env.ENQUIRY_NOTIFY_EMAIL || process.env.SMTP_USER;
  let emailed = false;
  if (report.errors > 0 && to) {
    const site = SITE_URL;
    const rows = report.issues.filter((issue) => issue.severity === "error").map((issue) =>
      `<li><b>${escape(issue.title)}</b> — ${escape(issue.message)} <a href="${site}/mn/admin/trips/${issue.tripId}/edit">засах</a></li>`).join("");
    await sendEmail({
      to,
      subject: `Сайтын шалгалт: ${report.errors} алдаа илэрлээ`,
      html: `<p>Өнөөдрийн автомат шалгалтаар нийтэд харагдаж буй аяллуудад ${report.errors} алдаа, ${report.warnings} анхааруулга илэрлээ.</p><ul>${rows}</ul><p><a href="${site}/mn/admin/health">Бүгдийг харах</a></p>`,
    }).then(() => { emailed = true; }).catch((error) => console.error("Trip health email failed", error));
  }
  return json({ errors: report.errors, warnings: report.warnings, fingerprint: report.fingerprint, emailed, sync, expiredHolds: holds?.length ?? null, written });
});
