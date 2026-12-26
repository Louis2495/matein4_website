import { Chess } from "chess.js";
import { libraryKind } from "./library.ts";
import { restoreReviewHistory, reviewLabel } from "./gameReview.ts";
import type { Repertoire, SavedGame } from "./types";

// Ignore move counters, but preserve turn, castling and en passant rights.
export const positionKey = (fen: string) =>
  fen.split(" ").slice(0, 4).join(" ");

export function repertoireIndex(lines: Repertoire[]) {
  const index = new Map<string, { move: string; name: string }[]>();
  for (const line of lines) {
    for (const path of [line.moves, ...(line.branches || [])]) {
      try {
        const board = new Chess(line.initial);
        for (const move of path) {
          const key = positionKey(board.fen());
          const played = board.move(move);
          if (played.color !== line.side) continue;
          const choices = index.get(key) ?? [];
          if (!choices.some((choice) => choice.move === played.lan))
            choices.push({ move: played.lan, name: line.name });
          index.set(key, choices);
        }
      } catch {
        // Keep the valid prefix of an incomplete import.
      }
    }
  }
  return index;
}

export type Drill = {
  ply: number;
  key: string;
  fen: string;
  played: string;
  answers: string[];
  label: string;
  topic: string;
  game: Pick<SavedGame, "id" | "created" | "human" | "initial" | "moves"> & {
    source?: "Chess.com" | "Lichess";
  };
  count: number;
};

export function workshop(games: SavedGame[], repertoire: Repertoire[]) {
  const book = repertoireIndex(repertoire);
  const mistakes = new Map<string, Drill>();
  const deviations = new Map<string, Drill>();
  const records = standardGames(games);
  let pending: SavedGame | undefined;
  for (const record of records) {
    const game = restoreReviewHistory(record);
    if (game.positions.length !== game.moves.length + 1) continue;
    const reviews = new Map(game.review?.map((row) => [row.ply, row]));
    if (reviews.size < game.moves.length) pending ??= game;
    const seen = new Set<string>();
    let departed = false;
    for (let ply = 0; ply < game.moves.length; ply++) {
      const fen = game.positions[ply];
      if (fen?.split(" ")[1] !== game.human) continue;
      const position = positionKey(fen);
      const move = game.moves[ply];
      const key = position + " " + move;
      if (seen.has(key)) continue;
      seen.add(key);
      function add(
        group: Map<string, Drill>,
        label: string,
        topic: string,
        answers: string[],
      ) {
        const existing = group.get(key);
        if (existing) {
          existing.count++;
          return;
        }
        try {
          const played = new Chess(fen).move(move).san;
          const legal = answers.map((m) => new Chess(fen).move(m).lan);
          if (legal.length && !legal.includes(move))
            group.set(key, {
              ply,
              key,
              fen,
              played,
              answers: legal,
              label,
              topic,
              game,
              count: 1,
            });
        } catch {
          /* Ignore stale review moves. */
        }
      }
      const row = reviews.get(ply);
      if (row?.best) {
        const label = reviewLabel(fen, row.move, row.label);
        if (label === "Mistake" || label === "Blunder")
          add(mistakes, label, row.concept, [row.best]);
      }
      // Only flag our first departure from a position we actually prepared.
      const choices = !departed && book.get(position);
      if (choices && !choices.some((choice) => choice.move === move)) {
        add(
          deviations,
          "Deviation",
          choices[0].name,
          choices.map((c) => c.move),
        );
        departed = true;
      }
    }
  }
  const ranked = (group: Map<string, Drill>) =>
    [...group.values()].sort(
      (a, b) => b.count - a.count || b.game.created - a.game.created,
    );
  return {
    mistakes: ranked(mistakes),
    deviations: ranked(deviations),
    pending,
    total: records.length,
  };
}

export function standardGames(games: SavedGame[]) {
  const seen = new Set<string>();
  return games
    .filter(
      (g) =>
        libraryKind(g) === "Games" &&
        g.variant === "chess" &&
        !g.special &&
        ["1-0", "0-1", "1/2-1/2"].includes(g.result) &&
        g.moves.length,
    )
    .sort((a, b) => b.created - a.created)
    .filter((g) => {
      if (!g.id) return true;
      if (seen.has(g.id)) return false;
      seen.add(g.id);
      return true;
    });
}

// Combine sources before applying the minimum so one game on each site counts.
export function repeatedDrills(existing: Drill[], incoming: Drill[]) {
  const map = new Map(existing.map((d) => [d.key, d]));
  for (const drill of incoming) {
    const previous = map.get(drill.key);
    map.set(
      drill.key,
      previous ? { ...previous, count: previous.count + drill.count } : drill,
    );
  }
  return [...map.values()]
    .filter((d) => d.count >= 2)
    .sort((a, b) => b.count - a.count || b.game.created - a.game.created);
}
