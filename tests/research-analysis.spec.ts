import { expect, test } from "@playwright/test";

test("Research keeps notation and engine lines while navigating or toggling Source", async ({ page }) => {
  await page.goto("/#research");
  const panel = page.locator(".research-form");
  const source = panel.getByRole("button", { name: "Source", exact: true });
  const history = panel.getByRole("table", { name: "Research notation" });
  await page.getByLabel("Public username").fill("ResearchPlayer");
  await source.click();
  await expect(page.getByLabel("Public username")).toBeHidden();
  await source.click();
  await expect(page.getByLabel("Public username")).toHaveValue("ResearchPlayer");
  for (const square of ["e2", "e4", "c7", "c5", "g1", "f3"]) {
    await page.locator('.research-layout .board [aria-label^="' + square + ',"]').click();
  }
  await expect(source).toHaveAttribute("aria-expanded","false");
  await expect(history.locator("button")).toHaveText(["e4", "c5", "Nf3"]);
  await expect(panel.locator(".research-line b")).toHaveText([/^[+-]/,/^[+-]/], {timeout:15000});
  await history.getByText("e4").click();
  await expect(history.locator("button")).toHaveCount(3);
  await page.keyboard.press("ArrowRight");
  await expect(history.locator("[aria-current]")).toHaveText("c5");
  await page.keyboard.press("ArrowLeft");
  await expect(history.locator("[aria-current]")).toHaveText("e4");
  await source.click();
  await expect(history.locator("[aria-current]")).toHaveText("e4");
  await page.locator('.research-layout .board-navigation').getByRole("button",{name:"Forward"}).click();
  await expect(history.locator("[aria-current]")).toHaveText("c5");
  await expect(page.locator(".research-line").first()).toBeEnabled({timeout:15000});
  await page.locator(".research-line").first().click();
  await expect(history.locator("button")).toHaveCount(3);
  await expect(history.locator("button").last()).toHaveAttribute("aria-current","step");
});
