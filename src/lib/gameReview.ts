import { Chess } from "chess.js";
import type { ReviewRow, SavedGame } from "./types";
export type ReviewBook = Record<string, string[]>;

// A move order can transpose into theory. Match the actual position, including
// castling and en passant rights, independently of the path and move counters.
export function inReviewBook(book: ReviewBook | null, before: string, move: string) {
  return !!book?.[before.split(" ").slice(0, 4).join(" ")]?.includes(move);
}

// Keep mistakes and blunders visible even if the move occurs in a named line.
export const bookEligible = (loss: number) => loss < 100;

export function classifyMove(best: boolean, loss: number, book: boolean) {
  return book && bookEligible(loss) ? "Book" : best ? "Best" : loss < 15 ? "Great" : loss < 40 ? "Good" : loss < 100 ? "Inaccuracy" : loss < 250 ? "Mistake" : "Blunder";
}
// Use the position's fullmove number so games starting from a FEN work too.
export function reviewLabel(before: string | undefined, san: string, engineLabel: string) {
  if (/^Ke[27][+#]?$/.test(san) && before?.split(" ")[5] === "2") return "Brilliant";
  return engineLabel;
}
export function reviewQuality(label: string) {
  const key = label.toLowerCase();
  if (key === "brilliant") return "brilliant";
  return key === "book" ? "book" : key.includes("blunder") ? "blunder" : key.includes("mistake") ? "mistake" : key.includes("inaccuracy") ? "inaccuracy" : key.includes("best") || key.includes("top") ? "best" : (key === "excellent" || key === "great") ? "great" : "good";
}
export function performanceRating(rows: ReviewRow[]) {
  const moves = rows.filter(r => r.label !== "Book");
  // Short opening fragments cannot support a useful performance estimate.
  if (moves.length < 8) return null;
  // A pawn around equality matters much more than a pawn at +10. Bound
  // both evaluations before subtracting so mate scores aren't treated as
  // material, and keep the result symmetric for White and Black.
  const advantage = (cp: number) => Math.tanh(cp / 400);
  const maxLoss = 350;
  // Five average decisions temper the variance of short reviews. Their
  // influence fades as more competitive positions are evaluated.
  let weight = 5;
  let total = weight * 50;
  for (const row of moves) {
    const before = Number.isFinite(row.score) ? advantage(row.score) : 0;
    const raw = Math.max(0, row.loss);
    const swing = row.afterScore !== undefined && Number.isFinite(row.afterScore)
      ? 400 * Math.abs(before - advantage(row.afterScore))
      : raw;
    // Preserve zero loss for engine-best moves even if the next search
    // changed its evaluation. A real reversal still counts at full weight.
    const loss = Math.min(maxLoss, raw, swing);
    total += loss;
    weight += Math.max(0.15, 1 - before * before, loss / maxLoss);
  }
  // Single-game performance heuristic, independent of account and bot ratings.
  const estimate = 3000 - 950 * Math.log1p(total / weight / 25);
  return Math.max(400, Math.round(estimate / 50) * 50);
}

export function hasMoveHistory(game: SavedGame) {
  return Array.isArray(game.moves) && Array.isArray(game.positions) && Array.isArray(game.notation)
    && game.positions.length === game.moves.length + 1 && game.notation.length === game.moves.length;
}

export function restoreReviewHistory(game: SavedGame, previous?: SavedGame): SavedGame {
  if (!["chess", "blind", "blindtext"].includes(game.variant) ||
    hasMoveHistory(game)) return game;
  try {
    // Online updates often carry just the initial and latest positions.
    // Reuse the confirmed prefix, including after a takeback or reconnect.
    let shared = 0;
    if (previous?.id === game.id && previous.initial === game.initial) {
      while (shared < game.moves.length && previous.moves[shared] === game.moves[shared] &&
        previous.positions?.[shared + 1] && previous.notation?.[shared]) shared++;
    }
    const board = new Chess(shared ? previous!.positions[shared] : game.initial);
    const positions = shared ? previous!.positions.slice(0, shared + 1) : [board.fen()];
    const notation = shared ? previous!.notation.slice(0, shared) : [];
    for (let i = shared; i < game.moves.length; i++) {
      const move = board.move(game.moves[i]);
      if (move.from === move.to) return game;
      notation.push(move.san);
      positions.push(board.fen());
    }
    // A missing notation array alone should not discard a finished review.
    const review = game.review?.every((row, index) =>
      row.ply === index && row.move === notation[index]) ? game.review : undefined;
    return { ...game, positions, notation, review };
  } catch {
    return game;
  }
}
