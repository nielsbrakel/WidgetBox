import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-CLK-008 REQ-PLAT-007 word clock sentence widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 14, 9, 10));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  const highlighted = ({ $$ }) => $$(".highlight").map((word) => word.textContent);

  it("writes the time as a sentence with the time words highlighted", () => {
    const widget = load();
    expect(widget.$("#time-text").textContent).toBe("It is ten past two");
    expect(highlighted(widget)).toEqual(["ten", "two"]);
    expect(widget.$$(".muted").map((word) => word.textContent)).toEqual(["It is", "past"]);
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "weight-normal",
      "color-default",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("moves on to the next five minutes", () => {
    const widget = load();
    vi.advanceTimersByTime(4 * 60000);
    expect(highlighted(widget)).toEqual(["quarter", "two"]);
  });

  it("follows the Homey's language and the language setting", () => {
    const widget = load({ language: "nl" });
    expect(widget.document.documentElement.lang).toBe("nl");
    expect(highlighted(widget)).toEqual(["tien", "twee"]);
    widget.setSetting("language", "en");
    expect(widget.document.documentElement.lang).toBe("en");
  });
});
