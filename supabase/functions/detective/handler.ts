import { DOMParser } from "npm:linkedom@0.18.12";
import parseRobots from "npm:robots-parser@3.0.1";
import { mentionsName, resemblesHandle, usernameBases } from "../../../src/lib/detectiveNames.ts";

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
    if (!response.ok) throw Error("Policy unavailable");
    robots = robotsParser(url, await response.text());
    expires = Date.now() + 3600000;
  }
  if (!robots.isAllowed(base + path, agent)) return null;
  const delay = nextRequest - Date.now();
  if (delay > 2000) throw Error("Busy");
  nextRequest = Math.max(nextRequest, Date.now()) + Math.max(600, (robots.getCrawlDelay(agent) || 0) * 1000);
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  signal.throwIfAborted();
  const res = await fetch(base + path, { headers, redirect: "error", signal });
  if (res.status === 429) nextRequest = Date.now() + 60000;
  if (res.status === 404) return null;
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) throw Error("Unavailable");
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
  let checked = 0,
    unavailable = false;
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(12000)]);
  try {
    for (const q of [bases[0], body.name]) {
      const doc = await page("/members/search?keyword=" + encodeURIComponent(q), signal);
      if (!doc) continue;
      for (const link of doc.querySelectorAll("a[href]")) {
        const user = link
          .getAttribute("href")
          ?.match(/^(?:https:\/\/(?:www\.)?chess\.com)?\/member\/([a-z0-9_-]{3,29})\/?$/i)?.[1]
          ?.toLowerCase();
        if (!user) continue;
        if (resemblesHandle(user, bases)) handles.add(user);
        else if (q === body.name && handles.size < 6 && link.closest("main, .members-list, .members-search"))
          handles.add(user);
        if (handles.size >= 8) break;
      }
    }
    for (const username of [...handles].slice(0, 6)) {
      const profile = await page("/member/" + username, signal);
      if (!profile) continue;
      const bio = profile.querySelector(
        '[itemprop="description"], .profile-bio, .member-bio, .profile-about, .profile-card-about, [class*="profile-bio"], [class*="about-me"], [data-cy="member-bio"]',
      );
      if (!bio) continue;
      checked++;
      if (mentionsName(bio.textContent || "", body.name, body.name)) matches.add(username);
    }
  } catch {
    unavailable = true;
  }
  return Response.json(
    {
      unavailable: unavailable || !checked,
      candidates: [...handles]
        .filter((id) => matches.has(id) || resemblesHandle(id, bases))
        .map((username) => ({ username, bioMatch: matches.has(username) })),
    },
    { headers: cors },
  );
}
