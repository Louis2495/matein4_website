import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test("Player Finder is between Research and Library and opens public accounts in Research", async ({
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
    nav.locator('[data-nav="research"] + [data-nav="player-finder"] + [data-nav="library"]'),
  ).toHaveCount(1);
  await nav.getByRole("button", { name: "Player Finder" }).click();
  await expect(page).toHaveURL(/#player-finder$/);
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
  await page.getByRole("button", { name: "Clear results" }).click();
  await expect(page.locator(".finder-results")).toHaveCount(0);
});

test("the finder reports failed sources and retains useful manual searches", async ({ page }) => {
  await page.route(/^https:\/\/(www.wikidata.org|lichess.org|api.chess.com)\//, (r) => r.abort());
  await page.goto("/#player-finder");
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
  await expect(page).toHaveURL(/#player-finder$/);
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
  await page.goto("/#player-finder");
  const field = page.getByLabel("Player name", { exact: true });
  for (const text of ["de la Cruz, Ana M. Sofia", "Ana M. Sofia de la Cruz"]) {
    await field.fill(text);
    await field.press("Enter");
    await expect(page.getByText("Also searched for Ana de la Cruz")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Ana M. Sofia de la Cruz", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Clear results" }).click();
  }
  expect(terms).toEqual([
    "Ana M. Sofia de la Cruz",
    "Ana de la Cruz",
    "Ana M. Sofia de la Cruz",
    "Ana de la Cruz",
  ]);
});
