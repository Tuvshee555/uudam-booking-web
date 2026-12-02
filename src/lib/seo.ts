import type { Metadata } from "next";

import { canonicalPath } from "@/lib/locales";
import { BRAND } from "@/lib/brand";
import { mediaUrl } from "@/lib/mediaHost";

const SITE_NAME = BRAND.name;

/**
 * Share image (1200×630) for every page with no photo of its own. A page that
 * sets its own `openGraph` replaces the site-wide one wholesale, which is how
 * nearly every page ended up with no preview image when shared on Facebook.
 */
export const DEFAULT_SHARE_IMAGE = { url: BRAND.ogImage, width: 1200, height: 630, alt: SITE_NAME };

type ShareImage = { url: string; width?: number; height?: number; alt?: string };

/**
 * The parts of a page's metadata that decide how it appears when linked or
 * shared: canonical URL, Open Graph card and Twitter card. Spread it into a
 * page's `metadata` next to its own title/description.
 */
export function shareMetadata(
  path: string,
  title: string,
  description: string,
  image: ShareImage = DEFAULT_SHARE_IMAGE,
  type: "website" | "article" = "website",
): Pick<Metadata, "alternates" | "openGraph" | "twitter"> {
  const url = canonicalPath(path);
  const shared = { ...image, url: mediaUrl(image.url) };
  return {
    // One language for now (see lib/locales.ts); the hreflang pair says so explicitly.
    alternates: { canonical: url, languages: { "mn-MN": url, "x-default": url } },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: "mn_MN",
      type,
      images: [shared],
    },
    twitter: { card: "summary_large_image", title, description, images: [shared.url] },
  };
}
