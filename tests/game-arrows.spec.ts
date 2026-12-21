import { test, expect } from "@playwright/test";
import { Chess } from "chess.js";

test("arrow keys browse a computer game without undoing moves or playing from history", async ({page}) => {
  const board = new Chess(), initial = board.fen();
  board.move("e4");
  const afterWhite = board.fen();
  board.move("e5");
  const game = {id:"browse", title:"Game", kind:"game", variant:"chess", initial,
    positions:[initial,afterWhite,board.fen()], moves:["e2e4","e7e5"], notation:["e4","e5"],
    result:"*", human:"w", folder:"Games", created:Date.now()};
  await page.addInitScript(activeGame => localStorage.setItem("novachess-library-v2", JSON.stringify({activeGame})), game);
  await page.goto("/#play/resume");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /m4-favicon\.png$/);
  const square = (name:string) => page.getByRole("button", {name, exact:true});
  await square("e5, black pawn").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(square("e7, black pawn")).toBeVisible();
  await expect(square("e4, white pawn")).toBeDisabled();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(square("e2, white pawn")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(square("e4, white pawn")).toBeVisible();
  await expect(square("e7, black pawn")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(square("e5, black pawn")).toBeVisible();
  await expect(square("g1, white knight")).toBeEnabled();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("novachess-library-v2")!).activeGame.moves)).toEqual(game.moves);
});

test("analysis arrows step through moves after clicking the board and respect resize controls", async ({page}) => {
  await page.goto("/#analysis");
  const pawn = page.getByRole("button",{name:"e2, white pawn",exact:true});
  await pawn.click();
  const moved = page.getByRole("button",{name:"e4, white pawn",exact:true});
  await page.getByRole("button",{name:"e4, empty",exact:true}).click();
  await moved.press("ArrowLeft");
  await expect(pawn).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(moved).toBeVisible();
  await page.getByRole("slider",{name:"Resize board"}).press("ArrowLeft");
  await expect(moved).toBeVisible();
});
