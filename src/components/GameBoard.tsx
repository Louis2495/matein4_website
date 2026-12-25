import { useState, type ComponentProps } from "react";
import { Chess } from "chess.js";
import type { FairyStockfish } from "ffish-es6";
import { useControl } from "../lib/controls";
import { nativeVariant } from "../lib/onlineVariants";
import { fog } from "../lib/variants";
import { Board } from "./Board";

type History = { positions: string[]; moves: string[]; initial?: string };

// Online rooms can send only the first and last positions. Reconstruct the
// intermediate ones on the first backward step, never on clock updates.
function replay(history: History, variant: string, engine?: FairyStockfish | null) {
  const { moves, positions } = history;
  if (positions.length === moves.length + 1) return positions;
  const initial = history.initial || positions[0];
  if (!initial) return [];
  const frames = [initial];
  try {
    if (variant === "chess") {
      const board = new Chess(initial);
      for (const move of moves) {
        board.move(move);
        frames.push(board.fen());
      }
    } else {
      // Partner captures affect pockets and cannot be inferred from one board.
      if (!engine || variant === "bughouse") return [];
      const board = new engine.Board(nativeVariant(variant), initial, variant === "chess960");
      try {
        for (const move of moves) {
          if (!board.push(move)) return [];
          frames.push(board.fen());
        }
      } finally {
        board.delete();
      }
    }
    return frames;
  } catch {
    return [];
  }
}

export default function GameBoard({ history, variant, engine, fogSide, ...live }:
  ComponentProps<typeof Board> & {
    history?: History;
    variant: string;
    engine?: FairyStockfish | null;
    fogSide?: "w" | "b";
  }) {
  const [past, setPast] = useState<{ frames: string[]; index: number; id?: string } | null>(null);
  const end = history?.moves.length ?? 0;
  // Return to live play immediately on a new move, takeback or result.
  if (past && (past.frames.length !== end + 1 || past.id !== live.overlayId)) setPast(null);

  function seek(index: number) {
    if (!history || live.hidden || !end || index < 0) return;
    if (index >= end) return setPast(null);
    const frames = past?.frames ?? replay(history, variant, engine);
    if (frames[index]) setPast({ frames, index, id: live.overlayId });
  }
  useControl("previous", () => seek((past?.index ?? end) - 1));
  useControl("next", () => seek((past?.index ?? end) + 1));
  useControl("first", () => seek(0));
  useControl("last", () => seek(end));

  if (!past || !history) return <Board {...live} livePly={end} moveNavigation />;
  const { frames, index } = past;
  const fen = frames[index];
  const move = history.moves[index - 1];
  return <Board key="history" straightKnightArrows={live.straightKnightArrows} moveNavigation disabled fen={fen}
    flipped={live.flipped} onFlip={live.onFlip}
    visible={fogSide ? fog(fen, fogSide) : undefined}
    blocked={live.blocked?.slice(0, Math.floor(index / 10))}
    highlights={move && !fogSide ? [move.slice(0, 2), move.slice(2, 4)] : []}
    historyLabel={`${end - index} ${end - index === 1 ? "move" : "moves"} back`}
  />;
}
