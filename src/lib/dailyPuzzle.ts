import type { PuzzleData } from "./types";

// Build and browser must use the same ordering, regardless of device locale.
export function dailyPool(puzzles: PuzzleData[]) {
  const eligible = puzzles
    .filter(p => p.sourceRating >= 1000 && p.sourceRating <= 2200)
    .sort((a,b) => a.id.localeCompare(b.id, "en"));
  return eligible.length ? eligible : puzzles.slice(0,1);
}

export function dailyIndex(date: string, count: number) {
  let hash = 14695981039346656037n;
  for (const b of new TextEncoder().encode(date))
    hash = BigInt.asUintN(64, (hash ^ BigInt(b)) * 1099511628211n);
  return Number(hash % BigInt(count));
}

export const packSize = 32;
