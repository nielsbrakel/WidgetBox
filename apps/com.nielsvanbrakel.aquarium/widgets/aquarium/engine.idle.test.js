// What happens while nobody looks: how often algae and debris appear, how the cleaner crew
// and the feeder share out their work, when fish lay eggs, how coins pile up to the chest and
// what the "while you were away" card reports.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");

const T0 = Date.UTC(2026, 0, 1, 8);
const { HOUR, DAY } = E;
const STEP = 10 * 60000;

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

// A save past the tutorial, at the top level, with every trophy and today's goals done, and a
// pond with nothing scheduled: each test adds only what it looks at.
function calm(edit = () => {}) {
  const save = E.createSave(T0, 1);
  save.tut = C.TUTORIAL.length;
  save.level = C.RULES.maxLevel;
  save.daily = { day: 1e9, goals: [], bonus: false, streak: 0, lastFull: -1, visited: [] };
  save.ach = C.ACHIEVEMENTS.map((a) => a.id);
  const pond = save.tanks.pond;
  pond.fish = [];
  pond.drops = [];
  pond.algae = [];
  pond.debris = [];
  pond.nextAlgae = T0 + 100 * DAY;
  pond.nextDebris = T0 + 100 * DAY;
  edit(save, pond);
  return save;
}

const algae = (n, hp = 1) =>
  Array.from({ length: n }, (_, i) => ({ id: `a${i}`, x: 0.5, y: 0.5, hp, max: hp, at: T0 }));

describe("REQ-AQ-003 algae and debris over time", () => {
  // An empty pond grows algae every 3 h / 0.7; fish load and the filter change the pace.
  const algaeIn = (hours, edit) => {
    const save = calm((_s, pond) => {
      pond.nextAlgae = T0;
      edit(pond);
    });
    E.simulate(save, T0 + hours * HOUR);
    return save.tanks.pond.algae.length;
  };

  it("grows algae more slowly in an empty tank and with a better filter", () => {
    expect(algaeIn(20, () => {})).toBe(5);
    expect(algaeIn(20, (pond) => (pond.up.filter = 2))).toBe(4);
  });

  it("grows algae faster the fuller the tank is", () => {
    const guppies = (n) => (pond) => {
      for (let i = 0; i < n; i++) pond.fish.push(fish("guppy"));
    };
    expect(algaeIn(20, guppies(3))).toBe(6);
    expect(algaeIn(20, guppies(6))).toBe(7);
  });

  it("gives every algae patch one to three hits, somewhere on the glass", () => {
    const patches = [];
    for (let seed = 1; seed <= 12; seed++) {
      const save = calm((s, pond) => {
        s.seed = seed;
        pond.nextAlgae = T0;
      });
      E.simulate(save, T0 + 2 * DAY);
      patches.push(...save.tanks.pond.algae);
    }
    expect(patches.length).toBeGreaterThan(50);
    const hps = new Set(patches.map((a) => a.hp));
    expect([...hps].sort()).toEqual([1, 2, 3]);
    for (const a of patches) {
      expect(a.max).toBe(a.hp);
      expect(a.x).toBeGreaterThanOrEqual(0.07);
      expect(a.x).toBeLessThanOrEqual(0.81);
      expect(a.y).toBeGreaterThanOrEqual(0.14);
      expect(a.y).toBeLessThanOrEqual(0.64);
    }
    expect(Math.max(...patches.map((a) => a.x))).toBeGreaterThan(0.6);
    expect(Math.max(...patches.map((a) => a.y))).toBeGreaterThan(0.5);
  });

  it("drops debris only while fish live in the tank, faster when it is full", () => {
    const debrisIn = (hours, n) => {
      const save = calm((_s, pond) => {
        pond.nextDebris = T0;
        for (let i = 0; i < n; i++) pond.fish.push(fish("guppy"));
      });
      E.simulate(save, T0 + hours * HOUR);
      return save.tanks.pond.debris;
    };
    expect(debrisIn(20, 0)).toEqual([]);
    expect(debrisIn(20, 3)).toHaveLength(4);
    expect(debrisIn(20, 6)).toHaveLength(6);
    const pieces = [];
    for (let i = 0; i < 6; i++) pieces.push(...debrisIn(48, 6));
    for (const d of pieces) {
      expect(d).toEqual({ id: expect.any(String), x: expect.any(Number), at: expect.any(Number) });
      expect(d.x).toBeGreaterThanOrEqual(0.06);
      expect(d.x).toBeLessThanOrEqual(0.82);
    }
  });

  it("spawns what is due at the very end of a step", () => {
    const save = calm((_s, pond) => {
      pond.fish.push(fish("guppy"));
      pond.nextDebris = T0 + STEP;
    });
    E.simulate(save, T0 + STEP);
    expect(save.tanks.pond.debris).toHaveLength(1);
    expect(save.tanks.pond.debris[0].at).toBe(T0 + STEP);
  });

  it("stops adding debris once the sand is full", () => {
    const save = calm((_s, pond) => {
      pond.fish.push(fish("guppy"));
      pond.nextDebris = T0;
    });
    E.simulate(save, T0 + 4 * DAY);
    expect(save.tanks.pond.debris).toHaveLength(C.RULES.maxDebris);
  });
});

describe("REQ-AQ-003 cleaner crew", () => {
  it("lets a fry clean at half the pace of a grown cleaner", () => {
    const eaten = (stage) => {
      const save = calm((_s, pond) => {
        pond.fish.push(fish("snail", { stage, fed: 100 }));
        pond.algae = algae(9);
      });
      E.simulate(save, T0 + 10 * HOUR);
      return 9 - save.tanks.pond.algae.length;
    };
    expect(eaten(E.STAGE.ADULT)).toBe(3);
    expect(eaten(E.STAGE.FRY)).toBe(1);
  });

  it("takes several bites to clear a thick patch, and leaves the next one alone", () => {
    const save = calm((_s, pond) => {
      pond.fish.push(fish("snail"));
      pond.algae = algae(2, 3);
    });
    E.simulate(save, T0 + 10 * HOUR);
    expect(save.tanks.pond.algae).toHaveLength(1);
    expect(save.tanks.pond.algae[0].hp).toBe(3);
  });

  it("feeds the first of the hungriest cleaners with each bite", () => {
    const save = calm((_s, pond) => {
      pond.fish.push(fish("snail", { id: "a", fed: 20 }), fish("snail", { id: "b", fed: 20 }));
      pond.algae = algae(9);
    });
    E.simulate(save, T0 + 2 * HOUR);
    const [a, b] = save.tanks.pond.fish;
    // Two snails eat 0.7 patches an hour: one bite in two hours, for the first snail.
    expect(9 - save.tanks.pond.algae.length).toBe(1);
    expect(a.fed - b.fed).toBe(12);
  });

  it("does not save up bites while there is nothing to clean", () => {
    const save = calm((_s, pond) => {
      pond.fish.push(fish("snail"));
    });
    E.simulate(save, T0 + 10 * HOUR);
    expect(save.tanks.pond.crew.algae).toBe(1);
    save.tanks.pond.algae = algae(9);
    E.simulate(save, T0 + 10 * HOUR + STEP);
    expect(save.tanks.pond.algae).toHaveLength(8);
  });

  it("forgets half-done work when the tank has no cleaners", () => {
    const save = calm((_s, pond) => {
      pond.crew = { algae: 0.9, debris: 0.9 };
    });
    E.simulate(save, T0 + STEP);
    expect(save.tanks.pond.crew).toEqual({ algae: 0, debris: 0 });
  });
});

describe("REQ-AQ-003 feeder", () => {
  const hungry = (edit) =>
    calm((s, pond) => {
      pond.up.feeder = 1;
      s.food = { flakes: 5, pellets: 5 };
      edit(s, pond);
    });

  it("picks the food in stock that most of the fish eat", () => {
    const save = hungry((_s, pond) => {
      pond.fish.push(
        fish("guppy", { fed: 10 }),
        fish("snail", { fed: 10 }),
        fish("snail", { fed: 10 }),
      );
    });
    const r = E.apply(save, { type: "setTz", tz: 0 }, T0 + STEP);
    expect(r.ev).toContainEqual({ t: "autofeed", tank: "pond", food: "pellets", portions: 1 });
    expect(save.food).toEqual({ flakes: 5, pellets: 4 });
    expect(save.tanks.pond.fish.map((f) => Math.round(f.fed))).toEqual([9, 50, 50]);
  });

  it("keeps to the first food when two feed as many fish, and skips food out of stock", () => {
    const tie = hungry((_s, pond) => {
      pond.fish.push(fish("guppy", { fed: 10 }), fish("snail", { fed: 10 }));
    });
    expect(E.apply(tie, { type: "setTz", tz: 0 }, T0 + STEP).ev).toContainEqual(
      expect.objectContaining({ t: "autofeed", food: "flakes" }),
    );
    const out = hungry((s, pond) => {
      s.food = { flakes: 0, pellets: 2 };
      pond.fish.push(fish("guppy", { fed: 10 }), fish("guppy", { fed: 10 }), fish("snail"));
      pond.fish[2].fed = 10;
    });
    expect(E.apply(out, { type: "setTz", tz: 0 }, T0 + STEP).ev).toContainEqual(
      expect.objectContaining({ t: "autofeed", food: "pellets" }),
    );
  });

  it("feeds the hungriest fish first when stock runs short", () => {
    const save = hungry((s, pond) => {
      s.food = { flakes: 1 };
      const fed = [25, 5, 20, 15, 10, 1];
      for (const f of fed) pond.fish.push(fish("guppy", { fed: f + 0.75 }));
    });
    E.simulate(save, T0 + STEP);
    // One portion of flakes is five bites: the fish at 25 goes without.
    expect(save.tanks.pond.fish.map((f) => Math.round(f.fed))).toEqual([25, 35, 50, 45, 40, 31]);
    expect(save.food.flakes).toBe(0);
  });

  it("feeds again a full day after the last time", () => {
    const save = hungry((s, pond) => {
      s.t = T0 + DAY - STEP;
      pond.autoFed = [T0];
      pond.fish.push(fish("guppy", { fed: 10 }));
    });
    const r = E.apply(save, { type: "setTz", tz: 0 }, T0 + DAY);
    expect(r.ev).toContainEqual(expect.objectContaining({ t: "autofeed" }));
    expect(save.tanks.pond.autoFed).toEqual([T0 + DAY]);
  });
});

describe("REQ-AQ-003 edges of a step", () => {
  // One step is ten minutes; a guppy loses 0.75 of its food in it.
  const young = (extra) =>
    calm((_s, pond) => {
      pond.fish.push(fish("guppy", { stage: E.STAGE.JUVENILE, ...extra }));
    });

  it("grows a young fish only while it is fed above 30", () => {
    const at30 = young({ fed: 30.75 });
    E.simulate(at30, T0 + STEP);
    expect(at30.tanks.pond.fish[0].growth).toBe(0);
    const fed = young({ fed: 31.75 });
    E.simulate(fed, T0 + STEP);
    expect(fed.tanks.pond.fish[0].growth).toBeCloseTo(STEP / HOUR, 10);
  });

  it("grows up the moment its growing time is reached", () => {
    const save = young({ fed: 100, growth: C.SPECIES.guppy.grow - STEP / HOUR });
    E.simulate(save, T0 + STEP);
    expect(save.tanks.pond.fish[0].stage).toBe(E.STAGE.ADULT);
  });

  it("leaves a tank at exactly 30 for the feeder's next round", () => {
    const save = calm((s, pond) => {
      pond.up.feeder = 1;
      s.food = { flakes: 5 };
      pond.fish.push(fish("guppy", { fed: 30.75 }));
    });
    E.simulate(save, T0 + STEP);
    expect(save.tanks.pond.autoFed).toEqual([]);
  });

  it("takes a cleaner's bite the moment it is due", () => {
    const save = calm((_s, pond) => {
      pond.fish.push(fish("snail"));
      pond.algae = algae(3);
      // One step short of a whole bite.
      pond.crew.algae = 1 - C.SPECIES.snail.cleans.algae * (STEP / HOUR);
    });
    E.simulate(save, T0 + STEP);
    expect(save.tanks.pond.algae).toHaveLength(2);
  });
});

describe("REQ-AQ-004 breeding", () => {
  const pair = (edit) =>
    calm((s, pond) => {
      pond.decor.push({ id: "d9", d: "anubias", at: 0, x: 0.5, row: "front" });
      edit(s, pond);
    });

  // Guppies need 18 happy hours together; these have had 17 already.
  it("needs two grown, happy fish of one species, and not straight away", () => {
    const lay = (edit, headStart = 17) => {
      const save = pair((s, pond) => {
        pond.breed = { guppy: headStart, platy: headStart };
        edit(s, pond);
      });
      E.simulate(save, T0 + 2 * HOUR);
      return save.tanks.pond.eggs;
    };
    const two = (stage) => (_s, pond) => {
      pond.fish.push(fish("guppy", { stage }), fish("guppy", { stage }));
    };
    expect(lay(two(E.STAGE.ADULT))).toHaveLength(1);
    expect(lay(two(E.STAGE.ADULT), 0)).toEqual([]);
    expect(lay(two(E.STAGE.JUVENILE))).toEqual([]);
    expect(lay((_s, pond) => pond.fish.push(fish("guppy")))).toEqual([]);
    expect(lay((_s, pond) => pond.fish.push(fish("guppy"), fish("platy")))).toEqual([]);
  });

  it("counts a pair exactly at 70 happiness, not an unhappy one, and lays on the hour", () => {
    // No plant: fed 45 in clean water is 50 + 5 + 15 = 70.
    const lays = (fed) => {
      const save = calm((_s, pond) => {
        pond.decor = [];
        pond.fish.push(fish("guppy", { fed }), fish("guppy", { fed }));
        pond.breed = { guppy: C.SPECIES.guppy.breed - STEP / HOUR };
      });
      E.simulate(save, T0 + STEP);
      return save.tanks.pond.eggs.length;
    };
    expect(lays(45.75)).toBe(1);
    expect(lays(5)).toBe(0);
  });

  it("lets one species breed while another species' eggs wait", () => {
    const save = pair((_s, pond) => {
      pond.fish.push(fish("guppy"), fish("guppy"));
      pond.breed = { guppy: 17 };
      pond.eggs = [{ id: "e1", s: "platy", at: T0, x: 0.5 }];
    });
    E.simulate(save, T0 + 2 * HOUR);
    const eggs = save.tanks.pond.eggs;
    expect(eggs.map((e) => e.s)).toEqual(["platy", "guppy"]);
    expect(eggs[1].x).toBeGreaterThanOrEqual(0.1);
    expect(eggs[1].x).toBeLessThanOrEqual(0.8);
  });
});

describe("REQ-AQ-003 coins while away", () => {
  // Three grown guppies make 9 coins an hour in coins of 3; a basic chest holds six hours.
  const earning = (edit = () => {}) =>
    calm((s, pond) => {
      for (let i = 0; i < 3; i++) pond.fish.push(fish("guppy", { fed: 100 }));
      pond.decor.push({ id: "d9", d: "anubias", at: 0, x: 0.5, row: "front" });
      edit(s, pond);
    });
  const total = (tank) => tank.drops.reduce((n, d) => n + d.v, 0);

  it("fills the chest to exactly its size and then stops", () => {
    const save = earning();
    expect(E.coinCap(save.tanks.pond)).toBe(54);
    E.simulate(save, T0 + 2 * DAY);
    expect(total(save.tanks.pond)).toBe(54);
    expect(save.tanks.pond.pending).toBe(0);
  });

  it("stops below the chest when the next coin would not fit", () => {
    // 10.2 coins an hour in coins of 3: a chest of 61 holds 60 and no fourth-of-a-coin more.
    const save = earning((_s, pond) => pond.fish.push(fish("white_cloud")));
    expect(E.coinCap(save.tanks.pond)).toBe(61);
    E.simulate(save, T0 + 2 * DAY);
    expect(total(save.tanks.pond)).toBe(60);
  });

  it("adds new coins to the smallest coin once the sand holds the most coins", () => {
    const save = earning((_s, pond) => {
      pond.up.chest = 4;
      pond.drops = [9, 2, 9, 2, 9, 9, 9, 9].map((v, i) => ({ id: `c${i}`, x: 0.5, v }));
    });
    E.simulate(save, T0 + 20 * 60000);
    expect(save.tanks.pond.drops.map((d) => d.v)).toEqual([9, 5, 9, 2, 9, 9, 9, 9]);
  });

  it("reports what appeared while away", () => {
    const save = earning((_s, pond) => {
      pond.drops = [{ id: "c0", x: 0.5, v: 6 }];
      pond.algae = algae(2);
      pond.debris = [{ id: "w0", x: 0.5, at: T0 }];
      pond.eggs = [{ id: "e0", s: "platy", at: T0, x: 0.5 }];
      pond.breed = { guppy: 17 };
      pond.pending = 1.5;
      pond.nextAlgae = T0 + HOUR;
      pond.nextDebris = T0 + HOUR;
    });
    const before = total(save.tanks.pond) + 1.5;
    const summary = E.simulate(save, T0 + 10 * HOUR);
    const pond = save.tanks.pond;
    expect(summary.hours).toBe(10);
    expect(summary.coins).toBe(Math.floor(total(pond) + pond.pending - before));
    expect(summary.coins).toBeGreaterThan(40);
    expect(summary.algae).toBe(pond.algae.length - 2);
    expect(summary.algae).toBeGreaterThan(0);
    expect(summary.debris).toBe(pond.debris.length - 1);
    expect(summary.debris).toBeGreaterThan(0);
    expect(summary.eggs).toBe(1);
    expect(pond.eggs).toHaveLength(2);
  });

  it("does not count coins collected before as new", () => {
    const save = earning((_s, pond) => {
      pond.drops = [{ id: "c0", x: 0.5, v: 30 }];
      pond.up.chest = 4;
    });
    const summary = E.simulate(save, T0 + HOUR);
    expect(summary.coins).toBe(9);
  });
});

describe("REQ-AQ-004 a fresh load", () => {
  it("hands out today's goals and earned trophies even when no time passed", () => {
    const save = calm((s, pond) => {
      s.daily.day = -1;
      s.ach = [];
      for (let i = 0; i < 5; i++) pond.fish.push(fish("white_cloud"));
    });
    const ev = [];
    E.simulate(save, save.t, ev);
    expect(save.daily.goals).toHaveLength(C.RULES.goalsPerDay);
    expect(save.ach).toContain("fish_5");
    expect(ev).toContainEqual({ t: "ach", id: "fish_5", pearls: 2 });
  });
});
