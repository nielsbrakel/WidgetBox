// Checks that `homey app validate` does not do: it never looks inside widgets, versions or
// translations. Everything here runs offline in milliseconds.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { planRelease } from "@homey-widgets/release/release-plan";
import { main as syncVersions } from "@homey-widgets/release/sync-homey-versions";
import { describe, expect, it } from "vitest";
import { BRAND } from "../../design/store-images/brand.mjs";
import { allWidgets, CONFIG, flatten, homeyApps, imageSize, ROOT, readJson } from "./workspace.js";

const require = createRequire(import.meta.url);
const LANGUAGES = CONFIG.languages;

const apps = homeyApps();
const widgets = allWidgets();

const isTranslated = (text) =>
  LANGUAGES.every((lang) => typeof text?.[lang] === "string" && text[lang].trim() !== "");

describe("REQ-REL-001 Homey apps: versions and changelogs", () => {
  it.each(apps)("$short has one version in package.json, compose and app.json", (app) => {
    expect(app.compose.version).toBe(app.pkg.version);
    expect(app.manifest.version).toBe(app.pkg.version);
  });

  it.each(apps)("$short has an en and nl changelog entry for its version", (app) => {
    const changelog = readJson(path.join(app.dir, ".homeychangelog.json"));
    const entry = changelog[app.pkg.version];
    expect(isTranslated(entry), `.homeychangelog.json["${app.pkg.version}"]`).toBe(true);
  });

  it.each(apps)("$short changelog entries are plain store text", (app) => {
    const changelog = readJson(path.join(app.dir, ".homeychangelog.json"));
    for (const [version, entry] of Object.entries(changelog)) {
      for (const lang of LANGUAGES) {
        const text = entry[lang] ?? "";
        expect(text.length, `${version}.${lang} length`).toBeLessThanOrEqual(400);
        expect(text, `${version}.${lang} has markdown or a link`).not.toMatch(/[*_`#[\]]|https?:/);
      }
    }
  });
});

describe("REQ-PLAT-014 Homey apps: packaging", () => {
  it.each(apps)("$short has no runtime dependencies", (app) => {
    // `homey app build` copies production dependencies with `npm ls`, which breaks on pnpm's
    // symlinked node_modules. Apps must stay dependency-free (docs/decisions.md D-003).
    expect(app.pkg.dependencies ?? {}).toEqual({});
  });

  it("every app has the same .homeyignore", () => {
    const [first, ...rest] = apps.map((app) =>
      readFileSync(path.join(app.dir, ".homeyignore"), "utf8"),
    );
    for (const other of rest) expect(other).toBe(first);
  });

  it.each(apps)(
    "$short compose file declares no widgets (they come from widget.compose.json)",
    (app) => {
      expect(app.compose.widgets).toBeUndefined();
    },
  );
});

describe("REQ-REL-003 Homey apps: store listing", () => {
  it.each(apps)("$short name, description and tags are in en and nl", (app) => {
    expect(isTranslated(app.compose.name)).toBe(true);
    expect(isTranslated(app.compose.description)).toBe(true);
    for (const lang of LANGUAGES) expect(app.compose.tags?.[lang]?.length).toBeGreaterThan(0);
  });

  it.each(apps)("$short has README.txt and README.nl.txt", (app) => {
    for (const file of ["README.txt", "README.nl.txt"]) {
      const text = readFileSync(path.join(app.dir, file), "utf8").trim();
      expect(text.length, file).toBeGreaterThan(40);
    }
  });

  it.each(apps)("$short has an icon and store images at the sizes Homey asks for", (app) => {
    expect(existsSync(path.join(app.dir, "assets/icon.svg"))).toBe(true);
    const sizes = { small: [250, 175], large: [500, 350], xlarge: [1000, 700] };
    for (const [name, [width, height]] of Object.entries(sizes)) {
      const file = path.join(app.dir, app.compose.images[name]);
      expect(imageSize(file), name).toMatchObject({ width, height });
    }
  });

  it.each(apps)("$short brand color matches design/store-images/brand.mjs", (app) => {
    expect(BRAND[app.id]?.color).toBe(app.compose.brandColor);
  });

  it.each(apps)("$short brand color is a hex color with 4.5:1 contrast to white", (app) => {
    const hex = app.compose.brandColor;
    expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
    const channel = (offset) => {
      const c = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
    expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("REQ-PLAT-004 Homey apps: translations", () => {
  it.each(apps)("$short locale files have the same non-empty keys", (app) => {
    const keys = LANGUAGES.map((lang) => {
      const file = path.join(app.dir, "locales", `${lang}.json`);
      const entries = flatten(readJson(file));
      for (const [key, value] of entries) expect(value, `${lang}: ${key}`).not.toBe("");
      return entries.map(([key]) => key).sort();
    });
    expect(keys[1]).toEqual(keys[0]);
  });
});

describe("REQ-REL-003 Widgets: files", () => {
  it.each(widgets)("$app.short/$id has public/index.html", (widget) => {
    expect(existsSync(path.join(widget.dir, "public/index.html"))).toBe(true);
  });

  it.each(widgets)("$app.short/$id has 1024x1024 PNG previews for light and dark", (widget) => {
    for (const theme of ["light", "dark"]) {
      const file = path.join(widget.dir, `preview-${theme}.png`);
      expect(imageSize(file), file).toEqual({ type: "png", width: 1024, height: 1024 });
    }
  });
});

describe("REQ-PLAT-004 Widgets: settings", () => {
  it.each(widgets)("$app.short/$id name and description are in en and nl", (widget) => {
    expect(isTranslated(widget.compose.name)).toBe(true);
    expect(isTranslated(widget.compose.description)).toBe(true);
  });

  it.each(widgets)("$app.short/$id settings are translated and consistent", (widget) => {
    const settings = widget.compose.settings ?? [];
    const ids = settings.map((setting) => setting.id);
    expect(new Set(ids).size, "unique setting ids").toBe(ids.length);

    for (const setting of settings) {
      const where = `${widget.id}.${setting.id}`;
      expect(setting.id, `${where} is camelCase`).toMatch(/^[a-z][a-zA-Z0-9]*$/);
      expect(isTranslated(setting.label), `${where} label`).toBe(true);
      if (setting.hint) expect(isTranslated(setting.hint), `${where} hint`).toBe(true);
      // A text or number field does not explain itself: say what goes in it.
      if (["text", "number"].includes(setting.type)) {
        expect(isTranslated(setting.hint), `${where} needs a hint`).toBe(true);
      }

      if (setting.type === "dropdown") {
        const values = setting.values.map((option) => option.id);
        expect(values, `${where} default`).toContain(setting.value);
        for (const option of setting.values) {
          expect(isTranslated(option.label), `${where}.${option.id} label`).toBe(true);
        }
      }
      if (setting.type === "number") {
        if (setting.min !== undefined) {
          expect(setting.value, `${where} >= min`).toBeGreaterThanOrEqual(setting.min);
        }
        if (setting.max !== undefined) {
          expect(setting.value, `${where} <= max`).toBeLessThanOrEqual(setting.max);
        }
      }
    }
  });
});

// Settings every widget that has them shares: same id, label and options (D-010). The default
// value may differ per widget.
const SHARED_SETTINGS = ["size", "color", "horizontalAlignment", "fontWeight", "clockFormat"];

describe("REQ-PLAT-006 Widgets: shared settings", () => {
  it.each(SHARED_SETTINGS)("%s has the same label and options in every widget", (id) => {
    const shapes = widgets.flatMap((widget) =>
      (widget.compose.settings ?? [])
        .filter((setting) => setting.id === id)
        .map(({ type, label, values }) => ({ widget: widget.id, shape: { type, label, values } })),
    );
    expect(shapes.length, `${id} is used`).toBeGreaterThan(1);
    for (const { widget, shape } of shapes) expect(shape, widget).toEqual(shapes[0].shape);
  });
});

// Words that keep their capital in a sentence-case label: names, acronyms and date examples.
const PROPER =
  /^(YouTube\S*|Homey\S*|[A-Z0-9/]+|Noord-Amerika|North|America|Wednesday|Wed|January|Jan)$/;
const BRANDS = /youtube|buienradar|windy/i;

describe("REQ-PLAT-005 REQ-REL-003 Widgets: names and labels", () => {
  const texts = widgets.flatMap((widget) => [
    { where: `${widget.id} name`, text: widget.compose.name },
    ...(widget.compose.settings ?? []).flatMap((setting) => [
      { where: `${widget.id}.${setting.id}`, text: setting.label },
      ...(setting.values ?? []).map((option) => ({
        where: `${widget.id}.${setting.id}.${option.id}`,
        text: option.label,
      })),
    ]),
  ]);

  it.each(texts)("$where is in sentence case", ({ text }) => {
    for (const lang of LANGUAGES) {
      const [, ...rest] = text[lang].split(/[\s(),]+/).filter(Boolean);
      const capitalised = rest.filter((word) => /^[A-Z]/.test(word) && !PROPER.test(word));
      expect(capitalised, `${lang}: ${text[lang]}`).toEqual([]);
    }
  });

  const names = [
    ...apps.map((app) => ({ where: app.short, name: app.compose.name })),
    ...widgets.map((widget) => ({ where: widget.id, name: widget.compose.name })),
  ];

  it.each(names)("$where has no third-party brand in its name (D-002)", ({ name }) => {
    for (const lang of LANGUAGES) expect(name[lang]).not.toMatch(BRANDS);
  });

  it.each(apps)("$short has no Homey or Athom in its name", (app) => {
    for (const lang of LANGUAGES) expect(app.compose.name[lang]).not.toMatch(/homey|athom/i);
  });
});

describe("Widgets: API", () => {
  // Loaded while the tests are collected, not inside one: mutation testing then counts the
  // modules' top-level code as loading, not as something this key check should notice.
  const exported = new Map(
    widgets
      .filter((widget) => existsSync(path.join(widget.dir, "api.js")))
      .map((widget) => [widget, Object.keys(require(path.join(widget.dir, "api.js"))).sort()]),
  );

  it.each(widgets)("$app.short/$id api.js exports exactly the compose api keys", (widget) => {
    const apiFile = path.join(widget.dir, "api.js");
    const declared = Object.keys(widget.compose.api ?? {}).sort();
    if (declared.length === 0) {
      expect(existsSync(apiFile), "api.js without an api block").toBe(false);
      return;
    }
    expect(statSync(apiFile).isFile()).toBe(true);
    expect(exported.get(widget)).toEqual(declared);
  });
});

describe("Repository", () => {
  it("the CI Playwright container matches @playwright/test", () => {
    const ci = readFileSync(path.join(ROOT, ".github/workflows/ci.yml"), "utf8");
    const pkg = readJson(path.join(ROOT, "package.json"));
    const version = pkg.devDependencies["@playwright/test"];
    const images = [...ci.matchAll(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/g)].map((m) => m[1]);
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image).toBe(version);
  });

  // ci-ok and security-ok are the required checks: a job missing from their `needs` can fail
  // without blocking a merge.
  it.each([
    ["ci.yml", "ci-ok"],
    ["security.yml", "security-ok"],
  ])("%s: %s needs every other job", (file, aggregate) => {
    const workflow = readFileSync(path.join(ROOT, ".github/workflows", file), "utf8");
    const jobs = [...workflow.split(/^jobs:$/m)[1].matchAll(/^ {2}([\w-]+):$/gm)].map((m) => m[1]);
    const needs = workflow
      .match(new RegExp(`^ {2}${aggregate}:$[\\s\\S]*?^ {4}needs: \\[([^\\]]*)\\]`, "m"))[1]
      .split(",")
      .map((job) => job.trim());
    expect(jobs).toContain(aggregate);
    expect(needs.sort()).toEqual(jobs.filter((job) => job !== aggregate).sort());
  });

  it("the release workflow publishes with the Homey CLI version from the lockfile", () => {
    const release = readFileSync(path.join(ROOT, ".github/workflows/release.yml"), "utf8");
    const pkg = readJson(path.join(ROOT, "package.json"));
    const pinned = [...release.matchAll(/homey@(\d[\w.-]*)/g)].map((m) => m[1]);
    expect(pinned.length).toBeGreaterThan(0);
    for (const version of pinned) expect(version).toBe(pkg.devDependencies.homey);
  });

  it("the release workflow finds the folder of every app the release plan can emit", () => {
    const release = readFileSync(path.join(ROOT, ".github/workflows/release.yml"), "utf8");
    // Not every app id starts with "widgetbox-" (the aquarium), so paths come from the id.
    expect(release).not.toMatch(/widgetbox-\$/);
    expect(release).toMatch(/working-directory: apps\/\$\{\{ matrix\.app\.id \}\}/);
    expect(release).toContain('pnpm --filter "./apps/$APP_ID"');

    const options = release
      .match(/options: \[([^\]]*)\]/)[1]
      .split(",")
      .map((o) => o.trim());
    expect(options.sort()).toEqual(apps.map((app) => app.short).sort());
    const all = apps.map((app) => ({ id: app.pkg.name, version: app.pkg.version }));
    for (const option of options) {
      const [entry] = planRelease({
        apps: all,
        dispatchApp: option,
        stripPrefixes: CONFIG.stripPrefixes,
      });
      expect(existsSync(path.join(ROOT, "apps", entry.id, "app.json")), entry.id).toBe(true);
    }
  });
});

// tooling/release/src/release-plan.test.js proves which apps the plan emits; this proves the workflow keeps a
// tag for uploaded versions only, and stops before an upload without a token.
describe("REQ-REL-002 the release tags only what it uploaded", () => {
  const release = readFileSync(path.join(ROOT, ".github/workflows/release.yml"), "utf8");
  const job = (name) =>
    release.match(new RegExp(`^ {2}${name}:$[\\s\\S]*?(?=^ {2}[\\w-]+:$|(?![\\s\\S]))`, "m"))[0];
  const steps = (name) =>
    job(name)
      .split(/^ {6}- /m)
      .slice(1);

  it("creates no tag or release before the upload", () => {
    expect(job("version")).not.toMatch(/publish-script|create-github-releases/);
    for (const name of ["version", "plan", "validate"]) {
      expect(job(name)).not.toMatch(/git tag (?!--list)|gh release|git push|release:tag/);
    }
  });

  it("plans from the repository's tags", () => {
    expect(job("plan")).toMatch(/fetch-depth: 0/);
    expect(job("plan")).toContain("git tag --list");
  });

  it("checks the token first, uploads, and only then tags", () => {
    const publish = steps("publish");
    const guard = publish.findIndex((step) => step.includes('test -n "$HOMEY_PAT"'));
    const upload = publish.findIndex((step) => step.includes("app publish"));
    const tag = publish.findIndex((step) => step.includes("gh release create"));
    expect(guard).toBe(0);
    expect(upload).toBeGreaterThan(guard);
    expect(tag).toBeGreaterThan(upload);
    // The GitHub token reaches the tag step only, never the Homey CLI.
    expect(publish[upload]).not.toMatch(/GH_TOKEN|github\.token/);
    expect(publish[tag]).toMatch(/GH_TOKEN: \$\{\{ github\.token \}\}/);
    expect(publish[tag]).not.toContain("HOMEY_PAT");
  });
});

// tooling/release/src/check-bundles.test.js proves what the bundle check refuses; this proves a release runs it.
describe("REQ-REL-004 the release checks each app's bundle", () => {
  it("runs the bundle check for every planned app, and publishes only when it passed", () => {
    const release = readFileSync(path.join(ROOT, ".github/workflows/release.yml"), "utf8");
    const job = (name) =>
      release.match(new RegExp(`^ {2}${name}:$[\\s\\S]*?(?=^ {2}[\\w-]+:$|(?![\\s\\S]))`, "m"))[0];
    const validate = job("validate");
    expect(validate).toMatch(/app: \$\{\{ fromJSON\(needs\.plan\.outputs\.apps\) \}\}/);
    expect(validate).toContain('pnpm exec widget-release check-bundles "$APP_ID"');
    const publish = job("publish");
    expect(publish).toMatch(/needs: \[[^\]]*\bvalidate\b[^\]]*\]/);
    expect(publish).toContain("needs.validate.result == 'success'");
  });
});

describe("REQ-REL-001 this repository's versions", () => {
  it("has every app's Homey files at its package version already", () => {
    expect(syncVersions(ROOT)).toEqual([]);
  });

  it("holds weather and the aquarium until the owner sets HOMEY_RELEASE_HOLD", () => {
    expect(CONFIG.releaseHold).toEqual(["weather", "aquarium"]);
  });
});
