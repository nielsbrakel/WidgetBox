// The edges of the view models: where a number changes format, a bar changes colour, a chip or
// a lock appears, and which food, trophy or welcome line a view picks.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/catalog.js");
const E = require("./public/engine.js");
const V = require("./public/views.js");

const T0 = Date.UTC(2026, 0, 1, 8);

const t = (key, vars) =>
  vars
    ? `${key}(${Object.entries(vars)
        .map(([k, v]) => `${k}=${v}`)
        .join(",")})`
    : key;
const show = (text) => {
  if (text == null) return "";
  if (Array.isArray(text)) return text.map(show).join("");
  if (typeof text !== "object") return String(text);
  if ("icon" in text) return `[${text.icon}]`;
  return V.say(t, text);
};

const fresh = () => E.createSave(T0, 1);
const adult = (id, s, extra = {}) => ({
  id,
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

describe("REQ-AQ-004 fish card", () => {
  const cardOf = (s, extra = {}, edit = () => {}) => {
    const save = fresh();
    save.level = C.RULES.maxLevel;
    save.tanks.pond.algae = [];
    save.tanks.pond.fish = [adult("x", s, extra)];
    edit(save);
    return V.card(save, "fish", "x", T0);
  };

  it("shows income with one decimal below ten and whole coins from ten", () => {
    const income = (card) => show(card.tags[0].text);
    expect(income(cardOf("guppy"))).toBe("[coin] 3/hourShort");
    expect(income(cardOf("white_cloud"))).toBe("[coin] 1.2/hourShort");
    expect(income(cardOf("goldfish"))).toBe("[coin] 10/hourShort");
    expect(income(cardOf("angelfish"))).toBe("[coin] 16/hourShort");
  });

  it("colours the fed bar red below 15 and amber below 40", () => {
    const tone = (fed) => cardOf("guppy", { fed }).stats[0].tone;
    expect([tone(14), tone(15), tone(39), tone(40)]).toEqual(["bad", "warn", "warn", ""]);
  });

  it("colours the happiness bar red below 40 and amber below 65", () => {
    // Food, then debris and algae on the glass, set the score; the pond's plant adds 8.
    const happy = (fed, debris, algaeHp = 0) =>
      cardOf("guppy", { fed }, (s) => {
        const pond = s.tanks.pond;
        pond.debris = Array.from({ length: debris }, (_, i) => ({ id: `w${i}`, x: 0.5 }));
        if (algaeHp) pond.algae = [{ id: "a", x: 0.5, y: 0.5, hp: algaeHp, max: algaeHp }];
      }).stats[1];
    expect(happy(45, 7)).toMatchObject({ pct: 65, tone: "" });
    expect(happy(45, 7, 1)).toMatchObject({ pct: 64, tone: "warn" });
    expect(happy(20, 10)).toMatchObject({ pct: 40, tone: "warn" });
    expect(happy(20, 10, 1)).toMatchObject({ pct: 39, tone: "bad" });
  });

  it("marks a playful fish, leaves out reasons worth nothing and marks only cleaners", () => {
    const card = cardOf("guppy", { buff: T0 + 1 });
    const tags = card.tags.map((tag) => [tag.tone, show(tag.text)]);
    expect(tags).toEqual([
      ["", "[coin] 3.8/hourShort"],
      ["plus", "+20 reason.fed(home=,n=undefined)"],
      ["plus", "+15 reason.water(home=,n=undefined)"],
      ["plus", "+8 reason.decor(home=,n=undefined)"],
      ["plus", "reason.playful"],
    ]);
    const lonely = cardOf("danio", { fed: 45 }, (s) => {
      s.tanks.pond.decor = [];
    });
    expect(lonely.tags.map((tag) => [tag.tone, show(tag.text)]).slice(1)).toEqual([
      ["plus", "+5 reason.fed(home=,n=undefined)"],
      ["plus", "+15 reason.water(home=,n=undefined)"],
      ["minus", "-15 reason.school(home=,n=6)"],
    ]);
  });

  it("names the home a fish misses", () => {
    const save = fresh();
    save.level = C.RULES.maxLevel;
    save.tanks.reef.unlocked = true;
    save.active = "reef";
    save.tanks.reef.fish = [adult("x", "clownfish")];
    const tags = V.card(save, "fish", "x", T0).tags.map((tag) => show(tag.text));
    expect(tags).toContain("-30 reason.home(home=tag.anemone,n=undefined)");
  });
});

describe("REQ-AQ-004 decor and egg cards", () => {
  it("counts only the fish that like the piece", () => {
    const save = fresh();
    const pond = save.tanks.pond;
    pond.fish = [adult("a", "guppy"), adult("b", "snail"), adult("c", "goldfish")];
    pond.decor = [{ id: "d1", d: "pebbles", at: 0, x: 0.5, row: "front" }];
    expect(V.card(save, "decor", "d1", T0).subs[1]).toEqual([{ key: "decorFans", vars: { n: 1 } }]);
    pond.fish = [adult("c", "goldfish")];
    expect(V.card(save, "decor", "d1", T0).subs).toHaveLength(1);
  });

  it("offers to sell the fry or get a bigger tank for a ready clutch", () => {
    const save = fresh();
    save.tanks.pond.eggs = [{ id: "e1", s: "guppy", at: T0 - 3 * E.HOUR, x: 0.5 }];
    expect(V.card(save, "egg", "e1", T0).buttons).toEqual([
      { tone: "primary", action: "sellEggs", content: [{ key: "sellFry" }] },
      { tone: "", action: "bigger", content: [{ icon: "upgrade" }, { key: "biggerTank" }] },
    ]);
  });
});

describe("REQ-AQ-003 REQ-AQ-004 chips", () => {
  it("shows ready eggs first and stops at two", () => {
    const save = fresh();
    const pond = save.tanks.pond;
    for (const f of pond.fish) f.fed = 0;
    pond.eggs = [{ id: "e1", s: "guppy", at: T0 - 3 * E.HOUR, x: 0.5 }];
    pond.algae = Array.from({ length: 9 }, (_, i) => ({ id: `a${i}`, hp: 3, max: 3 }));
    expect(V.chips(save, T0)).toEqual([
      { id: "eggs", tone: "good", icon: "egg", label: { key: "chip.eggs" } },
      { id: "hungry", tone: "warn", icon: "food", label: { key: "chip.hungry", vars: { n: 2 } } },
    ]);
  });

  it("says the coins are full only once they reach the chest", () => {
    const save = fresh();
    for (const f of save.tanks.pond.fish) f.fed = 100;
    const cap = E.tankInfo(save, "pond", T0).cap;
    save.tanks.pond.drops = [{ id: "c", x: 0.5, v: cap - 1 }];
    expect(V.chips(save, T0)).toEqual([]);
  });
});

describe("REQ-AQ-004 modes and food", () => {
  it("times a mode from when it started", () => {
    expect(V.modeExpired("feed", 1e6, 1e6 + 1000)).toBe(false);
  });

  it("starts feeding with food the level allows, in stock when the fish do not decide", () => {
    const save = fresh();
    save.level = 1;
    save.tanks.pond.fish = [adult("s", "snail")];
    save.food = { pellets: 5 };
    expect(V.pickFood(save)).toBe("flakes");
    save.level = 2;
    expect(V.pickFood(save)).toBe("pellets");
    save.tanks.pond.fish = [];
    save.food = { flakes: 0, pellets: 3 };
    expect(V.pickFood(save)).toBe("pellets");
    save.tanks.pond.fish = [adult("p", "platy")];
    save.food = { flakes: 0, pellets: 3 };
    expect(V.pickFood(save)).toBe("pellets");
  });

  it("marks the chosen food in the tray", () => {
    const save = fresh();
    save.level = 2;
    const tray = V.tray(save, "feed", { food: "pellets", place: null, now: T0 });
    expect(tray.foods.map((f) => [f.id, f.on])).toEqual([
      ["flakes", false],
      ["pellets", true],
    ]);
  });
});

describe("REQ-AQ-003 welcome back", () => {
  const away = (extra) => ({ hours: 2, coins: 0, eggs: 0, algae: 0, debris: 0, ...extra });

  it("counts fish below 30 as hungry and algae plus debris as dirt", () => {
    const save = fresh();
    const [a, b] = save.tanks.pond.fish;
    a.fed = 30;
    b.fed = 29;
    const card = V.welcome(save, away({ algae: 1, debris: 1 }));
    expect(card.lines.map((l) => show(l.text))).toEqual(["away.hungry(n=1)", "away.dirty(n=2)"]);
  });

  it("tells hours and minutes from one hour and days from two days", () => {
    const save = fresh();
    const sub = (hours) => show(V.welcome(save, away({ hours, coins: 1 })).sub);
    expect(sub(59 / 60)).toBe("away.sub(time=59minShort)");
    expect(sub(1)).toBe("away.sub(time=1hourShort 0minShort)");
    expect(sub(48)).toBe("away.sub(time=2dayShort 0hourShort)");
  });
});

describe("REQ-AQ-004 event messages", () => {
  it("names the trophy that was won", () => {
    const a = C.ACHIEVEMENTS[1];
    const [message] = V.eventMessages([{ t: "ach", id: a.id, pearls: a.pearls }], fresh());
    expect(show(message.toast)).toBe(`trophy: ach.${a.stat}(n=${a.n}) +${a.pearls}`);
  });

  it("says nothing when a fry becomes a juvenile", () => {
    expect(V.eventMessages([{ t: "grow", fish: "f1", stage: E.STAGE.JUVENILE }], fresh())).toEqual(
      [],
    );
  });

  it("thanks for a sale only when the clutch was sold", () => {
    expect(V.actionToast({ type: "hatch", sell: false }, { soldFor: 0 })).toBeNull();
  });
});

describe("REQ-AQ-005 shop", () => {
  it("allows what the level reaches and what the coins just pay", () => {
    const save = fresh();
    save.level = 2;
    save.coins = C.SPECIES.danio.price;
    const sheet = (tab) =>
      V.sheetBody(
        save,
        { kind: "shop", tab, page: 0 },
        () => ({ cols: 3, rows: 9, per: 30, itemH: 80 }),
        T0,
      );
    const fishItems = sheet("fish").grid.items;
    const danio = fishItems.find((i) => i.id === "danio");
    expect(danio.lock).toBeNull();
    expect(danio.price.affordable).toBe(true);
    expect(fishItems.find((i) => i.id === "platy").lock).toBe(3);
    expect(fishItems.find((i) => i.id === "egg_mystery").lock).toBeNull();
    expect(fishItems.find((i) => i.id === "egg_golden").lock).toBe(3);
    const decor = sheet("decor").grid.items;
    expect(decor.find((i) => i.id === "hairgrass").lock).toBeNull();
    expect(decor.find((i) => i.id === "driftwood").lock).toBe(3);
    const food = sheet("food").grid.items;
    expect(food.find((i) => i.id === "pellets").lock).toBeNull();
    expect(food.find((i) => i.id === "worms").lock).toBe(6);
  });
});

describe("REQ-AQ-005 shop details", () => {
  const layout = () => ({ cols: 3, rows: 2, per: 6, itemH: 80 });
  const body = (save, sheet) =>
    V.sheetBody(save, { kind: "shop", page: 0, sel: null, ...sheet }, layout, T0);

  it("names and prices every kind of item", () => {
    const save = fresh();
    save.level = 2;
    const fish = body(save, { tab: "fish", page: 1 }).grid.items;
    expect(fish.map((i) => i.id)).toEqual(["egg_mystery", "egg_golden"]);
    expect(fish[0].name).toEqual([{ key: "egg.mystery" }]);
    const decor = body(save, { tab: "decor" }).grid.items;
    expect(decor[0]).toMatchObject({
      name: [{ key: "decor.vallisneria" }],
      price: { currency: "coin" },
    });
    const food = body(save, { tab: "food" }).grid.items;
    expect(food[0].price).toMatchObject({ currency: "coin", amount: "15" });
  });

  it("offers a buy with just enough coins and says how much is missing one short", () => {
    const save = fresh();
    save.level = 2;
    save.coins = C.SPECIES.danio.price;
    expect(body(save, { tab: "fish", sel: "danio" }).foot.button.tone).toBe("primary");
    save.coins = C.DECOR.hairgrass.price - 1;
    const decor = body(save, { tab: "decor", sel: "hairgrass" }).foot;
    expect(decor.info.title).toEqual([{ key: "decor.hairgrass" }]);
    expect(decor.button).toMatchObject({ tone: "short", disabled: false });
    save.coins = C.FOODS.flakes.price - 1;
    const food = body(save, { tab: "food", sel: "flakes" }).foot.button;
    expect(food).toMatchObject({ tone: "short", action: "buyFood:flakes" });
  });

  it("opens an egg at its level and locks a decor piece above it", () => {
    const save = fresh();
    save.level = 2;
    expect(body(save, { tab: "fish", sel: "egg_mystery" }).foot.button.disabled).toBe(false);
    expect(body(save, { tab: "decor", sel: "driftwood" }).foot.button.disabled).toBe(true);
  });

  it("highlights an upgrade that the coins just pay", () => {
    const save = fresh();
    save.coins = E.upgradeCost(save.tanks.pond, "size");
    const rows = V.sheetBody(save, { kind: "shop", tab: "upgrades", page: 0 }, layout, T0).rows;
    expect(rows[0].end.button.tone).toBe("primary");
  });
});

describe("REQ-AQ-004 small view rules", () => {
  it("leaves icons out of spoken text", () => {
    expect(V.say(t, { icon: "coin" })).toBe("");
  });

  it("shows whole coins per hour from ten on", () => {
    const save = fresh();
    save.tanks.pond.algae = [];
    save.tanks.pond.fish = [adult("x", "goldfish", { buff: T0 + 1 })];
    expect(show(V.card(save, "fish", "x", T0).tags[0].text)).toBe("[coin] 12/hourShort");
  });

  it("shows how far a young fish has grown", () => {
    const save = fresh();
    save.tanks.pond.fish = [adult("x", "guppy", { stage: E.STAGE.JUVENILE, growth: 6 })];
    expect(V.card(save, "fish", "x", T0).stats[2].pct).toBe(50);
  });

  it("counts a fan that likes any of a piece's tags", () => {
    const save = fresh();
    save.tanks.amazon.unlocked = true;
    save.active = "amazon";
    save.tanks.amazon.fish = [adult("p", "pleco")];
    save.tanks.amazon.decor = [{ id: "d1", d: "root", at: 0, x: 0.5, row: "back" }];
    expect(V.card(save, "decor", "d1", T0).subs[1]).toEqual([{ key: "decorFans", vars: { n: 1 } }]);
  });

  it("titles a ready clutch by its species", () => {
    const save = fresh();
    save.tanks.pond.eggs = [{ id: "e1", s: "guppy", at: T0 - 3 * E.HOUR, x: 0.5 }];
    expect(V.card(save, "egg", "e1", T0).title).toEqual([
      { key: "eggsOf", vars: { name: { key: "species.guppy" } } },
    ]);
  });

  it("warns about the water below 65 only", () => {
    const save = fresh();
    const pond = save.tanks.pond;
    for (const f of pond.fish) f.fed = 100;
    pond.algae = [{ id: "a", x: 0.5, y: 0.5, hp: 1, max: 1 }];
    pond.debris = Array.from({ length: 5 }, (_, i) => ({ id: `w${i}`, x: 0.5 }));
    expect(E.tankInfo(save, "pond", T0).water).toBe(65);
    expect(V.chips(save, T0)).toEqual([]);
  });

  it("tells the feeding lesson to open the tray first", () => {
    const save = fresh();
    save.tut = 1;
    expect(V.coach(save, "look", false).text).toEqual({ key: "tut.feed" });
    expect(V.coach(save, "feed", false).text).toEqual({ key: "tut.feedTap" });
  });

  it("counts every colour found in the menu", () => {
    const save = fresh();
    save.dex = { guppy: 0b111, platy: 0b001 };
    const menu = V.sheetBody(save, { kind: "menu", page: 0 }, () => ({}), T0);
    expect(menu.tiles[1].sub[0].vars.n).toBe(4);
  });

  it("names the unlock action of a closed tank", () => {
    const save = fresh();
    const rows = V.sheetBody(
      save,
      { kind: "tanks", page: 0 },
      () => ({ cols: 1, rows: 9, per: 9, itemH: 50 }),
      T0,
    ).rows;
    expect(rows[1].end.button.action).toBe("unlock:amazon");
  });

  it("sizes pixels by the narrower side of the tank", () => {
    expect(V.pixelSizes({ W: 1000, H: 100, dev: 1 })).toEqual({ px: "1px", ip: "1px", ips: "1px" });
    expect(V.pixelSizes({ W: 100, H: 1000, dev: 1 })).toEqual({ px: "1px", ip: "1px", ips: "1px" });
  });
});
