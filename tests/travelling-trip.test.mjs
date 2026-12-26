import test from "node:test";
import assert from "node:assert/strict";

import { isTravelling, pastDateKey, travelWindow } from "../src/lib/travellingTrip.ts";

/** An hour of an Ulaanbaatar day. */
const websiteStamp = (day, hour) => Date.parse(`${day}T${String(hour).padStart(2, "0")}:30:00+08:00`);

test("the return day is the departure day plus the trip's length, across a new year", () => {
  assert.deepEqual(travelWindow("2030 оны 12 сарын 20", 12), { from: "2030-12-20", until: "2030-12-31" });
  assert.deepEqual(travelWindow("2030 оны 12 сарын 25", 10), { from: "2030-12-25", until: "2031-01-03" });
  assert.deepEqual(travelWindow("2030 оны 3 сарын 5", 1), { from: "2030-03-05", until: "2030-03-05" });
});

test("no return day is guessed when the date or the length is missing or wrong", () => {
  for (const date of [null, undefined, "", "12 сарын 20", "2030-12-20", "2030 оны 13 сарын 1", "2030 оны 2 сарын 30"]) assert.equal(travelWindow(date, 5), null);
  for (const days of [null, undefined, 0, -1, 2.5, 400, "7"]) assert.equal(travelWindow("2030 оны 12 сарын 20", days), null);
  assert.equal(pastDateKey("2030 оны 1 сарын 9"), "2030-01-09");
});

test("shown from the departure day to the end of the return day in Ulaanbaatar, then gone", () => {
  const window = travelWindow("2030 оны 12 сарын 20", 12);
  assert.equal(isTravelling(window, websiteStamp("2030-12-19", 23)), false);
  assert.equal(isTravelling(window, websiteStamp("2030-12-20", 0)), true);
  assert.equal(isTravelling(window, websiteStamp("2030-12-31", 23)), true);
  assert.equal(isTravelling(window, websiteStamp("2031-01-01", 0)), false);
  assert.equal(isTravelling(null, Date.now()), false);
});
