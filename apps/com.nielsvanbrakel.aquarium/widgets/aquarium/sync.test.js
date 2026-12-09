import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const S = require("./public/sync.js");
// Loaded here, not inside a test, so that mutation testing counts its top-level code as loading.
const server = require("./public/server.js");

/** A widget API whose answers the test hands out one by one. */
const fakeApi = () => {
  const calls = [];
  const request = vi.fn(
    (method, body) =>
      new Promise((resolve, reject) => {
        calls.push({ method, body, resolve, reject });
      }),
  );
  return { request, calls, last: () => calls.at(-1) };
};

const setup = (options = {}) => {
  const api = fakeApi();
  const adopted = [];
  const sync = S.createSync({
    request: api.request,
    adopt: (res) => adopted.push(res),
    newBatchId: (() => {
      let n = 0;
      return () => `b${++n}`;
    })(),
    ...options,
  });
  return { api, sync, adopted };
};

// Lets the awaited answer of a request run its continuation.
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("REQ-AQ-002 sending actions in batches", () => {
  it("waits 400 ms after the last action, then sends everything queued as one batch", async () => {
    const { api, sync } = setup();
    sync.push({ type: "drop" });
    await vi.advanceTimersByTimeAsync(300);
    sync.push({ type: "scrub" });
    await vi.advanceTimersByTimeAsync(399);
    expect(api.request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(api.calls).toHaveLength(1);
    expect(api.last().method).toBe("POST");
    expect(api.last().body).toEqual({
      batch: "b1",
      actions: [{ type: "drop" }, { type: "scrub" }],
    });
  });

  it("sends at most the server's limit per batch and the rest in the next one", async () => {
    const { api, sync } = setup();
    const actions = Array.from({ length: S.MAX_ACTIONS + 3 }, (_, i) => ({ type: "drop", i }));
    for (const a of actions) sync.push(a);
    await vi.advanceTimersByTimeAsync(400);
    expect(api.last().body.actions).toEqual(actions.slice(0, S.MAX_ACTIONS));
    api.last().resolve({ save: {} });
    await settle();
    expect(sync.pending()).toEqual(actions.slice(S.MAX_ACTIONS));
    await vi.advanceTimersByTimeAsync(400);
    expect(api.calls).toHaveLength(2);
    expect(api.last().body).toEqual({ batch: "b2", actions: actions.slice(S.MAX_ACTIONS) });
  });

  it("uses the server's limit, and batch ids the server accepts", () => {
    expect(S.MAX_ACTIONS).toBe(server.MAX_ACTIONS);
    const store = new Map();
    const settings = { get: (k) => store.get(k), set: (k, v) => store.set(k, v), unset: () => {} };
    const body = { batch: S.newBatchId(), actions: [] };
    expect(() => server.doAction(settings, { widgetId: "w1" }, body, Date.now())).not.toThrow();
  });

  it("adopts the server's answer and keeps actions queued while the batch was in flight", async () => {
    const { api, sync, adopted } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    sync.push({ type: "b" });
    api.last().resolve({ save: { n: 1 } });
    await settle();
    expect(adopted).toEqual([{ save: { n: 1 } }]);
    expect(sync.pending()).toEqual([{ type: "b" }]);
    await vi.advanceTimersByTimeAsync(400);
    expect(api.last().body.actions).toEqual([{ type: "b" }]);
  });

  it("does not send a second batch while one is in flight", async () => {
    const { api, sync } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    sync.push({ type: "b" });
    await vi.advanceTimersByTimeAsync(400);
    expect(api.calls).toHaveLength(1);
    await sync.flush();
    expect(api.calls).toHaveLength(1);
  });

  it("sends nothing when nothing is queued", async () => {
    const { api, sync } = setup();
    await sync.flush();
    expect(api.request).not.toHaveBeenCalled();
  });

  it("makes a different batch id every time, from the clock and a random part", () => {
    const ids = new Set(Array.from({ length: 20 }, () => S.newBatchId()));
    expect(ids.size).toBe(20);
    for (const id of ids) expect(id).toMatch(/^[0-9a-z]{9,}$/);
    vi.setSystemTime(36 ** 8);
    expect(S.newBatchId()).toMatch(/^100000000[0-9a-z]{1,6}$/);
  });
});

describe("REQ-AQ-002 retrying a batch", () => {
  it("resends the same batch id and actions after a failure, so the server applies it once", async () => {
    const { api, sync } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    sync.push({ type: "b" });
    api.last().reject(new Error("offline"));
    await settle();
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.calls).toHaveLength(2);
    expect(api.last().body).toEqual({ batch: "b1", actions: [{ type: "a" }] });
  });

  it("backs off 2, 4, 8 and 16 s and then at most 30 s", async () => {
    const { api, sync } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    for (const wait of [2000, 4000, 8000, 16000, 30000, 30000, 30000]) {
      const before = api.calls.length;
      api.last().reject(new Error("offline"));
      await settle();
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(api.calls).toHaveLength(before);
      await vi.advanceTimersByTimeAsync(1);
      expect(api.calls).toHaveLength(before + 1);
    }
    expect(S.backoff(1)).toBe(2000);
    expect(S.backoff(5)).toBe(30000);
  });

  it("forgets the failures after a batch gets through", async () => {
    const { api, sync } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    api.last().reject(new Error("offline"));
    await settle();
    await vi.advanceTimersByTimeAsync(2000);
    api.last().resolve({ save: {} });
    await settle();
    sync.push({ type: "b" });
    await vi.advanceTimersByTimeAsync(400);
    api.last().reject(new Error("offline"));
    await settle();
    await vi.advanceTimersByTimeAsync(1999);
    expect(api.calls).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.calls).toHaveLength(4);
  });

  it("drops the local changes and reloads the save after the eighth failure in a row", async () => {
    const { api, sync, adopted } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    for (let i = 1; i < 8; i++) {
      api.last().reject(new Error("refused"));
      await settle();
      expect(sync.pending()).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(S.backoff(i));
    }
    api.last().reject(new Error("refused"));
    await settle();
    expect(sync.pending()).toEqual([]);
    expect(api.last().method).toBe("GET");
    api.last().resolve({ save: { fresh: true } });
    await settle();
    expect(adopted).toEqual([{ save: { fresh: true } }]);
    // The failures start over: the next action is sent with a new batch id.
    sync.push({ type: "b" });
    await vi.advanceTimersByTimeAsync(400);
    expect(api.last().body).toEqual({ batch: "b2", actions: [{ type: "b" }] });
    api.last().reject(new Error("refused"));
    await settle();
    expect(sync.pending()).toHaveLength(1);
  });

  it("does not resend a batch whose answer could not be adopted", async () => {
    const api = fakeApi();
    const adopt = vi.fn(() => {
      throw new Error("bad save");
    });
    const sync = S.createSync({ request: api.request, adopt });
    sync.push({ type: "a" });
    sync.push({ type: "b" });
    await vi.advanceTimersByTimeAsync(400);
    api.last().resolve({ save: {} });
    await settle();
    // The batch left the queue before the answer failed, so the retry is a new batch.
    expect(sync.pending()).toEqual([]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.calls).toHaveLength(1);
  });
});

describe("REQ-AQ-002 stale answers", () => {
  it("refreshes from the server only when nothing is queued or in flight", async () => {
    const { api, sync, adopted } = setup();
    sync.push({ type: "a" });
    await sync.refresh();
    expect(api.request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(400);
    await sync.refresh();
    expect(api.calls).toHaveLength(1);
    api.last().resolve({ save: {} });
    await settle();
    const done = sync.refresh();
    expect(api.last().method).toBe("GET");
    api.last().resolve({ save: { latest: true } });
    await done;
    expect(adopted.at(-1)).toEqual({ save: { latest: true } });
  });

  it("ignores a refresh answer when an action was taken meanwhile", async () => {
    const { api, sync, adopted } = setup();
    const done = sync.refresh();
    sync.push({ type: "a" });
    api.calls[0].resolve({ save: { old: true } });
    await done;
    expect(adopted).toEqual([]);
  });

  it("ignores a refresh answer that arrives after a batch went out and came back", async () => {
    const { api, sync, adopted } = setup();
    const done = sync.refresh();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    api.calls[1].resolve({ save: { batch: true } });
    await settle();
    api.calls[0].resolve({ save: { old: true } });
    await done;
    expect(adopted).toEqual([{ save: { batch: true } }]);
  });

  it("ignores a refresh answer that arrives while a batch is in flight", async () => {
    const { api, sync, adopted } = setup();
    // Same generation, but a batch is out: answered by an old save it would undo the batch.
    const done = sync.refresh();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    api.calls[0].resolve({ save: { old: true } });
    await done;
    expect(adopted).toEqual([]);
  });

  it("keeps playing when a refresh fails", async () => {
    const { api, sync, adopted } = setup();
    const done = sync.refresh();
    api.last().reject(new Error("offline"));
    await expect(done).resolves.toBeUndefined();
    expect(adopted).toEqual([]);
  });

  it("drops the answer to a batch sent before a reset, whether it succeeded or failed", async () => {
    const { api, sync, adopted } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    const reset = sync.reset();
    expect(api.last().method).toBe("POST");
    expect(api.last().body).toEqual({ reset: true });
    api.calls[0].resolve({ save: { beforeReset: true } });
    await settle();
    expect(adopted).toEqual([]);
    api.calls[1].resolve({ save: { reset: true } });
    await expect(reset).resolves.toEqual({ save: { reset: true } });

    sync.push({ type: "b" });
    await vi.advanceTimersByTimeAsync(400);
    const again = sync.reset();
    api.calls[2].reject(new Error("offline"));
    await settle();
    await vi.advanceTimersByTimeAsync(60000);
    expect(api.calls).toHaveLength(4);
    api.calls[3].resolve({ save: {} });
    await again;
  });

  it.each([
    ["succeeds", (call) => call.resolve({ save: { old: true } })],
    ["fails", (call) => call.reject(new Error("offline"))],
  ])("sends the new game's actions 400 ms after an old batch %s late", async (_, answer) => {
    const { api, sync, adopted } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    sync.reset();
    api.calls[1].resolve({ save: { reset: true } });
    // Taken while the old batch is still out: its flush finds a batch in flight.
    sync.push({ type: "b" });
    await vi.advanceTimersByTimeAsync(400);
    expect(api.calls).toHaveLength(2);
    answer(api.calls[0]);
    await settle();
    expect(adopted).toEqual([]);
    await vi.advanceTimersByTimeAsync(399);
    expect(api.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.calls).toHaveLength(3);
    expect(api.last().body).toEqual({ batch: "b2", actions: [{ type: "b" }] });
  });

  it("ignores a refresh answer from before a reset, even once the new game's batch is given up", async () => {
    const { api, sync, adopted } = setup();
    const stale = sync.refresh();
    sync.reset();
    api.calls[1].resolve({ save: { reset: true } });
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    for (let i = 1; i <= 8; i++) {
      api.last().reject(new Error("refused"));
      await settle();
      if (i < 8) await vi.advanceTimersByTimeAsync(S.backoff(i));
    }
    // The queue was dropped and a fresh load is out; now the old refresh answers.
    expect(sync.pending()).toEqual([]);
    api.calls[0].resolve({ save: { beforeReset: true } });
    await stale;
    expect(adopted).toEqual([]);
  });

  it("hands out a copy of the queue", () => {
    const { sync } = setup();
    sync.push({ type: "a" });
    sync.pending().push({ type: "b" });
    expect(sync.pending()).toEqual([{ type: "a" }]);
  });

  it("clears the queue and the pending send on a reset", async () => {
    const { api, sync } = setup();
    sync.push({ type: "a" });
    sync.reset();
    expect(sync.pending()).toEqual([]);
    await vi.advanceTimersByTimeAsync(400);
    expect(api.calls).toHaveLength(1);
    expect(api.calls[0].body).toEqual({ reset: true });
  });

  it("starts a fresh batch after a reset instead of resending the old one", async () => {
    const { api, sync } = setup();
    sync.push({ type: "a" });
    await vi.advanceTimersByTimeAsync(400);
    api.last().reject(new Error("offline"));
    await settle();
    sync.reset();
    api.last().resolve({ save: {} });
    await settle();
    sync.push({ type: "b" });
    await vi.advanceTimersByTimeAsync(400);
    expect(api.last().body).toEqual({ batch: "b2", actions: [{ type: "b" }] });
  });

  it("lets a reset's error reach the caller", async () => {
    const { api, sync } = setup();
    const reset = sync.reset();
    api.last().reject(new Error("offline"));
    await expect(reset).rejects.toThrow("offline");
  });
});

describe("REQ-AQ-002 replaying unsent actions", () => {
  it("applies every queued action, in order, to a save from the server", async () => {
    const apply = vi.fn((save, action, now) => save.log.push(`${action.type}@${now}`));
    const { api, sync } = setup({ apply });
    sync.push({ type: "a" });
    sync.push({ type: "b" });
    const save = { log: [] };
    sync.replay(save, 42);
    expect(save.log).toEqual(["a@42", "b@42"]);
    await vi.advanceTimersByTimeAsync(400);
    api.last().resolve({ save: {} });
    await settle();
    const later = { log: [] };
    sync.replay(later, 43);
    expect(later.log).toEqual([]);
  });
});

describe("REQ-AQ-002 loading the save", () => {
  it("tries three times, waiting 1.5 s and then 3 s, before it gives up", async () => {
    const { api, sync } = setup();
    const load = sync.load();
    const outcome = load.then(
      (res) => ({ res }),
      (err) => ({ err }),
    );
    api.last().reject(new Error("one"));
    await settle();
    await vi.advanceTimersByTimeAsync(1499);
    expect(api.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.calls).toHaveLength(2);
    api.last().reject(new Error("two"));
    await settle();
    await vi.advanceTimersByTimeAsync(2999);
    expect(api.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.calls).toHaveLength(3);
    api.last().reject(new Error("three"));
    expect((await outcome).err.message).toBe("three");
  });

  it("returns the first answer that comes", async () => {
    const { api, sync } = setup();
    const load = sync.load();
    api.last().reject(new Error("one"));
    await vi.advanceTimersByTimeAsync(1500);
    expect(api.last().method).toBe("GET");
    api.last().resolve({ save: { ok: true } });
    await expect(load).resolves.toEqual({ save: { ok: true } });
  });
});

describe("REQ-AQ-002 server clock", () => {
  it("takes the server's time as of halfway through the request", () => {
    expect(S.serverOffset({ now: 10_500, t0: 9_000 }, 11_000)).toBe(500);
  });

  it("takes the arrival time when the request's start is unknown", () => {
    expect(S.serverOffset({ now: 10_500 }, 11_000)).toBe(-500);
  });
});
