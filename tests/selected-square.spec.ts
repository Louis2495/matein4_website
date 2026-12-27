import {test,expect} from '@playwright/test';
test('selected squares have visible yellow overlays with extra contrast on light squares',async({page})=>{
 await page.goto('/#analysis');const dark=page.getByRole('button',{name:'d2, white pawn',exact:true});await dark.click();await expect(dark).toHaveAttribute('aria-pressed','true');
 const darkColor=await dark.evaluate(el=>{const s=getComputedStyle(el,'::after');return {display:s.display,values:s.backgroundColor.match(/[\d.]+/g)!.map(Number)};});expect(darkColor.display).toBe('block');expect(darkColor.values.slice(0,3)).toEqual([244,200,66]);expect(darkColor.values[3]).toBeGreaterThan(.3);
 const light=page.getByRole('button',{name:'e2, white pawn',exact:true});await light.click();const color=await light.evaluate(el=>getComputedStyle(el,'::after').backgroundColor.match(/[\d.]+/g)!.map(Number));expect(color.slice(0,3)).toEqual([229,182,47]);expect(color[3]).toBeGreaterThan(darkColor.values[3]);await expect(light.locator('.piece')).toBeVisible();
});

test('touch selects pieces even without legal moves and keeps repeated taps selected', async ({page,isMobile}) => {
  test.skip(!isMobile);
  await page.goto('/#analysis');
  const square = (name:string) => page.locator(`.board-square[aria-label^="${name},"]`);
  for (const name of ['e2','e2','c1','a8','d2']) {
    await square(name).tap();
    await expect(square(name)).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.board-square.selected')).toHaveCount(1);
  }
  await square('d4').tap();
  await expect(square('d4')).toHaveAttribute('aria-label','d4, white pawn');
  await square('e7').tap();
  await square('e5').tap();
  await square('d4').tap();
  const target = (await square('e5').boundingBox())!;
  const x = target.x + target.width / 2, y = target.y + target.height / 2;
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{x,y}]});
  await client.send("Input.dispatchTouchEvent", {type:"touchMove",touchPoints:[{x:x+12,y}]});
  await client.send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
  await expect(square('e5')).toHaveAttribute('aria-label','e5, white pawn');
});
