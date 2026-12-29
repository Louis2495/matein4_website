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

test("Sharing an imported game preserves its players, ratings and result", async ({page}) => {
  const board = new Chess(), initial = board.fen();
  board.move("e4");
  const game = {id:"imported", title:"Cup", created:Date.now(), initial, variant:"chess",
    moves:["e2e4"], notation:["e4"], positions:[initial, board.fen()], result:"1-0",
    whiteName:"Alice",blackName:"Bob",humanRating:1560,opponentRating:1700,
    human:"w",folder:"Games",kind:"game",origin:"archive"};
  await page.addInitScript(game => localStorage.setItem("novachess-library-v2",
    JSON.stringify({games:[game]})),game);
  await page.goto("/#library/imported");
  await page.getByRole("button",{name:"See Game",exact:true}).click();
  await page.getByRole("button",{name:"Share",exact:true}).click();
  const file = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download PGN",exact:true}).click();
  const {readFile} = await import("node:fs/promises");
  const copy = new Chess();
  copy.loadPgn(await readFile(await (await file).path(),"utf8"));
  expect(copy.getHeaders()).toMatchObject({White:"Alice",Black:"Bob",WhiteElo:"1560",BlackElo:"1700",Result:"1-0"});
  expect(copy.history()).toEqual(["e4"]);
});

test("A damaged move list leaves the rest of the Library accessible", async ({page})=>{
  const broken = {id:"broken", title:"Broken game", created:Date.now(), initial:new Chess().fen(),
    variant:"chess",moves:["a1a8"],result:"1-0",human:"w",kind:"game",origin:"novachess"};
  await page.addInitScript(game=>localStorage.setItem("novachess-library-v2",
    JSON.stringify({games:[game]})),broken);
  await page.goto("/#library/broken");
  await expect(page.getByRole("alert")).toContainText("incomplete or invalid moves");
  await page.getByRole("button",{name:"Back to Library"}).click();
  await expect(page.locator(".saved-game-card")).toContainText("Broken game");
});

test("Incomplete records leave the Library usable and recover a saved analysis from moves", async ({page}) => {
  const initial = new Chess().fen();
  await page.addInitScript(initial => localStorage.setItem("novachess-library-v2",JSON.stringify({
    games:[{id:"partial",title:"Partial game",variant:"chess",initial,kind:"game"}],
    analysis:{id:"analysis",variant:"chess",initial,moves:["e2e4"]},
  })),initial);
  await page.goto("/#library");
  await expect(page.locator(".saved-game-card")).toContainText("Moves unavailable");
  await page.goto("/#analysis");
  await expect(page.locator(".analysis-layout")).toBeVisible();
  await expect(page.getByLabel("Game notation",{exact:true})).toContainText("e4");
});

test("Invalid saved position offers recovery without overwriting it automatically",async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem("novachess-library-v2", JSON.stringify({
    analysis:{id:"analysis",variant:"chess",initial:"invalid",positions:["invalid"],moves:[],notation:[]},
  })));
  await page.goto("/#analysis");
  await expect(page.getByRole("alert")).toContainText("invalid position");
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("novachess-library-v2")!).analysis.initial)).toBe("invalid");
  await page.getByRole("button",{name:"Start new analysis"}).click();
  await expect(page.locator(".analysis-layout")).toBeVisible();
});
