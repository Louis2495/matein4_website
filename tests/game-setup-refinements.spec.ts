import { test, expect } from "@playwright/test";

test("picked-up pieces center on the pointer immediately and drop on the square under their center", async ({
  page,
}) => {
  await page.goto("/#analysis");
  const board = page.getByRole("group", { name: "Chessboard", exact: true });
  const from = (await board
    .getByRole("button", { name: /^e2,/ })
    .boundingBox())!;
  const destination = board.getByRole("button", { name: /^e4,/ });
  const x = from.x + 2,
    y = from.y + 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const picked = (await page.locator(".drag-piece").boundingBox())!;
  expect(Math.abs(picked.x + picked.width / 2 - x)).toBeLessThan(1);
  expect(Math.abs(picked.y + picked.height / 2 - y)).toBeLessThan(1);
  // Release off-center with more than half of the dragged piece over e4.
  const to = (await destination.boundingBox())!;
  await page.mouse.move(to.x + to.width * .85, to.y + to.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(page.locator(".notation-table")).toContainText("e4");
});

test("game setup offers two strength choices, defaults to rated and keeps resume actions in their containers", async ({
  page,
}) => {
  await page.goto("/#play");await page.getByRole("button",{name:"Computer",exact:true}).click();
  await expect(page.getByRole("button", { name: "Game options", exact: true })).toHaveCount(0);
  await expect(page.locator(".opponent-choices input")).toHaveCount(2);
  await expect(page.getByLabel("Current rating")).toBeChecked();
  const ratingMode = page.getByRole("group", { name: "Rating mode" });
  const rated = ratingMode.getByRole("button", { name: "Rated", exact: true });
  const unrated = ratingMode.getByRole("button", { name: "Unrated", exact: true });
  await expect(rated).toHaveAttribute("aria-pressed", "true");
  await unrated.click();
  await expect(unrated).toHaveAttribute("aria-pressed", "true");
  await rated.click();
  await expect(
    page.getByText(/Adaptive|Play the Developer|Rated locally/),
  ).toHaveCount(0);
  const options = (await page.locator(".game-settings-card").boundingBox())!;
  expect(options.width).toBeLessThanOrEqual(540);
  await expect(page.getByRole("combobox", { name: "Request an opening" })).toHaveCount(0);
  await page.getByLabel("Custom", { exact: true }).check();
  await page.getByLabel("Rating", { exact: true }).fill("1500");
  const random = page.getByRole("group", { name: "Your color" }).getByRole("button", { name: "Random", exact: true });
  await random.click();
  await expect(random).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => { Math.random = () => 0.9; });
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("novachess-library-v2") || "{}")
            .activeGame?.rated,
      ),
    )
    .toBe(true);
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("novachess-library-v2") || "{}").activeGame?.human,
  )).toBe("b");
  await page.goto("/#home");
  for (const route of ["home", "play"]) {
    await page.goto("/#" + route);
    if(route === "play")await page.getByRole("button",{name:"Computer",exact:true}).click();
    const resume = page.getByRole("button", {
      name: "Resume saved game",
      exact: true,
    });
    await expect(resume).toBeVisible();
    const section = page.locator(route === "home" ? ".home-start" : ".new-game-section");
    await expect(section).toHaveCSS("background-image", "none");
    const r = (await resume.boundingBox())!,
      s = (await (route === "home" ? page.locator(".home-actions") : section).boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(s.x);
    expect(r.x + r.width).toBeLessThanOrEqual(s.x + s.width + 1);
    expect(r.height).toBeGreaterThanOrEqual(32);
  }
});

test("desktop meme follows the puzzle, and Analysis starts at a screen-friendly board size", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Desktop layout only.");
 await page.addInitScript(() => localStorage.setItem('novachess-appearance-v2', JSON.stringify({showMemes:true})));

  await page.goto("/");
  await page
    .locator(".daily-meme-image")
    .evaluate((image: HTMLImageElement) => image.decode());
  const puzzle = (await page.locator(".daily-position").boundingBox())!,
    meme = (await page.locator(".daily-meme").boundingBox())!;
  expect(meme.y).toBeGreaterThan(puzzle.y + puzzle.height);
  await expect(page.locator('.daily-meme-image')).toHaveCSS('object-fit','contain');
  await expect(page.locator('.daily-meme-image')).toBeVisible();
  await page.goto("/#analysis");
  const board = (await page.locator(".analysis-layout .board").boundingBox())!;
  const panels = (await page
    .locator(".analysis-layout .side-panels")
    .boundingBox())!;
  expect(board.width).toBeGreaterThan(600);
  expect(board.y + board.height).toBeLessThan((await page.viewportSize())!.height - 50);
  expect(panels.width).toBeGreaterThan(280);
});
