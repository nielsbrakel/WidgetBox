import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-CLK-001 REQ-CLK-002 REQ-CLK-003 REQ-CLK-007 REQ-PLAT-007 binary clock widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 22, 15, 10));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  /** Each column's value, read back from its lit dots. */
  const columns = ({ $$ }) =>
    $$(".column").map((column) =>
      [...column.querySelectorAll(".dot")].reduce(
        (value, dot, bit) => value + (dot.classList.contains("active") ? 1 << bit : 0),
        0,
      ),
    );

  it("lights the dots of each digit and labels the time", () => {
    const widget = load();
    expect(columns(widget)).toEqual([2, 2, 1, 5]);
    expect(widget.$$(".column").map((column) => column.children.length)).toEqual([2, 4, 3, 4]);
    expect(widget.$$(".label").map((label) => label.textContent)).toEqual(["H", "M"]);
    expect(widget.$("#clock").getAttribute("aria-label")).toBe("22:15");
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "color-orange",
      "align-center",
      "layout-horizontal",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("adds seconds and the period on a 12-hour clock", () => {
    const widget = load({ settings: { showSeconds: true, clockFormat: "12" } });
    expect(columns(widget)).toEqual([1, 0, 1, 5, 1, 0]);
    expect(widget.$(".period").textContent).toBe("PM");
    // The ticker runs just after each second boundary.
    vi.advanceTimersByTime(1020);
    expect(columns(widget).at(-1)).toBe(1);
  });

  it("updates the period and label when the page wakes in the same minute 12 hours later", () => {
    const widget = load({ settings: { clockFormat: "12" } });
    expect(widget.$(".period").textContent).toBe("PM");
    // The screen slept from 22:15 to 10:15 the next morning: same minute, no timers fired.
    vi.setSystemTime(new Date(2026, 9, 3, 10, 15, 10));
    widget.document.dispatchEvent(new widget.window.Event("visibilitychange"));
    expect(widget.$(".period").textContent).toBe("AM");
    expect(widget.$("#clock").getAttribute("aria-label")).toBe("10:15 AM");
  });

  it("follows a changed setting", () => {
    const widget = load();
    widget.setSetting("orientation", "vertical");
    expect(widget.$("#app").classList.contains("layout-vertical")).toBe(true);
    widget.setSetting("showSeconds", true);
    expect(widget.$$(".column")).toHaveLength(6);
  });

  it("shrinks to the width of a narrow widget, and never grows past its own size", () => {
    // jsdom does no layout: the clock is 200 px wide at --fit 1 and scales with --fit.
    const sized = (appWidth) => (window) => {
      const app = window.document.getElementById("app");
      app.style.padding = "0px";
      Object.defineProperty(app, "clientWidth", { get: () => appWidth });
      Object.defineProperty(window.document.getElementById("clock"), "scrollWidth", {
        get: () => 200 * Number(app.style.getPropertyValue("--fit")),
      });
    };
    const fit = (widget) => widget.$("#app").style.getPropertyValue("--fit");
    expect(fit(load({ beforeReady: sized(100) }))).toBe("0.5");
    expect(fit(load({ beforeReady: sized(400) }))).toBe("1");
  });

  it("keeps refining the fit when the labels do not shrink with the dots", () => {
    // The labels keep 40 px at any --fit, the dots are 160 px at --fit 1.
    let clockWidth = () => 0;
    const widget = load({
      beforeReady: (window) => {
        const app = window.document.getElementById("app");
        app.style.padding = "0px";
        Object.defineProperty(app, "clientWidth", { get: () => 100 });
        clockWidth = () => 40 + 160 * Number(app.style.getPropertyValue("--fit"));
        Object.defineProperty(window.document.getElementById("clock"), "scrollWidth", {
          get: () => clockWidth(),
        });
      },
    });
    // Three passes go 0.5 (120 px), 0.416 (106.56 px) and 0.39: 102.4 px, the closest three
    // refinements get when 40 px of labels do not scale.
    expect(widget.$("#app").style.getPropertyValue("--fit")).toBe("0.39");
    expect(clockWidth()).toBeCloseTo(102.4, 6);
  });
});
