import { v2 as cloudinary } from "cloudinary";

/**
 * Where uploads go: our media service when set, with the CLOUDINARY_* values being that service's
 * cloud name, key and secret. Separate from NEXT_PUBLIC_MEDIA_ORIGIN (where photos are shown from)
 * because the chatbot must accept the new host before any trip stores it.
 */
const UPLOAD_ORIGIN = (process.env.MEDIA_UPLOAD_ORIGIN ?? "").trim().replace(/\/+$/, "");

cloudinary.config({
  ...(UPLOAD_ORIGIN ? { upload_prefix: UPLOAD_ORIGIN } : {}),
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export { cloudinary };

/**
 * Signature for a browser-side direct upload.
 *
 * Trip videos routinely run to tens or hundreds of megabytes, and a Vercel
 * function body caps out at 4.5MB — so large media must go from the browser
 * straight to Cloudinary and never through our server. The browser gets a
 * short-lived signature from us and uploads with it.
 */
export function signUpload(folder: string, resourceType: "image" | "video") {
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

  if (!apiSecret || !apiKey || !cloudName) {
    throw new Error("Cloudinary is not configured");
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
    rawBody: UPLOAD_ORIGIN !== "" && resourceType === "video",
    uploadUrl: `${UPLOAD_ORIGIN || "https://api.cloudinary.com"}/v1_1/${cloudName}/${resourceType}/upload`,
  };
}
