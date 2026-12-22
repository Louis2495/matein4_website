import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const memes=JSON.parse(readFileSync('public/memes/candidates.json','utf8'));
test('memes preserve their proportions and hovering the puzzle underlines its action',async({page})=>{
 await page.addInitScript(() => localStorage.setItem('novachess-appearance-v2', JSON.stringify({showMemes:true})));
 for(const meme of [memes.reduce((a:any,b:any)=>a.width/a.height<b.width/b.height?a:b),memes.reduce((a:any,b:any)=>a.width/a.height>b.width/b.height?a:b)]){
  await page.route('**/memes/candidates.json',r=>r.fulfill({json:[meme]}));await page.goto('/');const image=page.locator('.daily-meme-image');await image.evaluate((e:HTMLImageElement)=>e.decode());await expect(image).toHaveCSS('object-fit','contain');await expect(page.locator('.daily-meme')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await page.unroute('**/memes/candidates.json');
 }
 const card=page.locator('.daily-position'),content=page.locator('.daily-board-preview');
 await card.hover();
 await expect(card.locator('.solve-link')).toHaveCSS('text-decoration-line','underline');
 await expect(content).toHaveCSS('background-color','rgba(0, 0, 0, 0)');const c=(await card.boundingBox())!,b=(await card.locator('.board').boundingBox())!;expect(b.y+b.height).toBeLessThanOrEqual(c.y+c.height);await card.click();await expect(page).toHaveURL(/puzzles/);
});

test('Home centers the first view and omits empty history and decorative pictures', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('.daily-position .board')).toBeVisible();
  await expect(page.locator('.home-recent, .daily-meme, .home-start img, .home-links img')).toHaveCount(0);
  const launch = page.getByRole('button', { name: 'New game', exact: true });
  await expect(launch.locator('svg')).toHaveCount(0);
  await expect(page.locator('.daily-position')).not.toContainText(/(White|Black) to move/);
  await page.evaluate(() => document.fonts.ready);
  const top = (await page.locator('.topbar').boundingBox())?.height ?? 0;
  const intro = (await page.locator('.home-intro').boundingBox())!;
  const center = (top + page.viewportSize()!.height) / 2;
  expect(intro.y + intro.height / 2).toBeCloseTo(center, 0);
  if (!top) {
    for (const selector of ['.daily-position', '.home-choices']) {
      const box = (await page.locator(selector).boundingBox())!;
      expect(box.y + box.height / 2).toBeCloseTo(center, 0);
    }
  }
  await launch.click();
  await expect(page).toHaveURL(/#play$/);
});

test('desktop Home prioritizes the board and history over the meme',async({page})=>{
 await page.addInitScript(()=>{const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';localStorage.setItem('novachess-library-v2',JSON.stringify({games:['1-0','0-1','1/2-1/2'].map((result,i)=>({id:String(i),title:'Standard',initial,positions:[initial],moves:[],notation:[],result,human:'w',variant:'chess',folder:'Games',kind:'game',created:Date.now(),opponent:'Computer',botRating:1200}))}));});
 await page.addInitScript(() => localStorage.setItem('novachess-appearance-v2', JSON.stringify({showMemes:true})));
 for(const meme of [memes.reduce((a:any,b:any)=>a.width/a.height<b.width/b.height?a:b),memes.reduce((a:any,b:any)=>a.width/a.height>b.width/b.height?a:b)]){
  await page.route('**/memes/candidates.json',r=>r.fulfill({json:[meme]}));
  for(const [width,height] of [[1440,900],[1280,700],[1024,768]]){
   await page.setViewportSize({width,height});await page.goto('/');const image=page.locator('.daily-meme-image');await image.evaluate((image:HTMLImageElement)=>image.decode());
   const puzzle=(await page.locator('.daily-position').boundingBox())!,m=(await page.locator('.daily-meme').boundingBox())!,recent=(await page.locator('.home-recent').boundingBox())!;
   expect(recent.y).toBeGreaterThan(puzzle.y + puzzle.height);
   expect(m.y).toBeGreaterThan(puzzle.y + puzzle.height);
   expect(m.y).toBeGreaterThan(recent.y + recent.height);
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.unroute('**/memes/candidates.json');
 }
});

test('Home completion shows the solved state and recent games show stacked players and individual scores',async({page})=>{
 await page.addInitScript(()=>{const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',d=new Date(),date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;localStorage.setItem('novachess-library-v2',JSON.stringify({profile:{name:'My name'},progress:{daily:{[date]:{id:'test',completed:true,correct:true}}},games:['1-0','0-1','1/2-1/2'].map((result,i)=>({id:String(i),title:'Standard',initial,positions:[initial],moves:['e2e4','e7e5'],notation:['e4','e5'],result,human:'b',variant:'chess',folder:'Games',kind:'game',created:Date.UTC(2026,10,18,18,25),opponent:'Opponent name',humanRating:1234,opponentRating:1567}))}));});
 await page.goto('/');await expect(page.locator('.completion-label')).toHaveCount(0);await expect(page.locator('.daily-position')).toHaveClass(/is-completed/);await expect(page.locator('.daily-position')).not.toContainText('View solved puzzle');
 const entries=page.locator('.recent-game-entry');await expect(entries).toHaveCount(3);await expect(entries.locator('.recent-variant-picture')).toHaveCount(0);
 for(const entry of await entries.all()){const players=entry.locator('.recent-player');await expect(players.first()).toContainText('Opponent name (1567)');await expect(players.last()).toContainText('My name (1234)');expect((await players.first().boundingBox())!.y).toBeLessThan((await players.last().boundingBox())!.y);const date=entry.locator('time span').first(),time=entry.locator('time span').last();await expect(date).toContainText('2026');await expect(time).toHaveText(/\d.*:\d\d/);}
 await expect(entries.locator('.recent-result')).toHaveText(['Loss','Win','Draw']);
 await expect(entries.locator('.recent-player-score')).toHaveText(['1','0','0','1','½','½']);
 for(const [width,height] of [[1440,1000],[1280,700],[1024,768],[390,844],[320,640]]){
  await page.setViewportSize({width,height});
  const [first,second,third]=await entries.evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect()));
  expect((await page.locator('.home-recent').boundingBox())!.y).toBeGreaterThanOrEqual(height);
  expect(second.top).toBeGreaterThanOrEqual(first.bottom);
  expect(third.top).toBeGreaterThanOrEqual(second.bottom);
  expect(first.x).toBe(third.x);
  expect(await entries.evaluateAll(cards=>cards.every(card=>card.scrollWidth<=card.clientWidth))).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await entries.first().scrollIntoViewIfNeeded();
 await entries.first().getByRole('slider').focus();const preview=page.locator('.recent-game-preview');await expect(preview).toBeVisible();
 expect(await preview.evaluate(el=>!!el.closest('.home-recent-list,.home-recent'))).toBe(false);
 const popup=(await preview.boundingBox())!;expect(popup.x).toBeGreaterThanOrEqual(0);expect(popup.y).toBeGreaterThanOrEqual(0);expect(popup.x+popup.width).toBeLessThanOrEqual(page.viewportSize()!.width);expect(popup.y+popup.height).toBeLessThanOrEqual(page.viewportSize()!.height);
 await entries.first().getByRole('slider').blur();
 await entries.first().getByRole('button').click();
 await expect(page).toHaveURL(/#library\/0$/);
});

test('Home omits analysis, opening lessons and vote chess shortcuts',async({page})=>{
 await page.goto('/');
 await expect(page.locator('.daily-position .board')).toBeVisible();
 await expect(page.locator('.chess-home').getByRole('button',{name:/^(Analyze|Opening lessons|Vote Chess)$/})).toHaveCount(0);
});

test('Home links to the most recently played variant',async({page})=>{
 await page.addInitScript(()=>{
  const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const game={title:'Saved game',positions:[initial],initial,moves:['e2e4'],notation:['e4'],result:'1-0',human:'w',folder:'Games',kind:'game',origin:'novachess'};
  localStorage.setItem('novachess-library-v2',JSON.stringify({
   games:[
    {...game,id:'archive-duck',variant:'duck',created:400,origin:'archive'},
    {...game,id:'standard',variant:'chess',created:300},
    {...game,id:'horde',variant:'horde',created:100},
   ],
   activeGame:{...game,id:'atomic',variant:'atomic',created:200,result:'*'},
  }));
 });
 await page.goto('/');
 const vote=page.getByRole('button',{name:/^Vote Chess/});
 const recent=page.getByRole('button',{name:/^Atomic/});
 await expect(vote).toHaveCount(0);
 await expect(recent).toHaveText("Atomic");
 await expect(recent.locator('img')).toHaveCount(0);
 await recent.focus();
 await page.keyboard.press('Enter');
 await expect(page.getByRole('group',{name:'Choose variant'}).getByRole('button',{name:'Atomic',exact:true})).toHaveAttribute('aria-pressed','true');
});
