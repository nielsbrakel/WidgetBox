#!/usr/bin/env node
// widget-kit sync|check [--apps <folder>]: run from the repository root.
import { main } from "../src/sync.mjs";

process.exitCode = main(process.cwd(), process.argv.slice(2), console.log);
