import assert from "node:assert/strict";
import test from "node:test";

import { departureSchedule } from "../src/lib/departureSchedule.ts";

const NOW = Date.parse("2026-12-02T04:00:00Z");
const departure = (startDate, extra = {}) => ({ id: startDate, startDate, status: "OPEN", seatsLeft: null, price: null, ...extra });
const trip = (title, departures, extra = {}) => ({ id: title, slug: "t-1", title, price: 2_000_000, durationDays: 8, durationNights: 7, destinations: [], departures, ...extra });

test("upcoming dates in order; departed and cancelled ones are left out", () => {
  const rows = departureSchedule([
    trip("Пукет", [departure("2026-12-20T00:00:00Z"), departure("2026-11-20T00:00:00Z"), departure("2026-12-21T00:00:00Z", { status: "CANCELLED" })]),
    trip("Санья", [departure("2026-12-18T00:00:00Z")]),
  ], NOW);
  assert.deepEqual(rows.map((row) => row.day), ["2026-12-18", "2026-12-20"]);
  assert.equal(rows[0].weekday, "Баасан");
  assert.equal(rows[0].path, "/mn/trips/t-1");
});

test("the date's own fare wins, a sale shows the regular fare, an unknown fare stays empty", () => {
  const [own, sale, unknown] = departureSchedule([
    trip("А", [departure("2026-12-18T00:00:00Z", { price: 1_500_000 }), departure("2026-12-19T00:00:00Z", { price: 5_390_000, originalPrice: 5_490_000 })]),
    trip("Б", [departure("2026-12-20T00:00:00Z")], { price: 0 }),
  ], NOW);
  assert.deepEqual([own.price, own.originalPrice], [1_500_000, null]);
  assert.deepEqual([sale.price, sale.originalPrice], [5_390_000, 5_490_000]);
  assert.equal(unknown.price, null);
});

test("a full date is listed as full, without a sale", () => {
  const [row] = departureSchedule([trip("А", [departure("2026-12-18T00:00:00Z", { status: "SOLD_OUT", price: 1, originalPrice: 2 })])], NOW);
  assert.deepEqual([row.open, row.status, row.originalPrice], [false, "Суудал дүүрсэн", null]);
});

test("an unknown destination lists nothing", () => {
  const trips = [trip("Пукет аялал", [departure("2026-12-18T00:00:00Z")])];
  assert.equal(departureSchedule(trips, NOW).length, 1);
  assert.equal(departureSchedule(trips, NOW, "no-such-place").length, 0);
});
