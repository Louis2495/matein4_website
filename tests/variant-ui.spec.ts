import { test, expect, type Page } from "@playwright/test";
const square = (page: Page, s: string) =>
  page
    .getByRole("group", { name: "Chessboard", exact: true })
    .first()
    .getByRole("button", { name: new RegExp("^" + s + ",") });
async function move(page: Page, m: string) {
  await square(page, m.slice(0, 2)).click();
  await square(page, m.slice(2, 4)).click();
}
test("Variants has distinct artwork and keeps Standard in Play", async ({
  page,
}) => {
  await page.goto("/#variants");await page.getByRole("button",{name:"Computer",exact:true}).click();
  await expect(
    page.getByRole("heading", { name: "Play", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".page-title")).toHaveCount(0);
  const cards = page.locator(".variant-gallery>button");
  await expect(cards).toHaveCount(18);
  const labels = await cards.allTextContents();
  expect(labels).toEqual([...labels].sort((a,b) => a.localeCompare(b, "en")));
  expect(labels).toEqual(expect.arrayContaining(["Speedrun","Bughouse"]));
  await expect(page.locator(".variant-gallery").getByRole("button",{name:"3-Check",exact:true})).toHaveAttribute("aria-pressed", "true");
  const first = (await cards.nth(0).boundingBox())!, second = (await cards.nth(1).boundingBox())!;
  expect(Math.abs(first.y-second.y)).toBeLessThan(1);
  expect(Math.abs(first.width-second.width)).toBeLessThan(1);
  const tiles = page.locator(".variant-gallery .variant-picture");
  const images = await tiles.evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element);
    return style.backgroundImage + " " + style.backgroundPosition;
  }));
  expect(new Set(images).size).toBe(17);
  await expect(tiles.first()).toHaveCSS(
    "background-image",
    /illustrations\.webp/,
  );
  expect(
    (await page.request.get("/variants/illustrations.webp")).ok(),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Game options", exact: true }).click();
  await expect(
    page.getByText(/Strength targets are approximate|local search opponent/),
  ).toHaveCount(0);
});
test("Controls remove unused bindings and migrate first/last defaults to Up and Down", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "novachess-appearance-v2",
      JSON.stringify({
        controls: {
          first: "Home",
          last: "End",
          puzzles: "p",
          learn: "l",
          legalHints: "i",
          coordinates: "k",
          sound: "m",
          catalog: "o",
          practice: "t",
        },
      }),
    ),
  );
  await page.goto("/#profile/controls");
  for (const name of [
    "Open puzzles",
    "Open Learn",
    "Toggle move hints",
    "Toggle coordinates",
    "Toggle move sounds",
    "Browse opening lessons",
    "Practice lesson moves",
  ])
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  await expect(
    page
      .locator(".control-row")
      .filter({ hasText: "First move" })
      .getByRole("button"),
  ).toHaveAccessibleName("Up arrow");
  await expect(
    page
      .locator(".control-row")
      .filter({ hasText: "Last move" })
      .getByRole("button"),
  ).toHaveAccessibleName("Down arrow");
  await expect(
    page.locator(".control-row").filter({ hasText: "Cancel premoves" }),
  ).toContainText("Right click");
  await page.evaluate(() => (location.hash = "#analysis"));
  await move(page, "e2e4");
  await move(page, "e7e5");
  await page.locator("#workspace").focus();
  await page.keyboard.press("ArrowUp");
  await expect(square(page, "e2")).toHaveAttribute("aria-label", /white pawn/);
  await page.keyboard.press("ArrowDown");
  await expect(square(page, "e5")).toHaveAttribute("aria-label", /black pawn/);
  await page.keyboard.press("p");
  await page.keyboard.press("l");
  await expect(
    page.getByRole("heading", { name: "Analysis", exact: true }),
  ).toBeVisible();
});
test("balanced boards hide material while a real surplus remains visible on the leading side", async ({
  page,
}) => {
  await page.goto("/#analysis");
  await expect(square(page, "e2")).toBeVisible();
  await expect(page.locator(".material-imbalance,.material-top")).toHaveCount(
    0,
  );
  const fen = "7k/8/8/8/8/p7/PP6/7K w - - 0 1";
  await page.goto("/#analysis/" + encodeURIComponent("fen:" + fen));
  await expect(
    page.getByLabel("Material advantage for White: +1", { exact: true }),
  ).toHaveText("+1");
  await page.keyboard.press("f");
  await expect(page.locator(".material-top")).toHaveText("+1");
  await expect(page.locator(".material-imbalance")).toHaveCount(0);
});
test("right click cancels premoves before highlighting and the next right click marks normally", async ({
  page,
}) => {
  await page.route("**/engine/stockfish-19-lite-single.js", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `self.onmessage=({data})=>{if(data==='uci')postMessage('uciok');else if(data==='isready')postMessage('readyok');else if(data.startsWith('go '))setTimeout(()=>postMessage('bestmove e7e5'),3500);};`,
    }),
  );
  await page.goto("/#play");await page.getByRole("button",{name:"Computer",exact:true}).click();
  await page.getByRole("group", { name: "Your color" }).getByRole("button", { name: "White", exact: true }).click();
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await move(page, "e2e4");
  await move(page, "g1f3");
  await expect(page.locator(".premove-queue")).toContainText("g1f3");
  await expect(square(page, "f3").locator(".board-premove-marker")).toBeVisible();
  await expect(square(page, "f3")).toHaveAttribute("aria-description", "Queued premove destination");
  await square(page, "e6").click({ button: "right" });
  await expect(page.locator(".premove-queue")).toHaveCount(0);
  await expect(page.locator(".board-premove-marker")).toHaveCount(0);
  await expect(square(page, "g1")).toHaveAttribute(
    "aria-label",
    /white knight/,
  );
  await expect(page.locator(".board-square[data-annotation]")).toHaveCount(0);
  await square(page, "e6").click({ button: "right" });
  await expect(page.locator(".board-square[data-annotation]")).toHaveCount(1);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("novachess-library-v2")!).activeGame
              .moves,
        ),
      { timeout: 15000 },
    )
    .toEqual(["e2e4", "e7e5"]);
});

test("Phone galleries keep the artwork and full names readable while browsing", async ({page, isMobile}) => {
  test.skip(!isMobile);
  await page.goto("/#variants");
  for (const [width, height] of [[320,568], [390,844], [430,932], [844,390]]) {
    await page.setViewportSize({width,height});
    for (const opponent of ["Online", "Computer"]) {
      await page.getByRole("group",{name:"Opponent",exact:true}).getByRole("button",{name:opponent}).click();
      const gallery = page.locator(".variant-gallery");
      const cards = gallery.locator("> button");
      await expect(cards).toHaveCount(opponent === "Online" ? 21 : 18);
      const issues = await cards.evaluateAll(buttons => buttons.filter(button => {
        const art = button.firstElementChild!.getBoundingClientRect();
        const label = button.lastElementChild!;
        const box = button.getBoundingClientRect();
        const text = label.getBoundingClientRect();
        return Math.min(art.width,art.height) < 88 || text.left < box.left ||
          text.right > box.right || text.bottom > box.bottom || text.top < art.bottom ||
          label.scrollWidth > label.clientWidth + 1;
      }).map(button => button.textContent));
      expect(issues).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await cards.last().scrollIntoViewIfNeeded();
      await cards.last().click();
      await expect(cards.last()).toHaveAttribute("aria-pressed","true");
      await expect(cards.last()).toBeInViewport({ratio:0.99});
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await expect(page.locator(".variants-hub .new-game-primary").first()).not.toBeInViewport();
      expect(await gallery.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    }
  }
});
