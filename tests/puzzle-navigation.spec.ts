import {test,expect} from '@playwright/test';
for(const route of ['puzzles','puzzles/daily'])test(`${route} navigates played moves without revealing answers or changing progress`,async({page,isMobile})=>{
 await page.route('**/data/puzzles.json',r=>r.fulfill({json:[{id:'navigation-test',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',moves:['e2e4','e7e5','g1f3','b8c6'],sourceRating:1500,themes:['opening']}]}));
 await page.goto('/#'+route);const board=page.getByRole('group',{name:'Chessboard',exact:true}),nav=page.getByRole('group',{name:'Puzzle move navigation',exact:true}),back=nav.getByRole('button',{name:'Previous puzzle move'}),forward=nav.getByRole('button',{name:'Next puzzle move'}),counter=nav.locator('span');
 const square=(s:string)=>board.getByRole('button',{name:new RegExp('^'+s+',')});await expect(back).toBeDisabled();await expect(forward).toBeDisabled();await expect(counter).toHaveText('0 / 0');
 await square('e7').click();await square('e5').click();await expect(square('f3')).toHaveAttribute('aria-label','f3, white knight');await expect(counter).toHaveText('2 / 2');
 {const n=(await nav.boundingBox())!,b=(await board.boundingBox())!;expect(n.y).toBeGreaterThanOrEqual(b.y+b.height);expect(Math.abs(n.x-b.x)).toBeLessThan(2);expect(Math.abs(n.width-b.width)).toBeLessThan(2);}
 await back.click();await back.click();await expect(square('e7')).toHaveAttribute('aria-label','e7, black pawn');await expect(square('g1')).toHaveAttribute('aria-label','g1, white knight');await expect(back).toBeDisabled();await expect(forward).toBeEnabled();
 const beforeTry=await page.evaluate(()=>JSON.parse(localStorage.getItem('novachess-library-v2')!).progress);await square('d7').click();await square('d5').click();await expect(page.getByText('Try another move.',{exact:true})).toBeVisible();expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('novachess-library-v2')!).progress)).toEqual(beforeTry);await forward.click();if(route==='puzzles'){const reply=page.getByRole('button',{name:'Go to move 2, Nf3',exact:true});await reply.click();await expect(reply).toHaveAttribute('aria-current','step');}else await forward.click();await expect(forward).toBeDisabled();await expect(square('f3')).toHaveAttribute('aria-label','f3, white knight');
 await square('b8').click();await square('c6').click();await expect(page.locator('.puzzle-board')).toHaveClass(/solved/);const progress=await page.evaluate(()=>JSON.parse(localStorage.getItem('novachess-library-v2')!).progress);await back.click();await forward.click();expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('novachess-library-v2')!).progress)).toEqual(progress);
});

for (const route of ["puzzles", "puzzles/daily"]) test(`${route} resumes the same position and replay after leaving the tab`, async ({page}) => {
  const puzzle = { fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e2e4","e7e5","g1f3","b8c6"], sourceRating: 1500, themes: ["opening"] };
  await page.route("**/data/puzzles.json", r => r.fulfill({json:["one","two"].map(id => ({...puzzle,id}))}));
  await page.goto("/#" + route);
  const board = page.locator(".puzzle-board");
  await expect(board).toBeVisible();
  const id = await board.getAttribute("data-puzzle-id");
  await page.getByRole("button",{name:"Hint",exact:true}).click();
  const attempts = () => page.evaluate(() => JSON.parse(localStorage.getItem("novachess-library-v2")!).progress.attempts);
  const graded = await attempts();
  for (const square of ["e7","e5"]) await board.getByRole("button",{name:new RegExp("^"+square+",")}).click();
  await expect(page.locator(".puzzle-navigation span")).toHaveText("2 / 2");
  await page.getByRole("button",{name:"First puzzle position"}).click();
  await page.goto("/#library");
  await expect(page.locator(".library-page")).toBeVisible();
  await page.locator('[data-nav="puzzles"]').evaluate(el => (el as HTMLElement).click());
  await expect(page).toHaveURL(/#puzzles$/);
  if (route === "puzzles/daily")
    await page.getByRole("button", { name: "Daily puzzle", exact: true }).click();
  await expect(board).toHaveAttribute("data-puzzle-id",id!);
  await expect(page.locator(".puzzle-navigation span")).toHaveText("0 / 2");
  await page.getByRole("button",{name:"Last puzzle position"}).click();
  await expect(board.getByRole("button",{name:"f3, white knight"})).toBeVisible();
  for (const square of ["b8","c6"]) await board.getByRole("button",{name:new RegExp("^"+square+",")}).click();
  await expect(board).toHaveClass(/solved/);
  expect(await attempts()).toBe(graded);
});

test("Home opens Daily while the Puzzles tab always returns to Adaptive Practice", async ({ page, isMobile }) => {
  async function openPractice() {
    if (isMobile) await page.getByRole("button", { name: "Open navigation" }).click();
    await page.locator('[data-nav="puzzles"]').click();
    await expect(page).toHaveURL(/#puzzles$/);
    await expect(page.getByRole("button", { name: "Skip", exact: true })).toBeVisible();
  }

  await page.goto("/#home");
  await page.locator(".daily-position").click();
  await expect(page).toHaveURL(/#puzzles\/daily$/);
  await expect(page.locator(".daily-puzzle-layout")).toBeVisible();
  await openPractice();
  const board = page.locator(".puzzle-board");
  const id = await board.getAttribute("data-puzzle-id");
  await page.getByRole("button", { name: "Guess the eval", exact: true }).click();
  await expect(page).toHaveURL(/#puzzles\/eval$/);
  await openPractice();
  await expect(board).toHaveAttribute("data-puzzle-id", id!);
});

test("empty puzzle downloads can be retried and a small puzzle pool still works", async ({page}) => {
  let calls = 0;
  await page.route("**/data/puzzles.json", route => route.fulfill({json: ++calls === 1 ? [] : [{
    id: "outside", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e2e4","e7e5"], sourceRating: 2300, themes: ["opening"]
  }]}));
  await page.goto("/#puzzles/daily");
  await expect(page.getByText(/No puzzles loaded/)).toBeVisible();
  await page.goto("/#home");
  await expect(page.locator(".daily-position .board")).toBeVisible();
  await page.locator(".daily-position").click();
  await expect(page.locator(".puzzle-board")).toHaveAttribute("data-puzzle-id","outside");
  expect(calls).toBe(2);
});
