/**
 * Sandbox backend for the Aquarium widget: the real request handler (the same file the Homey
 * API uses) against localStorage instead of Homey settings, so the sandbox never drifts from
 * production rules. Each debug scenario starts from its own save (aquariumScenarios.js).
 */
// UMD files: the dev server runs them as scripts that set globals, while a production build
// bundles them as CommonJS, so take whichever one the current mode provides. As scripts, the
// server needs the catalog and the engine to have run first.
import "/apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/catalog.js";
import "/apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/engine.js";
import * as serverModule from "/apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/server.js";
import { scenarioSave } from "./aquariumScenarios";

const Server = globalThis.AquaServer ?? serverModule.default;
const STORE_KEY = "aquarium2_sandbox";

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
  } catch {
    // Not JSON: as if nothing were stored.
  }
}

function write(scenario, save) {
  localStorage.setItem(STORE_KEY, JSON.stringify({ scenario, save }));
}

/**
 * The game's settings store (`homey.settings` on a Homey), kept in localStorage. Only used after
 * handleAquariumApi stored the scenario, so there is always something to read.
 */
const store = {
  get: (key) => (key === STORE_KEY ? read().save : null),
  set: (key, value) => {
    if (key === STORE_KEY) write(read().scenario, value);
  },
  unset: () => {},
};

/**
 * Answers the aquarium's API call in a debug scenario. A scenario other than the stored one
 * starts from its own save; the same scenario keeps its progress, so React re-renders and page
 * reloads don't wipe it.
 */
export function handleAquariumApi(method, body, scenarioId) {
  if (read()?.scenario !== scenarioId) write(scenarioId, scenarioSave(scenarioId, Date.now()));
  const query = { widgetId: "sandbox" };
  const now = Date.now();
  return method === "GET"
    ? Server.getState(store, query, now)
    : Server.doAction(store, query, body, now);
}
