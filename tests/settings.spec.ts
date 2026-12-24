import { test, expect } from "@playwright/test";

test("Reset settings requires confirmation, preserves profile, and persists", async ({
  page,
}) => {
  await page.goto("/#profile");
  await page.getByLabel("Screen name", { exact: true }).fill("Avery");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const moves = page.getByRole("checkbox", { name: "Show legal moves", exact: true });
  await moves.check({ force: true });
  await expect(moves).toBeChecked();
  const reset = page.getByRole("button", { name: "Reset settings", exact: true });
  await reset.click();
  const dialog = page.getByRole("dialog", { name: "Reset settings?" });
  await dialog.getByText("Cancel", { exact: true }).click();
  await expect(moves).toBeChecked();
  await page.getByRole("button", { name: "Customize", exact: true }).click();
  await page.getByRole("tab", { name: "Colors" }).click();
  await page.getByRole("button", { name: "Steel", exact: true }).click();
  await expect(page.getByLabel("Preset name")).toHaveCount(0);
  await reset.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", {name: "Steel", exact: true})).toHaveAttribute("aria-pressed", "true");
  await reset.click();
  await dialog.getByText("Restore defaults").click();
  await expect(page.getByRole("button", {name: "Oak", exact: true})).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByRole("tab", { name: "Colors" }).click();
  await expect(page.getByRole("button", { name: "Oak", exact: true })).toHaveAttribute("aria-pressed", "true");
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

test("only the full settings reset remains and clears overrides", async ({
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
  await expect(page.getByRole("button", { name: "Reset appearance", exact: true })).toHaveCount(0);
  await expect(page.getByText("Live preview", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Board", exact: true }).click();
  await expect(page.getByLabel(/Board width/)).toHaveCount(0);
  const stored = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
  await expect.poll(stored).toMatchObject({ ...overrides, theme: "Steel" });
  await page.getByRole("button", { name: "Reset settings", exact: true }).click();
  await page.getByRole("button", { name: "Restore defaults" }).click();
  await expect.poll(stored).toMatchObject({ autoQueen: false, volume: 0.25 });
  expect(await stored()).not.toHaveProperty("controls");
  expect(await stored()).not.toHaveProperty("customMoveSound");
});

test("custom theme picker and individual hex colors persist", async ({ page }) => {
  await page.goto("/#profile/customize");
  const panel = page.getByRole("region", { name: "Appearance" });
  await page.getByRole("tab", { name: "Colors" }).click();
  await panel.getByLabel("Custom theme color").fill("#4269ac");
  await expect(page.locator(".app")).toHaveCSS("--button", "#4269ac");
  await panel.getByLabel("Buttons hex").fill("ab3863");
  await page.reload();
  await page.getByRole("tab", { name: "Colors" }).click();
  await expect(panel.getByLabel("Custom theme color")).toHaveValue("#4269ac");
  await expect(page.locator(".app")).toHaveCSS("--accent", "#4269ac");
  await expect(page.locator(".app")).toHaveCSS("--button", "#ab3863");
  await panel.getByRole("tab", { name: "Background" }).click();
  await panel.getByLabel("Background", { exact: true }).selectOption({label: "American flag"});
  await expect(page.locator(".app")).toHaveCSS("--background-image", /flags\/us\.svg/);
});

test("Undo steps back through settings and restores the values before a reset", async ({ page }) => {
  await page.goto("/#profile/customize");
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeDisabled();
  await page.getByRole("tab", { name: "Colors" }).click();
  await page.getByRole("button", { name: "Pink", exact: true }).click();
  await page.getByRole("tab", { name: "Layout" }).click();
  const radius = page.getByLabel("Corner radius");
  await radius.fill("18");
  await radius.fill("26");
  await page.getByRole("button", { name: "Reset settings", exact: true }).click();
  await page.getByRole("button", { name: "Restore defaults" }).click();
  await expect(radius).toHaveValue("12");
  await undo.click();
  await expect(radius).toHaveValue("26");
  await expect(page.locator(".app")).toHaveCSS("--accent", "#ef7eb6");
  await undo.click();
  await expect(radius).toHaveValue("12");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await undo.click();
  await expect(undo).toBeDisabled();
  await page.reload();
  await expect(page.locator(".app")).toHaveCSS("--accent", "#bba787");
});

test("solid background keeps its exact color without tinting controls", async ({ page }) => {
  await page.goto("/#profile/customize");
  const background = page.locator(".site-background");
  await expect(background).toHaveCSS("background-image", /radial-gradient/);
  await page.getByRole("tab", { name: "Background" }).click();
  const choice = page.getByLabel("Background", { exact: true });
  await choice.selectOption({ label: "Solid color" });
  const picker = page.getByLabel("Solid color", { exact: true });
  await picker.fill("#ff1493");
  await expect(background).toHaveCSS("background-color", "rgb(255, 20, 147)");
  await expect(background).toHaveCSS("background-image", "none");
  await expect(background).toHaveCSS("filter", "none");
  expect(await background.evaluate(el => getComputedStyle(el, "::after").content)).toBe("none");
  await expect(page.locator(".app")).toHaveCSS("--base", "#141110");
  await page.reload();
  await expect(background).toHaveCSS("background-color", "rgb(255, 20, 147)");
  await page.getByRole("tab", { name: "Background" }).click();
  await choice.selectOption("Default");
  await expect(background).toHaveCSS("background-image", /radial-gradient/);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(picker).toHaveValue("#ff1493");
});

test("sidebar and action labels stay readable with matching colors", async ({ page }) => {
  await page.goto("/#profile/customize");
  await page.getByRole("tab", { name: "Colors" }).click();
  const picker = (name: string) => page.getByLabel(name, { exact: true });
  for (const name of ["Sidebar", "Sidebar text", "Buttons", "Background"]) {
    await picker(name).fill("#ffffff");
  }
  await page.reload();
  await page.getByRole("tab", { name: "Colors" }).click();
  const sidebar = page.locator("#site-sidebar");
  await expect(sidebar).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(sidebar.locator("nav button").first()).toHaveCSS("color", "rgb(0, 0, 0)");
  await picker("Sidebar text").fill("#323276");
  await expect(sidebar.locator("nav button").first()).toHaveCSS("color", "rgb(50, 50, 118)");
  await page.goto("/#home");
  const action = page.getByRole("button", { name: "New game", exact: true });
  await expect(action).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(action).toHaveCSS("box-shadow", /rgb\(0, 0, 0\)/);
});

test("Customize opens with all switches in Preferences and clean previews", async ({ page }) => {
  await page.goto("/#profile/customize");
  const tabs = page.getByRole("tab");
  await expect(tabs.first()).toHaveText("Preferences");
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("checkbox")).toHaveCount(9);
  const dots = panel.getByRole("checkbox", { name: "Legal move dots" });
  await dots.check({ force: true });
  for (const tab of await tabs.all()) {
    await tab.click();
    await expect(page.getByText(/^(Live preview|Reset appearance)$/i)).toHaveCount(0);
  }
  await page.reload();
  await expect(dots).toBeChecked();
});

test("Piano music switches between named pieces and remembers the choice", async ({page}) => {
  await page.addInitScript(() => {
    const players: HTMLMediaElement[] = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      players.push(this);
      return play.call(this);
    };
    Object.assign(window, { players });
  });
  await page.goto("/#profile/customize");
  const picker = page.getByRole("combobox", {name:"Piano track"});
  const toggle = page.getByRole("checkbox", {name:"Piano music"});
  await expect(picker).toHaveValue("all");
  await expect(picker.locator("option")).toHaveText(["Play all","Nocturne No. 5","Consolation","Douce plainte"]);
  const active = () => page.evaluate(() =>
    (window as Window & {players:HTMLMediaElement[]}).players
      .filter(p => !p.paused && p.loop && p.currentTime > 0)
      .map(p => Math.round(p.duration))
  );
  await toggle.check({force:true});
  await expect.poll(active).toEqual([400]);
  for (const [name, duration] of [["nocturne",201],["consolation",103],["douce-plainte",87]] as const) {
    await picker.selectOption(name);
    await expect.poll(active).toEqual([duration]);
  }
  await toggle.uncheck({force:true});
  await expect.poll(active).toEqual([]);
  await page.reload();
  await expect(picker).toHaveValue("douce-plainte");
  await page.getByRole("tab",{name:"Audio"}).click();
  await expect(picker).toHaveValue("douce-plainte");
});

test("gradient backgrounds stay distinct with default image dimming", async ({page}) => {
  await page.goto("/#profile/customize");
  await page.getByRole("tab", {name: "Background"}).click();
  const choice = page.getByLabel("Background", {exact: true});
  const background = page.locator(".site-background");
  const dim = () => background.evaluate(el => Number(getComputedStyle(el, "::after").opacity));
  const gradients = new Set<string>();
  for (const name of ["Pink", "Warm", "Cool", "Parchment", "Sage", "Lavender", "Blush", "Theme", "Aurora", "Sunset"]) {
    await choice.selectOption(name);
    await expect(background).toHaveCSS("background-image", /gradient/);
    expect(await dim()).toBeLessThan(0.3);
    gradients.add(await background.evaluate(el => getComputedStyle(el).backgroundImage));
  }
  expect(gradients.size).toBe(10);
  await choice.selectOption("Flag");
  expect(await dim()).toBeCloseTo(0.65);
});

test("background presets and uploaded images can be selected separately", async ({ page }) => {
  await page.goto("/#profile/customize");
  await page.getByRole("tab", { name: "Background" }).click();
  const choice = page.getByLabel("Background", { exact: true });
  const labels = await choice.locator("option").allTextContents();
  expect(labels).not.toContain("Custom");
  expect(labels).not.toContain("Pink");
  expect(labels.slice(2, 4)).toEqual(["Theme", "Raspberry"]);
  await page.getByLabel(/Upload a background/).setInputFiles("public/duck.webp");
  await expect(page.locator(".app")).toHaveClass(/bg-custom/);
  await choice.selectOption({ label: "Raspberry" });
  await expect(page.locator(".app")).toHaveClass(/bg-pink/);
  await page.getByRole("button", { name: "Use uploaded image" }).click();
  await expect(page.locator(".app")).toHaveClass(/bg-custom/);
  await page.getByRole("button", { name: "Remove image" }).click();
  await expect(choice).toHaveValue("Default");
});
