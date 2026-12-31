import { expect, test, type Page } from "@playwright/test";

async function move(page: Page, from: string, to: string) {
  const board = page.getByRole("group", { name: "Chessboard", exact: true });
  await board.getByRole("button", { name: new RegExp(`^${from},`) }).click();
  await board.getByRole("button", { name: new RegExp(`^${to},`) }).click();
}

test("the repertoire editor adds, navigates and trains a sideline", async ({ page }) => {
  await page.goto("/#learn/repertoire");
  await page.getByRole("button", { name: "Add line", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Add repertoire line" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByLabel("Line name").fill("Two first moves");
  await move(page, "e2", "e4");
  await move(page, "e7", "e5");
  const main = page.getByRole("table", { name: "Main line" });
  await expect(main.getByRole("columnheader", { name: "White", exact: true })).toBeVisible();
  await expect(main.getByRole("columnheader", { name: "Black", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start position" }).click();
  await move(page, "d2", "d4");
  await move(page, "d7", "d5");
  await expect(page.getByRole("table", { name: /Sideline.*d4/ }).getByRole("button", { name: "d5" })).toBeVisible();
  await page.getByRole("table", { name: /Sideline.*d4/ }).getByRole("button", { name: "d5" }).click({button:"right"});
  await page.getByRole("button", { name: "Make main line" }).click();
  await expect(main.getByRole("button", { name: "d5" })).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await main.getByRole("button", { name: "e5", exact: true }).click();
  await expect(page.getByRole("button", { name: "e5, black pawn", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save line", exact: true }).click();
  await page.getByRole("button", { name: "Train", exact: true }).click();
  await move(page, "d2", "d4");
  await expect(page.locator(".feedback")).toContainText("Line completed");
});

test("Lichess study import saves multiple chapters, their orientation and nested sidelines", async ({ page }) => {
  await page.route("https://lichess.org/api/study/abc123DE.pgn?clocks=false", r => r.fulfill({
    contentType: "application/x-chess-pgn",
    body: '[Event "Study: Open game"]\n[Orientation "Black"]\n\n1. e4 e5 (1... c5 2. Nf3 (2. c3)) 2. Nf3 *\n\n[Event "Study: Queen pawn"]\n\n1. d4 d5 *',
  }));
  await page.goto("/#learn/repertoire");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByLabel("Study link")).toHaveAttribute("placeholder", "https://lichess.org/study/abc123DE");
  await expect(page.getByLabel("Study link")).toHaveValue("");
  await page.getByLabel("Study link").fill("https://lichess.org/study/abc123DE/abc123XY");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Study: Queen pawn" })).toBeVisible();
  const opening = page.locator(".repertoire-grid .card").filter({ hasText: "Study: Open game" });
  await expect(opening.getByText("Black", { exact: true })).toBeVisible();
  await opening.getByRole("button", { name: "Edit", exact: true }).click();
  const nested = page.getByRole("table", { name: /Sideline.*c3/ });
  await nested.getByRole("button", { name: "c3", exact: true }).click();
  await expect(page.getByRole("button", { name: "c3, white pawn", exact: true })).toBeVisible();
});

test("saved lines are grouped by their opening even when they have custom names", async ({ page }) => {
  await page.addInitScript(() => {
    const line = {
      initial: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      side: "w", due: Date.now(), trained: 0, successes: 0,
    };
    localStorage.setItem("novachess-library-v2", JSON.stringify({
      repertoire: [
        { ...line, id: "one", name: "First draft", moves: ["e2e4", "c7c5"] },
        { ...line, id: "two", name: "A different defense", moves: ["e2e4", "e7e6"] },
        { ...line, id: "three", name: "My tournament line", moves: ["e2e4", "c7c5", "g1f3", "d7d6"] },
      ],
    }));
  });
  await page.goto("/#learn/repertoire");
  const sicilian = page.getByRole("region", { name: "Sicilian Defense", exact: true });
  await expect(sicilian.getByRole("heading", { level: 3 })).toHaveText(["First draft", "My tournament line"]);
  await expect(page.getByRole("region", { name: "French Defense", exact: true })).toContainText("A different defense");
});

test("suggestions are opt-in and check saved sidelines for the selected color", async ({ page }) => {
  const { readFileSync } = await import("node:fs");
  const foundation = JSON.parse(readFileSync("public/data/lessons.json", "utf8"))
    .find((line: { name: string }) => line.name === "Sicilian Defense: Core plans");
  await page.addInitScript(moves => {
    const line = {
      initial: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      trained: 0, successes: 0, moves: ["e2e4", "c7c5"],
    };
    localStorage.setItem("novachess-library-v2", JSON.stringify({
      repertoire: [
        { ...line, id: "one", name: "White example", side: "w", due: Date.now() + 60000 },
        { ...line, id: "two", name: "Black example", side: "b", due: 0, branches: [moves] },
      ],
    }));
  }, foundation.moves);
  await page.goto("/#learn/repertoire");
  const sicilian = page.getByRole("region", { name: "Sicilian Defense", exact: true });
  await expect(sicilian).toBeVisible();
  const workspace = (await page.locator("#workspace").boundingBox())!;
  const toggle = page.getByRole("group", { name: "Repertoire color" });
  const buttons = (await toggle.boundingBox())!;
  const section = (await sicilian.boundingBox())!;
  expect(buttons.y).toBeLessThan(section.y);
  expect(buttons.x + buttons.width / 2).toBeCloseTo(workspace.x + workspace.width / 2, 0);
  expect(section.x + section.width / 2).toBeCloseTo(workspace.x + workspace.width / 2, 0);
  await sicilian.getByText("Hide lines", { exact: true }).click();
  await expect(sicilian.getByText("White example")).toBeHidden();
  await sicilian.getByText("Show lines", { exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Repertoire suggestions" })).toHaveCount(0);
  await expect(page.getByText("Due now")).toHaveCount(0);
  await expect(page.getByText("Review status")).toHaveCount(0);
  await page.getByRole("button", { name: "Suggestions", exact: true }).click();
  const suggestions = page.getByRole("dialog", { name: "Repertoire suggestions" });
  await expect(suggestions.getByRole("heading", { name: "Missing opening categories" })).toBeVisible();
  await expect(suggestions.getByRole("heading", { name: "Suggested missing lines" })).toBeVisible();
  await suggestions.getByRole("checkbox", { name: "French Defense", exact: true }).check();
  await suggestions.getByText(/^Sicilian Defense \(/).click();
  const corePlans = suggestions.getByRole("checkbox", { name: "Sicilian Defense: Core plans", exact: true });
  await expect(corePlans).toBeVisible();
  const color = suggestions.getByRole("group", { name: "Color for new lines" });
  await color.getByRole("button", { name: "Black", exact: true }).click();
  await expect(corePlans).toHaveCount(0);
  await color.getByRole("button", { name: "White", exact: true }).click();
  await corePlans.check();
  await suggestions.getByRole("button", { name: "Add selected (2)" }).click();
  await expect(suggestions).toHaveCount(0);
  const french = page.getByRole("region", { name: "French Defense", exact: true });
  await expect(french.getByText("Empty", { exact: true })).toBeVisible();
  const emptyLine = sicilian.locator(".repertoire-line").filter({ hasText: "Sicilian Defense: Core plans" });
  await expect(emptyLine.getByText("Empty", { exact: true })).toBeVisible();
  await expect(emptyLine.getByRole("button", { name: "Train", exact: true })).toHaveCount(0);
  await emptyLine.getByRole("button", { name: "Edit", exact: true }).click();
  await move(page, "e2", "e4");
  await page.getByRole("button", { name: "Save line", exact: true }).click();
  await expect(emptyLine.getByText("1 moves", { exact: true })).toBeVisible();
  await expect(french.getByText("Empty", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Suggestions", exact: true }).click();
  await expect(suggestions.getByRole("checkbox", { name: "French Defense", exact: true })).toHaveCount(0);
  await suggestions.getByText(/^Sicilian Defense \(/).click();
  await expect(corePlans).toHaveCount(0);
});

test("opening categories can be dragged, moved with buttons, and renamed across reloads", async ({ page }) => {
  await page.addInitScript(() => {
    const storageKey = "novachess-library-v2";
    if (localStorage.getItem(storageKey)) return;
    const line = {
      initial: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      side: "w", due: 0, trained: 0, successes: 0,
    };
    localStorage.setItem(storageKey, JSON.stringify({
      repertoire: [
        { ...line, id: "one", name: "My Sicilian line", moves: ["e2e4", "c7c5"] },
        { ...line, id: "two", name: "My French line", moves: ["e2e4", "e7e6"] },
      ],
    }));
  });
  await page.goto("/#learn/repertoire");
  const headings = page.locator(".repertoire-family-name");
  await expect(headings).toHaveText(["French Defense", "Sicilian Defense"]);
  await expect(page.getByRole("button", {name:"Manage", exact:true})).toHaveCount(0);
  await expect(page.locator(".repertoire-heading")).toHaveText("Your repertoire");
  await page.getByRole("button", {name:"Actions for Sicilian Defense"}).click();
  await page.getByRole("button", {name:"Move up", exact:true}).click();
  await expect(headings).toHaveText(["Sicilian Defense", "French Defense"]);
  if (!(await page.evaluate(() => navigator.maxTouchPoints))) {
    await page.locator(".repertoire-category-grip").first().dragTo(headings.last());
    await expect(headings).toHaveText(["French Defense", "Sicilian Defense"]);
    await page.getByRole("button", {name:"Actions for French Defense"}).click();
    await page.getByRole("button", {name:"Move down", exact:true}).click();
  }
  await page.getByRole("button", { name: "Rename Sicilian Defense" }).click();
  await page.getByRole("textbox", { name: "Category name" }).fill("Tournament prep");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(headings).toHaveText(["Tournament prep", "French Defense"]);
  await page.reload();
  await expect(headings).toHaveText(["Tournament prep", "French Defense"]);
  await page.getByRole("searchbox", { name: "Search repertoire" }).fill("tournament");
  const renamed = page.getByRole("region", { name: "Tournament prep" });
  await expect(renamed.getByRole("heading", { name: "My Sicilian line" })).toBeVisible();
  await page.getByRole("button", { name: "Suggestions", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Repertoire suggestions" }).getByText(/^Tournament prep \(/)).toBeVisible();
});

test("a friend can import only the shared repertoire lines with their sidelines", async ({ page, browser }, testInfo) => {
  await page.addInitScript(() => {
    const line = {
      initial: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      side: "b", moves: ["e2e4", "c7c5"], branches: [["e2e4", "e7e6"]],
    };
    localStorage.setItem("novachess-library-v2", JSON.stringify({ repertoire: [
      { ...line, id: "shared", name: 'Shared "defense"' },
      { ...line, id: "private", name: "Private defense" },
    ] }));
  });
  await page.goto("/#learn/repertoire");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Share repertoire" });
  await dialog.getByRole("checkbox", { name: 'Shared "defense"' }).check();
  await dialog.getByRole("button", { name: "Copy link" }).click();
  const link = await dialog.getByRole("textbox", { name: "Share link" }).inputValue();
  const friend = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
  try {
    await friend.goto(link);
    await expect(friend.getByRole("heading", { name: "Shared repertoire" })).toBeVisible();
    await expect(friend.getByText('Shared "defense" · Black')).toBeVisible();
    await expect(friend.getByText("Private defense")).toHaveCount(0);
    await friend.getByRole("button", { name: "Import lines" }).click();
    await expect(friend.getByRole("heading", { name: 'Shared "defense"' })).toBeVisible();
    await friend.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(friend.getByRole("table", { name: /Sideline.*e6/ })).toBeVisible();
  } finally {
    await friend.close();
  }
});

test("repertoire training fits a short viewport and follows a saved sideline", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  await page.setViewportSize({ width: mobile ? 320 : 1366, height: mobile ? 480 : 650 });
  await page.addInitScript(() => {
    localStorage.setItem("novachess-library-v2", JSON.stringify({ repertoire: [{
      id: "practice", name: "Sicilian practice", side: "w",
      initial: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      moves: ["e2e4", "c7c5", "g1f3"],
      branches: [["d2d4", "d7d5", "c2c4"]],
    }] }));
  });
  await page.goto("/#learn/repertoire");
  await page.getByRole("button", { name: "Train", exact: true }).click();
  const board = page.getByRole("group", { name: "Chessboard", exact: true });
  const panel = page.locator(".repertoire-training-panel");
  await expect(board).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight))
    .toBeLessThanOrEqual(1);
  if (!mobile) {
    await expect.poll(async () => Math.abs((await board.boundingBox())!.y - (await panel.boundingBox())!.y))
      .toBeLessThanOrEqual(1);
  }
  await move(page, "d2", "d4");
  await expect(board.getByRole("button", { name: "d5, black pawn", exact: true })).toBeVisible();
  await move(page, "c2", "c4");
  await expect(page.locator(".feedback")).toHaveText("Line completed.");
  await page.getByRole("button", { name: "Restart", exact: true }).click();
  await expect(board.getByRole("button", { name: "d2, white pawn", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hint", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Lines", exact: true })).toBeInViewport();
});

test("Train everything covers both colors and skips empty placeholders", async ({ page }) => {
  await page.addInitScript(() => {
    const initial = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    localStorage.setItem("novachess-library-v2", JSON.stringify({ repertoire: [
      { id: "black", initial, side: "b", name: "Black line", category: "Second opening", moves: ["e2e4", "e7e5"] },
      { id: "white", initial, side: "w", name: "White line", category: "First opening", moves: ["d2d4"] },
      { id: "empty", initial, side: "w", name: "Empty line", category: "First opening", moves: [] },
    ] }));
  });
  await page.goto("/#learn/repertoire");
  await page.getByRole("group", { name: "Repertoire color" }).getByRole("button", { name: "White", exact: true }).click();
  await page.getByRole("button", { name: "Train everything", exact: true }).click();
  await expect(page.getByRole("heading", { name: "White line" })).toBeVisible();
  await expect(page.getByText(/Line 1 of 2/)).toBeVisible();
  await move(page, "d2", "d4");
  await page.getByRole("button", { name: "Next line", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Black line" })).toBeVisible();
  await expect(page.getByText(/Line 2 of 2/)).toBeVisible();
  await expect(page.getByRole("button", { name: "e4, white pawn", exact: true })).toBeVisible();
  await move(page, "e7", "e5");
  await page.getByRole("button", { name: "Finish training", exact: true }).click();
  await expect(page.getByRole("button", { name: "Train everything", exact: true })).toBeVisible();
});

test("Pencil saves category names and reveals the renamed category after filtering", async ({page}) => {
  await page.addInitScript(() => {
    const key = "novachess-library-v2";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      repertoireCategories: { names: { French: "Old prep" }, added: ["French", "Empty"] },
      repertoire: [{ id:"line", category:"French", name:"Exchange", side:"w",
        initial:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        moves:["e2e4","e7e6"], trained:0, successes:0, due:0 }],
    }));
  });
  await page.goto("/#learn/repertoire");
  const save = page.getByRole("button", {name:"Save",exact:true});
  const input = page.getByRole("textbox", {name:"Category name"});
  await page.getByRole("searchbox", {name:"Search repertoire"}).fill("Old prep");
  await page.getByRole("button", {name:"Rename Old prep"}).click();
  await input.fill("  Weekend prep  ");
  await save.click();
  const renamed = page.getByRole("region", {name:"Weekend prep"});
  await expect(renamed.getByRole("heading", {name:"Exchange"})).toBeVisible();
  await page.getByRole("button", {name:"Rename Empty"}).click();
  await input.fill("  ");
  await expect(save).toBeDisabled();
  await input.fill("Next event");
  await save.click();
  await expect(page.getByRole("region", {name:"Next event"})).toBeVisible();
  await page.reload();
  await expect(renamed.getByRole("heading", {name:"Exchange"})).toBeVisible();
  await expect(page.getByRole("region", {name:"Next event"})).toBeVisible();
});

async function openSavedRepertoire(page: Page) {
  await page.addInitScript(() => {
    const key = "novachess-library-v2";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      repertoire: [{ id:"e", category:"French", name:"Exchange", side:"w",
        initial:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        moves:["e2e4","e7e6","d2d4"], branches:[["e2e4","e7e6","b1c3"]] }],
      repertoireCategories:{added:["Empty category"]},
    }));
  });
  await page.goto("/#learn/repertoire");
}

test("training hints reveal the piece before the arrow and reset on a move", async ({page}) => {
  await openSavedRepertoire(page);
  await page.getByRole("button", { name:"Train", exact:true }).click();
  const hint = page.getByRole("button", { name:"Hint", exact:true });
  const arrow = page.locator('g[stroke="#42d9ec"]');
  await hint.click();
  await expect(page.locator(".board-square.hinted")).toHaveAttribute("aria-label", /^e2,/);
  await expect(arrow).toHaveCount(0);
  await expect(page.locator(".feedback")).not.toContainText("e4");
  await hint.click();
  await expect(arrow).toHaveCount(1);
  await expect(page.locator(".feedback")).toBeEmpty();
  await expect(page.locator(".board-square.hinted")).toHaveCount(1);
  await move(page,"e2","e4");
  await expect(arrow).toHaveCount(0);
  await expect(page.locator(".board-square.hinted")).toHaveCount(0);
  await hint.click();
  await expect(arrow).toHaveCount(0);
});

test("folders persist copied lines, cut categories, and keyboard deletions", async ({page}) => {
  await openSavedRepertoire(page);
  const button = (name:string) => page.getByRole("button", { name, exact:true });
  await button("Create folder").click();
  await page.getByLabel("Folder name").fill("Tournament");
  await page.getByRole("dialog").getByText("Create", { exact:true }).click();
  const folder = page.locator(".rep-folders").getByText("Tournament");
  const line = page.getByRole("heading",{name:"Exchange"});
  await line.click();
  await page.keyboard.press("Control+c");
  await folder.click();
  await page.keyboard.press("Control+v");
  await expect(line).toBeVisible();
  await page.locator(".rep-folders").getByText("Home").click();
  await expect(line).toBeVisible();
  await page.getByText("Empty category",{exact:true}).click();
  await page.keyboard.press("Control+x");
  await folder.click();
  await page.keyboard.press("Control+v");
  await page.reload();
  await expect(page.locator(".repertoire-family-name")).toHaveText(["French"]);
  await folder.click();
  await expect(page.locator(".repertoire-family-name")).toHaveText(["Empty category","French"]);
  await line.click();
  await page.keyboard.press("Delete");
  await page.getByRole("dialog").getByText("Delete",{exact:true}).click();
  await expect(line).toHaveCount(0);
  await page.getByText("Empty category",{exact:true}).click();
  await page.keyboard.press("Backspace");
  await page.getByRole("dialog").getByText("Delete",{exact:true}).click();
  await expect(page.getByText("Empty category",{exact:true})).toHaveCount(0);
  await page.locator(".rep-folders").getByText("Home").click();
  await expect(line).toBeVisible();
});

test("dragging a line between categories and using the category context menu", async ({page}) => {
  await openSavedRepertoire(page);
  const line = page.locator(".repertoire-line");
  const empty = page.getByText("Empty category",{exact:true});
  if (!await page.evaluate(() => navigator.maxTouchPoints)) {
    await line.dragTo(empty);
    await expect(page.getByRole("region",{name:"Empty category"}).locator(".repertoire-line")).toHaveCount(1);
  }
  await empty.click({button:"right"});
  await page.locator(".rep-menu").getByText("Copy").click();
  await page.keyboard.press("Control+v");
  await expect(page.getByText("Empty category (copy)",{exact:true})).toBeVisible();
});

test("a whole opening can be moved to a folder alongside newly built lines", async ({page}) => {
  await openSavedRepertoire(page);
  const button = (name:string) => page.getByRole("button", {name,exact:true});
  await button("Create folder").click();
  await page.getByLabel("Folder name").fill("Matches");
  await page.getByLabel("Folder name").press("Enter");
  const folder = page.locator(".rep-folders").getByText("Matches");
  if (await page.evaluate(() => navigator.maxTouchPoints)) {
    await button("Actions for French").click();
    await page.locator(".rep-menu").getByText("Cut").click();
    await folder.click();
    await button("Paste French").click();
  } else {
    await page.getByText("French",{exact:true}).dragTo(folder);
    await expect(page.locator(".repertoire-line")).toHaveCount(0);
    await folder.click();
  }
  await expect(page.locator(".repertoire-line")).toHaveCount(1);
  await button("Add line").click();
  await page.getByLabel("Line name").fill("Extra");
  await move(page, "e2", "e4");
  await button("Save line").click();
  await expect(page.locator(".repertoire-line")).toHaveCount(2);
  await expect(folder).toHaveAttribute("aria-pressed","true");
});

test("category training stays in the selected opening and skips placeholders", async ({page}) => {
  await openSavedRepertoire(page);
  await expect(page.getByRole("button",{ name:"Train Empty category" })).toBeDisabled();
  await page.getByText("French",{exact:true}).click();
  await page.getByRole("button",{ name:"Train French" }).click();
  await expect(page.getByRole("heading",{name:"Exchange"})).toBeVisible();
  await expect(page.getByText(/Line 1 of 1/)).toBeVisible();
});

test("add a named opening category to a folder and save its first line", async ({page}) => {
  await page.goto("/#learn/repertoire");
  const button = (name: string) => page.getByRole("button", {name, exact:true});
  await button("Create folder").click();
  await page.getByLabel("Folder name").fill("Classical");
  await button("Create").click();
  await button("Classical").click();
  await button("Add category").click();
  await page.getByLabel("Category name").fill("  My openings  ");
  await button("Create").click();
  await button("Add category").click();
  await page.getByLabel("Category name").fill("my openings");
  await expect(button("Create")).toBeDisabled();
  await button("Cancel").click();
  await button("Add line to My openings").click();
  await page.getByLabel("Line name").fill("King pawn");
  await move(page, "e2", "e4");
  await button("Save line").click();
  const category = page.getByRole("region", { name:"My openings", exact:true });
  await expect(category.getByText("King pawn")).toBeVisible();
  await page.reload();
  await expect(category).toHaveCount(0);
  await button("Classical").click();
  await expect(category.getByText("King pawn")).toBeVisible();
});

test("repertoire evaluation follows the position through mate and navigation", async ({ page }) => {
  await page.goto("/#learn/repertoire");
  await page.getByRole("button", { name: "Add line", exact: true }).click();
  const score = page.locator(".repertoire-score strong");
  const bar = page.getByRole("img", { name: /^Evaluation / });
  await expect(bar).toBeInViewport();
  await expect(score).toHaveText(/^[+-]\d+\.\d+$/, { timeout: 15000 });
  await move(page, "f2", "f3");
  await move(page, "e7", "e5");
  await move(page, "g2", "g4");
  await move(page, "d8", "h4");
  await expect(score).toHaveText("Mate");
  await expect(bar).toHaveAccessibleName("Evaluation Mate");
  await page.getByRole("button", { name: "Previous move" }).click();
  await expect(score).toHaveText("M-1", { timeout: 15000 });
});
