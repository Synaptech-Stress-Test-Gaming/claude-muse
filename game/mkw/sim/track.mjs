/* game/mkw/sim/track.mjs: the track tool. A course is data (game/mkw/courses/*.mjs); buildTrack() turns it into a sampled road.
   Course data:
     { id, name, type: "loop" | "link", laps, width: 16, margin: 6,
       ctrl: [{ p: [x, y, z], w?, bank? (deg, tilts toward the inside of the bend), m? (off-road margin to the wall, m) }],   // centripetal Catmull-Rom
       zones: [{ from, to, lat0, lat1, kind }],            // offroad | boost | water | deep | ice | sand | ledge (ledge: h = its height)
       walls: [{ from, to, side: -1 | 1, height, wallRide?, railTop? }],
       rails: [{ from, to, lat, h }],                     // built into pts: [[x, y, z], ...]
       ramps: [{ s, lat, width, kind: "jump" | "glide" }], boostPads: [{ s, lat }], itemBoxes: [{ s, lats: [...], double? }], coins: [{ s, lat }],
       chargeSpots: [{ s, lat }], checkpoints: [s, ...], start: { s, rows: 8, cols: 3 }, aiLine: [{ s, lat, drift?, use? }], scenery: [...], theme }
   Units: metres. Track space: s = distance along the centre line, lat = sideways offset (positive = LEFT of the driving direction),
   h = height above the road surface. The ground plane is x/z, y is up. Heading th = atan2(dz, dx); curvature k = dth/ds (positive = left bend).
   Karts move in track space, so a bridge over the same course is resolved by continuity along s (never by the nearest point in plan view). */
const TAU = Math.PI * 2;
const wrapA = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const lerp = (a, b, f) => a + (b - a) * f;
const D = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

function catmull(p0, p1, p2, p3, u) {   // centripetal (alpha 0.5), Barry-Goldman form
  const e = 1e-6, t0 = 0, t1 = t0 + Math.sqrt(Math.max(e, D(p0, p1))), t2 = t1 + Math.sqrt(Math.max(e, D(p1, p2))), t3 = t2 + Math.sqrt(Math.max(e, D(p2, p3)));
  const t = t1 + u * (t2 - t1), out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const A1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c], A2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c], A3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
    const B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2, B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
    out[c] = (t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2;
  }
  return out;
}

export function buildTrack(def) {
  const loop = def.type !== "link";
  const W0 = def.width || 16, M0 = def.margin == null ? 6 : def.margin;
  const C = def.ctrl.map(c => ({ p: c.p, w: c.w || W0, bank: c.bank || 0, m: c.m == null ? M0 : c.m }));
  const n = C.length;
  const P = i => { if (loop) return C[((i % n) + n) % n].p; if (i < 0) return C[0].p.map((v, c) => 2 * v - C[1].p[c]); if (i >= n) return C[n - 1].p.map((v, c) => 2 * v - C[n - 2].p[c]); return C[i].p; };
  const A = i => loop ? C[((i % n) + n) % n] : C[Math.max(0, Math.min(n - 1, i))];
  // dense sampling, then uniform resampling at about 1 m
  const dense = [], SUB = 48, segs = loop ? n : n - 1;
  for (let i = 0; i < segs; i++) for (let j = 0; j < SUB; j++) {
    const u = j / SUB, q = catmull(P(i - 1), P(i), P(i + 1), P(i + 2), u), a = A(i), b = A(i + 1), sm = u * u * (3 - 2 * u);
    dense.push({ p: q, w: lerp(a.w, b.w, sm), bank: lerp(a.bank, b.bank, sm), m: lerp(a.m, b.m, sm) });
  }
  if (!loop) { const a = A(n - 1); dense.push({ p: C[n - 1].p.slice(), w: a.w, bank: a.bank, m: a.m }); }
  const cum = [0]; for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + D(dense[i - 1].p, dense[i].p));
  const Ld = loop ? cum[cum.length - 1] + D(dense[dense.length - 1].p, dense[0].p) : cum[cum.length - 1];
  const N = Math.max(8, Math.round(Ld)), ds = Ld / N, NS = loop ? N : N + 1;
  const X = new Float64Array(NS), Y = new Float64Array(NS), Z = new Float64Array(NS), Wd = new Float64Array(NS), Bk = new Float64Array(NS), Mg = new Float64Array(NS);
  let j = 0;
  for (let i = 0; i < NS; i++) {
    const s = Math.min(i * ds, Ld - 1e-9);
    while (j < dense.length - 1 && cum[j + 1] <= s) j++;
    const a = dense[j], b = j + 1 < dense.length ? dense[j + 1] : dense[0], segLen = (j + 1 < dense.length ? cum[j + 1] : Ld) - cum[j], f = segLen > 0 ? (s - cum[j]) / segLen : 0;
    X[i] = lerp(a.p[0], b.p[0], f); Y[i] = lerp(a.p[1], b.p[1], f); Z[i] = lerp(a.p[2], b.p[2], f);
    Wd[i] = lerp(a.w, b.w, f); Bk[i] = lerp(a.bank, b.bank, f); Mg[i] = lerp(a.m, b.m, f);
  }
  const idx = i => loop ? ((i % NS) + NS) % NS : Math.max(0, Math.min(NS - 1, i));
  const TH = new Float64Array(NS), SL = new Float64Array(NS), K = new Float64Array(NS);
  for (let i = 0; i < NS; i++) { const a = idx(i - 1), b = idx(i + 1), span = (b - a + (loop && b < a ? NS : 0)) * ds || ds;
    TH[i] = Math.atan2(Z[b] - Z[a], X[b] - X[a]); SL[i] = (Y[b] - Y[a]) / span; }
  for (let i = 0; i < NS; i++) { const a = idx(i - 1), b = idx(i + 1), span = (b - a + (loop && b < a ? NS : 0)) * ds || ds; K[i] = wrapA(TH[b] - TH[a]) / span; }
  { const k2 = Float64Array.from(K); for (let i = 0; i < NS; i++) { let s = 0, c = 0; for (let d = -3; d <= 3; d++) { const q = idx(i + d); s += k2[q]; c++; } K[i] = s / c; } }   // light smoothing of the curvature

  const T = { def, id: def.id, name: def.name, loop, L: Ld, N: NS, ds, X, Y, Z, TH, K, SL, Wd, Bk, Mg, laps: def.laps || 3 };
  T.wrapS = s => loop ? ((s % Ld) + Ld) % Ld : Math.max(0, Math.min(Ld, s));
  T.at = function (s) {
    s = T.wrapS(s); let f = s / ds, i = Math.floor(f); f -= i; if (!loop && i >= NS - 1) { i = NS - 2; f = 1; }
    const a = idx(i), b = idx(i + 1), th = TH[a] + wrapA(TH[b] - TH[a]) * f, fx = Math.cos(th), fz = Math.sin(th);
    return { s, x: lerp(X[a], X[b], f), y: lerp(Y[a], Y[b], f), z: lerp(Z[a], Z[b], f), th, fx, fz, nx: -fz, nz: fx, k: lerp(K[a], K[b], f), w: lerp(Wd[a], Wd[b], f),
      bank: lerp(Bk[a], Bk[b], f), m: lerp(Mg[a], Mg[b], f), slope: lerp(SL[a], SL[b], f) };
  };
  const inS = (s, from, to) => { if (from <= to) return s >= from && s <= to; return s >= from || s <= to; };   // spans may cross the line on a loop
  T.inS = inS;
  const zones = (def.zones || []).slice();
  for (const b of def.boostPads || []) zones.push({ from: T.wrapS(b.s - 2), to: T.wrapS(b.s + 2), lat0: b.lat - 1.6, lat1: b.lat + 1.6, kind: "boost" });
  T.zones = zones;
  /* surface at a point: { kind, ground } where ground is the extra height of a ledge (0 elsewhere) */
  T.surface = function (s, lat) {
    s = T.wrapS(s); let kind = null, ground = 0, ledge = null;
    for (const z of zones) if (inS(s, z.from, z.to) && lat >= Math.min(z.lat0, z.lat1) && lat <= Math.max(z.lat0, z.lat1)) {
      if (z.kind === "ledge") { if ((z.h || 2) > ground) { ground = z.h || 2; ledge = z; } if (!kind) kind = "road"; } else if (!kind || kind === "road") kind = z.kind; }
    if (!kind) { const a = T.at(s); kind = Math.abs(lat) <= a.w / 2 ? "road" : "offroad"; }
    return { kind, ground, ledge };
  };
  T.surfaceY = function (s, lat, a) { a = a || T.at(s); return a.y - lat * Math.tan(a.bank * Math.PI / 180) * Math.sign(a.k); };
  T.toWorld = function (s, lat, h) { const a = T.at(s); return { x: a.x + a.nx * lat, y: T.surfaceY(s, lat, a) + (h || 0), z: a.z + a.nz * lat, th: a.th }; };
  T.wallLat = (s, a) => { a = a || T.at(s); return a.w / 2 + a.m; };
  T.wallAt = function (s, side) { s = T.wrapS(s); for (const w of def.walls || []) if (w.side === side && inS(s, w.from, w.to)) return w; return null; };
  /* nearest centre-line sample within +-win metres of a hint (continuity search: used for rails and checks, never for kart physics) */
  T.project = function (x, y, z, hintS, win) {
    win = win || 40; let best = null, bd = Infinity;
    const i0 = Math.round(T.wrapS(hintS) / ds), w = Math.round(win / ds);
    for (let d = -w; d <= w; d++) { const i = idx(i0 + d), dd = (X[i] - x) ** 2 + (Z[i] - z) ** 2 + 4 * (Y[i] - y) ** 2; if (dd < bd) { bd = dd; best = i; } }
    const s = best * ds, a = T.at(s), lat = (x - a.x) * a.nx + (z - a.z) * a.nz;
    return { s, lat, h: y - T.surfaceY(s, lat, a) };
  };
  T.rails = (def.rails || []).map(r => { const pts = [], len = ((r.to - r.from) + (loop && r.to < r.from ? Ld : 0)); for (let d = 0; d <= len + 1e-9; d += 2) { const w = T.toWorld(r.from + d, r.lat, r.h); pts.push([w.x, w.y, w.z]); }
    return Object.assign({}, r, { len, pts }); });
  T.ramps = (def.ramps || []).slice(); T.itemBoxes = (def.itemBoxes || []).slice(); T.coins = (def.coins || []).slice(); T.chargeSpots = (def.chargeSpots || []).slice();
  T.checkpoints = (def.checkpoints || []).slice(); T.start = Object.assign({ s: 0, rows: 8, cols: 3 }, def.start || {});
  T.aiLine = (def.aiLine || []).slice().sort((a, b) => a.s - b.s);
  /* racing line: lateral target at s (linear between aiLine points; 0 with none) */
  T.lineAt = function (s) {
    const L = T.aiLine; if (!L.length) return { lat: 0 };
    s = T.wrapS(s); let i = L.findIndex(p => p.s > s); if (i < 0) i = loop ? 0 : L.length - 1;
    const b = L[i], a = L[(i - 1 + L.length) % L.length]; if (!loop && i === 0) return b;
    const span = ((b.s - a.s) + Ld) % Ld || Ld, f = (((s - a.s) + Ld) % Ld) / span;
    return { lat: lerp(a.lat, b.lat, Math.min(1, f)), drift: f < 0.5 ? a.drift : b.drift, use: a.use && f < 0.5 ? a.use : null, a, b };
  };
  T.walls = def.walls || [];
  return T;
}

/* grid slots: rows of `cols`, 6 m apart, the first row just behind the start line; returns [{s, lat}] for places 1..rows*cols */
export function gridSlots(T, count) {
  const st = T.start, cols = st.cols || 3, out = [];
  for (let i = 0; i < count; i++) { const row = Math.floor(i / cols), col = i % cols, back = 4 + row * 6 + col * 2, a = T.at(st.s - back);   // staggered: each place a little behind the one before
    const lane = Math.min(a.w / 2 - 1.5, 4.6); out.push({ s: T.wrapS(st.s - back), lat: (1 - col) * lane }); }
  return out;
}

/* course validation for test/track.test.mjs: returns { problems: [...], stats } */
export function validateTrack(T, opts) {
  opts = opts || {}; const P = [], def = T.def;
  if (T.loop) {
    const a = T.at(0), b = T.at(T.L - 1e-6), gap = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), dth = Math.abs(wrapA(a.th - b.th)) * 180 / Math.PI;
    if (gap > 0.5) P.push("loop does not close: " + gap.toFixed(2) + " m");
    if (dth > 2) P.push("loop tangent does not close: " + dth.toFixed(2) + " deg");
  }
  const cps = T.checkpoints; for (let i = 1; i < cps.length; i++) if (!(cps[i] > cps[i - 1])) P.push("checkpoints not increasing at " + i);
  if (cps.some(s => s <= 0 || s >= T.L)) P.push("a checkpoint is outside (0, L)");
  const slots = gridSlots(T, 24);
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) { const a = T.toWorld(slots[i].s, slots[i].lat, 0), b = T.toWorld(slots[j].s, slots[j].lat, 0);
    if (Math.hypot(a.x - b.x, a.z - b.z) < 2.6) P.push("grid slots " + i + " and " + j + " are closer than 2.6 m"); }
  slots.forEach((g, i) => { if (T.surface(g.s, g.lat).kind !== "road") P.push("grid slot " + i + " is not on the road"); });
  const onTrack = (what, s, lat) => { const a = T.at(s); if (Math.abs(lat) > a.w / 2 + 0.01) P.push(what + " at s " + s.toFixed(0) + " lat " + lat.toFixed(1) + " is off the road"); };
  (T.def.itemBoxes || []).forEach(b => b.lats.forEach(l => onTrack("item box", b.s, l)));
  (T.def.coins || []).forEach(c => onTrack("coin", c.s, c.lat));
  (T.def.boostPads || []).forEach(c => onTrack("boost pad", c.s, c.lat));
  (T.def.ramps || []).forEach(c => onTrack("ramp", c.s, c.lat));
  let maxSlope = 0; for (let i = 0; i < T.N; i++) maxSlope = Math.max(maxSlope, Math.abs(Math.atan(T.SL[i])) * 180 / Math.PI);
  if (maxSlope > 35) P.push("ground slope " + maxSlope.toFixed(1) + " deg above 35");
  // minimap: projection to x/z, scaled to 200 px; no degenerate (zero-length) segments
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity; for (let i = 0; i < T.N; i++) { minX = Math.min(minX, T.X[i]); maxX = Math.max(maxX, T.X[i]); minZ = Math.min(minZ, T.Z[i]); maxZ = Math.max(maxZ, T.Z[i]); }
  const sc = 200 / Math.max(maxX - minX, maxZ - minZ, 1); let degenerate = 0, step = Math.max(1, Math.round(10 / T.ds));
  for (let i = 0; i + step < T.N; i += step) if (Math.hypot(T.X[i + step] - T.X[i], T.Z[i + step] - T.Z[i]) * sc < 0.05) degenerate++;
  if (degenerate) P.push(degenerate + " degenerate minimap segments");
  return { problems: P, stats: { L: T.L, maxSlope, mapScale: sc } };
}
