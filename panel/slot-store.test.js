/* Tests for panel/slot-store.js: per-player keys, the known-Muse pick, and a guard that every per-player localStorage key in the panel is wrapped.
   Run: node panel/slot-store.test.js */
"use strict";
const fs = require("fs"), path = require("path");
const S = require("./slot-store.js");
let fails = 0;
function ok(c, msg) { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) fails++; }
for (const k of S.PER_SLOT) {
  ok(S.slotKey(k, 1) === k, "slot 1 keeps " + k);
  ok(S.slotKey(k, 2) === k + ".p2", "slot 2 uses " + k + ".p2");
}
ok(S.slotKey("muse2panel.museId", 2) === "muse2panel.museId.p2", "the new museId key is per slot");
ok(S.PER_SLOT.length === 10, "ten per-player keys");
ok(!S.PER_SLOT.some(k => S.SHARED.includes(k)), "shared keys are never suffixed");
// pickKnownMuse
const A = { id: "A", name: "Muse-1234" }, B = { id: "B", name: "Muse-5678" }, X = { id: "X", name: "Keyboard" };
ok(S.pickKnownMuse([A, B], null, [], 1) === A, "slot 1, no preference: first Muse");
ok(S.pickKnownMuse([X, A, B], "B", [], 1) === B, "slot 1 prefers its remembered headband");
ok(S.pickKnownMuse([A, B], null, ["A"], 1) === B, "slot 1 skips the other player's headband");
ok(S.pickKnownMuse([A, B], "A", ["A"], 1) === B, "a remembered headband that is now excluded is not used");
ok(S.pickKnownMuse([A, B], null, ["A", "B"], 1) === null, "slot 1: nothing left -> null");
ok(S.pickKnownMuse([A, B], null, [], 2) === null, "slot 2 never guesses: chosen once with a click");
ok(S.pickKnownMuse([A, B], "B", ["A"], 2) === B, "slot 2 reconnects its remembered headband");
ok(S.pickKnownMuse([A, B], "B", ["B"], 2) === null, "slot 2: remembered headband is Player 1's -> null");
ok(S.pickKnownMuse([X], null, [], 1) === null, "non-Muse devices are ignored");
ok(S.pickKnownMuse(null, null, null, 1) === null, "no known devices -> null");
// guard: every quoted per-player key in the panel is wrapped in slotKey(...)
const ROOT = path.join(__dirname, ".."), files = [];
for (const f of fs.readdirSync(__dirname)) if (f.endsWith(".js") && !f.endsWith(".test.js") && f !== "slot-store.js") files.push(path.join("panel", f));
files.push("focus/focus-switch.js", "stress.js");
const bad = [];
for (const f of files) {
  const src = fs.readFileSync(path.join(ROOT, f), "utf8"), re = /(["'])(muse2panel\.[\w.]+)\1/g; let m;
  while ((m = re.exec(src))) {
    if (S.SHARED.includes(m[2])) continue;
    if (!S.PER_SLOT.includes(m[2])) { bad.push(f + ": unknown key " + m[2]); continue; }
    if (!/slotKey\(\s*$/.test(src.slice(Math.max(0, m.index - 12), m.index))) bad.push(f + ": " + m[2] + " not wrapped in slotKey()");
  }
}
ok(bad.length === 0, "guard: every per-player localStorage key in panel/, focus/focus-switch.js and stress.js is wrapped" + (bad.length ? " (" + bad.join("; ") + ")" : ""));
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
