/* game/mkw/models/vehicles.mjs: a kart or a bike per racer (original shapes). Parts: body (with seat, engine, exhausts, bumpers),
   steer (the steering wheel / handlebar), and wheels (tyre with tread + rim) that spin and, at the front, steer.
   buildVehicle(kind, colors, lod) -> { kind, parts: [...], wheels: [{ name, front, r }], seatY, exhaust: [[x, y, z], ...] }
   Model space as the characters: +z forward, +y up, +x left. */
import * as K from "./kit.mjs";
const D = K.LOD_DETAIL;
function tyre(r, w, lod) {
  const d = D[lod], prof = [[r * 0.55, -w / 2], [r * 0.92, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.92, w / 2], [r * 0.55, w / 2]];
  const t = K.lathe(prof, "#262626", d);
  if (lod < 2) K.paint(t, p => { const a = Math.atan2(p[2], p[0]); return Math.hypot(p[0], p[2]) > r * 0.97 && Math.sin(a * 14) > 0.35 ? "#121212" : null; });   // tread blocks
  K.rotate(t, 0, 0, Math.PI / 2);   // axle along x
  const rim = K.rotate(K.cylinder(r * 0.56, r * 0.56, w * 0.82, "#d8d8e0", d * 0.7), 0, 0, Math.PI / 2);
  if (lod < 2) K.merge(rim, K.rotate(K.cylinder(r * 0.2, r * 0.2, w * 0.95, "#8a8a96", d * 0.5), 0, 0, Math.PI / 2));
  return { tyre: t, rim };
}
export const KINDS = ["kart", "sport", "heavy", "buggy", "bike"];
export function kindFor(charId, weight) {
  if (["daisy", "rosalina", "waluigi", "pauline", "babyrosalina", "birdo"].includes(charId)) return "bike";
  if (weight >= 0.85) return "heavy"; if (weight <= 0.12) return "buggy"; if (weight <= 0.3) return "sport"; return "kart";
}
export function buildVehicle(kind, colors, lod) {
  lod = lod || 0; const d = D[lod], c1 = colors[0], c2 = colors[1] || "#ffffff", parts = [], wheels = [];
  const part = (name, geo, mat, pivot) => parts.push({ name, geo, mat, pivot: pivot || [0, 0, 0], parent: "root" });
  if (kind === "bike") {
    const body = K.loft([{ c: [0, 0.42, -0.75], rx: 0.12, ry: 0.12 }, { c: [0, 0.5, -0.35], rx: 0.2, ry: 0.2 }, { c: [0, 0.52, 0.1], rx: 0.2, ry: 0.18 }, { c: [0, 0.6, 0.55], rx: 0.14, ry: 0.16 }, { c: [0, 0.55, 0.8], rx: 0.06, ry: 0.08 }], c1, d);
    K.merge(body, K.translate(K.roundBox(0.3, 0.12, 0.55, 0.05, "#2a2a2a", d * 0.6), 0, 0.68, -0.25));   // seat
    if (lod < 2) { K.merge(body, K.translate(K.rotate(K.cylinder(0.05, 0.05, 0.5, "#9a9aa6", d * 0.5), Math.PI / 2, 0, 0), 0.16, 0.36, -0.6)); K.merge(body, K.translate(K.roundBox(0.28, 0.26, 0.4, 0.06, "#4a4a52", d * 0.5), 0, 0.36, -0.05)); }
    K.paint(body, p => p[1] > 0.62 && p[2] > 0.2 ? c2 : null);
    part("body", body, "paint");
    const bar = K.combine(K.rotate(K.cylinder(0.025, 0.025, 0.7, "#2a2a2a", d * 0.5), 0, 0, Math.PI / 2), K.translate(K.rotate(K.cylinder(0.025, 0.025, 0.4, "#9a9aa6", d * 0.5), 0.4, 0, 0), 0, -0.18, -0.05));
    part("steer", bar, "metal", [0, 0.86, 0.5]);
    for (const [name, z, r] of [["wheelF", 0.78, 0.33], ["wheelR", -0.72, 0.36]]) { const w = tyre(r, 0.18, lod); part(name, K.combine(w.tyre, w.rim), "rubber", [0, r, z]); wheels.push({ name, front: name === "wheelF", r }); }
    return { kind, parts, wheels, seatY: 0.62, seatZ: -0.22, exhaust: [[0.16, 0.36, -0.86]], length: 1.9, width: 0.6 };
  }
  const W = kind === "heavy" ? 1.45 : kind === "buggy" ? 1.15 : 1.3, L = kind === "heavy" ? 2.1 : kind === "buggy" ? 1.7 : 1.9;
  // body: a side outline (z, y) extruded across the width
  const side = kind === "sport"
    ? [[-L / 2, 0.18], [L / 2 - 0.15, 0.16], [L / 2, 0.24], [L / 2 - 0.1, 0.34], [0.3, 0.42], [-0.05, 0.4], [-0.45, 0.62], [-L / 2 + 0.05, 0.6], [-L / 2, 0.36]]
    : [[-L / 2, 0.2], [L / 2 - 0.1, 0.18], [L / 2, 0.3], [L / 2 - 0.18, 0.44], [0.25, 0.5], [0.05, 0.42], [-0.4, 0.42], [-0.55, 0.66], [-L / 2 + 0.05, 0.66], [-L / 2, 0.4]];
  const body = K.rotate(K.extrude(side.map(([z, y]) => [z, y]), W * 0.78, c1, lod < 2 ? 0.05 : 0), 0, -Math.PI / 2, 0);   // outline x -> z, depth -> x
  K.paint(body, p => (p[1] > 0.38 && p[2] > 0.1 && p[2] < 0.6) || Math.abs(p[0]) < 0.08 ? c2 : null);   // stripe and nose panel
  if (lod < 2) {
    K.merge(body, K.translate(K.roundBox(0.62, 0.42, 0.36, 0.08, c2, d * 0.6), 0, 0.68, -0.32));   // seat back
    K.merge(body, K.translate(K.paint(K.roundBox(0.66, 0.36, 0.4, 0.05, c1, d * 0.6), p => p[1] > 0.12 ? "#6a6a74" : null), 0, 0.56, -L / 2 + 0.2));   // engine block, metal top
    for (const x of [-0.2, 0.2]) K.merge(body, K.translate(K.rotate(K.cylinder(0.065, 0.075, 0.32, "#b8b8c4", d * 0.6), Math.PI / 2 + 0.25, 0, 0), x, 0.62, -L / 2 - 0.05));   // exhausts
    K.merge(body, K.translate(K.rotate(K.capsule(0.07, W * 0.85, "#2a2a2a", d * 0.5), 0, 0, Math.PI / 2), 0, 0.22, L / 2 + 0.02));   // front bumper
    K.merge(body, K.translate(K.rotate(K.capsule(0.07, W * 0.85, "#2a2a2a", d * 0.5), 0, 0, Math.PI / 2), 0, 0.24, -L / 2 - 0.02));   // rear bumper
    if (kind === "heavy") K.merge(body, K.withMirror(K.translate(K.cone(0.07, 0.22, "#d8d8e0", d * 0.4), W / 2 - 0.05, 0.6, -0.2)));
    if (kind === "buggy") K.merge(body, K.translate(K.rotate(K.torus(0.38, 0.03, "#2a2a2a", d * 0.5, Math.PI), 0, Math.PI / 2, 0), 0, 0.62, -0.3));   // roll bar
  }
  part("body", body, "paint");
  const sw = K.combine(K.rotate(K.torus(0.15, 0.025, "#1e1e1e", d * 0.6), Math.PI / 2 - 0.9, 0, 0), K.translate(K.rotate(K.cylinder(0.02, 0.02, 0.3, "#5a5a64", d * 0.4), -0.65, 0, 0), 0, -0.1, -0.12));
  part("steer", sw, "plastic", [0, 0.68, 0.32]);
  const rf = kind === "heavy" ? 0.3 : kind === "buggy" ? 0.3 : 0.25, rr = kind === "buggy" ? 0.34 : rf + 0.05, tw = kind === "buggy" ? 0.26 : 0.2;
  for (const [name, x, z, r] of [["wheelFL", W / 2, L / 2 - 0.35, rf], ["wheelFR", -W / 2, L / 2 - 0.35, rf], ["wheelRL", W / 2, -L / 2 + 0.35, rr], ["wheelRR", -W / 2, -L / 2 + 0.35, rr]]) {
    const w = tyre(r, tw, lod); part(name, K.combine(w.tyre, w.rim), "rubber", [x, r, z]); wheels.push({ name, front: name.startsWith("wheelF"), r });
  }
  return { kind, parts, wheels, seatY: 0.38, seatZ: -0.12, exhaust: [[-0.2, 0.66, -L / 2 - 0.2], [0.2, 0.66, -L / 2 - 0.2]], length: L, width: W };
}
/* a hang glider (opens on glide ramps) */
export function glider(color, lod) { const g = K.extrude([[-1.2, 0], [0, 0.55], [1.2, 0], [0, 0.2]], 0.04, color || "#ff5a3a", 0); K.rotate(g, Math.PI / 2, 0, 0); K.translate(g, 0, 1.9, -0.1);
  K.merge(g, K.translate(K.cylinder(0.015, 0.015, 1.2, "#5a5a64", D[lod || 0] * 0.4), 0.0, 1.3, -0.1)); return g; }
