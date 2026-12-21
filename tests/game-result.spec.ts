import { test, expect } from '@playwright/test';
import { Chess } from 'chess.js';

test('computer game result can be dismissed outside the message and opened for review', async ({ page }) => {
  const board = new Chess(), initial = board.fen();
  board.move('e4');
  const game = { id:'finished-local', title:'Finished game', created:Date.now(), initial, variant:'chess', moves:['e2e4'], notation:['e4'], positions:[initial,board.fen()], result:'1-0', human:'w', folder:'Games', kind:'game', origin:'novachess', opponent:'Computer', botRating:1200 };
  await page.addInitScript(game => localStorage.setItem('novachess-library-v2', JSON.stringify({activeGame:game,games:[game]})), game);
  await page.goto('/#play/resume');
  const message = page.locator('.game-result-banner');
  await expect(message.locator('img')).toHaveCount(0);
  await message.getByText('Nice win!', {exact:true}).click();
  await expect(message).toBeVisible();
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
});
