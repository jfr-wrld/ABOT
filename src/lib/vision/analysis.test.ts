import { expect, it } from "vitest";
import { normalizeSession } from "@/data/normalize";
import { changes, summarize } from "./analysis";

const first = { range: 100, outMs: 600, backMs: 400 };
const last = { range: 85, outMs: 700, backMs: 500 };
const rows = [first, first, last, last];

it("compares non-overlapping pairs and measures variation across all reps", () => {
  expect(changes(rows)).toEqual({ variation: 200, slower: 20, shorter: 15 });
  expect(changes(rows.slice(1))).toEqual({ variation: 200, slower: 0, shorter: 0 });
  expect(changes([...rows].reverse())).toEqual({ variation: 200, slower: 0, shorter: 0 });
  expect(changes([first,first,{ ...last, range:86, outMs:699 },last])).toEqual({ variation: 200, slower:0, shorter:0 });
  expect(summarize(rows)).toMatchObject({ detected: 4, range: 93, spread: 15, outMs: 650, backMs: 450 });
});

it("restores only whitelisted numeric measurements and ignores corrupted rep lists", () => {
  const summary = { detected: 4, range: 93, spread: 15, outMs: 650, backMs: 450 };
  const restore = (reps: unknown) => normalizeSession({ id:"s", startedAt: 1, exercises:[
    { id:"e", exerciseId:"push-up", sets:[{ id:"a", reps:4, weightKg:null, vision: { ...summary, reps } }] }
  ] })!.exercises[0].sets[0].vision;
  expect(restore(rows.map(r => ({...r, frame:1, points:[1]})))).toEqual(summarize(rows));
  for (const bad of [undefined, [], rows.slice(1), null, [...rows.slice(1), null],
    [...rows.slice(1), {...first, outMs:15000}], [...rows.slice(1), {...first, range:200}]]) {
    expect(restore(bad)).toEqual(summary);
  }
});
