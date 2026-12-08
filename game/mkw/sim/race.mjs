/* game/mkw/sim/race.mjs: one race (or a Grand Prix race, or a Knockout Tour rally) of 24 racers. Pure, fixed step DT = 1/60, seeded.
   createRace({ seed = 1234, players = 1, course = "figure8", mode = "race" | "gp" | "knockout", racers = 24, laps, humans = [{char}, ...], gpRace })
   g.step(inputs): inputs = one object (one human) or an array, one per human: { steer -1..1, accel, brake, drift, item, back, look }.
   Focus: g.setFocus(pct, instant, playerIndex): multiplier = 0.5 + focus/100 on that human's top speed and acceleration only, eased over
   about 1 s (time constant 1 s, as the old game); boosts and NPCs are never scaled; null or NaN holds the last value. */
import { DT, VMAX, newKart, stepKart, giveBoost, CHARS, KART_R, COIN_CAP } from "./kart.mjs";
import { rng, hashNums } from "./rng.mjs";
import { gridSlots } from "./track.mjs";
import { aiInput, rubber, skillOf } from "./ai.mjs";
import { rollItem, giveItem, useItem, stepObjects, aiUseItem, addCoins, rank24, USES } from "./items.mjs";
import { routeOf, POINTS_24 } from "./modes.mjs";

const NEUTRAL = { steer: 0, accel: false, brake: false, drift: false, item: false, back: false, look: false };

export function createRace(o) {
  o = Object.assign({ seed: 1234, players: 1, course: "figure8", mode: "race", racers: 24, laps: null, humans: [{ char: "mario" }, { char: "luigi" }] }, o || {});
  const nh = o.players === 2 ? 2 : 1, rnd = rng(o.seed);
  const route = o.route || routeOf(o.course, o.laps);
  const segStart = []; { let acc = 0; for (const sg of route) { segStart.push(acc); acc += sg.T.L * sg.laps; } }
  const g = { DT, t: -4, frame: 0, state: "countdown", mode: o.mode, route, segStart, karts: [], players: [], objs: [], events: [], results: null, rnd, seed: o.seed,
    boxes: [], coins: [], state2: { spinyInPlay: false, lastLightningT: null }, firstHumanFinishT: null, gates: [], knockout: o.mode === "knockout", humansDoneT: null };
  g.totalLength = segStart[segStart.length - 1] + route[route.length - 1].T.L * route[route.length - 1].laps;
  g.trackOf = k => route[k.seg].T;
  g.ev = (type, k, x) => g.events.push(Object.assign({ type, t: g.t, kart: k ? k.id : null, human: k ? k.human : -1 }, x || {}));
  g.spawn = obj => { const ob = Object.assign({ id: g.frame * 100 + g.objs.length, age: 0, seg: 0 }, obj); if (ob.s != null) ob.s = route[ob.seg].T.wrapS(ob.s); g.objs.push(ob); g.ev("spawn", ob.owner || null, { obj: ob.type }); return ob; };
  g.distS = (T, a, b) => { let d = b - a; if (T.loop) { if (d > T.L / 2) d -= T.L; else if (d < -T.L / 2) d += T.L; } return d; };
  g.gapS = (a, b) => (b.progress != null && a.progress != null && a.human != null) ? b.progress - a.progress : g.distS(route[a.seg || 0].T, a.s, b.s);   // b ahead of a > 0
  g.alive = () => g.karts.filter(k => !k.eliminated);
  g.leader = () => g.alive().slice().sort((a, b) => a.place - b.place)[0] || null;

  /* ---- racers: humans in the last row (Player 1 23rd, Player 2 24th), NPCs take the rest of the 24 ---- */
  const humanChars = o.humans.slice(0, nh).map(h => h.char || "mario");
  const npcChars = CHARS.map(c => c.id).filter(id => !humanChars.includes(id));
  const N = Math.max(nh, Math.min(24, o.racers)), slots = gridSlots(route[0].T, 24);
  const order = [];   // grid order: places 1..N
  for (let i = 0; i < N - nh; i++) order.push({ char: npcChars[i % npcChars.length], human: -1 });
  if (nh === 1) order.push({ char: humanChars[0], human: 0 }); else { order.push({ char: humanChars[0], human: 0 }); order.push({ char: humanChars[1], human: 1 }); }
  // one human starts last (24th), as the old game; two humans fill the last row's last two slots: Player 1 23rd, Player 2 24th
  const npcN = N - nh;
  order.forEach((r, i) => {
    const slot = slots[i], k = newKart({ char: r.char, human: r.human, n: i, s: slot.s, lat: slot.lat, id: r.human >= 0 ? "p" + (r.human + 1) : r.char });
    k.ai = r.human < 0 ? { skill: skillOf(i, npcN, rnd), lane: (rnd() - 0.5) * 3, itemWait: 1 + rnd() * 3, driftOn: false, hold: 0 } : { skill: 0.98, lane: 0, itemWait: 1e9, driftOn: false, hold: 0, cruise: true };   // a human cruises in on this after the finish
    k.rawLap = -1; k.place = i + 1;
    g.karts.push(k);
  });
  g.players = [0, 1].slice(0, nh).map(i => g.karts.find(k => k.human === i));
  g.player = g.players[0];
  /* item boxes and coins per route segment */
  route.forEach((sg, si) => {
    for (const b of sg.T.itemBoxes) for (const lat of b.lats) g.boxes.push({ seg: si, s: b.s, lat, double: !!b.double, respawn: 0 });
    for (const c of sg.T.coins) g.coins.push({ seg: si, s: c.s, lat: c.lat, got: false, respawn: 0 });
  });

  /* ---- focus ---- */
  g.setFocus = function (pct, instant, pi) {
    const P = g.players[pi || 0]; if (!P) return;
    if (pct == null || Number.isNaN(+pct)) { P.focusHeld = true; return; }   // hold the last multiplier
    P.focusHeld = false; P.focusPct = Math.max(0, Math.min(100, +pct)); P.mTarget = 0.5 + P.focusPct / 100; if (instant) P.m = P.mTarget;
  };
  /* ---- rubber band against the nearer human along the track ---- */
  g.rubber = function (k) {
    let p = g.players[0], best = Infinity;
    for (const h of g.players) { if (h.eliminated) continue; const d = Math.abs(k.progress - h.progress); if (d < best) { best = d; p = h; } }
    return rubber(k.progress - p.progress);
  };
  g.hit = function (k, kind, by) {
    if (k.spinT > 0 || k.invT > 0 || k.starT > 0 || k.megaT > 0 || k.bulletT > 0 || (k.air && k.jumpKind === "feather") || k.eliminated) return false;
    if (kind === "ice") { k.frozenT = 1.2; k.v *= 0.4; }
    else { k.spinT = kind === "blast" ? 1.4 : kind === "flat" ? 1.2 : kind === "bump" ? 0.8 : kind === "fire" ? 0.7 : 1.0; k.v *= kind === "bump" ? 0.6 : 0.3; }
    if (kind !== "bump") { dropCoins(k, 3); }                     // a spin-out drops 3 coins (approx)
    k.drift = 0; k.driftT = 0; k.charging = false; k.chargeHold = 0; k.rail = null; k.wall = null;
    g.ev("hit", k, { kind, by: by ? by.id : null });
    return true;
  };
  function dropCoins(k, n) { const d = Math.min(k.coins, n); if (!d) return; k.coins -= d; for (let i = 0; i < d; i++) g.spawn({ type: "coin", seg: k.seg, s: k.s - 2 - i * 1.5, lat: k.lat + (i - 1) * 1.2, h: 0, vs: 0, life: 12, arm: 1.0, owner: k }); g.ev("coinlost", k, { n: d }); }
  g.blast = function (owner, r, x) {
    x = x || {}; const at = x.at || owner;
    for (const k of g.karts) { if (k.eliminated || k.seg !== (at.seg || 0)) continue; if (k === owner && !x.target) continue;
      const d = Math.hypot(g.distS(route[k.seg].T, at.s, k.s), k.lat - at.lat); if (d <= r || k === x.target) g.hit(k, "blast", owner); }
    if (x.clearItems) for (const ob of g.objs) { if (ob.owner === owner) continue; const d = Math.hypot(g.distS(route[ob.seg || 0].T, at.s, ob.s), ob.lat - at.lat); if (d <= r) { ob.dead = true; if (ob.type === "spiny") g.state2.spinyInPlay = false; } }
    g.ev("explode", owner, { s: at.s, lat: at.lat, r });
  };

  /* ---- progress, laps, checkpoints, segments ---- */
  function progressOf(k) { const sg = route[k.seg]; return g.segStart[k.seg] + (sg.T.loop ? k.rawLap * sg.T.L + k.s : k.s); }
  /* lap logic compares with the position at its own previous call, so a collision push back over the line is never a second crossing */
  function lapLogic(k) {
    const sg = route[k.seg], T = sg.T, prevS = k._lp == null ? k.s : k._lp, ds = g.distS(T, prevS, k.s); k._lp = k.s;
    if (T.loop) {
      const cps = T.checkpoints;
      if (ds > 0 && ds < 20) { while (k.nextCp < cps.length && crossed(T, prevS, k.s, cps[k.nextCp])) k.nextCp++; }
      else if (Math.abs(ds) >= 20) { k.cut = true; if (g.debugCut) g.debugCut(k, prevS, ds); }
      const wrapF = prevS > T.L - 25 && k.s < 25 && ds > 0, wrapB = prevS < 25 && k.s > T.L - 25 && ds < 0;
      if (wrapB) k.rawLap--;
      if (wrapF) {
        k.rawLap++;
        if (k.rawLap >= 1 && k.nextCp === cps.length && !k.cut && k.rawLap > k.lapDone) {
          k.lapDone++; g.ev("lap", k, { lap: k.lapDone, of: sg.laps, seg: k.seg });
          if (k.lapDone === sg.laps - 1 && sg.laps > 1 && k.seg === route.length - 1) g.ev("finallap", k);
        }
        k.nextCp = 0; k.cut = false;
        if (k.lapDone >= sg.laps) endSegment(k);
      }
    } else if (k.s >= T.L - 0.01) endSegment(k);
    k.progress = progressOf(k);
  }
  function endSegment(k) {
    const sg = route[k.seg];
    if (sg.gate) passGate(k, k.seg);
    if (k.eliminated) return;
    if (k.seg === route.length - 1) { finish(k); return; }
    k.seg++; k.s = 0.01; k._lp = 0.01; k.rawLap = 0; k.lapDone = 0; k.nextCp = 0; k.cut = false; k.rail = null; k.wall = null;
    g.ev("segment", k, { seg: k.seg, id: route[k.seg].id });
  }
  function finish(k) { if (k.finished) return; k.finished = true; k.finishTime = g.t; g.ev("finish", k, { t: g.t });
    if (k.human >= 0 && g.firstHumanFinishT == null) g.firstHumanFinishT = g.t; }
  /* Knockout Tour: at each gate the last four of the racers still in are eliminated (24, 20, 16, 12, 8, 4) */
  function passGate(k, seg) {
    let gt = g.gates.find(x => x.seg === seg); if (!gt) { gt = { seg, passed: [], cut: false }; g.gates.push(gt); }
    if (!gt.passed.includes(k)) gt.passed.push(k);
    g.ev("gate", k, { seg, n: gt.passed.length });
    checkGate(gt);
  }
  function checkGate(gt) {
    if (gt.cut || !g.knockout) return;
    const alive = g.alive().length, need = alive - 4;
    if (alive <= 4 || gt.passed.length < need) return;
    gt.cut = true;
    const out = g.alive().filter(k => !gt.passed.includes(k));
    out.forEach(k => { k.eliminated = true; k.eliminatedAt = g.t; k.elimGate = g.gates.indexOf(gt); k.v = 0; g.ev("eliminated", k, { gate: g.gates.indexOf(gt) }); });
  }
  function crossed(T, a, b, x) { const d = ((b - a) + T.L) % T.L, e = ((x - a) + T.L) % T.L; return e > 0 && e <= d && d < T.L / 2; }

  /* ---- places ---- */
  function updatePlaces() {
    const list = g.karts.slice().sort(rankCmp);
    list.forEach((k, i) => { k.place = i + 1; });
  }
  function rankCmp(a, b) {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (a.eliminated && b.eliminated) return (b.elimGate - a.elimGate) || (b.progress - a.progress);
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  }

  /* ---- the step ---- */
  g.step = function (input) {
    const dt = DT; g.frame++; g.t += dt;
    const ins = g.players.map((P, i) => (Array.isArray(input) ? input[i] : i === 0 ? input : null) || NEUTRAL);
    // focus easing and statistics
    g.players.forEach(P => { P.m += (P.mTarget - P.m) * (1 - Math.exp(-dt / 1.0));
      if (g.state === "racing" && !P.finished && !P.eliminated) { const st = P.stats; st.n++; st.sum += P.focusPct; st.min = Math.min(st.min, P.focusPct); st.max = Math.max(st.max, P.focusPct); if (P.focusPct >= 50) st.ge50++; if (P.focusHeld) st.held++; } });
    // start: rocket start / burnout (the old game's rule: accelerate held at most 0.5 s before GO = rocket, held 1.0 s or more = burnout)
    if (g.state === "countdown") {
      g.players.forEach((H, i) => { if (ins[i].accel && H.accelSince == null) H.accelSince = g.t; if (!ins[i].accel) H.accelSince = null; });
      if (g.t >= 0) { g.state = "racing"; g.ev("go", null);
        for (const H of g.players) if (H.accelSince != null) { const early = -H.accelSince;
          if (early <= 0.5) { H.rocket = true; giveBoost(H, VMAX * 0.30, 1.0); H.v = VMAX * 0.4; g.ev("rocket", H); } else if (early >= 1.0) { H.stallT = 0.9; g.ev("burnout", H); } }
        g.karts.forEach(k => { if (k.human < 0 && k.ai.skill > 0.98 && g.rnd() < 0.6) giveBoost(k, VMAX * 0.25, 0.8); }); }
    }
    for (const k of g.karts) {
      if (k.eliminated) { k.v *= 0.9; continue; }
      let inp = k.human >= 0 && !k.finished ? ins[k.human] : aiInput(g, k);
      if (g.state === "countdown") inp = NEUTRAL;
      const prevS = k.s, prevSeg = k.seg;
      k.look = !!inp.look;
      stepKart(g, k, inp, dt);
      if (k.seg === prevSeg) lapLogic(k); else k.progress = progressOf(k);
      if (k.human < 0 && g.state === "racing") aiUseItem(g, k);
      // items: roulette, flowers expire after 8 s, the item button
      if (k.roulette) { k.roulette.t -= dt; if (k.roulette.t <= 0) { const n = k.roulette.double ? 2 : 1; k.roulette = null;
        for (let i = 0; i < n && k.items.length < 2; i++) { const r24 = g.knockout ? rank24(g.alive().indexOf(k) + 1 || k.place, g.alive().length) : Math.min(24, k.place);
          const id = rollItem(r24, { t: g.t, spinyInPlay: g.state2.spinyInPlay || g.karts.some(x => x.items.some(it => it.type === "spiny")), lastLightningT: g.state2.lastLightningT }, g.rnd);
          giveItem(k, id); g.ev("gotitem", k, { item: id }); } } }
      if (k.items[0] && (k.items[0].type === "fire" || k.items[0].type === "ice") && k.items[0].t0 != null && g.t - k.items[0].t0 > 8) k.items.shift();
      if (k.human >= 0) { const it = !!ins[k.human].item, edge = it && !k.prevItem; k.prevItem = it;
        if (edge && g.state === "racing" && !k.finished && !k.eliminated) useItem(g, k, !!(ins[k.human].back || ins[k.human].brake)); }
    }
    collide();
    pickups(dt);
    stepObjects(g, dt);
    updatePlaces();
    endCheck(dt);
    return g;
  };
  function collide() {
    const ks = g.karts;
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j]; if (a.eliminated || b.eliminated || a.seg !== b.seg || a.ghostT > 0 || b.ghostT > 0 || a.rail || b.rail) continue;
      const T = route[a.seg].T, dS = g.distS(T, a.s, b.s), dL = b.lat - a.lat, ra = a.megaT > 0 ? 2 : a.shrinkT > 0 ? 0.6 : KART_R, rb = b.megaT > 0 ? 2 : b.shrinkT > 0 ? 0.6 : KART_R, min = ra + rb;
      if (Math.abs(dS) >= min || Math.abs(dL) >= min || Math.abs(a.h - b.h) > 1.4) continue;
      const d = Math.hypot(dS, dL); if (d >= min || d < 1e-4) continue;
      const nx = dS / d, ny = dL / d, over = min - d, wa = 0.5 + a.w, wb = 0.5 + b.w, tw = wa + wb;
      a.s = T.wrapS(a.s - nx * over * wb / tw); a.lat -= ny * over * wb / tw; b.s = T.wrapS(b.s + nx * over * wa / tw); b.lat += ny * over * wa / tw;
      const sa = a.starT > 0 || a.bulletT > 0, sb = b.starT > 0 || b.bulletT > 0, ma = a.megaT > 0, mb = b.megaT > 0;
      if ((sa || ma) && !(sb || mb)) g.hit(b, ma ? "flat" : "bump", a); else if ((sb || mb) && !(sa || ma)) g.hit(a, mb ? "flat" : "bump", b);
      else { a.v *= 0.98; b.v *= 0.98;
        const heavy = a.w - b.w > 0.15 ? a : b.w - a.w > 0.15 ? b : null, light = heavy === a ? b : heavy === b ? a : null;
        if (light && (light.bumpT == null || g.t - light.bumpT > 1)) { light.bumpT = g.t; light.lat += (light === a ? -1 : 1) * ny * 0.6; if (light.coins > 0) { light.coins--; g.ev("coinlost", light, { n: 1 }); } g.ev("bump", light, { by: heavy.id }); } }
    }
  }
  function pickups(dt) {
    for (const bx of g.boxes) {
      if (bx.respawn > 0) { bx.respawn -= dt; continue; }
      for (const k of g.karts) { if (k.eliminated || k.seg !== bx.seg || k.items.length >= 2 || k.roulette || k.h > 2.5) continue;
        const T = route[k.seg].T; if (Math.abs(g.distS(T, bx.s, k.s)) < 1.6 && Math.abs(k.lat - bx.lat) < 1.7) { bx.respawn = 3.5; k.roulette = { t: k.human >= 0 ? 1.5 : 0.9, double: bx.double }; g.ev("box", k, { double: bx.double }); break; } }
    }
    for (const c of g.coins) {
      if (c.got) { c.respawn -= dt; if (c.respawn <= 0) c.got = false; continue; }
      for (const k of g.karts) { if (k.eliminated || k.seg !== c.seg || k.coins >= COIN_CAP || k.h > 2) continue;
        const T = route[k.seg].T; if (Math.abs(g.distS(T, c.s, k.s)) < 1.4 && Math.abs(k.lat - c.lat) < 1.5) { c.got = true; c.respawn = 12; addCoins(g, k, 1); break; } }
    }
  }
  function endCheck(dt) {
    if (g.state !== "racing") return;
    const hs = g.players, done = h => h.finished || h.eliminated;
    let end = false;
    if (g.knockout) {
      const alive = g.alive();
      if (alive.length <= 4) { const fin = alive.filter(k => k.finished); if (fin.length >= 1 && (fin.length === alive.length || g.t - Math.min(...fin.map(k => k.finishTime)) > 20)) end = true; }
    } else if (hs.every(done)) { g.humansDoneT = (g.humansDoneT || 0) + dt; if (g.humansDoneT > 3 || g.karts.every(done)) end = true; }
    else if (hs.length > 1 && g.firstHumanFinishT != null && g.t - g.firstHumanFinishT > 30) end = true;   // two humans: 30 s after the first finishes
    if (g.t > 1200) end = true;
    if (end) { g.state = "results"; g.results = computeResults(); g.ev("results", null); }
  }
  function computeResults() {
    updatePlaces();
    const list = g.karts.slice().sort(rankCmp);
    return list.map((k, i) => ({ place: i + 1, id: k.id, char: k.char, name: k.name, human: k.human, time: k.finished ? k.finishTime : null, points: POINTS_24[i] || 0,
      eliminatedAt: k.eliminated ? k.elimGate : undefined, progress: k.progress,
      focus: k.human >= 0 ? focusSummary(k) : undefined }));
  }
  function focusSummary(k) { const s = k.stats; return s.n ? { avg: s.sum / s.n, min: s.min, max: s.max, share50: s.ge50 / s.n, shareHeld: s.held / s.n } : null; }
  g.focusSummary = focusSummary;
  /* head-to-head among the humans (the first across the line wins) */
  g.headToHead = () => g.players.slice().sort(rankCmp).map(k => k.human);
  g.hash = () => { const a = []; for (const k of g.karts) a.push(k.seg, k.s, k.lat, k.h, k.psi, k.v, k.coins, k.lapDone, k.place, k.finished ? 1 : 0, k.items.length); a.push(g.objs.length, g.t); return hashNums(a); };
  g.karts.forEach(k => { k.progress = progressOf(k); });
  updatePlaces();
  return g;
}
export { USES };
