import { useState, useEffect } from "react";
import { ChartColumn, ChevronRight, ChevronLeft } from "lucide-react";
import { Chess } from "chess.js";
import { Modal } from "./UI";
import { base, useData } from "../lib/store";
import { search } from "../lib/engine";
import type { Opening } from "../lib/types";
import type { ResearchGame } from "../lib/researchGames";
import type { Candidate, Route, ScoutReport } from "../lib/scouting";
import "./ScoutingReport.css";

import ExpectedOpening, { notation } from "./ExpectedOpening";

type Finding = {
  moves: string[];
  approach: string;
  played: string;
  reply: string;
  cost: string;
  continuation: string;
  line: Candidate;
  priority: number;
};

async function checkLine(line: Candidate, worker: Worker, signal: AbortSignal): Promise<Finding | undefined> {
  const board = new Chess();
  for (const move of line.moves.slice(0, -1)) board.move(move);
  const fen = board.fen();
  const sign = board.turn() === "w" ? 1 : -1;
  const move = line.moves.at(-1)!;
  const played = board.move(move).san;
  if (board.isGameOver()) return;
  const options = { worker, signal, time: 250, depth: 14 };
  let before = await search(fen, options);
  if (before.best === move || !before.lines[0]) return;
  let after = await search(board.fen(), options);
  if (!after.lines[0]) return;
  // Spend more time on potential findings than on routine moves.
  if (!after.lines[0].mate) {
    if (sign * (before.lines[0].score - after.lines[0].score) < 90) return;
    const deeper = { ...options, depth: 17, time: 700 };
    before = await search(fen, deeper);
    after = await search(board.fen(), deeper);
  }
  const a = before.lines[0], b = after.lines[0];
  if (!a || !b || before.best === move || !after.best) return;
  const loss = sign * (a.score - b.score);
  if (
    loss < 120 || b.score * sign > 0 || a.mate ||
    (!b.mate && Math.min(a.depth, b.depth) < 10)
  ) return;
  const reply = board.move(after.best).san;
  const moves = [...line.moves, after.best];
  if (b.moves[0] === after.best) {
    for (const step of b.moves.slice(1, 8)) {
      try {
        board.move(step);
      } catch {
        break;
      }
      moves.push(step);
    }
  }
  const ply = line.moves.length;
  const number = Math.ceil(ply / 2) + (sign === 1 ? "." : "…");
  return {
    moves, line, reply,
    played: number + played,
    cost: b.mate ? "allows mate" : "loses ≈" + (loss / 100).toFixed(1) + " pawns",
    approach: notation(line.moves.slice(0, -1)),
    continuation: notation(moves, ply),
    // A rare mate should not bury a mistake the opponent makes habitually.
    priority: Math.log2(line.count + 1) + 3 * line.count / (line.opportunities + 2)
      + Math.min(ply, 24) / 12 + Math.min(loss, 500) / 200,
  };
}

// Reopening a line resumes the scan without repeating completed searches.
const checked = new WeakMap<Candidate, Finding | undefined>();

function Mistakes({ checks, play }: {
  checks: Candidate[];
  play: (moves: string[]) => void;
}) {
  const [found, setFound] = useState<Finding[]>([]);
  const [done, setDone] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(4);
  useEffect(() => {
    if (paused || !checks.length) return;
    const ctrl = new AbortController();
    async function run() {
      let worker: Worker | undefined;
      const results: Finding[] = [];
      try {
        for (const [i, line] of checks.entries()) {
          if (!checked.has(line)) {
            worker ??= new Worker(
              new URL(base + "engine/stockfish-19-lite-single.js", document.baseURI),
            );
            const finding = await checkLine(line, worker, ctrl.signal);
            if (ctrl.signal.aborted) return;
            checked.set(line, finding);
          }
          const finding = checked.get(line);
          if (finding) {
            results.push(finding);
            setFound([...results].sort((a, b) => b.priority - a.priority));
          }
          setDone(i + 1);
        }
      } finally {
        worker?.terminate();
      }
    }
    run().catch(() => {
      if (!ctrl.signal.aborted) setFailed(true);
    });
    return () => ctrl.abort();
  }, [checks, paused]);
  const scanning = done < checks.length && !failed;
  return (
    <section className="scout-findings">
      <div className="scout-row">
        <h3>Repeated mistakes</h3>
        {scanning && <button onClick={() => setPaused(!paused)}>
          {paused ? "Resume" : "Pause"}
        </button>}
      </div>
      {scanning && <progress value={done} max={checks.length} />}
      <small>
        {failed ? "Engine check interrupted." : !checks.length
          ? "No move repeated in the same position across two games. Try a wider opening."
          : scanning ? (paused ? "Paused" : "Checking repeated moves") + " · " + done + " / " + checks.length
          : found.length ? found.length + " found in " + done + " repeated moves"
          : "No clear mistakes found in " + done + " repeated moves."}
      </small>
      {found.slice(0, limit).map(f => (
        <button className="scout-finding" key={f.moves.join()} onClick={() => play(f.moves)}>
          <span className="scout-row">
            <strong>{f.line.name === "Other openings" ? "Move " + Math.ceil(f.line.moves.length / 2) : f.line.name}</strong>
            <span className="scout-rate">{f.line.count} of {f.line.opportunities} games here</span>
          </span>
          <span className="scout-duel">
            <span><small>They played</small><strong>{f.played}</strong> {f.cost}</span>
            <span><small>Your reply</small><strong>Play {f.reply}</strong></span>
          </span>
          <small>How to get there{f.line.approachCount < f.line.count ? " · multiple move orders" : ""}</small>
          <span className="scout-path">{f.approach} <b>{f.played}</b></span>
          <small>Engine line</small>
          <span className="scout-path">{f.continuation}</span>
          <span className="scout-replay">Replay line <ChevronRight size={16}/></span>
        </button>
      ))}
      {found.length > limit && <button className="scout-more" onClick={() => setLimit(limit + 4)}>Show more lines</button>}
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
                    Opponent · {total.count} {total.count === 1 ? "game" : "games"} ·{" "}
                    {total.wins}W / {total.draws}D / {total.losses}L
                  </small>
                )}
              </div>
              <div className="scout-side">
                <strong>You play</strong>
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
                {!start && (plan.length > 0 || !!report?.choices.length) && (
                  <div className="scout-plan">
                    <strong>Your opening moves</strong>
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
                          {plan.length ? "Add next move" : "Any opening"}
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
                      color. Try a different opening.
                    </small>
                  ) : (
                    "No finished games for this color."
                  )
                ) : (
                  <>
                    <Mistakes checks={report.checks} play={play} />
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
                    <details className="scout-results">
                      <summary>Lines they lost repeatedly</summary>
                      <small>Game results alone don’t identify the mistake.</small>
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
                    </details>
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
