import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { breakpointFor, MEDIA, panelReducer, previewScale } from "./layout.js";

/** Every width condition in the stylesheet's `@media` rules, such as `(width < 720px)`. */
function stylesheetWidths() {
  const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");
  const preludes = [...css.matchAll(/@media([^{]+)\{/g)].map((match) => match[1]);
  return new Set(preludes.flatMap((prelude) => prelude.match(/\([^()]*width[^()]*\)/g) ?? []));
}

describe("REQ-SBX-006 breakpointFor", () => {
  const matcher = (/** @type {string[]} */ matching) => (/** @type {string} */ query) =>
    matching.includes(query);

  it("is a phone below the tablet width", () => {
    expect(breakpointFor(matcher([MEDIA.phone, MEDIA.compact]))).toBe("phone");
  });

  it("is a tablet from the tablet width", () => {
    expect(breakpointFor(matcher([MEDIA.tablet, MEDIA.compact]))).toBe("tablet");
  });

  it("is a desktop from the desktop width", () => {
    expect(breakpointFor(matcher([MEDIA.desktop]))).toBe("desktop");
  });

  it("is the single source of the stylesheet's layout widths", () => {
    // The desktop is the stylesheet's base, outside any @media rule.
    const { desktop: _base, ...overrides } = MEDIA;
    expect(stylesheetWidths()).toEqual(new Set(Object.values(overrides)));
  });
});

describe("REQ-SBX-006 panelReducer", () => {
  const closed = (/** @type {any} */ breakpoint) => ({ breakpoint, panel: null, tools: false });

  it("opens a closed panel and closes it on a second toggle", () => {
    const open = panelReducer(closed("phone"), { type: "toggle", panel: "widgets" });
    expect(open).toEqual({ breakpoint: "phone", panel: "widgets", tools: false });
    expect(panelReducer(open, { type: "toggle", panel: "widgets" }).panel).toBeNull();
  });

  it("keeps one of the widget list and the settings open at a time", () => {
    const state = { ...closed("phone"), panel: "widgets" };
    expect(panelReducer(state, { type: "toggle", panel: "settings" }).panel).toBe("settings");
  });

  it("opens and closes the toolbar's overflow without touching the open settings", () => {
    const editing = { ...closed("phone"), panel: "settings" };
    const tools = panelReducer(editing, { type: "toggle", panel: "tools" });
    expect(tools).toEqual({ breakpoint: "phone", panel: "settings", tools: true });
    expect(panelReducer(tools, { type: "toggle", panel: "tools" })).toEqual(editing);
    expect(panelReducer(tools, { type: "close", panel: "tools" })).toEqual(editing);
  });

  it("folds the overflow away when a panel opens or closes", () => {
    const tools = { ...closed("phone"), tools: true };
    expect(panelReducer(tools, { type: "toggle", panel: "widgets" })).toEqual({
      breakpoint: "phone",
      panel: "widgets",
      tools: false,
    });
    const both = { ...tools, panel: "settings" };
    expect(panelReducer(both, { type: "toggle", panel: "settings" }).tools).toBe(false);
  });

  it("closes only the panel it names", () => {
    const state = { breakpoint: "phone", panel: "settings", tools: true };
    expect(panelReducer(state, { type: "close", panel: "settings" })).toEqual({
      ...state,
      panel: null,
    });
    expect(panelReducer(state, { type: "close", panel: "widgets" })).toBe(state);
  });

  it.each([
    ["phone", "widgets"],
    ["phone", "settings"],
    ["tablet", "widgets"],
  ])("lets a %s open %s", (breakpoint, panel) => {
    expect(panelReducer(closed(breakpoint), { type: "toggle", panel }).panel).toBe(panel);
  });

  it.each(["phone", "tablet"])("lets a %s open the toolbar's overflow", (breakpoint) => {
    expect(panelReducer(closed(breakpoint), { type: "toggle", panel: "tools" }).tools).toBe(true);
  });

  it.each([
    ["tablet", "settings"],
    ["desktop", "widgets"],
    ["desktop", "settings"],
  ])("ignores %s %s, which is always on screen there", (breakpoint, panel) => {
    expect(panelReducer(closed(breakpoint), { type: "toggle", panel }).panel).toBeNull();
  });

  it("ignores the overflow on a desktop, where the toolbar shows every control", () => {
    expect(panelReducer(closed("desktop"), { type: "toggle", panel: "tools" }).tools).toBe(false);
  });

  it("keeps an open panel and overflow that still exist at the new breakpoint", () => {
    const state = { breakpoint: "phone", panel: "widgets", tools: true };
    expect(panelReducer(state, { type: "breakpoint", breakpoint: "tablet" })).toEqual({
      breakpoint: "tablet",
      panel: "widgets",
      tools: true,
    });
  });

  it("closes what the new breakpoint shows inline", () => {
    expect(
      panelReducer(
        { ...closed("phone"), panel: "settings" },
        { type: "breakpoint", breakpoint: "tablet" },
      ),
    ).toEqual(closed("tablet"));
    expect(
      panelReducer(
        { ...closed("tablet"), tools: true },
        { type: "breakpoint", breakpoint: "desktop" },
      ),
    ).toEqual(closed("desktop"));
  });

  it("returns the same state for an unknown action", () => {
    const state = closed("phone");
    // @ts-expect-error: an action the reducer does not know
    expect(panelReducer(state, { type: "other" })).toBe(state);
  });
});

describe("REQ-SBX-006 previewScale", () => {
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
