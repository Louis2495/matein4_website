import {test,expect} from '@playwright/test';
test('sidebar keeps links reachable at short and tall screen sizes',async({page})=>{
 for(const [width,height] of [[1440,1000],[1280,600],[1000,500],[844,390],[390,700]]){
  await page.setViewportSize({width,height});await page.goto('/#puzzles');
  if(width<=760)await page.getByRole('button',{name:'Open navigation',exact:true}).click();
  const sidebar=page.locator('.sidebar');await expect(sidebar).toBeVisible();
  const buttons = sidebar.getByRole('button');
  await expect(sidebar.locator('[data-nav]')).toHaveCount(11);
  for (const button of await buttons.all()) {
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport({ratio: 0.99});
  }
  if (height >= 900) expect(await sidebar.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
 }
});
test('computer Play separates Start game from the compact settings', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('novachess-appearance-v2',
    JSON.stringify({ theme: 'Amber', accent: '#e8b953', buttonColor: '#e8b953' })));
  await page.goto('/#play');
  await page.getByRole('button', { name: 'Computer', exact: true }).click();
  const settings = page.getByRole('group', { name: 'Game setup' });
  await expect(settings.getByRole('group', { name: 'Your color' })).toBeVisible();
  await expect(settings.getByText('Your color', { exact: true })).toHaveCount(0);
  const rated = settings.getByRole('group', { name: 'Rating mode' }).getByRole('button', { name: 'Rated', exact: true });
  await expect(rated).toHaveCSS('background-color', 'rgb(232, 185, 83)');
  await expect(rated).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(settings.locator('.opponent-choices label:has(input:checked) small')).toHaveCSS('color', 'rgb(0, 0, 0)');
  const sides = settings.getByRole('group', {name:'Your color'}).getByRole('button');
  await expect(sides).toHaveText(['', '', '']);
  for(const [i,name] of ['Random','White','Black'].entries()){
    await expect(sides.nth(i)).toHaveAccessibleName(name);
    await expect(sides.nth(i).locator('.side-swatch')).toBeVisible();
  }
  await expect(sides.first()).toHaveAttribute('aria-pressed','true');
  await expect(sides.first()).toHaveCSS('background-color', 'rgb(199, 180, 154)');
  await sides.first().press('ArrowRight');
  await expect(sides.nth(1)).toHaveAttribute('aria-pressed','true');
  await expect(sides.locator('svg')).toHaveCount(0);
  await sides.last().click();
  await expect(sides.last()).toHaveAttribute('aria-pressed','true');
  await expect(settings.locator('.opponent-choices label > span').first()).toHaveCSS('justify-content', 'center');
  const start = await page.getByRole('button', { name: 'Start game', exact: true }).boundingBox();
  const controls = await settings.boundingBox();
  expect(controls!.width).toBeLessThanOrEqual(340);
  const gap = start!.y - controls!.y - controls!.height;
  const narrow = page.viewportSize()!.width <= 760;
  expect(gap).toBeGreaterThanOrEqual(narrow ? 48 : 32);
  expect(gap).toBeLessThan(narrow ? 56 : 44);
  const startCenter = (start!.y + start!.height / 2) / page.viewportSize()!.height;
  expect(start!.height).toBeGreaterThanOrEqual(44);
  expect(startCenter).toBeLessThan(0.85);
});
test('time control labels use compact chess notation and main boards stay inside the viewport',async({page})=>{
 await page.goto('/#play');await page.getByRole('button',{name:'Online',exact:true}).click();await page.locator('.clock-trigger').click();
 for (const [name, labels] of Object.entries({
   Bullet: ['1','1|1','2','2|1'],
   Blitz: ['3','3|2','5','5|3'],
   Rapid: ['10','10|10','15','20'],
   Standard: ['30','60','60|30','90|30'],
 })) await expect(page.getByRole('group',{name,exact:true}).getByRole('button')).toHaveText(labels);
 await expect(page.getByText(/minutes per player/i)).toHaveCount(0);
 await page.getByRole('button',{name:'3|2',exact:true}).click();
 await expect(page.getByText(/minutes per player/i)).toHaveCount(0);
 for(const route of ['analysis','puzzles','research']){
  await page.goto('/#'+route);const board=page.locator('.board').first();await expect(board).toBeVisible();
  const rect=(await board.boundingBox())!,viewport=page.viewportSize()!;
  expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.x+rect.width).toBeLessThanOrEqual(viewport.width);expect(rect.y+rect.height).toBeLessThanOrEqual(viewport.height);
 }
});
test('Variants balances the space above and below both setup modes',async({page,isMobile})=>{
 await page.setViewportSize(isMobile ? {width:390,height:844} : {width:1440,height:1000});
 await page.goto('/#variants');
 for(const mode of ['Online','Computer']){
  await page.getByRole('group',{name:'Opponent',exact:true}).getByRole('button',{name:mode,exact:true}).click();
  const hub=page.locator('.variants-hub.setup-active');
  await expect(hub.getByRole('group',{name:mode==='Online'?'Online variants':'Choose variant',exact:true})).toBeVisible();
  // Read all three rectangles in the same frame as the gallery changes modes.
  await expect.poll(() => hub.evaluate(element => {
    const frame=element.getBoundingClientRect();
    const heading=element.querySelector('.play-hub-heading')!.getBoundingClientRect();
    const cards=element.querySelector('.variant-gallery')!.getBoundingClientRect();
    return (heading.top-frame.top)-(frame.bottom-cards.bottom);
  })).toBeCloseTo(0,0);
 }
});
test('Variants aligns the heading, controls and cards and scrolls with the page on phones',async({page,isMobile})=>{
 await page.setViewportSize(isMobile ? {width:390,height:664} : {width:1280,height:720});
 await page.goto('/#variants');
 const workspace=page.locator('#workspace');
 const toggle=page.getByRole('group',{name:'Opponent',exact:true});
 async function check(galleryName:string,launchName:string){
  const gallery=page.getByRole('group',{name:galleryName,exact:true});
  const launch=page.getByRole('button',{name:launchName,exact:true});
  if(isMobile) await gallery.getByRole('button').last().scrollIntoViewIfNeeded();
  await expect(gallery.getByRole('button').last()).toBeInViewport({ratio:1});
  const names=await gallery.getByRole('button').allTextContents();
  expect(names).toEqual([...names].sort((a,b)=>a.localeCompare(b,'en')));
  await expect(launch).toBeVisible();
  const [frame,cards,action,toggleBox]=(await Promise.all([workspace.boundingBox(),gallery.boundingBox(),launch.boundingBox(),toggle.boundingBox()])).map(box=>box!);
  const center=frame.x+frame.width/2;
  expect(Math.abs(cards.x+cards.width/2-center)).toBeLessThan(1);
  const title=(await page.getByRole('heading',{name:'Variants',exact:true}).boundingBox())!;
  const bar=(await page.locator('.variant-bar').boundingBox())!;
  expect(title.x).toBeCloseTo(cards.x,0);
  expect(toggleBox.x+toggleBox.width).toBeCloseTo(cards.x+cards.width,0);
  expect(bar.x).toBeCloseTo(cards.x,0);
  expect(bar.width).toBeCloseTo(cards.width,0);
  expect(action.x+action.width).toBeLessThan(bar.x+bar.width);
  expect(bar.y-toggleBox.y-toggleBox.height).toBeGreaterThanOrEqual(27);
  const cardGap = cards.y-bar.y-bar.height;
  expect(cardGap).toBeGreaterThan(page.viewportSize()!.height >= 700 ? 62 : 18);
  expect(cardGap).toBeLessThan(77);
  expect(cards.x-frame.x).toBeGreaterThan(10);
  expect(toggleBox.x).toBeGreaterThan(title.x+title.width);
  expect(action.y+action.height).toBeLessThan(cards.y);
  expect(title.y+title.height/2).toBeCloseTo(toggleBox.y+toggleBox.height/2,0);
  if(isMobile) {
   expect(await page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
   await expect(launch).not.toBeInViewport();
  } else expect(await page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight)).toBeLessThanOrEqual(1);
 }
 await expect(page.getByRole('group',{name:'Online variants',exact:true}).getByRole('button')).toHaveCount(21);
 await expect(page.locator('.selected-variant h2')).toHaveText('3-Check');
 await check('Online variants','Start');
 const onlineWidth=(await page.locator('.online-variant-gallery').boundingBox())!.width;
 await toggle.getByRole('button',{name:'Computer',exact:true}).click();
 await check('Choose variant','Start game');
 const gallery = page.locator('.computer-variant-gallery');
 expect((await gallery.boundingBox())!.width).toBeCloseTo(onlineWidth,0);
 const position = () => gallery.evaluate(el => ({top:el.offsetTop,height:el.offsetHeight,width:el.offsetWidth}));
 const initialPosition = await position();
 const otherVariant = gallery.getByRole('button').nth(1);
 await otherVariant.click();
 expect(await position()).toEqual(initialPosition);
 await gallery.getByRole('button',{name:'Speedrun',exact:true}).click();
 await expect(page.locator('.selected-variant h2')).toHaveText('Speedrun');
 if(!isMobile) expect(await position()).toEqual(initialPosition);
 if(isMobile) await page.getByRole('spinbutton',{name:'Computer Rating'}).scrollIntoViewIfNeeded();
 await expect(page.getByRole('spinbutton',{name:'Computer Rating'})).toBeInViewport({ratio:1});
 await check('Choose variant','Start game');
 const options = page.getByRole('button',{name:'Game options',exact:true});
 async function checkOptions(){
  if(isMobile) await options.scrollIntoViewIfNeeded();
  const scrollBefore = await page.evaluate(()=>window.scrollY);
  const cardsBefore = await gallery.boundingBox();
  await expect(options).toBeInViewport({ratio:1});
  await options.click();
  const dialog = page.getByRole('dialog',{name:'Game options',exact:true});
  await expect(dialog.locator('.variant-summary')).toHaveCount(0);
  await expect(dialog.getByRole('spinbutton',{name:'Computer Rating'})).toBeInViewport({ratio:1});
  await expect(dialog.getByRole('button',{name:'Start game',exact:true})).toBeInViewport({ratio:1});
  expect(await gallery.boundingBox()).toEqual(cardsBefore);
  expect(await page.evaluate(()=>window.scrollY)).toBe(scrollBefore);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(options).toBeFocused();
 }
 await checkOptions();
 if(!isMobile){
  await page.setViewportSize({width:900,height:620});
  await check('Choose variant','Start game');
  await checkOptions();
 }
});
test('research fields stay aligned in their column even with an injected autofill badge',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/#research');await page.getByLabel('Public username').waitFor();
 await page.locator('.research-username').evaluate(e=>{const badge=document.createElement('div');badge.textContent='Autofill';badge.style.height='14px';e.append(badge);});
 const fields=await page.locator('.research-fields > .field').evaluateAll(es=>es.map(e=>e.querySelector('input,.segmented-control')!.getBoundingClientRect().x));
 expect(Math.max(...fields)-Math.min(...fields)).toBeLessThan(1);
});

test('time presets display the category symbol in the menu and on selection', async ({page})=>{
  await page.goto('/#play');
  await page.getByRole('button',{name:'Online',exact:true}).click();
  const trigger=page.locator('.clock-trigger');
  const symbols=new Set<string>();
  for(const name of ['Bullet','Blitz','Rapid','Standard']){
    await trigger.click();
    const row=page.getByRole('group',{name,exact:true});
    const icon=row.locator('svg');
    await expect(icon).toBeVisible();
    const shape=await icon.innerHTML();
    symbols.add(shape);
    await row.getByRole('button').first().click();
    await expect(trigger).toContainText(name);
    expect(await trigger.locator('svg').first().innerHTML()).toEqual(shape);
  }
  expect(symbols.size).toBe(4);
});

test('one click or tap switches to Computer with the clock menu open', async ({page,isMobile})=>{
  await page.goto('/#play');
  const opponents=page.getByRole('group',{name:'Opponent',exact:true});
  await opponents.getByRole('button',{name:'Online'}).click();
  await page.locator('.clock-trigger').click();
  await expect(page.locator('.clock-options')).toBeVisible();
  const computer=opponents.getByRole('button',{name:'Computer'});
  if (isMobile) await computer.tap();
  else await computer.click();
  await expect(computer).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('group',{name:'Game setup'})).toBeVisible();
  await expect(page.locator('.clock-options')).toHaveCount(0);
});

test('Lobby opens directly from the expanded time picker', async ({page,isMobile})=>{
  await page.goto('/#play');
  await page.getByRole('button',{name:'Online',exact:true}).click();
  await page.locator('.clock-trigger').click();
  await expect(page.locator('.clock-options')).toBeVisible();
  const lobby=page.getByRole('button',{name:'Lobby',exact:true});
  if (isMobile) await lobby.tap();
  else await lobby.click();
  await expect(lobby).toHaveAttribute('aria-pressed','true');
  await expect(page).toHaveURL(/#play\/lobby$/);
});
