import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { scoutSearch } from "../lib/scoutSearch";
import { scoreLabel, useBarValue } from "../lib/engine";

type Evaluation = { label: string; whitePercent: number };
const cache = new Map<string, Evaluation>();


export function useScoutEvaluation(fen: string): Evaluation {
  const [last, setLast] = useState<{fen: string; value?: Evaluation}>();
  useEffect(() => {
    if (cache.has(fen)) return;
    const controller = new AbortController();
    const { signal } = controller;
    function show(value: Evaluation) {
      if (signal.aborted) return;
      cache.set(fen, value);
      if (cache.size > 256) cache.delete(cache.keys().next().value!);
      setLast({ fen, value });
    }
    const board = new Chess(fen);
    if (board.isGameOver()) {
      const mate = board.isCheckmate();
      show({ label: mate ? "checkmate" : "draw", whitePercent: mate ? (board.turn() === "w" ? 0 : 100) : 50 });
      return;
    }
    // Avoid starting a search for every move crossed by the pointer.
    const timer = window.setTimeout(async () => {
      const engine = scoutSearch(signal);
      try {
        const line = (await engine.evaluate(fen, { time: 350, depth: 14 })).lines[0];
        if (!line) throw Error("No evaluation");
        show({ label: scoreLabel(line), whitePercent: line.mate
          ? (line.score > 0 ? 100 : 0) : 50 + Math.tanh(line.score / 450) * 46 });
      } catch {
        if (!signal.aborted) setLast({fen});
      } finally { engine.close(); }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fen]);
  const value = cache.get(fen) ?? (last?.fen === fen ? last.value : undefined);
  const whitePercent = useBarValue(value?.whitePercent, 50);
  return {whitePercent, label:value?.label ?? (last?.fen === fen ? "unavailable" : "pending")};
}
