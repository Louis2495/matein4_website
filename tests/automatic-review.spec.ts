import {test,expect} from '@playwright/test';
import {Chess} from 'chess.js';
for (const [human, title, score, outcome] of [
  ['w', 'You Won', '1 – 0', '1-0'],
  ['b', 'White Wins', '1 – 0', '1-0'],
  ['w', 'Black Wins', '0 – 1', '0-1'],
  ['b', 'Draw', '½ – ½', '1/2-1/2'],
] as const) {
  test(`result banner is centered and shows "${title}"`, async ({ page }) => {
    const initial = new Chess().fen();
    await page.addInitScript(game => localStorage.setItem(
      'novachess-library-v2', JSON.stringify({ activeGame: game, profile: {name:"Sam"} }),
    ), {
      id: 'finished', title: 'Standard', created: Date.now(), initial,
      positions: [initial], moves: [], notation: [], result: outcome,
      human, variant: 'chess', folder: 'Games', origin: 'novachess',
    });
    await page.goto('/#play/resume');
    const banner = page.locator('.board-result-overlay .game-result-banner');
    await expect(banner.getByText(title, { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(banner.locator('img')).toHaveCount(0);
    await expect(banner.locator('.result-score b')).toHaveText(score);
    await expect(banner.locator('.win-confetti')).toHaveCount(title === 'You Won' ? 1 : 0);
    await expect(banner.locator('.result-score span')).toHaveText(human === 'w' ? ['Sam','Computer'] : ['Computer','Sam']);
    await expect(banner.locator('p')).toHaveCount(0);

    const board = (await page.locator('.play-match .board').boundingBox())!;
    const result = (await banner.boundingBox())!;
    expect(Math.abs(board.x + board.width / 2 - result.x - result.width / 2)).toBeLessThan(2);
    expect(Math.abs(board.y + board.height / 2 - result.y - result.height / 2)).toBeLessThan(2);
    const next = banner.getByRole('button',{name:'New game'});
    expect((await next.boundingBox())!.y).toBeGreaterThan((await banner.getByRole('button',{name:'Game review'}).boundingBox())!.y);
    await next.click();
    await expect(page).toHaveURL(/#play$/);
    await expect(banner).toHaveCount(0);
  });
}
test('review starts automatically and shows an open book for opening moves',async({page})=>{
 const c=new Chess(),initial=c.fen();c.move('e4');await page.addInitScript(g=>localStorage.setItem('novachess-library-v2',JSON.stringify({games:[g]})),{id:'auto',title:'Automatic',created:Date.now(),initial,positions:[initial,c.fen()],moves:['e2e4'],notation:['e4'],result:'1-0',human:'w',variant:'chess',folder:'Games',origin:'archive'});await page.goto('/#library/auto');await expect(page.getByRole('status').filter({hasText:'Review complete.'})).toBeVisible({timeout:30000});await expect(page.locator('.review-notation .move-quality[aria-label=Book] svg')).toBeVisible();await expect(page.locator('.board-move-badge .move-quality')).toBeVisible();
});
test('background evaluation warms review without sharing weakened computer scores',async({page})=>{
 await page.addInitScript(()=>{(window as any).__reviewCalls=[];const Native=window.Worker;window.Worker=class extends Native{fen='';constructor(url:any,options?:any){super(url,options);const send=this.postMessage.bind(this);this.postMessage=((m:any)=>{if(typeof m==='string'&&m.startsWith('position fen '))this.fen=m.slice(13);if(typeof m==='string'&&m.startsWith('go '))(window as any).__reviewCalls.push({fen:this.fen,command:m});send(m);}) as any;}};});
 await page.goto('/#play');await page.getByRole("button",{name:"Computer",exact:true}).click();await page.getByRole("group", { name: "Your color" }).getByRole("button", { name: "White", exact: true }).click();
  await page.getByRole('button',{name:'Start game',exact:true}).click();await expect.poll(()=>page.evaluate(()=>(window as any).__reviewCalls.filter((c:any)=>c.command.includes('depth 18')).length)).toBeGreaterThan(0);await page.waitForTimeout(1200);
 const board=page.locator('.play-match .board');await board.getByRole('button',{name:'e2, white pawn',exact:true}).click();await board.getByRole('button',{name:'e4, empty',exact:true}).click();await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('novachess-library-v2')!).activeGame.moves.length)).toBe(2);await page.waitForTimeout(1800);
 const id=await page.evaluate(()=>JSON.parse(localStorage.getItem('novachess-library-v2')!).activeGame.id);await page.goto('/#library/'+id);await expect(page.getByRole('status').filter({hasText:'Review complete.'})).toBeVisible({timeout:30000});await expect(page.locator('.review-notation .move-quality')).toHaveCount(2);
});

test("Game Review restores every move from a compact online game history", async ({ page }) => {
  const board = new Chess();
  const initial = board.fen();
  const moves = ["e2e4", "e7e5", "g1f3"];
  const notation = moves.map(move => board.move(move).san);
  const game = {
    id: "online-team-compact", title: "Team Chess", created: Date.now(), initial,
    positions: [initial, board.fen()], moves, notation, result: "1-0",
    human: "w", variant: "chess", folder: "Games", origin: "novachess",
  };
  await page.addInitScript(saved => {
    localStorage.setItem("novachess-library-v2", JSON.stringify({ games: [saved] }));
  }, game);
  await page.goto("/#library/online-team-compact");
  await expect(page.getByRole("status").filter({ hasText: "Review complete." })).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".review-notation .move-quality")).toHaveCount(3);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("novachess-library-v2")!).games[0]);
  expect(stored.positions).toHaveLength(4);
  expect(stored.review).toHaveLength(3);
});
