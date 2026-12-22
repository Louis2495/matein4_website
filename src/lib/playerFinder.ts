import { publicRatings } from "./detectiveRatings.ts";
import {
  handleForms,
  displayMatches,
  isHandleQuery,
  partialClue,
  key,
  mentionsName,
  resemblesHandle,
  usernameBases,
} from "./detectiveNames.ts";
import type { Ratings } from "./detectiveFilters";
export type Platform = "Chess.com" | "Lichess";
export type Account = {
  country?: string;
  ratings?: Ratings;
  ratingsUnavailable?: boolean;
  titled?: boolean;
  possible?: boolean;
  site: Platform;
  username: string;
  evidence: string;
  source: string;
};
export type RecordMatch = {
  id: number;
  name: string;
  title?: string;
  federation: string;
  standard?: number;
  rapid?: number;
  blitz?: number;
};
export type Publication = {
  name: string;
  source: string;
  fide?: string;
  university: string[];
  linkedin?: string;
  records: { label: string; url: string }[];
  accounts: Account[];
};
export type Club = { name: string; url: string; invite?: string };
export type Findings = {
  alternative?: string;
  records: RecordMatch[];
  publications: Publication[];
  accounts: Account[];
  clubs: Record<string, Club[]>;
  unavailable: string[];
  directoryFallback?: boolean;
  bioCoverage?: { profiles: number; checked: number };
  webSearches?: number;
  apiBios?: { chess: number; lichess: number };
};

// Keep explicitly delimited family names intact, including multi-word surnames.
export function pairingNames(raw: string) {
  const literal = raw.normalize("NFKC").trim().replace(/^@/, "");
  if (isHandleQuery(literal)) return { full: literal, short: literal };
  const clean = raw
    .normalize("NFKC")
    .replace(/[，、،]/g, ",")
    .replace(/[‐‑–—]/g, "-")
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:board|bd\.?)\s*)?#?\d+[.):\-]?\s+/i, "")
    .replace(/\s*(?:\[[^\]]*\]|\([^)]*\)|"[^"]*"|“[^”]*”)\s*/g, " ")
    .trim()
    .replace(/(?:[\s,]+(?:\d{3,8}|unrated|Unrated|UR|W?[GIFC]M|NM))+$/, "")
    .replace(/^(?:(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+)+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  let suffix = "";
  const parts = clean
    .split(",")
    .map((part) =>
      part
        .trim()
        .replace(/^(?:W?[GIFC]M|NM)\.?\s+/, "")
        .replace(/(?:^|\s+)(Jr\.?|Sr\.?|II|III|IV|V)$/i, (match, value) => {
          if (
            value.toUpperCase() === "V" &&
            (!match.startsWith(" ") || part.trim().split(" ").length < 3)
          )
            return match;
          suffix = value;
          return "";
        })
        .trim(),
    )
    .filter(Boolean);
  let given: string[], family: string[];
  if (parts.length > 1) {
    family = parts[0].split(" ");
    given = parts.slice(1).join(" ").split(" ");
  } else {
    const words = (parts[0] || "").split(" ");
    const upper = words.findIndex((word) => /\p{Ll}/u.test(word));
    if (upper > 0 && words.slice(0, upper).every((w) => /^\p{Lu}{2,}$/u.test(w))) {
      family = words.slice(0, upper);
      given = words.slice(upper);
    } else {
      let start = words.length - 1;
      while (
        start > 1 &&
        /^(?:de|del|da|di|dos|du|la|le|van|von|der|den|al|bin|el|st\.?)$/i.test(words[start - 1])
      )
        start--;
      given = words.slice(0, start);
      family = words.slice(start);
    }
  }
  const full = [...given, ...family, suffix].filter(Boolean).join(" ");
  const short = [given[0], ...family].filter(Boolean).join(" ");
  return { full, short };
}

function sameName(a: string, b: string) {
  const tokens = (s: string) => key(s).split(" ").sort().join(" ");
  return tokens(a) === tokens(b);
}
export function profileUrl(site: Platform, username: string) {
  return (
    (site === "Chess.com" ? "https://www.chess.com/member/" : "https://lichess.org/@/") +
    encodeURIComponent(username)
  );
}

// Keep the UI and diagnostic searches in the same order. A profile link
// published by a player is stronger than an inferred username.
export function accountRank(a: Account) {
  if (a.evidence === "Listed on Wikidata") return 0;
  if (a.evidence === "Matching public name" || a.evidence === "Exact username") return 1;
  if (a.evidence.startsWith("Linked on ")) return 2;
  if (a.evidence === "Name in public profile" || a.evidence === "Name in Chess.com member listing")
    return 3;
  if (a.evidence.includes("mentioned in public bio")) return 4;
  if (a.evidence === "Same handle on both sites") return 7;
  if (a.evidence === "Similar username") return 8;
  return 5;
}

export function rankedAccounts(items: Account[]) {
  const seen = new Set<string>();
  const played = (a: Account) =>
    [a.ratings?.bullet, a.ratings?.blitz, a.ratings?.rapid].filter(Boolean).length;
  return [...items]
    .sort(
      (a, b) =>
        accountRank(a) - accountRank(b) ||
        Number(!!b.titled) - Number(!!a.titled) ||
        played(b) - played(a),
    )
    .filter((a) => {
      const id = a.site + a.username.toLowerCase();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}

export function linkedAccounts(links: string[], evidence: string, source: string) {
  const found: Account[] = [];
  for (const link of links) {
    const match =
      /^https?:\/\/(?:www\.)?(chess\.com\/member|lichess\.org\/@)\/([\w-]{2,50})\/?(?:[?#].*)?$/i.exec(
        link,
      );
    if (!match) continue;
    const site = match[1].toLowerCase().startsWith("chess") ? "Chess.com" : "Lichess";
    found.push({ site, username: match[2], evidence, source });
  }
  return [...new Map(found.map((a) => [a.site + a.username.toLowerCase(), a])).values()];
}

export function clubResults(
  school: string,
  teams: { id: string; name: string; description?: string }[],
): Club[] {
  return teams
    .filter((t) => /^[\w-]+$/.test(t.id) && (" " + key(t.name) + " ").includes(" " + key(school) + " "))
    .slice(0, 3)
    .map((t) => {
      const code = t.description?.match(
        /https:\/\/(?:discord\.gg\/|discord\.com\/invite\/)([\w-]{2,64})(?=[\s.,!?)\]#\/]|$)/i,
      )?.[1];
      return {
        name: t.name,
        url: "https://lichess.org/team/" + t.id,
        invite: code ? "https://discord.gg/" + code : undefined,
      };
    });
}

type Claim = { rank: string; mainsnak: { datavalue?: { value: string | { id: string } } } };
type Entity = {
  id: string;
  labels?: { en?: { value: string } };
  claims?: Record<string, Claim[]>;
  sitelinks?: { enwiki?: { title: string } };
};
function values(item: Entity, property: string) {
  return (item.claims?.[property] || []).flatMap((c) => {
    const value = c.mainsnak.datavalue?.value;
    if (!value || c.rank === "deprecated") return [];
    return typeof value === "string" ? [value] : value.id ? [value.id] : [];
  });
}

export async function findPlayer(
  raw: string,
  signal: AbortSignal,
  update: (data: Findings) => void,
  selectedCountries: string[] = [],
  bioEndpoint = "",
) {
  const { full, short } = pairingNames(raw);
  const handleQuery = isHandleQuery(full);
  let name = full;
  const data: Findings = { records: [], publications: [], accounts: [], clubs: {}, unavailable: [] };
  const publish = () => {
    if (signal.aborted) return;
    // Prefer the sourced entry when two directories list the same handle.
    const published = data.publications.flatMap((p) => p.accounts);
    const accounts = data.accounts.filter(
      (a) =>
        !published.some(
          (p) => p.site === a.site && p.username.toLowerCase() === a.username.toLowerCase(),
        ),
    );
    update({ ...data, accounts });
  };
  const limitedHosts = new Set<string>();
  const failures = new Map<string, number>();
  async function read<T>(source: string, url: string): Promise<T | undefined> {
    try {
      const host = new URL(url).hostname;
      if (
        signal.aborted ||
        (failures.get(source) || 0) >= 2 ||
        limitedHosts.has(host) ||
        (data.unavailable.includes(source) && source !== "Chess.com" && source !== "Lichess")
      )
        return;
      const response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]),
        referrerPolicy: "no-referrer",
        credentials: "omit",
        cache: "no-store",
      });
      if (response.status === 404 && (source === "Chess.com" || source === "Lichess")) return;
      if (response.status === 429) limitedHosts.add(host);
      if (response.status === 401 || response.status === 403) failures.set(source, 2);
      if (response.status === 429 && url.startsWith("https://lichess.org/")) {
        data.unavailable = [
          ...new Set([...data.unavailable, "Lichess", "FIDE search", "Club directory"]),
        ];
        publish();
        return;
      }
      if (!response.ok) throw Error();
      const body = await response.json();
      if (!body || body.error) throw Error();
      return body;
    } catch {
      failures.set(source, (failures.get(source) || 0) + 1);
      if (!signal.aborted && !data.unavailable.includes(source)) {
        data.unavailable = [...data.unavailable, source];
        publish();
      }
    }
  }
  function add(accounts: Account[]) {
    const all = new Map(data.accounts.map((a) => [a.site + a.username.toLowerCase(), a]));
    for (const account of accounts) {
      const k = account.site + account.username.toLowerCase();
      if (!all.has(k) || accountRank(account) < accountRank(all.get(k)!))
        all.set(k, { ...all.get(k), ...account });
    }
    data.accounts = [...all.values()];
    publish();
  }
  const forms = handleForms(full, short);
  const bases = handleQuery
    ? []
    : [...new Set([...usernameBases(short), ...forms.map((id) => id.replace(/[-_]/g, ""))])];
  type ChessProfile = {
    title?: string;
    username: string;
    name?: string;
    country?: string;
    bio?: string;
    about?: string;
  };
  type LichessProfile = {
    title?: string;
    username: string;
    profile?: {
      firstName?: string;
      lastName?: string;
      realName?: string;
      links?: string;
      flag?: string;
      bio?: string;
    };
    perfs?: Record<string, { rating: number; games: number }>;
  };
  const chessCache = new Map<string, ChessProfile | undefined>();
  const lichessCache = new Map<string, LichessProfile | undefined>();
  async function chessProfile(handle: string) {
    const id = handle.toLowerCase();
    if (!chessCache.has(id)) {
      const profile = await read<ChessProfile>(
        "Chess.com",
        "https://api.chess.com/pub/player/" + encodeURIComponent(id),
      );
      chessCache.set(id, profile?.username?.toLowerCase() === id ? profile : undefined);
    }
    return chessCache.get(id);
  }
  async function lichessProfile(handle: string) {
    const id = handle.toLowerCase();
    if (!lichessCache.has(id)) {
      const profile = await read<LichessProfile>(
        "Lichess",
        "https://lichess.org/api/user/" + encodeURIComponent(id) + "?trophies=false&ratingHistory=false",
      );
      lichessCache.set(id, profile?.username?.toLowerCase() === id ? profile : undefined);
    }
    return lichessCache.get(id);
  }
  const knownName = (candidate: string) =>
    handleQuery
      ? candidate.trim().toLowerCase() === full.toLowerCase()
      : [full, short].some((n) => sameName(candidate, n));
  type ProfileClues = {
    excerpt?: boolean;
    bioMatch?: boolean;
    partial?: boolean;
    directoryMatch?: boolean;
    peer?: boolean;
  };
  function consider(
    site: Platform,
    username: string,
    display?: string,
    bio?: string,
    clues: ProfileClues = {},
  ) {
    let evidence: string;
    if (handleQuery && username.toLowerCase() === full.toLowerCase()) evidence = "Exact username";
    else if (display && knownName(display)) evidence = "Matching public name";
    else if (clues.bioMatch || (bio && mentionsName(bio, full, short)))
      evidence = handleQuery ? "Username mentioned in public bio" : "Name mentioned in public bio";
    else if (display && (displayMatches(display, full, short) || mentionsName(display, full, short)))
      evidence = "Name in public profile";
    else if (clues.directoryMatch) evidence = "Name in Chess.com member listing";
    else if (clues.excerpt) evidence = "Name in search excerpt · Mwmbl";
    else if (handleQuery) return;
    else if (clues.partial || partialClue(username, [display, bio].filter(Boolean).join(" "), short))
      evidence = "Name clues in username and profile";
    else if (clues.peer && !display?.trim()) evidence = "Same handle on both sites";
    else if ((!display || !display.trim().includes(" ")) && resemblesHandle(username, bases))
      evidence = "Similar username";
    else return;
    add([
      {
        site,
        username,
        evidence,
        possible: evidence !== "Matching public name",
        source: profileUrl(site, username),
      },
    ]);
  }
  function followLinks(site: Platform, username: string, text: string) {
    // Limit cross-site links to actual member URLs, including markdown links.
    const links =
      text.match(
        /https?:\/\/(?:www\.)?(?:chess\.com\/member|lichess\.org\/@)\/[\w-]{2,30}(?=$|[\s.,!?;:)\]#])/gi,
      ) || [];
    add(
      linkedAccounts(links, "Linked on " + site, profileUrl(site, username))
        .filter((a) => a.site !== site)
        .slice(0, 3),
    );
  }
  async function chess(handle = key(name).replaceAll(" ", ""), clues: ProfileClues = {}) {
    if (!/^[a-z0-9_-]{2,30}$/i.test(handle)) return;
    const result = await chessProfile(handle);
    if (result || clues.excerpt || clues.bioMatch || clues.partial || clues.directoryMatch)
      consider(
        "Chess.com",
        result?.username || handle,
        result?.name,
        [result?.bio, result?.about].filter(Boolean).join(" • "),
        clues,
      );
    const text = [result?.bio, result?.about].filter(Boolean).join(" ");
    if (
      result &&
      (knownName(result.name || "") || mentionsName(text, full, short) || clues.directoryMatch)
    )
      followLinks("Chess.com", result.username, text);
  }
  async function checkLichess(handle: string, excerpt = false, peer = false) {
    if (!/^[a-z0-9][a-z0-9_-]{1,29}$/i.test(handle)) return;
    const result = await lichessProfile(handle);
    if (!result) return;
    const profile = result.profile;
    const display =
      profile?.realName || [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");
    consider("Lichess", result.username, display, profile?.bio, { excerpt, peer });
    if (
      profile &&
      ((handleQuery && result.username.toLowerCase() === full.toLowerCase()) ||
        (display && (knownName(display) || displayMatches(display, full, short))) ||
        (profile.bio && mentionsName(profile.bio, full, short)))
    )
      followLinks("Lichess", result.username, [profile.links, profile.bio].filter(Boolean).join(" "));
  }
  async function lichess() {
    const records = await read<RecordMatch[]>(
      "FIDE search",
      "https://lichess.org/api/fide/player?q=" + encodeURIComponent(name),
    );
    if (Array.isArray(records)) {
      data.records = [...new Map([...data.records, ...records].map((r) => [r.id, r])).values()]
        .filter((r) => Number.isInteger(r.id) && r.name)
        .sort((a, b) => Number(sameName(b.name, name)) - Number(sameName(a.name, name)));
      publish();
    }
    await checkLichess(key(name).replaceAll(" ", ""));
  }
  const wiki = "https://www.wikidata.org/w/api.php?format=json&origin=*&";
  async function entities(ids: string[], props: string) {
    if (!ids.length) return {};
    const result = await read<{ entities: Record<string, Entity> }>(
      "Wikidata",
      wiki +
        "action=wbgetentities&languages=en&sitefilter=enwiki&props=" +
        props +
        "&ids=" +
        encodeURIComponent(ids.join("|")),
    );
    return result?.entities || {};
  }
  async function publications() {
    const result = await read<{ search: { id: string; label: string; match?: { text: string } }[] }>(
      "Wikidata",
      wiki + "action=wbsearchentities&language=en&limit=10&search=" + encodeURIComponent(name),
    );
    const hits =
      result?.search
        ?.filter(
          (h) =>
            h.label &&
            (sameName(h.label, name) || sameName(h.match?.text || "", name)) &&
            /^Q\d+$/.test(h.id),
        )
        .slice(0, 5) || [];
    const items = await entities(
      hits.map((h) => h.id),
      "claims|sitelinks|labels",
    );
    // Restrict enrichment to people with a published chess identity.
    const players = Object.values(items).filter(
      (e) =>
        ["P1440", "P3654", "P8976", "P3558", "P11065"].some((p) => values(e, p).length) ||
        values(e, "P106").includes("Q10873124"),
    );
    const schools = await entities(
      [...new Set(players.flatMap((e) => values(e, "P69")))].slice(0, 20),
      "labels",
    );
    for (const item of players) {
      if (signal.aborted) return;
      const title = item.sitelinks?.enwiki?.title;
      const linkedin = values(item, "P6634")[0];
      const source = "https://www.wikidata.org/wiki/" + item.id;
      // P11065 identifies a Chess.com biography, not the member username (P3654).
      const records = [
        ["P3558", "US Chess", "https://www.uschess.org/msa/MbrDtlMain.php?"],
        ["P11065", "Chess.com biography", "https://www.chess.com/players/"],
        ["P1665", "Chessgames", "https://www.chessgames.com/perl/chessplayer?pid="],
        ["P3314", "365Chess", "https://www.365chess.com/players/"],
      ].flatMap(([id, label, base]) =>
        values(item, id)
          .slice(0, 1)
          .map((value) => ({ label, url: base + encodeURIComponent(value) })),
      );
      const entry: Publication = {
        name: item.labels?.en?.value || name,
        source,
        records,
        fide: values(item, "P1440").find((v) => /^\d+$/.test(v)),
        university: values(item, "P69")
          .map((id) => schools[id]?.labels?.en?.value || "")
          .filter((s) =>
            /university|college|universit[éä]|universidad|institute of technology|polytechnic/i.test(s),
          ),
        linkedin:
          linkedin && /^[\w-]+$/.test(linkedin) ? "https://www.linkedin.com/in/" + linkedin : undefined,
        accounts: linkedAccounts(
          [
            ...values(item, "P3654").map((u) => profileUrl("Chess.com", u)),
            ...values(item, "P8976").map((u) => profileUrl("Lichess", u)),
          ],
          "Listed on Wikidata",
          source,
        ),
      };
      data.publications = [...data.publications, entry];
      publish();
      if (title && new Set(entry.accounts.map((a) => a.site)).size < 2) {
        const article = await read<{ query: { pages: { extlinks?: { url: string }[] }[] } }>(
          "Wikipedia",
          "https://en.wikipedia.org/w/api.php?origin=*&action=query&format=json&formatversion=2&prop=extlinks&ellimit=500&titles=" +
            encodeURIComponent(title),
        );
        const links = article?.query?.pages?.[0]?.extlinks?.map((l) => l.url) || [];
        const extra = linkedAccounts(
          links,
          "Article link · verify player",
          "https://en.wikipedia.org/wiki/" + encodeURIComponent(title),
        ).filter((a) => !entry.accounts.some((known) => known.site === a.site));
        if (extra.length) {
          data.publications = data.publications.map((p) =>
            p === entry ? { ...p, accounts: [...entry.accounts, ...extra] } : p,
          );
          publish();
        }
      }
    }
  }
  const sources = ["Chess.com", "Lichess", "Wikidata"];
  async function run() {
    const statuses = await Promise.allSettled(
      handleQuery ? [chess(full), checkLichess(full)] : [chess(), lichess(), publications()],
    );
    statuses.forEach((status, index) => {
      if (status.status === "rejected" && !data.unavailable.includes(sources[index]))
        data.unavailable = [...data.unavailable, sources[index]];
    });
    publish();
  }
  const details = new Map<string, Account>();
  await run();
  if (
    !signal.aborted &&
    short !== full &&
    !data.accounts.some((a) => !a.possible) &&
    !data.publications.length &&
    short.includes(" ")
  ) {
    name = short;
    data.alternative = short;
    publish();
    await run();
  }
  await enrichFound();
  // Look up actual usernames from directories. Do not enumerate numeric suffixes.
  const discovered = new Set<string>();
  const directoryLeads = new Set<string>();
  async function moreLichess() {
    for (const prefix of handleQuery ? [full] : forms.slice(0, 5)) {
      if (prefix.length < 4 || signal.aborted) continue;
      const names = await read<string[]>(
        "Lichess",
        "https://lichess.org/api/player/autocomplete?names=true&term=" + encodeURIComponent(prefix),
      );
      if (!Array.isArray(names)) continue;
      // Search results are candidates, not evidence. An unrelated handle can
      // still have an exact full name in the public Lichess bio.
      const ids = names.filter((id) => typeof id === "string" && /^[a-z][a-z0-9_-]{1,29}$/i.test(id));
      ids.sort((a, b) => Number(resemblesHandle(b, bases)) - Number(resemblesHandle(a, bases)));
      for (const id of ids.slice(0, 10)) directoryLeads.add(id.toLowerCase());
      for (const id of ids.slice(0, 4)) discovered.add(id.toLowerCase());
    }
    // Look up the strongest candidates first. One bulk request can resolve
    // complete directory pages, including numeric suffixes beyond the first four.
    const ids = [...new Set([...directoryLeads, ...(handleQuery ? [] : forms)])].filter(
      (id) => !lichessCache.has(id),
    );
    let bulkRead = false;
    if (ids.length > 4 && !limitedHosts.has("lichess.org") && !signal.aborted) {
      try {
        const response = await fetch("https://lichess.org/api/users?profile=true", {
          method: "POST",
          body: ids.join(","),
          headers: { "Content-Type": "text/plain" },
          signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (response.status === 429) limitedHosts.add("lichess.org");
        if (response.ok) {
          const players: LichessProfile[] = await response.json();
          if (Array.isArray(players) && players.length) bulkRead = true;
          if (Array.isArray(players))
            for (const player of players) {
              const id = player?.username?.toLowerCase();
              if (ids.includes(id)) {
                lichessCache.set(id, player);
                discovered.add(id);
              }
            }
        }
      } catch {
        /* Fall back to individual public profiles. */
      }
    }
    if (!bulkRead)
      for (const id of ids.filter((id) => resemblesHandle(id, bases)).slice(0, 6)) discovered.add(id);
    for (const id of discovered) await checkLichess(id);
  }
  const directory = new Set<string>();
  const failedCountries: string[] = [];
  async function moreChess() {
    for (const country of selectedCountries) {
      if (signal.aborted || !/^[A-Z]{2}$/.test(country)) continue;
      const result = await read<{ players: string[] }>(
        "Chess.com directory (" + country + ")",
        "https://api.chess.com/pub/country/" + country + "/players",
      );
      if (!Array.isArray(result?.players)) {
        failedCountries.push(country);
        continue;
      }
      for (const id of result.players) {
        if (directory.size >= 8) break;
        if (typeof id === "string" && (result.players.length <= 8 || resemblesHandle(id, bases)))
          directory.add(id.toLowerCase());
      }
    }
    for (const id of [...directory, ...forms]) await chess(id);
  }
  if ((handleQuery || short.includes(" ")) && !signal.aborted) {
    await Promise.all([moreLichess(), ...(handleQuery ? [] : [moreChess()])]);
    for (const id of [...discovered].filter((id) => !chessCache.has(id)).slice(0, 8)) {
      if (
        resemblesHandle(id, bases) ||
        data.accounts.some((a) => a.site === "Lichess" && a.username.toLowerCase() === id)
      )
        await chess(id);
    }
    if (bioEndpoint && !signal.aborted) {
      try {
        const handles = [...chessCache.values()]
          .flatMap((p) => (p && resemblesHandle(p.username, bases) ? [p.username] : []))
          .slice(0, 4);
        const chessLeads = [...chessCache.values()]
          .filter((p) => p?.name)
          .map((p) => p!.username)
          .slice(0, 5);
        const lichess = [
          ...new Set([
            ...[...lichessCache]
              .filter(([, profile]) => profile?.profile?.bio || profile?.profile?.realName)
              .map(([id]) => id),
            ...directoryLeads,
          ]),
        ].slice(0, 16);
        // Resolve existing ratings while the independent directory request runs.
        const [response] = await Promise.all([
          fetch(bioEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: short,
              full,
              handles,
              ...(lichess.length ? { lichess } : {}),
              ...(chessLeads.length ? { chess: chessLeads } : {}),
            }),
            credentials: "omit",
            referrerPolicy: "no-referrer",
            signal: AbortSignal.any([signal, AbortSignal.timeout(14500)]),
          }).catch(() => undefined),
          enrichFound(),
        ]);
        if (!response?.ok) throw Error();
        const info: {
          candidates: (ProfileClues & { username: string })[];
          lookups?: string[];
          webSearches?: number;
          lichessUnavailable?: boolean;
          lichess?: { username: string; excerpt: boolean }[];
          searches?: number;
          checked?: number;
          profiles?: number;
          unavailable: boolean;
        } = await response.json();
        if (typeof info.profiles === "number" && typeof info.checked === "number") {
          data.bioCoverage = { profiles: info.profiles, checked: info.checked };
          publish();
        }
        if (info.searches && failedCountries.length) {
          data.unavailable = data.unavailable.filter(
            (s) => !failedCountries.some((code) => s === "Chess.com directory (" + code + ")"),
          );
          data.directoryFallback = true;
          publish();
        }
        data.webSearches = info.webSearches;
        if (info.lichessUnavailable) data.unavailable = [...data.unavailable, "Lichess bio index"];
        await Promise.all([
          (async () => {
            for (const c of info.candidates.slice(0, 12)) await chess(c.username, c);
          })(),
          (async () => {
            for (const c of (info.lichess || []).slice(0, 30)) await checkLichess(c.username, c.excerpt);
          })(),
        ]);
        await enrichFound();
        // Public API names and bios may be available even when the profile
        // HTML is only a JavaScript shell. Never display an unchecked lead.
        for (const handle of (info.lookups || []).slice(0, 12)) {
          if (signal.aborted) return;
          if (typeof handle === "string") await chess(handle);
        }
        if (info.unavailable) throw Error();
      } catch {
        data.unavailable = [...data.unavailable, "Chess.com bio search"];
        publish();
      }
    }
  }
  if (!handleQuery && !signal.aborted) {
    const strong = rankedAccounts([
      ...data.accounts,
      ...data.publications.flatMap((p) => p.accounts),
    ]).filter((a) => accountRank(a) <= 3);
    for (const hit of strong.slice(0, 6)) {
      const other = hit.site === "Lichess" ? "Chess.com" : "Lichess";
      if (strong.some((a) => a.site === other)) continue;
      if (other === "Lichess") await checkLichess(hit.username, false, true);
      else await chess(hit.username, { peer: true });
    }
  }
  data.apiBios = {
    chess: [...chessCache.values()].filter((p) => p?.bio?.trim() || p?.about?.trim()).length,
    lichess: [...lichessCache.values()].filter((p) => p?.profile?.bio?.trim()).length,
  };
  publish();
  async function enrich(account: Account) {
    const handle = account.username;
    let ratings: Ratings | undefined;
    let title: string | undefined;
    let country = account.country;
    const site = account.site;
    const host = site === "Chess.com" ? "api.chess.com" : "lichess.org";
    if (site === "Chess.com") {
      const p = await chessProfile(handle);
      title = p?.title;
      country = p?.country?.split("/").pop() || country;
      // A single missing stats page must never disable ratings for other players.
      if (!signal.aborted && !limitedHosts.has(host)) {
        try {
          const res = await fetch(
            "https://api.chess.com/pub/player/" + encodeURIComponent(handle.toLowerCase()) + "/stats",
            {
              signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
              credentials: "omit",
              referrerPolicy: "no-referrer",
            },
          );
          if (res.status === 429) limitedHosts.add(host);
          if (res.ok) ratings = publicRatings(site, await res.json());
        } catch {
          /* Try the server below. */
        }
      }
    } else {
      const p = await lichessProfile(handle);
      title = p?.title;
      country = p?.profile?.flag || country;
      ratings = publicRatings(site, p);
    }
    if (!ratings && bioEndpoint && !limitedHosts.has(host) && !signal.aborted) {
      try {
        const response = await fetch(bioEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "ratings", site, username: handle }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]),
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (response.ok) ratings = (await response.json()).ratings;
      } catch {
        /* Keep the public profile even if both sources failed. */
      }
    }
    return {
      ...account,
      titled: /^(?:W?[GIFC]M|NM)$/.test(title || ""),
      ratings: ratings ?? {},
      ratingsUnavailable: !ratings,
      country,
    };
  }
  async function enrichFound() {
    const allAccounts = [...data.accounts, ...data.publications.flatMap((p) => p.accounts)].sort(
      (a, b) => accountRank(a) - accountRank(b),
    );
    await Promise.all(
      (["Chess.com", "Lichess"] as const).map(async (site) => {
        for (const account of allAccounts.filter((a) => a.site === site)) {
          if (signal.aborted) return;
          if (account.ratings) continue;
          const id = site + account.username.toLowerCase();
          const detail = details.get(id) ?? (await enrich(account));
          details.set(id, detail);
          const withRatings = (a: Account) =>
            a === account
              ? {
                  ...a,
                  country: detail.country,
                  titled: detail.titled,
                  ratings: detail.ratings,
                  ratingsUnavailable: detail.ratingsUnavailable,
                }
              : a;
          data.accounts = data.accounts.map(withRatings);
          data.publications = data.publications.map((p) => ({
            ...p,
            accounts: p.accounts.map(withRatings),
          }));
          publish();
        }
      }),
    );
  }
  await enrichFound();
  if (data.unavailable.includes("Club directory")) return;
  for (const school of [...new Set(data.publications.flatMap((p) => p.university))].slice(0, 3)) {
    if (signal.aborted) return;
    const teams = await read<{
      currentPageResults: { id: string; name: string; description?: string }[];
    }>("Club directory", "https://lichess.org/api/team/search?text=" + encodeURIComponent(school));
    if (!teams) break;
    data.clubs = { ...data.clubs, [school]: clubResults(school, teams.currentPageResults || []) };
    publish();
  }
}
