import { cache } from "react";

import { prisma, withPrismaRetry } from "@/server/prisma";
import { ARTICLES, pageData } from "@/server/pageData";

/** The «Танин мэдэхүй» articles and the travel guides, as their pages read them (dates are ISO strings). */
const tags = () => [ARTICLES];

export const getDiscoverArticles = pageData("discover-articles", () => withPrismaRetry(() =>
  prisma.knowledgeArticle.findMany({
    where: { isPublished: true },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: { id: true, slug: true, title: true, excerpt: true, coverImage: true, facts: true, publishedAt: true, createdAt: true },
  })), tags);

export const getDiscoverArticle = cache(pageData("discover-article", (slug: string) => withPrismaRetry(() =>
  prisma.knowledgeArticle.findFirst({ where: { slug, isPublished: true } })), tags));

export const getGuidePosts = pageData("guide-posts", () => withPrismaRetry(() =>
  prisma.post.findMany({
    where: { isPublished: true },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: { id: true, slug: true, title: true, excerpt: true, coverImage: true, publishedAt: true, createdAt: true },
  })), tags);

export const getGuidePost = cache(pageData("guide-post", (slug: string) => withPrismaRetry(() =>
  prisma.post.findFirst({ where: { slug, isPublished: true } })), tags));
