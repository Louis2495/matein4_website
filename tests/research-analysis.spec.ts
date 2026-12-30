import { expect, test, type Page } from "@playwright/test";

async function loadResearchGame(page: Page) {
  await page.route("https://lichess.org/api/games/user/ResearchPlayer?*", route => route.fulfill({
    body: JSON.stringify({ variant: "standard", moves: "e4 e5 Nf3", winner: "white",
      players: { white: { user: { name: "ResearchPlayer" } } } }),
  }));
  await page.getByRole("button", { name: "Lichess", exact: true }).click();
  await page.getByLabel("Public username").fill("ResearchPlayer");
  await page.getByRole("button", { name: "Load games", exact: true }).click();
  await expect(page.locator(".research-form .research-analysis")).toHaveCount(2);
}

test("Research keeps notation and engine lines while navigating or toggling Source", async ({ page }) => {
  await page.goto("/#research");
  const panel = page.locator(".research-form");
  const source = panel.getByRole("button", { name: "Source", exact: true });
  const history = panel.getByRole("table", { name: "Research notation" });
  await page.getByLabel("Public username").fill("ResearchPlayer");
  await source.click();
  await expect(page.getByLabel("Public username")).toBeHidden();
  await source.click();
  await expect(page.getByLabel("Public username")).toHaveValue("ResearchPlayer");
  await expect(panel.locator(".research-analysis")).toHaveCount(0);
  await loadResearchGame(page);
  for (const square of ["e2", "e4", "c7", "c5", "g1", "f3"]) {
    await page.locator('.research-layout .board [aria-label^="' + square + ',"]').click();
  }
  await expect(source).toHaveAttribute("aria-expanded","false");
  await expect(history.locator("button")).toHaveText(["e4", "c5", "Nf3"]);
  await expect(panel.locator(".research-line b")).toHaveText([/^[+-]/,/^[+-]/], {timeout:15000});
  await expect(panel.locator(".research-line span").first()).toHaveText(/^2\.\.\. \S+ 3\. /);
  const scores = await panel.locator(".research-line").evaluateAll(lines => lines.map(line => {
    const notation = line.querySelector("span")!;
    const moves = notation.getBoundingClientRect();
    const score = line.querySelector("b")!.getBoundingClientRect();
    return { x:score.x, gap:score.x - moves.right, wrap:getComputedStyle(notation).whiteSpace };
  }));
  expect(scores.every(s => s.wrap === "nowrap")).toBe(true);
  expect(scores[0].x).toBeCloseTo(scores[1].x);
  expect(scores.every(s => s.gap >= 11)).toBe(true);
  await history.getByText("e4").click();
  await expect(history.locator("button")).toHaveCount(3);
  await page.keyboard.press("ArrowRight");
  await expect(history.locator("[aria-current]")).toHaveText("c5");
  await page.keyboard.press("ArrowLeft");
  await expect(history.locator("[aria-current]")).toHaveText("e4");
  await source.click();
  await expect(history.locator("[aria-current]")).toHaveText("e4");
  await page.locator('.research-layout .board-navigation').getByRole("button",{name:"Forward"}).click();
  await expect(history.locator("[aria-current]")).toHaveText("c5");
  await expect(page.locator(".research-line").first()).toBeEnabled({timeout:15000});
  const suggestion = page.locator(".research-line strong").first();
  await suggestion.click();
  await expect(history.locator("tbody tr:not(:has(.exploration-branch)) button")).toHaveText(["e4","c5","Nf3"]);
  await expect(history.locator("[aria-current]")).toHaveCount(1);
});

test("Research keeps sibling and nested continuations in play order across resets", async ({page}) => {
  await page.goto("/#research");
  const cards = page.locator(".research-form > .card");
  await expect(cards).toHaveCount(1);
  await loadResearchGame(page);
  const move = async (uci: string) => {
    for (const sq of [uci.slice(0,2),uci.slice(2)])
      await page.locator('.research-layout .board [aria-label^="' + sq + ',"]').click();
  };
  const table = page.getByRole("table",{name:"Research notation"});
  const main = table.locator("tbody tr:not(:has(.exploration-branch)) button");
  const branches = table.locator(".exploration-branch");
  for(const uci of ["e2e4","e7e5","g1f3"]) await move(uci);
  for(const uci of ["c7c5","e7e6","c7c6"]) {
    await main.first().click();
    await move(uci);
  }
  await branches.first().getByText("1... c5").click();
  await move("g1f3");
  await page.keyboard.press("ArrowLeft");
  await move("c2c3");
  await expect(main).toHaveText(["e4","e5","Nf3"]);
  await expect(branches).toHaveText(["1... c52. Nf3","1... e6","1... c6","2. c3"]);
  await page.getByRole("button",{name:"Reset",exact:true}).click();
  await move("e2e4");
  await move("c7c5");
  await page.keyboard.press("ArrowRight");
  await expect(table.locator("[aria-current]")).toHaveText("2. Nf3");
  await branches.last().getByText("2. c3").click({button:"right"});
  await page.getByRole("button",{name:"Delete move"}).click();
  await expect(branches).toHaveCount(3);
  await branches.first().getByText("1... c5").click({button:"right"});
  await page.getByRole("button",{name:"Clear all alternates"}).click();
  await expect(branches).toHaveCount(0);
  await expect(main).toHaveText(["e4","e5","Nf3"]);
  const bounds = await cards.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
  for (let i=1;i<bounds.length;i++) expect(bounds[i].top-bounds[i-1].bottom).toBeGreaterThanOrEqual(8);
});

test("Research lets long notation and branches extend down the page", async ({page,isMobile}) => {
  if (!isMobile) await page.setViewportSize({width:1280,height:720});
  await page.route("https://lichess.org/api/games/user/longline?*", r => r.fulfill({
    body:JSON.stringify({variant:"standard",moves:"e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 Nbd2 cxd4 cxd4 Nc6 Nb3 a5 Be3 a4 Nbd2 Bd7 Rc1 Qb7 Bb1 Rac8 a3 Rfe8 Bd3 Bf8 Qe2 Na7 d5",winner:"white",players:{white:{user:{name:"longline"}}}})
  }));
  await page.goto("/#research");
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("longline");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".research-branches")).toContainText("e4");
  const nav = page.locator(".research-layout .board-navigation");
  const table = page.getByRole("table",{name:"Research notation"});
  await nav.getByRole("button",{name:"Forward"}).focus();
  for (let i=0;i<43;i++) await page.keyboard.press("Enter");
  await expect(table.locator("tbody tr")).toHaveCount(22);
  await nav.getByRole("button",{name:"Back"}).click();
  for (const sq of ["h3","h4"])
    await page.locator('.research-layout .board [aria-label^="' + sq + ',"]').click();
  await expect(table.locator(".exploration-branch")).toContainText("h4");
  for (const selector of [".research-history",".research-notation",".research-form"]) {
    const overflow=await page.locator(".research-layout "+selector).evaluate(el=>el.scrollHeight-el.clientHeight);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  const last = table.locator("tbody tr").last();
  expect(await last.evaluate(el=>el.getBoundingClientRect().bottom+scrollY)).toBeGreaterThan(page.viewportSize()!.height);
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});

test("Research refresh survives a failed page script and can reload", async ({page}) => {
  await page.goto("/#research");
  await expect(page.locator(".research-form")).toBeVisible();
  const script = "**/src/pages/Research.tsx*";
  await page.route(script, route => route.abort());
  await page.reload();
  const recovery = page.getByRole("button", {name:"Reload page"});
  await expect(recovery).toBeVisible();
  await expect(page.locator("#workspace")).toBeAttached();
  await page.unroute(script);
  await recovery.click();
  await expect(page.locator(".research-form")).toBeVisible();
});

for (const [name, selector] of [["Research", ".research-form"], ["Analysis", ".analysis-layout"], ["Library", ".library-page"]]) {
test(`Opening ${name} from an existing tab recovers an expired script once`, async ({page}) => {
  await page.goto("/#home");
  await expect(page.locator("#workspace")).toBeVisible();
  let failures = 0;
  await page.route(`**/src/pages/${name}.tsx*`, async route => {
    if (failures++ === 0) await route.fulfill({contentType:"text/html",body:"<html></html>"});
    else await route.continue();
  });
  await page.evaluate(tab => { location.hash = tab; }, name.toLowerCase());
  await expect(page.locator(selector)).toBeVisible({timeout:20000});
  expect(failures).toBe(2);
  await expect(page).toHaveURL(new RegExp("#" + name.toLowerCase() + "$"));
});
}

test("Research keeps the board usable and aligns the stacked cards on smaller screens", async ({page,isMobile}) => {
  await page.goto("/#research");
  await loadResearchGame(page);
  for (const width of isMobile ? [390, 360] : [820, 900, 1024]) {
    await page.setViewportSize({width, height:850});
    const box = async (selector:string) => (await page.locator(".research-layout " + selector).boundingBox())!;
    const board = await box(".board");
    const source = await box(".research-source-card");
    const moves = await box(".research-results");
    const notation = await box(".research-notation");
    expect(board.width).toBeGreaterThan(290);
    if (!isMobile) expect(source.y).toBeCloseTo(board.y,0);
    expect(moves.x).toBeCloseTo(source.x,0);
    expect(moves.width).toBeCloseTo(source.width,0);
    expect(moves.y - notation.y - notation.height).toBeCloseTo(12,0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
