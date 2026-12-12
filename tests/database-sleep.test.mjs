// The database is billed by the hour it is awake, so ordinary visits must not touch it
// (server/pendingWrites.ts, server/siteState.ts, server/tripRow.ts).
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

const store = new Map();
const run = ([name, key, ...args]) => {
  switch (name) {
    case "SET": if (args.includes("NX") && store.has(key)) return null; store.set(key, String(args[0])); return "OK";
    case "GET": return store.get(key) ?? null;
    case "MGET": return [key, ...args].map((entry) => store.get(entry) ?? null);
    case "DEL": return store.delete(key) ? 1 : 0;
    case "EXISTS": return store.has(key) ? 1 : 0;
    case "RPUSH": store.set(key, [...(store.get(key) ?? []), ...args]); return store.get(key).length;
    default: throw new Error(`unexpected ${name}`);
  }
};
let down = false;
globalThis.fetch = async (_url, init) => {
  if (down) throw new Error("no answer");
  return new Response(JSON.stringify(JSON.parse(init.body).map((command) => ({ result: run(command) }))));
};
process.env.UPSTASH_REDIS_REST_URL = "https://notes.example";
process.env.UPSTASH_REDIS_REST_TOKEN = "token";

const { foldCloses, queueWrite } = await import("../src/server/pendingWrites.ts");
const state = await import("../src/server/siteState.ts");

beforeEach(() => store.clear());

test("a visit's time on page joins its view; a close for an older view is kept apart", () => {
  const view = { kind: "view", id: "a", at: "2026-12-12T00:00:00.000Z", slug: "x", path: "/mn/trips/x", visitorId: "v", sessionId: "s", referrer: null, source: null, device: "mobile" };
  const { views, lateCloses } = foldCloses([view, { kind: "close", id: "a", durationMs: 5000, videoPlays: 2 }, { kind: "close", id: "old", durationMs: 900 }]);
  assert.deepEqual(views, [{ ...view, durationMs: 5000, videoPlays: 2 }]);
  assert.deepEqual(lateCloses, [{ kind: "close", id: "old", durationMs: 900 }]);
});

test("cached dates are trusted only while nobody has written a trip since", async () => {
  const first = await state.readSiteState();
  assert.equal(first.current, false, "nothing compared yet");
  await state.markSynced(first.rev, { x: "1" });
  assert.equal((await state.readSiteState()).current, true);
  await state.markTripsChanged();
  assert.equal((await state.readSiteState()).current, false, "a write anywhere sends visitors to the database");
});

test("a hold that ran out is noticed, and the earliest one is the one noted", async () => {
  const now = Date.now();
  await state.noteHoldDue(new Date(now + 1000));
  await state.noteHoldDue(new Date(now + 9000));
  assert.equal((await state.readSiteState(now)).holdDue, false);
  assert.equal((await state.readSiteState(now + 1000)).holdDue, true);
});

test("only trips that differ are refreshed: edited, new and withdrawn", () => {
  assert.deepEqual(state.changedTrips({ a: "1", b: "1", c: "1" }, { a: "1", b: "2", d: "1" }).sort(), ["b", "c", "d"]);
});

test("without the shared notes everything goes to the database as before", async () => {
  assert.equal(await queueWrite({ kind: "close", id: "a", durationMs: 1 }), 1);
  down = true;
  assert.equal(await queueWrite({ kind: "close", id: "a", durationMs: 1 }), null);
  assert.equal(await state.readSiteState(), null);
  assert.equal(await state.tripSyncDue(), true);
});
