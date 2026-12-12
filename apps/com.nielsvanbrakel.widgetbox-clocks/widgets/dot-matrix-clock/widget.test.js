import { loadWidget } from "@homey-widgets/test/load-widget";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("REQ-CLK-001 REQ-CLK-002 REQ-CLK-003 REQ-CLK-011 REQ-PLAT-007 dot matrix clock widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 18, 15, 30));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  /** The lit dots as rows of # and ., read back from the page. */
  const art = (widget) => {
    const columns = Number(widget.$("#matrix").dataset.columns);
    const dots = widget.$$("#matrix circle");
    return Array.from({ length: 7 }, (_, row) =>
      dots
        .slice(row * columns, (row + 1) * columns)
        .map((dot) => (dot.classList.contains("on") ? "#" : "."))
        .join(""),
    );
  };

  it("lights the dots of the time and reads it out", () => {
    const widget = load();
    expect(widget.$("#matrix").dataset.columns).toBe(String(5 * 4 + 1 + 4));
    expect(widget.$$("#matrix circle")).toHaveLength(25 * 7);
    // The first column of "1" in 18:15 is off, its top row has one dot in the middle.
    expect(art(widget)[0].slice(0, 5)).toBe("..#..");
    expect(widget.$("#clock").getAttribute("aria-label")).toBe("18:15");
    expect(widget.$("#period").textContent).toBe("");
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "color-orange",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("shows seconds and the period when asked, and moves on with the clock", () => {
    const widget = load({ settings: { showSeconds: true, clockFormat: "12" } });
    expect(widget.$("#matrix").dataset.columns).toBe(String(5 * 5 + 2 + 6));
    expect(widget.$("#period").textContent).toBe("PM");
    const before = art(widget).join("");
    vi.advanceTimersByTime(1020);
    expect(art(widget).join("")).not.toBe(before);
  });

  it("follows a changed setting", () => {
    const widget = load();
    widget.setSetting("showSeconds", true);
    expect(widget.$$("#matrix circle")).toHaveLength((5 * 6 + 2 + 7) * 7);
  });
});
