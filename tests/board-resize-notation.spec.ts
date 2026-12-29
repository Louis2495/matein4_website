import { test, expect } from "@playwright/test";
test("a second drag can enlarge a board after shrinking it", async ({page}) => {
  for (const route of ["analysis", "research", "puzzles", "play"]) {
    await page.goto("/#" + route);
    if (route === "play") {
      await page.getByRole("button", {name:"Computer", exact:true}).click();
      await page.getByRole("button", {name:"Start game", exact:true}).click();
    }
    const handle = page.getByRole("slider", {name:"Resize board"}).first();
    await expect(handle).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const width = async () => Number(await handle.getAttribute("aria-valuenow"));
    const drag = async (dx: number) => {
      const box = (await handle.boundingBox())!;
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y, {steps:5});
      await page.mouse.up();
    };
    const original = await width();
    await drag(-60);
    await expect.poll(width, {message:route}).toBeLessThan(original - 40);
    const small = await width();
    await drag(40);
    await expect.poll(width, {message:route}).toBeGreaterThan(small + 30);
  }
});

test("Analysis fills available space while staying inside the screen and supports dragging, keyboard resizing and persisted size", async ({
  page,
}) => {
  await page.goto("/#analysis");
  const board = page.locator(".analysis-layout .board");
  const before = (await board.boundingBox())!;
  expect(before.width).toBeLessThan((await page.viewportSize())!.width);
  expect(before.width).toBeGreaterThan((await page.viewportSize())!.width>1000?600:240);
  expect(before.y + before.height).toBeLessThan(
    (await page.viewportSize())!.height - 20,
  );
  const handle = page.getByRole("slider", {
    name: "Resize board",
    exact: true,
  });
  const h = (await handle.boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2 - 50, h.y + h.height / 2 + 50, {
    steps: 6,
  });
  await page.mouse.up();
  await expect
    .poll(async () => (await board.boundingBox())!.width)
    .toBeLessThan(before.width - 35);
  await handle.focus();
  const small = (await board.boundingBox())!.width;
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(async () => (await board.boundingBox())!.width)
    .toBeGreaterThan(small + 10);
  const resized = (await board.boundingBox())!;
  const saved = resized.width;
  if (page.viewportSize()!.width > 1000) {
    await expect.poll(async () => (await page.locator(".analysis-notation").boundingBox())!.height)
      .toBeCloseTo(resized.height, 0);
  }
  await page.reload();
  await expect
    .poll(async () => (await board.boundingBox())!.width)
    .toBeCloseTo(saved, 0);
});
test("boards can be resized in puzzles and play, and only Blindfold text offers typed moves", async ({
  page,
}) => {
  for (const route of ["puzzles", "play"]) {
    await page.goto("/#" + route);
    if (route === "play") await page.getByRole("button",{name:"Computer",exact:true}).click();
    if (route === "play")
      await page
        .getByRole("button", { name: "Start game", exact: true })
        .click();
    const handle = page
      .getByRole("slider", { name: "Resize board", exact: true })
      .first();
    await expect(handle).toBeVisible();
    await handle.focus();
    const before = Number(await handle.getAttribute("aria-valuenow"));
    await page.keyboard.press("ArrowLeft");
    await expect
      .poll(async () => Number(await handle.getAttribute("aria-valuenow")))
      .toBeLessThan(before - 10);
    await expect(page.getByLabel("Puzzle move", { exact: true })).toHaveCount(
      0,
    );
    await expect(
      page.getByLabel("Enter analysis move", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByLabel("Blindfold move", { exact: true }),
    ).toHaveCount(0);
  }
  await page.goto("/#analysis");
  expect(
    (await page.locator(".analysis-layout .board").boundingBox())!.width,
  ).toBeLessThan((await page.viewportSize())!.width);
  await page.goto("/#variants");await page.getByRole("button",{name:"Computer",exact:true}).click();
  await page.getByRole("button", { name: "Game options", exact: true }).click();
  await page.getByLabel("Variant", { exact: true }).selectOption("blindtext");
  await page.getByRole("group", { name: "Your color" }).getByRole("button", { name: "White", exact: true }).click();
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  const input = page.getByLabel("Blindfold move", { exact: true });
  await expect(input).toBeVisible();
  await input.fill("e4");
  await input.press("Enter");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("novachess-library-v2") || "{}")
            .activeGame.moves.length,
      ),
    )
    .toBeGreaterThan(0);
});
test("stacked top lines share space with notation, including Black-to-play positions", async ({
  page,
  isMobile,
}) => {
  await page.route("**/engine/stockfish-19-lite-single.js", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `onmessage=({data})=>{if(data==='uci')postMessage('uciok');if(data==='isready')postMessage('readyok');if(data.startsWith('go '))for(let n=1;n<=3;n++)postMessage('info depth 10 multipv '+n+' score cp 20 pv '+['e7e5 g1f3 b8c6','c7c5 g1f3 d7d6','d7d5 e4d5 d8d5'][n-1])}`,
    }),
  );
  await page.goto(
    "/#analysis/" +
      encodeURIComponent(
        "fen:rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      ),
  );
  await page.getByRole("switch", { name: "Positional insights" }).click();
  const lines = page.locator(".review-variations li");
  await expect(lines).toHaveCount(3);
  const sequence = lines.first().locator(".review-continuation span");
  await expect(sequence).toHaveText(["1...e5", "2.Nf3", "Nc6"]);
  await expect(page.locator(".review-candidate b")).toHaveText(["e5","c5","d5"]);
  const move = lines.first().locator(".review-candidate b");
  const score = lines.first().locator(".review-candidate strong");
  await expect(score).toHaveText("-0.20");
  await expect(score).toHaveCSS("background-color","rgb(0, 0, 0)");
  await expect(score).toHaveCSS("color","rgb(255, 255, 255)");
  await expect(move).toHaveCSS("font-weight","900");
  expect(await move.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(23);
  expect((await score.boundingBox())!.x).toBeGreaterThan((await move.boundingBox())!.x);
  expect((await page.locator(".evaluation-readout").boundingBox())!.height).toBeGreaterThan(38);
  const number = page.locator(".analysis-notation .notation-table > div").first().locator("span").first();
  await expect(number).toHaveCSS("border-inline-end-width", "1px");
  expect(await number.evaluate(el => parseFloat(getComputedStyle(el).fontSize) <
    parseFloat(getComputedStyle(el.nextElementSibling!).fontSize))).toBe(true);
  const boxes = await lines.evaluateAll(elements => elements.map(el => el.getBoundingClientRect().toJSON()));
  const rowOffsets = () => lines.evaluateAll(rows => rows.map(row =>
    Math.round(row.getBoundingClientRect().top - row.closest(".engine-top-lines")!.getBoundingClientRect().top)));
  const offsets = await rowOffsets();
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].width).toBeCloseTo(boxes[0].width, 0);
    expect(boxes[i].top).toBeCloseTo(boxes[i - 1].bottom, 0);
  }
  const arrow = page.getByRole("switch", {name: "Engine arrow"});
  await arrow.click();
  const guide = page.locator(".analysis-layout .board-marks > g");
  await expect(guide).toHaveCount(1);
  const knight = page.locator('.analysis-layout [aria-label^="f3,"]');
  await sequence.nth(1).hover();
  await expect(knight).toHaveAttribute("aria-label","f3, white knight");
  await expect(guide).toHaveCount(0);
  await page.mouse.move(0,0);
  await expect(knight).toHaveAttribute("aria-label","f3, empty");
  await expect(guide).toHaveCount(1);
  await arrow.click();
  await expect(guide).toHaveCount(0);
  const board = page.locator(".analysis-layout .board");
  const initial = (await board.boundingBox())!;
  const panel = page.locator(".engine-top-lines");
  const summary = (await page.locator(".analysis-summary-row").boundingBox())!;
  const controls = (await page.locator(".analysis-layout .line-controls").boundingBox())!;
  if (isMobile || initial.height >= 565) {
    const gap = controls.y - summary.y - summary.height;
    expect(gap).toBeCloseTo(12, 0);
    const label = (await page.locator(".analysis-engine-label").boundingBox())!;
    expect(summary.y + summary.height - label.y - label.height).toBeGreaterThanOrEqual(12);
  }
  const selector = page.getByRole("group", { name: "Number of engine lines" });
  const positions = () => selector.getByRole("button").evaluateAll(buttons => buttons.map(button => {
    const rect = button.getBoundingClientRect();
    return [rect.x + window.scrollX, rect.y + window.scrollY];
  }));
  const original = await positions();
  const side = (await page.locator(".analysis-layout .side-panels").boundingBox())!;
  for (const count of [2, 1, 3]) {
    await selector.getByRole("button", { name: String(count), exact: true }).click();
    await expect(lines).toHaveCount(count);
    expect(await positions()).toEqual(original);
    expect(await rowOffsets()).toEqual(offsets.slice(0, count));
    const compact = (await panel.boundingBox())!;
    const notation = (await page.locator(".analysis-notation").boundingBox())!;
    expect(notation.width).toBeLessThanOrEqual(isMobile ? side.width : 224);
    expect(notation.x + notation.width).toBeCloseTo(side.x + side.width, 0);
    const box = (await lines.first().boundingBox())!;
    expect(box.width).toBeCloseTo(compact.width, 0);
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (!isMobile) {
      const insights = (await page.locator(".positional-insights").boundingBox())!;
      expect(notation.width).toBeGreaterThan(160);
      expect(box.x).toBeCloseTo(insights.x, 0);
      expect(insights.height).toBeCloseTo(initial.height / 4, 0);
      expect(notation.x).toBeGreaterThan(compact.x + compact.width);
      expect(notation.y).toBeCloseTo(initial.y, 0);
      expect(notation.y + notation.height).toBeCloseTo(initial.y + initial.height, 0);
      expect(insights.y + insights.height).toBeCloseTo(initial.y + initial.height, 0);
    } else {
      expect(notation.y).toBeGreaterThan(compact.y + compact.height);
      expect(notation.width).toBeCloseTo(compact.width, 0);
    }
    expect((await board.boundingBox())!.width).toBe(initial.width);
  }
  // Tapping the line selector can scroll the mobile viewport.
  const current = (await board.boundingBox())!;
  const notation = (await page.locator(".analysis-notation").boundingBox())!;
  if (isMobile) expect(notation.y).toBeGreaterThan(current.y + current.height);
  else {
    expect(notation.x).toBeGreaterThan(current.x + current.width);
    await page.setViewportSize({ width: 1920, height: 900 });
    // The board observer updates its height limit after a viewport resize.
    // Read every edge in one layout pass so the comparison uses the same frame.
    await expect(async () => {
      const layout = await page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const insights = rect(".positional-insights");
        const last = rect(".review-variations li:last-child");
        const notation = rect(".analysis-notation");
        return {
          left: rect(".analysis-layout .eval-meter").left - rect("#site-sidebar").right,
          right: window.innerWidth - notation.right,
          width: insights.width,
          boardGap: insights.left - rect(".analysis-layout .board").right,
          notationGap: notation.left - last.right,
          alignment: last.right - insights.right,
        };
      });
      expect(layout.left).toBeCloseTo(96 * 1.2 / 2.54, 0);
      expect(layout.right).toBeCloseTo(96 * 1.2 / 2.54, 0);
      expect(layout.width).toBeGreaterThan(468);
      expect(layout.boardGap).toBeGreaterThan(15);
      expect(layout.boardGap).toBeCloseTo(layout.notationGap, 0);
      expect(layout.alignment).toBeCloseTo(0, 0);
    }).toPass({ timeout: 5000 });
    await expect(sequence.first()).toHaveText("1...e5");
  }
});

test("Analysis keeps complete variations through partial search updates", async ({ page }) => {
  const original = "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5";
  const replacement = "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7";
  await page.route("**/engine/stockfish-19-lite-single.js", route => route.fulfill({
    contentType: "application/javascript",
    body: `
      const channel = new BroadcastChannel("test-pv");
      onmessage = ({data}) => {
        if (data === "uci") postMessage("uciok");
        if (data === "isready") postMessage("readyok");
        if (data.startsWith("go ")) {
          channel.onmessage = ({data}) => {
            postMessage(data);
            postMessage("info depth 17 multipv 2 score cp 12 pv g1f3 g8f6 c2c4");
          };
          postMessage("info depth 15 multipv 1 score cp 35 pv ${original}");
        }
      };
    `,
  }));
  await page.goto("/#analysis");
  const send = (message: string) => page.evaluate(data => {
    const channel = new BroadcastChannel("test-pv");
    channel.postMessage(data);
    channel.close();
  }, message);
  const first = page.locator(".review-variations li").first();
  const cells = first.locator(".review-continuation span");
  await expect(cells).toHaveCount(12);
  await send("info depth 17 multipv 1 score cp 88 pv d2d4");
  await expect(page.locator(".review-variations li").nth(1)).toContainText("Nf3");
  await expect(cells).toHaveCount(12);
  await expect(cells.first()).toHaveText("1.e4");
  await expect(first.locator(".review-candidate b")).toHaveText("e4");
  await expect(first.locator("strong")).toHaveText("0.35");
  await send("info depth 18 multipv 1 score cp 49 pv " + replacement);
  await expect(cells.first()).toHaveText("1.d4");
  await expect(cells.last()).toHaveText("Nbd7");
  await expect(first.locator(".review-candidate b")).toHaveText("d4");
  await expect(first.locator("strong")).toHaveText("0.49");
  await send("info depth 19 multipv 1 score cp 51 pv g1f3 g8f6 d2d4 d7d5 c2c4 e7e6 b1c3 f8e7 c1g5 e8g8 e2e3 b8d7");
  await expect(page.locator(".review-candidate b").first()).toHaveText("Nf3");
  await expect(page.locator(".review-candidate b").nth(1)).toHaveText("d4");
  await send("info depth 19 multipv 1 score mate -2 pv f2f3 e7e5 g2g4 d8h4");
  await expect(cells.last()).toHaveText("Qh4#");
});
