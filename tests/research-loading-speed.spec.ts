import {test,expect} from '@playwright/test';
test('Research downloads two months at a time and reuses historical archives on reload',async({page})=>{
 const urls=Array.from({length:4},(_,i)=>`https://api.chess.com/pub/player/vet/games/2020/0${i+1}`);let release!:()=>void;const wait=new Promise<void>(r=>release=r);let started=0,active=0,peak=0;
 await page.route('https://api.chess.com/pub/player/vet/games/archives',r=>r.fulfill({json:{archives:urls}}));
 for(const url of urls)await page.route(url,async r=>{started++;active++;peak=Math.max(peak,active);await wait;active--;await r.fulfill({json:{games:[{rules:'chess',pgn:'[White "vet"]\n[Result "1-0"]\n\n1. e4 e5 1-0'}]}});});
 await page.goto('/#research');await page.getByLabel('Public username').fill('vet');await page.getByRole('button',{name:'Load games',exact:true}).click();await expect.poll(()=>started).toBe(2);release();await expect(page.getByRole('status')).toContainText('4 games loaded');expect(peak).toBe(2);expect(started).toBe(4);
 await page.reload();
 const source=page.getByRole('button',{name:'Source',exact:true});
 await expect(source).toHaveAttribute('aria-expanded','false');
 await source.click();
 await expect(page.getByLabel('Public username')).toHaveValue('vet');
 await page.getByRole('button',{name:'Load games',exact:true}).click();
 await expect(source).toHaveAttribute('aria-expanded','false');
 expect(started).toBe(4);
 await expect(page.locator('.research-results')).toContainText('4 games');
});
test('Research honors Retry-After and retries an archive without losing its games',async({page})=>{
 let calls=0;
 await page.route('https://api.chess.com/pub/player/vet/games/archives',r=>r.fulfill({json:{archives:['https://api.chess.com/pub/player/vet/games/2020/01']}}));
 await page.route('https://api.chess.com/pub/player/vet/games/2020/01',r=>{calls++;return calls===1?r.fulfill({status:429,headers:{'Retry-After':'1'},json:{}}):r.fulfill({json:{games:[{rules:'chess',pgn:'[White "vet"]\n\n1. e4 e5 1-0'}]}});});
 await page.goto('/#research');await page.getByLabel('Public username').fill('vet');await page.getByRole('button',{name:'Load games',exact:true}).click();await expect(page.getByRole('status')).toContainText('1 game loaded');expect(calls).toBe(2);await expect(page.getByRole('alert')).toHaveCount(0);
});
test('Research refreshes the current month while reusing older months',async({page})=>{
 const now=new Date(),current=`https://api.chess.com/pub/player/vet/games/${now.getFullYear()}/${String(now.getMonth()+1).padStart(2,'0')}`,past='https://api.chess.com/pub/player/vet/games/2020/01';let oldCalls=0,currentCalls=0;
 await page.route('https://api.chess.com/pub/player/vet/games/archives',r=>r.fulfill({json:{archives:[past,current]}}));
 for(const url of [past,current])await page.route(url,r=>{url===past?oldCalls++:currentCalls++;return r.fulfill({json:{games:[{rules:'chess',pgn:'[White "vet"]\n\n1. e4 e5 1-0'}]}});});
 await page.goto('/#research');await page.getByLabel('Public username').fill('vet');for(let i=0;i<2;i++){await page.getByRole('button',{name:'Load games',exact:true}).click();await expect(page.getByRole('status')).toContainText('2 games loaded');await expect(page.getByRole('button',{name:'Source',exact:true})).toHaveAttribute('aria-expanded','false');
  if(i===0) await page.clock.setFixedTime(new Date(now.getTime()+31*60000));
  if(i===0) await page.getByRole('button',{name:'Source',exact:true}).click();}expect(oldCalls).toBe(1);expect(currentCalls).toBe(2);
});
test('Lichess opening parsing preserves player colors and game results',async({page})=>{
 await page.route("https://lichess.org/api/user/vet",r=>r.fulfill({json:{profile:{flag:"CA"}}}));
 await page.route('https://lichess.org/api/games/user/vet?*',r=>r.fulfill({contentType:'application/x-ndjson',body:[{variant:'standard',moves:'e4 e5 Nf3 Nc6',winner:'white',players:{white:{user:{name:'vet'}},black:{user:{name:'other'}}}},{variant:'standard',moves:'d4 d5 c4',winner:'black',players:{white:{user:{name:'other'}},black:{user:{name:'vet'}}}}].map(g=>JSON.stringify(g)).join('\n')}));
 await page.goto('/#research');await page.getByRole('button',{name:'Lichess',exact:true}).click();await page.getByLabel('Public username').fill('vet');await page.getByRole('button',{name:'Load games',exact:true}).click();await expect(page.getByRole('status')).toContainText('2 games loaded');await expect(page.locator('.research-branches')).toContainText('e4');
 const top = page.locator('.board-player-name[data-edge="top"]');
 const bottom = page.locator('.board-player-name[data-edge="bottom"]');
 const board = page.locator('.research-layout .board');
 await expect(top).toHaveText('Opponents');
 await expect(bottom).toHaveText('vet');
 await expect(bottom.locator(".player-country-flag")).toHaveAttribute("aria-label","Canada");
 const bounds = (await board.boundingBox())!;
 const upper = (await top.boundingBox())!;
 const lower = (await bottom.boundingBox())!;
 const navigation = (await page.locator(".research-layout .board-navigation").boundingBox())!;
 expect(bounds.y - upper.y - upper.height).toBeCloseTo(10,0);
 expect(lower.y - bounds.y - bounds.height).toBeCloseTo(10,0);
 expect(lower.y + lower.height).toBeLessThanOrEqual(navigation.y + 1);
  await page.getByRole("button", { name: "Source", exact: true }).click();
 await page.getByLabel('Public username').fill('different');
 await expect(bottom).toHaveText('vet');
 await page.getByRole('group',{name:'Player’s color',exact:true}).getByRole('button',{name:'Black',exact:true}).click();await expect(page.locator('.research-branches')).toContainText('d4');await expect(page.locator('.research-branches')).toContainText('Black 1');
 await expect(top).toHaveText('vet');
 await expect(bottom).toHaveText('Opponents');
 await page.keyboard.press('f');
 await expect(top).toHaveText('Opponents');
 await expect(bottom).toHaveText('vet');
});

test('Research updates arrows and counts before a Lichess stream ends', async ({page}) => {
  await page.addInitScript(() => {
    const fetch = window.fetch;
    window.fetch = (url, options) => {
      if (!String(url).startsWith('https://lichess.org/api/games/user/streamer?'))
        return fetch(url, options);
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          const send = (moves: string) => controller.enqueue(new TextEncoder().encode(
            JSON.stringify({variant:'standard',moves,players:{white:{user:{name:'streamer'}}}})+'\n'
          ));
          send('e4 e5');
          window.addEventListener('nextGames', () => {
            send('d4 d5');
            send('d4 Nf6');
          }, {once:true});
          options?.signal?.addEventListener('abort', () => controller.error(options.signal?.reason));
        }
      })));
    };
  });
  await page.goto('/#research');
  await page.getByRole('button',{name:'Lichess',exact:true}).click();
  await page.getByLabel('Public username').fill('streamer');
  await page.getByRole('button',{name:'Load games',exact:true}).click();
  const rows = page.locator('.research-branches button');
  await expect(rows.first()).toContainText('e4');
  await page.evaluate(() => window.dispatchEvent(new Event('nextGames')));
  await expect(rows.first()).toContainText('d4');
  await expect(rows.first()).toContainText('2 games');
  await expect(page.locator('.research-layout .board-marks line')).toHaveCount(2);
  await page.getByRole('button',{name:'Stop',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Stopped · 3 games loaded');
  await expect(rows).toHaveCount(2);
});

test("Lichess reload merges recent games with the saved archive without duplicating the overlap",async ({page})=>{
  const time = Date.now()-5000, day = 86400000;
  const row = (id:string, createdAt:number, moves:string) => ({
    id, createdAt, moves, variant:"standard", winner:"white", players:{white:{user:{name:"delta"}}},
  });
  const requests: URL[] = [];
  await page.route("https://lichess.org/api/user/delta", r=>r.fulfill({json:{}}));
  await page.route("https://lichess.org/api/games/user/delta?*", r=>{
    requests.push(new URL(r.request().url()));
    const recent = row("recent",time,"e4 e5");
    const games = requests.length === 1
      ? [recent,row("old",time-5*day,"d4 d5")]
      : [row("new",time+1000,"c4 e5"), recent];
    return r.fulfill({body:games.map(g=>JSON.stringify(g)).join("\n")});
  });
  const start = Date.now();
  await page.clock.setFixedTime(new Date(start));
  await page.goto("/#research");
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("delta");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".scout-launch")).toBeVisible();
  await page.clock.setFixedTime(new Date(start + 29*60000));
  await page.reload();
  await expect(page.locator(".scout-launch")).toBeVisible();
  await expect(page.locator(".research-results .pill").first()).toHaveText("2 games");
  expect(requests).toHaveLength(1);
  await page.clock.setFixedTime(new Date(start + 30*60000));
  await page.reload();
  await expect(page.locator(".scout-launch")).toBeVisible();
  await expect(page.locator(".research-results .pill").first()).toHaveText("3 games");
  expect(requests).toHaveLength(2);
  expect(Number(requests[1].searchParams.get("since"))).toBe(time-day);
  await expect(page.locator(".research-branches button")).toHaveCount(3);
});

test("Current Chess.com month reuses parsed games and adds a new game", async ({page})=>{
  const now = new Date();
  const root = "https://api.chess.com/pub/player/repeat/games/";
  const month = root + now.toISOString().slice(0,7).replace("-","/");
  await page.route(root+"archives", route=>route.fulfill({json:{archives:[month]}}));
  let loads = 0;
  const record = (id:string, moves:string) => ({uuid:id, rules:"chess",
    pgn:'[White "repeat"]\n[Black "guest"]\n\n1. '+moves+" 1-0"});
  await page.route(month, route=>route.fulfill({json:{games:++loads === 1
    ? [record("a","e4 e5")]
    : [record("a","e4 e5"), record("b","d4 d5")]}}));
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, options?:any) {
      if (message?.pgns) sessionStorage.setItem("parsed",String(Number(sessionStorage.getItem("parsed"))+message.pgns.length));
      post.call(this,message,options);
    };
  });
  await page.goto("/#research");
  await page.getByLabel("Public username").fill("repeat");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".scout-launch")).toBeVisible();
  await page.reload();
  await expect(page.locator(".scout-launch")).toBeVisible();
  expect(loads).toBe(1);
  await page.clock.setFixedTime(new Date(now.getTime()+31*60000));
  await page.reload();
  await expect(page.locator(".scout-launch")).toBeVisible();
  await expect(page.locator(".research-results .pill").first()).toHaveText("2 games");
  expect(await page.evaluate(()=>sessionStorage.getItem("parsed"))).toBe("2");
});
