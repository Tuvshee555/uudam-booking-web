import { prisma, withPrismaRetry } from "@/server/prisma";
import { pageData, TRIP_LISTS } from "@/server/pageData";

/** Every category as its own page shows it. */
export const getCategoryRows = pageData(
  "category-rows",
  () => withPrismaRetry(() => prisma.category.findMany({ select: { id: true, categoryName: true, description: true, image: true, slug: true } })),
  () => [TRIP_LISTS],
);
