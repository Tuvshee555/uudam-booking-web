import { Prisma } from "@prisma/client";

import { prisma } from "@/server/prisma";
import { redis, SHARED_PREFIX } from "@/server/upstash";

/**
 * Page views, funnel taps and error-log lines wait on the shared notepad and are written to the
 * database together: before anyone reads them (the admin's reports and error log), once a day, or
 * when many have gathered. One write per visit kept Neon awake for hours a day by itself.
 */
const KEY = `${SHARED_PREFIX}pending-writes`;
const BATCH = 500;
const MAX_BATCHES = 40;
/** Roughly a week of traffic: written even if nobody opens a report. */
export const FLUSH_AT = 1500;

export type PendingView = {
  kind: "view"; id: string; at: string; slug: string | null; path: string; visitorId: string; sessionId: string;
  referrer: string | null; source: string | null; device: string;
};
export type PendingClose = { kind: "close"; id: string; durationMs: number; videoPlays?: number };
export type PendingEvent = {
  kind: "event"; id: string; at: string; name: string; tripId: string | null; visitorId: string; sessionId: string; properties?: unknown;
};
export type PendingError = {
  kind: "error"; id: string; at: string; source: string; level: string; method: string; path: string; status: number | null;
  message: string; userEmail: string | null; details?: unknown;
};
export type PendingWrite = PendingView | PendingClose | PendingEvent | PendingError;

/** How many wait now, or null when the caller has to write to the database itself. */
export async function queueWrite(entry: PendingWrite): Promise<number | null> {
  const length = Number((await redis([["RPUSH", KEY, JSON.stringify(entry)]]))?.[0]);
  return Number.isFinite(length) && length > 0 ? length : null;
}

function parse(raw: unknown): PendingWrite | null {
  try {
    const entry = JSON.parse(String(raw)) as PendingWrite;
    return entry && typeof entry === "object" && typeof entry.id === "string" ? entry : null;
  } catch {
    return null;
  }
}

/** Views with their time on page folded in, and the close-outs whose view was written earlier. */
export function foldCloses(entries: PendingWrite[]) {
  const views = new Map<string, PendingView & { durationMs: number; videoPlays: number }>();
  for (const entry of entries) if (entry.kind === "view") views.set(entry.id, { ...entry, durationMs: 0, videoPlays: 0 });
  const lateCloses = new Map<string, PendingClose>();
  for (const entry of entries) {
    if (entry.kind !== "close") continue;
    const view = views.get(entry.id);
    if (!view) { lateCloses.set(entry.id, entry); continue; }
    view.durationMs = entry.durationMs;
    if (entry.videoPlays) view.videoPlays = entry.videoPlays;
  }
  return { views: [...views.values()], lateCloses: [...lateCloses.values()] };
}

export async function writeEntries(entries: PendingWrite[]) {
  const { views, lateCloses } = foldCloses(entries);
  const events = entries.filter((entry): entry is PendingEvent => entry.kind === "event");
  const errors = entries.filter((entry): entry is PendingError => entry.kind === "error");
  const slugs = [...new Set(views.map((view) => view.slug).filter((slug): slug is string => Boolean(slug)))];
  const trips = slugs.length ? await prisma.trip.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true } }) : [];
  const tripIds = new Map(trips.map((trip) => [trip.slug, trip.id]));

  // All or nothing, and an id already stored is skipped: a batch put back after a failure is safe to repeat.
  await prisma.$transaction([
    prisma.tripView.createMany({
      skipDuplicates: true,
      data: views.map((view) => ({
        id: view.id, createdAt: new Date(view.at), tripId: view.slug ? tripIds.get(view.slug) ?? null : null, path: view.path,
        visitorId: view.visitorId, sessionId: view.sessionId, referrer: view.referrer, source: view.source, device: view.device,
        durationMs: view.durationMs, videoPlays: view.videoPlays,
      })),
    }),
    prisma.analyticsEvent.createMany({
      skipDuplicates: true,
      data: events.map((event) => ({
        id: event.id, createdAt: new Date(event.at), name: event.name, tripId: event.tripId, visitorId: event.visitorId, sessionId: event.sessionId,
        properties: (event.properties ?? undefined) as Prisma.InputJsonValue | undefined,
      })),
    }),
    prisma.errorLog.createMany({
      skipDuplicates: true,
      data: errors.map((error) => ({
        id: error.id, createdAt: new Date(error.at), source: error.source, level: error.level, method: error.method, path: error.path,
        status: error.status, message: error.message, userEmail: error.userEmail, details: (error.details ?? undefined) as Prisma.InputJsonValue | undefined,
      })),
    }),
    ...lateCloses.map((close) => prisma.tripView.updateMany({
      where: { id: close.id },
      data: { durationMs: close.durationMs, ...(close.videoPlays ? { videoPlays: close.videoPlays } : {}) },
    })),
  ]);
}

/** Writes everything waiting. Never throws: a report with the last hours missing beats no report. */
export async function flushPendingWrites(): Promise<number> {
  let written = 0;
  for (let round = 0; round < MAX_BATCHES; round += 1) {
    const raw = (await redis([["LPOP", KEY, BATCH]]))?.[0];
    if (!Array.isArray(raw) || !raw.length) break;
    const entries = raw.map(parse).filter((entry): entry is PendingWrite => Boolean(entry));
    try {
      await writeEntries(entries);
      written += entries.length;
    } catch (error) {
      const reachable = await prisma.$queryRaw`SELECT 1`.then(() => true, () => false);
      if (!reachable) {
        console.error("Waiting visits could not be written; kept for the next try", error);
        await redis([["LPUSH", KEY, ...entries.map((entry) => JSON.stringify(entry)).reverse()]]);
        break;
      }
      // The database works, so one entry is bad: write the others, and let that one go.
      for (const entry of entries) {
        await writeEntries([entry]).then(() => { written += 1; }, (reason) => console.error("Dropped an unreadable visit", entry.kind, reason));
      }
    }
    if (raw.length < BATCH) break;
  }
  return written;
}
