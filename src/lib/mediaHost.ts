/**
 * Our own media service (github.com/Tuvshee555/media-service), which keeps Cloudinary's paths.
 * The address is public, so it lives here; NEXT_PUBLIC_MEDIA_ORIGIN overrides it, and set to
 * "off" it puts everything back on Cloudinary.
 */
const CONFIGURED = process.env.NEXT_PUBLIC_MEDIA_ORIGIN || "https://media-service.tuvshee894.workers.dev";
export const MEDIA_ORIGIN = (CONFIGURED === "off" ? "" : CONFIGURED).trim().replace(/\/+$/, "");

/** The Cloudinary account whose files were moved to the media service under the same ids. */
const MOVED = "https://res.cloudinary.com/dbzydfkhc/";

/** Trips still store the old Cloudinary links; this is the address to load them from. */
export function mediaUrl(src: string, origin = MEDIA_ORIGIN): string {
  return origin && src.startsWith(MOVED) ? `${origin}/dbzydfkhc/${src.slice(MOVED.length)}` : src;
}

/** A file staff uploaded (Cloudinary or our service), as opposed to a link they pasted. */
export function isUploadedMedia(src: string, origin = MEDIA_ORIGIN): boolean {
  return /^https:\/\/res\.cloudinary\.com\//i.test(src) || (origin !== "" && src.startsWith(`${origin}/`));
}
