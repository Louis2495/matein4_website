import { test, expect } from "@playwright/test";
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
test("vertical top lines share space with notation, including Black-to-play positions", async ({
  page,
  isMobile,
}) => {
  await page.route("**/engine/stockfish-19-lite-single.js", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `onmessage=({data})=>{if(data==='uci')postMessage('uciok');if(data==='isready')postMessage('readyok');if(data.startsWith('go '))for(let n=1;n<=3;n++)postMessage('info depth 10 multipv '+n+' score cp 20 pv e7e5 g1f3 b8c6')}`,
    }),
  );
  await page.goto(
    "/#analysis/" +
      encodeURIComponent(
        "fen:rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      ),
  );
  const lines = page.locator(".variation-moves");
  await expect(lines).toHaveCount(3);
  await expect(lines.first().getByRole("columnheader", { name: "White" })).toBeVisible();
  await expect(lines.first().getByRole("columnheader", { name: "Black" })).toBeVisible();
  await expect(lines.first().locator("tbody tr").first().locator("td")).toHaveText(["—", "e5"]);
  await expect(lines.first().locator("tbody tr").nth(1).locator("td")).toHaveText(["Nf3", "Nc6"]);
  const boxes = await page.locator(".analysis-layout .engine-line").evaluateAll(elements =>
    elements.map(el => el.getBoundingClientRect().toJSON())
  );
  expect(boxes).toHaveLength(3);
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].left - boxes[i - 1].right).toBeGreaterThanOrEqual(6);
  }
  const first = (await lines.first().boundingBox())!;
  const second = (await lines.nth(1).boundingBox())!;
  expect(second.x).toBeGreaterThan(first.x + first.width);
  expect(second.y).toBeCloseTo(first.y, 0);
  const board = page.locator(".analysis-layout .board");
  const initial = (await board.boundingBox())!;
  const panel = page.locator(".engine-top-lines");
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
    const compact = (await panel.boundingBox())!;
    const notation = (await page.locator(".analysis-notation").boundingBox())!;
    expect(notation.width).toBeLessThanOrEqual(160);
    expect(notation.x + notation.width).toBeCloseTo(side.x + side.width, 0);
    expect((await lines.first().boundingBox())!.width).toBeLessThanOrEqual(160);
    if (!isMobile) {
      const insights = (await page.locator(".positional-insights").boundingBox())!;
      expect(notation.x).toBeGreaterThan(compact.x + compact.width);
      expect(notation.y).toBeCloseTo(initial.y, 0);
      expect(notation.y + notation.height).toBeCloseTo(initial.y + initial.height, 0);
      expect(insights.y + insights.height).toBeCloseTo(initial.y + initial.height, 0);
    } else if (count === 1 || side.width > (count === 2 ? 355 : 475)) {
      expect(notation.x).toBeGreaterThan(compact.x + compact.width);
      expect(notation.y).toBeCloseTo(compact.y, 0);
    }
    expect((await board.boundingBox())!.width).toBe(initial.width);
  }
  // Tapping the line selector can scroll the mobile viewport.
  const current = (await board.boundingBox())!;
  const notation = (await page.locator(".analysis-notation").boundingBox())!;
  if (isMobile) expect(notation.y).toBeGreaterThan(current.y + current.height);
  else expect(notation.x).toBeGreaterThan(current.x + current.width);
});
