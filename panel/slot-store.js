/* panel/slot-store.js
   Per-player storage keys and the "which known Muse may this player reconnect" rule for the two-player shell (muse-shell.html).
   Loaded BEFORE panel/core.js. In the browser it defines three globals: SLOT (1 or 2), EMBED (true inside the shell), slotKey(key).
   Slot 1 keeps every key unchanged (Player 1 = today's panel, no migration); slot 2 appends ".p2".
   Shared, never suffixed: muse2panel.look, muse2panel.p2, museengine.profiles.v1.
   UMD: window.SlotStore / module.exports. Tested by panel/slot-store.test.js. */
"use strict";
(function (root) {
  const PER_SLOT = ["muse2panel.device", "muse2panel.engine", "muse2panel.focusmode", "muse2panel.baselines", "muse2panel.baselines.cyton",
    "muse2panel.cytonLink", "muse2panel.cytonIp", "muse2panel.motcal", "muse2panel.arousalbase", "muse2panel.museId"];
  const SHARED = ["muse2panel.look", "muse2panel.p2", "museengine.profiles.v1"];
  function slotKey(key, slot) { return slot === 2 ? key + ".p2" : key; }
  /* known: BluetoothDevice-like objects {id, name}. preferId: this slot's remembered headband. excludeIds: the other player's.
     Slot 1 falls back to the first Muse that is not excluded (today's behaviour); slot 2 never guesses: its headband is chosen once with a click. */
  function pickKnownMuse(known, preferId, excludeIds, slot) {
    const ex = new Set((excludeIds || []).filter(Boolean)), muse = (known || []).filter(d => d && /muse/i.test(d.name || "") && !ex.has(d.id));
    if (preferId) { const p = muse.find(d => d.id === preferId); if (p) return p; }
    if (slot === 2) return null;
    return muse[0] || null;
  }
  const API = { slotKey, pickKnownMuse, PER_SLOT, SHARED };
  root.SlotStore = API;
  if (typeof window !== "undefined" && typeof location !== "undefined") {
    let slot = 1, embed = false;
    try { const q = new URLSearchParams(location.search); embed = q.get("embed") === "1"; slot = embed && q.get("slot") === "2" ? 2 : 1; } catch (e) {}
    root.SLOT = slot; root.EMBED = embed;
    root.pbErrors = [];   // page errors from here on, read by the shell self-test
    root.addEventListener("error", e => { root.pbErrors.push(String(e.message || e)); });
    root.slotKey = (key, s) => slotKey(key, s == null ? root.SLOT : s);
  }
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
