import test from "node:test";
import assert from "node:assert/strict";
import { safeScoutingSetup, positionScore, replyHistory, hasScoutingEdge, indexScoutGames, prepareScout, scout } from "../../src/lib/scouting.ts";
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
});
test("Checks only include the opponent’s repeated moves", () => {
  for (const side of ["w", "b"]) {
    const loss = game(side === "w" ? "0-1" : "1-0", side);
    const r = scout(
      [loss, game("1-0", side, ["d2d4", "d7d5"]), loss],
      side,
      openings,
    );
    assert.ok(r.checks.length);
    assert.ok(
      r.checks.every(
        (c) => c.moves.length % 2 === (side === "w" ? 1 : 0) && c.count === 2,
      ),
    );
  }
});
test("Expected openings constrain both sides, then compare replies from that point", () => {
  const french = ["e2e4", "e7e6", ...moves.slice(2)];
  const other = [...moves.slice(0, 2), "c2c3", "d7d5"];
  const games = [
    game("1-0"),
    game("1-0"),
    game("0-1", "b", french),
    game("1/2-1/2", "b", other),
  ];
  const r = scout(games, "b", openings, moves.slice(0, 2));
  assert.equal(r.total.count, 3);
  assert.deepEqual(
    r.families.map((f) => [f.moves.at(-1), f.count]),
    [
      ["g1f3", 2],
      ["c2c3", 1],
    ],
  );
  assert.ok(r.checks.length);
  for (const route of r.checks) {
    assert.deepEqual(route.moves.slice(0, 2), moves.slice(0, 2));
    assert.ok(route.moves.length >= 2);
  }
  assert.equal(scout(games, "b", openings, ["d2d4"]).total.count, 0);
});
test("The selected position includes the last opponent move and excludes earlier mistakes", () => {
  const games = [game("0-1", "w"), game("0-1", "w")];
  const r = scout(games, "w", openings, moves.slice(0, 3));
  assert.deepEqual(
    r.checks.map((c) => c.moves.length),
    [3, 5],
  );
  const end = scout(games, "w", openings, moves);
  assert.equal(end.total.count, 2);
  assert.deepEqual([...end.families, ...end.checks], []);
});

import { parseResearchPGN } from "../../src/lib/researchGames.ts";
test("Deep repeated lines outrank common early losses, including after move 20", () => {
  const deep = parseResearchPGN(
    "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 11. d4 Qc7 12. Nbd2 cxd4 13. cxd4 Nc6 14. Nb3 a5 15. Be3 a4 16. Nbd2 Bd7 17. Rc1 Qb7 18. Bb1 Rac8 19. a3 Rfe8 20. Bd3 Bf8 21. Qe2 Na7 22. d5 1-0",
  );
  const games = Array.from({ length: 50 }, () =>
    game("1-0", "b", deep.moves.slice(0, 5)),
  );
  const sample = { ...deep, color: "b" };
  const r = scout([...games, sample, sample], "b", []);
  assert.equal(r.checks[0].moves.length, 42);
  assert.equal(r.checks[0].count, 2);
  assert.equal(r.total.count, 52);
});
test("Transposed positions count distinct games even if the player recovered", () => {
  const a = parseResearchPGN("1. Nf3 d5 2. d4 Nf6 3. c4 1-0");
  const b = parseResearchPGN("1. d4 Nf6 2. Nf3 d5 3. c4 1-0");
  const games = [a, b].map((g) => ({ ...g, color: "w" }));
  const r = scout(games, "w", []);
  assert.equal(r.checks[0].moves.at(-1), "c2c4");
  assert.equal(r.checks[0].wins, 2);
  assert.equal(scout(games, "w", [], ["d2d4"]).checks.length, 0);
  const loop = parseResearchPGN(
    "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 0-1",
  );
  assert.equal(scout([{ ...loop, color: "b" }], "b", []).checks.length, 0);
});

test("Frequency counts all decisions here, including alternatives, and shows the most common route", () => {
  const games = [
    "1. d4 Nf6 2. Nf3 d5 3. c4 1-0",
    "1. Nf3 d5 2. d4 Nf6 3. c4 0-1",
    "1. Nf3 d5 2. d4 Nf6 3. c4 1/2-1/2",
    "1. d4 Nf6 2. Nf3 d5 3. e3 1-0",
  ].map(pgn => ({ ...parseResearchPGN(pgn), color:"w" }));
  const route = scout(games, "w", []).checks.find(r => r.moves.at(-1) === "c2c4");
  assert.equal(route.count, 3);
  assert.equal(route.opportunities, 4);
  assert.equal(route.approachCount, 2);
  assert.deepEqual(route.moves, games[1].moves);
});

test("Repeated positions in a game contribute only one opportunity", () => {
  const loop = parseResearchPGN("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 0-1");
  const sample = {...loop, color:"b"};
  const route = scout([sample, sample], "b", []).checks.find(r => r.moves.at(-1) === "g8f6");
  assert.equal(route.count, 2);
  assert.equal(route.opportunities, 2);
});

test("The scan retains repeated candidates beyond the first 32", () => {
  const games = [];
  for (const first of ["a2a3","b2b3","c2c3","d2d3","e2e3","f2f3"]) {
    for (const reply of ["a7a6","b7b6","c7c6","d7d6","e7e6","f7f6"]) {
      games.push(game("1-0","b",[first,reply]),game("0-1","b",[first,reply]));
    }
  }
  assert.equal(scout(games, "b", []).checks.length, 36);
});

test("Different branches are checked before more moves from the same variation", () => {
  const games = [
    "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 1-0",
    "1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 1-0",
  ].flatMap(pgn => {
    const entry = { ...parseResearchPGN(pgn), color:"b" };
    return [entry, entry];
  });
  const { checks } = scout(games, "b", []);
  assert.deepEqual(checks.slice(0,2).map(c => c.moves[0]), ["e2e4","d2d4"]);
  assert.equal(checks.length, 10);
});

test("Scouting requires at least half a pawn for the preparing side", () => {
  for (const side of ["w","b"]) {
    const sign = side === "w" ? 1 : -1;
    for (const cp of [-10000, -500, 0, 49]) assert.equal(hasScoutingEdge(sign * cp, side), false);
    for (const cp of [50, 51, 10000]) assert.equal(hasScoutingEdge(sign * cp, side), true);
  }
});

test("Chart filters retain all move orders in a family and exclude other families sharing its prefix", () => {
  const orders = [moves.slice(0, 3), ["g1f3","c7c5","e2e4"]];
  const catalogue = [...openings, {name:"Sicilian: Transposed",moves:orders[1]}];
  const games = [...orders, ["e2e4","e7e5"]].map(line => game("1-0", "b", line));
  const group = scout(games,"b",catalogue).families[0];
  assert.deepEqual(group.moves, []);
  assert.equal(scout(games,"b",catalogue,group.moves,group.name).total.count,2);
  assert.equal(scout(games,"b",catalogue,["e2e4"],group.name).total.count,1);
});

test("Scouting indexes saved openings once, skipping damaged and unfinished games", () => {
  const valid = game("1-0");
  const indexed = indexScoutGames([valid, game("0-1","b",["e2e4","a8a8"]), game("*"), game("0-1","w",["e2e5"])]);
  assert.equal(indexed.length, 1);
  assert.equal(indexed[0].positions.length, moves.length);
  assert.equal(indexScoutGames(indexed)[0],indexed[0]);
  for (const prefix of [[],moves.slice(0,2),moves.slice(0,3)]) {
    assert.deepEqual(scout([...indexed,...indexed],"b",openings,prefix),scout([valid,valid],"b",openings,prefix));
  }
});

test("Reusing a report never carries counts across opening filters", () => {
  const source = [game("1-0"),game("0-1","b",["d2d4","d7d5"]),game("1-0")];
  const run = prepareScout(indexScoutGames(source),"b",openings);
  const first = run();
  assert.equal(run(["e2e4"],"Sicilian").total.count,2);
  assert.equal(run(["d2d4"]).total.count,1);
  assert.equal(run(["d2d4"]).checks.length,0);
  assert.deepEqual(run(),first);
  assert.equal(first.total.count,3);
});

test("Opening accuracy samples common named families by color and selected first move", () => {
  const games = [...Array(22).fill(game("1-0")), game("0-1","b",["d2d4","d7d5"]),game("1-0","w")];
  const report = prepareScout(games,"b",[...openings,{name:"Queen pawn",moves:["d2d4"]}]);
  assert.deepEqual(report().accuracy.map(g => [g.name,g.count,g.games.length]), [["Sicilian",22,16],["Queen pawn",1,1]]);
  assert.deepEqual(report(["d2d4"]).accuracy.map(g => g.name), ["Queen pawn"]);
  assert.equal(report(["e2e4"]).accuracy[0].games[0].length, moves.length);
});

test("White first moves group obscure and infrequent moves and ignore unfinished games", () => {
  const white = move => game("1-0", "w", [move]);
  const games = [...Array(17).fill(white("e2e4")), white("g1f3"), white("g2g4"),
    white("g2g4"), game("*", "w", ["d2d4"]), game("0-1","b")];
  assert.deepEqual(scout(games, "w", []).firstMoves, [
    { moves: ["e2e4"], count: 17 }, { moves: ["g1f3"], count: 1 }, { moves: ["d2d4"], count: 0 }, { moves: [], count: 2 },
  ]);
  assert.deepEqual(scout([...games, white("e2e4")], "w", []).firstMoves.at(-1), {moves: [], count: 3});
  assert.deepEqual(scout(games, "b", []).firstMoves, []);
});

test("Black openings and speed charts are conditional on White's first move", () => {
  const games = [
    {...game("1-0"), speed:"blitz"},
    {...game("0-1","b",["e2e4","e7e5"]), speed:"rapid"},
    {...game("0-1","b",["d2d4","d7d5"]), speed:"bullet"},
  ];
  const report = prepareScout(games,"b",openings);
  assert.deepEqual(report().byFirst.map(g => [g.moves[0],g.count]), [["e2e4",2],["d2d4",1]]);
  const filtered = report(["e2e4"]);
  assert.equal(filtered.byFirst[0].replies.find(f => f.name === "Sicilian").count,1);
  assert.deepEqual(filtered.distributions.map(d => d.total),[2,0,1,1]);
  assert.deepEqual(filtered.distributions[2].slices,[{moves:["e2e4","c7c5"], count:1}]);
  assert.equal(parseResearchPGN('[TimeControl "180+2"]\n1.e4 e5 1-0').speed,"blitz");
  assert.equal(parseResearchPGN('[Speed "rapid"]\n[TimeControl "180+2"]\n1.e4 e5 1-0').speed,"rapid");
});

test("Reply evidence follows transpositions and excludes games with no recorded reply", () => {
  const games = ["Nf3 d5 d4 Nf6 c4 e6", "d4 Nf6 Nf3 d5 c4 e6", "d4 Nf6 Nf3 d5 c4"]
    .map(s => ({...parseResearchPGN(s + " 1-0"), color:"w"}));
  const line = scout(games,"w",[]).checks.find(c => c.moves.at(-1) === "c2c4");
  assert.deepEqual(line.replies, {e7e6:2});
  assert.deepEqual(replyHistory(line,"d5c4"), {recorded:2,faced:0,rare:true});
  assert.equal(replyHistory(line,"e7e6").rare,false);
  assert.equal(replyHistory({replies:{e7e6:1}},"d5c4").rare,false);
  assert.equal(replyHistory({replies:{e7e6:3,d5c4:1}},"d5c4").rare,true);
});

test("Reply rankings agree with the charts and continuations across opening families", () => {
  const games = [], catalogue = [];
  for (const first of ["e2e4", "d2d4", "c2c4", "g1f3"]) {
    for (const [index, third] of ["b1c3", "b2b3", "a2a3"].entries()) {
      const line = [first, "e7e5", third];
      catalogue.push({name: "Variation " + index, moves: line});
      games.push({...game("0-1", "b", line), speed:"blitz"});
    }
    for (const reply of ["e7e6", "e7e6", "a7a6"]) {
      games.push({...game("1-0", "b", [first, reply]), speed:"blitz"});
    }
    games.push(game("1-0","b",[first]), game("*","b",[first,"e7e6"]));
    // A shared name must not merge different replies.
    for (const reply of ["e7e5", "e7e6"]) catalogue.push({name:"Shared", moves:[first,reply]});
  }
  const report = prepareScout(games,"b",catalogue);
  assert.equal(report().byFirst.length,4);
  for (const group of report().byFirst) {
    const [first] = group.moves;
    const expected = [["e7e5",3],["e7e6",2],["a7a6",1]];
    const counts = rows => rows.map(r => [r.moves[1],r.count]);
    assert.equal(group.count,6);
    assert.deepEqual(counts(group.replies),expected);
    const filtered = report([first]);
    assert.deepEqual(counts(filtered.byFirst[0].replies),expected);
    assert.deepEqual(counts(filtered.families),expected);
    assert.equal(filtered.continuations,6);
    assert.equal(filtered.total.count,7);
    for (const chart of filtered.distributions.filter(d=>d.total)) {
      assert.equal(chart.total,6);
      assert.deepEqual(counts(chart.slices),expected);
    }
  }
});

test("Preparation counts only exact paths, excluding missing replies and unrelated games", () => {
  const path = ["e2e4","e7e5","g1f3","b8c6"];
  const asBlack = moves => game("0-1","b", moves);
  const sample = [
    asBlack([...path, "f1c4"]), asBlack([...path, "f1b5"]),
    asBlack([...path.slice(0,3), "g8f6"]), asBlack(path.slice(0,3)),
    asBlack(["e2e4","c7c5"]), asBlack(["e2e4"]), asBlack(["d2d4","d7d5"]),
    game("*","b",path), game("1-0","w",path),
  ];
  const plan = scout(sample,"b",[]).plans.find(p => p.moves.length === 4);
  assert.deepEqual(plan.moves,path);
  assert.deepEqual(plan.decisions,[
    {ply:2,count:4,total:5}, {ply:4,count:2,total:3},
  ]);
  assert.deepEqual(plan.replies,{f1c4:1,f1b5:1});
  const rarer = scout([...sample, asBlack([...path.slice(0,3), "g8f6"])],"b",[]);
  assert.equal(rarer.plans.some(p=>p.moves.length === 4),false);
});

test("Preparation discounts rare opponent paths without penalizing our own choice of setup", () => {
  const white = moves => game("0-1","w",moves);
  const unusual = white(["f2f3","e7e5","g2g4"]);
  const usual = white(["e2e4","e7e5","g1f3"]);
  const sample = [unusual, unusual, usual, usual, ...Array(6).fill(white(["e2e4","c7c5"]))];
  const plans = scout(sample,"w",[]).plans;
  assert.deepEqual(plans[0].moves,usual.moves);
  assert.deepEqual(plans[0].decisions,[{ply:1,count:8,total:10},{ply:3,count:2,total:2}]);
  assert.equal(plans.length,2);
  assert.equal(scout([...sample,...Array(10).fill(usual)],"w",[]).plans.length,1);
  const orders = [
    ["g1f3","d7d5","d2d4","g8f6","c2c4"],
    ["d2d4","g8f6","g1f3","d7d5","c2c4"],
  ].map(white);
  assert.equal(scout(orders,"w",[]).plans.length,0);
});

test("Summary identifies Black's exact defense without splitting replies into later variations", async () => {
  const {readFileSync} = await import("node:fs");
  const catalogue = JSON.parse(readFileSync("public/data/openings.json","utf8"));
  const samples = [
    ["c2c4","e7e5","King's English Variation"],
    ["c2c4","c7c5","Symmetrical Variation"],
    ["c2c4","g8f6","Anglo-Indian Defense"],
    ["g1f3","c7c5","Sicilian Invitation"],
    ["g1f3","d7d5","Queen’s pawn to d5"],
    ["f2f3","e7e5","King’s pawn to e5"],
    ["f2f3","g8f6","King’s knight to f6"],
  ];
  const games = samples.flatMap(([first,reply])=>["b1c3","d2d3"].map(m=>game("1-0","b",[first,reply,m])));
  const {byFirst} = scout(games,"b",catalogue);
  for (const [first,reply,label] of samples) {
    const row = byFirst.find(g=>g.moves[0]===first).replies.find(g=>g.moves[1]===reply);
    assert.equal(row.count,2);
    assert.equal(row.name,label);
  }
});

test("Board scores count transposed final positions once per game and respect color", () => {
  const line = ["g1f3","g8f6","b1c3","b8c6"];
  const other = ["b1c3","b8c6","g1f3","g8f6"];
  const games = indexScoutGames([
    game("0-1","b",line),
    game("1-0","b",other),
    game("1/2-1/2","b",[...line,"f3g1","f6g8","g1f3","g8f6","e2e4"]),
    game("1-0","w",line),
    game("1-0","b",moves),
  ]);
  const hash = games[0].lastPosition;
  assert.equal(hash, games[1].lastPosition);
  assert.deepEqual(positionScore(games,"b",hash,line,4), {wins:1, losses:1, draws:1});
  assert.deepEqual(positionScore(games,"w",hash,line,4), {wins:1, losses:0, draws:0});
  assert.deepEqual(positionScore(games,"w",games[4].lastPosition,moves,6), {wins:0, losses:0, draws:0});
});

test("White charts keep e4 and d4 below five percent without double counting Other", () => {
  const games = ["bullet","blitz","rapid"].flatMap(speed =>
    [...Array(97).fill("c2c4"),"e2e4","d2d4","g2g4"].map(move => ({...game("1-0","w",[move]),speed})));
  for (const {slices,total} of scout(games,"w",[]).distributions) {
    assert.deepEqual(slices.map(s => [s.moves[0],s.count/total]), [
      ["c2c4",0.97], ["e2e4",0.01], ["d2d4",0.01], [undefined,0.01],
    ]);
  }
});

test("Prepare replays a shared position's continuations after either move order", () => {
  const first = ["a2a3","a7a6","b2b3","b7b6"];
  const second = ["b2b3","b7b6","a2a3","a7a6"];
  const trap = ["f2f3","e7e5","g2g4","d8h4"];
  const report = prepareScout(indexScoutGames([first,second].map(prefix =>
    game("0-1","w",[...prefix,...trap]))),"w",[]);
  for (const prefix of [first,second]) {
    const filtered = report(prefix);
    assert.equal(filtered.total.count,2);
    const line = filtered.checks.find(c => c.moves.at(-1)==="g2g4");
    assert.deepEqual(line.moves,[...prefix,...trap.slice(0,3)]);
    assert.equal(line.count,2);
    assert.equal(line.opportunities,2);
  }
});

test("Setup limit applies to every ply for either color, including a temporary advantage", async () => {
  for (const player of ["w", "b"]) {
    const sign = player === "w" ? 1 : -1;
    const mistake = player === "w" ? 7 : 8;
    const check = scores => safeScoutingSetup(player, mistake, async ply =>
      ({score:sign * (scores[ply] ?? 0), depth:14}));
    assert.equal(await check({1:50, 2:-200, [mistake]:150}),true);
    for (let ply = 1; ply < mistake; ply++) assert.equal(await check({[ply]:51}),false);
    assert.equal(await safeScoutingSetup(player, mistake, async () => undefined),false);
    assert.equal(await safeScoutingSetup(player, mistake, async () => ({score:0, depth:4})),false);
  }
});
