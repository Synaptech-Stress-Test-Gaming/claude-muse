/* game/mkw/models/characters/body.mjs: the character rig builder. Original procedural models in the style of the roster; they resemble,
   they do not copy (no Nintendo assets, no emblems or lettering).
   buildCharacter(spec, lod) -> { id, parts: [{ name, geo, mat, pivot: [x, y, z], parent }], height }
   Rig (rigid parts, animated in code by render/anim.mjs): root (hips, seated) > torso > head; torso > armL / armR (shoulders); root > legs.
   Model space: +z forward (the kart's nose), +y up, +x the driver's left. Units: metres. LOD 0 / 1 / 2 (fewer features and segments). */
import * as K from "../kit.mjs";
const D = K.LOD_DETAIL;
function part(name, geo, mat, pivot, parent) { return { name, geo, mat, pivot: pivot || [0, 0, 0], parent: parent || null }; }
/* the eyes: white, iris, pupil, highlight (LOD 2: one dark dot) */
function eyes(sp, lod, r, y, z, gap, opt) {
  opt = opt || {}; const d = D[lod], g = K.geo(), ew = (opt.w || 0.075) * r / 0.26, eh = (opt.h || 0.11) * r / 0.26;
  if (lod >= 2) { K.merge(g, K.translate(K.sphere(ew * 0.6, "#1a1a1a", 0.3, eh * 0.6, ew * 0.4), gap, y, z)); return K.withMirror(g); }
  K.merge(g, K.translate(K.sphere(ew, "#ffffff", d * 0.6, eh, ew * 0.55), gap, y, z));
  K.merge(g, K.translate(K.sphere(ew * 0.62, opt.iris || "#2a62d6", d * 0.5, eh * 0.66, ew * 0.4), gap, y - eh * 0.1, z + ew * 0.22));
  K.merge(g, K.translate(K.sphere(ew * 0.34, "#0c0c14", d * 0.5, eh * 0.4, ew * 0.3), gap, y - eh * 0.12, z + ew * 0.36));
  if (lod === 0) K.merge(g, K.translate(K.sphere(ew * 0.14, "#ffffff", 0.4), gap + ew * 0.18, y + eh * 0.25, z + ew * 0.5));
  return K.withMirror(g);
}
/* head features: a list of feature names, each a small builder (positions relative to the head centre) */
const FEATURES = {
  nose(sp, lod, r) { const c = sp.noseColor || sp.skin; return K.translate(K.sphere(r * (sp.noseSize || 0.32), c, D[lod] * 0.7, r * (sp.noseSize || 0.32) * 0.85, r * (sp.noseSize || 0.32) * 0.9), 0, -r * 0.08, r * 0.92); },
  mustache(sp, lod, r) { const c = sp.mustache || "#3a2414", w = r * 0.85, sh = [[0, 0], [w * 0.25, -r * 0.05], [w * 0.55, -r * 0.18], [w * 0.62, -r * 0.08], [w * 0.4, r * 0.08], [0, r * 0.05]];
    if (sp.zigzag) sh.splice(2, 0, [w * 0.45, -r * 0.24], [w * 0.5, -r * 0.1]);
    const half = K.translate(K.extrude(sh, r * 0.16, c, lod ? 0 : r * 0.02), 0, -r * 0.3, r * 0.86); return K.withMirror(half); },
  mouth(sp, lod, r) { return K.translate(K.sphere(r * 0.2, "#5a1a1a", D[lod] * 0.5, r * 0.06, r * 0.05), 0, -r * 0.45, r * 0.86); },
  smile(sp, lod, r) { return K.translate(K.torus(r * 0.16, r * 0.03, "#5a1a1a", D[lod] * 0.5, Math.PI), 0, -r * 0.38, r * 0.86); },
  ears(sp, lod, r) { return K.withMirror(K.translate(K.sphere(r * 0.16, sp.skin, D[lod] * 0.5, r * 0.2, r * 0.1), r * 0.96, 0, 0)); },
  cap(sp, lod, r) { const c = sp.cap, g = K.lathe([[r * 1.04, 0], [r * 1.02, r * 0.3], [r * 0.85, r * 0.62], [r * 0.45, r * 0.85], [0.001, r * 0.9]], c, D[lod]);
    K.translate(g, 0, r * 0.1, -r * 0.04); K.merge(g, K.translate(K.scale(K.sphere(r * 0.75, c, D[lod] * 0.6), 1, 0.12, 0.85), 0, r * 0.14, r * 0.62));
    if (lod < 2 && sp.emblem !== false) K.merge(g, K.translate(K.rotate(K.cylinder(r * 0.24, r * 0.24, r * 0.04, sp.emblem || "#ffffff", D[lod] * 0.6), Math.PI / 2 - 0.45, 0, 0), 0, r * 0.62, r * 0.83));
    return g; },
  hairSides(sp, lod, r) { return K.withMirror(K.translate(K.sphere(r * 0.3, sp.hair || "#3a2414", D[lod] * 0.5, r * 0.32, r * 0.35), r * 0.78, -r * 0.08, -r * 0.35)); },
  longHair(sp, lod, r) { const c = sp.hair, g = K.translate(K.sphere(r * 1.08, c, D[lod] * 0.7, r * 1.05, r * 1.05), 0, r * 0.08, -r * 0.12);
    K.merge(g, K.translate(K.capsule(r * 0.55, r * 0.9, c, D[lod] * 0.6), 0, -r * 0.75, -r * 0.55)); return g; },
  ponytails(sp, lod, r) { return K.withMirror(K.translate(K.rotate(K.capsule(r * 0.2, r * 0.6, sp.hair, D[lod] * 0.5), 0, 0, -0.6), r * 1.05, -r * 0.2, -r * 0.2)); },
  crown(sp, lod, r) { const c = sp.crown || "#ffd21f", g = K.lathe([[r * 0.42, 0], [r * 0.45, r * 0.32], [r * 0.38, r * 0.34]], c, D[lod] * 0.7);
    if (lod < 2) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; K.merge(g, K.translate(K.sphere(r * 0.07, sp.gem || "#3a6fff", 0.4), Math.cos(a) * r * 0.44, r * 0.16, Math.sin(a) * r * 0.44)); }
    return K.translate(g, 0, r * 0.92, -r * 0.05); },
  bigCrown(sp, lod, r) { const g = FEATURES.crown(Object.assign({}, sp, { crown: sp.crown || "#ffd21f" }), lod, r * 1.6); return K.translate(g, 0, r * 0.05, 0); },
  mushroom(sp, lod, r) { const c = sp.cap, g = K.translate(K.sphere(r * 1.45, c, D[lod], r * 0.95, r * 1.45), 0, r * 0.55, 0);
    if (lod < 2) for (const [a, b, s] of [[0, 1, 0.42], [1.1, 0.5, 0.3], [-1.1, 0.5, 0.3], [2.4, 0.4, 0.3], [-2.4, 0.4, 0.3]]) { const dx = Math.sin(a) * r * 1.2, dz = Math.cos(a) * r * 1.2;
      K.merge(g, K.translate(K.sphere(r * s, sp.spots || "#e52521", 0.5, r * s * 0.4, r * s), dx * (b < 1 ? 1 : 0.2), r * (0.75 + b * 0.55), dz * (b < 1 ? 1 : 0.5))); }
    return g; },
  snout(sp, lod, r) { return K.translate(K.sphere(r * 0.75, sp.skin, D[lod], r * 0.6, r * 0.75), 0, -r * 0.15, r * 0.7); },
  nostrils(sp, lod, r) { return K.withMirror(K.translate(K.sphere(r * 0.06, "#2a5a2a", 0.4), r * 0.18, r * 0.15, r * 1.42)); },
  backSpikes(sp, lod, r) { const g = K.geo(); for (let i = 0; i < 3; i++) K.merge(g, K.translate(K.cone(r * 0.14, r * 0.3, sp.spike || "#ff6a2a", D[lod] * 0.5), 0, r * (0.7 - i * 0.45), -r * (0.95 + i * 0.05))); return g; },
  muzzle(sp, lod, r) { return K.translate(K.sphere(r * 0.62, sp.muzzle || "#e8b98a", D[lod] * 0.8, r * 0.48, r * 0.5), 0, -r * 0.32, r * 0.62); },
  hairTuft(sp, lod, r) { return K.translate(K.cone(r * 0.35, r * 0.4, sp.hair, D[lod] * 0.5), 0, r * 1.05, -r * 0.1); },
  horns(sp, lod, r) { return K.withMirror(K.translate(K.rotate(K.cone(r * 0.16, r * 0.55, "#f4ead2", D[lod] * 0.5), 0, 0, -0.5), r * 0.62, r * 0.85, -r * 0.1)); },
  redHair(sp, lod, r) { const g = K.geo(); for (let i = 0; i < 5; i++) K.merge(g, K.translate(K.rotate(K.cone(r * 0.16, r * 0.5, "#e8412a", D[lod] * 0.4), -0.6, (i - 2) * 0.35, 0), (i - 2) * r * 0.2, r * 0.75, -r * 0.4)); return g; },
  brows(sp, lod, r) { return K.withMirror(K.translate(K.rotate(K.box(r * 0.3, r * 0.06, r * 0.08, sp.browColor || "#3a1a0a"), 0, 0, 0.25), r * 0.24, r * 0.38, r * 0.86)); },
  beak(sp, lod, r) { return K.translate(K.scale(K.cone(r * 0.32, r * 0.5, sp.beak || "#ffd21f", D[lod] * 0.6), 1, 1, 0.8), 0, -r * 0.15, r * 1.0); },
  mask(sp, lod, r) { const g = K.translate(K.sphere(r * 0.85, "#ffffff", D[lod], r * 0.9, r * 0.35), 0, 0, r * 0.75);
    if (lod < 2) { K.merge(g, K.withMirror(K.translate(K.sphere(r * 0.13, "#101010", 0.5, r * 0.18, r * 0.05), r * 0.25, r * 0.2, r * 1.08))); K.merge(g, K.translate(K.sphere(r * 0.15, "#101010", 0.5, r * 0.15, r * 0.05), 0, -r * 0.35, r * 1.08)); }
    return g; },
  hood(sp, lod, r) { return K.translate(K.sphere(r * 1.12, sp.hood || "#e52521", D[lod], r * 1.12, r * 1.05), 0, 0, -r * 0.12); },
  goggles(sp, lod, r) { const g = K.translate(K.rotate(K.torus(r * 0.95, r * 0.08, "#3a3a3a", D[lod] * 0.6), Math.PI / 2, 0, 0), 0, r * 0.45, 0); if (lod < 2) K.merge(g, K.withMirror(K.translate(K.sphere(r * 0.2, "#ff9a2a", 0.5, r * 0.18, r * 0.08), r * 0.3, r * 0.55, r * 0.92))); return g; },
  tongue(sp, lod, r) { return K.translate(K.sphere(r * 0.25, "#ff4a7a", D[lod] * 0.5, r * 0.1, r * 0.3), 0, -r * 0.55, r * 0.9); },
  fangs(sp, lod, r) { return K.withMirror(K.translate(K.cone(r * 0.06, r * 0.12, "#ffffff", 0.4), r * 0.18, -r * 0.5, r * 0.93)); },
  bow(sp, lod, r) { const g = K.withMirror(K.translate(K.scale(K.sphere(r * 0.3, sp.bow || "#e52521", D[lod] * 0.5), 1, 0.7, 0.4), r * 0.3, r * 1.0, 0)); K.merge(g, K.translate(K.sphere(r * 0.12, sp.bow || "#e52521", 0.5), 0, r * 1.0, 0)); return g; },
  tube(sp, lod, r) { return K.translate(K.rotate(K.cylinder(r * 0.28, r * 0.24, r * 0.7, sp.skin, D[lod] * 0.6), Math.PI / 2, 0, 0), 0, -r * 0.2, r * 1.15); },
  hat(sp, lod, r) { const c = sp.hatColor || "#7a2a6a", g = K.cylinder(r * 0.55, r * 0.6, r * 0.5, c, D[lod] * 0.7); K.translate(g, 0, r * 1.0, -r * 0.05); K.merge(g, K.translate(K.cylinder(r * 1.0, r * 1.0, r * 0.06, c, D[lod] * 0.7), 0, r * 0.76, -r * 0.05)); return g; },
  bandana(sp, lod, r) { return K.translate(K.scale(K.sphere(r * 1.0, sp.bandana || "#ffffff", D[lod] * 0.6), 1, 0.35, 1), 0, -r * 0.55, r * 0.15); },
  cloudBase(sp, lod, r) { return K.geo(); },
  teeth(sp, lod, r) { return K.translate(K.box(r * 0.5, r * 0.12, r * 0.06, "#ffffff"), 0, -r * 0.42, r * 0.9); }
};
/* torso painters: overalls, dress, shirt, shell */
function paintTorso(sp, g, h) {
  return K.paint(g, (p) => {
    if (sp.outfit === "overalls") { if (p[1] < h * 0.05 || (Math.abs(p[0]) < h * 0.22 && p[2] > 0 && p[1] < h * 0.35) || (Math.abs(Math.abs(p[0]) - h * 0.26) < h * 0.07 && p[1] > -h * 0.1)) return sp.overalls; return sp.shirt; }
    if (sp.outfit === "dress") return p[1] < h * 0.1 ? sp.dress : (sp.top || sp.dress);
    if (sp.outfit === "belly") return p[2] > h * 0.15 ? (sp.belly || "#f6e6b8") : sp.body;
    return sp.shirt;
  });
}
export function buildCharacter(sp, lod) {
  lod = lod || 0; const d = D[lod], parts = [], r = sp.headR || 0.26, sc = sp.scale || 1;
  const hipY = 0.5, torsoH = (sp.torsoH || 0.5) * sc, headY = torsoH * 0.95 + r * 0.8;
  // torso (and a dress / shell around the hips)
  const torso = paintTorso(sp, K.sphere(0.24 * sc * (sp.wide || 1), sp.shirt || sp.body || "#ffffff", d, torsoH * 0.55, 0.2 * sc * (sp.wide || 1)), torsoH);
  K.translate(torso, 0, torsoH * 0.45, 0);
  if (sp.outfit === "overalls" && lod < 2) for (const x of [-1, 1]) K.merge(torso, K.translate(K.sphere(0.03 * sc, "#ffd21f", 0.4), x * 0.11 * sc, torsoH * 0.62, 0.19 * sc * (sp.wide || 1)));
  if (sp.outfit === "dress") K.merge(torso, K.translate(K.lathe([[0.2 * sc, torsoH * 0.35], [0.34 * sc, 0.02], [0.36 * sc, -0.12]], sp.dress, d), 0, 0, 0));
  if (sp.shell) { const s = K.translate(K.scale(K.sphere(0.3 * sc, sp.shell, d), 1, 1.05, 0.7), 0, torsoH * 0.5, -0.17 * sc); K.merge(torso, s);
    if (sp.shellRim && lod < 2) K.merge(torso, K.translate(K.rotate(K.torus(0.27 * sc, 0.035 * sc, sp.shellRim, d * 0.6), 0.3, 0, 0), 0, torsoH * 0.5, -0.1 * sc));
    if (sp.spikes && lod < 2) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 1.6 - 0.8, b = i % 2 ? 0.25 : -0.15; K.merge(torso, K.translate(K.rotate(K.cone(0.05 * sc, 0.13 * sc, "#f4ead2", 0.4), -Math.PI / 2 + b, a * 0.5, 0), Math.sin(a) * 0.2 * sc, torsoH * (0.5 + b), -0.33 * sc)); } }
  if (sp.tie && lod < 2) K.merge(torso, K.translate(K.scale(K.sphere(0.09 * sc, sp.tie, 0.5), 0.8, 1.4, 0.4), 0, torsoH * 0.55, 0.2 * sc));
  if (sp.bib && lod < 2) K.merge(torso, K.translate(K.scale(K.sphere(0.18 * sc, sp.bib, 0.6), 1, 1, 0.35), 0, torsoH * 0.5, 0.17 * sc));
  parts.push(part("torso", torso, sp.torsoMat || "cloth", [0, hipY, -0.05], "root"));
  // head and its features
  const head = sp.headShape === "egg" ? K.sphere(r, sp.skin, d, r * 1.12, r * 1.02) : sp.headShape === "wide" ? K.sphere(r * 1.12, sp.skin, d, r * 0.95, r) : K.sphere(r, sp.skin, d);
  const extras = K.geo();
  if (sp.face !== false && lod < 2) K.merge(extras, eyes(sp, lod, r, sp.eyeY != null ? sp.eyeY * r : r * 0.12, r * 0.86, r * (sp.eyeGap || 0.3), { iris: sp.iris, w: sp.eyeW, h: sp.eyeH }));
  const SILHOUETTE = ["cap", "mushroom", "longHair", "hood", "bigCrown", "snout", "muzzle", "horns", "hat"];   // all that is left at LOD 2
  const feats = (sp.features || []).filter(f => lod < 2 || SILHOUETTE.includes(f));
  for (const f of feats) if (FEATURES[f]) K.merge(extras, FEATURES[f](sp, lod, r));
  parts.push(part("head", K.translate(K.combine(head, extras), 0, r * 0.85, 0), "skin", [0, torsoH * 0.95, 0], "torso"));   // the pivot is the neck
  // arms (shoulder pivots), reaching to the steering wheel; gloves or bare hands
  const armLen = 0.36 * sc, hand = sp.gloves || sp.skin;
  for (const side of [1, -1]) {
    const arm = K.translate(K.rotate(K.capsule(0.055 * sc * (sp.armW || 1), armLen, sp.sleeve || sp.shirt || sp.body || sp.skin, d * 0.6), Math.PI / 2 - 0.5, 0, 0), 0, -armLen * 0.25, armLen * 0.42);
    if (lod < 2) K.merge(arm, K.translate(K.sphere(0.075 * sc * (sp.handS || 1), hand, d * 0.6), 0, -armLen * 0.45, armLen * 0.88));
    parts.push(part(side > 0 ? "armL" : "armR", arm, sp.gloves ? "plastic" : "skin", [side * 0.25 * sc * (sp.wide || 1), torsoH * 0.8, 0], "torso"));
  }
  // seated legs and shoes
  if (lod < 2 || true) { const legs = K.geo(); for (const side of [1, -1]) { const leg = K.translate(K.rotate(K.capsule(0.07 * sc, 0.3 * sc, sp.pants || sp.overalls || sp.body || sp.skin, d * 0.6), Math.PI / 2, 0, 0), side * 0.12 * sc, 0.02, 0.22);
      if (lod < 2) K.merge(leg, K.translate(K.sphere(0.085 * sc, sp.shoes || "#6a3a1a", d * 0.5, 0.07 * sc, 0.12 * sc), side * 0.12 * sc, 0.0, 0.47)); K.merge(legs, leg); }
    parts.push(part("legs", legs, "cloth", [0, hipY, 0], "root")); }
  if (sp.cloud) parts.push(part("cloud", K.combine(...[[0, 0], [0.3, 0.05], [-0.3, 0.05], [0, 0.25], [0.2, -0.25], [-0.2, -0.25]].slice(0, lod < 2 ? 6 : 3).map(([x, z]) => K.translate(K.sphere(0.32, "#ffffff", d * 0.6), x, 0.35, z))), "cloth", [0, 0, 0], "root"));
  const height = hipY + torsoH * 0.95 + r * 2;
  return { id: sp.id, parts, height, headR: r };
}
export const FEATURE_NAMES = Object.keys(FEATURES);
