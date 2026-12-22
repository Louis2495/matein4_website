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
  await expect(page.locator(".lesson-next")).toContainText("0 / 26");
  const next = page.getByRole("group", { name: "Lesson playback" }).getByRole("button", { name: "Next", exact: true });
  for (let ply = 0; ply < 52; ply++) await next.click();
  await expect(page.locator(".lesson-next")).toContainText("26 / 26");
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
  await expect(page.locator(".lesson-next")).toContainText("1 / 30");
  await expect(page.locator(".lesson-next")).toContainText("Next: Nf3");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download line PGN" }).click();
  const pgn = await readFile((await (await download).path())!, "utf8");
  const board = new Chess();
  board.loadPgn(pgn);
  expect(board.history()).toHaveLength(60);
  expect(pgn).toContain("The d5 square and the timing");

  await page.getByRole("button", { name: "Analyze position", exact: true }).click();
  await expect(page).toHaveURL(/#analysis\/fen/);
  await expect(page.getByRole("heading", { name: "Positional insights" })).toBeVisible();
  await expect(page.locator(".positional-insights button")).toHaveCount(0);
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
