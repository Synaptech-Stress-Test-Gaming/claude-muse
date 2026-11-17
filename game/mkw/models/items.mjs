/* game/mkw/models/items.mjs: models for the 27 items, the Item Box (and Double Item Box), coins and the projectiles they leave.
   Original procedural shapes in the spirit of the items (wiki list: https://www.mariowiki.com/Mario_Kart_World). No lettering or emblems
   beyond a plain "?" shape on the ? Block and Item Box (drawn with boxes, not a font). itemModel(id, lod) -> { geo, mat, glow? } */
import * as K from "./kit.mjs";
const D = K.LOD_DETAIL;
function qmark(color, s) {   // a "?" made of boxes
  const g = K.geo(), b = (x, y, w, h) => K.merge(g, K.translate(K.box(w * s, h * s, 0.08 * s, color), x * s, y * s, 0));
  b(0, 0.32, 0.36, 0.1); b(0.18, 0.2, 0.1, 0.24); b(0.06, 0.06, 0.24, 0.1); b(0, -0.06, 0.1, 0.14); b(0, -0.3, 0.1, 0.1); b(-0.18, 0.24, 0.1, 0.1); return g;
}
function shell(color, lod, spikes) {
  const d = D[lod], g = K.translate(K.scale(K.sphere(0.32, color, d), 1, 0.7, 1), 0, 0.2, 0);
  K.merge(g, K.translate(K.scale(K.sphere(0.34, "#ffffff", d * 0.7), 1, 0.25, 1), 0, 0.06, 0));
  if (lod < 2) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; K.merge(g, K.translate(K.scale(K.sphere(0.1, "#ffffff", 0.4), 1, 0.4, 1), Math.cos(a) * 0.2, 0.36, Math.sin(a) * 0.2)); }
  if (spikes && lod < 2) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.merge(g, K.translate(K.rotate(K.cone(0.06, 0.18, "#ffffff", 0.4), Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6), Math.cos(a) * 0.22, 0.38, Math.sin(a) * 0.22)); }
  if (spikes && lod < 2) for (const [w1, w2] of [[0.1, 0.18], [-0.1, 0.18]]) K.merge(g, K.translate(K.rotate(K.scale(K.sphere(0.16, "#ffffff", 0.5), 1, 0.3, 0.6), 0, 0, w1 * 3), w1 * 3, 0.4, -0.15 + w2 * 0));
  return g;
}
function mushroom(cap, spots, lod, s) {
  s = s || 1; const d = D[lod], g = K.translate(K.scale(K.sphere(0.32 * s, cap, d), 1, 0.75, 1), 0, 0.34 * s, 0);
  K.merge(g, K.translate(K.cylinder(0.18 * s, 0.2 * s, 0.26 * s, "#f6ead2", d * 0.6), 0, 0.12 * s, 0));
  if (lod < 2) { for (const [x, y, z] of [[0, 0.58, 0], [0.24, 0.42, 0.12], [-0.24, 0.42, 0.12], [0, 0.4, -0.27]]) K.merge(g, K.translate(K.scale(K.sphere(0.09 * s, spots, 0.4), 1, 0.5, 1), x * s, y * s, z * s));
    K.merge(g, K.withMirror(K.translate(K.sphere(0.03 * s, "#1a1a1a", 0.3, 0.06 * s, 0.03 * s), 0.07 * s, 0.14 * s, 0.19 * s))); }
  return g;
}
function flower(petal, lod) {
  const d = D[lod], g = K.translate(K.cylinder(0.04, 0.04, 0.4, "#2fae3f", d * 0.5), 0, 0.2, 0);
  const np = lod < 2 ? 6 : 4; for (let i = 0; i < np; i++) { const a = i / np * Math.PI * 2; K.merge(g, K.translate(K.scale(K.sphere(0.12, petal, d * 0.5), 1, 0.4, 1), Math.cos(a) * 0.16, 0.48, Math.sin(a) * 0.16)); }
  K.merge(g, K.translate(K.sphere(0.1, "#ffd21f", d * 0.5), 0, 0.5, 0));
  if (lod < 2) K.merge(g, K.withMirror(K.translate(K.scale(K.sphere(0.12, "#2fae3f", 0.4), 1, 0.2, 0.6), 0.12, 0.18, 0)));
  return g;
}
export const ITEM_MODELS = {
  coin: l => ({ geo: K.rotate(K.cylinder(0.3, 0.3, 0.07, "#ffd21f", D[l]), Math.PI / 2, 0, 0), mat: "gold" }),
  green: l => ({ geo: shell("#2fae3f", l), mat: "shell" }), tgreen: l => ({ geo: shell("#2fae3f", l), mat: "shell" }),
  red: l => ({ geo: shell("#e52521", l), mat: "shell" }), tred: l => ({ geo: shell("#e52521", l), mat: "shell" }),
  spiny: l => ({ geo: shell("#2a5ae0", l, true), mat: "shell" }),
  banana: l => ({ geo: K.combine(K.translate(K.rotate(K.capsule(0.09, 0.42, "#ffd83a", D[l]), 0, 0, 0.5), 0, 0.25, 0), K.translate(K.cone(0.04, 0.1, "#6a4a1a", 0.4), -0.12, 0.47, 0)), mat: "plastic" }),
  tbanana: l => ITEM_MODELS.banana(l),
  dash: l => ({ geo: mushroom("#e52521", "#ffffff", l), mat: "plastic" }), tdash: l => ITEM_MODELS.dash(l),
  golden: l => ({ geo: mushroom("#ffc21a", "#fff2a8", l), mat: "gold" }),
  mega: l => ({ geo: mushroom("#e52521", "#ffffff", l, 1.4), mat: "plastic" }),
  feather: l => ({ geo: K.rotate(K.combine(K.scale(K.sphere(0.3, "#ffffff", D[l]), 0.35, 0.08, 1), K.translate(K.cylinder(0.015, 0.015, 0.7, "#d8d8d8", 0.3), 0, 0, 0)), 0.4, 0, 0.3), mat: "cloth" }),
  fire: l => ({ geo: flower("#ff7a1a", l), mat: "plastic" }), ice: l => ({ geo: flower("#6fd6ff", l), mat: "plastic" }),
  boomerang: l => ({ geo: flower("#2a8ae0", l), mat: "plastic" }),
  star: l => { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.16 : 0.38; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const g = K.translate(K.extrude(pts, 0.16, "#ffd21f", l < 2 ? 0.03 : 0), 0, 0.42, 0); if (l < 2) K.merge(g, K.withMirror(K.translate(K.sphere(0.03, "#1a1a1a", 0.3, 0.07, 0.03), 0.07, 0.46, 0.09))); return { geo: g, mat: "glow", glow: true }; },
  horn: l => ({ geo: K.combine(K.translate(K.rotate(K.cylinder(0.3, 0.08, 0.45, "#ffd21f", D[l]), Math.PI / 2, 0, 0), 0, 0.4, 0.1), K.translate(K.sphere(0.14, "#e52521", D[l] * 0.5), 0, 0.4, -0.2)), mat: "gold" }),
  lightning: l => ({ geo: K.translate(K.extrude([[-0.05, 0.5], [0.2, 0.5], [0.05, 0.15], [0.22, 0.15], [-0.15, -0.45], [0, -0.05], [-0.18, -0.05]], 0.1, "#ffe03a", 0), 0, 0.5, 0), mat: "glow", glow: true }),
  hammer: l => ({ geo: K.combine(K.translate(K.cylinder(0.04, 0.04, 0.6, "#8a5a2a", D[l] * 0.5), 0, 0.3, 0), K.translate(K.rotate(K.cylinder(0.14, 0.14, 0.4, "#9a9aa6", D[l] * 0.6), 0, 0, Math.PI / 2), 0, 0.62, 0)), mat: "metal" }),
  blooper: l => { const d = D[l], g = K.translate(K.lathe([[0.001, 0.75], [0.16, 0.65], [0.24, 0.4], [0.2, 0.2], [0.001, 0.15]], "#f6f6f6", d), 0, 0, 0);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; K.merge(g, K.translate(K.capsule(0.04, 0.22, "#f6f6f6", d * 0.4), Math.cos(a) * 0.1, 0.05, Math.sin(a) * 0.1)); }
    if (l < 2) K.merge(g, K.withMirror(K.translate(K.sphere(0.04, "#1a1a1a", 0.3, 0.07, 0.03), 0.08, 0.4, 0.2))); return { geo: g, mat: "cloth" }; },
  bobomb: l => { const d = D[l], g = K.translate(K.sphere(0.3, "#1e1e2a", d), 0, 0.34, 0); K.merge(g, K.translate(K.cylinder(0.03, 0.03, 0.15, "#d8d8d8", 0.4), 0, 0.7, 0));
    if (l < 2) { K.merge(g, K.translate(K.rotate(K.torus(0.1, 0.025, "#d8b84a", 0.5), Math.PI / 2, 0, 0), 0, 0.34, -0.33)); K.merge(g, K.withMirror(K.translate(K.sphere(0.04, "#ffffff", 0.3, 0.08, 0.03), 0.09, 0.42, 0.28))); }
    K.merge(g, K.withMirror(K.translate(K.scale(K.sphere(0.1, "#ffb21a", 0.4), 1.2, 0.5, 1), 0.14, 0.05, 0.05))); return { geo: g, mat: "plastic" }; },
  bullet: l => { const d = D[l], g = K.rotate(K.lathe([[0.001, -0.6], [0.32, -0.55], [0.36, 0], [0.33, 0.3], [0.2, 0.52], [0.001, 0.58]], "#1e1e22", d), Math.PI / 2, 0, 0);
    if (l < 2) { K.merge(g, K.withMirror(K.translate(K.sphere(0.07, "#ffffff", 0.4, 0.1, 0.05), 0.14, 0.12, 0.35))); K.merge(g, K.withMirror(K.translate(K.scale(K.sphere(0.14, "#ffffff", 0.4), 0.3, 0.8, 0.6), 0.36, 0, -0.1))); }
    return { geo: K.translate(g, 0, 0.45, 0), mat: "metal" }; },
  boo: l => { const d = D[l], g = K.translate(K.sphere(0.34, "#f2f2ff", d), 0, 0.4, 0); if (l < 2) { K.merge(g, K.withMirror(K.translate(K.sphere(0.04, "#1a1a1a", 0.3, 0.08, 0.03), 0.1, 0.48, 0.31))); K.merge(g, K.translate(K.sphere(0.1, "#ff4a7a", 0.4, 0.05, 0.08), 0, 0.3, 0.3)); }
    K.merge(g, K.withMirror(K.translate(K.sphere(0.1, "#f2f2ff", 0.4), 0.33, 0.35, 0.1))); return { geo: g, mat: "cloth", glow: false }; },
  coinshell: l => ({ geo: shell("#ffc21a", l), mat: "gold" }),
  qblock: l => { const g = K.translate(K.roundBox(0.6, 0.6, 0.6, 0.06, "#ffb21a", D[l] * 0.6), 0, 0.4, 0); if (l < 2) for (const s of [1, -1]) K.merge(g, K.translate(K.rotate(qmark("#fff6d8", 0.8), 0, s > 0 ? 0 : Math.PI, 0), 0, 0.4, s * 0.31)); return { geo: g, mat: "plastic" }; },
  kamek: l => { const d = D[l], g = K.translate(K.cone(0.28, 0.6, "#2a4fd6", d), 0, 0.5, 0); K.merge(g, K.translate(K.cylinder(0.32, 0.32, 0.05, "#2a4fd6", d * 0.7), 0, 0.2, 0));
    K.merge(g, K.translate(K.rotate(K.cylinder(0.025, 0.025, 0.8, "#c8a040", 0.4), 0.3, 0, 0.4), 0.3, 0.4, 0)); K.merge(g, K.translate(K.sphere(0.08, "#e52521", 0.4), 0.42, 0.78, 0.12)); return { geo: g, mat: "cloth" }; }
};
export const PROJECTILES = {
  fireball: l => ({ geo: K.sphere(0.25, "#ff6a1a", D[l] * 0.6), mat: "glow", glow: true }), iceball: l => ({ geo: K.sphere(0.25, "#9fe8ff", D[l] * 0.6), mat: "glass" }),
  boomerangObj: l => ({ geo: K.extrude([[-0.5, 0], [0, 0.3], [0.5, 0], [0, 0.12]], 0.06, "#2a8ae0", 0), mat: "plastic" }),
  bobombLit: l => ITEM_MODELS.bobomb(l), hammerObj: l => ITEM_MODELS.hammer(l), coinObj: l => ITEM_MODELS.coin(l)
};
/* the rotating rainbow Item Box (and a Double Item Box: two stacked) */
export function itemBox(lod, double) {
  const d = D[lod], g = K.roundBox(0.9, 0.9, 0.9, 0.12, "#ffffff", d * 0.6);
  K.paint(g, p => { const h = (Math.atan2(p[2], p[0]) / Math.PI + 1) * 0.5 + p[1] * 0.3; const c = [0.5 + 0.5 * Math.sin(6.28 * h), 0.5 + 0.5 * Math.sin(6.28 * (h + 0.33)), 0.5 + 0.5 * Math.sin(6.28 * (h + 0.66))]; return c; });
  if (lod < 2) for (const s of [1, -1]) { K.merge(g, K.translate(qmark("#ffffff", 0.9), 0, 0, s * 0.47)); K.merge(g, K.translate(K.rotate(qmark("#ffffff", 0.9), 0, Math.PI / 2, 0), s * 0.47, 0, 0)); }
  if (double) { const g2 = K.clone(g); K.translate(g2, 0, 0.75, 0); K.scale(g2, 0.8); K.merge(g, g2); }
  return { geo: K.translate(g, 0, 0.9, 0), mat: "glass" };
}
export const ALL_ITEM_IDS = Object.keys(ITEM_MODELS);
