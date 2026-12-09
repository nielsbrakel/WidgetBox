import { expect, test } from "@playwright/test";
import { ClocksPage } from "../pages/ClocksPage";

test.describe("Widget Sandbox", { tag: ["@REQ-SBX-001"] }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("should load the sandbox and list widgets", async ({ page }) => {
    await expect(page).toHaveTitle(/sandbox/i);
    const widgetList = page.locator(".widget-list");
    await expect(widgetList).toBeVisible();
    await expect(widgetList.locator(".widget-item")).not.toHaveCount(0);
  });

  test("should open the digital clock when the URL names no widget", async ({ page }) => {
    await expect(page.locator(".preview-toolbar")).toContainText("Digital clock");
    await expect(page).toHaveURL(/widget=digital-clock/);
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
