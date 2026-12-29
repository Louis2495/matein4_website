import TimeCategoryIcon from "./TimeCategoryIcon";
import { Playback, PlaybackControls, PlayLine, useScoutPlayback } from "./ScoutPlayback";
import { ResultCounts } from "./ResultCounts";
import { type ComponentProps, useState, useEffect, useMemo, useRef } from "react";
import { ChartColumn, ChevronRight, ChevronLeft } from "lucide-react";
import { Chess } from "chess.js";
import { Board } from "./Board";
import { Modal } from "./UI";
import { base, useData } from "../lib/store";
import { search } from "../lib/engine";
import type { Opening } from "../lib/types";
import type { ResearchGame } from "../lib/researchGames";
import { habitual, replyHistory, prepCandidates, hasScoutingEdge, type Candidate, type Route, type ScoutReport } from "../lib/scouting";
import "./ScoutingReport.css";

import { moveEvents, positionsFor, ScoutMoves, type Navigation } from "./ScoutMoves";
import ExpectedOpening, { notation } from "./ExpectedOpening";

type Finding = {
  moves: string[];
  played: string;
  opportunity: string;
  payoff: string;
  explanation: string;
  cost: string;
  line: Candidate;
  priority: number;
  precise: boolean;
  history: ReturnType<typeof replyHistory>;
  commonReply?: string;
  missedEdge: boolean;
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
    (b.mate ? "" : "Stockfish estimates a " + (Math.abs(b.score) / 100).toFixed(1) + " pawn advantage for you.");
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
    moves, line, opportunity, explanation, precise, history, commonReply, missedEdge,
    payoff: mate ? "Checkmate" : b.mate ? "Forced mate" : capture ? "Take the " + capture
      : "Your edge ≈ " + (Math.abs(b.score) / 100).toFixed(1) + " pawns",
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

// Reopening a line resumes the scan without repeating completed searches.
const checked = new Map<string, Finding | undefined>();

// Surface different branches first, then show other errors in those lines.
function variedLines(results: Finding[], start: number) {
  const seen = new Set<string>();
  const first: Finding[] = [], rest: Finding[] = [];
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

function LineBoard({ boardPlayers, moves, ply, nav, hovered, flipped, expand }: {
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
  return (
    <aside className="scout-board" aria-label="Line preview">
      <Board compact {...boardPlayers} flipped={flipped} fen={positions[ply].fen} previewFen={hovered?.fen}
        highlights={current.squares}
        onMove={(from, to, promotion) => {
          const move = from + to + (promotion ?? "");
          if (moves[ply] === move) nav.select(moves, ply + 1);
          else nav.select([...moves.slice(0, ply), move]);
        }} />
      <div className="scout-controls">
        <div className="scout-steps">
          <button disabled={!ply} aria-label="Previous preview move" onClick={() => nav.select(moves, ply - 1)}><ChevronLeft size={18}/></button>
          <strong aria-live="polite">{current.label}</strong>
          <button disabled={ply === moves.length} aria-label="Next preview move" onClick={() => nav.select(moves, ply + 1)}><ChevronRight size={18}/></button>
        </div>
        <PlaybackControls />
        {!!moves.length && <>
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

function FirstMoves({ report, nav, opening }: { report: ScoutReport; nav: Navigation; opening: string[] }) {
  const palette = ["#00e6ac", "#ffb000", "#338aff", "#ff3976", "#ae59ff", "#b6ef16", "#ff5d19"];
  const colors = new Map<string, string>();
  return (
    <section>
      <h3>{opening.length ? "Black’s replies to " + positionsFor(opening)[1].label : "First moves as White"}</h3>
      <div className="prep-charts">
        {report.distributions.map(({ label, total, slices }) => {
          let cumulative = 0;
          const parts = slices.map(({ moves, count }) => {
            const move = moves.length ? positionsFor(moves)[moves.length].label.slice(2) : "Other";
            if (moves.length && !colors.has(move)) colors.set(move, palette[colors.size] ?? "hsl(" + colors.size * 137 + " 95% 58%)");
            const color = colors.get(move) ?? "#00c8ff";
            const start = cumulative;
            cumulative += count;
            const share = count * 100 / total;
            const percent = share < 1 ? "<1%" : Math.round(share * 10) / 10 + "%";
            const stop = color + " " + start / total + "turn " + cumulative / total + "turn";
            return { moves, move, color, percent, stop };
          });
          return (
            <div className="prep-first" key={label} role="group" aria-label={label}>
              <strong title={label}>{label === "Overall" ? label : <TimeCategoryIcon group={label} size={22} />}</strong>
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

function LikelyOpenings({ report, nav, choose, filter }: {
  report: ScoutReport; nav: Navigation; choose: (moves: string[]) => void;
  filter: (moves: string[], name: string) => void;
}) {
  const [all, setAll] = useState(false);
  return (
    <section className="prep-openings">
      <h3>Likely openings</h3>
      {report.byFirst.slice(0, all ? undefined : 4).map(group => (
        <div key={group.moves[0]}>
          <button className="prep-after" {...moveEvents({ ...nav, select: choose }, group.moves)}>
            After {positionsFor(group.moves)[1].label}
          </button>
          {!group.families.length && <small>No named openings in these games.</small>}
          {group.families.map(f => {
            const percent = 100 * f.count / group.count;
            return (
              <div key={f.name} className="scout-opening-line">
                <PlayLine moves={f.moves} />
                <button {...moveEvents({ ...nav, select: () => filter(group.moves, f.name) }, f.moves)}>
                  <strong>{f.name}</strong>
                  <span>{f.count} of {group.count}</span>
                  <b>{percent < 1 ? "<1" : Math.round(percent)}%</b>
                </button>
              </div>
            );
          })}
        </div>
      ))}
      {!all && report.byFirst.length > 4 && <button onClick={() => setAll(true)}>More first moves</button>}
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

function PrepLines({ findings, nav, selectFinding, scanning, failed }: {
  findings: Finding[];
  nav: Navigation;
  selectFinding: (finding: Finding, index?: number) => void;
  scanning: boolean;
  failed: boolean;
}) {
  const [limit, setLimit] = useState(3);
  return (
    <section className="scout-findings prep-lines">
      <h3>Repeated Mistakes ({findings.length})</h3>
      {findings.slice(0, limit).map(f => {
        const ply = f.line.moves.length;
        const reply = positionsFor(f.moves)[ply + 1].label;
        const link: Navigation = { ...nav, select: (_, index) => selectFinding(f, index) };
        return (
          <article key={f.moves.join()} className="scout-finding">
            <div className="scout-row">
              <strong>{f.line.name}</strong>
              <small>{f.line.count} of {f.line.opportunities} games here{f.line.opportunities < 4 && " · Small sample"}</small>
            </div>
            <div className="prep-reply">
              <button {...moveEvents(link, f.moves, ply)}>After {f.played}</button>
              <ChevronRight size={15} aria-hidden="true"/>
              <button {...moveEvents(link, f.moves, ply + 1)}>Play {reply}</button>
              <small>{f.payoff}</small>
            </div>
            <ReplyEvidence finding={f} />
            <div className="scout-play-row">
              <PlayLine moves={f.moves} end={ply + 1} />
              <div className="scout-sequence">
                <ScoutMoves moves={f.moves} mistake={ply} nav={link} end={ply + 1} />
              </div>
            </div>
          </article>
        );
      })}
      {findings.length > limit && <button className="scout-more" onClick={() => setLimit(limit + 3)}>Show more lines</button>}
      <small role="status">
        {failed ? "Engine check interrupted." : scanning ? "Searching..."
          : !findings.length ? "No verified lines at this frequency. Full report includes less frequent mistakes." : ""}
      </small>
    </section>
  );
}

function Mistakes({ checks: allChecks, nav, start, selectFinding, quick = false }: {
  quick?: boolean;
  selectFinding: (finding: Finding, index?: number) => void;
  start: number;
  checks: Candidate[];
  nav: Navigation;
}) {
  const checks = useMemo(() => quick ? prepCandidates(allChecks) : allChecks, [allChecks, quick]);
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
          // Workers return fresh objects after each filter change. Reuse a
          // result only when both the line and its report statistics agree.
          const key = JSON.stringify([line.moves, line.name, line.count, line.opportunities, line.approachCount, line.replies, line.wins, line.draws]);
          if (!checked.has(key)) {
            worker ??= new Worker(
              new URL(base + "engine/stockfish-19-lite-single.js", document.baseURI),
            );
            const finding = await checkLine(line, worker, ctrl.signal);
            if (ctrl.signal.aborted) return;
            checked.set(key, finding);
            if (checked.size > 512) checked.delete(checked.keys().next().value!);
          }
          const finding = checked.get(key);
          if (finding && (!quick || habitual(line) || finding.history.rare)) {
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
  }, [checks, start, quick]);
  const scanning = done < checks.length && !failed;
  if (quick) return <PrepLines findings={found} nav={nav} selectFinding={selectFinding} scanning={scanning} failed={failed} />;
  return (
    <section className="scout-findings">
      <h3>Repeated Mistakes ({found.length})</h3>
      {scanning && <progress value={done} max={checks.length} />}
      {failed ? <small>Engine check interrupted.</small>
        : scanning ? <small>Searching...</small>
        : !found.length && <small>{checks.length ? "No clear mistakes found."
          : "No move repeated in the same position across two games. Try a wider opening."}</small>}
      {found.slice(0, limit).map(f => {
        const link: Navigation = { ...nav, select: (_, index) => selectFinding(f, index) };
        return (
          <article className="scout-finding" key={f.moves.join()}>
            <div className="scout-row">
              <small>{f.line.name}</small>
              <span className="scout-rate">{f.line.count} of {f.line.opportunities} games here</span>
            </div>
            <button className="scout-title" {...moveEvents(link, f.moves, f.line.moves.length)}>
              {mistakeTitle(f)}
            </button>
            <button className="scout-answer" {...moveEvents(link, f.moves, f.line.moves.length + 1)}>
              {f.explanation}
            </button>
            <ReplyEvidence finding={f} />
            <div className="scout-play-row">
              <PlayLine moves={f.moves} />
              <div className="scout-sequence">
                <ScoutMoves moves={f.moves} mistake={f.line.moves.length} nav={link} />
              </div>
            </div>
            {f.cost && <small>{f.cost}</small>}
            {f.precise && <small>At least 0.8 pawns better than the next choice.</small>}
            {f.line.approachCount < f.line.count && <small>Seen via multiple move orders</small>}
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
          return (
            <button
              key={f.name}
              {...moveEvents(nav, f.moves)}
              title={
                f.wins +
                " wins · " +
                f.draws +
                " draws · " +
                f.losses +
                " losses"
              }
            >
              <span>
                <b>{pct}%</b>
                <i style={{ width: pct + "%" }} />
              </span>
              <strong>{grouped ? f.name : notation(f.moves, startPly)}</strong>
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
  const [recommendation, setRecommendation] = useState<Finding>();
  const [family, setFamily] = useState("");
  const opening = useMemo(() => line.slice(0, ply), [line, ply]);
  const [hovered, setHovered] = useState<Position>();
  const [quick, setQuick] = useState(true);
  const playback = useScoutPlayback();
  const { run, stop } = playback;
  useEffect(() => {
    stop();
    setHovered(undefined);
  }, [open, side, quick, games]);
  const [report, setReport] = useState<ScoutReport>();
  const [failed, setFailed] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const request = useRef(0);
  useEffect(() => {
    setFailed(false);
    if (!open || (!data && !error)) return;
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL("../lib/scouting.worker.ts", import.meta.url), { type: "module" });
      workerRef.current = worker;
      worker.onmessage = ({ data }) => {
        if (workerRef.current === worker && request.current === data.id) setReport(data.report);
      };
      worker.onerror = () => {
        if (workerRef.current === worker) setFailed(true);
      };
      worker.postMessage({
        type: "source", side,
        games: games.filter(g => g.color === side)
          .map(({ moves, positions, result, color, speed }) => ({ moves, positions, result, color, speed })),
        openings: (data || []).map(({ name, moves }) => ({ name, moves })),
      });
    } catch {
      setFailed(true);
    }
    return () => {
      workerRef.current = null;
      worker?.terminate();
    };
  }, [open, games, side, data, error]);

  useEffect(() => {
    setReport(undefined);
    const worker = workerRef.current;
    if (!worker) return;
    const id = ++request.current;
    // Coalesce rapid navigation and ignore results for superseded positions.
    const timer = setTimeout(() => worker.postMessage({ type: "filter", id, opening, family }), 40);
    return () => clearTimeout(timer);
  }, [open, games, side, data, error, opening, family]);
  function select(moves: string[], index = moves.length) {
    stop();
    setQuick(false);
    setHovered(undefined);
    if (moves !== recommendation?.moves) setRecommendation(undefined);
    setLine(moves);
    setPly(index);
    if (!index || !opening.slice(0, index).every((m, i) => moves[i] === m)) setFamily("");
  }
  function chooseOpening(moves: string[]) {
    setFamily("");
    select(moves);
  }
  const nav: Navigation = {
    select,
    hover: (moves, index = moves?.length) => {
      setHovered(moves && index !== undefined ? positionsFor(moves)[index] : undefined);
    },
  };
  function chooseFirst(moves: string[], index = moves.length) {
    select(moves, index);
    if (index <= 1) setQuick(true);
  }
  const playWhite = quick && side === "b";
  const grouped = !family && !opening.length;
  function selectFinding(finding: Finding, index?: number) {
    select(finding.moves, index);
    setRecommendation(finding);
  }
  function selectRoute(moves: string[]) {
    select(moves);
    if (grouped) setFamily(report?.families.find(f => f.moves === moves)?.name ?? "");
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
            <div className="scout-row">
              <div>
                <strong>{identity}</strong>
                {total && (
                  <small>
                    Opponent · {total.count} {total.count === 1 ? "game" : "games"} ·{" "}
                    <ResultCounts {...total} />
                  </small>
                )}
              </div>
              <div className="scout-side">
                <div className="segmented-control" role="group" aria-label="Report view">
                  <button aria-pressed={quick} onClick={() => {
                    if (!quick) { chooseOpening([]); setQuick(true); }
                  }}>Summary</button>
                  <button aria-pressed={!quick} onClick={() => setQuick(false)}>Full report</button>
                </div>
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
                      aria-pressed={side !== s}
                      onClick={() => {
                        const opponent = s === "w" ? "b" : "w";
                        setHovered(undefined);
                        if (opponent !== side) {
                          setRecommendation(undefined);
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
            </div>
            <Playback.Provider value={playback}>
            <div className="scout-layout">
              <LineBoard boardPlayers={boardPlayers} moves={run?.moves ?? line} ply={run?.ply ?? ply}
                nav={playWhite ? { ...nav, select: chooseFirst } : nav}
                hovered={run?.playing ? undefined : hovered} flipped={side === "w"}
                expand={() => expand(run ? run.moves.slice(0, run.ply) : opening)} />
              <div className="scout-details">
                {playWhite && (start
                  ? <button className="scout-more" onClick={() => chooseFirst([])}>Change first move</button>
                  : <strong>Make a first move on the board.</strong>)}
                {!quick && <ExpectedOpening
                  games={games}
                  side={side}
                  openings={data}
                  selected={opening}
                  continuation={recommendation?.moves}
                  mistake={recommendation?.line.moves.length}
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
                      quick ? <>
                        {(!playWhite || start === 1) && <FirstMoves report={report} nav={nav} opening={opening} />}
                        {playWhite && <LikelyOpenings report={report} nav={nav} choose={chooseFirst}
                          filter={(moves, name) => { select(moves); setFamily(name); }} />}
                        <Mistakes key="summary" quick start={start} checks={report.checks} nav={nav} selectFinding={selectFinding} />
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
                                {total.count} {total.count === 1 ? "game" : "games"}
                              </strong>
                              <button {...moveEvents(nav, common.moves)}>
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
                        <Mistakes start={start} checks={report.checks} nav={nav} selectFinding={selectFinding} />
                      </>
                    )}
              </div>
            </div>
            </Playback.Provider>
          </div>
        </Modal>
      )}
    </>
  );
}
