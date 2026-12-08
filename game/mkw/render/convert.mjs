/* game/mkw/render/convert.mjs: kit geometry -> three.js. One shared material per library entry (so CSM patches each once).
   Glow materials are unlit and not tone-mapped (they feed the bloom pass). */
import * as THREE from "three";
import { MATERIALS } from "../models/materials.mjs";
import { makeTexture } from "../models/textures.mjs";
export function toGeometry(g) {
  const b = new THREE.BufferGeometry();
  b.setAttribute("position", new THREE.Float32BufferAttribute(g.pos, 3));
  b.setAttribute("normal", new THREE.Float32BufferAttribute(g.nrm, 3));
  b.setAttribute("color", new THREE.Float32BufferAttribute(g.col, 3));
  if (g.uv && g.uv.length) b.setAttribute("uv", new THREE.Float32BufferAttribute(g.uv, 2));
  b.setIndex(g.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(g.idx, 1) : new THREE.Uint16BufferAttribute(g.idx, 1));
  b.computeBoundingSphere(); b.computeBoundingBox();
  return b;
}
const mats = {};
let onLit = null;   // the CSM hook (setupMaterial) for lit materials
export function setLitHook(fn) { onLit = fn; for (const k in mats) if (mats[k].isMeshStandardMaterial && fn) fn(mats[k]); }
export function material(name) {
  if (mats[name]) return mats[name];
  const d = MATERIALS[name] || MATERIALS.plastic; let m;
  if (d.emissive) m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(d.emissive, d.emissive, d.emissive), toneMapped: false });
  else {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: d.roughness, metalness: d.metalness });
    if (d.map) { m.map = makeTexture(THREE, d.map); }
    if (d.transparent) { m.transparent = true; m.opacity = d.transparent; m.depthWrite = d.transparent > 0.8; }
    if (onLit) onLit(m);
  }
  m.name = name; return mats[name] = m;
}
export function allMaterials() { return Object.values(mats); }
/* a rigid-part model -> a THREE.Group with one child Group per part, positioned at its pivot (parent-relative), named like the part */
export function modelGroup(model, opt) {
  opt = opt || {}; const root = new THREE.Group(), byName = { root };
  for (const p of model.parts) {
    const pivot = new THREE.Group(); pivot.name = p.name; pivot.position.set(p.pivot[0], p.pivot[1], p.pivot[2]);
    const mesh = new THREE.Mesh(toGeometry(p.geo), material(opt.mat || p.mat)); mesh.castShadow = opt.shadow !== false; mesh.receiveShadow = false;
    pivot.add(mesh); byName[p.name] = pivot;
  }
  for (const p of model.parts) (byName[p.parent] || root).add(byName[p.name]);
  root.userData.parts = byName;
  return root;
}
/* one merged static mesh of a model (far LOD: one draw call) */
export function modelMerged(model, extra) {
  const parts = model.parts.slice(), all = { pos: [], nrm: [], col: [], idx: [] };
  const world = {}; const pos = p => { if (!p) return [0, 0, 0]; const par = model.parts.find(q => q.name === p.parent); const b = par ? pos(par) : [0, 0, 0]; return [b[0] + p.pivot[0], b[1] + p.pivot[1], b[2] + p.pivot[2]]; };
  for (const p of parts) { const o = pos(p), base = all.pos.length / 3; for (let i = 0; i < p.geo.pos.length; i += 3) all.pos.push(p.geo.pos[i] + o[0], p.geo.pos[i + 1] + o[1], p.geo.pos[i + 2] + o[2]);
    all.nrm.push(...p.geo.nrm); all.col.push(...p.geo.col); for (const i of p.geo.idx) all.idx.push(i + base); }
  void world; void extra;
  return toGeometry(all);
}
