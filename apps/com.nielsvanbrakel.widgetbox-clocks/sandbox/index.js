// The clocks in the sandbox (@homey-widgets/sandbox). The timer and stopwatch keep their state
// through the app's /state endpoint; here it lives in localStorage, per widget type and instance
// like the `<prefix>_<instanceId>` settings keys on a real Homey. Mirrors lib/widgetState.js:
// both reads and writes return the stored state plus Homey's clock. Development only:
// .homeyignore keeps sandbox/ out of the app.

/**
 * @param {{ widgetId: string, method: string, endpoint: string, body: Record<string, unknown> }} call
 */
export function stateApi({ widgetId, method, endpoint, body }) {
  const instanceId = new URLSearchParams(endpoint.split("?")[1]).get("widgetId");
  const key = `mock_state_${widgetId}_${instanceId}`;
  if (method === "PUT") {
    const state = { ...body, updatedAt: Date.now() };
    localStorage.setItem(key, JSON.stringify(state));
    return { ...state, serverNow: Date.now() };
  }
  if (method === "GET") {
    const data = localStorage.getItem(key);
    return data ? { ...JSON.parse(data), serverNow: Date.now() } : null;
  }
  if (method === "DELETE") localStorage.removeItem(key);
  return null;
}

export default {
  scenarios: {},

  /** @param {{ widgetId: string, method: string, endpoint: string, body: any }} call */
  api(call) {
    return call.endpoint.startsWith("/state") ? stateApi(call) : undefined;
  },
};
