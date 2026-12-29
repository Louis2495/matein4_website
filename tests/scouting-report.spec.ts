import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const trap = {
      moves: ["f2f3", "e7e5", "g2g4", "d8h4"],
      notation: ["f3", "e5", "g4", "Qh4#"],
      human: "w",
      result: "0-1",
    };
    const sicilian = {
      moves: ["e2e4", "c7c5"],
      notation: ["e4", "c5"],
      human: "w",
      result: "1-0",
    };
    const games = [
      { ...trap, timeControl: "1" },
      { ...trap, timeControl: "3|2" },
      { ...sicilian, timeControl: "10" },
      { ...sicilian, result: "1/2-1/2" },
      { ...sicilian, human: "b", timeControl: "5" },
    ].map((g, i) => ({
      ...g,
      id: "report-" + i,
      title: "Standard",
      kind: "game",
      variant: "chess",
      origin: "novachess",
      initial: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      folder: "Games",
      created: Date.now() - i,
    }));
    localStorage.setItem(
      "novachess-library-v2",
      JSON.stringify({ profile: { name: "Tester" }, games }),
    );
  });
  await page.goto("/#research");
  await page.getByRole("button", { name: "Matein4", exact: true }).click();
  await page.getByRole("button", { name: "Load games", exact: true }).click();
  await expect(page.getByRole("button", { name: "Source", exact: true })).toHaveAttribute("aria-expanded", "false");
});
test("Research starts the report after an opening name or typed moves", async ({
  page,
}) => {
  const launch = page.getByRole("button", {
    name: "Scouting report",
    exact: true,
  });
  await expect(page.locator(".research-form > .card")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Source", exact: true })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Public username")).toBeHidden();
  await expect(page.locator(".research-form > .scout-launch")).toBeVisible();
  await launch.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", {name:"Full report"}).click();
  const input = dialog.getByLabel(/Expected opening/);
  const box = (await dialog.boundingBox())!;
  for (const axis of ["width", "height"] as const) {
    const ratio = box[axis] / page.viewportSize()![axis];
    expect(ratio).toBeGreaterThan(0.9);
    expect(ratio).toBeLessThan(1);
  }
  await expect(dialog.locator(".board-player-name[data-color=w]")).toHaveText("Tester");
  await expect(dialog.locator(".board-player-name[data-color=b]")).toHaveText("Opponents");
  await expect(dialog.getByText("Start", { exact:true })).toHaveCount(0);
  await input.fill("Sicilian");
  await expect(dialog.locator(".scout-options")).not.toContainText("B20");
  await dialog
    .getByRole("button", { name: /Sicilian Defense 1. e4 c5/ })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Black", exact: true }).click();
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("1 wins, 0 losses, 1 draws");
  await expect(dialog).toContainText("No further moves");
  await expect(dialog.getByText(/Back one move|All openings/)).toHaveCount(0);
  await dialog.getByText("Change", { exact: true }).click();
  await input.fill("1. e4");
  await input.press("Enter");
  await expect(dialog.locator(".scout-plan")).toHaveCount(0);
  await expect(dialog).toContainText("Most played against them");
  await expect(dialog.locator(".scout-chart")).toContainText("1… c5");
  await dialog.getByText("Change", { exact: true }).click();
  await input.fill("B20");
  await expect(dialog).toContainText("No match.");
  await input.fill("e4 e5 Nf3 Nc6 Bc4");
  await input.press("Enter");
  await expect(dialog.locator(".scout-steps")).toContainText("3.Bc4");
  await expect(dialog.getByText("Start", { exact:true })).toHaveCount(0);
  await dialog.getByText("Change", { exact: true }).click();
  await input.fill("e4 c5");
  await expect(dialog.locator(".scout-count").first()).toHaveText("2 games");
  await input.fill("1. e4 e4");
  await expect(dialog).toContainText("No match.");
  await input.fill("1. d4 d5");
  await input.press("Enter");
  await expect(dialog).toContainText("No finished games match");
  await dialog.getByText("Change", { exact: true }).click();
  await input.fill("1. f3 e5");
  await input.press("Enter");
  await expect(dialog).toContainText("Their most common reply");
  await expect(dialog.locator(".scout-finding")).toContainText("allows mate in one", {timeout:15000});
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("0 wins, 2 losses, 0 draws");
  expect(
    await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  ).toBeTruthy();
  await dialog.getByText("Continue from here").click();
  await expect(dialog.locator(".scout-finding")).toContainText("Qh4# delivers checkmate");
  await expect(dialog.locator(".scout-chart")).toContainText("2… Qh4#");
  await dialog.locator(".scout-chart button").first().click();
  await page.getByRole("button", { name: "Open in Research" }).click();
  await expect(page.locator(".research-history tbody tr")).toHaveCount(2);
  await launch.click();
  await dialog.getByText("Change", { exact: true }).click();
  await expect(dialog.getByText("Use board moves")).toHaveCount(0);
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("1 wins, 2 losses, 1 draws");
});
test("Research separates colors, checks a repeated trap and opens it on the board", async ({
  page,
}) => {
  const launch = page.getByRole("button", {
    name: "Scouting report",
    exact: true,
  });
  const arrows = page.locator(".research-layout .board-marks g");
  await expect(arrows).toHaveCount(2);
  await launch.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", {name:"Full report"}).click();
  await dialog.getByRole("button", { name: "Black", exact: true }).click();
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("1 wins, 2 losses, 1 draws");
  await expect(
    dialog.getByRole("button", { name: /Sicilian.*50%/ }),
  ).toBeVisible();
  await expect(dialog.getByText(/Your opening moves|Lines they lost repeatedly|Pause|Resume/)).toHaveCount(0);
  await expect(dialog.locator(".scout-plan, .scout-results")).toHaveCount(0);
  const row = dialog.locator(".scout-chart button").filter({hasText:"Sicilian"});
  const left = (await row.locator("strong").boundingBox())!;
  const bar = (await row.locator(".scout-outcomes").boundingBox())!;
  const right = (await row.locator("b").boundingBox())!;
  expect(left.x + left.width).toBeLessThan(bar.x);
  expect(bar.x + bar.width).toBeLessThan(right.x);
  const mixed = dialog.getByRole("img", {name:"1 wins · 0 losses · 1 draws"});
  const widths = await mixed.evaluate(el => Array.from(el.children, child =>
    Math.round(child.getBoundingClientRect().width / el.getBoundingClientRect().width * 100)));
  expect(widths).toEqual([50, 0, 50]);
  const losses = dialog.getByRole("img", {name:"0 wins · 2 losses · 0 draws"});
  await expect(losses.locator(".scout-losses")).toHaveCSS("background-color","rgb(255, 83, 100)");
  const trap = dialog.locator(".scout-finding").filter({hasText:"g4 allows mate in one"});
  await expect(trap).toBeVisible({ timeout: 15000 });
  await expect(trap).not.toContainText("Replay line");
  expect(
    await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  ).toBeTruthy();
  const board = dialog.locator(".scout-board");
  const square = (name: string) => board.locator('.board-square[aria-label^="' + name + ',"]');
  await expect(trap).toContainText("Qh4# delivers checkmate");
  await expect(dialog).not.toContainText(/Practice|Show suggested line|Try a move/);
  await trap.locator(".scout-best").hover();
  await expect(square("h4")).toHaveAttribute("aria-label", /black queen/);
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("0 wins, 2 losses, 0 draws");
  await page.mouse.move(0,0);
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("1 wins, 2 losses, 1 draws");
  await expect(square("d8")).toHaveAttribute("aria-label", /black queen/);
  await dialog.getByRole("button", {name:/Sicilian.*50%/}).click();
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("1 wins, 0 losses, 1 draws");
  await expect(trap).toHaveCount(0);
  await dialog.getByText("Change", {exact:true}).click();
  await square("f2").click();
  await square("f3").click();
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("0 wins, 2 losses, 0 draws");
  await expect(trap).toBeVisible({timeout:15000});
  await square("e7").click();
  await square("e6").click();
  await expect(dialog).toContainText("No finished games match");
  await expect(trap).toHaveCount(0);
  await board.getByLabel("Previous preview move").click();
  await trap.locator(".scout-best").click({timeout:15000});
  await expect(square("h4")).toHaveAttribute("aria-label", /black queen/);
  await page.getByRole("button", { name: "Open in Research" }).click();
  await expect(page.locator(".research-history tbody tr")).toHaveCount(2);
  await launch.click();
  await dialog.getByText("Change",{exact:true}).click();
  await dialog.getByText("White", { exact: true }).click();
  await expect(dialog.locator(".scout-opponent .result-counts")).toHaveAccessibleName("0 wins, 1 losses, 0 draws");
  await dialog.getByRole("button", { name: /Sicilian.*0%/ }).click();
  await page.getByRole("button", { name: "Open in Research" }).click();
  await expect(page.locator(".research-history [aria-current]")).toHaveText("c5");
});

test("Scouting finds and replays a repeated move-ten blunder across move orders", async ({
  page,
}) => {
  await page.route("https://lichess.org/api/games/user/deep?*", (route) =>
    route.fulfill({
      body: ["a3 a6 b3 b6", "b3 b6 a3 a6"]
        .map((prefix) =>
          JSON.stringify({
            variant: "standard",
            players: {
              white: { user: { name: "deep" } },
              black: { user: { name: "other" } },
            },
            winner: "black",
            moves:
              prefix +
              " c3 c6 Bb2 Bb7 Qc2 Qc7 Qd1 Qd8 Bc1 Bc8 h3 h6 f3 e5 g4 Qh4#",
          }),
        )
        .join("\n"),
    }),
  );
  await page.getByRole("button", { name: "Source", exact: true }).click();
  await page.getByRole("button", { name: "Lichess", exact: true }).click();
  await page.getByLabel("Public username").fill("deep");
  await page.getByRole("button", { name: "Load games", exact: true }).click();
  await expect(page.locator(".research-source-toggle")).toHaveText("deep");
  await page
    .getByRole("button", { name: "Scouting report", exact: true })
    .click();
  const report = page.getByRole("dialog");
  await report.getByRole("button", {name:"Full report"}).click();
  await report.getByRole("button", { name: "Black", exact: true }).click();
  const line = report.locator(".scout-finding").filter({hasText:"10.g4 allows mate in one"});
  await expect(line).toBeVisible({ timeout: 15000 });
  await expect(line).toContainText("2 of 2 games here");
  await expect(line).toContainText("multiple move orders");
  await line.locator(".scout-error").click();
  const board = report.locator(".scout-board");
  await expect(board.locator(".scout-steps")).toContainText("10.g4");
  await expect(report.locator(".scout-opponent .result-counts b")).toHaveText(["0","2","0"]);
  await expect(line.locator(".scout-best")).toHaveText("Qh4#");
  await board.getByLabel("Next preview move").click();
  await expect(board.locator(".scout-steps")).toContainText("10…Qh4#");
  await page.getByRole("button", { name: "Open in Research" }).click();
  await expect(page.locator(".research-history [aria-current]")).toHaveText(
    "Qh4#",
  );
  await expect(page.locator(".research-history tbody tr")).toHaveCount(10);
});

test("Scouting shows multiple repeated traps including a queen loss the opponent recovered from", async ({page}) => {
  await page.route("https://lichess.org/api/games/user/recovered?*", route =>
    route.fulfill({
      body: ["Qxe5+ Nxe5", "Qxe5+ Nxe5", "Bc4 Nf6", "f3 e5 g4 Qh4#", "f3 e5 g4 Qh4#"].map((end, index) =>
        JSON.stringify({
          id: String(index),
          variant: "standard",
          players: {white:{user:{name:"recovered"}}, black:{user:{name:"other"}}},
          winner: index === 0 ? "white" : "black",
          moves: index < 3 ? "e4 e5 Qh5 Nc6 " + end : end,
        })
      ).join("\n")
    })
  );
  await page.getByRole("button", { name: "Source", exact: true }).click();
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("recovered");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".research-source-toggle")).toHaveText("recovered");
  await page.getByRole("button",{name:"Scouting report",exact:true}).click();
  const report = page.getByRole("dialog");
  await report.getByRole("button", {name:"Full report"}).click();
  await report.getByRole("button",{name:"Black",exact:true}).click();
  const finding = report.locator(".scout-finding").filter({hasText:"Qxe5+"});
  await expect(finding).toBeVisible({timeout:15000});
  await expect(report.locator(".scout-finding").filter({hasText:"allows mate in one"})).toBeVisible({timeout:15000});
  await expect(finding).toContainText("2 of 3 games here");
  await expect(finding).toContainText("capture the queen on e5");
  await expect(finding).toContainText(/Evaluation swing ≈ [0-9]+[.][0-9] pawns/);
  await expect(finding).toContainText("Nxe5 takes the queen");
  await expect(finding.locator(".scout-answer")).toHaveText(/Nxe5 takes the queen.* -[0-9]+[.][0-9]$/);
  await expect(finding.locator(".scout-sequence button").nth(3)).toHaveText("Nc6");
  await finding.locator(".scout-defense").first().click();
  const board = report.locator(".scout-board");
  await expect(board.locator(".scout-steps")).toContainText("4.");
  await board.getByLabel("Previous preview move").click();
  await expect(board.locator(".scout-steps")).toContainText("3…Nxe5");
  await board.locator(".scout-moves button").nth(3).click();
  await expect(report.locator(".scout-opponent .result-counts b")).toHaveText(["1","2","0"]);
  await expect(finding).toBeVisible({timeout:15000});
  await expect(report.locator(".scout-finding").filter({hasText:"allows mate in one"})).toBeVisible();
  expect(await report.evaluate(d => d.scrollWidth <= d.clientWidth + 1)).toBeTruthy();
});

test("Summary opens immediately, separates opening frequency from wins and previews the reply", async ({page})=>{
  await page.locator(".scout-launch").click();
  const report = page.getByRole("dialog");
  const summary = report.getByRole("button",{name:"Summary",exact:true});
  await expect(summary).toHaveAttribute("aria-pressed","true");
  await expect(report.getByRole("heading",{name:"Scouting report"})).toHaveCount(0);
  const opponent = report.locator(".scout-opponent");
  await expect(opponent.locator(":scope > span")).toHaveText(["Tester","Opponents","Draws"]);
  const styles = await opponent.locator(":scope > span").evaluateAll(labels => labels.map(label => {
    const {fontSize, fontFamily, fontWeight, color} = getComputedStyle(label);
    return [fontSize, fontFamily, fontWeight, color];
  }));
  expect(styles).toEqual([styles[0], styles[0], styles[0]]);
  await expect(opponent.locator(".result-counts")).toHaveAccessibleName("1 wins, 2 losses, 1 draws");
  await expect(summary).toBeVisible();
  expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await report.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(summary).toHaveAttribute("aria-pressed","true");
  const sicilian = report.locator(".prep-openings button").filter({hasText:"Sicilian"});
  const charts = report.locator(".prep-charts");
  const chart = (name:string) => charts.getByRole("group",{name,exact:true}).locator(".prep-pie");
  const pie = chart("Overall");
  await expect(charts.locator(".prep-pie")).toHaveCount(4);
  await expect(report.locator(".scout")).toHaveCSS("row-gap", /^(24|32)px$/);
  await expect(chart("Bullet")).toHaveAttribute("aria-label","e4 0%, d4 0%, Other 100%");
  await expect(chart("Blitz")).toHaveAttribute("aria-label","e4 0%, d4 0%, Other 100%");
  await expect(chart("Rapid")).toHaveAttribute("aria-label","e4 100%, d4 0%");
  await expect(pie).toHaveAttribute("aria-label","e4 50%, d4 0%, Other 50%");
  await expect(pie).toHaveCSS("background-image", /conic-gradient/);
  const overall = charts.getByRole("group",{name:"Overall"});
  await expect(overall.getByRole("button",{name:/d4/})).toContainText("0%");
  const first = overall.getByRole("button",{name:/e4/});
  await expect(first).toHaveCount(1);
  await expect(first).toContainText("e4");
  await expect(report.getByRole("img",{name:"1 wins, 2 losses, 1 draws"})).toBeVisible();
  const accuracy = report.locator(".scout-accuracy");
  await expect(accuracy).toContainText("Opening accuracy");
  await expect(report.locator(".scout-findings")).toHaveCount(0);
  await expect(accuracy.locator(".accuracy-chart")).toBeHidden();
  await accuracy.locator("summary").click();
  const barnes = accuracy.locator("button").filter({hasText:"Barnes"});
  await expect(barnes).toContainText("2 of 2 games",{timeout:15000});
  await expect(barnes.locator("strong")).toHaveText(/^(0|50)%$/);
  await expect(accuracy.locator(".accuracy-track")).toHaveCount(2);
  await expect(accuracy.locator(".accuracy-track i").first()).toHaveCSS("background-color","rgb(57, 138, 255)");
  await barnes.click();
  await expect(report.getByRole("button",{name:"Full report"})).toHaveAttribute("aria-pressed","true");
  await expect(accuracy).toHaveCount(0);
  const card = report.locator(".scout-findings article").first();
  await expect(card).toContainText("2 of 2 games here · Small sample",{timeout:15000});
  await expect(card).toContainText("2.g4");
  await expect(card).toContainText("checkmate");
  await expect(card).toContainText("2 of 2 replies matched");
  await expect(card).not.toContainText("Rarely faced");
  await expect(report.locator(".scout-findings h3")).toHaveText("Repeated Mistakes (1)");
  const reply = card.locator(".scout-answer");
  await reply.hover();
  const board=report.locator(".scout-board");
  await expect(board.locator('[aria-label^="h4,"]')).toHaveAttribute("aria-label", /black queen/);
  await reply.click();
  await expect(board.locator(".scout-steps")).toContainText("Qh4#");
  await expect(card).toBeVisible();
  await expect(report.locator(".scout-key")).toHaveCount(0);
  await expect(board.locator(".eval-meter")).toHaveAttribute("aria-label","Evaluation checkmate");
  await summary.click();
  await first.click();
  await expect(summary).toHaveAttribute("aria-pressed","true");
  await expect(board.locator(".scout-steps")).toContainText("1.e4");
  await expect(report.locator(".scout-opponent .result-counts")).toHaveAccessibleName("1 wins, 0 losses, 1 draws");
  const meter = board.locator(".eval-meter");
  await expect(meter).toHaveAttribute("aria-label", /^Evaluation [+-]/,{timeout:15000});
  const bar = (await meter.boundingBox())!;
  const squares = (await board.locator(".board").boundingBox())!;
  expect(bar.x + bar.width).toBeLessThan(squares.x);
  expect(Math.abs(bar.height - squares.height)).toBeLessThan(2);
  await summary.click();
  await report.getByRole("button",{name:"White",exact:true}).click();
  await expect(sicilian).toContainText("100%");
  await expect(pie).toHaveCount(0);
  await expect(accuracy).toContainText("Sicilian");
  await expect(report).toContainText("Make a first move on the board");
  await expect(report).toContainText("After 1.e4");
  for (const square of ["e2","e4"]) await board.locator('[aria-label^="'+square+',"]').click();
  await expect(summary).toHaveAttribute("aria-pressed","true");
  await expect(chart("Blitz")).toHaveAttribute("aria-label","c5 100%");
  await expect(pie).toHaveAttribute("aria-label","c5 100%");
  await expect(charts.getByRole("group",{name:"Rapid"})).toContainText("No games");
  await report.getByRole("button",{name:"Change first move"}).click();
  await expect(pie).toHaveCount(0);
  await expect(card).toHaveCount(0);
  expect(await report.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
});

test("Full report surfaces a rarely faced refutation ahead of a familiar one", async ({page}) => {
  await page.route("https://lichess.org/api/games/user/hidden?*", route =>
    route.fulfill({body: [
      "f3 e5 g4 Nc6", "f3 e5 g4 Nc6", "f3 e5 e4 Nf6",
      "e4 e5 Qh5 Nc6 Qxe5+ Nxe5", "e4 e5 Qh5 Nc6 Qxe5+ Nxe5",
    ].map((moves, i) => JSON.stringify({
      id:String(i), variant:"standard", moves, winner:i < 3 ? "white" : "black",
      players:{white:{user:{name:"hidden"}}, black:{user:{name:"other"}}},
    })).join("\n")}));
  await page.locator(".research-source-toggle").click();
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("hidden");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".research-source-toggle")).toHaveText("hidden");
  await page.locator(".scout-launch").click();
  await page.getByRole("button",{name:"Full report"}).click();
  const cards = page.locator(".scout-findings article");
  await expect(cards.filter({hasText:"Qxe5+"})).toBeVisible({timeout:25000});
  await expect(cards.first()).toContainText("Qh4#",{timeout:25000});
  await expect(cards.first()).toContainText("2 of 3 games here");
  await expect(cards.first()).toContainText("Rarely faced · 0 of 2 replies matched");
  await expect(cards.first()).toContainText("Usually faced Nc6");
});

test("Autoplay animates the board without filtering out the line", async ({page}) => {
  await page.locator(".scout-launch").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button",{name:"Summary",exact:true}).click();
  for (const name of ["Bullet","Blitz","Rapid"]) {
    const group = dialog.locator(".prep-charts").getByRole("group",{name,exact:true});
    await expect(group.locator("svg")).toBeVisible();
    await expect(group).not.toContainText(name);
  }
  await dialog.getByRole("button",{name:"Full report"}).click();
  const card = dialog.locator(".scout-findings article").first();
  const board = dialog.locator(".scout-board");
  const steps = board.locator(".scout-steps");
  await card.getByRole("button",{name:"Play line"}).click({timeout:20000});
  await board.getByLabel("Playback speed").selectOption("0.5");
  await expect(steps).toContainText("1.f3");
  await card.getByRole("button",{name:"Pause line"}).click();
  await board.getByLabel("Playback speed").selectOption("3");
  await page.waitForTimeout(450);
  await expect(steps).toContainText("1.f3");
  await board.getByRole("button",{name:"Resume line"}).click();
  await expect(steps).toContainText("2…Qh4#");
  await expect(board.locator('[aria-label^="h4,"]')).toHaveAttribute("aria-label", /black queen/);
  await expect(card.getByRole("button",{name:"Replay line"})).toBeVisible();
  await expect(dialog.getByRole("button",{name:"Full report"})).toHaveAttribute("aria-pressed","true");
  await board.getByRole("button",{name:"Stop playback"}).click();
  await expect(board.locator('[aria-label^="h4,"]')).toHaveAttribute("aria-label", /empty/);
  await dialog.getByRole("button",{name:"Full report"}).click();
  await dialog.locator(".scout-finding").first().getByRole("button",{name:"Play line"}).click();
  await expect(board.getByLabel("Playback speed")).toHaveValue("3");
  await dialog.getByRole("button",{name:"Summary"}).click();
  await expect(board.getByLabel("Playback speed")).toHaveCount(0);
  await dialog.getByRole("button",{name:"White",exact:true}).click();
  await dialog.locator(".scout-opening-line .scout-play").first().click();
  await expect(steps).toContainText("1…c5");
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
});

test("Black replies combine Italian, Spanish and Vienna games ahead of the French", async ({page}) => {
  await page.route("https://lichess.org/api/games/user/replies?*", route => route.fulfill({
    body: ["e4 e5 Nf3 Nc6 Bc4", "e4 e5 Nf3 Nc6 Bb5", "e4 e5 Nc3", "e4 e6 d4 d5", "e4 e6 d4 d5 e5"]
      .map((moves,i) => JSON.stringify({ id:"reply"+i, variant:"standard", speed:"blitz", moves, winner:"black",
        players:{ white:{user:{name:"other"}}, black:{user:{name:"replies"}} } })).join("\n"),
  }));
  await page.getByRole("button",{name:"Source",exact:true}).click();
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("replies");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".research-source-toggle")).toHaveText("replies");
  await page.locator(".scout-launch").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button",{name:"Summary",exact:true}).click();
  await dialog.getByRole("button",{name:"White",exact:true}).click();
  const rows = dialog.locator(".scout-opening-line");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(/1…e5.*3 of 5.*60%/);
  await expect(rows.last()).toContainText(/1…e6.*2 of 5.*40%/);
  await dialog.getByRole("button",{name:"After 1.e4"}).click();
  await expect(dialog.getByRole("group",{name:"Overall"}).locator(".prep-pie")).toHaveAttribute("aria-label","e5 60%, e6 40%");
  await rows.first().locator("button").last().click();
  await expect(dialog.locator(".scout-steps")).toContainText("1…e5");
  await expect(dialog.getByRole("button",{name:"Summary"})).toHaveAttribute("aria-pressed","true");
});

test("Prepare opens at one repeated mistake and replays both branches in place", async ({page}) => {
  await page.locator(".scout-launch").click();
  await page.getByRole("button",{name:"Prepare",exact:true}).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button",{name:"Prepare", exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(dialog.locator(".scout-view button")).toHaveText(["Summary","Prepare","Full report"]);
  const plan = dialog.locator(".prep-plan");
  const board = dialog.locator(".scout-board");
  await expect(plan.locator(".plan-turn")).toContainText("2…Qh4#", {timeout:20000});
  if (page.viewportSize()!.width > 740) {
    expect((await plan.boundingBox())!.y).toBeCloseTo((await board.locator(".board").boundingBox())!.y,0);
  }
  const scores = dialog.locator(".scout-opponent");
  await expect(scores).not.toContainText("games");
  await expect(scores.locator("b")).toHaveText(["0","2","0"]);
  for (let i=0; i<3; i++) {
    const name = (await scores.locator(":scope > span").nth(i).boundingBox())!;
    const count = (await scores.locator("b").nth(i).boundingBox())!;
    expect(name.x + name.width/2).toBeCloseTo(count.x + count.width/2,0);
  }
  await expect(dialog.locator(".prep-charts,.scout-findings,.scout-accuracy")).toHaveCount(0);
  await expect(board.locator(".scout-steps")).toContainText("2.g4");
  await expect(plan.locator(".plan-turn button").first()).toHaveCSS("background-color","rgb(168, 55, 55)");
  await expect(plan.locator(".plan-turn button").last()).toHaveCSS("background-color","rgb(24, 116, 72)");
  await expect(plan.locator(".plan-route .scout-key")).toHaveCount(0);
  const route = plan.locator(".plan-route");
  await expect(route.locator("button:not(.scout-play)")).toHaveText(["1.f3","e5"]);
  await expect(route.locator("small")).toHaveCount(0);
  await expect(route.getByRole("button",{name:"1…e5"})).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  await plan.getByText(/They played 2.g4/).click();
  await expect(plan.locator(".plan-history button")).toHaveCount(2);
  await expect(plan.locator(".plan-history button").last()).toContainText("2 of 2");
  await plan.getByRole("button",{name:/Your reply/}).click();
  await expect(board.locator(".scout-steps")).toContainText("2…Qh4#");
  await plan.getByText("If they avoid the trap").click();
  const alternative = plan.locator("details .scout-sequence button").first();
  await alternative.click();
  await expect(board.locator(".scout-steps")).not.toContainText("2…Qh4#");
  await plan.locator(".plan-route .scout-play").click();
  await board.getByLabel("Playback speed").selectOption("3");
  await expect(board.locator(".scout-steps")).toContainText("2…Qh4#");
  await dialog.getByRole("button",{name:"White",exact:true}).click();
  await expect(plan).toContainText("No reliable trap found");
  await expect(plan.locator(".plan-turn")).toHaveCount(0);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
});

test("Prepare reuses saved Stockfish checks after a page reload", async ({page}) => {
  await page.locator(".scout-launch").click();
  await page.getByRole("button",{name:"Prepare",exact:true}).click();
  await expect(page.locator(".plan-empty")).toHaveText("Checking for mistakes you can punish");
  const answer = page.locator(".plan-turn");
  await expect(answer).toContainText("2…Qh4#", {timeout:20000});
  await expect(page.locator(".scout-board .eval-meter")).toHaveAttribute("aria-label", /^Evaluation M-1$/,{timeout:15000});
  await page.reload();
  await expect(page.locator(".scout-launch")).toBeVisible();
  await page.evaluate(() => {
    const WorkerClass = window.Worker;
    window.Worker = class extends WorkerClass {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (/stockfish|scouting.worker/.test(String(url))) throw Error("Should use the saved analysis");
        super(url,options);
      }
    };
  });
  await page.locator(".scout-launch").click();
  await page.getByRole("button",{name:"Prepare",exact:true}).click();
  await expect(answer).toContainText("2…Qh4#");
  await expect(page.locator(".scout-board .eval-meter")).toHaveAttribute("aria-label", /^Evaluation M-1$/);
});

test("Full report scans during Summary and shares completed checks with Prepare", async ({page}) => {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, key) {
      const request = put.call(this, value, key);
      if (Array.isArray(key) && key[1] === "full-v2") {
        request.addEventListener("success", () => sessionStorage.setItem("fullReady","yes"));
      }
      return request;
    };
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, options?:any) {
      if (message?.type === "filter" || /^go depth (11 |14 movetime 250)/.test(String(message))) {
        const key = message?.type === "filter" ? "filters" : "searches";
        sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key)) + 1));
      }
      post.call(this, message, options);
    };
  });
  await page.locator(".scout-launch").click();
  const dialog = page.getByRole("dialog");
  const button = (name:string) => dialog.getByRole("button",{name,exact:true});
  for (const name of ["Rapid","Bullet","Blitz","Overall"]) {
    await expect(dialog.getByRole("group",{name,exact:true})).toBeVisible();
  }
  const searches = () => page.evaluate(() => Number(sessionStorage.getItem("searches")));
  expect(await page.evaluate(() => sessionStorage.getItem("filters"))).toBe("1");
  await expect.poll(searches, {timeout:15000}).toBeGreaterThan(0);
  await expect(dialog.locator(".scout-findings")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("fullReady")), {timeout:15000}).toBe("yes");
  const background = await searches();
  await button("Full report").click();
  await expect(dialog.locator(".scout-finding")).toContainText("Qh4#", {timeout:15000});
  await expect(dialog.locator(".scout-findings progress")).toHaveCount(0,{timeout:15000});
  const count = await searches();
  expect(count).toBe(background);
  await button("Prepare").click();
  await expect(dialog.locator(".plan-turn")).toContainText("Qh4#");
  expect(await searches()).toBe(count);
});

test("Scouting bar holds the last displayed evaluation during fresh and cached navigation", async ({page}) => {
  await page.route("**/engine/stockfish-19-lite-single.js", r => r.fulfill({
    contentType:"application/javascript",
    body:`let black = false;
      onmessage=({data})=>{
        if(data==='uci') postMessage('uciok');
        if(data==='isready') postMessage('readyok');
        if(data.startsWith('position fen')) black=data.includes(' b ');
        if(data.startsWith('go ')) setTimeout(()=>{
          postMessage(black ? 'info depth 14 score cp 200 pv e7e5' : 'info depth 14 score cp 200 pv e2e4');
          postMessage(black ? 'bestmove e7e5' : 'bestmove e2e4');
        }, black ? 900 : 0);
      };`
  }));
  await page.locator(".scout-launch").click();
  const meter = page.locator(".scout-board .eval-meter");
  const height = () => meter.locator("div").evaluate(el => parseFloat(el.style.height));
  await expect(meter).toHaveAttribute("aria-label","Evaluation +2.00");
  const initial = await height();
  expect(initial).toBeGreaterThan(50);
  await page.locator(".prep-charts").getByRole("group",{name:"Overall"}).getByRole("button",{name:/e4/}).click();
  await expect(meter).toHaveAttribute("aria-label","Evaluation pending");
  expect(await height()).toBe(initial);
  await expect(meter).toHaveAttribute("aria-label","Evaluation -2.00");
  expect(await height()).toBeLessThan(50);
  await page.getByLabel("Previous preview move").click();
  await expect(meter).toHaveAttribute("aria-label","Evaluation +2.00");
  const board = page.locator(".scout-board .board");
  for (const square of ["d2","d4"]) await board.locator('[aria-label^="'+square+',"]').click();
  await expect(meter).toHaveAttribute("aria-label","Evaluation pending");
  expect(await height()).toBe(initial);
});

test("Prepare offers both central pawn moves even without a repeated line", async ({page}) => {
  await page.locator(".scout-launch").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button",{name:"Prepare",exact:true}).click();
  const select = dialog.getByRole("combobox",{name:"First move"});
  for (const move of ["d2d4","e2e4"]) {
    await select.selectOption(move);
    await expect(dialog.locator(".scout-steps")).toContainText("1."+move.slice(2));
    await expect(dialog.locator(".plan-empty")).toContainText("No reliable trap found");
  }
});
