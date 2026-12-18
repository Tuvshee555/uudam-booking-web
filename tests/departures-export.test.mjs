import assert from "node:assert/strict";
import test from "node:test";

import { calmTitle, departuresExport, mainPlace } from "../src/lib/departuresExport.ts";

const NOW = Date.parse("2030-01-10T04:00:00Z");
const departure = (day, extra = {}) => ({ startDate: `${day}T00:00:00Z`, status: "OPEN", seatsLeft: null, ...extra });
const trip = (title, transportType, departures) => ({ title, transportType, departures });

test("a trip is one line with its bookable days from today, in order, each with its seats", () => {
  const { places } = departuresExport([trip("A", "direct_flight", [
    departure("2030-02-04", { status: "SOLD_OUT", seatsLeft: 6 }),
    departure("2030-01-09"),
    departure("2030-02-01", { seatsLeft: 20 }),
    departure("2030-02-02", { seatsLeft: 5 }),
    departure("2030-02-03", { status: "ALMOST_FULL" }),
    departure("2030-02-05", { seatsLeft: 0 }),
    departure("2030-02-06"),
    departure("2030-02-07", { status: "CANCELLED" }),
    departure("2030-02-08", { status: "PAUSED" }),
  ])], NOW);
  assert.deepEqual(places.map((place) => place.label), ["Бусад"]);
  assert.deepEqual(places[0].trips[0].dates.map((date) => [date.day.slice(5), date.state, date.note]), [
    ["02-01", "open", "20 суудал"], ["02-02", "few", "5 суудал"], ["02-03", "few", "цөөн"],
    ["02-04", "full", "дүүрсэн"], ["02-05", "full", "дүүрсэн"], ["02-06", "open", "суудалтай"],
  ]);
});

test("direct flights come first, a trip with nothing ahead is left out, and a day sold twice shows open seats", () => {
  const { places } = departuresExport([
    trip("B", "land", [departure("2030-02-01")]),
    trip("C", undefined, [departure("2030-02-01")]),
    trip("D", "direct_flight", [departure("2030-02-01", { status: "SOLD_OUT" }), departure("2030-02-01", { seatsLeft: 8 })]),
    trip("E", "land_flight", [departure("2030-01-01")]),
  ], NOW);
  assert.deepEqual(places[0].trips.map((line) => [line.title, line.kind]), [["D", "direct"], ["B", "land"], ["C", "none"]]);
  assert.deepEqual(places[0].trips[0].dates.map((date) => date.note), ["8 суудал"]);
});

test("Inner Mongolia is the listed place only when a trip goes nowhere else", () => {
  assert.equal(mainPlace([{ key: "inner-mongolia" }, { key: "x" }]).key, "x");
  assert.equal(mainPlace([{ key: "inner-mongolia" }]).key, "inner-mongolia");
  assert.equal(mainPlace([]), undefined);
});

test("a title typed in capitals is calmed; numbers keep their dash", () => {
  assert.equal(calmTitle("ТУРШИЛТ-ЖИШЭЭ ХОТЫН АЯЛАЛ"), "Туршилт – Жишээ хотын аялал");
  assert.equal(calmTitle("УБ - Жишээ 12-р сарын аялал ( МИАТ )"), "УБ – Жишээ 12-р сарын аялал (МИАТ)");
});
