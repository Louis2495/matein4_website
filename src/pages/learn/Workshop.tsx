import { savedImport } from "../../lib/importProgress";
import { useBackup } from "../../lib/accountBackup";
import { useEffect, useMemo, useState, useRef } from "react";
import { Chess } from "chess.js";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  UserPlus,
  Wrench,
} from "lucide-react";
import { useApp } from "../../lib/context";
import { useControl } from "../../lib/controls";
import { workshop, repeatedDrills, type Drill } from "../../lib/workshop";
import { useExploration } from "../../components/Exploration";
import { ResearchAnalysis } from "../../components/ResearchAnalysis";
import ResearchLoadingAnimation from "../../components/ResearchLoadingAnimation";
import { Board } from "../../components/Board";
import { MoveBadge } from "../../components/ReviewSymbols";
import { Button, Card, IconButton } from "../../components/UI";
import "./workshop.css";

import { useWorkshopGames } from "../../lib/useWorkshopGames";
import {
  useEngine,
  search,
  scoreLabel,
  type EngineLine,
} from "../../lib/engine";

function WorkshopEval({ fen, flipped }: { fen: string; flipped: boolean }) {
  const [line, setLine] = useState<EngineLine>();
  const board = new Chess(fen);
  const mate = board.isCheckmate();
  const draw = board.isDraw();
  useEffect(() => {
    if (mate || draw) return;
    const ctrl = new AbortController();
    void search(fen, {
      time: 850,
      depth: 17,
      signal: ctrl.signal,
      onInfo: (info, bound) => {
        if (!bound && info.depth >= 6) setLine(info);
      },
    })
      .then((result) => setLine(result.lines[0]))
      .catch(() => {});
    return () => ctrl.abort();
  }, [fen, mate, draw]);
  return <Meter board={board} flipped={flipped} line={line} />;
}

function Meter({
  board,
  flipped,
  line,
}: {
  board: Chess;
  flipped: boolean;
  line?: EngineLine;
}) {
  const mate = board.isCheckmate();
  const draw = board.isDraw();
  const score = mate
    ? board.turn() === "w"
      ? -10000
      : 10000
    : (line?.score ?? 0);
  const label = mate ? "M0" : draw ? "0.00" : scoreLabel(line);
  return (
    <div
      className="eval-meter"
      style={{ justifyContent: flipped ? "flex-start" : "flex-end" }}
      role="img"
      aria-label={`Evaluation ${label}`}
    >
      <div style={{ height: `${50 + Math.tanh(score / 450) * 46}%` }} />
      <strong
        className="analysis-score"
        data-end={score < 0 !== flipped ? "top" : "bottom"}
        data-side={score < 0 ? "black" : "white"}
      >
        {label.replace(/[+-]/g, "")}
      </strong>
    </div>
  );
}

function PracticeShortcuts({
  previous,
  next,
}: {
  previous: () => void;
  next: () => void;
}) {
  useControl("previous", previous);
  useControl("next", next);
  return null;
}

function Practice({
  drill,
  finish,
  next,
  previous,
  multiple,
}: {
  drill: Drill;
  finish: () => void;
  next: () => void;
  previous: () => void;
  multiple: boolean;
}) {
  const { navigate } = useApp();
  const [hint, setHint] = useState(0);
  const { answers, played, game, label } = drill;
  const book = label === "Deviation";
  const flipped = game.human === "b";
  const answer = answers[0];
  const [analyzing, setExploring] = useState(false);
  const [showGame, setShowGame] = useState(false);
  const exploring = analyzing || showGame;
  const practice = useExploration(drill.fen);
  const original = useExploration(game.initial);
  const history = showGame ? original : practice;
  const number = new Chess(drill.fen).moveNumber() + (flipped ? "… " : ". ");
  const solutions = answers
    .map((m) => new Chess(drill.fen).move(m).san)
    .join(" or ");
  const { initial, path, line, cursor, seek, replay } = history;
  const board = useMemo(() => {
    const position = new Chess(initial);
    for (const move of path) position.move(move);
    return position;
  }, [initial, path]);
  const fen = board.fen();
  const terminal = board.isCheckmate()
    ? "Checkmate"
    : board.isDraw()
      ? "Draw"
      : "";
  const engine = useEngine(fen, exploring && !terminal, 2, 6);
  const first = path[0];
  const correct = first && answers.includes(first);
  const feedback = first ? new Chess(initial).move(first).san : "";
  function retry() {
    seek(0);
    setHint(0);
    setExploring(false);
  }
  const best = engine.lines[0] ?? engine.liveLine;
  const last = path.at(-1);
  function play(move: string) {
    if (!cursor && !exploring && answers.includes(move)) finish();
    if (!showGame) {
      setExploring(true);
      setHint(0);
    }
    if (move === line[cursor]) seek(cursor + 1);
    else replay([...path, move]);
  }
  const forward = () => seek(Math.min(line.length, cursor + 1));
  return (
    <div className="workshop-practice">
      <div className="board-column">
        <div className="workshop-board">
          {exploring ? (
            <Meter board={board} flipped={flipped} line={best} />
          ) : (
            <WorkshopEval fen={fen} flipped={flipped} />
          )}
          <Board
            moveNavigation
            flipped={flipped}
            fen={fen}
            disabled={!!terminal}
            hint={!showGame && hint ? answer.slice(0, 2) : undefined}
            guides={
              !showGame && hint >= 2
                ? [
                    {
                      from: answer.slice(0, 2),
                      to: answer.slice(2, 4),
                      color: "#38c9ed",
                    },
                  ]
                : []
            }
            highlights={last ? [last.slice(0, 2), last.slice(2, 4)] : []}
            onMove={(from, to, promotion) => {
              const result = new Chess(fen).move({
                from,
                to,
                promotion: promotion || "q",
              });
              play(result.lan);
            }}
          />
        </div>
        {exploring ? (
          <div className="board-navigation">
            <IconButton
              label="Previous move"
              disabled={!cursor}
              onClick={() => seek(cursor - 1)}
            >
              <ChevronLeft />
            </IconButton>
            <IconButton
              label="Return to starting position"
              disabled={!cursor}
              onClick={() => seek(0)}
            >
              <RotateCcw size={18} />
            </IconButton>
            <IconButton
              label="Next move"
              disabled={cursor === line.length}
              onClick={forward}
            >
              <ChevronRight />
            </IconButton>
          </div>
        ) : (
          <div className="board-navigation">
            <PracticeShortcuts previous={previous} next={next} />
            <IconButton
              label="Previous position"
              disabled={!multiple}
              onClick={previous}
            >
              <ChevronLeft />
            </IconButton>
            <IconButton label="Retry" onClick={retry}>
              <RotateCcw size={18} />
            </IconButton>
            <IconButton
              label="Next position"
              disabled={!multiple}
              onClick={next}
            >
              <ChevronRight />
            </IconButton>
          </div>
        )}
      </div>
      <div className="workshop-detail">
        {!exploring && (
          <h2>{book ? "Recall your line" : "Find a better move"}</h2>
        )}
        <p>
          You played{" "}
          <b>
            {number}
            {played}
          </b>{" "}
          · {label}
        </p>
        {book && <p className="muted">{drill.topic}</p>}
        {exploring ? (
          <div className="workshop-analysis">
            {showGame ? (
              <Button className="secondary" onClick={() => setShowGame(false)}>
                <ChevronLeft size={16} /> Back to drill
              </Button>
            ) : (
              <>
                <p role="status" className={correct ? "workshop-success" : ""}>
                  {correct ? (
                    <>
                      <Check size={18} /> {feedback} is right!
                    </>
                  ) : first ? (
                    feedback +
                    (book
                      ? " isn’t in your repertoire. Try again."
                      : " wasn’t the engine’s choice. Try again.")
                  ) : (
                    solutions
                  )}
                </p>
                <div className="button-row">
                  <Button className="secondary" onClick={retry}>
                    Try again
                  </Button>
                  {multiple && (
                    <Button onClick={next}>
                      Next <ArrowRight size={16} />
                    </Button>
                  )}
                </div>
              </>
            )}
            <ResearchAnalysis
              history={history}
              fen={fen}
              score={terminal ? "" : scoreLabel(best)}
              status={terminal || engine.error}
              lines={engine.lines}
              play={play}
              forward={forward}
              numbered
              notationLabel="Workshop notation"
            />
          </div>
        ) : (
          <>
            {book && (
              <p role="status">Play any move you prepared for this position.</p>
            )}
            <div className="button-row">
              <Button
                onClick={() => {
                  setHint(hint + 1);
                  if (hint === 1) setExploring(true);
                }}
              >
                <Lightbulb size={16} /> Hint
              </Button>
            </div>
          </>
        )}
        {!showGame && (
          <Button
            className="secondary"
            style={{ marginTop: 10 }}
            onClick={() => {
              original.loadGame(game.moves, drill.ply);
              setShowGame(true);
            }}
          >
            Show game <ArrowRight size={15} />
          </Button>
        )}
        {!game.source && (
          <Button
            className="text-button"
            onClick={() => navigate("library", game.id)}
          >
            Review game <ArrowRight size={15} />
          </Button>
        )}
      </div>
    </div>
  );
}

export default function Workshop() {
  const { library: currentLibrary, tab } = useApp();
  // Playing elsewhere changes activeGame on every move. Keep the running
  // import on its original inputs until Workshop is visible again.
  const snapshot = useRef(currentLibrary);
  if (tab === "workshop") snapshot.current = currentLibrary;
  const library = snapshot.current;
  const sources = JSON.stringify([library.workshopAccounts?.chesscom,library.workshopAccounts?.lichess]);
  return <WorkshopSession key={sources} sources={sources} library={library} />;
}

function WorkshopSession({sources, library}: {sources:string; library:ReturnType<typeof useApp>["library"]}) {
  const { navigate, tab } = useApp();
  const { games, activeGame, repertoire } = library;
  const owner = useBackup()?.owner ?? "guest";
  const [{days,since}, setPeriod] = useState(() => {
    const previous = savedImport("workshop", owner);
    if (previous?.accounts !== sources) return {days:0, since:0};
    return {days: previous.days, since: previous.since};
  });
  function setDays(days: number) {
    setPeriod({days, since: days ? Date.now() - days * 86400000 : 0});
  }
  const records = useMemo(
    () =>
      (activeGame && !games.some((g) => g.id === activeGame.id)
        ? [activeGame, ...games]
        : games
      ).filter((g) => !since || g.created >= since),
    [games, activeGame, since],
  );
  const data = useMemo(
    () => workshop(records, repertoire),
    [records, repertoire],
  );
  const scan = useWorkshopGames(records, library, since, days, data.mistakes);
  const total = data.total + scan.totals["Chess.com"] + scan.totals.Lichess;
  const scanning = !scan.failed && (scan.size < 0 || scan.checked < scan.size);
  const [mode, setMode] = useState<"mistakes" | "deviations">("mistakes");
  const [selected, select] = useState("");
  const [done, mark] = useState(new Set<string>());
  const list = useMemo(
    () => repeatedDrills(data[mode], scan[mode]),
    [mode, data, scan[mode]],
  );
  const index = Math.max(
    0,
    list.findIndex((d) => d.key === selected),
  );
  const current = list[index];
  const pageStart = Math.floor(index / 40) * 40;
  useEffect(() => {
    if (current && !selected) select(current.key);
  }, [current, selected]);
  if (tab !== "workshop") return null;
  const book = mode === "deviations";
  const waiting =
    !current && scanning && (!book || (scan.size < 0 && repertoire.length > 0));
  const progress = scanning && (
    <div className="workshop-progress">
      <ResearchLoadingAnimation />
      <span role={waiting ? "status" : undefined}>
        {scan.size < 0
          ? total
            ? `${total.toLocaleString()} ${total === 1 ? "game" : "games"} loaded`
            : "Loading games…"
          : `${Math.floor((100 * scan.checked) / scan.size)}%${waiting ? " of repeated moves checked" : ""}`}
      </span>
    </div>
  );
  const reviewNext = data.pending && (
    <Button
      className="secondary"
      onClick={() => navigate("library", data.pending!.id)}
    >
      Review latest unreviewed game
    </Button>
  );
  return (
    <section className={waiting ? "workshop workshop-loading" : "workshop"}>
      <div
        className="segmented-control"
        role="group"
        aria-label="Workshop section"
      >
        {(["mistakes", "deviations"] as const).map((id) => (
          <button
            key={id}
            aria-pressed={mode === id}
            onClick={() => {
              select("");
              setMode(id);
            }}
          >
            {id === "mistakes"
              ? "Mistakes & blunders"
              : "Repertoire deviations"}
          </button>
        ))}
      </div>
      <div className="workshop-sources">
        <select
          aria-label="Game history"
          value={days}
          onChange={(e) => {
            select("");
            setDays(Number(e.target.value));
          }}
        >
          <option value={7}>Last week</option>
          <option value={30}>Last month</option>
          <option value={90}>Last 3 months</option>
          <option value={180}>Last 6 months</option>
          <option value={365}>Last year</option>
          <option value={0}>All time</option>
        </select>
        <Button
          className="secondary"
          onClick={() => navigate("profile", "my-accounts")}
        >
          <UserPlus size={16} aria-hidden="true" /> Add usernames
        </Button>
        {!waiting && progress}
        {scan.failed && current && <span>Scan stopped</span>}
        {(scan.failed || scan.errors.length > 0) && (
          <button className="text-button" onClick={scan.retry}>
            Retry import
          </button>
        )}
        {scan.errors.map((message) => (
          <span key={message}>{message}</span>
        ))}
      </div>
      {waiting ? (
        progress
      ) : !current ? (
        <Card className="workshop-empty">
          {book ? <BookOpen size={32} /> : <Wrench size={32} />}
          <h2>
            {book && !repertoire.length
              ? "Add your first line"
              : scan.failed
                ? "Scan interrupted"
                : !total
                  ? "No standard games in this period"
                  : book
                    ? "No repeated deviations found"
                    : "No repeated mistakes found"}
          </h2>
          <p>
            {book
              ? "The same departure from your repertoire must appear in at least two games."
              : "A mistake or blunder appears here when you play the same move in the same position in at least two games."}
          </p>
          {book && !repertoire.length ? (
            <Button onClick={() => navigate("learn", "repertoire")}>
              Your repertoire
            </Button>
          ) : days && scan.size >= 0 ? (
            <Button onClick={() => setDays(0)}>Show all time</Button>
          ) : !total ? (
            <Button onClick={() => navigate("play")}>New game</Button>
          ) : book ? (
            <Button onClick={() => navigate("learn", "repertoire")}>
              Your repertoire
            </Button>
          ) : (
            reviewNext
          )}
        </Card>
      ) : (
        <div className="workshop-content">
          <Practice
            key={mode + current.key}
            drill={current}
            multiple={list.length > 1}
            previous={() =>
              select(list[(index + list.length - 1) % list.length].key)
            }
            next={() => select(list[(index + 1) % list.length].key)}
            finish={() => mark((prev) => new Set(prev).add(mode + current.key))}
          />
          <Card className="workshop-list">
            <h3>{book ? "Repeated deviations" : "Most frequent mistakes"}</h3>
            <div key={pageStart}>
              {list.slice(pageStart, pageStart + 40).map((item) => (
                <button
                  key={item.key}
                  aria-pressed={item === current}
                  onClick={() => select(item.key)}
                >
                  {done.has(mode + item.key) ? (
                    <Check size={21} />
                  ) : book ? (
                    <BookOpen size={19} />
                  ) : (
                    <MoveBadge label={item.label} />
                  )}
                  <span>
                    <b>{item.played}</b> ·{" "}
                    {item.game.human === "w" ? "White" : "Black"}
                    <small>{book ? item.topic : item.label}</small>
                  </span>
                  <b>×{item.count}</b>
                </button>
              ))}
            </div>
            {list.length > 40 && (
              <nav className="workshop-pages" aria-label="Practice positions">
                <IconButton
                  label="Previous set"
                  disabled={!pageStart}
                  onClick={() => select(list[pageStart - 40].key)}
                >
                  <ChevronLeft />
                </IconButton>
                {pageStart + 1}–{Math.min(pageStart + 40, list.length)} of{" "}
                {list.length}
                <IconButton
                  label="Next set"
                  disabled={pageStart + 40 >= list.length}
                  onClick={() => select(list[pageStart + 40].key)}
                >
                  <ChevronRight />
                </IconButton>
              </nav>
            )}
            {!book && reviewNext}
          </Card>
        </div>
      )}
    </section>
  );
}
