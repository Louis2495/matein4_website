import { useEffect, useState } from "react";
import { dailyIndex, dailyPool, packSize } from "./dailyPuzzle";
import { hasCachedData, loadData } from "./store";
import type { PuzzleData } from "./types";

declare const __DAILY_PACKS__: { count: number; version: string } | null;

async function puzzlesFor(date: string | undefined, savedId: string | undefined) {
  if (date && __DAILY_PACKS__ && !hasCachedData("puzzles")) {
    const index = dailyIndex(date, __DAILY_PACKS__.count);
    const name = `daily/${__DAILY_PACKS__.version}-${Math.floor(index / packSize)}`;
    // Offline installs keep the full collection. A pack may also be missing
    // during a deployment, or an older saved puzzle may be in another pack.
    const pack = await loadData<PuzzleData[]>(name).catch(() => null);
    const puzzle = pack?.[index % packSize];
    if (puzzle?.id && (!savedId || puzzle.id === savedId)) return [puzzle];
  }
  const all = await loadData<PuzzleData[]>("puzzles");
  if (!date) return all;
  const saved = savedId && all.find(p => p.id === savedId);
  if (saved) return [saved];
  const choices = dailyPool(all);
  return [choices[dailyIndex(date, choices.length)]];
}

export function usePuzzleData(date?: string, savedId?: string) {
  const [result, setResult] = useState<{date?: string; data?: PuzzleData[]; error?: string}>();
  useEffect(() => {
    let active = true;
    puzzlesFor(date, savedId).then(
      data => { if (active) setResult({date, data}); },
      error => { if (active) setResult({date, error: error.message}); },
    );
    return () => { active = false; };
  }, [date, savedId]);
  return result && result.date === date ? result : {};
}
