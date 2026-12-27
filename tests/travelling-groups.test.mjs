import test from "node:test";
import assert from "node:assert/strict";

import { departedGroups, isAway } from "../src/lib/travellingGroups.ts";

const row = (day, status) => ({ day, status, start: `${day}T00:00:00Z` });
const days = (rows, listed, length = 9) => departedGroups(rows, listed, length).map((group) => group.from);

test("a past date counts when it is on the trip's own list; a stray or paused one does not", () => {
  const rows = [row("2030-05-01", "CANCELLED"), row("2030-05-02", "CANCELLED"), row("2030-05-03", "PAUSED"), row("2030-05-08", "SOLD_OUT")];
  assert.deepEqual(days(rows, ["2030-05-01", "2030-05-03", "2030-05-08"]), ["2030-05-01", "2030-05-08"]);
});

test("a listed trip's date staff took off stays out, even when the next week is on sale", () => {
  assert.deepEqual(days([row("2030-05-01", "CANCELLED"), row("2030-05-08", "OPEN")], ["2030-05-08"]), ["2030-05-08"]);
});

test("a weekly trip's past weeks count while the week after is real; an off-day does not", () => {
  const rows = [row("2030-05-01", "CANCELLED"), row("2030-05-08", "CANCELLED"), row("2030-05-10", "CANCELLED"), row("2030-05-15", "OPEN"), row("2030-05-22", "OPEN")];
  assert.deepEqual(days(rows, ["2030-05-15"]), ["2030-05-01", "2030-05-08", "2030-05-15", "2030-05-22"]);
});

test("away from the moment the date goes off sale to the end of the return day; no length, no guess", () => {
  const [group] = departedGroups([row("2030-05-01", "SOLD_OUT")], [], 3);
  assert.equal(group.until, "2030-05-03");
  assert.equal(isAway(group, "2030-05-01", Date.parse("2030-04-30T23:00:00Z")), false);
  assert.equal(isAway(group, "2030-05-01", Date.parse("2030-05-01T01:00:00Z")), true);
  assert.equal(isAway(group, "2030-05-03", Date.parse("2030-05-03T10:00:00Z")), true);
  assert.equal(isAway(group, "2030-05-04", Date.parse("2030-05-03T17:00:00Z")), false);
  assert.deepEqual(departedGroups([row("2030-05-01", "SOLD_OUT")], [], null), []);
});
