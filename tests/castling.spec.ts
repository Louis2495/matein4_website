import { test, expect } from "@playwright/test";

for (const [side, rank, wing, input, file] of [
  ["white", "1", "short", "click", "h"],
  ["white", "1", "long", "drag", "a"],
  ["black", "8", "long", "click", "c"],
  ["black", "8", "short", "drag", "g"],
  ["black", "8", "short", "click", "h"],
  ["black", "8", "long", "drag", "a"],
] as const) {
  test(`${side} castles ${wing} by ${input} on ${file}${rank}`, async ({ page }) => {
    const fen = `r3k2r/8/8/8/8/8/8/R3K2R ${side[0]} KQkq - 0 1`;
    await page.goto("/#analysis/" + encodeURIComponent("fen:" + fen));
    const square = (f: string) => page.locator(`.board-square[aria-label^="${f}${rank},"]`);
    if (input === "click") {
      await square("e").click();
      await square(file).click();
    } else {
      await square("e").dragTo(square(file));
    }
    await expect(square(wing === "short" ? "g" : "c")).toHaveAttribute("aria-label", new RegExp(side + " king"));
    await expect(square(wing === "short" ? "f" : "d")).toHaveAttribute("aria-label", new RegExp(side + " rook"));
  });
}

test("clicking the rook cannot castle through attack", async ({ page }) => {
  await page.goto("/#analysis/" + encodeURIComponent("fen:k4r2/8/8/8/8/8/8/4K2R w K - 0 1"));
  await page.getByLabel("e1, white king", { exact: true }).click();
  await page.getByLabel("h1, white rook", { exact: true }).click();
  await expect(page.getByLabel("e1, white king", { exact: true })).toBeVisible();
  await expect(page.getByLabel("h1, white rook", { exact: true })).toHaveClass(/selected/);
});
