import assert from "node:assert/strict";
import test from "node:test";

/**
 * Owner, 2027-01-01: a trip the admin marked «Сайтад харагдана» could not be found on the website, because the lists
 * left out published trips whose dates had all passed.
 */
test("the public lists show exactly the trips marked visible, with or without a date", async () => {
  const { ON_SALE } = await import("../src/server/onSale.ts");
  assert.deepEqual(ON_SALE, { isPublished: true });
});
