import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ClocksPage } from "../pages/ClocksPage";

test.describe("Sandbox app picker", { tag: ["@REQ-SBX-001", "@REQ-SBX-009"] }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("opens on the apps, each with its name, widget count and categories", async ({ page }) => {
    await expect(page).toHaveTitle(/sandbox/i);
    await expect(page.getByRole("heading", { name: "Pick an app" })).toBeVisible();
    const cards = page.locator(".app-card");
    await expect(cards).toHaveCount(5);
    const clocks = cards.filter({ hasText: "Pane Time" });
    await expect(clocks).toContainText("11 widgets");
    await expect(clocks.locator(".category-chip")).toHaveText([
      "Clocks",
      "Word clocks",
      "Timers and countdowns",
    ]);
    await expect(page.locator(".widget-list")).toHaveCount(0);
  });

  test("opens an app at its first widget, grouped by category, and goes back", async ({ page }) => {
    await page.locator(".app-card").filter({ hasText: "Pane Time" }).click();
    await expect(page.locator(".preview-toolbar")).toContainText("Digital clock");
    await expect(page).toHaveURL(/app=com\.nielsvanbrakel\.widgetbox-clocks&widget=digital-clock/);
    await expect(page.locator(".widget-group-label")).toHaveText([
      "Clocks",
      "Word clocks",
      "Timers and countdowns",
    ]);
    await expect(
      page.getByRole("region", { name: "Timers and countdowns" }).locator(".widget-name"),
    ).toHaveText(["Timer", "Stopwatch", "Countdown"]);
    // Only the open app's widgets are listed.
    await expect(page.locator(".widget-item")).toHaveCount(11);

    await page.getByRole("button", { name: "All apps" }).click();
    await expect(page.locator(".app-card")).toHaveCount(5);
    await page.goBack();
    await expect(page.locator(".preview-toolbar")).toContainText("Digital clock");
    await page.goBack();
    await expect(page.locator(".app-card")).toHaveCount(5);
  });

  test("passes axe's WCAG 2.2 AA rules in both themes", async ({ page }) => {
    for (const theme of ["dark", "light"]) {
      await expect(page.locator("body")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() =>
        Promise.allSettled(document.getAnimations().map((a) => a.finished)),
      );
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
      await page.getByRole("button", { name: "Toggle Theme" }).click();
    }
  });

  test("shows app texts in the chosen language", async ({ page }) => {
    await page.getByRole("button", { name: "EN", exact: true }).click();
    // Pane names are the same in both languages (D-038); the description is translated.
    await expect(
      page.locator(".app-card").filter({ hasText: "Houd de tijd in de gaten" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/lang=nl/);
  });
});

test.describe("Widget Sandbox", { tag: ["@REQ-SBX-001"] }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?widget=digital-clock");
  });

  test("should load the sandbox and list widgets", async ({ page }) => {
    const widgetList = page.locator(".widget-list");
    await expect(widgetList).toBeVisible();
    await expect(widgetList.locator(".widget-item")).not.toHaveCount(0);
  });

  test("should open the widget the URL names, in its app", async ({ page }) => {
    await expect(page.locator(".preview-toolbar")).toContainText("Digital clock");
    await expect(page).toHaveURL(/app=com\.nielsvanbrakel\.widgetbox-clocks&widget=digital-clock/);
    await expect(page.locator(".current-app")).toContainText("Pane Time");
  });

  test("should load a widget in the iframe when selected", async ({ page }) => {
    const widget = page.locator(".widget-item").filter({ hasText: "Binary clock" });
    const widgetName = await widget.locator(".widget-name").textContent();
    await widget.click();

    // Verify the preview area updates
    await expect(page.locator(".preview-toolbar")).toContainText(widgetName || "");

    // Verify iframe loads
    const iframe = page.frameLocator('iframe[title="Widget Sandbox"]');
    await expect(page.locator('iframe[title="Widget Sandbox"]')).toBeVisible();

    // Basic check inside the iframe (if cross-origin issues don't prevent it,
    // but since it's same-origin served via Vite, it should work)
    // We might need to wait for the iframe to load content
    // The sandbox sets document.body.dataset.theme, so we can check that as a proxy for "loaded enough"
    await expect(iframe.locator("body")).toHaveAttribute("class", /homey-widget/);
  });

  test("should start the open widget over with its defaults when it is chosen again", async ({
    page,
  }) => {
    const clocks = new ClocksPage(page);
    await clocks.verifyDigitalLoaded();
    await clocks.setSettingCheckbox("Show seconds", true);
    await expect(clocks.digitalSeconds).toHaveText(/^:\d{2}$/);

    await clocks.selectWidget("Digital clock");
    await expect(clocks.digitalSeconds).toHaveText("");
  });
});
