import assert from "node:assert/strict";
import test from "node:test";

import { catalogueFor, hotelHeading, withCatalogue } from "../src/lib/hotelCatalogue.ts";
import { lowestAdultFare, singleRoomFare } from "../src/lib/tripPriceOptions.ts";

const photo = (name) => ({ url: `https://res.cloudinary.com/x/image/upload/${name}.jpg`, caption: "Өрөө" });
const CATALOGUE = [
  { id: "norvel", name: "Norvel Lagoon Resort", aliases: ["Norvel Lagoon"], city: "Хот А", stars: 5, website: "https://norvel.example", photos: [photo("n1"), photo("n2")] },
  { id: "tavrin", name: "Tavrin Tower Hotel", aliases: ["Tavrin Towers"], city: "Хот Б", stars: 4, website: null, photos: [photo("t1")] },
];
const hotel = (name, extra = {}) => ({ name, url: "", description: "", media: [], soldIn: [], ...extra });

test("a hotel the trip only names gets its photos, city and stars", () => {
  const [shown] = withCatalogue([hotel("NORVEL Lagoon 4*")], CATALOGUE);
  assert.equal(shown.name, "Norvel Lagoon Resort");
  assert.equal(shown.photos.length, 2);
  assert.equal(shown.stars, 4, "the stars staff wrote win");
  assert.equal(shown.url, "https://norvel.example");
});

test("one text naming two hotels becomes two, and the same hotel from two price rows is one", () => {
  const shown = withCatalogue([
    hotel("Хот А: Norvel Lagoon Resort *****, Хот Б: Tavrin Tower Hotel ****", { soldIn: ["one"] }),
    hotel("Tavrin Towers", { soldIn: ["two"] }),
  ], CATALOGUE);
  assert.deepEqual(shown.map((entry) => entry.name), ["Norvel Lagoon Resort", "Tavrin Tower Hotel"]);
  assert.deepEqual(shown[1].soldIn, ["one", "two"]);
});

test("a hotel we do not know keeps its place, and does not take the photos from the ones we do", () => {
  const shown = withCatalogue([hotel("Хот А: Norvel Lagoon эсвэл Quillon Palace; Хот Б: Tavrin Tower Hotel")], CATALOGUE);
  assert.deepEqual(shown.map((entry) => entry.name), ["Norvel Lagoon Resort", "Quillon Palace", "Tavrin Tower Hotel"]);
  assert.deepEqual(shown.map((entry) => entry.photos.length), [2, 0, 1]);
});

test("a near name is another hotel, and plain text stays as staff wrote it", () => {
  assert.equal(withCatalogue([hotel("Norvel Garden")], CATALOGUE)[0].photos.length, 0);
  assert.equal(withCatalogue([hotel("5 одтой зочид буудал")], CATALOGUE)[0].stars, 5);
  assert.deepEqual(catalogueFor(["Tavrin Tower Hotel", null], CATALOGUE).map((entry) => entry.id), ["tavrin"]);
});

test("a single room is an addition below the fare and a whole fare above it", () => {
  assert.deepEqual(singleRoomFare({ adult: 3_000_000, singleSupplement: 650_000 }), { text: "+650,000₮", whole: false });
  assert.deepEqual(singleRoomFare({ adult: 3_000_000, singleSupplement: 4_000_000 }), { text: "4,000,000₮", whole: true });
  assert.equal(singleRoomFare({ adult: 3_000_000, singleSupplement: null }), null);
});

test("the calendar shows a date's cheapest hotel, else the date's own fare", () => {
  const departure = { id: "d", startDate: "2099-05-04T00:00:00.000Z", endDate: null, price: 5_000_000, status: "OPEN", seatsLeft: null };
  const rows = [4_500_000, 4_200_000].map((adult_price, index) => ({ hotel: `Hotel ${index}`, dates: ["2099-05-04"], date_keys: ["2099-05-04"], adult_price, currency: "MNT" }));
  assert.equal(lowestAdultFare({ price: 1, sourceMetadata: { price_groups: rows } }, departure), 4_200_000);
  assert.equal(lowestAdultFare({ price: 1, sourceMetadata: null }, departure), 5_000_000);
  assert.equal(lowestAdultFare({ price: 0, sourceMetadata: null }, { ...departure, price: null }), null);
});

test("stars become icons after a name and words inside a sentence; one hotel written twice stands once", () => {
  assert.deepEqual(hotelHeading("Quillon Palace 5*", 5), { name: "Quillon Palace", stars: 5 });
  assert.deepEqual(hotelHeading("Хот А-ийн 5* эсвэл адил буудал", 5), { name: "Хот А-ийн 5 одтой эсвэл адил буудал", stars: null });
  assert.deepEqual(hotelHeading("**** эсвэл адил зэрэглэлтэй буудал", 4), { name: "4 одтой эсвэл адил зэрэглэлтэй буудал", stars: null });
  assert.deepEqual(hotelHeading("5 одтой буудал", 5), { name: "5 одтой буудал", stars: null });
  assert.equal(withCatalogue([hotel("Quillon Palace 4*"), hotel("1. QUILLON palace")], CATALOGUE).length, 1);
});
