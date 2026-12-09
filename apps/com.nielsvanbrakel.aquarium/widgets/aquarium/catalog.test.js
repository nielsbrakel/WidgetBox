/*
 * The catalog is data, so nothing type-checks its cross-references or the series that
 * AQUARIUM_SPEC.md promises. These tests do. Where the engine or views.js decide which ids they
 * handle, the test reads that from their source, so a new goal, egg or icon is checked against
 * the code that has to handle it.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");
const { iconShape } = require("./public/icons.js");

const source = (file) => readFileSync(path.join(import.meta.dirname, "public", file), "utf8");
const engineSource = source("engine.js");
const viewsSource = source("views.js");

/** The part of the engine source from one function to the next. */
const functionBody = (name, next) =>
  engineSource.slice(
    engineSource.indexOf(`function ${name}(`),
    engineSource.indexOf(`function ${next}(`),
  );

const tankIds = Object.keys(C.TANKS).sort((a, b) => C.TANKS[a].order - C.TANKS[b].order);
const ascending = (list) => list.every((value, i) => i === 0 || value > list[i - 1]);

describe("species", () => {
  const species = Object.entries(C.SPECIES);

  it.each(species)("%s lives in a tank and eats food the shop sells", (_, sp) => {
    expect(Object.keys(C.TANKS)).toContain(sp.tank);
    expect(sp.eats.length).toBeGreaterThan(0);
    for (const food of sp.eats) expect(Object.keys(C.FOODS)).toContain(food);
  });

  it.each(species)("%s only likes and needs decor that its own tank sells", (_, sp) => {
    const tags = new Set(
      Object.values(C.DECOR)
        .filter((d) => d.tank === sp.tank)
        .flatMap((d) => d.tags),
    );
    for (const tag of [...(sp.likes ?? []), ...(sp.needs ? [sp.needs] : [])]) {
      expect(tags, `${tag} in ${sp.tank}`).toContain(tag);
    }
  });

  it("has three colour variants for every species, and none for anything else", () => {
    expect(Object.keys(C.VARIANTS).sort()).toEqual(Object.keys(C.SPECIES).sort());
    for (const variants of Object.values(C.VARIANTS)) expect(new Set(variants).size).toBe(3);
    expect(C.VARIANT_ODDS).toHaveLength(3);
  });
});

describe("decor", () => {
  const sizes = new Set(Object.values(C.LAYERS).flatMap((layer) => layer.sizes));

  it.each(Object.entries(C.DECOR))("%s stands in a tank and fits a layer", (_, item) => {
    expect(Object.keys(C.TANKS)).toContain(item.tank);
    expect(sizes).toContain(item.size);
    expect(item.tags.length).toBeGreaterThan(0);
    expect(typeof (item.pearls ?? item.price)).toBe("number");
  });

  it("migrates the old slots into layers that exist", () => {
    for (const slot of C.LEGACY_SLOTS) expect(Object.keys(C.LAYERS)).toContain(slot.row);
  });
});

describe("ids the engine handles (read from its source)", () => {
  // Every kind engine.progress() is called with, and what goals and the tutorial name them.
  const kinds = new Set([...engineSource.matchAll(/progress\(save, "(\w+)"/g)].map((m) => m[1]));
  const goalKinds = new Set(
    [...kinds].map((k) => (k === "buyFish" || k === "buyDecor" ? "buy" : k)),
  );
  const tutorialKinds = new Set(
    [...kinds].map((k) => ({ buyFish: "buy_fish", buyDecor: "buy_decor" })[k] ?? k),
  );

  it("finds the progress kinds in the engine", () => {
    expect([...kinds]).toEqual(expect.arrayContaining(["collect", "feed", "buyFish", "visit"]));
  });

  it.each(Object.keys(C.GOALS))("counts progress for the daily goal %s", (id) => {
    expect(goalKinds).toContain(id);
  });

  it.each(C.TUTORIAL.map((step) => step.id))("counts progress for the tutorial step %s", (id) => {
    expect(tutorialKinds).toContain(id);
  });

  it("measures every achievement's stat, and names each achievement once", () => {
    const computed = [...functionBody("statValue", "checkAchievements").matchAll(/case "(\w+)"/g)];
    const stats = new Set([...computed.map((m) => m[1]), ...Object.keys(E.createSave(0).stats)]);
    for (const a of C.ACHIEVEMENTS) expect(stats, a.id).toContain(a.stat);
    const ids = C.ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(21);
  });

  it("sells exactly the eggs the engine knows by name", () => {
    const named = new Set([...engineSource.matchAll(/C\.EGGS\.(\w+)/g)].map((m) => m[1]));
    expect(Object.keys(C.EGGS).sort()).toEqual([...named].sort());
  });
});

describe("the series AQUARIUM_SPEC.md states", () => {
  it("unlocks each tank later and for more than the one before", () => {
    expect(tankIds).toEqual(["pond", "amazon", "reef", "abyss"]);
    expect(ascending(tankIds.map((id) => C.TANKS[id].unlockLevel))).toBe(true);
    expect(ascending(tankIds.map((id) => C.TANKS[id].unlockCost))).toBe(true);
    expect(ascending(tankIds.map((id) => C.TANKS[id].costMult))).toBe(true);
  });

  it.each(Object.entries(C.UPGRADES))("prices each %s upgrade level above the last", (_, up) => {
    expect(ascending(up.cost)).toBe(true);
  });

  it("stores more hours of coins with every chest level, one more step than it has prices", () => {
    expect(ascending(C.UPGRADES.chest.hours)).toBe(true);
    expect(C.UPGRADES.chest.hours).toHaveLength(C.UPGRADES.chest.cost.length + 1);
  });

  it("prices a mystery egg higher in every later tank and opens the golden egg after it", () => {
    const prices = tankIds.map((id) => E.eggPrice({ id }, "mystery").coins);
    expect(ascending(prices)).toBe(true);
    expect(C.EGGS.golden.level).toBeGreaterThan(C.EGGS.mystery.level);
    expect(C.EGGS.golden.pearls).toBeGreaterThan(0);
  });

  it("gives more pearls for a rare colour than a species, and most for a complete tank", () => {
    const { species, rare, tankComplete } = C.DEX_PEARLS;
    expect(ascending([species, rare, tankComplete])).toBe(true);
  });

  it("asks more of each achievement of one stat, and pays more for it", () => {
    const byStat = Map.groupBy(C.ACHIEVEMENTS, (a) => a.stat);
    for (const list of byStat.values()) {
      expect(ascending(list.map((a) => a.n))).toBe(true);
      expect(ascending(list.map((a) => a.pearls))).toBe(true);
    }
  });
});

describe("icons views.js shows (read from its source)", () => {
  // Every icon name views.js writes: icon("…") calls, `icon: "…"` fields, and the currencies
  // its prices, rewards and sell buttons show as icons.
  const names = new Set([
    ...[...viewsSource.matchAll(/\bicon\(([^()]*)\)/g)].flatMap((m) =>
      [...m[1].matchAll(/"(\w+)"/g)].map((n) => n[1]),
    ),
    ...[...viewsSource.matchAll(/\bicon: "(\w+)"/g)].map((m) => m[1]),
    ...[...viewsSource.matchAll(/\b(?:price|reward)\("(\w+)"/g)].map((m) => m[1]),
    ...[...viewsSource.matchAll(/sellButton\("\w+", (?:[^,]*\? )?"(\w+)"(?: : "(\w+)")?/g)]
      .flatMap((m) => m.slice(1))
      .filter(Boolean),
  ]);

  it("finds the icons views.js shows", () => {
    expect(names.size).toBeGreaterThanOrEqual(13);
    expect([...names]).toEqual(expect.arrayContaining(["coin", "pearl", "lock", "egg", "trophy"]));
  });

  it.each([...names].sort())("draws the icon %s", (name) => {
    expect(iconShape(name)).not.toBeNull();
  });
});
