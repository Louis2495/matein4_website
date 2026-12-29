import { test, expect } from "@playwright/test";
const square = (page: any, s: string) =>
  page
    .getByRole("group", { name: "Chessboard", exact: true })
    .first()
    .getByRole("button", { name: new RegExp("^" + s + ",") });
test("analysis starts with open notation and three adjustable engine lines, names only when saving, and aligns navigation beneath the board", async ({
  page,
}) => {
  await page.goto("/#analysis");
  await expect(
    page.getByRole("button", { name: "Notation", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".notation-toggle svg")).toHaveCount(0);
  const empty = page.getByText("No moves yet", {exact:true});
  await expect(empty).toBeVisible();
  const tools = page.locator(".analysis-tools-menu");
  const arrow = tools.getByRole("switch", {name:"Engine arrow"});
  const styles = () => tools.locator("button").evaluateAll(buttons => buttons.map(button => {
    const s = getComputedStyle(button);
    return [s.border, s.outlineStyle, s.boxShadow, s.borderRadius, s.height, s.width, s.backgroundColor];
  }));
  const insights = tools.getByRole("switch", {name:"Positional insights"});
  await expect(insights).not.toBeChecked();
  await expect(page.locator(".positional-insights")).toHaveCount(0);
  await insights.click();
  await page.mouse.move(0,0);
  await expect(insights).toBeChecked();
  const off = await styles();
  expect(off[4]).toEqual(off[5]);
  await arrow.click();
  await page.mouse.move(0,0);
  await expect.poll(async () => {
    const on = await styles();
    return on[4];
  }).toEqual(off[3]);
  await arrow.click();
  await tools.getByRole("switch", {name:"Positional insights"}).focus();
  await page.keyboard.press("Tab");
  await expect(arrow).toBeFocused();
  await expect(page.getByLabel("Game notation", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Study name", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Number of engine lines" }).getByRole("button", {name:"3", exact:true})).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".review-variations li")).toHaveCount(3);
  await page.getByRole("group", { name: "Number of engine lines" }).getByRole("button", {name:"2", exact:true}).click();
  await expect(page.locator(".review-variations li")).toHaveCount(2);
  const board = (await page.locator(".analysis-layout .board").boundingBox())!,
    bar = (await page.locator(".analysis-navigation").boundingBox())!;
  expect(Math.abs(board.width - bar.width)).toBeLessThan(1);
  expect(Math.abs(board.x - bar.x)).toBeLessThan(1);
  const desktop = page.viewportSize()!.width > 1000;
  expect(bar.y - board.y - board.height).toBeCloseTo((desktop ? 34 : 40) - 0.4 * 96 / 2.54, 0);
  const notation = (await page.locator(".analysis-notation").boundingBox())!;
  if (desktop) {
    const tools = (await page.locator(".analysis-tools-menu").boundingBox())!;
    expect(tools.y).toBeCloseTo(notation.y, 0);
  }
  const number = (await page.locator(".notation-table > div > span").first().boundingBox())!;
  expect(number.x - notation.x).toBeLessThanOrEqual(1);
  const cards = await page.locator('.analysis-layout > .side-panels > .card').evaluateAll(elements => elements.map(element => element.className));
  expect(cards[0]).toContain('engine-top-lines');
  expect(cards[2]).toContain('positional-insights');
  expect(cards[1]).toContain('analysis-notation');
  await square(page, "e2").click();
  await square(page, "e4").click();
  await expect(empty).toHaveCount(0);
  await page.getByRole("button", { name: "Notation", exact: true }).click();
  await expect(page.getByLabel("Game notation", { exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Notation", exact: true }).click();
  await expect(page.getByLabel("Game notation", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Game notation", { exact: true })).toContainText(
    "e4",
  );
  await page.getByRole("button", { name: "Save study", exact: true }).click();
  await page.getByLabel("Study name", { exact: true }).fill("My study");
  await page
    .getByRole("dialog", { name: "Save study" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByRole("dialog", { name: "Save study" })).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("novachess-library-v2") || "{}")
          .games[0].title,
    ),
  ).toBe("My study");
});
test("right click cancels a held piece without moving or marking, and a different piece can be grabbed immediately", async ({
  page,
}) => {
  await page.goto("/#analysis");
  const a = (await square(page, "e2").boundingBox())!,
    b = (await square(page, "e4").boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator(".drag-piece")).toBeVisible();
  await page.mouse.move((await page.viewportSize())!.width - 3, 3);
  await page.mouse.down({ button: "right" });
  await expect(page.locator(".drag-piece")).toHaveCount(0);
  await page.mouse.up({ button: "right" });
  await expect(page.locator(".drag-piece")).toHaveCount(0);
  await page.mouse.up();
  await expect(square(page, "e2")).toHaveAttribute(
    "aria-label",
    "e2, white pawn",
  );
  await expect(
    page.locator(".board-square[data-annotation],.board-marks line,.board-marks polyline"),
  ).toHaveCount(0);
  const c = (await square(page, "d2").boundingBox())!,
    d = (await square(page, "d4").boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
  await page.mouse.up();
  await expect(square(page, "d4")).toHaveAttribute(
    "aria-label",
    "d4, white pawn",
  );
});
test("knight annotations turn at a right angle and Library has no repertoire section", async ({
  page,
}) => {
  await page.goto("/#analysis");
  const a = (await square(page, "g1").boundingBox())!,
    b = (await square(page, "f3").boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.up({ button: "right" });
  const arrow = page.locator(".board-marks polyline");
  await expect(arrow).toHaveCount(1);
  const points = (await arrow.getAttribute("points"))!
    .split(" ")
    .map((p) => p.split(",").map(Number));
  expect(points).toHaveLength(3);
  expect(
    points[0][0] === points[1][0] || points[0][1] === points[1][1],
  ).toBeTruthy();
  expect(
    points[1][0] === points[2][0] || points[1][1] === points[2][1],
  ).toBeTruthy();
  await page.goto("/#library");
  await page
    .getByRole("group", { name: "Library sections" })
    .getByRole("button", { name: "Studies", exact: true })
    .click();
  await expect(
    page.getByText(/0 lines · 0 due|No saved lines|Opening repertoire/),
  ).toHaveCount(0);
});

test("left press anywhere clears all drawn annotations without consuming the move", async ({ page }) => {
  await page.goto("/#analysis");
  const board = page.locator(".analysis-layout .board");
  const arrows = board.locator(".board-marks g");
  const marks = board.locator("[data-annotation]");
  const center = async (name: string) => {
    const box = (await square(page, name).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  for (const target of ["d4", "e7", "e2"]) {
    await square(page, "d4").click({ button: "right" });
    await square(page, "e2").click({ button: "right", modifiers: ["Shift"] });
    for (const [from, to] of [["e2", "e4"], ["g1", "f3"]]) {
      const start = await center(from);
      const end = await center(to);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(end.x, end.y, { steps: 3 });
      await page.mouse.up({ button: "right" });
    }
    await expect(arrows).toHaveCount(2);
    await expect(marks).toHaveCount(2);
    const point = await center(target);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await expect(arrows).toHaveCount(0);
    await expect(marks).toHaveCount(0);
    await page.mouse.up();
  }
  await expect(square(page, "e2")).toHaveAttribute("aria-pressed", "true");
  await square(page, "e4").click();
  await expect(page.getByLabel("Game notation", { exact: true })).toContainText("e4");
});

test("computer play draws knight arrows straight and omits the thinking message", async ({page}) => {
  await page.goto("/#play");
  await page.getByRole("button",{name:"Computer",exact:true}).click();
  await page.getByRole("group",{name:"Your color"}).getByRole("button",{name:"White",exact:true}).click();
  await page.getByRole("button",{name:"Start game",exact:true}).click();
  const a = (await square(page,"g1").boundingBox())!;
  const b = (await square(page,"f3").boundingBox())!;
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
  await page.mouse.down({button:"right"});
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.up({button:"right"});
  await expect(page.locator(".play-match .board-marks line")).toHaveCount(1);
  await expect(page.locator(".play-match .board-marks polyline")).toHaveCount(0);
  await square(page,"g1").click();
  await square(page,"f3").click();
  await expect(page.locator(".game-message")).not.toContainText("Opponent is thinking");
});

test("Analysis resets a move-nine link, retains normal notation and remembers insights", async ({page}) => {
  await page.goto("/#analysis/" + encodeURIComponent("fen:7k/P7/8/8/8/8/8/7K w - - 0 9"));
  await expect(square(page, "a7")).toHaveAttribute("aria-label", "a7, white pawn");
  const tools = page.locator(".analysis-tools-menu");
  const reset = tools.getByRole("button", {name:"Reset"});
  const insights = tools.getByRole("switch", {name:"Positional insights"});
  await expect(insights).not.toBeChecked();
  await expect(page.locator(".positional-insights")).toHaveCount(0);
  await insights.click();
  await expect(insights).toBeChecked();
  await page.reload();
  await expect(insights).toBeChecked();
  await insights.click();
  await expect(page.locator(".positional-insights")).toHaveCount(0);
  await reset.click();
  await expect(page).toHaveURL(/#analysis$/);
  await expect(square(page, "a7")).toHaveAttribute("aria-label", "a7, black pawn");
  await square(page,"e2").click();
  await square(page,"e4").click();
  await reset.click();
  await page.reload();
  await expect(insights).not.toBeChecked();
  await expect(square(page,"e2")).toHaveAttribute("aria-label","e2, white pawn");
  await expect(page.locator(".notation-table")).toContainText("e4");
  await insights.click();
  await expect(page.locator(".positional-insights")).toBeVisible();
  await tools.getByRole("button", {name:"Share position"}).click();
  await expect(page.locator(".share-grid button")).toHaveCount(6);
  await expect(page.locator('[role="dialog"] textarea')).toHaveCount(0);
});
