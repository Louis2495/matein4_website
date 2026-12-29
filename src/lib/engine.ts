import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { base } from "./store";
export type EngineLine = {
  depth: number;
  score: number;
  mate: number | null;
  moves: string[];
  rank: number;
};
export function search(
  fen: string,
  {
    time = 1200,
    infinite = false,
    multiPV = 1,
    elo = 3190,
    signal,
    onInfo,
    worker: reusableWorker,
    depth,
  }: {
    worker?: Worker;
    depth?: number;
    time?: number;
    infinite?: boolean;
    multiPV?: number;
    elo?: number;
    signal?: AbortSignal;
    onInfo?: (line: EngineLine, bound: boolean) => void;
  } = {},
): Promise<{ best: string; lines: EngineLine[] }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Canceled", "AbortError"));
      return;
    }
    const worker = reusableWorker || new Worker(
      new URL(`${base}engine/stockfish-19-lite-single.js`, document.baseURI),
    );
    const lines: EngineLine[] = [];
    let finished = false;
    const finish = (error?: Error, best = "") => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      if (!reusableWorker || error) worker.terminate();
      signal?.removeEventListener("abort", abort);
      error ? reject(error) : resolve({ best, lines: lines.filter(Boolean) });
    };
    const abort = () => finish(new DOMException("Canceled", "AbortError"));
    signal?.addEventListener("abort", abort);
    const timeout = setTimeout(
      () => finish(new Error("Engine timed out. Try again.")),
      Math.max(25000, time + 12000),
    );
    worker.onerror = () =>
      finish(
        new Error(
          "Stockfish could not start. Reload or check WebAssembly support.",
        ),
      );
    worker.onmessage = (e) => {
      const text = String(e.data);
      if (text === "uciok") {
        if (!reusableWorker) worker.postMessage("setoption name Hash value 32");
        worker.postMessage(`setoption name MultiPV value ${multiPV}`);
        worker.postMessage("setoption name Skill Level value 20");
        worker.postMessage("setoption name UCI_LimitStrength value false");
        if (elo < 1320) {
          worker.postMessage("setoption name UCI_LimitStrength value false");
          worker.postMessage("setoption name Skill Level value 0");
        } else if (elo < 3190) {
          worker.postMessage("setoption name UCI_LimitStrength value true");
          worker.postMessage(
            `setoption name UCI_Elo value ${Math.max(1320, Math.min(3190, elo))}`,
          );
        }
        worker.postMessage("isready");
      } else if (text === "readyok") {
        worker.postMessage(`position fen ${fen}`);
        if (infinite) clearTimeout(timeout);
        worker.postMessage(infinite ? "go infinite" : `go ${depth ? `depth ${depth} ` : ""}movetime ${time}`);
      } else if (text.startsWith("info ") && text.includes(" pv ")) {
        const depth = Number(text.match(/depth (\d+)/)?.[1] || 0),
          rank = Number(text.match(/multipv (\d+)/)?.[1] || 1);
        const cp = text.match(/score cp (-?\d+)/),
          mate = text.match(/score mate (-?\d+)/);
        if (!cp && !mate) return;
        const sign = fen.split(" ")[1] === "w" ? 1 : -1;
        const line = {
          depth,
          rank,
          score: cp
            ? Number(cp[1]) * sign
            : mate
              ? (Number(mate[1]) > 0 ? 10000 : -10000) * sign
              : 0,
          mate: mate ? Number(mate[1]) * sign : null,
          moves: text.split(" pv ")[1].trim().split(/\s+/),
        };
        // A failed aspiration window only establishes a bound. A timed
        // search can end here before Stockfish reports the exact score.
        const bound = /\b(?:lowerbound|upperbound)\b/.test(text);
        if (!bound) lines[rank - 1] = line;
        onInfo?.(line, bound);
      } else if (text.startsWith("bestmove"))
        finish(undefined, text.split(" ")[1] || "");
    };
    worker.postMessage("uci");
  });
}
// A shorter variation can be complete when the game actually ends.
function endsGame(fen: string, moves: string[]) {
  const board = new Chess(fen);
  try {
    for (const move of moves) board.move(move);
    return board.isGameOver();
  } catch {
    return false;
  }
}

export function useEngine(fen: string, enabled: boolean, multiPV = 1, visiblePlies = 0) {
  const [lines, setLines] = useState<EngineLine[]>([]),
    [status, setStatus] = useState("Idle"),
    [error, setError] = useState("");
  const [liveLine, setLiveLine] = useState<EngineLine>();
  const position = useRef("");
  useEffect(() => {
    // Changing the number of lines restarts Stockfish at depth one.
    if (visiblePlies && enabled && position.current === fen)
      setLines(prev => prev.slice(0, multiPV));
    else {
      setLines([]);
      setLiveLine(undefined);
    }
    position.current = enabled ? fen : "";
    setError("");
    if (!enabled) {
      setStatus("Idle");
      return;
    }
    const c = new AbortController();
    setStatus("Analyzing");
    search(fen, {
      infinite: true,
      multiPV,
      signal: c.signal,
      onInfo: (line, bound) => {
        if (c.signal.aborted || bound) return;
        // Depth and evaluation can advance while the move table waits.
        if (visiblePlies && line.rank === 1) setLiveLine(line);
        setLines((prev) => {
          const index = line.rank - 1;
          if (visiblePlies) {
            // Wait for an opening sequence, then never truncate a displayed line.
            const required = Math.min(visiblePlies, Math.max(3, prev[index]?.moves.length ?? 0));
            if (line.moves.length < required && !endsGame(fen, line.moves)) return prev;
          }
          const next = [...prev];
          if (visiblePlies && multiPV > 1) {
            // Stockfish reranks one line at a time. Keep the stronger slot and
            // move its previous candidate down until the other ranks arrive.
            const duplicate = prev.findIndex(other => other?.moves[0] === line.moves[0]);
            if (duplicate >= 0 && duplicate < index) return prev;
            if (duplicate > index) {
              const displaced = prev[index];
              if (displaced) next[duplicate] = {...displaced, rank: duplicate + 1};
              else delete next[duplicate];
            }
          }
          next[index] = line;
          return next;
        });
      },
    })
      .then(() => {
        if (!c.signal.aborted) setStatus("Complete");
      })
      .catch((e) => {
        if (e.name !== "AbortError") {
          setError(e.message);
          setStatus("Unavailable");
        }
      });
    return () => c.abort();
  }, [fen, enabled, multiPV, visiblePlies]);
  if (position.current !== fen || !enabled) return { lines: [], liveLine: undefined, status, error };
  return { lines, liveLine, status, error };
}
// Only the fill can carry over between positions. Keep labels and engine
// suggestions tied to the current board, and accept a genuine zero score.
export function useBarValue(value: number | undefined, initial = 0, scope?: string) {
  const last = useRef({scope, value:initial});
  const shown = value ?? (last.current.scope === scope ? last.current.value : initial);
  useLayoutEffect(() => { last.current = {scope, value:shown}; }, [scope, shown]);
  return shown;
}

// A score is only valid for the position that produced it.
export function useSettledEvaluation(fen: string, line?: EngineLine) {
  const latest = useRef(line);
  latest.current = line;
  const [settled, setSettled] = useState<{fen: string; line: EngineLine}>();
  useEffect(() => {
    // Give early estimates time to settle, including transient 0.00 lines.
    // On slower devices allow depth 12 once the search has had 1.35s.
    let ticks = 0;
    const timer = setInterval(() => {
      const candidate = latest.current;
      ticks++;
      if (candidate && (candidate.depth >= (ticks < 3 ? 15 : 12) || candidate.mate !== null))
        setSettled(prev => prev?.fen === fen && prev.line === candidate ? prev : { fen, line: candidate });
    }, 450);
    return () => clearInterval(timer);
  }, [fen]);
  return settled?.fen === fen ? settled.line : undefined;
}
export function sanLine(fen: string, moves: string[]) {
  try {
    const c = new Chess(fen);
    return moves
      .slice(0, 12)
      .map((m) => c.move(m).san)
      .join(" ");
  } catch {
    return moves.slice(0, 8).join(" ");
  }
}
export function scoreLabel(line?: EngineLine) {
  return !line
    ? "—"
    : line.mate !== null
      ? `M${line.mate}`
      : `${line.score >= 0 ? "+" : ""}${(line.score / 100).toFixed(2)}`;
}
