import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-CLK-001 REQ-CLK-003 REQ-CLK-006 REQ-PLAT-007 REQ-PLAT-009 flip clock widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 22, 15, 10));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  const cardTexts = ({ $$ }) =>
    $$(".card > .top:not(.flap) > span").map((span) => span.textContent);

  it("shows hours and minutes on cards and the time as its label", () => {
    const widget = load();
    expect(cardTexts(widget)).toEqual(["2", "2", "1", "5"]);
    expect(widget.$("#flip-clock").getAttribute("aria-label")).toBe("22:15");
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "color-default",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("adds seconds and the period on a 12-hour clock", () => {
    const widget = load({ settings: { clockFormat: "12", showSeconds: true } });
    expect(cardTexts(widget)).toEqual(["1", "0", "1", "5", "1", "0", "PM"]);
    expect(widget.$("#seconds-group")).not.toBeNull();
    expect(widget.$(".period-sizer").textContent).toBe("AM");
  });

  it("flips a card with two flaps when the digit changes", () => {
    const widget = load();
    vi.advanceTimersByTime(60000);
    expect(cardTexts(widget)).toEqual(["2", "2", "1", "6"]);
    expect(widget.$$(".flap")).toHaveLength(2);
    expect(widget.$("#flip-clock").getAttribute("aria-label")).toBe("22:16");
  });

  it("removes the flaps when their animation ends, or when the card flips again", () => {
    const widget = load({ settings: { showSeconds: true } });
    // The ticker runs just after each second boundary.
    vi.advanceTimersByTime(1020);
    expect(widget.$$("#seconds-group .flap")).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    expect(widget.$$("#seconds-group .flap")).toHaveLength(2);
    widget.$("#seconds-group .bottom.flap").dispatchEvent(new widget.window.Event("animationend"));
    expect(widget.$$(".flap")).toHaveLength(0);
    expect(cardTexts(widget).slice(-2)).toEqual(["1", "2"]);
  });

  it("updates its label when the page wakes in the same minute of another hour", () => {
    const widget = load();
    // The screen slept for exactly an hour: same minute, no timers fired.
    vi.setSystemTime(new Date(2026, 9, 2, 23, 15, 10));
    widget.document.dispatchEvent(new widget.window.Event("visibilitychange"));
    expect(cardTexts(widget).slice(0, 2)).toEqual(["2", "3"]);
    expect(widget.$("#flip-clock").getAttribute("aria-label")).toBe("23:15");
  });

  it("changes the digits without flaps when motion is reduced", () => {
    const widget = load({ reducedMotion: true });
    vi.advanceTimersByTime(60000);
    expect(cardTexts(widget)[3]).toBe("6");
    expect(widget.$$(".flap")).toHaveLength(0);
  });

  it("rebuilds for a changed setting", () => {
    const widget = load();
    widget.setSetting("showColons", false);
    expect(widget.$("#app").classList.contains("hide-colons")).toBe(true);
    widget.setSetting("clockFormat", "12");
    expect(cardTexts(widget).at(-1)).toBe("PM");
  });

  it("reads the time in Dutch", () => {
    const widget = load({ language: "nl", settings: { clockFormat: "12" } });
    expect(widget.document.documentElement.lang).toBe("nl");
    expect(cardTexts(widget).at(-1)).toBe("PM");
  });
});
