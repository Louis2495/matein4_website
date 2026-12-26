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
  const suggestion = page.locator(".research-line strong").first();
  await suggestion.click();
  await expect(history.locator("tbody tr:not(:has(.exploration-branch)) button")).toHaveText(["e4","c5","Nf3"]);
  await expect(history.locator("[aria-current]")).toHaveCount(1);
});

test("Research keeps sibling and nested continuations in play order across resets", async ({page}) => {
  await page.goto("/#research");
  const cards = page.locator(".research-form > .card");
  await expect(cards).toHaveCount(3);
  const move = async (uci: string) => {
    for (const sq of [uci.slice(0,2),uci.slice(2)])
      await page.locator('.research-layout .board [aria-label^="' + sq + ',"]').click();
  };
  const table = page.getByRole("table",{name:"Research notation"});
  const main = table.locator("tbody tr:not(:has(.exploration-branch)) button");
  const branches = table.locator(".exploration-branch");
  for(const uci of ["e2e4","e7e5","g1f3"]) await move(uci);
  for(const uci of ["c7c5","e7e6","c7c6"]) {
    await main.first().click();
    await move(uci);
  }
  await branches.first().getByText("1... c5").click();
  await move("g1f3");
  await page.keyboard.press("ArrowLeft");
  await move("c2c3");
  await expect(main).toHaveText(["e4","e5","Nf3"]);
  await expect(branches).toHaveText(["1... c52. Nf3","1... e6","1... c6","2. c3"]);
  await page.getByRole("button",{name:"Reset",exact:true}).click();
  await move("e2e4");
  await move("c7c5");
  await page.keyboard.press("ArrowRight");
  await expect(table.locator("[aria-current]")).toHaveText("2. Nf3");
  await branches.last().getByText("2. c3").click({button:"right"});
  await page.getByRole("button",{name:"Delete move"}).click();
  await expect(branches).toHaveCount(3);
  await branches.first().getByText("1... c5").click({button:"right"});
  await page.getByRole("button",{name:"Clear all alternates"}).click();
  await expect(branches).toHaveCount(0);
  await expect(main).toHaveText(["e4","e5","Nf3"]);
  const bounds = await cards.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
  for (let i=1;i<3;i++) expect(bounds[i].top-bounds[i-1].bottom).toBeGreaterThanOrEqual(8);
});
