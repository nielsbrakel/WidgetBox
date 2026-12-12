import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { ClocksPage } from "../pages/ClocksPage";

// The editor's core flows at a phone, a tablet and a desktop size. The rest of the suite runs
// at the desktop size only; the page object's helpers open drawers where a layout needs them.
const VIEWPORTS = [
  { name: "phone", viewport: { width: 360, height: 740 }, touch: true },
  { name: "tablet", viewport: { width: 820, height: 1180 }, touch: true },
  { name: "desktop", viewport: { width: 1280, height: 800 }, touch: false },
] as const;

const WIDGET_FRAME = 'iframe[title="Widget Sandbox"]';

/** The page never scrolls sideways. */
async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

/** axe's WCAG 2.2 AA rules over the editor around the widget (the widget has its own spec). */
async function expectNoViolations(page: Page) {
  // Colours fade for 0.3 s after a theme switch; measure the settled ones.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
  const results = await new AxeBuilder({ page })
    .exclude(WIDGET_FRAME)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

/** Touch layouts give every control at least a 44 × 44 px target. */
async function expectTouchTargets(controls: Locator) {
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box, await control.evaluate((el) => el.outerHTML.slice(0, 80))).not.toBeNull();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
}

for (const { name, viewport, touch } of VIEWPORTS) {
  test.describe(`Sandbox editor on a ${name}`, {
    tag: ["@REQ-SBX-002", "@REQ-SBX-005", "@REQ-SBX-006", "@REQ-SBX-007"],
  }, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch });

    let sandbox: ClocksPage;

    test.beforeEach(async ({ page }) => {
      sandbox = new ClocksPage(page);
      await sandbox.goto();
      await expect(page.locator(".preview-toolbar")).toContainText("Digital clock");
      await expect(sandbox.digitalTime).toBeVisible();
    });

    test("uses its own layout", async () => {
      expect(await sandbox.breakpoint()).toBe(name);
    });

    test("reaches every control", async ({ page }) => {
      await sandbox.withToolbar(async () => {
        const controls = sandbox.toolsMenu.getByRole("button");
        await expect(controls).toHaveCount(7); // four widths, language, theme, reload
        // The chosen width stands out (its colour once came from a variable the page lacks).
        await expect(sandbox.toolsMenu.locator('[aria-pressed="true"]')).not.toHaveCSS(
          "background-color",
          "rgba(0, 0, 0, 0)",
        );
        for (const control of await controls.all()) await expect(control).toBeInViewport();
        if (touch) await expectTouchTargets(controls);
        await expectNoHorizontalOverflow(page);
      });

      await sandbox.openSettings();
      const settings = sandbox.settingsPanel.locator("input, select");
      await expect(settings.first()).toBeInViewport();
      if (touch) await expectTouchTargets(sandbox.settingsPanel.locator("select"));

      await sandbox.openWidgetList();
      const items = page.locator(".widget-item");
      await expect(items.first()).toBeInViewport();
      await expect(page.locator('.widget-item[aria-current="true"]')).toContainText(
        "Digital clock",
      );
      if (touch) await expectTouchTargets(items.first());
      await expectNoHorizontalOverflow(page);
    });

    test("selects a widget, changes a setting and shows the change", async ({ page }) => {
      await sandbox.selectWidget("Binary clock");
      await expect(sandbox.widgetsSheet).toBeHidden();
      await expect(sandbox.binaryGroups).toHaveCount(3);

      await sandbox.setSettingCheckbox("Show seconds", false);
      await expect(sandbox.binaryGroups).toHaveCount(2);
      await expect(page.locator(WIDGET_FRAME)).toBeInViewport();
      await expectNoHorizontalOverflow(page);
    });

    test("scales a widget wider than the screen instead of clipping it", async ({ page }) => {
      await sandbox.setPreviewPreset("L");
      const frame = page.locator(".device-frame");
      await expect(frame).toHaveCSS("width", "720px");
      // The scale applies at once, so the width does too (no 0.3 s width animation out of step).
      await expect(frame).toHaveCSS("transition-property", "none");
      const box = await frame.boundingBox();
      const preview = await page.locator(".preview-content").boundingBox();
      expect(box && preview).toBeTruthy();
      if (!box || !preview) return;
      expect(box.x).toBeGreaterThanOrEqual(preview.x);
      expect(box.x + box.width).toBeLessThanOrEqual(preview.x + preview.width);
      if (name === "desktop") {
        // 1280 px leaves 616 px beside the two columns: the L preset is shrunk to fit.
        await expect(page.locator(".preview-scale")).toHaveText(/^720 px wide, shown at 8\d%$/);
      } else {
        await expect(page.locator(".preview-scale")).toContainText("720 px wide, shown at");
      }
      await expectNoHorizontalOverflow(page);

      await sandbox.setPreviewPreset("XS");
      await expect(page.locator(".preview-scale")).toBeHidden();
    });

    for (const theme of ["dark", "light"] as const) {
      test(`has no accessibility violations in the ${theme} theme`, async ({ page }) => {
        if (theme === "light") {
          await sandbox.withToolbar(() => page.locator('button[title="Toggle Theme"]').click());
          await expect(page.locator("body")).toHaveAttribute("data-theme", "light");
        }
        await expectNoViolations(page);
        if (name === "desktop") return;

        const tools = page.getByRole("button", { name: "More controls" });
        await tools.click();
        await expect(sandbox.toolsMenu).toBeVisible();
        await expectNoViolations(page);
        await tools.click();
        await expect(sandbox.toolsMenu).toBeHidden();

        if (name === "phone") {
          await sandbox.openSettings();
          await expectNoViolations(page);
        }
        await sandbox.openWidgetList();
        await expectNoViolations(page);
      });
    }

    if (name !== "desktop") {
      test("lines up the widget list and keeps its rows compact", async ({ page }) => {
        await sandbox.openWidgetList();
        // The drawer slides in; measure where it comes to rest.
        await page.evaluate(() =>
          Promise.allSettled(document.getAnimations().map((a) => a.finished)),
        );
        const left = async (locator: Locator) => {
          const text = await locator.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getBoundingClientRect().x;
          });
          return Math.round(text);
        };
        const edges = await Promise.all([
          left(sandbox.widgetsSheet.getByRole("heading", { name: "Widgets" })),
          left(page.locator(".widget-group-label").first()),
          left(page.locator(".widget-item .widget-name").first()),
        ]);
        expect(new Set(edges).size, `left edges ${edges.join(", ")}`).toBe(1);
        const row = await page.locator(".widget-item").first().boundingBox();
        expect(row?.height).toBeGreaterThanOrEqual(44);
        expect(row?.height).toBeLessThanOrEqual(64);
      });

      test("closes the widget list with Escape and returns focus", async ({ page }) => {
        await sandbox.openWidgetList();
        await expect(page.locator(".widget-item.active")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(sandbox.widgetsSheet).toBeHidden();
        await expect(page.locator('[aria-controls="widgets-sheet"]')).toBeFocused();
      });

      test("closes the widget list on a tap beside it", async ({ page }) => {
        await sandbox.openWidgetList();
        await page.evaluate(() =>
          Promise.allSettled(document.getAnimations().map((a) => a.finished)),
        );
        const sheet = await sandbox.widgetsSheet.boundingBox();
        if (!sheet) throw new Error("The widget list is not on screen");
        // The phone's sheet leaves the top of the screen free, the tablet's drawer the right.
        const spot =
          name === "phone"
            ? { x: viewport.width / 2, y: sheet.y / 2 }
            : { x: (sheet.x + sheet.width + viewport.width) / 2, y: viewport.height / 2 };
        await page.touchscreen.tap(spot.x, spot.y);
        await expect(sandbox.widgetsSheet).toBeHidden();
      });

      test("closes the toolbar's overflow with Escape and on a tap outside", async ({ page }) => {
        const toggle = page.getByRole("button", { name: "More controls" });
        await toggle.click();
        await expect(sandbox.toolsMenu).toBeVisible();
        await sandbox.toolsMenu.getByRole("button", { name: "S", exact: true }).focus();
        await page.keyboard.press("Escape");
        await expect(sandbox.toolsMenu).toBeHidden();
        await expect(toggle).toBeFocused();

        // A tap on the widget, which fills most of a phone, closes it without reaching the widget.
        await toggle.click();
        await expect(sandbox.toolsMenu).toBeVisible();
        const frame = await page.locator(WIDGET_FRAME).boundingBox();
        if (!frame) throw new Error("The widget frame is not on screen");
        await page.touchscreen.tap(frame.x + frame.width / 2, frame.y + frame.height / 2);
        await expect(sandbox.toolsMenu).toBeHidden();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
      });
    }

    if (name === "phone") {
      test("docks the settings above the bar and keeps the preview in view", async ({ page }) => {
        const toggle = page.locator('[aria-controls="settings-panel"]');
        await expect(sandbox.settingsPanel).toBeHidden();
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await expect(sandbox.settingsPanel).toBeInViewport();
        await expect(sandbox.digitalTime).toBeInViewport();
      });

      test("moves focus into the settings and back to their toggle", async ({ page }) => {
        const toggle = page.locator('[aria-controls="settings-panel"]');
        const heading = sandbox.settingsPanel.getByRole("heading", { name: "Settings" });
        await toggle.click();
        await expect(heading).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(sandbox.settingsPanel).toBeHidden();
        await expect(toggle).toBeFocused();

        // Opened from the keyboard, the next Tab reaches the panel's first control.
        await page.keyboard.press("Enter");
        await expect(heading).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(
          sandbox.settingsPanel.getByRole("button", { name: "Close settings" }),
        ).toBeFocused();

        // Escape on the toggle itself closes the open panel too.
        await toggle.focus();
        await page.keyboard.press("Escape");
        await expect(sandbox.settingsPanel).toBeHidden();
        await expect(toggle).toBeFocused();
      });

      test("shows a long hint in full and spaces the settings evenly", async () => {
        await sandbox.goto("rain-graph");
        await sandbox.selectWidget("Rain forecast graph");
        await sandbox.openSettings();
        const hint =
          "Latitude and longitude, for example 52.09, 5.12 (copy them from a map). Leave empty to use the location of your Homey.";
        const location = sandbox.settingsPanel.getByLabel("Location", { exact: true });
        await expect(location).toHaveAccessibleDescription(hint);
        await expect(location).not.toHaveAttribute("placeholder");
        await expect(sandbox.settingsPanel.getByText(hint)).toBeVisible();

        // The debug scenarios end with a divider, which adds no more room than the gap between
        // two settings (Graph style and Color here, neither with a hint under it).
        const bottom = async (locator: Locator) => {
          const box = await locator.boundingBox();
          return (box?.y ?? 0) + (box?.height ?? 0);
        };
        const top = async (locator: Locator) => (await locator.boundingBox())?.y ?? 0;
        const groups = sandbox.settingsPanel.locator(".setting-group");
        const afterDebug =
          (await top(groups.nth(1))) - (await bottom(groups.nth(0).locator("select")));
        const betweenSettings =
          (await top(groups.nth(4))) - (await bottom(groups.nth(3).locator("select")));
        expect(Math.abs(afterDebug - betweenSettings)).toBeLessThanOrEqual(1);
      });

      test("keeps the settings open while the toolbar changes the width", async ({ page }) => {
        await sandbox.openSettings();
        await sandbox.setPreviewPreset("XS");
        await expect(sandbox.settingsPanel).toBeVisible();
        await expect(page.locator('[aria-controls="settings-panel"]')).toHaveAttribute(
          "aria-expanded",
          "true",
        );
      });
    }
  });
}

test.describe("Sandbox editor on a phone in landscape", { tag: ["@REQ-SBX-006"] }, () => {
  test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });

  test("puts the settings beside the preview, which stays usable", async ({ page }) => {
    const sandbox = new ClocksPage(page);
    await sandbox.goto();
    await expect(sandbox.digitalTime).toBeVisible();
    expect(await sandbox.breakpoint()).toBe("phone");

    await sandbox.openSettings();
    await expect(sandbox.settingsPanel.locator("select").first()).toBeInViewport();
    // The scaled clock sits at fractional pixels, so "whole" is measured as 0.99.
    await expect(sandbox.digitalTime).toBeInViewport({ ratio: 0.99 });
    const preview = await page.locator(".preview-content").boundingBox();
    const settings = await sandbox.settingsPanel.boundingBox();
    if (!preview || !settings) throw new Error("The preview or the settings are not on screen");
    expect(preview.height).toBeGreaterThanOrEqual(200);
    expect(settings.x).toBeGreaterThanOrEqual(preview.x + preview.width);
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Sandbox editor in a narrow frame", { tag: ["@REQ-SBX-006"] }, () => {
  // The static build is opened inside an app's webview or an iframe: the layout follows the
  // frame, not the screen around it.
  test("uses the phone layout inside a 360 px iframe on a wide screen", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.setContent(
      `<iframe title="Sandbox" src="${baseURL}/?widget=digital-clock" style="width:360px;height:640px;border:0"></iframe>`,
    );
    const frame = page.frameLocator('iframe[title="Sandbox"]');
    await expect(frame.locator(".app-container")).toHaveClass(/layout-phone/);
    await expect(frame.locator(".preview-toolbar")).toContainText("Digital clock");

    await frame.locator('[aria-controls="widgets-sheet"]').click();
    const sheet = frame.getByRole("dialog", { name: "Widgets" });
    await expect(sheet).toBeVisible();
    const outer = await page.locator('iframe[title="Sandbox"]').boundingBox();
    // Once it has slid in, the sheet sits at the bottom of the frame, not of the screen.
    await expect
      .poll(async () => {
        const box = await sheet.boundingBox();
        return box && outer ? Math.round(outer.y + outer.height - (box.y + box.height)) : null;
      })
      .toBe(0);
    expect((await sheet.boundingBox())?.width).toBeLessThanOrEqual(360);
  });
});
