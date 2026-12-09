// The player actions one by one: what each costs and gives, its exact limits, and that the
// engine refuses malformed actions from the network before any handler runs.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");

const T0 = Date.UTC(2026, 0, 1, 8);
const { HOUR } = E;

/** A save past the tutorial at the top level, so no lesson, goal, level-up or trophy adds coins. */
function quiet(edit = () => {}) {
  const save = E.createSave(T0, 1);
  save.tut = C.TUTORIAL.length;
  save.level = C.RULES.maxLevel;
  save.daily = { day: 1e9, goals: [], bonus: false, streak: 0, lastFull: -1, visited: [] };
  save.ach = C.ACHIEVEMENTS.map((a) => a.id);
  edit(save);
  return save;
}

const act = (save, action, now = T0) => E.apply(save, action, now);
const pondFish = (save) => save.tanks.pond.fish;

describe("REQ-PLAT-013 validation of actions from the network", () => {
  it("refuses what is not an action", () => {
    for (const action of [
      null,
      "collect",
      7,
      {},
      { type: 7 },
      { type: "nope" },
      { type: "toString" },
    ])
      expect(act(quiet(), action)).toEqual({ ok: false, error: "unknown", ev: [] });
  });

  it.each([
    ["tank", "constructor"],
    ["tank", 1],
    ["food", "constructor"],
    ["food", 3],
    ["s", "__proto__"],
    ["s", 1],
    ["d", "toString"],
    ["d", 1],
    ["kind", "hasOwnProperty"],
    ["kind", 2],
    ["id", "x".repeat(24)],
    ["id", 5],
    ["fish", "x".repeat(24)],
    ["fish", 5],
    ["x", -0.01],
    ["x", 1.01],
    ["x", Number.NaN],
    ["x", "0.5"],
    ["row", "side"],
    ["row", 1],
    ["n", -1],
    ["n", 1001],
    ["n", 1.5],
    ["tz", Number.POSITIVE_INFINITY],
    ["sell", "yes"],
    ["extra", 1],
  ])("refuses %s = %j and leaves the save alone", (key, value) => {
    const save = quiet();
    const before = JSON.stringify(save);
    expect(act(save, { type: "collect", [key]: value })).toEqual({
      ok: false,
      error: "invalid",
      ev: [],
    });
    expect(JSON.stringify(save)).toBe(before);
  });

  it.each([
    ["id", "x".repeat(23)],
    ["fish", "x".repeat(23)],
    ["x", 0],
    ["x", 1],
    ["n", 0],
    ["n", 1000],
    ["tz", -900],
    ["sell", false],
    ["row", "front"],
    ["kind", "filter"],
    ["kind", "mystery"],
    ["tank", "pond"],
    ["food", "flakes"],
    ["s", "guppy"],
    ["d", "pebbles"],
    ["id", null],
  ])("accepts %s = %j at the edge of what is allowed", (key, value) => {
    const r = act(quiet(), { type: "waste", tank: "pond", [key]: value });
    expect(r.ok).toBe(true);
  });
});

describe("collect, drop, eat, waste", () => {
  it("drops one portion of food from stock", () => {
    const save = quiet((s) => {
      s.food.flakes = 2;
    });
    const r = act(save, { type: "drop", tank: "pond", food: "flakes" }, T0 + 1);
    expect(r).toMatchObject({ ok: true, result: { bits: C.FOODS.flakes.portion } });
    expect(save.food.flakes).toBe(1);
    expect(save.tanks.pond.bits).toBe(C.FOODS.flakes.portion);
    expect(save.tanks.pond.bitsAt).toBe(T0 + 1);
    save.food.flakes = 0;
    expect(act(save, { type: "drop", tank: "pond", food: "flakes" }).error).toBe("noFood");
  });

  it("feeds a fish up to full, counting and rewarding the bite", () => {
    const save = quiet((s) => {
      s.level = C.RULES.maxLevel - 1;
      s.xp = 0;
      s.tanks.pond.bits = 2;
    });
    const fish = pondFish(save)[0];
    fish.fed = 90;
    const r = act(save, { type: "eat", tank: "pond", fish: fish.id, food: "flakes" });
    expect(r.ok).toBe(true);
    expect(fish.fed).toBe(100);
    expect(save.tanks.pond.bits).toBe(1);
    expect(save.stats.fed).toBe(1);
    expect(save.xp).toBe(C.RULES.xp.eat);
  });

  it("lets growth food speed up a young fish, not an adult", () => {
    const grow = Object.keys(C.FOODS).find((k) => C.FOODS[k].growth);
    const eater = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].eats.includes(grow));
    const save = quiet((s) => {
      s.tanks.pond.bits = 5;
      s.tanks.pond.fish[0].s = eater;
    });
    const fish = pondFish(save)[0];
    fish.stage = E.STAGE.JUVENILE;
    const before = fish.growth;
    act(save, { type: "eat", tank: "pond", fish: fish.id, food: grow });
    expect(fish.growth).toBe(before + C.FOODS[grow].growth);
    fish.stage = E.STAGE.ADULT;
    act(save, { type: "eat", tank: "pond", fish: fish.id, food: grow });
    expect(fish.growth).toBe(before + C.FOODS[grow].growth);
  });

  it("refuses a bite with no food in the water or food the fish does not eat", () => {
    const save = quiet();
    const fish = pondFish(save)[0];
    expect(act(save, { type: "eat", tank: "pond", fish: fish.id, food: "flakes" }).error).toBe(
      "noBits",
    );
    const other = Object.keys(C.FOODS).find((f) => !C.SPECIES[fish.s].eats.includes(f));
    save.tanks.pond.bits = 3;
    expect(act(save, { type: "eat", tank: "pond", fish: fish.id, food: other }).error).toBe(
      "invalid",
    );
    expect(act(save, { type: "eat", tank: "pond", fish: "nope", food: "flakes" }).error).toBe(
      "invalid",
    );
  });

  it("turns at most the food in the water into waste", () => {
    const save = quiet((s) => {
      s.tanks.pond.bits = 3;
      s.tanks.pond.waste = 0;
    });
    act(save, { type: "waste", tank: "pond", n: 2 });
    expect(save.tanks.pond.bits).toBe(1);
    act(save, { type: "waste", tank: "pond", n: 9 });
    expect(save.tanks.pond.bits).toBe(0);
    expect(save.tanks.pond.waste + save.tanks.pond.debris.length).toBeGreaterThan(0);
    expect(act(save, { type: "waste", tank: "reef", n: 1 }).error).toBe("invalid");
  });

  it("collects a single coin by id or every coin at once", () => {
    const save = quiet((s) => {
      s.tanks.pond.drops = [
        { id: "a", x: 0.2, v: 4 },
        { id: "b", x: 0.4, v: 6 },
      ];
    });
    const coins = save.coins;
    expect(act(save, { type: "collect", tank: "pond", id: "b" }).result).toEqual({ coins: 6 });
    expect(save.tanks.pond.drops.map((d) => d.id)).toEqual(["a"]);
    expect(act(save, { type: "collect", tank: "pond" }).result).toEqual({ coins: 4 });
    expect(save.coins).toBe(coins + 10);
    expect(save.stats.coinsEarned).toBe(10);
    expect(act(save, { type: "collect", tank: "pond" }).error).toBe("gone");
  });
});

describe("chores", () => {
  it("scrubs algae down hit by hit and pays for the whole patch at the end", () => {
    const save = quiet((s) => {
      s.tanks.pond.algae = [{ id: "a1", x: 0.5, y: 0.5, hp: 2, max: 2 }];
    });
    const coins = save.coins;
    expect(act(save, { type: "scrub", tank: "pond", id: "a1" }).result).toEqual({ hp: 1 });
    expect(save.coins).toBe(coins);
    const done = act(save, { type: "scrub", tank: "pond", id: "a1" });
    const pay = C.RULES.scrubCoins * 1 * 2;
    expect(done.result).toEqual({ coins: pay, hp: 0 });
    expect(save.coins).toBe(coins + pay);
    expect(save.stats.scrubbed).toBe(1);
    expect(save.tanks.pond.algae).toEqual([]);
    expect(act(save, { type: "scrub", tank: "pond", id: "a1" }).error).toBe("gone");
  });

  it("pays more for chores in pricier tanks", () => {
    const save = quiet((s) => {
      s.tanks.reef.unlocked = true;
      s.tanks.reef.debris = [
        { id: "d1", x: 0.5 },
        { id: "d2", x: 0.6 },
      ];
    });
    const coins = save.coins;
    const mult = Math.max(1, Math.round(Math.sqrt(C.TANKS.reef.costMult) * 2) / 2);
    expect(act(save, { type: "vacuum", tank: "reef", id: "d1" }).result).toEqual({
      coins: C.RULES.vacuumCoins * mult,
    });
    expect(save.coins).toBe(coins + C.RULES.vacuumCoins * mult);
    expect(save.tanks.reef.debris.map((d) => d.id)).toEqual(["d2"]);
    expect(save.stats.vacuumed).toBe(1);
    expect(act(save, { type: "vacuum", tank: "reef", id: "d1" }).error).toBe("gone");
  });

  it("plays with a rested fish for a timed income boost", () => {
    const save = quiet();
    const fish = pondFish(save)[0];
    const r = act(save, { type: "play", tank: "pond", fish: fish.id }, T0 + 5);
    expect(r.ok).toBe(true);
    expect(fish.played).toBe(T0 + 5);
    expect(fish.buff).toBe(T0 + 5 + C.RULES.playBuffHours * HOUR);
    expect(save.stats.played).toBe(1);
    expect(act(save, { type: "play", tank: "pond", fish: fish.id }, T0 + 6).error).toBe("tired");
    expect(act(save, { type: "play", tank: "pond", fish: "nope" }, T0 + 6).error).toBe("invalid");
  });
});

describe("chores count for the tutorial and the daily goals", () => {
  it("only counts a decor purchase for the decor lesson", () => {
    const save = E.createSave(T0, 1);
    save.tut = C.TUTORIAL.findIndex((s) => s.id === "buy_decor");
    save.coins = 1e6;
    save.level = C.RULES.maxLevel;
    act(save, { type: "buyFish", tank: "pond", s: "guppy" });
    expect(save.tut).toBe(C.TUTORIAL.findIndex((s) => s.id === "buy_decor"));
    const coins = save.coins;
    const r = act(save, { type: "buyDecor", tank: "pond", d: "pebbles", x: 0.5, row: "front" });
    expect(r.ev).toContainEqual({ t: "tutorial", id: "buy_decor", coins: C.TUTORIAL[3].coins });
    expect(save.tut).toBe(C.TUTORIAL.findIndex((s) => s.id === "buy_fish"));
    expect(save.tutProg).toBe(0);
    expect(save.coins).toBe(coins - C.DECOR.pebbles.price + C.TUTORIAL[3].coins);
  });

  it("starts the daily goals right after the last lesson", () => {
    const save = E.createSave(T0, 1);
    save.tut = C.TUTORIAL.length - 1;
    save.coins = 1e6;
    const r = act(save, { type: "buyFish", tank: "pond", s: "guppy" });
    expect(r.ev.map((e) => e.t)).toEqual(expect.arrayContaining(["tutorial", "daily"]));
    expect(save.daily.goals.length).toBe(C.RULES.goalsPerDay);
  });

  it("counts fish and decor purchases for a buy goal, capped at its target", () => {
    const save = quiet((s) => {
      s.coins = 1e6;
      s.daily = {
        day: E.localDay(s, T0),
        goals: [
          { k: "buy", n: 2, p: 0, done: false },
          { k: "scrub", n: 5, p: 0, done: false },
        ],
        bonus: false,
        streak: 0,
        lastFull: -1,
        visited: ["pond"],
      };
    });
    act(save, { type: "buyFish", tank: "pond", s: "guppy" });
    expect(save.daily.goals[0]).toMatchObject({ p: 1, done: false });
    const coins = save.coins;
    const r = act(save, { type: "buyDecor", tank: "pond", d: "pebbles", x: 0.3, row: "front" });
    const reward = E.goalReward(save, T0);
    expect(save.daily.goals[0]).toMatchObject({ p: 2, done: true });
    expect(r.ev).toContainEqual({ t: "goal", k: "buy", coins: reward });
    expect(save.coins).toBe(coins - C.DECOR.pebbles.price + reward);
    expect(save.daily.goals[1].p).toBe(0);
    act(save, { type: "buyFish", tank: "pond", s: "guppy" });
    expect(save.daily.goals[0].p).toBe(2);
    expect(save.daily.bonus).toBe(false);
  });

  it("gives the bonus pearls once every goal is done, more on a seventh day", () => {
    const day = E.localDay({ tz: 0 }, T0);
    const save = quiet((s) => {
      s.tanks.pond.debris = [
        { id: "d1", x: 0.5 },
        { id: "d2", x: 0.5 },
      ];
      s.daily = {
        day,
        goals: [{ k: "vacuum", n: 1, p: 0, done: false }],
        bonus: false,
        streak: 6,
        lastFull: day - 1,
        visited: ["pond"],
      };
    });
    const pearls = save.pearls;
    const r = act(save, { type: "vacuum", tank: "pond", id: "d1" });
    const bonus = C.RULES.goalsBonusPearls + C.RULES.streakPearls;
    expect(r.ev).toContainEqual({ t: "allgoals", pearls: bonus, streak: 7 });
    expect(save.pearls).toBe(pearls + bonus);
    expect(save.daily).toMatchObject({ bonus: true, lastFull: day, streak: 7 });
    act(save, { type: "vacuum", tank: "pond", id: "d2" });
    expect(save.pearls).toBe(pearls + bonus);
  });

  it("counts a visit to another tank once a day", () => {
    const save = quiet((s) => {
      s.tanks.amazon.unlocked = true;
      s.daily = {
        day: E.localDay(s, T0),
        goals: [{ k: "visit", n: 2, p: 0, done: false }],
        bonus: false,
        streak: 0,
        lastFull: -1,
        visited: ["pond"],
      };
    });
    act(save, { type: "setTank", tank: "amazon" });
    expect(save.active).toBe("amazon");
    expect(save.daily.visited).toEqual(["pond", "amazon"]);
    act(save, { type: "setTank", tank: "pond" });
    act(save, { type: "setTank", tank: "amazon" });
    expect(save.daily.goals[0].p).toBe(1);
    expect(act(save, { type: "setTank", tank: "reef" }).error).toBe("invalid");
  });

  it("does not count visits during the tutorial", () => {
    const save = E.createSave(T0, 1);
    save.tanks.amazon.unlocked = true;
    save.daily.visited = ["pond"];
    act(save, { type: "setTank", tank: "amazon" });
    expect(save.daily.visited).toEqual(["pond"]);
  });
});

describe("buying", () => {
  it("buys a fish with exactly enough coins", () => {
    const sp = C.SPECIES.guppy;
    const save = quiet((s) => {
      s.coins = sp.price;
      s.dex = {};
    });
    const r = act(save, { type: "buyFish", tank: "pond", s: "guppy" });
    expect(r.ok).toBe(true);
    expect(save.coins).toBe(0);
    const fish = pondFish(save).at(-1);
    expect(r.result).toEqual({ fish: fish.id });
    expect(fish).toMatchObject({ s: "guppy", v: 0, stage: E.STAGE.JUVENILE });
    expect(save.stats.bought).toBe(1);
    expect(save.dex.guppy).toBe(1);
    expect(r.ev).toContainEqual(expect.objectContaining({ t: "dex", s: "guppy", v: 0 }));
  });

  it("refuses a fish one coin short, over its maximum, without room or above the level", () => {
    const sp = C.SPECIES.guppy;
    const short = quiet((s) => {
      s.coins = sp.price - 1;
    });
    expect(act(short, { type: "buyFish", tank: "pond", s: "guppy" }).error).toBe("coins");
    expect(short.coins).toBe(sp.price - 1);

    const capped = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].max);
    const cs = C.SPECIES[capped];
    const max = quiet((s) => {
      s.coins = 1e9;
      s.tanks[cs.tank].unlocked = true;
      s.tanks[cs.tank].up.size = C.UPGRADES.size.cost.length;
      s.tanks[cs.tank].fish = [];
    });
    for (let i = 0; i < cs.max; i++)
      expect(act(max, { type: "buyFish", tank: cs.tank, s: capped }).ok).toBe(true);
    expect(act(max, { type: "buyFish", tank: cs.tank, s: capped }).error).toBe("max");

    const full = quiet((s) => {
      s.coins = 1e9;
    });
    let r;
    do r = act(full, { type: "buyFish", tank: "pond", s: "guppy" });
    while (r.ok);
    expect(r.error).toBe("space");

    const low = quiet((s) => {
      s.level = 1;
      s.coins = 1e9;
    });
    const later = E.speciesFor("pond").find((s) => C.SPECIES[s].level > 1);
    expect(act(low, { type: "buyFish", tank: "pond", s: later }).error).toBe("level");
    expect(act(low, { type: "buyFish", tank: "pond", s: "neon" }).error).toBe("invalid");
  });

  it("buys a mystery egg of a species the level allows in that tank", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const save = quiet((s) => {
        s.seed = seed;
        s.level = C.EGGS.mystery.level;
        s.tanks.pond.eggs = [];
      });
      const price = E.eggPrice(save.tanks.pond, "mystery").coins;
      save.coins = price;
      const r = act(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, T0 + 7);
      expect(r.ok).toBe(true);
      expect(save.coins).toBe(0);
      const egg = save.tanks.pond.eggs[0];
      expect(r.result).toEqual({ egg: egg.id });
      expect(egg).toMatchObject({ at: T0 + 7, m: 1 });
      expect(egg.v).toBeUndefined();
      expect(C.SPECIES[egg.s]).toMatchObject({ tank: "pond" });
      expect(C.SPECIES[egg.s].level).toBeLessThanOrEqual(save.level);
      expect(egg.x).toBeGreaterThanOrEqual(0.1);
      expect(egg.x).toBeLessThanOrEqual(0.8);
    }
  });

  it("aims a golden egg at a rare colour still missing", () => {
    const pool = E.speciesFor("pond").filter((s) => C.SPECIES[s].level <= C.RULES.maxLevel);
    const save = quiet((s) => {
      s.pearls = C.EGGS.golden.pearls;
      s.tanks.pond.eggs = [];
      s.dex = Object.fromEntries(pool.map((id) => [id, 7]));
      s.dex.guppy = 0b011;
    });
    const r = act(save, { type: "buyEgg", tank: "pond", kind: "golden" });
    expect(r.ok).toBe(true);
    expect(save.pearls).toBe(0);
    expect(save.tanks.pond.eggs[0]).toMatchObject({ s: "guppy", v: 2, m: 2 });
  });

  it("refuses an egg one pearl or coin short, above the level or with the sand full", () => {
    const save = quiet((s) => {
      s.pearls = C.EGGS.golden.pearls - 1;
      s.tanks.pond.eggs = [];
    });
    expect(act(save, { type: "buyEgg", tank: "pond", kind: "golden" }).error).toBe("pearls");
    save.coins = E.eggPrice(save.tanks.pond, "mystery").coins - 1;
    expect(act(save, { type: "buyEgg", tank: "pond", kind: "mystery" }).error).toBe("coins");
    save.level = C.EGGS.mystery.level - 1;
    expect(act(save, { type: "buyEgg", tank: "pond", kind: "mystery" }).error).toBe("level");
    save.level = C.RULES.maxLevel;
    save.coins = 1e9;
    save.tanks.pond.eggs = Array.from({ length: C.RULES.maxEggClutches }, (_, i) => ({
      id: `e${i}`,
      s: "guppy",
      at: T0,
      x: 0.5,
    }));
    expect(act(save, { type: "buyEgg", tank: "pond", kind: "mystery" }).error).toBe("eggsFull");
    expect(act(save, { type: "buyEgg", tank: "pond", kind: "filter" }).error).toBe("invalid");
  });

  it("buys decor with exactly enough coins or pearls and places it where it was tapped", () => {
    const save = quiet((s) => {
      s.coins = C.DECOR.pebbles.price;
    });
    const r = act(
      save,
      { type: "buyDecor", tank: "pond", d: "pebbles", x: 0.4, row: "front" },
      T0 + 3,
    );
    expect(r.ok).toBe(true);
    expect(save.coins).toBe(0);
    expect(save.tanks.pond.decor.at(-1)).toMatchObject({
      d: "pebbles",
      at: T0 + 3,
      x: 0.4,
      row: "front",
    });

    const pearly = E.decorFor("pond").find((d) => C.DECOR[d].pearls);
    save.pearls = C.DECOR[pearly].pearls;
    const row = E.decorLayers(pearly)[0];
    expect(act(save, { type: "buyDecor", tank: "pond", d: pearly, x: 0.5, row }).ok).toBe(true);
    expect(save.pearls).toBe(0);
    expect(act(save, { type: "buyDecor", tank: "pond", d: pearly, x: 0.5, row }).error).toBe(
      "pearls",
    );
    expect(
      act(save, { type: "buyDecor", tank: "pond", d: "pebbles", x: 0.5, row: "front" }).error,
    ).toBe("coins");
  });

  it("refuses decor from another tank, in a layer it does not fit or past the slots", () => {
    const save = quiet((s) => {
      s.coins = 1e9;
    });
    const reefOnly = Object.keys(C.DECOR).find((d) => C.DECOR[d].tank === "reef");
    expect(
      act(save, { type: "buyDecor", tank: "pond", d: reefOnly, x: 0.5, row: "back" }).error,
    ).toBe("invalid");
    const big = E.decorFor("pond").find((d) => !E.decorLayers(d).includes("front"));
    expect(act(save, { type: "buyDecor", tank: "pond", d: big, x: 0.5, row: "front" }).error).toBe(
      "fit",
    );
    save.tanks.pond.decor = Array.from({ length: C.RULES.maxDecor }, (_, i) => ({
      id: `d${i}`,
      d: "pebbles",
      at: 0,
      x: 0.5,
      row: "front",
    }));
    expect(
      act(save, { type: "buyDecor", tank: "pond", d: "pebbles", x: 0.5, row: "front" }).error,
    ).toBe("slot");
  });

  it("moves the first piece of decor to the front of its layer", () => {
    const save = quiet();
    const first = save.tanks.pond.decor[0];
    const r = act(save, { type: "moveDecor", tank: "pond", id: first.id, x: 0.6, row: first.row });
    expect(r.ok).toBe(true);
    expect(save.tanks.pond.decor.at(-1)).toMatchObject({ id: first.id, x: 0.6 });
    expect(
      act(save, { type: "moveDecor", tank: "pond", id: "nope", x: 0.6, row: "back" }).error,
    ).toBe("invalid");
  });

  it("sells the first piece of decor back for part of its price", () => {
    const save = quiet();
    const first = save.tanks.pond.decor[0];
    const coins = save.coins;
    const r = act(save, { type: "sellDecor", tank: "pond", id: first.id });
    const back = Math.round(C.DECOR[first.d].price * C.RULES.decorSellReturn);
    expect(r.result).toEqual({ coins: back });
    expect(save.coins).toBe(coins + back);
    expect(act(save, { type: "sellDecor", tank: "pond", id: first.id }).error).toBe("gone");
  });

  it("sells pearl decor back for pearls", () => {
    const pearly = E.decorFor("pond").find((d) => C.DECOR[d].pearls);
    const save = quiet((s) => {
      s.tanks.pond.decor = [{ id: "dp", d: pearly, at: 0, x: 0.5, row: "back" }];
    });
    const pearls = save.pearls;
    const back = Math.floor(C.DECOR[pearly].pearls * C.RULES.decorSellReturn);
    expect(act(save, { type: "sellDecor", tank: "pond", id: "dp" }).result).toEqual({
      pearls: back,
    });
    expect(save.pearls).toBe(pearls + back);
  });

  it("buys a pack of food with exactly enough coins", () => {
    const save = quiet((s) => {
      s.coins = C.FOODS.flakes.price;
      s.food = {};
    });
    expect(act(save, { type: "buyFood", food: "flakes" }).ok).toBe(true);
    expect(save.food.flakes).toBe(C.FOODS.flakes.pack);
    expect(save.coins).toBe(0);
    expect(act(save, { type: "buyFood", food: "flakes" }).error).toBe("coins");
    save.coins = 1e6;
    act(save, { type: "buyFood", food: "flakes" });
    expect(save.food.flakes).toBe(2 * C.FOODS.flakes.pack);
    save.level = 1;
    expect(act(save, { type: "buyFood", food: "krill" }).error).toBe("level");
  });

  it("upgrades with exactly enough coins until the last level", () => {
    const save = quiet();
    const cost = E.upgradeCost(save.tanks.pond, "filter");
    save.coins = cost - 1;
    expect(act(save, { type: "upgrade", tank: "pond", kind: "filter" }).error).toBe("coins");
    save.coins = cost;
    expect(act(save, { type: "upgrade", tank: "pond", kind: "filter" }).ok).toBe(true);
    expect(save.coins).toBe(0);
    expect(save.tanks.pond.up.filter).toBe(1);
    save.coins = 1e9;
    while (act(save, { type: "upgrade", tank: "pond", kind: "filter" }).ok);
    expect(act(save, { type: "upgrade", tank: "pond", kind: "filter" }).error).toBe("max");
    expect(act(save, { type: "upgrade", tank: "pond", kind: "mystery" }).error).toBe("invalid");
  });

  it("unlocks a tank with exactly enough coins and schedules its first chores", () => {
    const def = C.TANKS.amazon;
    const save = quiet((s) => {
      s.coins = def.unlockCost;
    });
    const r = act(save, { type: "unlockTank", tank: "amazon" });
    expect(r.ok).toBe(true);
    expect(r.ev).toContainEqual({ t: "tank", id: "amazon" });
    expect(save.coins).toBe(0);
    expect(save.active).toBe("amazon");
    expect(save.tanks.amazon.nextAlgae).toBe(save.t + C.RULES.algaeEveryHours * HOUR);
    expect(save.tanks.amazon.nextDebris).toBe(save.t + C.RULES.debrisEveryHours * HOUR);
    expect(act(save, { type: "unlockTank", tank: "amazon" }).error).toBe("invalid");
    save.coins = C.TANKS.reef.unlockCost - 1;
    expect(act(save, { type: "unlockTank", tank: "reef" }).error).toBe("coins");
    save.level = C.TANKS.reef.unlockLevel - 1;
    expect(act(save, { type: "unlockTank", tank: "reef" }).error).toBe("level");
  });

  it("sets the timezone up to fifteen hours either way", () => {
    const save = quiet();
    expect(act(save, { type: "setTz", tz: 900 }).ok).toBe(true);
    expect(save.tz).toBe(900);
    expect(act(save, { type: "setTz", tz: -59.6 }).ok).toBe(true);
    expect(save.tz).toBe(-60);
    expect(act(save, { type: "setTz", tz: 901 }).error).toBe("invalid");
  });
});

describe("REQ-AQ-004 hatching", () => {
  const ready = (save, egg) => {
    save.tanks.pond.eggs = [{ x: 0.5, ...egg, at: T0 - C.RULES.eggHatchHours * HOUR }];
  };

  it("waits for the eggs to be ready", () => {
    const save = quiet((s) => {
      s.tanks.pond.eggs = [{ id: "e", s: "guppy", at: T0, x: 0.5 }];
    });
    expect(act(save, { type: "hatch", tank: "pond", id: "e" }).error).toBe("notReady");
    expect(act(save, { type: "hatch", tank: "pond", id: "x" }).error).toBe("gone");
  });

  it("hatches one to three fry from a clutch", () => {
    const counts = new Set();
    for (let i = 0; i < 30; i++) {
      const save = quiet((s) => {
        s.tanks.pond.up.size = C.UPGRADES.size.cost.length;
      });
      ready(save, { id: `e${i}`, s: "guppy" });
      const before = pondFish(save).length;
      const r = act(save, { type: "hatch", tank: "pond", id: `e${i}` });
      expect(r.ok).toBe(true);
      expect(r.result.soldFor).toBe(0);
      expect(r.result.born.length).toBe(pondFish(save).length - before);
      for (const b of r.result.born)
        expect(pondFish(save).find((f) => f.id === b.id)).toMatchObject({
          stage: E.STAGE.FRY,
          v: b.v,
        });
      counts.add(r.result.born.length);
      expect(save.tanks.pond.eggs).toEqual([]);
      expect(save.stats.hatched).toBe(1);
    }
    expect([...counts].sort()).toEqual([1, 2, 3]);
  });

  it("sells the fry that do not fit when asked, else waits for room", () => {
    const save = quiet((s) => {
      s.tanks.pond.fish = Array.from({ length: 20 }, (_, i) => ({
        ...s.tanks.pond.fish[0],
        id: `f${i}`,
      }));
    });
    ready(save, { id: "e", s: "guppy", m: 1 });
    expect(act(save, { type: "hatch", tank: "pond", id: "e" }).error).toBe("full");
    const coins = save.coins;
    const r = act(save, { type: "hatch", tank: "pond", id: "e", sell: true });
    expect(r.result.born).toEqual([]);
    expect(r.result.soldFor).toBeGreaterThan(0);
    expect(save.coins).toBe(coins + r.result.soldFor);
    expect(save.stats.coinsEarned).toBe(r.result.soldFor);
  });

  it("keeps a species with a maximum at its maximum", () => {
    const capped = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].max);
    const sp = C.SPECIES[capped];
    const save = quiet((s) => {
      const tank = s.tanks[sp.tank];
      tank.unlocked = true;
      tank.up.size = C.UPGRADES.size.cost.length;
      tank.fish = Array.from({ length: sp.max }, (_, i) => ({
        ...s.tanks.pond.fish[0],
        id: `c${i}`,
        s: capped,
      }));
      tank.eggs = [{ id: "e", s: capped, m: 1, x: 0.5, at: T0 - C.RULES.eggHatchHours * HOUR }];
    });
    expect(act(save, { type: "hatch", tank: sp.tank, id: "e" }).error).toBe("full");
    save.tanks[sp.tank].fish.pop();
    const r = act(save, { type: "hatch", tank: sp.tank, id: "e" });
    expect(r.result.born).toHaveLength(1);
  });

  it("gives a bought golden egg its promised colour", () => {
    const save = quiet();
    ready(save, { id: "e", s: "guppy", m: 2, v: 2 });
    const r = act(save, { type: "hatch", tank: "pond", id: "e" });
    expect(r.result.born).toEqual([expect.objectContaining({ v: 2 })]);
    expect(save.dex.guppy & 4).toBe(4);
  });
});

describe("nextUnlock", () => {
  it("names the nearest level that unlocks a fish or a tank", () => {
    const save = quiet((s) => {
      s.level = 1;
    });
    const levels = [
      ...Object.values(C.SPECIES).map((sp) => sp.level),
      ...Object.values(C.TANKS).map((t) => t.unlockLevel),
    ].filter((l) => l > 1);
    const next = E.nextUnlock(save);
    expect(next.level).toBe(Math.min(...levels));
    save.level = C.TANKS.amazon.unlockLevel - 1;
    const tankNext = E.nextUnlock(save);
    expect(tankNext.level).toBe(C.TANKS.amazon.unlockLevel);
    expect(["fish", "tank"]).toContain(tankNext.kind);
    save.level = C.RULES.maxLevel;
    expect(E.nextUnlock(save)).toBeNull();
  });
});
