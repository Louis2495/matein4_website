// This manual check never adds a username to the directory or to search inputs.
import { rankedAccounts, findPlayer, pairingNames } from "../src/lib/playerFinder.ts";
import { mentionsName, resemblesHandle, usernameBases } from "../src/lib/detectiveNames.ts";

const name = process.env.PLAYER;
const { full, short } = pairingNames(name);
const endpoint = new URL("/functions/v1/detective", process.env.VITE_SUPABASE_URL).href;
const request = globalThis.fetch;
const api = new Map();
let service;
globalThis.fetch = async (url, options) => {
  const headers = new Headers(options?.headers);
  headers.set("User-Agent", "Matein4Detective/1.0 (+https://matein4.com/)");
  if (url === endpoint) headers.set("Origin", "https://matein4.com");
  const response = await request(url, { ...options, headers });
  if (response.ok && url === endpoint && !JSON.parse(options.body).action)
    service = await response.clone().json();
  if (response.ok && /^https:\/\/api\.chess\.com\/pub\/player\/[\w-]+$/i.test(url)) {
    const profile = await response.clone().json();
    api.set(profile.username.toLowerCase(), profile);
  }
  return response;
};
let found;
try {
  await findPlayer(name, AbortSignal.timeout(90000), (data) => (found = data), [], endpoint);
} finally {
  globalThis.fetch = request;
}
if (!Array.isArray(service?.candidates)) throw Error("Invalid or missing Detective response");
const ranked = rankedAccounts([...found.accounts, ...found.publications.flatMap((p) => p.accounts)]);
for (const [site, expected] of [
  ["Chess.com", process.env.EXPECTED],
  ["Lichess", process.env.LICHESS],
]) {
  const list = ranked.filter((a) => a.site === site);
  const index = list.findIndex((a) => a.username.toLowerCase() === expected?.toLowerCase());
  console.log(
    `::${expected && index < 0 ? "warning" : "notice"} title=${site} name search::${JSON.stringify({
      site,
      results: list.length,
      rank: index < 0 ? null : index + 1,
      top: list[0]?.evidence,
      publications: found.publications.length,
      web: service.indexedProfiles,
      namesChecked: service.chessNames,
      unavailable: found.unavailable,
    })}`,
  );
}
if (!process.env.EXPECTED) {
  const hits = found.accounts.filter(
    (a) =>
      a.evidence.includes("mentioned in public bio") && a.username.toLowerCase() !== full.toLowerCase(),
  );
  const coverage = {
    matches: found.accounts.length,
    rated: found.accounts.filter((a) => a.ratings?.bullet || a.ratings?.rapid || a.ratings?.blitz)
      .length,
    chessBioHits: hits.filter((a) => a.site === "Chess.com").length,
    lichessBioHits: hits.filter((a) => a.site === "Lichess").length,
    unrelatedHandles: hits.filter((a) => !a.username.toLowerCase().includes(full.toLowerCase())).length,
    webSearches: service.webSearches,
    indexedProfiles: service.indexedProfiles,
    lichessIndex: service.lichessIndex,
    lichessUnavailable: service.lichessUnavailable,
    htmlBios: service.checked,
    apiBios: found.apiBios,
    unavailable: found.unavailable,
  };
  console.log(`::${hits.length ? "notice" : "warning"} title=Blind search::${JSON.stringify(coverage)}`);
} else {
  // Inspect the expected handle only AFTER the entire search completes.
  const handle = process.env.EXPECTED.toLowerCase();
  if (!/^[a-z0-9_-]{2,30}$/.test(handle)) throw Error("Invalid expected handle");
  const account = [...found.accounts, ...found.publications.flatMap((p) => p.accounts)].find(
    (a) => a.site === "Chess.com" && a.username.toLowerCase() === handle,
  );
  const candidate = service?.candidates.find((c) => c.username.toLowerCase() === handle);
  const profile = api.get(handle);
  const bioRead = Boolean(
    candidate?.bioMatch ||
      [profile?.bio, profile?.about].some((text) => text && mentionsName(text, full, short)),
  );
  const displayMatch = Boolean(profile?.name && mentionsName(profile.name, full, short));
  const summary = {
    found: !!account,
    apiChecked: !!profile,
    bioRead,
    displayMatch,
    directoryMatch: !!candidate?.directoryMatch,
    usernameMatch: handle === full.toLowerCase() || resemblesHandle(handle, usernameBases(short)),
    indexedProfiles: service?.indexedProfiles,
    htmlBios: service?.checked,
    apiBios: found.apiBios,
    directorySize: service?.directorySize,
    unavailable: found.unavailable,
  };
  const verified =
    summary.found &&
    bioRead &&
    !displayMatch &&
    !summary.directoryMatch &&
    !summary.usernameMatch &&
    !candidate?.excerpt;
  console.log(
    `::${verified ? "notice" : "warning"} title=Bio-only check::${JSON.stringify({ ...summary, verified })}`,
  );
  if (!summary.found) console.warn("Expected profile was missing from the public results");
}
