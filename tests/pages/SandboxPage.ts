import { breakpointFor, MEDIA } from "@homey-widgets/sandbox/layout";
import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

type Breakpoint = ReturnType<typeof breakpointFor>;

/**
 * The sandbox editor at any viewport. On a desktop every control is on screen; on a tablet the
 * widget list is a drawer, and on a phone the settings and the toolbar fold away too. The
 * helpers open whatever holds the control they need, so a spec reads the same at every size.
 */
export class SandboxPage {
  readonly page: Page;
  readonly iframe: FrameLocator;

  constructor(page: Page) {
    this.page = page;
    this.iframe = page.frameLocator('iframe[title="Widget Sandbox"]');
  }

  /** The widget goto() opens; it decides which app's widgets the list shows. */
  protected readonly startWidget: string = "digital-clock";

  /** Opens the editor at a widget; the bare URL shows the app picker instead. */
  async goto(widget = this.startWidget) {
    await this.page.goto(`/?widget=${widget}`);
  }

  /**
   * The layout for the current viewport, once the sandbox shows it. Right after a resize the
   * stylesheet already has the new layout while the editor (which hears of it through a media
   * query listener and a React render) can still be on the old one; reading the class then
   * made a helper skip opening a panel the new layout folds away.
   */
  async breakpoint(): Promise<Breakpoint> {
    const app = this.page.locator(".app-container");
    let expected: Breakpoint = "desktop";
    await expect
      .poll(async () => {
        const matching = await this.page.evaluate(
          (queries) => queries.filter((query) => window.matchMedia(query).matches),
          Object.values(MEDIA),
        );
        expected = breakpointFor((query) => matching.includes(query));
        const shown = (await app.getAttribute("class"))?.match(/\blayout-(\w+)/)?.[1];
        return shown === expected ? "in step" : `shows ${shown}, viewport is ${expected}`;
      })
      .toBe("in step");
    return expected;
  }

  get widgetsSheet() {
    return this.page.getByRole("dialog", { name: "Widgets" });
  }
  get settingsPanel() {
    return this.page.locator("#settings-panel");
  }
  get toolsMenu() {
    return this.page.locator("#toolbar-tools");
  }

  /** Shows the widget list: the sidebar on a desktop, otherwise the sheet or drawer. */
  async openWidgetList() {
    if ((await this.breakpoint()) === "desktop") return;
    if (!(await this.widgetsSheet.isVisible())) {
      await this.page.locator('[aria-controls="widgets-sheet"]').click();
    }
    await expect(this.widgetsSheet).toBeVisible();
  }

  /** Shows the settings, which only fold away on a phone. */
  async openSettings() {
    if ((await this.breakpoint()) !== "phone") return;
    if (await this.settingsPanel.isHidden()) {
      await this.page.locator('[aria-controls="settings-panel"]').click();
    }
    await expect(this.settingsPanel).toBeVisible();
  }

  /** Runs `action` with the toolbar's controls on screen, then folds them away again. */
  async withToolbar(action: () => Promise<void>) {
    const toggle = this.page.getByRole("button", { name: "More controls" });
    const folded = (await this.breakpoint()) !== "desktop" && (await this.toolsMenu.isHidden());
    if (folded) await toggle.click();
    await expect(this.toolsMenu).toBeVisible();
    await action();
    if (folded) {
      await toggle.click();
      await expect(this.toolsMenu).toBeHidden();
    }
  }

  async selectWidget(name: string) {
    await this.openWidgetList();
    await this.page.locator(".widget-item").getByText(name, { exact: true }).click();
    await expect(this.page.locator(".preview-toolbar")).toContainText(name);
  }

  /** Picks a width preset (XS, S, M or L) in the toolbar. */
  async setPreviewPreset(label: "XS" | "S" | "M" | "L") {
    await this.withToolbar(async () => {
      const button = this.toolsMenu.getByRole("button", { name: label, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    });
  }

  async setSettingCheckbox(label: string, checked: boolean) {
    await this.openSettings();
    const checkbox = this.settingControl(label, 'input[type="checkbox"]');
    await checkbox.setChecked(checked);
    await this.waitForSetting(checkbox, checked);
  }

  async setSettingInput(label: string | RegExp, value: string) {
    await this.openSettings();
    const input = this.settingControl(label, "input");
    await input.fill(value);
    await this.waitForSetting(input, value);
  }

  async setSettingSelect(
    label: string,
    optionLabelOrValue: string | { label?: string; value?: string; index?: number },
  ) {
    await this.openSettings();
    const select = this.settingControl(label, "select");
    // The debug scenario select reloads the widget instead of changing a setting.
    const id = await select.getAttribute("id");
    if (!id) await this.markWidget();
    await select.selectOption(optionLabelOrValue);
    if (id) await this.waitForSetting(select, await select.inputValue());
    else await this.waitForWidgetReload();
  }

  private settingControl(label: string | RegExp, selector: string) {
    return this.page.locator(".setting-group").filter({ hasText: label }).locator(selector);
  }

  /** Waits until the widget's Homey reports the control's new value (no fixed sleeps). */
  protected async waitForSetting(control: Locator, value: string | boolean) {
    const id = (await control.getAttribute("id"))?.replace(/^setting-/, "");
    if (!id) throw new Error("Setting control has no id");
    await expect
      .poll(() =>
        this.widgetHtml
          .evaluate((html, key) => {
            const win = html.ownerDocument.defaultView as SandboxWindow;
            return String(win.Homey?.getSettings()[key]);
          }, id)
          .catch(() => undefined),
      )
      .toBe(String(value));
  }

  /** Reloads the widget page with the toolbar button and waits until it is ready again. */
  async reloadWidget() {
    await this.markWidget();
    await this.withToolbar(() => this.page.locator('button[title="Reload Widget"]').click());
    await this.waitForWidgetReload();
  }

  /** Tags the current widget page so waitForWidgetReload() can tell the new one apart. */
  async markWidget() {
    await this.widgetHtml.evaluate((html) => {
      (html.ownerDocument.defaultView as SandboxWindow).__sandboxStale = true;
    });
  }

  /** Waits for a reloaded widget page that has called Homey.ready(). */
  async waitForWidgetReload() {
    await expect
      .poll(() =>
        this.widgetHtml
          .evaluate((html) => {
            const win = html.ownerDocument.defaultView as SandboxWindow;
            return !win.__sandboxStale && (win.Homey?.readyCount ?? 0) > 0;
          })
          .catch(() => false),
      )
      .toBe(true);
  }

  private get widgetHtml() {
    return this.iframe.locator("html");
  }
}

type SandboxWindow = Window & {
  __sandboxStale?: boolean;
  Homey?: { readyCount: number; getSettings(): Record<string, unknown> };
};
