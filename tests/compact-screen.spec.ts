import { expect, test } from "@playwright/test";

test.describe("Compact laptop screens", () => {
  test.skip(({ isMobile }) => isMobile, "Desktop sidebar and workspace");

  test("navigation fits with guest actions and chat", async ({ page }) => {
    await page.goto("/#play");
    const sidebar = page.locator("#site-sidebar");
    await expect(
      sidebar.getByRole("button", { name: "Open profile" }),
    ).toBeVisible();
    await sidebar.evaluate((el) => {
      if (!el.querySelector(".guest-actions")) {
        el.querySelector(".sidebar-bottom")!.insertAdjacentHTML(
          "afterbegin",
          '<div class="guest-actions"><button class="btn">Create account</button><button class="sidebar-sign-in text-link">Sign in</button></div>',
        );
      }
    });
    for (const [width, height] of [
      [1366, 768],
      [1280, 650],
      [1024, 600],
      [960, 540],
      [1000, 500],
    ]) {
      await page.setViewportSize({ width, height });
      expect(
        await sidebar.evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1);
      const footer = await sidebar.locator(".account-stamp").boundingBox();
      expect(footer!.y + footer!.height).toBeLessThanOrEqual(height - 6);
    }
  });

  test("main views fit without page overflow", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    for (const [route, selector] of [
      ["home", ".daily-position .board"],
      ["learn", ".learn-landing"],
      ["stats", ".stats-overview"],
      ["play", ".standard-play-hub"],
      ["variants", ".variants-hub .play-hub-heading"],
      ["puzzles", ".puzzle-layout .board"],
      ["research", ".research-form"],
      ["analysis", ".analysis-layout .board"],
    ]) {
      await page.goto("/#" + route);
      await expect(page.locator(selector).first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const root = document.documentElement;
              return Math.max(
                root.scrollWidth - root.clientWidth,
                root.scrollHeight - innerHeight,
              );
            }),
          { message: route },
        )
        .toBeLessThanOrEqual(1);
      const bounds = (await page.locator(selector).first().boundingBox())!;
      expect(bounds.y, route).toBeGreaterThanOrEqual(10);
      expect(bounds.x + bounds.width, route).toBeLessThanOrEqual(1024 - 10);
    }
  });
});

test("Privacy & source stays available in Account settings", async ({ page }) => {
  await page.goto("/#profile");
  const privacy = page.getByRole("button", { name: "Privacy & source" });
  await expect(page.locator("#site-sidebar")).not.toContainText("Privacy & source");
  await page.locator(".profile-settings").getByRole("button", { name: "Privacy & source" }).click();
  await expect(page.getByRole("dialog", { name: "Privacy & source" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(privacy).toBeVisible();
});
