import { v2 as cloudinary } from "cloudinary";

import { MEDIA_ORIGIN } from "@/lib/mediaHost";

/**
 * Where uploads go: our own media service when its key is set (MEDIA_API_KEY, MEDIA_API_SECRET),
 * else the Cloudinary account in CLOUDINARY_*. The service answers the cloudinary package's calls.
 */
function uploadTarget() {
  const apiKey = (process.env.MEDIA_API_KEY ?? "").trim();
  const apiSecret = (process.env.MEDIA_API_SECRET ?? "").trim();
  if (MEDIA_ORIGIN && apiKey && apiSecret) return { origin: MEDIA_ORIGIN, own: true, cloudName: "dbzydfkhc", apiKey, apiSecret };
  return {
    origin: "https://api.cloudinary.com",
    own: false,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  };
}

const target = uploadTarget();

cloudinary.config({
  upload_prefix: target.origin,
  cloud_name: target.cloudName,
  api_key: target.apiKey,
  api_secret: target.apiSecret,
  secure: true,
});

export { cloudinary };

/**
 * Signature for a browser-side direct upload.
 *
 * Trip videos routinely run to tens or hundreds of megabytes, and a Vercel
 * function body caps out at 4.5MB — so large media must go from the browser
 * straight to the photo host and never through our server. The browser gets a
 * short-lived signature from us and uploads with it.
 */
export function signUpload(folder: string, resourceType: "image" | "video") {
  const { origin, own, cloudName, apiKey, apiSecret } = target;
  if (!apiSecret || !apiKey || !cloudName) {
    throw new Error("Photo uploads are not configured");
  }

  const timestamp = Math.round(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request(
    { folder, timestamp },
    apiSecret,
  );

  return {
    signature,
    timestamp,
    apiKey,
    cloudName,
    folder,
    // Our service takes a video as the raw request body, streamed to storage.
    rawBody: own && resourceType === "video",
    uploadUrl: `${origin}/v1_1/${cloudName}/${resourceType}/upload`,
  };
}
