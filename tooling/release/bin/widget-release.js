#!/usr/bin/env node
// widget-release <command>: run from the repository root.
//   plan            print the apps a release publishes, as `apps=<json>` for $GITHUB_OUTPUT
//   sync-versions   copy changeset versions and release notes into the Homey manifests
//   check-bundles   build apps and check their bundles [app id or short name ...]
import { main as checkBundles } from "../src/check-bundles.js";
import { main as plan } from "../src/release-plan.js";
import { main as syncVersions } from "../src/sync-homey-versions.js";

const [command, ...args] = process.argv.slice(2);
const root = process.cwd();

if (command === "plan") console.log(plan(root, process.env));
else if (command === "sync-versions") {
  for (const result of syncVersions(root)) console.log(`${result.id}: ${result.version}`);
} else if (command === "check-bundles") process.exitCode = checkBundles(root, args, console.log);
else {
  console.log("Usage: widget-release <plan|sync-versions|check-bundles> [args]");
  process.exitCode = 2;
}
