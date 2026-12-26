import { useState, useEffect } from "react";
import { ChartColumn, ChevronRight, ChevronLeft } from "lucide-react";
import { Chess } from "chess.js";
import { Modal } from "./UI";
import { base, useData } from "../lib/store";
import { search } from "../lib/engine";
import type { Opening } from "../lib/types";
import type { ResearchGame } from "../lib/researchGames";
import type { Route, ScoutReport } from "../lib/scouting";
import "./ScoutingReport.css";

import ExpectedOpening, { notation } from "./ExpectedOpening";

type Finding = {
  moves: string[];
  title: string;
  detail: string;
  continuation: string;
  loss: number;
};
async function checkLine(line: Route, worker: Worker, signal: AbortSignal) {
  const board = new Chess();
  for (const move of line.moves.slice(0, -1)) board.move(move);
  const fen = board.fen(),
    sign = board.turn() === "w" ? 1 : -1;
  const move = line.moves.at(-1)!;
  const played = board.move(move).san;
  if (board.isGameOver()) return;
  const options = { worker, signal, time: 250, depth: 14 };
  const before = await search(fen, options);
  const a = before.lines[0];
  if (!a || before.best === move) return;
  const after = await search(board.fen(), options);
  const b = after.lines[0];
  if (!b || !after.best) return;
  const loss = sign * (a.score - b.score);
  if (
    loss < 120 ||
    b.score * sign > 0 ||
    a.mate ||
    (!b.mate && Math.min(a.depth, b.depth) < 9)
  )
    return;
  const reply = board.move(after.best).san;
  // Keep the recorded approach and the suggested reply distinct.
  const moves = [...line.moves, after.best];
  if (b.moves[0] === after.best) {
    for (const step of b.moves.slice(1, 6)) {
      try {
        board.move(step);
      } catch {
        break;
      }
      moves.push(step);
    }
  }
  const number = Math.ceil(line.moves.length / 2) + (sign === 1 ? "." : "…");
  const cost = b.mate
    ? "allows mate"
    : "drops ≈" + (loss / 100).toFixed(1) + " pawns";
  return {
    moves,
    continuation: notation(moves, line.moves.length),
    title: number + played + " " + cost + " · Play " + reply,
    detail:
      line.name + " · " + line.count + " games · " + line.losses + " lost",
    loss,
  };
}

// Returning from the board should resume the same report without repeating searches.
const checked = new WeakMap<Route, Finding | undefined>();

function Mistakes({
  checks,
  play,
}: {
  checks: Route[];
  play: (moves: string[]) => void;
}) {
  const [found, setFound] = useState<Finding[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    setFound([]);
    setStatus("");
    if (!checks.length) return;
    const ctrl = new AbortController();
    async function run() {
      let worker: Worker | undefined;
      const results: Finding[] = [];
      try {
        for (const [i, line] of checks.entries()) {
          setStatus(
            "Checking repeated moves · " + (i + 1) + " / " + checks.length,
          );
          if (!checked.has(line)) {
            worker ??= new Worker(
              new URL(
                base + "engine/stockfish-19-lite-single.js",
                document.baseURI,
              ),
            );
            checked.set(line, await checkLine(line, worker, ctrl.signal));
          }
          if (ctrl.signal.aborted) return;
          const finding = checked.get(line);
          if (finding) {
            results.push(finding);
            setFound([...results].sort((a, b) => b.loss - a.loss).slice(0, 3));
          }
        }
        setStatus(
          results.length
            ? ""
            : "No clear mistakes in the repeated moves checked.",
        );
      } finally {
        worker?.terminate();
      }
    }
    run().catch(() => {
      if (!ctrl.signal.aborted) setStatus("Engine check unavailable.");
    });
    return () => ctrl.abort();
  }, [checks]);
  if (!checks.length) return null;
  return (
    <section>
      <h3>Repeated mistakes</h3>
      {found.map((f) => (
        <button
          className="scout-line"
          key={f.moves.join()}
          onClick={() => play(f.moves)}
        >
          <span>
            <strong>{f.title}</strong>
            <small>{f.detail}</small>
            <span className="scout-reply">{f.continuation}</span>
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
      {status && <small>{status}</small>}
    </section>
  );
}

function Chart({
  families,
  startPly,
  play,
}: {
  families: Route[];
  startPly: number;
  play: (moves: string[]) => void;
}) {
  const [start, setStart] = useState(0);
  const [size, setSize] = useState(() => (window.innerWidth < 600 ? 3 : 5));
  useEffect(() => {
    function resize() {
      setSize(window.innerWidth < 600 ? 3 : 5);
      setStart(0);
    }
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return (
    <section>
      <div className="scout-row">
        <h3>
          {startPly
            ? "Opponent’s win rate by continuation"
            : "Opponent’s opening win rate"}
        </h3>
        {families.length > size && (
          <div>
            <button
              aria-label="Previous openings"
              disabled={!start}
              onClick={() => setStart(start - size)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              aria-label="More openings"
              disabled={start + size >= families.length}
              onClick={() => setStart(start + size)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
      <div className="scout-chart">
        {families.slice(start, start + size).map((f) => {
          const pct = Math.round((100 * f.wins) / f.count);
          return (
            <button
              key={f.name}
              title={
                f.wins +
                " wins · " +
                f.draws +
                " draws · " +
                f.losses +
                " losses"
              }
              onClick={() => play(f.moves)}
            >
              <span>
                <b>{pct}%</b>
                <i style={{ height: pct + "%" }} />
              </span>
              <strong>{startPly ? notation(f.moves, startPly) : f.name}</strong>
              <small>
                {f.count} {f.count === 1 ? "game" : "games"}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function ScoutingReport({
  games,
  boardMoves,
  identity,
  side,
  setSide,
  open,
  setOpen,
  replay,
}: {
  games: ResearchGame[];
  boardMoves: string[];
  identity: string;
  side: string;
  setSide: (side: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  replay: (moves: string[]) => void;
}) {
  const { data, error } = useData<Opening[]>("openings");
  const [opening, setOpening] = useState<string[]>([]);
  function chooseOpening(moves: string[]) {
    setOpening(moves);
    setPlan([]);
  }
  const [chosenSide, chooseSide] = useState("");
  const [plan, setPlan] = useState<{ move: string; label: string }[]>([]);
  useEffect(() => {
    if (side !== chosenSide) {
      chooseSide("");
      setPlan([]);
    }
  }, [side, chosenSide]);
  const [report, setReport] = useState<ScoutReport>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setReport(undefined);
    setFailed(false);
    if (!chosenSide || (!data && !error)) return;
    const worker = new Worker(
      new URL("../lib/scouting.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e) => {
      setReport(e.data);
      worker.terminate();
    };
    worker.onerror = () => {
      setFailed(true);
      worker.terminate();
    };
    worker.postMessage({
      side,
      opening,
      plan: plan.map((p) => p.move),
      games: games
        .filter((g) => g.color === side)
        .map(({ moves, positions, result, color }) => ({
          moves,
          positions,
          result,
          color,
        })),
      openings: (data || []).map(({ name, moves }) => ({ name, moves })),
    });
    return () => worker.terminate();
  }, [games, side, data, error, plan, opening, chosenSide]);
  function play(moves: string[]) {
    notation(moves);
    setOpen(false);
    replay(moves);
    requestAnimationFrame(() =>
      document
        .querySelector(".research-layout .board")
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  const total = report?.total;
  const common = report?.families[0];
  const nextPly = (report?.offset ?? 0) + plan.length * 2;
  const start = opening.length;
  return (
    <>
      <button className="card scout-launch" onClick={() => setOpen(true)}>
        <ChartColumn size={20} />
        <span>Scouting report</span>
        <ChevronRight size={17} />
      </button>
      {open && (
        <Modal wide title="Scouting report" onClose={() => setOpen(false)}>
          <div className="scout">
            <div className="scout-row">
              <div>
                <strong>{identity}</strong>
                {chosenSide && total && (
                  <small>
                    {total.count} {total.count === 1 ? "game" : "games"} ·{" "}
                    {total.wins}W / {total.draws}D / {total.losses}L
                  </small>
                )}
              </div>
              <div className="scout-side">
                <strong>Which color will you play?</strong>
                <div
                  className="segmented-control"
                  role="group"
                  aria-label="Your color"
                >
                  {["w", "b"].map((s) => (
                    <button
                      key={s}
                      aria-pressed={!!chosenSide && side !== s}
                      onClick={() => {
                        const opponent = s === "w" ? "b" : "w";
                        if (chosenSide !== opponent) setPlan([]);
                        chooseSide(opponent);
                        setSide(opponent);
                      }}
                    >
                      {s === "w" ? "White" : "Black"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <ExpectedOpening
              games={games}
              side={chosenSide}
              openings={data}
              selected={opening}
              boardMoves={boardMoves}
              choose={chooseOpening}
              play={play}
            />
            {chosenSide && (
              <>
                {(plan.length > 0 || !!report?.choices.length) && (
                  <div className="scout-plan">
                    <strong>
                      {start ? "Your next moves" : "Your opening moves"}
                    </strong>
                    {plan.map((step, i) => (
                      <button
                        key={i}
                        title="Remove this move and later moves"
                        onClick={() => setPlan(plan.slice(0, i))}
                      >
                        {Math.floor((report?.offset ?? 0) / 2) + i + 1}
                        {side === "w" ? "…" : ". "}
                        {step.label} ×
                      </button>
                    ))}
                    {!!report?.choices.length && (
                      <select
                        aria-label="Add your next opening move"
                        value=""
                        onChange={(e) => {
                          const option = report.choices.find(
                            (c) => c.move === e.target.value,
                          );
                          if (option)
                            setPlan([
                              ...plan,
                              {
                                move: option.move,
                                label: notation(option.moves)
                                  .split(" ")
                                  .at(-1)!,
                              },
                            ]);
                        }}
                      >
                        <option value="">
                          {plan.length
                            ? "Add next move"
                            : start
                              ? "Any move"
                              : "Any opening"}
                        </option>
                        {report.choices.map((c) => (
                          <option key={c.move} value={c.move}>
                            {notation(c.moves).split(" ").at(-1)} · {c.count}{" "}
                            {c.count === 1 ? "game" : "games"}
                          </option>
                        ))}
                      </select>
                    )}
                    {plan.length > 0 && (
                      <button
                        className="scout-clear"
                        onClick={() => setPlan([])}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
                {failed ? (
                  "Couldn’t prepare the report."
                ) : !report ? (
                  "Grouping games…"
                ) : !report.total.count ? (
                  start ? (
                    <small role="status">
                      No finished games match this exact move order for this
                      color. Go back one move or try a different opening.
                    </small>
                  ) : (
                    "No finished games for this color."
                  )
                ) : (
                  <>
                    {!!start && common && total && !plan.length && (
                      <section>
                        <h3>
                          {(start % 2 === 0) === (side === "w")
                            ? "Their most common reply"
                            : "Most played against them"}
                        </h3>
                        <div className="scout-row scout-common">
                          <strong>
                            {notation(common.moves, start)} · {common.count} of{" "}
                            {total.count} {total.count === 1 ? "game" : "games"}
                          </strong>
                          <button onClick={() => chooseOpening(common.moves)}>
                            Continue from here <ChevronRight size={15} />
                          </button>
                        </div>
                      </section>
                    )}
                    {error && !start ? (
                      <small>Opening names unavailable.</small>
                    ) : common ? (
                      <Chart
                        startPly={start}
                        families={report.families}
                        play={play}
                      />
                    ) : (
                      <small>
                        No further moves recorded from this position.
                      </small>
                    )}
                    <Mistakes checks={report.checks} play={play} />
                    <section>
                      <h3>
                        Repeated wins as {side === "w" ? "Black" : "White"}
                      </h3>
                      {report.picks.length ? (
                        report.picks.map((p) => (
                          <button
                            className="scout-line"
                            key={p.moves.join()}
                            onClick={() => play(p.moves)}
                          >
                            <span>
                              <strong>
                                {start
                                  ? "Try " +
                                    notation(
                                      p.moves.slice(0, nextPly + 1),
                                      nextPly,
                                    )
                                  : p.name}
                              </strong>
                              <small>
                                Opponent lost {p.losses} of {p.count}
                              </small>
                            </span>
                            <b>
                              {p.moves.length - start > 8 ? "… " : ""}
                              {notation(
                                p.moves,
                                Math.max(start, p.moves.length - 8),
                              )}
                            </b>
                            <ChevronRight size={18} />
                          </button>
                        ))
                      ) : (
                        <small>No clear pattern of repeated losses yet.</small>
                      )}
                    </section>
                    <small>
                      Tap a column or line to replay. Win rate includes draws in
                      the game count. Treat small samples cautiously.
                    </small>
                  </>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
