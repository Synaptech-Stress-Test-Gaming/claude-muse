/* game/mkw/sim/kart.mjs: racers, constants and the per-kart physics step. Pure, fixed step, metres and seconds.
   Every number marked "approx" is a chosen value, not a fact about Mario Kart World (see game/README.md, "What is not exact").
   Sources for the structure (not the numbers): https://www.mariowiki.com/Mario_Kart_World, /Mini-Turbo, /Charge_Jump, /Rail_Ride, /Wall_Ride, /Coin */
export const DT = 1 / 60;
export const GRAV = 22;                 // m/s^2 (approx: snappier than real gravity, as kart games are)
export const VMAX = 30;                 // base top speed at focus multiplier 1.0 (approx, 150cc feel)
export const ACC = VMAX / 2.4;          // base acceleration (approx; the old game's 2.4 s to top speed)
export const BRAKE = 55, COAST = 9, REVERSE = 0.25;
export const KART_R = 1.0;
export const MT_T = [0.55, 1.3, 2.1];                 // drift charge to reach Mini-Turbo / Super / Ultra (kept from the old game, approx)
export const MT_DUR = [0.621, 1.674, 2.633];          // boost durations: the Mario Kart 8 Deluxe values on the wiki's Mini-Turbo page (approx for World)
export const MT_ADD = [0.22, 0.30, 0.36];             // boost strength as a share of VMAX (the old game's, approx)
export const CHARGE = { hold: 0.4, steerMax: 0.15, levels: [0.4, 0.9, 1.5], apex: [1.2, 1.8, 2.4], boost: [0.4, 0.7, 1.0], speedCap: 0.8, steerCap: 0.4 };   // approx
export const JUMP_BOOST = 0.6, TRICK_WINDOW = 0.2;    // approx
export const COIN_CAP = 20;                           // wiki: the coin limit is 20 in World
export const COIN_BONUS = 0.003;                      // top speed per coin: half the old game's 0.006 per coin, so 20 coins = the old 10 (approx)
export const WALLRIDE_MAX = 1.6;                      // "a short time" on the wiki (approx)
export const RAIL_SPEEDUP = 1.05;
export const INVULN = [1.0, 1.6];                     // invincibility after a hit, lightest to heaviest (1.6.0 note: it scales with weight; numbers approx)
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/* the 24 racers of Mario Kart World's main roster (wiki). w = weight 0 (light) .. 1 (heavy), approx; colours for the procedural models */
export const CHARS = [
  { id: "mario", name: "Mario", w: 0.5, c: ["#e52521", "#2a4fd6"] }, { id: "luigi", name: "Luigi", w: 0.5, c: ["#2fae3f", "#2a4fd6"] },
  { id: "peach", name: "Peach", w: 0.45, c: ["#ff8fc8", "#ffd34d"] }, { id: "daisy", name: "Daisy", w: 0.45, c: ["#ff9a2a", "#ffd34d"] },
  { id: "yoshi", name: "Yoshi", w: 0.45, c: ["#5ad14a", "#ffffff"] }, { id: "toad", name: "Toad", w: 0.25, c: ["#ffffff", "#e52521"] },
  { id: "toadette", name: "Toadette", w: 0.22, c: ["#ff8fc8", "#ffffff"] }, { id: "koopa", name: "Koopa Troopa", w: 0.3, c: ["#2fae3f", "#ffd34d"] },
  { id: "bowser", name: "Bowser", w: 1.0, c: ["#3f9a3f", "#f6a83a"] }, { id: "bowserjr", name: "Bowser Jr.", w: 0.5, c: ["#3f9a3f", "#ffffff"] },
  { id: "wario", name: "Wario", w: 0.9, c: ["#ffd21f", "#7a3fb8"] }, { id: "waluigi", name: "Waluigi", w: 0.6, c: ["#6a2fb8", "#1a1a2a"] },
  { id: "pauline", name: "Pauline", w: 0.5, c: ["#d61f3a", "#2a1a1a"] }, { id: "rosalina", name: "Rosalina", w: 0.65, c: ["#6fd6e8", "#f2f2ff"] },
  { id: "babymario", name: "Baby Mario", w: 0.1, c: ["#e52521", "#2a4fd6"] }, { id: "babyluigi", name: "Baby Luigi", w: 0.1, c: ["#2fae3f", "#2a4fd6"] },
  { id: "babypeach", name: "Baby Peach", w: 0.08, c: ["#ff8fc8", "#ffd34d"] }, { id: "babydaisy", name: "Baby Daisy", w: 0.08, c: ["#ffb02a", "#ffd34d"] },
  { id: "babyrosalina", name: "Baby Rosalina", w: 0.1, c: ["#6fd6e8", "#ffffff"] }, { id: "shyguy", name: "Shy Guy", w: 0.25, c: ["#e52521", "#ffffff"] },
  { id: "lakitu", name: "Lakitu", w: 0.3, c: ["#ffd21f", "#ffffff"] }, { id: "kingboo", name: "King Boo", w: 0.95, c: ["#f2f2ff", "#ffd21f"] },
  { id: "birdo", name: "Birdo", w: 0.55, c: ["#ff8fc8", "#e52521"] }, { id: "dk", name: "Donkey Kong", w: 0.95, c: ["#8a4f1f", "#e52521"] }
];
export const CHAR_BY_ID = Object.fromEntries(CHARS.map(c => [c.id, c]));

export function newKart(o) {
  const ch = CHAR_BY_ID[o.char] || CHARS[0];
  return {
    id: o.id || ch.id, char: ch.id, name: ch.name, w: ch.w, human: o.human == null ? -1 : o.human, n: o.n,
    seg: 0, s: o.s, lat: o.lat, psi: 0, v: 0, h: 0, vz: 0, air: false, airT: 0, ground: 0, onLedge: false,
    lapDone: 0, rawLap: 0, nextCp: 0, progress: 0, finished: false, finishTime: null, place: o.n + 1, eliminated: false, eliminatedAt: null,
    m: 1, mTarget: 1, focusPct: 50, focusHeld: false,
    drift: 0, driftT: 0, mt: 0, hop: 0, chargeHold: 0, charging: false, chargeT: 0, chargeLv: 0, jumpKind: null, lipT: 99, trickDone: false, landBoost: 0,
    boostT: 0, boostAdd: 0, starT: 0, megaT: 0, shrinkT: 0, ghostT: 0, bulletT: 0, goldT: 0, goldCd: 0, inkT: 0, kamekT: 0, frozenT: 0, spinT: 0, spinAng: 0, invT: 0, stallT: 0,
    coins: 0, items: [], roulette: null, prevItem: false, prevDrift: false, accelSince: null, rocket: false,
    rail: null, wall: null, look: false, surf: "road",
    stats: { n: 0, sum: 0, min: Infinity, max: -Infinity, ge50: 0, held: 0 },
    ai: o.ai || null
  };
}

/* the speed this kart may reach now (cap + boost add), and its acceleration */
export function speedLimits(g, k) {
  const human = k.human >= 0;
  let cap = human ? VMAX * k.m * (1 + COIN_BONUS * Math.min(k.coins, COIN_CAP)) : VMAX * k.ai.skill * g.rubber(k);
  if (k.shrinkT > 0) cap *= 0.7;
  if (k.kamekT > 0) cap *= 0.9;
  if (k.charging) cap *= CHARGE.speedCap;
  const protectedK = k.starT > 0 || k.bulletT > 0 || k.megaT > 0 || k.boostT > 0;
  if (!k.air && !protectedK) { if (k.surf === "offroad") cap *= 0.45; else if (k.surf === "sand") cap *= 0.72; else if (k.surf === "water") cap *= 0.7; }
  let add = k.boostT > 0 ? k.boostAdd : 0;
  if (k.starT > 0) add = Math.max(add, VMAX * 0.12);
  if (k.megaT > 0) add = Math.max(add, VMAX * 0.08);
  if (k.bulletT > 0) { cap = VMAX; add = VMAX * 0.5; }
  const accel = Math.max(ACC * (human ? k.m : 1), k.boostT > 0 || k.bulletT > 0 ? ACC * 2.5 : 0);
  return { top: cap + add, accel, cap };
}
export function giveBoost(k, add, secs) { k.boostAdd = Math.max(k.boostT > 0 ? k.boostAdd : 0, add); k.boostT = Math.max(k.boostT, secs); }

/* one physics step of one kart in track space. g: the race (track lookup, events, rubber band); inp: {steer, accel, brake, drift}. */
export function stepKart(g, k, inp, dt) {
  const T = g.trackOf(k), ev = (t, x) => g.ev(t, k, x);
  k._s0 = k.s; k._lat0 = k.lat;
  for (const key of ["boostT", "starT", "megaT", "shrinkT", "ghostT", "inkT", "kamekT", "frozenT", "invT", "stallT", "goldCd"]) if (k[key] > 0) { k[key] -= dt; if (k[key] < 0) k[key] = 0; }
  if (k.boostT <= 0) k.boostAdd = 0;
  if (k.goldT > 0) { k.goldT -= dt; if (k.goldT <= 0) { k.goldT = 0; if (k.items[0] && k.items[0].type === "golden") k.items.shift(); } }
  if (k.hop > 0) k.hop = Math.max(0, k.hop - dt);
  if (k.lipT < 99) k.lipT += dt;
  let steer = clamp(+inp.steer || 0, -1, 1), acc = !!inp.accel, brk = !!inp.brake, drift = !!inp.drift;
  const driftEdge = drift && !k.prevDrift; k.prevDrift = drift;
  if (k.bulletT > 0) {   // Bullet Bill flies the racing line
    k.bulletT -= dt; if (k.bulletT <= 0) { k.bulletT = 0; k.invT = 0.6; }
    const want = T.lineAt(k.s + 15).lat, d = Math.atan2(want - k.lat, 15); steer = clamp((d - k.psi) * 3, -1, 1); acc = true; brk = false; drift = false; k.drift = 0;
  }
  if (k.spinT > 0) { k.spinT -= dt; steer = 0; acc = false; brk = false; drift = false; k.drift = 0; k.charging = false; k.spinAng += dt * 9; if (k.spinT <= 0) { k.spinT = 0; k.spinAng = 0; k.invT = Math.max(k.invT, INVULN[0] + (INVULN[1] - INVULN[0]) * k.w); } }
  if (k.frozenT > 0) { steer *= 0.2; acc = false; }
  if ((g.state !== "racing" && !k.finished) || k.eliminated) { acc = false; steer = 0; drift = false; brk = k.eliminated; }
  if (k.stallT > 0) acc = false;   // burnout after an early start

  /* ---- rail ride: locked to the rail, a Mini-Turbo charges at twice the drift rate; the drift button hops off with a trick boost ---- */
  if (k.rail) {
    const r = k.rail; r.d += r.v * dt; r.charge += 2 * dt; k.v = r.v;
    k.s = T.wrapS(r.rail.from + r.d); k.lat = r.rail.lat; k.h = r.rail.h; k.air = false; k.psi = 0;
    if (driftEdge && r.d > 0.3) { k.rail = null; k.air = true; k.vz = 5; k.lat += k.lat > 0 ? -2.5 : 2.5; k.psi = k.lat > 0 ? -0.3 : 0.3; giveBoost(k, VMAX * 0.2, JUMP_BOOST); ev("trick", { from: "rail" }); ev("railend", { how: "hop" }); }
    else if (r.d >= r.rail.len) { const st = r.charge >= MT_T[2] ? 3 : r.charge >= MT_T[1] ? 2 : r.charge >= MT_T[0] ? 1 : 0; k.rail = null; k.air = true; k.vz = 2;
      if (st) { giveBoost(k, VMAX * MT_ADD[st - 1], MT_DUR[st - 1]); ev("miniturbo", { stage: st, from: "rail" }); } ev("railend", { how: "end", stage: st }); }
    k.mt = k.rail ? (r.charge >= MT_T[2] ? 3 : r.charge >= MT_T[1] ? 2 : r.charge >= MT_T[0] ? 1 : 0) : 0;
    return afterMove(g, k, T, 0, dt);
  }
  /* ---- wall ride: speed held for up to 1.6 s; the drift button tricks off (to the track, or to another wall within 10 m) ---- */
  if (k.wall) {
    const wl = k.wall; wl.t += dt; const wlat = T.wallLat(k.s);
    k.s = T.wrapS(k.s + k.v * dt); k.lat = wl.side * (wlat - 0.6); k.air = false; k.psi = 0;
    const def = T.wallAt(k.s, wl.side);
    if (def && def.railTop && k.h >= def.height - 0.3) {   // the top edge of a thin wall: a rail ride
      k.wall = null; startRail(g, k, { from: k.s, to: def.to, lat: wl.side * (wlat - 0.5), h: def.height, len: ((def.to - k.s) + T.L) % T.L, implicit: true }); return afterMove(g, k, T, 0, dt);
    }
    if (driftEdge) {
      const other = T.wallAt(k.s, -wl.side);
      k.wall = null;
      if (other && other.wallRide && 2 * wlat <= 10) { k.wall = { side: -wl.side, t: 0 }; ev("wallride", { side: -wl.side }); }
      else { k.air = true; k.vz = 4; k.psi = -wl.side * 0.45; giveBoost(k, VMAX * 0.2, JUMP_BOOST); ev("trick", { from: "wall" }); }
    } else if (!def || !def.wallRide || wl.t >= WALLRIDE_MAX) { k.wall = null; k.air = true; k.vz = 0; k.lat -= wl.side * 1.0; ev("wallfall"); }
    return afterMove(g, k, T, 0, dt);
  }

  /* ---- longitudinal ---- */
  const lim = speedLimits(g, k), top = lim.top;
  if (acc && !brk) { if (k.v < top) k.v = Math.min(top, k.v + lim.accel * dt); else k.v += (top - k.v) * Math.min(1, dt * 2.2); }
  else if (brk) { if (k.v > 0) k.v = Math.max(0, k.v - BRAKE * dt); else k.v = Math.max(-REVERSE * VMAX, k.v - ACC * 0.5 * dt); }
  else k.v -= Math.sign(k.v) * Math.min(Math.abs(k.v), COAST * dt);
  if (k.v > top && !acc) k.v += (top - k.v) * Math.min(1, dt * 1.2);
  if (k.surf === "ice" && !k.air) k.v *= 1;   // ice: speed kept; grip is reduced below

  /* ---- drift (Mini-Turbo), hop, Charge Jump ---- */
  if (driftEdge && !k.air && !k.charging) { k.hop = 0.22; ev("hop"); if (k.lipT <= TRICK_WINDOW) { k.trickDone = true; k.jumpKind = "trick"; ev("trick", { from: "ramp" }); } }
  if (k.air && driftEdge && k.lipT <= TRICK_WINDOW && !k.trickDone) { k.trickDone = true; k.jumpKind = "trick"; ev("trick", { from: "ramp" }); }
  const offroad = k.surf === "offroad" || k.surf === "sand";
  if (drift && !k.drift && !k.charging && !k.air && Math.abs(steer) > 0.25 && k.v > 12.6 && !offroad) { k.drift = steer > 0 ? 1 : -1; k.driftT = 0; ev("driftstart", { dir: k.drift }); }
  if (k.drift) {
    if (!drift || k.v < 10.2 || k.spinT > 0) { const st = k.driftT >= MT_T[2] ? 3 : k.driftT >= MT_T[1] ? 2 : k.driftT >= MT_T[0] ? 1 : 0;
      if (st) { giveBoost(k, VMAX * MT_ADD[st - 1], MT_DUR[st - 1]); ev("miniturbo", { stage: st }); } k.drift = 0; k.driftT = 0; }
    else k.driftT += dt;
  }
  k.mt = k.drift ? (k.driftT >= MT_T[2] ? 3 : k.driftT >= MT_T[1] ? 2 : k.driftT >= MT_T[0] ? 1 : 0) : 0;
  // Charge Jump: hold drift while driving straight (|steer| < 0.15) for 0.4 s; release to jump
  if (!k.drift && drift && !k.air && Math.abs(steer) < CHARGE.steerMax && k.spinT <= 0) { k.chargeHold += dt; if (!k.charging && k.chargeHold >= CHARGE.hold) { k.charging = true; k.chargeT = 0; k.chargeLv = 0; ev("chargestart"); } }
  else if (!drift || k.drift || k.air) k.chargeHold = 0;
  if (k.charging) {
    if (drift && !k.air && k.spinT <= 0) { k.chargeT += dt; const lv = k.chargeT >= CHARGE.levels[2] ? 3 : k.chargeT >= CHARGE.levels[1] ? 2 : k.chargeT >= CHARGE.levels[0] ? 1 : 0; if (lv > k.chargeLv) { k.chargeLv = lv; ev("chargelevel", { level: lv }); } }
    else { const lv = k.chargeLv; k.charging = false; k.chargeHold = 0;
      if (lv > 0 && !k.air) { k.air = true; k.vz = Math.sqrt(2 * GRAV * CHARGE.apex[lv - 1]); k.jumpKind = "charge"; k.landBoost = CHARGE.boost[lv - 1]; ev("chargejump", { level: lv }); } }
  }

  /* ---- steering ---- */
  const spdF = clamp(Math.abs(k.v) / (0.25 * VMAX), 0, 1) * (k.v < 0 ? -1 : 1), hiF = 1 - 0.22 * clamp(Math.abs(k.v) / (VMAX * 1.2), 0, 1);
  let w = k.drift ? 2.5 * (k.drift * 0.7 + steer * 0.55) * hiF : 2.5 * steer * spdF * hiF;   // a drift always turns; counter-steer widens it
  if (k.charging) w *= CHARGE.steerCap;
  if (k.air) w *= 0.5;
  if (k.surf === "ice" && !k.air) w *= 0.65;
  if (k.inkT > 0 && k.human < 0) w += Math.sin(g.t * 7 + k.n) * 0.15;   // ink: NPCs wobble a little (a human sees the ink on screen)
  return afterMove(g, k, T, w, dt);
}

/* kinematics in track space, ramps, rails, walls, ledges, surfaces. w: yaw rate (rad/s) */
function afterMove(g, k, T, w, dt) {
  const ev = (t, x) => g.ev(t, k, x);
  const prevS = k._s0 == null ? k.s : k._s0, a = T.at(k.s);
  if (!k.rail && !k.wall) {
    const dsdt = k.v * Math.cos(k.psi) / Math.max(0.2, 1 - a.k * k.lat);
    k.psi = wrapA(k.psi + w * dt - a.k * dsdt * dt);
    k.lat += k.v * Math.sin(k.psi) * dt;
    k.s = T.wrapS(k.s + dsdt * dt);
    if (!T.loop && k.s >= T.L - 1e-6) k.s = T.L;
  }
  let ds = k.s - prevS; if (T.loop) { if (ds > T.L / 2) ds -= T.L; else if (ds < -T.L / 2) ds += T.L; }
  k.lastDs = ds;
  /* ramps: crossing a lip launches; a drift press within 0.2 s of the lip is a trick (Jump Boost on landing) */
  if (!k.air && !k.rail && !k.wall && ds > 0) for (const r of T.ramps) {
    if (crossed(T, prevS, k.s, r.s) && Math.abs(k.lat - r.lat) <= r.width / 2) {
      k.air = true; k.vz = r.kind === "glide" ? 6 : 7.5; k.glide = r.kind === "glide"; k.lipT = 0; k.trickDone = false; k.jumpKind = null; ev(r.kind === "glide" ? "glide" : "jump");
    }
  }
  /* vertical: ground = road + ledge; airborne under gravity (a glider sinks slowly) */
  const sf = T.surface(k.s, k.lat), ground = sf.ground;
  if (k.air && !k.rail && !k.wall) {
    k.airT += dt; k.vz -= GRAV * (k.glide ? 0.22 : 1) * dt; k.h += k.vz * dt;
    if (k.h <= ground) { k.h = ground; land(g, k); }
  } else if (!k.rail && !k.wall) {
    if (ground > k.h + 0.25) {   // a ledge face from below: blocked like a wall (side face: slide along it; front face: a crash)
      const side = T.surface(k.s, k._lat0).ground <= k.h + 0.25, wasIn = T.surface(T.wrapS(prevS), k._lat0).ground > k.h + 0.25;
      if (wasIn) {   // pushed into the ledge from below (a bump, a hit): out to the nearer side edge
        const z = sf.ledge, lo = Math.min(z.lat0, z.lat1), hi = Math.max(z.lat0, z.lat1); k.lat = (k.lat - lo < hi - k.lat) ? lo - 0.3 : hi + 0.3;
      } else if (side) { k.lat = k._lat0; k.psi = Math.cos(k.psi) >= 0 ? 0 : Math.PI; k.v *= 0.97; }
      else { k.s = T.wrapS(prevS); k.lat = k._lat0; k.v *= 0.3; k.psi = 0; ev("wall", { ledge: true }); }
      k.drift = 0;
    } else if (ground < k.h - 0.05) { k.air = true; k.vz = 0; k.airT = 0; }   // drove off the ledge
    else k.h = ground;
  }
  k.surf = k.air ? "air" : T.surface(k.s, k.lat).kind;
  /* rails: touched from above (driven onto a low rail, fallen on, charge-jumped onto) */
  if (!k.rail && !k.wall) for (const r of T.rails) {
    const d = ((k.s - r.from) + (T.loop ? T.L : 0)) % (T.loop ? T.L : Infinity);
    if (d >= 0 && d < r.len - 2 && Math.abs(k.lat - r.lat) < 1.2 && k.v > 4 && ((k.air && k.vz <= 0 && k.h >= r.h - 0.3 && k.h <= r.h + 1.5) || (!k.air && r.h <= 0.6 && Math.abs(Math.sin(k.psi)) < 0.5))) {
      startRail(g, k, Object.assign({}, r, { d0: d })); break;
    }
  }
  /* walls: |lat| beyond the barrier. A wall-ride wall reached by a Jump Boost / Charge Jump (or a Feather) while facing within 60 deg attaches. */
  const wl = T.wallLat(k.s);
  if (!k.rail && !k.wall && Math.abs(k.lat) > wl - 1.0) {
    const side = k.lat > 0 ? 1 : -1, def = T.wallAt(k.s, side), facing = Math.abs(k.psi) <= Math.PI / 3 && Math.sin(k.psi) * side > 0;
    if (def && def.wallRide && k.air && (k.jumpKind === "trick" || k.jumpKind === "charge" || k.jumpKind === "feather") && facing) {
      k.wall = { side, t: 0 }; k.lat = side * (wl - 0.6); k.h = Math.max(k.h, 0.8); k.air = false; k.psi = 0; ev("wallride", { side });
    } else {
      k.lat = side * (wl - 1.0);
      const dn = Math.sin(k.psi) * side;
      if (dn > 0) { k.psi = Math.cos(k.psi) >= 0 ? 0 : Math.PI; k.v *= 1 - 0.45 * dn; k.drift = 0; k.driftT = 0; if (dn > 0.35) ev("wall"); }   // slide along the wall
    }
  }
  /* surfaces: boost pads (unscaled by focus), deep water (back to the road), shallow water splashes */
  if (!k.air && !k.rail) {
    if (k.surf === "boost") { if (k.padT == null || g.t - k.padT > 0.5) { giveBoost(k, VMAX * 0.3, 1.0); ev("boost", { pad: true }); } k.padT = g.t; }
    else if (k.surf === "deep") { ev("respawn"); k.lat = T.lineAt(k.s).lat; k.v = 0; k.psi = 0; k.spinT = 0; k.stallT = 1.2; k.h = 0; }
    else if (k.surf === "water" && Math.abs(k.v) > 5 && (g.frame + k.n) % 20 === 0) ev("splash");
  }
  return ds;
}
function crossed(T, a, b, x) { if (T.loop) { const d = ((b - a) + T.L) % T.L, e = ((x - a) + T.L) % T.L; return e > 0 && e <= d && d < T.L / 2; } return a < x && b >= x; }
export function startRail(g, k, r) {
  const v = Math.max(Math.abs(k.v), 10) * RAIL_SPEEDUP;
  k.rail = { rail: r, d: r.d0 || 0, v, charge: 0 }; k.air = false; k.vz = 0; k.drift = 0; k.charging = false; k.wall = null; g.ev("railstart", k, { implicit: !!r.implicit });
}
function land(g, k) {
  const ev = (t, x) => g.ev(t, k, x);
  k.air = false; k.vz = 0; k.glide = false; ev("land", { airT: k.airT }); k.airT = 0;
  if (k.trickDone) { giveBoost(k, VMAX * 0.2, JUMP_BOOST); ev("boost", { trick: true }); }
  if (k.landBoost > 0) { giveBoost(k, VMAX * 0.25, k.landBoost); ev("boost", { charge: true }); }
  k.trickDone = false; k.landBoost = 0; k.jumpKind = null; k.lipT = 99;
}
