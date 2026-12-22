import { test, expect } from "@playwright/test";

test("Reset settings requires confirmation, preserves profile and presets, and persists", async ({
  page,
}) => {
  await page.goto("/#profile");
  await page.getByLabel("Screen name", { exact: true }).fill("Avery");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  const moves = page.getByRole("checkbox", { name: "Show legal moves", exact: true });
  await moves.check({ force: true });
  await expect(moves).toBeChecked();
  const reset = page.getByRole("button", { name: "Reset settings", exact: true });
  await reset.click();
  const dialog = page.getByRole("dialog", { name: "Reset settings?" });
  await dialog.getByText("Cancel", { exact: true }).click();
  await expect(moves).toBeChecked();
  await page.getByRole("button", { name: "Customize", exact: true }).click();
  await page.getByRole("button", { name: "Steel", exact: true }).click();
  await page.getByLabel("Preset name").fill("My board");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await reset.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator(".theme-grid .active")).toHaveText("Steel");
  await reset.click();
  await dialog.getByText("Restore defaults").click();
  await expect(page.locator(".theme-grid .active")).toHaveText("Oak");
  await page.reload();
  await expect(page.getByRole("button", { name: "My board", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(moves).not.toBeChecked();
  await expect(page.getByLabel("Screen name", { exact: true })).toHaveValue("Avery");
});

test("settings and all customize sections fit narrow phones", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/#profile");
  const settings = page.locator(".profile-settings");
  await expect(settings).toBeVisible();
  const fits = async () =>
    expect(await settings.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await fits();
  for (const name of ["Controls", "Customize"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await fits();
  }
  for (const tab of await page.getByRole("tab").all()) {
    await tab.click();
    await fits();
  }
});

test("appearance reset keeps shortcuts and audio while a full reset clears overrides", async ({
  page,
}) => {
  await page.goto("/#profile/customize");
  await page.waitForSelector(".appearance-inline");
  const key = "novachess-appearance-v2";
  const overrides = {
    controls: { flip: "v" },
    customMoveSound: "data:audio/wav;base64,AA==",
    volume: 0.8,
    autoQueen: true,
  };
  await page.evaluate(
    ({ key, overrides }) => {
      localStorage.setItem(
        key,
        JSON.stringify({ ...overrides, theme: "Steel", boardSizes: { play: 450 } }),
      );
    },
    { key, overrides },
  );
  await page.reload();
  await page.getByRole("button", { name: "Reset appearance", exact: true }).click();
  const stored = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
  await expect.poll(stored).toMatchObject({ ...overrides, theme: "Oak" });
  await page.getByRole("button", { name: "Reset settings", exact: true }).click();
  await page.getByRole("button", { name: "Restore defaults" }).click();
  await expect.poll(stored).toMatchObject({ autoQueen: false, volume: 0.25 });
  expect(await stored()).not.toHaveProperty("controls");
  expect(await stored()).not.toHaveProperty("customMoveSound");
});
