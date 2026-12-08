import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("binary clock widget", () => {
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
    expect(widget.$("#app").className).toBe(
      "size-medium color-orange align-center layout-horizontal ",
    );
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

  it("follows a changed setting", () => {
    const widget = load();
    widget.setSetting("orientation", "vertical");
    expect(widget.$("#app").classList.contains("layout-vertical")).toBe(true);
    widget.setSetting("showSeconds", true);
    expect(widget.$$(".column")).toHaveLength(6);
  });
});
