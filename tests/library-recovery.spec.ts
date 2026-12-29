import { test, expect } from "@playwright/test";
import { Chess } from "chess.js";

for (const finished of [true, false]) {
  test(`Removing a ${finished ? "finished" : "resumable"} game clears the matching Play entry`, async ({page}) => {
    const board = new Chess(), initial = board.fen();
    board.move("e4");
    const game = {id:"current", title:"Current", created:Date.now(), initial, variant:"chess",
      moves:["e2e4"], notation:["e4"], positions:[initial, board.fen()], result:finished ? "1-0" : "*",
      human:"w", folder:"Games", kind:"game", origin:"novachess"};
    await page.addInitScript(game => {
      if (localStorage.getItem("seeded")) return;
      localStorage.setItem("seeded", "yes");
      localStorage.setItem("novachess-library-v2",JSON.stringify({
        activeGame:game, games:[{...game,id:"other",title:"Other",result:"0-1"}, ...(game.result === "*" ? [] : [game])],
      }));
    },game);
    await page.goto("/#library");
    const remove = page.getByRole("button",{name:"Delete Current",exact:true});
    await remove.click();
    if (!finished) {
      await page.getByRole("button",{name:"Cancel",exact:true}).click();
      await remove.click();
      await page.getByRole("button",{name:"Delete game",exact:true}).click();
    }
    await expect(remove).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("novachess-library-v2")!).activeGame)).toBeNull();
    await page.reload();
    await expect(page.locator(".saved-game-card")).toHaveCount(1);
    await expect(page.locator(".saved-game-card")).toContainText("Other");
  });
}
