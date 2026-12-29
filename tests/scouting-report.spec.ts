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
      trap,
      trap,
      sicilian,
      { ...sicilian, result: "1/2-1/2" },
      { ...sicilian, human: "b" },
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
});
test("Research starts the report after an opening name or typed moves", async ({
  page,
}) => {
  const launch = page.getByRole("button", {
    name: "Scouting report",
    exact: true,
  });
  await expect(page.locator(".research-form > .card")).toHaveCount(4);
  await page.getByRole("button", { name: "Source", exact: true }).click();
  await expect(page.getByLabel("Public username")).toBeHidden();
  await expect(page.locator(".research-form > .scout-launch")).toBeVisible();
  await launch.click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByLabel(/Expected opening/);
  await input.fill("Sicilian");
  await dialog
    .getByRole("button", { name: /B20 · Sicilian Defense 1. e4 c5/ })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Black", exact: true }).click();
  await expect(dialog).toContainText("2 games · 1W / 1D / 0L");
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
  await expect(dialog).toContainText("2 games · 0W / 0D / 2L");
  expect(
    await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  ).toBeTruthy();
  await dialog.getByText("Continue from here").click();
  await expect(dialog.locator(".scout-chart")).toContainText("2… Qh4#");
  await dialog.locator(".scout-chart button").first().click();
  await page.getByRole("button", { name: "Open in Research" }).click();
  await expect(page.locator(".research-history tbody tr")).toHaveCount(2);
  await launch.click();
  await dialog.getByText("Change", { exact: true }).click();
  await expect(dialog.getByText("Use board moves")).toHaveCount(0);
  await expect(dialog).toContainText("4 games · 1W / 1D / 2L");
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
  await dialog.getByRole("button", { name: "Black", exact: true }).click();
  await expect(dialog).toContainText("4 games · 1W / 1D / 2L");
  await expect(
    dialog.getByRole("button", { name: /50%.*Sicilian/ }),
  ).toBeVisible();
  await expect(dialog.getByText(/Your opening moves|Lines they lost repeatedly|Pause|Resume/)).toHaveCount(0);
  await expect(dialog.locator(".scout-plan, .scout-results")).toHaveCount(0);
  const trap = dialog.getByRole("button", { name: /g4 allows mate in one/ });
  await expect(trap).toBeVisible({ timeout: 15000 });
  await expect(trap).not.toContainText("Replay line");
  expect(
    await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  ).toBeTruthy();
  await trap.click();
  const practice = dialog.locator(".scout-practice");
  const square = (name: string) => practice.locator('.board-square[aria-label^="' + name + ',"]');
  await expect(practice).toContainText("Black to move");
  await square("a7").click();
  await square("a6").click();
  await expect(practice).toContainText("Try again");
  await square("d8").click();
  await square("h4").click();
  await expect(practice).toContainText("You found it!");
  await expect(practice).toContainText("Qh4# delivers checkmate");
  await practice.getByText("Try again", {exact:true}).click();
  await practice.getByText("Show suggested line").click();
  await page.getByRole("button", { name: "Open in Research" }).click();
  await expect(page.locator(".research-history tbody tr")).toHaveCount(2);
  await launch.click();
  await dialog.getByText("White", { exact: true }).click();
  await expect(dialog).toContainText("0W / 0D / 1L");
  await dialog.getByRole("button", { name: /0%.*Sicilian/ }).click();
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
  await page.getByRole("button", { name: "Lichess", exact: true }).click();
  await page.getByLabel("Public username").fill("deep");
  await page.getByRole("button", { name: "Load games", exact: true }).click();
  await expect(page.locator(".research-results")).toContainText("deep");
  await page
    .getByRole("button", { name: "Scouting report", exact: true })
    .click();
  const report = page.getByRole("dialog");
  await report.getByRole("button", { name: "Black", exact: true }).click();
  const line = report.getByRole("button", {
    name: /10\.g4 allows mate in one/,
  });
  await expect(line).toBeVisible({ timeout: 15000 });
  await expect(line).toContainText("2 of 2 games here");
  await expect(line).toContainText("multiple move orders");
  await line.click();
  const lesson = report.locator(".scout-practice");
  await expect(lesson.locator(".board")).toBeVisible();
  await lesson.getByText("Show suggested line").click();
  await expect(lesson.locator(".scout-steps")).toContainText("10.g4");
  await lesson.getByLabel("Next line move").click();
  await expect(lesson.locator(".scout-steps")).toContainText("10…Qh4#");
  await lesson.getByLabel("Previous line move").click();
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
  await page.getByRole("button",{name:"Lichess",exact:true}).click();
  await page.getByLabel("Public username").fill("recovered");
  await page.getByRole("button",{name:"Load games",exact:true}).click();
  await expect(page.locator(".research-results")).toContainText("recovered");
  await page.getByRole("button",{name:"Scouting report",exact:true}).click();
  const report = page.getByRole("dialog");
  await report.getByRole("button",{name:"Black",exact:true}).click();
  const finding = report.locator(".scout-finding").filter({hasText:"Qxe5+"});
  await expect(finding).toBeVisible({timeout:15000});
  await expect(report.locator(".scout-finding").filter({hasText:"allows mate in one"})).toBeVisible({timeout:15000});
  await expect(finding).toContainText("2 of 3 games here");
  await expect(finding).toContainText("capture the queen on e5");
  await expect(finding).toContainText(/Evaluation swing ≈ [0-9]+[.][0-9] pawns/);
  await finding.click();
  const lesson = report.locator(".scout-practice");
  await lesson.getByText("Show suggested line").click();
  await expect(lesson).toContainText("Nxe5 takes the queen");
  await lesson.getByLabel("Next line move").click();
  await expect(lesson.locator(".scout-steps")).toContainText("You · 3…Nxe5");
  await lesson.getByLabel("Next line move").click();
  await expect(lesson.locator(".scout-steps")).toContainText("Opponent · 4.");
  await lesson.getByText("How to reach this position").click();
  await expect(lesson.locator("details")).toContainText("2. Qh5 Nc6");
  await lesson.getByText("Back to report").click();
  await expect(finding).toBeVisible();
  expect(await report.evaluate(d => d.scrollWidth <= d.clientWidth + 1)).toBeTruthy();
});
