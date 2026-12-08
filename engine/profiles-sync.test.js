/* Two profile-store instances on one storage (the two players of the two-player shell share museengine.profiles.v1).
   Every mutating method re-reads storage, applies the change and saves, so nothing is lost to last-write-wins.
   Run: node engine/profiles-sync.test.js */
"use strict";
const Pr = require("./profiles.js");
let fails = 0;
function ok(c, msg) { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) fails++; }
const mem = {}, storage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
const A = Pr.create({ storage }), B = Pr.create({ storage });
// session ids: 50 each, interleaved -> 100 unique
const ids = [];
for (let i = 0; i < 50; i++) { ids.push(A.nextSessionId()); ids.push(B.nextSessionId()); }
ok(new Set(ids).size === 100, "nextSessionId x50 on each instance, interleaved: 100 unique ids (" + new Set(ids).size + ")");
ok(JSON.parse(mem[Pr.KEY]).sessionCounter === 100, "the stored session counter is 100");
// guests: 5 each -> 10 distinct, counter 10
const gs = [];
for (let i = 0; i < 5; i++) { gs.push(A.newGuest().id); gs.push(B.newGuest().id); }
const stored = JSON.parse(mem[Pr.KEY]);
ok(new Set(gs).size === 10 && gs.every(id => stored.profiles[id]), "newGuest x5 on each: 10 distinct guests, all stored");
ok(stored.guestCounter === 10, "guest counter is 10 (" + stored.guestCounter + ")");
// commits: 20 each -> all 40 present
const owner = A.ensureOwner().id, sum = (st, k) => ({ id: st.nextSessionId(), profileId: owner, device: "muse", montage: "m", start: k, end: k + 1, cleanSec: 10, idState: "confirmed", merged: false, features: {} });
const cids = [];
for (let i = 0; i < 20; i++) { const a = sum(A, i), b = sum(B, 100 + i); A.commitSession(a); B.commitSession(b); cids.push(a.id, b.id); }
const after = JSON.parse(mem[Pr.KEY]).sessions.map(s => s.id);
ok(cids.every(id => after.includes(id)) && new Set(cids).size === 40, "commitSession of 20 different summaries on each: all 40 present");
// a rename on A, then a commit on B: the rename survives
A.rename(gs[0], "Sam");
B.commitSession(sum(B, 500));
ok(JSON.parse(mem[Pr.KEY]).profiles[gs[0]].label === "Sam", "a rename on A followed by a commit on B: the rename survives");
ok(B.getProfile(gs[0]).label === "Sam", "B sees the rename after its own write");
// a relabel on A of a session committed by B
const sb = sum(B, 900); B.commitSession(sb);
ok(A.relabelSession(sb.id, gs[1]) === gs[1], "A relabels a session committed by B");
const fin = JSON.parse(mem[Pr.KEY]), rec = fin.sessions.find(s => s.id === sb.id);
ok(rec && rec.profileId === gs[1] && rec.idState === "corrected", "the relabel is stored");
ok(fin.sessions.length === 42 && fin.profiles[gs[0]].label === "Sam" && fin.guestCounter === 10, "nothing else was lost (42 sessions, rename and counters kept)");
// reload() and the storage-event hook
let ext = 0; const C = Pr.create({ storage, onExternalChange: () => ext++ });
A.newGuest(); C.reload();
ok(C.data.guestCounter === 11 && ext === 1, "reload() reads the other instance's write and calls onExternalChange");
// identity options for Player 2: firstOwner false, excludeProfile
{ const Id = require("./identity.js");
  const m2 = {}, st2 = { getItem: k => (k in m2 ? m2[k] : null), setItem: (k, v) => { m2[k] = String(v); } };
  const p2 = Id.create({ device: "muse", store: Pr.create({ storage: st2 }), firstOwner: false }); p2.observe({ t: 0 });
  ok(p2.profile().id === null && !p2.profile().first, "firstOwner false: a first-ever store does not give Player 2 the owner profile");
  const p1 = Id.create({ device: "muse", store: Pr.create({ storage: st2 }) }); p1.observe({ t: 0 });
  ok(p1.profile().id === "p_owner" && p1.profile().first, "firstOwner default (Player 1): the first-ever session is the owner's, as before");
  const p3 = Id.create({ device: "muse", store: Pr.create({ storage: st2 }), excludeProfile: () => "p_owner" }); p3.observe({ t: 0 });
  ok(p3.relabel("p_owner") === false && p3.profile().id !== "p_owner", "excludeProfile: relabel to the other player's profile is refused");
  const g = p3.store.newGuest().id;
  ok(p3.relabel(g) === true && p3.profile().id === g, "relabel to any other profile still works"); }
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
