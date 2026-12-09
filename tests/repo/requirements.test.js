// Traceability between docs/requirements.md and the tests: a test proves a requirement by naming
// its id (REQ-XXX-000) in a describe or test title, or in a Playwright tag. Plain text parsing;
// no suite runs here. See docs/testing.md#requirement-ids.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "./workspace.js";

const ID = /REQ-[A-Z]+-\d{3}/g;
const HELD = /\b(?:describe|it|test)(?:\.\w+)*\.(?:skip|only|fixme)\(/;

/** Rows of the requirement tables: `| REQ-CLK-001 | text | Active |`. */
const readRequirements = (markdown) =>
  [...markdown.matchAll(/^\|\s*(REQ-[A-Z]+-\d{3})\s*\|(.*)\|\s*(\w+)\s*\|\s*$/gm)].map(
    ([, id, text, status]) => ({ id, text: text.trim(), status }),
  );

/**
 * Ids named in describe/it/test titles and in Playwright `tag:` options. Comments do not count,
 * and neither does a test that is skipped, marked fixme or left as a todo: it proves nothing.
 */
const namedIds = (source) => {
  const titles = [
    ...source.matchAll(
      /\b(?:describe|it|test)((?:\.\w+)*)(?:\([^()]*\))?\(\s*(["'`])((?:\\.|(?!\2)[^\\])*)\2/g,
    ),
  ].filter((m) => !/\.(?:skip|fixme|todo)\b/.test(m[1]));
  const tags = source.matchAll(/\btag:\s*(\[[^\]]*\]|"[^"]*"|'[^']*')/g);
  return [...titles.map((m) => m[3]), ...[...tags].map((m) => m[1])].flatMap(
    (text) => text.match(ID) ?? [],
  );
};

const testFiles = (dir = ROOT) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    // Dot folders hold copies of the tests (.stryker-tmp during a mutation run, .homeybuild) that
    // would stand in for a missing id; no test lives in one.
    if (/^(\..*|node_modules|coverage|reports|dist)$/.test(entry.name)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return testFiles(full);
    return /\.(test|spec)\.(js|ts)$/.test(entry.name) ? [full] : [];
  });

const requirements = readRequirements(
  readFileSync(path.join(ROOT, "docs/requirements.md"), "utf8"),
);
const named = new Map(
  testFiles().map((file) => [path.relative(ROOT, file), namedIds(readFileSync(file, "utf8"))]),
);
const allNamed = new Set([...named.values()].flat());

describe("REQ-REL-005 requirements and the tests that prove them", () => {
  it("reads the requirements and the test files", () => {
    expect(requirements.length).toBeGreaterThan(50);
    expect(named.size).toBeGreaterThan(70);
  });

  it("gives every requirement a unique id and a known status", () => {
    const ids = requirements.map((r) => r.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const r of requirements) expect(["Active", "Manual", "Planned"], r.id).toContain(r.status);
  });

  it("says how to check every Manual requirement", () => {
    for (const r of requirements.filter((r) => r.status === "Manual")) {
      expect(r.text, r.id).toMatch(/Manual: \S/);
    }
  });

  it("names every Active requirement in a test", () => {
    const active = requirements.filter((r) => r.status === "Active").map((r) => r.id);
    expect(active.filter((id) => !allNamed.has(id))).toEqual([]);
  });

  it("names only known requirements, and none that is Planned", () => {
    const status = new Map(requirements.map((r) => [r.id, r.status]));
    const wrong = [...named].flatMap(([file, ids]) =>
      ids
        .filter((id) => !status.has(id) || status.get(id) === "Planned")
        .map((id) => `${file}: ${id} (${status.get(id) ?? "unknown"})`),
    );
    expect(wrong).toEqual([]);
  });

  // The parser drops a skipped title, but not the tests inside a skipped describe or the tags of a
  // skipped test; so no test file skips, focuses or marks a test fixme at all.
  it("finds no skipped, focused or fixme test", () => {
    const self = path.relative(ROOT, import.meta.filename);
    const held = [...named.keys()]
      .filter((file) => file !== self)
      .filter((file) => HELD.test(readFileSync(path.join(ROOT, file), "utf8")));
    expect(held).toEqual([]);
  });

  it("finds ids in titles and tags, not in comments or other strings", () => {
    // Written with "#" for "REQ-", so that this file names no made-up requirement itself.
    const source = [
      'describe("#AAA-001 a module", () => {});',
      "test.describe(`#AAA-002 and #AAA-003 a page`, () => {});",
      'it.each([1])("#AAA-004 row %s", () => {});',
      'test("loads", { tag: ["@#AAA-005", "@#AAA-006"] }, async () => {});',
      'test("loads", { tag: "@#AAA-007" }, async () => {});',
      "// #AAA-008 in a comment",
      'const label = "#AAA-009";',
      'describe.skip("#AAA-011 skipped", () => {});',
      'test.fixme("#AAA-012 to fix", async () => {});',
      'it.todo("#AAA-013 to write");',
      'test.describe.skip("#AAA-014 skipped page", () => {});',
      // skipIf runs wherever its condition is false, so it counts.
      'describe.skipIf(ci)("#AAA-015 runs on a laptop", () => {});',
    ]
      .join("\n")
      .replaceAll("#", "REQ-");
    expect(namedIds(source)).toEqual(
      ["001", "002", "003", "004", "015", "005", "006", "007"].map((n) => `REQ-AAA-${n}`),
    );
    for (const call of ["describe.skip(", "test.describe.only(", "test.fixme("]) {
      expect(HELD.test(call), call).toBe(true);
    }
    expect(HELD.test("describe.skipIf(ci)(")).toBe(false);
    expect(readRequirements("| REQ-AAA-010 | Does a thing. | Active |")).toEqual([
      { id: "REQ-AAA-010", text: "Does a thing.", status: "Active" },
    ]);
  });
});
