import { phoneApp } from "../lib/phone";
import { PgnActions } from "../components/PgnActions";
import { useVariationMenu } from "../components/VariationMenu";
import { editLines, locate, forkStart } from "../lib/variations";
import { variationMoves, variationStart } from "../lib/library";
import { EngineLines, EngineArrowToggle } from "../components/EngineLines";
import { visiblePlies } from "../lib/engineNotation";
import { positionInsights } from "../lib/positionInsights";
import { Fragment, useEffect, useMemo, useLayoutEffect, useRef, useState } from "react";
import { Chess, validateFen } from "chess.js";
import { hasMoveHistory, restoreReviewHistory } from "../lib/gameReview";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  SlidersHorizontal,
  Lightbulb,
  Copy,
  Share2,
  Image,
  Save,
  ArrowUpDown,
  RotateCcw,
} from "lucide-react";
import { useApp } from "../lib/context";
import { initialFen, uid, copyText } from "../lib/store";
import { useEngine, useSettledEvaluation, scoreLabel } from "../lib/engine";
import { exportGIF, exportPNG } from "../lib/export";
import type { SavedGame } from "../lib/types";
import { useControl } from "../lib/controls";
import { Board } from "../components/Board";
import PositionEditor from "../components/PositionEditor";
import {
  ChoiceSelect,
  Card,
  Button,
  IconButton,
  Modal,
  Field,
} from "../components/UI";
type Line = {
  name: string;
  initial: string;
  moves: string[];
  notation: string[];
  positions: string[];
};
export default function Analysis() {
  const {library, detail, navigate} = useApp();
  // Restore only on entry. Subsequent edits already live in the board state.
  const [source] = useState<SavedGame | null | false>(() => {
    if (detail.startsWith("fen:")) return null;
    const saved = detail.startsWith("game:")
      ? library.games.find(g => g.id === detail.slice(5)) ||
        (library.activeGame?.id === detail.slice(5) ? library.activeGame : null)
      : library.analysis;
    if (!saved) return null;
    const game = restoreReviewHistory(saved);
    const valid = (fen: string) => typeof fen === "string" && validateFen(fen).ok;
    if (!hasMoveHistory(game) || !valid(game.initial) || !game.positions.every(valid) ||
        (game.branches != null && (!Array.isArray(game.branches) || !game.branches.every(line =>
          line && Array.isArray(line.moves) && Array.isArray(line.notation) && Array.isArray(line.positions)
          && line.positions.length === line.moves.length + 1 && line.positions.every(valid))))) return false;
    return game;
  });
  if (source === false) return <Card>
    <p role="alert">The saved analysis has incomplete moves or an invalid position.</p>
    <Button onClick={() => navigate("analysis", "fen:" + initialFen)}>Start new analysis</Button>
    <Button onClick={() => navigate("library")}>Open Library</Button>
  </Card>;
  return <AnalysisBoard source={source}/>;
}

function AnalysisBoard({source}: {source: SavedGame | null}) {
  const { appearance, setAppearance, library, setLibrary, notify, detail, navigate } = useApp();
  const showInsights = appearance.hideAnalysisInsights === false;
  const [leaveLink, setLeaveLink] = useState(false);
  const [customSetup, setCustomSetup] = useState(!detail.startsWith("fen:") && !!source?.customSetup);
  let defaultFen = initialFen;
  if (detail.startsWith("fen:")) {
    try {
      defaultFen = new Chess(detail.slice(4)).fen();
    } catch {
      defaultFen = initialFen;
    }
  }
  const [initial, setInitial] = useState(
      detail.startsWith("fen:") ? defaultFen : source?.initial || initialFen,
    ),
    [positions, setPositions] = useState(
      detail.startsWith("fen:")
        ? [defaultFen]
        : source?.positions || [defaultFen],
    ),
    [moves, setMoves] = useState<string[]>(
      detail.startsWith("fen:") ? [] : source?.moves || [],
    ),
    [notation, setNotation] = useState<string[]>(
      detail.startsWith("fen:") ? [] : source?.notation || [],
    ),
    [cursor, setCursor] = useState(
      detail.startsWith("fen:") || (!detail && library.analysis?.atStart) ? 0 : (source?.positions.length || 1) - 1,
    ),
    [flipped, setFlipped] = useState(
      () =>
        (detail.startsWith("fen:")
          ? defaultFen
          : source?.positions.at(-1) || defaultFen
        ).split(" ")[1] === "b",
    ),
    [editing, setEditing] = useState(false),
    [branches, setBranches] = useState<Line[]>(detail.startsWith("fen:") ? [] : source?.branches || []),
    [activeBranch, setActiveBranch] = useState(-1),
    [name, setName] = useState(source?.title || "Analysis"),
    [sharing, setSharing] = useState(false),
    [saving, setSaving] = useState(false),
    [notationOpen, setNotationOpen] = useState(true),
    [lineCount, setLineCount] = useState(3),
    [exporting, setExporting] = useState(false);
  // The board follows the selected line. The saved study and notation keep
  // the original main line even while a variation is being explored.
  const selected = branches[activeBranch];
  const path = selected ?? {initial, positions, moves, notation};
  const paths = useMemo(() => [moves, ...branches.map(b => b.moves)], [moves, branches]);
  const currentBranch = locate(paths, path.moves.slice(0, cursor)).index - 1;
  const notationRef = useRef<HTMLDivElement>(null);
  const [followNotation, setFollowNotation] = useState(true);
  useLayoutEffect(() => {
    const list = notationRef.current;
    if (followNotation && list && cursor === 0) {
      list.scrollTop = 0;
      return;
    }
    const current =
      list?.querySelector<HTMLElement>("button.current");
    if (!followNotation || !list || !current) return;
    const revealMove = () => {
      const row = current.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      if (row.top < box.top + 35 || row.bottom > box.bottom)
        list.scrollTop +=
          row.top - box.top - list.clientHeight / 2 + row.height / 2;
    };
    revealMove();
    const observer = new ResizeObserver(revealMove);
    observer.observe(list);
    return () => observer.disconnect();
  }, [cursor, activeBranch, branches, notation.length, followNotation, notationOpen, lineCount]);
  const fen = path.positions[cursor] || path.initial;
  const terminal = useMemo(() => {
    const board = new Chess(fen);
    if (board.isCheckmate()) return { label: "Mate", score: board.turn() === "w" ? -10000 : 10000 };
    if (board.isDraw()) return { label: "Draw", score: 0 };
  }, [fen]);
  const engine = useEngine(fen, !terminal, lineCount, visiblePlies);
  const [preview, setPreview] = useState<{after:string; lan:string} | null>(null);
  const [showArrow, setShowArrow] = useState(false);
  const suggestion = engine.lines[0]?.moves[0] ?? engine.liveLine?.moves[0];
  const highlight = preview?.lan ?? path.moves[cursor - 1];
  useEffect(() => setPreview(null), [fen, activeBranch, lineCount, notationOpen]);
  function previewMove(line: Pick<Line, "positions" | "moves">, ply: number) {
    return {
      onPointerMove: (event: React.PointerEvent) => {
        if (event.pointerType !== "mouse" || event.buttons || !line.positions[ply + 1]) return;
        const after = line.positions[ply + 1], lan = line.moves[ply];
        setPreview(previous => previous?.after === after && previous.lan === lan ? previous : {after, lan});
      },
      onPointerLeave: () => setPreview(null),
      onPointerDown: () => setPreview(null),
    };
  }
  const currentTurn = fen.split(" ")[1];
  const atStart = cursor === 0;
  // Commit variation edits before the updated notation is painted. A reload
  // immediately after clearing a branch must restore the new line.
  useLayoutEffect(() => {
    setLibrary((l) => ({
      ...l,
      analysis: {
        id: "analysis",
        customSetup,
        atStart,
        title: name,
        created: Date.now(),
        initial,
        variant: "chess",
        moves,
        notation,
        positions,
        result: "*",
        human: "w",
        folder: "Studies",
        kind: "study",
        branches,
      },
    }));
  }, [initial, moves, notation, positions, name, branches, atStart, customSetup]);
  // Leave a shared position URL only after the new board has been stored.
  useEffect(() => {
    if (leaveLink) navigate("analysis");
  }, [leaveLink]);
  useControl("next", () =>
    setCursor((n) => Math.min(path.positions.length - 1, n + 1)),
  );
  useControl("previous", () => setCursor((n) => Math.max(0, n - 1)));
  useControl("first", () => setCursor(0));
  useControl("last", () => setCursor(path.positions.length - 1));
  function play(from: string, to: string, promotion?: string) {
    try {
      const ch = new Chess(fen),
        m = ch.move({ from, to, promotion: promotion || "q" });
      const uci = m.from + m.to + (m.promotion || "");
      const prefix = path.moves.slice(0, cursor);
      const follows = (line: string[]) => line[cursor] === uci &&
        prefix.every((move, i) => line[i] === move);
      // Replaying a known continuation selects it without creating a duplicate.
      const lines = [moves, ...branches.map(branch => branch.moves)];
      const existing = path.moves[cursor] === uci ? activeBranch + 1 : lines.findIndex(follows);
      if (existing >= 0) {
        setActiveBranch(existing - 1);
      } else if (cursor === path.moves.length && !selected) {
        setPositions([...positions, ch.fen()]);
        setMoves([...moves, uci]);
        setNotation([...notation, m.san]);
      } else {
        const next = {
          initial: path.initial,
          positions: [...path.positions.slice(0, cursor + 1), ch.fen()],
          moves: [...prefix, uci],
          notation: [...path.notation.slice(0, cursor), m.san],
        };
        if (selected && cursor === selected.moves.length) {
          setBranches(prev => prev.map((line, i) =>
            i === activeBranch ? {...line, ...next} : line));
        } else {
          const name = variationMoves(next.initial, next.notation, cursor)[0];
          setBranches(prev => [...prev, {...next, name}]);
          setActiveBranch(branches.length);
        }
      }
      setCursor(cursor + 1);
      if (appearance.sound) window.dispatchEvent(new Event("chess-move"));
    } catch {}
  }
  function rewind() {
    setPreview(null);
    setFollowNotation(true);
    // Imported positions can start midgame. Only an explicit setup overrides move one.
    if (!customSetup && (initial !== initialFen || positions[0] !== initialFen)) {
      reset(initialFen);
    } else {
      setActiveBranch(-1);
      setCursor(0);
      setFlipped(initial.split(" ")[1] === "b");
    }
    if (detail) setLeaveLink(true);
  }
  function reset(fen: string) {
    lastBarScore.current = 0;
    setInitial(fen);
    setPositions([fen]);
    setFlipped(fen.split(" ")[1] === "b");
    setMoves([]);
    setNotation([]);
    setCursor(0);
    setBranches([]);
    setActiveBranch(-1);
  }
  function pgn() {
    const ch = new Chess(path.initial);
    for (const m of path.moves.slice(0, cursor)) ch.move(m);
    return ch.pgn();
  }
  function save() {
    if (!moves.length) {
      notify("Play at least one move to save a study.");
      return;
    }
    const g: SavedGame = {
      id: uid(),
      customSetup,
      title: name || "Analysis",
      created: Date.now(),
      initial,
      moves: [...moves],
      notation: [...notation],
      positions: [...positions],
      variant: "chess",
      result: "*",
      human: "w",
      folder: "Studies",
      kind: "study",
      branches,
    };
    setLibrary((l) => ({ ...l, games: [g, ...l.games] }));
    setSaving(false);
    notify("Study saved to your library.");
  }
  const [, turn, , , , number] = initial.split(" ");
  const offset = turn === "b" ? 1 : 0;
  const firstMove = Number(number || 1);
  const rowCount = notation.length ? Math.ceil((notation.length + offset) / 2) : 0;
  const branchesByRow = useMemo(() => {
    const rows = new Map<number, {index: number; ply: number}[]>();
    branches.forEach((branch, index) => {
      const ply = variationStart(moves, branch.moves);
      // A longer saved line may continue past the last visible row.
      const row = Math.max(0, Math.min(rowCount - 1, Math.floor((ply + offset) / 2)));
      const entries = rows.get(row) ?? [];
      entries.push({index, ply: forkStart(paths, index + 1)});
      rows.set(row, entries);
    });
    return rows;
  }, [branches, moves, paths, offset, rowCount]);

  function selectMove(index: number, ply: number) {
    setActiveBranch(index);
    setCursor(ply + 1);
    setFollowNotation(true);
  }

  const variationMenu = useVariationMenu((target, action, branch) => {
    const promoting = action === "main" || action === "promote";
    const lines = editLines([{moves, notation, positions}, ...branches], promoting ? branch : target, action);
    const [main, ...alternates] = lines;
    const position = promoting ? target : path.moves.slice(0, cursor);
    const next = locate(lines.map(line => line.moves), position);
    setMoves(main.moves);
    setPositions(main.positions);
    setNotation(main.notation);
    setBranches(alternates.map(line => {
      const start = variationStart(main.moves, line.moves);
      return {...line, initial, name: variationMoves(initial, line.notation, start)[0]};
    }));
    setActiveBranch(next.index - 1);
    setCursor(next.ply);
    setFollowNotation(true);
  });

  const bestLine = engine.lines[0];
  const insights = useMemo(() => showInsights ? positionInsights(fen, bestLine) : [], [showInsights, fen, bestLine]);
  const settledEvaluation = useSettledEvaluation(fen, engine.liveLine);
  // Keep the bar steady while the new position has only shallow lines.
  // The numeric readout still belongs exclusively to the current position.
  const lastBarScore = useRef(0);
  const currentScore = terminal?.score ?? settledEvaluation?.score;
  useLayoutEffect(() => {
    if (currentScore !== undefined) lastBarScore.current = currentScore;
  }, [currentScore]);
  const white = currentScore ?? lastBarScore.current;
  const evaluationLabel = terminal?.label ?? scoreLabel(settledEvaluation);
  return (
    <>
      <div className="chess-layout analysis-layout">
        <div className="board-column">
          <div className="board-with-eval" onPointerEnter={() => setPreview(null)}>
            <div
              className="eval-meter"
              style={{ justifyContent: flipped ? "flex-start" : "flex-end" }}
              role="img"
              aria-label={`Evaluation ${evaluationLabel}`}
            >
              <div style={{ height: `${50 + Math.tanh(white / 450) * 46}%` }} />
              <strong
                className="analysis-score"
                data-end={(white < 0) !== flipped ? "top" : "bottom"}
                data-side={white < 0 ? "black" : "white"}
              >
                {evaluationLabel.replace(/[+-]/g, "")}
              </strong>
            </div>

            <Board moveNavigation
              fen={fen}
              onMove={play}
              flipped={flipped}
              onFlip={() => setFlipped((v) => !v)}
              previewFen={preview?.after}
              highlights={highlight ? [highlight.slice(0,2), highlight.slice(2,4)] : []}
              guides={!preview && showArrow && suggestion ? [{
                from: suggestion.slice(0,2), to: suggestion.slice(2,4),
                color: "#38ce87", opacity: .86, weight: 2,
              }] : []}
            />
          </div>
          <div className="board-navigation analysis-navigation">
            <IconButton
              label="First position"
              disabled={!cursor}
              onClick={() => setCursor(0)}
            >
              <ChevronsLeft size={18} />
            </IconButton>
            <IconButton
              label="Previous position"
              disabled={!cursor}
              onClick={() => setCursor(cursor - 1)}
            >
              <ChevronLeft size={20} />
            </IconButton>
            <span>
              {Math.ceil(cursor / 2)} / {Math.ceil(path.moves.length / 2)}
            </span>
            <IconButton
              label="Next position"
              disabled={cursor === path.moves.length}
              onClick={() => setCursor(cursor + 1)}
            >
              <ChevronRight size={20} />
            </IconButton>
            <IconButton
              label="Last position"
              disabled={cursor === path.moves.length}
              onClick={() => setCursor(path.moves.length)}
            >
              <ChevronsRight size={18} />
            </IconButton>
          </div>
        </div>
        <div className="side-panels" data-lines={lineCount} data-insights={showInsights}>
          <h1 className="sr-only">Analysis</h1>
          <div className="analysis-summary-row">
        <div className="analysis-position-meta">
          <span
            className="evaluation-readout"
            aria-label={`Evaluation ${evaluationLabel}`}
          >
            {evaluationLabel}
          </span>
          <span className="sr-only">{currentTurn === "w" ? "White" : "Black"} to move</span>
        </div>
            <p className="analysis-engine-label">Stockfish 19 Lite · Depth {engine.liveLine?.depth ?? 0}</p>
        <div className="analysis-tools-menu" role="group" aria-label="Analysis actions">
          <button aria-label="Save study" title="Save study" onClick={() => setSaving(true)}><Save size={18} /></button>
          <button aria-label="Share position" title="Share" onClick={() => setSharing(true)}><Share2 size={18} /></button>
          <button aria-label="Edit position" title="Set up position" onClick={() => setEditing(true)}><SlidersHorizontal size={18} /></button>
          <button role="switch" aria-label="Positional insights" aria-checked={showInsights}
            title={showInsights ? "Hide positional insights" : "Show positional insights"}
            onClick={() => setAppearance(a => ({ ...a, hideAnalysisInsights: showInsights }))}>
            <Lightbulb size={18} />
          </button>
          <EngineArrowToggle enabled={showArrow} onChange={setShowArrow} />
          {phoneApp && <button aria-label="Flip board" title="Flip board" onClick={() => setFlipped(v => !v)}>
            <ArrowUpDown size={18} />
          </button>}
          <button aria-label="Reset" title="Reset" onClick={rewind}><RotateCcw size={18} /></button>
        </div>
          {engine.error && <p className="error" role="alert">{engine.error}</p>}
          </div>
          <div className="line-controls">
            <h2>Top lines</h2>
            <ChoiceSelect
              aria-label="Number of engine lines"
              value={lineCount}
              onChange={(e) => setLineCount(+e.target.value)}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </ChoiceSelect>
          </div>
          <Card className="engine-top-lines">
            {terminal ? <p>{terminal.label}</p> : <EngineLines onPreview={setPreview} fen={fen} lines={engine.lines} lineCount={lineCount} />}
          </Card>
          <Card className="analysis-notation">
            <div className="card-heading">
              <button
                className="notation-toggle"
                aria-expanded={notationOpen}
                aria-controls="analysis-notation"
                onClick={() => setNotationOpen((v) => !v)}
              >
                <h2>Notation</h2>
              </button>
              <div className="button-row">
                <span className="pill">
                  {Math.ceil(moves.length / 2)} moves
                </span>
                {!followNotation && (
                  <button className="text-link" aria-label="Follow current move"
                    onClick={() => setFollowNotation(true)}>
                    Follow
                  </button>
                )}
              </div>
            </div>
            <div
              className="notation-table"
              id="analysis-notation"
              hidden={!notationOpen}
              ref={notationRef}
              tabIndex={0}
              aria-label="Game notation"
              onWheel={() => {
                const l = notationRef.current;
                if (l && l.scrollHeight > l.clientHeight)
                  setFollowNotation(false);
              }}
              onTouchMove={() => {
                const l = notationRef.current;
                if (l && l.scrollHeight > l.clientHeight)
                  setFollowNotation(false);
              }}
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) setFollowNotation(false);
              }}
              onKeyDown={(e) => {
                if (
                  [
                    "ArrowUp",
                    "ArrowDown",
                    "PageUp",
                    "PageDown",
                    "Home",
                    "End",
                  ].includes(e.key)
                ) {
                  setFollowNotation(false);
                  e.stopPropagation();
                }
              }}
            >
              <div>
                <span>#</span>
                <span>White</span>
                <span>Black</span>
              </div>
              {Array.from({length: Math.max(rowCount, branches.length ? 1 : 0)}, (_, i) => (
                <Fragment key={i}>
                  <div>
                    <span>{firstMove + i}</span>
                    {[0, 1].map(k => {
                      const ply = i * 2 + k - offset;
                      return (
                        <button
                          key={k}
                          {...previewMove({positions, moves}, ply)}
                          disabled={!notation[ply]}
                          className={currentBranch === -1 && ply >= 0 && cursor === ply + 1 ? "current" : ""}
                          onClick={() => selectMove(-1, ply)}
                          onContextMenu={e => variationMenu.open(e, moves.slice(0, ply + 1), moves)}
                        >
                          {notation[ply] || "—"}
                        </button>
                      );
                    })}
                  </div>
                  {branchesByRow.has(i) && (
                    <section className="branch-list">
                      {branchesByRow.get(i)?.map(({index, ply}) => {
                        const branch = branches[index];
                        const line = variationMoves(branch.initial, branch.notation, ply);
                        return (
                          <div key={index}>
                            <div className="variation-sequence"
                              onContextMenu={event => variationMenu.open(event, branch.moves.slice(0, ply + 1), branch.moves)}>
                              {line.map((move, i) => (
                                <Fragment key={i}>
                                  {i > 0 && " "}
                                  <button
                                    {...previewMove(branch, ply + i)}
                                    aria-label={move}
                                    className={currentBranch === index && cursor === ply + i + 1 ? "current" : ""}
                                    onClick={() => selectMove(index, ply + i)}
                                    onContextMenu={event => variationMenu.open(event, branch.moves.slice(0, ply + i + 1), branch.moves)}
                                  >
                                    {move}
                                  </button>
                                </Fragment>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </section>
                  )}
                </Fragment>
              ))}
              {!moves.length && (
                <p className="muted">No moves yet</p>
              )}
            </div>
          </Card>
          {variationMenu.element}
          {showInsights && <Card className="positional-insights">
            <div className="card-heading">
              <h2>Positional insights</h2>
            </div>
            <div className="insights" role="region" aria-label="Positional insights" tabIndex={0} aria-live="polite">
              {insights.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>
          </Card>}
        </div>
      </div>
      {saving && (
        <Modal title="Save study" onClose={() => setSaving(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <Field label="Study name">
              <input
                autoFocus
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Button type="submit">Save</Button>
          </form>
        </Modal>
      )}
      {editing && (
        <PositionEditor
          fen={fen}
          onClose={() => setEditing(false)}
          onApply={(fen) => {
            setCustomSetup(true);
            reset(fen);
            if (detail) setLeaveLink(true);
            setEditing(false);
          }}
        />
      )}

      {sharing && (
        <Modal title="Share position" onClose={() => setSharing(false)}>
          <div className="share-grid">
            <PgnActions filename="novachess-study.pgn" getPgn={pgn} />

            <Button
              className="secondary"
              onClick={async () =>
                notify(
                  (await copyText(fen))
                    ? "FEN copied."
                    : "Clipboard unavailable.",
                )
              }
            >
              <Copy size={16} />
              Copy FEN
            </Button>
            <Button
              className="secondary"
              onClick={async () => {
                const url = new URL(location.href);
                url.hash = "analysis/" + encodeURIComponent("fen:" + fen);
                notify(
                  (await copyText(url.href))
                    ? "Position link copied."
                    : "Clipboard unavailable.",
                );
              }}
            >
              <Share2 size={16} />
              Copy link
            </Button>
            <Button
              className="secondary"
              onClick={() =>
                void exportPNG(fen, appearance, flipped).catch((e) =>
                  notify(e.message),
                )
              }
            >
              <Image size={16} />
              Board image
            </Button>
            <Button
              className="secondary"
              disabled={exporting || !moves.length}
              onClick={async () => {
                setExporting(true);
                try {
                  await exportGIF(
                    path.positions.slice(0, cursor + 1),
                    appearance,
                    flipped,
                  );
                  notify("GIF exported.");
                } catch (e) {
                  notify((e as Error).message);
                } finally {
                  setExporting(false);
                }
              }}
            >
              {exporting ? "Exporting…" : "Game GIF"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
