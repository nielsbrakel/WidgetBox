// How a player moves on: xp and levels, the tutorial, daily goals and their rewards, trophies,
// and what each action pays in xp and goal progress.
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

// Past the tutorial at level 5 with every trophy, and today's goals set by the test.
function player(edit = () => {}, goals = []) {
  const save = E.createSave(T0, 1);
  save.tut = C.TUTORIAL.length;
  save.level = 5;
  save.xp = 0;
  save.coins = 1e6;
  save.pearls = 1000;
  save.ach = C.ACHIEVEMENTS.map((a) => a.id);
  save.daily = {
    day: E.localDay(save, T0),
    goals: goals.map((k) => ({ k, n: 5, p: 0, done: false })),
    bonus: false,
    streak: 0,
    lastFull: -1,
    visited: ["pond"],
  };
  const pond = save.tanks.pond;
  pond.nextAlgae = T0 + 100 * DAY;
  pond.nextDebris = T0 + 100 * DAY;
  edit(save, pond);
  return save;
}

// Today's goals for each of `days` days, read on a fresh load.
function goalsOver(days, edit) {
  const save = player(edit);
  save.daily.day = -1;
  const all = [];
  for (let d = 0; d < days; d++) {
    save.t = T0 + d * DAY;
    E.simulate(save, save.t);
    all.push(save.daily.goals);
  }
  return all;
}

describe("REQ-AQ-004 levels", () => {
  it("levels up on exactly the xp the level asks for", () => {
    const save = player((s, pond) => {
      s.level = 1;
      s.xp = E.xpFor(1) - 1;
      pond.drops = [{ id: "c", x: 0.5, v: 5 }];
    });
    E.apply(save, { type: "collect", tank: "pond" }, T0);
    expect(save.level).toBe(2);
    expect(save.xp).toBe(0);
  });

  it("gives each action its xp", () => {
    const xpFor = (action, edit = () => {}) => {
      const save = player(edit);
      const r = E.apply(save, action, T0 + 3 * HOUR);
      expect(r.ok).toBe(true);
      return save.xp;
    };
    const algae = { id: "a9", x: 0.5, y: 0.5, hp: 1, max: 1, at: T0 };
    const egg = { id: "e9", s: "guppy", at: T0, x: 0.5, m: 1 };
    expect(xpFor({ type: "scrub", tank: "pond", id: "a9" }, (_s, p) => (p.algae = [algae]))).toBe(
      3,
    );
    expect(
      xpFor({ type: "vacuum", tank: "pond", id: "w9" }, (_s, p) => {
        p.debris = [{ id: "w9", x: 0.5, at: T0 }];
      }),
    ).toBe(2);
    expect(
      xpFor({ type: "play", tank: "pond", fish: "x" }, (_s, p) =>
        p.fish.push(fish("guppy", { id: "x" })),
      ),
    ).toBe(2);
    expect(xpFor({ type: "hatch", tank: "pond", id: "e9" }, (_s, p) => (p.eggs = [egg]))).toBe(10);
    expect(xpFor({ type: "buyFish", tank: "pond", s: "guppy" })).toBe(5);
    expect(xpFor({ type: "buyEgg", tank: "pond", kind: "mystery" })).toBe(5);
    expect(xpFor({ type: "buyDecor", tank: "pond", d: "anubias", x: 0.5, row: "front" })).toBe(5);
  });
});

describe("REQ-AQ-004 tutorial", () => {
  const lesson = (index, edit = () => {}) =>
    player((s, pond) => {
      s.tut = index;
      s.tutProg = 0;
      edit(s, pond);
    });

  it("needs three bites for the feeding lesson", () => {
    const save = lesson(1, (_s, pond) => {
      pond.bits = 5;
    });
    const id = save.tanks.pond.fish[0].id;
    for (let i = 0; i < 2; i++)
      E.apply(save, { type: "eat", tank: "pond", food: "flakes", fish: id }, T0);
    expect(save.tut).toBe(1);
    expect(save.tutProg).toBe(2);
    E.apply(save, { type: "eat", tank: "pond", food: "flakes", fish: id }, T0);
    expect(save.tut).toBe(2);
  });

  it("ignores chores the current lesson is not about", () => {
    const save = lesson(1);
    E.apply(save, { type: "scrub", tank: "pond", id: save.tanks.pond.algae[0].id }, T0);
    E.apply(save, { type: "buyFish", tank: "pond", s: "guppy" }, T0);
    expect(save.tut).toBe(1);
    expect(save.tutProg).toBe(0);
  });

  it("counts only a decor purchase for the decor lesson and a fish for the fish lesson", () => {
    const feeding = lesson(1);
    E.apply(feeding, { type: "buyDecor", tank: "pond", d: "anubias", x: 0.5, row: "front" }, T0);
    expect(feeding.tutProg).toBe(0);
    const buying = lesson(4);
    E.apply(buying, { type: "scrub", tank: "pond", id: buying.tanks.pond.algae[0].id }, T0);
    expect(buying.tut).toBe(4);
    expect(buying.tutProg).toBe(0);
  });

  it("pays coins and 15 xp for a finished lesson", () => {
    const save = lesson(2);
    const coins = save.coins;
    const r = E.apply(save, { type: "scrub", tank: "pond", id: save.tanks.pond.algae[0].id }, T0);
    expect(r.ev).toContainEqual({ t: "tutorial", id: "scrub", coins: 15 });
    expect(save.xp).toBe(C.RULES.xp.scrub + 15);
    expect(save.coins).toBe(coins + 15 + C.RULES.scrubCoins);
  });
});

describe("REQ-AQ-004 daily goals", () => {
  it("only asks for what the level and the open tanks allow", () => {
    const early = goalsOver(40, (s) => (s.level = 1)).flat();
    expect(new Set(early.map((g) => g.k))).toEqual(new Set(["feed", "collect", "scrub", "vacuum"]));
    const oneTank = goalsOver(40, (s) => (s.level = C.RULES.maxLevel)).flat();
    expect(oneTank.some((g) => g.k === "visit")).toBe(false);
    expect(oneTank.some((g) => g.k === "hatch")).toBe(true);
  });

  it("sets three distinct goals a day, each within its catalog range", () => {
    const days = goalsOver(150, (s) => {
      s.level = C.RULES.maxLevel;
      for (const id of E.TANK_IDS) s.tanks[id].unlocked = true;
    });
    const seen = {};
    for (const goals of days) {
      expect(goals).toHaveLength(C.RULES.goalsPerDay);
      expect(new Set(goals.map((g) => g.k)).size).toBe(goals.length);
      for (const g of goals) {
        expect(g).toEqual({ k: g.k, n: g.n, p: 0, done: false });
        if (g.k === "collect") continue;
        const [lo, hi] = C.GOALS[g.k].n;
        expect(g.n).toBeGreaterThanOrEqual(lo);
        expect(g.n).toBeLessThanOrEqual(hi);
        seen[g.k] ??= new Set();
        seen[g.k].add(g.n);
      }
    }
    // The whole range is used, ends included.
    for (const k of ["feed", "scrub", "vacuum", "play"]) {
      const [lo, hi] = C.GOALS[k].n;
      expect(seen[k].has(lo) && seen[k].has(hi)).toBe(true);
    }
    expect(seen.visit).toEqual(new Set([2]));
  });

  // Three grown goldfish earn 30 coins an hour: 720 a day.
  const goldfish = (s, pond) => {
    pond.fish = [fish("goldfish"), fish("goldfish"), fish("goldfish")];
    s.tanks.amazon.fish = [fish("discus"), fish("discus")];
  };

  it("asks to collect a quarter of a day's income and pays an eighth of it per goal", () => {
    const collect = goalsOver(30, goldfish)
      .flat()
      .filter((g) => g.k === "collect");
    expect(collect.length).toBeGreaterThan(0);
    for (const g of collect) expect(g.n).toBe(180);
    expect(E.goalReward(player(goldfish))).toBe(85);
    expect(E.goalReward(player((_s, pond) => (pond.fish = [])))).toBe(25);
  });

  it("pays the goal reward and 40 xp when a goal is done", () => {
    const save = player(goldfish, ["scrub"]);
    save.daily.goals[0].n = 1;
    save.tanks.pond.algae = [{ id: "a9", x: 0.5, y: 0.5, hp: 1, max: 1, at: T0 }];
    const coins = save.coins;
    const r = E.apply(save, { type: "scrub", tank: "pond", id: "a9" }, T0);
    expect(r.ev).toContainEqual({ t: "goal", k: "scrub", coins: 85 });
    expect(save.coins).toBe(coins + 85 + C.RULES.scrubCoins);
    expect(save.xp).toBe(C.RULES.xp.scrub + C.RULES.xp.goal);
  });

  it("counts play, hatching and bought eggs towards their goals", () => {
    const save = player(
      (_s, pond) => {
        pond.fish.push(fish("guppy", { id: "x" }));
        pond.eggs = [{ id: "e9", s: "guppy", at: T0, x: 0.5, m: 1 }];
      },
      ["play", "hatch", "buy"],
    );
    const now = T0 + 3 * HOUR;
    E.apply(save, { type: "play", tank: "pond", fish: "x" }, now);
    E.apply(save, { type: "hatch", tank: "pond", id: "e9" }, now);
    E.apply(save, { type: "buyEgg", tank: "pond", kind: "mystery" }, now);
    expect(save.daily.goals.map((g) => g.p)).toEqual([1, 1, 1]);
  });

  it("opens the bonus again on a new day", () => {
    const save = player();
    save.daily.bonus = true;
    E.simulate(save, T0 + DAY);
    expect(save.daily.bonus).toBe(false);
  });
});

describe("REQ-AQ-004 trophies", () => {
  it("awards a trophy the moment its count is reached, once", () => {
    const save = player((s, pond) => {
      s.ach = [];
      s.stats.coinsEarned = 0;
      pond.fish = [fish("guppy"), fish("guppy"), fish("guppy"), fish("guppy")];
    });
    const pearls = save.pearls;
    const r = E.apply(save, { type: "buyFish", tank: "pond", s: "white_cloud" }, T0);
    expect(r.ev).toContainEqual({ t: "ach", id: "fish_5", pearls: 2 });
    expect(save.ach).toContain("fish_5");
    expect(save.pearls).toBe(pearls + 2 + C.DEX_PEARLS.species);
    const again = E.apply(save, { type: "buyFish", tank: "pond", s: "white_cloud" }, T0);
    expect(again.ev.filter((e) => e.t === "ach")).toEqual([]);
  });

  it("leaves the trophy for later one fish short", () => {
    const save = player((s, pond) => {
      s.ach = [];
      pond.fish = [fish("guppy"), fish("guppy"), fish("guppy")];
    });
    E.apply(save, { type: "buyFish", tank: "pond", s: "white_cloud" }, T0);
    expect(save.ach).not.toContain("fish_5");
  });
});

describe("REQ-AQ-004 apply", () => {
  it("reports no events for an action that changes nothing visible", () => {
    const save = player();
    expect(E.apply(save, { type: "setTz", tz: 0 }, T0)).toEqual({ ok: true, result: {}, ev: [] });
  });

  it("catches up the time before it applies the action", () => {
    const save = player((_s, pond) => {
      pond.fish = [fish("goldfish")];
      pond.drops = [];
    });
    const r = E.apply(save, { type: "collect", tank: "pond" }, T0 + 2 * HOUR);
    expect(r.ok).toBe(true);
    expect(r.result.coins).toBeGreaterThan(0);
    expect(save.t).toBe(T0 + 2 * HOUR);
  });
});
