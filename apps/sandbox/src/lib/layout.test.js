import { describe, expect, it } from "vitest";
import { breakpointFor, MEDIA, panelReducer, previewScale } from "./layout.js";

describe("breakpointFor", () => {
  const matcher = (/** @type {string[]} */ matching) => (/** @type {string} */ query) =>
    matching.includes(query);

  it("is a phone when no wider query matches", () => {
    expect(breakpointFor(matcher([]))).toBe("phone");
  });

  it("is a tablet from the tablet width", () => {
    expect(breakpointFor(matcher([MEDIA.tablet]))).toBe("tablet");
  });

  it("is a desktop from the desktop width", () => {
    expect(breakpointFor(matcher([MEDIA.tablet, MEDIA.desktop]))).toBe("desktop");
  });

  it("uses the widths the stylesheet uses", () => {
    expect(MEDIA).toEqual({ tablet: "(min-width: 720px)", desktop: "(min-width: 1100px)" });
  });
});

describe("panelReducer", () => {
  it("opens a closed panel and closes it on a second toggle", () => {
    const open = panelReducer(
      { breakpoint: "phone", panel: null },
      { type: "toggle", panel: "widgets" },
    );
    expect(open).toEqual({ breakpoint: "phone", panel: "widgets" });
    expect(panelReducer(open, { type: "toggle", panel: "widgets" }).panel).toBeNull();
  });

  it("keeps one panel open at a time", () => {
    const state = { breakpoint: "phone", panel: "tools" };
    expect(panelReducer(state, { type: "toggle", panel: "settings" }).panel).toBe("settings");
  });

  it("closes whatever is open", () => {
    expect(
      panelReducer({ breakpoint: "tablet", panel: "widgets" }, { type: "close" }).panel,
    ).toBeNull();
  });

  it.each([
    ["phone", "widgets"],
    ["phone", "settings"],
    ["phone", "tools"],
    ["tablet", "widgets"],
    ["tablet", "tools"],
  ])("lets a %s open %s", (breakpoint, panel) => {
    expect(panelReducer({ breakpoint, panel: null }, { type: "toggle", panel }).panel).toBe(panel);
  });

  it.each([
    ["tablet", "settings"],
    ["desktop", "widgets"],
    ["desktop", "settings"],
    ["desktop", "tools"],
  ])("ignores %s %s, which is always on screen there", (breakpoint, panel) => {
    expect(panelReducer({ breakpoint, panel: null }, { type: "toggle", panel }).panel).toBeNull();
  });

  it("keeps an open panel that still exists at the new breakpoint", () => {
    const state = { breakpoint: "phone", panel: "widgets" };
    expect(panelReducer(state, { type: "breakpoint", breakpoint: "tablet" })).toEqual({
      breakpoint: "tablet",
      panel: "widgets",
    });
  });

  it("closes an open panel the new breakpoint shows inline", () => {
    const state = { breakpoint: "phone", panel: "settings" };
    expect(panelReducer(state, { type: "breakpoint", breakpoint: "tablet" })).toEqual({
      breakpoint: "tablet",
      panel: null,
    });
  });

  it("returns the same state for an unknown action", () => {
    const state = { breakpoint: "phone", panel: null };
    // @ts-expect-error: an action the reducer does not know
    expect(panelReducer(state, { type: "other" })).toBe(state);
  });
});

describe("previewScale", () => {
  it("shows a widget that fits at its real size", () => {
    expect(previewScale(480, 616)).toBe(1);
    expect(previewScale(480, 480)).toBe(1);
  });

  it("scales a wider widget down to the room there is", () => {
    expect(previewScale(480, 328)).toBeCloseTo(0.6833, 4);
  });

  it("does not scale before the room is measured", () => {
    expect(previewScale(480, 0)).toBe(1);
  });
});
