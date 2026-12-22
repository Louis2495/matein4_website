import { mentionsName } from "../../../src/lib/detectiveNames.ts";

// Mwmbl indexes page text, so these leads do not require a name-like username.
// Treat excerpts as clues only. Never request a URL supplied by the search engine.
export async function profileSearch(full: string, short: string, signal: AbortSignal) {
  const chess = new Set<string>(),
    lichess = new Set<string>();
  const excerpts = new Set<string>();
  let completed = 0;
  await Promise.all(
    ["chess.com", "lichess.org"].map(async (domain) => {
      try {
        const url = new URL("https://api.mwmbl.org/api/v2/search/");
        url.searchParams.set("q", short + " " + domain);
        const response = await fetch(url.href, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
          redirect: "error",
          headers: {
            Accept: "application/json",
            "User-Agent": "Matein4Detective/1.0 (+https://matein4.com/)",
          },
        });
        if (!response.ok) return;
        const { results } = await response.json();
        if (!Array.isArray(results)) return;
        completed++;
        for (const hit of results.slice(0, 50)) {
          if (typeof hit?.url !== "string") continue;
          const match =
            /^https:\/\/(?:www\.)?(chess\.com\/member|lichess\.org\/@)\/([a-z0-9_-]{2,30})\/?(?:[?#].*)?$/i.exec(
              hit.url,
            );
          if (!match) continue;
          const site = match[1].toLowerCase().startsWith("chess") ? "chess" : "lichess";
          const username = match[2].toLowerCase();
          (site === "chess" ? chess : lichess).add(username);
          if (
            [hit.title, hit.content].some(
              (text) => typeof text === "string" && mentionsName(text, full, short),
            )
          )
            excerpts.add(site + "/" + username);
        }
      } catch {
        /* Directory checks continue independently. */
      }
    }),
  );
  function ranked(site: string, handles: Set<string>) {
    return [...handles]
      .map((username) => ({ username, excerpt: excerpts.has(site + "/" + username) }))
      .sort((a, b) => Number(b.excerpt) - Number(a.excerpt))
      .slice(0, 6);
  }
  return { completed, chess: ranked("chess", chess), lichess: ranked("lichess", lichess) };
}
