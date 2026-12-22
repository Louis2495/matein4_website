import {test,expect} from '@playwright/test';
test('encyclopedia exposes practical articles, accent-insensitive search, and defining move orders',async({page})=>{
 await page.goto('/#learn/encyclopedia');await page.getByLabel('Search encyclopedia').fill('reti maneuver');await expect(page.locator('.encyclopedia-entry h2')).toHaveText('Reti maneuver');await expect(page.locator('.encyclopedia-article-section')).toContainText('King geometry');
 await page.getByLabel('Search encyclopedia').fill('Lucena');await expect(page.locator('.encyclopedia-entry')).toContainText('Building a bridge');
 await page.getByLabel('Search encyclopedia').fill('Amar Opening');await page.locator('.encyclopedia-index>button').first().click();await expect(page.locator('.encyclopedia-entry')).toContainText('Defining move order');
});

test("encyclopedia keeps the filters together and shows only the moves in opening notation", async ({ page }) => {
  await page.goto("/#learn/encyclopedia");
  const search = page.getByLabel("Search encyclopedia");
  const category = page.getByLabel("Encyclopedia category");
  await category.selectOption("Openings");
  await search.fill("Amar Opening");
  await expect(page.locator(".encyclopedia-article-section p")).toHaveText("1. Nh3");
  await expect(page.locator(".encyclopedia-entry .pill, .encyclopedia-entry > svg, .encyclopedia-related, .encyclopedia-topics")).toHaveCount(0);
  const left = (await search.boundingBox())!;
  const right = (await category.boundingBox())!;
  expect(left.x + left.width).toBeLessThan(right.x);
  expect(Math.abs(left.y + left.height / 2 - right.y - right.height / 2)).toBeLessThan(3);
});
