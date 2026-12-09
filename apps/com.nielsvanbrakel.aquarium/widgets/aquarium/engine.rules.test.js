// The rules behind the actions: levels, the Fishdex, colours from eggs, happiness, idle time
// (auto-feeder, cleaner crew, breeding) and repairing a stored save.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");

const T0 = Date.UTC(2026, 0, 1, 8);
const { HOUR, DAY } = E;

function quiet(edit = () => {}) {
  const save = E.createSave(T0, 1);
  save.tut = C.TUTORIAL.length;
  save.level = C.RULES.maxLevel;
  save.daily = { day: 1e9, goals: [], bonus: false, streak: 0, lastFull: -1, visited: [] };
  save.ach = C.ACHIEVEMENTS.map((a) => a.id);
  edit(save);
  return save;
}

let fishCount = 0;
const fish = (s, extra = {}) => ({
  id: `f${fishCount++}`,
  s,
  v: 0,
  born: T0,
  stage: E.STAGE.ADULT,
  growth: 0,
  fed: 100,
  played: 0,
  buff: 0,
  ...extra,
});

describe("levels", () => {
  it("levels up with coins and a pearl, carrying the extra xp", () => {
    const save = quiet((s) => {
      s.level = 1;
      s.xp = E.xpFor(1) - 1;
      s.tanks.pond.drops = [{ id: "c", x: 0.5, v: 50 }];
    });
    const { coins, pearls } = save;
    const r = E.apply(save, { type: "collect", tank: "pond" }, T0);
    const gained = Math.max(1, Math.round(50 * C.RULES.xp.collect));
    expect(r.ev).toContainEqual({ t: "level", level: 2, coins: 50, pearls: 1 });
    expect(save.level).toBe(2);
    expect(save.xp).toBe(gained - 1);
    expect(save.coins).toBe(coins + 50 + 50);
    expect(save.pearls).toBe(pearls + 1);
  });

  it("stops at the top level with no xp left over", () => {
    const save = quiet((s) => {
      s.level = C.RULES.maxLevel - 1;
      s.xp = E.xpFor(C.RULES.maxLevel - 1) - 1;
      s.tanks.pond.drops = [{ id: "c", x: 0.5, v: 1e6 }];
    });
    E.apply(save, { type: "collect", tank: "pond" }, T0);
    expect(save.level).toBe(C.RULES.maxLevel);
    expect(save.xp).toBe(0);
    save.tanks.pond.drops = [{ id: "d", x: 0.5, v: 100 }];
    E.apply(save, { type: "collect", tank: "pond" }, T0);
    expect(save.xp).toBe(0);
  });
});

describe("Fishdex discoveries", () => {
  const hatchOne = (save, egg) => {
    save.tanks.pond.eggs = [{ x: 0.5, at: T0 - C.RULES.eggHatchHours * HOUR, ...egg }];
    return E.apply(save, { type: "hatch", tank: "pond", id: egg.id }, T0);
  };

  it("pays pearls for a new species, a new rare colour, and both at once", () => {
    const save = quiet((s) => {
      s.dex = {};
      s.tanks.pond.up.size = C.UPGRADES.size.cost.length;
    });
    let pearls = save.pearls;
    hatchOne(save, { id: "e1", s: "guppy", m: 2, v: 1 });
    expect(save.pearls - pearls).toBe(C.DEX_PEARLS.rare + C.DEX_PEARLS.species);
    expect(save.dex.guppy).toBe(0b010);
    pearls = save.pearls;
    hatchOne(save, { id: "e2", s: "guppy", m: 2, v: 2 });
    expect(save.pearls - pearls).toBe(C.DEX_PEARLS.rare);
    pearls = save.pearls;
    const r = hatchOne(save, { id: "e3", s: "guppy", m: 2, v: 2 });
    expect(save.pearls).toBe(pearls);
    expect(r.ev.filter((e) => e.t === "dex")).toEqual([]);
    save.coins = 1e6;
    pearls = save.pearls;
    const bought = E.apply(save, { type: "buyFish", tank: "pond", s: "guppy" }, T0);
    expect(bought.ev).toContainEqual({ t: "dex", s: "guppy", v: 0, pearls: 0, complete: false });
    expect(save.dex.guppy).toBe(7);
  });

  it("pays a first sighting of a common colour once", () => {
    const save = quiet((s) => {
      s.dex = {};
      s.coins = 1e6;
    });
    const pearls = save.pearls;
    const r = E.apply(save, { type: "buyFish", tank: "pond", s: "guppy" }, T0);
    expect(r.ev).toContainEqual({
      t: "dex",
      s: "guppy",
      v: 0,
      pearls: C.DEX_PEARLS.species,
      complete: false,
    });
    expect(save.pearls).toBe(pearls + C.DEX_PEARLS.species);
  });

  it("adds the tank bonus for the last colour of a tank", () => {
    const pond = E.speciesFor("pond");
    const save = quiet((s) => {
      s.dex = Object.fromEntries(pond.map((id) => [id, 7]));
      s.dex.guppy = 0b011;
      s.dex.neon = 0;
      s.tanks.pond.up.size = C.UPGRADES.size.cost.length;
    });
    const pearls = save.pearls;
    const r = hatchOne(save, { id: "e", s: "guppy", m: 2, v: 2 });
    expect(r.ev).toContainEqual(
      expect.objectContaining({ t: "dex", s: "guppy", v: 2, complete: true }),
    );
    expect(save.pearls - pearls).toBe(C.DEX_PEARLS.rare + C.DEX_PEARLS.tankComplete);
  });
});

describe("colours from eggs", () => {
  const colours = (egg, n = 600) => {
    const tally = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const save = quiet((s) => {
        s.seed = i + 1;
        s.tanks.pond.up.size = C.UPGRADES.size.cost.length;
        s.tanks.pond.fish = [];
      });
      save.tanks.pond.eggs = [{ x: 0.5, at: T0 - 3 * HOUR, id: "e", s: "guppy", ...egg }];
      const r = E.apply(save, { type: "hatch", tank: "pond", id: "e", sell: true }, T0);
      for (const b of r.result.born) tally[b.v] += 1;
    }
    return tally.map((c) => c / tally.reduce((a, b) => a + b, 0));
  };

  it("makes laid clutches mostly common with the catalog's odds of rare colours", () => {
    const [, uncommon, rare] = colours({});
    expect(uncommon).toBeGreaterThan(C.VARIANT_ODDS[1] * 0.6);
    expect(uncommon).toBeLessThan(C.VARIANT_ODDS[1] * 1.4);
    expect(rare).toBeLessThan(C.VARIANT_ODDS[2] * 2.5);
  });

  it("boosts the rare odds of a mystery egg", () => {
    const [common, uncommon, rare] = colours({ m: 1 });
    const boost = C.EGGS.mystery.boost;
    expect(uncommon).toBeGreaterThan(C.VARIANT_ODDS[1] * boost * 0.7);
    expect(uncommon).toBeLessThan(C.VARIANT_ODDS[1] * boost * 1.3);
    expect(rare).toBeGreaterThan(C.VARIANT_ODDS[2] * boost * 0.5);
    expect(common).toBeGreaterThan(0.5);
  });

  it("never gives a golden egg a common colour", () => {
    const [common, uncommon, rare] = colours({ m: 2 });
    expect(common).toBe(0);
    expect(rare).toBeGreaterThan(C.EGGS.golden.epicChance * 0.7);
    expect(rare).toBeLessThan(C.EGGS.golden.epicChance * 1.3);
    expect(uncommon).toBeGreaterThan(0.5);
  });
});

describe("REQ-AQ-004 happiness", () => {
  const info = (save, id) => E.fishInfo(save, save.active, id, T0);

  it("drops a fish without its home by 30 and says why", () => {
    const needy = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].needs);
    const sp = C.SPECIES[needy];
    const home = Object.keys(C.DECOR).find((d) => C.DECOR[d].tags.includes(sp.needs));
    const save = quiet((s) => {
      s.active = sp.tank;
      s.tanks[sp.tank].unlocked = true;
      s.tanks[sp.tank].fish = [fish(needy, { id: "n" })];
      s.tanks[sp.tank].decor = [];
    });
    const without = info(save, "n");
    expect(without.reasons).toContainEqual({ k: "home", v: -30 });
    save.tanks[sp.tank].decor = [{ id: "h", d: home, at: 0, x: 0.5, row: E.decorLayers(home)[0] }];
    const withHome = info(save, "n");
    expect(withHome.reasons.some((r) => r.k === "home")).toBe(false);
    expect(withHome.happiness).toBeGreaterThan(without.happiness);
  });

  it("rewards liked decor up to 16 points", () => {
    const liker = Object.keys(C.SPECIES).find(
      (s) => C.SPECIES[s].likes?.length >= 1 && !C.SPECIES[s].needs && !C.SPECIES[s].school,
    );
    const sp = C.SPECIES[liker];
    const liked = Object.keys(C.DECOR).filter(
      (d) => C.DECOR[d].tank === sp.tank && C.DECOR[d].tags.some((t) => sp.likes.includes(t)),
    );
    const save = quiet((s) => {
      s.active = sp.tank;
      s.tanks[sp.tank].unlocked = true;
      s.tanks[sp.tank].fish = [fish(liker, { id: "l" })];
      s.tanks[sp.tank].decor = [];
    });
    expect(info(save, "l").reasons).toContainEqual({ k: "decor", v: 0 });
    save.tanks[sp.tank].decor = liked.map((d, i) => ({
      id: `d${i}`,
      d,
      at: 0,
      x: 0.5,
      row: E.decorLayers(d)[0],
    }));
    const pts = info(save, "l").reasons.find((r) => r.k === "decor").v;
    expect(pts).toBe(
      Math.min(
        16,
        8 * sp.likes.filter((t) => liked.some((d) => C.DECOR[d].tags.includes(t))).length,
      ),
    );
  });

  it("stresses a shoaling fish kept short of its group", () => {
    const schooler = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].school >= 3);
    const sp = C.SPECIES[schooler];
    const save = quiet((s) => {
      s.active = sp.tank;
      s.tanks[sp.tank].unlocked = true;
      s.tanks[sp.tank].fish = [fish(schooler, { id: "a" })];
    });
    expect(info(save, "a").reasons).toContainEqual({
      k: "school",
      v: -Math.min(15, (sp.school - 1) * 3),
      n: sp.school,
    });
    save.tanks[sp.tank].fish.push(
      ...Array.from({ length: sp.school - 1 }, (_, i) => fish(schooler, { id: `b${i}` })),
    );
    expect(info(save, "a").reasons).toContainEqual({ k: "school", v: 6, n: sp.school });
  });

  it("marks a playful fish and boosts its income by a quarter while the buff lasts", () => {
    const save = quiet();
    const f = save.tanks.pond.fish[0];
    f.buff = T0;
    const plain = info(save, f.id);
    expect(plain.reasons.some((r) => r.k === "playful")).toBe(false);
    f.buff = T0 + 1;
    const playful = info(save, f.id);
    expect(playful.reasons).toContainEqual({ k: "playful", v: 0 });
    expect(playful.income).toBeCloseTo(plain.income * 1.25, 6);
  });
});

describe("timing edges", () => {
  it("hatches eggs and rests fish at exactly their hour", () => {
    const egg = { at: T0 };
    expect(E.eggReady(egg, T0 + C.RULES.eggHatchHours * HOUR - 1)).toBe(false);
    expect(E.eggReady(egg, T0 + C.RULES.eggHatchHours * HOUR)).toBe(true);
    const f = { played: T0 };
    expect(E.playReady(f, T0 + C.RULES.playCooldownHours * HOUR - 1)).toBe(false);
    expect(E.playReady(f, T0 + C.RULES.playCooldownHours * HOUR)).toBe(true);
    expect(E.playReady({ played: 0 }, 0)).toBe(true);
  });

  it("starts the player's day at local midnight", () => {
    const midnight = Date.UTC(2026, 0, 2);
    expect(E.localDay({ tz: 0 }, midnight) - E.localDay({ tz: 0 }, midnight - 1)).toBe(1);
    expect(E.localDay({ tz: 60 }, midnight + 59 * 60000)).toBe(E.localDay({ tz: 0 }, midnight - 1));
    expect(E.localDay({ tz: 60 }, midnight + 60 * 60000)).toBe(E.localDay({ tz: 0 }, midnight));
    expect(E.localDay({}, midnight)).toBe(midnight / DAY);
  });

  it("prices eggs and chores by the tank", () => {
    const save = quiet();
    expect(E.eggPrice(save.tanks.reef, "mystery")).toEqual({
      coins: Math.round(C.EGGS.mystery.price * C.TANKS.reef.costMult),
    });
    expect(E.eggPrice(save.tanks.pond, "golden")).toEqual({ pearls: C.EGGS.golden.pearls });
  });

  it("never sells a fish for nothing", () => {
    for (const s of Object.keys(C.SPECIES))
      for (const stage of [0, 1, 2])
        expect(E.fishSellPrice({ s, v: 0, stage })).toBeGreaterThanOrEqual(1);
    const adult = E.fishSellPrice({ s: "guppy", v: 0, stage: 2 });
    const fry = E.fishSellPrice({ s: "guppy", v: 0, stage: 0 });
    expect(adult).toBeGreaterThan(fry);
  });
});

describe("REQ-AQ-003 idle time", () => {
  it("lets the feeder feed a hungry tank from stock, at most its level a day", () => {
    const save = quiet((s) => {
      const tank = s.tanks.pond;
      tank.up.feeder = 1;
      tank.algae = [];
      for (const f of tank.fish) f.fed = 10;
      s.food = { flakes: 5 };
    });
    const tank = save.tanks.pond;
    const ev = [];
    E.simulate(save, T0 + 10 * 60000, ev);
    const portions = Math.ceil(tank.fish.length / C.FOODS.flakes.portion);
    expect(ev).toContainEqual({ t: "autofeed", tank: "pond", food: "flakes", portions });
    expect(save.food.flakes).toBe(5 - portions);
    expect(tank.autoFed).toHaveLength(1);
    expect(Math.min(...tank.fish.map((f) => f.fed))).toBeGreaterThan(
      10 + C.FOODS.flakes.restore - 5,
    );
    for (const f of tank.fish) f.fed = 10;
    const later = [];
    E.simulate(save, T0 + 3 * HOUR, later);
    expect(later.filter((e) => e.t === "autofeed")).toEqual([]);
    for (const f of tank.fish) f.fed = 10;
    const nextDay = [];
    E.simulate(save, T0 + DAY + HOUR, nextDay);
    expect(nextDay.filter((e) => e.t === "autofeed").length).toBeGreaterThan(0);
  });

  it("leaves the feeder idle without stock, without an upgrade or for a fed tank", () => {
    const run = (edit) => {
      const save = quiet((s) => {
        s.tanks.pond.up.feeder = 1;
        for (const f of s.tanks.pond.fish) f.fed = 10;
        s.food = { flakes: 5 };
        edit(s);
      });
      const ev = [];
      E.simulate(save, T0 + 10 * 60000, ev);
      return ev.filter((e) => e.t === "autofeed");
    };
    expect(run(() => {})).toHaveLength(1);
    expect(run((s) => (s.food = {}))).toEqual([]);
    expect(run((s) => (s.tanks.pond.up.feeder = 0))).toEqual([]);
    expect(run((s) => (s.tanks.pond.fish = []))).toEqual([]);
    expect(
      run((s) => {
        for (const f of s.tanks.pond.fish) f.fed = C.RULES.autoFeedBelow + 5;
      }),
    ).toEqual([]);
  });

  it("lets a cleaner eat algae over time and feed itself on it", () => {
    const cleaner = Object.keys(C.SPECIES).find(
      (s) => C.SPECIES[s].tank === "pond" && C.SPECIES[s].cleans?.algae,
    );
    const save = quiet((s) => {
      const tank = s.tanks.pond;
      tank.fish = [fish(cleaner, { id: "c", fed: 20 })];
      tank.algae = [{ id: "a", x: 0.5, y: 0.5, hp: 1, max: 1 }];
      tank.nextAlgae = T0 + 100 * DAY;
      tank.nextDebris = T0 + 100 * DAY;
    });
    const hours = Math.ceil(1 / C.SPECIES[cleaner].cleans.algae) + 1;
    E.simulate(save, T0 + hours * HOUR);
    expect(save.tanks.pond.algae).toEqual([]);
    expect(save.tanks.pond.crew.algae).toBeLessThanOrEqual(1);
    const plain = quiet((s) => {
      s.tanks.pond.fish = [fish("guppy", { id: "g" })];
      s.tanks.pond.algae = [{ id: "a", x: 0.5, y: 0.5, hp: 1, max: 1 }];
      s.tanks.pond.nextAlgae = T0 + 100 * DAY;
    });
    E.simulate(plain, T0 + hours * HOUR);
    expect(plain.tanks.pond.algae).toHaveLength(1);
    expect(plain.tanks.pond.crew.algae).toBe(0);
  });

  it("lays eggs from two happy adults of a species after its breeding time", () => {
    const save = quiet((s) => {
      const tank = s.tanks.pond;
      tank.up.size = C.UPGRADES.size.cost.length;
      tank.fish = [fish("guppy", { id: "a" }), fish("guppy", { id: "b" })];
      tank.algae = [];
      tank.eggs = [];
      tank.nextAlgae = T0 + 100 * DAY;
      tank.nextDebris = T0 + 100 * DAY;
      s.food = { flakes: 99 };
      tank.up.feeder = C.UPGRADES.feeder.cost.length;
    });
    const happy = E.fishInfo(save, "pond", "a", T0).happiness;
    expect(happy).toBeGreaterThanOrEqual(70);
    const ev = [];
    E.simulate(save, T0 + Math.ceil(C.SPECIES.guppy.breed + 1) * HOUR, ev);
    expect(ev).toContainEqual({ t: "eggs", tank: "pond", s: "guppy" });
    expect(save.tanks.pond.eggs.filter((e) => e.s === "guppy")).toHaveLength(1);
    const lone = quiet((s) => {
      s.tanks.pond.fish = [fish("guppy", { id: "a" })];
      s.tanks.pond.eggs = [];
    });
    E.simulate(lone, T0 + Math.ceil(C.SPECIES.guppy.breed + 1) * HOUR);
    expect(lone.tanks.pond.eggs).toEqual([]);
  });

  it("grows algae faster without a filter", () => {
    const count = (filter) => {
      const save = quiet((s) => {
        s.tanks.pond.up.filter = filter;
        s.tanks.pond.algae = [];
        s.tanks.pond.nextAlgae = T0;
      });
      E.simulate(save, T0 + 3 * DAY);
      return save.tanks.pond.algae.length;
    };
    expect(count(0)).toBeGreaterThan(count(C.UPGRADES.filter.cost.length));
  });
});

describe("idle edges", () => {
  const STEP = 10 * 60000;
  const calm = (edit) =>
    quiet((s) => {
      const tank = s.tanks.pond;
      tank.algae = [];
      tank.debris = [];
      tank.nextAlgae = T0 + 100 * DAY;
      tank.nextDebris = T0 + 100 * DAY;
      edit(s);
    });

  it("turns food left in the water into waste two minutes after the last drop", () => {
    const left = calm((s) => {
      s.tanks.pond.bits = 6;
      s.tanks.pond.waste = 0;
      s.tanks.pond.bitsAt = T0 + STEP - 2 * 60000 - 1;
    });
    E.simulate(left, T0 + STEP);
    expect(left.tanks.pond.bits).toBe(0);
    expect(left.tanks.pond.debris).toHaveLength(2);
    expect(left.tanks.pond.waste).toBe(0);
    const fresh = calm((s) => {
      s.tanks.pond.bits = 6;
      s.tanks.pond.bitsAt = T0 + STEP - 2 * 60000;
    });
    E.simulate(fresh, T0 + STEP);
    expect(fresh.tanks.pond.bits).toBe(6);
  });

  it("turns every three waste into debris until the sand is full", () => {
    const save = calm((s) => {
      s.tanks.pond.waste = 7;
    });
    E.apply(save, { type: "waste", tank: "pond", n: 0 }, T0);
    expect(save.tanks.pond.debris).toHaveLength(2);
    expect(save.tanks.pond.waste).toBe(1);
    const full = calm((s) => {
      s.tanks.pond.debris = Array.from({ length: C.RULES.maxDebris }, (_, i) => ({
        id: `w${i}`,
        x: 0.5,
      }));
      s.tanks.pond.waste = 50;
    });
    E.apply(full, { type: "waste", tank: "pond", n: 0 }, T0);
    expect(full.tanks.pond.debris).toHaveLength(C.RULES.maxDebris);
    expect(full.tanks.pond.waste).toBe(3);
  });

  it("grows a fed young fish to the next stage, not a hungry one or an adult", () => {
    const sp = C.SPECIES.guppy;
    const run = (extra) => {
      const save = calm((s) => {
        s.tanks.pond.fish = [fish("guppy", { id: "y", stage: E.STAGE.FRY, ...extra })];
        s.tanks.pond.up.feeder = 0;
      });
      const ev = [];
      E.simulate(save, T0 + STEP, ev);
      return { f: save.tanks.pond.fish[0], ev };
    };
    const grown = run({ fed: 100, growth: sp.grow - 0.1 });
    expect(grown.f).toMatchObject({ stage: E.STAGE.JUVENILE, growth: 0 });
    expect(grown.ev).toContainEqual({
      t: "grow",
      tank: "pond",
      fish: "y",
      stage: E.STAGE.JUVENILE,
    });
    const hungry = run({ fed: 30, growth: sp.grow - 0.1 });
    expect(hungry.f).toMatchObject({ stage: E.STAGE.FRY, growth: sp.grow - 0.1 });
    const adult = run({ fed: 100, growth: 0, stage: E.STAGE.ADULT });
    expect(adult.f).toMatchObject({ stage: E.STAGE.ADULT, growth: 0 });
  });

  it("does not lay a second clutch of a species or past the clutch limit", () => {
    const pair = (eggs) =>
      calm((s) => {
        s.tanks.pond.up.size = C.UPGRADES.size.cost.length;
        s.tanks.pond.fish = [fish("guppy", { id: "a" }), fish("guppy", { id: "b" })];
        s.tanks.pond.eggs = eggs;
        s.tanks.pond.breed = { guppy: C.SPECIES.guppy.breed };
      });
    const own = pair([{ id: "g", s: "guppy", at: T0, x: 0.5 }]);
    E.simulate(own, T0 + STEP);
    expect(own.tanks.pond.eggs).toHaveLength(1);
    expect(own.tanks.pond.breed.guppy).toBe(C.SPECIES.guppy.breed);
    const other = Object.keys(C.SPECIES).find((s) => s !== "guppy");
    const full = pair(
      Array.from({ length: C.RULES.maxEggClutches }, (_, i) => ({
        id: `o${i}`,
        s: other,
        at: T0,
        x: 0.5,
      })),
    );
    E.simulate(full, T0 + STEP);
    expect(full.tanks.pond.eggs).toHaveLength(C.RULES.maxEggClutches);
    const ready = pair([]);
    const ev = [];
    E.simulate(ready, T0 + STEP, ev);
    expect(ev).toContainEqual({ t: "eggs", tank: "pond", s: "guppy" });
    expect(ready.tanks.pond.breed.guppy).toBe(0);
  });
});

describe("feeding points", () => {
  it.each([
    [100, 20],
    [60, 20],
    [59.9, 5],
    [30, 5],
    [29.9, -15],
    [10, -15],
    [9.9, -35],
  ])("gives a fish fed %s happiness %s for food", (fed, pts) => {
    const save = quiet();
    const f = save.tanks.pond.fish[0];
    f.fed = fed;
    expect(E.fishInfo(save, "pond", f.id, T0).reasons).toContainEqual({ k: "fed", v: pts });
  });
});

describe("trophy counts", () => {
  it("counts fish, open tanks, species and rare colours found, and the level", () => {
    const save = quiet((s) => {
      s.dex = { guppy: 0b111, neon: 0b001, tetra: 0, platy: 0b100, snail: 0b001 };
      s.tanks.amazon.unlocked = true;
      s.tanks.reef.unlocked = true;
      s.stats.fed = 9;
    });
    // Every count differs from the next case's, so a case that falls through shows.
    expect(E.statValue(save, "speciesFound")).toBe(4);
    expect(E.statValue(save, "raresFound")).toBe(3);
    expect(E.statValue(save, "fishOwned")).toBe(2);
    expect(E.statValue(save, "tanksUnlocked")).toBe(3);
    expect(E.statValue(save, "level")).toBe(C.RULES.maxLevel);
    expect(E.statValue(save, "fed")).toBe(9);
    expect(E.statValue(save, "nothing")).toBe(0);
  });
});

describe("REQ-AQ-008 migrate", () => {
  it("starts over for anything that is not a current save", () => {
    for (const bad of [null, 7, "x", {}, { v: 1, tanks: {} }, { v: E.SAVE_VERSION }]) {
      const save = E.migrate(bad, T0);
      expect(save.v).toBe(E.SAVE_VERSION);
      expect(save.tanks.pond.unlocked).toBe(true);
    }
  });

  it("repairs wrong types and drops what the catalog no longer has", () => {
    const save = E.createSave(T0, 1);
    Object.assign(save, {
      pearls: -4,
      xp: -1,
      coins: "lots",
      level: 99,
      food: { flakes: -2, cake: 3 },
      dex: { guppy: 3, dodo: 1 },
      ach: ["nope", C.ACHIEVEMENTS[0].id],
      daily: { goals: [{ k: "feed", n: 1, p: 0 }, { k: "dance" }, null], visited: "pond" },
      active: "atlantis",
    });
    save.tanks.pond.fish.push({ id: "x", s: "neon" }, { id: "y", s: "dodo" }, null);
    save.tanks.pond.eggs = [
      { id: "e", s: "dodo" },
      { id: "g", s: "guppy", at: T0 },
    ];
    save.tanks.pond.algae = "green";
    save.tanks.pond.up = { filter: 2 };
    save.tanks.pond.decor = [
      { d: "pebbles", x: 0.5, row: "front" },
      { d: "cake", x: 0.5, row: "front" },
      { d: "pebbles", x: Number.NaN, row: "front" },
      null,
    ];
    const m = E.migrate(save, T0);
    expect(m).toMatchObject({
      pearls: 0,
      xp: 0,
      coins: 0,
      level: C.RULES.maxLevel,
      active: "pond",
    });
    expect(m.food).toEqual({ flakes: 0 });
    expect(m.dex).toEqual({ guppy: 3 });
    expect(m.ach).toEqual([C.ACHIEVEMENTS[0].id]);
    expect(m.daily).toMatchObject({ day: -1, bonus: false, streak: 0, lastFull: -1, visited: [] });
    expect(m.daily.goals).toEqual([{ k: "feed", n: 1, p: 0 }]);
    expect(m.tanks.pond.fish.map((f) => f.s)).toEqual(["guppy", "guppy"]);
    expect(m.tanks.pond.eggs.map((e) => e.id)).toEqual(["g"]);
    expect(m.tanks.pond.algae).toEqual([]);
    expect(m.tanks.pond.up).toMatchObject({ filter: 2, size: 0, feeder: 0, chest: 0 });
    expect(m.tanks.pond.crew).toEqual(expect.objectContaining({ algae: 0, debris: 0 }));
    expect(m.tanks.pond.decor).toHaveLength(2);
    expect(m.tanks.pond.decor[0]).toMatchObject({ d: "pebbles", x: 0.5, row: "front", at: 0 });
    expect(typeof m.tanks.pond.decor[0].id).toBe("string");
    expect(m.tanks.amazon.unlocked).toBe(false);
  });

  it("keeps the active tank when it is open", () => {
    const save = E.createSave(T0, 1);
    save.tanks.amazon.unlocked = true;
    save.active = "amazon";
    expect(E.migrate(save, T0).active).toBe("amazon");
    save.tanks.amazon.unlocked = false;
    expect(E.migrate(save, T0).active).toBe("pond");
  });

  it("refuses to guess at a save whose tanks cannot be read", () => {
    const save = E.createSave(T0, 1);
    save.tanks = [];
    expect(() => E.migrate(save, T0)).toThrow("Unreadable save: tanks");
  });
});
