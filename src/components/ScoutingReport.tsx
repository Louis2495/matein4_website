import { ScoutResults, recentResult } from "../lib/scoutResults";
import { writePart } from "../lib/importProgress";
import { useScoutEvaluation } from "./useScoutEvaluation";
import OpeningAccuracy from "./OpeningAccuracy";
import TimeCategoryIcon from "./TimeCategoryIcon";
import { Playback, PlaybackControls, PlayLine, useScoutPlayback } from "./ScoutPlayback";
import { type ComponentProps, useState, useContext, useEffect, useMemo, useRef } from "react";
import { ChartColumn, ChevronRight, ChevronLeft } from "lucide-react";
import { Chess } from "chess.js";
import { Board } from "./Board";
import { Modal } from "./UI";
import { useData } from "../lib/store";
import { scoutSearch } from "../lib/scoutSearch";
import type { Opening } from "../lib/types";
import type { ResearchGame } from "../lib/researchGames";
import { replyHistory, hasScoutingEdge, type Candidate, type Plan, type Route, type ScoutReport } from "../lib/scouting";
import "./ScoutingReport.css";

import { moveEvents, positionsFor, ScoutMoves, type Navigation } from "./ScoutMoves";
import ExpectedOpening, { notation } from "./ExpectedOpening";

type Finding = {
  moves: string[];
  fallback?: string[];
  played: string;
  opportunity: string;
  explanation: string;
  cost: string;
  line: Candidate;
  priority: number;
  setupScore: number;
  precise: boolean;
  history: ReturnType<typeof replyHistory>;
  commonReply?: string;
  missedEdge: boolean;
};

async function checkLine(line: Candidate, search: ReturnType<typeof scoutSearch>["evaluate"]): Promise<Finding | undefined> {
  const board = new Chess();
  for (const move of line.moves.slice(0, -1)) board.move(move);
  const fen = board.fen();
  const sign = board.turn() === "w" ? 1 : -1;
  const move = line.moves.at(-1)!;
  const played = board.move(move).san;
  if (board.isGameOver()) return;
  const options = { time: 250, depth: 14 };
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
  const history = replyHistory(line, after.best);
  let commonReply: string | undefined;
  let missedEdge = false;
  if (history.rare) {
    const usual = Object.entries(line.replies).find(([, count]) => count * 2 > history.recorded);
    if (usual) {
      // A different move could be just as good. Give extra weight only if
      // the usual response actually let the opponent escape the advantage.
      const alternative = new Chess(board.fen());
      commonReply = alternative.move(usual[0]).san;
      if (!alternative.isGameOver()) {
        const other = (await search(alternative.fen(), { ...options, depth: 16, time: 550 })).lines[0];
        missedEdge = !!other && (other.depth >= 10 || !!other.mate)
          && -sign * other.score <= 20 && sign * (other.score - b.score) >= 80;
      }
    }
  }
  const reply = board.move(after.best);
  const pieces = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const mate = board.isCheckmate();
  const capture = reply.captured && !reply.isEnPassant() ? pieces[reply.captured] : undefined;
  const opportunity = mate ? "allows mate in one" : b.mate ? "allows a forced mate"
    : capture ? "lets you capture the " + capture + " on " + reply.to
    : board.isCheck() ? "gives you a forcing check" : "improves your position";
  const action = mate ? "delivers checkmate" : capture
    ? "takes the " + capture + (board.isCheck() ? " with check" : "")
    : board.isCheck() ? "puts the king in check" : b.mate ? "starts a forced mate" : "keeps the advantage";
  const explanation = reply.san + " " + action + ". " +
    (b.mate ? "" : "Stockfish puts you ahead by about " + (Math.abs(b.score) / 100).toFixed(1) + " pawns.");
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
  // Keep the best defense from before the error separate from the
  // continuation after it. Only expose a legal line with our response.
  let fallback: string[] | undefined;
  if (a.moves[0] === before.best && a.moves.length >= 2) {
    const alternative = new Chess(fen);
    const moves = line.moves.slice(0, -1);
    for (const move of a.moves.slice(0, 4)) {
      try { alternative.move(move); } catch { break; }
      moves.push(move);
    }
    if (moves.length > line.moves.length) fallback = moves;
  }
  const ply = line.moves.length;
  const number = Math.ceil(ply / 2) + (sign === 1 ? "." : "…");
  return {
    setupScore: sign * a.score,
    moves, fallback, line, opportunity, explanation, precise, history, commonReply, missedEdge,
    played: number + played,
    cost: b.mate ? "" : "Evaluation swing ≈ " + (loss / 100).toFixed(1) + " pawns",
    // Prefer a narrow, quiet refutation over a spectacular but familiar loss.
    priority: Math.log2(line.count + 1) + 3 * line.count / (line.opportunities + 2)
      + (line.wins + line.draws) * 2 / line.count
      + (missedEdge ? 4 : 0) + (precise ? 3 : 0) + (!reply.captured && !/[+#]/.test(reply.san) ? 1.5 : 0)
      + (history.recorded ? 2 * (1 - history.faced / history.recorded) : 0)
      + Math.min(loss, 250) / 250,
  };
}

// Full report and Prepare share the tactical verdict. Only Prepare requires
// our entire approach to be safe, even when the final position is winning.
async function safeApproach(finding: Finding, search: ReturnType<typeof scoutSearch>["evaluate"]) {
  if (finding.setupScore > 75) return false;
  const {moves} = finding.line;
  const path = positionsFor(moves);
  const sign = moves.length % 2 ? 1 : -1;
  for (let i = moves.length - 3; i > 0; i -= 2) {
    const setup = (await search(path[i].fen, {time:250, depth:14})).lines[0];
    if (!setup || setup.depth < 9 || sign * setup.score > 75) return false;
  }
  return true;
}

const checked = new Map<string, {finding?: Finding; safe?: boolean}>();

// Surface different branches first, then show other errors in those lines.
function variedLines<T extends Finding>(results: T[], start: number) {
  const seen = new Set<string>();
  const first: T[] = [], rest: T[] = [];
  for (const finding of [...results].sort((a,b) =>
    Number(b.history.rare) - Number(a.history.rare) || b.priority - a.priority)) {
    const branch = finding.line.moves.slice(start, start + 6).join(" ");
    (seen.has(branch) ? rest : first).push(finding);
    seen.add(branch);
  }
  return [...first, ...rest].sort((a,b) => Number(b.history.rare) - Number(a.history.rare));
}

type Position = ReturnType<typeof positionsFor>[number];

type BoardPlayers = Pick<ComponentProps<typeof Board>, "playerNames" | "playerCountries">;

function LineBoard({ preparing, boardPlayers, moves, ply, nav, hovered, flipped, expand, play, step }: {
  preparing: boolean;
  play: Navigation["select"];
  step: Navigation["select"];
  moves: string[];
  ply: number;
  nav: Navigation;
  hovered?: Position;
  boardPlayers?: BoardPlayers;
  flipped: boolean;
  expand: () => void;
}) {
  const positions = positionsFor(moves);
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
  const current = hovered ?? positions[ply];
  const evaluation = useScoutEvaluation(current.fen);
  return (
    <aside className="scout-board" aria-label="Line preview">
      <Board compact evaluation={evaluation} {...boardPlayers} flipped={flipped} fen={positions[ply].fen} previewFen={hovered?.fen}
        highlights={current.squares}
        onMove={(from, to, promotion) => {
          const move = from + to + (promotion ?? "");
          if (moves[ply] === move) play(moves, ply + 1);
          else play([...moves.slice(0, ply), move]);
        }} />
      <div className="scout-controls">
        <div className="scout-steps">
          <button disabled={!ply} aria-label="Previous preview move" onClick={() => step(moves, ply - 1)}><ChevronLeft size={18}/></button>
          <strong aria-live="polite">{current.label}</strong>
          <button disabled={ply === moves.length} aria-label="Next preview move" onClick={() => step(moves, ply + 1)}><ChevronRight size={18}/></button>
        </div>
        <PlaybackControls />
        {!preparing && !!moves.length && <>
          <div className="scout-moves" ref={strip}>
            <ScoutMoves nav={nav} moves={moves} start={0} current={ply} />
          </div>
          <button className="scout-expand" disabled={!ply} onClick={expand}>Open in Research</button>
        </>}
      </div>
    </aside>
  );
}

function mistakeTitle(f: Finding) {
  const opponent = f.line.moves.length % 2 ? "White" : "Black";
  return opponent + "’s " + f.played + " " + f.opportunity;
}

function moveShare(count: number, total: number) {
  const share = count * 100 / total;
  return share < 1 ? "<1%" : Math.round(share * 10) / 10 + "%";
}

function FirstMoves({ report, nav, opening }: { report: ScoutReport; nav: Navigation; opening: string[] }) {
  const [speed, setSpeed] = useState("Overall");
  const palette = ["#00e6ac", "#ffce00", "#ff50ac", "#ff7614", "#8eff32", "#fff26a", "#ff9885"];
  const colors = new Map<string, string>();
  return (
    <section>
      <h3>{opening.length ? "Black’s replies to " + positionsFor(opening)[1].label : "First moves as White"}</h3>
      <div className="prep-charts">
        <div className="segmented-control" role="group" aria-label="Time control">
          {report.distributions.map(({label}) => (
            <button key={label} title={label} aria-label={label} aria-pressed={speed === label}
              onClick={() => setSpeed(label)}>
              {label === "Overall" ? label : <TimeCategoryIcon group={label} size={20} />}
            </button>
          ))}
        </div>
        {report.distributions.map(({ label, total, slices }) => {
          let cumulative = 0;
          const parts = slices.map(({ moves, count }) => {
            const move = moves.length ? positionsFor(moves)[moves.length].label.slice(2) : "Other";
            if (moves.length && !colors.has(move)) colors.set(move, palette[colors.size] ?? "hsl(" + (colors.size * 97 % 160) + " 100% 58%)");
            const color = colors.get(move) ?? "#ff3347";
            const start = cumulative;
            cumulative += count;
            const percent = moveShare(count, total);
            const stop = color + " " + start / total + "turn " + cumulative / total + "turn";
            return { moves, move, color, percent, stop };
          });
          if (speed !== label) return null;
          return (
            <div className="prep-first" key={label} role="group" aria-label={label}>
              {!total ? <small>No games</small> : <>
                <div className="prep-pie" role="img" aria-label={parts.map(s => s.move + " " + s.percent).join(", ")}
                  style={{ background: "conic-gradient(" + parts.map(s => s.stop).join(", ") + ")" }} />
                <div>
                  {parts.map(({ moves, move, color, percent }) => {
                    const content = <><i style={{ background: color }} />{move}<strong>{percent}</strong></>;
                    return moves.length
                      ? <button key={move} {...moveEvents(nav, moves)}>{content}</button>
                      : <div key={move}>{content}</div>;
                  })}
                </div>
              </>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CommonReplies({ report, nav, choose }: {
  report: ScoutReport; nav: Navigation; choose: (moves: string[]) => void;
}) {
  const [all, setAll] = useState(false);
  return (
    <section className="prep-openings">
      <h3>Most common replies</h3>
      {report.byFirst.slice(0, all ? undefined : 2).map(group => (
        <div key={group.moves[0]}>
          <button className="prep-after" {...moveEvents({ ...nav, select: choose }, group.moves)}>
            After {positionsFor(group.moves)[1].label}
          </button>
          {group.replies.map(f => {
            return (
              <div key={f.moves[1]} className="scout-opening-line">
                <PlayLine moves={f.moves} />
                <button {...moveEvents(nav, f.moves)}>
                  <strong>{positionsFor(f.moves)[2].label}{f.name && " · " + f.name}</strong>
                  <span>{f.count} of {group.count}</span>
                  <b>{moveShare(f.count, group.count)}</b>
                </button>
              </div>
            );
          })}
        </div>
      ))}
      {!all && report.byFirst.length > 2 && <button onClick={() => setAll(true)}>More first moves</button>}
    </section>
  );
}

function ReplyEvidence({ finding }: { finding: Finding }) {
  const { recorded, faced, rare } = finding.history;
  if (!recorded) return <small>No replies recorded.</small>;
  return (
    <small className="reply-evidence">
      {rare && <strong>Rarely faced · </strong>}
      {faced} of {recorded} replies matched Stockfish’s choice
      {finding.commonReply && " · Usually faced " + finding.commonReply}
      {finding.missedEdge && ", which gave up the advantage"}
    </small>
  );
}

function Preparation({ report, nav, current, shown, reset }: {
  report: ScoutReport; nav: Navigation; current: number; shown: string[]; reset: () => void;
}) {
  const [first, setFirst] = useState("");
  const lines = useMemo(() => first ? report.plans.filter(p => p.moves[0] === first) : report.plans, [first, report]);
  const choices = useMemo(() => [...new Set(report.plans.map(p => p.moves[0]))], [report]);
  return <section className="prep-plan">
    {choices.length > 1 && <select aria-label="First move" value={first} onChange={e => {
      reset();
      setFirst(e.target.value);
    }}>
      <option value="">Any first move</option>
      {choices.map(m => <option key={m} value={m}>{positionsFor([m])[1].label}</option>)}
    </select>}
    <PlanResults key={first} first={first} lines={lines} nav={nav} current={current} shown={shown} />
  </section>;
}

function PlanResults({ first, lines, nav, current: cursor, shown }: {
  first: string; lines: Plan[]; nav: Navigation; current: number; shown: string[];
}) {
  const { found, scanning, failed, done } = useFindings(lines, 0, true, first);
  const [index, setIndex] = useState(0);
  const result = found[index];
  // The scan appends alternatives. Never replace a line during rehearsal.
  useEffect(() => {
    if (result) nav.select(result.moves, result.line.moves.length);
  }, [result]);
  if (scanning && !result) return <div className="plan-empty" role="status">
    Checking for mistakes you can punish
    <progress aria-label="Checking openings" value={done} max={lines.length}/>
  </div>;
  if (!result) return <div className="plan-empty" role="status">
    <h3>{failed ? "Analysis interrupted" : "No reliable trap found"}</h3>
    {failed ? "Reopen the report to retry." : "Try more games or use Summary to see their usual moves."}
  </div>;
  const { moves, fallback, line, explanation, history } = result;
  const ply = line.moves.length;
  const current = cursor <= moves.length && moves.slice(0, cursor).every((move,i) => shown[i] === move) ? cursor : undefined;
  const entry = line.decisions[0];
  const labels = positionsFor(moves);
  return <article key={moves.join()}>
    <div className="plan-heading">
      <h3>{line.name}</h3>
      {found.length > 1 && <div>
        <button aria-label="Previous plan" disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft size={18}/></button>
        {index + 1} / {found.length}
        <button aria-label="Next plan" disabled={index + 1 === found.length} onClick={() => setIndex(index + 1)}><ChevronRight size={18}/></button>
      </div>}
    </div>
    <div className="plan-route">
      <div className="plan-caption scout-key"><PlayLine moves={moves}/>
        <span className="scout-best">You</span><span className="scout-defense">Opponent</span>
      </div>
      <div className="scout-sequence">
        {moves.slice(0, ply - 1).map((_, i) => <button key={i}
          className={(ply - i) % 2 === 0 ? "scout-best" : "scout-defense"}
          aria-current={current === i + 1 || undefined} {...moveEvents(nav, moves, i + 1)}>
          {labels[i + 1].label}
        </button>)}
      </div>
      {entry.ply < ply && entry.count < entry.total && <small>
        {labels[entry.ply].label} in {entry.count} of {entry.total} games{entry.ply === 2 && " after " + labels[1].label}
      </small>}
    </div>
    <div className="plan-turn">
      <button {...moveEvents(nav, moves, ply)} aria-current={current === ply || undefined}>
        Their mistake<strong>{labels[ply].label}</strong>
      </button>
      <ChevronRight size={22} aria-hidden="true"/>
      <button {...moveEvents(nav, moves, ply + 1)} aria-current={current === ply + 1 || undefined}>
        Your reply<strong>{labels[ply + 1].label}</strong>
      </button>
    </div>
    <p>{explanation}</p>
    {moves.length > ply + 1 && <div>
      <div className="plan-caption">Against best defense</div>
      <div className="scout-sequence">
        <ScoutMoves moves={moves} nav={nav} current={current} start={ply + 2} mistake={ply}/>
      </div>
    </div>}
    <details>
      <summary>They played {result.played} in <b>{line.count} of {line.opportunities}</b> games here{line.opportunities < 5 && " · Small sample"}</summary>
      <div className="plan-history">
        {line.decisions.map(d => <button key={d.ply} {...moveEvents(nav, moves, d.ply)}>
          <strong>{labels[d.ply].label}</strong>
          <span>{d.count} of {d.total}</span>
          <b>{moveShare(d.count,d.total)}</b>
        </button>)}
      </div>
      <small>Each row counts their choices after the exact preceding moves.</small>
      {history.recorded > 0 && <ReplyEvidence finding={result}/>}
    </details>
    {fallback && <details>
      <summary>If they avoid the trap</summary>
      <small>Stockfish’s best alternative to {result.played} and how to respond</small>
      <div className="scout-play-row">
        <PlayLine moves={fallback}/>
        <div className="scout-sequence">
          {positionsFor(fallback).slice(ply).map((position,i) => <button key={i}
            className={i % 2 ? "scout-best" : "scout-defense"}
            aria-current={current === undefined && cursor === ply + i || undefined}
            {...moveEvents(nav, fallback, ply + i)}>{position.label}</button>)}
        </div>
      </div>
    </details>}
  </article>;
}

function useFindings<T extends Candidate>(checks: T[], start: number, prepare = false, first = "") {
  const scope = useContext(ScoutResults);
  const part = prepare ? "prepare:" + first : "full";
  type Result = Finding & {line: T};
  const [found, setFound] = useState<Result[]>([]);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!checks.length) return;
    const ctrl = new AbortController();
    async function run() {
      const saved = scope && await recentResult<Result[]>(scope, part);
      if (ctrl.signal.aborted) return;
      if (saved) {
        setFound(saved);
        setDone(checks.length);
        return;
      }
      const engine = scoutSearch(ctrl.signal);
      const results: Result[] = [];
      try {
        for (const [i, line] of checks.entries()) {
          // Do not spend another slot on the same trap a few moves later.
          if (prepare && results.some(r => r.line.moves.every((m,j) => line.moves[j] === m))) {
            setDone(i + 1);
            continue;
          }
          // Workers return fresh objects after each filter change. Reuse a
          // result only when both the line and its report statistics agree.
          const key = JSON.stringify([line.moves, line.count, line.opportunities, line.replies, line.wins, line.draws]);
          let verdict = checked.get(key);
          if (!verdict) {
            verdict = {finding: await checkLine(line, engine.evaluate)};
            if (ctrl.signal.aborted) return;
            checked.set(key, verdict);
            if (checked.size > 512) checked.delete(checked.keys().next().value!);
          }
          const {finding} = verdict;
          if (finding && prepare && verdict.safe === undefined) {
            verdict.safe = await safeApproach(finding, engine.evaluate);
            if (ctrl.signal.aborted) return;
          }
          if (finding && (!prepare || verdict.safe)) {
            // Use this archive's decision counts even when the engine result is cached.
            results.push({ ...finding, line });
            setFound(prepare ? [...results] : variedLines(results, start));
            if (prepare && results.length === 3) break;
          }
          setDone(i + 1);
        }
        if (scope) void writePart(scope, part, prepare ? results : variedLines(results, start));
      } finally {
        engine.close();
      }
    }
    run().catch(() => {
      if (!ctrl.signal.aborted) setFailed(true);
    });
    return () => ctrl.abort();
  }, [checks, start, prepare, scope, part]);
  return { found, failed, done, scanning: done < checks.length && !failed && (!prepare || found.length < 3) };
}

function Mistakes({ checks, nav, start }: {
  start: number;
  checks: Candidate[];
  nav: Navigation;
}) {
  const [limit, setLimit] = useState(3);
  const {found, failed, done, scanning} = useFindings(checks, start);
  return (
    <section className="scout-findings">
      <h3>Repeated Mistakes ({found.length})</h3>
      {found.length > 0 && <div className="scout-key">
        <span className="scout-error">Mistake</span>
        <span className="scout-best">Your moves</span>
        <span className="scout-defense">Their replies</span>
      </div>}
      {scanning && <progress value={done} max={checks.length} />}
      {failed ? <small>Engine check interrupted.</small>
        : scanning ? <small>Searching...</small>
        : !found.length && <small>{checks.length ? "No clear mistakes found."
          : "No move repeated in the same position across two games. Try a wider opening."}</small>}
      {found.slice(0, limit).map(f => {
        return (
          <article className="scout-finding" key={f.moves.join()}>
            <div className="scout-row">
              <small>{f.line.name}</small>
              <span className="scout-rate">{f.line.count} of {f.line.opportunities} games here{f.line.opportunities < 4 && " · Small sample"}</span>
            </div>
            <button className="scout-title" {...moveEvents(nav, f.moves, f.line.moves.length)}>
              {mistakeTitle(f)}
            </button>
            <button className="scout-answer" {...moveEvents(nav, f.moves, f.line.moves.length + 1)}>
              {f.explanation}
            </button>
            <div className="scout-play-row">
              <PlayLine moves={f.moves} />
              <div className="scout-sequence">
                <ScoutMoves moves={f.moves} mistake={f.line.moves.length} nav={nav} />
              </div>
            </div>
            <details className="scout-evidence">
              <summary>Game history &amp; evaluation</summary>
              <ReplyEvidence finding={f} />
              {f.cost && <small>{f.cost}</small>}
              {f.precise && <small>At least 0.8 pawns better than the next choice.</small>}
              {f.line.approachCount < f.line.count && <small>Seen via multiple move orders</small>}
            </details>
          </article>
        );
      })}
      {found.length > limit && <button className="scout-more" onClick={() => setLimit(limit + 4)}>Show more lines</button>}
    </section>
  );
}

function Chart({
  families,
  startPly,
  nav,
  grouped,
}: {
  families: Route[];
  grouped: boolean;
  startPly: number;
  nav: Navigation;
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
          {!grouped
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
          const results = `${f.wins} wins · ${f.losses} losses · ${f.draws} draws`;
          return (
            <button
              key={f.name}
              {...moveEvents(nav, f.moves)}
              title={results}
            >
              <strong>{grouped ? f.name : notation(f.moves, startPly)}</strong>
              <small>{f.count} {f.count === 1 ? "game" : "games"}</small>
              <span className="scout-outcomes" role="img" aria-label={results}>
                <i className="scout-wins" style={{ flex: f.wins }} />
                <i className="scout-losses" style={{ flex: f.losses }} />
                <i className="scout-draws" style={{ flex: f.draws }} />
              </span>
              <b>{pct}%</b>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function ScoutingReport({
  searchId,
  boardPlayers,
  games,
  identity,
  side,
  setSide,
  open,
  setOpen,
  replay,
}: {
  games: ResearchGame[];
  searchId?: string;
  boardPlayers?: BoardPlayers;
  identity: string;
  side: string;
  setSide: (side: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  replay: (moves: string[]) => void;
}) {
  const { data, error } = useData<Opening[]>("openings");
  const [line, setLine] = useState<string[]>([]);
  const [ply, setPly] = useState(0);
  const [pinned, setPinned] = useState<{moves: string[]; ply: number}>();
  const [family, setFamily] = useState("");
  const opening = useMemo(() => line.slice(0, ply), [line, ply]);
  const [hovered, setHovered] = useState<Position>();
  const [view, setView] = useState<"prepare" | "summary" | "full">("summary");
  const preparing = view === "prepare", quick = view === "summary";
  const playback = useScoutPlayback();
  const { run, stop } = playback;
  useEffect(() => {
    stop();
    setHovered(undefined);
  }, [open, side, view, games]);
  const scope = searchId && data ? JSON.stringify(["scout-v2", searchId, side, opening, family]) : undefined;
  const [loaded, setLoaded] = useState<{scope?: string; report: ScoutReport}>();
  const report = loaded?.scope === scope ? loaded?.report : undefined;
  const [failed, setFailed] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const request = useRef(0);
  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, [open, games, side, data, error]);

  useEffect(() => {
    setLoaded(undefined);
    setFailed(false);
    if (!open || (!data && !error)) return;
    const id = ++request.current;
    let cancelled = false;
    async function loadReport() {
      const saved = scope && await recentResult<ScoutReport>(scope, "report");
      if (cancelled) return;
      if (saved) {
        setLoaded({scope, report:saved});
        return;
      }
      if (!workerRef.current) {
        workerRef.current = new Worker(new URL("../lib/scouting.worker.ts", import.meta.url), {type:"module"});
        workerRef.current.postMessage({
          type: "source", side,
          games: games.filter(g => g.color === side)
            .map(({ moves, positions, result, color, speed }) => ({ moves, positions, result, color, speed })),
          openings: (data || []).map(({ name, moves }) => ({ name, moves })),
        });
      }
      const worker = workerRef.current;
      worker.onmessage = ({data}) => {
        if (cancelled || data.id !== id) return;
        setLoaded({scope, report:data.report});
        if (scope) void writePart(scope, "report", data.report);
      };
      worker.onerror = () => {
        if (!cancelled) setFailed(true);
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };
      worker.postMessage({ type: "filter", id, opening, family });
    }
    const timer = setTimeout(() => {
      loadReport().catch(() => { if (!cancelled) setFailed(true); });
    }, 40);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, games, side, data, error, opening, family, scope]);
  function select(moves: string[], index = moves.length) {
    stop();
    setView("full");
    setHovered(undefined);
    setPinned(undefined);
    setLine(moves);
    setPly(index);
    if (!index || !opening.slice(0, index).every((m, i) => moves[i] === m)) setFamily("");
  }
  function chooseOpening(moves: string[]) {
    setFamily("");
    select(moves);
  }
  function preview(moves: string[], index = moves.length) {
    stop();
    setHovered(undefined);
    setPinned({ moves, ply: index });
  }
  const nav: Navigation = {
    select: preview,
    hover: (moves, index = moves?.length) => {
      setHovered(moves && index !== undefined ? positionsFor(moves)[index] : undefined);
    },
  };
  function chooseFirst(moves: string[], index = moves.length) {
    select(moves, index);
    if (index <= 1) setView("summary");
  }
  const playWhite = quick && side === "b";
  const grouped = !family && !opening.length;
  const displayed = run ?? pinned ?? { moves: line, ply };
  const play = preparing ? preview : quick ? (playWhite && displayed.ply === 0 ? chooseFirst : preview) : select;
  function selectRoute(moves: string[]) {
    if (!grouped) return preview(moves);
    select(moves);
    setFamily(report?.families.find(f => f.moves === moves)?.name ?? "");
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
  const continuations = report?.continuations ?? 0;
  const start = opening.length;
  return (
    <>
      <button className="card scout-launch" onClick={() => { setHovered(undefined); setOpen(true); }}>
        <ChartColumn size={20} />
        <span>Scouting report</span>
        <ChevronRight size={17} />
      </button>
      {open && (
        <Modal wide title="Scouting report" onClose={() => setOpen(false)}>
          <div className="scout">
            <header className="scout-header">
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
                      aria-pressed={side !== s}
                      onClick={() => {
                        const opponent = s === "w" ? "b" : "w";
                        setHovered(undefined);
                        if (opponent !== side) {
                          setPinned(undefined);
                          if (quick) chooseFirst([]);
                        }
                        setSide(opponent);
                      }}
                    >
                      {s === "w" ? "White" : "Black"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="scout-side scout-view">
                <div className="segmented-control" role="group" aria-label="Report view">
                  <button aria-pressed={quick} onClick={() => {
                    if (!quick) { chooseOpening([]); setView("summary"); }
                  }}>Summary</button>
                  <button aria-pressed={preparing} onClick={() => {
                    if (!preparing) { chooseOpening([]); setView("prepare"); }
                  }}>Prepare</button>
                  <button aria-pressed={view === "full"} onClick={() => {
                    if (view !== "full") { setPinned(undefined); setView("full"); }
                  }}>Full report</button>
                </div>
              </div>
              <div className="scout-opponent">
                <span title={identity}>{identity}</span>
                <span>Opponents</span>
                <span>Draws</span>
                {total && (
                  <div className="result-counts" role="img" aria-label={`${total.wins} wins, ${total.losses} losses, ${total.draws} draws`}>
                    <b title="Wins">{total.wins}</b>
                    <b title="Losses">{total.losses}</b>
                    <b title="Draws">{total.draws}</b>
                  </div>
                )}
              </div>
            </header>
            <Playback.Provider value={playback}>
            <ScoutResults.Provider value={scope}>
            <div className="scout-layout">
              <LineBoard preparing={preparing} boardPlayers={boardPlayers} moves={displayed.moves} ply={displayed.ply}
                nav={nav} play={play} step={preparing || run || pinned ? preview : playWhite ? chooseFirst : select}
                hovered={run?.playing ? undefined : hovered} flipped={side === "w"}
                expand={() => expand(displayed.moves.slice(0, displayed.ply))} />
              <div className="scout-details">
                {playWhite && (start
                  ? <button className="scout-more" onClick={() => chooseFirst([])}>Change first move</button>
                  : <strong>Make a first move on the board.</strong>)}
                {view === "full" && <ExpectedOpening
                  games={games}
                  side={side}
                  openings={data}
                  selected={opening}
                  choose={chooseOpening}
                  nav={nav}
                  family={family}
                />}
                    {failed ? (
                      "Couldn’t prepare the report."
                    ) : !report ? (
                      "Grouping games…"
                    ) : !report.total.count ? (
                      start ? (
                        <small role="status">
                          No finished games match this exact move order for this color.
                        </small>
                      ) : (
                        "No finished games for this color."
                      )
                    ) : (
                      preparing ? <Preparation report={report} nav={nav} current={displayed.ply} shown={displayed.moves}
                        reset={() => { stop(); setPinned(undefined); setHovered(undefined); }} /> : quick ? <>
                        {(!playWhite || start === 1) && <FirstMoves report={report} nav={nav} opening={opening} />}
                        {playWhite && report.byFirst.length > 0 && <CommonReplies report={report} nav={nav} choose={chooseFirst} />}
                        <OpeningAccuracy groups={report.accuracy} side={side}
                          choose={name => { select(opening); setFamily(name); }} />
                      </> : <>
                        {!!start && common && total && (
                          <section>
                            <h3>
                              {(start % 2 === 0) === (side === "w")
                                ? "Their most common reply"
                                : "Most played against them"}
                            </h3>
                            <div className="scout-row scout-common">
                              <strong>
                                <button {...moveEvents(nav, common.moves)}>{notation(common.moves, start)}</button> · {common.count} of{" "}
                                {continuations} {continuations === 1 ? "game" : "games"}
                              </strong>
                              <button {...moveEvents({ ...nav, select }, common.moves)}>
                                Continue from here <ChevronRight size={15} />
                              </button>
                            </div>
                          </section>
                        )}
                        {error && !start ? (
                          <small>Opening names unavailable.</small>
                        ) : common ? (
                          <Chart
                            grouped={grouped}
                            startPly={start}
                            families={report.families}
                            nav={{ ...nav, select: selectRoute }}
                          />
                        ) : (
                          <small>
                            No further moves recorded from this position.
                          </small>
                        )}
                        <Mistakes start={start} checks={report.checks} nav={nav} />
                      </>
                    )}
              </div>
            </div>
            </ScoutResults.Provider>
            </Playback.Provider>
          </div>
        </Modal>
      )}
    </>
  );
}
