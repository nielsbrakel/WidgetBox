import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");

// A simple player bot used by the pacing test: visits a few times a day, does every chore,
// feeds, plays, hatches, buys the best affordable fish/decor/upgrades and unlocks tanks.

function visit(save, now) {
  const act = (a) => E.apply(save, a, now);
  E.simulate(save, now);
  for (const id of E.TANK_IDS) {
    if (!save.tanks[id].unlocked) {
      const r = act({ type: "unlockTank", tank: id });
      if (!r.ok) continue;
    }
    const tank = save.tanks[id];
    for (const d of [...tank.drops]) act({ type: "collect", tank: id, id: d.id });
    for (const a of [...tank.algae])
      for (let i = 0; i < 6; i++) act({ type: "scrub", tank: id, id: a.id });
    for (const d of [...tank.debris]) act({ type: "vacuum", tank: id, id: d.id });
    for (const f of tank.fish) {
      const food = C.SPECIES[f.s].eats.find((k) => C.FOODS[k].level <= save.level);
      if (!food) continue;
      if (!(save.food[food] > 0)) act({ type: "buyFood", food });
      while (f.fed < 75 && save.food[food] > 0) {
        if (tank.bits <= 0) act({ type: "drop", tank: id, food });
        if (!act({ type: "eat", tank: id, fish: f.id, food }).ok) break;
      }
      act({ type: "play", tank: id, fish: f.id });
    }
    if (tank.bits > 0) act({ type: "waste", tank: id, n: tank.bits });
    for (const e of [...tank.eggs]) {
      if (!act({ type: "hatch", tank: id, id: e.id }).ok)
        act({ type: "hatch", tank: id, id: e.id, sell: true });
    }
    for (const kind of ["filter", "chest", "size", "feeder"])
      act({ type: "upgrade", tank: id, kind });
    const species = Object.keys(C.SPECIES)
      .filter((s) => C.SPECIES[s].tank === id)
      .sort(
        (a, b) =>
          C.SPECIES[b].income / C.SPECIES[b].space - C.SPECIES[a].income / C.SPECIES[a].space,
      );
    for (const s of species) while (act({ type: "buyFish", tank: id, s }).ok);
    if (save.pearls >= 40) act({ type: "buyEgg", tank: id, kind: "golden" });
    const mystery = E.eggPrice(tank, "mystery").coins;
    if (save.coins >= mystery * 5) act({ type: "buyEgg", tank: id, kind: "mystery" });
    for (const d of Object.keys(C.DECOR).filter(
      (k) => C.DECOR[k].tank === id || !C.DECOR[k].tank,
    )) {
      if (C.DECOR[d].price)
        act({ type: "buyDecor", tank: id, d, x: 0.5, row: E.decorLayers(d)[0] });
    }
  }
}

const T0 = Date.UTC(2026, 0, 1, 8);
const H = E.HOUR;
const clone = (o) => JSON.parse(JSON.stringify(o));

function tutorial(save, now) {
  const pond = save.tanks.pond;
  const act = (a) => E.apply(save, a, now);
  expect(act({ type: "collect", tank: "pond", id: pond.drops[0].id }).ok).toBe(true);
  let eaten = 0;
  for (const f of [...pond.fish, ...pond.fish]) {
    if (pond.bits <= 0) act({ type: "drop", tank: "pond", food: "flakes" });
    if (act({ type: "eat", tank: "pond", fish: f.id, food: "flakes" }).ok) eaten++;
  }
  expect(eaten).toBeGreaterThanOrEqual(3);
  expect(act({ type: "scrub", tank: "pond", id: pond.algae[0].id }).ok).toBe(true);
  expect(act({ type: "buyDecor", tank: "pond", d: "anubias", x: 0.05, row: "front" }).ok).toBe(
    true,
  );
  expect(act({ type: "buyFish", tank: "pond", s: "guppy" }).ok).toBe(true);
}

describe("REQ-AQ-002 REQ-AQ-003 REQ-AQ-004 REQ-AQ-008 aquarium engine", () => {
  it("creates a small, playable starter save", () => {
    const save = E.createSave(T0, 7);
    const pond = save.tanks.pond;
    expect(save.v).toBe(E.SAVE_VERSION);
    expect(pond.unlocked).toBe(true);
    expect(pond.fish).toHaveLength(2);
    expect(pond.fish.every((f) => f.fed < 92)).toBe(true);
    expect(pond.drops).toHaveLength(1);
    expect(pond.algae).toHaveLength(1);
    expect(JSON.stringify(save).length).toBeLessThan(4096);
  });

  it("walks through the tutorial and then hands out daily goals", () => {
    const save = E.createSave(T0, 7);
    tutorial(save, T0 + 60000);
    expect(save.tut).toBe(C.TUTORIAL.length);
    expect(save.daily.goals).toHaveLength(C.RULES.goalsPerDay);
  });

  it("is deterministic for the same seed, actions and clock", () => {
    const run = () => {
      const save = E.createSave(T0, 99);
      tutorial(save, T0 + 1000);
      for (let d = 0; d < 5; d++) visit(save, T0 + d * E.DAY + 3 * H);
      return JSON.stringify(save);
    };
    expect(run()).toBe(run());
  });

  it("catches up idle time but caps coins at the chest and idle time at a week", () => {
    const save = E.createSave(T0, 3);
    const pond = save.tanks.pond;
    const away = E.simulate(save, T0 + 12 * H);
    expect(away.hours).toBeCloseTo(12);
    const stored = pond.drops.reduce((n, d) => n + d.v, 0);
    expect(stored).toBeLessThanOrEqual(E.coinCap(pond) + 5);
    expect(pond.drops.length).toBeLessThanOrEqual(C.RULES.maxDrops);

    const late = E.createSave(T0, 3);
    E.simulate(late, T0 + 400 * E.DAY);
    expect(late.t).toBe(T0 + 400 * E.DAY);
    expect(late.tanks.pond.algae.length).toBeLessThanOrEqual(C.RULES.maxAlgae);
    expect(late.tanks.pond.debris.length).toBeLessThanOrEqual(C.RULES.maxDebris);
  });

  it("does nothing when no time passed", () => {
    const save = E.createSave(T0, 3);
    const before = JSON.stringify(save);
    E.simulate(save, T0);
    expect(JSON.stringify(save)).toBe(before);
  });

  it("rejects bad actions without touching the save", () => {
    const save = E.createSave(T0, 3);
    E.simulate(save, T0 + H);
    const cases = [
      [{ type: "nope" }, "unknown"],
      [{ type: "__proto__" }, "unknown"],
      [{ type: "buyFish", tank: "pond", s: "moray" }, "invalid"],
      [{ type: "buyFish", tank: "pond", s: "goldfish" }, "level"],
      [{ type: "buyFish", tank: "reef", s: "clownfish" }, "invalid"],
      [{ type: "unlockTank", tank: "amazon" }, "level"],
      [{ type: "scrub", tank: "pond", id: "a999" }, "gone"],
      [{ type: "buyDecor", tank: "pond", d: "castle", x: 0.2, row: "back" }, "level"],
      [{ type: "buyDecor", tank: "pond", d: "vallisneria", x: 0.2, row: "front" }, "fit"],
      [{ type: "eat", tank: "pond", fish: save.tanks.pond.fish[0].id, food: "flakes" }, "noBits"],
      [{ type: "buyEgg", tank: "pond", kind: "golden" }, "level"],
      [{ type: "buyEgg", tank: "pond", kind: "nope" }, "invalid"],
      // Actions on a locked tank.
      [{ type: "drop", tank: "reef", food: "flakes" }, "invalid"],
      [{ type: "eat", tank: "reef", fish: save.tanks.pond.fish[0].id, food: "flakes" }, "invalid"],
      [{ type: "buyEgg", tank: "reef", kind: "mystery" }, "invalid"],
      [{ type: "upgrade", tank: "reef", kind: "size" }, "invalid"],
    ];
    for (const [action, error] of cases) {
      const before = JSON.stringify(save);
      const r = E.apply(save, action, T0 + H);
      expect(r, JSON.stringify(action)).toMatchObject({ ok: false, error });
      expect(JSON.stringify(save)).toBe(before);
    }
  });

  it("migrates unknown or broken saves", () => {
    expect(E.migrate(null, T0).v).toBe(E.SAVE_VERSION);
    expect(E.migrate({ v: 1, coins: 5 }, T0).coins).toBe(C.RULES.startCoins);

    const save = E.createSave(T0, 3);
    save.tanks.pond.fish.push({ ...save.tanks.pond.fish[0], id: "fX", s: "removed_species" });
    delete save.stats;
    const out = E.migrate(clone(save), T0);
    expect(out.tanks.pond.fish.map((f) => f.s)).not.toContain("removed_species");
    expect(out.stats.fed).toBe(0);
  });

  // The server keeps a save that throws here aside and starts over (server.js load).
  it.each([[[]], [5], ["pond"]])("refuses a save whose tanks are %j", (tanks) => {
    expect(() => E.migrate({ v: E.SAVE_VERSION, tanks }, T0)).toThrow("Unreadable save");
  });

  it("sells mystery eggs for coins and golden eggs that hatch a missing rare", () => {
    const save = E.createSave(T0, 11);
    save.level = 5;
    save.coins = 1000;
    save.pearls = 50;
    let r = E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, T0);
    expect(r.ok).toBe(true);
    expect(save.coins).toBe(1000 - C.EGGS.mystery.price);

    r = E.apply(save, { type: "buyEgg", tank: "pond", kind: "golden" }, T0);
    expect(r.ok).toBe(true);
    expect(save.pearls).toBe(50 - C.EGGS.golden.pearls);
    const golden = save.tanks.pond.eggs.find((e) => e.id === r.result.egg);
    expect(golden.m).toBe(2);

    expect(E.apply(save, { type: "hatch", tank: "pond", id: golden.id }, T0 + H).error).toBe(
      "notReady",
    );
    const hatched = E.apply(save, { type: "hatch", tank: "pond", id: golden.id }, T0 + 3 * H);
    expect(hatched.ok).toBe(true);
    expect(hatched.result.born).toHaveLength(1);
    expect(hatched.result.born[0].v).toBeGreaterThan(0);
    expect(save.dex[golden.s] & (1 << hatched.result.born[0].v)).toBeTruthy();

    E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, T0 + 3 * H);
    E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, T0 + 3 * H);
    expect(E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, T0 + 3 * H).error).toBe(
      "eggsFull",
    );
  });

  it("paces a diligent player over weeks, not days", () => {
    const save = E.createSave(T0, 42);
    const at = (day) => {
      for (; at.d < day; at.d++) for (const h of [0, 6, 13]) visit(save, T0 + at.d * E.DAY + h * H);
      return save;
    };
    at.d = 0;
    expect(at(3).tanks.amazon.unlocked).toBe(false);
    expect(at(14).tanks.amazon.unlocked).toBe(true);
    expect(at(25).level).toBeLessThan(C.RULES.maxLevel);
    expect(E.statValue(save, "raresFound")).toBeLessThan(44);
    expect(at(90).level).toBe(C.RULES.maxLevel);
    expect(E.TANK_IDS.every((t) => save.tanks[t].unlocked)).toBe(true);
  });

  it("ignores inherited property names and wrong types in actions", () => {
    const save = E.createSave(T0, 3);
    E.simulate(save, T0 + H);
    const attacks = [
      { type: "unlockTank", tank: "constructor" },
      { type: "setTank", tank: "__proto__" },
      { type: "buyFood", food: "toString" },
      { type: "upgrade", tank: "pond", kind: "constructor" },
      { type: "buyFish", tank: "pond", s: "hasOwnProperty" },
      { type: "buyDecor", tank: "pond", d: "anubias", x: "0.4", row: "front" },
      { type: "buyDecor", tank: "pond", d: "anubias", x: 0.4, row: "constructor" },
      { type: "waste", tank: "pond", n: 1e9 },
      { type: "collect", tank: ["pond"] },
      { type: "constructor" },
      "collect",
      null,
    ];
    for (const action of attacks) {
      const before = JSON.stringify(save);
      const r = E.apply(save, action, T0 + H);
      expect(r.ok, JSON.stringify(action)).toBe(false);
      expect(JSON.stringify(save)).toBe(before);
    }
    expect(Object.hasOwn(Object, "unlocked")).toBe(false);
    expect(E.tankInfo(save, "pond", T0 + H)).toBeTruthy();
  });

  it("repairs corrupt saves instead of crashing", () => {
    const save = E.createSave(T0, 3);
    Object.assign(save, { coins: null, level: "x", active: "constructor", ach: "nope" });
    save.tanks.pond.fish = null;
    save.tanks.pond.decor = [
      { id: "d1", d: "castle" },
      { id: "d2", d: "anemone" },
    ];
    const out = E.migrate(save, T0);
    expect(out.coins).toBe(0);
    expect(out.level).toBe(1);
    expect(out.active).toBe("pond");
    expect(out.tanks.pond.fish).toEqual([]);
    expect(out.tanks.pond.decor[0].d).toBe("castle");
    expect(out.tanks.pond.decor).toHaveLength(1);
    expect(() => E.simulate(out, T0 + 5 * H)).not.toThrow();
  });

  it("moves decor from old slot-based saves onto the free layers", () => {
    const save = E.createSave(T0, 3);
    save.tanks.pond.decor = [null, { id: "d8", d: "vallisneria", at: T0 }, null, null];
    save.tanks.pond.decor[3] = { id: "d9", d: "driftwood", at: T0 };
    save.tanks.pond.decor[5] = { id: "d10", d: "pebbles" };
    const out = E.migrate(save, T0);
    expect(out.tanks.pond.decor.map((d) => [d.d, d.x, d.row])).toEqual([
      ["vallisneria", 0.37, "back"],
      ["driftwood", 0.78, "back"],
      ["pebbles", 0.27, "front"],
    ]);
    expect(out.tanks.pond.decor[2].at).toBe(0);
  });

  it("places, moves and sells decor freely within the layers it fits", () => {
    const save = E.createSave(T0, 3);
    save.coins = 5000;
    save.level = 10;
    const act = (a) => E.apply(save, a, T0);
    const pond = save.tanks.pond;
    expect(E.decorLayers("spider_wood")).toEqual(["back", "mid"]);
    expect(E.decorLayers("hairgrass")).toEqual(["back", "mid", "front"]);
    expect(
      act({ type: "buyDecor", tank: "pond", d: "spider_wood", x: 0.5, row: "front" }).error,
    ).toBe("fit");
    expect(act({ type: "buyDecor", tank: "pond", d: "spider_wood", x: 1.5, row: "mid" }).ok).toBe(
      false,
    );
    expect(act({ type: "buyDecor", tank: "pond", d: "spider_wood", x: 0.99, row: "mid" }).ok).toBe(
      true,
    );
    const wood = pond.decor.at(-1);
    expect(wood.x).toBe(0.97);
    // Plenty of plants fit, up to the per-tank cap.
    while (act({ type: "buyDecor", tank: "pond", d: "hairgrass", x: 0.3, row: "front" }).ok);
    expect(pond.decor).toHaveLength(C.RULES.maxDecor);
    expect(act({ type: "moveDecor", tank: "pond", id: wood.id, x: 0.2, row: "back" }).ok).toBe(
      true,
    );
    expect(pond.decor.at(-1)).toMatchObject({ id: wood.id, x: 0.2, row: "back" });
    expect(act({ type: "moveDecor", tank: "pond", id: wood.id, x: 0.2, row: "front" }).error).toBe(
      "fit",
    );
    expect(act({ type: "sellDecor", tank: "pond", id: wood.id }).ok).toBe(true);
    expect(pond.decor.some((d) => d.id === wood.id)).toBe(false);
  });

  it("makes shoaling fish happier in a proper school", () => {
    const save = E.createSave(T0, 3);
    save.coins = 5000;
    const act = (a) => E.apply(save, a, T0);
    act({ type: "buyFish", tank: "pond", s: "white_cloud" });
    const pond = save.tanks.pond;
    const lonely = E.happiness(pond.fish.at(-1), pond, T0).reasons.find((r) => r.k === "school");
    expect(lonely.v).toBeLessThan(0);
    for (let i = 0; i < 5; i++) act({ type: "buyFish", tank: "pond", s: "white_cloud" });
    const school = E.happiness(pond.fish.at(-1), pond, T0).reasons.find((r) => r.k === "school");
    expect(school.v).toBeGreaterThan(0);
  });

  it("reaches the same save whether time passes in seconds or in one jump", () => {
    const a = E.createSave(T0, 21);
    const b = clone(a);
    tutorial(a, T0 + 1000);
    tutorial(b, T0 + 1000);
    for (let t = T0 + 1000; t <= T0 + 6 * H; t += 1000) E.simulate(a, t);
    E.simulate(b, T0 + 6 * H);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("only offers a visit goal that can be finished", () => {
    for (let seed = 1; seed < 40; seed++) {
      const save = E.createSave(T0, seed);
      tutorial(save, T0 + 1000);
      save.level = 6;
      save.tanks.amazon.unlocked = true;
      E.simulate(save, T0 + E.DAY);
      const visit = save.daily.goals.find((g) => g.k === "visit");
      if (visit) expect(visit.n).toBeLessThanOrEqual(1);
    }
  });
});

describe("living decor", () => {
  it("grows from a cutting to full size and then flowers now and then", () => {
    const item = { id: "d7", d: "vallisneria", at: T0 };
    expect(E.decorGrowth(item, T0).g).toBeCloseTo(C.GROWTH.plant.start);
    expect(E.decorGrowth(item, T0 + E.DAY).g).toBeGreaterThan(0.3);
    expect(E.decorGrowth(item, T0 + 3 * E.DAY).g).toBe(1);
    let blooms = 0;
    for (let h = 0; h < 96; h++)
      if (E.decorGrowth(item, T0 + 4 * E.DAY + h * H).bloom > 0) blooms++;
    expect(blooms).toBeGreaterThan(0);
    expect(blooms).toBeLessThan(48);
  });

  it("treats decor from older saves as mature and ignores non-living decor", () => {
    const save = E.createSave(T0, 3);
    delete save.tanks.pond.decor[0].at;
    const out = E.migrate(save, T0);
    expect(E.decorGrowth(out.tanks.pond.decor[0], T0).g).toBe(1);
    expect(E.decorGrowth({ id: "d1", d: "pebbles" }, T0)).toBeNull();
  });

  it("plants bought today start small", () => {
    const save = E.createSave(T0, 3);
    save.coins = 500;
    const buy = { type: "buyDecor", tank: "pond", d: "anubias", x: 0.4, row: "front" };
    expect(E.apply(save, buy, T0).ok).toBe(true);
    expect(E.decorGrowth(save.tanks.pond.decor.at(-1), T0).g).toBeLessThan(0.5);
  });
});

// A save past the tutorial with plenty to spend, so single actions can be checked in isolation.
function richSave(level = 30) {
  const save = E.createSave(T0, 7);
  E.simulate(save, T0);
  Object.assign(save, { tut: C.TUTORIAL.length, level, coins: 1e7, pearls: 1000 });
  for (const id of E.TANK_IDS) save.tanks[id].unlocked = true;
  return save;
}

// Locks the last tank again and names it: actions on a locked tank are refused.
function lock(save) {
  save.tanks.abyss.unlocked = false;
  return "abyss";
}

describe("aquarium actions", () => {
  const now = T0 + 10 * 60000;

  it("sells a fish for half its value and reports a fish that is gone", () => {
    const save = richSave();
    const fish = save.tanks.pond.fish[0];
    const price = E.fishSellPrice(fish);
    const coins = save.coins;
    expect(E.apply(save, { type: "sellFish", tank: "pond", fish: fish.id }, now)).toMatchObject({
      ok: true,
      result: { coins: price },
    });
    expect(save.coins).toBe(coins + price);
    expect(E.apply(save, { type: "sellFish", tank: "pond", fish: fish.id }, now).error).toBe(
      "gone",
    );
    expect(E.apply(save, { type: "sellFish", tank: lock(save), fish: "f1" }, now).error).toBe(
      "invalid",
    );
  });

  it("buys decor with coins or pearls and refuses what does not fit or cannot be paid", () => {
    const save = richSave();
    const buy = (d, extra = {}) =>
      E.apply(save, { type: "buyDecor", tank: "pond", d, x: 0.5, row: "front", ...extra }, now);
    const pearls = save.pearls;
    const bought = buy("golden_chest");
    expect(bought.ok).toBe(true);
    const rewards = bought.ev.reduce((sum, e) => sum + (e.pearls || 0), 0);
    expect(save.pearls).toBe(pearls - C.DECOR.golden_chest.pearls + rewards);
    expect(buy("idol").error).toBe("invalid");
    expect(buy("anubias", { x: "left" }).error).toBe("invalid");
    save.pearls = 0;
    expect(buy("golden_chest").error).toBe("pearls");
    save.coins = 0;
    expect(buy("anubias").error).toBe("coins");
    save.coins = 1e7;
    while (save.tanks.pond.decor.length < C.RULES.maxDecor) expect(buy("anubias").ok).toBe(true);
    expect(buy("anubias").error).toBe("slot");
  });

  it("moves and sells decor, returning part of the price", () => {
    const save = richSave();
    const pond = save.tanks.pond;
    const [first] = pond.decor;
    expect(E.apply(save, { type: "moveDecor", tank: "pond", id: "nope", x: 0.5 }, now).error).toBe(
      "invalid",
    );
    expect(
      E.apply(save, { type: "moveDecor", tank: lock(save), id: first.id, x: 0.5 }, now).error,
    ).toBe("invalid");
    E.apply(save, { type: "buyDecor", tank: "pond", d: "golden_chest", x: 0.5, row: "front" }, now);
    const chest = pond.decor.at(-1);
    const pearls = save.pearls;
    expect(E.apply(save, { type: "sellDecor", tank: "pond", id: chest.id }, now).result).toEqual({
      pearls: Math.floor(C.DECOR.golden_chest.pearls * C.RULES.decorSellReturn),
    });
    expect(save.pearls).toBeGreaterThan(pearls);
    expect(E.apply(save, { type: "sellDecor", tank: "pond", id: chest.id }, now).error).toBe(
      "gone",
    );
    expect(E.apply(save, { type: "sellDecor", tank: lock(save), id: chest.id }, now).error).toBe(
      "invalid",
    );
  });

  it("buys food packs and upgrades until the last level", () => {
    const save = richSave(1);
    expect(E.apply(save, { type: "buyFood", food: "krill" }, now).error).toBe("level");
    save.coins = 0;
    expect(E.apply(save, { type: "buyFood", food: "flakes" }, now).error).toBe("coins");
    expect(E.apply(save, { type: "upgrade", tank: "pond", kind: "size" }, now).error).toBe("coins");
    save.coins = 1e7;
    expect(E.apply(save, { type: "upgrade", tank: "pond", kind: "magic" }, now).error).toBe(
      "invalid",
    );
    for (let i = 0; i < C.UPGRADES.size.cost.length; i++)
      expect(E.apply(save, { type: "upgrade", tank: "pond", kind: "size" }, now).ok).toBe(true);
    expect(E.apply(save, { type: "upgrade", tank: "pond", kind: "size" }, now).error).toBe("max");
  });

  it("unlocks a tank once, when the level and coins allow it", () => {
    const save = E.createSave(T0, 7);
    save.level = C.TANKS.amazon.unlockLevel;
    expect(E.apply(save, { type: "unlockTank", tank: "amazon" }, now).error).toBe("coins");
    save.coins = C.TANKS.amazon.unlockCost;
    const r = E.apply(save, { type: "unlockTank", tank: "amazon" }, now);
    expect(r.ok).toBe(true);
    expect(r.ev).toContainEqual({ t: "tank", id: "amazon" });
    expect(save.active).toBe("amazon");
    expect(E.apply(save, { type: "unlockTank", tank: "amazon" }, now).error).toBe("invalid");
    expect(E.apply(save, { type: "unlockTank", tank: "lake" }, now).error).toBe("invalid");
  });

  it("switches tanks, counting the first visit of the day towards a visit goal", () => {
    const save = richSave();
    E.simulate(save, now);
    save.daily.goals = [{ k: "visit", n: 1, p: 0, done: false }];
    save.daily.visited = ["pond"];
    expect(E.apply(save, { type: "setTank", tank: lock(save) }, now).error).toBe("invalid");
    expect(E.apply(save, { type: "setTank", tank: "reef" }, now).ok).toBe(true);
    expect(save.active).toBe("reef");
    expect(save.daily.visited).toContain("reef");
    expect(save.daily.goals[0].done).toBe(true);
    E.apply(save, { type: "setTank", tank: "reef" }, now);
    expect(save.daily.visited.filter((t) => t === "reef")).toHaveLength(1);
  });

  it("stores the time zone offset in whole minutes within a day", () => {
    const save = richSave();
    expect(E.apply(save, { type: "setTz", tz: -120.4 }, now).ok).toBe(true);
    expect(save.tz).toBe(-120);
    expect(E.apply(save, { type: "setTz", tz: 2000 }, now).error).toBe("invalid");
    expect(save.tz).toBe(-120);
  });

  it("hatches a clutch into the free space and sells the rest only when asked", () => {
    const save = richSave();
    const pond = save.tanks.pond;
    pond.eggs.push({ id: "e1", s: "guppy", at: now - 3 * H, x: 0.3 });
    pond.eggs.push({ id: "e2", s: "guppy", at: now, x: 0.4 });
    expect(E.apply(save, { type: "hatch", tank: "pond", id: "e2" }, now).error).toBe("notReady");
    expect(E.apply(save, { type: "hatch", tank: "pond", id: "nope" }, now).error).toBe("gone");
    expect(E.apply(save, { type: "hatch", tank: lock(save), id: "e1" }, now).error).toBe("invalid");
    while (E.usedSpace(pond) < E.capacity(pond))
      expect(E.apply(save, { type: "buyFish", tank: "pond", s: "guppy" }, now).ok).toBe(true);
    expect(E.apply(save, { type: "hatch", tank: "pond", id: "e1" }, now).error).toBe("full");
    const sold = E.apply(save, { type: "hatch", tank: "pond", id: "e1", sell: true }, now);
    expect(sold.ok).toBe(true);
    expect(sold.result.born).toEqual([]);
    expect(sold.result.soldFor).toBeGreaterThan(0);
  });

  it("refuses eggs and fish the tank has no room or level for", () => {
    const save = richSave(1);
    const pond = save.tanks.pond;
    expect(E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, now).error).toBe(
      "level",
    );
    save.level = 30;
    save.coins = 0;
    expect(E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, now).error).toBe(
      "coins",
    );
    save.pearls = 0;
    expect(E.apply(save, { type: "buyEgg", tank: "pond", kind: "golden" }, now).error).toBe(
      "pearls",
    );
    expect(E.apply(save, { type: "buyFish", tank: "pond", s: "guppy" }, now).error).toBe("coins");
    save.coins = 1e7;
    for (let i = 0; i < C.RULES.maxEggClutches; i++)
      expect(E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, now).ok).toBe(true);
    expect(E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, now).error).toBe(
      "eggsFull",
    );
    while (E.usedSpace(pond) < E.capacity(pond))
      expect(E.apply(save, { type: "buyFish", tank: "pond", s: "guppy" }, now).ok).toBe(true);
    expect(E.apply(save, { type: "buyFish", tank: "pond", s: "guppy" }, now).error).toBe("space");
    save.tanks.reef.up.size = 5;
    E.apply(save, { type: "buyFish", tank: "reef", s: "moray" }, now);
    expect(E.apply(save, { type: "buyFish", tank: "reef", s: "moray" }, now).error).toBe("max");
  });

  it("feeds, plays and cleans with clear errors for missing things", () => {
    const save = richSave();
    const pond = save.tanks.pond;
    const fish = pond.fish[0];
    save.food.flakes = 0;
    expect(E.apply(save, { type: "drop", tank: "pond", food: "flakes" }, now).error).toBe("noFood");
    expect(E.apply(save, { type: "drop", tank: "pond", food: "cake" }, now).error).toBe("invalid");
    expect(
      E.apply(save, { type: "eat", tank: "pond", fish: "nope", food: "flakes" }, now).error,
    ).toBe("invalid");
    expect(
      E.apply(save, { type: "eat", tank: "pond", fish: fish.id, food: "krill" }, now).error,
    ).toBe("invalid");
    expect(E.apply(save, { type: "play", tank: "pond", fish: "nope" }, now).error).toBe("invalid");
    expect(E.apply(save, { type: "play", tank: "pond", fish: fish.id }, now).ok).toBe(true);
    expect(E.apply(save, { type: "play", tank: "pond", fish: fish.id }, now).error).toBe("tired");
    expect(E.apply(save, { type: "vacuum", tank: "pond", id: "nope" }, now).error).toBe("gone");
    expect(E.apply(save, { type: "collect", tank: lock(save) }, now).error).toBe("tank");
    for (const type of ["waste", "scrub", "vacuum", "play"])
      expect(E.apply(save, { type, tank: lock(save), id: "x", fish: "x" }, now).error).toBe(
        "invalid",
      );
  });

  it("collects every coin at once when no id is given", () => {
    const save = richSave();
    const pond = save.tanks.pond;
    pond.drops = [
      { id: "c1", x: 0.2, v: 4 },
      { id: "c2", x: 0.4, v: 6 },
    ];
    expect(E.apply(save, { type: "collect", tank: "pond" }, now).result).toEqual({ coins: 10 });
    expect(pond.drops).toEqual([]);
    expect(E.apply(save, { type: "collect", tank: "pond" }, now).error).toBe("gone");
  });
});

describe("aquarium cleanup crew", () => {
  it("lets algae eaters graze and debris eaters tidy up", () => {
    const save = richSave();
    const pond = save.tanks.pond;
    E.apply(save, { type: "buyFish", tank: "pond", s: "snail" }, T0);
    const snail = pond.fish.find((f) => f.s === "snail");
    snail.fed = 10;
    pond.algae = [{ id: "a1", x: 0.3, y: 0.3, hp: 1, max: 1, at: T0 }];
    E.simulate(save, T0 + 12 * H);
    expect(pond.algae.find((a) => a.id === "a1")).toBeUndefined();

    const amazon = save.tanks.amazon;
    amazon.up.size = 5;
    E.apply(save, { type: "buyFish", tank: "amazon", s: "cory" }, T0 + 12 * H);
    amazon.debris = [{ id: "w1", x: 0.3, at: T0 }];
    E.simulate(save, T0 + 24 * H);
    expect(amazon.debris.find((d) => d.id === "w1")).toBeUndefined();
  });

  it("feeds only the hungriest crew member for each bite", () => {
    const run = (algae) => {
      const save = richSave();
      const pond = save.tanks.pond;
      for (let i = 0; i < 2; i++)
        expect(E.apply(save, { type: "buyFish", tank: "pond", s: "snail" }, T0).ok).toBe(true);
      const [full, hungry] = pond.fish.filter((f) => f.s === "snail");
      full.fed = 60;
      hungry.fed = 20;
      pond.algae = algae;
      E.simulate(save, T0 + 4 * H);
      return { full: full.fed, hungry: hungry.fed, algae: pond.algae };
    };
    const grazed = run([{ id: "a1", x: 0.3, y: 0.3, hp: 1, max: 1, at: T0 }]);
    const control = run([]);
    expect(grazed.algae).toEqual([]);
    expect(grazed.hungry).toBeCloseTo(control.hungry + 12);
    expect(grazed.full).toBeCloseTo(control.full);
  });
});

describe("aquarium read models", () => {
  it("describes a fish for its card", () => {
    const save = richSave();
    const fish = save.tanks.pond.fish[0];
    const info = E.fishInfo(save, "pond", fish.id, T0);
    expect(info).toMatchObject({ fish, stage: "juvenile", playful: false, growPct: 0 });
    // 50 base, +5 for half fed, +14 for water with one algae patch, +8 for a fish with no likes.
    expect(info.happiness).toBe(77);
    expect(info.reasons).toEqual([
      { k: "fed", v: 5 },
      { k: "water", v: 14 },
      { k: "decor", v: 8 },
    ]);
    fish.growth = C.SPECIES[fish.s].grow / 2;
    expect(E.fishInfo(save, "pond", fish.id, T0).growPct).toBe(0.5);
    expect(E.fishInfo(save, "pond", "nope", T0)).toBeNull();
    expect(E.fishInfo(save, "lake", fish.id, T0)).toBeNull();
    fish.stage = E.STAGE.ADULT;
    expect(E.fishInfo(save, "pond", fish.id, T0)).toMatchObject({ stage: "adult", growPct: 1 });
  });

  it("explains why a fish or decor cannot be bought yet", () => {
    const save = richSave(1);
    const pond = save.tanks.pond;
    const reef = save.tanks.reef;
    expect(E.speciesBlock(save, pond, "goldfish")).toBe("level");
    expect(E.decorBlock(save, pond, "castle")).toBe("level");
    save.level = 30;
    expect(E.speciesBlock(save, pond, "guppy")).toBeNull();
    expect(E.decorBlock(save, pond, "castle")).toBeNull();
    save.coins = 0;
    save.pearls = 0;
    expect(E.speciesBlock(save, pond, "guppy")).toBe("coins");
    expect(E.decorBlock(save, pond, "castle")).toBe("coins");
    expect(E.decorBlock(save, pond, "golden_chest")).toBe("pearls");
    reef.fish.push({
      id: "m1",
      s: "moray",
      v: 0,
      stage: 2,
      fed: 80,
      growth: 0,
      played: 0,
      buff: 0,
    });
    expect(E.speciesBlock(save, reef, "moray")).toBe("max");
    pond.fish = Array.from({ length: E.capacity(pond) }, (_, i) => ({
      ...pond.fish[0],
      id: `x${i}`,
    }));
    expect(E.speciesBlock(save, pond, "guppy")).toBe("space");
    pond.decor = Array.from({ length: C.RULES.maxDecor }, (_, i) => ({
      ...pond.decor[0],
      id: `y${i}`,
    }));
    expect(E.decorBlock(save, pond, "anubias")).toBe("slot");
  });

  it("lists a tank's fish and decor in shop order", () => {
    const fish = E.speciesFor("pond");
    expect(fish.every((s) => C.SPECIES[s].tank === "pond")).toBe(true);
    const levels = fish.map((s) => C.SPECIES[s].level);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    const decor = E.decorFor("pond");
    expect(decor.every((d) => C.DECOR[d].tank === "pond")).toBe(true);
    // Pearl decor comes last.
    expect(C.DECOR[decor.at(-1)].pearls).toBeGreaterThan(0);
  });

  it("names the next thing a level unlocks, and nothing at the top level", () => {
    const save = E.createSave(T0, 7);
    const next = E.nextUnlock(save);
    expect(next.level).toBeGreaterThan(save.level);
    save.level = C.RULES.maxLevel;
    expect(E.nextUnlock(save)).toBeNull();
  });
});

describe("aquarium save repair", () => {
  it("drops unknown food, species, trophies and goals from a stored save", () => {
    const save = E.createSave(T0, 7);
    save.food = { flakes: 3, cake: 9 };
    save.dex = { guppy: 1, dodo: 1 };
    save.ach = [C.ACHIEVEMENTS[0].id, "nope"];
    save.daily.goals = [{ k: "collect", n: 5, p: 0 }, { k: "nope" }, null];
    save.tanks.pond.eggs = [{ id: "e1", s: "guppy", at: T0 }, { id: "e2", s: "dodo" }, null];
    const out = E.migrate(clone(save), T0);
    expect(out.food).toEqual({ flakes: 3 });
    expect(Object.keys(out.dex)).toEqual(["guppy"]);
    expect(out.ach).toEqual([C.ACHIEVEMENTS[0].id]);
    expect(out.daily.goals.map((g) => g.k)).toEqual(["collect"]);
    expect(out.tanks.pond.eggs.map((e) => e.id)).toEqual(["e1"]);
  });
});

describe("aquarium daily goals", () => {
  // A save whose goals for today are one coin pickup, with a coin ready to collect.
  const oneGoalLeft = (streak, lastFull) => {
    const save = richSave();
    E.simulate(save, T0 + H);
    const today = E.localDay(save, save.t);
    Object.assign(save.daily, {
      day: today,
      bonus: false,
      streak,
      lastFull: today - lastFull,
      goals: [{ k: "collect", n: 1, p: 0, done: false }],
    });
    save.tanks.pond.drops = [{ id: "c1", x: 0.5, v: 3 }];
    return save;
  };
  const collect = (save) => E.apply(save, { type: "collect", tank: "pond" }, save.t);

  it("adds streak pearls on every seventh day in a row with all goals done", () => {
    const save = oneGoalLeft(6, 1);
    const pearls = save.pearls;
    const r = collect(save);
    const bonus = C.RULES.goalsBonusPearls + C.RULES.streakPearls;
    expect(r.ev).toContainEqual({ t: "allgoals", pearls: bonus, streak: 7 });
    expect(save.pearls).toBe(pearls + bonus);
  });

  it("starts the streak over after a day without all goals done", () => {
    const save = oneGoalLeft(6, 2);
    expect(collect(save).ev).toContainEqual({
      t: "allgoals",
      pearls: C.RULES.goalsBonusPearls,
      streak: 1,
    });
  });

  it("hands out new goals on a new day and resets a broken streak", () => {
    const save = oneGoalLeft(4, 3);
    save.daily.day -= 1;
    const r = collect(save);
    expect(r.ev).toContainEqual({ t: "daily", day: save.daily.day });
    expect(save.daily.streak).toBe(0);
    expect(save.daily.goals).toHaveLength(C.RULES.goalsPerDay);
    expect(save.daily.visited).toEqual([save.active]);
  });

  it("keeps the streak into a new day when yesterday's goals were all done", () => {
    const save = oneGoalLeft(3, 1);
    save.daily.day -= 1;
    save.daily.lastFull = save.daily.day;
    collect(save);
    expect(save.daily.streak).toBe(3);
  });

  it("never reopens an earlier day after a time zone change", () => {
    const save = oneGoalLeft(2, 1);
    save.daily.day += 1;
    const goals = clone(save.daily.goals);
    const r = collect(save);
    expect(r.ev.some((e) => e.t === "daily")).toBe(false);
    expect(save.daily.goals.map((g) => g.k)).toEqual(goals.map((g) => g.k));
  });

  it("asks for at most one visit per other unlocked tank", () => {
    const save = richSave(C.GOALS.visit.min);
    for (const id of E.TANK_IDS) save.tanks[id].unlocked = id === "pond" || id === "amazon";
    let visit;
    for (let day = 1; day < 60 && !visit; day++) {
      E.simulate(save, T0 + day * E.DAY);
      visit = save.daily.goals.find((g) => g.k === "visit");
    }
    expect(visit).toMatchObject({ n: 1 });
  });
});

describe("aquarium tank summary", () => {
  it("counts hungry fish and reads an empty tank as content", () => {
    const save = richSave();
    const pond = save.tanks.pond;
    pond.fish[0].fed = 10;
    pond.fish[1].fed = 80;
    expect(E.tankInfo(save, "pond", T0).hungry).toBe(1);
    expect(E.tankInfo(save, "reef", T0)).toMatchObject({ hungry: 0, happiness: 100 });
  });
});

describe("aquarium save repair: decor", () => {
  it("places slot-based decor, drops what has no slot or does not fit, and fills in ids", () => {
    const save = E.createSave(T0, 7);
    const legacy = (d, id) => ({ d, ...(id ? { id } : {}) });
    // Slot 0 is in the back row; slot 4 is in the front row, which only takes small items.
    save.tanks.pond.decor = [
      legacy("vallisneria", "keep"),
      legacy("anubias"),
      legacy("pebbles"),
      legacy("pebbles"),
      legacy("vallisneria"),
    ];
    const out = E.migrate(clone(save), T0);
    const decor = out.tanks.pond.decor;
    expect(decor.map((d) => [d.d, d.row, d.x])).toEqual([
      ["vallisneria", "back", C.LEGACY_SLOTS[0].x],
      ["anubias", "back", C.LEGACY_SLOTS[1].x],
      ["pebbles", "back", C.LEGACY_SLOTS[2].x],
      ["pebbles", "back", C.LEGACY_SLOTS[3].x],
    ]);
    expect(decor[0].id).toBe("keep");
    expect(new Set(decor.map((d) => d.id)).size).toBe(4);
    expect(decor.every((d) => typeof d.id === "string")).toBe(true);

    save.tanks.pond.decor = Array.from({ length: C.LEGACY_SLOTS.length + 1 }, () =>
      legacy("pebbles"),
    );
    const many = E.migrate(clone(save), T0).tanks.pond.decor;
    expect(many).toHaveLength(Math.min(C.LEGACY_SLOTS.length, C.RULES.maxDecor));
  });

  it("grows coral more slowly than plants and never lets it flower", () => {
    const coral = { id: "d9", d: "brain_coral", at: T0 };
    expect(E.decorGrowth(coral, T0).g).toBeCloseTo(C.GROWTH.coral.start);
    expect(E.decorGrowth(coral, T0 + 3 * E.DAY).g).toBeLessThan(1);
    for (let h = 0; h < 96; h++)
      expect(E.decorGrowth(coral, T0 + 7 * E.DAY + h * H)).toMatchObject({ g: 1, bloom: 0 });
    expect(E.decorGrowth({ id: "x", d: "nope" }, T0)).toBeNull();
    expect(E.decorGrowth(null, T0)).toBeNull();
  });
});
