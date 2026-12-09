/*
 * Aquarium view models: what each part of the interface shows, decided from the save, as plain
 * data (docs/decisions.md D-030). ui.js turns them into elements; nothing here touches the DOM.
 *
 * Texts are lists of segments: a string or number is shown as it is, `{ icon }` is a pixel icon
 * and `{ key, vars }` is a translation key (under widgets.aquarium) whose `vars` may be texts
 * themselves; `{ join, sep }` joins texts and `cap: true` capitalises a translated text.
 * Images are `{ art, id, variant, size, silhouette }` for a canvas preview (art.js) or `{ src }`
 * for a fixed SVG picture.
 */
((root, factory) => {
  if (typeof module === "object" && module.exports)
    module.exports = factory(require("./catalog.js"), require("./engine.js"));
  else root.AquaViews = factory(root.AquaCatalog, root.AquaEngine);
})(typeof self !== "undefined" ? self : this, (C, E) => {
  "use strict";

  // ── Texts ────────────────────────────────────────────────────────

  const key = (k, vars) => (vars ? { key: k, vars } : { key: k });
  const icon = (name) => ({ icon: name });
  const DOT = " · ";

  /** Whole coins and pearls, with k and M from ten thousand on. */
  function fmt(n) {
    n = Math.floor(n);
    if (n < 10000) return String(n);
    if (n < 1e6) return `${(n / 1000).toFixed(n < 1e5 ? 1 : 0).replace(/\.0$/, "")}k`;
    return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  }

  /** An income per hour: one decimal below ten. */
  function fmtRate(n) {
    return n < 10 ? n.toFixed(1).replace(/\.0$/, "") : fmt(n);
  }

  /** "12m", "3h 5m" or "2d 4h", at least one minute. */
  function duration(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return [m, key("minShort")];
    const h = Math.floor(m / 60);
    if (h < 48) return [h, key("hourShort"), " ", m % 60, key("minShort")];
    return [Math.floor(h / 24), key("dayShort"), " ", h % 24, key("hourShort")];
  }

  /**
   * The words of a text, with `t(key, vars)` translating a key; icons are left out, so this is
   * for texts that have none (toasts, banners, button labels).
   */
  function say(t, text) {
    if (text == null) return "";
    if (Array.isArray(text)) return text.map((part) => say(t, part)).join("");
    if (typeof text !== "object") return String(text);
    if ("join" in text) return text.join.map((part) => say(t, part)).join(text.sep);
    if ("icon" in text) return "";
    const vars = {};
    for (const [name, value] of Object.entries(text.vars || {})) {
      vars[name] = typeof value === "object" && value !== null ? say(t, value) : value;
    }
    const words = t(text.key, text.vars ? vars : undefined);
    return text.cap ? words.charAt(0).toUpperCase() + words.slice(1) : words;
  }

  const NAMES = [
    "Bubbles",
    "Finn",
    "Coral",
    "Pip",
    "Nori",
    "Splash",
    "Mango",
    "Pebble",
    "Ziggy",
    "Luna",
    "Sunny",
    "Dot",
    "Kiwi",
    "Biscuit",
    "Wave",
    "Olive",
    "Peanut",
    "Jelly",
    "Sushi",
    "Taco",
    "Ruby",
    "Blue",
    "Marble",
    "Ripple",
    "Noodle",
    "Pixel",
    "Gus",
    "Mila",
    "Otto",
    "Fleur",
    "Tiki",
    "Bean",
    "Comet",
    "Echo",
    "Poppy",
    "Squid",
    "Nemo",
    "Dory",
    "Tango",
    "Fizz",
    "Bloop",
    "Clove",
    "Iris",
    "Juno",
    "Kai",
    "Lilo",
    "Moss",
    "Sprout",
  ];

  /** A fish's pet name, the same for the same fish everywhere. */
  function fishName(id) {
    return NAMES[E.hash(id, "name") % NAMES.length];
  }

  const species = (id) => key(`species.${id}`);

  /** "Guppy", or "Golden guppy" for a rare colour. */
  function variantName(id, v) {
    return v === 0 ? [species(id)] : [key(`variant.${C.VARIANTS[id][v]}`), " ", species(id)];
  }

  const levelLock = (level) => [icon("lock"), key("levelN", { n: level })];

  // ── Pictures ─────────────────────────────────────────────────────

  const svg = (body) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${body}</svg>`)}`;

  const FOOD_DOT = {
    flakes: "#f2a03a",
    pellets: "#a8642e",
    worms: "#c8283a",
    brine: "#ff8a6a",
    krill: "#ff5a3a",
  };

  /** Shop picture for a bought egg: a speckled one for mystery eggs, a shiny one for golden. */
  function eggImage(kind) {
    const gold = kind === "golden";
    const fill = gold ? "url(#g)" : "#f3ead2";
    const dots = gold
      ? ""
      : '<circle cx="17" cy="16" r="1.6" fill="#7aa7b5"/><circle cx="23" cy="22" r="1.3" fill="#7aa7b5"/><circle cx="16" cy="25" r="1.1" fill="#7aa7b5"/>';
    return {
      src: svg(
        `<defs><radialGradient id="g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff6c8"/><stop offset=".5" stop-color="#f5c542"/><stop offset="1" stop-color="#b9831c"/></radialGradient></defs><path d="M20 5c6 0 11 10 11 17a11 11 0 0 1-22 0C9 15 14 5 20 5z" fill="${fill}" stroke="${gold ? "#8a5d10" : "#c9bb98"}" stroke-width="1.2"/>${dots}<text x="20" y="27" font-size="11" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="${gold ? "#7a4d00" : "#5a7f8c"}">${gold ? "★" : "?"}</text>`,
      ),
    };
  }

  /** Shop picture for a food: a tub with the food's colour. */
  function foodImage(id) {
    const dots = [0, 1, 2, 3, 4]
      .map(
        (i) =>
          `<circle cx="${14 + (i % 3) * 6}" cy="${23 + Math.floor(i / 3) * 6}" r="2.4" fill="${FOOD_DOT[id]}"/>`,
      )
      .join("");
    return {
      src: svg(
        `<rect x="9" y="8" width="22" height="28" rx="5" fill="#2a5c70"/><rect x="9" y="8" width="22" height="9" rx="4" fill="#ffffff" opacity=".85"/>${dots}`,
      ),
    };
  }

  const TANK_SWATCH = {
    pond: "linear-gradient(#7fd3d0, #1d5e72 75%, #dcc08a 76%)",
    amazon: "linear-gradient(#a7c48a, #2a4a38 75%, #8a6a45 76%)",
    reef: "linear-gradient(#7fd8f5, #145a9c 75%, #f2e8cf 76%)",
    abyss: "linear-gradient(#1d3460, #050b1e 75%, #2a2f45 76%)",
  };

  // ── Layout ───────────────────────────────────────────────────────

  /**
   * The interface's pixel sizes from the tank: one frame pixel is one art pixel of the scene,
   * and icons get a whole number of screen pixels per cell so they stay crisp.
   */
  function pixelSizes({ W, H, dev, screen = 1 }) {
    const u = Math.min(W / 100, (H * 1.333) / 100);
    const btn = Math.max(28, Math.min(46, u * 11));
    const fs = Math.max(10, Math.min(14, u * 3.4));
    // Very tall widgets have big art pixels, so frames use half of one there.
    const frame = dev / screen > 3.2 ? Math.round(dev / 2) : dev;
    return {
      px: `${frame / screen}px`,
      ip: `${Math.max(1, Math.floor((btn * 0.56 * screen) / 10)) / screen}px`,
      ips: `${Math.max(1, Math.round((fs * 1.2 * screen) / 10)) / screen}px`,
    };
  }

  /** Columns and rows of items that fit a sheet body, so grids page instead of scroll. */
  function sheetLayout(width, height, itemH, minW) {
    const w = width || 300;
    const h = height || 160;
    const cols = Math.max(2, Math.min(6, Math.floor((w + 6) / (minW + 6))));
    const rows = Math.max(1, Math.floor((h + 6) / (itemH + 6)));
    return { cols, rows, per: cols * rows, itemH: Math.floor((h - (rows - 1) * 6) / rows) };
  }

  /** The page's items, with the page number kept within the pages there are. */
  function paged(items, per, page) {
    const pages = Math.max(1, Math.ceil(items.length / per));
    const at = Math.min(Math.max(0, page), pages - 1);
    return { items: items.slice(at * per, at * per + per), page: at, pages };
  }

  // ── HUD ──────────────────────────────────────────────────────────

  /** Level, coins, pearls, the level bar (whole steps, like a pixel meter) and the goal dot. */
  function hud(save) {
    const need = E.xpFor(save.level);
    const pct = save.level >= C.RULES.maxLevel ? 1 : Math.min(1, save.xp / need);
    return {
      level: String(save.level),
      coins: fmt(save.coins),
      pearls: fmt(save.pearls),
      levelBar: `${Math.floor(pct * 10) * 10}%`,
      goalDot: save.tut < C.TUTORIAL.length || save.daily.goals.some((g) => !g.done),
    };
  }

  /** At most two status chips over the tank, most urgent first. */
  function chips(save, now) {
    const info = E.tankInfo(save, save.active, now);
    const list = [];
    if (info.eggsReady)
      list.push({ id: "eggs", tone: "good", icon: "egg", label: key("chip.eggs") });
    if (info.hungry)
      list.push({
        id: "hungry",
        tone: "warn",
        icon: "food",
        label: key("chip.hungry", { n: info.hungry }),
      });
    if (info.water < 65)
      list.push({
        id: "water",
        tone: "warn",
        icon: "water",
        label: key("chip.water", { n: Math.round(info.water) }),
      });
    if (info.uncollected >= info.cap && info.cap > 0)
      list.push({ id: "full", tone: "warn", icon: "coin", label: key("chip.full") });
    return list.slice(0, 2);
  }

  /**
   * The tutorial coach: null once the tutorial is done, while a sheet is open or while placing
   * decor. Otherwise the lesson, what the pointer shows, which dock button pulses and whether the
   * coach is hidden for another mode.
   */
  function coach(save, mode, sheetOpen) {
    if (save.tut >= C.TUTORIAL.length || sheetOpen || mode === "place") return null;
    const step = C.TUTORIAL[save.tut];
    const pointers = { collect: "drop", scrub: "algae" };
    /** @type {string | null} */
    let pulse = null;
    if (step.id === "feed" && mode !== "feed") pulse = "feed";
    if (step.id === "buy_decor" || step.id === "buy_fish") pulse = "shop";
    return {
      step: `${save.tut + 1}/${C.TUTORIAL.length}`,
      text: key(step.id === "feed" && mode === "feed" ? "tut.feedTap" : `tut.${step.id}`),
      pointer: Object.hasOwn(pointers, step.id) ? pointers[step.id] : null,
      pulse,
      hidden: mode !== "look",
    };
  }

  /** Feeding and playing end on their own after 25 s without a tap there. */
  function modeExpired(mode, since, now) {
    return mode !== "look" && mode !== "place" && mode !== "move" && now - since > 25000;
  }

  // ── Tray ─────────────────────────────────────────────────────────

  /** The food a feeding starts with: what most fish in the tank eat, preferring food in stock. */
  function pickFood(save) {
    const tank = save.tanks[save.active];
    /** @type {string | null} */
    let best = null;
    let bestCount = -1;
    for (const id of Object.keys(C.FOODS)) {
      if (C.FOODS[id].level > save.level) continue;
      const eaters = tank.fish.filter((f) => C.SPECIES[f.s].eats.includes(id)).length;
      const score = eaters * 10 + (save.food[id] > 0 ? 5 : 0);
      if (score > bestCount) {
        best = id;
        bestCount = score;
      }
    }
    return best || "flakes";
  }

  /**
   * The tray under the tank for a mode: food buttons while feeding, a hint while playing, the
   * depth layers while placing decor; null in look mode.
   */
  function tray(save, mode, { food, place, now }) {
    if (mode === "feed") {
      const n = save.food[food] || 0;
      const tank = save.tanks[save.active];
      const eaters = tank.fish.filter((f) => C.SPECIES[f.s].eats.includes(food)).length;
      const foodName = key(`food.${food}`);
      return {
        foods: Object.keys(C.FOODS)
          .filter((id) => C.FOODS[id].level <= save.level)
          .map((id) => ({
            id,
            on: id === food,
            count: save.food[id] || 0,
            color: FOOD_DOT[id],
          })),
        hint: !n
          ? key("hint.noFood")
          : !eaters
            ? key("hint.noEaters", { food: foodName })
            : key("hint.feed", { food: foodName }),
      };
    }
    if (mode === "play") {
      const ready = save.tanks[save.active].fish.filter((f) => E.playReady(f, now)).length;
      return { hint: ready ? key("hint.play", { n: ready }) : key("hint.playTired") };
    }
    if (mode === "place" || mode === "move") {
      // Pick the depth layer, then tap where along the sand the piece should stand.
      return {
        layers: Object.keys(C.LAYERS).map((row) => ({
          row,
          on: row === place.row,
          enabled: place.rows.includes(row),
          label: key(`layer.${row}`),
        })),
        hint: key("hint.place"),
      };
    }
    return null;
  }

  // ── Cards ────────────────────────────────────────────────────────

  /** A card opens on the side of the tank away from the tap. */
  const cardSide = (x, width) => (x > width / 2 ? "left" : "right");

  const sellButton = (action, currency, amount) => ({
    tone: "danger",
    action,
    content: [key("sell"), " ", icon(currency), amount],
  });

  function fishCard(save, id, now) {
    const info = E.fishInfo(save, save.active, id, now);
    if (!info) return null;
    const f = info.fish;
    const stats = [
      {
        label: key("fed"),
        tone: f.fed < 15 ? "bad" : f.fed < 40 ? "warn" : "",
        pct: Math.round(f.fed),
      },
      {
        label: key("happy"),
        tone: info.happiness < 40 ? "bad" : info.happiness < 65 ? "warn" : "",
        pct: info.happiness,
      },
    ];
    if (f.stage < E.STAGE.ADULT)
      stats.push({
        label: key("growth"),
        tone: "",
        pct: Math.round(info.growPct * 100),
        accent: true,
      });
    const home = info.species.needs ? key(`tag.${info.species.needs}`) : "";
    const tags = [
      { tone: "", text: [icon("coin"), " ", fmtRate(info.income), "/", key("hourShort")] },
    ];
    for (const r of info.reasons) {
      if (r.k === "playful") tags.push({ tone: "plus", text: [key("reason.playful")] });
      else if (r.v)
        tags.push({
          tone: r.v > 0 ? "plus" : "minus",
          text: [`${r.v > 0 ? "+" : ""}${r.v} `, key(`reason.${r.k}`, { home, n: r.n })],
        });
    }
    if (info.species.cleans) tags.push({ tone: "", text: [key("trait.cleaner")] });
    return {
      title: [fishName(f.id)],
      subs: [[...variantName(f.s, f.v), DOT, key(`stage.${info.stage}`)]],
      stats,
      tags,
      buttons: [sellButton("sellFish", "coin", fmt(info.sell))],
    };
  }

  const decorTags = (item) => {
    /** @type {any[]} */
    const text = [{ join: item.tags.map((t) => [key(`tag.${t}`)]), sep: DOT }];
    if (item.bonus) text.push(DOT, `+${Math.round(item.bonus * 100)}% `, key("income"));
    return text;
  };

  function decorCard(save, id) {
    const tank = save.tanks[save.active];
    const slot = tank.decor.find((d) => d.id === id);
    if (!slot) return null;
    const item = C.DECOR[slot.d];
    const fans = tank.fish.filter((f) => {
      const sp = C.SPECIES[f.s];
      return (sp.likes || []).some((t) => item.tags.includes(t)) || item.tags.includes(sp.needs);
    });
    /** @type {any[][]} */
    const subs = [decorTags(item)];
    if (fans.length) subs.push([key("decorFans", { n: fans.length })]);
    const refund = item.pearls
      ? Math.floor(item.pearls * C.RULES.decorSellReturn)
      : Math.round(item.price * C.RULES.decorSellReturn);
    return {
      title: [key(`decor.${slot.d}`)],
      subs,
      buttons: [
        { tone: "", action: "moveDecor", content: [icon("move"), key("move")] },
        sellButton("sellDecor", item.pearls ? "pearl" : "coin", refund),
      ],
    };
  }

  function eggCard(save, id, now) {
    const egg = save.tanks[save.active].eggs.find((e) => e.id === id);
    if (!egg) return null;
    const title = egg.m
      ? key(egg.m === 2 ? "egg.golden" : "egg.mystery")
      : key("eggsOf", { name: species(egg.s) });
    if (!E.eggReady(egg, now)) {
      const left = egg.at + C.RULES.eggHatchHours * E.HOUR - now;
      return { title: [title], subs: [[key("eggsHatchIn", { time: duration(left) })]] };
    }
    return {
      title: [title],
      subs: [[key("eggsFull")]],
      buttons: [
        { tone: "primary", action: "sellEggs", content: [key("sellFry")] },
        { tone: "", action: "bigger", content: [icon("upgrade"), key("biggerTank")] },
      ],
    };
  }

  /** The info card of a fish, a piece of decor or a clutch of eggs; null once it is gone. */
  function card(save, kind, id, now) {
    if (kind === "fish") return fishCard(save, id, now);
    if (kind === "decor") return decorCard(save, id);
    return eggCard(save, id, now);
  }

  // ── Sheets ───────────────────────────────────────────────────────

  const TABS = {
    shop: ["fish", "decor", "food", "upgrades"],
    journal: ["goals", "dex", "trophies"],
  };

  /** The shop opens on decor during the decor lesson, else on fish. */
  const shopTab = (save) => (C.TUTORIAL[save.tut]?.id === "buy_decor" ? "decor" : "fish");

  /** Title, coin and pearl pills (shop and tanks) and tabs of an open sheet. */
  function sheetHead(save, sheet) {
    const tabs = Object.hasOwn(TABS, sheet.kind) ? TABS[sheet.kind] : null;
    return {
      title: key(`sheet.${sheet.kind}`),
      wallet:
        sheet.kind === "shop" || sheet.kind === "tanks"
          ? { coins: fmt(save.coins), pearls: fmt(save.pearls) }
          : null,
      tabs: tabs
        ? tabs.map((tab) => ({ tab, on: tab === sheet.tab, label: key(`tab.${tab}`) }))
        : [],
    };
  }

  const price = (currency, amount, have) => ({
    currency,
    amount: fmt(amount),
    affordable: have >= amount,
  });

  function shopItem(save, tank, kind, id) {
    if (kind === "egg") {
      const egg = C.EGGS[id];
      const cost = E.eggPrice(tank, id);
      return {
        id: `egg_${id}`,
        image: eggImage(id),
        name: [key(`egg.${id}`)],
        price: cost.pearls
          ? price("pearl", cost.pearls, save.pearls)
          : price("coin", cost.coins, save.coins),
        lock: save.level < egg.level ? egg.level : null,
        owned: null,
      };
    }
    if (kind === "fish") {
      const sp = C.SPECIES[id];
      const locked = save.level < sp.level;
      const n = tank.fish.filter((f) => f.s === id).length;
      return {
        id,
        image: { art: "fish", id, variant: 0, size: 96, silhouette: locked },
        name: [species(id)],
        price: price("coin", sp.price, save.coins),
        lock: locked ? sp.level : null,
        owned: n ? `×${n}` : null,
      };
    }
    if (kind === "decor") {
      const item = C.DECOR[id];
      const locked = save.level < item.level;
      return {
        id,
        image: { art: "decor", id, variant: 0, size: 96, silhouette: locked, decorSize: item.size },
        name: [key(`decor.${id}`)],
        price: item.pearls
          ? price("pearl", item.pearls, save.pearls)
          : price("coin", item.price, save.coins),
        lock: locked ? item.level : null,
        owned: tank.decor.some((d) => d.d === id) ? "✓" : null,
      };
    }
    const food = C.FOODS[id];
    return {
      id,
      image: foodImage(id),
      name: [{ key: `food.${id}`, cap: true }],
      price: price("coin", food.price, save.coins),
      lock: save.level < food.level ? food.level : null,
      owned: `${save.food[id] || 0}`,
    };
  }

  /** The buy button of a shop detail; says how much is missing instead of a buy that fails. */
  function buyButton(save, action, blocked, content, cost) {
    if (!blocked && cost) {
      const pearls = Boolean(cost.pearls);
      const have = pearls ? save.pearls : save.coins;
      const amount = cost.pearls || cost.coins;
      if (have < amount)
        return {
          tone: "short",
          action,
          disabled: false,
          content: [icon(pearls ? "pearl" : "coin"), key("needMore", { n: fmt(amount - have) })],
        };
    }
    return { tone: "primary", action, disabled: blocked, content };
  }

  const buyLabel = (currency, amount) => [key("buy"), " ", icon(currency), fmt(amount)];

  function shopDetail(save, tab, id) {
    const tank = save.tanks[save.active];
    if (tab === "fish" && id.startsWith("egg_")) {
      const kind = id.slice(4);
      const egg = C.EGGS[kind];
      const cost = E.eggPrice(tank, kind);
      const full = tank.eggs.length >= C.RULES.maxEggClutches;
      const locked = save.level < egg.level;
      return {
        info: {
          title: [key(`egg.${kind}`)],
          sub: [key(`eggInfo.${kind}`, { tank: key(`tank.${tank.id}`) })],
        },
        button: buyButton(
          save,
          `buyEgg:${kind}`,
          locked || full,
          locked
            ? levelLock(egg.level)
            : full
              ? [key("err.eggsFull")]
              : buyLabel(cost.pearls ? "pearl" : "coin", cost.pearls || cost.coins),
          cost,
        ),
      };
    }
    if (tab === "fish") {
      const sp = C.SPECIES[id];
      const block = E.speciesBlock(save, tank, id);
      const likes = sp.needs
        ? [DOT, key("needs", { tag: key(`tag.${sp.needs}`) })]
        : sp.likes?.length
          ? [DOT, key("likes", { tags: { join: sp.likes.map((t) => key(`tag.${t}`)), sep: ", " } })]
          : [];
      const blocked = Boolean(block && block !== "coins");
      const label = {
        level: levelLock(sp.level),
        space: [key("err.space")],
        max: [key("err.max")],
      };
      return {
        info: {
          title: [species(id)],
          sub: [
            icon("coin"),
            `${sp.income}/`,
            key("hourShort"),
            DOT,
            key("space", { n: sp.space }),
            ...likes,
            DOT,
            key("eats", { foods: { join: sp.eats.map((f) => key(`food.${f}`)), sep: "/" } }),
            ...(sp.cleans ? [DOT, key("trait.cleaner")] : []),
          ],
        },
        button: buyButton(
          save,
          `buyFish:${id}`,
          blocked,
          Object.hasOwn(label, block) ? label[block] : buyLabel("coin", sp.price),
          { coins: sp.price },
        ),
      };
    }
    if (tab === "decor") {
      const item = C.DECOR[id];
      const block = E.decorBlock(save, tank, id);
      return {
        info: {
          title: [key(`decor.${id}`)],
          sub: [
            { join: item.tags.map((t) => [key(`tag.${t}`)]), sep: DOT },
            DOT,
            key(`size.${item.size}`),
            ...(item.bonus ? [DOT, `+${Math.round(item.bonus * 100)}% `, key("income")] : []),
          ],
        },
        button: buyButton(
          save,
          `buyDecor:${id}`,
          Boolean(block && block !== "coins" && block !== "pearls"),
          block === "level"
            ? levelLock(item.level)
            : block === "slot"
              ? [key("err.slot")]
              : buyLabel(item.pearls ? "pearl" : "coin", item.pearls || item.price),
          item.pearls ? { pearls: item.pearls } : { coins: item.price },
        ),
      };
    }
    const food = C.FOODS[id];
    const eaters = Object.keys(C.SPECIES).filter(
      (s) => C.SPECIES[s].eats.includes(id) && C.SPECIES[s].level <= save.level + 3,
    );
    const locked = save.level < food.level;
    return {
      info: {
        title: [{ key: `food.${id}`, cap: true }],
        count: save.food[id] || 0,
        sub: [
          key("foodInfo", { n: food.pack, portion: food.portion }),
          DOT,
          { join: eaters.slice(0, 4).map((s) => [species(s)]), sep: ", " },
        ],
      },
      button: buyButton(
        save,
        `buyFood:${id}`,
        locked,
        locked ? levelLock(food.level) : [`+${food.pack} `, icon("coin"), fmt(food.price)],
        { coins: food.price },
      ),
    };
  }

  /** The shop's fish, decor or food tab: a grid of items and the selected item's detail. */
  function shop(save, sheet, layout) {
    const tankId = save.active;
    const tank = save.tanks[tankId];
    let items = [];
    if (sheet.tab === "fish") {
      items = E.speciesFor(tankId).map((id) => shopItem(save, tank, "fish", id));
      for (const k of Object.keys(C.EGGS)) items.push(shopItem(save, tank, "egg", k));
    }
    if (sheet.tab === "decor")
      items = E.decorFor(tankId).map((id) => shopItem(save, tank, "decor", id));
    if (sheet.tab === "food")
      items = Object.keys(C.FOODS).map((id) => shopItem(save, tank, "food", id));
    const page = paged(items, layout.per, sheet.page);
    const hint = key(`shopHint.${sheet.tab}`, {
      used: E.usedSpace(tank),
      cap: E.capacity(tank),
      n: tank.decor.length,
      max: C.RULES.maxDecor,
    });
    return {
      grid: {
        items: page.items.map((item) => ({ ...item, sel: item.id === sheet.sel })),
        imageSize: Math.max(40, Math.min(90, layout.itemH - 34)),
      },
      cols: layout.cols,
      rowH: layout.itemH,
      page: page.page,
      pages: page.pages,
      foot: sheet.sel ? shopDetail(save, sheet.tab, sheet.sel) : { info: { sub: [hint] } },
    };
  }

  function upgrades(save, sheet, layout) {
    const tank = save.tanks[save.active];
    const page = paged(Object.keys(C.UPGRADES), layout.rows, sheet.page);
    return {
      rows: page.items.map((k) => {
        const level = tank.up[k];
        const max = C.UPGRADES[k].cost.length;
        const cost = E.upgradeCost(tank, k);
        return {
          title: [key(`upgrade.${k}`)],
          sub: [
            cost == null
              ? key("maxed")
              : key(`upgradeDesc.${k}`, {
                  n: C.UPGRADES.size.perLevel,
                  h: C.UPGRADES.chest.hours[Math.min(level + 1, max)],
                  f: level + 1,
                }),
          ],
          pips: Array.from({ length: max }, (_, i) => i < level),
          end:
            cost == null
              ? { check: true }
              : {
                  button: {
                    tone: save.coins >= cost ? "primary" : "",
                    action: `upgrade:${k}`,
                    content: [icon("coin"), fmt(cost)],
                  },
                },
        };
      }),
      rowH: layout.itemH,
      page: page.page,
      pages: page.pages,
      foot: { info: { sub: [key("upgradeHint", { tank: key(`tank.${save.active}`) })] } },
    };
  }

  function tanks(save, sheet, layout, now) {
    const page = paged(E.TANK_IDS, layout.rows, sheet.page);
    return {
      rows: page.items.map((id) => {
        const tank = save.tanks[id];
        const def = C.TANKS[id];
        const row = { swatch: TANK_SWATCH[id], title: [key(`tank.${id}`)] };
        if (tank.unlocked) {
          const info = E.tankInfo(save, id, now);
          return {
            ...row,
            sub: [
              `${tank.fish.length} `,
              key("fishCount"),
              DOT,
              icon("coin"),
              fmtRate(info.income),
              "/",
              key("hourShort"),
              ...(info.uncollected ? [DOT, `${fmt(info.uncollected)} `, key("waiting")] : []),
            ],
            end:
              id === save.active
                ? { tag: [key("here")] }
                : { button: { tone: "primary", action: `visit:${id}`, content: [key("visit")] } },
          };
        }
        const levelOk = save.level >= def.unlockLevel;
        return {
          ...row,
          sub: [
            icon("lock"),
            " ",
            key("levelN", { n: def.unlockLevel }),
            DOT,
            icon("coin"),
            fmt(def.unlockCost),
          ],
          end: {
            button: {
              tone: levelOk && save.coins >= def.unlockCost ? "primary" : "",
              action: `unlock:${id}`,
              disabled: !levelOk,
              content: [key("unlock")],
            },
          },
        };
      }),
      rowH: layout.itemH,
      page: page.page,
      pages: page.pages,
    };
  }

  function menu(save) {
    const dexCount = Object.values(save.dex).reduce(
      (n, m) => n + (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1),
      0,
    );
    const unlocked = E.TANK_IDS.filter((id) => save.tanks[id].unlocked).length;
    return {
      tiles: [
        {
          go: "tanks",
          icon: "tank",
          label: key("sheet.tanks"),
          sub: [`${unlocked}/${E.TANK_IDS.length}`],
        },
        {
          go: "journal",
          icon: "book",
          label: key("sheet.journal"),
          sub: [key("dexProgress", { n: dexCount, total: Object.keys(C.SPECIES).length * 3 })],
        },
        {
          go: "shop",
          tab: "upgrades",
          icon: "upgrade",
          label: key("tab.upgrades"),
          sub: [key(`tank.${save.active}`)],
        },
        { go: "help", icon: "help", label: key("sheet.help"), sub: [key("helpSub")] },
      ],
    };
  }

  const reward = (currency, amount) => ({ reward: { currency, amount } });
  const pct = (part, whole) => Math.round((part / whole) * 100);

  function goals(save, now) {
    if (save.tut < C.TUTORIAL.length) {
      return {
        rows: C.TUTORIAL.map((step, i) => ({
          done: i < save.tut,
          title: [key(`tut.${step.id}`)],
          bar: i === save.tut ? pct(save.tutProg, step.target) : null,
          end: i < save.tut ? { check: true } : reward("coin", step.coins),
        })),
        foot: { info: { sub: [key("tutHint")] } },
      };
    }
    const amount = fmt(E.goalReward(save, now));
    const nextDay = (E.localDay(save, now) + 1) * E.DAY + (save.tz || 0) * 60000;
    return {
      rows: save.daily.goals.map((g) => ({
        done: g.done,
        title: [key(`goal.${g.k}`, { n: fmt(g.n) })],
        bar: pct(g.p, g.n),
        sub: [`${fmt(g.p)} / ${fmt(g.n)}`],
        end: g.done ? { check: true } : reward("coin", amount),
      })),
      foot: {
        info: {
          icon: "flame",
          title: [save.daily.streak ? key("streak", { n: save.daily.streak }) : key("streakStart")],
          sub: [
            key("allGoalsReward", { n: C.RULES.goalsBonusPearls }),
            DOT,
            key("newGoalsIn", { time: duration(nextDay - now) }),
          ],
        },
      },
    };
  }

  const dexName = (mask, id) => (mask ? [species(id)] : ["???"]);

  function dex(save, sheet, layout) {
    const ids = E.TANK_IDS.flatMap((t) => E.speciesFor(t));
    const page = paged(ids, layout.per, sheet.page);
    /** @type {object} */
    let foot = { info: { sub: [key("dexHint")] } };
    if (sheet.sel) {
      const id = sheet.sel;
      const mask = save.dex[id] | 0;
      foot = {
        pictures: [0, 1, 2].map((v) => ({
          art: "fish",
          id,
          variant: v,
          size: 64,
          silhouette: !(mask & (1 << v)),
        })),
        pictureWidth: Math.min(56, layout.itemH * 0.7),
        info: {
          title: dexName(mask, id),
          sub: [
            {
              join: [0, 1, 2].map((v) => (mask & (1 << v) ? variantName(id, v) : ["???"])),
              sep: DOT,
            },
          ],
        },
      };
    }
    return {
      grid: {
        items: page.items.map((id) => {
          const mask = save.dex[id] | 0;
          return {
            id,
            sel: sheet.sel === id,
            image: { art: "fish", id, variant: 0, size: 96, silhouette: !mask },
            name: dexName(mask, id),
            variants: [0, 1, 2].map((v) => Boolean(mask & (1 << v))),
          };
        }),
        imageSize: Math.max(36, Math.min(80, layout.itemH - 30)),
      },
      cols: layout.cols,
      rowH: layout.itemH,
      page: page.page,
      pages: page.pages,
      foot,
    };
  }

  function trophies(save, sheet, layout) {
    const list = C.ACHIEVEMENTS.slice().sort(
      (a, b) => Number(save.ach.includes(a.id)) - Number(save.ach.includes(b.id)),
    );
    const page = paged(list, layout.rows, sheet.page);
    return {
      rows: page.items.map((a) => {
        const done = save.ach.includes(a.id);
        return {
          done,
          icon: "trophy",
          title: [key(`ach.${a.stat}`, { n: fmt(a.n) })],
          bar: done ? null : pct(Math.min(a.n, E.statValue(save, a.stat)), a.n),
          end: done ? { check: true } : reward("pearl", a.pearls),
        };
      }),
      rowH: layout.itemH,
      page: page.page,
      pages: page.pages,
      foot: {
        info: { sub: [key("trophyCount", { n: save.ach.length, total: C.ACHIEVEMENTS.length })] },
      },
    };
  }

  const HELP_PAGES = ["tank", "feed", "clean", "happy", "breed", "progress", "reset"];

  function help(sheet) {
    const page = Math.min(Math.max(0, sheet.page), HELP_PAGES.length - 1);
    const p = HELP_PAGES[page];
    return {
      help: { title: key(`help.${p}.title`), text: key(`help.${p}.text`), reset: p === "reset" },
      page,
      pages: HELP_PAGES.length,
    };
  }

  /**
   * The body of an open sheet for its kind and tab, with the page it shows and how many there
   * are. `layout(itemH, minW)` measures the sheet body (sheetLayout).
   */
  function sheetBody(save, sheet, layout, now) {
    if (sheet.kind === "shop")
      return sheet.tab === "upgrades"
        ? upgrades(save, sheet, layout(52, 999))
        : shop(save, sheet, layout(88, 74));
    if (sheet.kind === "journal") {
      if (sheet.tab === "dex") return dex(save, sheet, layout(84, 76));
      if (sheet.tab === "trophies") return trophies(save, sheet, layout(46, 999));
      return goals(save, now);
    }
    if (sheet.kind === "tanks") return tanks(save, sheet, layout(54, 999), now);
    if (sheet.kind === "menu") return menu(save);
    return help(sheet);
  }

  /** Arrow buttons for a sheet with more than one page. */
  const pager = (page, pages) =>
    pages > 1 ? { label: `${page + 1}/${pages}`, prev: page > 0, next: page < pages - 1 } : null;

  // ── Placing decor ────────────────────────────────────────────────

  /** Carpets and small stones start in the foreground, plants at the back, hardscape mid. */
  function placeRow(id) {
    const rows = E.decorLayers(id);
    const item = C.DECOR[id];
    const want = item.size === "S" ? "front" : item.tags.includes("plant") ? "back" : "mid";
    return { rows, row: rows.includes(want) ? want : rows[0] };
  }

  /**
   * What tapping buy on a piece of decor leads to: placing it (the place mode's options), or
   * the reason it cannot be bought yet.
   * @returns {{ place: { decor: string, d: string, rows: string[], row: string } }
   *   | { error: unknown[] }}
   */
  function decorPurchase(save, tankId, id) {
    const block = E.decorBlock(save, save.tanks[tankId], id);
    if (block) return { error: errorText(block, C.DECOR[id].level) };
    return { place: { decor: id, d: id, ...placeRow(id) } };
  }

  /** The move mode's options for a placed piece: the layers it fits, from where it stands. */
  function decorMove(save, tankId, decorId) {
    const item = save.tanks[tankId].decor.find((d) => d.id === decorId);
    if (!item) return null;
    return { id: item.id, d: item.d, rows: placeRow(item.d).rows, row: item.row };
  }

  // ── Messages ─────────────────────────────────────────────────────

  /** What an engine error says: the level a locked item needs, else the error. */
  const errorText = (code, level) =>
    code === "level" ? [key("levelN", { n: level })] : [key(`err.${code}`)];

  /**
   * The toast after an action the player took from a card or the shop, from the engine's
   * result; null when the action needs none.
   * @param {{ type: string, sell?: boolean, kind?: string }} action
   * @param {Record<string, any>} result
   */
  function actionToast(action, result) {
    const gold = (text) => ({ toast: text, tone: "gold" });
    if (action.type === "sellFish") return gold([key("soldFor", { n: result.coins })]);
    if (action.type === "hatch" && action.sell)
      return gold([key("soldFor", { n: result.soldFor })]);
    if (action.type === "buyFish")
      return gold([key("welcomeFish", { name: fishName(result.fish) })]);
    if (action.type === "buyEgg") return gold([key("eggBought")]);
    if (action.type === "upgrade")
      return gold([key("upgraded", { name: key(`upgrade.${action.kind}`) })]);
    return null;
  }

  /** The toasts and banners for engine events. */
  function eventMessages(events, save) {
    const out = [];
    const toast = (text, tone, life) => out.push({ toast: text, tone, life });
    const banner = (big, small) => out.push({ banner: [big, small] });
    for (const e of events) {
      if (e.t === "level") {
        const unlocks = Object.keys(C.SPECIES)
          .filter((id) => C.SPECIES[id].level === e.level)
          .map((id) => [species(id)]);
        for (const id of E.TANK_IDS)
          if (C.TANKS[id].unlockLevel === e.level && e.level > 1) unlocks.push([key(`tank.${id}`)]);
        banner(
          [key("levelUp", { n: e.level })],
          unlocks.length
            ? [key("newUnlocks", { list: { join: unlocks, sep: ", " } })]
            : [`+${e.coins} `, key("coins")],
        );
      } else if (e.t === "goal") toast([key("goalDone", { n: e.coins })], "gold");
      else if (e.t === "allgoals")
        banner(
          [key("allGoals")],
          [`+${e.pearls} `, key("pearls"), DOT, key("streak", { n: e.streak })],
        );
      else if (e.t === "tutorial") {
        if (save.tut >= C.TUTORIAL.length) banner([key("tutComplete")], [key("tutCompleteSub")]);
        else toast([key("tutDone", { n: e.coins })], "gold");
      } else if (e.t === "ach") {
        const a = C.ACHIEVEMENTS.find((x) => x.id === e.id);
        toast(
          [key("trophy"), ": ", key(`ach.${a.stat}`, { n: fmt(a.n) }), ` +${e.pearls}`],
          "gold",
          3,
        );
      } else if (e.t === "dex") {
        if (e.v > 0) banner([key("rareFound")], variantName(e.s, e.v));
        else if (e.pearls) toast([key("dexNew", { name: species(e.s) })], "gold");
      } else if (e.t === "eggs") toast([key("eggsLaid", { name: species(e.s) })], "gold", 3);
      else if (e.t === "grow" && e.stage === E.STAGE.ADULT)
        toast([key("grownUp", { name: fishName(e.fish) })]);
      else if (e.t === "tank") banner([key(`tank.${e.id}`)], [key("tankUnlocked")]);
    }
    return out;
  }

  /**
   * The card shown when the widget opens: the intro for a new save, else what happened while
   * away (from half an hour on, when there is something to tell); null for nothing.
   */
  function welcome(save, away, created) {
    if (created)
      return {
        title: [key("intro.title")],
        sub: [key("intro.text")],
        lines: [],
        button: { action: "modalClose", content: [key("intro.go")] },
      };
    if (!away || away.hours < 0.5) return null;
    const hungry = E.TANK_IDS.reduce(
      (n, id) =>
        n + (save.tanks[id].unlocked ? save.tanks[id].fish.filter((f) => f.fed < 30).length : 0),
      0,
    );
    const lines = [];
    if (away.coins) lines.push({ icon: "coin", text: [key("away.coins", { n: fmt(away.coins) })] });
    if (away.eggs) lines.push({ icon: "egg", text: [key("away.eggs", { n: away.eggs })] });
    if (hungry) lines.push({ icon: "food", text: [key("away.hungry", { n: hungry })] });
    if (away.algae + away.debris)
      lines.push({ icon: "water", text: [key("away.dirty", { n: away.algae + away.debris })] });
    if (!lines.length) return null;
    const coins = save.tanks[save.active].drops.reduce((n, d) => n + d.v, 0);
    return {
      title: [key("away.title")],
      sub: [key("away.sub", { time: duration(away.hours * E.HOUR) })],
      lines,
      button: coins
        ? { action: "collectAll", content: [icon("coin"), key("away.collect", { n: fmt(coins) })] }
        : { action: "modalClose", content: [key("away.go")] },
    };
  }

  return {
    actionToast,
    card,
    cardSide,
    chips,
    coach,
    decorMove,
    decorPurchase,
    errorText,
    eventMessages,
    fishName,
    hud,
    modeExpired,
    pager,
    pickFood,
    pixelSizes,
    placeRow,
    say,
    sheetBody,
    sheetHead,
    sheetLayout,
    shopTab,
    tray,
    welcome,
  };
});
