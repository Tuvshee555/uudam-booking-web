import { ARTICLES, pageData, TRIP_LISTS } from "@/server/pageData";
import { prisma, withPrismaRetry } from "@/server/prisma";

/** Every address the sitemap lists, kept until a trip, category or article is saved. */
export const getSitemapRows = pageData("sitemap", () => withPrismaRetry(async () => {
  const [trips, categories, posts, articles] = await Promise.all([
    prisma.trip.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
    }),
    // A category with nothing published is a thin page (and noindex): leave it out.
    prisma.category.findMany({
      where: {
        OR: [
          { trips: { some: { isPublished: true } } },
          { primaryTrips: { some: { isPublished: true } } },
        ],
      },
      select: { id: true, slug: true },
    }),
    prisma.post.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
    }),
    prisma.knowledgeArticle.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
    }),
  ]);
  return { trips, categories, posts, articles };
}), () => [TRIP_LISTS, ARTICLES]);
