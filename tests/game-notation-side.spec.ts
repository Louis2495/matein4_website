import {test,expect} from '@playwright/test';
for(const variant of ['chess','atomic','cvfog','speedrun'])test(`${variant} centers the board and places the game controls`,async({page,isMobile})=>{
 await page.addInitScript(variant=>{const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';localStorage.setItem('novachess-library-v2',JSON.stringify({activeGame:{id:'layout',title:variant,kind:'game',variant:variant==='speedrun'?'chess':variant,initial,positions:[initial],moves:[],notation:[],result:'*',human:'w',folder:'Games',created:Date.now(),...(variant==='speedrun'?{speedrun:{elapsedMs:0,turnStartedAt:Date.now()}}:{})}}));},variant);
 await page.goto('/#play/resume');const board=page.locator('.play-match .board'),notation=page.locator(variant==='cvfog'?'.match-sidebar':'.match-notation');await expect(board).toBeVisible();await expect(notation).toBeVisible();
 if(variant==='chess'){
  const surface=(await board.boundingBox())!;
  const top=(await page.locator('.play-match .board-player-label.player-top').boundingBox())!;
  const bottom=(await page.locator('.play-match .board-player-label.player-bottom').boundingBox())!;
  expect(surface.y-top.y-top.height).toBeCloseTo(10,0);
  expect(bottom.y-surface.y-surface.height).toBeCloseTo(10,0);
 }
 const actions=page.locator('.match-sidebar .game-actions');
 if(isMobile){
  const b=(await board.boundingBox())!,a=(await actions.boundingBox())!;
  const center=await page.evaluate(()=>document.documentElement.clientWidth/2);
  expect(Math.abs(b.x+b.width/2-center)).toBeLessThan(1);
  expect(a.y).toBeGreaterThanOrEqual(b.y+b.height);
  return;
 }
 for(const width of [1440,1100]){
  await page.setViewportSize({width,height:1000});
  await expect.poll(async()=>{
   const b=(await board.boundingBox())!,a=(await actions.boundingBox())!;
   const center=await page.evaluate(()=>document.documentElement.clientWidth/2);
   return Math.max(Math.abs(b.x+b.width/2-center),Math.abs(b.y-a.y));
  }).toBeLessThan(1);
  const b=(await board.boundingBox())!,n=(await notation.boundingBox())!;
  expect(n.x).toBeGreaterThanOrEqual(b.x+b.width);
 }
 if(variant==='chess'){
  const handle=page.getByRole('slider',{name:'Resize board'});
  const before=(await board.boundingBox())!.width;
  await expect(handle).toHaveAttribute('aria-valuenow',String(Math.round(before)));
  await handle.press('ArrowLeft');
  await expect.poll(async()=>{
   const b=(await board.boundingBox())!;
   const center=await page.evaluate(()=>document.documentElement.clientWidth/2);
   return b.width<before && Math.abs(b.x+b.width/2-center)<1;
  }).toBe(true);
 }
 if(variant==='speedrun'){
  await page.setViewportSize({width:1440,height:1000});
  await expect.poll(async()=>{const b=(await board.boundingBox())!;return Math.abs(b.x+b.width/2-720);}).toBeLessThan(1);
  const player=page.getByLabel('White player', {exact:true});
  const clock = player.getByRole('timer',{name:'Your move time'});
  // The player row follows the board width on the next ResizeObserver callback.
  await expect.poll(() => clock.evaluate(el => {
    const timer = el.getBoundingClientRect();
    const label = el.closest('.board-player-label')!.getBoundingClientRect();
    const surface = document.querySelector('.play-match .board')!.getBoundingClientRect();
    return Math.max(
      Math.abs(timer.right - surface.right),
      Math.abs(timer.y + timer.height / 2 - label.y - label.height / 2),
    );
  })).toBeLessThan(2);
 }
});
