/**
 * The small shared notepad (Upstash Redis, the chatbot's own) that lets a visit be served and
 * counted without waking the database. Neon bills every hour it is awake and any query keeps it
 * awake for five more minutes, so a page view must not need one.
 *
 * Plain HTTPS, no client library. Every caller treats null ("not configured", "did not answer")
 * as "use the database, as before": the notepad saves money, it is never required.
 */
type Command = Array<string | number>;

const TIMEOUT_MS = 1500;
/** After a failure, go straight to the database for a while instead of waiting on each request. */
const REST_MS = 30_000;
let restUntil = 0;

/** Production only under the shared name: a local run must never mark or drain the live site's notes. */
export const SHARED_PREFIX = process.env.VERCEL_ENV === "production" ? "shared:" : "shared-dev:";

export async function redis(commands: Command[]): Promise<unknown[] | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !commands.length || Date.now() < restUntil) return null;
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const rows = (await response.json()) as Array<{ result?: unknown; error?: string }>;
    const failed = rows.find((row) => row.error);
    if (failed) throw new Error(failed.error);
    return rows.map((row) => row.result ?? null);
  } catch (error) {
    restUntil = Date.now() + REST_MS;
    console.warn("Shared notepad unavailable:", error instanceof Error ? error.message : error);
    return null;
  }
}
