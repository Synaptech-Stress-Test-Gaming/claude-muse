/* Tests for the new race sim (game/mkw/sim/*.mjs) on Figure-8. Run: node game/mkw/test/sim.test.mjs
   Determinism, focus, boosts, laps and checkpoints, the bridge, collisions, off-road, mini-turbos, rocket start, jump boost, charge jump,
   rails, wall rides, coins, two humans, rubber band, a full 24-racer race. Items: game/mkw/test/items.test.mjs. */
import { createRace } from "../sim/race.mjs";
import { aiInput } from "../sim/ai.mjs";
import { VMAX, ACC, MT_DUR, CHARGE, JUMP_BOOST, speedLimits, giveBoost, COIN_CAP } from "../sim/kart.mjs";
import { addCoins } from "../sim/items.mjs";
import { FIGURE8_GEOMETRY as G } from "../courses/figure8.mjs";
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const near = (a, b, e) => Math.abs(a - b) <= e;
const IN = (o) => Object.assign({ steer: 0, accel: false, brake: false, drift: false, item: false, back: false }, o || {});
/* one kart alone on the lower straight (lat 6 keeps clear of the ramp, boxes and coins), the race already running */
function solo(o) {
  o = o || {}; const g = createRace({ seed: 7, players: o.players || 1, racers: o.players || 1 }); g.state = "racing"; g.t = 0;
  g.players.forEach((P, i) => { P.s = o.s == null ? 448 : o.s; P.lat = o.lat == null ? 6 - i * 3 : o.lat; P.psi = 0; P.v = o.v || 0; P._lp = P.s; P.rawLap = 0; P.progress = 0; });
  if (o.focus != null) g.setFocus(o.focus, true, 0);
  return g;
}
const run = (g, secs, inp) => { for (let i = 0; i < Math.round(secs * 60); i++) g.step(typeof inp === "function" ? inp(g) : inp); };
const auto = P => g => { const T = g.trackOf(P), la = 10, want = T.lineAt(P.s + la).lat, d = Math.atan2(want - P.lat, la) - P.psi; return IN({ steer: Math.max(-1, Math.min(1, d * 2.4)), accel: true }); };

/* ---------- determinism ---------- */
{
  const script = g => IN({ steer: Math.sin(g.frame / 40) * 0.6, accel: true, drift: g.frame % 300 > 200, item: g.frame % 240 === 0 });
  const h = seed => { const g = createRace({ seed, players: 2 }); g.setFocus(70, true, 0); g.setFocus(40, true, 1); for (let i = 0; i < 3000; i++) g.step([script(g), script(g)]); return g.hash(); };
  const a = h(42), b = h(42), c = h(43);
  ok(a === b, "determinism: same seed and scripted inputs give the same hash after 3,000 steps (" + a + ")");
  ok(a !== c, "a different seed gives a different hash");
}
/* ---------- focus ---------- */
{
  const tops = [0, 50, 100].map(f => { const g = solo({ focus: f }); run(g, 5, IN({ accel: true })); return g.player.v; });
  ok(near(tops[0], VMAX * 0.5, 0.3) && near(tops[1], VMAX, 0.3) && near(tops[2], VMAX * 1.5, 0.4), "top speed follows focus: 0 -> 0.5x, 50 -> 1x, 100 -> 1.5x (" + tops.map(v => v.toFixed(1)).join(", ") + " m/s)");
  const acc = [0, 50, 100].map(f => { const g = solo({ focus: f }); run(g, 0.5, IN({ accel: true })); return g.player.v / 0.5; });
  ok(near(acc[0], ACC * 0.5, 0.5) && near(acc[1], ACC, 0.5) && near(acc[2], ACC * 1.5, 0.6), "acceleration follows focus (" + acc.map(v => v.toFixed(1)).join(", ") + " m/s^2)");
  const g = solo({ focus: 80 }); g.setFocus(null); g.setFocus(NaN);
  ok(g.player.mTarget === 1.3 && g.player.focusHeld, "setFocus(null / NaN) holds the last multiplier");
  const g2 = solo({ focus: 50 }); g2.setFocus(100); run(g2, 1, IN()); ok(g2.player.m > 1.25 && g2.player.m < 1.4, "the multiplier eases over about 1 s (" + g2.player.m.toFixed(3) + " after 1 s, target 1.5)");
  // boosts are not scaled by focus
  const boosted = f => { const g = solo({ focus: f }); const P = g.player; const base = speedLimits(g, P).top; giveBoost(P, VMAX * 0.28, 1.0); return speedLimits(g, P).top - base; };
  ok(near(boosted(0), boosted(100), 1e-9) && near(boosted(0), VMAX * 0.28, 1e-9), "boosts add the same absolute speed at focus 0 and 100");
  // NPCs are not scaled by focus
  const gn = createRace({ seed: 3 }); const npc = gn.karts.find(k => k.human < 0); gn.setFocus(0, true); const a = speedLimits(gn, npc).top; gn.setFocus(100, true); const b = speedLimits(gn, npc).top;
  ok(a === b, "NPC top speed does not depend on the human's focus");
}
/* ---------- laps and checkpoints ---------- */
{
  const g = solo({ s: 900, lat: 0 }); const P = g.player; P.rawLap = 0; P.nextCp = 0;
  // lap 1 driven normally from just before the line
  P.s = 960; P._lp = 960; P.rawLap = 0; P.nextCp = 3; P.lapDone = 0;
  run(g, 1.5, auto(P)); ok(P.lapDone === 1, "crossing the line after all checkpoints counts a lap (lapDone " + P.lapDone + ")");
  run(g, 120, g2 => P.lapDone >= 2 ? IN() : auto(P)(g2));
  ok(P.lapDone === 2, "a full lap with every checkpoint is credited");
  // a cut: jump past checkpoint 2 (486) without driving through it
  const g3 = solo({ s: 470, lat: 6 }); const Q = g3.player; Q.rawLap = 1; Q.lapDone = 1; Q.nextCp = 1; Q._lp = 470;
  Q.s = 495; run(g3, 0.2, IN({ accel: true }));
  const lapsBefore = Q.lapDone; for (let i = 0; i < 60 * 60 && Q.rawLap < 2; i++) g3.step(auto(Q)(g3));   // drive on to the line
  ok(Q.rawLap === 2 && Q.lapDone === lapsBefore, "a kart that skipped a checkpoint does not get the lap when it crosses the line (laps " + Q.lapDone + ")");
}
/* ---------- the bridge: two karts at the same x, z keep their own heights and laps ---------- */
{
  const g = createRace({ seed: 1, racers: 2 }); g.state = "racing"; g.t = 0;
  const [A, B] = g.karts; A.s = G.S_BRIDGE - 1; B.s = G.S_UNDER - 1; A.lat = 0; B.lat = 0; A._lp = A.s; B._lp = B.s; A.rawLap = 0; B.rawLap = 0;
  const T = g.route[0].T, wa = T.toWorld(A.s, 0, 0), wb = T.toWorld(B.s, 0, 0);
  ok(Math.hypot(wa.x - wb.x, wa.z - wb.z) < 2 && wa.y - wb.y > 7, "bridge: upper and lower road at the same x, z, " + (wa.y - wb.y).toFixed(1) + " m apart (at least 7)");
  for (let i = 0; i < 60; i++) g.step([IN({ accel: true })]);
  const ya = T.toWorld(A.s, A.lat, A.h).y, yb = T.toWorld(B.s, B.lat, B.h).y;
  ok(ya - yb > 6 && A.progress !== B.progress && Math.abs(A.s - B.s) > 400, "after 1 s both karts are still on their own level (heights " + ya.toFixed(1) + " / " + yb.toFixed(1) + ", s " + A.s.toFixed(0) + " / " + B.s.toFixed(0) + ")");
}
/* ---------- walls, kart collisions, coin loss, off-road ---------- */
{
  const g = solo({ lat: 6, v: 25 }); const P = g.player; P.psi = 0.6;
  run(g, 0.6, IN({ accel: true }));
  ok(Math.abs(P.lat) <= g.route[0].T.wallLat(P.s) - 0.99 && P.v < 25 && g.events.some(e => e.type === "wall"), "a wall stops the kart at the barrier and costs speed");
  const g2 = createRace({ seed: 2, racers: 24 }); g2.state = "racing"; g2.t = 0;
  const light = g2.karts.find(k => k.char === "babypeach"), heavy = g2.karts.find(k => k.char === "bowser");
  light.s = 450; light.lat = 0; heavy.s = 450.8; heavy.lat = 0.3; light.coins = 5; light._lp = 450; heavy._lp = 450.8;
  g2.karts.forEach(k => { if (k !== light && k !== heavy) { k.s = 100; k.lat = -6; k._lp = 100; } });
  g2.step(IN()); const after = light.coins;
  ok(after === 4 && g2.events.some(e => e.type === "bump" && e.kart === light.id), "a bump from a heavier kart pushes the lighter one and costs it 1 coin (5 -> " + after + ")");
  const g3 = solo({ v: 0 }); const Q = g3.player; Q.coins = 6; g3.hit(Q, "shell");
  ok(Q.coins === 3 && Q.spinT > 0 && g3.objs.filter(o => o.type === "coin").length === 3, "a spin-out drops 3 coins on the track");
  const g4 = solo({ lat: 11 }); run(g4, 4, IN({ accel: true }));
  ok(near(g4.player.v, VMAX * 0.45, 0.6) && g4.player.surf === "offroad", "off-road caps speed at 45% (" + g4.player.v.toFixed(1) + " m/s)");
}
/* ---------- mini-turbo stages ---------- */
for (const [secs, st] of [[0.7, 1], [1.45, 2], [2.3, 3]]) {
  const g = solo({ s: 640, lat: 3, v: 26 }); const P = g.player;
  g.step(IN({ accel: true, steer: 1, drift: true })); run(g, secs, IN({ accel: true, steer: -1, drift: true }));   // loop A bends left: a left drift, counter-steered wide
  const ev0 = g.events.length; g.step(IN({ accel: true }));
  const mt = g.events.slice(ev0).find(e => e.type === "miniturbo");
  ok(mt && mt.stage === st && near(P.boostT, MT_DUR[st - 1] - 1 / 60, 0.02), "drift " + secs + " s -> mini-turbo stage " + st + " (boost " + P.boostT.toFixed(2) + " s; wiki MK8DX " + MT_DUR[st - 1] + " s)");
}
/* ---------- rocket start and burnout ---------- */
{
  const go = early => { const g = createRace({ seed: 5, racers: 1 }); let f = 0; while (g.state === "countdown") { g.step(IN({ accel: g.t >= -early })); f++; } return g; };
  const r = go(0.4); ok(r.player.rocket && r.events.some(e => e.type === "rocket"), "accelerate held 0.4 s before GO: rocket start");
  const b = go(1.6); ok(!b.player.rocket && b.player.stallT > 0 && b.events.some(e => e.type === "burnout"), "accelerate held 1.6 s before GO: burnout");
  const n = go(0.8); ok(!n.player.rocket && !(n.player.stallT > 0), "0.8 s early: neither");
}
/* ---------- jump boost (trick off a ramp) ---------- */
{
  const g = solo({ s: 180, lat: 4, v: 28 }); const P = g.player; let tricked = false;
  run(g, 3, g2 => { const press = P.air && P.lipT < 0.15 && !tricked; if (press) tricked = true; return IN({ accel: true, drift: press }); });
  const land = g.events.find(e => e.type === "boost" && e.trick);
  ok(g.events.some(e => e.type === "jump") && g.events.some(e => e.type === "trick") && !!land, "ramp: a drift press within 0.2 s of the lip is a trick and boosts on landing (" + JUMP_BOOST + " s)");
  const g2 = solo({ s: 180, lat: 4, v: 28 }); run(g2, 3, IN({ accel: true }));
  ok(!g2.events.some(e => e.type === "trick"), "no press: no trick, no landing boost");
}
/* ---------- charge jump, each level ---------- */
for (let lv = 1; lv <= 3; lv++) {
  const g = solo({ s: 448, lat: 6, v: 20 }); const P = g.player; const hold = CHARGE.hold + CHARGE.levels[lv - 1] + 0.05;
  let speedCapped = true;
  run(g, hold, g2 => { if (P.charging && speedLimits(g2, P).cap > VMAX * CHARGE.speedCap + 1e-9) speedCapped = false; return IN({ accel: true, drift: true }); });
  const lvl = P.chargeLv; let maxH = 0; const e0 = g.events.length;
  run(g, 2.5, g2 => { maxH = Math.max(maxH, P.h); return IN({ accel: true }); });
  const boost = g.events.slice(e0).find(e => e.type === "boost" && e.charge);
  ok(lvl === lv && near(maxH, CHARGE.apex[lv - 1], 0.15) && !!boost && speedCapped, "charge jump level " + lv + ": apex " + maxH.toFixed(2) + " m (" + CHARGE.apex[lv - 1] + "), landing boost, speed capped at 80% while charging");
}
/* ---------- rails ---------- */
{
  // driven onto (a low rail on the bridge's right edge, s 0..80, lat -7.3, 0.45 m)
  const g = solo({ s: 960, lat: -7.3, v: 24 }); const P = g.player; P.rawLap = 0; P.nextCp = 3;
  run(g, 1.2, IN({ accel: true }));
  ok(!!P.rail || g.events.some(e => e.type === "railstart"), "rail: driven onto");
  run(g, 4, IN({ accel: true }));
  const end = g.events.find(e => e.type === "railend"), mt = g.events.find(e => e.type === "miniturbo" && e.from === "rail");
  ok(end && end.how === "end" && mt && mt.stage >= 2, "rail: the end releases the Mini-Turbo charged at twice the drift rate (stage " + (mt && mt.stage) + ")");
  // fallen on
  const g2 = solo({ s: 20, lat: -7.3, v: 22 }); const Q = g2.player; Q.air = true; Q.h = 1.6; Q.vz = 0;
  run(g2, 0.5, IN({ accel: true })); ok(g2.events.some(e => e.type === "railstart"), "rail: fallen on from above");
  // charge-jumped onto
  const g3 = solo({ s: 950, lat: -5.8, v: 16 }); const R3 = g3.player; R3.rawLap = 0; R3.nextCp = 3; R3.psi = -0.08;   // charge beside the rail, jump across onto it
  run(g3, CHARGE.hold + CHARGE.levels[0] + 0.05, IN({ accel: true, drift: true })); run(g3, 1.2, IN({ accel: true }));
  ok(g3.events.some(e => e.type === "chargejump") && g3.events.some(e => e.type === "railstart"), "rail: charge-jumped onto");
  // hop off with a trick
  const g4 = solo({ s: 960, lat: -7.3, v: 24 }); const H = g4.player; H.rawLap = 0; H.nextCp = 3; run(g4, 1.2, IN({ accel: true }));
  g4.step(IN({ accel: true, drift: true })); ok(g4.events.some(e => e.type === "railend" && e.how === "hop") && H.boostT > 0, "rail: the drift button hops off with a trick boost");
}
/* ---------- wall ride (loop B outside wall, s 200..262, left side, 2.4 m, rail on top) ---------- */
{
  const setup = (h, vz) => { const g = solo({ s: 205, lat: 12.2, v: 26 }); const P = g.player; P.psi = 0.4; P.air = true; P.h = h; P.vz = vz; P.jumpKind = "charge"; return g; };
  const g = setup(1.2, 0); const P = g.player; run(g, 0.2, IN({ accel: true }));
  ok(!!P.wall || g.events.some(e => e.type === "wallride"), "wall ride: a charge jump that reaches the wall while facing it attaches");
  run(g, 1.8, IN({ accel: true })); ok(g.events.some(e => e.type === "wallfall") && !P.wall, "wall ride: without a trick the kart falls after 1.6 s");
  const g2 = setup(1.2, 0); const Q = g2.player; run(g2, 0.5, IN({ accel: true })); g2.step(IN({ accel: true, drift: true }));
  ok(g2.events.some(e => e.type === "trick" && e.from === "wall") && Q.boostT > 0 && !Q.wall, "wall ride: the drift button tricks off toward the track with a boost");
  const g3 = setup(2.3, 0); run(g3, 0.3, IN({ accel: true }));
  ok(g3.events.some(e => e.type === "railstart" && e.implicit), "wall ride: reaching the top of a wall with a rail becomes a rail ride");
  const g4 = solo({ s: 205, lat: 12.2, v: 26 }); const W = g4.player; W.psi = 0.4; run(g4, 0.5, IN({ accel: true }));
  ok(!g4.events.some(e => e.type === "wallride"), "driving into the wall on the ground is not a wall ride");
}
/* ---------- coins ---------- */
{
  const g = solo({ focus: 50 }); const P = g.player; addCoins(g, P, 25); ok(P.coins === COIN_CAP, "coins stop at 20 (wiki)");
  const top0 = (() => { const q = solo({ focus: 50 }); return speedLimits(q, q.player).cap; })(), top20 = speedLimits(g, P).cap;
  ok(near(top20 / top0, 1.06, 1e-9), "20 coins raise top speed by 6% (= 10 coins in the old game)");
}
/* ---------- two humans ---------- */
{
  const g = createRace({ seed: 11, players: 2 }); g.setFocus(50, true, 0); g.setFocus(50, true, 1);
  ok(g.players[0].place === 23 && g.players[1].place === 24, "two humans start in the last row: Player 1 23rd, Player 2 24th");
  g.setFocus(100, true, 0); ok(g.players[0].m === 1.5 && g.players[1].m === 1, "setFocus on Player 1 changes only Player 1");
  g.setFocus(10, true, 1); ok(g.players[0].m === 1.5 && near(g.players[1].m, 0.6, 1e-9), "setFocus on Player 2 changes only Player 2");
  g.setFocus(50, true, 0); g.setFocus(50, true, 1);
  let f = 0; while (g.state !== "results" && f < 60 * 400) { f++; g.step([aiInput(g, g.players[0]), aiInput(g, g.players[1])]); }
  const r = g.results || [], hs = r.filter(x => x.human >= 0), places = new Set(r.map(x => x.place));
  ok(g.state === "results" && hs.length === 2 && places.size === 24, "a two-human race finishes with both humans placed among 24 (" + hs.map(x => "P" + (x.human + 1) + " " + x.place).join(", ") + ")");
  const h2h = g.headToHead(); ok(h2h.length === 2 && hs.find(x => x.human === h2h[0]).place < hs.find(x => x.human === h2h[1]).place, "head-to-head order matches the places");
  ok(hs.every(x => x.focus && x.focus.avg >= 0 && x.focus.share50 >= 0), "results carry each human's focus statistics");
}
/* ---------- rubber band: the nearer human ---------- */
{
  const g = createRace({ seed: 5, players: 2 }); const [A, B] = g.players, npc = g.karts.find(k => k.human < 0);
  A.progress = 0; B.progress = 3000; npc.progress = 2900;
  ok(near(g.rubber(npc), Math.min(1.07, Math.max(0.92, 1 - (2900 - 3000) / 720)), 1e-12), "the rubber band measures the gap to the nearer human (Player 2 here)");
  const g1 = createRace({ seed: 5 }), n1 = g1.karts.find(k => k.human < 0); g1.player.progress = 0; n1.progress = 2900;
  ok(near(g1.rubber(n1), 0.92, 1e-12), "one human: the gap to Player 1, clamped to 0.92..1.07");
}
/* ---------- a full 24-racer AI race completes ---------- */
{
  const g = createRace({ seed: 21, players: 1 }); let f = 0;
  while (g.state !== "results" && f < 60 * 400) { f++; g.step(aiInput(g, g.player)); }
  const fin = g.karts.filter(k => k.finished).length;
  ok(g.state === "results" && g.results.length === 24 && fin >= 18, "a full 24-racer race on Figure-8 completes (" + fin + " finished in " + g.t.toFixed(0) + " s, the rest placed by distance)");
}
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
