// Layout rules of the sandbox editor: phone below 720 px, tablet from 720 px, desktop from
// 1100 px. The stylesheet (index.css) switches layouts with the same media queries.

/** @typedef {"phone" | "tablet" | "desktop"} Breakpoint */
/** @typedef {"widgets" | "settings" | "tools"} Panel */
/**
 * `panel` is the widget list or the settings, one at a time; `tools` is the toolbar's overflow,
 * which opens beside the settings so a width, theme or language can change while editing.
 * @typedef {{ breakpoint: Breakpoint, panel: "widgets" | "settings" | null, tools: boolean }} LayoutState
 */
/**
 * @typedef {{ type: "toggle", panel: Panel }
 *   | { type: "close", panel: Panel }
 *   | { type: "breakpoint", breakpoint: Breakpoint }} LayoutAction
 */

/**
 * The layout widths, used as they are by the `@media` rules of index.css (a unit test holds the
 * stylesheet to them). `compact` is the phone and the tablet together.
 */
export const MEDIA = {
  phone: "(width < 720px)",
  tablet: "(720px <= width < 1100px)",
  desktop: "(width >= 1100px)",
  compact: "(width < 1100px)",
};

/**
 * Panels that open on demand at each breakpoint; anything else is always on screen there.
 * @type {Record<Breakpoint, Panel[]>}
 */
const PANELS = {
  phone: ["widgets", "settings", "tools"],
  tablet: ["widgets", "tools"],
  desktop: [],
};

/**
 * @param {(query: string) => boolean} matches `window.matchMedia(query).matches` in the browser
 * @returns {Breakpoint}
 */
export function breakpointFor(matches) {
  if (matches(MEDIA.desktop)) return "desktop";
  return matches(MEDIA.tablet) ? "tablet" : "phone";
}

/**
 * Opens and closes the editor's panels; a panel the breakpoint shows inline is never "open".
 * @param {LayoutState} state
 * @param {LayoutAction} action
 * @returns {LayoutState}
 */
export function panelReducer(state, action) {
  switch (action.type) {
    case "toggle": {
      const allowed = PANELS[state.breakpoint].includes(action.panel);
      if (action.panel === "tools") return { ...state, tools: allowed && !state.tools };
      const panel = allowed && state.panel !== action.panel ? action.panel : null;
      return { ...state, panel, tools: false };
    }
    case "close": {
      if (action.panel === "tools") return { ...state, tools: false };
      return state.panel === action.panel ? { ...state, panel: null } : state;
    }
    case "breakpoint": {
      const allowed = PANELS[action.breakpoint];
      const panel = state.panel && allowed.includes(state.panel) ? state.panel : null;
      return {
        breakpoint: action.breakpoint,
        panel,
        tools: state.tools && allowed.includes("tools"),
      };
    }
    default:
      return state;
  }
}

/**
 * How far to shrink a preview of a real widget width to fit the room beside it.
 * @param {number} width the widget width chosen in the toolbar, in CSS pixels
 * @param {number} available the measured room, 0 before the first measurement
 */
export function previewScale(width, available) {
  return available > 0 ? Math.min(1, available / width) : 1;
}
