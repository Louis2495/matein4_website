import { test, expect } from "@playwright/test";

test.use({ timezoneId: "America/Phoenix" });
const midnight = Date.parse("2023-05-15T07:00:00Z");

test("Research filters within a Chess.com archive without truncating the cache", async ({page}) => {
  const base = "https://api.chess.com/pub/player/dated/games/";
  let older = 0;
  await page.route(base + "archives", r => r.fulfill({json:{archives:[base+"2023/04",base+"2023/05"]}}));
  await page.route(base + "2023/04", r => {
    older++;
    return r.fulfill({json:{games:[]}});
  });
  await page.route(base + "2023/05", r => r.fulfill({json:{games:
    ["d4 d5","e4 e5"].map((line,i) => ({
      end_time: midnight/1000 + i - 1,
      pgn: '[White "dated"]\n\n1. ' + line + " 1-0"
    }))
  }}));
  await page.goto("/#research");
  await page.getByLabel("Public username").fill("dated");
  const date = page.getByLabel("Starting from");
  const allTime = page.locator(".research-date").getByText("All time", {exact:true});
  await expect(allTime).toBeVisible();
  const load = page.getByRole("button",{name:"Load games",exact:true});
  const moves = page.locator(".research-branches b");
  await date.fill("2023-05-15");
  await expect(allTime).toBeHidden();
  await load.click();
  await expect(moves).toHaveText(["e4"]);
  await expect(page.locator(".research-layout .board-marks line")).toHaveCount(1);
  expect(older).toBe(0);
  await page.getByRole("button", { name: "Source", exact: true }).click();
  const clear = page.locator(".research-date").getByRole("button",{name:"Clear"});
  const button = (await clear.boundingBox())!;
  const label = (await page.locator(".research-date label").boundingBox())!;
  const field = (await date.boundingBox())!;
  expect(button.x + button.width).toBeCloseTo(field.x + field.width, 0);
  expect(button.y + button.height/2).toBeCloseTo(label.y + label.height/2, 0);
  expect(button.y + button.height).toBeLessThan(field.y);
  await clear.click();
  await expect(date).toHaveValue("");
  await expect(allTime).toBeVisible();
  await load.click();
  await expect(moves).toHaveCount(2);
  expect(older).toBe(1);
  await page.getByRole("button", { name: "Source", exact: true }).click();
  await date.fill("2023-05-15");
  await load.click();
  await expect(moves).toHaveText(["e4"]);
});

test("Research requests Lichess games from local midnight through now", async ({page}) => {
  await page.route("https://lichess.org/api/games/user/dated?*", r => r.fulfill({
    body: ["d4 d5","e4 e5","c4 e5"].map((moves,i) => JSON.stringify({
      createdAt:[midnight-1,midnight,Date.now()+86400000][i],
      variant:"standard",moves,winner:"white",players:{white:{user:{name:"dated"}}}
    })).join("\n")
  }));
  await page.goto("/#research");
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("dated");
  await page.getByLabel("Starting from").fill("2023-05-15");
  const request = page.waitForRequest("https://lichess.org/api/games/user/dated?*");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  const params = new URL((await request).url()).searchParams;
  expect(Number(params.get("since"))).toBe(midnight);
  expect(Math.abs(Number(params.get("until")) - Date.now())).toBeLessThan(30000);
  await expect(page.locator(".research-branches b")).toHaveText(["e4"]);
});

test("Research limits saved games and the scouting report to the selected dates", async ({page})=>{
  await page.addInitScript(time => {
    const games = ["d2d4","e2e4"].map((move,i) => ({
      id:"dated-"+i, variant:"chess",origin:"novachess",kind:"game",human:"w",result:"1-0",
      created:time+i-1,moves:[move],notation:[move.slice(2)],
      initial:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    }));
    localStorage.setItem("novachess-library-v2",JSON.stringify({profile:{name:"Tester"},games}));
  },midnight);
  await page.goto("/#research");
  await page.getByRole("button",{name:"Matein4",exact:true}).click();
  await page.getByLabel("Starting from").fill("2023-05-15");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".research-branches b")).toHaveText(["e4"]);
  await page.getByRole("button",{name:"Scouting report",exact:true}).click();
  const report=page.getByRole("dialog");
  await report.getByRole("button",{name:"Black",exact:true}).click();
  await expect(report.locator(".scout-opponent .result-counts")).toHaveAccessibleName("1 wins, 0 losses, 0 draws");
});

test("Loading another player resets history and handles Lichess draws and custom starts", async ({ page }) => {
  for (const name of ["first","second"]) {
    const game = {variant:"standard", players:{white:{user:{name}}}, status:"outoftime",
      moves:name==="first"?"e4 e5":"d4 d5"};
    await page.route("https://lichess.org/api/games/user/"+name+"?*", route =>
      route.fulfill({body:[game,{...game,initialFen:"8/8/8/8/8/8/4k3/6K1 w - - 0 1",moves:"c4"}]
        .map(row=>JSON.stringify(row)).join("\n")}));
  }
  await page.goto("/#research");
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  for (const name of ["first","second"]) {
    await page.getByLabel("Public username").fill(name);
    await page.getByRole("button",{name:"Load games",exact:true}).click();
    const branch = page.locator(".research-branches button");
    await expect(branch.locator("b")).toHaveText([name==="first"?"e4":"d4"]);
    await expect(branch).toContainText("Draw 1");
    await page.getByRole("button",{name:"Forward",exact:true}).click();
    await expect(page.locator(".research-history [aria-current]")).toHaveText(name==="first"?"e4":"d4");
    if(name==="first") await page.getByRole("button",{name:"Source",exact:true}).click();
  }
});

test("Research restores legacy moves and keeps the last good source after a failed lookup", async ({page})=>{
  const game = {id:"old", variant:"chess",origin:"novachess",kind:"game",human:"w",result:"1-0",
    created:Date.now(),moves:["e2e4","e7e5"],initial:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"};
  await page.addInitScript(game=>localStorage.setItem("novachess-library-v2",
    JSON.stringify({profile:{name:"Tester"},games:[game]})),game);
  await page.goto("/#research");
  await page.getByRole("button",{name:"Matein4",exact:true}).click();
  const load = page.getByRole("button",{name:"Load games",exact:true});
  await load.click();
  await expect(page.locator(".research-branches b")).toHaveText(["e4"]);
  await page.getByRole("button",{name:"Source",exact:true}).click();
  await page.getByLabel("Public username").fill("Unknown");
  await load.click();
  await expect(page.getByRole("alert")).toContainText("No games saved");
  await expect(page.locator(".research-loading")).toHaveText("1 game loaded");
  await page.reload();
  await expect(page.locator(".research-source-toggle")).toHaveText("Tester");
  await expect(page.locator(".research-branches b")).toHaveText(["e4"]);
});
