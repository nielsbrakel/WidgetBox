import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { main, releaseNotes, syncApp } from "./sync-homey-versions.js";

const EN_NL = ["en", "nl"];

const CHANGELOG = `# com.example.clocks

## 0.2.0

### Minor Changes

- 1a2b3c4: en: The timer beeps when it ends.
  nl: De timer piept als hij afloopt.

### Patch Changes

- 5d6e7f8: en: Analog clock redraws after waking.
  nl: Analoge klok tekent opnieuw na het ontwaken.

## 0.1.1

### Patch Changes

- 9a8b7c6: en: Older fix.
  nl: Oudere fix.
`;

describe("REQ-REL-001 releaseNotes", () => {
  it("joins the en and nl lines of every change in the version's section", () => {
    expect(releaseNotes(CHANGELOG, "0.2.0", EN_NL)).toEqual({
      en: "The timer beeps when it ends. Analog clock redraws after waking.",
      nl: "De timer piept als hij afloopt. Analoge klok tekent opnieuw na het ontwaken.",
    });
  });

  it("reads only the requested version", () => {
    expect(releaseNotes(CHANGELOG, "0.1.1", EN_NL)).toEqual({
      en: "Older fix.",
      nl: "Oudere fix.",
    });
  });

  it("keeps the last character of the last section", () => {
    expect(releaseNotes(CHANGELOG.trimEnd(), "0.1.1", EN_NL)).toEqual({
      en: "Older fix.",
      nl: "Oudere fix.",
    });
  });

  it("starts a change only at a dash that begins a line", () => {
    const dashes = "## 1.0.0\n\n- abc: en: Timer - now louder.\n  nl: Timer - nu luider.\n";
    expect(releaseNotes(dashes, "1.0.0", EN_NL)).toEqual({
      en: "Timer - now louder.",
      nl: "Timer - nu luider.",
    });
  });

  it("reads en: and nl: with any spacing after the colon", () => {
    const spacing = "## 1.0.0\n\n- abc: en:No space.\n  nl:   Three spaces.\n";
    expect(releaseNotes(spacing, "1.0.0", EN_NL)).toEqual({ en: "No space.", nl: "Three spaces." });
  });

  it("reads en: and nl: only at the start of a line", () => {
    const inline = "## 1.0.0\n\n- abc: Fixed the clock. en: Fixed.\n  nl: Opgelost.\n";
    expect(() => releaseNotes(inline, "1.0.0", EN_NL)).toThrow(/no en: line/);
  });

  it("fails when the version's section lists no changes", () => {
    expect(() => releaseNotes("## 1.0.0\n\n### Patch Changes\n", "1.0.0", EN_NL)).toThrow(
      /1\.0\.0 lists no changes/,
    );
  });

  it("fails when the version has no section", () => {
    expect(() => releaseNotes(CHANGELOG, "9.9.9", EN_NL)).toThrow(/no section for 9\.9\.9/);
  });

  it("fails when a change has no Dutch line", () => {
    const missingNl = "## 1.0.0\n\n### Patch Changes\n\n- abc: en: Only English.\n";
    expect(() => releaseNotes(missingNl, "1.0.0", EN_NL)).toThrow(/nl/);
  });

  it("fails when a change has no en:/nl: lines at all, and quotes the change", () => {
    const plain = "## 1.0.0\n\n### Patch Changes\n\n- abc: Something changed.\n";
    expect(() => releaseNotes(plain, "1.0.0", EN_NL)).toThrow(
      'Change in 1.0.0 needs en: and nl: lines: "abc: Something changed."',
    );
  });

  it("fails when the section lists no changes", () => {
    const empty = "## 1.0.0\n\nNothing here.\n\n## 0.9.0\n\n- abc: en: Old.\n";
    expect(() => releaseNotes(empty, "1.0.0", EN_NL)).toThrow(
      "CHANGELOG.md section 1.0.0 lists no changes",
    );
  });
});

describe("REQ-REL-001 syncApp", () => {
  let dir;
  const write = (file, value) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(
      path.join(dir, file),
      typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`,
    );
  };
  const read = (file) => JSON.parse(readFileSync(path.join(dir, file), "utf8"));

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "sync-homey-"));
    write("package.json", { name: "com.example.app", version: "0.2.0" });
    write(".homeycompose/app.json", { id: "com.example.app", version: "0.1.0", sdk: 3 });
    write("app.json", { _comment: "generated", id: "com.example.app", version: "0.1.0" });
    write(".homeychangelog.json", { "0.1.0": { en: "First release.", nl: "Eerste versie." } });
    write("CHANGELOG.md", CHANGELOG);
  });

  it("copies the package.json version into the Homey manifests", () => {
    expect(syncApp(dir, EN_NL)).toEqual({ id: "com.example.app", version: "0.2.0", changed: true });
    expect(read(".homeycompose/app.json")).toEqual({
      id: "com.example.app",
      version: "0.2.0",
      sdk: 3,
    });
    expect(read("app.json").version).toBe("0.2.0");
  });

  it("adds the release notes to .homeychangelog.json and keeps older entries", () => {
    syncApp(dir, EN_NL);
    expect(read(".homeychangelog.json")).toEqual({
      "0.1.0": { en: "First release.", nl: "Eerste versie." },
      "0.2.0": {
        en: "The timer beeps when it ends. Analog clock redraws after waking.",
        nl: "De timer piept als hij afloopt. Analoge klok tekent opnieuw na het ontwaken.",
      },
    });
  });

  it("does nothing when the versions already match", () => {
    write("package.json", { name: "com.example.app", version: "0.1.0" });
    expect(syncApp(dir, EN_NL)).toEqual({
      id: "com.example.app",
      version: "0.1.0",
      changed: false,
    });
    expect(read(".homeychangelog.json")).toEqual({
      "0.1.0": { en: "First release.", nl: "Eerste versie." },
    });
  });

  it("writes nothing when the release notes are incomplete", () => {
    write("CHANGELOG.md", "## 0.2.0\n\n- abc: en: Only English.\n");
    expect(() => syncApp(dir, EN_NL)).toThrow(/nl/);
    expect(read(".homeycompose/app.json").version).toBe("0.1.0");
  });

  it("caps store text at 400 characters", () => {
    const long = "x".repeat(250);
    write(
      "CHANGELOG.md",
      `## 0.2.0\n\n- a: en: ${long}\n  nl: ${long}\n- b: en: ${long}\n  nl: kort\n`,
    );
    expect(() => syncApp(dir, EN_NL)).toThrow(
      "com.example.app 0.2.0: the en release notes are 501 characters; the store allows 400. " +
        "Shorten the changesets.",
    );
  });

  it("allows store text of exactly 400 characters", () => {
    const text = "x".repeat(400);
    write("CHANGELOG.md", `## 0.2.0\n\n- a: en: ${text}\n  nl: ${text}\n`);
    expect(syncApp(dir, EN_NL).changed).toBe(true);
  });
});

describe("releaseNotes languages", () => {
  it("needs only English by default", () => {
    expect(releaseNotes("## 1.0.0\n\n- abc: en: Only English.\n", "1.0.0")).toEqual({
      en: "Only English.",
    });
  });

  it("reads any configured language", () => {
    const changelog = "## 1.0.0\n\n- abc: en: Hi.\n  de: Hallo.\n";
    expect(releaseNotes(changelog, "1.0.0", ["en", "de"])).toEqual({ en: "Hi.", de: "Hallo." });
  });
});

describe("sync-homey-versions main", () => {
  it("syncs every app under the root with the configured languages, and lists the changed ones", () => {
    const root = mkdtempSync(path.join(tmpdir(), "sync-main-"));
    const put = (file, text) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    };
    put("homey-widgets.config.json", JSON.stringify({ languages: ["en", "nl"] }));
    for (const [id, version] of [
      ["com.example.a", "1.0.0"],
      ["com.example.b", "1.1.0"],
    ]) {
      put(`apps/${id}/package.json`, JSON.stringify({ name: id, version }));
      put(`apps/${id}/.homeycompose/app.json`, JSON.stringify({ id, version: "1.0.0" }));
      put(`apps/${id}/app.json`, JSON.stringify({ id, version: "1.0.0" }));
      put(`apps/${id}/.homeychangelog.json`, "{}");
      put(`apps/${id}/CHANGELOG.md`, "## 1.1.0\n\n- abc: en: New.\n  nl: Nieuw.\n");
    }
    put("apps/preview/package.json", "{}");
    expect(main(root)).toEqual([{ id: "com.example.b", version: "1.1.0", changed: true }]);
  });

  it("syncs the Homey apps in a folder and returns only the ones that changed", () => {
    const root = mkdtempSync(path.join(tmpdir(), "sync-homey-apps-"));
    const apps = path.join(root, "apps");
    mkdirSync(apps);
    writeFileSync(path.join(root, "homey-widgets.config.json"), '{"languages":["en","nl"]}');
    const app = (name, version, composeVersion) => {
      const files = {
        "package.json": { name, version },
        ".homeycompose/app.json": { id: name, version: composeVersion },
        "app.json": { id: name, version: composeVersion },
        ".homeychangelog.json": {},
        "CHANGELOG.md": CHANGELOG,
      };
      for (const [file, value] of Object.entries(files)) {
        const target = path.join(apps, name, file);
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, typeof value === "string" ? value : JSON.stringify(value));
      }
    };
    app("com.example.moved", "0.2.0", "0.1.1");
    app("com.example.same", "0.1.1", "0.1.1");
    // Not a Homey app: no compose manifest, so syncing it would fail.
    mkdirSync(path.join(apps, "sandbox"));
    writeFileSync(path.join(apps, "sandbox", "package.json"), "{}");
    expect(main(root)).toEqual([{ id: "com.example.moved", version: "0.2.0", changed: true }]);
  });
});
