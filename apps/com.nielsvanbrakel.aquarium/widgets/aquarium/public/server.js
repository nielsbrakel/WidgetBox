/*
 * Aquarium request handling, shared by the Homey widget API (api.js) and the sandbox mock so
 * both persist saves the same way. `store` is anything with get(key), set(key, value) and
 * unset(key), such as homey.settings.
 *
 *  GET   catch up idle time; write back only when the save is new or something changed
 *  POST  { batch, actions: [...] } apply actions in order; a batch id seen before is not
 *        applied again, so a retry after a lost response can't double-buy
 *        { reset: true } start over
 *
 *  A request with a malformed widget id or body is refused before anything is read or stored.
 */
((root, factory) => {
  if (typeof module === "object" && module.exports)
    module.exports = factory(require("./engine.js"));
  else root.AquaServer = factory(root.AquaEngine);
})(typeof self !== "undefined" ? self : this, (E) => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded as a classic script, not a module
  "use strict";

  const MAX_ACTIONS = 50;
  const PERSIST_AFTER_HOURS = 0.5;
  const REMEMBER_BATCHES = 8;

  // Widget instance ids and batch ids are checked by pattern before anything is read or stored.
  const WIDGET_ID = /^[A-Za-z0-9_-]{1,64}$/;
  const BATCH_ID = /^[A-Za-z0-9_-]{1,32}$/;

  function keys(query) {
    const id = query?.widgetId;
    if (typeof id !== "string" || !WIDGET_ID.test(id))
      throw new Error("Invalid or missing widgetId");
    return { key: `aquarium2_${id}`, legacyKey: `aquarium_${id}`, backupKey: `aquarium2bad_${id}` };
  }

  /** The request a POST body asks for, with unknown fields dropped, or an error. */
  function parseBody(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    if ("reset" in body) {
      if (body.reset !== true) throw new Error("Invalid reset");
      return { reset: true };
    }
    if (!Array.isArray(body.actions)) throw new Error("Invalid actions");
    const batch = body.batch ?? null;
    if (batch !== null && (typeof batch !== "string" || !BATCH_ID.test(batch))) {
      throw new Error("Invalid batch");
    }
    return { batch, actions: body.actions.slice(0, MAX_ACTIONS) };
  }

  function load(store, query, now) {
    const { key, legacyKey, backupKey } = keys(query);
    const stored = store.get(key);
    if (stored) {
      try {
        return { key, save: E.migrate(stored, now) };
      } catch (_) {
        // A save the engine can't read is kept aside rather than lost, and play starts over.
        store.set(backupKey, stored);
      }
    }
    const save = E.createSave(now);
    // Players of the first version get a fresh tank plus a gift.
    if (store.get(legacyKey)) {
      save.coins += 250;
      save.pearls += 5;
    }
    if (stored || store.get(legacyKey)) store.unset(legacyKey);
    return { key, save, created: true };
  }

  function getState(store, query, now) {
    const { key, save, created } = load(store, query, now);
    const away = E.simulate(save, now);
    if (created || away.hours >= PERSIST_AFTER_HOURS || away.ev.length) store.set(key, save);
    return {
      save,
      now,
      away: {
        hours: away.hours,
        coins: away.coins,
        algae: away.algae,
        debris: away.debris,
        eggs: away.eggs,
      },
      created: !!created,
    };
  }

  function doAction(store, query, body, now) {
    keys(query);
    const request = parseBody(body);
    const { key, save } = load(store, query, now);
    if (request.reset) {
      const fresh = E.createSave(now);
      store.set(key, fresh);
      return { save: fresh, now, results: [] };
    }
    const { batch, actions } = request;
    if (batch && save.batches?.includes(batch)) return { save, now, results: [], duplicate: true };
    E.simulate(save, now);
    const results = actions.map((action) => {
      try {
        const r = E.apply(save, action, now);
        return r.ok ? { ok: true } : { ok: false, error: r.error };
      } catch (_) {
        // One bad action must not cost the player the rest of the batch.
        return { ok: false, error: "invalid" };
      }
    });
    if (batch) save.batches = [...(save.batches || []), batch].slice(-REMEMBER_BATCHES);
    store.set(key, save);
    return { save, now, results };
  }

  return { getState, doAction, MAX_ACTIONS };
});
