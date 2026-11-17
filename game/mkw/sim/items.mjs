/* game/mkw/sim/items.mjs: the 27 Item Box items of Mario Kart World (list and effects: https://www.mariowiki.com/Mario_Kart_World),
   the item odds, using an item, and the objects items leave on the track. Pure.
   Item odds are NOT public (the wiki's probability page does not exist; updates 1.2.0-1.8.0 only say "adjusted"), so ODDS below is an
   approximation, as are the durations the wiki does not give. 1.8.0: shells and flower projectiles bounce off walls less (here: they lose
   40% speed per wall bounce and die after 3 bounces, approx). */
import { VMAX, giveBoost, COIN_CAP } from "./kart.mjs";

export const ITEMS = ["coin", "green", "tgreen", "red", "tred", "spiny", "banana", "tbanana", "dash", "tdash", "golden", "mega", "feather", "fire", "ice",
  "boomerang", "star", "horn", "lightning", "hammer", "blooper", "bobomb", "bullet", "boo", "coinshell", "qblock", "kamek"];
export const ITEM_NAMES = { coin: "Coin", green: "Green Shell", tgreen: "Triple Green Shells", red: "Red Shell", tred: "Triple Red Shells", spiny: "Spiny Shell",
  banana: "Banana", tbanana: "Triple Bananas", dash: "Dash Mushroom", tdash: "Triple Dash Mushrooms", golden: "Golden Dash Mushroom", mega: "Mega Mushroom",
  feather: "Feather", fire: "Fire Flower", ice: "Ice Flower", boomerang: "Boomerang Flower", star: "Super Star", horn: "Super Horn", lightning: "Lightning",
  hammer: "Hammer", blooper: "Blooper", bobomb: "Bob-omb", bullet: "Bullet Bill", boo: "Boo", coinshell: "Coin Shell", qblock: "? Block", kamek: "Kamek" };
/* uses per item: triples orbit and go one at a time; flowers, boomerang, ? Block have several presses (wiki counts) */
export const USES = { tgreen: 3, tred: 3, tbanana: 3, tdash: 3, fire: 8, ice: 8, boomerang: 3, qblock: 5 };
/* odds (approximation: no public table). Columns: place groups 1st, 2-4, 5-8, 9-13, 14-19, 20-24 among 24. Every column sums to 100. */
export const GROUPS = [[1, 1], [2, 4], [5, 8], [9, 13], [14, 19], [20, 24]];
export const ODDS = {
  coin: [30, 10, 5, 0, 0, 0], qblock: [12, 6, 3, 0, 0, 0], banana: [22, 10, 5, 2, 0, 0], tbanana: [0, 6, 4, 2, 0, 0], green: [18, 12, 7, 3, 0, 0],
  tgreen: [0, 6, 6, 4, 2, 0], red: [0, 14, 12, 8, 4, 0], tred: [0, 0, 6, 8, 6, 2], coinshell: [8, 6, 3, 0, 0, 0], horn: [6, 4, 3, 2, 1, 0],
  bobomb: [0, 5, 6, 5, 3, 0], fire: [0, 5, 6, 6, 4, 2], ice: [0, 4, 5, 5, 4, 2], boomerang: [0, 4, 5, 5, 4, 2], hammer: [0, 4, 5, 5, 4, 2],
  feather: [4, 4, 4, 3, 2, 0], dash: [0, 0, 8, 12, 10, 4], tdash: [0, 0, 3, 10, 16, 18], golden: [0, 0, 0, 4, 10, 18], mega: [0, 0, 2, 5, 7, 8],
  star: [0, 0, 0, 3, 8, 14], blooper: [0, 0, 2, 4, 4, 3], boo: [0, 0, 0, 2, 3, 3], kamek: [0, 0, 0, 1, 2, 3], spiny: [0, 0, 0, 1, 2, 2],
  lightning: [0, 0, 0, 0, 1, 5], bullet: [0, 0, 0, 0, 3, 12]
};
export const EARLY_LOCK_S = 30;   // approx: no Spiny Shell, Lightning or Bullet Bill in the first 30 s
export function groupOf(rank24) { return GROUPS.findIndex(([a, b]) => rank24 >= a && rank24 <= b); }
/* Knockout Tour: the rank among the racers still in is mapped to 24 first */
export function rank24(rank, alive) { return Math.max(1, Math.min(24, Math.ceil(rank * 24 / Math.max(1, alive)))); }
/* one roll. st: { t (race seconds), spinyInPlay, lastLightningT } ; returns an item id */
export function rollItem(r24, st, rnd) {
  const gi = Math.max(0, groupOf(r24)); let tot = 0; for (const id in ODDS) tot += ODDS[id][gi];
  let x = rnd() * tot, pick = "dash";
  for (const id in ODDS) { x -= ODDS[id][gi]; if (x < 0) { pick = id; break; } }
  if (r24 === 1 && (pick === "bobomb" || pick === "tbanana")) pick = "dash";                                   // wiki: never in 1st (the table already has 0)
  if (st.t < EARLY_LOCK_S && (pick === "spiny" || pick === "lightning" || pick === "bullet")) pick = "dash";   // approx early-race rule
  if (pick === "spiny" && st.spinyInPlay) pick = "dash";                                                         // approx: one Spiny Shell at a time
  if (pick === "lightning" && st.lastLightningT != null && st.t - st.lastLightningT < 30) pick = "dash";         // approx: one Lightning per 30 s
  return pick;
}
export function giveItem(k, id) { const it = { type: id, n: USES[id] || 1 }; if (id === "golden") it.n = Infinity; if (k.items.length < 2) k.items.push(it); return it; }

/* ---------- using the front item ---------- */
const HIT = { green: "shell", red: "shell", spiny: "blast", banana: "banana", bobomb: "blast", fire: "fire", ice: "ice", boomerang: "shell", hammer: "hammer", horn: "blast", bullet: "bump", star: "bump", mega: "flat", lightning: "lightning" };
export function useItem(g, k, back) {
  const it = k.items[0]; if (!it || k.roulette) return false;
  const base = it.type, ev = (t, x) => g.ev(t, k, Object.assign({ item: base }, x || {})), ahead = () => g.alive().filter(o => o !== k && o.place < k.place);
  const consume = () => { it.n--; if (it.n <= 0) k.items.shift(); };
  const shoot = (type, o) => g.spawn(Object.assign({ type, owner: k, seg: k.seg, s: k.s + (back ? -2.5 : 2.5), lat: k.lat, h: k.h + 0.5, vs: back ? -38 : 48, vlat: back ? 0 : 48 * Math.sin(k.psi), life: 12, bounces: 0 }, o || {}));
  switch (base) {
    case "coin": addCoins(g, k, 2); giveBoost(k, VMAX * 0.12, 0.4); consume(); break;                                   // wiki: two coins and a small boost
    case "green": case "tgreen": shoot("green"); consume(); break;
    case "red": case "tred": { const tgt = back ? null : ahead().sort((a, b) => b.place - a.place)[0] || null; shoot(back || !tgt ? "green" : "red", { target: tgt, vs: back ? -38 : 52 }); consume(); break; }
    case "spiny": g.spawn({ type: "spiny", owner: k, seg: k.seg, s: k.s + 3, lat: k.lat, h: 3, vs: 70, life: 40, bounces: 0 }); g.state2.spinyInPlay = true; consume(); break;
    case "banana": case "tbanana": g.spawn({ type: "banana", owner: k, seg: k.seg, s: k.s + (back ? -3 : 14), lat: k.lat, h: 0, vs: 0, life: 9999, arm: 0.3 }); consume(); break;
    case "dash": case "tdash": giveBoost(k, VMAX * 0.28, 1.0); consume(); break;
    case "golden": if (k.goldT <= 0) k.goldT = 7.5; if (k.goldCd <= 0) { giveBoost(k, VMAX * 0.28, 1.0); k.goldCd = 0.25; } break;   // unlimited presses for 7.5 s (approx)
    case "mega": k.megaT = 8; consume(); break;                                                                        // bigger, flattens racers (approx 8 s)
    case "feather": k.air = true; k.vz = Math.sqrt(2 * 22 * 3); k.jumpKind = "feather"; k.invT = Math.max(k.invT, 0.9); consume(); break;   // 3 m spin jump, dodges
    case "fire": case "ice": { shoot(base === "fire" ? "fire" : "ice", { vs: back ? -34 : 38, life: 4 }); if (!it.t0) it.t0 = g.t; consume(); break; }   // up to 8 balls within 8 s
    case "boomerang": g.spawn({ type: "boomerang", owner: k, seg: k.seg, s: k.s + 2, lat: k.lat, h: 1, vs: back ? -40 : 40, out: 0, life: 4, bounces: 0 }); consume(); break;
    case "star": k.starT = 7.5; consume(); break;
    case "horn": g.blast(k, 12, { owner: k, clearItems: true }); consume(); break;
    case "lightning": for (const o of ahead()) { o.items = []; o.roulette = null; if (o.starT <= 0 && o.megaT <= 0 && o.bulletT <= 0) { o.shrinkT = 4; o.v *= 0.5; o.spinT = Math.max(o.spinT, 0.5); } }
      g.state2.lastLightningT = g.t; consume(); break;
    case "hammer": for (let i = 0; i < 5; i++) g.spawn({ type: "hammer", owner: k, seg: k.seg, s: k.s + (back ? -6 - i * 4 : 10 + i * 5), lat: k.lat + (g.rnd() - 0.5) * 8, h: 0, vs: 0, life: 6, arm: 0.2 }); consume(); break;   // bursts of five that stay 6 s
    case "blooper": for (const o of ahead()) o.inkT = 4; consume(); break;
    case "bobomb": g.spawn({ type: "bobomb", owner: k, seg: k.seg, s: k.s + (back ? -3 : 25), lat: k.lat, h: 0, vs: 0, life: 3, arm: 0.3 }); consume(); break;
    case "bullet": k.bulletT = 6; k.items = []; break;
    case "boo": { const vic = ahead().filter(o => o.items.length); const v = vic.length ? vic[Math.floor(g.rnd() * vic.length)] : null; k.ghostT = 6; consume();
      if (v) { const stolen = v.items.shift(); if (k.items.length < 2) k.items.push(stolen); ev("steal", { from: v.id, got: stolen.type }); } break; }
    case "coinshell": g.spawn({ type: "coinshell", owner: k, seg: k.seg, s: k.s + 2, lat: k.lat, h: 0.4, vs: 40, life: 6, dropAt: k.s + 8, dropped: 0, bounces: 0 }); consume(); break;
    case "qblock": addCoins(g, k, 1); for (let i = 0; i < 2; i++) g.spawn({ type: "coin", owner: k, seg: k.seg, s: k.s - 3 - i * 2, lat: k.lat + (i ? 1.5 : -1.5), h: 0, vs: 0, life: 20, arm: 0.6 }); consume(); break;
    case "kamek": ahead().sort((a, b) => b.place - a.place).slice(0, 4).forEach(o => { o.kamekT = 6; g.ev("kamek", o); }); consume(); break;
    default: return false;
  }
  ev("use", { back: !!back });
  return true;
}
export function addCoins(g, k, n) { const before = k.coins; k.coins = Math.max(0, Math.min(COIN_CAP, k.coins + n)); if (k.coins > before) g.ev("coin", k, { n: k.coins - before }); return k.coins - before; }

/* ---------- objects on the track ---------- */
export function stepObjects(g, dt) {
  for (const o of g.objs) {
    if (o.dead) continue;
    o.life -= dt; if (o.arm > 0) o.arm -= dt; o.age = (o.age || 0) + dt;
    if (o.life <= 0) { if (o.type === "bobomb") g.blast(o.owner, 8, { at: o }); if (o.type === "coinshell") ring(g, o); o.dead = true; continue; }
    const T = g.trackOf(o), wl = T.wallLat(o.s);
    if (o.type === "red" && o.target && !o.target.eliminated) {   // homes on the racer ahead
      const t = o.target, dsT = g.gapS(o, t); if (dsT > -5 && dsT < 80) o.vlat = Math.max(-25, Math.min(25, (t.lat - o.lat) * 4)); else o.vlat *= 0.9;
    } else if (o.type === "spiny") {   // flies along the route to the leader, then drops on them
      const lead = g.leader(); if (lead) { const d = g.gapS(o, lead); o.lat += (lead.lat - o.lat) * Math.min(1, dt * 3); if (d < 4 && d > -6) { g.blast(o.owner, 6, { at: lead, target: lead }); g.state2.spinyInPlay = false; o.dead = true; continue; } }
    } else if (o.type === "boomerang") { o.out += Math.abs(o.vs) * dt; if (o.out > 40 && !o.back) { o.back = true; o.vs = -o.vs; } }
    else if (o.type === "coinshell") {   // runs the racing line dropping a coin every 6 m; ends in a ring of 8
      o.lat += (T.lineAt(o.s).lat - o.lat) * Math.min(1, dt * 4);
      if (g.distS(T, o.dropAt, o.s) >= 0) { g.spawn({ type: "coin", seg: o.seg, s: o.s - 1, lat: o.lat, h: 0, vs: 0, life: 25, arm: 0 }); o.dropAt = T.wrapS(o.dropAt + 6); o.dropped++; }
    }
    if (o.vs || o.vlat) {
      o.s = T.wrapS(o.s + o.vs * dt); o.lat += (o.vlat || 0) * dt;
      if (!T.loop && (o.s <= 0 || o.s >= T.L)) { o.dead = true; continue; }
      if (Math.abs(o.lat) > wl - 0.4 && o.type !== "spiny") {   // a wall bounce: 40% speed lost, 3 bounces at most (1.8.0, approx)
        o.lat = Math.sign(o.lat) * (wl - 0.4); o.vlat = -(o.vlat || 0) * 0.6; o.vs *= 0.6; o.bounces = (o.bounces || 0) + 1;
        if (o.type === "coinshell") { ring(g, o); o.dead = true; continue; }
        if (o.bounces > 3) { o.dead = true; continue; }
      }
      if (o.type !== "spiny" && o.type !== "boomerang" && Math.abs(o.vs) < 4 && !["banana", "bobomb", "hammer", "coin"].includes(o.type)) { o.dead = true; continue; }
    }
    // hits (a Spiny Shell only blasts the leader, above)
    if (o.type === "spiny") continue;
    for (const k of g.karts) {
      if (k.eliminated || k.seg !== o.seg || (o.owner === k && (o.age < 0.4 || o.type === "coinshell"))) continue;
      if (Math.abs(g.distS(T, o.s, k.s)) > (k.megaT > 0 ? 2.6 : 1.6) || Math.abs(o.lat - k.lat) > (k.megaT > 0 ? 2.4 : 1.4) || Math.abs((o.h || 0) - k.h) > 2.2) continue;
      if (o.type === "coin") { if (o.arm > 0 && o.owner === k) continue; if (addCoins(g, k, 1) || k.coins >= COIN_CAP) o.dead = true; break; }
      if (o.type === "coinshell") continue;
      if (k.ghostT > 0) continue;   // Boo: invisible, items pass through
      if (o.type === "bobomb") { g.blast(o.owner, 8, { at: o }); o.dead = true; break; }
      g.hit(k, HIT[o.type] || "shell", o.owner);
      if (o.type === "boomerang" || o.type === "hammer") continue;   // they keep flying / stay
      o.dead = true; break;
    }
  }
  g.objs = g.objs.filter(o => !o.dead);
}
function ring(g, o) { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.spawn({ type: "coin", seg: o.seg, s: o.s + Math.cos(a) * 3, lat: o.lat + Math.sin(a) * 3, h: 0, vs: 0, life: 25, arm: 0 }); } g.ev("coinring", null, { s: o.s, lat: o.lat }); }

/* AI item heuristics (ported from the old game, extended to the 27 items) */
export function aiUseItem(g, k) {
  const it = k.items[0]; if (!it || k.roulette) return;
  const A = k.ai; if (A.itemWait > 0) { A.itemWait -= 1 / 60; return; }
  const near = g.alive().filter(o => o !== k && o.seg === k.seg), d = o => g.gapS(k, o);
  const ahead = near.filter(o => d(o) > 0 && d(o) < 60), behind = near.filter(o => d(o) < 0 && d(o) > -30);
  const inFront = ahead.some(o => d(o) < 45 && Math.abs(o.lat - k.lat) < 2.5);
  let use = false, back = false;
  switch (it.type) {
    case "green": case "tgreen": use = inFront || (behind.length > 0 && it.n > 1); back = !inFront; break;
    case "red": case "tred": use = ahead.length > 0 || k.place > 1; break;
    case "banana": case "tbanana": case "hammer": use = behind.length > 0 || A.hold > 6; back = true; break;
    case "bobomb": use = ahead.length > 0 || behind.length > 0; back = !ahead.length; break;
    case "dash": case "tdash": case "golden": use = Math.abs(g.trackOf(k).lineAt(k.s + 20).lat - k.lat) < 3; break;
    case "spiny": use = k.place > 1; break;
    case "fire": case "ice": case "boomerang": use = ahead.length > 0 || behind.length > 0; back = !ahead.length; break;
    case "horn": use = behind.length + ahead.filter(o => d(o) < 12).length > 0 || g.objs.some(o => o.type === "spiny"); break;
    case "coin": case "qblock": case "coinshell": case "feather": use = A.hold > 2; break;
    default: use = true;
  }
  A.hold = (A.hold || 0) + 1 / 60;
  if (use) { useItem(g, k, back); A.itemWait = 0.3 + g.rnd() * 1.2; A.hold = 0; }
}
