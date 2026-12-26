import {test,expect} from '@playwright/test';
for(const reduce of [false,true])test(`Research shows its reading king only while loading${reduce?' with reduced motion':''}`,async({page,isMobile})=>{
 await page.emulateMedia({reducedMotion:reduce?'reduce':'no-preference'});
 let finish!:()=>void;const pending=new Promise<void>(r=>finish=r);
 await page.route('https://api.chess.com/pub/player/vet/games/archives',r=>r.fulfill({json:{archives:['https://api.chess.com/pub/player/vet/games/2026/01']}}));
 await page.route('https://api.chess.com/pub/player/vet/games/2026/01',async r=>{await pending;await r.fulfill({json:{games:[{rules:'chess',pgn:'[White "vet"]\n[Black "Other"]\n[Result "1-0"]\n\n1. e4 e5 1-0'}]}});});
 await page.goto('/#research');const animation=page.getByRole('img',{name:'A king wearing glasses flips through a book',exact:true});await expect(animation).toHaveCount(0);await page.getByLabel('Public username').fill('vet');const load=page.getByRole('button',{name:'Load games',exact:true});await load.click();
 await expect(animation).toBeVisible();if(reduce || isMobile){await expect(animation.locator('video')).toHaveCount(0);await expect.poll(()=>animation.locator('img').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  if (!reduce) {
    const art = animation.locator('img');
    await expect(art).toBeInViewport({ratio:0.95});
    const first = await art.screenshot();
    await expect.poll(async () => (await art.screenshot()).equals(first)).toBe(false);
  } else {
    await expect(animation.locator('img')).toHaveAttribute('src', /reading-king\.webp$/);
  }
 }else{const video=animation.locator('video');await expect(video).toBeVisible();await expect.poll(()=>video.evaluate((v:HTMLVideoElement)=>v.readyState)).toBeGreaterThanOrEqual(2);expect(await video.evaluate((v:HTMLVideoElement)=>v.muted&&v.loop&&v.autoplay)).toBe(true);await expect.poll(()=>video.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(0);}
 const a=(await animation.boundingBox())!,b=(await load.boundingBox())!;expect(a.y).toBeGreaterThanOrEqual(b.y+b.height);
 if(!isMobile){
  const board=(await page.locator('.research-layout .board').boundingBox())!,form=(await page.locator('.research-form').boundingBox())!,art=(await animation.locator(reduce?'img':'video').boundingBox())!;
  expect(Math.abs(form.y-board.y)).toBeLessThan(1);expect(Math.abs(form.y+form.height-board.y-board.height)).toBeLessThan(1);expect(Math.abs(art.y+art.height/2-a.y-a.height/2)).toBeLessThan(1);expect(art.height).toBeGreaterThan(180);expect(art.width).toBeLessThanOrEqual(a.width-31);
 }

 finish();await expect(page.getByRole('status')).toContainText('1 game loaded');await expect(animation).toHaveCount(0);await expect(page.locator('.research-branches')).toContainText('e4');
});
test('Stop removes the reading animation',async({page})=>{
 let finish!:()=>void;const pending=new Promise<void>(r=>finish=r);
 await page.route('https://api.chess.com/pub/player/vet/games/archives',async r=>{await pending;await r.fulfill({json:{archives:[]}}).catch(()=>{});});
 await page.goto('/#research');await page.getByLabel('Public username').fill('vet');await page.getByRole('button',{name:'Load games',exact:true}).click();await expect(page.locator('.research-reading-animation')).toBeVisible();await page.getByRole('button',{name:'Stop',exact:true}).click();await expect(page.locator('.research-reading-animation')).toHaveCount(0);await expect(page.getByRole('status')).toContainText('Stopped');finish();
});

for (const stop of [true,false]) test(`Research keeps live moves when loading ${stop?'stops':'finishes'}`, async ({page}) => {
  const base = 'https://api.chess.com/pub/player/live/games/';
  let release!: () => void;
  const pending = new Promise<void>(resolve => release = resolve);
  await page.route(base+'archives', route => route.fulfill({json:{archives:[base+'2020/01',base+'2020/02']}}));
  const game = (reply:string) => ({pgn:'[White "live"]\n[Black "other"]\n\n1. e4 '+reply+' 1-0'});
  await page.route(base+'2020/02', route => route.fulfill({json:{games:[game('e5')]}}));
  await page.route(base+'2020/01', async route => {
    await pending;
    await route.fulfill({json:{games:[game('c5')]}});
  });
  await page.goto('/#research');
  await page.getByLabel('Public username').fill('live');
  await page.getByRole('button',{name:'Load games',exact:true}).click();
  const moves = page.locator('.research-branches');
  const bar = page.locator('.research-layout .board-navigation');
  const arrows = page.locator('.research-layout .board-marks line');
  const stopButton = page.getByRole('button',{name:'Stop',exact:true});
  try {
    await expect(moves).toContainText('e4');
    await expect(arrows).toHaveCount(1);
    await expect(stopButton).toBeVisible();
    await expect(bar.locator('button')).toHaveCount(3);
    await expect(bar.locator('button').nth(1)).toHaveAccessibleName('Reset');
    await expect(bar).toHaveText('');
    await bar.getByRole('button',{name:'Forward'}).click();
    await expect(moves).toContainText('e5');
    if (stop) await stopButton.click();
  } finally {
    release();
  }
  await expect(stopButton).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText(stop?'Stopped · 1 game loaded':'2 games loaded');
  await expect(moves).toContainText('e5');
  await expect(arrows).toHaveCount(stop?1:2);
  await bar.getByRole('button',{name:'Reset'}).click();
  await expect(moves).toContainText('e4');
});
