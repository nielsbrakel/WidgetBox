import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-CLK-003 REQ-CLK-008 REQ-PLAT-007 word clock grid widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 14, 9, 10));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  const lit = ({ $$ }) =>
    $$(".cell.active")
      .map((cell) => cell.textContent)
      .join("");

  it("lights the words for the time and speaks them", () => {
    const widget = load();
    expect(widget.$$(".cell")).toHaveLength(100);
    expect(lit(widget)).toBe("ITISTENPASTTWO");
    expect(widget.$("#spoken-time").textContent).toBe("it is ten past two");
    expect(widget.document.documentElement.lang).toBe("en");
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "color-default",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("moves on to the next five minutes", () => {
    const widget = load();
    vi.advanceTimersByTime(4 * 60000);
    expect(widget.$("#spoken-time").textContent).toBe("it is quarter past two");
  });

  it("follows the Homey's language and the language setting", () => {
    const widget = load({ language: "nl" });
    expect(widget.document.documentElement.lang).toBe("nl");
    expect(widget.$("#spoken-time").textContent).toBe("het is tien over twee");
    widget.setSetting("language", "en");
    expect(widget.$("#spoken-time").textContent).toBe("it is ten past two");
    expect(lit(widget)).toBe("ITISTENPASTTWO");
    expect(widget.document.documentElement.lang).toBe("en");
  });
});
