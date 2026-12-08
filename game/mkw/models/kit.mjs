/* game/mkw/models/kit.mjs: the procedural modelling kit. Pure: builds plain geometry buffers (no three.js, no WebGL), so Node can build and
   test every model (test/models.test.mjs). The renderer turns a Geo into a THREE.BufferGeometry (render/convert.mjs).
   A Geo is { pos: number[], nrm: number[], col: number[], idx: number[] } (triangles; colours linear 0..1 per vertex).
   Primitives: box, roundBox (a subdivided cube pushed toward a rounded box: the "subdivision-smoothed box"), sphere / ellipsoid (from a
   subdivided cube, so it has no poles), cylinder, cone, torus, capsule, lathe, extrude (a 2D outline with a bevel), loft (rings along a path).
   Operations: translate, rotate, scale, mirror, merge, smoothNormals, paint (vertex colours), tris. detail (0.25 .. 1) scales segment counts for LODs. */
export function geo() { return { pos: [], nrm: [], col: [], idx: [] }; }
export const tris = g => g.idx.length / 3;
const hex = h => { const n = parseInt(h.slice(1), 16), c = x => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)]; };
export const rgb = c => Array.isArray(c) ? c : hex(c);
const seg = (n, d) => Math.max(3, Math.round(n * (d == null ? 1 : d)));
const segC = (n, d) => Math.max(2, Math.round(n * (d == null ? 1 : d)));   // cube-based shapes stay closed and round enough at 2
function addVert(g, p, n, c) { g.pos.push(p[0], p[1], p[2]); g.nrm.push(n[0], n[1], n[2]); g.col.push(c[0], c[1], c[2]); return g.pos.length / 3 - 1; }
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/* a grid of (nu+1) x (nv+1) vertices from f(u, v) -> [x, y, z]; normals from finite differences (or smoothNormals later) */
export function surface(f, nu, nv, color, opt) {
  opt = opt || {}; const g = geo(), c = rgb(color || "#ffffff"), wrapU = !!opt.wrapU;
  const cols = wrapU ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
    const u = i / nu, v = j / nv, p = f(u, v), e = 1e-4;
    const pu = f(Math.min(1, u + e), v), pu0 = f(Math.max(0, u - e), v), pv = f(u, Math.min(1, v + e)), pv0 = f(u, Math.max(0, v - e));
    let n = cross(sub(pu, pu0), sub(pv, pv0)); if (opt.flip) n = n.map(x => -x);
    addVert(g, p, norm(n), c);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const i1 = wrapU ? (i + 1) % nu : i + 1, a = j * cols + i, b = j * cols + i1, d = (j + 1) * cols + i, e2 = (j + 1) * cols + i1;
    if (opt.flip) g.idx.push(a, b, d, b, e2, d); else g.idx.push(a, d, b, b, d, e2);
  }
  return g;
}
/* six faces of a cube subdivided n x n, each vertex mapped by f(p on the unit cube) -> [pos, nrm] */
function cubeMapped(n, f, color) {
  const g = geo(), c = rgb(color || "#ffffff");
  const faces = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [N, U, V] of faces) {
    const base = g.pos.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const a = i / n * 2 - 1, b = j / n * 2 - 1, p = [N[0] + U[0] * a + V[0] * b, N[1] + U[1] * a + V[1] * b, N[2] + U[2] * a + V[2] * b], [q, nn] = f(p, N);
      addVert(g, q, nn, c);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + 1, d = a + n + 1, e = d + 1; g.idx.push(a, b, d, b, e, d); }
  }
  return g;
}
export function box(w, h, d, color) { return cubeMapped(1, (p, N) => [[p[0] * w / 2, p[1] * h / 2, p[2] * d / 2], N], color); }
/* subdivision-smoothed box: half sizes, corner radius r */
export function roundBox(w, h, d, r, color, detail) {
  const n = segC(4, detail), hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  return cubeMapped(n, p => { const s = [Math.sign(p[0]) * Math.min(Math.abs(p[0]), 1), Math.sign(p[1]) * Math.min(Math.abs(p[1]), 1), Math.sign(p[2]) * Math.min(Math.abs(p[2]), 1)];
    const core = [s[0] * hx, s[1] * hy, s[2] * hz], dir = norm(p); return [[core[0] + dir[0] * r, core[1] + dir[1] * r, core[2] + dir[2] * r], dir]; }, color);
}
/* sphere / ellipsoid (radii rx, ry, rz) from a subdivided cube (no poles) */
export function sphere(r, color, detail, ry, rz) {
  ry = ry == null ? r : ry; rz = rz == null ? r : rz; const n = segC(6, detail);
  return cubeMapped(n, p => { const d = norm(p); return [[d[0] * r, d[1] * ry, d[2] * rz], norm([d[0] / r, d[1] / ry, d[2] / rz])]; }, color);
}
export function cylinder(rTop, rBot, h, color, detail, caps) {
  const n = seg(16, detail), g = surface((u, v) => { const a = u * Math.PI * 2, r = rBot + (rTop - rBot) * v; return [Math.cos(a) * r, v * h - h / 2, Math.sin(a) * r]; }, n, 1, color, { wrapU: true, flip: true });
  if (caps !== false) { merge(g, disc(rTop, h / 2, 1, color, n)); merge(g, disc(rBot, -h / 2, -1, color, n)); }
  return g;
}
export function disc(r, y, dir, color, n) {
  const g = geo(), c = rgb(color), ctr = addVert(g, [0, y, 0], [0, dir, 0], c);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; addVert(g, [Math.cos(a) * r, y, Math.sin(a) * r], [0, dir, 0], c); }
  for (let i = 0; i < n; i++) { const a = ctr + 1 + i, b = ctr + 1 + (i + 1) % n; if (dir > 0) g.idx.push(ctr, b, a); else g.idx.push(ctr, a, b); }
  return g;
}
export const cone = (r, h, color, detail) => cylinder(0.0001, r, h, color, detail);
export function torus(R, r, color, detail, arc) {
  arc = arc || Math.PI * 2; const nu = seg(20, detail), nv = seg(10, detail);
  return surface((u, v) => { const a = u * arc, b = v * Math.PI * 2; return [(R + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b), (R + r * Math.cos(b)) * Math.sin(a)]; }, nu, nv, color, { flip: false });
}
/* lathe: profile [[r, y], ...] around the y axis */
export function lathe(profile, color, detail) {
  const n = seg(18, detail), m = profile.length - 1;
  return surface((u, v) => { const a = u * Math.PI * 2, f = v * m, i = Math.min(m - 1, Math.floor(f)), t = f - i, P = profile[i], Q = profile[i + 1], r = P[0] + (Q[0] - P[0]) * t, y = P[1] + (Q[1] - P[1]) * t;
    return [Math.cos(a) * r, y, Math.sin(a) * r]; }, n, Math.max(1, Math.round(m * Math.max(1, 2 * (detail || 1)))), color, { wrapU: true, flip: true });
}
export function capsule(r, h, color, detail) { return lathe(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + i / 8 * Math.PI; const y = Math.sin(a) * r + (i < 4 ? -h / 2 : i > 4 ? h / 2 : 0); return [Math.max(0.0001, Math.cos(a) * r), y]; }), color, detail); }
/* extrude a closed 2D outline [[x, y], ...] (counter-clockwise) along z by depth, with a simple chamfer bevel */
export function extrude(outline, depth, color, bevel) {
  bevel = bevel || 0; const g = geo(), c = rgb(color), n = outline.length;
  const ring = (z, inset) => outline.map((p, i) => { if (!inset) return [p[0], p[1], z]; const a = outline[(i - 1 + n) % n], b = outline[(i + 1) % n], t = norm([b[0] - a[0], b[1] - a[1], 0]); return [p[0] + t[1] * inset, p[1] - t[0] * inset, z]; });
  const rings = bevel ? [ring(-depth / 2, bevel), ring(-depth / 2 + bevel, 0), ring(depth / 2 - bevel, 0), ring(depth / 2, bevel)] : [ring(-depth / 2, 0), ring(depth / 2, 0)];
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const A = rings[r][i], B = rings[r][(i + 1) % n], C = rings[r + 1][(i + 1) % n], D = rings[r + 1][i], nn = norm(cross(sub(B, A), sub(D, A)));
    const a = addVert(g, A, nn, c), b = addVert(g, B, nn, c), cc = addVert(g, C, nn, c), d = addVert(g, D, nn, c); g.idx.push(a, d, b, b, d, cc);
  }
  // caps (fan: fine for the convex-ish outlines used here)
  for (const [rg, dir] of [[rings[0], -1], [rings[rings.length - 1], 1]]) { const base = g.pos.length / 3; rg.forEach(p => addVert(g, p, [0, 0, dir], c));
    for (let i = 1; i < n - 1; i++) if (dir > 0) g.idx.push(base, base + i, base + i + 1); else g.idx.push(base, base + i + 1, base + i); }
  return g;
}
/* loft: rings [{ c: [x, y, z], rx, ry, rot? }] along a path (each ring an ellipse in the plane facing +z, then placed) */
export function loft(rings, color, detail, close) {
  const n = seg(16, detail), m = rings.length - 1;
  const g = surface((u, v) => { const f = v * m, i = Math.min(m - 1, Math.floor(f)), t = f - i, A = rings[i], B = rings[i + 1], L = (a, b) => a + (b - a) * t;
    const a = u * Math.PI * 2, rx = L(A.rx, B.rx), ry = L(A.ry, B.ry); return [L(A.c[0], B.c[0]) + Math.cos(a) * rx, L(A.c[1], B.c[1]) + Math.sin(a) * ry, L(A.c[2], B.c[2])]; },
    n, Math.max(1, m * 2), color, { wrapU: true, flip: false });
  if (close !== false) { smoothNormals(g); }
  return g;
}
/* ---------- operations ---------- */
export function merge(into, ...gs) { for (const g of gs) { if (!g) continue; const base = into.pos.length / 3; into.pos.push(...g.pos); into.nrm.push(...g.nrm); into.col.push(...g.col); for (const i of g.idx) into.idx.push(i + base); } return into; }
export function combine(...gs) { return merge(geo(), ...gs); }
export function translate(g, x, y, z) { for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] += x; g.pos[i + 1] += y; g.pos[i + 2] += z; } return g; }
export function scale(g, x, y, z) { y = y == null ? x : y; z = z == null ? x : z;
  for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] *= x; g.pos[i + 1] *= y; g.pos[i + 2] *= z; const n = norm([g.nrm[i] / x, g.nrm[i + 1] / y, g.nrm[i + 2] / z]); g.nrm[i] = n[0]; g.nrm[i + 1] = n[1]; g.nrm[i + 2] = n[2]; } return g; }
/* rotate by Euler angles (x, then y, then z), radians */
export function rotate(g, rx, ry, rz) {
  const R = (v) => { let [x, y, z] = v; if (rx) { const c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c]; } if (ry) { const c = Math.cos(ry), s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c]; } if (rz) { const c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c]; } return [x, y, z]; };
  for (let i = 0; i < g.pos.length; i += 3) { const p = R([g.pos[i], g.pos[i + 1], g.pos[i + 2]]), n = R([g.nrm[i], g.nrm[i + 1], g.nrm[i + 2]]); g.pos[i] = p[0]; g.pos[i + 1] = p[1]; g.pos[i + 2] = p[2]; g.nrm[i] = n[0]; g.nrm[i + 1] = n[1]; g.nrm[i + 2] = n[2]; }
  return g;
}
export function clone(g) { return { pos: g.pos.slice(), nrm: g.nrm.slice(), col: g.col.slice(), idx: g.idx.slice() }; }
/* mirror across x = 0 (winding flipped so faces stay outward) */
export function mirror(g) { const m = clone(g); for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] = -m.pos[i]; m.nrm[i] = -m.nrm[i]; } for (let i = 0; i < m.idx.length; i += 3) { const t = m.idx[i + 1]; m.idx[i + 1] = m.idx[i + 2]; m.idx[i + 2] = t; } return m; }
export const withMirror = g => combine(g, mirror(g));
/* smooth normals: average face normals over vertices at the same position */
export function smoothNormals(g) {
  const key = i => Math.round(g.pos[i * 3] * 1e4) + "," + Math.round(g.pos[i * 3 + 1] * 1e4) + "," + Math.round(g.pos[i * 3 + 2] * 1e4), acc = new Map(), nv = g.pos.length / 3;
  for (let t = 0; t < g.idx.length; t += 3) { const [a, b, c] = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], P = i => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], n = cross(sub(P(b), P(a)), sub(P(c), P(a)));
    for (const i of [a, b, c]) { const k = key(i), v = acc.get(k) || [0, 0, 0]; v[0] += n[0]; v[1] += n[1]; v[2] += n[2]; acc.set(k, v); } }
  for (let i = 0; i < nv; i++) { const v = acc.get(key(i)); if (!v) continue; const n = norm(v); g.nrm[i * 3] = n[0]; g.nrm[i * 3 + 1] = n[1]; g.nrm[i * 3 + 2] = n[2]; }
  return g;
}
/* vertex colours: fn(p, n) -> colour (hex or [r, g, b]) or null to keep */
export function paint(g, fn) { for (let i = 0; i < g.pos.length; i += 3) { const c = fn([g.pos[i], g.pos[i + 1], g.pos[i + 2]], [g.nrm[i], g.nrm[i + 1], g.nrm[i + 2]]); if (c) { const v = rgb(c); g.col[i] = v[0]; g.col[i + 1] = v[1]; g.col[i + 2] = v[2]; } } return g; }
export function tint(g, color) { return paint(g, () => color); }
export function bounds(g) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.pos[i + k]); hi[k] = Math.max(hi[k], g.pos[i + k]); } return { lo, hi }; }
export function finite(g) { return g.pos.every(Number.isFinite) && g.nrm.every(Number.isFinite) && g.col.every(Number.isFinite); }
/* a rigid-part model: { parts: [{ name, geo, mat, pivot: [x, y, z], parent }], ... } -> totals */
export function modelTris(m) { return m.parts.reduce((a, p) => a + tris(p.geo), 0); }
export const LOD_DETAIL = [1, 0.5, 0.22];
