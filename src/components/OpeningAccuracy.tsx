import { ScoutResults, recentResult } from "../lib/scoutResults";
import { writePart } from "../lib/importProgress";
import { useContext, useEffect, useState } from "react";
import { Chess } from "chess.js";
import { scoutSearch } from "../lib/scoutSearch";
import { classifyMove } from "../lib/gameReview";
import type { ScoutReport } from "../lib/scouting";

type Evaluation = { best: string; score: number };
const cache = new Map<string, Evaluation>();
type Totals = { good: number; moves: number; games: number };

export default function OpeningAccuracy({ groups, side, choose }: {
  groups: ScoutReport["accuracy"]; side: string; choose: (name: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const scope = useContext(ScoutResults);
  const [scores, setScores] = useState<Totals[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    setScores([]);
    if (!expanded || !groups.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    const engine = scoutSearch(signal);
    async function evaluate(board: Chess): Promise<Evaluation> {
      signal.throwIfAborted();
      const fen = board.fen();
      const cached = cache.get(fen);
      if (cached) return cached;
      if (board.isCheckmate()) return { best:"", score:board.turn() === "w" ? -10000 : 10000 };
      if (board.isDraw()) return { best:"", score:0 };
      const result = await engine.evaluate(fen, { depth:11, time:140 });
      const line = result.lines[0];
      if (!line) throw Error("Missing evaluation");
      const value = { best: result.best, score: line.score };
      if (cache.size >= 2048) cache.delete(cache.keys().next().value!);
      cache.set(fen, value);
      return value;
    }
    async function run() {
      const saved = scope && await recentResult<Totals[]>(scope, "accuracy");
      signal.throwIfAborted();
      if (saved) {
        setScores(saved);
        setStatus("");
        return;
      }
      setStatus("Searching...");
      const totals = groups.map(() => ({good:0, moves:0, games:0}));
      // Alternate between openings so each bar gets an estimate early.
      for (let i = 0; i < Math.max(...groups.map(g => g.games.length)); i++) {
        for (const [index, group] of groups.entries()) {
          const moves = group.games[i];
          if (!moves) continue;
          const board = new Chess();
          const row = {...totals[index]};
          for (const move of moves) {
            if (board.turn() !== side) {
              board.move(move);
              continue;
            }
            const before = await evaluate(board);
            board.move(move);
            const best = before.best === move;
            const loss = best ? 0 : (side === "w" ? 1 : -1) * (before.score - (await evaluate(board)).score);
            if (["Best","Great","Good"].includes(classifyMove(best,loss,false))) row.good++;
            row.moves++;
          }
          signal.throwIfAborted();
          row.games++;
          totals[index] = row;
          setScores([...totals]);
        }
      }
      if (scope) void writePart(scope, "accuracy", totals);
      setStatus("");
    }
    run().catch(() => {
      if (!signal.aborted) setStatus("Accuracy analysis interrupted.");
    }).finally(() => engine.close());
    return () => { controller.abort(); engine.close(); };
  }, [groups, side, scope, expanded]);

  return (
    <details className="scout-accuracy" onToggle={e => setExpanded(e.currentTarget.open)}>
      <summary>Opening accuracy</summary>
      {!groups.length ? <small>No named openings to analyze.</small> : <>
        <div className="accuracy-chart">
          <div className="accuracy-scale" aria-hidden="true">
            <span>100%</span><span>50%</span><span>0%</span>
          </div>
          <div className="accuracy-columns">
            {groups.map(({name,count},i) => {
              const row = scores[i];
              const percent = row?.moves ? Math.round(row.good * 100 / row.moves) : undefined;
              return (
                <button key={name} onClick={() => choose(name)}>
                  <span className="accuracy-track">
                    <strong>{percent == null ? "…" : percent + "%"}</strong>
                    <i style={{height:(percent ?? 0) + "%"}} />
                  </span>
                  <span>{name}</span>
                  <small>{row?.games || 0} of {count} {count === 1 ? "game" : "games"}</small>
                </button>
              );
            })}
          </div>
        </div>
        {status && <small role="status">{status}</small>}
      </>}
    </details>
  );
}
