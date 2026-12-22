import { Chess } from "chess.js";
import type { Opening } from "./types";

export type OpeningPositionMatch = { id: string; ply: number; next: string };

// Ignore move counters, but retain the legal differences between positions.
export const positionKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

export function findOpeningPositions(fen: string, openings: Opening[]): OpeningPositionMatch[] {
  const target = positionKey(new Chess(fen).fen());
  const matches: OpeningPositionMatch[] = [];
  const board = new Chess();

  for (const opening of openings) {
    board.reset();
    for (let ply = 0; ply <= opening.moves.length; ply++) {
      if (positionKey(board.fen()) === target) {
        const next = opening.moves[ply];
        matches.push({ id: opening.id, ply, next: next ? board.move(next).san : "" });
        break;
      }
      if (ply < opening.moves.length) board.move(opening.moves[ply]);
    }
  }
  return matches;
}
