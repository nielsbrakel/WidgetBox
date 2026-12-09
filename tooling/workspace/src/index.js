// Finds the Homey apps and widgets in a repository. Pure Node, no dependencies, and no knowledge
// of any particular app: an app is a folder with an `app.json` or `.homeycompose/app.json`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** @param {string} file */
export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/** @param {string} dir */
export const isHomeyApp = (dir) =>
  existsSync(path.join(dir, "app.json")) || existsSync(path.join(dir, ".homeycompose", "app.json"));

/**
 * The folder names of every Homey app in `appsDir`, sorted.
 * @param {string} appsDir
 */
export const appFolders = (appsDir) =>
  readdirSync(appsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isHomeyApp(path.join(appsDir, entry.name)))
    .map((entry) => entry.name)
    .sort();

/**
 * The folder names of an app's widgets (each a folder with a `widget.compose.json`), sorted.
 * @param {string} appDir
 */
export const widgetFolders = (appDir) => {
  const widgetsDir = path.join(appDir, "widgets");
  if (!existsSync(widgetsDir)) return [];
  return readdirSync(widgetsDir)
    .filter((id) => existsSync(path.join(widgetsDir, id, "widget.compose.json")))
    .sort();
};

const readIfExists = (file) => (existsSync(file) ? readJson(file) : undefined);

/**
 * Every Homey app in `appsDir`, with its parsed manifests (`compose` and `manifest` are undefined
 * when the file is missing).
 * @param {string} appsDir
 */
export const homeyApps = (appsDir) =>
  appFolders(appsDir).map((folder) => {
    const dir = path.join(appsDir, folder);
    const pkg = readIfExists(path.join(dir, "package.json"));
    const manifest = readIfExists(path.join(dir, "app.json"));
    return {
      id: manifest?.id ?? pkg?.name ?? folder,
      folder,
      dir,
      pkg,
      compose: readIfExists(path.join(dir, ".homeycompose", "app.json")),
      manifest,
    };
  });

/**
 * Every widget of an app, with its compose file.
 * @param {{ dir: string }} app
 */
export const widgetsOf = (app) =>
  widgetFolders(app.dir).map((id) => {
    const dir = path.join(app.dir, "widgets", id);
    return { id, app, dir, compose: readJson(path.join(dir, "widget.compose.json")) };
  });

/** Width and height of a PNG or baseline/progressive JPEG, read from its header bytes. */
export const imageSize = (file) => {
  const bytes = readFileSync(file);
  if (bytes.readUInt32BE(0) === 0x89504e47) {
    return { type: "png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset < bytes.length) {
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC) carry the frame size.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return {
          type: "jpeg",
          height: bytes.readUInt16BE(offset + 5),
          width: bytes.readUInt16BE(offset + 7),
        };
      }
      offset += 2 + length;
    }
  }
  throw new Error(`Not a PNG or JPEG: ${file}`);
};

/** Flattens nested locale objects to dotted keys. */
export const flatten = (object, prefix = "") =>
  Object.entries(object).flatMap(([key, value]) =>
    value && typeof value === "object"
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value]],
  );

/** The name of the optional config file at the repository root. */
export const CONFIG_FILE = "homey-widgets.config.json";

/**
 * @typedef {object} Config
 * @property {string} appsDir folder of the Homey apps, relative to the root
 * @property {string[]} languages languages every user-visible text and release note needs
 * @property {string[]} stripPrefixes dropped from an app id's last segment to get its short name
 * @property {Record<string, number>} bundleBudgetsKb most KB an app bundle may ship, per app id
 *   or `default`
 * @property {{ defaultWidget?: string }} sandbox
 */

/** @type {Config} */
export const DEFAULT_CONFIG = {
  appsDir: "apps",
  languages: ["en"],
  stripPrefixes: [],
  bundleBudgetsKb: { default: 1024 },
  sandbox: {},
};

/**
 * The repository's config: `homey-widgets.config.json` at `root` over the defaults.
 * @param {string} root
 * @returns {Config}
 */
export const loadConfig = (root) => {
  const file = path.join(root, CONFIG_FILE);
  const own = existsSync(file) ? readJson(file) : {};
  delete own.$schema;
  delete own.$comment;
  return { ...DEFAULT_CONFIG, ...own };
};

/**
 * An app's short name: the last segment of its id, without the first matching prefix.
 * `com.example.widgets-clocks` with prefix `widgets-` is `clocks`.
 * @param {string} id
 * @param {string[]} [stripPrefixes]
 */
export const shortName = (id, stripPrefixes = []) => {
  const last = id.slice(id.lastIndexOf(".") + 1);
  const prefix = stripPrefixes.find((candidate) => last.startsWith(candidate));
  return prefix ? last.slice(prefix.length) : last;
};
