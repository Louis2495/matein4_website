import { DOMParser } from "npm:linkedom@0.18.12";
import parseRobots from "npm:robots-parser@3.0.1";
import {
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
export async function detective(req: Request) {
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
  if (
    typeof body?.name !== "string" ||
    !/^[\p{L}\p{Mark} .’‘ʻʼ·'\-]{3,150}$/u.test(body.name) ||
    !Array.isArray(body.handles)
  )
    return new Response(null, { status: 400, headers: cors });
  const bases = usernameBases(body.name);
  if (!bases.length) return Response.json({ candidates: [], unavailable: true }, { headers: cors });
  const handles = new Set<string>(
    body.handles
      .slice(0, 4)
      .filter((id: unknown) => typeof id === "string" && resemblesHandle(id, bases))
      .map((id: string) => id.toLowerCase()),
  );
  const matches = new Set<string>();
  const clues = new Set<string>();
  const directory = new Set<string>();
  const named = new Set<string>();
  let profiles = 0;
  const fields = new Set<string>();
  let checked = 0,
    searches = 0;
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(12000)]);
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
  for (const q of new Set([body.name, bases[0], bases[1]])) {
    if (!q || directory.size >= 12) break;
    const doc = await lookup("/members/search?keyword=" + encodeURIComponent(q));
    if (!doc) continue;
    const list = doc.querySelector(".members-list, .members-search, [class*=members-list]") || doc.querySelector("main");
    if (!list) continue;
    searches++;
    for (const link of list.querySelectorAll("a[href]")) {
      const user = link
        .getAttribute("href")
        ?.match(/^(?:https:\/\/(?:www\.)?chess\.com)?\/member\/([a-z0-9_-]{2,30})\/?(?:[?#].*)?$/i)?.[1]
        ?.toLowerCase();
      if (!user) continue;
      const row = link.closest("tr,li,article,[class*=member-row],[class*=members-user]") || link.parentElement;
      if (row && mentionsName(row.textContent || "",body.name,body.name)) named.add(user);
      if (resemblesHandle(user, bases)) handles.add(user);
      if (q === body.name || resemblesHandle(user, bases)) directory.add(user);
      if (directory.size >= 12) break;
    }
  }
  const candidates = [...new Set([...named, ...handles, ...directory])];
  // A directory failure must not prevent direct public profile checks.
  if (!candidates.length) candidates.push(...bases.slice(0, 2));
  for (const username of candidates.slice(0, 9)) {
    const profile = await lookup("/member/" + username);
    if (!profile) continue;
    profiles++;
    const display = profile.querySelector(".profile-card-name")?.textContent || "";
    if (mentionsName(display,body.name,body.name)) named.add(username);
    for (const node of profile.querySelectorAll(".profile-layout, .profile-layout *, [data-bio], [data-about], [itemprop]")) {
      for (const token of node.classList) {
        if (/^[a-z-]{3,55}$/.test(token) && fields.size < 50) fields.add(token);
      }
      for (const attr of node.getAttributeNames()) {
        if (/^data-[a-z-]{3,35}$/.test(attr) && fields.size < 55) fields.add(attr);
      }
    }
    const sections = profile.querySelectorAll(
      '[itemprop="description"], [class*="profile-description"], [class*="profile-card-bio"], [class*="member-profile-about"], [class*="profile-card-about"], [class*="profile-user-bio"], [data-cy="user-bio"], .profile-bio, .member-bio, .profile-about, .profile-card-about, [class*="profile-bio"], [class*="about-me"], [class*="profile-about"], [class*="member-about"], [data-cy="member-bio"], [data-cy="profile-bio"], [data-cy="profile-about"]',
    );
    const bio = [...sections].map((section) => section.textContent || "").join(" ");
    const meta = profile.querySelector('meta[name="description"]')?.getAttribute("content") || "";
    if (mentionsName(meta,body.name,body.name)) named.add(username);
    if (partialClue(username,display,body.name)) clues.add(username);
    for (const script of profile.querySelectorAll("script:not([src])")) {
      const keys = (script.textContent || "").matchAll(/["'](bio|aboutMe|about_me|about|biography|profileBio|profile_bio|description)["']\s*:/gi);
      for(const match of keys) fields.add("json-"+match[1]);
    }
    if (!bio.trim()) continue;
    checked++;
    if (mentionsName(bio, body.name, body.name)) matches.add(username);
    else if (partialClue(username, bio, body.name)) clues.add(username);
  }
  return Response.json(
    {
      searches, profiles, directorySize: directory.size, fields: [...fields],
      checked,
      issues: [...errors],
      unavailable: !checked && (!searches || candidates.length > 0),
      candidates: candidates
        .filter((id) => matches.has(id) || clues.has(id) || handles.has(id) || named.has(id))
        .map((username) => ({
          username,
          bioMatch: matches.has(username),
          partial: clues.has(username),
          directoryMatch: named.has(username),
        })),
    },
    { headers: cors },
  );
}
