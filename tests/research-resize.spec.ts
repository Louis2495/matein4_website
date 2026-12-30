import {test,expect} from '@playwright/test';
test('loaded research gives the board the left column and resizes without shrinking against the evaluation rail',async({page,isMobile})=>{
 await page.addInitScript(()=>localStorage.setItem('novachess-library-v2',JSON.stringify({profile:{name:'Tester'},games:[{id:'research-test',title:'Standard',kind:'game',variant:'chess',origin:'novachess',initial:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',moves:['e2e4','e7e5'],notation:['e4','e5'],human:'w',result:'1-0',folder:'Games',created:Date.now()}]})));
 await page.goto('/#research');await page.getByRole('button',{name:'Matein4',exact:true}).click();await page.getByRole('button',{name:'Load games',exact:true}).click();await expect(page.locator('.research-layout')).toHaveClass(/research-loaded/);
 const results=page.locator('.research-results');
 await expect(results.locator('h2')).toHaveText('Moves');
 const source=page.locator('.research-source-toggle');
 await expect(source).toHaveText('Tester');
 await expect(source).toHaveAttribute('aria-expanded','false');
 await expect(page.locator('.research-source-card')).not.toContainText('game loaded');
 await source.click();
 await expect(source).toHaveText('Tester');
 await source.click();
 await expect(results.locator('.pill')).toHaveText('1 game');
 await expect(page.getByRole('button',{name:'Export games'})).toHaveCount(0);
 const title=(await results.locator('h2').boundingBox())!, count=(await results.locator('.pill').boundingBox())!;
 expect(Math.abs(title.y+title.height/2-count.y-count.height/2)).toBeLessThan(1);
 expect(count.x+count.width).toBeCloseTo(await results.locator('.card-heading').evaluate(el=>el.getBoundingClientRect().right),0);
 const board=page.locator('.research-layout .board'),handle=page.getByRole('slider',{name:'Resize board',exact:true});
 if(!isMobile){
  const surface = (await board.boundingBox())!;
  const moves = (await results.boundingBox())!;
  const settings = (await page.locator('.research-form').boundingBox())!;
  const gap = settings.x - moves.x - moves.width;
  expect(gap).toBeGreaterThanOrEqual(35);
  expect(moves.x - surface.x - surface.width).toBeCloseTo(gap,0);
  expect(moves.y).toBeCloseTo(surface.y,0);
  expect(moves.y).toBeCloseTo(settings.y,0);
 }
 const checkCenter=async()=>{
  if(isMobile)return;
  const b=(await board.boundingBox())!,moves=(await page.locator('.research-results').boundingBox())!,sidebar=(await page.locator('.sidebar').boundingBox())!;
  expect(Math.abs(b.x-sidebar.x-sidebar.width-(moves.x-b.x-b.width))).toBeLessThan(1);
 };
 await checkCenter();
 await handle.focus();await handle.press('ArrowLeft');await handle.press('ArrowLeft');
 const before=(await board.boundingBox())!.width,h=(await handle.boundingBox())!;
 await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(h.x+h.width/2-15,h.y+h.height/2+15,{steps:5});await page.mouse.up();
 const after=(await board.boundingBox())!.width;expect(before-after).toBeGreaterThan(24);expect(before-after).toBeLessThan(36);
 await handle.press('ArrowRight');await expect.poll(async()=>(await board.boundingBox())!.width).toBeCloseTo(after+20,0);
 await checkCenter();
 if(!isMobile){
  await page.setViewportSize({width:1920,height:950});
  await expect(async()=>await checkCenter()).toPass({timeout:4000});
 }
});

test("Research keeps the board still when Black wins a pawn and the move is undone", async ({ page, isMobile }) => {
  await page.goto("/#research");
  const board = page.locator(".research-layout .board");
  await expect(board).toBeVisible();
  await expect(page.locator(".research-layout .board-navigation")).toHaveCSS("height","32px");
  if (!isMobile) {
    const form = (await page.locator(".research-form").boundingBox())!;
    expect(form.width).toBeLessThanOrEqual(320);
    const surface = (await board.boundingBox())!;
    expect(form.y).toBeCloseTo(surface.y,0);
    const gap = form.x - surface.x - surface.width;
    expect(gap).toBeGreaterThanOrEqual(24);
    expect(gap).toBeLessThanOrEqual(45);
  }
  for (const square of ["e2", "e4", "d7", "d5", "g1", "f3", "d5"]) {
    await board.locator(`[aria-label^="${square},"]`).click();
  }
  const position = () => board.evaluate(el => el.getBoundingClientRect().top + window.scrollY);
  const before = await position();
  await board.locator('[aria-label^="e4,"]').click();
  const advantage = page.locator(".research-layout .material-top");
  await expect(advantage).toContainText("+1");
  expect(await position()).toBeCloseTo(before, 0);
  await page.locator(".research-layout").getByRole("button", { name: "Back", exact: true }).click();
  await expect(advantage).toHaveCount(0);
  expect(await position()).toBeCloseTo(before, 0);
});
