// What the sandbox shows and where: the apps to pick from, each app's widgets grouped by the
// categories of its `<app>/sandbox/categories.json`, and the view in the URL. Nothing
// here knows a particular app, so regrouping widgets into other apps needs no sandbox change.

/** The group that holds the widgets no category names. */
export const OTHER = "other";

/**
 * A text in the language, else English, else any language; a plain string as it is.
 * @param {string | Record<string, string> | undefined} text
 * @param {string} language
 */
export function textIn(text, language) {
  if (typeof text === "string") return text;
  if (!text) return "";
  return text[language] ?? text.en ?? Object.values(text)[0] ?? "";
}

/**
 * @typedef {{ id: string, label: string | Record<string, string>, widgets: string[] }} Category
 * @typedef {{ id: string, app: string }} Widget
 */

/**
 * An app's widgets in groups, in the order of its categories and of each category's widgets.
 * Widgets no category names come last, under "Other" (or "Widgets" when the app has no
 * categories). Empty groups are left out.
 * @template {Widget} W
 * @param {W[]} widgets the app's widgets
 * @param {Category[] | undefined} categories
 * @param {string} language
 * @returns {{ id: string, label: string, widgets: W[] }[]}
 */
export function categorize(widgets, categories = [], language = "en") {
  const byId = new Map(widgets.map((widget) => [widget.id, widget]));
  const placed = new Set();
  const groups = categories.map((category) => {
    const members = category.widgets.filter((id) => byId.has(id) && !placed.has(id));
    for (const id of members) placed.add(id);
    return {
      id: category.id,
      label: textIn(category.label, language),
      widgets: members.map((id) => /** @type {W} */ (byId.get(id))),
    };
  });
  const rest = widgets.filter((widget) => !placed.has(widget.id));
  groups.push({ id: OTHER, label: categories.length ? "Other" : "Widgets", widgets: rest });
  return groups.filter((group) => group.widgets.length > 0);
}

/**
 * What is wrong with a plugin's categories: a category without an id, label or widget list, an
 * id used twice, an unknown widget, or a widget in two categories or in none. Empty when all is
 * well; meant for a unit test of the repository.
 * @param {unknown} categories
 * @param {string[]} widgetIds the ids of the app's widgets
 * @returns {string[]}
 */
export function categoryProblems(categories, widgetIds) {
  if (categories === undefined) return [];
  if (!Array.isArray(categories)) return ["categories must be a list"];
  const problems = [];
  const ids = new Set();
  categories.forEach((category, index) => {
    const name = category.id || `category ${index + 1}`;
    if (!category.id) problems.push(`${name}: id missing`);
    else if (ids.has(category.id)) problems.push(`${name}: id used twice`);
    ids.add(category.id);
    if (!/\S/.test(textIn(category.label, "en"))) problems.push(`${name}: label missing`);
    if (!Array.isArray(category.widgets)) problems.push(`${name}: widgets missing`);
  });
  const seen = new Set();
  for (const category of categories) {
    for (const id of Array.isArray(category.widgets) ? category.widgets : []) {
      if (!widgetIds.includes(id)) problems.push(`${category.id}: no such widget ${id}`);
      else if (seen.has(id)) problems.push(`${id}: in more than one category`);
      seen.add(id);
    }
  }
  for (const id of widgetIds) if (!seen.has(id)) problems.push(`${id}: in no category`);
  return problems;
}

/**
 * The view the URL asks for: `?widget=` opens that widget (in the app `?app=` names when two
 * apps have a widget with that id), `?app=` opens that app at its first widget, and anything
 * else shows the app picker, unless there is only one app.
 * @template {Widget} W
 * @param {URLSearchParams} params
 * @param {{ app: string }[]} apps
 * @param {W[]} registry
 * @param {(app: string) => W | undefined} firstWidgetOf
 * @returns {{ app: string | null, widget: W | null }}
 */
export function resolveView(params, apps, registry, firstWidgetOf) {
  const appId = params.get("app");
  const widgetId = params.get("widget");
  const widget =
    registry.find((entry) => entry.id === widgetId && entry.app === appId) ??
    registry.find((entry) => entry.id === widgetId);
  if (widget) return { app: widget.app, widget };
  const app = apps.find((entry) => entry.app === appId) ?? (apps.length === 1 ? apps[0] : null);
  const first = app ? firstWidgetOf(app.app) : undefined;
  return app && first ? { app: app.app, widget: first } : { app: null, widget: null };
}

/**
 * The query string of a view.
 * @param {{ app: string | null, widget: Widget | null, language: string }} view
 */
export function viewSearch({ app, widget, language }) {
  const params = new URLSearchParams();
  if (app) params.set("app", app);
  if (widget) params.set("widget", widget.id);
  params.set("lang", language);
  return `?${params}`;
}
