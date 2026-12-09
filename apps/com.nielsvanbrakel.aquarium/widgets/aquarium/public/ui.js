/*
 * Aquarium UI: puts the views of views.js on the page (HUD, dock, tray, cards, sheets, toasts) and
 * routes taps. What each part shows is decided in views.js; this file builds the elements, keeps
 * which mode, card and sheet are open, and calls the game.
 *
 * Every control is a single tap. Lists are paged with arrow buttons instead of scrolling so
 * nothing depends on swipe gestures, which the Homey dashboard keeps for itself.
 */
((root) => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded as a classic script, not a module
  "use strict";

  const C = root.AquaCatalog;
  const E = root.AquaEngine;
  const A = root.AquaArt;
  const V = root.AquaViews;
  const I = root.AquaIcons;
  const SVG = "http://www.w3.org/2000/svg";

  // ── Elements ───────────────────────────────────────────────────────

  /**
   * Flattens nested lists of children and joins neighbouring strings, so a sentence is one text
   * node and its letters sit where they would in one string.
   */
  function nodes(children) {
    const out = [];
    for (const child of children.flat(Number.POSITIVE_INFINITY)) {
      const last = out.length - 1;
      if (typeof child === "string" && typeof out[last] === "string") out[last] += child;
      else out.push(child);
    }
    return out;
  }

  /**
   * An element with attributes in the given order (false and null leave one out, true sets it
   * empty) and children, where strings become text.
   */
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs || {})) {
      if (value === false || value == null) continue;
      el.setAttribute(name, value === true ? "" : String(value));
    }
    el.append(...nodes(children));
    return el;
  }

  function svg(tag, attrs) {
    const el = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
    return el;
  }

  /** Replaces an element's children; nested lists are flattened, strings become text. */
  const fill = (el, ...children) => el.replaceChildren(...nodes(children));

  /** @returns {HTMLElement[]} */
  const elements = (selector) => [...document.querySelectorAll(selector)];

  const cls = (...names) => names.filter(Boolean).join(" ");

  /** The SVG of a pixel icon, or nothing for an unknown name. */
  function iconSvg(name) {
    const shape = I.iconShape(name);
    if (!shape) return [];
    const el = svg("svg", {
      viewBox: shape.viewBox,
      "shape-rendering": "crispEdges",
      "aria-hidden": "true",
    });
    for (const p of shape.paths) {
      el.append(svg("path", { d: p.d, fill: p.fill, ...(p.faded ? { opacity: ".45" } : {}) }));
    }
    return [el];
  }

  const icon = (name) => h("span", { class: "ico" }, iconSvg(name));

  function foodDot(color) {
    const el = svg("svg", { viewBox: "0 0 10 10", width: 14, height: 14 });
    el.append(svg("circle", { cx: 5, cy: 5, r: 4, fill: color }));
    return el;
  }

  /** A picture's source: a fixed SVG, or a canvas preview of a fish or decor piece. */
  function picture(image) {
    if (image.src) return image.src;
    const opts =
      image.art === "decor"
        ? { size: image.decorSize, silhouette: image.silhouette }
        : { silhouette: image.silhouette };
    return A.preview(image.art, image.id, image.variant, image.size, opts);
  }

  // ── UI ─────────────────────────────────────────────────────────────

  class UI {
    constructor(game) {
      this.game = game;
      // The page's fixed elements (index.html), which are always there.
      this.$ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
      this.mode = "look";
      this.food = null;
      /** @type {{ kind: string, tab: string | null, page: number, sel: string | null } | null} */
      this.sheet = null;
      /** @type {{ kind: string, id: string, side: string } | null} */
      this.card = null;
      this.cardTimer = 0;
      this.cardKey = null;
      this.chipsKey = null;
      this.coachKey = null;
      this.confirm = null;
      // What a button showed before it asked to tap again.
      this.labels = new WeakMap();
      this.lastMode = 0;
      this.place = null;
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      this.pointerTimer = undefined;
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      this.bannerTimer = undefined;
      this.say = (text) => V.say((key, vars) => this.t(key, vars), text);
      for (const el of elements("[data-icon]")) el.replaceChildren(...iconSvg(el.dataset.icon));
      this.$("app").addEventListener("click", (e) => this.onClick(e));
      for (const el of elements("[data-t]")) el.textContent = this.t(el.dataset.t);
    }

    /** Sizes the pixel grid of the interface from the tank (views.js pixelSizes). */
    fitPixels(scene) {
      const app = this.$("app");
      const sizes = V.pixelSizes({ W: scene.W, H: scene.H, dev: scene.dev, screen: scene.screen });
      app.style.setProperty("--px", sizes.px);
      app.style.setProperty("--ip", sizes.ip);
      app.style.setProperty("--ips", sizes.ips);
    }

    t(key, vars) {
      /** @type {unknown} */
      let s = null;
      try {
        s = root.Homey?.__ ? root.Homey.__(`widgets.aquarium.${key}`) : null;
      } catch (_) {
        s = null;
      }
      let words =
        typeof s !== "string" || !s || s.includes("widgets.aquarium")
          ? key.slice(key.lastIndexOf(".") + 1)
          : s;
      if (vars) words = words.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
      return words;
    }

    /** The nodes of a text from views.js: words as text, icons as pixel icons. */
    text(text) {
      if (text == null) return [];
      if (Array.isArray(text)) return text.flatMap((part) => this.text(part));
      if (typeof text !== "object") return [String(text)];
      if ("icon" in text) return [icon(text.icon)];
      if ("join" in text)
        return text.join.flatMap((part, i) =>
          i ? [text.sep, ...this.text(part)] : this.text(part),
        );
      return [this.say(text)];
    }

    button(attrs, content) {
      return h("button", { type: "button", ...attrs }, this.text(content));
    }

    // ── Click routing ────────────────────────────────────────────────

    onClick(e) {
      const el = e.target.closest("[data-ui]");
      if (!el) return;
      const ui = el.dataset.ui;
      const arg = el.dataset.arg;
      this.game.interacted();
      switch (ui) {
        case "feed":
          this.setMode(this.mode === "feed" ? "look" : "feed");
          break;
        case "play":
          this.setMode(this.mode === "play" ? "look" : "play");
          break;
        case "shop":
          this.openSheet("shop", V.shopTab(this.game.save));
          break;
        case "menu":
          this.openSheet("menu");
          break;
        case "journal":
        case "coins":
        case "pearls":
          this.openSheet("journal", "goals");
          break;
        case "close":
          this.closeSheet();
          break;
        case "tab":
        case "page":
        case "sel":
          this.browse(ui, arg);
          break;
        case "go":
          this.openSheet(arg, el.dataset.tab);
          break;
        case "food":
          this.food = arg;
          this.renderTray();
          break;
        case "buyFood":
          this.openSheet("shop", "food");
          break;
        case "cancelPlace":
          this.setMode("look");
          break;
        case "layer":
          if (this.place?.rows.includes(arg)) {
            this.place.row = arg;
            this.game.scene.setPlacing(this.place);
            this.renderTray();
          }
          break;
        case "action":
          this.sheetAction(arg, el);
          break;
        case "cardAction":
          this.cardAction(arg, el);
          break;
        case "chip":
          this.chipAction(arg);
          break;
        case "collectAll":
          this.$("modal").hidden = true;
          this.game.collectAll();
          break;
        case "modalClose":
          this.$("modal").hidden = true;
          this.refresh();
          break;
      }
    }

    // Tabs, pages and the selected item of the open sheet.
    browse(ui, arg) {
      const sheet = this.sheet;
      if (!sheet) return;
      if (ui === "tab") {
        sheet.tab = arg;
        sheet.page = 0;
        sheet.sel = null;
      } else if (ui === "page") {
        sheet.page += Number(arg);
        sheet.sel = null;
      } else sheet.sel = sheet.sel === arg ? null : arg;
      this.renderSheet();
    }

    // Two-tap confirmation for destructive buttons.
    confirmed(el, key) {
      if (this.confirm && this.confirm.key === key && Date.now() - this.confirm.at < 3000) {
        this.confirm = null;
        return true;
      }
      this.confirm = { key, at: Date.now() };
      el.classList.add("confirm");
      if (!this.labels.has(el)) this.labels.set(el, [...el.childNodes]);
      el.textContent = this.t("confirmTap");
      setTimeout(() => {
        const label = this.labels.get(el);
        if (el.isConnected && label) {
          el.classList.remove("confirm");
          el.replaceChildren(...label);
        }
        this.labels.delete(el);
      }, 3000);
      return false;
    }

    // ── Modes ────────────────────────────────────────────────────────

    setMode(mode, opts) {
      this.mode = mode;
      this.lastMode = Date.now();
      this.place = mode === "place" || mode === "move" ? opts : null;
      this.game.scene.setMode(mode);
      if (mode === "place" || mode === "move") this.game.scene.setPlacing(opts);
      if (mode === "feed" && !this.food) this.food = V.pickFood(this.game.save);
      this.hideCard();
      for (const b of elements(".dock-btn")) b.classList.toggle("on", b.dataset.ui === mode);
      this.renderTray();
      this.refresh();
    }

    renderTray() {
      const tray = this.$("tray");
      const view = V.tray(this.game.save, this.mode, {
        food: this.food,
        place: this.place,
        now: this.game.now(),
      });
      const parts = [];
      if (view?.foods)
        parts.push(
          h(
            "div",
            { class: "tray-row" },
            view.foods.map((f) =>
              h(
                "button",
                {
                  type: "button",
                  class: cls("food-btn", f.on && "on", !f.count && "empty"),
                  "data-ui": "food",
                  "data-arg": f.id,
                },
                foodDot(f.color),
                String(f.count),
              ),
            ),
            h("button", { type: "button", class: "food-btn", "data-ui": "buyFood" }, icon("plus")),
          ),
        );
      if (view?.layers)
        parts.push(
          h(
            "div",
            { class: "tray-row" },
            view.layers.map((layer) =>
              this.button(
                {
                  class: cls("food-btn", layer.on && "on", !layer.enabled && "empty"),
                  "data-ui": "layer",
                  "data-arg": layer.row,
                  disabled: !layer.enabled,
                },
                layer.label,
              ),
            ),
            h(
              "button",
              { type: "button", class: "food-btn", "data-ui": "cancelPlace" },
              icon("close"),
              this.t("cancel"),
            ),
          ),
        );
      if (view) parts.push(h("div", { class: "tray-hint" }, this.say(view.hint)));
      fill(tray, ...parts);
      tray.hidden = !view;
    }

    // ── HUD ──────────────────────────────────────────────────────────

    refresh() {
      const save = this.game.save;
      if (!save) return;
      const hud = V.hud(save);
      this.setNum("coinVal", hud.coins);
      this.setNum("pearlVal", hud.pearls);
      this.setText("levelVal", hud.level);
      const bar = this.$("levelBar");
      if (bar.style.width !== hud.levelBar) bar.style.width = hud.levelBar;
      this.$("goalDot").hidden = !hud.goalDot;

      const chips = V.chips(save, this.game.now());
      const key = JSON.stringify(chips);
      if (this.chipsKey !== key) {
        this.chipsKey = key;
        fill(
          this.$("chips"),
          ...chips.map((chip) =>
            h(
              "button",
              {
                type: "button",
                class: `chip ${chip.tone}`,
                "data-ui": "chip",
                "data-arg": chip.id,
              },
              icon(chip.icon),
              this.say(chip.label),
            ),
          ),
        );
      }
      this.renderCoach();
      if (this.card) this.renderCard();
      if (V.modeExpired(this.mode, this.lastMode, Date.now())) this.setMode("look");
    }

    setText(id, text) {
      const el = this.$(id);
      if (el.textContent !== text) el.textContent = text;
    }

    setNum(id, text) {
      const el = this.$(id);
      if (el.textContent !== text) {
        el.textContent = text;
        const pill = /** @type {HTMLElement} */ (el.parentElement);
        pill.classList.add("bump");
        setTimeout(() => pill.classList.remove("bump"), 150);
      }
    }

    chipAction(id) {
      if (id === "hungry") this.setMode("feed");
      else if (id === "water") this.toast(this.t("hint.clean"));
      else if (id === "eggs") {
        const p = this.game.scene.locate("egg");
        if (p) this.flashPointer(p);
      } else if (id === "full") {
        const p = this.game.scene.locate("drop");
        if (p) this.flashPointer(p);
      }
    }

    flashPointer(p) {
      this.game.scene.setPointer(p);
      clearTimeout(this.pointerTimer);
      this.pointerTimer = setTimeout(() => {
        this.pointerTimer = undefined;
        this.renderCoach();
      }, 2500);
    }

    renderCoach() {
      const coach = this.$("coach");
      const scene = this.game.scene;
      for (const b of document.querySelectorAll(".dock-btn.hint")) b.classList.remove("hint");
      const view = V.coach(this.game.save, this.mode, Boolean(this.sheet));
      if (!view) {
        if (!coach.hidden) coach.hidden = true;
        // A pointer flashed from a chip stays until its timer ends.
        if (!this.pointerTimer) scene.setPointer(null);
        return;
      }
      if (view.pulse) this.pulseDock(view.pulse);
      scene.setPointer(view.pointer ? scene.locate(view.pointer) : null);
      const text = this.say(view.text);
      const key = `${view.step} ${text}`;
      if (this.coachKey !== key) {
        this.coachKey = key;
        fill(coach, h("b", {}, view.step), " ", text);
      }
      if (coach.hidden !== view.hidden) coach.hidden = view.hidden;
    }

    pulseDock(name) {
      const b = document.querySelector(`.dock-btn[data-ui="${name}"]`);
      if (b) b.classList.add("hint");
    }

    // ── Cards ────────────────────────────────────────────────────────

    showCard(kind, id, x) {
      this.card = { kind, id, side: V.cardSide(x, this.game.scene.W) };
      this.confirm = null;
      this.cardTimer = Date.now();
      this.cardKey = null;
      this.renderCard(true);
    }

    hideCard() {
      this.card = null;
      this.cardKey = null;
      this.$("card").hidden = true;
    }

    renderCard(force) {
      const el = this.$("card");
      const card = this.card;
      if (!card || Date.now() - this.cardTimer > 15000) return this.hideCard();
      if (!force && this.confirm) return;
      const view = V.card(this.game.save, card.kind, card.id, this.game.now());
      if (!view) return this.hideCard();
      el.className = card.side;
      const key = JSON.stringify(view);
      if (this.cardKey !== key) {
        this.cardKey = key;
        fill(
          el,
          h("div", { class: "card-title" }, this.text(view.title)),
          view.subs.map((sub) => h("div", { class: "card-sub" }, this.text(sub))),
          (view.stats || []).map((stat) =>
            h(
              "div",
              { class: "stat" },
              h("span", {}, this.say(stat.label)),
              h(
                "div",
                { class: cls("bar", stat.tone) },
                h("i", {
                  style: `width:${stat.pct}%${stat.accent ? ";background:var(--accent)" : ""}`,
                }),
              ),
              h("span", {}, `${stat.pct}%`),
            ),
          ),
          view.tags
            ? [
                h(
                  "div",
                  { class: "tags" },
                  view.tags.map((tag) =>
                    h("span", { class: cls("tag", tag.tone) }, this.text(tag.text)),
                  ),
                ),
              ]
            : [],
          view.buttons
            ? [
                h(
                  "div",
                  { class: "row" },
                  view.buttons.map((b) =>
                    this.button(
                      { class: cls("btn", b.tone), "data-ui": "cardAction", "data-arg": b.action },
                      b.content,
                    ),
                  ),
                ),
              ]
            : [],
        );
      }
      el.hidden = false;
    }

    cardAction(action, el) {
      const card = this.card;
      const tank = this.game.save.active;
      if (!card) return;
      if (action === "bigger") {
        this.hideCard();
        this.openSheet("shop", "upgrades");
      } else if (action === "sellFish") {
        if (!this.confirmed(el, `sell:${card.id}`)) return;
        const r = this.game.do({ type: "sellFish", tank, fish: card.id });
        if (r.ok) this.toast(this.t("soldFor", { n: r.result.coins }), "gold");
        this.hideCard();
      } else if (action === "sellDecor") {
        if (!this.confirmed(el, `selld:${card.id}`)) return;
        this.game.do({ type: "sellDecor", tank, id: card.id });
        this.hideCard();
      } else if (action === "moveDecor") {
        const save = this.game.save;
        const item = save.tanks[tank].decor.find((d) => d.id === card.id);
        if (!item) return this.hideCard();
        this.setMode("move", {
          id: item.id,
          d: item.d,
          rows: E.decorLayers(item.d),
          row: item.row,
        });
      } else if (action === "sellEggs") {
        const r = this.game.do({ type: "hatch", tank, id: card.id, sell: true });
        if (r.ok) this.toast(this.t("soldFor", { n: r.result.soldFor }), "gold");
        this.hideCard();
      }
    }

    // ── Sheets ───────────────────────────────────────────────────────

    openSheet(kind, tab) {
      if (this.mode !== "look") this.setMode("look");
      this.hideCard();
      this.sheet = { kind, tab: tab || null, page: 0, sel: null };
      this.$("sheet").hidden = false;
      this.$("app").classList.add("sheet-open");
      this.renderSheet();
      this.renderCoach();
    }

    closeSheet() {
      this.sheet = null;
      this.$("sheet").hidden = true;
      this.$("app").classList.remove("sheet-open");
      this.renderCoach();
    }

    renderSheet(relayout) {
      const sh = this.sheet;
      if (!sh) return;
      const save = this.game.save;
      const head = V.sheetHead(save, sh);
      this.$("sheetTitle").textContent = this.say(head.title);
      fill(
        this.$("sheetMeta"),
        ...(head.wallet
          ? [
              this.pill("coin", "var(--gold)", head.wallet.coins),
              this.pill("pearl", "var(--pearl)", head.wallet.pearls),
            ]
          : []),
      );
      fill(
        this.$("sheetTabs"),
        ...head.tabs.map((tab) =>
          this.button(
            { class: cls("tab", tab.on && "on"), "data-ui": "tab", "data-arg": tab.tab },
            tab.label,
          ),
        ),
      );
      const body = this.$("sheetBody");
      body.replaceChildren();
      // Measured with the body empty: the room the items get.
      const measure = (itemH, minW) =>
        V.sheetLayout(body.clientWidth, body.clientHeight, itemH, minW);
      const view = V.sheetBody(save, sh, measure, this.game.now());
      if (view.page != null) sh.page = view.page;
      fill(body, ...this.sheetContent(view));
      body.style.gridTemplateColumns = view.cols ? `repeat(${view.cols}, 1fr)` : "";
      body.style.gridAutoRows = view.rowH ? `${view.rowH}px` : "";
      const pager = V.pager(sh.page, view.pages);
      fill(
        this.$("sheetFoot"),
        ...this.footParts(view.foot),
        ...(pager
          ? [
              h(
                "div",
                { class: "pager" },
                this.pagerButton("-1", !pager.prev, "left"),
                pager.label,
                this.pagerButton("1", !pager.next, "right"),
              ),
            ]
          : []),
      );
      // The grid is sized from the space left by the footer; if the new footer is taller than
      // the old one, lay out once more so items never slide under it.
      if (!relayout && body.scrollHeight > body.clientHeight + 2) this.renderSheet(true);
    }

    pill(currency, color, amount) {
      return h(
        "span",
        { class: "pill" },
        icon(currency),
        h("span", { style: `color:${color}` }, amount),
      );
    }

    pagerButton(step, disabled, arrow) {
      return h(
        "button",
        { type: "button", class: "icon-btn", "data-ui": "page", "data-arg": step, disabled },
        icon(arrow),
      );
    }

    sheetContent(view) {
      if (view.grid)
        return view.grid.items.map((item) =>
          item.variants
            ? this.dexItem(item, view.grid.imageSize)
            : this.shopItem(item, view.grid.imageSize),
        );
      if (view.rows) return view.rows.map((row) => this.listRow(row));
      if (view.tiles)
        return [
          h(
            "div",
            { class: "tile-grid" },
            view.tiles.map((tile) =>
              h(
                "button",
                {
                  type: "button",
                  class: "tile",
                  "data-ui": "go",
                  "data-arg": tile.go,
                  "data-tab": tile.tab,
                },
                icon(tile.icon),
                h("span", {}, this.say(tile.label), h("small", {}, this.text(tile.sub))),
              ),
            ),
          ),
        ];
      const help = view.help;
      return [
        h(
          "div",
          { class: "help-page" },
          h("h3", {}, this.say(help.title)),
          h("p", {}, this.say(help.text)),
          help.reset
            ? [
                h(
                  "div",
                  { class: "row" },
                  h(
                    "button",
                    {
                      type: "button",
                      class: "btn danger",
                      "data-ui": "action",
                      "data-arg": "reset",
                    },
                    icon("reset"),
                    this.t("resetGame"),
                  ),
                ),
              ]
            : [],
        ),
      ];
    }

    shopItem(item, size) {
      return h(
        "button",
        {
          type: "button",
          class: cls("card-item", item.sel && "sel", item.lock != null && "locked"),
          "data-ui": "sel",
          "data-arg": item.id,
        },
        item.owned ? [h("span", { class: "owned" }, item.owned)] : [],
        item.lock != null ? [h("span", { class: "lock" }, icon("lock"), String(item.lock))] : [],
        h("img", { alt: "", src: picture(item.image), style: `max-height:${size}px` }),
        h("span", { class: "name" }, this.text(item.name)),
        h(
          "span",
          { class: cls("price", !item.price.affordable && "no") },
          icon(item.price.currency),
          item.price.amount,
        ),
      );
    }

    dexItem(item, size) {
      return h(
        "button",
        {
          type: "button",
          class: cls("card-item", item.sel && "sel"),
          "data-ui": "sel",
          "data-arg": item.id,
        },
        h("img", { alt: "", src: picture(item.image), style: `max-height:${size}px` }),
        h("span", { class: "name" }, this.text(item.name)),
        h(
          "span",
          { class: "vdots" },
          item.variants.map((found, v) => h("i", { class: cls(found && "on", v && "rare") })),
        ),
      );
    }

    listRow(row) {
      return h(
        "div",
        { class: cls("list-row", row.done && "done") },
        row.swatch ? [h("div", { class: "tank-swatch", style: `background:${row.swatch}` })] : [],
        row.icon ? [icon(row.icon)] : [],
        h(
          "div",
          { class: "grow" },
          h("div", { class: "title" }, this.text(row.title)),
          row.bar != null
            ? [h("div", { class: "bar" }, h("i", { style: `width:${row.bar}%` }))]
            : [],
          row.sub ? [h("div", { class: "sub" }, this.text(row.sub))] : [],
          row.pips
            ? [
                h(
                  "div",
                  { class: "pips" },
                  row.pips.map((on) => h("i", { class: cls(on && "on") })),
                ),
              ]
            : [],
        ),
        this.rowEnd(row.end),
      );
    }

    rowEnd(end) {
      if (end.check) return icon("check");
      if (end.tag) return h("span", { class: "tag" }, this.text(end.tag));
      if (end.reward)
        return h(
          "span",
          {
            class: "price",
            style: `color:var(${end.reward.currency === "pearl" ? "--pearl" : "--gold"})`,
          },
          icon(end.reward.currency),
          String(end.reward.amount),
        );
      return this.actionButton(end.button);
    }

    actionButton(b) {
      return this.button(
        {
          class: cls("btn", b.tone),
          style: "flex:none",
          "data-ui": "action",
          "data-arg": b.action,
          disabled: Boolean(b.disabled),
        },
        b.content,
      );
    }

    footParts(foot) {
      if (!foot) return [];
      const parts = [];
      if (foot.pictures)
        parts.push(
          h(
            "div",
            { style: "display:flex;gap:2px" },
            foot.pictures.map((p) =>
              h("img", { alt: "", src: picture(p), style: `width:${foot.pictureWidth}px` }),
            ),
          ),
        );
      const info = foot.info;
      parts.push(
        h(
          "div",
          { class: "foot-info" },
          info.icon ? [icon(info.icon), " "] : [],
          info.title
            ? [
                h("b", {}, this.text(info.title)),
                info.count != null ? [" ", h("span", { class: "muted" }, `(${info.count})`)] : [],
                h("br", {}),
              ]
            : [],
          h("span", { class: "muted" }, this.text(info.sub)),
        ),
      );
      if (foot.button) parts.push(this.actionButton(foot.button));
      return parts;
    }

    sheetAction(arg, el) {
      const [kind, id] = arg.split(":");
      const save = this.game.save;
      const tank = save.active;
      if (kind === "buyFish") {
        const r = this.game.do({ type: "buyFish", tank, s: id });
        if (r.ok) {
          this.toast(this.t("welcomeFish", { name: V.fishName(r.result.fish) }), "gold");
          this.closeSheet();
        }
      } else if (kind === "buyEgg") {
        const r = this.game.do({ type: "buyEgg", tank, kind: id });
        if (r.ok) {
          this.toast(this.t("eggBought"), "gold");
          this.closeSheet();
        }
      } else if (kind === "buyDecor") {
        const block = E.decorBlock(save, save.tanks[tank], id);
        if (block) return this.showError(block, C.DECOR[id].level);
        this.closeSheet();
        this.setMode("place", { decor: id, d: id, ...V.placeRow(id) });
      } else if (kind === "buyFood") {
        const r = this.game.do({ type: "buyFood", food: id });
        if (r.ok) this.renderSheet();
      } else if (kind === "upgrade") {
        const r = this.game.do({ type: "upgrade", tank, kind: id });
        if (r.ok) {
          this.toast(this.t("upgraded", { name: this.t(`upgrade.${id}`) }), "gold");
          this.renderSheet();
        }
      } else if (kind === "visit") {
        this.game.do({ type: "setTank", tank: id });
        this.closeSheet();
      } else if (kind === "unlock") {
        const r = this.game.do({ type: "unlockTank", tank: id });
        if (r.ok) this.closeSheet();
      } else if (kind === "reset") {
        if (!this.confirmed(el, "reset")) return;
        this.closeSheet();
        this.game.reset();
      }
    }

    // ── Feedback ─────────────────────────────────────────────────────

    toast(msg, kind, life) {
      const box = this.$("toasts");
      const el = document.createElement("div");
      el.className = `toast ${kind || ""}`;
      el.style.setProperty("--life", `${life || 2.4}s`);
      el.textContent = msg;
      box.appendChild(el);
      while (box.children.length > 2) box.firstChild?.remove();
      setTimeout(() => el.remove(), (life || 2.4) * 1000 + 450);
    }

    banner(big, small) {
      const el = this.$("banner");
      fill(
        el,
        h(
          "div",
          { class: "banner-box" },
          h("div", { class: "banner-big" }, this.say(big)),
          small ? [h("div", { class: "banner-small" }, this.say(small))] : [],
        ),
      );
      el.hidden = false;
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => {
        el.hidden = true;
      }, 2700);
    }

    showError(code, level) {
      this.toast(this.say(V.errorText(code, level)), "err");
    }

    // Turn engine events into toasts and banners.
    handleEvents(events) {
      // Step back to looking after a lesson so the coach can show the next one.
      if (events.some((e) => e.t === "tutorial") && (this.mode === "feed" || this.mode === "play"))
        this.setMode("look");
      for (const m of V.eventMessages(events, this.game.save)) {
        if (m.toast) this.toast(this.say(m.toast), m.tone, m.life);
        else this.banner(...m.banner);
      }
    }

    welcome(away, created) {
      const view = V.welcome(this.game.save, away, created);
      if (!view) return;
      const modal = this.$("modal");
      fill(
        modal,
        h(
          "div",
          { class: "modal-box" },
          h("h2", {}, this.say(view.title)),
          h("div", { class: "sub" }, this.say(view.sub)),
          view.lines.map((line) =>
            h("div", { class: "modal-line" }, icon(line.icon), h("span", {}, this.say(line.text))),
          ),
          h(
            "div",
            { class: "row" },
            this.button(
              { class: "btn primary", "data-ui": view.button.action },
              view.button.content,
            ),
          ),
        ),
      );
      modal.hidden = false;
    }
  }

  root.AquaUI = { UI };
})(typeof self !== "undefined" ? self : this);
