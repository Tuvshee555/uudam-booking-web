import { MEDIA_ORIGIN, mediaUrl } from "./mediaHost";

/**
 * next/image loader that resizes at the photo's own host instead of through
 * Vercel's /_next/image. The site's allowance for that optimizer ran out and
 * every photo it had not already cached came back 402 (blank hero, broken
 * category tiles). Cloudinary and Unsplash both resize by URL, so the browser
 * asks them for the right width directly.
 */
export default function imageLoader({ src: saved, width, quality }: { src: string; width: number; quality?: number }): string {
  const src = mediaUrl(saved);
  const resizes = src.startsWith("https://res.cloudinary.com/") || (MEDIA_ORIGIN !== "" && src.startsWith(`${MEDIA_ORIGIN}/`));
  if (resizes && src.includes("/image/upload/")) {
    // c_limit never upscales; f_auto serves AVIF/WebP where the browser takes it.
    return src.replace("/image/upload/", `/image/upload/f_auto,q_${quality ?? "auto"},w_${width},c_limit/`);
  }
  // Hotel photos ship with the site in two widths (table `Hotel`, folder public/hotels).
  if (src.startsWith("/hotels/")) return width <= 640 ? src.replace(/\.webp$/, "-640.webp") : src;
  if (src.startsWith("https://images.unsplash.com/")) {
    const url = new URL(src);
    url.searchParams.set("w", String(width));
    url.searchParams.set("q", String(quality ?? 75));
    url.searchParams.set("auto", "format");
    return url.toString();
  }
  return src;
}
