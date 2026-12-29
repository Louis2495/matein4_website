import { expect, test } from "@playwright/test";
import { Chess } from "chess.js";

test("Stockfish finds mate for either color and Analysis recognizes the final board", async ({page}) => {
  for (const [moves, answer, score] of [
    ["f3 e5 g4", "Qh4#", "M-1"],
    ["e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1", "Bxf7+", "M2"],
    ["e4 e5 Bc4 Nc6 Qh5 Nf6", "Qxf7#", "M1"],
  ]) {
    const board = new Chess();
    for (const move of moves.split(" ")) board.move(move);
    const open = () => page.goto("/#analysis/" + encodeURIComponent("fen:" + board.fen()));
    await open();
    const readout = page.locator(".evaluation-readout");
    await expect(readout).toHaveText(score, {timeout:10000});
    await expect(page.locator(".review-candidate b").first()).toHaveText(answer);
    board.move(answer);
    if (score === "M2") { board.move("Ke7"); board.move("Nd5#"); }
    await open();
    await expect(readout).toHaveText("Mate");
  }
  await page.goto("/#analysis/" + encodeURIComponent("fen:7k/5K2/6Q1/8/8/8/8/8 b - - 0 1"));
  await expect(page.locator(".evaluation-readout")).toHaveText("Draw");
});

test("the bar holds its height while the score waits for a reliable evaluation", async ({page}) => {
  await page.route("**/engine/stockfish-19-lite-single.js", route => route.fulfill({
    contentType:"application/javascript",
    body:`let black = false;
    onmessage=({data})=>{
      if(data==='uci') postMessage('uciok');
      if(data==='isready') postMessage('readyok');
      if(data.startsWith('position fen')) black=data.includes(' b ');
      if(data.startsWith('go ')) {
        postMessage(black ? 'info depth 6 score cp 900 pv e7e5' : 'info depth 15 score cp 125 pv e2e4');
        if (black) {
          setTimeout(() => postMessage('info depth 12 score cp 0 pv e7e5'), 250);
          setTimeout(() => postMessage('info depth 15 score cp 100 pv e7e5'), 1100);
        }
      }
    };`
  }));
  await page.goto("/#analysis");
  const score = page.locator(".evaluation-readout");
  await expect(score).toHaveText("+1.25");
  const fill = page.locator(".analysis-layout .eval-meter > div");
  const height = () => fill.evaluate(el => parseFloat(el.style.height));
  const previous = await height();
  expect(previous).toBeGreaterThan(50);
  for (const sq of ["e2","e4"]) await page.locator(`.analysis-layout .board [aria-label^="${sq},"]`).click();
  await expect(page.locator(".analysis-engine-label")).toContainText("Depth 12");
  // Observe the first settling interval with a temporary neutral line.
  await page.waitForTimeout(450);
  await expect(score).toHaveText("—");
  expect(await height()).toBe(previous);
  await expect(score).toHaveText("-1.00");
  expect(await height()).toBeLessThan(50);
});
