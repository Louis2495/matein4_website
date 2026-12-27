import { expect, test } from "@playwright/test";

test("Research resumes a Lichess stream on Home without repeating the boundary game", async ({page}) => {
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = (url, options) => {
      if (!String(url).startsWith("https://lichess.org/api/games/user/streamer?"))
        return original(url, options);
      const cursor = new URL(String(url)).searchParams.get("until");
      sessionStorage.setItem("cursor", String(cursor));
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          const send = (id: string, createdAt: number, moves: string) => controller.enqueue(
            new TextEncoder().encode(JSON.stringify({
              variant:"standard",id,createdAt,moves,players:{white:{user:{name:"streamer"}}},
            })+"\n"));
          send("first",300,"e4 e5");
          if (cursor) {
            send("other",300,"d4 d5");
            send("last",200,"c4 e5");
            controller.close();
          }
        }
      })));
    };
  });
  await page.route("https://lichess.org/api/user/streamer", r => r.fulfill({json:{}}));
  await page.goto("/#research");
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("streamer");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.getByRole("status")).toContainText("1 game loaded");
  await page.goto("/#home");
  await expect(page.locator(".home-intro")).toBeVisible();
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem("cursor"))).toBe("300");
  await expect(page.locator(".research-loading")).toContainText("3 games loaded");
  await page.goto("/#research");
  await expect(page.getByLabel("Public username")).toHaveValue("streamer");
  await expect(page.locator(".research-branches button")).toHaveCount(3);
  await expect(page.locator(".research-results .pill").first()).toHaveText("3 games");
});

test("Workshop continues away from the page and reuses completed months after refresh", async ({page})=>{
  await page.addInitScript(()=>{
    if (!localStorage.getItem("novachess-library-v2"))
      localStorage.setItem("novachess-library-v2",JSON.stringify({workshopAccounts:{chesscom:"Sun"}}));
  });
  const root = "https://api.chess.com/pub/player/sun/games/";
  let newest = 0, oldest = 0;
  let release!:()=>void;
  const wait = new Promise<void>(resolve=>release=resolve);
  await page.route(root+"archives",r=>r.fulfill({json:{archives:[root+"2025/05",root+"2025/06"]}}));
  const game = {rules:"chess",pgn:'[White "Sun"]\n[Black "Dark"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'};
  await page.route(root+"2025/06",r=>{newest++;return r.fulfill({json:{games:[game]}})});
  await page.route(root+"2025/05",async r=>{
    oldest++;
    await wait;
    await r.fulfill({json:{games:[game]}}).catch(()=>{});
  });
  await page.goto("/#workshop");
  await expect(page.locator(".workshop-progress")).toContainText("1 game loaded");
  await expect.poll(()=>oldest).toBeGreaterThan(0);
  const calls = {newest,oldest};
  await page.goto("/#home");
  await expect(page.locator(".home-intro")).toBeVisible();
  await page.reload();
  await expect.poll(()=>oldest).toBeGreaterThan(calls.oldest);
  release();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("matein4-import:guest:workshop")!).active),{timeout:15000}).toBe(false);
  await page.goto("/#workshop");
  await expect(page.locator(".workshop-list")).toContainText("×2");
  expect(newest).toBe(calls.newest);
});

test("Workshop requests the next month while Library is open and never restarts on return", async ({page,isMobile})=>{
  await page.addInitScript(()=>localStorage.setItem("novachess-library-v2",
    JSON.stringify({workshopAccounts:{chesscom:"Sun"}})));
  const root = "https://api.chess.com/pub/player/sun/games/";
  const months = ["01","02","03"].map(m=>root+"2025/"+m);
  const requests:string[] = [];
  let releaseSecond!:()=>void, releaseLast!:()=>void;
  const second = new Promise<void>(resolve=>releaseSecond=resolve);
  const last = new Promise<void>(resolve=>releaseLast=resolve);
  await page.route(root+"archives",r=>r.fulfill({json:{archives:months}}));
  for (const url of months) await page.route(url,async r=>{
    requests.push(url);
    if (url === months[1]) await second;
    if (url === months[0]) await last;
    await r.fulfill({json:{games:[{url,rules:"chess",pgn:'[White "Sun"]\n[Black "Dark"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'}]}});
  });
  async function navigate(tab:string) {
    if(isMobile) await page.getByRole("button",{name:"Open navigation"}).click();
    await page.locator(`[data-nav="${tab}"]`).click();
    await expect(page).toHaveURL(new RegExp("#"+tab+"$"));
  }
  await page.goto("/#workshop");
  await expect(page.locator(".workshop-progress")).toContainText("1 game loaded");
  await expect.poll(()=>requests.length).toBe(2);
  await navigate("library");
  releaseSecond();
  await expect.poll(()=>requests.length).toBe(3);
  await navigate("workshop");
  await expect(page.locator(".workshop-progress")).toContainText("2 games loaded");
  releaseLast();
  await expect(page.locator(".workshop-list")).toContainText("×3",{timeout:15000});
  expect(requests).toEqual([...months].reverse());
});

test("Workshop finds new repeated mistakes without counting old games twice", async ({page}) => {
  test.slow();
  await page.addInitScript(() => {
    localStorage.setItem("novachess-library-v2",JSON.stringify({workshopAccounts:{chesscom:"Sun",lichess:"Moon"}}));
  });
  const root = "https://api.chess.com/pub/player/sun/games/";
  const month = root + new Date().toISOString().slice(0,7).replace("-", "/");
  const pgn = '[White "Sun"]\n[Black "Dark"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1';
  let count = 1;
  await page.route(root+"archives", r => r.fulfill({json:{archives:[month]}}));
  await page.route(month, r => r.fulfill({json:{games:Array.from({length: count === 3 ? 2 : 1}, (_,i) =>
    ({url:"https://www.chess.com/game/live/"+i, rules:"chess",pgn,end_time:Date.now()/1000}))}}));
  await page.route("https://lichess.org/api/games/user/Moon?*", r => r.fulfill({
    body: count === 1 ? "" : JSON.stringify({id:"second",variant:"standard",moves:"f3 e5 g4 Qh4#",
      createdAt:Date.now(),winner:"black",players:{white:{user:{name:"moon"}}}})
  }));
  await page.goto("/#workshop");
  await expect(page.getByText("No repeated mistakes found")).toBeVisible();
  for (count of [2,3]) {
    await page.evaluate(() => {
      const now = Date.now();
      Date.now = () => now + 310000;
      window.dispatchEvent(new Event("focus"));
    });
    await expect(page.locator(".workshop-list")).toContainText("×"+count,{timeout:20000});
    await expect(page.locator(".workshop-list")).toContainText("g4");
    await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("matein4-import:guest:workshop")!).active)).toBe(false);
  }
});
