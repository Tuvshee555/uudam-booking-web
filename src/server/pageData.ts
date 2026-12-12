import { unstable_cache } from "next/cache";

/**
 * What the pages are built from, kept beside the pages themselves.
 *
 * Pages are rebuilt once a day and after a save, each on its next visit. Reading the database for
 * every one of those visits woke it dozens of times a day, five minutes each. So the rows are kept
 * too: a change expires exactly the entries that show it (server/revalidate.ts) and they are read
 * again at once (api/internal/warm), while the database is still awake from the save.
 *
 * Entries have no age limit; they expire by tag. A page carries the tags of every entry it was
 * built from, so expiring a tag refreshes the rows and exactly the pages that show them. Results go through JSON so the first read and a
 * cached read are the same thing (dates are ISO strings in both).
 */
export const PAGE_DATA = "page-data";
export const TRIP_LISTS = "trip-lists";
export const ARTICLES = "articles";
export const tripTag = (slug: string) => `trip:${slug}`;

// Every deployment starts with its own entries: new code never reads rows an older one shaped, and
// `next build`, which restores the last build's cache folder, reads what is true now.
const VERSION = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || "local";

/** What T is after JSON: every date is an ISO string. */
export type Stored<T> = T extends Date ? string
  : T extends Array<infer Item> ? Stored<Item>[]
  : T extends object ? { [Key in keyof T]: Stored<T[Key]> }
  : T;

export function pageData<Args extends string[], T>(name: string, load: (...args: Args) => Promise<T>, tags: (...args: Args) => string[]) {
  const read = async (...args: Args): Promise<Stored<T>> => JSON.parse(JSON.stringify((await load(...args)) ?? null)) as Stored<T>;
  return (...args: Args): Promise<Stored<T>> => {
    // Bound: unstable_cache names an entry by the function's source, which differs per route bundle (see siteNavCache).
    return unstable_cache(read.bind(null) as typeof read, [name, VERSION], { tags: [PAGE_DATA, ...tags(...args)], revalidate: false })(...args);
  };
}
