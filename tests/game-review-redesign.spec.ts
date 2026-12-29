import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { Chess } from 'chess.js';
const san='e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 Nbd2 h6 Nf1 Be6 Bc2 d5 exd5 Qxd5'.split(' ');
test('review reuses its engine, shows evaluations, quality icons, ratings and Share exports',async({page,isMobile})=>{
 const c=new Chess(),positions=[c.fen()],moves:string[]=[],notation:string[]=[];
 for(const m of san){const move=c.move(m);moves.push(move.from+move.to+(move.promotion||''));notation.push(move.san);positions.push(c.fen());}
 const scores=positions.map((_,i)=>i<3?0:Math.floor((i-2)/2)*60-((i-2)%2)*70);
 const map=Object.fromEntries(positions.map((fen,i)=>{const board=new Chess(fen);const alternate=board.moves({verbose:true}).find(m=>m.from+m.to!==moves[i]);return [fen,{score:scores[i],best:alternate?alternate.from+alternate.to+(alternate.promotion||''):'a1a2'}];}));
 await page.addInitScript(g=>{localStorage.setItem('novachess-library-v2',JSON.stringify({games:[g]}));const Native=window.Worker;(window as any).__engineWorkers=[];window.Worker=class extends Native{constructor(url:any,options?:any){super(url,options);if(String(url).includes('stockfish')){const entry:any={commands:[]};(window as any).__engineWorkers.push(entry);const send=this.postMessage.bind(this);this.postMessage=((m:any)=>{entry.commands.push(m);send(m);}) as any;}}};},{id:'review-fixture',title:'Review fixture',created:Date.now(),initial:positions[0],positions,moves,notation,result:'1/2-1/2',human:'w',variant:'chess',kind:'game',origin:'archive',folder:'Games'});
 await page.route('**/engine/stockfish-19-lite-single.js',route=>route.fulfill({contentType:'application/javascript',body:`const fixtures=${JSON.stringify(map)};let fen='';onmessage=({data})=>{if(data==='uci')postMessage('uciok');else if(data==='isready')postMessage('readyok');else if(data.startsWith('position fen '))fen=data.slice(13);else if(data.startsWith('go ')){const p=fixtures[fen];if(!p)return;const sign=fen.split(' ')[1]==='w'?1:-1;postMessage('info depth 20 score cp '+p.score*sign+' pv '+p.best);if(!data.includes('infinite'))postMessage('bestmove '+p.best);}};`}));
 await page.goto('/#library/review-fixture');
 const dialogSummary = page.getByRole('dialog',{name:'Summary'});
 await expect(dialogSummary).toBeVisible();
 if (isMobile) {
   const original = page.viewportSize()!;
   for (const [width,height] of [[320,568],[568,320],[844,390],[original.width,original.height]]) {
     await page.setViewportSize({width,height});
     await expect(dialogSummary.getByRole('button',{name:'See Game'})).toBeInViewport({ratio:1});
     expect(await dialogSummary.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
     const counts = dialogSummary.locator('.review-categories tr');
     await expect(counts).toHaveCount(8);
     await expect(counts.last()).toBeInViewport({ratio:1});
   }
 }
 await page.mouse.click(3,3);
 await expect(dialogSummary).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'Game review',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Analyze',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Back to Library',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:/^(Review game|Resume review)$/})).toHaveCount(0);
 await expect(page.getByLabel('Time per position')).toHaveCount(0);await expect(page.getByLabel('Replay speed')).toHaveCount(0);await expect(page.getByRole('heading',{name:'Engine review',exact:true})).toHaveCount(0);
 await expect(page.locator('.game-review-layout[aria-busy=false]')).toBeVisible();
 await expect(page.locator('.review-notation th')).toHaveText(['#','White','Black']);await expect(page.locator('.review-notation .move-quality')).toHaveCount(moves.length);
 await expect(page.getByRole('region', { name: 'Moves' }).getByRole('heading')).toHaveCount(0);
 await expect(page.locator('.review-notation th').first()).toHaveCSS('position', 'static');
 const compact = (await page.locator('.review-notation-card').boundingBox())!.width < 187;
 const row = page.locator('.review-notation tbody tr').first();
 await expect(row.locator('td').nth(1)).toHaveCSS('padding-inline-start', compact ? '3px' : '8px');
 await expect(row.locator('td').nth(2)).toHaveCSS('padding-inline-start', compact ? '3px' : '8px');
 const firstMove = page.locator('.review-notation td button').first();
 const book = firstMove.locator('.quality-book');
 await expect(book.locator('svg')).toBeVisible();
 const moveText = (await firstMove.locator('span').last().boundingBox())!;
 const badge = (await book.boundingBox())!;
 expect(moveText.x - (badge.x + badge.width)).toBeCloseTo(compact ? 3 : 7, 0);
 await expect(page.locator('.evaluation-graph polyline')).toHaveAttribute('points',/\S+ \S+/);
 const summaryToggle = page.getByRole('button',{name:'Show summary'});
 const share = page.getByRole('button',{name:'Share',exact:true});
 await expect(share).toHaveText('');
 await expect(share.locator('svg')).toBeVisible();
 const summaryBox = (await summaryToggle.boundingBox())!;
 const toggle = page.getByRole('switch', { name: 'Engine arrow' });
 const arrowBox = (await toggle.boundingBox())!;
 expect(arrowBox.y).toBeCloseTo(summaryBox.y,0);
 expect(arrowBox.width).toBeCloseTo(summaryBox.width,0);
 expect(arrowBox.x + arrowBox.width).toBeLessThan(summaryBox.x);
 await expect(toggle.locator('svg')).toBeVisible();
 const shareBox = (await share.boundingBox())!;
 expect(summaryBox.y).toBeCloseTo(shareBox.y,0);
 expect(summaryBox.width).toBeCloseTo(shareBox.width,0);
 expect(summaryBox.x + summaryBox.width).toBeLessThan(shareBox.x);
 await expect(summaryToggle).toHaveText('');
 await expect(summaryToggle.locator('svg')).toBeVisible();
 await summaryToggle.click();
 await expect(page.getByRole("heading",{name:"Summary" ,exact:true})).toBeVisible();
 const breakdown = page.getByLabel('Move breakdown', { exact: true });
 await expect(dialogSummary.getByRole('button')).toHaveText(['See Game']);
 await expect(breakdown.locator('thead th')).toHaveText(['','','']);
 await expect(breakdown.locator('thead th').first()).toHaveAccessibleName('White');
 await expect(breakdown.locator('thead th').last()).toHaveAccessibleName('Black');
 await expect(breakdown.locator('.review-categories th')).toHaveText(Array(8).fill(''));
 expect(await breakdown.locator('tbody th .move-quality').evaluateAll(items=>items.map(i=>i.getAttribute('aria-label')))).toEqual(['Book','Brilliant','Great','Best','Good','Inaccuracy','Mistake','Blunder']);
 await expect(breakdown.locator('.move-quality svg')).toHaveCount(8);
 const symbols = await breakdown.locator('.move-quality').evaluateAll(badges =>
   badges.map(el => getComputedStyle(el).backgroundColor));
 expect(new Set(symbols).size).toBe(8);
 const badgeLabels = await page.locator('.review-notation .move-quality').evaluateAll(badges => badges.map(badge => badge.getAttribute('aria-label')));
 for (const label of ['Book','Brilliant','Great','Best','Good','Inaccuracy','Mistake','Blunder']) {
  await expect(breakdown.locator('tbody tr').filter({ has: page.getByRole("img",{name:label,exact:true}) }).locator('td'))
    .toHaveText([0,1].map(side => String(badgeLabels.filter((name,i) => i%2 === side && name === label).length)));
 }
 const countStyles = await breakdown.locator('.review-categories td').evaluateAll(cells =>
   cells.map(cell => [getComputedStyle(cell).color, getComputedStyle(cell).fontWeight].join(' ')));
 expect(new Set(countStyles).size).toBe(1);
 await expect(breakdown.locator('.review-performance tr:last-child td').first()).toHaveCSS('border-top-width', '0px');
 // White followed the Italian line for ten moves. Black's simulated losses leave book early.
 await expect(breakdown.locator('.review-categories tr').first().locator('td')).toHaveText(['10','1']);
 await expect(breakdown.locator('.review-performance td[data-side]')).toHaveText(['—', '1550']);
 await expect(breakdown.locator('.review-performance tr:last-child td')).toHaveText([/^\d+$/, /^\d+$/]);
 for (const quality of ['good', 'inaccuracy']) {
   const badge = breakdown.locator('.quality-' + quality);
   await expect(badge.locator('.symbol-outline')).toHaveCount(0);
   await expect(badge.locator('svg > :last-child').first()).toHaveCSS('color', 'rgb(255, 255, 255)');
 }
 await expect(breakdown.locator('.quality-great circle')).toHaveCount(1);
 await expect(breakdown.locator('.quality-inaccuracy circle')).toHaveCount(2);
 await expect(breakdown.locator('.quality-mistake circle')).toHaveCount(1);


 await expect(breakdown.locator('.quality-blunder circle')).toHaveCount(2);
 await expect(page.locator('.review-highlight-card')).toHaveCount(0);
 await breakdown.click();
 await expect(dialogSummary).toBeVisible();
 await page.getByRole('button',{name:'See Game',exact:true}).click();
 await expect(dialogSummary).toHaveCount(0);
 const batch=await page.evaluate(()=>(window as any).__engineWorkers.filter((w:any)=>w.commands.filter((s:string)=>s.startsWith('go ')&&!s.includes('infinite')).length>1));expect(batch).toHaveLength(1);
 await page.locator('.review-notation td button').first().click();await expect(page.locator('.board-move-badge .move-quality')).toHaveAttribute('aria-label','Book');await expect(page.locator('.board-move-badge .quality-book svg')).toBeVisible();
 const bookColor = await page.locator('.board-move-badge .move-quality').evaluate(el => getComputedStyle(el).backgroundColor);
 const marked = page.locator('.game-review-layout .board-square.last-move');
 await expect(marked).toHaveCount(2);
 expect(await marked.evaluateAll(squares => squares.map(el => getComputedStyle(el, "::after").backgroundColor))).toEqual([bookColor,bookColor]);
 const card = (await page.locator('.review-notation-card').boundingBox())!;
 const number = page.locator('.review-notation tbody tr:first-child > :first-child');
 await expect(number).toHaveCSS('text-align','center');
 expect((await number.boundingBox())!.x - card.x).toBeLessThanOrEqual(2);
 const arrow = page.locator('.game-review-layout .board-marks > g > path');
 const checkArrow = async (ply: number) => {
   const move = map[positions[ply]].best;
   const x = 'abcdefgh'.indexOf(move[2])*12.5 + 6.25;
   const y = (8-Number(move[3]))*12.5 + 6.25;
   await expect.poll(async () => (await arrow.getAttribute('d'))?.split(' L ')[0]).toBe(`M ${x} ${y}`);
 };
 await expect(toggle).not.toBeChecked();
 await toggle.click();
 await checkArrow(1);
 await page.locator('.review-notation td button').nth(1).click();
 await checkArrow(2);
 const comparison = page.locator('.review-comparison');
 await page.locator('.review-notation td button').nth(2).click();
 await expect(comparison.locator('output')).toHaveText(['-0.70','+0.00']);
 await page.locator('.review-notation td button').nth(1).click();
 await expect(comparison.locator('output')).toHaveText(['+0.00','+0.00']);
 await expect(comparison.locator('strong')).toHaveText(['e5', new Chess(positions[1]).move(map[positions[1]].best).san]);
 await expect(page.locator('.review-status')).toHaveCount(0);
 const roundBadges = await page.locator('.game-review-layout .move-quality').evaluateAll(badges =>
   badges.every(el => {
     const style = getComputedStyle(el);
     return style.borderRadius === '50%' && style.width === style.height && style.color === 'rgb(255, 255, 255)';
   }));
 expect(roundBadges).toBe(true);
 await expect(page.locator('.review-graph-card').getByLabel('Move breakdown')).toHaveCount(0);
 const line = page.locator('.review-variations li');
 await expect(line).toHaveCount(3);
 const rows = await line.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
 for (const [i, row] of rows.entries()) {
   expect(row.left).toBeCloseTo(rows[0].left, 0);
   expect(row.width).toBeCloseTo(rows[0].width, 0);
   if (i) expect(row.top).toBeGreaterThanOrEqual(rows[i-1].bottom - 1);
 }
 const lineBox = (await page.locator('.review-lines').boundingBox())!;
 await expect(dialogSummary).toHaveCount(0);
 for (const [i, row] of rows.entries()) {
   const move = (await line.nth(i).locator('.review-candidate').boundingBox())!;
   const full = (await line.nth(i).locator('.review-continuation').boundingBox())!;
   expect(move.y - row.y).toBeLessThanOrEqual(6);
   expect(row.y + row.height - full.y - full.height).toBeLessThanOrEqual(6);
 }
 const graphBox = (await page.locator('.review-graph-card').boundingBox())!;
 if (isMobile) expect(graphBox.y - lineBox.y - lineBox.height).toBeGreaterThanOrEqual(14);
 else expect(lineBox.y - graphBox.y - graphBox.height).toBeGreaterThanOrEqual(14);
 const toolbar = (await summaryToggle.boundingBox())!;
 expect(graphBox.y - toolbar.y - toolbar.height).toBeGreaterThanOrEqual(14);
 const heading = (await line.first().locator('.review-candidate').boundingBox())!;
 const sequence = (await line.first().locator('.review-continuation').boundingBox())!;
 expect(sequence.y - heading.y - heading.height).toBeGreaterThanOrEqual(9);
 const comparisonBox=(await comparison.boundingBox())!;
 expect(comparisonBox.y).toBeGreaterThan(lineBox.y+lineBox.height-1);
 expect(comparisonBox.x).toBeCloseTo(lineBox.x,0);
 const board=(await page.locator('.game-review-layout .board').boundingBox())!,bar=(await page.locator('.review-board-eval .eval-meter').boundingBox())!;expect(bar.x+bar.width).toBeLessThan(board.x);expect(Math.abs(bar.height-board.height)).toBeLessThan(1);
 const score = page.locator('.review-score');
 await page.locator('.review-notation td button').nth(2).click();
 await checkArrow(3);
 await toggle.click();
 await expect(arrow).toHaveCount(0);
 await expect(score).toHaveText('-0.70');
 await expect(score).toHaveCSS('color', 'rgb(255, 255, 255)');
 await expect(score).toHaveCSS('background-color', 'rgb(25, 22, 20)');
 const reviewBoard = page.locator('.game-review-layout .board');
 await reviewBoard.locator('.board-square').first().press('ArrowLeft');
 await expect(page.locator('.review-notation .current > span:last-child')).toHaveText('e5');
 await page.keyboard.press('ArrowRight');
 await expect(page.locator('.review-notation .current > span:last-child')).toHaveText('Nf3');
 await expect(score).toHaveAttribute('data-end', 'top');
 await page.keyboard.press('f');
 await expect(score).toHaveAttribute('data-end', 'bottom');
 await expect(score).toHaveCSS('color', 'rgb(255, 255, 255)');
 await page.getByRole('button',{name:'Share',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Share game',exact:true});await expect(dialog.getByRole('button',{name:'Download PGN',exact:true})).toBeVisible();await expect(dialog.getByRole('button',{name:'Game GIF',exact:true})).toBeVisible();
 await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
 await dialog.getByRole('button', { name: 'Copy PGN', exact: true }).click();
 await expect(dialog.getByText('PGN copied')).toBeVisible();
 const copied = await page.evaluate(() => navigator.clipboard.readText());
 const download = page.waitForEvent('download');
 await dialog.getByRole('button',{name:'Download PGN',exact:true}).click();
 const file = await download;
 expect(file.suggestedFilename()).toMatch(/\.pgn$/);
 expect(copied).toContain('e4');
 expect(copied).toBe(await readFile(await file.path(), 'utf8'));
});

test('game review runs real Stockfish when WASM is served as binary', async ({ page, context, isMobile }) => {
  const game = new Chess();
  const initial = game.fen();
  game.move('e4');
  await page.addInitScript(saved => localStorage.setItem(
    'novachess-library-v2', JSON.stringify({ games: [saved] }),
  ), {
    id: 'engine-fixture', title: 'Engine fixture', created: Date.now(),
    initial, positions: [initial, game.fen()], moves: ['e2e4'], notation: ['e4'],
    result: '1-0', human: 'w', variant: 'chess', kind: 'game', origin: 'archive', folder: 'Games',
  });
  let wasmRequests = 0;
  await context.route('**/engine/stockfish-19-lite-single.wasm', async route => {
    wasmRequests++;
    const response = await route.fetch();
    await route.fulfill({ response, contentType: 'application/octet-stream' });
  });

  await page.goto('/#library/engine-fixture');
  await expect(page.locator('.game-review-layout[aria-busy=false]')).toBeVisible( { timeout: 15000 });
  expect(wasmRequests).toBeGreaterThan(0);
  await expect(page.locator('.review-notation .move-quality')).toHaveCount(1);

  await expect(page.getByRole('heading', { name: 'Game information' })).toHaveCount(0);
  await expect(page.locator('.page-subtitle')).toHaveCount(0);
  await expect(page.getByText('Stockfish 19 Lite', { exact: false })).toHaveCount(0);
  const stats = page.locator('.review-count-card .review-performance');
  await expect(stats.locator('th')).toHaveText(['Est. rating', 'Avg. loss (cp)']);
  await expect(stats.locator('th').last()).toHaveCSS('white-space', 'nowrap');
  await expect(stats.locator('th br')).toHaveCount(0);
  for (const row of await stats.locator('tr').all()) {
    const cells = row.locator('td');
    await expect(cells.first()).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(cells.last()).toHaveCSS('color', 'rgb(255, 255, 255)');
  }
  await expect(stats.locator('td[data-side]')).toHaveText(['—','—']);
  await expect(page.locator('.review-move-breakdown thead th').first()).toHaveAttribute('aria-description','Win');
  await expect(page.locator('.review-move-breakdown thead th').last()).toHaveAttribute('aria-description','Loss');
  for (const side of [0,1]) {
    const rating = (await stats.locator('td[data-side]').nth(side).boundingBox())!;
    const count = (await page.locator('.review-categories tr').first().locator('td').nth(side).boundingBox())!;
    expect(rating.x + rating.width/2).toBeCloseTo(count.x + count.width/2, 0);
  }
  const meter = page.locator('.review-board-eval .eval-meter');
  const score = meter.locator('.review-score');
  await expect(score).toHaveText(/^[+-][0-9.]+$/);
  const rail = (await meter.boundingBox())!;
  const label = (await score.boundingBox())!;
  expect(label.x).toBeGreaterThanOrEqual(rail.x);
  expect(label.x + label.width).toBeLessThanOrEqual(rail.x + rail.width);
  expect(label.y).toBeGreaterThanOrEqual(rail.y);
  expect(label.y + label.height).toBeLessThanOrEqual(rail.y + rail.height);
  if (!isMobile) expect(rail.y).toBeLessThan(80);

  const sizes = await stats.evaluate(panel => {
    const [rating, loss] = panel.querySelectorAll('tr td:first-child');
    return { rating: parseFloat(getComputedStyle(rating).fontSize), loss: parseFloat(getComputedStyle(loss).fontSize) };
  });
  expect(sizes.rating).toBeGreaterThan(sizes.loss);
  await page.getByRole('button',{name:'See Game',exact:true}).click();
  const replay = page.locator('.game-review-layout .board-navigation');
  expect((await replay.boundingBox())!.height).toBeLessThanOrEqual(37);
  if (!isMobile) {
    const board = (await page.locator('.game-review-layout .board').boundingBox())!;
    const analysis = (await page.locator('.review-lines').boundingBox())!;
    const moves = (await page.locator('.review-notation-card').boundingBox())!;
    expect(analysis.x).toBeGreaterThan(board.x + board.width);
    expect(moves.x).toBeGreaterThan(analysis.x + analysis.width);
    const controls = (await replay.boundingBox())!;
    expect(Math.abs(moves.y + moves.height - controls.y - controls.height)).toBeLessThan(1);
    expect(Math.abs(moves.y - board.y)).toBeLessThan(1);
    const graph = (await page.locator('.review-graph-card').boundingBox())!;
    expect(Math.abs(graph.y - board.y)).toBeLessThan(1);
    expect(analysis.y).toBeGreaterThan(graph.y + graph.height);
    expect(graph.x).toBeCloseTo(analysis.x, 0);
    expect(graph.x + graph.width).toBeCloseTo(analysis.x + analysis.width, 0);
    const checkPanelAlignment = async () => {
      await expect.poll(async () => page.locator('.game-review-layout').evaluate(layout => {
        const bottom = (selector: string) => layout.querySelector(selector)!.getBoundingClientRect().bottom;
        return Math.max(...['.review-comparison'].map(card => Math.abs(bottom(card)-bottom('.board'))));
      })).toBeLessThan(1);
    };
    await checkPanelAlignment();
    const layout = page.locator('.game-review-layout');
    for (const width of [1280, 1600, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await checkPanelAlignment();
      await expect.poll(() => layout.evaluate(el => {
        const board = el.querySelector('.board')!.getBoundingClientRect();
        const lines = el.querySelectorAll('.review-variations li');
        const moves = el.querySelector('.review-notation-card')!.getBoundingClientRect();
        const left = lines[0].getBoundingClientRect().left - board.right;
        const right = moves.left - lines[2].getBoundingClientRect().right;
        return Math.abs(left - right);
      })).toBeLessThan(1);
    }
    const gaps = await layout.evaluate(el => {
      const workspace = el.closest('.workspace')!.getBoundingClientRect();
      const board = el.querySelector('.review-board-eval')!.getBoundingClientRect();
      const graph = el.querySelector('.review-graph-card')!.getBoundingClientRect();
      return [el.querySelector('.review-board-eval .eval-meter')!.getBoundingClientRect().left - workspace.left, graph.left - board.right, workspace.right - el.querySelector('.review-notation-card')!.getBoundingClientRect().right];
    });
    expect(gaps[0]).toBeCloseTo(68, 0);
    expect(gaps[1]).toBeCloseTo(44, 0);
    expect(gaps[2]).toBeCloseTo(gaps[0], 0);
    const notation = (await layout.locator('.review-notation-card').boundingBox())!;
    const boxes = await layout.locator('.review-variations li').evaluateAll(cards =>
      cards.map(card => card.getBoundingClientRect().toJSON()));
    expect(notation.x - boxes[2].right).toBeCloseTo(gaps[1], 0);
    expect(boxes[1].top).toBeCloseTo(boxes[0].bottom, 0);
    expect(boxes[0].width).toBeCloseTo((await layout.locator(".review-graph-card").boundingBox())!.width, 0);
    await expect.poll(async () => {
      const bounds = (await layout.boundingBox())!;
      const panel = (await page.locator('.review-notation-card').boundingBox())!;
      return Math.abs(bounds.x + bounds.width - panel.x - panel.width);
    }).toBeLessThan(1);
  }

  await page.setViewportSize(isMobile ? { width: 390, height: 650 } : { width: 1440, height: 720 });
  await expect.poll(async () => {
    const controls = (await replay.boundingBox())!;
    const viewportBottom = await page.evaluate(() => innerHeight);
    return controls.y + controls.height <= viewportBottom;
  }).toBe(true);
});

test('saved reviews show both second-move king advances as Brilliant', async ({page}) => {
 const board = new Chess(), positions = [board.fen()];
 const notation = ['e4','e5','Ke2','Ke7','Ke1','Ke8','Ke2','Ke7'];
 const moves = notation.map(san => {
   const move = board.move(san);
   positions.push(board.fen());
   return move.from + move.to;
 });
 const review = notation.map((move,ply) => ({
   move,ply,label:'Mistake',loss:130,score:0,afterScore:0,best:moves[ply],concept:'Opening play'
 }));
 const game = {id:'kings',title:'King moves',country:'CA',opponent:'Maple',humanRating:1600,opponentRating:1823,initial:positions[0],positions,notation,moves,review,
   variant:'chess',human:'w',result:'*',created:Date.now(),folder:'Games',kind:'game'};
 await page.addInitScript(game => localStorage.setItem('novachess-library-v2',JSON.stringify({games:[game]})),game);
 await page.goto('/#library/kings');
 await expect(page.locator('.review-move-breakdown tbody tr').filter({has:page.getByRole('img',{name:'Brilliant',exact:true})}).locator('td')).toHaveText(['1','1']);
 await page.getByRole('button',{name:'See Game',exact:true}).click();
 const player = page.locator('.game-review-layout .player-top');
 await expect(player.locator('b')).toHaveText('Maple');
 await expect(player.locator('b > .player-country-flag:first-child')).toHaveAccessibleName('Canada');
 const rating = player.locator('.board-rating');
 await expect(rating).toHaveText('1823');
 await expect(rating).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 const offsets = await page.locator('.game-review-layout .board-player-label .board-rating').evaluateAll(ratings =>
   ratings.map(rating => {
     const baseline = (element: Element) => {
       const marker = document.createElement('span');
       marker.style.display = 'inline-block';
       element.append(marker);
       const y = marker.getBoundingClientRect().bottom;
       marker.remove();
       return y;
     };
     return baseline(rating) - baseline(rating.previousElementSibling!);
   }));
 expect(offsets).toEqual([0, 0]);
 const badges = page.locator('.review-notation .quality-brilliant');
 await expect(badges).toHaveCount(2);
 await expect(page.locator('.review-notation tbody tr').nth(1).getByRole('img',{name:'Brilliant'})).toHaveCount(2);
 await badges.first().click();
 await expect(page.locator('.board-move-badge .quality-brilliant')).toBeVisible();
});

test('Review explores, revisits and removes alternate moves without editing the game', async ({page}) => {
  const board = new Chess(), positions = [board.fen()];
  const notation = ['e4','e5','Nf3'];
  const moves = notation.map(san => {
    const move = board.move(san);
    positions.push(board.fen());
    return move.from + move.to;
  });
  const review = notation.map((move,ply) => ({
    move,ply,label:'Good',loss:0,score:0,afterScore:0,best:moves[ply],concept:'Opening play'
  }));
  const saved = {id:'branches',title:'Branches',initial:positions[0],positions,notation,moves,review,
    variant:'chess',human:'w',result:'*',created:Date.now(),folder:'Games',kind:'game'};
  await page.addInitScript(game => localStorage.setItem('novachess-library-v2',JSON.stringify({games:[game]})),saved);
  await page.goto('/#library/branches');
  await page.getByRole('button',{name:'See Game',exact:true}).click();
  const square = (name:string) => page.locator(`.game-review-layout .board-square[aria-label^="${name},"]`);
  async function move(from:string, to:string) {
    await square(from).click();
    await square(to).click();
  }
  const alternatives = page.locator('.review-alternate');
  const current = page.locator('.review-notation .current');
  await move('e2','e4');
  await expect(alternatives).toHaveCount(0);
  await move('c7','c5');
  await expect(page.locator('.review-comparison strong')).toHaveText(['c5','e5']);
  await expect(current).toContainText('c5');
  await expect(page.locator('.review-score')).toHaveText(/^[+-]/);
  const lines = page.locator('.review-candidate b');
  await expect(lines).toHaveText(Array(3).fill(/^[A-Za-z]/),{timeout:15000});
  await expect(page.locator('.review-candidate small')).toHaveCount(0);
  const variation = page.locator('.review-continuation').first();
  await expect(variation.locator('span').first()).toHaveText(/^2\.[A-Za-z]/);
  await expect(variation.locator('span').nth(1)).toBeVisible();
  const graph = page.locator('.review-graph-card');
  await expect(graph).toHaveCSS('border-top-width','4px');
  await expect(graph).not.toContainText(/Evaluation|moves/);
  const after = new Chess(positions[1]);
  after.move('c5');
  for (const san of await lines.allTextContents()) expect(after.moves()).toContain(san);
  const squares = page.locator('.game-review-layout .board-square');
  const snapshot = () => squares.evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
  const original = await snapshot();
  const timeline = page.getByRole('slider', {name:'Replay position'});
  const width = (await timeline.boundingBox())!.width;
  await timeline.hover({position:{x:2, y:8}});
  await expect(square('e2')).toHaveAttribute('aria-label', 'e2, white pawn');
  await timeline.hover({position:{x:width - 2, y:8}});
  await expect(square('f3')).toHaveAttribute('aria-label', 'f3, white knight');
  await expect(timeline).toHaveValue('1');
  await expect(current).toContainText('c5');
  await page.mouse.move(0,0);
  await expect.poll(snapshot).toEqual(original);
  await page.locator('.review-notation tbody tr').first().locator('button').first().hover();
  await expect(square('c5')).toHaveAttribute('aria-label', 'c5, empty');
  await page.mouse.move(0,0);
  await expect.poll(snapshot).toEqual(original);
  await lines.first().hover();
  await expect.poll(snapshot).not.toEqual(original);
  const candidate = await snapshot();
  await variation.locator('span').nth(1).hover();
  await expect.poll(snapshot).not.toEqual(candidate);
  await expect(current).toContainText('c5');
  const bounds = await variation.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return Array.from(el.querySelectorAll('span'), s => {
      const box = s.getBoundingClientRect();
      return box.left >= rect.left - 1 && box.right <= rect.right + 1 && box.bottom <= rect.bottom + 1;
    });
  });
  expect(bounds.every(Boolean)).toBe(true);
  await page.mouse.move(0,0);
  await expect.poll(snapshot).toEqual(original);
  await move('g1','f3');
  await page.keyboard.press('ArrowLeft');
  await expect(current).toContainText('c5');
  await page.keyboard.press('ArrowRight');
  await expect(current).toContainText('Nf3');
  await page.keyboard.press('ArrowLeft');
  await move('d2','d4');
  await expect(alternatives).toHaveCount(3);
  const panel = page.locator('.review-notation-card');
  await expect(panel.getByRole('button',{name:'Return to game'})).toHaveCount(0);
  await expect(page.locator('.review-comparison svg')).toHaveCount(0);
  const fills = await page.locator('.review-comparison > div').evaluateAll(
    cells => cells.map(cell => getComputedStyle(cell).backgroundColor));
  expect(new Set(fills).size).toBe(2);
  const branches = panel.locator('.review-branch');
  await expect(branches).toHaveCount(2);
  await expect(branches.first().locator('.review-alternate')).toHaveText(['1…c5','2.Nf3']);
  const [c5, nf3, d4] = await alternatives.evaluateAll(items => items.map(item => item.getBoundingClientRect()));
  expect(nf3.top).toBeCloseTo(c5.top, 0);
  expect(nf3.left).toBeGreaterThan(c5.right);
  expect(d4.top).toBeGreaterThan(nf3.top);
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  const number = (await page.locator('.review-notation th').first().boundingBox())!;
  for (const alternate of await alternatives.all()) {
    expect((await alternate.boundingBox())!.x).toBeGreaterThanOrEqual(number.x + number.width);
  }
  await page.getByRole('button',{name:'Show summary'}).click();
  await expect(page.locator('.review-move-breakdown tr').filter({has:page.getByRole('img',{name:'Book',exact:true})}).locator('td')).toHaveText(['2','1']);
  await page.getByRole('button',{name:'See Game',exact:true}).click();
  await expect(alternatives.locator('.lucide-git-branch')).toHaveCount(0);
  await alternatives.getByText('d4',{exact:true}).click({button:'right'});
  await expect(page.getByRole('group',{name:'Alternate move options'})).toHaveCSS('background-color','rgb(36, 29, 25)');
  await page.getByRole('button',{name:'Delete move'}).click();
  await expect(current).toContainText('c5');
  await expect(alternatives).toHaveCount(2);
  await alternatives.getByText('Nf3',{exact:true}).click();
  await page.getByRole('button',{name:'Options for c5'}).click();
  await page.getByRole('button',{name:'Clear all alternates'}).click();
  await expect(current).toContainText('e4');
  await expect(alternatives).toHaveCount(0);
  await move('c7','c6');
  await alternatives.getByText('c6',{exact:true}).click({button:'right'});
  await page.getByRole('button',{name:'Make main line'}).click();
  await expect(current).toContainText('c6');
  await expect(alternatives.getByText('e5',{exact:true})).toBeVisible();
  await alternatives.getByText('e5',{exact:true}).click();
  await expect(current).toContainText('e5');
  await page.keyboard.press('ArrowLeft');
  await expect(square('c7')).toHaveAttribute('aria-label','c7, black pawn');
  await page.keyboard.press('ArrowRight');
  await expect(current).toContainText('e5');
  await timeline.click({position:{x:width - 2, y:8}});
  await page.mouse.move(0,0);
  await expect(timeline).toHaveValue('3');
  await expect(square('f3')).toHaveAttribute('aria-label', 'f3, white knight');
  const game = await page.evaluate(() => JSON.parse(localStorage.getItem('novachess-library-v2')!).games[0]);
  expect(game.moves).toEqual(moves);
  expect(game.positions).toEqual(positions);
});

test('review line badges follow the evaluation sign independently of rank', async ({page}) => {
  const board = new Chess();
  const initial = board.fen();
  board.move('e4');
  const game = {id:'badges', title:'Badges', initial, positions:[initial,board.fen()],
    moves:['e2e4'], notation:['e4'], human:'w', variant:'chess', result:'*', created:Date.now(),
    folder:'Games', kind:'game', review:[{ply:0,move:'e4',label:'Good',loss:0,score:0,afterScore:0,best:'e2e4'}]};
  await page.addInitScript(g => localStorage.setItem('novachess-library-v2',JSON.stringify({games:[g]})),game);
  await page.route('**/engine/stockfish-19-lite-single.js', route => route.fulfill({
    contentType:'application/javascript', body:`
      onmessage = ({data}) => {
        if (data === 'uci') postMessage('uciok');
        if (data === 'isready') postMessage('readyok');
        if (data.startsWith('go ')) {
          postMessage('info depth 20 multipv 1 score cp 75 pv e2e4 e7e5 g1f3');
          postMessage('info depth 20 multipv 2 score cp 0 pv d2d4 d7d5 c2c4');
          postMessage('info depth 20 multipv 3 score cp -42 pv c2c4 e7e5 b1c3');
        }
      }`
  }));
  await page.goto('/#library/badges');
  await page.getByRole('button',{name:'See Game',exact:true}).click();
  const badges = page.locator('.review-candidate strong');
  await expect(badges).toHaveText(['0.75','0.00','-0.42']);
  await expect(badges.nth(1)).not.toHaveAttribute('data-side', /.+/);
  for (const [index, bg, fg] of [[0,255,0],[2,0,255]]) {
    await expect(badges.nth(index)).toHaveCSS('background-color', `rgb(${bg}, ${bg}, ${bg})`);
    await expect(badges.nth(index)).toHaveCSS('color', `rgb(${fg}, ${fg}, ${fg})`);
  }
});
