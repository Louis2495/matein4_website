import type { createChessSearch } from "./chessNames.ts";
import type { createBioSearch } from "./lichess.ts";
import { publicRatings } from "../../../src/lib/detectiveRatings.ts";
import { profileSearch } from "./profileSearch.ts";
import { DOMParser } from "npm:linkedom@0.18.12";
import parseRobots from "npm:robots-parser@3.0.1";
import {
  isHandleQuery,
  key,
  partialClue,
  mentionsName,
  resemblesHandle,
  usernameBases,
} from "../../../src/lib/detectiveNames.ts";

const robotsParser = parseRobots as unknown as (
  url: string,
  text: string,
) => {
  isAllowed(url: string, agent: string): boolean | undefined;
  getCrawlDelay(agent: string): number | undefined;
};
const base = "https://www.chess.com";
const agent = "Matein4Detective";
const headers = { "User-Agent": agent + "/1.0 (+https://matein4.com/)" };
let robots: ReturnType<typeof robotsParser> | undefined,
  expires = 0,
  nextRequest = 0;

const pausedUntil = new Map<string, number>();
async function ratingResponse(site: string, username: string, cors: HeadersInit) {
  if (
    (site !== "Chess.com" && site !== "Lichess") ||
    typeof username !== "string" ||
    !/^[a-z0-9_-]{2,30}$/i.test(username)
  )
    return new Response(null, { status: 400, headers: cors });
  if ((pausedUntil.get(site) ?? 0) > Date.now())
    return new Response(null, { status: 429, headers: cors });
  const id = username.toLowerCase();
  const url =
    site === "Chess.com"
      ? "https://api.chess.com/pub/player/" + id + "/stats"
      : "https://lichess.org/api/user/" + id + "?trophies=false&ratingHistory=false";
  try {
    const res = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(4000) });
    if (res.status === 429) pausedUntil.set(site, Date.now() + 60000);
    if (res.ok) {
      const ratings = publicRatings(site, await res.json());
      if (ratings) return Response.json({ ratings }, { headers: cors });
    }
  } catch {
    /* An unavailable source must not be reported as unrated. */
  }
  return new Response(null, { status: 502, headers: cors });
}

async function page(path: string, signal: AbortSignal) {
  if (Date.now() >= expires || !robots) {
    const url = base + "/robots.txt";
    const response = await fetch(url, { headers, redirect: "error", signal });
    if (!response.ok) throw Error("robots " + response.status);
    robots = robotsParser(url, await response.text());
    expires = Date.now() + 3600000;
  }
  if (!robots.isAllowed(base + path, agent)) return null;
  const delay = nextRequest - Date.now();
  if (delay > 2000) throw Error("Busy");
  nextRequest =
    Math.max(nextRequest, Date.now()) + Math.max(600, (robots.getCrawlDelay(agent) || 0) * 1000);
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  signal.throwIfAborted();
  const res = await fetch(base + path, { headers, redirect: "error", signal });
  if (res.status === 429) nextRequest = Date.now() + 60000;
  if (res.status === 404) return null;
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html"))
    throw Error("page " + res.status);
  const html = await res.text();
  if (html.length > 2000000) throw Error("Too large");
  return new DOMParser().parseFromString(html, "text/html");
}

// No general proxy, stored searches or raw biographies. Only check public directory
// results and a few name-derived profile paths for this single query.
export async function detective(
  req: Request,
  search?: ReturnType<typeof createBioSearch>,
  chessSearch?: ReturnType<typeof createChessSearch>,
) {
  const origin = req.headers.get("origin") || "";
  if (!/^https:\/\/(?:www\.)?matein4\.com$/.test(origin)) return new Response(null, { status: 403 });
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST" || Number(req.headers.get("content-length")) > 1024)
    return new Response(null, { status: 400, headers: cors });
  const body = await req.json().catch(() => null);
  if (body?.action === "ratings") return ratingResponse(body.site, body.username, cors);
  if (
    typeof body?.name !== "string" ||
    (!isHandleQuery(body.name) && !/^[\p{L}\p{Mark} .’‘ʻʼ·'\-]{3,150}$/u.test(body.name)) ||
    !Array.isArray(body.handles)
  )
    return new Response(null, { status: 400, headers: cors });
  const bases = usernameBases(body.name);
  const literal = isHandleQuery(body.name);
  const full =
    !literal && typeof body.full === "string" && /^[\p{L}\p{Mark} .’‘ʻʼ·'\-]{3,150}$/u.test(body.full)
      ? body.full
      : body.name;
  if (!literal && !key(body.name).includes(" "))
    return Response.json({ candidates: [], unavailable: true }, { headers: cors });
  const handles = new Set<string>(
    body.handles
      .slice(0, 4)
      .filter((id: unknown) => typeof id === "string" && resemblesHandle(id, bases))
      .map((id: string) => id.toLowerCase()),
  );
  const matches = new Set<string>();
  const clues = new Set<string>();
  const directory = new Set<string>();
  const byName = new Set<string>();
  const named = new Set<string>();
  const related = new Set<string>();
  const words = key(body.name)
    .split(" ")
    .filter((word) => word.length >= 4);
  let profiles = 0;
  const biosRead = new Set<string>();
  let searches = 0;
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(12000)]);
  const webResults = profileSearch(full, body.name, signal);
  const publicNames = webResults
    .then((web) =>
      chessSearch?.(
        full,
        body.name,
        [
          ...(Array.isArray(body.chess) ? body.chess.slice(0, 5) : []),
          ...web.chess.map((c) => c.username),
          ...handles,
        ],
        signal,
      ),
    )
    .catch(() => null);
  const live = webResults
    .then((web) => {
      const leads = [
        ...web.lichess.map((c) => c.username),
        ...(Array.isArray(body.lichess) ? body.lichess.slice(0, 16) : []),
      ];
      return search?.(full, body.name, leads, signal);
    })
    .catch(() => null);
  const errors = new Set<string>();
  async function lookup(path: string) {
    if (signal.aborted || errors.has("page 429")) return null;
    try {
      const result = await page(path, AbortSignal.any([signal, AbortSignal.timeout(3500)]));
      if (!result) errors.add("restricted or missing");
      return result;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      errors.add(/^(robots|page) [0-9]{3}$/.test(reason) ? reason : "request failed");
      return null;
    }
  }
  // Give actual name results a chance before filling the budget with guessed handles.
  for (const q of new Set([body.name, full, bases[0], bases[1]])) {
    if (!q || signal.aborted) break;
    const doc = await lookup("/members/search?keyword=" + encodeURIComponent(q));
    if (!doc) continue;
    const list =
      doc.querySelector(".members-list, .members-search, [class*=members-list]") ||
      doc.querySelector("main");
    if (!list) continue;
    searches++;
    for (const link of list.querySelectorAll("a[href]")) {
      const user = link
        .getAttribute("href")
        ?.match(/^(?:https:\/\/(?:www\.)?chess\.com)?\/member\/([a-z0-9_-]{2,30})\/?(?:[?#].*)?$/i)?.[1]
        ?.toLowerCase();
      if (!user) continue;
      const row =
        link.closest("tr,li,article,[class*=member-row],[class*=members-user]") || link.parentElement;
      const listing = row?.textContent || "";
      // Avoid treating a whole results list as the name of one member.
      if (q === body.name || q === full) byName.add(user);
      const rowLinks = row?.querySelectorAll("a[href*='/member/']") || [];
      const singleMember = [...rowLinks].every((a) =>
        a
          .getAttribute("href")
          ?.toLowerCase()
          .split(/[?#]/)[0]
          .replace(/\/$/, "")
          .endsWith("/member/" + user),
      );
      if (
        user !== body.name.toLowerCase() &&
        singleMember &&
        listing.length < 300 &&
        mentionsName(listing, full, body.name)
      )
        named.add(user);
      if (singleMember && row) {
        const about = row.querySelector(
          '[class*="member-bio"],[class*="profile-bio"],[data-cy="member-bio"]',
        )?.textContent;
        if (about?.trim()) {
          biosRead.add(user);
          if (mentionsName(about, full, body.name)) matches.add(user);
        }
      }
      if (words.some((word) => user.includes(word))) related.add(user);
      if (resemblesHandle(user, bases)) handles.add(user);
      if (q === body.name || q === full || resemblesHandle(user, bases)) directory.add(user);
      if (directory.size >= 60) break;
    }
  }
  const web = await webResults;
  const indexed = web.chess.map((hit) => hit.username);
  const excerpts = new Set(web.chess.filter((hit) => hit.excerpt).map((hit) => hit.username));
  // Interleave exact-name directory hits and username guesses. Otherwise a
  // popular surname can consume the entire page budget before any bio check.
  const candidates = [
    ...new Set([
      ...matches,
      ...excerpts,
      ...indexed,
      ...named,
      ...Array.from(byName).slice(0, 4),
      ...handles,
      ...related,
      ...directory,
    ]),
  ];
  // A directory failure must not prevent direct public profile checks.
  if (!candidates.length) candidates.push(...bases.slice(0, 2));
  for (const username of candidates.slice(0, 9)) {
    const profile = await lookup("/member/" + username);
    if (!profile) continue;
    profiles++;
    const display = profile.querySelector(".profile-card-name")?.textContent || "";
    if (mentionsName(display, full, body.name)) named.add(username);
    const sections = profile.querySelectorAll(
      '[itemprop="description"], .profile-about .post-view-content, [class*="member-bio"], [class*="profile-description"], [class*="profile-card-bio"], [class*="member-profile-about"], [class*="profile-card-about"], [class*="profile-user-bio"], [data-cy="user-bio"], .profile-bio, .member-bio, .profile-about, .profile-card-about, [class*="profile-bio"], [class*="about-me"], [class*="profile-about"], [class*="member-about"], [data-cy="member-bio"], [data-cy="profile-bio"], [data-cy="profile-about"]',
    );
    const bios = [...sections].map((section) => section.textContent || "");
    // A profile can also publish a Person entity. Never mistake the site's
    // generic WebPage description or a news/article author for the player's bio.
    for (const script of profile.querySelectorAll('script[type="application/ld+json"]')) {
      let schema;
      try {
        schema = JSON.parse(script.textContent || "");
      } catch {
        continue;
      }
      const entities = Array.isArray(schema)
        ? schema
        : Array.isArray(schema?.["@graph"])
          ? schema["@graph"]
          : [schema];
      for (const entity of entities) {
        const person = entity?.["@type"] === "ProfilePage" ? entity.mainEntity : entity;
        if (person?.["@type"] !== "Person") continue;
        if (
          person.url &&
          typeof person.url === "string" &&
          !person.url
            .toLowerCase()
            .split(/[?#]/)[0]
            .replace(/\/$/, "")
            .endsWith("/member/" + username)
        )
          continue;
        if (typeof person.name === "string" && mentionsName(person.name, full, body.name))
          named.add(username);
        if (
          typeof person.description === "string" &&
          !/^discover the online chess profile/i.test(person.description)
        )
          bios.push(person.description);
      }
    }
    const meta = profile.querySelector('meta[name="description"]')?.getAttribute("content") || "";
    if (!literal && mentionsName(meta, full, body.name)) named.add(username);
    if (partialClue(username, display, body.name)) clues.add(username);
    if (!bios.some((bio) => bio.trim())) continue;
    biosRead.add(username);
    if (bios.some((bio) => mentionsName(bio, full, body.name))) matches.add(username);
    else if (bios.some((bio) => partialClue(username, bio, body.name))) clues.add(username);
  }
  const [verified, publicHits] = await Promise.all([live, publicNames]);
  for (const id of publicHits?.matches ?? []) {
    named.add(id);
    if (!candidates.includes(id)) candidates.unshift(id);
  }
  const lichess = new Map(web.lichess.map((hit) => [hit.username, hit]));
  for (const username of verified?.matches ?? []) lichess.set(username, { username, excerpt: false });
  return Response.json(
    {
      searches,
      chessNames: publicHits?.checked,
      profiles,
      directorySize: directory.size,
      webSearches: web.completed,
      indexedProfiles: web.lichess.length + web.chess.length,
      lichess: [...lichess.values()],
      lichessIndex: verified
        ? { checked: verified.checked, profiles: verified.profiles, rediscovered: verified.rediscovered }
        : undefined,
      lichessUnavailable: verified === null,
      lookups: [...new Set([...indexed, ...byName])]
        .filter(
          (id) =>
            !excerpts.has(id) &&
            !matches.has(id) &&
            !named.has(id) &&
            !handles.has(id) &&
            !clues.has(id),
        )
        .slice(0, 12),
      checked: biosRead.size,
      issues: [...errors],
      unavailable: !biosRead.size && (!profiles || errors.size > 0 || signal.aborted),
      candidates: candidates
        .filter(
          (id) =>
            matches.has(id) || excerpts.has(id) || clues.has(id) || handles.has(id) || named.has(id),
        )
        .sort(
          (a, b) =>
            Number(named.has(b)) - Number(named.has(a)) ||
            Number(matches.has(b)) - Number(matches.has(a)),
        )
        .slice(0, 12)
        .map((username) => ({
          username,
          bioMatch: matches.has(username),
          excerpt: excerpts.has(username),
          partial: clues.has(username),
          directoryMatch: named.has(username),
        })),
    },
    { headers: cors },
  );
}
