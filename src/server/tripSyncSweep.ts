import { after } from "next/server";
import { BRAND } from "@/lib/brand";
import { retryDueTripSyncs, waitingTripSyncs } from "./tripSyncQueue";
import { requestChatbotFlush } from "./chatbotTripSync";
import { clearTripSyncDue, tripSyncDue } from "./siteState";

const SWEEP_EVERY_MS = 2 * 60_000;
let lastSweep = 0;

/**
 * Vercel Hobby runs crons once a day, so queued website edits are also retried
 * behind ordinary admin and catalog requests: at most once every two minutes
 * per server instance, after the response is sent. In the usual case the
 * query finds nothing due and costs one small read. The same sweep nudges the
 * chatbot to deliver its own queued changes, which otherwise wait for its
 * next save or its daily cron.
 *
 * `onlyIfWaiting` (visitors' requests): first asks the shared notes whether a
 * delivery failed at all, so an ordinary visit does not wake the database.
 */
export function sweepTripSyncSoon({ onlyIfWaiting = false } = {}) {
  // The queue holds the primary brand's admin edits for the primary brand's chatbot.
  if (!BRAND.isPrimary) return;
  if (Date.now() - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = Date.now();
  try {
    after(async () => {
      if (onlyIfWaiting && !(await tripSyncDue())) return;
      await retryDueTripSyncs(3).catch((error) => console.error("Trip sync sweep failed", error));
      await requestChatbotFlush();
      if (onlyIfWaiting && !(await waitingTripSyncs().catch(() => 1))) await clearTripSyncDue();
    });
  } catch {
    // Outside a request (tests, scripts): nothing to piggyback on.
  }
}
