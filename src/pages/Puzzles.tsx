import { scoreLabel, search, type EngineLine } from "../lib/engine";
import { phoneApp } from "../lib/phone";
import { DailyStreak } from "../components/DailyStreak";
import "./puzzle-sidebar.css";
import PuzzleThemePicker from "../components/PuzzleThemePicker";
import {useControl} from "../lib/controls";
import PuzzleMistake, {type PuzzleMistakePosition} from "../components/PuzzleMistake";
import { usePremoves } from "../lib/usePremoves";
import PuzzleChat from "../components/PuzzleChat";
import PremoveQueue from "../components/PremoveQueue";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Lightbulb, ArrowRight, RotateCcw, Calendar, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { useApp } from "../lib/context";
import { useToday, hintColor } from "../lib/store";
import type { PuzzleData } from "../lib/types";
import GuessEval from "./GuessEval";
import { usePuzzleData } from "../lib/usePuzzleData";
import { Board, type BoardMark } from "../components/Board";
import {
  IconButton,
  PageTitle,
  Card,
  Button,
  Loading,
} from "../components/UI";
type PuzzleProgress = {
  puzzle: PuzzleData;
  theme: string;
  cursor: number;
  fen: string;
  message: string;
  done: boolean;
  hint: string;
  hintArrow: BoardMark | null;
  wrong: boolean;
  played: string[];
  mistake: PuzzleMistakePosition | null;
  reviewIndex: number | null;
  reviewMistake: PuzzleMistakePosition | null;
  graded: boolean;
};
export type PuzzleSession = {
  adaptive?: PuzzleProgress;
  daily?: PuzzleProgress & { date: string };
};
type PuzzleProps = { session: PuzzleSession };

export default function Puzzles({ session }: PuzzleProps) {
  const { detail: puzzleView, navigate: changePuzzleView } = useApp();
  if (puzzleView === "eval" || puzzleView.startsWith("eval/"))
    return (
      <>
        <PageTitle title="Guess the eval">
          <Button
            className="secondary"
            onClick={() => changePuzzleView("puzzles")}
          >
            Puzzles
          </Button>
        </PageTitle>
        <GuessEval />
      </>
    );
  return <ClassicPuzzles session={session} />;
}
function ClassicPuzzles({ session }: PuzzleProps) {
  const date = useToday();
  const { detail, library } = useApp();
  const daily = detail === "daily";
  const { data, error } = usePuzzleData(daily ? date : undefined, daily ? library.progress.daily[date]?.id : undefined);
  if (!data) return <Loading error={error} />;
  return <PuzzleTrainer key={detail === "daily" ? date : "adaptive"} date={date} puzzles={data} session={session} />;
}
function PuzzleTrainer({ puzzles, session, date }: PuzzleProps & { puzzles: PuzzleData[]; date: string }) {
  const { library, setLibrary, detail, navigate, appearance, navigation } = useApp();
  const daily = detail === "daily";
  const [saved] = useState(() => daily
    ? session.daily?.date === date ? session.daily : undefined
    : session.adaptive);
  const [theme, setTheme] = useState(saved?.theme ?? "All themes");
  const pool = useMemo(
    () =>
      theme === "All themes"
        ? puzzles
        : puzzles.filter((p) => p.themes.includes(theme)),
    [puzzles, theme],
  );
  function choose(exclude?: string, candidates = pool) {
    if (daily) return puzzles[0];
    const completed = new Set(library.progress.completed);
    const unseen = candidates.filter(
      (p) => p.id !== exclude && !completed.has(p.id),
    );
    const choices = unseen.length
      ? unseen
      : candidates.filter((p) => p.id !== exclude);
    if (!choices.length) return candidates[0];

    const distance = (p: PuzzleData) => Math.abs(p.sourceRating - library.progress.rating);
    const nearest = choices.reduce((min, p) => Math.min(min, distance(p)), Infinity);
    const comparable = choices.filter(p => distance(p) <= nearest + 100);
    return comparable[Math.floor(Math.random() * comparable.length)];
  }
  const [puzzle, setPuzzle] = useState(() => saved?.puzzle ?? choose()),
    [cursor, setCursor] = useState(saved?.cursor ?? 1),
    [fen, setFen] = useState(() => {
      if (saved) return saved.fen;
      const c = new Chess(puzzle.fen);
      c.move(puzzle.moves[0]);
      return c.fen();
    }),
    [message, setMessage] = useState(saved?.message ?? ""),
    [done, setDone] = useState(saved?.done ?? false),
    [hint, setHint] = useState(saved?.hint ?? ""),
    [hintArrow,setHintArrow] = useState<BoardMark|null>(saved?.hintArrow ?? null),
    [wrong, setWrong] = useState(saved?.wrong ?? false),
    [played, setPlayed] = useState<string[]>(saved?.played ?? []);
  const [mistake,setMistake]=useState<PuzzleMistakePosition|null>(saved?.mistake ?? null);
  const [reviewIndex,setReviewIndex]=useState<number|null>(saved?.reviewIndex ?? null);
  const [reviewMistake, setReviewMistake] = useState<PuzzleMistakePosition | null>(saved?.reviewMistake ?? null);
  const reviewing=reviewIndex!==null;
  const history=useMemo(()=>{const board=new Chess(puzzle.fen);board.move(puzzle.moves[0]);const positions=[board.fen()];for(const move of played){board.move(move);positions.push(board.fen());}return positions;},[puzzle,played]);
  const layoutRef = useRef<HTMLDivElement>(null),
    puzzleBoardRef = useRef<HTMLDivElement>(null);
  const [ratingOffset, setRatingOffset] = useState(47);
  useLayoutEffect(() => {
    if (daily) return;
    const measure = () => {
      const board = puzzleBoardRef.current?.querySelector(".board");
      if (board && layoutRef.current)
        setRatingOffset(
          board.getBoundingClientRect().top -
            layoutRef.current.getBoundingClientRect().top,
        );
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (puzzleBoardRef.current) observer.observe(puzzleBoardRef.current);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [daily]);
  const graded = useRef(saved?.graded ?? (daily && !!library.progress.daily[date]));
  // Keep progress across in-app navigation without leaving board shortcuts or timers running.
  useLayoutEffect(() => {
    const progress = { puzzle, theme, cursor, fen, message, done, hint, hintArrow, wrong,
      played, mistake, reviewIndex, reviewMistake, graded: graded.current };
    if (daily) session.daily = { ...progress, date };
    else session.adaptive = progress;
  });
  const learner = useMemo(() => {
    const c = new Chess(puzzle.fen);
    c.move(puzzle.moves[0]);
    return c.turn();
  }, [puzzle]);
  const c = useMemo(() => new Chess(fen), [fen]);
  const legal = useMemo(() => c.moves({ verbose: true }).map(m => m.lan), [c]);
  const reviewFen = reviewIndex === null ? null : history[reviewIndex];
  const dailyRecord = library.progress.daily[date];
  const showEvaluation = phoneApp && daily &&
    (done || (dailyRecord?.id === puzzle.id && dailyRecord.completed));
  const shownFen = reviewFen ?? fen;
  const terminal = useMemo(() => {
    if (!showEvaluation) return;
    const board = new Chess(shownFen);
    if (board.isCheckmate()) return {label: "Mate", score: board.turn() === "w" ? -10000 : 10000};
    if (board.isDraw()) return {label: "Draw", score: 0};
  }, [shownFen, showEvaluation]);
  const [result, setResult] = useState<{fen: string; line?: EngineLine}>();
  useEffect(() => {
    if (!showEvaluation || terminal) return;
    const controller = new AbortController();
    // A daily review needs a single score. Stop when the position changes.
    void search(shownFen, {time: 1200, depth: 18, signal: controller.signal})
      .then(({lines}) => {
        if (!controller.signal.aborted) setResult({fen: shownFen, line: lines[0]});
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({fen: shownFen});
      });
    return () => controller.abort();
  }, [shownFen, showEvaluation, terminal]);
  const line = result?.fen === shownFen ? result.line : undefined;
  const evaluation = showEvaluation ? {
    showLabel: true,
    label: terminal?.label ?? scoreLabel(line),
    whitePercent: 50 + Math.tanh((terminal?.score ?? line?.score ?? 0) / 450) * 46,
  } : undefined;
  const canTryReviewMove = reviewFen?.split(" ")[1] === learner;
  const displayedMistake = reviewing ? reviewMistake : mistake;

  function grade(correct: boolean) {
    if (graded.current) return;
    graded.current = true;
    setLibrary((l) => {
      if (daily && l.progress.daily[date]) return l;
      const p = l.progress;
      const expected = 1 / (1 + 10 ** ((puzzle.sourceRating - p.rating) / 400));
      const k = p.attempts < 10 ? 400 : p.attempts < 25 ? 120 : 40;
      return {
        ...l,
        progress: {
          ...p,
          rating: Math.max(
            200,
            Math.min(3500, p.rating + k * ((correct ? 1 : 0) - expected)),
          ),
          attempts: p.attempts + 1,
          solved: p.solved + (correct ? 1 : 0),
          streak: correct ? p.streak + 1 : 0,
          completed: [...new Set([...p.completed, puzzle.id])],
          daily: daily
            ? {
                ...p.daily,
                [date]: { id: puzzle.id, correct, completed: correct },
              }
            : p.daily,
        },
      };
    });
  }
  function complete() {
    const assisted = graded.current;
    grade(true);
    setDone(true);
    setMessage("");
    if (daily)
      setLibrary((l) => ({
        ...l,
        progress: {
          ...l.progress,
          daily: {
            ...l.progress.daily,
            [date]: {
              ...(l.progress.daily[date] || {
                id: puzzle.id,
                correct: !assisted,
              }),
              completed: true,
            },
          },
        },
      }));
  }
  function load(p: PuzzleData) {
    const c = new Chess(p.fen);
    c.move(p.moves[0]);
    setPuzzle(p);
    setFen(c.fen());
    setCursor(1);
    setDone(false);
    setMessage("");
    setHint("");setHintArrow(null);
    setWrong(false);
    setMistake(null);
    setPlayed([]);
    setReviewIndex(null);
    setReviewMistake(null);
    graded.current = daily && !!library.progress.daily[date];
  }
  function attempt(from: string, to: string, promotion?: string) {
    if (reviewing ? !canTryReviewMove : done || c.turn() !== learner) return;
    try {
      const before = reviewFen ?? fen;
      const ch = new Chess(before);
      const m = ch.move({ from, to, promotion: promotion || "q" });
      const uci = m.from + m.to + (m.promotion || "");
      const expected = puzzle.moves[reviewIndex === null ? cursor : reviewIndex + 1];
      const failed = uci !== expected && !ch.isCheckmate();
      if (reviewIndex !== null) {
        if (failed) setReviewMistake({ before, after: ch.fen(), move: m.san });
        else seekReview(reviewIndex + 1);
        return;
      }
      if (failed) {
        grade(false);
        setWrong(true);
        setMistake({ before, after: ch.fen(), move: m.san });
        setMessage("Try another move.");
        return;
      }
      setFen(ch.fen());
      setPlayed((p) => [...p, m.san]);
      setCursor(cursor + 1);
      setWrong(false);
      setMistake(null);
      setHint("");setHintArrow(null);
      setMessage("");
      if (cursor + 1 >= puzzle.moves.length || ch.isCheckmate()) complete();
    } catch {}
  }
  useEffect(() => {
    if (done || c.turn() === learner || cursor >= puzzle.moves.length) return;
    const timer = setTimeout(() => {
      try {
        const ch = new Chess(fen),
          m = ch.move(puzzle.moves[cursor]);
        setFen(ch.fen());
        setPlayed((p) => [...p, m.san]);
        setCursor(cursor + 1);
      } catch {
        setMessage(
          "The puzzle reply could not be played. Skip to the next puzzle.",
        );
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [fen, cursor, puzzle, done]);
  const premove = usePremoves({
    fen,
    side: learner,
    legal,
    active: !done && !reviewing,
    identity: puzzle.id,
    execute: (move) => attempt(move.slice(0, 2), move.slice(2, 4), move[4]),
  });
  function seekReview(index:number){
    premove.clear();
    const next=Math.max(0,Math.min(played.length,index));
    setReviewIndex(next===played.length?null:next);
    setReviewMistake(null);
  }
  const position = reviewIndex ?? played.length;
  useControl("first", () => seekReview(0));
  useControl("last", () => seekReview(played.length));
  useControl('previous',()=>seekReview((reviewIndex ?? played.length)-1));
  useControl('next',()=>seekReview((reviewIndex ?? played.length)+1));
  const themes = useMemo(
    () => [...new Set(puzzles.flatMap((p) => p.themes))].sort(),
    [puzzles],
  );
  const actions = (layout = "") => (
<div className={`puzzle-actions-right ${layout}`}>
            {!done && <Button
              className={daily ? "hint-button" : undefined} aria-label="Hint" title="Hint"
              disabled={done || reviewing || c.turn() !== learner}
              onClick={() => {
                grade(false);
                const m = new Chess(fen).move(puzzle.moves[cursor]);
                if(hint===m.from){
                  setHintArrow({from:m.from,to:m.to,color:hintColor});
                  setMessage("");
                }else{
                  setHint(m.from);
                  setHintArrow(null);
                  setMessage("Try moving the highlighted piece.");
                }
              }}
            >
              <Lightbulb size={17} />
              <span className="puzzle-action-label">Hint</span>
            </Button>}
            {(!daily || done) && <Button
              className={daily ? undefined : done ? "puzzle-next-button" : "puzzle-skip-button"}
              aria-label={daily ? "Replay" : done ? "Next puzzle" : "Skip"}
              title={daily ? "Replay" : done ? "Next puzzle" : "Skip"}
              onClick={() => {
                if (daily) {
                  load(puzzle);
                } else {
                  if (!done) grade(false);
                  load(choose(puzzle.id));
                }
              }}
            >
              {daily ? <RotateCcw size={16} /> : !done ? <ArrowRight size={16} /> : null}{" "}
              <span className="puzzle-action-label">{daily ? "Replay" : done ? "Next puzzle" : "Skip"}</span>
            </Button>}
          </div>
  );
  const feedback = (
    <div className="puzzle-feedback" role="status">
      {reviewing ? reviewMistake && "Try another move." : message}
    </div>
  );
  const modes = (
    <>
      <Button className="secondary" onClick={() => navigate("puzzles", daily ? "" : "daily")}>
        <Calendar size={16} />
        {daily ? "Adaptive practice" : "Daily puzzle"}
      </Button>
      <Button className="secondary" onClick={() => navigate("puzzles", "eval")}>
        Guess the eval
      </Button>
    </>
  );
  return (
    <>
      <PageTitle title={daily ? "Daily puzzle" : "Puzzles"}>
        {daily ? modes : undefined}
      </PageTitle>
      <div
        className={`chess-layout puzzle-layout ${daily ? "daily-puzzle-layout" : ""}`}
        ref={layoutRef}
        style={
          {
            "--puzzle-rating-offset": `${ratingOffset}px`,
          } as React.CSSProperties
        }
      >
        <div className="board-column">
          <div className="puzzle-board-area">
          <div
            ref={puzzleBoardRef}
            data-puzzle-id={puzzle.id}
            className={`puzzle-board ${(reviewing ? reviewMistake : wrong) ? "wrong" : ""} ${done && !reviewing ? "solved" : ""}`}
          >
            <Board
              fen={reviewFen ?? premove.preview}
              evaluation={evaluation}
              materialFen={reviewFen ?? fen}
              onCancelPremoves={premove.cancelOnRightClick}
              premoveHighlights={reviewing ? undefined : premove.highlights}
              legalMoves={reviewing || c.turn() === learner ? undefined : premove.options}
              onMove={(from, to, promotion) =>
                reviewing || c.turn() === learner
                  ? attempt(from, to, promotion)
                  : premove.enqueue(from + to + (promotion || ""))
              }
              disabled={reviewing ? !canTryReviewMove : done || (c.turn() !== learner && !appearance.premoves)}
              flipped={learner === "b"}
              hint={reviewing ? "" : hint}
              guides={!reviewing && hintArrow?[hintArrow]:[]}
            />
          </div>
          </div>
          <div className="board-navigation analysis-navigation puzzle-navigation" role="group" aria-label="Puzzle move navigation">
            <IconButton label="First puzzle position" disabled={!position} onClick={() => seekReview(0)}>
              <ChevronsLeft size={18} />
            </IconButton>
            <IconButton label="Previous puzzle move" disabled={!position} onClick={() => seekReview(position - 1)}>
              <ChevronLeft size={20} />
            </IconButton>
            <span>{position} / {played.length}</span>
            <IconButton label="Next puzzle move" disabled={!reviewing} onClick={() => seekReview(position + 1)}>
              <ChevronRight size={20} />
            </IconButton>
            <IconButton label="Last puzzle position" disabled={!reviewing} onClick={() => seekReview(played.length)}>
              <ChevronsRight size={18} />
            </IconButton>
          </div>
          <PremoveQueue
            moves={premove.queue}
            undo={() => premove.setQueue((q) => q.slice(0, -1))}
            clear={premove.clear}
          />
          {!daily && actions("puzzle-actions-mobile")}
          {!daily && feedback}

        </div>
        <aside className="side-panels puzzle-sidebar" aria-label="Puzzle tools">
          {daily && (
            <div className="daily-controls">
              <Card className="daily-streak-card">
                <DailyStreak date={date} />
              </Card>
              <div className="daily-tools">
                {actions()}
                {feedback}
              </div>
            </div>
          )}
          {!daily && (
            <Card className="puzzle-rating-card">
              <span className="sr-only">Puzzle rating</span>
              <strong className="puzzle-rating">{Math.round(library.progress.rating)}</strong>
            </Card>
          )}
          {!daily && (
            <Card className="puzzle-practice-card">
              <div className="puzzle-practice-heading">
                <h2>Practice</h2>
              </div>
              <PuzzleThemePicker value={theme} themes={themes} onChange={value => {
                setTheme(value);
                const choices = value === "All themes" ? puzzles : puzzles.filter(p => p.themes.includes(value));
                if (!done) grade(false);
                load(choose(puzzle.id, choices));
              }} />
            </Card>
          )}
          {displayedMistake && <PuzzleMistake position={displayedMistake} />}
          {!daily && played.length > 0 && (
            <Card>
              <div className="puzzle-moves" role="group" aria-label="Played moves">
                <h3>Moves</h3>
                <div className="move-chips">
                  {played.map((move, index) => (
                    <button key={index} type="button" aria-label={`Go to move ${index + 1}, ${move}`}
                      aria-current={(reviewIndex ?? played.length) === index + 1 ? "step" : undefined}
                      onClick={() => seekReview(index + 1)}>{move}</button>
                  ))}
                </div>
              </div>
            </Card>
          )}
          {daily ? navigation.visible("puzzle_chat") && <PuzzleChat key={`${date}/${puzzle.id}`} puzzleKey={`${date}/${puzzle.id}`} /> : actions("puzzle-actions-desktop")}
          {!daily && <nav className="puzzle-modes" aria-label="Puzzle modes">{modes}</nav>}
        </aside>
      </div>
    </>
  );
}
