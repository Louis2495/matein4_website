import test from "node:test";
import assert from "node:assert/strict";
import { scout } from "../../src/lib/scouting.ts";
const moves = ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4"];
const openings = [
  { name: "King's Pawn", moves: moves.slice(0, 1) },
  { name: "Sicilian: Main line", moves: moves.slice(0, 2) },
];
const game = (result, color = "b", line = moves) => ({
  result,
  color,
  moves: line,
});
test("Scouting separates player colors, groups variations and skips unfinished games", () => {
  const r = scout(
    [
      game("1-0"),
      game("1/2-1/2"),
      game("*"),
      game("1-0", "w"),
      game("0-1", "b", moves.slice(0, 2)),
    ],
    "b",
    openings,
  );
  assert.equal(r.total.count, 3);
  assert.deepEqual(r.families, [
    {
      name: "Sicilian",
      moves: moves.slice(0, 2),
      count: 3,
      wins: 1,
      losses: 1,
      draws: 1,
    },
  ]);
  assert.equal(r.picks.length, 0);
});
test("Recommendations end with our move and checks with the opponent's", () => {
  for (const side of ["w", "b"]) {
    const loss = game(side === "w" ? "0-1" : "1-0", side);
    const r = scout(
      [loss, game("1-0", side, ["d2d4", "d7d5"]), loss],
      side,
      openings,
    );
    assert.equal(r.picks.length, 1);
    assert.equal(r.picks[0].losses, 2);
    assert.equal(r.picks[0].moves.length % 2, side === "w" ? 0 : 1);
    assert.ok(r.checks.length);
    assert.ok(
      r.checks.every(
        (c) => c.moves.length % 2 === (side === "w" ? 1 : 0) && c.count === 2,
      ),
    );
  }
});
