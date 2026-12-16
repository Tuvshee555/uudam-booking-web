import test from "node:test";
import assert from "node:assert/strict";

import { introText, oneParagraph, remarksBeyondTable, withoutFileRemarks } from "../src/lib/printSheet.ts";

test("a staff remark about the source file is not shown to customers", () => {
  assert.equal(withoutFileRemarks("Хот А - 2 шөнө (буудлын нэр файлд бичигдээгүй)"), "Хот А - 2 шөнө");
  assert.equal(withoutFileRemarks("Буудал Б (эсвэл адил зэрэглэлийн)"), "Буудал Б (эсвэл адил зэрэглэлийн)");
});

test("a day's line breaks become one paragraph", () => {
  assert.equal(oneParagraph("Нэг.\r\n  Хоёр.\nГурав."), "Нэг. Хоёр. Гурав.");
  assert.equal(oneParagraph(null), "");
});

test("price remarks the table already shows are dropped", () => {
  const shown = new Set([1_000_000, 800_000, 300_000]);
  assert.deepEqual(
    remarksBeyondTable([
      "Том хүн - 1,000,000₮",
      "Хүүхэд (2-11 нас) - 800,000₮",
      "2030-01-01, 2030-01-08 - Том хүн 1,100,000₮",
      "Ганцаараа явах (буудал А, буудал Б, буудал В, буудал Г, буудал Д) - 300,000₮",
      "Хүүхэд 0-2 нас - 100,000₮",
      "Нярай үнэгүй",
      "Нярай үнэгүй.",
    ], shown),
    ["Хүүхэд 0-2 нас - 100,000₮", "Нярай үнэгүй"],
  );
});

test("the intro has no web address and is never a price list", () => {
  assert.equal(introText("https://example.com/trip/", "Товч танилцуулга"), "Товч танилцуулга");
  assert.equal(introText("1,000,000₮ / 800,000₮ / 600,000₮", "Далайн аялал"), "Далайн аялал");
  assert.equal(introText("", "www.example.com"), "");
});
