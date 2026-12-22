import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test("Detective is hidden by default and links directly to profiles with three ratings", async ({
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
    if (url.pathname.endsWith("/harperknight"))
      return route.fulfill({
        json: {
          username: "HarperKnight",
          perfs: {
            bullet: { games: 15, rating: 1620 },
            blitz: { games: 23, rating: 1700 },
            rapid: { games: 45, rating: 1810 },
          },
        },
      });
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
    nav.locator('[data-nav="research"] + [data-nav="library"]'),
  ).toHaveCount(1);
  await expect(nav.locator('[data-nav="detective"]')).toHaveCount(0);
  if (isMobile) await page.keyboard.press("Escape");
  await page.goto("/#detective");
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
  await expect(page.locator(".finder-account button")).toHaveCount(0);
  const ratings = page.locator(".finder-account").filter({ hasText: "HarperKnight" }).locator("dl");
  await expect(ratings.locator("dt")).toHaveText(["Bullet", "Blitz", "Rapid"]);
  await expect(ratings.locator("dd")).toHaveText(["1620", "1700", "1810"]);
  await expect(ratings.locator("svg")).toHaveCount(3);
  const nameBox = (await page.getByRole("link", { name: "HarperKnight" }).boundingBox())!;
  const rows = await ratings
    .locator("dd")
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
  expect(rows[0].x).toBeGreaterThan(nameBox.x + nameBox.width);
  expect(rows[0].y).toBeLessThan(rows[1].y);
  expect(rows[1].y).toBeLessThan(rows[2].y);
  await expect(
    page.locator(".finder-account").filter({ hasText: "ChessAvery" }).locator("dd"),
  ).toHaveText(["Unavailable", "Unavailable", "Unavailable"]);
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
        json: {
          chess_bullet: { last: { rating: 1500 } },
          chess_blitz: { last: { rating: 1600 } },
          chess_rapid: { last: { rating: path.includes("2001") ? 1750 : 2100 } },
        },
      });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.goto("/#player-finder");
  await expect(page.getByRole("heading", { name: "Detective" })).toBeVisible();
  await page.getByLabel("Player name", { exact: true }).fill("Adams, John");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Similar username", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Name clues in username and profile", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/mentioned in public bio|Matching public name/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "JAdams2001" })).toHaveAttribute(
    "href",
    "https://www.chess.com/member/JAdams2001",
  );
  await expect(page.getByText("JAdamsFan")).toHaveCount(0);
  await expect(
    page.locator(".finder-account").filter({ hasText: "JAdams2001" }).locator("dd"),
  ).toHaveText(["1500", "1600", "1750"]);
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

test("independent platform columns include a live directory bio match for an unrelated handle", async ({
  page,
  isMobile,
}) => {
  const username = "Rook" + Math.floor(Math.random() * 1000000);
  await page.route(/^https:\/\/(www.wikidata.org|lichess.org|api.chess.com)\//, (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("/CA/players")) return r.fulfill({ json: { players: [username, "SomeoneElse"] } });
    if (path.endsWith("/" + username.toLowerCase()))
      return r.fulfill({
        json: { username, country: "CA", bio: "Club member — Avery Harper — since 2018." },
      });
    if (path.endsWith("/someoneelse"))
      return r.fulfill({ json: { username: "SomeoneElse", country: "CA", bio: "Avery Harperson" } });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.goto("/#detective");
  const field = page.getByLabel("Player name", { exact: true });
  await page.getByLabel("Countries").selectOption("CA");
  await field.fill("Harper, Avery");
  await field.press("Enter");
  const chess = page.getByRole("article", { name: "Likely Chess.com usernames" });
  const lichess = page.getByRole("article", { name: "Likely Lichess usernames" });
  await expect(chess.getByRole("link", { name: username })).toHaveAttribute(
    "href",
    "https://www.chess.com/member/" + username,
  );
  await expect(chess).not.toContainText("Name mentioned in public bio");
  await expect(lichess).toContainText("No matches with these filters");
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
  await expect(chess).toContainText(username);
});

test("a single username reaches profile discovery without losing underscores, hyphens or digits", async ({
  page,
}) => {
  const query = "team_" + Math.floor(Math.random() * 100000) + "-b";
  const unrelated = "p" + Math.floor(Math.random() * 1000000);
  await page.route(/^https:\/\/(www.wikidata.org|lichess.org|api.chess.com)\//, (r) => {
    const url = new URL(r.request().url());
    if (url.pathname.endsWith("/autocomplete") && url.searchParams.get("term") === query)
      return r.fulfill({ json: [unrelated] });
    if (url.pathname.endsWith("/user/" + unrelated))
      return r.fulfill({ json: { username: unrelated, profile: { bio: "Also @" + query } } });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.goto("/#detective");
  const field = page.getByLabel("Player name", { exact: true });
  await field.fill("@" + query);
  await field.press("Enter");
  await expect(page.getByRole("link", { name: unrelated, exact: true })).toBeVisible();
  await expect(page.getByText("Username mentioned in public bio", { exact: true })).toHaveCount(0);
});

test("the strongest profiles stay visible and lower-ranked results can be expanded", async ({
  page,
}) => {
  const ids = Array.from({ length: 8 }, (_, i) => "mrivera" + (2010 + i));
  await page.route(/^https:\/\/(www.wikidata.org|lichess.org|api.chess.com)\//, (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === "/api/player/autocomplete") return r.fulfill({ json: ids });
    if (path === "/api/users")
      return r.fulfill({
        json: ids.map((username, i) => ({
          username,
          profile: i === 7 ? { realName: "Maya Rivera" } : {},
          perfs: { rapid: { games: 9, rating: 1580 } },
        })),
      });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.goto("/#detective");
  const field = page.getByLabel("Player name", { exact: true });
  await field.fill("Rivera, Maya");
  await field.press("Enter");
  const list = page.getByRole("article", { name: "Likely Lichess usernames" });
  await expect(list.getByRole("link").first()).toHaveText(ids[7]);
  await expect(list.getByRole("link")).toHaveCount(5);
  await list.getByText("3 more accounts").click();
  await expect(list.getByRole("link")).toHaveCount(8);
});
