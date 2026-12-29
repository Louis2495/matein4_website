import { useState, useEffect, useMemo, useRef } from "react";
import { ChartColumn, ChevronRight, ChevronLeft } from "lucide-react";
import { Chess } from "chess.js";
import { Board } from "./Board";
import { Modal } from "./UI";
import { base, useData } from "../lib/store";
import { search } from "../lib/engine";
import type { Opening } from "../lib/types";
import type { ResearchGame } from "../lib/researchGames";
import { hasScoutingEdge, type Candidate, type Route, type ScoutReport } from "../lib/scouting";
import "./ScoutingReport.css";

import ExpectedOpening, { notation } from "./ExpectedOpening";

type Finding = {
  moves: string[];
  played: string;
  reply: string;
  cost: string;
  line: Candidate;
  priority: number;
  precise: boolean;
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
    if (sign * (before.lines[0].score - after.lines[0].score) < 65) return;
    const deeper = { ...options, depth: 17, time: 700 };
    before = await search(fen, deeper);
    after = await search(board.fen(), { ...deeper, multiPV: 2, time: 950 });
  }
  const a = before.lines[0], b = after.lines[0];
  if (!a || !b || before.best === move || !after.best) return;
  const preparing = board.turn();
  if (b.moves[0] !== after.best || !hasScoutingEdge(b.score, preparing)) return;
  const loss = sign * (a.score - b.score);
  // Scores are White-relative. Compare our best reply with our runner-up
  // at comparable depths, ignoring forced moves and alternate mates.
  const second = after.lines[1];
  const precise = !!second && !b.mate && !second.mate &&
    second.depth >= 10 && Math.abs(second.depth - b.depth) <= 1 &&
    b.moves[0] === after.best && second.moves[0] !== after.best &&
    sign * (second.score - b.score) >= 80;
  if (
    loss < (precise ? 80 : 120) || a.mate ||
    (!b.mate && Math.min(a.depth, b.depth) < 10)
  ) return;
  const reply = board.move(after.best).san;
  const moves = [...line.moves, after.best];
  // Confirm the advantage with the reply on the board and the opponent to move.
  if (!board.isCheckmate()) {
    if (board.isGameOver()) return;
    const verified = await search(board.fen(), { ...options, depth: 17, time: 800 });
    const answer = verified.lines[0];
    if (!answer || !hasScoutingEdge(answer.score, preparing) ||
        (!answer.mate && answer.depth < 10) || (b.mate && !answer.mate)) return;
    for (const step of answer.moves.slice(0, 7)) {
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
    moves, line, reply, precise,
    played: number + played,
    cost: b.mate ? "allows mate" : "loses ≈ " + (loss / 100).toFixed(1) + " pawns",
    // A rare mate should not bury a mistake the opponent makes habitually.
    priority: Math.log2(line.count + 1) + 3 * line.count / (line.opportunities + 2)
      + Math.min(ply, 24) / 12 + Math.min(loss, 500) / 200
      + (precise ? 2 : 0),
  };
}

// Reopening a line resumes the scan without repeating completed searches.
const checked = new WeakMap<Candidate, Finding | undefined>();

// Surface different branches first, then show other errors in those lines.
function variedLines(results: Finding[], start: number) {
  const seen = new Set<string>();
  const first: Finding[] = [], rest: Finding[] = [];
  for (const finding of [...results].sort((a,b) => b.priority - a.priority)) {
    const branch = finding.line.moves.slice(start, start + 6).join(" ");
    (seen.has(branch) ? rest : first).push(finding);
    seen.add(branch);
  }
  return [...first, ...rest];
}

function LineBoard({ moves, ply, select, flipped, expand }: {
  moves: string[];
  ply: number;
  select: (ply: number) => void;
  flipped: boolean;
  expand: () => void;
}) {
  const positions = useMemo(() => {
    const board = new Chess();
    return [{ fen: board.fen(), label: "Start", squares: [] as string[] },
      ...moves.map((move, i) => {
        const m = board.move(move);
        const number = Math.floor(i / 2) + 1;
        return { fen: board.fen(), label: number + (i % 2 ? "…" : ".") + m.san, squares: [m.from, m.to] };
      })];
  }, [moves]);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const move = el?.children[ply] as HTMLElement | undefined;
    if (!el || !move) return;
    const observer = new ResizeObserver(() => {
      el.scrollLeft = move.offsetLeft - (el.clientWidth - move.offsetWidth) / 2;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ply, positions]);
  const current = positions[ply];
  return (
    <aside className="scout-board" aria-label="Line preview">
      <div inert>
        <Board compact disabled flipped={flipped} fen={current.fen} highlights={current.squares} />
      </div>
      <div className="scout-controls">
        <div className="scout-steps">
          <button disabled={!ply} aria-label="Previous preview move" onClick={() => select(ply - 1)}><ChevronLeft size={18}/></button>
          <strong aria-live="polite">{current.label}</strong>
          <button disabled={ply === moves.length} aria-label="Next preview move" onClick={() => select(ply + 1)}><ChevronRight size={18}/></button>
        </div>
        {!!moves.length && <>
          <div className="scout-moves" ref={strip}>
            {positions.map((p, i) => <button key={i} aria-current={i === ply ? "step" : undefined} onClick={() => select(i)}>{p.label}</button>)}
          </div>
          <button className="scout-expand" disabled={!ply} onClick={expand}>Open in Research</button>
        </>}
      </div>
    </aside>
  );
}

function Mistakes({ checks, play, start, selected }: {
  selected: string[];
  start: number;
  checks: Candidate[];
  play: (moves: string[], ply?: number) => void;
}) {
  const [found, setFound] = useState<Finding[]>([]);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(6);
  useEffect(() => {
    if (!checks.length) return;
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
            setFound(variedLines(results, start));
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
  }, [checks, start]);
  const scanning = done < checks.length && !failed;
  return (
    <section className="scout-findings">
      <div className="scout-row">
        <h3>Repeated mistakes</h3>
      </div>
      {scanning && <progress value={done} max={checks.length} />}
      <small>
        {failed ? "Engine check interrupted." : !checks.length
          ? "No move repeated in the same position across two games. Try a wider opening."
          : scanning ? "Checking repeated moves" + " · " + done + " / " + checks.length
          : found.length ? found.length + " found · " + done + (done === 1 ? " move checked" : " moves checked")
          : "No clear mistakes found in " + done + " repeated moves."}
      </small>
      {found.slice(0, limit).map(f => (
        <button className="scout-finding" key={f.moves.join()} aria-pressed={selected === f.moves} onClick={() => play(f.moves, f.line.moves.length + 1)}>
          <span className="scout-row">
            <strong>{f.line.name === "Other openings" ? "Move " + Math.ceil(f.line.moves.length / 2) : f.line.name}</strong>
            <span className="scout-rate">{f.line.count} of {f.line.opportunities} games here</span>
          </span>
          <span className="scout-duel">
            <span><small>They played</small><strong>{f.played}</strong> {f.cost}</span>
            <span><small>Your reply</small><strong>Play {f.reply}</strong></span>
          </span>
          {f.precise && <small className="scout-precise">Prepare {f.reply} · at least 0.8 pawns better than the next reply</small>}
          {f.line.approachCount < f.line.count && <small>Seen via multiple move orders</small>}
        </button>
      ))}
      {found.length > limit && <button className="scout-more" onClick={() => setLimit(limit + 4)}>Show more lines</button>}
    </section>
  );
}

function Chart({
  families,
  startPly,
  selected,
  play,
}: {
  families: Route[];
  selected: string[];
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
              aria-pressed={selected === f.moves}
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
                <i style={{ width: pct + "%" }} />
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
  identity,
  side,
  setSide,
  open,
  setOpen,
  replay,
}: {
  games: ResearchGame[];
  identity: string;
  side: string;
  setSide: (side: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  replay: (moves: string[]) => void;
}) {
  const { data, error } = useData<Opening[]>("openings");
  const [opening, setOpening] = useState<string[]>([]);
  const [chosenSide, chooseSide] = useState("");
  useEffect(() => {
    if (side !== chosenSide) {
      chooseSide("");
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
  }, [games, side, data, error, opening, chosenSide]);
  const [preview, setPreview] = useState<{ moves: string[]; ply: number }>();
  function play(moves: string[], ply = moves.length) {
    setPreview({ moves, ply });
  }
  function chooseOpening(moves: string[]) {
    setOpening(moves);
    setPreview(undefined);
  }
  function expand(moves: string[]) {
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
  const start = opening.length;
  const line = preview?.moves ?? (start ? opening : common?.moves ?? opening);
  const ply = preview?.ply ?? line.length;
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
                        setPreview(undefined);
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
            <div className="scout-layout">
              <LineBoard moves={line} ply={ply} select={i => play(line, i)} flipped={chosenSide === "w"}
                expand={() => expand(line.slice(0, ply))} />
              <div className="scout-details">
                <ExpectedOpening
                  games={games}
                  side={chosenSide}
                  openings={data}
                  selected={opening}
                  choose={chooseOpening}
                  play={play}
                />
                {chosenSide && (
                  <>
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
                        {!!start && common && total && (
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
                            selected={line}
                            startPly={start}
                            families={report.families}
                            play={play}
                          />
                        ) : (
                          <small>
                            No further moves recorded from this position.
                          </small>
                        )}
                        <Mistakes start={start} checks={report.checks} play={play} selected={line} />
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
