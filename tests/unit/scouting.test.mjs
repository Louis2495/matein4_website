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
test("Opening plans match our own moves across different replies and keep suggestions in scope", () => {
  const french = ["e2e4", "e7e6", "g1f3", "d7d5", "d2d4"];
  const other = ["e2e4", "e7e5", "f1c4", "b8c6", "d2d3"];
  const games = [moves, french, other, ["d2d4", "d7d5", "g1f3"]].flatMap(
    (m) => [game("1-0", "b", m), game("1-0", "b", m)],
  );
  const r = scout(games, "b", openings, ["e2e4", "g1f3"]);
  assert.equal(r.total.count, 4);
  assert.equal(r.choices[0].count, 4);
  assert.equal(r.picks.length, 2);
  for (const p of [...r.picks, ...r.checks, ...r.families]) {
    assert.equal(p.moves[0], "e2e4");
    assert.equal(p.moves[2], "g1f3");
  }
  const black = scout(
    games.map((g) => ({ ...g, color: "w", result: "0-1" })),
    "w",
    openings,
    ["c7c5", "d7d6"],
  );
  assert.equal(black.total.count, 2);
  assert.deepEqual(black.picks[0].moves, moves);
  assert.equal(scout(games, "b", openings, ["b2b4"]).total.count, 0);
});
