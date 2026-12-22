import type { Ratings } from "./detectiveFilters.ts";

export function publicRatings(site: "Chess.com" | "Lichess", data: unknown): Ratings | undefined {
  if (!data || typeof data !== "object" || Array.isArray(data) || "error" in data) return;
  const source = site === "Chess.com" ? data : "perfs" in data && data.perfs;
  if (!source || typeof source !== "object" || Array.isArray(source)) return;
  const ratings: Ratings = {};
  for (const [key, entry] of Object.entries(source)) {
    const mode = site === "Chess.com" ? /^chess_(rapid|blitz|bullet|daily)$/.exec(key)?.[1] : key;
    if (!mode || !["rapid", "blitz", "bullet", "daily", "classical"].includes(mode)) continue;
    if (site === "Lichess" && entry?.games === 0) continue;
    const raw = site === "Chess.com" ? entry?.last?.rating : entry?.rating;
    const rating = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
    if (Number.isSafeInteger(rating) && rating > 0)
      ratings[(mode === "classical" ? "standard" : mode) as keyof Ratings] = rating;
  }
  return ratings;
}
