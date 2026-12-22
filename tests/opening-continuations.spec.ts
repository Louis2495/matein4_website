import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { Chess } from "chess.js";

test("the Sicilian family offers advanced continuations and plays through the full main line", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/#learn/lessons");
  await page.getByRole("button", {name:"Browse openings", exact:true}).click();
  await page.getByLabel("Opening family", { exact: true }).selectOption("Sicilian Defense");
  const family = page.getByRole("region", { name: "Sicilian Defense", exact: true });
  const main = family.getByRole("button", { name: /Advanced main continuation/ });
  await expect(main).toContainText("26 moves");
  expect(await family.getByRole("button", { name: /Advanced sideline/ }).count()).toBeGreaterThanOrEqual(2);
  await main.click();
  await expect(page.locator(".lesson-next")).toHaveText("Next: e4");
  const pgn = page.getByRole("region", { name: "Opening PGN" });
  await expect(pgn).toContainText("26.");
  await expect(pgn).toContainText("(");
  const fullLine = await pgn.innerText();
  const next = page.getByRole("group", { name: "Lesson playback" }).getByRole("button", { name: "Next", exact: true });
  for (let ply = 0; ply < 52; ply++) await next.click();
  expect(await pgn.innerText()).toBe(fullLine);
  await expect(page.locator(".lesson-next")).toContainText("Line complete");
  await expect(next).toBeDisabled();
});

test("position search opens a preparation line at the matching position", async ({ page }) => {
  await page.goto("/#learn/lessons");
  await page.getByRole("button", { name: "Browse openings", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Browse openings" });
  const field = dialog.getByRole("textbox", { name: "Find by position" });
  await field.fill("not a position");
  await dialog.getByRole("button", { name: "Find lines", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter a valid FEN or a legal move sequence.");

  // After 1.e4 c5. The counters differ from those in the stored opening.
  await field.fill("rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 11 20");
  await dialog.getByRole("textbox", { name: "Search openings" }).fill("Najdorf, English Attack");
  await dialog.getByRole("button", { name: "Find lines", exact: true }).click();
  const result = dialog.getByRole("button", { name: /Najdorf, English Attack.*Next: Nf3/ });
  await expect(result).toBeVisible({ timeout: 15000 });
  await dialog.getByLabel("Next move", { exact: true }).selectOption("Nf3");
  await expect(dialog.getByRole("region", { name: "Next: Nf3" })).toContainText("58 plies to study");
  await field.fill("1.e4 c5");
  await dialog.getByRole("button", { name: "Find lines", exact: true }).click();
  await expect(result).toBeVisible({ timeout: 15000 });
  await result.click();
  await expect(page.locator(".lesson-next")).toContainText("Next: Nf3");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download line PGN" }).click();
  const pgn = await readFile((await (await download).path())!, "utf8");
  const board = new Chess();
  board.loadPgn(pgn);
  expect(board.history()).toHaveLength(60);
  expect(pgn).toContain("The d5 square and the timing");

  await expect(page.getByRole("button", { name: "Analyze position" })).toHaveCount(0);
  const tabs = page.getByRole("group", { name: "Lesson notes sections" });
  await expect(tabs.getByRole("button")).toHaveCount(5);
  expect(await tabs.getByRole("button").evaluateAll(nodes =>
    new Set(nodes.map(n => n.getBoundingClientRect().top)).size)).toBe(1);
});

test("endgame demonstrations can be paused and inspected at an annotated checkpoint", async ({ page, isMobile }) => {
  await page.goto("/#learn/endgames");
  if (isMobile) await page.getByLabel("Position", { exact: true }).selectOption("saavedra-study");
  else await page.getByRole("button", { name: /Saavedra study/ }).click();
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  const position = page.getByRole("slider", { name: /Demo position/ });
  await position.fill("11");
  await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
  await expect(page.locator(".endgame-demo-note")).toContainText("c8=R");
  await expect(position).toHaveValue("11");
});

test("updated pawn lessons show the outside passer and reply with h2 in the race", async ({ page, isMobile }) => {
  await page.goto("/#learn/endgames");
  const picker = page.getByLabel("Position", { exact: true });
  await expect(picker.locator("option")).toHaveCount(18);
  await expect(picker.locator('option[value="promotion"],option[value="bishop-pawn"]')).toHaveCount(0);
  if (isMobile) await picker.selectOption("outside-passer");
  else await page.getByRole("button", { name: /The outside passer/ }).click();
  const square = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(square("c2, white king")).toBeVisible();
  await expect(square("a4, white pawn")).toBeVisible();
  await expect(square("f5, black king")).toBeVisible();
  if (isMobile) await picker.selectOption("pawn-race");
  else await page.getByRole("button", { name: /The pawn race/ }).click();
  await square("a6, white pawn").click();
  await square("a7, empty").click();
  await expect(square("h2, black pawn")).toBeVisible();
  await expect(square("h6, black king")).toBeVisible();
});

test("opening training keeps both colors, branching PGN and notes together", async ({ page }) => {
  await page.goto("/#learn/train");
  const sides = page.getByRole("group", { name: "Train as" });
  await expect(sides.getByRole("button")).toHaveText(["White", "Black"]);
  await expect(page.locator(".lesson-next, .lesson-practice-tools")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Analyze position" })).toHaveCount(0);
  const heading = page.locator(".lesson-board-area .card-heading");
  await expect(heading.getByRole("button")).toHaveCount(3);
  for (const [index, label] of ["Save to repertoire", "Download line PGN", "Browse openings"].entries()) {
    await expect(heading.getByRole("button").nth(index)).toHaveAccessibleName(label);
  }
  const pgn = page.getByRole("region", { name: "Opening PGN" }).locator("div");
  await expect(pgn).toContainText("1. e4 e5");
  await expect(pgn).toContainText("(");
  const original = await pgn.innerText();
  await page.getByLabel("Lesson variation", { exact: true }).selectOption("1");
  await expect(pgn).not.toHaveText(original);
  await expect(pgn).toContainText("(");
  await sides.getByRole("button", { name: "Black" }).click();
  await expect(sides.getByRole("button", { name: "Black" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".opening-study h3")).toContainText("1. e4");
  await sides.getByRole("button", { name: "White" }).click();
  await expect(page.locator(".opening-study h3")).toHaveCount(0);
  const tabs = page.getByRole("group", { name: "Lesson notes sections" });
  await expect(tabs.getByRole("button")).toHaveText(["Study", "Plan", "Structure", "Decisions", "Review"]);
  expect(await tabs.getByRole("button").evaluateAll(nodes => new Set(nodes.map(n => n.getBoundingClientRect().top)).size)).toBe(1);
  await tabs.getByRole("button", { name: "Plan" }).click();
  await expect(page.getByText("White’s plan")).toBeVisible();
});

test("opening lessons keep the branching line visible through hints and navigation", async ({ page }) => {
  await page.goto("/#learn/lessons");
  const pgn = page.getByRole("region", { name: "Opening PGN" });
  await expect(pgn).toContainText("(");
  const initial = await pgn.innerText();
  const bar = page.getByRole("group", { name: "Lesson playback" });
  const buttons = bar.getByRole("button");
  await expect(buttons.first()).toHaveAccessibleName("Back");
  await expect(buttons.first()).toHaveText("");
  await expect(buttons.nth(2)).toHaveAccessibleName("Hint");
  await expect(buttons.last()).toHaveAccessibleName("Restart lesson");
  await buttons.nth(2).click();
  await expect(page.locator(".lesson-desk [role=status]")).toBeVisible();
  await bar.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".lesson-next")).toHaveText("Next: e5");
  expect(await pgn.innerText()).toBe(initial);
  await buttons.last().click();
  await expect(page.locator(".lesson-next")).toHaveText("Next: e4");
  await page.getByLabel("Lesson variation").selectOption("1");
  await expect(pgn).not.toHaveText(initial);
  await expect(pgn).toContainText("(");
  await page.getByRole("button", { name: "Plan", exact:true }).click();
  await expect(pgn).toBeVisible();
});
