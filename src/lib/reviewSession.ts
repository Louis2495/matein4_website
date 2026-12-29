import { Chess } from "chess.js";
import { base } from "./store";
import { search } from "./engine";
import { cachedReview, cacheReview } from "./reviewCache";
import { classifyMove, inReviewBook, reviewLabel, type ReviewBook } from "./gameReview";
import { positionKey, type repertoireIndex } from "./workshop";
import type { ReviewRow, SavedGame } from "./types";

// Background and foreground review use the same grading rules and full-strength
// engine. Each session serializes its searches on a dedicated worker.
export function createReviewSession(signal: AbortSignal, background = false) {
  let worker: Worker | undefined;
  const cache = new Map<string, Awaited<ReturnType<typeof search>>>();
  const evaluate = async (fen: string, deeper = false) => {
    if (!deeper && cache.has(fen)) return cache.get(fen)!;
    const c = new Chess(fen);
    if (c.isCheckmate())
      return {
        best: "",
        lines: [
          {
            score: c.turn() === "w" ? -100000 : 100000,
            depth: 0,
            mate: 0,
            moves: [],
            rank: 1,
          },
        ],
      };
    if (c.isDraw())
      return {
        best: "",
        lines: [{ score: 0, depth: 0, mate: null, moves: [], rank: 1 }],
      };
    const warmed = cachedReview(fen, deeper ? 22 : 17);
    if (warmed) {
      cache.set(fen, warmed);
      return warmed;
    }
    // Start the worker when the first search can listen for startup errors.
    worker ??= new Worker(new URL(`${base}engine/stockfish-19-lite-single.js`, document.baseURI));
    const result = await search(fen, {
      time: deeper ? (background ? 2000 : 1500) : background ? 850 : c.isCheck() ? 800 : 500,
      depth: deeper ? 24 : background ? 22 : 20, worker, signal,
    });
    const line = result.lines[0];
    if (!line) throw Error("Stockfish returned no reliable evaluation. Retry the review.");
    // Keep the recommended move paired with its score on a time cutoff.
    result.best = line.moves[0];
    const previous = cache.get(fen);
    if (previous && previous.lines[0].depth > line.depth && line.mate === null) return previous;
    cache.set(fen, result);
    cacheReview(fen,result);
    return result;
  };

  async function grade(game: SavedGame, i: number, openings: ReviewBook | null): Promise<ReviewRow> {
    const before = game.positions[i], after = game.positions[i + 1];
    let baseline = await evaluate(before), outcome = await evaluate(after);
    const sign = before.split(" ")[1] === "w" ? 1 : -1;
    // Recheck borderline inaccuracies and contradictory searches where
    // the played move appears substantially better than the top choice.
    const swing = (baseline.lines[0].score - outcome.lines[0].score) * sign;
    if (baseline.best !== game.moves[i] && (swing >= 80 || swing <= -60 ||
        (Math.abs(swing - 40) <= 8 && Math.min(baseline.lines[0].depth, outcome.lines[0].depth) < 17))) {
      baseline = await evaluate(before, true);
      outcome = await evaluate(after, true);
    }
    const score = baseline.lines[0]?.score || 0;
    const afterScore = outcome.lines[0]?.score || 0;
    const depth = Math.min(baseline.lines[0]?.depth || 0, outcome.lines[0]?.depth || 0);
    const best = baseline.best;
    const loss = best === game.moves[i] ? 0 : Math.max(0, Math.round((score-afterScore)*sign));
    const book = inReviewBook(openings, before, game.moves[i]);
    const label = classifyMove(best === game.moves[i], loss, book);
    const concept =
      loss >= 250
        ? "Tactics / material"
        : new Chess(after).isCheck()
          ? "King safety"
          : i < 20
            ? "Opening play"
            : new Chess(after).board().flat().filter(Boolean).length < 12
              ? "Endgame technique"
              : "Piece activity";
    return {
      ply: i, move: game.notation[i], best, score, afterScore, depth, loss, concept,
      label: reviewLabel(before, game.notation[i], label),
    };
  }
  return { evaluate, grade, close: () => worker?.terminate() };
}

// Repertoire lookup is deferred until the game is over.
export function withRepertoire(row: ReviewRow, game: SavedGame, index: ReturnType<typeof repertoireIndex>) {
  const before = game.positions[row.ply];
  if (before.split(" ")[1] !== game.human) return row;
  const choices = index.get(positionKey(before));
  if (!choices?.length || choices.some(x => x.move === game.moves[row.ply])) return row;
  const expected = choices.map(x => new Chess(before).move(x.move).san).join(" / ");
  return { ...row, expected, concept: "Repertoire recall" };
}
