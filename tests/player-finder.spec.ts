import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test("Detective is between Research and Library and opens public accounts in Research", async ({
  page,
  isMobile,
}) => {
  const claim = (value: unknown) => [{ rank: "normal", mainsnak: { datavalue: { value } } }];
  await page.route("https://www.wikidata.org/**", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("action") === "wbsearchentities") {
      expect(url.searchParams.get("search")).toBe("Avery Harper");
      return route.fulfill({
        json: {
          search: [
            { id: "Q123", label: "Avery Harper" },
            { id: "Q124", label: "Avery Harper" },
          ],
        },
      });
    }
    const entities =
      url.searchParams.get("ids") === "Q789"
        ? { Q789: { labels: { en: { value: "Example University" } } } }
        : {
            Q123: {
              id: "Q123",
              claims: {
                P1440: claim("234567"),
                P8976: claim("HarperKnight"),
                P3654: claim("ChessAvery"),
                P69: claim({ id: "Q789" }),
                P6634: claim("avery-harper"),
              },
            },
            Q124: { id: "Q124", claims: { P6634: claim("unrelated") } },
          };
    return route.fulfill({ json: { entities } });
  });
  await page.route("https://lichess.org/api/**", (route) => {
    const url = new URL(route.request().url());
    const json = url.pathname.includes("fide")
      ? [{ name: "Harper, Avery", id: 234567, federation: "CAN", standard: 1810, rapid: 1711 }]
      : url.pathname.includes("team")
        ? {
            currentPageResults: [
              {
                name: "Example University Chess",
                id: "example-university",
                description: "Join https://discord.gg/example",
              },
            ],
          }
        : { username: "averyharper", profile: { realName: "Another Person" } };
    return route.fulfill({ json });
  });
  await page.route("https://api.chess.com/**", (route) => route.fulfill({ status: 404, json: {} }));
  await page.goto("/");
  if (isMobile) await page.getByRole("button", { name: "Open navigation" }).click();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(
    nav.locator('[data-nav="research"] + [data-nav="detective"] + [data-nav="library"]'),
  ).toHaveCount(1);
  await nav.getByRole("button", { name: "Detective" }).click();
  await expect(page).toHaveURL(/#detective$/);
  await page.getByLabel("Player name", { exact: true }).fill("FM Harper, Avery (1810)");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("link", { name: "Club Discord" })).toHaveAttribute(
    "href",
    "https://discord.gg/example",
  );
  await expect(page.getByRole("link", { name: "HarperKnight" })).toHaveAttribute(
    "href",
    "https://lichess.org/@/HarperKnight",
  );
  await expect(page.getByRole("link", { name: "ChessAvery" })).toHaveAttribute(
    "href",
    "https://www.chess.com/member/ChessAvery",
  );
  await expect(page.locator('.finder-results a[href*="linkedin.com/in/"]')).toHaveAttribute(
    "href",
    "https://www.linkedin.com/in/avery-harper",
  );
  await expect(page.locator(".finder-record")).toContainText("1810");
  await expect(page.locator(".finder-account")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    (
      await new AxeBuilder({ page }).include(".player-finder").withTags(["wcag2a", "wcag2aa"]).analyze()
    ).violations.map((v) => v.id),
  ).toEqual([]);
  await page.locator(".finder-account").filter({ hasText: "HarperKnight" }).getByRole("button").click();
  await expect(page).toHaveURL(/#research$/);
  await expect(page.getByLabel("Public username")).toHaveValue("HarperKnight");
  await expect(page.getByRole("button", { name: "Lichess", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goBack();
  await expect(page.getByText("ChessAvery", { exact: true })).toBeVisible();
  await expect(page.getByText("Clear results")).toHaveCount(0);
  await expect(page.locator('.finder-results a[href*="google."]')).toHaveCount(0);
});

test("the finder reports failed sources and retains useful manual searches", async ({ page }) => {
  await page.route(/^https:\/\/(www.wikidata.org|lichess.org|api.chess.com)\//, (r) => r.abort());
  await page.goto("/#detective");
  const field = page.getByLabel("Player name", { exact: true });
  await field.fill("123");
  await field.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Enter a player name");
  await field.fill("Morgan, Taylor");
  await field.press("Enter");
  await expect(page.locator(".finder-results")).toContainText("Unavailable");
  await expect(page.getByRole("link", { name: "Chess.com", exact: true })).toHaveAttribute(
    "href",
    /Taylor%20Morgan/,
  );
  await expect(page.locator(".finder-account")).toHaveCount(0);
  await expect(page).toHaveURL(/#detective$/);
});

test("both name orders use the same full search and shorter fallback", async ({ page }) => {
  const terms: string[] = [];
  await page.route("https://www.wikidata.org/**", (route) => route.fulfill({ json: { search: [] } }));
  await page.route("https://api.chess.com/**", (route) => route.fulfill({ status: 404, json: {} }));
  await page.route("https://lichess.org/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has("q")) terms.push(url.searchParams.get("q")!);
    return route.fulfill({ json: [] });
  });
  await page.goto("/#detective");
  const field = page.getByLabel("Player name", { exact: true });
  for (const text of ["de la Cruz, Ana M. Sofia", "Ana M. Sofia de la Cruz"]) {
    await field.fill(text);
    await field.press("Enter");
    await expect(page.getByText("Also searched for Ana de la Cruz")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Ana M. Sofia de la Cruz", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel search" })).toHaveCount(0);
  }
  expect(terms).toEqual([
    "Ana M. Sofia de la Cruz",
    "Ana de la Cruz",
    "Ana M. Sofia de la Cruz",
    "Ana de la Cruz",
  ]);
});

test("Detective separates similar handles and bio mentions, then filters countries and ratings", async ({
  page,
}) => {
  await page.route("https://www.wikidata.org/**", (r) => r.fulfill({ json: { search: [] } }));
  await page.route("https://lichess.org/api/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.includes("autocomplete")) return r.fulfill({ json: ["JAdams2001", "JAdamsFan"] });
    if (path.includes("fide"))
      return r.fulfill({ json: [{ name: "Adams, John", id: 1212, federation: "USA", standard: 1750 }] });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.route("https://api.chess.com/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("/jadams2001"))
      return r.fulfill({
        json: { username: "JAdams2001", country: "https://api.chess.com/pub/country/CA" },
      });
    if (path.endsWith("/johnadams"))
      return r.fulfill({ json: { username: "JohnAdams", country: "US", bio: "Hi, I am John Adams." } });
    if (path.endsWith("/stats"))
      return r.fulfill({
        json: { chess_rapid: { last: { rating: path.includes("2001") ? 1750 : 2100 } } },
      });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.goto("/#player-finder");
  await expect(page.getByRole("heading", { name: "Detective" })).toBeVisible();
  await page.getByLabel("Player name", { exact: true }).fill("Adams, John");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Similar username", { exact: true })).toBeVisible();
  await expect(page.getByText("Name mentioned in public bio")).toBeVisible();
  await expect(page.getByRole("link", { name: "JAdams2001" })).toHaveAttribute(
    "href",
    "https://www.chess.com/member/JAdams2001",
  );
  await expect(page.getByText("JAdamsFan")).toHaveCount(0);
  await expect(page.getByText("rapid 1750")).toBeVisible();
  const countries = page.getByLabel("Countries");
  await countries.selectOption("CA");
  await expect(page.locator(".finder-account")).toHaveCount(1);
  await expect(page.locator(".finder-record")).toHaveCount(0);
  await countries.selectOption("US");
  await expect(page.locator(".finder-account")).toHaveCount(2);
  await page.getByLabel("Min rating").fill("1750");
  await page.getByLabel("Max rating").fill("1750");
  await expect(page.locator(".finder-account")).toHaveCount(1);
  await expect(page.locator(".finder-record")).toHaveCount(1);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.locator(".finder-account")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("independent platform columns include a rendered bio match for an unrelated handle", async ({
  page,
  isMobile,
}) => {
  await page.route(/^https:\/\/(www.wikidata.org|lichess.org|api.chess.com)\//, (r) =>
    r.fulfill({ status: 404, json: {} }),
  );
  await page.route("**/detective-profiles.json", (r) =>
    r.fulfill({
      json: {
        updated: Date.now(),
        rows: [
          { username: "unrelated42", name: "", introductions: ["Avery Harper"], readBio: true },
          { username: "someone", name: "Another Player", introductions: [], readBio: false },
        ],
      },
    }),
  );
  await page.goto("/#detective");
  const field = page.getByLabel("Player name", { exact: true });
  await field.fill("Harper, Avery");
  await field.press("Enter");
  const chess = page.getByRole("article", { name: "Likely Chess.com usernames" });
  const lichess = page.getByRole("article", { name: "Likely Lichess usernames" });
  await expect(chess.getByRole("link", { name: "unrelated42" })).toHaveAttribute(
    "href",
    "https://www.chess.com/member/unrelated42",
  );
  await expect(chess).toContainText("Name in indexed public bio");
  await expect(lichess).toContainText("No matches found");
  await expect(page.locator(".finder-account")).toHaveCount(1);
  const a = (await chess.boundingBox())!,
    b = (await lichess.boundingBox())!;
  if (isMobile) expect(b.y).toBeGreaterThan(a.y);
  else {
    expect(b.y).toEqual(a.y);
    expect(b.x).toBeGreaterThan(a.x);
  }
  await field.fill("Avery Harper");
  await field.press("Enter");
  await expect(chess).toContainText("unrelated42");
});

test("a JavaScript-rendered introduction supplies evidence independently of the public name", async ({
  page,
}) => {
  const { readProfile } = await import("../scripts/index-detective.mjs");
  await page.setContent(`<main></main><aside>Avery Harper</aside>
    <script>setTimeout(()=>document.querySelector("main").innerHTML='<div class="profile-about">Hello, my name is Taylor Morgan.</div>',100)</script>`);
  expect(await readProfile(page)).toEqual({ name: "", introductions: ["Taylor Morgan"], readBio: true });
});
