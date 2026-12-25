import type { ResearchGame } from "./researchGames";
import type { Opening } from "./types";

type RecordLine = {
  moves: string[];
  wins: number;
  draws: number;
  losses: number;
  count: number;
};
export type Route = RecordLine & { name: string };
export type ScoutReport = ReturnType<typeof scout>;
type Entry = Pick<ResearchGame, "moves" | "result" | "color">;

function record(moves: string[]): RecordLine {
  return { moves, wins: 0, draws: 0, losses: 0, count: 0 };
}

function add(line: RecordLine, outcome: "wins" | "draws" | "losses") {
  line.count++;
  line[outcome]++;
}

// Rank repeated losses above isolated results, with a small cushion for tiny samples.
function priority(line: RecordLine) {
  return (line.losses - line.wins) / Math.sqrt(line.count + 4);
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
  const limit = 40;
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
    previous = game.moves;
    const outcome =
      game.result === win
        ? "wins"
        : game.result === "1/2-1/2"
          ? "draws"
          : "losses";
    add(total, outcome);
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
      if (i <= last) continue;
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
  const families = [...groups.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
  const replies: Route[] = [],
    checks: Route[] = [];
  for (const line of repeated) {
    if (line.losses < 1) continue;
    const n = line.moves.length;
    if (n <= last + 1) continue;
    const playerMoved = (n % 2 === 1) === (side === "w");
    if (
      playerMoved
        ? n < 2
        : n < 2 ||
          n > Math.max(start + 16, last + 5) ||
          line.losses < 2 ||
          line.losses <= line.wins
    )
      continue;
    (playerMoved ? checks : replies).push(line);
  }
  replies.sort(
    (a, b) =>
      priority(b) - priority(a) ||
      Math.abs(a.moves.length - Math.max(start + 6, next + 1)) -
        Math.abs(b.moves.length - Math.max(start + 6, next + 1)),
  );
  const picks: Route[] = [];
  for (const line of replies) {
    if (
      picks.some(
        (p) =>
          (!start && !plan.length && p.name === line.name) ||
          p.moves
            .slice(
              0,
              Math.min(plan.length || start ? next + 1 : 4, line.moves.length),
            )
            .every((m, i) => line.moves[i] === m),
      )
    )
      continue;
    picks.push(line);
    if (picks.length === 3) break;
  }
  checks.sort(
    (a, b) => priority(b) - priority(a) || b.moves.length - a.moves.length,
  );
  return {
    total,
    offset,
    families,
    picks,
    choices: [...choices.values()].sort((a, b) => b.count - a.count),
    checks: checks.slice(0, 10),
  };
}
