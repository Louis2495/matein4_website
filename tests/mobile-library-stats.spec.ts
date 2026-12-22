import {test,expect} from '@playwright/test';
test('phone Library sections share one row and Speedrun stats stop at 3050',async({page})=>{
 await page.setViewportSize({width:390,height:664});await page.goto('/#library');await expect(page.locator('.library-categories button')).toHaveCount(3);const boxes=await page.locator('.library-categories button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right};}));expect(boxes).toHaveLength(3);expect(Math.max(...boxes.map(b=>b.y))-Math.min(...boxes.map(b=>b.y))).toBeLessThan(1);expect(boxes[2].right).toBeLessThan(390);await page.goto('/#stats');await page.getByRole('group',{name:'Stats sections'}).getByRole('button',{name:'Variants',exact:true}).click();await expect(page.locator('.speedrun-rating')).toHaveCount(60);await expect(page.locator('.speedrun-rating').last()).toContainText('3050');
});
test('mobile resize arrow is small and separated from the top right corner',async({page})=>{
 await page.setViewportSize({width:390,height:664});
 await page.goto('/#analysis');
 const handle=page.getByRole('slider',{name:'Resize board',exact:true});
 await expect(handle).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await expect(handle).toHaveCSS('border-width','0px');
 const board=(await page.locator('.analysis-layout .board').boundingBox())!;
 const arrow=(await handle.locator('svg').boundingBox())!;
 expect(arrow.width).toBeLessThan(16);
 expect(arrow.height).toBeLessThan(16);
 expect(board.y - arrow.y - arrow.height).toBeGreaterThanOrEqual(3);
 expect(board.y - arrow.y - arrow.height).toBeLessThan(12);
 expect(board.x + board.width - arrow.x - arrow.width).toBeCloseTo(5, 0);
});
