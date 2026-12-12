import { BRAND } from "@/lib/brand";
import { redis, SHARED_PREFIX } from "@/server/upstash";

/**
 * Three notes that say whether the database has anything new for a visitor:
 *
 * - `trips-rev` changes after every write to a trip or a date, by either website or either
 *   chatbot (the bot's side: src/lib/writeWatch.ts there);
 * - `<brand>:synced-rev` is the revision this brand's cached pages and data are known to match;
 * - `hold-due` is when the next unpaid booking hold runs out.
 *
 * Both revisions equal and no hold due: everything cached is current and the database can sleep.
 */
const REV = `${SHARED_PREFIX}trips-rev`;
const SYNCED = `${SHARED_PREFIX}${BRAND.key}:synced-rev`;
const PRINTS = `${SHARED_PREFIX}${BRAND.key}:trip-prints`;
const HOLD_DUE = `${SHARED_PREFIX}hold-due`;
const SYNC_DUE = `${SHARED_PREFIX}trip-sync-due`;

export type SiteState = { rev: string; current: boolean; holdDue: boolean };

const newRev = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Null when the notepad cannot answer: the caller reads the database. */
export async function readSiteState(now = Date.now()): Promise<SiteState | null> {
  const rows = await redis([["SET", REV, newRev(), "NX"], ["MGET", REV, SYNCED, HOLD_DUE]]);
  const values = rows?.[1];
  if (!Array.isArray(values) || typeof values[0] !== "string") return null;
  const due = Number(values[2]);
  return { rev: values[0], current: values[0] === values[1], holdDue: due > 0 && due <= now };
}

/** A trip, a date or its seats changed and the change is committed. */
export async function markTripsChanged() {
  await redis([["SET", REV, newRev()]]);
}

export async function readTripPrints(): Promise<Record<string, string> | null> {
  const raw = (await redis([["GET", PRINTS]]))?.[0];
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return null;
  }
}

/** Trips that are new, changed or no longer public. */
export function changedTrips(before: Record<string, string>, now: Record<string, string>): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((slug) => before[slug] !== now[slug]);
}

/** `rev` is the revision read before the trips were compared, so a change made meanwhile is still seen. */
export async function markSynced(rev: string, prints: Record<string, string>) {
  await redis([["SET", PRINTS, JSON.stringify(prints)], ["SET", SYNCED, rev]]);
}

/** One server at a time compares the trips; the others keep reading the database until it is done. */
export async function claimCatchUp(): Promise<boolean> {
  return (await redis([["SET", `${SYNCED}:lock`, "1", "NX", "EX", 20]]))?.[0] === "OK";
}

export async function releaseCatchUp() {
  await redis([["DEL", `${SYNCED}:lock`]]);
}

/** A hold was created that runs out at `at`. An earlier one already noted stays: the sweep notes the next. */
export async function noteHoldDue(at: Date | null | undefined) {
  if (at) await redis([["SET", HOLD_DUE, at.getTime(), "NX"]]);
}

export async function clearHoldDue() {
  await redis([["DEL", HOLD_DUE]]);
}

/** A website edit is waiting to reach the chatbot (tripSyncQueue). Only an edit still waiting needs the sweep. */
export async function noteTripSyncDue() {
  await redis([["SET", SYNC_DUE, "1", "EX", 7 * 86_400]]);
}

export async function clearTripSyncDue() {
  await redis([["DEL", SYNC_DUE]]);
}

export async function tripSyncDue(): Promise<boolean> {
  const rows = await redis([["EXISTS", SYNC_DUE]]);
  return rows ? Number(rows[0]) > 0 : true;
}
