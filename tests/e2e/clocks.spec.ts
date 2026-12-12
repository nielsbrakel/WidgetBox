import { expect, test } from "@playwright/test";
import { ClocksPage } from "../pages/ClocksPage";

test.describe("Clocks App", {
  tag: [
    "@REQ-CLK-001",
    "@REQ-CLK-002",
    "@REQ-CLK-004",
    "@REQ-CLK-005",
    "@REQ-CLK-006",
    "@REQ-CLK-007",
    "@REQ-CLK-008",
    "@REQ-CLK-009",
  ],
}, () => {
  let clocks: ClocksPage;

  test.beforeEach(async ({ page }) => {
    clocks = new ClocksPage(page);
    await clocks.goto();
  });

  test.describe("Analog clock", () => {
    test.beforeEach(async () => {
      await clocks.selectWidget("Analog clock");
      // The sandbox only applies setting changes once the widget has loaded.
      await clocks.verifyAnalogLoaded();
    });

    test("should load the clock", async () => {
      await clocks.verifyAnalogLoaded();
    });

    test("should toggle second hand", async () => {
      await expect(clocks.secondHand).toBeVisible();

      await clocks.setSettingCheckbox("Show second hand", false);
      await expect(clocks.secondHand).toBeHidden();

      await clocks.setSettingCheckbox("Show second hand", true);
      await expect(clocks.secondHand).toBeVisible();
    });

    test("should toggle the date", async () => {
      await expect(clocks.dateGroup).toBeHidden();

      await clocks.setSettingCheckbox("Show date", true);
      await expect(clocks.dateGroup).toBeVisible();
      await expect(clocks.dateGroup).toHaveText(String(new Date().getDate()));
    });

    test("should show the Swiss second hand tip only in the Swiss style", async () => {
      await expect(clocks.secondTip).toBeHidden();

      await clocks.setSettingSelect("Style", { value: "swiss" });
      await expect(clocks.secondTip).toBeVisible();
      await expect(clocks.app).toHaveClass(/style-swiss/);
    });

    test("should keep Homey classes on the body", async () => {
      await clocks.setSettingSelect("Color", { value: "blue" });
      await expect(clocks.iframe.locator("body")).toHaveClass(/homey-widget/);
      await expect(clocks.app).toHaveClass(/color-blue/);
    });
  });

  test.describe("Analog Clock after sleep", () => {
    test("should resync the hour hand when the page wakes in the same minute", async ({ page }) => {
      const start = new Date(2026, 9, 2, 22, 15, 10);
      await page.clock.install({ time: start });
      await clocks.goto();
      await clocks.selectWidget("Analog clock");
      await clocks.verifyAnalogLoaded();
      await clocks.setSettingCheckbox("Show second hand", false);
      await expect(clocks.analogTitle).toHaveText(/10:15/);

      // The screen slept for exactly an hour: same minute, different hour, no timers fired.
      await page.clock.setSystemTime(new Date(start.getTime() + 60 * 60 * 1000));
      await clocks.iframe
        .locator("body")
        .evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await expect(clocks.analogTitle).toHaveText(/11:15/);
    });
  });

  test.describe("Digital clock", () => {
    test.beforeEach(async () => {
      await clocks.selectWidget("Digital clock");
      await clocks.verifyDigitalLoaded();
    });

    test("should load the clock", async () => {
      await clocks.verifyDigitalLoaded();
    });

    test("should toggle seconds", async () => {
      await expect(clocks.digitalSeconds).toHaveText("");

      await clocks.setSettingCheckbox("Show seconds", true);
      await expect(clocks.digitalSeconds).toHaveText(/^:\d{2}$/);

      await clocks.setSettingCheckbox("Show seconds", false);
      await expect(clocks.digitalSeconds).toHaveText("");
    });

    test("only touches the DOM when the text changes", async ({ page }) => {
      await clocks.setSettingCheckbox("Show seconds", true);
      await clocks.setSettingCheckbox("Show date", true);
      await page.clock.install();
      await clocks.reloadWidget();
      await clocks.verifyDigitalLoaded();

      await clocks.iframe.locator("html").evaluate((html) => {
        const win = html.ownerDocument.defaultView as Window & { mutations?: number };
        win.mutations = 0;
        new MutationObserver((records) => {
          win.mutations = (win.mutations ?? 0) + records.length;
        }).observe(html, { subtree: true, childList: true, characterData: true });
      });
      await page.clock.runFor(10_000);

      const mutations = await clocks.iframe
        .locator("html")
        .evaluate(
          (html) => (html.ownerDocument.defaultView as Window & { mutations?: number }).mutations,
        );
      // Ten seconds, at most one minute change. Rewriting unchanged text would be 30 or more.
      expect(mutations).toBeLessThanOrEqual(12);
    });

    test("should toggle the date", async () => {
      await expect(clocks.digitalDate).toBeVisible();

      await clocks.setSettingCheckbox("Show date", false);
      await expect(clocks.digitalDate).toBeHidden();
    });

    test("should show a 12-hour time with a translated period", async () => {
      await clocks.setSettingSelect("Time format", { value: "12" });
      await expect(clocks.digitalTime).toHaveText(/\d{1,2}:\d{2}/);
      await expect(clocks.digitalPeriod).toHaveText(/^(AM|PM)$/);
    });
  });

  test.describe("Flip clock", () => {
    test.beforeEach(async () => {
      await clocks.selectWidget("Flip clock");
      await clocks.verifyFlipLoaded();
    });

    test("should load the clock", async () => {
      await clocks.verifyFlipLoaded();
    });

    test("should toggle seconds", async () => {
      await expect(clocks.flipSeconds).toHaveCount(0);

      await clocks.setSettingCheckbox("Show seconds", true);
      await expect(clocks.flipSeconds).toBeVisible();

      await clocks.setSettingCheckbox("Show seconds", false);
      await expect(clocks.flipSeconds).toHaveCount(0);
    });

    test("should toggle colons", async () => {
      await expect(clocks.app).not.toHaveClass(/hide-colons/);

      await clocks.setSettingCheckbox("Show colons", false);
      await expect(clocks.app).toHaveClass(/hide-colons/);
      await expect(clocks.flipClock.locator(".colon").first()).toBeHidden();

      await clocks.setSettingCheckbox("Show colons", true);
      await expect(clocks.app).not.toHaveClass(/hide-colons/);
    });

    test("should show the period card in 12-hour mode without flipping from undefined", async () => {
      await clocks.setSettingSelect("Time format", { value: "12" });
      await expect(clocks.flipPeriod).toBeVisible();
      await expect(clocks.flipPeriod.locator(".half.top")).toHaveText(/^(AM|PM)$/);
      await expect(clocks.flipClock).not.toContainText("undefined");
    });
  });

  test.describe("Binary clock", () => {
    test.beforeEach(async () => {
      await clocks.selectWidget("Binary clock");
      await expect(clocks.binaryGroups.first()).toBeVisible();
    });

    test("should load the clock", async () => {
      await expect(clocks.binaryClock).toBeVisible();
      await expect(clocks.binaryGroups).toHaveCount(3);
    });

    test("should keep every dot inside a narrow, padded card", async ({ page }) => {
      await page.locator(".device-frame").evaluate((frame) => {
        frame.style.width = "170px";
      });
      await expect
        .poll(() =>
          clocks.binaryClock.evaluate((clock) => {
            const app = clock.parentElement as HTMLElement;
            const box = clock.getBoundingClientRect();
            const style = getComputedStyle(app);
            const padX = Number.parseFloat(style.paddingLeft);
            const padY = Number.parseFloat(style.paddingBottom);
            return (
              padX > 0 &&
              padY > 0 &&
              box.left >= padX - 1 &&
              box.right <= document.documentElement.clientWidth - padX + 1 &&
              box.bottom <= window.innerHeight - padY + 1
            );
          }),
        )
        .toBe(true);
    });

    test("should shrink an extra large clock to a narrow card", async ({ page }) => {
      await clocks.setSettingSelect("Size", { value: "xlarge" });
      await page.locator(".device-frame").evaluate((frame) => {
        frame.style.width = "200px";
      });
      await expect
        .poll(() =>
          clocks.binaryClock.evaluate((clock) => {
            // Once the card is narrow (its own width lags the frame's), the clock fits in it.
            const width = document.documentElement.clientWidth;
            return width <= 200 && clock.getBoundingClientRect().right <= width;
          }),
        )
        .toBe(true);
    });

    test("should toggle seconds", async () => {
      await clocks.setSettingCheckbox("Show seconds", false);
      await expect(clocks.binaryGroups).toHaveCount(2);

      await clocks.setSettingCheckbox("Show seconds", true);
      await expect(clocks.binaryGroups).toHaveCount(3);
    });

    test("should show translated labels", async () => {
      await expect(clocks.binaryLabels).toHaveText(["H", "M", "S"]);

      await clocks.setSettingCheckbox("Show labels", false);
      await expect(clocks.app).toHaveClass(/hide-labels/);
      await expect(clocks.binaryLabels.first()).toBeHidden();

      await clocks.setSettingCheckbox("Show labels", true);
      await expect(clocks.app).not.toHaveClass(/hide-labels/);
    });

    test("should show AM or PM as text in 12-hour mode", async () => {
      await clocks.setSettingSelect("Time format", { value: "12" });
      await expect(clocks.binaryPeriod).toHaveText(/^(AM|PM)$/);
    });
  });

  test.describe("Word clock grid", () => {
    test.beforeEach(async () => {
      await clocks.selectWidget("Word clock grid");
      await expect(clocks.wordGridCells).toHaveCount(100);
    });

    test("should render a 10x10 grid with the time highlighted", async () => {
      await expect(clocks.wordGrid).toBeVisible();
      await expect(clocks.wordGridCells).toHaveCount(100);
      expect(await clocks.wordGridActiveCells.count()).toBeGreaterThan(4);
    });

    test("should switch language", async () => {
      await clocks.setSettingSelect("Language", { value: "nl" });
      await expect(clocks.wordGridCells.first()).toHaveText("H");

      await clocks.setSettingSelect("Language", { value: "en" });
      await expect(clocks.wordGridCells.first()).toHaveText("I");
    });

    test("should fit a narrow column", async ({ page }) => {
      await page.setViewportSize({ width: 600, height: 800 });
      await clocks.setSettingSelect("Size", { value: "xlarge" });
      const overflow = await clocks.wordGrid.evaluate(
        (matrix) => matrix.getBoundingClientRect().right - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      // Every letter stays inside its own cell.
      await expect
        .poll(() =>
          clocks.wordGridCells.evaluateAll(
            (cells) =>
              cells.filter((c) => c.scrollWidth > c.clientWidth || c.scrollHeight > c.clientHeight)
                .length,
          ),
        )
        .toBe(0);
    });
  });

  test.describe("Word clock sentence", () => {
    test.beforeEach(async () => {
      await clocks.selectWidget("Word clock sentence");
      await expect(clocks.wordSentence).not.toBeEmpty();
    });

    test("should write the time as a sentence", async () => {
      await expect(clocks.wordSentence).toHaveText(/^It is /);
      await expect(clocks.wordSentence.locator(".highlight").first()).toBeVisible();
    });

    test("should switch language", async () => {
      await clocks.setSettingSelect("Language", { value: "nl" });
      await expect(clocks.wordSentence).toHaveText(/^Het is /);
    });
  });
  test.describe("Countdown", () => {
    test.beforeEach(async () => {
      await clocks.selectWidget("Countdown");
      await expect(clocks.countdownCaption).not.toBeEmpty();
    });

    test("should ask for a date, then count the days to it", async () => {
      await expect(clocks.countdownCaption).toHaveText("Choose a date in the widget settings");

      const inTenDays = new Date();
      inTenDays.setDate(inTenDays.getDate() + 10);
      const pad = (n: number) => String(n).padStart(2, "0");
      const date = `${inTenDays.getFullYear()}-${pad(inTenDays.getMonth() + 1)}-${pad(inTenDays.getDate())}`;
      await clocks.setSettingInput("Title", "Holiday");
      await clocks.setSettingInput(/^Date/, date);

      await expect(clocks.countdownTitle).toHaveText("Holiday");
      await expect(clocks.countdownValue).toHaveText("10");
      await expect(clocks.countdownCaption).toHaveText("days to go");
    });
  });
});
