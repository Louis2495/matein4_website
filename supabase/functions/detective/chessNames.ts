import { displayMatches, isHandleQuery, key } from "../../../src/lib/detectiveNames.ts";
import { wordDigest, type BioStore } from "./lichess.ts";

let pause = 0;
export function createChessSearch(store: BioStore, secret: string) {
  const digest = wordDigest(secret, "chess");
  return async (full: string, short: string, leads: string[], signal: AbortSignal) => {
    const terms = key(short).split(" ").filter(Boolean);
    const matches: string[] = [];
    if (Date.now() < pause || !terms.length) return { matches, checked: 0 };
    const previous = isHandleQuery(full)
      ? []
      : await store.lookup(await Promise.all(terms.slice(0, 8).map(digest)));
    const ids = new Set(
      [...previous, ...leads]
        .filter((id) => typeof id === "string" && /^[a-z0-9_-]{2,30}$/i.test(id))
        .map((id) => id.toLowerCase()),
    );
    const entries = [];
    // Names are read from the published API, never from user-submitted text.
    for (const username of [...ids].slice(0, 8)) {
      if (signal.aborted) break;
      try {
        const res = await fetch("https://api.chess.com/pub/player/" + username, {
          headers: { "User-Agent": "Matein4Detective/1.0 (+https://matein4.com/)" },
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]),
        });
        if (res.status === 429) {
          pause = Date.now() + 60000;
          break;
        }
        if (res.status === 404) {
          if (previous.includes(username)) entries.push({ username, words: [] });
          continue;
        }
        if (!res.ok) break;
        const p = await res.json();
        if (p.username?.toLowerCase() !== username) continue;
        const name = typeof p.name === "string" ? p.name : "";
        if (!isHandleQuery(full) && displayMatches(name, full, short)) matches.push(username);
        const words = await Promise.all(
          [...new Set(key(name).split(" ").filter(Boolean))].slice(0, 12).map(digest),
        );
        if (words.length || previous.includes(username)) entries.push({ username, words });
      } catch {
        break;
      }
    }
    if (entries.length) await store.refresh(entries);
    return { matches, checked: entries.length };
  };
}
