import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");
const V = require("./public/views.js");

const T0 = Date.UTC(2026, 0, 1, 8);
const MIN = 60000;

// Shows keys with their values, so a test reads which text a view picked.
const t = (key, vars) =>
  vars
    ? `${key}(${Object.entries(vars)
        .map(([k, v]) => `${k}=${v}`)
        .join(",")})`
    : key;

// Like say(), with icons written as [name] so tests see where they go.
const show = (text) => {
  if (text == null) return "";
  if (Array.isArray(text)) return text.map(show).join("");
  if (typeof text !== "object") return String(text);
  if ("icon" in text) return `[${text.icon}]`;
  return V.say(t, text);
};

const fresh = () => E.createSave(T0, 1);

const layout =
  (per = 6, rows = 2) =>
  () => ({ cols: 3, rows, per, itemH: 80 });

describe("say", () => {
  it("joins texts, translates keys with their values and leaves icons out", () => {
    expect(V.say(t, null)).toBe("");
    expect(V.say(t, [{ icon: "coin" }, 12, " ", { key: "buy" }])).toBe("12 buy");
    expect(V.say(t, { key: "levelN", vars: { n: 3 } })).toBe("levelN(n=3)");
    expect(V.say(t, { join: [[{ key: "a" }], ["b"]], sep: ", " })).toBe("a, b");
  });

  it("translates values that are texts themselves", () => {
    const text = { key: "eats", vars: { foods: { join: [{ key: "x" }, { key: "y" }], sep: "/" } } };
    expect(V.say(t, text)).toBe("eats(foods=x/y)");
    expect(V.say(t, { key: "k", vars: { time: [5, { key: "m" }], none: null } })).toBe(
      "k(time=5m,none=null)",
    );
  });

  it("capitalises a translated text when asked", () => {
    const lower = () => "flakes";
    expect(V.say(lower, { key: "food.flakes", cap: true })).toBe("Flakes");
    expect(V.say(lower, { key: "food.flakes" })).toBe("flakes");
  });
});

describe("fishName", () => {
  it("gives the same fish the same name and different fish varied ones", () => {
    expect(V.fishName("f1")).toBe(V.fishName("f1"));
    const names = new Set(Array.from({ length: 40 }, (_, i) => V.fishName(`f${i}`)));
    expect(names.size).toBeGreaterThan(10);
  });
});

describe("hud", () => {
  it("shows level, wallet, a stepped level bar and the goal dot while goals are open", () => {
    const save = fresh();
    save.coins = 12345;
    save.pearls = 3;
    save.xp = Math.floor(E.xpFor(1) * 0.37);
    expect(V.hud(save)).toEqual({
      level: "1",
      coins: "12.3k",
      pearls: "3",
      levelBar: "30%",
      goalDot: true,
    });
  });

  it("formats large amounts with k and M", () => {
    const save = fresh();
    for (const [n, out] of [
      [9999, "9999"],
      [10000, "10k"],
      [99999, "100k"],
      [123456, "123k"],
      [1e6, "1M"],
      [2.45e6, "2.5M"],
    ]) {
      save.coins = n;
      expect(V.hud(save).coins).toBe(out);
    }
  });

  it("fills the bar at the top level and drops the dot when every goal is done", () => {
    const save = fresh();
    save.level = C.RULES.maxLevel;
    save.tut = C.TUTORIAL.length;
    save.daily.goals = [{ done: true }];
    expect(V.hud(save)).toMatchObject({ levelBar: "100%", goalDot: false });
    save.daily.goals.push({ done: false });
    expect(V.hud(save).goalDot).toBe(true);
    save.level = 1;
    save.xp = E.xpFor(1) * 5;
    expect(V.hud(save).levelBar).toBe("100%");
  });
});

describe("chips", () => {
  it("lists at most two, most urgent first", () => {
    const save = fresh();
    const tank = save.tanks.pond;
    for (const f of tank.fish) f.fed = 0;
    tank.dirt = 100;
    const list = V.chips(save, T0);
    expect(list.length).toBeLessThanOrEqual(2);
    expect(list[0]).toEqual({
      id: "hungry",
      tone: "warn",
      icon: "food",
      label: { key: "chip.hungry", vars: { n: 2 } },
    });
  });

  it("has nothing to say about a calm tank", () => {
    const save = fresh();
    for (const f of save.tanks.pond.fish) f.fed = 100;
    expect(V.chips(save, T0)).toEqual([]);
  });

  it("says when eggs are ready, the water is poor and the coin tray is full", () => {
    const save = fresh();
    const tank = save.tanks.pond;
    for (const f of tank.fish) f.fed = 100;
    tank.eggs.push({ id: "e1", s: "guppy", at: T0 - 48 * E.HOUR });
    expect(V.chips(save, T0).map((c) => c.id)).toEqual(["eggs"]);
    for (let i = 0; i < 40; i++) tank.algae.push({ id: `a${i}`, x: 0.5, y: 0.5, hp: 3, max: 3 });
    const info = E.tankInfo(save, "pond", T0);
    expect(info.water).toBeLessThan(65);
    const water = V.chips(save, T0)[1];
    expect(water).toMatchObject({ id: "water", tone: "warn", icon: "water" });
    expect(water.label).toEqual({ key: "chip.water", vars: { n: Math.round(info.water) } });

    const full = fresh();
    for (const f of full.tanks.pond.fish) f.fed = 100;
    const cap = E.tankInfo(full, "pond", T0).cap;
    full.tanks.pond.drops = [{ id: "c", x: 0.5, v: cap }];
    expect(V.chips(full, T0)).toEqual([
      { id: "full", tone: "warn", icon: "coin", label: { key: "chip.full" } },
    ]);
  });
});

describe("coach", () => {
  it("is gone after the tutorial, over a sheet and while placing decor", () => {
    const save = fresh();
    expect(V.coach(save, "look", true)).toBeNull();
    expect(V.coach(save, "place", false)).toBeNull();
    save.tut = C.TUTORIAL.length;
    expect(V.coach(save, "look", false)).toBeNull();
  });

  it("points at the coin and the algae for those lessons", () => {
    const save = fresh();
    expect(V.coach(save, "look", false)).toEqual({
      step: `1/${C.TUTORIAL.length}`,
      text: { key: "tut.collect" },
      pointer: "drop",
      pulse: null,
      hidden: false,
    });
    save.tut = C.TUTORIAL.findIndex((s) => s.id === "scrub");
    expect(V.coach(save, "look", false).pointer).toBe("algae");
  });

  it("pulses the feed button until feeding starts, then says where to tap", () => {
    const save = fresh();
    save.tut = C.TUTORIAL.findIndex((s) => s.id === "feed");
    expect(V.coach(save, "look", false)).toMatchObject({
      pointer: null,
      pulse: "feed",
      text: { key: "tut.feed" },
      hidden: false,
    });
    expect(V.coach(save, "feed", false)).toMatchObject({
      pulse: null,
      text: { key: "tut.feedTap" },
      hidden: true,
    });
  });

  it.each(["buy_decor", "buy_fish"])("pulses the shop for %s", (id) => {
    const save = fresh();
    save.tut = C.TUTORIAL.findIndex((s) => s.id === id);
    expect(V.coach(save, "look", false).pulse).toBe("shop");
    expect(V.coach(save, "play", false).hidden).toBe(true);
  });
});

describe("modeExpired", () => {
  it("ends feeding and playing after 25 s, never looking or placing", () => {
    expect(V.modeExpired("feed", 0, 25000)).toBe(false);
    expect(V.modeExpired("feed", 0, 25001)).toBe(true);
    expect(V.modeExpired("play", 0, 25001)).toBe(true);
    for (const mode of ["look", "place", "move"]) expect(V.modeExpired(mode, 0, 1e9)).toBe(false);
  });
});

describe("pickFood", () => {
  it("picks what most fish eat, preferring food in stock, among foods for the level", () => {
    const save = fresh();
    expect(V.pickFood(save)).toBe("flakes");
    save.level = 2;
    save.food.flakes = 0;
    save.food.pellets = 5;
    const guppyEats = C.SPECIES.guppy.eats;
    expect(V.pickFood(save)).toBe(guppyEats.includes("pellets") ? "pellets" : "flakes");
    save.tanks.pond.fish = [];
    save.food.pellets = 0;
    expect(V.pickFood(save)).toBe("flakes");
  });

  it("falls back to flakes when no food is unlocked", () => {
    const save = fresh();
    save.level = 0;
    expect(V.pickFood(save)).toBe("flakes");
  });
});

describe("tray", () => {
  const now = T0;

  it("is empty in look mode", () => {
    expect(V.tray(fresh(), "look", { now })).toBeNull();
  });

  it("lists the unlocked foods with their stock and hints at the chosen one", () => {
    const save = fresh();
    save.food = { flakes: 4, pellets: 9 };
    const view = V.tray(save, "feed", { food: "flakes", now });
    expect(view.foods).toEqual([{ id: "flakes", on: true, count: 4, color: "#f2a03a" }]);
    expect(view.hint).toEqual({ key: "hint.feed", vars: { food: { key: "food.flakes" } } });
    save.level = 2;
    expect(V.tray(save, "feed", { food: "pellets", now }).foods[1]).toEqual({
      id: "pellets",
      on: true,
      count: 9,
      color: "#a8642e",
    });
  });

  it("says when the food is gone or nobody eats it", () => {
    const save = fresh();
    save.food = {};
    expect(V.tray(save, "feed", { food: "flakes", now }).hint).toEqual({ key: "hint.noFood" });
    expect(V.tray(save, "feed", { food: "flakes", now }).foods[0].count).toBe(0);
    save.food = { krill: 3 };
    expect(V.tray(save, "feed", { food: "krill", now }).hint).toEqual({
      key: "hint.noEaters",
      vars: { food: { key: "food.krill" } },
    });
  });

  it("counts the fish ready to play", () => {
    const save = fresh();
    expect(V.tray(save, "play", { now }).hint).toEqual({ key: "hint.play", vars: { n: 2 } });
    for (const f of save.tanks.pond.fish) f.played = now;
    expect(V.tray(save, "play", { now }).hint).toEqual({ key: "hint.playTired" });
  });

  it.each(["place", "move"])("offers the depth layers the piece fits in when it is %s", (mode) => {
    const place = { rows: ["mid", "back"], row: "mid" };
    const view = V.tray(fresh(), mode, { place, now });
    expect(view.hint).toEqual({ key: "hint.place" });
    expect(view.layers).toEqual(
      Object.keys(C.LAYERS).map((row) => ({
        row,
        on: row === "mid",
        enabled: row === "mid" || row === "back",
        label: { key: `layer.${row}` },
      })),
    );
  });
});

describe("cardSide", () => {
  it("opens away from the tap", () => {
    expect(V.cardSide(60, 100)).toBe("left");
    expect(V.cardSide(50, 100)).toBe("right");
  });
});

describe("card", () => {
  it("shows a fish's name, kind, needs, growth, income and sell price", () => {
    const save = fresh();
    const f = save.tanks.pond.fish[0];
    f.fed = 10;
    const card = V.card(save, "fish", f.id, T0);
    const info = E.fishInfo(save, "pond", f.id, T0);
    expect(show(card.title)).toBe(V.fishName(f.id));
    expect(card.subs.map(show)).toEqual([`species.guppy · stage.${info.stage}`]);
    expect(card.stats).toEqual([
      { label: { key: "fed" }, tone: "bad", pct: 10 },
      {
        label: { key: "happy" },
        tone: info.happiness < 40 ? "bad" : info.happiness < 65 ? "warn" : "",
        pct: info.happiness,
      },
      { label: { key: "growth" }, tone: "", pct: Math.round(info.growPct * 100), accent: true },
    ]);
    expect(show(card.tags[0].text)).toMatch(/^\[coin\] [\d.]+\/hourShort$/);
    expect(card.buttons).toEqual([
      {
        tone: "danger",
        action: "sellFish",
        content: [{ key: "sell" }, " ", { icon: "coin" }, String(info.sell)],
      },
    ]);
  });

  it("colours the fed bar by how hungry the fish is and drops growth for adults", () => {
    const save = fresh();
    const f = save.tanks.pond.fish[0];
    f.stage = E.STAGE.ADULT;
    f.fed = 30;
    expect(V.card(save, "fish", f.id, T0).stats[0].tone).toBe("warn");
    f.fed = 80;
    const card = V.card(save, "fish", f.id, T0);
    expect(card.stats[0].tone).toBe("");
    expect(card.stats).toHaveLength(2);
  });

  it("lists what helps and hurts a fish, and a cleaner's trait", () => {
    const save = fresh();
    save.level = 30;
    const tank = save.tanks.pond;
    const cleaner = Object.keys(C.SPECIES).find(
      (s) => C.SPECIES[s].cleans && C.SPECIES[s].tank === "pond",
    );
    tank.fish.push({ ...tank.fish[0], id: "f9", s: cleaner });
    for (const f of tank.fish) f.fed = 0;
    const card = V.card(save, "fish", "f9", T0);
    const tags = card.tags.map((tag) => [tag.tone, show(tag.text)]);
    expect(tags).toContainEqual(["", "trait.cleaner"]);
    const reasons = E.fishInfo(save, "pond", "f9", T0).reasons.filter((r) => r.v);
    expect(tags.filter(([tone]) => tone === "minus").length).toBe(
      reasons.filter((r) => r.v < 0 && r.k !== "playful").length,
    );
    expect(tags.some(([tone, text]) => tone === "minus" && /^-\d+ reason\./.test(text))).toBe(true);
  });

  it("says a fish is playful or happy about its tank with a plus", () => {
    const save = fresh();
    const f = save.tanks.pond.fish[0];
    f.played = T0 - 1;
    f.fed = 100;
    const tags = V.card(save, "fish", f.id, T0).tags;
    const info = E.fishInfo(save, "pond", f.id, T0);
    if (info.reasons.some((r) => r.k === "playful"))
      expect(tags).toContainEqual({ tone: "plus", text: [{ key: "reason.playful" }] });
    for (const r of info.reasons.filter((r) => r.v > 0 && r.k !== "playful"))
      expect(tags.map((tag) => show(tag.text))).toContain(`+${r.v} reason.${r.k}(home=,n=${r.n})`);
  });

  it("shows a decor piece's tags, bonus, fans and refund", () => {
    const save = fresh();
    const slot = save.tanks.pond.decor[0];
    const item = C.DECOR[slot.d];
    const card = V.card(save, "decor", slot.id, T0);
    expect(show(card.title)).toBe(`decor.${slot.d}`);
    const tags = item.tags.map((tag) => `tag.${tag}`).join(" · ");
    expect(show(card.subs[0])).toBe(
      item.bonus ? `${tags} · +${Math.round(item.bonus * 100)}% income` : tags,
    );
    const refund = item.pearls
      ? Math.floor(item.pearls * C.RULES.decorSellReturn)
      : Math.round(item.price * C.RULES.decorSellReturn);
    expect(card.buttons.map((b) => [b.tone, b.action, show(b.content)])).toEqual([
      ["", "moveDecor", "[move]move"],
      ["danger", "sellDecor", `sell [${item.pearls ? "pearl" : "coin"}]${refund}`],
    ]);
  });

  it("counts the fish that like a decor piece and refunds pearls for pearl decor", () => {
    const save = fresh();
    const pearlDecor = Object.keys(C.DECOR).find((d) => C.DECOR[d].pearls);
    const liked = Object.keys(C.DECOR).find(
      (d) => !C.DECOR[d].pearls && C.DECOR[d].tags.some((t) => C.SPECIES.guppy.likes?.includes(t)),
    );
    const bonus = Object.keys(C.DECOR).find((d) => C.DECOR[d].bonus);
    save.tanks.pond.decor.push(
      { id: "dp", d: pearlDecor, x: 0.5, row: "mid" },
      { id: "dl", d: liked, x: 0.5, row: "mid" },
      { id: "db", d: bonus, x: 0.5, row: "mid" },
    );
    const pearl = V.card(save, "decor", "dp", T0).buttons[1];
    expect(show(pearl.content)).toBe(
      `sell [pearl]${Math.floor(C.DECOR[pearlDecor].pearls * C.RULES.decorSellReturn)}`,
    );
    expect(show(V.card(save, "decor", "dl", T0).subs[1])).toBe("decorFans(n=2)");
    expect(show(V.card(save, "decor", "db", T0).subs[0])).toContain(
      `+${Math.round(C.DECOR[bonus].bonus * 100)}% income`,
    );
  });

  it("counts a fish that needs a decor tag as a fan", () => {
    const save = fresh();
    const needy = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].needs);
    const sp = C.SPECIES[needy];
    const d = Object.keys(C.DECOR).find((k) => C.DECOR[k].tags.includes(sp.needs));
    const tank = save.tanks.pond;
    tank.fish = [{ ...tank.fish[0], id: "fn", s: needy }];
    tank.decor = [{ id: "dn", d, x: 0.5, row: "mid" }];
    expect(V.card(save, "decor", "dn", T0).subs[1]).toEqual([{ key: "decorFans", vars: { n: 1 } }]);
  });

  it("counts down to hatching, then offers to sell the fry or grow the tank", () => {
    const save = fresh();
    const eggs = save.tanks.pond.eggs;
    eggs.push({ id: "e1", s: "guppy", at: T0 - 30 * MIN });
    const waiting = V.card(save, "egg", "e1", T0);
    expect(show(waiting.title)).toBe("eggsOf(name=species.guppy)");
    expect(waiting.buttons).toBeUndefined();
    const left = C.RULES.eggHatchHours * 60 - 30;
    expect(show(waiting.subs[0])).toMatch(/^eggsHatchIn\(time=/);
    expect(show(waiting.subs[0])).toBe(
      left < 60
        ? `eggsHatchIn(time=${left}minShort)`
        : `eggsHatchIn(time=${Math.floor(left / 60)}hourShort ${left % 60}minShort)`,
    );
    eggs[0].at = T0 - 100 * E.HOUR;
    const ready = V.card(save, "egg", "e1", T0);
    expect(ready.subs).toEqual([[{ key: "eggsFull" }]]);
    expect(ready.buttons.map((b) => [b.tone, b.action])).toEqual([
      ["primary", "sellEggs"],
      ["", "bigger"],
    ]);
  });

  it("names mystery and golden eggs", () => {
    const save = fresh();
    save.tanks.pond.eggs.push(
      { id: "m", s: "guppy", m: 1, at: T0 },
      { id: "g", s: "guppy", m: 2, at: T0 },
    );
    expect(V.card(save, "egg", "m", T0).title).toEqual([{ key: "egg.mystery" }]);
    expect(V.card(save, "egg", "g", T0).title).toEqual([{ key: "egg.golden" }]);
  });

  it("is gone once its fish, decor or eggs are", () => {
    const save = fresh();
    expect(V.card(save, "fish", "nope", T0)).toBeNull();
    expect(V.card(save, "decor", "nope", T0)).toBeNull();
    expect(V.card(save, "egg", "nope", T0)).toBeNull();
  });
});

describe("durations", () => {
  const hatchIn = (minutes) => {
    const save = fresh();
    const total = C.RULES.eggHatchHours * 60;
    save.tanks.pond.eggs.push({ id: "e", s: "guppy", at: T0 - (total - minutes) * MIN });
    return show(V.card(save, "egg", "e", T0).subs[0]);
  };

  it("uses minutes, then hours and minutes", () => {
    expect(hatchIn(0.2)).toBe("eggsHatchIn(time=1minShort)");
    expect(hatchIn(59)).toBe("eggsHatchIn(time=59minShort)");
    expect(hatchIn(61)).toBe("eggsHatchIn(time=1hourShort 1minShort)");
  });

  it("uses days and hours from two days on", () => {
    const save = fresh();
    expect(show(V.welcome(save, { hours: 47.9, coins: 1, eggs: 0, algae: 0, debris: 0 }).sub)).toBe(
      "away.sub(time=47hourShort 54minShort)",
    );
    expect(show(V.welcome(save, { hours: 50, coins: 1, eggs: 0, algae: 0, debris: 0 }).sub)).toBe(
      "away.sub(time=2dayShort 2hourShort)",
    );
  });
});

describe("sheetLayout and pager", () => {
  it("fits columns and rows of items into the body", () => {
    expect(V.sheetLayout(300, 160, 88, 74)).toEqual({ cols: 3, rows: 1, per: 3, itemH: 160 });
    expect(V.sheetLayout(0, 0, 46, 999)).toEqual({ cols: 2, rows: 3, per: 6, itemH: 49 });
    expect(V.sheetLayout(2000, 20, 46, 50)).toEqual({ cols: 6, rows: 1, per: 6, itemH: 20 });
  });

  it("shows arrows only for more than one page, disabled at the ends", () => {
    expect(V.pager(0, 1)).toBeNull();
    expect(V.pager(0, 3)).toEqual({ label: "1/3", prev: false, next: true });
    expect(V.pager(2, 3)).toEqual({ label: "3/3", prev: true, next: false });
  });
});

describe("sheetHead", () => {
  it("shows the wallet in the shop and the tanks, and the tabs of the shop and the journal", () => {
    const save = fresh();
    const shop = V.sheetHead(save, { kind: "shop", tab: "decor" });
    expect(shop.title).toEqual({ key: "sheet.shop" });
    expect(shop.wallet).toEqual({ coins: String(save.coins), pearls: "0" });
    expect(shop.tabs.map((tab) => [tab.tab, tab.on])).toEqual([
      ["fish", false],
      ["decor", true],
      ["food", false],
      ["upgrades", false],
    ]);
    expect(shop.tabs[0].label).toEqual({ key: "tab.fish" });
    expect(V.sheetHead(save, { kind: "tanks" })).toMatchObject({ tabs: [] });
    expect(V.sheetHead(save, { kind: "tanks" }).wallet).not.toBeNull();
    const journal = V.sheetHead(save, { kind: "journal", tab: "dex" });
    expect(journal.wallet).toBeNull();
    expect(journal.tabs.map((tab) => tab.tab)).toEqual(["goals", "dex", "trophies"]);
    expect(V.sheetHead(save, { kind: "constructor" }).tabs).toEqual([]);
  });
});

describe("shopTab", () => {
  it("opens on decor during the decor lesson, else on fish", () => {
    const save = fresh();
    expect(V.shopTab(save)).toBe("fish");
    save.tut = C.TUTORIAL.findIndex((s) => s.id === "buy_decor");
    expect(V.shopTab(save)).toBe("decor");
    save.tut = C.TUTORIAL.length;
    expect(V.shopTab(save)).toBe("fish");
  });
});

describe("REQ-AQ-005 shop", () => {
  const body = (save, sheet, per = 99) =>
    V.sheetBody(save, { page: 0, sel: null, ...sheet }, layout(per), T0);

  it("lists the tank's fish, then the eggs, with prices, locks and how many swim there", () => {
    const save = fresh();
    save.coins = 0;
    const view = body(save, { kind: "shop", tab: "fish" });
    const ids = E.speciesFor("pond");
    expect(view.grid.items.map((i) => i.id)).toEqual([
      ...ids,
      ...Object.keys(C.EGGS).map((k) => `egg_${k}`),
    ]);
    const guppy = view.grid.items[ids.indexOf("guppy")];
    expect(guppy).toMatchObject({
      name: [{ key: "species.guppy" }],
      price: { currency: "coin", amount: String(C.SPECIES.guppy.price), affordable: false },
      lock: null,
      owned: "×2",
      sel: false,
      image: { art: "fish", id: "guppy", variant: 0, size: 96, silhouette: false },
    });
    const locked = view.grid.items.find((i) => C.SPECIES[i.id]?.level > 1);
    expect(locked.lock).toBe(C.SPECIES[locked.id].level);
    expect(locked.image.silhouette).toBe(true);
    expect(locked.owned).toBeNull();
    const golden = view.grid.items.find((i) => i.id === "egg_golden");
    expect(golden.price.currency).toBe("pearl");
    expect(golden.image.src).toMatch(/^data:image\/svg\+xml,/);
    expect(decodeURIComponent(golden.image.src)).toContain("★");
    const mystery = view.grid.items.find((i) => i.id === "egg_mystery");
    expect(mystery.price.currency).toBe("coin");
    expect(decodeURIComponent(mystery.image.src)).toContain(">?<");
    expect(mystery.lock).toBe(C.EGGS.mystery.level > 1 ? C.EGGS.mystery.level : null);
    expect(show(view.foot.info.sub)).toBe(
      `shopHint.fish(used=${E.usedSpace(save.tanks.pond)},cap=${E.capacity(save.tanks.pond)},n=2,max=${C.RULES.maxDecor})`,
    );
  });

  it("pages the grid and sizes its pictures from the row height", () => {
    const save = fresh();
    const view = V.sheetBody(
      save,
      { kind: "shop", tab: "fish", page: 9, sel: null },
      () => ({
        cols: 2,
        rows: 1,
        per: 2,
        itemH: 200,
      }),
      T0,
    );
    const total = E.speciesFor("pond").length + Object.keys(C.EGGS).length;
    expect(view.pages).toBe(Math.ceil(total / 2));
    expect(view.page).toBe(view.pages - 1);
    expect(view.grid.imageSize).toBe(90);
    expect(view).toMatchObject({ cols: 2, rowH: 200 });
    const small = V.sheetBody(
      save,
      { kind: "shop", tab: "fish", page: -1, sel: null },
      () => ({
        cols: 2,
        rows: 1,
        per: 2,
        itemH: 50,
      }),
      T0,
    );
    expect(small.page).toBe(0);
    expect(small.grid.imageSize).toBe(40);
  });

  it("marks the decor the tank has and prices pearl decor in pearls", () => {
    const save = fresh();
    const view = body(save, { kind: "shop", tab: "decor" });
    expect(view.grid.items.map((i) => i.id)).toEqual(E.decorFor("pond"));
    const owned = view.grid.items.find((i) => i.id === "vallisneria");
    expect(owned.owned).toBe("✓");
    expect(owned.image).toMatchObject({ art: "decor", decorSize: C.DECOR.vallisneria.size });
    const pearl = view.grid.items.find((i) => C.DECOR[i.id].pearls);
    if (pearl) expect(pearl.price.currency).toBe("pearl");
    const fresh2 = view.grid.items.find((i) => i.id !== "vallisneria" && i.id !== "pebbles");
    expect(fresh2.owned).toBeNull();
  });

  it("lists every food with its stock and a capitalised name", () => {
    const save = fresh();
    save.food = { flakes: 7 };
    const view = body(save, { kind: "shop", tab: "food" });
    expect(view.grid.items.map((i) => [i.id, i.owned, i.lock])).toEqual(
      Object.keys(C.FOODS).map((id) => [
        id,
        id === "flakes" ? "7" : "0",
        C.FOODS[id].level > 1 ? C.FOODS[id].level : null,
      ]),
    );
    expect(view.grid.items[0].name).toEqual([{ key: "food.flakes", cap: true }]);
    expect(decodeURIComponent(view.grid.items[0].image.src)).toContain('fill="#f2a03a"');
  });

  it("selects an item and shows its detail with a buy button", () => {
    const save = fresh();
    save.coins = 10000;
    const view = body(save, { kind: "shop", tab: "fish", sel: "guppy" });
    expect(view.grid.items.find((i) => i.id === "guppy").sel).toBe(true);
    const sp = C.SPECIES.guppy;
    expect(show(view.foot.info.title)).toBe("species.guppy");
    expect(show(view.foot.info.sub)).toMatch(
      new RegExp(`^\\[coin\\]${sp.income}/hourShort · space\\(n=${sp.space}\\) · `),
    );
    expect(view.foot.button).toEqual({
      tone: "primary",
      action: "buyFish:guppy",
      disabled: false,
      content: [{ key: "buy" }, " ", { icon: "coin" }, String(sp.price)],
    });
  });

  it("says how much is missing instead of a buy that cannot go through", () => {
    const save = fresh();
    save.coins = 1;
    const view = body(save, { kind: "shop", tab: "fish", sel: "guppy" });
    expect(view.foot.button).toEqual({
      tone: "short",
      action: "buyFish:guppy",
      disabled: false,
      content: [
        { icon: "coin" },
        { key: "needMore", vars: { n: String(C.SPECIES.guppy.price - 1) } },
      ],
    });
  });

  it("disables buying a locked fish, one that does not fit or one past its maximum", () => {
    const save = fresh();
    save.coins = 1e6;
    const locked = E.speciesFor("pond").find((s) => C.SPECIES[s].level > 1);
    const lockedView = body(save, { kind: "shop", tab: "fish", sel: locked });
    expect(lockedView.foot.button).toMatchObject({ tone: "primary", disabled: true });
    expect(show(lockedView.foot.button.content)).toBe(`[lock]levelN(n=${C.SPECIES[locked].level})`);

    save.tanks.pond.fish = Array.from({ length: 40 }, (_, i) => ({
      ...save.tanks.pond.fish[0],
      id: `x${i}`,
    }));
    const full = body(save, { kind: "shop", tab: "fish", sel: "guppy" }).foot.button;
    expect(full).toMatchObject({ disabled: true, content: [{ key: "err.space" }] });

    save.level = 40;
    const capped = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].max);
    const sp = C.SPECIES[capped];
    const tank = save.tanks[sp.tank];
    tank.unlocked = true;
    tank.fish = Array.from({ length: sp.max }, (_, i) => ({
      ...save.tanks.pond.fish[0],
      id: `m${i}`,
      s: capped,
    }));
    save.active = sp.tank;
    expect(body(save, { kind: "shop", tab: "fish", sel: capped }).foot.button).toMatchObject({
      disabled: true,
      content: [{ key: "err.max" }],
    });
  });

  it("names what a fish needs, likes and eats, and a cleaner", () => {
    const save = fresh();
    const needy = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].needs);
    save.active = C.SPECIES[needy].tank;
    save.tanks[save.active].unlocked = true;
    const sub = show(body(save, { kind: "shop", tab: "fish", sel: needy }).foot.info.sub);
    expect(sub).toContain(` · needs(tag=tag.${C.SPECIES[needy].needs}) · `);
    expect(sub).toContain(`eats(foods=${C.SPECIES[needy].eats.map((f) => `food.${f}`).join("/")})`);

    const fresh2 = E.createSave(T0, 1);
    const liker = E.speciesFor("pond").find(
      (s) => C.SPECIES[s].likes?.length && !C.SPECIES[s].needs,
    );
    const likes = show(body(fresh2, { kind: "shop", tab: "fish", sel: liker }).foot.info.sub);
    expect(likes).toContain(
      `likes(tags=${C.SPECIES[liker].likes.map((t) => `tag.${t}`).join(", ")})`,
    );
    const plain = Object.keys(C.SPECIES).find(
      (s) => !C.SPECIES[s].needs && !C.SPECIES[s].likes?.length,
    );
    if (plain) {
      fresh2.active = C.SPECIES[plain].tank;
      fresh2.tanks[fresh2.active].unlocked = true;
      const text = show(body(fresh2, { kind: "shop", tab: "fish", sel: plain }).foot.info.sub);
      expect(text).not.toMatch(/likes|needs/);
    }
    const cleaner = Object.keys(C.SPECIES).find((s) => C.SPECIES[s].cleans);
    fresh2.active = C.SPECIES[cleaner].tank;
    fresh2.tanks[fresh2.active].unlocked = true;
    expect(show(body(fresh2, { kind: "shop", tab: "fish", sel: cleaner }).foot.info.sub)).toMatch(
      / · trait\.cleaner$/,
    );
  });

  it("shows an egg's detail, disabled while the tank is full of eggs", () => {
    const save = fresh();
    save.coins = 1e6;
    save.level = 40;
    const view = body(save, { kind: "shop", tab: "fish", sel: "egg_mystery" });
    expect(view.foot.info).toEqual({
      title: [{ key: "egg.mystery" }],
      sub: [{ key: "eggInfo.mystery", vars: { tank: { key: "tank.pond" } } }],
    });
    const cost = E.eggPrice(save.tanks.pond, "mystery");
    expect(view.foot.button).toEqual({
      tone: "primary",
      action: "buyEgg:mystery",
      disabled: false,
      content: [{ key: "buy" }, " ", { icon: "coin" }, String(cost.coins)],
    });
    save.tanks.pond.eggs = Array.from({ length: C.RULES.maxEggClutches }, (_, i) => ({
      id: `e${i}`,
      s: "guppy",
      at: T0,
    }));
    expect(body(save, { kind: "shop", tab: "fish", sel: "egg_mystery" }).foot.button).toMatchObject(
      { disabled: true, content: [{ key: "err.eggsFull" }] },
    );
    save.pearls = 0;
    save.tanks.pond.eggs = [];
    const golden = body(save, { kind: "shop", tab: "fish", sel: "egg_golden" }).foot.button;
    expect(golden.tone).toBe("short");
    expect(golden.content[0]).toEqual({ icon: "pearl" });
    save.level = 0;
    const locked = body(save, { kind: "shop", tab: "fish", sel: "egg_golden" }).foot.button;
    expect(locked).toMatchObject({ tone: "primary", disabled: true });
    expect(show(locked.content)).toBe(`[lock]levelN(n=${C.EGGS.golden.level})`);
    save.level = 40;
    save.pearls = 1e6;
    const buy = body(save, { kind: "shop", tab: "fish", sel: "egg_golden" }).foot.button;
    expect(show(buy.content)).toMatch(/^buy \[pearl\]\d+$/);
  });

  it("shows a decor piece's detail, locked, out of slots or short of pearls", () => {
    const save = fresh();
    save.coins = 1e6;
    const id = "pebbles";
    const item = C.DECOR[id];
    const view = body(save, { kind: "shop", tab: "decor", sel: id });
    expect(show(view.foot.info.sub)).toBe(
      `${item.tags.map((t) => `tag.${t}`).join(" · ")} · size.${item.size}${item.bonus ? ` · +${Math.round(item.bonus * 100)}% income` : ""}`,
    );
    expect(view.foot.button).toMatchObject({
      tone: "primary",
      disabled: false,
      action: `buyDecor:${id}`,
    });
    expect(show(view.foot.button.content)).toBe(`buy [coin]${item.price}`);

    const locked = E.decorFor("pond").find((d) => C.DECOR[d].level > 1);
    const lockedButton = body(save, { kind: "shop", tab: "decor", sel: locked }).foot.button;
    expect(lockedButton.disabled).toBe(true);
    expect(show(lockedButton.content)).toBe(`[lock]levelN(n=${C.DECOR[locked].level})`);

    save.tanks.pond.decor = Array.from({ length: C.RULES.maxDecor }, (_, i) => ({
      id: `d${i}`,
      d: id,
      x: 0.5,
      row: "front",
    }));
    expect(body(save, { kind: "shop", tab: "decor", sel: id }).foot.button).toMatchObject({
      disabled: true,
      content: [{ key: "err.slot" }],
    });

    save.tanks.pond.decor = [];
    save.level = 40;
    const pearlId = E.decorFor("pond").find((d) => C.DECOR[d].pearls);
    const pearl = body(save, { kind: "shop", tab: "decor", sel: pearlId }).foot.button;
    expect(pearl).toMatchObject({ tone: "short", disabled: false });
    expect(show(pearl.content)).toBe(`[pearl]needMore(n=${C.DECOR[pearlId].pearls})`);
    save.pearls = 1e6;
    const bonus = E.decorFor("pond").find((d) => C.DECOR[d].bonus);
    expect(show(body(save, { kind: "shop", tab: "decor", sel: pearlId }).foot.button.content)).toBe(
      `buy [pearl]${C.DECOR[pearlId].pearls}`,
    );
    expect(show(body(save, { kind: "shop", tab: "decor", sel: bonus }).foot.info.sub)).toContain(
      `+${Math.round(C.DECOR[bonus].bonus * 100)}% income`,
    );
  });

  it("shows a food's detail: stock, portion, who eats it and a pack to buy", () => {
    const save = fresh();
    save.food = { flakes: 3 };
    const view = body(save, { kind: "shop", tab: "food", sel: "flakes" });
    const eaters = Object.keys(C.SPECIES)
      .filter((s) => C.SPECIES[s].eats.includes("flakes") && C.SPECIES[s].level <= 4)
      .slice(0, 4)
      .map((s) => `species.${s}`)
      .join(", ");
    expect(view.foot.info.count).toBe(3);
    expect(view.foot.info.title).toEqual([{ key: "food.flakes", cap: true }]);
    expect(show(view.foot.info.sub)).toBe(
      `foodInfo(n=${C.FOODS.flakes.pack},portion=${C.FOODS.flakes.portion}) · ${eaters}`,
    );
    expect(show(view.foot.button.content)).toBe(
      `+${C.FOODS.flakes.pack} [coin]${C.FOODS.flakes.price}`,
    );
    const locked = body(save, { kind: "shop", tab: "food", sel: "krill" });
    expect(locked.foot.info.count).toBe(0);
    expect(locked.foot.button).toMatchObject({ tone: "primary", disabled: true });
    expect(show(locked.foot.button.content)).toBe(`[lock]levelN(n=${C.FOODS.krill.level})`);
  });
});

describe("upgrades", () => {
  it("shows each upgrade's level as pips and its price, or a check once maxed", () => {
    const save = fresh();
    save.coins = 0;
    const view = V.sheetBody(save, { kind: "shop", tab: "upgrades", page: 0 }, layout(99, 99), T0);
    const kinds = Object.keys(C.UPGRADES);
    expect(view.rows.map((r) => show(r.title))).toEqual(kinds.map((k) => `upgrade.${k}`));
    const first = view.rows[0];
    const cost = E.upgradeCost(save.tanks.pond, kinds[0]);
    expect(first.pips).toEqual(C.UPGRADES[kinds[0]].cost.map(() => false));
    expect(first.end).toEqual({
      button: {
        tone: "",
        action: `upgrade:${kinds[0]}`,
        content: [{ icon: "coin" }, String(cost)],
      },
    });
    expect(first.sub[0].key).toBe(`upgradeDesc.${kinds[0]}`);
    expect(first.sub[0].vars).toEqual({
      n: C.UPGRADES.size.perLevel,
      h: C.UPGRADES.chest.hours[1],
      f: 1,
    });
    expect(view.rowH).toBe(80);
    expect(show(view.foot.info.sub)).toBe("upgradeHint(tank=tank.pond)");

    save.coins = 1e9;
    for (const k of kinds) save.tanks.pond.up[k] = C.UPGRADES[k].cost.length;
    save.tanks.pond.up[kinds[1]] = 1;
    const maxed = V.sheetBody(save, { kind: "shop", tab: "upgrades", page: 0 }, layout(99, 99), T0);
    expect(maxed.rows[0]).toMatchObject({ sub: [{ key: "maxed" }], end: { check: true } });
    expect(maxed.rows[0].pips.every(Boolean)).toBe(true);
    expect(maxed.rows[1].end.button.tone).toBe("primary");
    expect(maxed.rows[1].pips[0]).toBe(true);
  });

  it("pages by rows", () => {
    const view = V.sheetBody(
      fresh(),
      { kind: "shop", tab: "upgrades", page: 1 },
      layout(99, 1),
      T0,
    );
    expect(view.rows).toHaveLength(1);
    expect(view.pages).toBe(Object.keys(C.UPGRADES).length);
    expect(view.page).toBe(1);
  });
});

describe("REQ-AQ-007 tanks", () => {
  it("shows the open tanks' fish and income and the locked tanks' price", () => {
    const save = fresh();
    save.coins = 0;
    const view = V.sheetBody(save, { kind: "tanks", page: 0 }, layout(99, 99), T0);
    expect(view.rows.map((r) => show(r.title))).toEqual(E.TANK_IDS.map((id) => `tank.${id}`));
    const pond = view.rows[0];
    expect(pond.swatch).toMatch(/^linear-gradient/);
    expect(pond.end).toEqual({ tag: [{ key: "here" }] });
    expect(show(pond.sub)).toMatch(/^2 fishCount · \[coin\][\d.]+\/hourShort · 5 waiting$/);
    const next = view.rows[1];
    const def = C.TANKS[E.TANK_IDS[1]];
    expect(show(next.sub)).toBe(`[lock] levelN(n=${def.unlockLevel}) · [coin]${def.unlockCost}`);
    expect(next.end.button).toMatchObject({
      tone: "",
      disabled: true,
      content: [{ key: "unlock" }],
    });

    save.level = def.unlockLevel;
    save.coins = def.unlockCost;
    const open = V.sheetBody(save, { kind: "tanks", page: 0 }, layout(99, 99), T0).rows[1];
    expect(open.end.button).toMatchObject({ tone: "primary", disabled: false });
    save.coins = 0;
    expect(
      V.sheetBody(save, { kind: "tanks", page: 0 }, layout(99, 99), T0).rows[1].end.button.tone,
    ).toBe("");
  });

  it("offers a visit to another open tank and leaves out coins nobody left", () => {
    const save = fresh();
    const other = E.TANK_IDS[1];
    save.tanks[other].unlocked = true;
    save.tanks.pond.drops = [];
    const rows = V.sheetBody(save, { kind: "tanks", page: 0 }, layout(99, 99), T0).rows;
    expect(rows[1].end).toEqual({
      button: { tone: "primary", action: `visit:${other}`, content: [{ key: "visit" }] },
    });
    expect(show(rows[0].sub)).not.toContain("waiting");
  });
});

describe("menu", () => {
  it("links the tanks, the journal, the upgrades and help, with their progress", () => {
    const save = fresh();
    save.dex = { guppy: 0b101, tetra: 0b1 };
    const view = V.sheetBody(save, { kind: "menu", page: 0 }, layout(), T0);
    expect(view.tiles.map((tile) => [tile.go, tile.tab, tile.icon, show(tile.sub)])).toEqual([
      ["tanks", undefined, "tank", `1/${E.TANK_IDS.length}`],
      ["journal", undefined, "book", `dexProgress(n=3,total=${Object.keys(C.SPECIES).length * 3})`],
      ["shop", "upgrades", "upgrade", "tank.pond"],
      ["help", undefined, "help", "helpSub"],
    ]);
    expect(view.tiles[0].label).toEqual({ key: "sheet.tanks" });
  });
});

describe("REQ-AQ-005 goals", () => {
  it("lists the tutorial with progress on the current lesson", () => {
    const save = fresh();
    save.tut = 1;
    save.tutProg = 1;
    const view = V.sheetBody(save, { kind: "journal", tab: "goals", page: 0 }, layout(), T0);
    expect(view.rows[0]).toEqual({
      done: true,
      title: [{ key: "tut.collect" }],
      bar: null,
      end: { check: true },
    });
    expect(view.rows[1]).toMatchObject({
      done: false,
      bar: Math.round((1 / C.TUTORIAL[1].target) * 100),
      end: { reward: { currency: "coin", amount: C.TUTORIAL[1].coins } },
    });
    expect(view.rows[2].bar).toBeNull();
    expect(view.foot).toEqual({ info: { sub: [{ key: "tutHint" }] } });
  });

  it("lists the daily goals with progress, the streak and when new goals come", () => {
    const save = fresh();
    save.tut = C.TUTORIAL.length;
    save.daily.goals = [
      { k: "feed", n: 10, p: 4, done: false },
      { k: "scrub", n: 2, p: 2, done: true },
    ];
    const now = T0 + 30 * MIN;
    const view = V.sheetBody(save, { kind: "journal", tab: "goals", page: 0 }, layout(), now);
    expect(view.rows[0]).toEqual({
      done: false,
      title: [{ key: "goal.feed", vars: { n: "10" } }],
      bar: 40,
      sub: ["4 / 10"],
      end: { reward: { currency: "coin", amount: String(E.goalReward(save, now)) } },
    });
    expect(view.rows[1].end).toEqual({ check: true });
    expect(view.foot.info.icon).toBe("flame");
    expect(view.foot.info.title).toEqual([{ key: "streakStart" }]);
    const nextDay = (E.localDay(save, now) + 1) * E.DAY;
    const mins = Math.round((nextDay - now) / MIN);
    expect(show(view.foot.info.sub)).toBe(
      `allGoalsReward(n=${C.RULES.goalsBonusPearls}) · newGoalsIn(time=${Math.floor(mins / 60)}hourShort ${mins % 60}minShort)`,
    );
    save.daily.streak = 4;
    save.tz = 60;
    const streak = V.sheetBody(save, { kind: "journal", tab: "goals" }, layout(), now).foot.info;
    expect(streak.title).toEqual([{ key: "streak", vars: { n: 4 } }]);
    expect(show(streak.sub)).not.toContain(
      `${Math.floor(mins / 60)}hourShort ${mins % 60}minShort`,
    );
  });
});

describe("REQ-AQ-005 dex", () => {
  it("shows found species by name with their colours, others as silhouettes", () => {
    const save = fresh();
    save.dex = { guppy: 0b011 };
    const view = V.sheetBody(
      save,
      { kind: "journal", tab: "dex", page: 0, sel: null },
      layout(99),
      T0,
    );
    const ids = E.TANK_IDS.flatMap((t) => E.speciesFor(t));
    expect(view.grid.items.map((i) => i.id)).toEqual(ids);
    const guppy = view.grid.items.find((i) => i.id === "guppy");
    expect(guppy).toMatchObject({
      sel: false,
      name: [{ key: "species.guppy" }],
      variants: [true, true, false],
      image: { art: "fish", id: "guppy", variant: 0, size: 96, silhouette: false },
    });
    const unknown = view.grid.items.find((i) => i.id !== "guppy");
    expect(unknown).toMatchObject({ name: ["???"], variants: [false, false, false] });
    expect(unknown.image.silhouette).toBe(true);
    expect(view.grid.imageSize).toBe(50);
    expect(view.foot).toEqual({ info: { sub: [{ key: "dexHint" }] } });
  });

  it("shows the selected species' colours, unknown ones as silhouettes", () => {
    const save = fresh();
    save.dex = { guppy: 0b101 };
    const view = V.sheetBody(
      save,
      { kind: "journal", tab: "dex", page: 0, sel: "guppy" },
      layout(99),
      T0,
    );
    expect(view.grid.items.find((i) => i.id === "guppy").sel).toBe(true);
    expect(view.foot.pictures.map((p) => [p.variant, p.size, p.silhouette])).toEqual([
      [0, 64, false],
      [1, 64, true],
      [2, 64, false],
    ]);
    expect(view.foot.pictureWidth).toBe(56);
    expect(show(view.foot.info.title)).toBe("species.guppy");
    expect(show(view.foot.info.sub)).toBe(
      `species.guppy · ??? · variant.${C.VARIANTS.guppy[2]} species.guppy`,
    );
    const other = E.speciesFor("pond").find((s) => s !== "guppy");
    const none = V.sheetBody(
      save,
      { kind: "journal", tab: "dex", sel: other, page: 0 },
      () => ({
        cols: 2,
        rows: 1,
        per: 2,
        itemH: 40,
      }),
      T0,
    ).foot;
    expect(none.pictureWidth).toBe(28);
    expect(none.info.title).toEqual(["???"]);
    expect(show(none.info.sub)).toBe("??? · ??? · ???");
  });
});

describe("trophies", () => {
  it("lists open trophies first with progress and their pearl reward", () => {
    const save = fresh();
    const first = C.ACHIEVEMENTS[0];
    save.ach = [first.id];
    const view = V.sheetBody(
      save,
      { kind: "journal", tab: "trophies", page: 0 },
      layout(99, 99),
      T0,
    );
    expect(view.rows).toHaveLength(C.ACHIEVEMENTS.length);
    const last = view.rows.at(-1);
    expect(last).toEqual({
      done: true,
      icon: "trophy",
      title: [{ key: `ach.${first.stat}`, vars: { n: String(first.n) } }],
      bar: null,
      end: { check: true },
    });
    const open = view.rows[0];
    const a = C.ACHIEVEMENTS[1];
    expect(open).toMatchObject({
      done: false,
      end: { reward: { currency: "pearl", amount: a.pearls } },
    });
    expect(open.bar).toBe(Math.round((Math.min(a.n, E.statValue(save, a.stat)) / a.n) * 100));
    expect(view.foot.info.sub).toEqual([
      { key: "trophyCount", vars: { n: 1, total: C.ACHIEVEMENTS.length } },
    ]);
  });

  it("caps the progress bar at full", () => {
    const save = fresh();
    save.stats.coinsEarned = 1e12;
    save.stats.fed = 1e12;
    const rows = V.sheetBody(
      save,
      { kind: "journal", tab: "trophies", page: 0 },
      layout(99, 99),
      T0,
    ).rows;
    expect(Math.max(...rows.map((r) => r.bar))).toBe(100);
  });
});

describe("help", () => {
  it("pages through the help, with the reset button on the last page", () => {
    const view = V.sheetBody(fresh(), { kind: "help", page: 0 }, layout(), T0);
    expect(view).toEqual({
      help: { title: { key: "help.tank.title" }, text: { key: "help.tank.text" }, reset: false },
      page: 0,
      pages: 7,
    });
    const last = V.sheetBody(fresh(), { kind: "help", page: 99 }, layout(), T0);
    expect(last.page).toBe(6);
    expect(last.help.reset).toBe(true);
    expect(V.sheetBody(fresh(), { kind: "help", page: -3 }, layout(), T0).page).toBe(0);
  });
});

describe("sheetBody", () => {
  it("measures each list with its own item size", () => {
    const save = fresh();
    const calls = [];
    const measure = (itemH, minW) => {
      calls.push([itemH, minW]);
      return { cols: 2, rows: 2, per: 4, itemH };
    };
    for (const sheet of [
      { kind: "shop", tab: "fish" },
      { kind: "shop", tab: "upgrades" },
      { kind: "journal", tab: "dex" },
      { kind: "journal", tab: "trophies" },
      { kind: "journal", tab: "goals" },
      { kind: "tanks" },
    ])
      V.sheetBody(save, { page: 0, sel: null, ...sheet }, measure, T0);
    expect(calls).toEqual([
      [88, 74],
      [52, 999],
      [84, 76],
      [46, 999],
      [54, 999],
    ]);
  });
});

describe("placeRow", () => {
  it("starts small pieces in front, plants at the back and the rest mid, where they fit", () => {
    const small = Object.keys(C.DECOR).find((d) => C.DECOR[d].size === "S");
    expect(V.placeRow(small).row).toBe(
      E.decorLayers(small).includes("front") ? "front" : E.decorLayers(small)[0],
    );
    expect(V.placeRow("vallisneria")).toEqual({ rows: E.decorLayers("vallisneria"), row: "back" });
    const hard = Object.keys(C.DECOR).find(
      (d) =>
        C.DECOR[d].size !== "S" &&
        !C.DECOR[d].tags.includes("plant") &&
        E.decorLayers(d).includes("mid"),
    );
    expect(V.placeRow(hard).row).toBe("mid");
    const odd = Object.keys(C.DECOR).find((d) => {
      const item = C.DECOR[d];
      const want = item.size === "S" ? "front" : item.tags.includes("plant") ? "back" : "mid";
      return !E.decorLayers(d).includes(want);
    });
    if (odd) expect(V.placeRow(odd).row).toBe(E.decorLayers(odd)[0]);
  });
});

describe("errorText", () => {
  it("names the level a locked item needs, else the error", () => {
    expect(V.errorText("level", 4)).toEqual([{ key: "levelN", vars: { n: 4 } }]);
    expect(V.errorText("coins")).toEqual([{ key: "err.coins" }]);
  });
});

describe("decorPurchase", () => {
  const rich = () => Object.assign(fresh(), { coins: 10000, pearls: 100, level: 30 });

  it("goes on to placing a piece the player can buy, in the row placeRow picks", () => {
    expect(V.decorPurchase(rich(), "pond", "vallisneria")).toEqual({
      place: { decor: "vallisneria", d: "vallisneria", ...V.placeRow("vallisneria") },
    });
  });

  it("names the level a locked piece needs", () => {
    expect(V.decorPurchase(fresh(), "pond", "driftwood")).toEqual({
      error: [{ key: "levelN", vars: { n: C.DECOR.driftwood.level } }],
    });
  });

  it("says what else stands in the way: coins, pearls or a full tank", () => {
    expect(V.decorPurchase(Object.assign(rich(), { coins: 0 }), "pond", "castle")).toEqual({
      error: [{ key: "err.coins" }],
    });
    expect(V.decorPurchase(Object.assign(rich(), { pearls: 0 }), "pond", "golden_chest")).toEqual({
      error: [{ key: "err.pearls" }],
    });
    const full = rich();
    full.tanks.pond.decor = Array.from({ length: C.RULES.maxDecor }, (_, i) => ({
      id: `d${i}`,
      d: "anubias",
      at: 0,
      x: 0.5,
      row: "front",
    }));
    expect(V.decorPurchase(full, "pond", "anubias")).toEqual({ error: [{ key: "err.slot" }] });
  });
});

describe("decorMove", () => {
  it("offers the layers the piece fits, the same as for buying it, starting where it stands", () => {
    const save = fresh();
    save.tanks.pond.decor = [{ id: "c1", d: "castle", at: 0, x: 0.4, row: "back" }];
    expect(V.decorMove(save, "pond", "c1")).toEqual({
      id: "c1",
      d: "castle",
      rows: V.placeRow("castle").rows,
      row: "back",
    });
  });

  it("is null for a piece that is gone", () => {
    expect(V.decorMove(fresh(), "pond", "c1")).toBeNull();
  });
});

describe("actionToast", () => {
  it.each([
    ["selling a fish", { type: "sellFish" }, { coins: 12 }, "soldFor(n=12)"],
    ["selling a clutch", { type: "hatch", sell: true }, { soldFor: 30 }, "soldFor(n=30)"],
    ["buying a fish", { type: "buyFish" }, { fish: "f1" }, `welcomeFish(name=${V.fishName("f1")})`],
    ["buying an egg", { type: "buyEgg" }, {}, "eggBought"],
    ["an upgrade", { type: "upgrade", kind: "filter" }, {}, "upgraded(name=upgrade.filter)"],
  ])("thanks the player for %s in gold", (_, action, result, text) => {
    const message = V.actionToast(action, result);
    expect(message?.tone).toBe("gold");
    expect(show(message?.toast)).toBe(text);
  });

  it.each([
    ["hatching a clutch", { type: "hatch" }, { fry: 2 }],
    ["buying food", { type: "buyFood" }, {}],
  ])("says nothing for %s", (_, action, result) => {
    expect(V.actionToast(action, result)).toBeNull();
  });
});

describe("eventMessages", () => {
  const save = fresh();
  const say = (messages) =>
    messages.map((m) =>
      m.toast ? ["toast", show(m.toast), m.tone, m.life] : ["banner", ...m.banner.map(show)],
    );

  it("celebrates a level with what it unlocks, or the coins it gives", () => {
    const level = Object.keys(C.SPECIES)
      .map((id) => C.SPECIES[id].level)
      .find((l) => l > 1);
    const species = Object.keys(C.SPECIES)
      .filter((id) => C.SPECIES[id].level === level)
      .map((id) => `species.${id}`);
    const tanks = E.TANK_IDS.filter((id) => C.TANKS[id].unlockLevel === level).map(
      (id) => `tank.${id}`,
    );
    expect(say(V.eventMessages([{ t: "level", level, coins: 9 }], save))).toEqual([
      ["banner", `levelUp(n=${level})`, `newUnlocks(list=${[...species, ...tanks].join(", ")})`],
    ]);
    expect(say(V.eventMessages([{ t: "level", level: 999, coins: 9 }], save))).toEqual([
      ["banner", "levelUp(n=999)", "+9 coins"],
    ]);
    const tankLevel = C.TANKS[E.TANK_IDS[1]].unlockLevel;
    expect(
      say(V.eventMessages([{ t: "level", level: tankLevel, coins: 1 }], save))[0][2],
    ).toContain(`tank.${E.TANK_IDS[1]}`);
    expect(say(V.eventMessages([{ t: "level", level: 1, coins: 1 }], save))[0][2]).not.toContain(
      "tank.",
    );
  });

  it("toasts goals, trophies, eggs, new species and grown fish", () => {
    const a = C.ACHIEVEMENTS[0];
    expect(
      say(
        V.eventMessages(
          [
            { t: "goal", coins: 5 },
            { t: "ach", id: a.id, pearls: 2 },
            { t: "eggs", s: "guppy" },
            { t: "dex", s: "guppy", v: 0, pearls: 1 },
            { t: "dex", s: "guppy", v: 0, pearls: 0 },
            { t: "grow", fish: "f1", stage: E.STAGE.ADULT },
            { t: "grow", fish: "f1", stage: E.STAGE.JUVENILE },
            { t: "daily" },
          ],
          save,
        ),
      ),
    ).toEqual([
      ["toast", "goalDone(n=5)", "gold", undefined],
      ["toast", `trophy: ach.${a.stat}(n=${a.n}) +2`, "gold", 3],
      ["toast", "eggsLaid(name=species.guppy)", "gold", 3],
      ["toast", "dexNew(name=species.guppy)", "gold", undefined],
      ["toast", `grownUp(name=${V.fishName("f1")})`, undefined, undefined],
    ]);
  });

  it("shows banners for all goals, rare colours, a new tank and the tutorial's end", () => {
    const done = fresh();
    done.tut = C.TUTORIAL.length;
    expect(
      say(
        V.eventMessages(
          [
            { t: "allgoals", pearls: 3, streak: 2 },
            { t: "dex", s: "guppy", v: 1 },
            { t: "tank", id: "reef" },
            { t: "tutorial", coins: 4 },
          ],
          done,
        ),
      ),
    ).toEqual([
      ["banner", "allGoals", "+3 pearls · streak(n=2)"],
      ["banner", "rareFound", `variant.${C.VARIANTS.guppy[1]} species.guppy`],
      ["banner", "tank.reef", "tankUnlocked"],
      ["banner", "tutComplete", "tutCompleteSub"],
    ]);
    expect(say(V.eventMessages([{ t: "tutorial", coins: 4 }], fresh()))).toEqual([
      ["toast", "tutDone(n=4)", "gold", undefined],
    ]);
  });
});

describe("welcome", () => {
  it("introduces the game on a new save", () => {
    expect(V.welcome(fresh(), null, true)).toEqual({
      title: [{ key: "intro.title" }],
      sub: [{ key: "intro.text" }],
      lines: [],
      button: { action: "modalClose", content: [{ key: "intro.go" }] },
    });
  });

  it("says nothing for a short absence or when nothing happened", () => {
    const save = fresh();
    for (const f of save.tanks.pond.fish) f.fed = 100;
    expect(V.welcome(save, null, false)).toBeNull();
    expect(V.welcome(save, { hours: 0.4, coins: 9 }, false)).toBeNull();
    expect(V.welcome(save, { hours: 2, coins: 0, eggs: 0, algae: 0, debris: 0 }, false)).toBeNull();
  });

  it("tells what happened while away and offers to collect the coins", () => {
    const save = fresh();
    for (const f of save.tanks.pond.fish) f.fed = 10;
    const view = V.welcome(save, { hours: 0.5, coins: 12000, eggs: 1, algae: 2, debris: 1 }, false);
    expect(view.lines.map((l) => [l.icon, show(l.text)])).toEqual([
      ["coin", "away.coins(n=12k)"],
      ["egg", "away.eggs(n=1)"],
      ["food", "away.hungry(n=2)"],
      ["water", "away.dirty(n=3)"],
    ]);
    expect(show(view.title)).toBe("away.title");
    expect(view.button).toEqual({
      action: "collectAll",
      content: [{ icon: "coin" }, { key: "away.collect", vars: { n: "5" } }],
    });
    save.tanks.pond.drops = [];
    save.tanks[E.TANK_IDS[1]].fish = [{ ...save.tanks.pond.fish[0] }];
    const go = V.welcome(save, { hours: 1, coins: 0, eggs: 0, algae: 0, debris: 0 }, false);
    expect(go.lines).toEqual([{ icon: "food", text: [{ key: "away.hungry", vars: { n: 2 } }] }]);
    expect(go.button).toEqual({ action: "modalClose", content: [{ key: "away.go" }] });
  });
});

describe("pixelSizes", () => {
  it("sizes frames and icons from the tank", () => {
    expect(V.pixelSizes({ W: 400, H: 300, dev: 2 })).toEqual({ px: "2px", ip: "2px", ips: "2px" });
    expect(V.pixelSizes({ W: 400, H: 300, dev: 2, screen: 2 })).toEqual({
      px: "1px",
      ip: "2px",
      ips: "1.5px",
    });
  });

  it("uses half an art pixel for frames on very tall widgets", () => {
    expect(V.pixelSizes({ W: 100, H: 900, dev: 8, screen: 2 }).px).toBe("2px");
    expect(V.pixelSizes({ W: 100, H: 900, dev: 6.4, screen: 2 }).px).toBe("3.2px");
    expect(V.pixelSizes({ W: 100, H: 900, dev: 7, screen: 2 }).px).toBe("2px");
  });
});
