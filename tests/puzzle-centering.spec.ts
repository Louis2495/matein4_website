import {test,expect} from '@playwright/test';
for(const route of ['puzzles','puzzles/daily']){
 test(`${route} board stays centered in the page after resizing and reloading`,async({page})=>{
  for(const width of [1440,1024,390]){
   await page.setViewportSize({width,height:width === 390 ? 664 : 800});await page.goto('/#'+route);
   const board=page.locator('.puzzle-layout .board');await expect(board).toBeVisible();
   const offset=()=>board.evaluate(el=>{const r=el.getBoundingClientRect();const body=document.body.getBoundingClientRect(),center=innerWidth<=1000?body.x+body.width/2:document.documentElement.clientWidth/2;return Math.max(Math.abs(r.x+r.width/2-center),Math.abs(r.y+r.height/2-innerHeight/2));});
   await expect.poll(offset).toBeLessThan(2);
   if(width>1000) await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight)).toBeLessThanOrEqual(1);
   else {
    const top = (await board.boundingBox())!.y;
    if(route==='puzzles'){
     const rating = (await page.locator('.puzzle-rating-card').boundingBox())!;
     expect(rating.y+rating.height).toBeLessThan(top);
    }
    // A short daily puzzle can fit entirely when chat is disabled.
    if (await page.evaluate(()=>document.documentElement.scrollHeight > innerHeight)) {
      await page.evaluate(()=>window.scrollTo(0,150));
      await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
      expect((await board.boundingBox())!.y).toBeLessThan(top);
      await page.evaluate(()=>window.scrollTo(0,0));
    } else {
      await expect(page.getByRole('button',{name:'Hint',exact:true})).toBeInViewport({ratio:1});
      await expect(board).toBeInViewport({ratio:1});
    }
   }
   const resize=page.getByRole('slider',{name:'Resize board',exact:true});await resize.focus();await resize.press('ArrowLeft');await resize.press('ArrowLeft');
   await expect.poll(offset).toBeLessThan(2);await page.reload();await expect.poll(offset).toBeLessThan(2);
  }
 });
}

test('resize arrow clears both the board and top material count', async ({page})=>{
  const puzzle = {id:'material',fen:'4r1k1/1p2r3/p1p5/3p1p2/PP1P1q1p/2Q1P1pP/5PP1/4R1K1 w - - 0 39',moves:['e3f4','e7e1','c3e1','e8e1'],sourceRating:1200,themes:[]};
  await page.route('**/data/puzzles.json', route => route.fulfill({json:[puzzle]}));
  await page.goto('/#puzzles');
  const handle = page.getByRole('slider',{name:'Resize board'});
  const material = page.locator('.puzzle-board .material-top');
  await expect(material).toBeVisible();
  for(const key of ['ArrowLeft','ArrowRight']){
    await handle.press(key);
    await expect(async()=>{
      const arrow = (await handle.boundingBox())!;
      const score = (await material.boundingBox())!;
      const board = (await page.locator('.puzzle-board .board').boundingBox())!;
      expect(arrow.y+arrow.height).toBeLessThan(board.y);
      expect(arrow.x).toBeGreaterThan(score.x+score.width);
      expect((await handle.locator('svg').boundingBox())!.width).toBeLessThan(16);
    }).toPass({timeout:3000});
  }
});

for (const route of ["puzzles", "puzzles/daily", "analysis", "research", "play"]) {
  test(`${route} keeps the board steady as mobile browser controls appear and disappear`, async ({page,isMobile}) => {
    test.skip(!isMobile);
    await page.setViewportSize({width:390,height:664});
    await page.goto("/#" + route);
    if (route === "play") {
      await page.getByRole("button",{name:"Computer",exact:true}).click();
      await page.getByRole("button",{name:"Start game",exact:true}).click();
    }
    const board = page.locator(".board-frame:not(.compact-frame) .board:visible").first();
    await expect(board).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const geometry = () => board.evaluate(el => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top + scrollY, r.width, r.height].map(Math.round);
    });
    const before = await geometry();
    if (route === "puzzles") await page.getByRole("button",{name:"Skip",exact:true}).click();
    await page.evaluate(() => scrollTo(0, 80));
    for (const height of [744, 664]) {
      await page.setViewportSize({width:390,height});
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
      expect(await geometry()).toEqual(before);
    }
    await page.setViewportSize({width:320,height:568});
    await expect.poll(async () => (await geometry())[2]).toBeLessThan(before[2]);
  });
}
