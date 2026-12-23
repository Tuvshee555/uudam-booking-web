import test from "node:test";
import assert from "node:assert/strict";

import { tripInstructions } from "../src/lib/tripInstructions.ts";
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
