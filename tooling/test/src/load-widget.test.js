import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadWidget } from "./load-widget.js";

/** A throwaway app with one widget whose page is `html`; returns the widget's folder. */
const widgetWith = (html, files = {}) => {
  const appDir = fs.mkdtempSync(path.join(os.tmpdir(), "load-widget-"));
  const publicDir = path.join(appDir, "widgets", "demo", "public");
  fs.mkdirSync(publicDir, { recursive: true });
  fs.mkdirSync(path.join(appDir, "locales"));
  fs.writeFileSync(path.join(appDir, "locales", "en.json"), "{}");
  fs.writeFileSync(path.join(publicDir, "index.html"), html);
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(publicDir, name), text);
  }
  dirs.push(appDir);
  return path.dirname(publicDir);
};
const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true });
});

const READY = "<script>window.onHomeyReady = (Homey) => Homey.ready();</script>";

describe("loadWidget", () => {
  it("runs the page's own scripts in order before onHomeyReady", () => {
    const dir = widgetWith(
      `<body><script src="a.js"></script><script src="b.js"></script>${READY}</body>`,
      { "a.js": "window.order = ['a'];", "b.js": "window.order.push('b');" },
    );
    const widget = loadWidget(dir);
    expect(widget.window.order).toEqual(["a", "b"]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it.each([
    ['<script defer src="a.js"></script>'],
    ['<script src="a.js" type="text/javascript"></script>'],
    ["<script src='a.js'></script>"],
  ])("refuses a local script it cannot inline: %s", (tag) => {
    const dir = widgetWith(`<body>${tag}${READY}</body>`, { "a.js": "" });
    expect(() => loadWidget(dir)).toThrow(/cannot inline/);
  });

  it("leaves scripts from another host alone", () => {
    const dir = widgetWith(`<body><script src="https://example.com/x.js"></script>${READY}</body>`);
    expect(loadWidget(dir).Homey.ready).toHaveBeenCalledOnce();
  });
});
