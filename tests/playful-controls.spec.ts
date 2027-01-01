import {test,expect} from '@playwright/test';
import {Chess} from 'chess.js';
test('board resizing stays continuous across diagonal direction changes and saves only on release',async({page,isMobile})=>{
 await page.addInitScript(()=>{const save=Storage.prototype.setItem;(window as any).__appearanceWrites=0;Storage.prototype.setItem=function(k,v){if(k==='novachess-appearance-v2')(window as any).__appearanceWrites++;return save.call(this,k,v);};});
 await page.goto('/#analysis');await page.evaluate(()=>document.fonts.ready);
 const board=page.locator('.analysis-layout .board'),handle=page.getByRole('slider',{name:'Resize board',exact:true});await expect(handle).toBeVisible();
 const h=(await handle.boundingBox())!,x=h.x+h.width/2,y=h.y+h.height/2,writes=await page.evaluate(()=>(window as any).__appearanceWrites);
 await page.mouse.move(x,y);await page.mouse.down();
 const widths=[];for(const [dx,dy] of [[-80,-79],[-79,-80],[-81,-80],[-80,-81]]){await page.mouse.move(x+dx,y+dy);await page.evaluate(()=>new Promise(requestAnimationFrame));widths.push((await board.boundingBox())!.width);}
 expect(Math.max(...widths)-Math.min(...widths)).toBeLessThan(4);
 expect(await page.evaluate(()=>(window as any).__appearanceWrites)).toBe(writes);
 const n=isMobile?20:180;await page.mouse.move(x+n,y-n);await page.evaluate(()=>new Promise(requestAnimationFrame));const maximum=(await board.boundingBox())!.width;
 await page.mouse.move(x+n-12,y-n+12);await page.evaluate(()=>new Promise(requestAnimationFrame));expect((await board.boundingBox())!.width).toBeLessThan(maximum-5);
 await page.mouse.up();await expect.poll(()=>page.evaluate(()=>(window as any).__appearanceWrites)).toBe(writes+1);
 const final=(await board.boundingBox())!.width;await page.reload();await expect.poll(async()=>(await board.boundingBox())!.width).toBeCloseTo(final,0);
});
test('puzzle actions use the sidebar on desktop and sit below the board on mobile',async({page,isMobile})=>{
 await page.goto('/#puzzles');const hint=page.getByRole('button',{name:'Hint',exact:true}),skip=page.getByRole('button',{name:'Skip',exact:true});await expect(hint).toBeVisible();const h=(await hint.boundingBox())!,s=(await skip.boundingBox())!,rating=(await page.locator('.puzzle-layout .side-panels .puzzle-rating-card').first().boundingBox())!;if(isMobile){const board=(await page.locator(".puzzle-board .board-frame").boundingBox())!;expect(h.y).toBeGreaterThanOrEqual(board.y+board.height);expect(rating.y+rating.height).toBeLessThanOrEqual(board.y);expect(s.x).toBeGreaterThan(h.x);}else{expect(h.y).toBeGreaterThan(rating.y+rating.height);expect(Math.abs(s.y-h.y)).toBeLessThan(1);expect(Math.abs(h.width-s.width)).toBeLessThan(2);expect(s.x).toBeGreaterThan(h.x+h.width);}
});
test('chat starts tall, can be moved and resized, and stays on screen',async({page,isMobile})=>{
 await page.goto('/');if(isMobile)await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('button',{name:'Open global chat',exact:true}).click();const chat=page.getByRole('complementary',{name:'Global chat',exact:true});await expect(chat).toBeVisible();expect((await chat.boundingBox())!.height).toBeGreaterThan(Math.min(700,page.viewportSize()!.height-92)-1);
 const grip=page.getByRole('slider',{name:'Resize chat',exact:true});await grip.focus();for(let i=0;i<4;i++)await grip.press('ArrowUp');for(let i=0;i<4;i++)await grip.press('ArrowLeft');
 const before=(await chat.boundingBox())!,header=(await page.getByRole('group',{name:'Move chat',exact:true}).boundingBox())!;await page.mouse.move(header.x+header.width/2,header.y+header.height/2);await page.mouse.down();await page.mouse.move(header.x+header.width/2+20,header.y+header.height/2+40,{steps:8});await page.mouse.up();
 await expect.poll(async()=>(await chat.boundingBox())!.x).toBeCloseTo(before.x+20,0);const moved=(await chat.boundingBox())!,g=(await grip.boundingBox())!;await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(g.x+g.width/2+20,g.y+g.height/2+20,{steps:8});await page.mouse.up();await expect.poll(async()=>(await chat.boundingBox())!.height).toBeCloseTo(moved.height+20,0);const after=(await chat.boundingBox())!,viewport=page.viewportSize()!;expect(after.x).toBeGreaterThanOrEqual(0);expect(after.x+after.width).toBeLessThanOrEqual(viewport.width);expect(after.y+after.height).toBeLessThanOrEqual(viewport.height);
});
test('multiplayer uses three distinct illustrations and Throne says Join queue',async({page})=>{
 await page.goto('/#variants');await page.getByRole("button",{name:"Computer",exact:true}).click();await page.getByRole('button',{name:'Online',exact:true}).click();const modes=page.getByRole('group',{name:'Online variants',exact:true});await expect(modes.locator('.multiplayer-picture')).toHaveCount(3);const positions=await modes.locator('.multiplayer-picture').evaluateAll(es=>es.map(e=>getComputedStyle(e).backgroundPosition));expect(new Set(positions).size).toBe(3);await modes.getByRole('button',{name:'Throne',exact:true}).click();await expect(page.getByRole('button',{name:'Join queue',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Create room',exact:true})).toHaveCount(0);
});
test('Library delete buttons align beside Review and are red',async({page})=>{
 const c=new Chess(),initial=c.fen();c.move('e4');await page.addInitScript(g=>localStorage.setItem('novachess-library-v2',JSON.stringify({games:[g]})),{id:'example',title:'Example',created:Date.now(),variant:'chess',initial,positions:[initial,c.fen()],moves:['e2e4'],notation:['e4'],result:'1-0',human:'w',folder:'Games',kind:'game',origin:'archive'});await page.goto('/#library');const card=page.locator('.saved-game-card'),trash=page.getByRole('button',{name:'Delete Example',exact:true});await expect(trash).toBeVisible();
 const review=(await card.getByRole('button',{name:'Review',exact:true}).boundingBox())!;
 const t=(await trash.boundingBox())!;
 expect(t.x).toBeGreaterThan(review.x+review.width);
 expect(t.y+t.height/2).toBeCloseTo(review.y+review.height/2,0);
 await expect(trash).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(trash).toHaveCSS('color','rgb(255, 133, 152)');await expect(card.getByRole('slider',{name:'Resize board',exact:true})).toHaveCount(0);
});
test('changing pages during a resize restores the destination board settings',async({page})=>{
 await page.goto('/#analysis');
 const handle=page.getByRole('slider',{name:'Resize board',exact:true});
 await expect(handle).toBeVisible();
 const original = await page.locator('.app').evaluate(el => getComputedStyle(el).getPropertyValue('--board-max'));
 expect(original).toContain('100svh - 96px');
 const h=(await handle.boundingBox())!,x=h.x+h.width/2,y=h.y+h.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+25,y-25,{steps:4});await page.evaluate(()=>location.hash='#research');await expect(page.getByRole('heading',{name:'Research',exact:true})).toBeVisible();await page.mouse.up();await expect(page.locator('.app')).toHaveCSS('--board-max',original);await expect(page.locator('.app')).not.toHaveClass(/manual-boards/);
});

test('chat resizes from its left and top edges without shifting opposite edges',async({page,isMobile})=>{
 await page.goto('/');if(isMobile)await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('button',{name:'Open global chat',exact:true}).click();const chat=page.getByRole('complementary',{name:'Global chat',exact:true});await expect(chat).toBeVisible();
 for(const [edge,dx,dy] of [['w',30,0],['n',0,35]] as const){const before=(await chat.boundingBox())!,grip=(await page.locator('.chat-edge-'+edge).boundingBox())!;await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);await page.mouse.down();await page.mouse.move(grip.x+grip.width/2+dx,grip.y+grip.height/2+dy,{steps:5});await page.mouse.up();const after=(await chat.boundingBox())!;expect(after.width).toBeCloseTo(before.width-dx,0);expect(after.height).toBeCloseTo(before.height-dy,0);expect(after.x+after.width).toBeCloseTo(before.x+before.width,0);expect(after.y+after.height).toBeCloseTo(before.y+before.height,0);}
});
test('Learn groups remain navigable and homepage omits decorative artwork',async({page})=>{
 await page.goto('/');await expect(page.locator('.home-start')).toBeVisible();await expect(page.locator('.home-start img')).toHaveCount(0);await page.goto('/#learn');await expect(page.locator('.learn-group')).toHaveCount(2);await expect(page.locator('.learn-tile')).toHaveCount(8);await page.getByRole('button',{name:/Opening lessons/}).click();await expect(page.getByRole('heading',{name:'Opening lessons',exact:true})).toBeVisible();
});
