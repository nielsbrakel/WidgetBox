// The numbers the UI shows (water, happiness, income, prices, shop order, growing decor), the
// edges of the actions, and the checks on what arrives from the network or from storage.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");

const T0 = Date.UTC(2026, 0, 1, 8);
const { HOUR, DAY } = E;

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

function rich(edit = () => {}) {
  const save = E.createSave(T0, 1);
  save.tut = C.TUTORIAL.length;
  save.level = C.RULES.maxLevel;
  save.coins = 1e6;
  save.pearls = 1000;
  save.daily = { day: 1e9, goals: [], bonus: false, streak: 0, lastFull: -1, visited: [] };
  save.ach = C.ACHIEVEMENTS.map((a) => a.id);
  for (const id of E.TANK_IDS) {
    save.tanks[id].unlocked = true;
    save.tanks[id].nextAlgae = T0 + 100 * DAY;
    save.tanks[id].nextDebris = T0 + 100 * DAY;
  }
  edit(save);
  return save;
}

const tank = (id, extra = {}) => ({ ...E.createSave(T0, 1).tanks[id], unlocked: true, ...extra });

describe("REQ-AQ-004 tank numbers", () => {
  it("adds two places per size upgrade", () => {
    expect(E.capacity(tank("pond", { up: { size: 2, filter: 0, feeder: 0, chest: 0 } }))).toBe(10);
  });

  it("lowers the water by 3 plus 2 per hit of algae and by 6 per piece of debris", () => {
    const algae = [{ id: "a", x: 0.5, y: 0.5, hp: 2, max: 2, at: 0 }];
    expect(E.waterQuality(tank("pond", { algae, debris: [] }))).toBe(93);
    expect(E.waterQuality(tank("pond", { algae: [], debris: [{ id: "w", x: 0.5 }] }))).toBe(94);
  });

  it("scores a school by its own species only, up to 15 points short", () => {
    const school = (fishes) => {
      const t = tank("pond", { fish: fishes, algae: [] });
      return E.happiness(fishes[0], t, T0).reasons.find((r) => r.k === "school");
    };
    const danios = (n) => Array.from({ length: n }, () => fish("danio"));
    expect(school(danios(6)).v).toBe(6);
    expect(school([...danios(4), fish("guppy"), fish("guppy")]).v).toBe(-6);
    expect(school(danios(1)).v).toBe(-15);
    const t = tank("pond", { fish: danios(4), algae: [] });
    const t6 = tank("pond", { fish: danios(6), algae: [] });
    expect(E.happiness(t6.fish[0], t6, T0).value - E.happiness(t.fish[0], t, T0).value).toBe(12);
  });

  it("adds the decor bonus to income and to the chest", () => {
    const fishes = [fish("goldfish"), fish("goldfish"), fish("goldfish")];
    const plain = tank("pond", { fish: fishes, algae: [], decor: [] });
    const bonus = tank("pond", {
      fish: fishes,
      algae: [],
      decor: [{ id: "d", d: "golden_chest", at: 0, x: 0.5, row: "front" }],
    });
    expect(E.tankInfo({ tanks: { pond: bonus } }, "pond", T0).bonus).toBe(0.1);
    expect(E.fishIncome(fishes[0], plain, T0)).toBe(10);
    expect(E.fishIncome(fishes[0], bonus, T0)).toBe(11);
    expect(E.coinCap(plain)).toBe(180);
    expect(E.coinCap(bonus)).toBe(198);
  });

  it("sells fish by species, stage and colour", () => {
    expect(E.fishSellPrice({ s: "goldfish", stage: E.STAGE.ADULT, v: 2 })).toBe(360);
    expect(E.fishSellPrice({ s: "goldfish", stage: E.STAGE.JUVENILE, v: 0 })).toBe(27);
  });
});

describe("REQ-AQ-004 read models", () => {
  it("names the stage and tells when the play buff ends", () => {
    const save = rich((s) => {
      s.tanks.pond.fish = [
        fish("guppy", { id: "a", stage: 0, buff: T0 }),
        fish("guppy", { id: "b", stage: 1, buff: T0 + 1 }),
        fish("guppy", { id: "c", stage: 2 }),
      ];
    });
    const info = (id) => E.fishInfo(save, "pond", id, T0);
    expect([info("a").stage, info("b").stage, info("c").stage]).toEqual([
      "fry",
      "juvenile",
      "adult",
    ]);
    expect(info("a").playful).toBe(false);
    expect(info("b").playful).toBe(true);
  });

  it("counts fish below 30 as hungry, averages happiness and counts ready eggs", () => {
    const save = rich((s) => {
      const pond = s.tanks.pond;
      pond.algae = [];
      pond.fish = [fish("guppy", { fed: 30 }), fish("guppy", { fed: 29 })];
      pond.eggs = [
        { id: "e1", s: "guppy", at: T0 - 3 * HOUR, x: 0.5 },
        { id: "e2", s: "guppy", at: T0, x: 0.5 },
      ];
    });
    const info = E.tankInfo(save, "pond", T0);
    const each = save.tanks.pond.fish.map((f) => E.happiness(f, save.tanks.pond, T0).value);
    expect(info.hungry).toBe(1);
    expect(each).toEqual([78, 58]);
    expect(info.happiness).toBe(68);
    expect(info.eggsReady).toBe(1);
  });

  it("says why a fish cannot be bought, and allows one that just fits and is just paid", () => {
    const save = rich((s) => {
      s.tanks.amazon.fish = [fish("neon"), fish("neon")];
    });
    const amazon = save.tanks.amazon;
    expect(E.speciesBlock(save, amazon, "betta")).toBe(null);
    amazon.fish.push(fish("betta"));
    expect(E.speciesBlock(save, amazon, "betta")).toBe("max");
    // 8 places: two neons and a betta take 2, two angelfish 4, so a third angelfish just fits.
    amazon.fish.push(fish("angelfish"), fish("angelfish"));
    save.coins = C.SPECIES.angelfish.price;
    expect(E.speciesBlock(save, amazon, "angelfish")).toBe(null);
    save.coins -= 1;
    expect(E.speciesBlock(save, amazon, "angelfish")).toBe("coins");
  });

  it("says why decor cannot be bought, and allows it with just enough", () => {
    const save = rich();
    const pond = save.tanks.pond;
    save.coins = C.DECOR.castle.price;
    save.pearls = C.DECOR.golden_chest.pearls;
    expect(E.decorBlock(save, pond, "castle")).toBe(null);
    expect(E.decorBlock(save, pond, "golden_chest")).toBe(null);
    save.coins -= 1;
    save.pearls -= 1;
    expect(E.decorBlock(save, pond, "castle")).toBe("coins");
    expect(E.decorBlock(save, pond, "golden_chest")).toBe("pearls");
  });

  it("lists the shop by level, then price, with pearl decor last", () => {
    expect(E.speciesFor("reef")).toEqual([
      "chromis",
      "shrimp",
      "clownfish",
      "gramma",
      "tang",
      "moray",
    ]);
    expect(E.decorFor("reef")).toEqual([
      "anemone",
      "brain_coral",
      "staghorn",
      "live_rock",
      "sea_fan",
      "rock_cave",
      "giant_clam",
    ]);
  });

  it("names the first fish of the nearest level", () => {
    const save = rich((s) => (s.level = 1));
    expect(E.nextUnlock(save)).toEqual({ kind: "fish", id: "danio", level: 2 });
  });
});

describe("REQ-AQ-004 living decor", () => {
  const plant = (id, at = 0) => ({ id, d: "vallisneria", at, x: 0.5, row: "back" });

  it("grows a plant from 15 % over three days", () => {
    expect(E.decorGrowth(plant("d1", T0), T0 + 1.5 * DAY).g).toBeCloseTo(0.575, 10);
  });

  it("gives each piece one of seven looks", () => {
    const seeds = new Set();
    for (let i = 0; i < 60; i++) seeds.add(E.decorGrowth(plant(`d${i}`), T0).seed);
    expect([...seeds].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("flowers a grown plant for eight hours in two days, rising to full and fading", () => {
    const blooms = [];
    for (let m = 0; m < 48 * 60; m += 10)
      blooms.push(E.decorGrowth(plant("d1"), T0 + m * 60000).bloom);
    for (const b of blooms) {
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
    }
    const open = blooms.filter((b) => b > 0).length;
    expect(open).toBeGreaterThanOrEqual(47);
    expect(open).toBeLessThanOrEqual(48);
    const full = blooms.filter((b) => b === 1).length;
    expect(full).toBeGreaterThan(24);
    expect(full).toBeLessThan(30);
    expect(blooms.some((b) => b > 0 && b < 0.3)).toBe(true);
  });

  it("does not flower a young plant or a plant that never flowers", () => {
    for (let h = 0; h < 48; h++) {
      expect(E.decorGrowth(plant("d1", T0), T0 + h * HOUR).bloom).toBe(0);
      const moss = { id: "d2", d: "moss_ball", at: 0, x: 0.5, row: "front" };
      expect(E.decorGrowth(moss, T0 + h * HOUR).bloom).toBe(0);
    }
  });
});

describe("REQ-AQ-004 action edges", () => {
  it("pays for a scrubbed patch by its size and the tank", () => {
    const save = rich((s) => {
      s.tanks.amazon.algae = [{ id: "a1", x: 0.5, y: 0.5, hp: 1, max: 2, at: T0 }];
    });
    const r = E.apply(save, { type: "scrub", tank: "amazon", id: "a1" }, T0);
    expect(r.result).toEqual({ coins: 12, hp: 0 });
  });

  it("hatches a species with a maximum next to other fish", () => {
    const save = rich((s) => {
      s.tanks.amazon.fish = [fish("neon"), fish("neon")];
      s.tanks.amazon.eggs = [{ id: "e3", s: "betta", at: T0, x: 0.5 }];
    });
    const r = E.apply(save, { type: "hatch", tank: "amazon", id: "e3" }, T0 + 3 * HOUR);
    expect(r.result.born).toHaveLength(1);
    expect(r.result.soldFor).toBeGreaterThan(0);
  });

  it("hatches only as many big fry as there are places for", () => {
    const save = rich((s) => {
      s.tanks.pond.fish = [fish("guppy"), fish("guppy")];
      s.tanks.pond.eggs = [{ id: "e3", s: "goldfish", at: T0, x: 0.5 }];
    });
    const r = E.apply(save, { type: "hatch", tank: "pond", id: "e3" }, T0 + 3 * HOUR);
    expect(r.result.born).toHaveLength(2);
    // A clutch of three: the third fry is sold.
    expect(r.result.soldFor).toBeGreaterThan(0);
  });

  it("buys a fish with a maximum next to other fish", () => {
    const save = rich((s) => {
      s.tanks.amazon.fish = [fish("neon")];
    });
    expect(E.apply(save, { type: "buyFish", tank: "amazon", s: "betta" }, T0).ok).toBe(true);
  });

  it("fills mystery eggs with species up to and including the level", () => {
    const save = rich((s) => {
      s.level = 5;
    });
    const r = E.apply(save, { type: "buyEgg", tank: "amazon", kind: "mystery" }, T0);
    expect(r.ok).toBe(true);
    expect(["neon", "ember"]).toContain(save.tanks.amazon.eggs[0].s);
  });

  it("mixes species and colours across eggs", () => {
    const save = rich();
    for (let i = 0; i < 3; i++)
      E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, T0);
    for (let i = 0; i < 3; i++) E.apply(save, { type: "buyEgg", tank: "reef", kind: "golden" }, T0);
    expect(new Set(save.tanks.pond.eggs.map((e) => e.s)).size).toBeGreaterThan(1);
    expect(new Set(save.tanks.reef.eggs.map((e) => `${e.s}${e.v}`)).size).toBeGreaterThan(1);
    for (const e of save.tanks.reef.eggs) {
      expect(e.x).toBeGreaterThanOrEqual(0.1);
      expect(e.x).toBeLessThanOrEqual(0.8);
    }
  });

  it("finds no egg for a tank opened before its level", () => {
    const save = rich((s) => (s.level = 2));
    expect(E.apply(save, { type: "buyEgg", tank: "amazon", kind: "mystery" }, T0).error).toBe(
      "invalid",
    );
  });

  it("refuses decor from another tank, food and tanks that were not named", () => {
    const save = rich((s) => {
      s.tanks.abyss.unlocked = false;
    });
    const err = (a) => E.apply(save, a, T0).error;
    expect(err({ type: "buyDecor", tank: "pond", d: "idol", x: 0.5, row: "back" })).toBe("invalid");
    expect(err({ type: "buyFood" })).toBe("invalid");
    expect(err({ type: "buyDecor", tank: "pond", x: 0.5, row: "back" })).toBe("invalid");
    expect(err({ type: "unlockTank" })).toBe("invalid");
    expect(err({ type: "buyDecor", tank: "abyss", d: "vent", x: 0.5, row: "back" })).toBe(
      "invalid",
    );
  });
});

describe("REQ-PLAT-013 action fields", () => {
  it("refuses a field wrapped in a list", () => {
    const save = rich();
    const err = (a) => E.apply(save, a, T0).error;
    expect(err({ type: ["collect"], tank: "pond" })).toBe("invalid");
    expect(err({ type: "buyFood", food: ["flakes"] })).toBe("invalid");
    expect(err({ type: "buyFish", tank: "pond", s: ["guppy"] })).toBe("invalid");
    expect(err({ type: "buyDecor", tank: "pond", d: ["anubias"], x: 0.5, row: "front" })).toBe(
      "invalid",
    );
    expect(err({ type: "upgrade", tank: "pond", kind: ["size"] })).toBe("invalid");
    expect(err({ type: "scrub", tank: "pond", id: ["a1"] })).toBe("invalid");
    expect(err({ type: "play", tank: "pond", fish: ["f1"] })).toBe("invalid");
    expect(err({ type: "sellFish", tank: "pond", fish: ["f1"] })).toBe("invalid");
    expect(err({ type: "moveDecor", tank: "pond", id: "d1", x: 0.5, row: ["back"] })).toBe(
      "invalid",
    );
  });
});

describe("REQ-AQ-001 a new save", () => {
  it("starts with no trophies, no goals yet and an unused feeder", () => {
    const save = E.createSave(T0, 1);
    expect(save.ach).toEqual([]);
    expect(save.daily).toEqual({
      day: -1,
      goals: [],
      bonus: false,
      streak: 0,
      lastFull: -1,
      visited: [],
    });
    for (const id of E.TANK_IDS) expect(save.tanks[id].autoFed).toEqual([]);
  });

  it("places a plant at the back and pebbles at the front of the pond", () => {
    const decor = E.createSave(T0, 1).tanks.pond.decor;
    expect(decor.map(({ d, row, x, at }) => ({ d, row, x, at }))).toEqual([
      { d: "vallisneria", row: "back", x: 0.37, at: T0 },
      { d: "pebbles", row: "front", x: 0.27, at: 0 },
    ]);
  });
});

describe("REQ-AQ-008 save repair", () => {
  const stored = (edit) => {
    const save = JSON.parse(JSON.stringify(E.createSave(T0, 1)));
    edit(save);
    return E.migrate(save, T0 + 5 * HOUR);
  };

  it("replaces food and Fishdex records that are not objects", () => {
    expect(stored((s) => (s.food = 7)).food).toEqual({});
    expect(stored((s) => (s.food = "flakes")).food).toEqual({});
    expect(stored((s) => (s.dex = "guppy")).dex).toEqual({});
  });

  it("starts the daily record over when it is missing", () => {
    expect(stored((s) => delete s.daily).daily).toEqual({
      day: -1,
      goals: [],
      bonus: false,
      streak: 0,
      lastFull: -1,
      visited: [],
    });
  });

  it("adds missing tanks, only the pond open, scheduled from the save's own time", () => {
    const save = stored((s) => {
      delete s.tanks.pond;
      delete s.tanks.reef;
    });
    expect(save.tanks.pond.unlocked).toBe(true);
    expect(save.tanks.reef.unlocked).toBe(false);
    expect(save.tanks.reef.nextAlgae).toBe(T0 + C.RULES.algaeEveryHours * HOUR * 0.5);
  });

  it("drops fish and decor whose kind is wrapped in a list, and lists that are not lists", () => {
    const save = stored((s) => {
      s.tanks.pond.fish.push({ ...s.tanks.pond.fish[0], s: ["guppy"] });
      s.tanks.pond.decor.push({ id: "d9", d: ["pebbles"], x: 0.5, row: "front", at: 0 });
      s.tanks.pond.drops = "coins";
      s.tanks.pond.algae = null;
      s.tanks.pond.debris = 5;
      s.tanks.pond.autoFed = {};
    });
    expect(save.tanks.pond.fish).toHaveLength(2);
    expect(save.tanks.pond.decor.map((d) => d.d)).toEqual(["vallisneria", "pebbles"]);
    expect(save.tanks.pond.drops).toEqual([]);
    expect(save.tanks.pond.algae).toEqual([]);
    expect(save.tanks.pond.debris).toEqual([]);
    expect(save.tanks.pond.autoFed).toEqual([]);
  });

  it("keeps at most the decor a tank holds", () => {
    const save = stored((s) => {
      s.tanks.pond.decor = Array.from({ length: C.RULES.maxDecor + 3 }, (_, i) => ({
        id: `d${i}`,
        d: "anubias",
        x: 0.5,
        row: "front",
        at: 0,
      }));
    });
    expect(save.tanks.pond.decor).toHaveLength(C.RULES.maxDecor);
  });

  it("puts decor with a layer but no usable spot back on its old slot", () => {
    const save = stored((s) => {
      s.tanks.pond.decor[0].x = "0.5";
    });
    expect(save.tanks.pond.decor[0]).toMatchObject({ row: "back", x: C.LEGACY_SLOTS[0].x });
  });

  it("keeps upgrades within their levels", () => {
    const save = stored((s) => {
      s.tanks.pond.up = { size: 99, filter: 2.7, feeder: -1, chest: 1 };
    });
    expect(save.tanks.pond.up).toEqual({
      size: C.UPGRADES.size.cost.length,
      filter: 2,
      feeder: 0,
      chest: 1,
    });
  });
});
