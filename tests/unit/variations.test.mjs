import test from "node:test";
import assert from "node:assert/strict";
import { editVariation, editLines, locate } from "../../src/lib/variations.ts";

const main = ["e4", "e5"];
const sicilian = ["e4", "c5", "Nf3", "d6"];
const alapin = ["e4", "c5", "c3", "d5"];
const paths = [main, sicilian, alapin];

test("promotion changes the closest fork, making main changes the entire path", () => {
  const promoted = editVariation(paths, alapin, "promote");
  assert.deepEqual(promoted, [main, alapin, sicilian]);
  const preferred = editVariation(paths, alapin, "main");
  assert.deepEqual(preferred, [alapin, main, sicilian]);
  assert.deepEqual(editVariation(preferred, main, "clear"), [alapin]);
  assert.deepEqual(paths, [main, sicilian, alapin]);
});

test("deleting shared moves removes descendants and finds the surviving position", () => {
  const remaining = editVariation(paths, ["e4", "c5"], "delete");
  assert.deepEqual(remaining, [main]);
  assert.deepEqual(locate(remaining, alapin), { index: 0, ply: 1 });
  const lines = paths.map(moves => ({ moves, notation: moves, positions: ["start", ...moves] }));
  const trimmed = editLines(lines, alapin, "delete");
  assert.deepEqual(trimmed[2], {
    moves: ["e4", "c5", "c3"],
    notation: ["e4", "c5", "c3"],
    positions: ["start", "e4", "c5", "c3"],
  });
});
