// Writes src/registry.json for the sandbox UI (registry.js). `SANDBOX_STATIC=1` writes the
// relative URLs of the copies that build-static.js puts in dist/ instead of Vite /@fs/ URLs.
import fs from "node:fs";
import path from "node:path";
import { generateRegistry } from "./registry.js";

const OUTPUT_FILE = path.resolve(import.meta.dirname, "../src/registry.json");
const widgets = generateRegistry(path.resolve(import.meta.dirname, "../.."), {
  isStatic: process.env.SANDBOX_STATIC === "1",
});
fs.writeFileSync(OUTPUT_FILE, JSON.stringify(widgets, null, 2));
console.log(`Registry generated with ${widgets.length} widgets at ${OUTPUT_FILE}`);
