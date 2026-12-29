import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { workshop, repeatedDrills } from "../../src/lib/workshop.ts";
import { workshopIndex } from "../../src/lib/workshopGames.ts";

const initial = new Chess().fen();
function game(id, moves, human = "w") {
  const board = new Chess();
  const positions = [initial];
  const notation = moves.map((move) => {
    const played = board.move(move);
    positions.push(board.fen());
    return played.san;
  });
  return {
    id,
    created: Number(id),
    moves,
    positions,
    notation,
    human,
    variant: "chess",
    result: "1-0",
    initial,
    origin: "novachess",
  };
}
test("Workshop ranks recurring personal errors and ignores studies, opponents and unfinished games", () => {
  const g = game("1", ["f2f3", "e7e5", "g2g4", "d8h4"]);
  g.review = [
    { ply: 1, label: "Mistake", best: "d7d5", move: "e5" },
    { ply: 2, label: "Blunder", best: "e2e4", move: "g4" },
  ];
  const other = { ...g, id: "2", created: 2 };
  const one = { ...g, id: "3", created: 3, human: "b" };
  const report = workshop(
    [
      g,
      other,
      { ...other },
      one,
      { ...g, kind: "study" },
      { ...g, variant: "blind" },
      { ...g, variant: "chess960" },
      { ...g, result: "*" },
      { ...g, origin: "archive" },
    ],
    [],
  );
  assert.deepEqual(
    report.mistakes.map((m) => [m.played, m.count, m.game.id]),
    [
      ["g4", 2, "2"],
      ["e5", 1, "3"],
    ],
  );
});
test("Workshop accepts prepared sidelines, compares by position and skips opponents' departures", () => {
  const lines = [
    {
      initial,
      side: "b",
      name: "Sicilian",
      moves: ["e2e4", "c7c5", "g1f3", "d7d6"],
      branches: [["e2e4", "e7e6"]],
    },
  ];
  const games = [
    game("1", ["e2e4", "e7e6"], "b"),
    game("2", ["e2e4", "c7c5", "c2c3", "d7d5"], "b"),
    game("3", ["e2e4", "e7e5"], "b"),
  ];
  const report = workshop(games, lines);
  assert.equal(report.deviations.length, 1);
  assert.deepEqual(report.deviations[0].answers, ["c7c5", "e7e6"]);
  assert.equal(report.deviations[0].played, "e5");
  assert.equal(report.pending.id, "3");
});
test("Matching after a transposition uses the first prepared position missed", () => {
  const g = game("1", ["g1f3", "d7d5", "d2d4", "g8f6", "c2c4"]);
  const lines = [
    { initial: g.positions[4], side: "w", name: "London", moves: ["c1f4"] },
  ];
  const other = game("2", ["d2d4", "g8f6", "g1f3", "d7d5", "c2c4"]);
  assert.equal(workshop([g, other], lines).deviations[0].count, 2);
});
test("Workshop checks late moves for Black and counts each position only once per game", () => {
  const index = workshopIndex([]);
  const g = {
    variant: "standard",
    id: "example",
    players: {
      white: { user: { name: "other" } },
      black: { user: { name: "Owner" } },
    },
    status: "draw",
    moves: "Nf3 Nf6 Ng1 Ng8 ".repeat(16) + "e4 c5",
  };
  index.add("Lichess", "owner", g);
  index.add("Lichess", "owner", g);
  assert.equal(index.totals.Lichess, 1);
  assert.equal(index.queue.size, 0);
  index.add("Lichess", "owner", { ...g, id: "second" });
  assert.ok(
    [...index.queue.values()].some(
      (c) => c.move === "c7c5" && c.game.human === "b",
    ),
  );
  assert.ok([...index.queue.values()].every((c) => c.count === 2));
});

test("Repeat cutoff is applied across sources, with exact dates on both sites", () => {
  const cutoff = 1700000000000;
  const index = workshopIndex([], cutoff);
  const li = {
    variant: "standard",
    moves: "f3 e5 g4 Qh4#",
    winner: "black",
    players: { white: { user: { name: "sun" } } },
  };
  const cc = {
    rules: "chess",
    pgn: '[White "Sun"]\n[Black "Dark"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1',
  };
  index.add("Lichess", "sun", { ...li, id: "old", createdAt: cutoff - 1 });
  index.add("Chess.com", "sun", {
    ...cc,
    url: "old",
    end_time: cutoff / 1000 - 1,
  });
  index.add("Lichess", "sun", { ...li, id: "new", createdAt: cutoff });
  index.add("Chess.com", "sun", { ...cc, url: "new", end_time: cutoff / 1000 });
  assert.deepEqual(index.totals, { "Chess.com": 1, Lichess: 1 });
  const candidate = [...index.queue.values()].find((c) => c.move === "g2g4");
  assert.equal(candidate.count, 2);
  const local = game("1", ["f2f3", "e7e5", "g2g4", "d8h4"]);
  local.review = [{ ply: 2, label: "Blunder", best: "e2e4", move: "g4" }];
  const report = workshop([local], []);
  assert.deepEqual(repeatedDrills(report.mistakes, []), []);
  assert.equal(repeatedDrills(report.mistakes, [candidate])[0].count, 3);
});

test("A reviewed local mistake and a single imported occurrence qualify together", () => {
  const local = game("1", ["f2f3", "e7e5", "g2g4", "d8h4"]);
  local.review = [{ ply: 2, label: "Blunder", best: "e2e4", move: "g4" }];
  const [mistake] = workshop([local], []).mistakes;
  const index = workshopIndex([], 0, new Set([mistake.key]));
  index.add("Lichess", "sun", {
    variant: "standard",
    moves: "f3 e5 g4 Qh4#",
    winner: "black",
    players: { white: { user: { name: "sun" } } },
  });
  assert.equal(index.queue.size, 1);
  assert.equal(
    repeatedDrills([mistake], [...index.queue.values()])[0].count,
    2,
  );
});

test("Workshop recovers matching grades and skips broken move histories", () => {
  const valid = game("1", ["f2f3","e7e5","g2g4"]);
  valid.review = valid.notation.map((move,ply)=>({move,ply,label:ply===2?"Blunder":"Good",best:"e2e4"}));
  const damaged = {...valid,id:"2",moves:["a1a8"],positions:undefined};
  const restored = {...valid, notation:undefined};
  const report = workshop([damaged,restored],[]);
  assert.equal(report.mistakes[0].played,"g4");
  assert.equal(report.pending,undefined);
  assert.equal(workshop([{...restored,moves:["f2f3","e7e5","d2d4"]}],[]).mistakes.length,0);
});
