/* Tests for the 27 items and the item odds (game/mkw/sim/items.mjs). Run: node game/mkw/test/items.test.mjs */
import { createRace } from "../sim/race.mjs";
import { ITEMS, ODDS, GROUPS, rollItem, useItem, USES } from "../sim/items.mjs";
import { rng } from "../sim/rng.mjs";
import { VMAX, speedLimits } from "../sim/kart.mjs";
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const IN = o => Object.assign({ steer: 0, accel: false, brake: false, drift: false, item: false, back: false }, o || {});
/* P (the human) on the lower straight; A one racer 27 m ahead in the same lane (the leader); B close behind P; the rest parked far back */
function arena() {
  const g = createRace({ seed: 9, players: 1 }); g.state = "racing"; g.t = 60;
  const P = g.player, npcs = g.karts.filter(k => k.human < 0), A = npcs[0], B = npcs[1];
  g.karts.forEach((k, i) => { k.rawLap = 0; k.s = 100 + i * 3; k.lat = i % 2 ? -5 : 5; k._lp = k.s; k.v = 0; k.ai.itemWait = 1e9; });
  P.s = 448; P.lat = 6; A.s = 475; A.lat = 6; B.s = 440; B.lat = 6; [P, A, B].forEach(k => { k._lp = k.s; });
  g.step(IN()); return { g, P, A, B };
}
const give = (k, type) => { k.items = [{ type, n: USES[type] || 1 }]; k.roulette = null; };
const hitBy = (g, k) => g.events.some(e => e.type === "hit" && e.kart === k.id);
const steps = (g, n, inp) => { for (let i = 0; i < n; i++) g.step(inp || IN()); };
ok(ITEMS.length === 27 && new Set(ITEMS).size === 27, "27 distinct items (wiki list)");
ok(ITEMS.every(id => ODDS[id] && ODDS[id].length === 6), "every item has an odds row");
for (let c = 0; c < 6; c++) { let s = 0; for (const id in ODDS) s += ODDS[id][c]; ok(s === 100, "odds column " + GROUPS[c].join("-") + " sums to 100 (" + s + ")"); }
{ const r = rng(1); let bad = 0; for (let i = 0; i < 20000; i++) { const x = rollItem(1, { t: 100 }, r); if (x === "bobomb" || x === "tbanana") bad++; } ok(bad === 0, "1st place never gets a Bob-omb or Triple Bananas in 20,000 seeded draws"); }
{ const r = rng(2); let bad = 0, seen = 0; for (let i = 0; i < 20000; i++) { const x = rollItem(24, { t: 12 }, r); if (["spiny", "lightning", "bullet"].includes(x)) bad++; }
  const r2 = rng(2); for (let i = 0; i < 20000; i++) { const x = rollItem(24, { t: 45 }, r2); if (["lightning", "bullet"].includes(x)) seen++; }
  ok(bad === 0 && seen > 0, "early-race lock: no Spiny Shell, Lightning or Bullet Bill in the first 30 s (later: " + seen + " of 20,000)"); }
{ const r = rng(3); let sp = 0; for (let i = 0; i < 20000; i++) if (rollItem(20, { t: 100, spinyInPlay: true }, r) === "spiny") sp++; ok(sp === 0, "one Spiny Shell at a time"); }
{ const r = rng(4); let l = 0; for (let i = 0; i < 20000; i++) if (rollItem(24, { t: 100, lastLightningT: 90 }, r) === "lightning") l++; ok(l === 0, "at most one Lightning per 30 s"); }

// ---- each item ----
{ const { g, P } = arena(); give(P, "coin"); useItem(g, P); ok(P.coins === 2 && P.boostT > 0 && !P.items.length, "Coin: two coins and a small boost"); }
{ const { g, P, A } = arena(); give(P, "green"); useItem(g, P); ok(g.objs.some(o => o.type === "green"), "Green Shell: fired forward"); steps(g, 60); ok(hitBy(g, A), "Green Shell: hits the racer ahead in its lane"); }
{ const { g, P } = arena(); give(P, "tgreen"); useItem(g, P); useItem(g, P); ok(P.items[0] && P.items[0].n === 1, "Triple Green Shells: used one at a time"); useItem(g, P); ok(!P.items.length && g.objs.filter(o => o.type === "green").length === 3, "Triple Green Shells: three shells"); }
{ const { g, P, A } = arena(); A.lat = 2; give(P, "red"); useItem(g, P); const o = g.objs.find(x => x.type === "red"); ok(o && o.target === A, "Red Shell: locks on the racer ahead"); steps(g, 90); ok(hitBy(g, A), "Red Shell: homes in and hits"); }
{ const { g, P } = arena(); give(P, "red"); useItem(g, P, true); ok(g.objs.some(o => o.type === "green" && o.vs < 0), "Red Shell thrown back flies straight like a green one"); }
{ const { g, P } = arena(); give(P, "tred"); for (let i = 0; i < 3; i++) useItem(g, P); ok(!P.items.length && g.objs.filter(o => o.type === "red" || o.type === "green").length === 3, "Triple Red Shells: three shells"); }
{ const { g, P, A } = arena(); A.s = 900; A._lp = 900; give(P, "spiny"); useItem(g, P); ok(g.objs.some(o => o.type === "spiny"), "Spiny Shell: launched"); steps(g, 60 * 14); ok(hitBy(g, A) && !g.objs.some(o => o.type === "spiny"), "Spiny Shell: flies to the leader and blasts them"); }
{ const { g, P, B } = arena(); give(P, "banana"); useItem(g, P, true); const b = g.objs.find(o => o.type === "banana"); ok(b && b.s < P.s, "Banana: dropped behind (brake held)");
  B.s = b.s; B.lat = b.lat; B._lp = B.s; steps(g, 2); ok(hitBy(g, B), "Banana: a racer driving over it spins"); }
{ const { g, P } = arena(); give(P, "banana"); useItem(g, P, false); const b = g.objs.find(o => o.type === "banana"); ok(b && b.s > P.s + 10, "Banana: thrown forward otherwise"); }
{ const { g, P } = arena(); give(P, "tbanana"); for (let i = 0; i < 3; i++) useItem(g, P, true); ok(!P.items.length && g.objs.filter(o => o.type === "banana").length === 3, "Triple Bananas: three bananas"); }
{ const { g, P } = arena(); give(P, "dash"); useItem(g, P); ok(P.boostT > 0.9 && !P.items.length, "Dash Mushroom: a boost"); }
{ const { g, P } = arena(); give(P, "tdash"); useItem(g, P); ok(P.items[0].n === 2, "Triple Dash Mushrooms: one at a time"); useItem(g, P); useItem(g, P); ok(!P.items.length, "Triple Dash Mushrooms: three boosts"); }
{ const { g, P } = arena(); give(P, "golden"); useItem(g, P); steps(g, 30); useItem(g, P); let n = g.events.filter(e => e.type === "use" && e.item === "golden").length;
  ok(P.goldT > 6 && n === 2 && P.items.length === 1, "Golden Dash Mushroom: unlimited presses for a while"); steps(g, 60 * 8); ok(!P.items.length, "Golden Dash Mushroom: gone after 7.5 s"); }
{ const { g, P, A } = arena(); give(P, "mega"); useItem(g, P); ok(P.megaT > 7, "Mega Mushroom: bigger for 8 s"); A.s = P.s + 1; A.lat = P.lat; A._lp = A.s; steps(g, 1); ok(g.events.some(e => e.type === "hit" && e.kart === A.id && e.kind === "flat"), "Mega Mushroom: flattens a racer it touches");
  ok(speedLimits(g, P).top > speedLimits(g, P).cap, "Mega Mushroom: a little faster"); }
{ const { g, P } = arena(); give(P, "feather"); useItem(g, P); ok(P.air && P.vz > 7, "Feather: a spin jump"); ok(g.hit(P, "shell") === false, "Feather: dodges a hit while in the air");
  steps(g, 90, IN()); ok(!P.air, "Feather: lands again"); }
{ const { g, P, A } = arena(); give(P, "fire"); let n = 0; for (let i = 0; i < 9; i++) if (useItem(g, P)) n++; ok(n === 8 && !P.items.length, "Fire Flower: up to eight balls (" + n + ")"); steps(g, 60); ok(hitBy(g, A), "Fire Flower: a fireball hits"); }
{ const { g, P } = arena(); give(P, "fire"); useItem(g, P); steps(g, 60 * 8 + 30); ok(!P.items.length, "Fire Flower: gone 8 s after the first ball"); }
{ const { g, P, A } = arena(); give(P, "ice"); useItem(g, P); steps(g, 60); ok(A.frozenT > 0 || g.events.some(e => e.type === "hit" && e.kart === A.id && e.kind === "ice"), "Ice Flower: freezes the racer it hits"); }
{ const { g, P } = arena(); give(P, "boomerang"); useItem(g, P); const o = g.objs.find(x => x.type === "boomerang"); steps(g, 70); ok(o && o.back, "Boomerang Flower: flies out about 40 m and comes back"); ok(P.items[0] && P.items[0].n === 2, "Boomerang Flower: up to three throws"); }
{ const { g, P } = arena(); give(P, "star"); useItem(g, P); ok(P.starT > 7 && g.hit(P, "shell") === false && speedLimits(g, P).top > speedLimits(g, P).cap, "Super Star: invincible and faster"); }
{ const { g, P, B } = arena(); B.s = P.s - 5; B._lp = B.s; g.spawn({ type: "spiny", seg: 0, s: P.s + 6, lat: P.lat, h: 3, vs: 0, life: 9 }); give(P, "horn"); useItem(g, P);
  ok(hitBy(g, B) && !g.objs.some(o => o.type === "spiny" && !o.dead) && !hitBy(g, P), "Super Horn: blasts racers and items around (even a Spiny Shell), not the user"); }
{ const { g, P, A } = arena(); give(A, "green"); give(P, "lightning"); useItem(g, P); ok(A.shrinkT > 0 && !A.items.length && P.shrinkT === 0, "Lightning: racers ahead shrink and drop their items");
  ok(speedLimits(g, A).cap < VMAX, "Lightning: shrunk racers are slower"); }
{ const { g, P } = arena(); give(P, "hammer"); useItem(g, P); const hs = g.objs.filter(o => o.type === "hammer"); ok(hs.length === 5, "Hammer: a burst of five"); steps(g, 60 * 3); ok(g.objs.filter(o => o.type === "hammer").length === 5, "Hammer: they stay on the track"); steps(g, 60 * 3.5); ok(!g.objs.some(o => o.type === "hammer"), "Hammer: gone after 6 s"); }
{ const { g, P, A, B } = arena(); give(P, "blooper"); useItem(g, P); ok(A.inkT > 3 && B.inkT === 0, "Blooper: inks the racers ahead only"); }
{ const { g, P, A } = arena(); give(P, "bobomb"); useItem(g, P); const o = g.objs.find(x => x.type === "bobomb"); ok(o && Math.abs(o.s - (P.s + 25)) < 2, "Bob-omb: thrown ahead");
  A.s = o.s + 3; A.lat = o.lat + 1; A._lp = A.s; A.v = 0; A.stallT = 10; steps(g, 60 * 3.2); ok(g.events.some(e => e.type === "explode") && hitBy(g, A), "Bob-omb: explodes and spins racers nearby"); }
{ const { g, P } = arena(); give(P, "bullet"); useItem(g, P); const s0 = P.s; steps(g, 120); ok(P.bulletT > 3 && P.s - s0 > 40 && g.hit(P, "shell") === false, "Bullet Bill: drives itself fast and cannot be hit"); }
{ const { g, P, A } = arena(); give(A, "star"); give(P, "boo"); useItem(g, P); ok(P.ghostT > 5 && P.items[0] && P.items[0].type === "star" && !A.items.length, "Boo: steals the item of a racer ahead and turns invisible"); }
{ const { g, P } = arena(); give(P, "coinshell"); useItem(g, P); steps(g, 60 * 7); const coins = g.objs.filter(o => o.type === "coin").length;
  ok(coins >= 8 + 5 && g.events.some(e => e.type === "coinring"), "Coin Shell: drops a coin trail and ends in a ring of eight (" + coins + " coins)"); }
{ const { g, P } = arena(); give(P, "qblock"); let n = 0; for (let i = 0; i < 6; i++) if (useItem(g, P)) n++; ok(n === 5 && P.coins === 5 && g.objs.filter(o => o.type === "coin").length === 10, "? Block: a coin per press, five presses, two more scatter behind each time"); }
{ const { g, P, A } = arena(); give(P, "kamek"); useItem(g, P); ok(A.kamekT > 5 && speedLimits(g, A).cap < VMAX * 1.07 * 0.95, "Kamek: transforms racers ahead (slower for 6 s)"); }
// items through the human's item button: edge-triggered, brake = throw back
{ const { g, P } = arena(); give(P, "banana"); g.step(IN({ item: true, brake: true })); g.step(IN({ item: true, brake: true })); ok(!P.items.length && g.objs.some(o => o.type === "banana" && o.s < P.s), "the item button is edge-triggered; holding brake throws behind"); }
// item boxes give items after the roulette (a Double Item Box gives two)
{ const { g, P } = arena(); P.s = 755; P.lat = 3; P._lp = P.s; P.v = 12; steps(g, 120, IN({ accel: true })); ok(P.items.length === 2, "Double Item Box: two items after the roulette (" + P.items.map(i => i.type).join(", ") + ")"); }
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
