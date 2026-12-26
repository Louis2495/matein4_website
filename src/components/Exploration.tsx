import { Chess } from "chess.js";
import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { variationMoves } from "../lib/library";
import {
  editVariation,
  followPath,
  forkStart,
  locate,
  sharedPlies,
  type VariationAction,
} from "../lib/variations";
import { useVariationMenu } from "./VariationMenu";

const empty = { paths: [[]] as string[][], index: 0, ply: 0 };

export function useExploration(initial: string, initialMoves: string[] = []) {
  const [root, setRoot] = useState(initial);
  const [state, set] = useState(() => ({
    paths: [initialMoves],
    index: 0,
    ply: initialMoves.length,
  }));
  if (root !== initial) {
    setRoot(initial);
    set(empty);
  }
  const { paths, index, ply: cursor } = root === initial ? state : empty;
  const line = paths[index];
  const path = useMemo(() => line.slice(0, cursor), [line, cursor]);
  function go(index: number, ply: number) {
    set((prev) => ({ ...prev, index, ply }));
  }
  function replay(moves: string[]) {
    set((prev) =>
      moves.length
        ? followPath(prev.paths, moves, prev.index)
        : { ...prev, index: 0, ply: 0 },
    );
  }
  function edit(target: string[], action: VariationAction, branch: string[]) {
    const promote = action === "main" || action === "promote";
    const updated = editVariation(paths, promote ? branch : target, action);
    set({ paths: updated, ...locate(updated, promote ? target : path) });
  }
  return {
    initial,
    paths,
    line,
    path,
    cursor,
    go,
    replay,
    edit,
    seek: (ply: number) => go(index, ply),
    loadGame: (moves: string[], ply: number) =>
      set({ paths: [moves], index: 0, ply }),
    newPosition: () => set(empty),
  };
}

export function ExplorationHistory({
  history,
  label,
}: {
  history: ReturnType<typeof useExploration>;
  label: string;
}) {
  const { initial, paths, path, go, cursor } = history;
  const menu = useVariationMenu(history.edit);
  const current = locate(paths, path).index;
  const offset = initial.split(" ")[1] === "b" ? 1 : 0;
  const first = Number(initial.split(" ")[5] || 1);
  const notation = useMemo(
    () =>
      paths.map((moves) => {
        const board = new Chess(initial);
        return moves.map((move) => board.move(move).san);
      }),
    [paths, initial],
  );
  const count = Math.ceil((notation[0].length + offset) / 2);
  const alternatives = new Map<number, React.ReactNode[]>();
  function button(index: number, ply: number, text: string) {
    return (
      <button
        key={ply}
        type="button"
        aria-current={
          current === index && cursor === ply + 1 ? "step" : undefined
        }
        onClick={() => go(index, ply + 1)}
        onContextMenu={(e) =>
          menu.open(e, paths[index].slice(0, ply + 1), paths[index])
        }
      >
        {text}
      </button>
    );
  }
  paths.forEach((moves, index) => {
    if (!index) return;
    const root = sharedPlies(paths[0], moves);
    const row = Math.floor((root + offset) / 2);
    const start = forkStart(paths, index);
    const entries = alternatives.get(row) ?? [];
    entries.push(
      <div
        className="exploration-branch"
        key={index}
        style={{ marginLeft: start > root ? 10 : 0 }}
      >
        {variationMoves(initial, notation[index], start).map((san, i) =>
          button(index, start + i, san),
        )}
      </div>,
    );
    alternatives.set(row, entries);
  });
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const follow = () => {
      const active = box.querySelector<HTMLElement>('[aria-current="step"]');
      if (!active) {
        box.scrollTop = 0;
        return;
      }
      const row = active.getBoundingClientRect(),
        area = box.getBoundingClientRect();
      if (row.bottom > area.bottom || row.top < area.top + 26)
        box.scrollTop += row.top - area.top - box.clientHeight / 2;
    };
    const observer = new ResizeObserver(follow);
    observer.observe(box);
    follow();
    return () => observer.disconnect();
  }, [cursor, current, paths]);

  return (
    <div className="research-history" ref={list}>
      <table aria-label={label}>
        <thead>
          <tr>
            <th>#</th>
            <th>White</th>
            <th>Black</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: count }, (_, i) => (
            <Fragment key={i}>
              <tr>
                <th scope="row">{first + i}</th>
                {[2 * i - offset, 2 * i + 1 - offset].map((ply) => (
                  <td key={ply}>
                    {notation[0][ply] && button(0, ply, notation[0][ply])}
                  </td>
                ))}
              </tr>
              {alternatives.has(i) && (
                <tr>
                  <th />
                  <td colSpan={2}>{alternatives.get(i)}</td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {menu.element}
    </div>
  );
}
