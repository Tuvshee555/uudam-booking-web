import assert from "node:assert/strict";
import test from "node:test";

process.env.NEXT_PUBLIC_MEDIA_ORIGIN = "https://media.example.dev/";
const { isUploadedMedia, mediaUrl } = await import("../src/lib/mediaHost.ts");
const { default: imageLoader } = await import("../src/lib/imageLoader.ts");
const { isAllowedImageHost } = await import("../src/lib/imageHosts.ts");

const OLD = "https://res.cloudinary.com/dbzydfkhc/image/upload/v1/uudam/trips/a.jpg";

test("saved Cloudinary links load from our media service", () => {
  assert.equal(mediaUrl(OLD), "https://media.example.dev/dbzydfkhc/image/upload/v1/uudam/trips/a.jpg");
  assert.equal(imageLoader({ src: OLD, width: 640, quality: 75 }), "https://media.example.dev/dbzydfkhc/image/upload/f_auto,q_75,w_640,c_limit/v1/uudam/trips/a.jpg");
});

test("other accounts, other hosts and an unset origin are left alone", () => {
  assert.equal(mediaUrl("https://res.cloudinary.com/demo/image/upload/a.jpg"), "https://res.cloudinary.com/demo/image/upload/a.jpg");
  assert.equal(mediaUrl("/uudam-logo.jpg"), "/uudam-logo.jpg");
  assert.equal(mediaUrl(OLD, ""), OLD);
});

test("links uploaded to our service are accepted and resized", () => {
  const own = "https://media.example.dev/dbzydfkhc/image/upload/v2/uudam/trips/b.jpg";
  assert.equal(isAllowedImageHost(own), true);
  assert.equal(isUploadedMedia(own), true);
  assert.equal(isUploadedMedia("https://example.org/a.jpg"), false);
  assert.match(imageLoader({ src: own, width: 384 }), /\/upload\/f_auto,q_auto,w_384,c_limit\/v2\//);
});
