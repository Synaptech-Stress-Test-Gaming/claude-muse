/* panel/slot-status.js
   The link status of one player, as the two-player shell sees it:
     idle        never connected, or the user pressed Disconnect
     connecting  connecting and never connected yet
     live        connected and data in the last 2 s
     dropped     was connected, the user did not disconnect, and not live (includes "Lost signal, retrying")
   Pure. UMD: window.SlotStatus / module.exports. Tested by panel/slot-status.test.js. */
"use strict";
(function (root) {
  const LIVE_MS = 2000;
  function slotStatus(o) {
    o = o || {};
    if (o.userDisconnected) return "idle";
    if (o.connected && o.msSinceData != null && o.msSinceData < LIVE_MS) return "live";
    if (o.everConnected) return "dropped";
    if (o.connecting || o.connected) return "connecting";
    return "idle";
  }
  const API = { slotStatus, LIVE_MS };
  root.SlotStatus = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
