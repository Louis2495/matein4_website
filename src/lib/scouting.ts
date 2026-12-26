import { Chess } from "chess.js";
import { researchPlies, type ResearchGame } from "./researchGames.ts";
import type { Opening } from "./types";

type RecordLine = {
  moves: string[];
  wins: number;
  draws: number;
  losses: number;
  count: number;
};
export type Route = RecordLine & { name: string };
export type Candidate = Route & { opportunities: number; approachCount: number };
export type ScoutReport = ReturnType<typeof scout>;
type Entry = Pick<ResearchGame, "moves" | "result" | "color" | "positions">;

function record(moves: string[]): RecordLine {
  return { moves, wins: 0, draws: 0, losses: 0, count: 0 };
}

function add(line: RecordLine, outcome: "wins" | "draws" | "losses") {
  line.count++;
  line[outcome]++;
}

// Reward specificity without letting very long games or common first moves dominate.
function priority(line: RecordLine, start: number) {
  const depth = Math.min(24, line.moves.length - start);
  const evidence = Math.min(3, Math.log2(1 + line.count));
  return (
    depth / 6 + evidence + (2 * (line.losses - line.wins)) / (line.count + 2)
  );
}

// Prioritize recurring, reachable positions without using the eventual result
// as a proxy for move quality. Keep the whole queue for the engine.
function rankChecks(routes: Candidate[], start: number) {
  const priority = (r: Candidate) =>
    Math.min(24, r.moves.length - start) / 5 +
    Math.min(4, Math.log2(1 + r.count)) +
    (2 * r.count) / (r.opportunities + 2);
  return routes.sort((a, b) =>
    priority(b) - priority(a) || b.moves.length - a.moves.length,
  );
}

export function scout(
  games: Entry[],
  side: string,
  openings: Pick<Opening, "name" | "moves">[],
  plan: string[] = [],
  opening: string[] = [],
) {
  const names = new Map(
    openings.map((o) => [o.moves.join(" "), o.name.split(":")[0]]),
  );
  // The selected moves belong to the preparer. Leave every opponent reply open.
  const start = opening.length;
  const offset = start + Number((start % 2 === 0) === (side === "w"));
  const next = offset + plan.length * 2;
  const last = Math.max(start - 1, next - 2);
  const limit = researchPlies;
  // Count one vote per game, including positions reached by transposition.
  // Store only an outcome until a move has occurred in two different games.
  type Outcome = "wins" | "draws" | "losses";
  const byPosition = new Map<string, Outcome | Candidate>();
  const visits = new Map<string, number>();
  const checks: Candidate[] = [];
  const prefixes: number[] = [];
  const choices = new Map<
    string,
    { move: string; moves: string[]; count: number }
  >();
  const groups = new Map<string, Route>();
  // Adjacent games share prefixes after sorting. Only retain repeated lines.
  const sorted = games
    .filter(
      (g) =>
        g.color === side &&
        g.moves.length &&
        opening.every((move, i) => g.moves[i] === move) &&
        plan.every((move, i) => g.moves[offset + i * 2] === move) &&
        ["1-0", "0-1", "1/2-1/2"].includes(g.result),
    )
    .sort((a, b) => {
      for (
        let i = 0;
        i < Math.min(a.moves.length, b.moves.length, limit);
        i++
      ) {
        if (a.moves[i] !== b.moves[i]) return a.moves[i] < b.moves[i] ? -1 : 1;
      }
      return a.moves.length - b.moves.length;
    });
  const current: Route[] = [],
    repeated: Route[] = [];
  let previous: string[] = [];
  const total = record([]);
  const win = side === "w" ? "1-0" : "0-1";
  for (const game of sorted) {
    const move = game.moves[next];
    if (move && next < start + 16) {
      const option = choices.get(move) ?? {
        move,
        moves: game.moves.slice(0, next + 1),
        count: 0,
      };
      option.count++;
      choices.set(move, option);
    }
    let shared = 0;
    while (
      shared < game.moves.length &&
      shared < limit &&
      previous[shared] === game.moves[shared]
    )
      shared++;
    current.length = shared;
    prefixes.length = shared;
    previous = game.moves;
    const outcome =
      game.result === win
        ? "wins"
        : game.result === "1/2-1/2"
          ? "draws"
          : "losses";
    add(total, outcome);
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
      if (i <= last) continue;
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
        if (!prior) {
          byPosition.set(id, outcome);
          continue;
        }
        let route: Candidate;
        if (typeof prior === "string") {
          route = { ...record([]), name, opportunities: 0, approachCount: 0 };
          add(route, prior);
          byPosition.set(id, route);
          checks.push(route);
        } else route = prior;
        add(route, outcome);
        if (frequency > route.approachCount) {
          route.moves = game.moves.slice(0, i + 1);
          route.name = name;
          route.approachCount = frequency;
        }
        continue;
      }
      const line = (current[i] ??= { ...record([]), name });
      add(line, outcome);
      if (line.count === 2) {
        line.moves = game.moves.slice(0, i + 1);
        repeated.push(line);
      }
    }
    // A named family is no longer useful once the opening is fixed.
    // Compare actual continuations, preserving the full path for replay.
    if (start) {
      if (game.moves.length <= last + 1) continue;
      openingMoves = game.moves.slice(0, last + 2);
      name = openingMoves.slice(start).join(" ");
    }
    if (openingMoves.length <= last)
      openingMoves = game.moves.slice(0, last + 1);
    const group = groups.get(name) ?? { ...record(openingMoves), name };
    add(group, outcome);
    groups.set(name, group);
  }
  for (const [id, candidate] of byPosition) {
    if (typeof candidate !== "string")
      candidate.opportunities = visits.get(id.split(":")[0]) ?? candidate.count;
  }
  const families = [...groups.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
  const replies = repeated.filter(
    (line) =>
      line.moves.length >= 2 && line.losses >= 2 && line.losses > line.wins,
  );
  replies.sort(
    (a, b) =>
      priority(b, last + 1) - priority(a, last + 1) ||
      b.moves.length - a.moves.length,
  );
  const hasDeepReply = replies.some((r) => r.moves.length > 4);
  const picks: Route[] = [];
  for (const line of replies) {
    // Do not repeat a shorter version of a recommendation. Keep distinct forks
    // even when they belong to the same named opening.
    if (
      picks.some((p) =>
        p.moves
          .slice(0, Math.min(p.moves.length, line.moves.length))
          .every((m, i) => line.moves[i] === m),
      )
    )
      continue;
    if (line.moves.length <= 4 && hasDeepReply) continue;
    picks.push(line);
    if (picks.length === 3) break;
  }
  return {
    total,
    offset,
    families,
    picks,
    choices: [...choices.values()].sort((a, b) => b.count - a.count),
    checks: rankChecks(checks, last + 1),
  };
}
