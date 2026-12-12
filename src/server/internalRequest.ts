import { timingSafeEqual } from "node:crypto";

import { SITE_URL } from "@/lib/siteUrl";

/** The chatbot, and this site calling itself, prove who they are with the secret the two share. */
export function isInternalRequest(req: Request): boolean {
  const expected = process.env.CHATBOT_SYNC_SECRET;
  const provided = req.headers.get("x-trip-sync-secret") || "";
  if (!expected) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Asks this site to refresh itself in a request of its own (api/internal/refresh). Cache tags
 * expire when the request that expired them ends, work behind the response included, so rows
 * read again inside that request would be thrown away with the old ones. False: not possible
 * here (local, preview) and the caller does without.
 */
export async function askSelfToRefresh(body: { catchUp?: boolean; slugs?: string[] }): Promise<boolean> {
  const secret = process.env.CHATBOT_SYNC_SECRET;
  if (process.env.VERCEL_ENV !== "production" || !secret) return false;
  const response = await fetch(`${process.env.INTERNAL_REFRESH_ORIGIN || SITE_URL}/api/internal/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-trip-sync-secret": secret },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(50_000),
  });
  return response.ok;
}
