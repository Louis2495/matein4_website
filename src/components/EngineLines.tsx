import { memo } from "react";
import { engineMoveRows } from "../lib/engineNotation";
import { scoreLabel, type EngineLine } from "../lib/engine";

type LinesProps = {
  fen: string; lines: EngineLine[]; lineCount: number;
};

export function EngineLines({fen, lines, lineCount}: LinesProps) {
  return (
    <div className="engine-lines">
      {Array.from({ length: lineCount }, (_, i) => (
        <Variation key={i} fen={fen} line={lines[i]} number={i + 1} />
      ))}
    </div>
  );
}

const Variation = memo(function Variation({fen, line, number}: {
  fen: string; line?: EngineLine; number: number;
}) {
  const rows = line ? engineMoveRows(fen, line.moves) : [];
  return (
    <div className="engine-line" tabIndex={0} role="region" aria-label={`Engine line ${number}`}>
      <div className="pv-heading">
        <span>{rows[0]?.white ?? rows[0]?.black ?? "…"}</span>
        <strong>{scoreLabel(line)}</strong>
      </div>
      <table className="variation-moves" aria-label={`Engine line ${number} moves`}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">White</th>
            <th scope="col">Black</th>
          </tr>
        </thead>
        <tbody>
          {rows.length ? rows.map(row => (
            <tr key={row.number}>
              <th scope="row">{row.number}</th>
              <td>{row.white || "—"}</td>
              <td>{row.black || "—"}</td>
            </tr>
          )) : <tr><td colSpan={3}>…</td></tr>}
        </tbody>
      </table>
    </div>
  );
});

export function ReviewLines({fen, lines, lineCount}: LinesProps) {
  return (
    <ol className="review-variations" aria-label="Top lines">
      {Array.from({length: lineCount}, (_, i) => (
        <ReviewVariation key={i} fen={fen} line={lines[i]} />
      ))}
    </ol>
  );
}

const ReviewVariation = memo(function ReviewVariation({fen, line}: {fen: string; line?: EngineLine}) {
  const rows = line ? engineMoveRows(fen, line.moves) : [];
  const first = rows[0];
  return (
    <li>
      <div className="review-candidate">
        {first && <small>{first.number}{first.white ? "." : "..."}</small>}
        <b>{first?.white ?? first?.black ?? "…"}</b>
        <strong>{scoreLabel(line)}</strong>
      </div>
      <div className="review-continuation">
        {rows.map(({number, white, black}, i) => {
          // The candidate is already in the heading. Resume at the opponent's reply.
          if (!i && !(white && black)) return null;
          return (
            <span key={number}>
              <small>{number}{i ? "." : "..."}</small>{" "}
              {i ? white : null}{i && black ? " " : null}{black}
            </span>
          );
        })}
      </div>
    </li>
  );
});
