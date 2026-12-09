import { useCallback, useEffect, useReducer } from "react";
import { breakpointFor, MEDIA, panelReducer } from "./lib/layout";

const currentBreakpoint = () => breakpointFor((query) => window.matchMedia(query).matches);

/**
 * The editor's layout state: the breakpoint (from the same media queries as index.css) and the
 * panels (widget list or settings, and the toolbar's overflow) open on a phone or tablet.
 */
export default function useLayout() {
  const [state, dispatch] = useReducer(panelReducer, null, () => ({
    breakpoint: currentBreakpoint(),
    panel: null,
    tools: false,
  }));

  useEffect(() => {
    const queries = Object.values(MEDIA).map((query) => window.matchMedia(query));
    const update = () => dispatch({ type: "breakpoint", breakpoint: currentBreakpoint() });
    for (const query of queries) query.addEventListener("change", update);
    return () => {
      for (const query of queries) query.removeEventListener("change", update);
    };
  }, []);

  const toggle = useCallback((panel) => dispatch({ type: "toggle", panel }), []);
  const close = useCallback((panel) => dispatch({ type: "close", panel }), []);

  return { ...state, toggle, close };
}
