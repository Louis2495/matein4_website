import type { EngineLine } from "./engine";

type Evaluation = { best: string; lines: EngineLine[] };
const positions = new Map<string, Evaluation>();

export function cachedReview(fen: string, depth = 16) {
  const entry = positions.get(fen);
  const line = entry?.lines[0];
  return line && (line.depth >= depth || line.mate !== null) ? entry : undefined;
}

export function cacheReview(fen: string, entry: Evaluation) {
  const line = entry.lines[0];
  if (!line?.moves.length || line.depth < (positions.get(fen)?.lines[0]?.depth ?? 0)) return;
  positions.delete(fen);
  // Use the move from the completed variation, even if a timed search
  // switched candidates just before the cutoff.
  positions.set(fen, { best: line.moves[0], lines: entry.lines });
  while (positions.size > 512) positions.delete(positions.keys().next().value!);
}
