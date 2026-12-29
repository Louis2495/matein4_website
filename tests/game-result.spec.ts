import { test, expect } from '@playwright/test';
import { Chess } from 'chess.js';

test('computer game result can be dismissed outside the message and opened for review', async ({ page }) => {
  const board = new Chess(), initial = board.fen();
  board.move('e4');
  const game = { id:'finished-local', title:'Finished game', created:Date.now(), initial, variant:'chess', moves:['e2e4'], notation:['e4'], positions:[initial,board.fen()], result:'1-0', human:'w', folder:'Games', kind:'game', origin:'novachess', opponent:'Computer', botRating:1023 };
  await page.addInitScript(game => localStorage.setItem('novachess-library-v2', JSON.stringify({activeGame:game,games:[game]})), game);
  await page.goto('/#play/resume');
  const message = page.locator('.game-result-banner');
  await expect(message.locator('img')).toHaveCount(0);
  await message.getByText('You Won', {exact:true}).click();
  await expect(message).toBeVisible();
  await expect(message.locator(".win-confetti")).toHaveCount(1);
  await expect(message).not.toContainText("made the difference");
  const bounds = (await page.locator('.play-match .board').boundingBox())!;
  await page.mouse.click(bounds.x+8,bounds.y+8);
  await expect(message).toHaveCount(0);
  const sidebar = page.locator('.match-sidebar');
  const moves = await sidebar.locator('.card').filter({ has: page.getByRole('heading', { name: 'Moves', exact: true }) }).boundingBox();
  const review = await sidebar.getByRole('button', { name: 'Review game', exact: true }).boundingBox();
  const newGame = await sidebar.getByRole('button', { name: 'New game', exact: true }).boundingBox();
  expect(review!.x).toBeCloseTo(moves!.x, 0);
  expect(review!.y).toBeCloseTo(newGame!.y, 0);
  expect(newGame!.x + newGame!.width).toBeCloseTo(moves!.x + moves!.width, 0);
  await page.reload();
  await message.getByRole('button', {name:'Game review',exact:true}).click();
  await expect(page).toHaveURL(/#library\/finished-local/);
  await expect(page.locator('.game-review-layout')).toBeVisible();
  const computer = page.locator('.review-performance [data-side=black]');
  await expect(computer).toHaveAccessibleName('Estimated rating Needs 8 non-book moves.');
  await expect(computer).toHaveText('—');
  await expect(page.locator('.review-performance [data-side=white]')).toHaveAccessibleName(/^Estimated rating/);
  await expect(page.getByText('Game details', {exact:true})).toHaveCount(0);
});

test("a custom computer rating applies in play but cannot substitute for a short review", async ({ page }) => {
  await page.goto("/#play");
  await page.getByRole("button", {name:"Computer", exact:true}).click();
  const card = page.locator(".standard-play-hub.setup-active");
  const box = (await card.boundingBox())!;
  expect(Math.abs(box.y + box.height / 2 - page.viewportSize()!.height / 2)).toBeLessThan(64);
  const settings = (await card.locator(".play-rating-mode").boundingBox())!;
  const start = page.getByRole("button", { name:"Start game", exact:true });
  expect((await start.boundingBox())!.y - settings.y - settings.height).toBeGreaterThan(28);
  await page.getByLabel("Your starting rating").fill("1023");
  await page.getByLabel("Custom", {exact:true}).check();
  await page.getByLabel("Rating", {exact:true}).fill("1023");
  await page.getByRole("group",{name:"Your color"}).getByRole("button",{name:"Black",exact:true}).click();
  await start.click();
  await expect(page.locator(".play-match .board-player-label.player-top .board-rating")).toHaveText("1023");
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("novachess-library-v2") || "{}").activeGame?.moves.length,
  ),{timeout:15000}).toBe(1);
  const board = page.locator(".play-match .board");
  for (const square of ["e7","e5"]) await board.getByRole("button", {name:new RegExp("^"+square+",")}).click();
  await page.getByRole("button",{name:"Resign",exact:true}).click();
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("novachess-library-v2") || "{}");
    return [saved.activeGame?.humanRating, saved.localRating, saved.localRatedGames];
  })).toEqual([1023,923,1]);
  await page.getByRole("button",{name:"Game review",exact:true}).click();
  await expect(page.locator(".review-performance [data-side=white]")).toHaveText("—");
  await expect(page.locator(".review-performance [data-side=black]")).toHaveAccessibleName(/^Estimated rating/);
});

test('review estimates use only the moves and round both sides to the nearest 50', async ({page}) => {
  const board = new Chess('r2q1rk1/3nbppp/3pb3/6P1/p2pPB1P/1P3PN1/PP1Q4/2KR1B1R w - - 0 19');
  const positions = [board.fen()];
  const notation = 'Kb1 Bxb3 Rc1 Nc5 Nf5 a3 Rxc5 Bxa2+ Kxa2 axb2+ Kxb2 dxc5 Bc4 Ra4 Qd3 g6 Nxe7+ Qxe7'.split(' ');
  const moves = notation.map(san => {
    const m = board.move(san);
    positions.push(board.fen());
    return m.from + m.to;
  });
  const review = notation.map((move,ply) => ({
    move, ply, label:'Good', loss:ply % 2 ? 35 : 15, score:0, afterScore:ply % 2 ? 35 : -15,
  }));
  const games = [1023,2194].map(botRating => ({
    id:String(botRating), title:'Standard', created:Date.now(), variant:'chess', kind:'game',
    origin:'novachess', initial:positions[0], positions, notation, moves, review,
    human:'w', opponent:'Computer', botRating, result:'1-0', folder:'Games',
  }));
  await page.addInitScript(games => localStorage.setItem('novachess-library-v2',JSON.stringify({games})),games);
  const estimates = page.locator('.review-performance td[data-side]');
  for (const game of games) {
    await page.goto('/#library/' + game.id);
    // The two estimates before rounding are approximately 2295 and 2088.
    await expect(estimates).toHaveText(['2300', '2100']);
    await page.getByRole('button',{name:'See Game'}).click();
  }
});

test("A missing date on an older game doesn't prevent the library opening", async ({page}) => {
  const board = new Chess(), initial = board.fen();
  board.move("e4");
  const record = {id:"undated",title:"Old game",kind:"game",folder:"Games",origin:"novachess",
    result:"1-0",human:"w",variant:"chess",initial,positions:[initial,board.fen()],moves:["e2e4"],notation:["e4"]};
  await page.addInitScript(game=>localStorage.setItem("novachess-library-v2",JSON.stringify({games:[game]})),record);
  await page.goto("/#home");
  await expect(page.locator(".recent-game-entry")).toContainText("Date unavailable");
  await page.goto("/#library");
  await expect(page.locator(".saved-game-card").filter({hasText:"Old game"})).toContainText("Date unavailable");
});
