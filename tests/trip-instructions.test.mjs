import test from "node:test";
import assert from "node:assert/strict";

import { instructionSections, tripInstructions } from "../src/lib/tripInstructions.ts";
import { listTrip, publicTrip } from "../src/lib/publicTrip.ts";

test("the traveller's instructions: one paragraph a line, and nothing at all when the box is empty", () => {
  assert.deepEqual(tripInstructions({ trip_instructions: " Паспортоо авна.\r\n\n  Дулаан хувцас.  " }), ["Паспортоо авна.", "Дулаан хувцас."]);
  for (const empty of [null, undefined, {}, { trip_instructions: "" }, { trip_instructions: " \n " }, { trip_instructions: ["x"] }]) assert.deepEqual(tripInstructions(empty), []);
});

test("the instructions reach the trip's own page and stay out of the card lists", () => {
  const trip = { sourceMetadata: { trip_instructions: "Паспортоо авна." } };
  assert.deepEqual(tripInstructions(publicTrip(trip).sourceMetadata), ["Паспортоо авна."]);
  assert.equal("trip_instructions" in listTrip(trip).sourceMetadata, false);
});

test("every trip page carries the partner's travellers' guide, copied whole", async () => {
  const { TRAVEL_GUIDE } = await import("../src/lib/travelGuide.ts");
  assert.ok(TRAVEL_GUIDE.length >= 3);
  for (const section of TRAVEL_GUIDE) {
    assert.ok(section.title && section.groups.length);
    for (const group of section.groups) assert.ok(group.lines.length && group.lines.every((line) => line.trim() === line && line.length > 3));
  }
  // The partner's own booking steps (its phones, its advance) are not ours.
  assert.doesNotMatch(JSON.stringify(TRAVEL_GUIDE), /88202050|70001160|50%-ийн|Газарчин/);
});

test("the guide PDF is cut at the text's own headings, and nothing is lost", () => {
  const lines = ["Эхний мөр.", "Бичиг баримт", "Паспортоо аваарай.", "1. Хугацаагаа шалга", "Ачаа, гар тээш", "Нэг хүн 20 кг."];
  const sections = instructionSections(lines);
  assert.deepEqual(sections.map((section) => section.title), [null, "Бичиг баримт", "Ачаа, гар тээш"]);
  assert.deepEqual(sections.flatMap((section) => [...(section.title ? [section.title] : []), ...section.lines]), lines);
});
