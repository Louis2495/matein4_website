import type { PointerEvent } from "react";
import { ChevronsLeft } from "lucide-react";
import { Chess } from "chess.js";

export type Navigation = {
  select: (moves: string[], ply?: number) => void;
  hover: (moves?: string[], ply?: number) => void;
};

// The worker and board both supply immutable lines. Replay each only once
// while scrubbing, and let the positions go with the line.
const histories = new WeakMap<string[], { fen: string; hash: string; label: string; squares: string[] }[]>();
export function positionsFor(moves: string[]) {
  const cached = histories.get(moves);
  if (cached) return cached;
  const board = new Chess();
  const positions = [{ fen: board.fen(), hash: board.hash(), label: "", squares: [] as string[] },
    ...moves.map((move, i) => {
      const m = board.move(move);
      const number = Math.floor(i / 2) + 1;
      return { fen: board.fen(), hash: board.hash(), label: number + (i % 2 ? "…" : ".") + m.san, squares: [m.from, m.to] };
    })];
  histories.set(moves, positions);
  return positions;
}

export function moveEvents(nav: Navigation, moves: string[], ply = moves.length) {
  return {
    // Refiltering can move a new button under a stationary pointer.
    onPointerMove: (event: PointerEvent) => {
      if (event.pointerType === "mouse") nav.hover(moves, ply);
    },
    onPointerLeave: () => nav.hover(),
    onClick: () => nav.select(moves, ply),
  };
}

export function ScoutMoves({ moves, nav, mistake, current, start = 1, end = moves.length }: {
  moves: string[];
  nav: Navigation;
  mistake?: number;
  current?: number;
  start?: number;
  end?: number;
}) {
  const positions = positionsFor(moves);
  return positions.map((p, i) => i < start || i > end ? null : (
    <button key={i} type="button" aria-current={i === current ? "step" : undefined}
      className={mistake && i >= mistake ? i === mistake ? "scout-error" :
        (i - mistake) % 2 ? "scout-best" : "scout-defense" : undefined}
      aria-label={i === 0 ? "Initial position" : p.label}
      {...moveEvents(nav, moves, i)}>{i === 0 ? <ChevronsLeft size={16} /> : i === start || i % 2 ? p.label : p.label.replace(/^\d+…/, "")}</button>
  ));
}
