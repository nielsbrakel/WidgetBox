/*
 * Aquarium save sync: how the widget keeps its local save and the Homey's in step.
 *
 * main.js applies an action to the local save at once (so taps feel instant) and pushes it
 * here. Queued actions go to the widget API in batches; a retry resends the same batch id, so
 * the server never applies a batch twice. Every answer replaces the local save, and the actions
 * not yet sent are replayed on top of it, so the server stays the source of truth. Answers that
 * started before a newer local change (a generation) or before a reset (an epoch) are stale and
 * dropped. The DOM, the scene and the engine stay in main.js (docs/decisions.md D-031).
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AquaSync = factory();
})(typeof self !== "undefined" ? self : this, () => {
  "use strict";

  // The server refuses a batch with more actions than this (server.js MAX_ACTIONS).
  const MAX_ACTIONS = 50;
  // Taps that come within this many milliseconds of each other share one batch.
  const FLUSH_DELAY = 400;
  // After this many failed batches in a row the server is refusing them: stop retrying.
  const MAX_FAILURES = 8;
  // The first load waits 1.5 s, then 3 s, between its tries.
  const LOAD_TRIES = 3;
  const LOAD_WAIT = 1500;

  /** @param {number} failures */
  const backoff = (failures) => Math.min(30000, 1000 * 2 ** failures);

  const newBatchId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

  /**
   * The server clock minus the local one, taking the server's time as of halfway through the
   * request.
   * @param {{ now: number, t0?: number }} res  the answer; t0 is when the request started
   * @param {number} receivedAt  local time the answer arrived
   */
  const serverOffset = (res, receivedAt) => {
    const mid = res.t0 ? (res.t0 + receivedAt) / 2 : receivedAt;
    return res.now - mid;
  };

  /**
   * @typedef {{ type: string } & Record<string, unknown>} Action
   * @typedef {{
   *   request: (method: string, body?: object) => Promise<any>,
   *   adopt: (res: any) => void,
   *   apply?: (save: any, action: Action, now: number) => unknown,
   *   newBatchId?: () => string,
   * }} SyncOptions
   */

  /**
   * @param {SyncOptions} options  request: calls the widget API; adopt: takes a server answer
   *   (it calls replay); apply: the engine's apply, for replay
   */
  const createSync = ({ request, adopt, apply = () => {}, newBatchId: makeId = newBatchId }) => {
    /** @type {Action[]} */
    let queue = [];
    let sending = false;
    let failures = 0;
    // Bumped by every local change and every reset; see the file comment.
    let gen = 0;
    let epoch = 0;
    /** @type {{ id: string, actions: Action[] } | null} */
    let inflight = null;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;

    /** @param {number} [delay] */
    const schedule = (delay) => {
      clearTimeout(timer);
      timer = setTimeout(flush, delay ?? FLUSH_DELAY);
    };

    const refresh = async () => {
      if (sending || queue.length) return;
      const started = gen;
      try {
        const res = await request("GET");
        if (started === gen && !sending && !queue.length) adopt(res);
      } catch (_) {
        // Offline: keep playing locally; the next action retries.
      }
    };

    async function flush() {
      if (sending || !queue.length) return;
      sending = true;
      const started = epoch;
      if (!inflight) inflight = { id: makeId(), actions: queue.slice(0, MAX_ACTIONS) };
      const batch = inflight;
      try {
        const res = await request("POST", { batch: batch.id, actions: batch.actions });
        sending = false;
        // After a reset the answer belongs to the old game; actions of the new one go next.
        if (started === epoch) {
          inflight = null;
          queue = queue.filter((a) => !batch.actions.includes(a));
          failures = 0;
          gen += 1;
          adopt(res);
        }
      } catch (_) {
        sending = false;
        if (started === epoch) {
          failures += 1;
          if (failures >= MAX_FAILURES) {
            // The server keeps refusing: drop the local changes and resync rather than jam.
            inflight = null;
            queue = [];
            failures = 0;
            refresh();
            return;
          }
          schedule(backoff(failures));
          return;
        }
      }
      // Actions taken while the batch was out were not sent: their flush found it in flight.
      if (queue.length) schedule();
    }

    return {
      /** Queues an action that was applied locally. @param {Action} action */
      push(action) {
        gen += 1;
        queue.push(action);
        schedule();
      },
      flush,
      refresh,
      /** The actions not yet accepted by the server. */
      pending: () => queue.slice(),
      /** Applies the actions the server has not seen yet to its save. */
      replay(/** @type {any} */ save, /** @type {number} */ now) {
        for (const a of queue) apply(save, a, now);
      },
      /** Loads the save, trying again on failure; throws the last error. */
      async load() {
        for (let attempt = 1; ; attempt++) {
          try {
            return await request("GET");
          } catch (err) {
            if (attempt >= LOAD_TRIES) throw err;
            await new Promise((r) => setTimeout(r, LOAD_WAIT * attempt));
          }
        }
      },
      /** Forgets every local change and starts a new game; returns the server's answer. */
      reset() {
        queue = [];
        inflight = null;
        epoch += 1;
        gen += 1;
        // A send still scheduled finds the queue empty, so it needs no cancelling.
        return request("POST", { reset: true });
      },
    };
  };

  return { MAX_ACTIONS, backoff, createSync, newBatchId, serverOffset };
});
