// Runs after `changeset version` (pnpm release:version). Changesets bumps each app's
// package.json and writes CHANGELOG.md; the Homey CLI reads the version from
// .homeycompose/app.json and app.json and the store changelog from .homeychangelog.json.
// This copies the new version and its en/nl release notes into those files.
//
// A changeset summary for an app has one line per language in `languages` of
// homey-widgets.config.json (only `en:` by default), here `en:` and `nl:`:
//
//   ---
//   "com.example.clocks": minor
//   ---
//
//   en: The timer beeps when it ends.
//   nl: De timer piept als hij afloopt.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { appFolders, loadConfig } from "@homey-widgets/workspace";

// The Homey App Store shows at most this many characters of a changelog entry.
const MAX_STORE_TEXT = 400;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const section = (changelog, version) => {
  const heading = new RegExp(`^## ${escapeRegExp(version)}\\s*$`, "m");
  const start = changelog.search(heading);
  if (start === -1) throw new Error(`CHANGELOG.md has no section for ${version}`);
  const rest = changelog.slice(start).split("\n").slice(1).join("\n");
  const next = rest.search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next);
};

/**
 * The store text per language for one version, built from the changes in its CHANGELOG.md
 * section.
 * @param {string} changelog
 * @param {string} version
 * @param {string[]} [languages]
 */
export const releaseNotes = (changelog, version, languages = ["en"]) => {
  const line = new RegExp(`^(?:\\s*\\w+:)?\\s*(${languages.join("|")}):\\s*(.+?)\\s*$`, "gm");
  const changes = section(changelog, version)
    .split(/^- /m)
    .slice(1)
    .map((change) => {
      const lines = Object.fromEntries([...change.matchAll(line)].map((m) => [m[1], m[2]]));
      if (Object.keys(lines).length === 0) {
        const needed = languages.map((lang) => `${lang}:`).join(" and ");
        throw new Error(`Change in ${version} needs ${needed} lines: "${change.trim()}"`);
      }
      for (const lang of languages) {
        if (!lines[lang]) throw new Error(`Change in ${version} has no ${lang}: line`);
      }
      return lines;
    });
  if (changes.length === 0) throw new Error(`CHANGELOG.md section ${version} lists no changes`);
  return Object.fromEntries(
    languages.map((lang) => [lang, changes.map((change) => change[lang]).join(" ")]),
  );
};

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/**
 * Brings one app's Homey files to its package.json version. Writes nothing on error.
 * @param {string} appDir
 * @param {string[]} [languages]
 */
export const syncApp = (appDir, languages = ["en"]) => {
  const { version } = readJson(path.join(appDir, "package.json"));
  const composeFile = path.join(appDir, ".homeycompose/app.json");
  const compose = readJson(composeFile);
  if (compose.version === version) return { id: compose.id, version, changed: false };

  const notes = releaseNotes(
    readFileSync(path.join(appDir, "CHANGELOG.md"), "utf8"),
    version,
    languages,
  );
  for (const lang of languages) {
    if (notes[lang].length > MAX_STORE_TEXT) {
      throw new Error(
        `${compose.id} ${version}: the ${lang} release notes are ${notes[lang].length} characters; ` +
          `the store allows ${MAX_STORE_TEXT}. Shorten the changesets.`,
      );
    }
  }

  const manifestFile = path.join(appDir, "app.json");
  const changelogFile = path.join(appDir, ".homeychangelog.json");
  const manifest = readJson(manifestFile);
  const changelog = readJson(changelogFile);

  writeJson(composeFile, { ...compose, version });
  writeJson(manifestFile, { ...manifest, version });
  writeJson(changelogFile, { ...changelog, [version]: notes });
  return { id: compose.id, version, changed: true };
};

/**
 * Syncs every app under `root` and returns the ones that changed.
 * @param {string} root
 */
export const main = (root) => {
  const { appsDir, languages } = loadConfig(root);
  return appFolders(path.join(root, appsDir))
    .map((name) => syncApp(path.join(root, appsDir, name), languages))
    .filter((result) => result.changed);
};
