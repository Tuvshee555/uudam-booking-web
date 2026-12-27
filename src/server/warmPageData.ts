import { getCategoryTree, getPublishedTestimonials, getTravellingGroups, getTravellingTrips, getTripSummaries } from "@/server/catalog";
import { getContactPhones } from "@/server/contactPhones";
import { getCategoryRows } from "@/server/categoryRows";
import { getDiscoverArticles, getDiscoverArticle, getGuidePost, getGuidePosts } from "@/server/articles";
import { getPriceRanges } from "@/server/priceRanges";
import { getCachedSiteNav } from "@/server/siteNavCache";
import { getSiteSettings } from "@/server/siteSettings";
import { getSitemapRows } from "@/server/sitemapRows";
import { getTripRow, getTripSlugs } from "@/server/tripRow";

/**
 * Reads everything the public pages are built from, so what has just expired is stored again now
 * and the next visits need no database. What has not expired comes from the cache and costs nothing.
 * `slugs`: the trips that changed; null: every public trip.
 */
export async function warmPageData(slugs: string[] | null): Promise<number> {
  const [trips, articles, posts] = await Promise.all([getTripSlugs(), getDiscoverArticles(), getGuidePosts()]);
  await Promise.all([getTripSummaries(), getTravellingTrips(), getTravellingGroups(), getCategoryTree(), getCategoryRows(), getSiteSettings(), getPriceRanges(), getPublishedTestimonials()]);
  await Promise.all([getCachedSiteNav(), getContactPhones(), getSitemapRows()]);
  const wanted = slugs ?? trips.map((trip) => trip.slug);
  const jobs = [
    ...wanted.map((slug) => () => getTripRow(slug)),
    ...articles.map((article) => () => getDiscoverArticle(article.slug)),
    ...posts.map((post) => () => getGuidePost(post.slug)),
  ];
  // A few at a time: the pool has few connections and visitors use them too.
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job().catch((error) => console.warn("Page data not warmed", error));
  }));
  return wanted.length;
}
