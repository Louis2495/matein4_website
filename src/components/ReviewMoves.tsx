import { Chess } from "chess.js";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import type { ReviewRow, SavedGame } from "../lib/types";
import { useControl } from "../lib/controls";
import {
  editLines,
  forkStart,
  locate,
  sharedPlies,
  type MoveLine,
  type VariationAction,
} from "../lib/variations";
import { useVariationMenu } from "./VariationMenu";
import { MoveBadge } from "./ReviewSymbols";
import { Card } from "./UI";

function isRecorded(line: MoveLine, game: SavedGame) {
  return (
    line.moves.length === game.moves.length &&
    sharedPlies(line.moves, game.moves) === game.moves.length
  );
}

// Reordering affects the review session only. Scores and the evaluation graph
// always use the shared prefix with the recorded game.
export function useReviewMoves(game: SavedGame) {
  const [lines, setLines] = useState<MoveLine[]>([game]);
  const [index, setIndex] = useState(0);
  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);
  const touched = useRef(false);
  const line = lines[index];
  const cursor = Math.min(ply, sharedPlies(line.moves, game.moves));
  const fen = line.positions[ply] ?? game.initial;
  const active = useMemo(
    () =>
      ply > cursor
        ? {
            uci: line.moves[ply - 1],
            san: line.notation[ply - 1],
            parent:
              ply > cursor + 1 ? { fen: line.positions[ply - 1] } : undefined,
          }
        : undefined,
    [line, ply, cursor],
  );
  const atEnd = ply === line.moves.length;

  function go(index: number, ply: number) {
    touched.current = true;
    setPlaying(false);
    setIndex(index);
    setPly(ply);
  }
  function select(position: number) {
    // Graph clicks refer to the original game even after clearing its variation.
    const original = lines.findIndex((l) => isRecorded(l, game));
    if (original < 0) setLines([...lines, game]);
    go(original < 0 ? lines.length : original, position);
  }
  function previous() {
    go(index, Math.max(0, ply - 1));
  }
  function forward() {
    if (!atEnd) go(index, ply + 1);
  }
  function first() {
    go(0, 0);
  }
  function last() {
    go(0, lines[0].moves.length);
  }
  function replay() {
    touched.current = true;
    if (atEnd) first();
    setPlaying(!playing);
  }
  useEffect(() => {
    if (!playing) return;
    if (atEnd) return setPlaying(false);
    const timer = setTimeout(() => setPly((p) => p + 1), 650);
    return () => clearTimeout(timer);
  }, [playing, ply, atEnd]);
  useControl("previous", previous);
  useControl("next", forward);
  useControl("first", first);
  useControl("last", last);
  useControl("autoplay", replay);

  function play(from: string, to: string, promotion?: string) {
    const board = new Chess(fen);
    const move = board.move({ from, to, promotion: promotion || "q" });
    const uci = move.from + move.to + (move.promotion || "");
    const moves = [...line.moves.slice(0, ply), uci];
    if (line.moves[ply] === uci) return forward();
    const existing = lines.findIndex(
      (l) => sharedPlies(l.moves, moves) === moves.length,
    );
    if (existing >= 0) return go(existing, ply + 1);
    const next = {
      moves,
      positions: [...line.positions.slice(0, ply + 1), board.fen()],
      notation: [...line.notation.slice(0, ply), move.san],
    };
    if (atEnd && !isRecorded(line, game)) {
      setLines(lines.map((l, i) => (i === index ? next : l)));
      go(index, ply + 1);
    } else {
      setLines([...lines, next]);
      go(lines.length, ply + 1);
    }
  }
  function edit(target: string[], action: VariationAction) {
    const updated = editLines(lines, target, action);
    const position =
      action === "main" || action === "promote"
        ? target
        : line.moves.slice(0, ply);
    const next = locate(
      updated.map((l) => l.moves),
      position,
    );
    setLines(updated);
    go(next.index, next.ply);
  }
  function finishReview() {
    if (!touched.current && game.moves.length) setPly(1);
  }
  return {
    cursor,
    active,
    fen,
    lines,
    line,
    ply,
    playing,
    atEnd,
    previous,
    forward,
    first,
    last,
    replay,
    select,
    go,
    play,
    edit,
    finishReview,
  };
}

export function ReviewNotation({
  game,
  rows,
  moves,
  onPreview,
}: {
  onPreview?: (move: {after: string; lan: string} | null) => void;
  game: SavedGame;
  rows: ReviewRow[];
  moves: ReturnType<typeof useReviewMoves>;
}) {
  const { lines, line, ply, go } = moves;
  const main = lines[0];
  function preview(path: MoveLine, index: number) {
    return {
      onPointerMove: (event: React.PointerEvent) => {
        if (event.pointerType === "mouse" && !event.buttons && (path !== line || index + 1 !== ply) && path.positions[index + 1])
          onPreview?.({after: path.positions[index + 1], lan: path.moves[index]});
      },
      onPointerLeave: () => onPreview?.(null),
      onPointerDown: () => onPreview?.(null),
    };
  }
  const menu = useVariationMenu(moves.edit);
  const table = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const current = table.current?.querySelector(".current");
    const panel = table.current?.parentElement;
    if (!current || !panel) return;
    const box = current.getBoundingClientRect(),
      bounds = panel.getBoundingClientRect();
    if (box.bottom > bounds.bottom || box.top < bounds.top + 44)
      panel.scrollTop += box.top - bounds.top - panel.clientHeight / 2;
  }, [line, ply, lines]);
  const offset = game.initial.split(" ")[1] === "b" ? 1 : 0;
  const first = Number(game.initial.split(" ")[5] || 1);
  const count = Math.max(1, Math.ceil((main.moves.length + offset) / 2));
  const recorded = sharedPlies(game.moves, main.moves);
  const paths = lines.map(l => l.moves);
  const current = locate(
    paths,
    line.moves.slice(0, ply),
  ).index;
  const alternatives = new Map<number, React.ReactNode[]>();
  // Only render shared moves once, even when a sideline has branches of its own.
  lines.forEach((alt, index) => {
    if (!index) return;
    const root = sharedPlies(main.moves, alt.moves);
    const start = forkStart(paths, index);
    const row = Math.max(
      0,
      Math.min(count - 1, Math.floor((root + offset - 1) / 2)),
    );
    const entries = [];
    for (let i = start; i < alt.moves.length; i++) {
      const san = alt.notation[i];
      const black = (i + offset) % 2 === 1;
      const number = first + Math.floor((i + offset) / 2);
      const prefix = black ? (i === start ? number + "…" : "") : number + ".";
      const target = alt.moves.slice(0, i + 1);
      entries.push(
        <div
          className="review-alternate"
          key={target.join(" ")}
          onContextMenu={(e) => menu.open(e, target)}
        >
          <button
            className={current === index && ply === i + 1 ? "current" : ""}
            {...preview(alt, i)}
            onClick={() => go(index, i + 1)}
          >
            {prefix && <span>{prefix}</span>}
            <span>{san}</span>
          </button>
          <button
            aria-label={`Options for ${san}`}
            onClick={(e) => menu.open(e, target)}
          >
            <Ellipsis size={14} />
          </button>
        </div>,
      );
    }
    if (!entries.length) return;
    const branches = alternatives.get(row) ?? [];
    branches.push(
      <div className="review-branch" key={alt.moves.slice(0, start + 1).join(" ")}
        style={{ marginLeft: start > root ? 10 : 0 }}>
        {entries}
      </div>,
    );
    alternatives.set(row, branches);
  });
  return (
    <Card className="review-notation-card" aria-label="Moves">
      {!isRecorded(line, game) && (
        <button className="clear-review" onClick={() => moves.select(moves.cursor)}>
          Return to game
        </button>
      )}
      <table ref={table} className="review-notation">
        <thead>
          <tr>
            <th>#</th>
            <th>White</th>
            <th>Black</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: count }, (_, i) => {
            const start = i * 2 - offset;
            return (
              <Fragment key={i}>
                <tr>
                  <td>{first + i}</td>
                  {[start, start + 1].map((index) => {
                    const row =
                      index < recorded && rows.find((r) => r.ply === index);
                    return (
                      <td key={index}>
                        {index >= 0 && index < main.moves.length && (
                          <button
                            className={
                              current === 0 && ply === index + 1
                                ? "current"
                                : ""
                            }
                            {...preview(main, index)}
                            onClick={() => go(0, index + 1)}
                            onContextMenu={e => menu.open(e, main.moves.slice(0, index + 1))}
                          >
                            {row && <MoveBadge label={row.label} />}
                            <span>{main.notation[index]}</span>
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
                {alternatives.has(i) && (
                  <tr>
                    <td aria-hidden="true" />
                    <td colSpan={2}>{alternatives.get(i)}</td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {menu.element}
    </Card>
  );
}
