// A username is a lead, never evidence. Re-read public pages at deploy time;
// only index profile names and self-introductions, never the full biography.
import { chromium } from "playwright";
import robotsParser from "robots-parser";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const origin = "https://www.chess.com";
const agent = "Matein4Detective";
const userAgent = agent + "/1.0 (+https://matein4.com/)";
const bioSelectors = [
  '[data-cy="member-bio"]',
  '[data-cy="profile-about"]',
  '[data-cy="profile-bio"]',
  '[class*="profile-bio"]',
  '[class*="profile-about"]',
  '[class*="member-about"]',
  '[class*="about-me"]',
  ".profile-layout .post-view-content",
  ".profile-layout .user-generated-content",
];

export function introductions(bio) {
  const names = new Set();
  for (const line of bio.split(/[\n.!?;|]/u)) {
    const text = line
      .trim()
      .replace(/^(?:(?:hi|hello|hey)[, !]+)?(?:my name is|i am|i['’]m|this is|name\s*:)\s+/i, "");
    const name = text.split(/,|\s+(?:and|from|based|a|an|of|currently)\s+/i)[0].trim();
    if (/^\p{Lu}[\p{L}’'-]+(?:\s+\p{Lu}[\p{L}’'-]+){1,3}$/u.test(name)) names.add(name);
    if (names.size === 3) break;
  }
  return [...names];
}

export async function readProfile(page) {
  const about = page.locator(bioSelectors.join(",")).filter({ visible: true }).first();
  await about.waitFor({ timeout: 6500 }).catch(() => {});
  const bio = await about.innerText({ timeout: 500 }).catch(() => "");
  const name = await page
    .locator(".profile-card-name")
    .first()
    .innerText({ timeout: 500 })
    .catch(() => "");
  return { name: name.trim(), introductions: introductions(bio), readBio: !!bio.trim() };
}

async function build() {
  const handles = JSON.parse(
    await readFile(new URL("./detective-handles.json", import.meta.url), "utf8"),
  );
  const rows = [];
  let bios = 0,
    pages = 0;
  const statuses = new Set();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const robotsURL = origin + "/robots.txt";
    const response = await fetch(robotsURL, {
      headers: { "User-Agent": userAgent },
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    });
    if (!response.ok) throw Error("Could not check directory policy");
    const robots = robotsParser(robotsURL, await response.text());
    for (const username of new Set(handles)) {
      if (!/^[a-z0-9_-]{2,30}$/i.test(username)) continue;
      const url = origin + "/member/" + username;
      const result = { username, name: "", introductions: [], readBio: false };
      rows.push(result);
      const data = await fetch("https://api.chess.com/pub/player/" + username, {
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(5000),
      })
        .then((r) => {
          statuses.add("api " + r.status);
          return r.ok ? r.json() : null;
        })
        .catch(() => null);
      if (data?.username?.toLowerCase() === username.toLowerCase() && typeof data.name === "string")
        result.name = data.name;
      if (!robots.isAllowed(url, agent)) {
        statuses.add("restricted");
        continue;
      }
      const page = await browser.newPage({ userAgent, serviceWorkers: "block" });
      try {
        await page.route("**/*", (route) => {
          const req = route.request(),
            dest = new URL(req.url());
          if (req.isNavigationRequest() && dest.href !== url) return route.abort();
          if (
            !/^https:$/.test(dest.protocol) ||
            !/(^|\.)chess(comfiles)?\.com$/.test(dest.hostname) ||
            ["image", "font", "media"].includes(req.resourceType())
          )
            return route.abort();
          return route.continue();
        });
        const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 14000 });
        statuses.add("profile " + res?.status());
        if (res?.status() === 429) break;
        if (res?.ok() && page.url() === url) {
          pages++;
          const rendered = await readProfile(page);
          Object.assign(result, rendered, { name: rendered.name || result.name });
          if (result.readBio) bios++;
        }
      } catch (e) {
        statuses.add(e.name === "TimeoutError" ? "timeout" : "navigation failed");
      } finally {
        await page.close();
      }
      if (handles.length > 1)
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(1000, 1000 * (robots.getCrawlDelay(agent) || 0))),
        );
    }
  } finally {
    await browser.close();
  }
  await writeFile("dist/detective-profiles.json", JSON.stringify({ updated: Date.now(), rows }));
  console.log(
    `::notice title=Rendered profiles::${JSON.stringify({ pages, bios, statuses: [...statuses], indexed: rows.filter((r) => r.name || r.introductions.length).length, names: rows.filter((r) => r.name).length, introductions: rows.filter((r) => r.introductions.length).length })}`,
  );
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await build();
