import { pendingMark, selectMark } from "../lib/phone";
import { boardViewportHeight } from "../lib/boardViewport";
import CountryFlag from "./CountryFlag";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { useApp } from "../lib/context";
import { base, pieceUrl, boardSizeKey, annotationColors } from "../lib/store";
import type { PremoveHighlight } from "../lib/premoves";
import { squares } from "../lib/variants";
import { defaultControls, useControl } from "../lib/controls";
export function Piece({ symbol, style }: { symbol: string; style?: string }) {
  const { appearance } = useApp();
  return (
    <img
      className={`piece ${symbol === "*" ? "duck-piece" : ""}`}
      src={
        symbol === "*"
          ? `${base}duck.webp`
          : pieceUrl(
              `${symbol === symbol.toUpperCase() ? "w" : "b"}${symbol.toUpperCase()}`,
              style || appearance.pieceStyle,
            )
      }
      alt=""
      draggable={false}
    />
  );
}
const names: Record<string, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
  "*": "duck",
};
export type BoardMark = {
  from: string;
  to: string;
  color: string;
  weight?: number;
  opacity?: number;
  label?: string;
};
export function Board({
  fen,
  onMove,
  onSquare,
  legalMoves,
  flipped: preferredFlip,
  disabled = false,
  hidden = false,
  visible,
  highlights = [],
  hint,
  selected: externalSelected,
  compact = false,
  blocked = [],
  onMarksChange,
  marks: externalMarks,
  onCancel,
  onCancelPremoves,
  premoveHighlights,
  onFlip,
  materialFen,
  previewFen,
  playerNames,
  playerCountries,
  evaluation,
  guides = [],
  badge,
  overlay,
  overlayId,
  moveNavigation,
  straightKnightArrows = false,
  livePly,
  historyLabel,
  onDismissOverlay,
}: {
  overlay?: React.ReactNode;
  overlayId?: string;
  moveNavigation?: boolean;
  straightKnightArrows?: boolean;
  livePly?: number;
  historyLabel?: string;
  onDismissOverlay?: () => void;
  badge?: { square: string; content: React.ReactNode };
  fen: string;
  onMove?: (from: string, to: string, promotion?: string) => void;
  onSquare?: (square: string) => void;
  legalMoves?: string[];
  flipped?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  visible?: Set<string>;
  highlights?: string[];
  hint?: string;
  selected?: string | null;
  compact?: boolean;
  blocked?: string[];
  marks?: BoardMark[];
  onMarksChange?: (marks: BoardMark[]) => void;
  onCancel?: () => void;
  onCancelPremoves?: (latestOnly?: boolean) => boolean;
  premoveHighlights?: ReadonlyMap<string, PremoveHighlight>;
  onFlip?: () => void;
  materialFen?: string;
  previewFen?: string;
  playerCountries?: Partial<Record<"w" | "b", string>>;
  playerNames?: Record<"w" | "b", string>;
  evaluation?: { label: string; whitePercent: number; showLabel?: boolean };
  guides?: BoardMark[];
}) {
  const { appearance, setAppearance, tab, detail } = useApp();
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  const sizeKey = boardSizeKey(tab, detail);
  const manualBoardSize =
    appearance.boardSizes?.[sizeKey] ?? appearance.globalBoardSize;
  const resizeGesture = useRef<{ x: number; y: number; size: number; lastX: number; lastY: number; target: number; max: number } | null>(
    null,
  );
  const [resizePreview, setResizePreview] = useState<number | null>(null);
  // A smaller puzzle grid track can prevent the board from growing, so a
  // larger request must update the grid even when ResizeObserver stays silent.
  const requestedBoardSize = useRef(resizePreview ?? manualBoardSize);
  const refreshLayout = useRef<(() => void) | null>(null);
  const [measuredSize, setMeasuredSize] = useState(appearance.boardSize);
  const viewportLimit = useRef<number | null>(null);
  const boardRef = useRef<HTMLDivElement>(null),
    pointer = useRef({ x: 0, y: 0 });
  const [overlayDismissed, setOverlayDismissed] = useState(false);
  useEffect(() => setOverlayDismissed(false), [fen, overlayId]);
  const [selected, setSelected] = useState<string | null>(null),
    [flipOffset, setFlipOffset] = useState(false),
    [promotion, setPromotion] = useState<{
      from: string;
      to: string;
      choices: string[];
      x: number;
      y: number;
      size: number;
      leftwards: boolean;
    } | null>(null),
    [marks, setMarks] = useState<BoardMark[]>([]),
    [drag, setDrag] = useState<{
      from: string;
      symbol: string;
      x: number;
      y: number;
      size: number;
    } | null>(null);
  const gesture = useRef<{
      from: string;
      startX: number;
      startY: number;
      right: boolean;
      color: string;
      moving: boolean;
      pointerId: number;
    } | null>(null),
    suppressClick = useRef(false),
    canceledRight = useRef(false);
  const [startingFlip] = useState(() => fen.split(" ")[1] === "b");
  const initialFlip =
    preferredFlip ?? (disabled ? fen.split(" ")[1] === "b" : startingFlip);
  const flipped = initialFlip !== flipOffset,
    cells = squares(previewFen ?? fen),
    turn = fen.split(" ")[1],
    files = flipped ? "hgfedcba" : "abcdefgh",
    ranks = flipped ? "12345678" : "87654321";
  useControl("flip", () => {
    if (!compact && !boardRef.current?.closest("[hidden]")) {
      if (onFlip) onFlip();
      else setFlipOffset((v) => !v);
    }
  });
  useControl("clearArrows", () => {
    if (!compact && !boardRef.current?.closest("[hidden]")) updateMarks([]);
  });
  useControl("clearMarks", () => {
    updateMarks([]);
    setPromotion(null);
    setSelected(null);
    onCancel?.();
  });
  const previousPosition = useRef({ cells, livePly, overlayId });
  useLayoutEffect(() => {
    const previous = previousPosition.current;
    previousPosition.current = { cells, livePly, overlayId };
    // A reply can arrive while input is locked awaiting our move's acknowledgement.
    // Same-ply corrections can also update the preview FEN during that handshake.
    const continuing = previous.livePly !== undefined && previous.overlayId === overlayId &&
      (livePly === previous.livePly || livePly === previous.livePly + 1);
    setSelected(square => continuing && square && cells[square] &&
      cells[square] === previous.cells[square] ? square : null);
  }, [fen, livePly, overlayId]);
  useEffect(() => {
    setPromotion(null);
    setDrag(current => {
      // An opponent move must not interrupt a piece held for a premove.
      if (current && gesture.current && !gesture.current.right &&
          squares(fen)[current.from] === current.symbol) return current;
      gesture.current = null;
      return null;
    });
    setMarks([]);
  }, [fen]);
  let moves = legalMoves;
  if (!moves)
    try {
      moves = new Chess(fen)
        .moves({ verbose: true })
        .map((m) => m.from + m.to + (m.promotion || ""));
    } catch {
      moves = [];
    }
  const active = previewFen ? null : externalSelected ?? drag?.from ?? selected,
    targets = active
      ? moves.filter((m) => m.startsWith(active)).map((m) => m.slice(2, 4))
      : [];
  const currentMarks = previewFen ? [] : externalMarks || marks;
  function updateMarks(next: BoardMark[]) {
    setMarks(next);
    onMarksChange?.(next);
  }
  function mark(from: string, to: string, color: string) {
    const exists = currentMarks.some(
      (m) => m.from === from && m.to === to && m.color === color,
    );
    updateMarks([
      ...currentMarks.filter((m) => !(m.from === from && m.to === to)),
      ...(exists ? [] : [{ from, to, color }]),
    ]);
  }
  function cancelDrag() {
    const g = gesture.current;
    if (!g || g.right) return false;
    gesture.current = null;
    setDrag(null);
    setSelected(null);
    suppressClick.current = true;
    canceledRight.current = true;
    boardRef.current
      ?.querySelectorAll<HTMLElement>(".board-square")
      .forEach((el) => {
        if (el.hasPointerCapture(g.pointerId))
          el.releasePointerCapture(g.pointerId);
      });
    return true;
  }
  useEffect(() => {
    const mouseDown = (event: MouseEvent) => {
      if (event.button === 2) {
        setSelected(null);
        setPromotion(null);
        cancelRef.current?.();
        if (cancelDrag()) event.preventDefault();
      }
    };
    const contextMenu = (event: MouseEvent) => {
      if (canceledRight.current) {
        event.preventDefault();
        event.stopPropagation();
        canceledRight.current = false;
      }
    };
    // With the left button held, pressing a second button emits pointermove
    // rather than another pointerdown. Also handle mouse-only input.
    const secondaryPress = (event: MouseEvent) => {
      if (gesture.current && !gesture.current.right && event.button === 2 && (event.buttons & 2))
        mouseDown(event);
    };
    window.addEventListener("pointermove", secondaryPress, true);
    window.addEventListener("mousedown", secondaryPress, true);
    window.addEventListener("pointerdown", mouseDown, true);
    window.addEventListener("contextmenu", contextMenu, true);
    return () => {
      window.removeEventListener("pointermove", secondaryPress, true);
      window.removeEventListener("mousedown", secondaryPress, true);
      window.removeEventListener("pointerdown", mouseDown, true);
      window.removeEventListener("contextmenu", contextMenu, true);
    };
  }, []);
  function squareAt(x: number, y: number) {
    const box = boardRef.current!.getBoundingClientRect(),
      size = box.width / 8;
    if (
      x < box.left - size * 0.4 ||
      x > box.right + size * 0.4 ||
      y < box.top - size * 0.4 ||
      y > box.bottom + size * 0.4
    )
      return null;
    const col = Math.max(0, Math.min(7, Math.floor((x - box.left) / size))),
      row = Math.max(0, Math.min(7, Math.floor((y - box.top) / size)));
    return files[col] + ranks[row];
  }
  // Keep the physical drop square for hit testing. Dispatch only the castle
  // notation offered by this position (king destination or rook square).
  function moveTarget(from: string, square: string) {
    const rank = from[1];
    if ((from === "e1" || from === "e8") && square[1] === rank &&
        cells[from] === (rank === "1" ? "K" : "k") && "acgh".includes(square[0])) {
      const short = square[0] === "g" || square[0] === "h";
      const rook = (short ? "h" : "a") + rank;
      const king = (short ? "g" : "c") + rank;
      if (cells[rook] === (rank === "1" ? "R" : "r")) {
        if (moves!.some(m => m.startsWith(from + king))) return king;
        if (moves!.some(m => m.startsWith(from + rook))) return rook;
      }
    }
    return moves!.some(m => m.startsWith(from + square)) ? square : null;
  }
  function dropSquare(from: string, x: number, y: number) {
    const box = boardRef.current!.getBoundingClientRect(), size = box.width / 8;
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
    const direct = squareAt(x, y);
    if (!direct) return null;
    const target = moveTarget(from, direct);
    if (!target) return null;
    const cx = box.left + (files.indexOf(direct[0]) + .5) * size;
    const cy = box.top + (ranks.indexOf(direct[1]) + .5) * size;
    const overlap = Math.max(0,size-Math.abs(x-cx)) * Math.max(0,size-Math.abs(y-cy));
    return overlap >= size*size*.5 - .01 ? target : null;
  }

  function choose(from: string, to: string) {
    setSelected(from);
    const options = moves!.filter((m) => m.startsWith(from + to));
    if (!options.length) return;
    const choices = [
      ...new Set(options.map((m) => m.split(",")[0].slice(4)).filter(Boolean)),
    ].sort((a, b) => "qrbn".indexOf(a) - "qrbn".indexOf(b));
    if (choices.length && !appearance.autoQueen) {
      const size = boardRef.current!.getBoundingClientRect().width / 8,
        x = Math.max(
          size / 2,
          Math.min(innerWidth - size / 2, pointer.current.x),
        ),
        y = Math.max(
          size / 2,
          Math.min(innerHeight - size / 2, pointer.current.y),
        );
      setPromotion({
        from,
        to,
        choices,
        x,
        y,
        size,
        leftwards: x + size * (choices.length - 0.5) > innerWidth,
      });
      return;
    }
    onMove?.(from, to, choices.includes("q") ? "q" : choices[0]);
  }
  function click(square: string) {
    if (blocked.includes(square)) return;
    if (onSquare) {
      onSquare(square);
      return;
    }
    if (disabled || !onMove) return;
    const target = selected && square !== selected && moveTarget(selected, square);
    if (selected && target) {
      choose(selected, target);
      return;
    }
    // Even a pinned or boxed-in piece can be inspected. Legal targets still
    // come exclusively from moveTarget, including captures and castling.
    const canSelect = hidden || (!!cells[square] && (!visible || visible.has(square))) ||
      moves!.some((m) => m.startsWith(square));
    if (!canSelect && document.documentElement.hasAttribute("data-matein4-ios")) {
      onCancelPremoves?.(true);
    }
    setSelected(canSelect ? square : null);
  }
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 },
    pieces =
      Object.values(squares(materialFen || previewFen || fen)).join("") +
      ((materialFen || previewFen || fen).split(" ")[0].match(/\[([^\]]*)\]/)?.[1] || ""),
    imbalance =
      [...pieces].reduce(
        (s, p) =>
          s + (values[p.toLowerCase()] || 0) * (p === p.toUpperCase() ? 1 : -1),
        0,
      ) * (flipped ? -1 : 1);
  function previewBoard(size: number) {
    setResizePreview(size);
    const app = boardRef.current?.closest<HTMLElement>(".app");
    app?.classList.add("manual-boards");
    for (const key of ["--board-max", "--analysis-board-size", "--play-board-size"])
      app?.style.setProperty(key, `${size}px`);
  }
  function finishResize() {
    if (!resizeGesture.current) return;
    const size = boardRef.current!.getBoundingClientRect().width;
    resizeGesture.current = null;
    setResizePreview(null);
    resizeBoard(size);
  }
  function resizeBoard(size: number) {
    const next = Math.max(160, Math.min(1400, Math.round(size)));
    setAppearance((a) => ({
      ...a,
      boardSizes: { ...a.boardSizes, [sizeKey]: next },
    }));
  }
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const reviewNavigation = el.closest(".game-review-layout")?.querySelector(".board-navigation");
    const readHeight = boardViewportHeight();
    const measure = () => {
      const viewportHeight = readHeight();
      if (!el.getClientRects().length) return;
      const rect = el.getBoundingClientRect();
      setMeasuredSize(Math.round(rect.width));
      const column=el.closest<HTMLElement>(".board-column,.master-replay");
      const inset = column ? rect.top - column.getBoundingClientRect().top : 0;
      column?.style.setProperty("--board-center-y", `${inset + rect.height / 2}px`);
      el.parentElement?.style.setProperty("--board-top-offset", `${el.offsetTop}px`);
      el.closest<HTMLElement>(".board-column,.master-replay")
        ?.style.setProperty("--actual-board-width", `${rect.width}px`);
      el.closest<HTMLElement>(".board-column,.master-replay")?.style.setProperty("--board-surface-inset", `${rect.top - el.parentElement!.getBoundingClientRect().top}px`);
      const research=el.closest<HTMLElement>(".research-layout");
      if(research){
        research.style.setProperty("--research-board-height",`${rect.height}px`);
        research.style.setProperty("--research-board-inset",`${rect.top-research.getBoundingClientRect().top}px`);
      }
      const archive=el.closest<HTMLElement>(".master-archive");
      if(archive)archive.style.setProperty("--replay-board-top",`${rect.top-archive.getBoundingClientRect().top}px`);
      // Leave room for material and replay controls; use document position so
      // scrolling never changes the board size while someone is using it.
      // Measure from the uncentered grid so moving the board doesn't change its size limit.
      const puzzleLayout = !compact && column?.parentElement?.matches(".puzzle-layout") ? column.parentElement : null;
      const top = (puzzleLayout ? puzzleLayout.getBoundingClientRect().top + inset : rect.top) + window.scrollY;
      let reserve = 90;
      if (el.closest(".game-review-layout")) {
        reserve = window.innerWidth <= 800 ? 123 : 112;
      } else if (tab === "puzzles") {
        const narrow = window.innerWidth <= 1000;
        const daily = !!el.closest(".daily-puzzle-layout");
        if (el.closest(".puzzle-layout")) {
          reserve = daily
            ? (window.innerWidth <= 760 ? 130 : Math.max(80, top))
            : narrow ? (window.innerWidth <= 760 ? 245 : 185) : 130;
        } else {
          reserve = narrow ? 158 : 56;
        }
      }
      const available = viewportHeight - top - reserve;
      let heightLimit = top < viewportHeight - 80
        ? Math.max(80,available)
        : Math.max(80,viewportHeight - reserve - 100);
      // Center these workspaces using a stable viewport budget, independent
      // of the centered board's changing document position.
      if (!compact && window.innerWidth > 1000 && (tab === "analysis" || tab === "research"))
        heightLimit = Math.max(160, viewportHeight - (tab === "analysis" ? 124 : 156));
      if (!compact && tab === "puzzles" && window.innerWidth > 1000) {
        const layout = el.closest<HTMLElement>(".puzzle-layout");
        const workspace = el.closest<HTMLElement>(".workspace");
        if (layout && workspace) {
          const style = getComputedStyle(workspace);
          const right = parseFloat(style.paddingRight);
          const availableWidth = workspace.clientWidth - parseFloat(style.paddingLeft) - right;
          // Center the actual board in the page, including the space occupied
          // by the sidebar, and keep the right controls independent of it.
          const gap = 24;
          const preferredBoardWidth = Math.min(requestedBoardSize.current ?? heightLimit, heightLimit);
          const panelWidth = Math.max(layout.classList.contains("daily-puzzle-layout") ? 184 : 150, (availableWidth - preferredBoardWidth - gap * 2) / 2);
          const layoutRect=layout.getBoundingClientRect();
          const pageCenter=document.documentElement.clientWidth/2;
          const centerOffset=layoutRect.left+layoutRect.width/2-pageCenter;
          const boardWidth = Math.max(80,Math.min(preferredBoardWidth, 2 * (layoutRect.right - pageCenter - panelWidth - gap),2*(pageCenter-layoutRect.left)));
          for (const [name, value] of Object.entries({
            "--puzzle-board-width": boardWidth,
            "--puzzle-center-offset": centerOffset,
            "--puzzle-panel-width": panelWidth,
            "--puzzle-panel-gap": gap,
            "--puzzle-end-padding": 0,
          })) layout.style.setProperty(name, `${value}px`);
        }
      }
      if (!compact && column) {
        const layout = column.parentElement;
        if (layout?.matches(".chess-layout")) {
          const bounds = layout.getBoundingClientRect();
          layout.style.setProperty("--board-layout-top", `${puzzleLayout ? inset : rect.top - bounds.top}px`);
          if (layout.matches(".analysis-layout")) layout.style.setProperty("--analysis-board-height", `${rect.height}px`);
          if (reviewNavigation) {
            layout.style.setProperty("--review-board-height", `${rect.height}px`);
            const bottom = reviewNavigation.getBoundingClientRect().bottom;
            layout.style.setProperty("--review-moves-height", `${bottom - rect.top}px`);
          }
          if (layout.matches(".play-match, .online-match")) {
            layout.style.setProperty("--match-center", `${document.documentElement.clientWidth / 2 - bounds.left}px`);
          }
        }
      }
      // Let the layout place its controls immediately beside the largest
      // board that fits vertically, rather than reserving an oversized column.
      if (!compact) {
        const layout = el.closest<HTMLElement>(".chess-layout");
        const nextLimit = `${Math.floor(heightLimit)}px`;
        if (layout && layout.style.getPropertyValue("--auto-board-limit") !== nextLimit)
          layout.style.setProperty("--auto-board-limit", nextLimit);
      }
      // A centered board expands on both sides. Its current left edge moves
      // as it shrinks, so bound the width from the surrounding workspace.
      const layoutLeft = column?.closest(".chess-layout")?.getBoundingClientRect().left;
      const widthLimit = Math.max(0, window.innerWidth - (layoutLeft ?? rect.left) - 12);
      const limit = Math.floor(Math.min(heightLimit,widthLimit));
      if (!resizeGesture.current && !compact && viewportLimit.current !== limit) {
        // Apply the limit before centering, without waiting for a React render.
        el.parentElement!.style.setProperty("--viewport-board-limit", limit + "px");
        viewportLimit.current = limit;
      }
      if (puzzleLayout) {
        const boardHeight = el.getBoundingClientRect().height;
        const space = Math.max(0, (viewportHeight - boardHeight) / 2 - top);
        // Keep navigation and the stacked daily controls visible on short screens.
        const topSpace = puzzleLayout.classList.contains("daily-puzzle-layout")
          ? Math.min(space, Math.max(0, available - boardHeight))
          : space;
        puzzleLayout.style.setProperty("--puzzle-top-space", topSpace + "px");
      }
    };
    refreshLayout.current = measure;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (reviewNavigation) observer.observe(reviewNavigation);
    if (el.parentElement) observer.observe(el.parentElement);
    if (!compact) {
      const layoutColumn = el.closest(".chess-layout > .board-column");
      if (layoutColumn) observer.observe(layoutColumn);
      const workspace=el.closest(".workspace");
      if(workspace)observer.observe(workspace);
    }
    window.addEventListener("resize", measure);
    let active = true;
    document.fonts.ready.then(() => { if (active) measure(); });
    measure();
    return () => { active = false; refreshLayout.current = null; observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [tab, compact]);
  useLayoutEffect(() => {
    requestedBoardSize.current = resizePreview ?? manualBoardSize;
    if (tab === "puzzles" && !compact) refreshLayout.current?.();

    // Only clamp a drag after its requested width has reached the DOM.
    // Observer callbacks can still see the preceding frame during rapid moves.
    const gesture = resizeGesture.current;
    if (!gesture || gesture.target !== resizePreview || !boardRef.current) return;
    const width = boardRef.current.getBoundingClientRect().width;
    if (gesture.target > width + .75) {
      gesture.size = gesture.target = width;
      gesture.x = gesture.lastX;
      gesture.y = gesture.lastY;
    }
  }, [resizePreview, manualBoardSize, tab, compact]);
  function coord(square: string) {
    return {
      x: ((files.indexOf(square[0]) + 0.5) * 100) / 8,
      y: ((ranks.indexOf(square[1]) + 0.5) * 100) / 8,
    };
  }
  return (
    <div
      className={`board-frame ${compact ? "compact-frame" : ""}`}
      style={
        {
          maxWidth: compact ? undefined : "var(--viewport-board-limit, max(160px, calc(100svh - 230px)))",
          ...(!compact && (resizePreview ?? manualBoardSize) ? { width: `min(100%, ${resizePreview ?? manualBoardSize}px)`, flex: "0 1 auto" } : {}),
        }
      }
    >
      {playerNames && (["b", "w"] as const).map(color => (
        <span key={color} className="board-player-name" data-color={color}
          data-edge={(color === "w") === flipped ? "top" : "bottom"}
          >
          <CountryFlag country={playerCountries?.[color]}/><span title={playerNames[color]}>{playerNames[color]}</span>
        </span>
      ))}
      {historyLabel && <span className="history-label" role="status">{historyLabel}</span>}
      {evaluation && <div className="eval-meter board-edge-evaluation" role="img"
        aria-label={`Evaluation ${evaluation.label}`} data-flipped={flipped}>
        <div style={{ height: `${evaluation.whitePercent}%` }} />
        {evaluation.showLabel && <strong className="analysis-score"
          data-side={evaluation.whitePercent < 50 ? "black" : "white"}
          data-end={(evaluation.whitePercent < 50) !== flipped ? "top" : "bottom"}>
          {evaluation.label}
        </strong>}
      </div>}
      {imbalance < 0 && (
        <div
          className="material-advantage material-top"
          aria-label={`Material advantage for ${flipped ? "White" : "Black"}: +${Math.abs(imbalance)}`}
        >
          <b>+{Math.abs(imbalance)}</b>
        </div>
      )}
      <div
        ref={boardRef}
        className={`board ${compact ? "compact-board" : ""}`}
        role="group"
        aria-label="Chessboard"
        style={
          {
            "--light-square": appearance.light,
            "--dark-square": appearance.dark,
          } as React.CSSProperties
        }
        onPointerDownCapture={(e) => {
          if (!pendingMark && e.button === 0 && currentMarks.length) updateMarks([]);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (cancelDrag() || canceledRight.current) {
            canceledRight.current = false;
            return;
          }
          if (onCancelPremoves?.()) return;
          onCancel?.();
        }}
        onPointerMove={(e) => {
          pointer.current = { x: e.clientX, y: e.clientY };
          const g = gesture.current;
          if (!g || g.pointerId !== e.pointerId) return;
          const threshold = e.pointerType === "touch" ? 10 : 4;
          if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > threshold)
            g.moving = true;
          if (!g.right && g.moving && cells[g.from])
            setDrag({
              from: g.from,
              symbol: cells[g.from],
              x: e.clientX,
              y: e.clientY,
              size: boardRef.current!.clientWidth / 8,
            });
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          if (!g || g.pointerId !== e.pointerId) return;
          gesture.current = null;
          setDrag(null);
          if (g.right) {
            suppressClick.current = true;
            const to = squareAt(e.clientX, e.clientY);
            if (to) mark(g.from, to, g.color);
            return;
          }
          // A touch can finish without a browser click. Commit the tap once
          // on release, even when the finger drifted within the same square.
          if (e.pointerType === "touch" && (!g.moving || squareAt(e.clientX, e.clientY) === g.from)) {
            suppressClick.current = true;
            click(g.from);
            return;
          }
          if (g.moving) {
            suppressClick.current = true;
            const to = dropSquare(g.from, e.clientX, e.clientY);
            if (to && to !== g.from) choose(g.from, to);
            else setSelected(g.from);
          }
        }}
        onPointerCancel={(e) => {
          const g = gesture.current;
          if (g?.pointerId !== e.pointerId) return;
          if (g && !g.right) setSelected(g.from);
          gesture.current = null;
          setDrag(null);
        }}
      >
        {[...ranks].flatMap((rank, row) =>
          [...files].map((file, col) => {
            const square = file + rank,
              piece = cells[square],
              fogged = visible && !visible.has(square),
              concealed = hidden || fogged,
              queued = !concealed && premoveHighlights?.get(square),
              squareMark = [...guides, ...currentMarks].reverse().find(m => m.from === square && m.to === square),
              isDark = (file.charCodeAt(0) - 97 + 8 - Number(rank)) % 2 === 1;
            return (
              <button
                key={square}
                className={`board-square ${isDark ? "dark" : "light"} ${active === square ? "selected" : ""} ${hint === square ? "hinted" : ""} ${appearance.lastMove && highlights.includes(square) ? "last-move" : ""} ${fogged ? "fogged" : ""} ${blocked.includes(square) ? "dropped-square" : ""} ${drag?.from === square ? "drag-origin" : ""}`}
                aria-label={`${square}${blocked.includes(square) ? ", unavailable" : !concealed && piece ? `, ${piece === "*" ? "duck" : `${piece === piece.toUpperCase() ? "white" : "black"} ${names[piece.toLowerCase()] || piece}`}` : ", empty"}`}
                data-annotation={squareMark?.color}
                style={squareMark && !fogged && !blocked.includes(square) ? { background: squareMark.color } : undefined}
                aria-pressed={active === square}
                aria-description={queued ? queued.count > 1 ? `Used by ${queued.count} queued premoves`
                  : queued.destination ? "Queued premove destination" : "Queued premove origin" : undefined}
                aria-disabled={
                  blocked.includes(square) || (disabled && !onSquare)
                }
                onClick={(e) => {
                  if (!suppressClick.current || e.detail === 0) click(square);
                  suppressClick.current = false;
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === "touch" && !e.isPrimary) return;
                  if (e.button === 0) suppressClick.current = false;
                  pointer.current = { x: e.clientX, y: e.clientY };
                  const touchMark = !compact && e.button === 0 ? pendingMark : undefined;
                  if (e.button === 2 || touchMark) {
                    if (touchMark) selectMark();
                    setSelected(null);
                    e.preventDefault();
                    if (cancelDrag() || canceledRight.current) return;
                    if (!touchMark && onCancelPremoves?.()) {
                      gesture.current = null;
                      return;
                    }
                    if (!touchMark && onCancel) {
                      onCancel();
                      return;
                    }
                    const modifier = e.shiftKey
                      ? "shift"
                      : e.altKey
                        ? "alt"
                        : e.ctrlKey || e.metaKey
                          ? "ctrl"
                          : "none";
                    const key =
                      Object.entries({
                        ...defaultControls,
                        ...appearance.controls,
                      }).find(
                        ([k, v]) => k.startsWith("mark") && v === modifier,
                      )?.[0] || "mark";
                    const colors = {
                      mark: appearance.markColors?.green || annotationColors.green,
                      markBlue: appearance.markColors?.blue || annotationColors.blue,
                      markRed: appearance.markColors?.red || annotationColors.red,
                      markGold: appearance.markColors?.gold || annotationColors.gold,
                    };
                    gesture.current = {
                      from: square,
                      startX: e.clientX,
                      startY: e.clientY,
                      right: true,
                      color: colors[touchMark ?? key as keyof typeof colors] || colors.mark,
                      moving: false,
                      pointerId: e.pointerId,
                    };
                    e.currentTarget.setPointerCapture(e.pointerId);
                    return;
                  }
                  if (
                    e.button !== 0 ||
                    disabled ||
                    !onMove ||
                    !piece ||
                    concealed ||
                    blocked.includes(square)
                  )
                    return;
                  gesture.current = {
                    from: square,
                    startX: e.clientX,
                    startY: e.clientY,
                    right: false,
                    color: "",
                    moving: false,
                    pointerId: e.pointerId,
                  };
                  setDrag({
                    from: square,
                    symbol: piece,
                    x: e.clientX,
                    y: e.clientY,
                    size: boardRef.current!.clientWidth / 8,
                  });
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onKeyDown={(e) => {
                  // Leave move shortcuts to the game. Shift + arrows still
                  // moves keyboard focus between individual squares.
                  if (moveNavigation && !e.shiftKey && e.key.startsWith("Arrow")) return;
                  let delta = 0;
                  if (e.key === "ArrowRight") delta = 1;
                  if (e.key === "ArrowLeft") delta = -1;
                  if (e.key === "ArrowUp") delta = -8;
                  if (e.key === "ArrowDown") delta = 8;
                  if (delta) {
                    e.preventDefault();
                    e.stopPropagation();
                    const buttons =
                      e.currentTarget.parentElement?.querySelectorAll("button");
                    buttons?.[
                      Math.max(0, Math.min(63, row * 8 + col + delta))
                    ]?.focus();
                  }
                }}
              >
                {queued && <span className="board-premove-marker" aria-hidden="true"
                  data-count={queued.count}
                  style={{ backgroundColor: `hsl(116 60% ${77 - 8 * Math.log2(queued.count)}%)` }} />}
                {badge?.square === square && <span className="board-move-badge">{badge.content}</span>}
                {!concealed && piece && <Piece symbol={piece} />}{" "}
                {!fogged && appearance.coordinates && col === 0 && (
                  <span className="rank">{rank}</span>
                )}
                {!fogged && appearance.coordinates && row === 7 && (
                  <span className="file">{file}</span>
                )}
                {appearance.legalMoves &&
                  !hidden &&
                  !fogged &&
                  targets.includes(square) && (
                    <span className={piece ? "legal-capture" : "legal-dot"} />
                  )}
              </button>
            );
          }),
        )}
        <svg className="board-marks" viewBox="0 0 100 100" aria-hidden="true">
          {[...guides, ...currentMarks].map((m, i) => {
            const a = coord(m.from),
              b = coord(m.to);
            if (m.from === m.to) return null;
            const dx = Math.abs(b.x - a.x),
              dy = Math.abs(b.y - a.y);
            const knight = !straightKnightArrows &&
              ((dx === 25 && dy === 12.5) || (dy === 25 && dx === 12.5));
            const elbow = knight
              ? dx > dy
                ? { x: b.x, y: a.y }
                : { x: a.x, y: b.y }
              : a;
            const angle = Math.atan2(b.y - elbow.y, b.x - elbow.x),
              end = {
                x: b.x - Math.cos(angle) * 3,
                y: b.y - Math.sin(angle) * 3,
              };
            return (
              <g
                key={i}
                data-move={m.from + m.to}
                stroke={m.color}
                fill={m.color}
                opacity={m.opacity ?? 1}
              >
                {knight ? (
                  <polyline
                    points={`${a.x},${a.y} ${elbow.x},${elbow.y} ${end.x},${end.y}`}
                    fill="none"
                    strokeWidth={Math.max(0.7, Math.min(4, m.weight || 2.3))}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={end.x}
                    y2={end.y}
                    strokeWidth={Math.max(0.7, Math.min(4, m.weight || 2.3))}
                    strokeLinecap="round"
                  />
                )}
                <path
                  d={`M ${b.x} ${b.y} L ${b.x - Math.cos(angle - 0.55) * 5} ${b.y - Math.sin(angle - 0.55) * 5} L ${b.x - Math.cos(angle + 0.55) * 5} ${b.y - Math.sin(angle + 0.55) * 5} Z`}
                />
                {m.label && (
                  <text
                    x={(a.x + b.x) / 2}
                    y={(a.y + b.y) / 2 - 1.7}
                    textAnchor="middle"
                    fill="var(--text)"
                    stroke="var(--base)"
                    strokeWidth=".8"
                    paintOrder="stroke"
                    fontSize="3.3"
                    fontWeight="700"
                  >
                    {m.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {overlay && !overlayDismissed && <div className="board-result-overlay"
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
          onClick={e => {
            e.stopPropagation();
            if ((e.target as Element).closest(".game-result-banner, .throne-round-result")) return;
            setOverlayDismissed(true);
            onDismissOverlay?.();
          }}>{overlay}</div>}
      </div>
        {!compact && <div
          className="board-resize-handle"
          role="slider"
          aria-label="Resize board"
          title="Drag to resize · double-click to reset"
          aria-valuemin={Math.min(160,measuredSize)}
          aria-valuemax={1400}
          aria-valuenow={measuredSize}
          aria-valuetext={`${measuredSize} pixels`}
          tabIndex={0}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setAppearance((a) => {
              const sizes = { ...a.boardSizes };
              delete sizes[sizeKey];
              return { ...a, boardSizes: sizes };
            });
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            resizeGesture.current = {
              x: e.clientX,
              y: e.clientY,
              size: boardRef.current!.getBoundingClientRect().width,
              lastX: e.clientX, lastY: e.clientY,
              target: boardRef.current!.getBoundingClientRect().width,
              max: Math.max(160, Math.min(1400, viewportLimit.current ?? innerHeight - 120)),
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!resizeGesture.current) return;
            e.preventDefault();
            e.stopPropagation();
            const r = resizeGesture.current;
            r.lastX = e.clientX;
            r.lastY = e.clientY;
            const delta = ((e.clientX - r.x) - (e.clientY - r.y));
            const desired = r.size + delta;
            r.target = Math.max(160, Math.min(r.max, desired));
            previewBoard(r.target);
            if (desired !== r.target) {
              r.size = r.target;
              r.x = e.clientX;
              r.y = e.clientY;
            }
          }}
          onPointerUp={(e) => {
            if (!resizeGesture.current) return;
            e.stopPropagation();
            finishResize();
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          onPointerCancel={finishResize}
          onKeyDown={(e) => {
            if (
              ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"].includes(
                e.key,
              )
            ) {
              e.preventDefault();
              e.stopPropagation();
              resizeBoard(
                measuredSize +
                  (["ArrowRight", "ArrowUp"].includes(e.key) ? 20 : -20),
              );
            }
          }}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M3 13 13 3M5 3h8v8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>}
      {imbalance > 0 && (
        <div
          className={`material-imbalance ${compact ? "compact-material" : ""}`}
          aria-label={`Material advantage for ${flipped ? "Black" : "White"}: +${imbalance}`}
        >
          <b>+{imbalance}</b>
        </div>
      )}
      {drag && (
        <div
          className="drag-piece"
          style={{
            left: drag.x - drag.size / 2,
            top: drag.y - drag.size / 2,
            width: drag.size,
            height: drag.size,
          }}
        >
          <Piece symbol={drag.symbol} />
        </div>
      )}
      {promotion && (
        <>
          <div
            className="promotion-dismiss"
            onPointerDown={() => setPromotion(null)}
          />
          <div
            className="promotion-inline"
            role="dialog"
            aria-label="Promote pawn"
            onKeyDown={(e) => {
              if (
                e.key.toLowerCase() ===
                (appearance.controls?.clearMarks || "Escape").toLowerCase()
              ) {
                e.preventDefault();
                e.stopPropagation();
                setSelected(promotion.from);
                setPromotion(null);
              }
            }}
            style={{
              left: promotion.x - promotion.size / 2,
              top: promotion.y - promotion.size / 2,
              flexDirection: promotion.leftwards ? "row-reverse" : "row",
              transform: promotion.leftwards
                ? `translateX(-${promotion.size * (promotion.choices.length - 1)}px)`
                : undefined,
            }}
          >
            {promotion.choices.map((p, i) => (
              <button
                key={p}
                autoFocus={i === 0}
                style={{ width: promotion.size, height: promotion.size }}
                aria-label={`Promote to ${names[p]}`}
                onClick={() => {
                  onMove?.(promotion.from, promotion.to, p);
                  setSelected(promotion.from);
                  setPromotion(null);
                }}
              >
                <Piece symbol={turn === "w" ? p.toUpperCase() : p} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
