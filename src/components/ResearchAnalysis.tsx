import { useLayoutEffect, useRef } from "react";
import { scoreLabel, type EngineLine } from "../lib/engine";
import { useControl } from "../lib/controls";
import { engineMoveRows } from "../lib/engineNotation";

export function ResearchAnalysis({ fen, lines, score, status, notation, cursor, seek, play }: {
  fen: string;
  lines: EngineLine[];
  score: string;
  status: string;
  notation: string[];
  cursor: number;
  seek: (ply: number) => void;
  play: (move: string) => void;
}) {
  useControl("previous", () => seek(Math.max(0, cursor-1)));
  useControl("next", () => seek(Math.min(notation.length, cursor+1)));
  useControl("first", () => seek(0));
  useControl("last", () => seek(notation.length));
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const follow = () => {
      const active = box.querySelector<HTMLElement>('[aria-current="step"]');
      if (!active) { box.scrollTop = 0; return; }
      const row = active.getBoundingClientRect(), area = box.getBoundingClientRect();
      if (row.bottom > area.bottom || row.top < area.top + 26)
        box.scrollTop += row.top - area.top - box.clientHeight / 2;
    };
    const observer = new ResizeObserver(follow);
    observer.observe(box);
    follow();
    return () => observer.disconnect();
  }, [cursor, notation]);

  return <section className="research-analysis" aria-label="Position analysis">
    <h3>Top lines <strong>{score}</strong></h3>
    {status ? <small>{status}</small> : [0, 1].map(i => {
      const line = lines[i];
      const moves = line && engineMoveRows(fen, line.moves, 6)
        .flatMap(row => [row.white, row.black]).filter(Boolean);
      return <button type="button" className="research-line" key={i}
        disabled={!moves?.length} title={moves?.join(" ")}
        onClick={() => play(line.moves[0])}>
        <strong>{moves?.[0] ?? "…"}</strong>
        <span>{moves?.slice(1).join(" ")}</span>
        <b>{scoreLabel(line)}</b>
      </button>;
    })}
    <h3>Notation</h3>
    <div className="research-history" ref={list}>
      <table aria-label="Research notation">
        <thead><tr><th>#</th><th>White</th><th>Black</th></tr></thead>
        <tbody>{Array.from({length:Math.ceil(notation.length/2)}, (_,i) =>
          <tr key={i}><th scope="row">{i+1}</th>
            {[2*i,2*i+1].map(ply => <td key={ply}>{notation[ply] &&
              <button type="button" aria-current={cursor===ply+1 ? "step" : undefined}
                onClick={()=>seek(ply+1)}>{notation[ply]}</button>}
            </td>)}
          </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
