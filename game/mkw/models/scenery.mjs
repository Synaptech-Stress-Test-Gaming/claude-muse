/* game/mkw/models/scenery.mjs: world geometry from a built track (pure; Node can build it). buildWorld(T, theme, seed) ->
   { meshes: [{ name, geo, mat }], props: { kind: [[x, y, z, rotY, scale], ...] }, lamps: [[x, y, z], ...], bounds }
   Road ribbon (lane dashes, the checkered line), kerbs, the off-road strip, barriers, the wall-ride wall, embankments, the bridge deck and its
   pillars, rails, ramps, the ledge, boost pads, the start gate (countdown lamps), terrain. Props (trees, bushes, rocks, buildings, stands,
   crowds, flags) are placed by a seeded scatter clear of every part of the road, and drawn instanced by the renderer. Geos may carry uv. */
import * as K from "./kit.mjs";
import { rng } from "../sim/rng.mjs";
const C = K.rgb;
function strip(T, lat0, lat1, h0, h1, step, color, opt) {   // a ribbon between two lateral offsets, every `step` metres; h: height above the road surface
  opt = opt || {}; const g = Object.assign(K.geo(), { uv: [] }), N = Math.max(2, Math.round(T.L / step)), rows = T.loop ? N : N + 1, cols = opt.cols || 1;
  for (let r = 0; r < rows; r++) { const s = Math.min(T.L, r * T.L / N);
    const F = v => typeof v === "function" ? v(s) : v, L0 = F(lat0), L1 = F(lat1), H0 = F(h0), H1 = F(h1);   // offsets and heights may vary along s
    for (let c = 0; c <= cols; c++) { const f = c / cols, lat = L0 + (L1 - L0) * f, h = H0 + (H1 - H0) * f, w = T.toWorld(s, lat, h), a = T.at(s);
      const col = opt.paint ? C(opt.paint(s, lat) || color) : C(color);
      g.pos.push(w.x, w.y, w.z); g.nrm.push(0, 1, 0); g.col.push(col[0], col[1], col[2]); g.uv.push(lat / (opt.uvs || 4), s / (opt.uvs || 4)); void a; } }
  for (let r = 0; r < N; r++) { const r2 = T.loop ? (r + 1) % rows : r + 1; for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + 1, d = r2 * (cols + 1) + c, e = d + 1;
    g.idx.push(a, d, b, b, d, e); } }
  // face up (or down for undersides) whatever the direction of the lateral offsets
  const want = opt.down ? -1 : 1; let ny = 0; for (let t = 0; t < Math.min(g.idx.length, 300); t += 3) { const P = i => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], A = P(g.idx[t]), B = P(g.idx[t + 1]), Cc = P(g.idx[t + 2]);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]]; ny += u[2] * v[0] - u[0] * v[2]; }
  if (ny * want < 0) for (let t = 0; t < g.idx.length; t += 3) { const x = g.idx[t + 1]; g.idx[t + 1] = g.idx[t + 2]; g.idx[t + 2] = x; }
  return K.smoothNormals(g);
}
/* a vertical wall following the track at lateral offset lat (side: +1 left, -1 right), from s0 to s1 */
function wallStrip(T, side, s0, s1, height, color, step, paint) {
  const g = Object.assign(K.geo(), { uv: [] }), len = ((s1 - s0) + (T.loop && s1 < s0 ? T.L : 0)), N = Math.max(1, Math.round(len / step));
  for (let r = 0; r <= N; r++) { const s = T.wrapS(s0 + len * r / N), lat = side * T.wallLat(s), base = T.toWorld(s, lat, -0.4), a = T.at(s);
    for (const [hh, k] of [[-0.4, 0], [height, 1]]) { const w = T.toWorld(s, lat, hh), c = C(paint ? paint(s, k) || color : color); g.pos.push(w.x, w.y, w.z); g.nrm.push(-side * a.nx, 0, -side * a.nz); g.col.push(c[0], c[1], c[2]); g.uv.push(s / 4, hh / 4); } void base; }
  for (let r = 0; r < N; r++) { const a = r * 2, b = a + 1, d = a + 2, e = a + 3; if (side > 0) g.idx.push(a, b, d, b, e, d); else g.idx.push(a, d, b, b, d, e); }
  return g;
}
const PROPS = {
  tree: () => K.combine(K.translate(K.cylinder(0.25, 0.35, 3, "#7a4a24", 0.4), 0, 1.5, 0), K.translate(K.sphere(2.2, "#3f9a3f", 0.5, 2.6, 2.2), 0, 4.6, 0), K.translate(K.sphere(1.5, "#4fb04a", 0.4), 0.6, 6.4, 0.3)),
  pine: () => K.combine(K.translate(K.cylinder(0.22, 0.3, 2, "#6a3a1a", 0.4), 0, 1, 0), K.translate(K.cone(2.2, 3.2, "#2f7a3a", 0.4), 0, 3.2, 0), K.translate(K.cone(1.6, 2.6, "#358a42", 0.4), 0, 5, 0)),
  bush: () => K.combine(K.translate(K.sphere(1.1, "#3f9a3f", 0.4), 0, 0.7, 0), K.translate(K.sphere(0.8, "#4fb04a", 0.4), 0.9, 0.6, 0.2), K.translate(K.sphere(0.7, "#46a644", 0.4), -0.8, 0.5, -0.3)),
  rock: () => K.paint(K.translate(K.sphere(1.3, "#8a8a86", 0.4, 0.9, 1.1), 0, 0.5, 0), p => p[1] > 1.1 ? "#9a9a94" : null),
  building: () => { const g = K.translate(K.box(8, 10, 8, "#e8d8b8"), 0, 5, 0); K.merge(g, K.translate(K.cone(6.3, 3.5, "#c8503a", 0.3), 0, 11.7, 0));
    for (let y = 2; y < 10; y += 3) for (const x of [-2.5, 0, 2.5]) for (const s of [1, -1]) K.merge(g, K.translate(K.box(1.3, 1.6, 0.1, "#5a7ab8"), x, y, s * 4.02)); return g; },
  stand: () => { const g = K.geo(); for (let i = 0; i < 5; i++) K.merge(g, K.translate(K.box(24, 0.6, 1.4, i % 2 ? "#d8d8d8" : "#b8b8c0"), 0, 0.3 + i * 0.6, -i * 1.4)); K.merge(g, K.translate(K.box(24, 0.4, 8, "#3a5ab8"), 0, 5.4, -3)); return g; },
  fan: () => K.combine(K.translate(K.capsule(0.22, 0.4, "#ffffff", 0.3), 0, 0.5, 0), K.translate(K.sphere(0.2, "#f6c49a", 0.3), 0, 1.05, 0)),
  flag: () => K.combine(K.translate(K.cylinder(0.05, 0.05, 5, "#d8d8d8", 0.3), 0, 2.5, 0), K.translate(K.box(1.6, 1, 0.04, "#ffffff"), 0.8, 4.4, 0)),
  sign: () => K.combine(K.translate(K.cylinder(0.08, 0.08, 2.4, "#8a8a8a", 0.3), 0, 1.2, 0), K.translate(K.box(2, 1, 0.12, "#ffd21f"), 0, 2.6, 0)),
  palm: () => K.combine(K.translate(K.rotate(K.cylinder(0.2, 0.3, 6, "#a8784a", 0.4), 0, 0, 0.12), 0.35, 3, 0), ...[0, 1, 2, 3, 4].map(i => K.translate(K.rotate(K.scale(K.sphere(1.6, "#3fa04a", 0.3), 1, 0.15, 0.4), 0.4, i * 1.25, 0), 0.7 + Math.cos(i * 1.25) * 1.2, 6, Math.sin(i * 1.25) * 1.2))),
  hill: () => K.paint(K.sphere(60, "#5aa84a", 0.6, 22, 60), p => p[1] > 15 ? "#6ab85a" : null),
  mountain: () => K.paint(K.cone(80, 110, "#7a7a86", 0.5), p => p[1] > 20 ? "#f2f6fa" : null)
};
export const PROP_KINDS = Object.keys(PROPS);
export function propGeo(kind) { return PROPS[kind](); }

export function buildWorld(T, theme, seed) {
  theme = theme || {}; const meshes = [], props = {}, lamps = [], add = (name, geo, mat) => meshes.push({ name, geo, mat });
  const W = s => T.at(s).w / 2;
  // road: lane dashes and the checkered line painted in
  add("road", strip(T, -8, 8, 0.01, 0.01, 0.75, "#ffffff", { cols: 8, uvs: 4, paint: (s, lat) => {
    const near = Math.min(T.wrapS(s), T.L - T.wrapS(s)); if (T.loop && near < 1.6) return ((Math.floor(lat) + Math.floor(s * 1.2)) & 1) ? "#ffffff" : "#1a1a1a";
    return Math.abs(lat) < 0.2 && Math.floor(s / 4) % 2 === 0 ? "#f2f2f2" : "#9a9aa2"; } }), "road");
  // kerbs and the off-road strip (sand on the coast theme)
  for (const side of [1, -1]) {
    add("kerb", strip(T, side * 8, side * 8.9, 0.03, 0.06, 0.75, "#ffffff", { paint: s => Math.floor(s / 2) % 2 ? "#e52521" : "#f6f6f6", flip: side < 0 }), "rubber");
    add("verge", strip(T, side * 8.9, side * 13.2, 0.0, 0.0, 1, theme.verge || "#ffffff", { uvs: 3, flip: side < 0 }), theme.vergeMat || "grass");
  }
  // barriers: white/blue panels; the wall-ride walls are tall and painted with chevrons
  const special = (T.walls || []);
  for (const side of [1, -1]) {
    let s = 0; const segs = [];
    for (const w of special.filter(w => w.side === side)) { segs.push([s, w.from, null]); segs.push([w.from, w.to, w]); s = w.to; }
    segs.push([s, T.loop ? T.L : T.L, null]);
    for (const [a, b, w] of segs) { if (b - a < 1) continue;
      if (w) { add("wallride", wallStrip(T, side, a, b, w.height, "#2a5ae0", 1, (s, k) => (Math.floor(s / 3) % 2) ? "#ffd21f" : "#2a5ae0"), "paint");
        if (w.railTop) add("walltop", K.combine(...railTube(T, a, b, side * (T.wallLat(a) - 0.05), w.height + 0.05)), "metal"); }
      else add("barrier", wallStrip(T, side, a, b, 0.9, "#ffffff", 2, (s, k) => k ? (Math.floor(s / 4) % 2 ? "#2a5ae0" : "#ffffff") : "#8a8a96"), "plastic");
    }
  }
  // embankments down to the terrain (skipped on decks); the deck underside and pillars where the road is high with no margin
  const deck = s => T.at(s).m < 1.5;   // bridge decks: no embankment (pillars below instead)
  for (const side of [1, -1]) add("bank", strip(T, s => side * (deck(s) ? T.wallLat(s) : 14), s => side * (deck(s) ? T.wallLat(s) : 14 + Math.max(4, (T.at(s).y + 1.1) * 2.2)), 0.0,
    s => deck(s) ? 0 : -(T.at(s).y + 1.1) + T.surfaceY(s, 0) - T.at(s).y, 3, theme.bank || "#ffffff", { flip: side < 0, uvs: 4 }), theme.vergeMat || "grass");
  const deckPts = []; for (let s = 0; s < T.L; s += 10) { const a = T.at(s); if (a.m < 1.5 && a.y > 2) deckPts.push(s); }
  if (deckPts.length) {
    const dk = K.geo(); for (const s of deckPts) for (const lat of [-6, 0, 6]) { const w = T.toWorld(s, lat, 0), h = Math.max(0.5, w.y + 0.3); K.merge(dk, K.translate(K.box(1.2, h, 1.2, "#c8c4b8"), w.x, w.y - h / 2 - 0.3, w.z)); }
    add("pillars", dk, "concrete");
    // the underside: a thick slab under the road across the deck span
    add("deckUnder", strip(T, s => deck(s) ? -9.2 : 0, s => deck(s) ? 9.2 : 0, -0.6, -0.6, 2, "#b8b4a8", { down: true }), "concrete");
  }
  // rails: a tube along each rail, with posts
  for (const r of T.rails) add("rail", K.combine(...railTube(T, r.from, r.from + r.len, r.lat, r.h)), "metal");
  // ramps: wedges up to the lip
  for (const r of T.ramps) { const g = K.geo(); const n = 6; for (let i = 0; i < n; i++) { const s0 = r.s - 5 + i * 5 / n, s1 = r.s - 5 + (i + 1) * 5 / n, h0 = 0.8 * i / n, h1 = 0.8 * (i + 1) / n;
      const q = quad(T.toWorld(s0, r.lat - r.width / 2, h0), T.toWorld(s0, r.lat + r.width / 2, h0), T.toWorld(s1, r.lat + r.width / 2, h1), T.toWorld(s1, r.lat - r.width / 2, h1), i % 2 ? "#ffd21f" : "#2a5ae0"); K.merge(g, q); }
    add("ramp", g, r.kind === "glide" ? "glow" : "paint"); }
  // ledges (raised lanes) and boost pads
  for (const z of T.zones) {
    if (z.kind === "ledge") { add("ledgeTop", strip(sliceTrack(T, z.from, z.to), Math.min(z.lat0, z.lat1), Math.max(z.lat0, z.lat1), z.h, z.h, 1, "#b8b0a0", { uvs: 3 }), "concrete");
      const face = sliceTrack(T, z.from, z.to); add("ledgeFace", strip(face, Math.max(z.lat0, z.lat1), Math.max(z.lat0, z.lat1) + 0.01, 0, z.h, 1, "#8a8476", {}), "stone"); }
    if (z.kind === "boost") add("boost", strip(sliceTrack(T, z.from, z.to), z.lat0, z.lat1, 0.03, 0.03, 0.5, "#ff9a1a", { cols: 4, paint: (s, lat) => (Math.abs(lat - (z.lat0 + z.lat1) / 2) * 1.2 + ((s - z.from) % 2)) % 2 < 1 ? "#ffd21a" : "#ff6a1a" }), "glow");
  }
  // start gate with three countdown lamps
  { const a = T.at(T.start.s), g = K.geo(), x = (lat, h) => T.toWorld(T.start.s, lat, h);
    for (const lat of [-10, 10]) { const p = x(lat, 0); K.merge(g, K.translate(K.box(0.8, 7, 0.8, "#e8e8f0"), p.x, p.y + 3.5, p.z)); }
    const top = x(0, 7); const beam = K.box(21, 1.2, 1, "#2a2a32"); K.rotate(beam, 0, -a.th + Math.PI / 2, 0); K.translate(beam, top.x, top.y, top.z); K.merge(g, beam);
    add("gate", g, "paint");
    for (const lat of [-2.2, 0, 2.2]) { const p = x(lat, 6.4); lamps.push([p.x - a.fx * 0.6, p.y, p.z - a.fz * 0.6]); } }
  // terrain
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (let i = 0; i < T.N; i++) { lo[0] = Math.min(lo[0], T.X[i]); lo[1] = Math.min(lo[1], T.Z[i]); hi[0] = Math.max(hi[0], T.X[i]); hi[1] = Math.max(hi[1], T.Z[i]); }
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[1] + hi[1]) / 2, ext = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2 + 600;
  const terr = Object.assign(K.translate(K.box(ext * 2, 0.2, ext * 2, theme.terrain || "#ffffff"), cx, -1.1, cz), {}); terr.uv = []; for (let i = 0; i < terr.pos.length; i += 3) terr.uv.push(terr.pos[i] / 6, terr.pos[i + 2] / 6);
  add("terrain", terr, theme.terrainMat || "grass");
  // props, seeded, clear of the road (coarse grid of the centre line)
  const rnd = rng(seed || 7), cell = 24, grid = new Map(), key = (x, z) => Math.floor(x / cell) + "," + Math.floor(z / cell);
  for (let i = 0; i < T.N; i += 2) { const k = key(T.X[i], T.Z[i]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  const clear = (x, z, r) => { const cx0 = Math.floor(x / cell), cz0 = Math.floor(z / cell); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const i of grid.get((cx0 + dx) + "," + (cz0 + dz)) || []) if (Math.hypot(T.X[i] - x, T.Z[i] - z) < 16 + r) return false; return true; };
  const put = (kind, x, z, s) => { (props[kind] = props[kind] || []).push([x, -1, z, rnd() * Math.PI * 2, s || 1]); };
  const kinds = theme.props || ["tree", "tree", "bush", "pine", "rock"];
  for (let s = 0; s < T.L; s += 7) for (const side of [1, -1]) { if (rnd() < 0.35) continue; const a = T.at(s), off = 20 + rnd() * 70, x = a.x + a.nx * side * off, z = a.z + a.nz * side * off;
    if (clear(x, z, 3)) put(kinds[Math.floor(rnd() * kinds.length)], x, z, 0.8 + rnd() * 0.6); }
  for (let i = 0; i < 26; i++) { const ang = i / 26 * Math.PI * 2, R = ext - 250 + rnd() * 120; put(theme.far || "hill", cx + Math.cos(ang) * R, cz + Math.sin(ang) * R, 0.8 + rnd() * 0.8); }
  // stands, fans and flags along the start straight
  { const a = T.at(T.start.s + 25); for (const side of [1, -1]) { const x = a.x + a.nx * side * 26, z = a.z + a.nz * side * 26; (props.stand = props.stand || []).push([x, T.toWorld(T.start.s + 25, 0, 0).y - 0.4, z, -a.th + Math.PI / 2 + (side > 0 ? Math.PI : 0), 1]);
      for (let i = 0; i < 40; i++) { const u = (i % 10) - 4.5, row = Math.floor(i / 10); const px = x + a.fx * u * 2.2 - a.nx * side * row * 1.4, pz = z + a.fz * u * 2.2 - a.nz * side * row * 1.4; (props.fan = props.fan || []).push([px, T.toWorld(T.start.s + 25, 0, 0).y + 0.3 + row * 0.6, pz, 0, 1]); } }
    for (let i = 0; i < 8; i++) { const ss = T.start.s - 30 + i * 12, b = T.at(ss); for (const side of [1, -1]) { const p = T.toWorld(ss, side * (T.wallLat(ss) + 0.6), 0); (props.flag = props.flag || []).push([p.x, p.y - 0.4, p.z, -b.th, 1]); } } }
  return { meshes, props, lamps, bounds: { cx, cz, ext } };
}
function quad(a, b, c, d, color) { const g = K.geo(), col = C(color), n = (() => { const u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [d.x - a.x, d.y - a.y, d.z - a.z]; const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x) || 1; return x.map(q => q / l); })();
  for (const p of [a, b, c, d]) { g.pos.push(p.x, p.y, p.z); g.nrm.push(n[1] < 0 ? -n[0] : n[0], Math.abs(n[1]), n[1] < 0 ? -n[2] : n[2]); g.col.push(col[0], col[1], col[2]); }
  g.idx.push(0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3); return g; }
function railTube(T, s0, s1, lat, h) {
  const out = [], len = ((s1 - s0) + (T.loop && s1 < s0 ? T.L : 0)), N = Math.max(2, Math.round(len / 2));
  const tube = K.geo(); for (let i = 0; i <= N; i++) { const p = T.toWorld(s0 + len * i / N, lat, h), a = T.at(s0 + len * i / N);
    for (let k = 0; k < 6; k++) { const ang = k / 6 * Math.PI * 2, cy = Math.cos(ang) * 0.09, cl = Math.sin(ang) * 0.09; const c = C("#d8d8e0"); tube.pos.push(p.x + a.nx * cl, p.y + cy, p.z + a.nz * cl); tube.nrm.push(a.nx * Math.sin(ang), Math.cos(ang), a.nz * Math.sin(ang)); tube.col.push(c[0], c[1], c[2]); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) { const a = i * 6 + k, b = i * 6 + (k + 1) % 6, d = a + 6, e = b + 6; tube.idx.push(a, d, b, b, d, e); }
  out.push(tube);
  for (let i = 0; i <= N; i += 3) { const p = T.toWorld(s0 + len * i / N, lat, 0); out.push(K.translate(K.cylinder(0.05, 0.05, h, "#9a9aa6", 0.3), p.x, p.y + h / 2, p.z)); }
  return out;
}
/* a view of the track limited to [from, to] (for ledge and pad meshes) */
function sliceTrack(T, from, to) { const len = ((to - from) + (T.loop && to < from ? T.L : 0)); return Object.assign(Object.create(T), { L: len, loop: false, wrapS: s => Math.max(0, Math.min(len, s)), toWorld: (s, lat, h) => T.toWorld(from + s, lat, h), at: s => T.at(from + s) }); }
