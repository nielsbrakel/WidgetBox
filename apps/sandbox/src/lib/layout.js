// Layout rules of the sandbox editor. The stylesheet (index.css) switches layouts at the same
// widths: phone below 720 px, tablet from 720 px, desktop from 1100 px.

/** @typedef {"phone" | "tablet" | "desktop"} Breakpoint */
/** @typedef {"widgets" | "settings" | "tools"} Panel */
/** @typedef {{ breakpoint: Breakpoint, panel: Panel | null }} LayoutState */
/**
 * @typedef {{ type: "toggle", panel: Panel }
 *   | { type: "close" }
 *   | { type: "breakpoint", breakpoint: Breakpoint }} LayoutAction
 */

export const MEDIA = { tablet: "(min-width: 720px)", desktop: "(min-width: 1100px)" };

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
 * One panel is open at a time; a panel the breakpoint shows inline is never "open".
 * @param {LayoutState} state
 * @param {LayoutAction} action
 * @returns {LayoutState}
 */
export function panelReducer(state, action) {
  switch (action.type) {
    case "toggle": {
      if (!PANELS[state.breakpoint].includes(action.panel)) return { ...state, panel: null };
      return { ...state, panel: state.panel === action.panel ? null : action.panel };
    }
    case "close":
      return { ...state, panel: null };
    case "breakpoint": {
      const panel =
        state.panel && PANELS[action.breakpoint].includes(state.panel) ? state.panel : null;
      return { breakpoint: action.breakpoint, panel };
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
