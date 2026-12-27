import type { Library } from "./types";

// Dates are local calendar labels. Compare them in UTC to avoid 23/25-hour days.
export function dailyStreak(history: Library["progress"]["daily"], today: string) {
  const day = 86400000;
  const now = Date.parse(today);
  let current = 0, best = 0, previous = -Infinity;
  for (const date of Object.keys(history).sort()) {
    const time = Date.parse(date);
    if (!history[date]?.completed || !Number.isFinite(time) || time > now) continue;
    current = time - previous === day ? current + 1 : 1;
    best = Math.max(best, current);
    previous = time;
  }
  return { current: now - previous <= day ? current : 0, best };
}
