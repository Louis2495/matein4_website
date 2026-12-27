import { PgnActions } from "../components/PgnActions";
import { positionKey, repertoireIndex } from "../lib/workshop";
import { resolvePlayColor } from "../lib/playColor";
import {SavedBoardPlayer} from "../components/BoardPlayer";
import {screenName} from "../lib/screenName";
import { cachedReview, cacheReview } from "../lib/reviewCache";
import { bookEligible, classifyMove, inReviewBook, type ReviewBook, performanceRating, restoreReviewHistory, reviewQuality, reviewLabel } from "../lib/gameReview";
import { MoveBadge } from "../components/ReviewSymbols";
import { EvaluationGraph, MoveBreakdown } from "../components/ReviewVisuals";
import { isStudy, libraryKind, variationMoves, variationStart } from "../lib/library";
import { RepertoireTrainer } from "./learn/Repertoire";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Move } from "chess.js";
import {
  FolderOpen,
  FolderPlus,
  LibraryBig,
  Search,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Play,
  Square,
  Share2,
  GitBranch,
} from "lucide-react";
import { useApp } from "../lib/context";
import { uid, base, loadData } from "../lib/store";
import { search, useEngine, scoreLabel } from "../lib/engine";
import { fairy, legal, squares, fog } from "../lib/variants";
import type {
  SavedGame,
  ReviewRow,
  Repertoire as RepertoireLine,
} from "../lib/types";
import GameGIFButton from "../components/GameGIFButton";
import { EngineLines, EngineArrowToggle } from "../components/EngineLines";
import { visiblePlies } from "../lib/engineNotation";
import { ReviewNotation, useReviewMoves } from "../components/ReviewMoves";
import { Board } from "../components/Board";
import {
  ChoiceSelect,
  Toggle,
  PageTitle,
  Card,
  Button,
  Field,
  Empty,
  IconButton,
  Modal,
} from "../components/UI";
export function gamePGN(g: SavedGame) {
  if (["chess", "blind", "blindtext"].includes(g.variant)) {
    const c = new Chess(g.initial);
    g.moves.forEach((m) => c.move(m));
    c.setHeader("Event", g.title);
    c.setHeader("Result", g.result);
    c.setHeader("White", g.human === "w" ? "You" : screenName({name:g.opponent},g.opponent?"Opponent":"Computer"));
    c.setHeader("Black", g.human === "b" ? "You" : screenName({name:g.opponent},g.opponent?"Opponent":"Computer"));
    return c.pgn();
  }
  return `[Event "${g.title.replaceAll('"', "")} "]\n[Variant "${g.variant}"]\n[FEN "${g.initial}"]\n[Result "${g.result}"]\n\n${g.notation.map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : "") + m).join(" ")} ${g.result}`;
}
export function parseGame(text: string): SavedGame {
  const c = new Chess();
  c.loadPgn(text);
  const h = c.getHeaders(),
    history = c.history({ verbose: true });
  if (!history.length) throw new Error("No legal standard moves found.");
  return {
    id: uid(),
    title:
      h.Event && h.Event !== "?"
        ? h.Event
        : `${h.White || "White"} – ${h.Black || "Black"}`,
    created: Date.now(),
    initial: history[0].before,
    variant: "chess",
    moves: history.map((m) => m.from + m.to + (m.promotion || "")),
    notation: history.map((m) => m.san),
    positions: [history[0].before, ...history.map((m) => m.after)],
    result: h.Result || "*",
    human: "w",
    whiteName:h.White,blackName:h.Black,
    humanRating:Number(h.WhiteElo)||undefined,opponentRating:Number(h.BlackElo)||undefined,
    folder: "Games",
    kind: "game",
    origin: "archive",
  };
}
export default function LibraryPage() {
  const { library, setLibrary, detail, notify, navigate } = useApp();
  const [category, setCategory] = useState("All"),
    [trainingStudy, setTrainingStudy] = useState<SavedGame | null>(null),
    [folder, setFolder] = useState("All"),
    [query, setQuery] = useState(""),
    [newFolder, setNewFolder] = useState(false),
    [name, setName] = useState("");
  const records =
    library.activeGame?.moves.length &&
    !library.games.some((g) => g.id === library.activeGame?.id)
      ? [library.activeGame, ...library.games]
      : library.games;
  const games = records.filter(
    (g) =>
      (category === "All" || libraryKind(g) === category) &&
      (folder === "All" || g.folder === folder) &&
      g.title.toLowerCase().includes(query.toLowerCase()),
  );
  const g = records.find((v) => v.id === detail);
  if (trainingStudy)
    return (
      <StudyTraining
        study={trainingStudy}
        onClose={() => setTrainingStudy(null)}
      />
    );
  if (g) return <GameViewer key={g.id} game={restoreReviewHistory(g)} />;
  return (
    <div className="library-page">
      <header className="library-header-row">
        <h1><LibraryBig aria-hidden="true" />Library</h1>
        <Button className="secondary library-add-folder" onClick={() => setNewFolder(true)}>
          <FolderPlus size={18}/>Folder
        </Button>
      </header>
      <div className="library-toolbar">
        <div
          className="library-categories"
          role="group"
          aria-label="Library sections"
        >
          {["All", "Games", "Studies"].map((value) => (
            <button
              key={value}
              aria-pressed={category === value}
              onClick={() => {
                setCategory(value);
                setFolder("All");
              }}
            >
              {value}
            </button>
          ))}
        </div>
        <label className="library-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search saved games"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search games and studies"
          />
        </label>
      </div>
      {library.folders.some((f) => !["Games", "Studies"].includes(f)) && (
        <div className="folder-tabs">
          {[
            "All",
            ...library.folders.filter(
              (f) => !["Games", "Studies"].includes(f),
            ),
          ].map((f) => (
            <button
              key={f}
              className={folder === f ? "active" : ""}
              onClick={() => setFolder(f)}
            >
              <FolderOpen size={15} />
              {f === "All" ? "All folders" : f}
            </button>
          ))}
        </div>
      )}
      {games.length ? (
        <div className="saved-games-grid">
          {games.map((g) => (
            <Card
              key={g.id}
              className={`saved-game-card result-${g.result === "*" ? "study" : g.result === "1/2-1/2" ? "draw" : g.result === (g.human === "w" ? "1-0" : "0-1") ? "win" : "loss"}`}
            >
              <div className="saved-board-button">
                <SavedBoardPlayer game={g} side={g.human==='w'?'b':'w'} placement="top"/>
                <Board fen={g.positions.at(-1) || g.initial} flipped={g.human === "b"} disabled compact />
                <SavedBoardPlayer game={g} side={g.human} placement="bottom"/>
              </div>
              <div className="saved-game-details">
                <div className="card-heading">
                  <h3>{g.result === "*" && !isStudy(g) ? g.title.replace(/\s*(?:[·—–-]\s*)?\bunfinished\b/gi, "").trim() || "Game" : g.title}</h3>
                  <span className="pill">
                    {isStudy(g)
                      ? "Study"
                      : g.result === "*"
                        ? "Unfinished"
                        : g.result}
                  </span>
                </div>
                <p className="caption">
                  {isStudy(g)
                    ? `${1 + (g.branches?.length || 0)} ${g.branches?.length ? "lines" : "line"}`
                    : libraryKind(g)}{" "}
                  · {Math.ceil(g.moves.length / 2)} {Math.ceil(g.moves.length / 2) === 1 ? "move" : "moves"}
                </p>
                <p className="caption library-game-date"><time dateTime={new Date(g.created).toISOString()}>{new Date(g.created).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"})} · {new Date(g.created).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})}</time></p>
                <div className="button-row">
                  {isStudy(g) ? (
                    <>
                      <Button onClick={() => setTrainingStudy(g)}>
                        Train lines
                      </Button>
                      <Button
                        className="secondary"
                        onClick={() => navigate("analysis", "game:" + g.id)}
                      >
                        Open study
                      </Button>
                    </>
                  ) : (
                    <Button
                      className="secondary"
                      onClick={() => navigate("library", g.id)}
                    >
                      Review
                    </Button>
                  )}
                  <IconButton
                    className="library-delete"
                    label={`Delete ${g.title}`}
                    onClick={() => {
                      setLibrary((l) => ({
                        ...l,
                        games: l.games.filter((v) => v.id !== g.id),
                      }));
                      notify("Game removed.");
                    }}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="library-empty">
          <Empty
            icon={<FolderOpen size={36} />}
            title="No games here"
            description={query ? "Try a different title or check your filters." : "Finish a game or save a study to see it here."}
          />
        </Card>
      )}
      {newFolder && (
        <Modal title="New folder" onClose={() => setNewFolder(false)}>
          <Field label="Folder name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
            />
          </Field>
          <Button
            disabled={!name.trim()}
            onClick={() => {
              setLibrary((l) => ({
                ...l,
                folders: [...new Set([...l.folders, name.trim()])],
              }));
              setNewFolder(false);
              setName("");
            }}
          >
            Create folder
          </Button>
        </Modal>
      )}
    </div>
  );
}
function variationTitle(game: SavedGame, line: NonNullable<SavedGame["branches"]>[number]) {
  if (line.name && !/^(Branch \d+|Previous line)$/.test(line.name)) return line.name;
  const start = variationStart(game.moves, line.moves);
  return variationMoves(line.initial, line.notation, start).slice(0, 3).join(" ");
}

function StudyTraining({
  study,
  onClose,
}: {
  study: SavedGame;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0),
    [side, setSide] = useState<"w" | "b">(
      study.initial.split(" ")[1] === "b" ? "b" : "w",
    );
  const lines = useMemo<RepertoireLine[]>(
    () =>
      [
        { name: "Main line", initial: study.initial, moves: study.moves },
        ...(study.branches || []).map(line => ({...line, name: variationTitle(study, line)})),
      ]
        .filter((line) => line.moves.length > 0)
        .map((line, i) => ({
          id: `${study.id}-${i}`,
          name: line.name,
          side,
          initial: line.initial,
          moves: line.moves,
        })),
    [study, side],
  );
  if (!lines.length)
    return (
      <Card>
        <p>No saved moves.</p>
        <Button onClick={onClose}>Back to Library</Button>
      </Card>
    );
  return (
    <>
      <PageTitle title={study.title}>
        <Button className="secondary" onClick={onClose}>
          Back to Library
        </Button>
      </PageTitle>
      <div className="section-toolbar">
        <Field label="Study line">
          <ChoiceSelect
            value={index}
            onChange={(e) => setIndex(+e.target.value)}
          >
            {lines.map((line, i) => (
              <option key={line.id} value={i}>
                {line.name}
              </option>
            ))}
          </ChoiceSelect>
        </Field>
        <Field label="Practice as">
          <ChoiceSelect
            value={side}
            onChange={(e) => setSide(resolvePlayColor(e.target.value))}
          >
            <option value="w">White</option>
            <option value="b">Black</option>
            <option value="random">Random</option>
          </ChoiceSelect>
        </Field>
      </div>
      <RepertoireTrainer
        key={`${index}-${side}`}
        line={lines[index]}
        lines={lines}
        onClose={onClose}
      />
    </>
  );
}
function material(fen: string) {
  const v: Record<string, number> = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 0,
  };
  return Object.values(squares(fen)).reduce(
    (s, p) => s + (p === p.toUpperCase() ? 1 : -1) * (v[p.toLowerCase()] || 0),
    0,
  );
}
function GameViewer({ game }: { game: SavedGame }) {
  const { library, setLibrary, navigate, notify } = useApp();
  const moves = useReviewMoves(game);
  const { cursor, active, fen, playing, select } = moves;
  const [preview, setPreview] = useState<(Pick<Move, "after" | "lan"> & {ply?: number}) | null>(null);
  function previewGraph(ply: number | null) {
    if (ply === null || (ply === cursor && !active)) {
      setPreview(null);
      return;
    }
    setPreview({ply, after: game.positions[ply] ?? game.initial, lan: game.moves[ply - 1] ?? ""});
  }
  function previewNotation(move: Pick<Move, "after" | "lan"> | null) {
    setPreview(previous => previous?.after === move?.after && previous?.lan === move?.lan ? previous : move);
  }
  useEffect(() => setPreview(null), [fen, moves.lines]);
  const [summaryOpen, setSummaryOpen] = useState(true);
  const closeSummary = () => setSummaryOpen(false);
  const [showArrow, setShowArrow] = useState(false),
    [fogEnabled, setFogEnabled] = useState(true),
    [sharing, setSharing] = useState(false),
    [status, setStatus] = useState(""),
    [flipped, setFlipped] = useState(game.human === "b");
  const controller = useRef<AbortController | null>(null);
  const standard = ["chess", "blind", "blindtext"].includes(game.variant);
  const [openingBook, setOpeningBook] = useState<ReviewBook | null>(null);
  // Upgrade saved reviews without re-running the engine or changing saved games.
  const rows = useMemo(() => (game.review || []).map(row => {
    const before = game.positions[row.ply];
    const book = standard && before && inReviewBook(openingBook, before, game.moves[row.ply]);
    const quality = book && bookEligible(row.loss) ? "Book" : row.label;
    const label = reviewLabel(before, row.move, quality);
    return label === row.label ? row : { ...row, label };
  }), [game.review, game.positions, game.moves, standard, openingBook]);
  const { terminal, lineCount } = useMemo(() => {
    if (!standard) return { lineCount: 0 };
    const board = new Chess(fen);
    if (board.isCheckmate()) return { lineCount: 0, terminal: {score: board.turn() === "w" ? -100000 : 100000, label: "Mate"} };
    if (board.isDraw()) return { lineCount: 0, terminal: {score: 0, label: "Draw"} };
    return { lineCount: Math.min(3, board.moves().length) };
  }, [standard, fen]);
  const liveEngine = useEngine(fen, lineCount > 0, lineCount || 1, visiblePlies);
  useEffect(() => {
    let cancelled = false;
    const book = standard ? loadData<ReviewBook>("review-book").catch(() => null) : Promise.resolve(null);
    book.then(index => {
      if (cancelled) return;
      setOpeningBook(index);
      if (!game.special && game.moves.length && (rows.some(r => r.afterScore === undefined) || game.moves.length > rows.length)) {
        void review(index);
      }
    });
    return () => {
      cancelled = true;
      controller.current?.abort();
    };
  }, [game.id, standard]);
  async function review(openings: ReviewBook | null) {
    if (controller.current && !controller.current.signal.aborted) return;
    const ctrl = new AbortController();
    controller.current = ctrl;
    let worker: Worker | undefined;
    const bookMoves = repertoireIndex(library.repertoire);
    const cache = new Map<string, Awaited<ReturnType<typeof search>>>();
    const evaluate = async (fen: string, deeper = false) => {
      if (!deeper && cache.has(fen)) return cache.get(fen)!;
      const c = new Chess(fen);
      if (c.isCheckmate())
        return {
          best: "",
          lines: [
            {
              score: c.turn() === "w" ? -100000 : 100000,
              depth: 0,
              mate: 0,
              moves: [],
              rank: 1,
            },
          ],
        };
      if (c.isDraw())
        return {
          best: "",
          lines: [{ score: 0, depth: 0, mate: null, moves: [], rank: 1 }],
        };
      const warmed = cachedReview(fen, deeper ? 22 : 16);
      if (warmed) {
        cache.set(fen, warmed);
        return warmed;
      }
      // Start the worker when the first search can listen for startup errors.
      worker ??= new Worker(new URL(`${base}engine/stockfish-19-lite-single.js`, document.baseURI));
      const result = await search(fen, {
        time: deeper ? 1500 : c.isCheck() ? 800 : 500,
        depth: deeper ? 24 : 20, worker, signal: ctrl.signal,
      });
      const line = result.lines[0];
      if (!line) throw Error("Stockfish returned no reliable evaluation. Retry the review.");
      // Keep the recommended move paired with its score on a time cutoff.
      result.best = line.moves[0];
      const previous = cache.get(fen);
      if (previous && previous.lines[0].depth > line.depth && line.mate === null) return previous;
      cache.set(fen, result);
      cacheReview(fen,result);
      return result;
    };
    try {
      const currentRows = rows.every(r => r.afterScore !== undefined) ? rows : [];
      const collected = [...currentRows];
      for (let i = currentRows.length; i < game.moves.length; i++) {
        if (ctrl.signal.aborted) break;
        setStatus(`Reviewing move ${Math.floor(i / 2) + 1}`);
        const before = game.positions[i],
          after = game.positions[i + 1];
        if (!before || !after) throw Error("The position history for this game is incomplete.");
        let best = "",
          score = 0,
          loss = 0,
          concept = "Piece activity",
          label = "Alternative",
          afterScore = 0, depth = 0;
        if (standard) {
          let baseline = await evaluate(before), outcome = await evaluate(after);
          const sign = before.split(" ")[1] === "w" ? 1 : -1;
          if (baseline.best !== game.moves[i] && ((baseline.lines[0]?.score || 0)-(outcome.lines[0]?.score || 0))*sign >= 80) {
            baseline = await evaluate(before, true);
            outcome = await evaluate(after, true);
          }
          score = baseline.lines[0]?.score || 0;
          afterScore = outcome.lines[0]?.score || 0;
          depth = Math.min(baseline.lines[0]?.depth || 0, outcome.lines[0]?.depth || 0);
          best = baseline.best;
          loss = best === game.moves[i] ? 0 : Math.max(0, Math.round((score-afterScore)*sign));
          const book = inReviewBook(openings, before, game.moves[i]);
          label = classifyMove(best === game.moves[i], loss, book);
          concept =
            loss >= 250
              ? "Tactics / material"
              : new Chess(after).isCheck()
                ? "King safety"
                : i < 20
                  ? "Opening play"
                  : new Chess(after).board().flat().filter(Boolean).length < 12
                    ? "Endgame technique"
                    : "Piece activity";
        } else {
          const ff = await fairy(),
            b = new ff.Board(
              game.variant === "chess960" ? "chess" : game.variant,
              before,
              game.variant === "chess960",
            );
          try {
            const sign = b.turn() ? 1 : -1;
            let bestValue = -Infinity;
            for (const move of legal(b)) {
              b.push(move);
              const value = material(b.fen()) * sign;
              b.pop();
              if (value > bestValue) {
                bestValue = value;
                best = move;
              }
            }
            score = material(before);
            afterScore = material(after);
            loss = Math.max(0, bestValue - material(after) * sign);
            label = best === game.moves[i] ? "Material choice" : "Review";
            concept = "Variant goals";
          } finally {
            b.delete();
          }
        }
        let expected = "";
        if (standard && before.split(" ")[1] === game.human) {
          const choices = bookMoves.get(positionKey(before)) ?? [];
          if (
            choices.length &&
            !choices.some((x) => x.move === game.moves[i])
          ) {
            expected = choices
              .map((x) => new Chess(before).move(x.move).san)
              .join(" / ");
            concept = "Repertoire recall";

          }
        }
        const row: ReviewRow = {
          afterScore,
          depth,
          ply: i,
          move: game.notation[i],
          best,
          score,
          loss,
          label: reviewLabel(before, game.notation[i], label),
          concept,
          expected,
        };
        collected.push(row);
        setLibrary((l) => ({
          ...l,
          games: l.games.map((g) =>
            g.id === game.id ? { ...g, positions: game.positions, notation: game.notation, review: [...collected] } : g,
          ),
          activeGame: l.activeGame?.id === game.id ? {...l.activeGame,review:[...collected]} : l.activeGame,
        }));
      }
      if (!ctrl.signal.aborted) moves.finishReview();
      setStatus(ctrl.signal.aborted ? "Review stopped." : "");
    } catch (e) {
      if ((e as Error).name === "AbortError") setStatus("Review stopped.");
      else {
        setStatus("Review stopped.");
        notify((e as Error).message);
      }
    } finally {
      worker?.terminate();
      controller.current = null;
    }
  }
  const average = (side: string) => {
    const chosen = rows.filter(
      (r) => game.positions[r.ply]?.split(" ")[1] === side,
    );
    return chosen.length
      ? Math.round(
          chosen.reduce((s, r) => s + Math.min(1000, r.loss), 0) /
            chosen.length,
        )
      : null;
  };
  const selected = rows.find(r => r.ply === cursor - 1);
  const played = active?.san ?? game.notation[cursor - 1];
  const before = active ? active.parent?.fen ?? game.positions[cursor] : game.positions[cursor - 1];
  const recordedBest = active ? !active.parent && rows.find(r => r.ply === cursor)?.best : selected?.best;
  const [alternateBest, setAlternateBest] = useState<{fen:string; move:string}>();
  useEffect(() => {
    if (!active || !before || recordedBest || !standard) return;
    const ctrl = new AbortController();
    search(before, { time: 600, signal: ctrl.signal }).then(({best}) => {
      if (!ctrl.signal.aborted) setAlternateBest({fen:before, move:best});
    }).catch(() => { /* Leave the suggestion blank if analysis is unavailable. */ });
    return () => ctrl.abort();
  }, [active, before, recordedBest, standard]);
  const best = recordedBest || (active && alternateBest?.fen === before && alternateBest?.move);
  const bestSan = useMemo(() => {
    if (!standard || !before || !best) return;
    try { return new Chess(before).move(best).san; } catch { return; }
  }, [before, best, standard]);
  const sideRows = (side: string) => rows.filter(r => game.positions[r.ply]?.split(" ")[1] === side);
  const winner = game.result === "1-0" ? "w" : game.result === "0-1" ? "b" : null;
  const playerMetrics = (["w", "b"] as const).map(side => ({
    side: side === "w" ? "white" : "black",
    rating: performanceRating(sideRows(side)),
    loss: average(side),
    outcome: winner ? (side === winner ? "Win" : "Loss") : game.result === "1/2-1/2" ? "Draw" : undefined,
  }));
  const recorded = cursor ? rows.find(r => r.ply === cursor - 1)?.afterScore : rows[0]?.score;
  const live = liveEngine.liveLine;
  const evaluation = terminal?.score ?? live?.score ?? (active ? 0 : recorded ?? 0);
  const evaluationLabel = terminal?.label ?? (live || active ? scoreLabel(live) : `${evaluation>=0?"+":""}${(evaluation/100).toFixed(2)}`);
  const lastMove = preview?.lan ?? active?.uci ?? game.moves[cursor-1]?.split(",")[0];
  const selectedMove = lastMove?.slice(2,4);
  const quality = !preview && !active && selected && selectedMove ? reviewQuality(selected.label) : undefined;
  const suggestion = liveEngine.lines[0]?.moves[0] ?? live?.moves[0];
  return (
    <>
      <PageTitle
        title="Game review"
      >
        {game.variant === "cvfog" && <Toggle label="Fog" checked={fogEnabled} onChange={setFogEnabled} />}
        {standard && <EngineArrowToggle className="btn secondary review-action" enabled={showArrow} onChange={setShowArrow} />}
        {standard && (
          <Button className="secondary review-action" aria-label="Show summary" title="Show summary"
            aria-haspopup="dialog" onClick={() => setSummaryOpen(true)}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="4" />
              <path d="M7 8h10M7 12h3m4 0h3M7 16h3m4 0h3" />
            </svg>
          </Button>
        )}
        <Button className="secondary review-action" aria-label="Share" title="Share"
          aria-haspopup="dialog" onClick={() => setSharing(true)}>
          <Share2 size={18} aria-hidden="true" />
        </Button>
      </PageTitle>
      {standard && summaryOpen && (
        <Modal title="Summary" onClose={closeSummary} showCloseButton={false}>
          <div className="review-count-card">
            <MoveBreakdown players={playerMetrics} white={sideRows("w")} black={sideRows("b")} />
            {status && <p role="status" className="review-status">{status}</p>}
            <Button onClick={closeSummary}>See Game</Button>
          </div>
        </Modal>
      )}
      {sharing && <Modal title="Share game" onClose={()=>setSharing(false)}>
        <div className="button-row">
          <PgnActions filename="novachess-game.pgn" getPgn={() => gamePGN(game)} className="" />
          <GameGIFButton positions={game.positions} blocked={game.special?.blocked} flipped={flipped}/>
        </div>
      </Modal>}
      <div className="chess-layout game-review-layout" aria-busy={rows.length < game.moves.length && !game.special && !status.startsWith("Review stopped")}>
        <div className="board-column">
          {liveEngine.error && (
            <p role="alert" className="error">
              {liveEngine.error}
            </p>
          )}
          <SavedBoardPlayer game={game} side={flipped?'w':'b'} placement="top"/>
          <div onPointerEnter={() => setPreview(null)} className={`review-board-eval ${standard ? "has-eval" : ""} ${quality ? "quality-" + quality : ""}`}>
            {standard && <div className="eval-meter" style={{justifyContent:flipped?"flex-start":"flex-end"}} role="img" aria-label={`Evaluation ${evaluationLabel}`}>
              <div style={{height:`${50+Math.tanh(evaluation/450)*46}%`}}/>
              <strong className="review-score" data-end={(evaluation < 0) !== flipped ? "top" : "bottom"}
                data-side={evaluation < 0 ? "black" : "white"}>{evaluationLabel}</strong>
            </div>}
          <Board moveNavigation
            previewFen={preview?.after}
            fen={fen}
            visible={game.variant === "cvfog" && fogEnabled ? fog(game.positions[cursor] || game.initial, game.human) : undefined}
            blocked={
              game.special?.blocked.slice(0, Math.floor(cursor / 10)) || []
            }
            disabled={!standard || !!terminal}
            onMove={moves.play}
            guides={!preview && showArrow && suggestion ? [{
              from: suggestion.slice(0, 2), to: suggestion.slice(2, 4),
              color: "#38ce87", opacity: .86, weight: 2,
            }] : []}
            badge={!preview && !active && selected && selectedMove ? {square:selectedMove, content:<MoveBadge label={selected.label}/>} : undefined}
            flipped={flipped}
            onFlip={() => setFlipped((v) => !v)}
            highlights={lastMove && !(game.variant === "cvfog" && fogEnabled)
              ? [lastMove.slice(0,2), lastMove.slice(2,4)] : []}
          />
          </div>
          <SavedBoardPlayer game={game} side={flipped?'b':'w'} placement="bottom"/>
          <div className="board-navigation">
            <IconButton
              label="First move"
              disabled={!cursor && !active}
              onClick={moves.first}
            >
              <ChevronsLeft size={18} />
            </IconButton>
            <IconButton
              label="Previous move"
              disabled={!cursor && !active}
              onClick={moves.previous}
            >
              <ChevronLeft size={18} />
            </IconButton>
            <IconButton
              label={playing ? "Stop replay" : "Play replay"}
              onClick={moves.replay}
            >
              {playing ? <Square size={17} /> : <Play size={17} />}
            </IconButton>
            <IconButton
              label="Next move"
              disabled={moves.atEnd}
              onClick={moves.forward}
            >
              <ChevronRight size={18} />
            </IconButton>
            <IconButton
              label="Last move"
              disabled={moves.line === moves.lines[0] && moves.atEnd}
              onClick={moves.last}
            >
              <ChevronsRight size={18} />
            </IconButton>
          </div>
        </div>
        <div className="side-panels">
          {standard && <div className="review-panels">
            <Card className="review-graph-card">
              <EvaluationGraph rows={rows} total={game.moves.length} cursor={cursor} onSelect={select}
                previewPly={preview?.ply} onPreview={previewGraph} />
            </Card>
            <div className="review-summary">
              <section className="review-lines" data-lines={lineCount} aria-label="Analysis">
                {terminal ? <p>{terminal.label}</p> :
                  <EngineLines onPreview={setPreview} fen={fen} lines={liveEngine.lines} lineCount={lineCount} />}
              </section>
              <Card className="review-comparison">
                <div>
                  <span>Played</span>
                  <strong>{played || "—"}</strong>
                </div>
                <div>
                  <span>Best</span>
                  <strong>{bestSan || "—"}</strong>
                </div>
              </Card>
            </div>
            <ReviewNotation onPreview={previewNotation} game={game} rows={rows} moves={moves} />
          </div>}
          {status && !(standard && summaryOpen) && <p role="status" className="review-status">{status}</p>}
          {isStudy(game) && !!game.branches?.length && (
            <Card>
              <h2>Saved variations</h2>
              {game.branches!.map((b, i) => (
                <Button
                  key={i}
                  className="text-button"
                  onClick={() => {
                    setLibrary((l) => ({
                      ...l,
                      analysis: {
                        ...game, ...b, title: variationTitle(game, b),
                        branches: [
                          { name: "Main line", initial: game.initial, moves: game.moves,
                            notation: game.notation, positions: game.positions },
                          ...(game.branches || []).filter((_, j) => j !== i),
                        ],
                      },
                    }));
                    navigate("analysis");
                  }}
                >
                  <GitBranch size={14} />
                  {variationTitle(game, b)}
                </Button>
              ))}
            </Card>
          )}
        </div>
        {!standard && <ReviewNotation game={game} rows={rows} moves={moves} />}
      </div>
    </>
  );
}
