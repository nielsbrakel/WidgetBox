import { expect, test } from "@playwright/test";
import { AquariumPage } from "../pages/AquariumPage";

test.describe("Aquarium widget", () => {
  let aq: AquariumPage;

  test.beforeEach(async ({ page }) => {
    aq = new AquariumPage(page);
  });

  // Like the widget contract for the other widgets: no translation key the test reached is missing.
  test.afterEach(async () => {
    expect(await aq.missingTranslations(), "missing translations").toEqual([]);
  });

  test("loads a fresh tank with the welcome card and the first lesson", {
    tag: ["@REQ-AQ-001"],
  }, async () => {
    await aq.open();
    await expect(aq.canvas).toBeVisible();
    await expect(aq.coins).toHaveText("40");
    await expect(aq.modal).toBeVisible();
    await aq.closeWelcome();
    await expect(aq.iframe.locator("#coach")).toBeVisible();
    await expect(aq.canvas).toHaveCSS("touch-action", "pan-y");
  });

  test("plays the tutorial with taps only", { tag: ["@REQ-AQ-001", "@REQ-PLAT-016"] }, async () => {
    await aq.open();
    await aq.closeWelcome();

    await aq.tapThing("drop");
    await expect.poll(() => aq.state((g) => g.save.tut)).toBe(1);

    await aq.dock("feed").click();
    await expect(aq.tray).toBeVisible();
    await aq.tapWater(0.2);
    await aq.tapWater(0.2);
    await expect.poll(() => aq.state((g) => g.save.tut), { timeout: 15000 }).toBe(2);

    // Chores stay tappable while the feeding tray is open.
    await aq.tapThing("algae");
    await expect.poll(() => aq.state((g) => g.save.tut)).toBe(3);

    await aq.dock("shop").click();
    await aq.ui("tab", "decor").click();
    await aq.ui("sel", "anubias").click();
    await aq.ui("action", "buyDecor:anubias").click();
    await expect(aq.sheet).toBeHidden();
    // Small pieces start in the foreground; a tap on the sand places it there.
    await aq.tapThing("layer", { row: "front", x: 0.2 });
    await expect
      .poll(() =>
        aq.state((g) =>
          g.save.tanks.pond.decor.map((d: { d: string; row: string }) => `${d.d}:${d.row}`),
        ),
      )
      .toContain("anubias:front");

    await aq.dock("shop").click();
    await aq.ui("sel", "guppy").click();
    await aq.ui("action", "buyFish:guppy").click();
    await expect.poll(() => aq.state((g) => g.save.tanks.pond.fish.length)).toBe(3);
    await expect.poll(() => aq.state((g) => g.save.daily.goals.length)).toBe(3);
  });

  test("shows the coins already in the tank lying on the sand when it opens", async ({ page }) => {
    // A stopped clock: the tank gets no animation frame, so this is the first picture.
    await page.clock.install({ time: new Date("2026-10-02T10:00:00") });
    await page.clock.pauseAt(new Date("2026-10-02T10:00:01"));
    await aq.open();
    const landed = await aq.state((g) =>
      g.scene.drops.map((d: unknown) => g.scene.dropPos(d).y > g.scene.sandY),
    );
    expect(landed.length).toBeGreaterThanOrEqual(1);
    expect(landed.every(Boolean)).toBe(true);
  });

  test("stops blinking and bobbing when the system asks for reduced motion", {
    tag: ["@REQ-PLAT-009"],
  }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await aq.open();
    await aq.closeWelcome();
    await expect(aq.iframe.locator("#goalDot")).toBeVisible();
    // An endless animation that only got shorter would flicker faster instead of stopping.
    await expect(aq.iframe.locator("#goalDot")).toHaveCSS("animation-iteration-count", "1");
  });

  test("sends queued taps to the widget api", { tag: ["@REQ-AQ-002"] }, async () => {
    await aq.open();
    await aq.closeWelcome();
    await aq.tapThing("drop");
    await expect.poll(() => aq.state((g) => g.sync.pending().length)).toBe(0);
    const stored = await aq
      .frame()
      .evaluate(() => JSON.parse(localStorage.getItem("aquarium2_sandbox") || "{}"));
    expect(stored.save.tut).toBe(1);
  });

  test("opens the fish card and asks twice before selling", { tag: ["@REQ-AQ-006"] }, async () => {
    await aq.open("pond-day2");
    await aq.closeWelcome();
    const before = await aq.state((g) => g.save.tanks.pond.fish.length);
    await expect
      .poll(async () => {
        await aq.tapThing("fish");
        return aq.card.isVisible();
      })
      .toBe(true);
    const sell = aq.card.locator('[data-ui="cardAction"][data-arg^="sellFish"]');
    await sell.click();
    await expect(sell).toHaveClass(/confirm/);
    expect(await aq.state((g) => g.save.tanks.pond.fish.length)).toBe(before);
    await sell.click();
    await expect.poll(() => aq.state((g) => g.save.tanks.pond.fish.length)).toBe(before - 1);
  });

  test("pages through every sheet without raw translation keys", {
    tag: ["@REQ-AQ-005"],
  }, async () => {
    await aq.open("rich");
    await aq.closeWelcome();
    const sheets: Array<[string, string[]]> = [
      ["shop", ["fish", "decor", "food", "upgrades"]],
      ["journal", ["goals", "dex", "trophies"]],
    ];
    for (const [name, tabs] of sheets) {
      await (name === "shop" ? aq.dock("shop") : aq.iframe.locator("#levelBtn")).click();
      for (const tab of tabs) {
        await aq.ui("tab", tab).click();
        await expect(aq.sheet).not.toContainText("widgets.aquarium");
        const next = aq.ui("page", "1");
        if ((await next.count()) && (await next.isEnabled())) {
          await next.click();
          await expect(aq.sheet).not.toContainText("widgets.aquarium");
        }
      }
      await aq.ui("close").click();
      await expect(aq.sheet).toBeHidden();
    }
    await aq.dock("menu").click();
    await aq.ui("go", "help").click();
    await expect(aq.sheet).toContainText("1/");
    await aq.ui("page", "1").click();
    await expect(aq.sheet).toContainText("2/");
  });

  test("travels between tanks", { tag: ["@REQ-AQ-007"] }, async () => {
    await aq.open("rich");
    await aq.closeWelcome();
    await aq.dock("menu").click();
    await aq.ui("go", "tanks").click();
    await aq.ui("action", "visit:reef").click();
    await expect.poll(() => aq.state((g) => g.save.active)).toBe("reef");
  });

  test("points at ready eggs for a moment when their chip is tapped", async ({ page }) => {
    await aq.open("eggs");
    await aq.closeWelcome();
    // A controllable clock from here on: the flash's timer starts with the tap below.
    await page.clock.install();
    await aq.ui("chip", "eggs").click();
    await expect.poll(() => aq.state((g) => g.scene.pointer !== null)).toBe(true);
    await page.clock.runFor(2400);
    expect(await aq.state((g) => g.scene.pointer !== null)).toBe(true);
    // The flash ends on its own after 2.5 s.
    await page.clock.runFor(200);
    await expect.poll(() => aq.state((g) => g.scene.pointer)).toBeNull();
  });

  test("welcomes the player back after a long absence", { tag: ["@REQ-AQ-003"] }, async () => {
    await aq.open("neglected");
    await expect(aq.modal).toBeVisible();
    await expect(aq.modal).toContainText("3d");
    const coins = await aq.state((g) => g.save.coins);
    await aq.ui("collectAll").click();
    await expect(aq.modal).toBeHidden();
    await expect.poll(() => aq.state((g) => g.save.coins)).toBeGreaterThan(coins);
    await expect.poll(() => aq.state((g) => g.save.tanks.pond.algae.length)).toBeGreaterThan(3);
  });

  test("lets the moray eel leave and return to its cave", async () => {
    await aq.open("reef");
    await aq.closeWelcome();
    const eel = await aq.state((g) =>
      [...g.scene.agents.values()].some((a) => a.move === "eel" && a.home),
    );
    expect(eel).toBe(true);
    // The round trip takes about 28 s of scene time. A frame advances the scene by at most 50 ms,
    // so with frames starved (8 workers) the trip outlasted the test's timeout. The test steps
    // the scene's own clock instead (the loop stopped meanwhile), independent of the frame rate.
    const states = await aq.state((g) => {
      const scene = g.scene;
      const a = [...scene.agents.values()].find((x) => x.move === "eel");
      scene.stop();
      a.timer = 0.01;
      a.peek = 1;
      const seen = [a.state];
      for (let t = 0; t < 180 && !(seen.length > 1 && a.state === "home"); t += 0.05) {
        scene.step(0.05);
        if (seen[seen.length - 1] !== a.state) seen.push(a.state);
      }
      scene.start();
      return seen;
    });
    expect(states).toEqual(["home", "enter", "home"]);
  });
});
