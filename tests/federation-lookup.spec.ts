import { test, expect } from "@playwright/test";
test("USCF loads through the configured public function without a browser federation request or account", async ({
  page,
}) => {
  const endpoint =
    "https://example-project.supabase.co/functions/v1/federation-records";
  await page.route("**/federation-lookup.json", (r) =>
    r.fulfill({ json: { url: endpoint } }),
  );
  const blocked: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("uschess.org")) blocked.push(r.url());
  });
  await page.route(endpoint, (r) => {
    expect(r.request().postDataJSON()).toEqual({
      kind: "uscf",
      id: "12641216",
    });
    return r.fulfill({
      json: {
        id: "12641216",
        name: "Test Member",
        source: "uscf",
        standard: 2400,
        rapid: 2300,
        blitz: 2350,
        updatedAt: Date.now(),
      },
    });
  });
  await page.goto("/#profile");
  await page.getByLabel("USCF profile", { exact: true }).fill("12641216");
  await page
    .getByRole("button", { name: "Load USCF profile", exact: true })
    .click();
  await expect(page.getByLabel("USCF player name")).toHaveValue("Test Member");
  await expect(page.getByLabel("USCF regular rating")).toHaveValue("2400");
  await expect(page.getByLabel("USCF quick rating")).toHaveValue("2300");
  await expect(page.getByLabel("USCF blitz rating")).toHaveValue("2350");
  expect(blocked).toEqual([]);
  await page.goto("/#stats/rankings");
  await expect(page.locator(".federation-cards")).toContainText("Test Member");
});
test("an unconnected lookup explains the missing setup instead of a misleading USCF outage", async ({
  page,
}) => {
  await page.route("**/federation-lookup.json", (r) =>
    r.fulfill({ json: { url: "" } }),
  );
  await page.goto("/#profile");
  await page.getByLabel("USCF profile", { exact: true }).fill("12641216");
  await page
    .getByRole("button", { name: "Load USCF profile", exact: true })
    .click();
  await expect(
    page.getByText(
      "USCF lookup is not connected yet. The site owner needs to deploy the federation lookup function.",
      { exact: true },
    ),
  ).toBeVisible();
});

test("temporary USCF network failures leave manual entry and retry available", async ({ page }) => {
  const url = "https://example-project.supabase.co/functions/v1/federation-records";
  await page.route("**/federation-lookup.json", r => r.fulfill({ json: { url } }));
  await page.route(url, r => r.abort());
  await page.goto("/#profile");
  await page.getByLabel("USCF profile", { exact:true }).fill("12641216");
  await page.getByRole("button", { name:"Load USCF profile" }).click();
  await expect(page.getByText(/US Chess could not be reached/)).toBeVisible();
  await expect(page.getByLabel("USCF regular rating")).toBeEditable();
  await expect(page.getByRole("button", { name:"Load USCF profile" })).toBeEnabled();
});

for (const fallback of [false, true]) {
  test(`FIDE profile URL loads all ratings via ${fallback ? "server fallback" : "direct lookup"}`, async ({ page }) => {
    const url = "https://example-project.supabase.co/functions/v1/federation-records";
    const profile = { id: "1503014", name: "Test Player", standard: 2800, rapid: 2700, blitz: 2600 };
    await page.route("**/federation-lookup.json", r => r.fulfill({ json: { url } }));
    await page.route("https://lichess.org/api/fide/player/1503014", r =>
      fallback ? r.abort() : r.fulfill({ json: { ...profile, id: Number(profile.id) } }),
    );
    let usedServer = false;
    await page.route(url, r => {
      if (r.request().postDataJSON().linked) return r.fulfill({ json: null });
      usedServer = true;
      expect(r.request().postDataJSON()).toEqual({ kind: "fide", id: profile.id });
      return r.fulfill({ json: { ...profile, source: "fide", updatedAt: Date.now() } });
    });
    await page.goto("/#profile");
    await page.getByLabel("FIDE profile", { exact: true }).fill("https://ratings.fide.com/profile/1503014");
    await page.getByRole("button", { name: "Load FIDE profile" }).click();
    await expect(page.getByLabel("FIDE player name")).toHaveValue(profile.name);
    expect(usedServer).toBe(fallback);
    await page.reload();
    for (const key of ["standard", "rapid", "blitz"] as const) {
      await expect(page.getByLabel(`FIDE ${key} rating`)).toHaveValue(String(profile[key]));
    }
  });
}

for (const kind of ["uscf", "fide"]) {
  test(`loading ${kind} fills both verified profiles and saves them with the screen name`, async ({ page }) => {
    const url = "https://example-project.supabase.co/functions/v1/federation-records";
    const ids = { uscf: "12641216", fide: "1503014" };
    await page.route("**/federation-lookup.json", r => r.fulfill({ json: { url } }));
    await page.route("https://lichess.org/api/fide/player/1503014", r => r.fulfill({
      json: { id: 1503014, name: "Player, Test", standard: 2200 },
    }));
    await page.route(url, r => r.fulfill({ json: {
      id: ids.uscf, name: "Test Player", fideId: ids.fide, source: "uscf", standard: 2300,
    } }));
    await page.goto("/#profile");
    await page.getByLabel("Screen name", { exact: true }).fill("Club player");
    await page.getByLabel(kind.toUpperCase() + " profile", { exact: true }).fill(ids[kind as keyof typeof ids]);
    await page.getByRole("button", { name: "Load " + kind.toUpperCase() + " profile" }).click();
    await expect(page.getByLabel("USCF regular rating")).toHaveValue("2300");
    await expect(page.getByLabel("FIDE standard rating")).toHaveValue("2200");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.reload();
    await expect(page.getByLabel("Screen name", { exact: true })).toHaveValue("Club player");
    await expect(page.getByLabel("USCF profile", { exact:true })).toHaveValue(ids.uscf);
    await expect(page.getByLabel("FIDE profile", { exact:true })).toHaveValue(ids.fide);
  });
}
