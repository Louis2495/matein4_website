import { test, expect } from "@playwright/test";
import { Chess } from "chess.js";

test("Workshop drills repeated errors and accepts a saved alternative as Black", async ({
  page,
  isMobile,
}) => {
  test.slow(); // Exercises both drill modes and waits for live engine lines.
  const board = new Chess();
  const initial = board.fen();
  const positions = [initial];
  const moves = ["e2e4", "e7e5", "g1f3", "b8c6"];
  const notation = moves.map((m) => {
    const move = board.move(m);
    positions.push(board.fen());
    return move.san;
  });
  const game = {
    title: "Test game",
    variant: "chess",
    kind: "game",
    origin: "novachess",
    initial,
    positions,
    moves,
    notation,
    result: "1-0",
    human: "b",
    folder: "Games",
    review: [
      {
        ply: 3,
        label: "Mistake",
        move: "Nc6",
        best: "g8f6",
        concept: "Piece activity",
      },
    ],
  };
  const library = {
    games: [
      { ...game, id: "game1", created: 1 },
      { ...game, id: "game2", created: Date.now() },
    ],
    repertoire: [
      {
        id: "opening",
        name: "Sicilian",
        side: "b",
        initial,
        moves: ["e2e4", "c7c5"],
        branches: [["e2e4", "e7e6"]],
      },
    ],
  };
  await page.addInitScript(
    (lib) => localStorage.setItem("novachess-library-v2", JSON.stringify(lib)),
    library,
  );
  await page.goto("/#learn");
  if (isMobile)
    await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .locator(
      '[data-nav="learn"] + [data-nav="workshop"]:has(+ [data-nav="research"])',
    )
    .click();
  await expect(page).toHaveURL(/#workshop$/);
  await expect(page.locator(".workshop-list")).toContainText("×2");
  await expect(page.getByRole("button", { name: "Show game" })).toHaveCount(0);
  const replay = page.getByRole("table", { name: "Workshop notation" });
  await expect(replay.locator("[aria-current]")).toHaveText("Nf3");
  await expect(replay).not.toContainText("Nc6");
  const forward = page.getByRole("button", { name: "Next move", exact: true });
  const nav = page.locator(".workshop .board-navigation");
  const start = nav.getByRole("button", { name: "First position" });
  const end = nav.getByRole("button", { name: "Last position" });
  await expect(nav.getByRole("button")).toHaveCount(5);
  await expect(end).toBeDisabled();
  await start.click();
  await expect(start).toBeDisabled();
  await expect(page.locator('.workshop .board [aria-label="e2, white pawn"]')).toBeVisible();
  await end.click();
  await expect(replay.locator("[aria-current]")).toHaveText("Nf3");
  await expect(forward).toBeDisabled();
  await page.getByRole("button", { name: "Previous move", exact: true }).click();
  await expect(replay.locator("[aria-current]")).toHaveText("e5");
  await forward.click();
  await expect(replay.locator("[aria-current]")).toHaveText("Nf3");
  const range = page.getByLabel("Game history");
  await expect(range).toHaveValue("0");
  await expect(range.locator("option")).toHaveText([
    "Last week",
    "Last month",
    "Last 3 months",
    "Last 6 months",
    "Last year",
    "All time",
  ]);
  await range.selectOption("30");
  await expect(page.getByText("No repeated mistakes found")).toBeVisible();
  await expect(page.locator(".workshop-detail")).toHaveCount(0);
  await page.getByRole("button", { name: "Show all time" }).click();
  await expect(page.locator(".workshop-list")).toContainText("×2");
  const hint = page.getByRole("button", { name: "Hint", exact: true });
  const answer = page.getByRole("button", { name: "Show answer" });
  const heading = page.getByRole("heading", { name: "Find a better move" });
  await expect(heading).toBeVisible();
  // Restoring the list resizes the board and can move the scroll anchor.
  // Compare all four elements in one layout pass after the range change.
  await expect(async () => {
    const layout = await hint.evaluate(button => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return {
        alignment: rect(".workshop-detail > h2").top - rect(".workshop .board").top,
        gap: rect(".workshop .research-notation").top - button.getBoundingClientRect().bottom,
      };
    });
    if (!isMobile) expect(layout.alignment).toBeCloseTo(0, 0);
    expect(layout.gap).toBeGreaterThan(20);
  }).toPass({ timeout: 5000 });
  async function useHints() {
    await expect(answer).toHaveCount(0);
    await hint.click();
    await expect(page.locator(".board-square.hinted")).toHaveCount(1);
    await expect(page.locator(".board-marks g")).toHaveCount(0);
    await expect(answer).toHaveCount(0);
    await hint.click();
    await expect(page.locator(".board-square.hinted")).toHaveCount(1);
    await expect(page.locator(".board-marks g")).toHaveCount(1);
    await expect(answer).toHaveCount(0);
    await expect(hint).toHaveCount(0);
  }
  await expect(page.getByText("Find the engine’s best move.")).toHaveCount(0);
  await useHints();
  await expect(page.getByRole("status")).toHaveText("Nf6");
  const move = async (from: string, to: string) => {
    for (const sq of [from, to])
      await page
        .locator('.workshop .board [aria-label^="' + sq + ',"]')
        .click();
  };
  const corrected = page.locator('.workshop-list button[aria-pressed="true"]').getByLabel("Corrected");
  await expect(corrected).toHaveCount(0);
  await move("g8", "f6");
  await expect(corrected).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Nf6 is right");
  await expect(page.getByText("Analyze position")).toHaveCount(0);
  const moveTable = page.getByRole("table", { name: "Workshop notation" });
  await expect(moveTable).toContainText("Nf6");
  await expect(
    page.locator(".workshop-analysis .research-line:enabled"),
  ).toHaveCount(2, { timeout: 12000 });
  for (const line of await page.locator(".workshop-analysis .research-line").all()) {
    const moves = line.locator("span");
    await expect(moves).toHaveText(/^\d+\. \S+ \S+ \d+\. /);
    // The live engine can resize the line between separate browser reads.
    const sizes = await moves.evaluate(el => [
      getComputedStyle(el).fontSize, getComputedStyle(el.querySelector("strong")!).fontSize,
    ]);
    expect(sizes[1]).toBe(sizes[0]);
    await expect(moves).toHaveCSS("white-space", "nowrap");
    await expect.poll(() => moves.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await move("d2", "d4");
  await expect(moveTable).toContainText("d4");
  await move("e5", "d4");
  const material = page.locator(".workshop .material-imbalance");
  await expect(material).toHaveText("+1");
  const count = (await material.boundingBox())!;
  const controls = (await page
    .locator(".workshop .board-navigation")
    .boundingBox())!;
  expect(controls.y - count.y - count.height).toBeGreaterThanOrEqual(3);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await move("d2", "d3");
  await expect(moveTable.locator(".exploration-branch")).toContainText("d3");
  await expect(moveTable).toContainText("d4");
  await page
    .getByRole("button", { name: "Return to starting position" })
    .click();
  await move("b8", "c6");
  await expect(moveTable).toContainText("Nc6");
  await expect(page.getByRole("status")).toContainText("Nc6");
  await expect(page.getByRole("status")).toHaveCSS("background-color", "rgb(164, 42, 56)");
  await expect(page.getByRole("button", { name: /^(Previous|Next) position$/ })).toHaveCount(0);
  const retry = await page.getByRole("button", { name: "Try again", exact: true }).boundingBox();
  const lines = await page.locator(".workshop-analysis .research-analysis").first().boundingBox();
  expect(lines!.y - retry!.y - retry!.height).toBeGreaterThan(30);
  await page.getByRole("button", { name: "Repertoire deviations" }).click();
  await move("e7", "e5");
  await expect(page.getByRole("status")).toContainText("Try again");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await move("e7", "e6");
  await expect(page.getByRole("status")).toContainText("e6 is right");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await useHints();

  await expect(page.getByRole("status")).toContainText("c5 or e6");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("Research forward follows the most common continuation and replays it after Back", async ({
  page,
}) => {
  await page.route("https://lichess.org/api/games/user/vet?*", (r) =>
    r.fulfill({
      body: ["e4 c5", "e4 c5", "e4 e5"]
        .map((moves) =>
          JSON.stringify({
            variant: "standard",
            moves,
            winner: "white",
            players: {
              white: { user: { name: "vet" } },
              black: { user: { name: "other" } },
            },
          }),
        )
        .join("\n"),
    }),
  );
  await page.goto("/#research");
  await page.getByRole("button", { name: "Lichess", exact: true }).click();
  await page.getByLabel("Public username").fill("vet");
  await page.getByRole("button", { name: "Load games", exact: true }).click();
  const nav = page.locator(".research-layout .board-navigation");
  const forward = nav.getByRole("button", { name: "Forward" });
  await forward.click();
  await page.keyboard.press("ArrowRight");
  const current = page.locator(".research-history [aria-current]");
  await expect(current).toHaveText("c5");
  await nav.getByRole("button", { name: "Back" }).click();
  await expect(current).toHaveText("e4");
  await forward.click();
  await expect(current).toHaveText("c5");
  await expect(forward).toBeDisabled();
});

test("Private Workshop usernames import standard games and show a live evaluation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("novachess-library-v2"))
      localStorage.setItem(
        "novachess-library-v2",
        JSON.stringify({
          repertoire: [
            {
              name: "King pawn",
              initial:
                "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
              side: "w",
              moves: ["e2e4"],
            },
          ],
        }),
      );
  });
  const url = "https://api.chess.com/pub/player/sun/games/2025/09";
  const pgn =
    '[White "Sun"]\n[Black "Dark"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1';
  await page.route("https://api.chess.com/pub/player/sun/games/archives", (r) =>
    r.fulfill({ json: { archives: [url] } }),
  );
  await page.route(url, (r) =>
    r.fulfill({
      json: {
        games: [
          { rules: "chess", pgn },
          { rules: "chess960", pgn },
        ],
      },
    }),
  );
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("https://lichess.org/api/games/user/Moon?*", async (r) => {
    await ready;
    return r.fulfill({
      body: [...Array(8).fill("standard"), "atomic"]
        .map((variant, id) =>
          JSON.stringify({
            variant,
            id: String(id),
            createdAt: id === 0 ? Date.now() : 1,
            moves: "f3 e5 g4 Qh4#",
            winner: "black",
            players: {
              white: { user: { name: "moon" } },
              black: { user: { name: "other" } },
            },
          }),
        )
        .join("\n"),
    });
  });
  await page.goto("/#workshop");
  await page.getByRole("button", { name: "Add usernames" }).click();
  await expect(page.getByLabel("Chess.com username")).toBeInViewport();
  const privacy = page.getByRole("button", { name: "Account privacy" });
  const note = page.getByText("Visible only to you, Used for Workshop.");
  await expect(note).toBeHidden();
  if (page.viewportSize()!.width < 600) await privacy.tap();
  else await privacy.hover();
  await expect(note).toBeVisible();
  await page.getByLabel("Username", { exact: true }).fill("Sunny");
  await page.getByLabel("Chess.com username").fill("Sun");
  await page.getByLabel("Lichess username").fill("Moon");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("novachess-library-v2")!)
            .workshopAccounts,
      ),
    )
    .toEqual({ chesscom: "Sun", lichess: "Moon" });
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("novachess-library-v2")!),
  );
  expect(saved.profile).not.toHaveProperty("workshopAccounts");
  expect(JSON.stringify(saved.profile)).not.toContain("Moon");
  await page.reload();
  await expect(page.getByLabel("Lichess username")).toHaveValue("Moon");
  await page.goto("/#workshop");
  const king = page.getByRole("img", { name: /king wearing glasses/ });
  await expect(king).toBeVisible();
  const progress = page.locator(".workshop-progress [role=status]");
  await expect(progress).toHaveText("1 game loaded");
  const toggle = (await page
    .getByRole("group", { name: "Workshop section" })
    .boundingBox())!;
  const filters = (await page.locator(".workshop-sources").boundingBox())!;
  const artwork = (await king.boundingBox())!;
  const caption = (await progress.boundingBox())!;
  expect(filters.y - toggle.y - toggle.height).toBeGreaterThan(24);
  expect(caption.y).toBeGreaterThanOrEqual(artwork.y + artwork.height - 1);
  expect(toggle.y).toBeGreaterThan(0);
  const checkLift = async () => {
    const controls = page.locator(".workshop > .segmented-control, .workshop > .workshop-sources");
    const positions = () => controls.evaluateAll(rows => rows.map(row => row.getBoundingClientRect().top));
    const lifted = await positions();
    const kingY = (await king.boundingBox())!.y;
    const style = await page.addStyleTag({content: ".workshop-loading > :is(.segmented-control,.workshop-sources) { transform:none !important; }"});
    const original = await positions();
    const lift = original[0] - lifted[0];
    expect(lift).toBeGreaterThan(20);
    if (page.viewportSize()!.width > 760) expect(lift).toBeCloseTo(75.6, 0);
    expect(original[1] - lifted[1]).toBeCloseTo(lift, 0);
    expect(lifted[0]).toBeGreaterThan(0);
    expect((await king.boundingBox())!.y).toBeCloseTo(kingY, 0);
    await style.evaluate(el => el.remove());
  };
  await checkLift();
  await expect(page.locator(".workshop-sources")).not.toContainText(
    /Matein4 ·|Chess.com ·|Lichess ·|Checking repeated moves|My accounts/,
  );
  await page.getByRole("button", { name: "Repertoire deviations" }).click();
  await checkLift();
  const largeKing = (await king.boundingBox())!;
  expect(largeKing.height).toBeGreaterThan(artwork.height);
  expect(Math.abs(largeKing.y + largeKing.height / 2 - page.viewportSize()!.height / 2)).toBeLessThan(50);
  await page.getByRole("button", { name: "Mistakes & blunders" }).click();
  release();
  await expect(page.locator(".workshop-detail")).toContainText("g4", {
    timeout: 12000,
  });
  await expect(page.locator(".workshop-list")).toContainText("×9");
  await expect(page.getByRole("button", { name: "Show game" })).toHaveCount(0);
  const replay = page.getByRole("table", { name: "Workshop notation" });
  await expect(replay.locator("[aria-current]")).toHaveText("e5");
  await expect(replay).not.toContainText(/g4|Qh4#/);
  await page.keyboard.press("ArrowRight");
  await expect(replay.locator("[aria-current]")).toHaveText("e5");
  await page.keyboard.press("ArrowLeft");
  await expect(replay.locator("[aria-current]")).toHaveText("f3");
  await page.keyboard.press("ArrowRight");
  await expect(replay.locator("[aria-current]")).toHaveText("e5");
  const bar = page.locator(".workshop-board .eval-meter");
  await expect(bar).toHaveAccessibleName(/Evaluation [+-]/);
  const b = (await page.locator(".workshop .board").boundingBox())!,
    rail = (await bar.boundingBox())!;
  expect(rail.x + rail.width).toBeLessThan(b.x);
  expect(Math.abs(rail.height - b.height)).toBeLessThan(2);
  expect(Math.abs(rail.y - b.y)).toBeLessThan(2);
  await page.getByRole("button", { name: "Repertoire deviations" }).click();
  await expect(page.locator(".workshop-list")).toContainText("×9");
  await expect(page.locator(".workshop-detail")).toContainText("f3");
  await page.getByLabel("Game history").selectOption("7");
  await expect(king).toBeHidden();
  await expect(page.getByText("No repeated deviations found")).toBeVisible();
  await page.getByRole("button", { name: "Add usernames" }).click();
  await page.getByLabel("Lichess username").clear();
  await page.getByRole("button", { name: "Back to Workshop" }).click();
  await expect(page.getByText("No repeated mistakes found")).toBeVisible();
  await page.getByRole("button", { name: "Repertoire deviations" }).click();
  await expect(page.getByText("No repeated deviations found")).toBeVisible();
});
