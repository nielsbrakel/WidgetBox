// Locale keys against the code that reads them: no key in locales/en.json that nothing reads, and
// no key the code names that is missing. Static text matching, so a key built at run time counts
// as read when a template literal such as `help.${page}.title` can produce it. The e2e widget
// contract still catches keys a widget reaches but that do not exist.
// The unused-key check is loose: a key also counts as read when what follows `widgets.<id>.` is a
// quoted string anywhere in the app, so a short key such as `widgets.timer.done` passes on any
// "done" (an event name, an id). A green run finds most dead keys, not all of them.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { flatten, homeyApps, readJson } from "./workspace.js";

// Shipped page code, vendored kit included (it reads `language`); not tests, builds or locales.
const sources = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
      return /^(node_modules|\.homeybuild|locales)$/.test(entry.name) ? [] : sources(full);
    return /\.(html|js)$/.test(entry.name) && !entry.name.endsWith(".test.js")
      ? [readFileSync(full, "utf8")]
      : [];
  });

const NAMESPACE = /^(widgets\.[\w-]+|common)\.$/;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Template literals that build a key, as patterns: `tag.${id}` becomes /^tag\.[\w-]+$/. A bare
 * namespace such as `widgets.aquarium.${key}` is a translator, not a key, and would match them all.
 */
const templates = (code) =>
  [...code.matchAll(/`([^`]*\$\{[^`]*)`/g)]
    .map(([, body]) => body.split(/\$\{[^}]*\}/))
    .filter((parts) => parts.join("").match(/[A-Za-z]{2}/))
    .filter((parts) => !(parts.length === 2 && parts[1] === "" && NAMESPACE.test(parts[0])))
    .map((parts) => new RegExp(`^${parts.map(escapeRegExp).join("[\\w-]+")}$`));

/** The key without its `widgets.<id>.` prefix: what a namespaced translator is called with. */
const local = (key) => key.replace(/^widgets\.[\w-]+\./, "");

const apps = homeyApps().map((app) => {
  const code = sources(app.dir).join("\n");
  const keys = flatten(readJson(path.join(app.dir, "locales/en.json"))).map(([key]) => key);
  return { short: app.short, code, keys, patterns: templates(code) };
});

const isRead = ({ code, patterns }, key) =>
  [key, local(key)].some(
    (name) =>
      new RegExp(`["'\`]${escapeRegExp(name)}["'\`]`).test(code) ||
      patterns.some((pattern) => pattern.test(name)),
  );

describe("REQ-PLAT-004 Homey apps: locale keys", () => {
  it.each(apps)("$short reads every key in its locales", (app) => {
    expect(app.keys.filter((key) => !isRead(app, key))).toEqual([]);
  });

  it.each(apps)("$short has every key its code names", (app) => {
    const full = [...app.code.matchAll(/["'`]((?:widgets\.[\w-]+|common)\.[\w.-]+)["'`]/g)];
    // `t("laps")`, `key("sheet.help")`: a translator bound to the widget's namespace.
    const short = [...app.code.matchAll(/\b(?:t|key)\(\s*["']([A-Za-z][\w.]*)["']/g)];
    const missing = [
      ...full.map(([, key]) => key).filter((key) => !app.keys.includes(key)),
      ...short
        .map(([, name]) => name)
        .filter((name) => !/^(widgets|common)\./.test(name))
        .filter((name) => !app.keys.some((key) => key === name || key.endsWith(`.${name}`))),
    ];
    expect([...new Set(missing)]).toEqual([]);
  });

  it("finds a key built from a template", () => {
    // Source text holding a template literal ("$" + "{" keeps it a plain string here).
    const code = "key(`help.$" + "{page}.title`)";
    const app = { code, patterns: templates(code) };
    expect(isRead(app, "widgets.aquarium.help.tank.title")).toBe(true);
    expect(isRead(app, "widgets.aquarium.help.tank.text")).toBe(false);
    expect(isRead({ code: 't("laps")', patterns: [] }, "widgets.stopwatch.laps")).toBe(true);
    expect(isRead({ code: "t(laps)", patterns: [] }, "widgets.stopwatch.laps")).toBe(false);
    expect(templates("Homey.__(`widgets.aquarium.$" + "{key}`)")).toEqual([]);
  });
});
