// Debug scenarios come from each app's sandbox plugin (`<app>/sandbox/index.js`, see MockHomey.js).
export const DEFAULT_SCENARIO = "default";

const TYPES = ["mock", "error", "real"];

/**
 * What is wrong with a plugin's scenarios: unknown widget ids, a first scenario that is not the
 * default mock, or a scenario without a label or with an unknown type. Empty when all is well.
 * @param {Record<string, Record<string, { label?: string, type?: string }>>} scenarios
 * @param {string[]} widgetIds the ids of the app's widgets
 * @returns {string[]}
 */
export function scenarioProblems(scenarios, widgetIds) {
  return Object.entries(scenarios).flatMap(([widgetId, byId]) => {
    if (!widgetIds.includes(widgetId)) return [`${widgetId}: no such widget`];
    const problems = [];
    const ids = Object.keys(byId);
    if (ids[0] !== DEFAULT_SCENARIO || byId[DEFAULT_SCENARIO].type !== "mock") {
      problems.push(`${widgetId}: the first scenario must be "${DEFAULT_SCENARIO}", of type mock`);
    }
    for (const [id, scenario] of Object.entries(byId)) {
      if (!/\S/.test(scenario.label ?? "")) problems.push(`${widgetId}.${id}: no label`);
      if (!TYPES.includes(scenario.type ?? "")) problems.push(`${widgetId}.${id}: unknown type`);
    }
    return problems;
  });
}
