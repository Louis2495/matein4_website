import {test,expect} from '@playwright/test';
test('Speedrun artwork matches other variants at phone width',async({page})=>{await page.setViewportSize({width:390,height:664});await page.goto('/#variants');await page.getByRole("button",{name:"Computer",exact:true}).click();const speed=(await page.locator('.speedrun-picture').boundingBox())!,other=(await page.locator('.variant-picture').first().boundingBox())!;expect(speed.width).toBe(other.width);expect(speed.height).toBe(other.height);});
test('mobile puzzle buttons are directly below the board, above settings and visible without scrolling',async({page})=>{await page.setViewportSize({width:390,height:664});await page.goto('/#puzzles');const hint=page.getByRole('button',{name:'Hint',exact:true}),skip=page.getByRole('button',{name:'Skip',exact:true});await expect(hint).toBeVisible();const b=(await page.locator('.puzzle-board .board-frame').boundingBox())!,h=(await hint.boundingBox())!,s=(await skip.boundingBox())!;expect(h.y).toBeGreaterThanOrEqual(b.y+b.height);expect(h.y-b.y-b.height).toBeLessThan(36);expect(h.y+h.height).toBeLessThan(610);expect(s.y).toBe(h.y);await skip.click();await expect(hint).toBeVisible();await page.setViewportSize({width:1440,height:1000});await expect(page.locator('.side-panels > .puzzle-actions-right')).toBeVisible();await expect(page.locator('.board-column > .puzzle-actions-right')).toBeHidden();});

test('Puzzle mode buttons match the Hint and Skip columns', async ({ page, isMobile }) => {
  await page.goto('/#puzzles');
  const board = page.locator('.puzzle-board .board');
  await expect(board).toBeVisible();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (const [mode, action] of [['Daily puzzle', 'Hint'], ['Guess the eval', 'Skip']]) {
    await expect(button(mode)).toBeVisible();
    await expect(async () => {
      const b = (await board.boundingBox())!;
      const target = (await button(action).boundingBox())!;
      const box = (await button(mode).boundingBox())!;
      expect(box.x).toBeCloseTo(target.x, 0);
      expect(box.width).toBeCloseTo(target.width, 0);
      expect(box.height).toBeCloseTo(target.height, 0);
      if (isMobile) expect(box.y).toBeGreaterThan(target.y + target.height);
      else expect(box.y + box.height).toBeCloseTo(b.y + b.height, 0);
    }).toPass({ timeout: 5000 });
  }
  if (!isMobile) {
    await page.setViewportSize({ width: 1280, height: 550 });
    await page.getByRole('slider', { name: 'Resize board', exact: true }).press('ArrowLeft');
    await expect(async () => {
      const b = (await board.boundingBox())!;
      const hint = (await button('Hint').boundingBox())!;
      const daily = (await button('Daily puzzle').boundingBox())!;
      expect(daily.y + daily.height).toBeCloseTo(b.y + b.height, 0);
      expect(daily.y).toBeGreaterThan(hint.y + hint.height);
    }).toPass({ timeout: 5000 });
  }
  await button('Daily puzzle').click();
  await expect(page).toHaveURL(/#puzzles\/daily$/);
  await button('Adaptive practice').click();
  await button('Guess the eval').click();
  await expect(page).toHaveURL(/#puzzles\/eval$/);
});
