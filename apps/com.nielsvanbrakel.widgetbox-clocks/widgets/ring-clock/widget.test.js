import { loadWidget } from "@homey-widgets/test/load-widget";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("REQ-CLK-001 REQ-CLK-002 REQ-CLK-003 REQ-CLK-010 REQ-PLAT-007 ring clock widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 18, 15, 30));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  const offset = (widget, unit) =>
    Number(widget.$(`[data-unit="${unit}"]`).getAttribute("stroke-dashoffset"));
  const circumference = (radius) => 2 * Math.PI * radius;

  it("fills a ring per unit and shows the time in the middle", () => {
    const widget = load();
    expect(widget.$$(".ring").map((ring) => ring.dataset.unit)).toEqual([
      "hours",
      "minutes",
      "seconds",
    ]);
    // 18:15 is three quarters of the day.
    expect(offset(widget, "hours")).toBeCloseTo(circumference(44) * (1 - 18.25 / 24), 1);
    expect(offset(widget, "seconds")).toBeCloseTo(circumference(26) * 0.5, 1);
    expect(widget.$("#time").textContent).toBe("18:15");
    expect(widget.$("#period").textContent).toBe("");
    expect(widget.$("#clock").getAttribute("aria-label")).toBe("18:15");
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "color-colorful",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("drops the seconds ring and shows the period on a 12-hour clock", () => {
    const widget = load({ settings: { showSeconds: false, clockFormat: "12" } });
    expect(widget.$$(".ring")).toHaveLength(2);
    expect(widget.$("#time").textContent).toBe("6:15");
    expect(widget.$("#period").textContent).toBe("PM");
    expect(offset(widget, "hours")).toBeCloseTo(circumference(44) * (1 - 6.25 / 12), 1);
  });

  it("moves on with the clock", () => {
    const widget = load();
    vi.advanceTimersByTime(30_020);
    expect(widget.$("#time").textContent).toBe("18:16");
    expect(offset(widget, "seconds")).toBeCloseTo(circumference(26), 0);
  });

  it("follows a changed setting", () => {
    const widget = load();
    widget.setSetting("ringColor", "green");
    expect(widget.$("#app").classList.contains("color-green")).toBe(true);
  });
});
