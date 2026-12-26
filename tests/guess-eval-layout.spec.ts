import {test,expect} from '@playwright/test';
test('Guess the eval aligns the board and panel with a wider gap and equal outer margins',async({page})=>{
 for(const width of [1440,1024]){
  await page.setViewportSize({width,height:1000});await page.goto('/#puzzles/eval');
  const board=page.locator('.guess-eval-layout .board');await expect(board).toBeVisible();
  const check=async()=>{
   const b=(await board.boundingBox())!,panel=(await page.locator('.eval-game-panel').boundingBox())!,sidebar=(await page.locator('.sidebar').boundingBox())!,right=await page.evaluate(()=>document.body.getBoundingClientRect().right);
   return {top:Math.abs(b.y-panel.y),gap:panel.x-b.x-b.width,margins:Math.abs((b.x-sidebar.x-sidebar.width)-(right-panel.x-panel.width))};
  };
  await expect.poll(async()=>(await check()).top).toBeLessThan(2);
  expect((await check()).gap).toBeGreaterThanOrEqual(39);await expect.poll(async()=>(await check()).margins).toBeLessThan(2);
  const resize=page.getByRole('slider',{name:'Resize board',exact:true});await resize.focus();await resize.press('ArrowLeft');await resize.press('ArrowLeft');
  await expect.poll(async()=>(await check()).margins).toBeLessThan(2);
 }
});

test("friends can play custom rounds without revealing the first guess", async ({page}) => {
  await page.goto("/#puzzles/eval");
  const click = (name:string) => page.getByRole("button",{name, exact:true}).click();
  await expect(page.locator(".eval-turn")).toHaveText(/(White|Black) to move/);
  await click("Play a friend");
  await click("10");
  await expect(page.getByRole("button",{name:"10",exact:true})).toHaveAttribute("aria-pressed","true");
  await click("Custom");
  await page.getByLabel("Number of rounds").fill("2");
  await click("Play on this device");
  for (let i=1;i<=2;i++) {
    await expect(page.getByText(`Round ${i} / 2`,{exact:true})).toBeVisible();
    await page.getByLabel("Your evaluation").fill("-2");
    await click("Lock in");
    await click("Pass to Player 2");
    await expect(page.getByLabel("Your evaluation")).toHaveValue("");
    await expect(page.locator(".eval-result")).toHaveCount(0);
    await page.getByRole("slider",{name:"Evaluation slider"}).fill("-2");
    await click("Lock in");
    await expect(page.locator(".eval-result")).toContainText("Evaluation");
    if(i===1) await click("Next position");
  }
  await expect(page.locator(".eval-result")).toContainText("Draw");
  await click("Done");
  await expect(page.locator(".game-score-row")).toContainText("Round 1 / 5");
});

test("mate positions are skipped and post-round analysis leaves the score intact", async ({page})=>{
  await page.addInitScript(()=>{Math.random=()=>0.01;});
  const mate = "7k/8/5KQ1/8/8/8/8/8 w - - 0 1";
  await page.route("**/data/puzzles.json",r=>r.fulfill({json:[
    {fen:mate,themes:["mateIn1"]},
    {fen:mate,themes:[]},
    {fen:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",themes:[]}
  ]}));
  await page.goto("/#puzzles/eval");
  const square=(name:string)=>page.locator(`.board-square[aria-label^="${name},"]`);
  await expect(square("e2")).toHaveAttribute("aria-label","e2, white pawn",{timeout:20000});
  await expect(page.locator(".eval-analysis")).toHaveCount(0);
  await expect(page.locator(".eval-guess-scale span")).toHaveText(["−15","0","+15"]);
  await page.getByLabel("Your evaluation").fill("0");
  await page.getByRole("button",{name:"Lock in"}).click();
  for (const column of [2,3]) await expect(page.locator(`.eval-line-table tbody td:nth-child(${column}):not(:empty)`)).toHaveCount(4);
  await expect(page.locator(".eval-stats dd").last()).toHaveText(/^\+\d+$/);
  await expect(page.getByText(/^Best:/)).toHaveCount(0);
  const score=await page.locator(".game-score-row").innerText();
  const table = page.getByRole("table",{name:"Top line"});
  const original = await table.innerText();
  await expect(page.locator(".eval-result")).not.toContainText("Stockfish");
  await expect(page.getByRole("button",{name:"Undo move"})).toHaveCount(0);
  await square("e2").click();
  await square("e4").click();
  await expect(square("e4")).toHaveAttribute("aria-label","e4, white pawn");
  expect(await table.innerText()).toBe(original);
  await expect(page.locator(".eval-analysis b")).toHaveText(/Top line [+-]/);
  const after = await table.innerText();
  expect(after).not.toBe(original);
  await square("e7").click();
  await square("e5").click();
  expect(await table.innerText()).toBe(after);
  await square("e5").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(square("e7")).toHaveAttribute("aria-label","e7, black pawn");
  await page.keyboard.press("ArrowLeft");
  await expect(square("e2")).toHaveAttribute("aria-label","e2, white pawn");
  await page.keyboard.press("ArrowRight");
  await expect(square("e4")).toHaveAttribute("aria-label","e4, white pawn");
  await page.keyboard.press("ArrowRight");
  await expect(square("e5")).toHaveAttribute("aria-label","e5, black pawn");
  await page.keyboard.press("ArrowLeft");
  await square("c7").click();
  await square("c5").click();
  const history = page.getByRole("table",{name:"Analysis notation"});
  await expect(history.locator("button")).toHaveText(["e4","e5","1... c5"]);
  await page.getByRole("button",{name:"Reset board"}).click();
  await expect(history.locator("button")).toHaveText(["e4","e5","1... c5"]);
  expect(await table.innerText()).toBe(original);
  await expect(square("e2")).toHaveAttribute("aria-label","e2, white pawn");
  expect(await page.locator(".game-score-row").innerText()).toBe(score);
});

test("best score appears only after five rounds and Black starts in its own column", async ({page})=>{
  test.setTimeout(70000);
  await page.route("**/data/puzzles.json",r=>r.fulfill({json:[{
    fen:"rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 12",themes:[]
  }]}));
  await page.goto("/#puzzles/eval");
  const best=page.getByText(/^Best:/);
  for(let i=1;i<=5;i++){
    await page.getByLabel("Your evaluation").fill("0");
    await expect(best).toHaveCount(0);
    await page.getByRole("button",{name:"Lock in"}).click();
    const table=page.getByRole("table",{name:"Top line"});
    await expect(table.locator("thead th")).toHaveText(["#","White","Black"]);
    await expect(table.locator("tbody tr").first().locator("td").first()).toBeEmpty();
    for(const column of [2,3]) await expect(table.locator(`tbody td:nth-child(${column}):not(:empty)`)).toHaveCount(4);
    if(i<5){
      await expect(best).toHaveCount(0);
      await page.getByRole("button",{name:"Next position"}).click();
    }
  }
  await expect(best).toBeVisible();
  await page.getByRole("button",{name:"Play again"}).click();
  await expect(best).toHaveCount(0);
});
