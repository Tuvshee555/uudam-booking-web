import assert from "node:assert/strict";
import test from "node:test";

import { searchPlaces, searchTrips, soundOf } from "../src/lib/tripSearch.ts";

const trip = (id, title, extra = {}) => ({ id, title, summary: null, country: null, city: null, destinations: [], categories: [], tags: [], ...extra });
const all = [
  trip("thailand", "ТАЙЛАНД — ПУКЕТ АЯЛАЛ", { destinations: ["Далайн эрэг"], tags: [{ name: "Далай" }] }),
  trip("beijing", "Бээжин хотын аялал"),
  trip("hohhot", "Хөх хот - Жинин аялал"),
  trip("japan", "Япон Токио, Фүжи аялал"),
  trip("wutai", "Утай аялал", { summary: "Шууд нислэгтэй, буудалдаа амарна" }),
];
const ids = (query) => searchTrips(all, query).items.map((item) => item.id);
const nearest = (query) => searchTrips(all, query).nearest;

test("a name typed in Latin letters the way it sounds is found, from its first letters on", () => {
  for (const query of ["tai", "tail", "tailand", "tayland", "thai", "Thailand", "puket", "phuket"]) assert.deepEqual(ids(query), ["thailand"], query);
  for (const query of ["beejin", "bejin", "beijin", "beijing", "бэжин"]) assert.deepEqual(ids(query), ["beijing"], query);
  for (const query of ["hoh hot", "hohhot", "huh hot", "xox xot", "хөххот", "hoh"]) assert.deepEqual(ids(query), ["hohhot"], query);
  assert.deepEqual(ids("yapon"), ["japan"]);
  assert.equal(nearest("tailand"), false, "a right sound is not a guess");
});

test("a spelling mistake finds the nearest name and says so", () => {
  for (const [query, id] of [["tialand", "thailand"], ["тайлнад", "thailand"], ["bijin", "beijing"], ["japon", "japan"]]) {
    assert.deepEqual(ids(query), [id], query);
    assert.equal(nearest(query), true, query);
  }
});

test("endings and extra words do not empty the page", () => {
  assert.deepEqual(ids("tailand ruu yavah aylal"), ["thailand"]);
  assert.deepEqual(ids("beejind"), ["beijing"]);
  assert.deepEqual(ids("tailand hyamd"), ["thailand"]);
  assert.deepEqual(ids("hoh hot hyamd"), ["hohhot"]);
  assert.deepEqual(ids("шууд нислэг"), ["wutai"]);
});

test("a place that is not sold finds nothing rather than something else", () => {
  for (const query of ["dubai", "dubai shuud nisleg", "paris", "dalian", "цагаан сар", "asdf"]) assert.deepEqual(ids(query), [], query);
});

test("an empty query keeps every trip in its order", () => {
  assert.equal(searchTrips(all, "  ").items, all);
});

test("places are found by every name they have", () => {
  const places = [{ key: "a", names: ["Тайланд", "phuket"] }, { key: "b", names: ["Бээжин", "beijing"] }];
  const found = (query) => searchPlaces(places, query, (place) => place.names).map((place) => place.key);
  assert.deepEqual(found("puket"), ["a"]);
  assert.deepEqual(found("beejin"), ["b"]);
});

test("both alphabets meet in one sound", () => {
  for (const [latin, cyrillic] of [["shanghai", "Шанхай"], ["chongqing", "Чунчин"], ["guangzhou", "Гуанжоу"], ["pattaya", "Паттаяа"], ["zhangjiajie", "Жанжиажэ"]]) {
    assert.equal(soundOf(latin), soundOf(cyrillic), latin);
  }
});
