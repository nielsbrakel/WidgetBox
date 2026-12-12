#!/usr/bin/env node
// widget-sandbox: preview every widget of the repository in the current folder.
//   widget-sandbox [dev] [--port 5173]     the dev server
//   widget-sandbox build [--out <folder>]  a static copy (default sandbox-dist/) that any static
//                                          host can serve, with every widget page and locale
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "@homey-widgets/workspace";
import react from "@vitejs/plugin-react";
import { build, createServer } from "vite";
import { appCopies, generateApps } from "../scripts/apps.js";
import { generateRegistry, staticCopies } from "../scripts/registry.js";
import { widgetSandbox } from "../scripts/vite-plugin.js";

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = process.cwd();
const [command = "dev", ...args] = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
};

/** @param {boolean} isStatic */
const viteConfig = (isStatic) => ({
  root: UI,
  configFile: false,
  plugins: [react(), widgetSandbox({ root, isStatic })],
  // Widget pages and app plugins are served from the repository, outside the UI's folder.
  server: { port: Number(option("port", 5173)), strictPort: true, fs: { allow: [UI, root] } },
});

if (command === "dev") {
  const server = await createServer(viteConfig(false));
  await server.listen();
  server.printUrls();
} else if (command === "build") {
  const out = path.resolve(root, option("out", "sandbox-dist"));
  rmSync(out, { recursive: true, force: true });
  await build({ ...viteConfig(true), base: "./", build: { outDir: out, emptyOutDir: true } });
  const appsDir = path.join(root, loadConfig(root).appsDir);
  const registry = generateRegistry(appsDir, { isStatic: true });
  const copies = [
    ...staticCopies(registry, appsDir, out),
    ...appCopies(generateApps(appsDir, { isStatic: true }), appsDir, out),
  ];
  for (const { from, to } of copies) {
    if (existsSync(from)) cpSync(from, to, { recursive: true });
  }
  console.log(`Static sandbox with ${registry.length} widgets written to ${out}`);
} else {
  console.log("Usage: widget-sandbox [dev [--port 5173] | build [--out sandbox-dist]]");
  process.exitCode = 2;
}
