import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {Chess} from 'chess.js';
const puzzles=JSON.parse(readFileSync('public/data/puzzles.json','utf8'));
const puzzle=puzzles.find((p:any)=>p.sourceRating>=1000&&p.sourceRating<=2200&&p.moves.length>=4&&p.moves.length<=6&&p.moves.every((m:string)=>m.length===4));
test('daily puzzle defaults to hidden chat, responsive controls, and replay only after completion',async({page,isMobile})=>{
 await page.route('**/data/puzzles.json',r=>r.fulfill({json:[puzzle]}));await page.goto('/#puzzles/daily');
 const board=page.locator('.daily-puzzle-layout .board'),hint=page.getByRole('button',{name:'Hint',exact:true});
 await expect(board).toBeVisible();await expect(page.locator('.puzzle-rating')).toHaveCount(0);await expect(page.locator('.page-subtitle')).toHaveCount(0);await expect(page.getByRole('button',{name:'Replay',exact:true})).toHaveCount(0);
 const b=(await board.boundingBox())!,h=(await hint.boundingBox())!;
 await expect(page.locator('.puzzle-chat')).toHaveCount(0);
 const streak=(await page.locator('.daily-streak-card .daily-streak').boundingBox())!;
 await expect(page.locator('.daily-tools .daily-streak')).toHaveCount(0);
 if (isMobile) expect(streak.x+streak.width).toBeLessThan(h.x);
 else expect(streak.y+streak.height).toBeLessThan(h.y);
 for (const control of [h, streak]) {
   if (isMobile) expect(control.y).toBeGreaterThan(b.y+b.height);
   else expect(control.x).toBeGreaterThan(b.x+b.width);
 }
 if(!isMobile) expect(Math.abs(b.x+b.width/2-await page.evaluate(()=>document.documentElement.clientWidth/2))).toBeLessThan(2);
 const c=new Chess(puzzle.fen);c.move(puzzle.moves[0]);
 for(let i=1;i<puzzle.moves.length;i+=2){await expect(hint).toBeEnabled();const move=puzzle.moves[i];for(const square of [move.slice(0,2),move.slice(2,4)])await board.getByRole('button',{name:new RegExp('^'+square+',')}).click();c.move(move);await expect(page.getByText('Correct.',{exact:true})).toHaveCount(0);if(i+1<puzzle.moves.length)c.move(puzzle.moves[i+1]);}
 await expect(page.locator('.puzzle-board')).toHaveClass(/solved/);await expect(board).toHaveCSS('outline-color','rgb(248, 217, 83)');await expect(page.locator('.puzzle-board')).toHaveCSS('border-top-color','rgba(0, 0, 0, 0)');
 await expect(page.locator(".daily-streak")).toContainText("1 day");
 await page.getByRole('button',{name:'Replay',exact:true}).click();await expect(page.getByRole('button',{name:'Replay',exact:true})).toHaveCount(0);await expect(hint).toBeVisible();
 await expect(page.locator('.daily-streak')).toContainText('1 day');
 await page.goto('/');await expect(page.locator('.daily-position .daily-streak')).toContainText('1 day');
});
test('recent games label unfinished games, draws and wins',async({page})=>{
 const c=new Chess(),initial=c.fen();c.move('e4');await page.addInitScript(games=>localStorage.setItem('novachess-library-v2',JSON.stringify({games})),['*','1/2-1/2','1-0'].map((result,i)=>({id:String(i),title:'Game',initial,positions:[initial,c.fen()],moves:['e2e4'],notation:['e4'],human:'w',variant:'chess',created:Date.now()-i*1000,result})));
 await page.goto('/');await expect(page.locator('.recent-result')).toHaveText(['Unfinished','Draw','Win']);
});

test('daily puzzle Hint fits inside the viewport on short screens',async({page})=>{
 for(const [width,height] of [[1440,700],[390,664],[320,568]]){
  await page.setViewportSize({width,height});await page.goto('/#puzzles/daily');const hint=page.getByRole('button',{name:'Hint',exact:true});await expect(hint).toBeVisible();
  await expect.poll(async()=> (await page.locator('.daily-puzzle-layout .board').boundingBox())!.width).toBeGreaterThanOrEqual(width>760 ? 520 : width - 40);
  await expect.poll(async()=>{const h=(await hint.boundingBox())!;return h.y+h.height-height;}).toBeLessThanOrEqual(-8);
 }
});

test('first Hint highlights the piece; second Hint draws its move arrow and a move clears it',async({page})=>{
 await page.route('**/data/puzzles.json',r=>r.fulfill({json:[puzzle]}));await page.goto('/#puzzles/daily');const board=page.locator('.daily-puzzle-layout .board'),hint=page.getByRole('button',{name:'Hint',exact:true}),move=puzzle.moves[1];
 await hint.click();await expect(board.locator('.hinted')).toHaveAttribute('aria-label',new RegExp('^'+move.slice(0,2)+','));await expect(board.locator('.board-marks line,.board-marks polyline')).toHaveCount(0);
 await hint.click();await expect(board.locator('.board-marks line,.board-marks polyline')).toHaveCount(1);await expect(board.locator('.board-marks g')).toHaveAttribute('stroke','#42d9ec');
 await expect(page.locator(".puzzle-feedback")).toBeEmpty();
 for(const square of [move.slice(0,2),move.slice(2,4)])await board.getByRole('button',{name:new RegExp('^'+square+',')}).click();await expect(board.locator('.board-marks line,.board-marks polyline')).toHaveCount(0);
});

test('home streak sits beside the daily title and clears the material count', async ({page, isMobile}) => {
  if (isMobile) await page.setViewportSize({width:320, height:640});
  const position = {...puzzle, fen:'4k3/8/8/8/8/8/q7/R3K3 w - - 0 1', moves:['a1a2']};
  await page.route('**/data/puzzles.json', route => route.fulfill({json:[position]}));
  await page.goto('/');
  const card = page.locator('.daily-position');
  await expect(card.locator('.material-top')).toHaveText('+5');
  await page.evaluate(() => document.fonts.ready);
  const title = await card.locator('h2').boundingBox();
  const streak = await card.locator('.daily-streak').boundingBox();
  const material = await card.locator('.material-top b').boundingBox();
  expect(streak!.x - title!.x - title!.width).toBeCloseTo(14, 0);
  expect(streak!.x + streak!.width + 8).toBeLessThan(material!.x);
});

test('older progress without daily history still opens Stats and records a daily attempt', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('novachess-library-v2', JSON.stringify({
    progress: {rating: 1200, attempts: 7, solved: 4, streak: 1, completed: ['older']},
  })));
  await page.goto('/#puzzles/daily');
  await page.getByRole('button',{name:'Hint',exact:true}).click({timeout:5000});
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('novachess-library-v2')!).progress.attempts)).toBe(8);
  await page.goto('/#stats');
  await expect(page.locator('.stats-overview')).toBeVisible();
});

test('home shows the saved daily position even if the puzzle selection changes', async ({page}) => {
  await page.addInitScript(() => {
    const now = new Date();
    const date = [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
    localStorage.setItem('novachess-library-v2', JSON.stringify({
      progress: {daily: {[date]: {id:'saved',completed:false,correct:false}}},
    }));
  });
  const saved = {...puzzle,id:'saved',sourceRating:950,fen:'4k3/8/8/8/8/8/q7/R3K3 w - - 0 1',moves:['a1a2']};
  await page.route('**/data/puzzles.json', route => route.fulfill({json:[{...puzzle, fen:new Chess().fen(),moves:['e2e4']},saved]}));
  await page.goto('/');
  await expect(page.locator('.daily-position .material-top')).toHaveText('+5');
  await page.locator('.daily-position').click();
  await expect(page.locator('.puzzle-board')).toHaveAttribute('data-puzzle-id','saved');
});
