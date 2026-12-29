import { Chess } from "chess.js";
import { indexResearchGame, researchPlies, type ResearchGame } from "./researchGames.ts";
import type { Opening } from "./types";

// Engine scores are centipawns from White's perspective.
export function hasScoutingEdge(score: number, preparing: "w" | "b") {
  return (preparing === "w" ? score : -score) >= 50;
}

// Only recommend a line if every position leading up to the mistake
// stays within half a pawn for the researched player. Scores favor White.
export async function safeScoutingSetup(
  player: "w" | "b", mistakePly: number,
  evaluate: (ply: number) => Promise<{score:number; depth:number} | undefined>,
) {
  const sign = player === "w" ? 1 : -1;
  for (let ply = mistakePly - 1; ply > 0; ply--) {
    const line = await evaluate(ply);
    if (!line || line.depth < 9 || !Number.isFinite(line.score) || sign * line.score > 50) return false;
  }
  return true;
}

type RecordLine = {
  moves: string[];
  wins: number;
  draws: number;
  losses: number;
  count: number;
};
export type Route = RecordLine & { name: string };
export type Candidate = Route & { opportunities: number; approachCount: number; replies: Record<string, number> };
export type ScoutReport = ReturnType<typeof scout>;
type Entry = Pick<ResearchGame, "speed" | "moves" | "result" | "color" | "positions" | "lastPosition"> & { transposed?: boolean };

// Remote games arrive indexed. Validate and index device games once per
// report, so changing filters never replays the full library.
export function indexScoutGames(games: Entry[]): Entry[] {
  const indexed: Entry[] = [];
  for (const game of games) {
    if (!game.moves.length || !["1-0", "0-1", "1/2-1/2"].includes(game.result)) continue;
    if (game.positions?.length === game.moves.length &&
        !game.moves.some(m => m.slice(0, 2) === m.slice(2, 4))) {
      indexed.push(game);
      continue;
    }
    try {
      indexed.push(indexResearchGame(game));
    } catch {
      // Skip a damaged entry without discarding the other games.
    }
  }
  return indexed;
}

// Each finished game gets one vote, even after a repetition or transposition.
// Earlier archives only recorded the positions before each move.
export function positionScore(games: Entry[], side: string, hash: string, moves: string[], ply: number) {
  const score = {wins:0, losses:0, draws:0};
  const prefix = moves.slice(0, ply);
  const win = side === "w" ? "1-0" : "0-1";
  for (const game of games) {
    if (game.color !== side || !game.moves.length) continue;
    if (ply && game.lastPosition !== hash && !game.positions?.includes(hash)) {
      if (game.lastPosition || (game.positions && game.moves.length !== ply) ||
          !prefix.every((move, i) => game.moves[i] === move)) continue;
    }
    if (game.result === win) score.wins++;
    else if (game.result === "1/2-1/2") score.draws++;
    else if (game.result === "1-0" || game.result === "0-1") score.losses++;
  }
  return score;
}

function record(moves: string[]): RecordLine {
  return { moves, wins: 0, draws: 0, losses: 0, count: 0 };
}

function add(line: RecordLine, outcome: "wins" | "draws" | "losses") {
  line.count++;
  line[outcome]++;
}

// Prioritize recurring, reachable positions without using the eventual result
// as a proxy for move quality. Keep the whole queue for the engine.
function rankChecks(routes: Candidate[], start: number) {
  const priority = (r: Candidate) =>
    Math.min(24, r.moves.length - start) / 5 +
    Math.min(4, Math.log2(1 + r.count)) +
    (2 * r.count) / (r.opportunities + 2);
  routes.sort((a, b) =>
    priority(b) - priority(a) || b.moves.length - a.moves.length,
  );
  // Sample several branches early without letting rare sidelines push
  // the rest of the highest-ranked candidates to the back of the scan.
  const seen = new Set<string>();
  const first: Candidate[] = [], rest: Candidate[] = [];
  for (const route of routes) {
    const key = route.moves.slice(start, start + 6).join(" ");
    if (first.length < 8 && !seen.has(key)) {
      first.push(route);
      seen.add(key);
    } else rest.push(route);
  }
  return [...first, ...rest];
}

export type Decision = { ply: number; count: number; total: number };
export type Plan = Candidate & { decisions: Decision[]; rank: number };

// Sorted games sharing a move order form one contiguous range. At each
// opponent turn, compare only games with a recorded move after that prefix.
// Our own choices are under our control, so never discount a rare setup
// simply because few previous opponents tried it.
function preparationLines(games: Entry[], side: string, names: Map<string,string>, replyNames: Map<string,string>) {
  const plans: Plan[] = [];
  function visit(lo: number, hi: number, ply: number, prefix: string, name: string,
    decisions: Decision[], reach: number) {
    while (lo < hi && games[lo].moves.length <= ply) lo++;
    if (hi - lo < 2 || ply >= 24) return;
    const theirs = (ply % 2 === 0) === (side === "w");
    for (let i = lo; i < hi;) {
      const move = games[i].moves[ply];
      let end = i + 1;
      while (end < hi && games[end].moves[ply] === move) end++;
      const count = end - i, total = hi - lo;
      const share = theirs ? count / total : 1;
      const nextReach = reach * share;
      if (count >= 2 && nextReach >= 0.15) {
        const key = prefix ? prefix + " " + move : move;
        const opening = ply === 1
          ? replyNames.get(key) ?? name + " · " + (move[1] === "8" ? "N" : "") + move.slice(2)
          : names.get(key) ?? name;
        const path = theirs ? [...decisions, { ply: ply + 1, count, total }] : decisions;
        if (theirs && ply > 0 && count * 3 >= total * 2) {
          const route: Plan = {
            ...record(games[i].moves.slice(0, ply + 1)), name: opening, decisions: path,
            opportunities: total, approachCount: count, replies: {},
            // Shrink tiny samples and break close ties in favour of shorter lines.
            // This score orders searches only. Never present it as a forecast.
            rank: nextReach * count / (count + 4) / (1 + ply / 40),
          };
          for (let j = i; j < end; j++) {
            const { result, moves } = games[j];
            add(route, result === "1/2-1/2" ? "draws" : (result === "1-0") === (side === "w") ? "wins" : "losses");
            const reply = moves[ply + 1];
            if (reply) route.replies[reply] = (route.replies[reply] ?? 0) + 1;
          }
          plans.push(route);
        }
        visit(i, end, ply + 1, key, opening, path, nextReach);
      }
      i = end;
    }
  }
  visit(0, games.length, 0, "", "Opening line", [], 1);
  return plans.sort((a,b) => b.rank - a.rank);
}

export function scout(
  games: Entry[],
  side: string,
  openings: Pick<Opening, "name" | "moves">[],
  opening: string[] = [],
  selectedFamily = "",
) {
  return prepareScout(games, side, openings)(opening, selectedFamily);
}

// The order and opening catalogue stay fixed while the user explores a report.
// Filtering a sorted list preserves adjacent prefixes for the frequency counts.
export function prepareScout(games: Entry[], side: string, openings: Pick<Opening, "name" | "moves">[]) {
  const names = new Map(
    openings.map((o) => [o.moves.join(" "), o.name.split(":")[0]]),
  );
  // The chart groups games by family. The reply list can use the
  // variation established at ply two without splitting any of its counts.
  const replyNames = new Map<string,string>();
  for (const {name, moves} of openings) {
    if (moves.length !== 2) continue;
    const [family, variation] = name.split(/:\s*/, 2);
    const parent = names.get(moves[0]);
    if (family !== parent) replyNames.set(moves.join(" "), family);
    else if (variation) replyNames.set(moves.join(" "), variation);
  }
  function compare(a: Entry, b: Entry) {
    const end = Math.min(a.moves.length, b.moves.length, researchPlies);
    for (let i = 0; i < end; i++) {
      if (a.moves[i] !== b.moves[i]) return a.moves[i] < b.moves[i] ? -1 : 1;
    }
    return a.moves.length - b.moves.length;
  }
  const ordered = games.filter(g => g.color === side && g.moves.length &&
    ["1-0", "0-1", "1/2-1/2"].includes(g.result)).sort(compare);
  return (opening: string[] = [], family = "") => {
    if (opening.length < 2 || family) return reportFor(ordered, side, names, replyNames, opening, family);
    // Replay continuations from the selected position even if a game got
    // there by another move order. Never count a game twice on repetition.
    const board = new Chess();
    const path = opening.map(move => {
      const hash = board.hash();
      board.move(move);
      return hash;
    });
    const hash = board.hash();
    const matched: Entry[] = [];
    for (const game of ordered) {
      if (opening.every((move, i) => game.moves[i] === move)) {
        matched.push(game);
        continue;
      }
      const at = game.positions?.indexOf(hash) ?? -1;
      if (at < 0 && game.lastPosition !== hash) continue;
      const offset = at < 0 ? game.moves.length : at;
      matched.push({...game, transposed:true,
        moves: opening.concat(game.moves.slice(offset)),
        positions: path.concat(game.positions?.slice(offset) ?? []),
      });
    }
    return reportFor(matched.sort(compare), side, names, replyNames, opening, family);
  };
}

// Descriptions for unnamed replies are literal, not invented variation names.
function describeReply(move: string) {
  const file = move[0];
  if (move[1] === "8") return (file === "g" ? "King’s" : "Queen’s") + " knight to " + move.slice(2);
  const pawn = file === "e" ? "King’s pawn" : file === "d" ? "Queen’s pawn" : file + "-pawn";
  return pawn + " to " + move.slice(2);
}

function reportFor(games: Entry[], side: string, names: Map<string, string>, replyNames: Map<string,string>, opening: string[], selectedFamily: string) {
  const start = opening.length;
  const limit = researchPlies;
  // Count one vote per game, including positions reached by transposition.
  // Keep one numeric reference until a second game reaches the same move.
  const byPosition = new Map<string, number | Candidate>();
  const visits = new Map<string, number>();
  const checks: Candidate[] = [];
  const prefixes: number[] = [];
  const groups = new Map<string, Route>();
  const samples = new Map<string, string[][]>();
  const charts = (["Overall", "Bullet", "Blitz", "Rapid"] as const).map(label => ({
    label, counts: new Map<string, number>(), total: 0,
  }));
  const byFirst = new Map<string, { moves: string[]; count: number; replies: Map<string, Route> }>();
  // Adjacent games share prefixes after sorting. Only retain repeated lines.
  // A family may include multiple move orders, or share its first moves
  // with another named opening. Match the same final name as the chart.
  function inFamily(game: Entry) {
    if (!selectedFamily) return true;
    let key = "", name = "Other openings";
    for (const move of game.moves.slice(0, limit)) {
      key += (key ? " " : "") + move;
      name = names.get(key) ?? name;
    }
    return name === selectedFamily;
  }
  let previous: string[] = [];
  const total = record([]);
  const win = side === "w" ? "1-0" : "0-1";
  function outcomeOf(game: Entry) {
    return game.result === win ? "wins" : game.result === "1/2-1/2" ? "draws" : "losses";
  }
  function addExample(route: Candidate, game: Entry, ply: number) {
    add(route, outcomeOf(game));
    const reply = game.moves[ply + 1];
    if (reply) route.replies[reply] = (route.replies[reply] ?? 0) + 1;
  }
  for (const [gameIndex, game] of games.entries()) {
    if (!opening.every((move, i) => game.moves[i] === move) || !inFamily(game)) continue;
    let shared = 0;
    while (
      shared < game.moves.length &&
      shared < limit &&
      previous[shared] === game.moves[shared]
    )
      shared++;
    prefixes.length = shared;
    previous = game.moves;
    const outcome = outcomeOf(game);
    add(total, outcome);
    if (!selectedFamily && start === (side === "w" ? 0 : 1) && game.moves[start]) {
      const move = game.moves[start];
      for (const chart of charts) {
        if (chart.label !== "Overall" && chart.label.toLowerCase() !== game.speed) continue;
        chart.counts.set(move, (chart.counts.get(move) ?? 0) + 1);
        chart.total++;
      }
    }
    const seen = new Set<string>();
    const visited = new Set<string>();
    const board = game.positions ? null : new Chess();
    let key = "",
      name = "Other openings";
    let openingMoves = game.moves.slice(0, 2);
    for (let i = 0; i < Math.min(game.moves.length, limit); i++) {
      key += (i ? " " : "") + game.moves[i];
      const family = names.get(key);
      if (family && family !== name) {
        name = family;
        openingMoves = game.moves.slice(0, i + 1);
      }
      const hash = game.positions?.[i] ?? board?.hash();
      if (board) {
        try {
          board.move(game.moves[i]);
        } catch {
          break;
        }
      }
      // If the opponent just made the repeated mistake, the best reply
      // belongs to the position on screen. Exclude only earlier turns.
      if (i + 1 < start || (game.transposed && i + 1 === start)) continue;
      if ((i % 2 === 0) === (side === "w")) {
        if (!hash || i === 0) continue;
        if (!visited.has(hash)) {
          visited.add(hash);
          visits.set(hash, (visits.get(hash) ?? 0) + 1);
        }
        const id = hash + ":" + game.moves[i];
        if (seen.has(id)) continue;
        seen.add(id);
        // Sorted games with an identical approach are adjacent. Show the
        // most common real path to a transposition, never a synthetic line.
        const frequency = prefixes[i] = (prefixes[i] ?? 0) + 1;
        const prior = byPosition.get(id);
        if (prior === undefined) {
          byPosition.set(id, gameIndex * limit + i);
          continue;
        }
        let route: Candidate;
        if (typeof prior === "number") {
          route = { ...record([]), name, opportunities: 0, approachCount: 0, replies: {} };
          addExample(route, games[Math.floor(prior / limit)], prior % limit);
          byPosition.set(id, route);
          checks.push(route);
        } else route = prior;
        addExample(route, game, i);
        if (frequency > route.approachCount) {
          route.moves = game.moves.slice(0, i + 1);
          route.name = name;
          route.approachCount = frequency;
        }
      }
    }
    if (!selectedFamily && start <= 1 && name !== "Other openings" && game.moves.length > (side === "w" ? 0 : 1)) {
      const lines = samples.get(name);
      if (lines) lines.push(game.moves);
      else samples.set(name, [game.moves]);
    }
    // Count the actual reply once, before later variations can split it
    // into different families. Games ending on move one have no Black vote.
    if (side === "b" && !selectedFamily && start <= 1 && game.moves[1]) {
      const [first, reply] = game.moves;
      const group = byFirst.get(first) ?? { moves: [first], count: 0, replies: new Map<string, Route>() };
      group.count++;
      byFirst.set(first, group);
      const route = group.replies.get(reply) ?? {
        ...record([first, reply]), name: replyNames.get(first + " " + reply) ?? describeReply(reply),
      };
      add(route, outcome);
      group.replies.set(reply, route);
    }
    // A named family is no longer useful once the opening is fixed.
    // Compare actual continuations, preserving the full path for replay.
    if (start || selectedFamily) {
      if (game.moves.length <= start) continue;
      openingMoves = game.moves.slice(0, start + 1);
      name = openingMoves.slice(start).join(" ");
    }
    const group = groups.get(name) ?? { ...record(openingMoves), name };
    // Only put moves shared by every game in the family on the board.
    if (!start && !selectedFamily && group.count) {
      let common = 0;
      while (common < group.moves.length && group.moves[common] === openingMoves[common]) common++;
      group.moves.length = common;
    }
    add(group, outcome);
    groups.set(name, group);
  }
  for (const [id, candidate] of byPosition) {
    if (typeof candidate !== "number")
      candidate.opportunities = visits.get(id.split(":")[0]) ?? candidate.count;
  }
  const families = [...groups.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
  const distributions = charts.map(({ label, counts, total }) => ({
    label, total, slices: firstMoveShares(counts, total, opening),
  }));
  // The archive is sorted by move order. Sample across it so one branch
  // cannot fill the entire budget just because it sorts first.
  const accuracy = [...samples].sort((a,b) => b[1].length - a[1].length).slice(0,5)
    .map(([name, lines]) => {
      const size = Math.min(lines.length, 16);
      return { name, count: lines.length, games: Array.from({length:size}, (_,i) =>
        lines[Math.floor((i + .5) * lines.length / size)].slice(0,20)) };
    });
  return {
    total,
    accuracy,
    plans: !start && !selectedFamily ? preparationLines(games, side, names, replyNames) : [],
    families,
    continuations: families.reduce((sum, line) => sum + line.count, 0),
    distributions,
    firstMoves: side === "w" ? distributions[0].slices : [],
    byFirst: [...byFirst.values()].map(group => ({
      ...group, replies: [...group.replies.values()].sort((a,b) => b.count - a.count).slice(0,3),
    })).sort((a,b) => b.count - a.count),
    checks: rankChecks(checks, start).sort((a,b) =>
      Number(b.moves.length === start) - Number(a.moves.length === start)),
  };
}

// A finished game can still lack a reply (resignation or the import limit).
// Never treat a missing reply as a missed opportunity.
export function replyHistory(line: Candidate, best: string) {
  const recorded = Object.values(line.replies).reduce((sum, count) => sum + count, 0);
  const faced = line.replies[best] ?? 0;
  const rare = recorded - faced >= 2 && faced * 4 <= recorded;
  return { recorded, faced, rare };
}

export const primaryFirstMoves = ["e2e4", "d2d4"];

function firstMoveShares(counts: Map<string, number>, total: number, opening: string[]) {
  if (!counts.size) return [];
  const common = opening.length ? [...counts.keys()] : [...primaryFirstMoves, "g1f3", "c2c4", "g2g3", "b2b3", "f2f4"];
  const slices = common.map(move => ({ moves: [...opening, move], count: counts.get(move) ?? 0 }))
    .filter(slice => slice.count * 20 >= total || (!opening.length && primaryFirstMoves.includes(slice.moves[0])))
    .sort((a,b) => b.count - a.count).slice(0,7);
  const other = total - slices.reduce((sum, slice) => sum + slice.count, 0);
  if (other) slices.push({ moves: [], count: other });
  return slices;
}
