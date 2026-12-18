import assert from "node:assert/strict";
import test from "node:test";

import { departuresExport } from "../src/lib/departuresExport.ts";

const NOW = Date.parse("2030-01-10T04:00:00Z");
const departure = (day, extra = {}) => ({ startDate: `${day}T00:00:00Z`, endDate: null, status: "OPEN", seatsLeft: null, seatsTotal: null, price: null, childPrice: null, infantPrice: null, salePrice: null, ...extra });
const trip = (title, type, departures, extra = {}) => ({
  slug: title, title, isPublished: true, hotel: "Туршилтын буудал", durationDays: 3, durationNights: 2,
  price: 5000, childPrice: 4000, infantPrice: 1000, sourceMetadata: { transport_type: type }, departures, ...extra,
});

test("every date from today, split by how the trip travels, with its state", () => {
  const report = departuresExport([
    trip("A", "direct_flight", [departure("2030-01-09"), departure("2030-02-02", { status: "CANCELLED" }), departure("2030-02-01", { seatsLeft: 0 })]),
    trip("B", "land_flight", [departure("2030-02-01", { status: "ALMOST_FULL", seatsLeft: 3 })], { isPublished: false }),
    trip("C", undefined, [departure("2030-02-01", { status: "PAUSED" })]),
  ], NOW);
  assert.deepEqual(report.direct.map((line) => [line.day, line.state]), [["2030-02-01", "full"], ["2030-02-02", "cancelled"]]);
  assert.deepEqual(report.land.map((line) => [line.state, line.visible, line.seatsLeft]), [["few", false, 3]]);
  assert.deepEqual(report.other.map((line) => [line.state, line.kindLabel]), [["paused", "Төрөл бөглөөгүй"]]);
});

test("the date's own price rows give the infant fare and the price choices", () => {
  const groups = [
    { dates: ["2030-02-01"], hotel: "Нэг", adult_price: 7000, infant_price: 1500 },
    { dates: ["2030-02-01"], hotel: "Хоёр", adult_price: 8000 },
  ];
  const [line] = departuresExport([trip("A", "direct_flight", [departure("2030-02-01")], {
    infantPrice: null, sourceMetadata: { transport_type: "direct_flight", price_groups: groups },
  })], NOW).direct;
  assert.equal(line.infant, 1500);
  assert.equal(line.options, "Нэг: 7,000 · Хоёр: 8,000");
});

test("a bare 0 is not a free infant, and a full date with seats typed in is flagged", () => {
  const [bare] = departuresExport([trip("A", "direct_flight", [departure("2030-02-01", { status: "SOLD_OUT", seatsLeft: 6 })], { infantPrice: 0 })], NOW).direct;
  assert.equal(bare.infant, null);
  assert.match(bare.missing, /дүүрсэн ч 6 суудал бичээтэй/);
  const free = departuresExport([trip("B", "direct_flight", [departure("2030-02-01")], {
    infantPrice: 0, sourceMetadata: { transport_type: "direct_flight", price_groups: [{ dates: ["2030-02-01"], passenger_prices: [{ label: "Нярай", price: 0, note: "Үнэгүй" }] }] },
  })], NOW).direct;
  assert.equal(free[0].infant, 0);
});

test("many price choices fit one line, and a sale keeps the regular fare beside it", () => {
  const groups = [1, 2, 3].map((n) => ({ dates: ["2030-02-01"], hotel: `Буудал ${n}`, adult_price: n * 2000 }));
  const [line] = departuresExport([trip("A", "direct_flight", [departure("2030-02-01", { price: 3000, originalPrice: 5000 })], {
    sourceMetadata: { transport_type: "direct_flight", price_groups: groups },
  })], NOW).direct;
  assert.equal(line.options, "2,000–6,000 (3 сонголт)");
  assert.deepEqual([line.adult, line.regular], [3000, 5000]);
});

test("what is missing is listed once per trip; a hidden trip with no date ahead is left alone", () => {
  const { missing } = departuresExport([
    trip("A", "direct_flight", [departure("2030-02-01"), departure("2030-02-08")], { hotel: "", infantPrice: null }),
    trip("B", "direct_flight", []),
    trip("C", "direct_flight", [], { isPublished: false }),
  ], NOW);
  assert.deepEqual(missing.map((line) => [line.title, line.missing]), [
    ["A", "Нярайн үнэ (2 огноо); Буудал; Үлдсэн суудлын тоо (2 огноо)"],
    ["B", "Ирэх гарах өдөр алга"],
  ]);
});
