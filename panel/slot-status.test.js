/* Tests for panel/slot-status.js (every transition). Run: node panel/slot-status.test.js */
"use strict";
const { slotStatus } = require("./slot-status.js");
let fails = 0;
function ok(c, msg) { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) fails++; }
const st = o => slotStatus(Object.assign({ connected: false, connecting: false, everConnected: false, userDisconnected: false, msSinceData: null }, o));
ok(st({}) === "idle", "fresh page: idle");
ok(slotStatus() === "idle", "no input: idle");
ok(st({ connecting: true }) === "connecting", "connecting for the first time");
ok(st({ connected: true, msSinceData: null }) === "connecting", "connected but no data yet: connecting");
ok(st({ connected: true, everConnected: true, msSinceData: 100 }) === "live", "connected with fresh data: live");
ok(st({ connected: true, everConnected: true, msSinceData: 1999 }) === "live", "1.999 s since data: still live");
ok(st({ connected: true, everConnected: true, msSinceData: 2000 }) === "dropped", "2 s without data while 'connected': dropped");
ok(st({ connecting: true, everConnected: true, msSinceData: 5000 }) === "dropped", "lost signal, retrying: dropped (not connecting)");
ok(st({ everConnected: true, msSinceData: 9000 }) === "dropped", "Bluetooth drop: dropped");
ok(st({ everConnected: true, userDisconnected: true }) === "idle", "user pressed Disconnect: idle");
ok(st({ connected: true, everConnected: true, userDisconnected: true, msSinceData: 10 }) === "idle", "user disconnect wins over stale flags");
// a sequence: idle -> connecting -> live -> dropped (while recording) -> live -> idle
const seq = [st({}), st({ connecting: true }), st({ connected: true, everConnected: true, msSinceData: 50 }),
  st({ connecting: true, everConnected: true, msSinceData: 3000, recording: true }), st({ connected: true, everConnected: true, msSinceData: 40 }),
  st({ everConnected: true, userDisconnected: true })];
ok(JSON.stringify(seq) === JSON.stringify(["idle", "connecting", "live", "dropped", "live", "idle"]), "sequence idle, connecting, live, dropped (while recording), live, idle: " + seq.join(","));
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
