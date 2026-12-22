import { Chess } from "chess.js";
import type { ReviewRow, SavedGame } from "./types";
export function classifyMove(best: boolean, loss: number, book: boolean) {
  return book && loss < 30 ? "Book" : best ? "Best" : loss < 15 ? "Great" : loss < 40 ? "Good" : loss < 100 ? "Inaccuracy" : loss < 250 ? "Mistake" : "Blunder";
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
  const estimate = 2800 - 950 * Math.log1p(total / weight / 25);
  return Math.max(400, Math.round(estimate / 25) * 25);
}

export function restoreReviewHistory(game: SavedGame): SavedGame {
  if (!["chess", "blind", "blindtext"].includes(game.variant) ||
    game.positions.length === game.moves.length + 1) return game;
  try {
    const board = new Chess(game.initial);
    const positions = [board.fen()];
    const notation = game.moves.map(move => {
      const played = board.move(move);
      positions.push(board.fen());
      return played.san;
    });
    return { ...game, positions, notation, review: undefined };
  } catch {
    return game;
  }
}
