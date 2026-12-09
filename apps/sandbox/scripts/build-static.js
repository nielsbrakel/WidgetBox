// Builds a self-contained, static copy of the sandbox in dist/ (no Vite server needed):
// the sandbox UI plus a copy of every widget's public/ folder and its app's locales.
// Serve dist/ from any static host, or open it as a claude.ai artifact.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { staticCopies } from "./registry.js";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const run = (cmd, env = {}) =>
  execSync(cmd, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });

try {
  run("node scripts/generate-registry.js", { SANDBOX_STATIC: "1" });
  run("npx vite build --base ./");
  const registry = JSON.parse(fs.readFileSync(path.join(root, "src/registry.json"), "utf-8"));
  for (const { from, to } of staticCopies(registry, path.resolve(root, ".."), dist)) {
    if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true });
  }
  console.log(`Static sandbox with ${registry.length} widgets written to ${dist}`);
} finally {
  // Put the dev-server registry back so `pnpm dev` keeps working
  run("node scripts/generate-registry.js");
}
