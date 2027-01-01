import {test,expect} from '@playwright/test';

test('practice randomizes comparable puzzles and skips the current one', async ({ page }) => {
  const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  await page.route('**/data/puzzles.json', route => route.fulfill({ json: [
    { id: 'near-a', fen, moves: ['e2e4', 'e7e5'], sourceRating: 1200, themes: ['opening'] },
    { id: 'near-b', fen, moves: ['d2d4', 'd7d5'], sourceRating: 1240, themes: ['fork'] },
    { id: 'far', fen, moves: ['c2c4', 'c7c5'], sourceRating: 2200, themes: ['opening'] },
  ] }));
  await page.addInitScript(() => {
    Math.random = () => sessionStorage.getItem('second-practice-visit') ? 0.99 : 0;
  });
  const board = page.locator('.puzzle-board');
  await page.goto('/#puzzles');
  await expect(board).toHaveAttribute('data-puzzle-id', 'near-a');
  await page.evaluate(() => sessionStorage.setItem('second-practice-visit', 'yes'));
  await page.reload();
  await expect(board).toHaveAttribute('data-puzzle-id', 'near-b');
  await page.getByRole('button', { name: 'Skip', exact: true }).filter({ visible: true }).click();
  await expect(board).toHaveAttribute('data-puzzle-id', 'near-a');
});
