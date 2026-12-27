import { expect, test } from "@playwright/test";

test("custom computer rating steps by ten from the entered value", async ({ page }) => {
  await page.goto("/#play");
  await page.locator(".play-opponent-toggle").getByText("Computer", { exact: true }).click();
  await page.locator(".opponent-choices").getByText("Custom").click();
  const rating = page.getByRole("spinbutton", { name: "Rating", exact: true });
  for (const value of [1200, 1023]) {
    await rating.fill(String(value));
    await rating.press("ArrowUp");
    await expect(rating).toHaveValue(String(value + 10));
    await rating.press("ArrowDown");
    await expect(rating).toHaveValue(String(value));
  }
});
