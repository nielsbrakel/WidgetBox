/*
 * Aquarium widget entry point: wires Homey, the engine, the scene and the UI together.
 *
 * Actions are applied to a local copy of the save immediately (so taps feel instant) and handed
 * to sync.js, which sends them to the widget API in batches and hands back every server answer;
 * what a tap does and what the settings mean is decided in controls.js.
 */
((root) => {
  "use strict";

  const E = root.AquaEngine;
  const C = root.AquaControls;
  const REFRESH_MS = 5 * 60 * 1000;

  class Game {
    constructor(homey) {
      this.homey = homey;
      this.widgetId = "default";
      this.settings = C.readSettings({});
      this.save = null;
      this.offset = 0;
      this.lastInput = Date.now();
      this.lastSync = 0;
      this.sync = root.AquaSync.createSync({
        request: (method, body) => this.api(method, body),
        adopt: (res) => this.applyServer(res),
        apply: E.apply,
      });
    }

    now() {
      return Date.now() + this.offset;
    }

    async api(method, body) {
      const t0 = Date.now();
      const res = await this.homey.api(
        method,
        `/?widgetId=${encodeURIComponent(this.widgetId)}`,
        body,
      );
      if (res && typeof res === "object") res.t0 = t0;
      return res;
    }

    async init() {
      try {
        const id = await this.homey.getWidgetInstanceId();
        if (id) this.widgetId = id;
      } catch (_) {
        // Older Homey versions and the sandbox may not expose an instance id.
      }
      try {
        this.settings = C.readSettings(await this.homey.getSettings());
      } catch (_) {
        // Defaults stay.
      }
      try {
        this.homey.ready();
      } catch (_) {
        // Not fatal: Homey shows the widget anyway once loaded.
      }

      const canvas = document.getElementById("tank");
      this.scene = new root.AquaScene(canvas, {
        onEat: (fish, food) => this.do({ type: "eat", tank: this.save.active, fish, food }),
        onWaste: (n) => this.do({ type: "waste", tank: this.save.active, n }),
        onPlay: (fish) => {
          const r = this.do({ type: "play", tank: this.save.active, fish });
          if (r.ok) this.ui.renderTray();
        },
      });
      this.scene.lightMode = this.settings.lightMode;
      this.scene.fps = C.frameRate(this.settings.battery, 0);
      this.ui = new root.AquaUI.UI(this);

      const res = await this.sync.load();
      this.scene.resize();
      this.ui.fitPixels(this.scene);
      this.applyServer(res);
      this.checkTimezone();
      document.getElementById("app").classList.remove("is-loading");
      this.ui.welcome(res.away, res.created);
      this.setupInput(canvas);
      this.scene.start();

      setInterval(() => this.tick(), 1000);
      setInterval(() => {
        if (!document.hidden) this.refreshFromServer();
      }, REFRESH_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) return;
        this.checkTimezone();
        if (Date.now() - this.lastSync > 30000) this.refreshFromServer();
      });
      // Rebuilding the backdrop and sprites is costly, so wait until resizing settles.
      let resizeTimer = null;
      const ro = new ResizeObserver(() => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          this.scene.resize();
          this.ui.fitPixels(this.scene);
          this.scene.sync(this.save, this.now(), this.save.active);
          if (this.ui.sheet) this.ui.renderSheet();
        }, 120);
      });
      ro.observe(document.getElementById("app"));
    }

    // The daily reset follows local midnight, which moves with daylight saving time.
    checkTimezone() {
      const tz = new Date().getTimezoneOffset();
      if (this.save && this.save.tz !== tz) this.do({ type: "setTz", tz });
    }

    applyServer(res) {
      if (!res?.save) return;
      this.offset = root.AquaSync.serverOffset(res, Date.now());
      const save = res.save;
      // Replay actions the server has not seen yet so local progress is not lost.
      this.sync.replay(save, this.now());
      this.save = save;
      this.lastSync = Date.now();
      this.scene.sync(save, this.now(), save.active);
      this.ui.refresh();
      if (this.ui.sheet) this.ui.renderSheet();
    }

    refreshFromServer() {
      return this.sync.refresh();
    }

    /*
     * Apply an action locally and queue it for the server.
     * Returns the engine result so the UI can react immediately.
     */
    do(action, quiet) {
      const r = E.apply(this.save, action, this.now());
      if (r.ok) this.sync.push(action);
      else if (C.showsError(r.error, quiet)) this.ui.showError(r.error);
      this.ui.handleEvents(r.ev);
      this.scene.sync(this.save, this.now(), this.save.active);
      this.ui.refresh();
      if (this.ui.sheet && r.ok) this.ui.renderSheet();
      return r;
    }

    async reset() {
      try {
        const res = await this.sync.reset();
        this.scene.tankId = null;
        this.applyServer(res);
        this.ui.welcome(null, true);
      } catch (_) {
        this.ui.toast(this.ui.t("err.offline"), "err");
      }
    }

    // One tap from the welcome-back card gathers every coin in the tank.
    collectAll() {
      const scene = this.scene;
      const target = this.pillTarget();
      const spots = scene.drops.map((d) => scene.dropPos(d));
      const r = this.do({ type: "collect", tank: this.save.active });
      if (!r.ok || !r.result.coins) return;
      for (const p of spots) scene.coinFly(p.x, p.y, target.x, target.y, 1);
      this.ui.toast(`+${r.result.coins}`, "gold");
    }

    tick() {
      if (!this.save || document.hidden) return;
      const ev = [];
      E.simulate(this.save, this.now(), ev);
      if (ev.length) this.ui.handleEvents(ev);
      this.scene.sync(this.save, this.now(), this.save.active);
      this.ui.refresh();
      const fps = C.frameRate(this.settings.battery, Date.now() - this.lastInput);
      if (this.scene.fps !== fps) this.scene.fps = fps;
    }

    interacted() {
      this.lastInput = Date.now();
      const fps = C.frameRate(this.settings.battery, 0);
      if (this.scene.fps !== fps) this.scene.fps = fps;
    }

    // ── Input: taps only ─────────────────────────────────────────────

    setupInput(canvas) {
      const press = (e) => ({ x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId });
      let down = null;
      canvas.addEventListener("pointerdown", (e) => {
        down = press(e);
      });
      canvas.addEventListener("pointercancel", () => {
        down = null;
      });
      canvas.addEventListener("pointerup", (e) => {
        const d = down;
        down = null;
        if (!C.isTap(d, press(e))) return;
        const rect = canvas.getBoundingClientRect();
        this.tap(e.clientX - rect.left, e.clientY - rect.top);
      });
    }

    pillTarget() {
      const pill = document.getElementById("coinPill").getBoundingClientRect();
      const rect = document.getElementById("tank").getBoundingClientRect();
      return { x: pill.left - rect.left + 14, y: pill.top - rect.top + pill.height / 2 };
    }

    tap(x, y) {
      this.interacted();
      const ui = this.ui;
      const scene = this.scene;
      const tank = this.save.active;
      if (ui.sheet) return;

      if (C.placing(ui.mode)) {
        const row = ui.place.row;
        const fx = C.placeX(x, scene.W);
        const r =
          ui.mode === "place"
            ? this.do({ type: "buyDecor", tank, d: ui.place.decor, x: fx, row })
            : this.do({ type: "moveDecor", tank, id: ui.place.id, x: fx, row });
        const p = scene.layerPoint(row, fx);
        if (r.ok) scene.sparkle(p.x, p.y, "#ffffff", 14);
        ui.setMode("look");
        return;
      }

      const hit = scene.hitTest(x, y);
      switch (C.tapAction(ui.mode, hit.type)) {
        case "collect": {
          // Coins lying close together come along with the one you tap.
          const near = C.coinsNear(scene.drops, hit, scene.W, (d) => scene.dropPos(d));
          const target = this.pillTarget();
          let total = 0;
          for (const d of near) {
            const p = scene.dropPos(d);
            const r = this.do({ type: "collect", tank, id: d.id });
            if (!r.ok) continue;
            total += r.result.coins;
            scene.coinFly(p.x, p.y, target.x, target.y, r.result.coins);
          }
          if (total) scene.floatText(hit.x, hit.y - 10, `+${total}`);
          break;
        }
        case "feed": {
          const r = this.do({ type: "drop", tank, food: ui.food });
          if (r.ok) scene.dropFood(x, ui.food);
          ui.lastMode = Date.now();
          ui.renderTray();
          break;
        }
        case "toy":
          scene.placeToy(x, y);
          ui.lastMode = Date.now();
          break;
        case "hatch": {
          // A failed hatch opens the egg card, which already explains why.
          const r = this.do({ type: "hatch", tank, id: hit.id }, true);
          if (r.ok) {
            scene.sparkle(hit.x, hit.y, "#fff2b0", 16);
            ui.toast(ui.t("hatched", { n: r.result.born.length }), "gold");
          } else ui.showCard("egg", hit.id, hit.x);
          break;
        }
        case "scrub": {
          const r = this.do({ type: "scrub", tank, id: hit.id });
          if (r.ok) {
            scene.scrubFx(hit.x, hit.y);
            if (r.result.coins) {
              scene.floatText(hit.x, hit.y - 8, `+${r.result.coins}`);
              const target = this.pillTarget();
              scene.coinFly(hit.x, hit.y, target.x, target.y, r.result.coins);
            }
          }
          break;
        }
        case "vacuum": {
          const r = this.do({ type: "vacuum", tank, id: hit.id });
          if (r.ok) {
            scene.vacuumFx(hit.x, hit.y);
            scene.floatText(hit.x, hit.y - 8, `+${r.result.coins}`);
          }
          break;
        }
        case "fish":
          ui.showCard("fish", hit.id, hit.x);
          scene.hearts(hit.id);
          break;
        case "decor":
          ui.showCard("decor", hit.id, hit.x);
          break;
        default:
          ui.hideCard();
          scene.ripple(x, y, "#ffffff");
      }
    }
  }

  async function onHomeyReady(homey) {
    if (homey) root.Homey = homey;
    const game = new Game(root.Homey);
    root.__aquarium = game;
    try {
      await game.init();
    } catch (err) {
      const loading = document.getElementById("loading");
      if (loading) {
        const message = document.createElement("div");
        message.style.cssText = "padding:16px;text-align:center;font-weight:700";
        message.textContent = game.ui?.t("err.load") || "Could not load the aquarium.";
        loading.replaceChildren(message);
      }
      console.error(err);
    }
  }

  root.onHomeyReady = onHomeyReady;
  root.AquaGame = Game;
})(typeof self !== "undefined" ? self : this);
