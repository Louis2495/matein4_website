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
    await expect(page.locator(".eval-result")).toContainText("Stockfish");
    if(i===1) await click("Next position");
  }
  await expect(page.locator(".eval-result")).toContainText("Draw");
  await click("Done");
  await expect(page.locator(".game-score-row")).toContainText("Round 1 / 5");
});
