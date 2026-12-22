import { test, expect } from "@playwright/test";
const previous = {
  theme: "Forest",
  background: "Default",
  backgroundColor: "#20313b",
  panelColor: "#304651",
  textColor: "#f4f8f5",
  mutedColor: "#b5c8c5",
  accent: "#96d9b8",
  buttonColor: "#96d9b8",
  board: "Rose",
  light: "#f5dfe4",
  dark: "#a85d77",
  premoves: false,
};
test("returning users receive the refreshed default palette while keeping board and game preferences", async ({
  page,
}) => {
  await page.addInitScript(
    (a) => localStorage.setItem("novachess-appearance-v2", JSON.stringify(a)),
    previous,
  );
  await page.goto("/");
  await expect(page.locator(".app")).toHaveCSS("--base", "#141110");
  await expect(page.locator(".app")).toHaveCSS("--accent", "#bba787");
  await expect(page.locator(".app")).toHaveCSS("--button", "#665642");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("novachess-appearance-v2") || "{}")
            .theme,
      ),
    )
    .toBe("Oak");
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("novachess-appearance-v2") || "{}"),
  );
  expect(saved.board).toBe("Rose");
  expect(saved.premoves).toBe(false);
});
test("custom colors and uploaded backgrounds remain unchanged", async ({
  page,
}) => {
  const custom = {
    ...previous,
    theme: "Ocean",
    background: "Custom",
    backgroundColor: "#24243a",
    panelColor: "#41415b",
    accent: "#72b2ff",
    buttonColor: "#ffe0a0",
  };
  await page.addInitScript(
    (a) => localStorage.setItem("novachess-appearance-v2", JSON.stringify(a)),
    custom,
  );
  await page.goto("/");
  await expect(page.locator(".app")).toHaveCSS(
    "--base",
    custom.backgroundColor,
  );
  await expect(page.locator(".app")).toHaveCSS("--accent", custom.accent);
  await expect(page.locator(".app")).toHaveCSS("--button", custom.buttonColor);
});

test("returning default boards and green surfaces switch to the brown palette once", async ({page}) => {
  await page.addInitScript(() => {
    const key = "novachess-appearance-v2";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      backgroundColor: "#181c1b", panelColor: "#232927", theme: "Sage",
      accent: "#b1d6aa", buttonColor: "#b1d6aa", showMemes: true,
      board: "Classic", light: "#e8e3d1", dark: "#7b997f",
    }));
  });
  await page.goto("/");
  await expect(page.locator(".app")).toHaveCSS("--base", "#141110");
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("novachess-appearance-v2")!)
  )).toMatchObject({theme: "Oak", board: "Mocha", showMemes: false});
  await page.goto("/#profile");
  await expect(page.getByRole("checkbox", {name: "Show memes"})).toHaveCount(0);
  await page.goto("/");
  await expect(page.locator(".daily-meme")).toHaveCount(0);
});

test("Chestnut defaults transition to Oak while keeping a chosen font", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("novachess-appearance-v2", JSON.stringify({
    theme: "Chestnut", accent: "#e6b783", buttonColor: "#dda870",
    board: "Maple", light: "#efd8b9", dark: "#a4704e",
    font: "Manrope", fontCustomized: true,
  })));
  await page.goto("/");
  await expect(page.locator(".app")).toHaveCSS("--accent", "#bba787");
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("novachess-appearance-v2")!)
  )).toMatchObject({theme: "Oak", board: "Mocha", buttonColor: "#665642", font: "Manrope"});
});

test("previous light buttons switch to Oak without changing the chosen board", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("novachess-appearance-v2", JSON.stringify({
    theme: "Latte", accent: "#e3cebc", buttonColor: "#d6bfae",
    board: "Rose", light: "#f5dfe4", dark: "#a85d77",
  })));
  await page.goto("/");
  await expect(page.locator(".app")).toHaveCSS("--button", "#665642");
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("novachess-appearance-v2")!)
  )).toMatchObject({theme:"Oak", board:"Rose"});
});

for (const [accent, buttonColor] of [["#be9681", "#865c49"], ["#b59c92", "#583e36"]])
test(`returning Espresso users with ${buttonColor} receive Oak`, async ({page}) => {
  await page.addInitScript(settings => localStorage.setItem("novachess-appearance-v2", JSON.stringify(settings)),
    {theme: "Espresso", accent, buttonColor});
  await page.goto("/");
  await expect(page.locator(".app")).toHaveCSS("--button", "#665642");
  await expect(page.locator(".app")).toHaveCSS("--accent", "#bba787");
});
