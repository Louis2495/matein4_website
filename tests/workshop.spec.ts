import { test, expect } from "@playwright/test";
import { Chess } from "chess.js";

test("Workshop drills repeated errors and accepts a saved alternative as Black", async ({
  page, isMobile,
}) => {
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
      { ...game, id: "game2", created: 2 },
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
  if (isMobile) await page.getByRole("button", {name:"Open navigation"}).click();
  await page.locator('[data-nav="learn"] + [data-nav="workshop"]:has(+ [data-nav="research"])').click();
  await expect(page).toHaveURL(/#workshop$/);
  await expect(page.locator(".workshop-detail")).toContainText(
    "Black to move · 2 games",
  );
  const hint = page.getByRole("button", { name: "Hint", exact: true });
  await hint.click();
  await expect(page.locator(".board-square.hinted")).toHaveCount(1);
  await hint.click();
  await expect(page.locator(".board-marks g")).toHaveCount(1);
  const move = async (from: string, to: string) => {
    for (const sq of [from, to])
      await page
        .locator('.workshop .board [aria-label^="' + sq + ',"]')
        .click();
  };
  await move("g8", "f6");
  await expect(page.getByRole("status")).toContainText("Nf6 is right");
  await page.getByRole("button", { name: "Repertoire deviations" }).click();
  await move("e7", "e5");
  await expect(page.getByRole("status")).toContainText("Try again");
  await move("e7", "e6");
  await expect(page.getByRole("status")).toContainText("e6 is right");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await page.getByRole("button", { name: "Show answer" }).click();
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
