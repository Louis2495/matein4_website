import { variationMovetext } from "../../lib/repertoire";
import { resolvePlayColor } from "../../lib/playColor";
import { useLessonViewport } from "../../lib/useLessonViewport";
import { groupByOpening, openingFamily } from "../../lib/openingFamilies";
import { usePremoves } from "../../lib/usePremoves";
import PremoveQueue from "../../components/PremoveQueue";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Chess } from "chess.js";
import {
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Check,
  Save,
  RotateCcw,
  Play,
  Square,
} from "lucide-react";
import { useApp } from "../../lib/context";
import { useData, initialFen, uid, download } from "../../lib/store";
import { useEngine, useSettledEvaluation, scoreLabel, sanLine } from "../../lib/engine";
import { useControl } from "../../lib/controls";
import { positionKey, type OpeningPositionMatch } from "../../lib/openingPositionSearch";
import type { Opening } from "../../lib/types";
import { Board } from "../../components/Board";
import {
  ChoiceSelect,
  Card,
  Button,
  Field,
  Toggle,
  Loading,
  IconButton,
  Modal,
} from "../../components/UI";
type Guide = {
  id: string;
  family: string;
  idea: string;
  structure: string;
  white: string[];
  black: string[];
  breaks: string[];
  avoid: string;
  quiz: {
    question: string;
    answers: string[];
    correct: number;
    explanation: string;
  };
  lines: { name: string; moves: string[] }[];
};
type Workbook = {
  family: string;
  title: string;
  summary: string;
  question: string;
  moves: string[];
  notes: { ply: number; san: string; text: string }[];
  challenge: number;
  answers: { uci: string; san: string }[];
};
export default function Openings({
  mode,
  query = "",
  position = "",
  selectedId,
  sectionTabs,
}: {
  mode: "train" | "lesson";
  query?: string;
  position?: string;
  selectedId?: string;
  sectionTabs?: ReactNode;
}) {
  const { data: lessons, error } = useData<Opening[]>("lessons"),
    { data: all, error: allError } = useData<Opening[]>("openings"),
    { data: guides } = useData<Guide[]>("opening-guides"),
    { data: workbooks, error: workbookError } =
      useData<Workbook[]>("opening-workbooks");
  if (
    !lessons ||
    !guides ||
    !workbooks ||
    (selectedId && !lessons.some((l) => l.id === selectedId) && !all)
  )
    return <>{sectionTabs}<Loading error={error || allError || workbookError} /></>;
  return (
    <LessonWorkspace
      lessons={lessons}
      all={all || lessons}
      guides={guides}
      workbooks={workbooks}
      mode={mode}
      query={query}
      position={position}
      selectedId={selectedId}
      sectionTabs={sectionTabs}
    />
  );
}
function LessonWorkspace({
  lessons,
  all,
  guides,
  workbooks,
  mode,
  query,
  position,
  selectedId,
  sectionTabs,
}: {
  lessons: Opening[];
  all: Opening[];
  guides: Guide[];
  workbooks: Workbook[];
  mode: "train" | "lesson";
  query: string;
  position: string;
  selectedId?: string;
  sectionTabs?: ReactNode;
}) {
  const { library, setLibrary, notify, appearance, navigate } = useApp();
  const layout = useLessonViewport();
  const [search, setSearch] = useState(query),
    [familyFilter, setFamilyFilter] = useState(""),
    [selected, setSelected] = useState(
      lessons.find((l) => l.id === selectedId) ||
        all.find((l) => l.id === selectedId) ||
        lessons[0],
    ),
    [catalog, setCatalog] = useState(!!(query || position)),
    [branch, setBranch] = useState(0),
    [step, setStep] = useState(0),
    [practice, setPractice] = useState(mode === "train"),
    [side, setSide] = useState<"w" | "b">("w"),
    [hint, setHint] = useState(false),
    [message, setMessage] = useState(""),
    [perfect, setPerfect] = useState(true),
    [limit, setLimit] = useState(80),
    [saving, setSaving] = useState(false),
    [name, setName] = useState(""),
    [info, setInfo] = useState("Study"),
    [decisionActive, setDecisionActive] = useState(false),
    [answer, setAnswer] = useState<number | null>(null),
    [autoplay, setAutoplay] = useState(false);
  const [positionQuery, setPositionQuery] = useState(position);
  const [positionFen, setPositionFen] = useState(position);
  const [positionError, setPositionError] = useState("");
  const [positionMatches, setPositionMatches] = useState<Map<string, OpeningPositionMatch> | null>(null);
  const [nextMoveFilter, setNextMoveFilter] = useState<string | null>(null);
  function searchPosition(value: string) {
    try {
      const input = value.trim();
      let board: Chess;
      try {
        board = new Chess(input);
      } catch {
        board = new Chess();
        board.loadPgn(input);
        if (!board.history().length) throw new Error("No moves to search");
      }
      const next = board.fen();
      if (positionKey(next) !== positionKey(positionFen)) {
        setPositionMatches(null);
        setPositionFen(next);
        setNextMoveFilter(null);
      }
      setPositionError("");
      setLimit(80);
    } catch {
      setPositionError("Enter a valid FEN or a legal move sequence.");
    }
  }
  const family = openingFamily(selected.name),
    guide =
      guides.find((g) => g.family === family) ||
      guides.find((g) => selected.name.startsWith(g.family))!;
  const workbook = workbooks.find((w) => w.family === guide?.family);
  const lines = useMemo<{ name: string; moves: string[]; continuation?: Opening["continuation"]; id?: string }[]>(
    () => [
      {
        name: selected.name.includes("Core plans")
          ? "Main line"
          : selected.name.split(":").slice(1).join(":") || "Selected line",
        moves: selected.moves,
        continuation: selected.continuation,
      },
      ...(guide?.lines || []).filter(
        (l) => l.moves.join(" ") !== selected.moves.join(" "),
      ),
      ...lessons
        .filter(line => line.continuation && line.id !== selected.id && openingFamily(line.name) === family)
        .map(line => ({ name: line.name.split(": ").slice(1).join(": "), moves: line.moves, continuation: line.continuation, id: line.id })),
      ...(workbook
        ? [{ name: "Study: " + workbook.title, moves: workbook.moves }]
        : []),
    ],
    [family, guide, lessons, selected, workbook],
  );
  const lessonId = lines[branch]?.id ?? selected.id;
  const moves = lines[branch]?.moves || selected.moves,
    c = new Chess();
  let currentMove: ReturnType<Chess["move"]> | undefined;
  for (const m of moves.slice(0, step)) currentMove = c.move(m);
  const fen = c.fen(),
    expected = step < moves.length ? new Chess(fen).move(moves[step]) : null;
  const training = mode === "train";
  const trainingPgn = useMemo(() => training
    ? variationMovetext(initialFen, [moves, ...lines.filter((_, index) => index !== branch).map(line => line.moves)])
    : "", [training, moves, lines, branch]);
  const engine = useEngine(fen, training, 3);
  const evaluation = useSettledEvaluation(fen, engine.lines[0]) ?? engine.lines[0];
  const catalogLines = useMemo(() => {
    const lessonIds = new Set(lessons.map(line => line.id));
    return [...lessons, ...all.filter(line => !lessonIds.has(line.id))];
  }, [all, lessons]);
  const families = useMemo(() => [...new Set(catalogLines.map(line => openingFamily(line.name)))].sort(), [catalogLines]);
  useEffect(() => {
    if (!catalog || !positionFen) return;
    const worker = new Worker(new URL("../../lib/openingPositionSearch.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<OpeningPositionMatch[]>) => {
      setPositionMatches(new Map(data.map(match => [match.id, match])));
      worker.terminate();
    };
    worker.onerror = () => {
      setPositionError("The position search could not finish.");
      setPositionMatches(new Map());
      worker.terminate();
    };
    worker.postMessage({ fen: positionFen, openings: catalogLines });
    return () => worker.terminate();
  }, [catalog, catalogLines, positionFen]);
  const candidates = useMemo(() => {
    const term = search.trim().toLowerCase();
    const source = term || positionFen || familyFilter ? catalogLines : lessons;
    return source.filter(line =>
      (!positionFen || positionMatches?.has(line.id)) &&
      (!familyFilter || openingFamily(line.name) === familyFilter) &&
      (!term || `${line.name} ${line.eco}`.toLowerCase().includes(term)));
  }, [catalogLines, lessons, search, familyFilter, positionFen, positionMatches]);
  const openingGroups = useMemo(() => {
    if (!positionFen || !positionMatches) return groupByOpening(candidates, opening => openingFamily(opening.name));
    const depth = (line: Opening) => line.moves.length - (positionMatches.get(line.id)?.ply ?? 0);
    const deepestFirst = [...candidates].sort((a, b) => depth(b) - depth(a) || a.name.localeCompare(b.name));
    return groupByOpening(deepestFirst, opening => positionMatches.get(opening.id)?.next ?? "")
      .sort((a, b) => Number(!a.family) - Number(!b.family) || depth(b.lines[0]) - depth(a.lines[0]));
  }, [candidates, positionFen, positionMatches]);
  const filteredGroups = openingGroups.filter(group => !positionFen || nextMoveFilter === null || group.family === nextMoveFilter);
  const filteredCount = filteredGroups.reduce((count, group) => count + group.lines.length, 0);
  let remaining = limit;
  const visibleGroups = filteredGroups.flatMap(group => {
    const lines = group.lines.slice(0, remaining);
    remaining -= lines.length;
    return lines.length ? [{ family: group.family, lines }] : [];
  });
  function studyPosition(ply: number, decision = false) {
    const index = lines.findIndex(
      (l) => l.name === "Study: " + workbook?.title,
    );
    if (index < 0) return;
    setBranch(index);
    setStep(ply);
    setCatalog(false);
    setPractice(false);
    setAutoplay(false);
    setDecisionActive(decision);
    setMessage("");
    setHint(false);
    setInfo(decision ? "Decisions" : "Study");
  }
  function show(n: number) {
    setStep(Math.max(0, Math.min(moves.length, n)));
    setHint(false);
    setMessage("");
    setDecisionActive(false);
  }
  useEffect(() => {
    if (step !== moves.length) return;
    setAutoplay(false);
    setLibrary((l) => ({
      ...l,
      progress: {
        ...l.progress,
        learned: [...new Set([...l.progress.learned, lessonId])],
        mastered:
          practice && perfect
            ? [
                ...new Set([
                  ...(l.progress.mastered || []),
                  lessonId + ":" + branch,
                ]),
              ]
            : l.progress.mastered || [],
      },
    }));
  }, [step]);
  useEffect(() => {
    if (!practice || c.turn() === side || !expected) return;
    const t = setTimeout(() => show(step + 1), 500);
    return () => clearTimeout(t);
  }, [step, selected, practice, side, branch]);
  useEffect(() => {
    if (!autoplay || practice || !expected) return;
    const t = setTimeout(() => show(step + 1), 1500);
    return () => clearTimeout(t);
  }, [autoplay, practice, step, branch]);
  useControl("next", () => {
    if (!practice) show(step + 1);
  });
  useControl("previous", () => show(step - 1));
  useControl("first", () => show(0));
  useControl("last", () => {
    if (!practice) show(moves.length);
  });
  useControl("autoplay", () => {
    if (!practice) setAutoplay((v) => !v);
  });
  function choose(o: Opening, ply = 0) {
    setSelected(o);
    if (training) setPractice(true);
    setBranch(0);
    setStep(ply);
    setHint(false);
    setMessage("");
    setDecisionActive(false);
    setPerfect(true);
    setAnswer(null);
    setInfo("Study");
    setCatalog(false);
    setAutoplay(false);
  }
  function play(from: string, to: string, promotion?: string) {
    try {
      const m = new Chess(fen).move({ from, to, promotion: promotion || "q" });
      if (decisionActive && workbook) {
        if (m.from + m.to + (m.promotion || "") !== workbook.answers[0].uci) {
          setMessage(
            "That is legal, but this exercise asks for a different plan. " +
              workbook.question,
          );
          return;
        }
        show(step + 1);
        setMessage(
          "Correct. " +
            workbook.notes.find((n) => n.ply === workbook.challenge + 1)?.text,
        );
        return;
      }
      if (m.from + m.to + (m.promotion || "") !== moves[step]) {
        setPerfect(false);
        setMessage("Try another move, or use Hint.");
        return;
      }
      show(step + 1);
    } catch {}
  }
  const premove = usePremoves({
    fen,
    side,
    legal: c
      .moves({ verbose: true })
      .map((m) => m.from + m.to + (m.promotion || "")),
    active: practice && !!expected && !decisionActive,
    identity: selected.id + ":" + branch,
    execute: (move) => play(move.slice(0, 2), move.slice(2, 4), move[4]),
  });
  const activeContinuation = lines[branch]?.continuation;
  const matchesWorkbook = workbook &&
    moves.slice(0, step).every((move, index) => move === workbook.moves[index]);
  const currentNote = currentMove &&
    (activeContinuation?.notes.find(note => note.ply === step)?.text ||
      (matchesWorkbook ? workbook.notes.find(note => note.ply === step)?.text : undefined) ||
      moveNote(new Chess(currentMove.before), currentMove, guide));
  const lessonNote =
    workbook &&
    moves.slice(0, step + 1).every((m, i) => m === workbook.moves[i])
      ? workbook.notes.find((n) => n.ply === step + 1)?.text
      : undefined;
  const explanation =
    activeContinuation?.notes.find(note => note.ply === step + 1)?.text || lessonNote || (expected ? moveNote(c, expected, guide) : guide?.structure);
  const shift = selected.id.length % 3,
    answers =
      guide?.quiz.answers.map((_, i) => guide.quiz.answers[(i + shift) % 3]) ||
      [];
  const lineActions = (
    <>
      <Button
        className={training ? "secondary" : "text-button"} aria-label="Save to repertoire" title="Save to repertoire"
        onClick={() => {
          setName(selected.name);
          setSaving(true);
        }}
      >
        <Save size={15} />
        <span>{training ? "Save" : "Save to repertoire"}</span>
      </Button>
      <Button className={training ? "secondary" : "text-button"} aria-label="Download line PGN" title="Download line PGN" onClick={() => {
        const board = new Chess();
        board.setHeader("Event", branch === 0 ? selected.name : `${family}: ${lines[branch].name}`);
        if (branch === 0) board.setHeader("ECO", selected.eco);
        if (activeContinuation) board.setComment(activeContinuation.summary);
        const notes = new Map(activeContinuation?.notes.map(note => [note.ply, note.text]));
        moves.forEach((move, index) => {
          board.move(move);
          const note = notes.get(index + 1);
          if (note) board.setComment(note);
        });
        download(`${selected.id}.pgn`, board.pgn(), "application/x-chess-pgn");
      }}>
        <Download size={15} />
        <span>{training ? "Download" : "Download line PGN"}</span>
      </Button>
    </>
  );
  const navigation = (
    <div className="lesson-step-controls lesson-playback-panel" role="group" aria-label="Lesson playback">
      <IconButton
        label="Restart lesson"
        onClick={() => {
          show(0);
          setPerfect(true);
        }}
      >
        <RotateCcw size={17} />
      </IconButton>
      <Button
        className="secondary"
        disabled={!step}
        onClick={() => show(step - 1)}
      >
        <ChevronLeft size={16} />
        Back
      </Button>
      {practice ? (
        <Button
          disabled={!expected}
          onClick={() => {
            setHint(true);
            setPerfect(false);
          }}
        >
          <Lightbulb size={16} />
          Hint
        </Button>
      ) : (
        <Button disabled={!expected} onClick={() => show(step + 1)}>
          Next
          <ChevronRight size={16} />
        </Button>
      )}
      {!practice && (
        <IconButton
          label={autoplay ? "Stop lesson" : "Play lesson"}
          onClick={() => setAutoplay((v) => !v)}
        >
          {autoplay ? <Square size={16} /> : <Play size={16} />}
        </IconButton>
      )}
    </div>
  );
  return (
    <>
      <div
        ref={layout}
        className={`viewport-lesson lesson-workspace${training ? " opening-training" : ""}`}
      >
        <div className="lesson-sidebar opening-lesson-panels">
          {sectionTabs}
          {training && <Card className="opening-training-engine" aria-label="Stockfish analysis">
            <div className="card-heading">
              <h3>Stockfish</h3>
              <strong aria-label="Evaluation value">{scoreLabel(evaluation)}</strong>
            </div>
            {engine.error ? <p className="caption" role="status">{engine.error}</p> :
              <ol aria-label="Top engine lines">
                {[0, 1, 2].map(index => {
                  const line = engine.lines[index];
                  return <li key={index}>
                    <strong>{scoreLabel(line)}</strong>
                    <span>{line ? sanLine(fen, line.moves.slice(0, 8)) : "—"}</span>
                  </li>;
                })}
              </ol>}
          </Card>}
          <div className="lesson-variation-panel">
            <Field label="Lesson variation">
              <ChoiceSelect
                  value={branch}
                  onChange={(e) => {
                    setDecisionActive(false);
                    setBranch(+e.target.value);
                    if (training) {
                      setPractice(true);
                      setAutoplay(false);
                    }
                    setStep(0);
                    setHint(false);
                    setPerfect(true);
                    setMessage("");
                  }}
                >
                  {lines.map((l, i) => (
                    <option key={i} value={i}>
                      {l.name}
                    </option>
                  ))}
              </ChoiceSelect>
            </Field>
          </div>
          {training && <>
            <div role="group" aria-label="Train as" className="training-side segmented-control">
              {(["w", "b"] as const).map(color => (
                <button key={color} aria-pressed={practice && side === color} onClick={() => {
                  if (practice && side === color) return;
                  setSide(color);
                  setPractice(true);
                  setAutoplay(false);
                  setPerfect(true);
                  show(0);
                }}>
                  {color === "w" ? "White" : "Black"}
                </button>
              ))}
            </div>
            {message && <p className="feedback" role="status">{message}</p>}
            {hint && <p role="status">{expected?.san} · {explanation}</p>}
            {!expected && <strong role="status">Line complete</strong>}
            <Card className="training-pgn" aria-label="Opening PGN">
              <h3>PGN</h3>
              <div tabIndex={0} key={selected.id + ":" + branch}>{trainingPgn} *</div>
            </Card>
          </>}
          <Card className="lesson-desk">
            {!training && <div className="lesson-next">
              <span className="eyebrow">
                {Math.ceil(step / 2)} / {Math.ceil(moves.length / 2)}
              </span>
              <h3>
                {expected
                  ? practice && !hint
                    ? "Play the next move"
                    : `Next: ${expected.san}`
                  : "Line complete"}
              </h3>
              {(hint || (!practice && info !== "Study")) && <p>{explanation}</p>}
              {message && (
                <p className="feedback" role="status">
                  {message}
                </p>
              )}
            </div>}
            <div className={training ? "training-tabs segmented-control" : "segmented"} role="group" aria-label="Lesson notes sections">
              {["Study", "Plan", "Structure", "Decisions", "Review"].map(
                (v) => (
                  <button
                    key={v}
                    aria-pressed={info === v}
                    className={info === v ? "active" : ""}
                    onClick={() => setInfo(v)}
                  >
                    {v}
                  </button>
                ),
              )}
            </div>
            <div
              className="lesson-info-scroll"
              tabIndex={0}
              aria-label="Lesson notes"
            >
              {info === "Study" ? (
                <div className="opening-study" aria-live="polite">
                  {currentMove ? <>
                    <h3>{Math.ceil(step / 2)}{currentMove.color === "w" ? "." : "…"} {currentMove.san}</h3>
                    <p>{currentNote}</p>
                  </> : <p>{activeContinuation?.summary ?? "Play the first move to see its explanation."}</p>}
                  {!training && <Button className="secondary" onClick={() => navigate("analysis", "fen:" + fen)}>
                    Analyze position
                  </Button>}
                </div>
              ) : guide ? (
                info === "Decisions" && workbook ? (
                  <div className="opening-decision">
                    <h3>{workbook.question}</h3>
                    <p className="caption">
                      Find the move that fits this lesson’s plan.
                    </p>
                    <Button
                      onClick={() => studyPosition(workbook.challenge, true)}
                    >
                      Try the position
                    </Button>
                    {lines[branch].name === "Study: " + workbook.title && (
                      <>
                        <div className="lesson-quiz">
                          {[...workbook.answers]
                            .sort((a, b) => a.san.localeCompare(b.san))
                            .map((a) => (
                              <button
                                key={a.uci}
                                disabled={!decisionActive}
                                onClick={() =>
                                  play(
                                    a.uci.slice(0, 2),
                                    a.uci.slice(2, 4),
                                    a.uci[4],
                                  )
                                }
                              >
                                {a.san}
                              </button>
                            ))}
                        </div>
                        {decisionActive && (
                          <Button
                            className="text-button"
                            onClick={() => {
                              studyPosition(workbook.challenge + 1);
                              setInfo("Decisions");
                              setMessage(
                                workbook.notes.find(
                                  (n) => n.ply === workbook.challenge + 1,
                                )?.text || "",
                              );
                            }}
                          >
                            Show answer
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                ) : info === "Plan" ? (
                  <>
                    <p>{guide.idea}</p>
                    <h3>White’s plan</h3>
                    <ul>
                      {guide.white.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                    <h3>Black’s plan</h3>
                    <ul>
                      {guide.black.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </>
                ) : info === "Structure" ? (
                  <>
                    <p>{guide.structure}</p>
                    <h3>Pawn breaks</h3>
                    <div className="button-row">
                      {guide.breaks.map((s) => (
                        <span className="pill" key={s}>
                          {s}
                        </span>
                      ))}
                    </div>
                    <h3>Watch for</h3>
                    <p>{guide.avoid}</p>
                  </>
                ) : (
                  <>
                    <h3>{guide.quiz.question}</h3>
                    <div className="lesson-quiz">
                      {answers.map((a, i) => (
                        <button
                          key={a}
                          className={answer === i ? "selected" : ""}
                          onClick={() => setAnswer(i)}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                    {answer !== null && (
                      <p role="status">
                        {answers[answer] ===
                        guide.quiz.answers[guide.quiz.correct]
                          ? "Correct. "
                          : "Try again. "}
                        {guide.quiz.explanation}
                      </p>
                    )}
                  </>
                )
              ) : (
                <p>
                  Compare development, central pawn breaks and king safety in
                  this position.
                </p>
              )}
            </div>
            {!training && <div className="lesson-practice-tools">
              <Toggle
                label="Practice moves"
                checked={practice}
                onChange={(v) => {
                  setPractice(v);
                  show(0);
                  setPerfect(true);
                  setAutoplay(false);
                }}
              />
              {practice && (
                <Field label="Train as">
                  <ChoiceSelect
                    value={side}
                    onChange={(e) => {
                      setSide(resolvePlayColor(e.target.value));
                      show(0);
                      setPerfect(true);
                    }}
                  >
                    <option value="w">White</option>
                    <option value="b">Black</option>
                    <option value="random">Random</option>
                  </ChoiceSelect>
                </Field>
              )}
              {lineActions}
            </div>}
          </Card>
        </div>
        <div className="lesson-board-area">
          <div className="card-heading">
            <h2 title={selected.name}>{selected.name}</h2>
            {training && lineActions}
            <Button className="secondary" aria-haspopup="dialog" onClick={() => setCatalog(true)}>
              <Search size={15} /> Browse openings
            </Button>
          </div>
          <PremoveQueue
            moves={premove.queue}
            undo={() => premove.setQueue((q) => q.slice(0, -1))}
            clear={premove.clear}
          />
          <div className="lesson-board-slot">
            <Board moveNavigation
              fen={premove.preview}
              materialFen={fen}
              evaluation={training ? {
                label: scoreLabel(evaluation),
                whitePercent: 50 + Math.tanh((evaluation?.score ?? 0) / 450) * 46,
              } : undefined}
              onCancelPremoves={premove.cancelOnRightClick}
              premoveHighlights={premove.highlights}
              legalMoves={
                practice && c.turn() !== side ? premove.options : undefined
              }
              onMove={(from, to, promotion) =>
                practice && c.turn() !== side
                  ? premove.enqueue(from + to + (promotion || ""))
                  : play(from, to, promotion)
              }
              disabled={
                !decisionActive &&
                (!practice ||
                  !expected ||
                  (c.turn() !== side && !appearance.premoves))
              }
              flipped={
                !practice && info === "Decisions" && workbook
                  ? (() => {
                      const b = new Chess();
                      workbook.moves
                        .slice(0, workbook.challenge)
                        .forEach((m) => b.move(m));
                      return b.turn() === "b";
                    })()
                  : practice
                    ? side === "b"
                    : false
              }
              highlights={
                step
                  ? [moves[step - 1].slice(0, 2), moves[step - 1].slice(2, 4)]
                  : []
              }
              hint={hint ? expected?.from : undefined}
            />
          </div>
          {navigation}
        </div>
      </div>
      {catalog && (
        <Modal title="Browse openings" wide onClose={() => setCatalog(false)}>
          <Card className="opening-list">
            <div className="search-field">
              <Search size={16} />
              <input
                aria-label="Search openings"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLimit(80);
                }}
                placeholder="Name or ECO code"
              />
            </div>
            <Field label="Opening family">
              <select value={familyFilter} onChange={event => { setFamilyFilter(event.target.value); setLimit(80); }}>
                <option value="">All openings</option>
                {families.map(family => <option key={family}>{family}</option>)}
              </select>
            </Field>
            <form className="opening-position-search" onSubmit={event => {
              event.preventDefault();
              searchPosition(positionQuery);
            }}>
              <Field label="Find by position">
                <textarea rows={2} value={positionQuery} onChange={event => setPositionQuery(event.target.value)}
                  placeholder="Paste a FEN or moves such as 1.e4 c5" required />
              </Field>
              <div className="button-row">
                <Button type="submit">Find lines</Button>
                <Button type="button" className="secondary" onClick={() => {
                  setPositionQuery(fen);
                  searchPosition(fen);
                }}>Use board position</Button>
                {(positionFen || positionError) && <Button type="button" className="text-button" onClick={() => {
                  setPositionFen("");
                  setPositionQuery("");
                  setPositionError("");
                  setPositionMatches(null);
                  setNextMoveFilter(null);
                  setLimit(80);
                }}>Clear position</Button>}
              </div>
              {positionError && <p role="alert" className="feedback">{positionError}</p>}
            </form>
            {positionFen && openingGroups.length > 0 && (
              <Field label="Next move">
                <select value={nextMoveFilter === null ? "*" : nextMoveFilter} onChange={event => {
                  setNextMoveFilter(event.target.value === "*" ? null : event.target.value);
                  setLimit(80);
                }}>
                  <option value="*">All candidate moves</option>
                  {openingGroups.map(group => (
                    <option key={group.family} value={group.family}>
                      {group.family || "Line ends here"} ({group.lines.length})
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <div className="list-summary" role="status">
              {positionFen && !positionMatches
                ? "Searching positions…"
                : search || familyFilter || positionFen
                ? `${filteredCount} ${filteredCount === 1 ? "line" : "lines"}`
                : `${candidates.length} lessons`}
            </div>
            <div className="scroll-list">
              {visibleGroups.map(({ family, lines }) => (
                <section className="opening-family" key={family} aria-label={positionFen ? family ? `Next: ${family}` : "Lines ending here" : family}>
                  <h3>{positionFen ? family ? `Next: ${family}` : "Lines ending here" : family}</h3>
                  {lines.map((o) => {
                    const match = positionFen ? positionMatches?.get(o.id) : undefined;
                    const detail = match
                      ? (match.next ? `Next: ${match.next} · ${o.moves.length - match.ply} plies to study` : "Line ends here")
                      : `${Math.ceil(o.moves.length / 2)} moves`;
                    return (
                      <button
                        className={`opening-row ${selected.id === o.id ? "active" : ""}`}
                        key={o.id}
                        onClick={() => choose(o, match?.ply)}
                      >
                        <span className="eco">{o.eco}</span>
                        <span>{o.name}<small>{detail}</small></span>
                        {library.progress.learned.includes(o.id) && <Check size={15} />}
                      </button>
                    );
                  })}
                </section>
              ))}
              {filteredCount > limit && (
                <Button
                  className="secondary"
                  onClick={() => setLimit(limit + 80)}
                >
                  Show more
                </Button>
              )}
            </div>
          </Card>
        </Modal>
      )}
      {saving && (
        <Modal title="Save repertoire line" onClose={() => setSaving(false)}>
          <Field label="Name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
            />
          </Field>
          <Field label="Train as">
            <ChoiceSelect
              value={side}
              onChange={(e) => setSide(resolvePlayColor(e.target.value))}
            >
              <option value="w">White</option>
              <option value="b">Black</option>
              <option value="random">Random</option>
            </ChoiceSelect>
          </Field>
          <Button
            disabled={!name.trim()}
            onClick={() => {
              setLibrary((l) => ({
                ...l,
                repertoire: [
                  ...l.repertoire,
                  {
                    id: uid(),
                    name: name.trim(),
                    side,
                    initial: initialFen,
                    moves,
                  },
                ],
              }));
              notify("Line added to your repertoire.");
              setSaving(false);
            }}
          >
            Save line
          </Button>
        </Modal>
      )}
    </>
  );
}
function moveNote(c: Chess, m: ReturnType<Chess["move"]>, g?: Guide) {
  const piece = {
      p: "pawn",
      n: "knight",
      b: "bishop",
      r: "rook",
      q: "queen",
      k: "king",
    }[m.piece],
    side = m.color === "w" ? "White" : "Black";
  if (m.san === "O-O" || m.san === "O-O-O")
    return `${side} castles to connect the rooks. Before opening ${g?.breaks[0] || "the center"}, compare which king will be safer.`;
  if (m.captured)
    return `${m.san} exchanges the ${m.captured === "p" ? "pawn" : { n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" }[m.captured as "n"] || "piece"} on ${m.to}. Recount the attackers and defenders before choosing a recapture. ${g?.structure || ""}`;
  if (m.piece === "p") {
    const direction = m.color === "w" ? 1 : -1,
      file = m.to.charCodeAt(0) - 97,
      rank = +m.to[1] + direction;
    const squares = [file - 1, file + 1]
      .filter((f) => f >= 0 && f < 8 && rank >= 1 && rank <= 8)
      .map((f) => "abcdefgh"[f] + rank);
    const specific: Record<string, string> = {
      "w:c3":
        "It prepares d4, but removes c3 as a knight square; Nb1–d2 is the usual alternative.",
      "w:d3":
        "It supports e4 and opens the c1 bishop’s diagonal while keeping central tension.",
      "w:h3":
        "It takes g4 away from an enemy minor piece, at the cost of a tempo before central play.",
      "w:g3":
        "It prepares Bg2 and pressure on the long diagonal; watch the resulting dark-square weaknesses.",
      "b:c6":
        "It supports d5 and controls b5, but blocks the b8 knight’s most natural developing square.",
      "b:d6":
        "It supports e5 or prepares a restrained center; the c8 bishop gains a diagonal.",
      "b:a6":
        "It takes b5 away from White’s minor pieces and may prepare ...b5; central development still matters.",
      "b:g6":
        "It prepares ...Bg7. Keep the long diagonal open enough for the bishop to influence the center.",
    };
    const isBreak = g?.breaks.some(
      (b) => b.replace("...", "").toLowerCase() === m.san.toLowerCase(),
    );
    return `${m.san} controls ${squares.join(" and ")}. ${isBreak ? g?.structure : specific[m.color + ":" + m.san] || "The pawn cannot step back: compare the space gained with the squares left behind."}`;
  }
  const after = new Chess(c.fen());
  after.move(m.san);
  const pressure = after
    .moves({ verbose: true })
    .filter((reply) => reply.to === m.to).length;
  return `${m.san} places the ${piece} on ${m.to}. ${pressure ? "The opponent can challenge this square; check the exchanges before relying on it. " : ""}${(m.color === "w" ? g?.white : g?.black)?.[Math.floor(c.history().length / 6) % 3] || g?.idea || "Compare central control and king safety before the next move."}`;
}
