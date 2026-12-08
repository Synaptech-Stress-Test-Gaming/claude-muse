/* game/mkw/render/fx.mjs: particles and marks. Drift sparks (blue, orange, rainbow by Mini-Turbo stage; the same colours for charge-jump
   levels: blue, yellow, rainbow), exhaust flames on boosts, dust / sand / snow / splash by surface, tyre marks, item hit bursts, explosions,
   coins popping. One THREE.Points pool (additive) and one tyre-mark ribbon pool. Quality scales the particle count. */
import * as THREE from "three";
import { spriteTexture } from "../models/textures.mjs";
const MAX = 2400, MARKS = 1200;
export function createFx(scene) {
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), size = new Float32Array(MAX), P = [];
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: spriteTexture(THREE, "soft") }, scale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: "attribute float size; varying vec3 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * 1.6, t.a); }", toneMapped: false });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  // tyre marks: quads in a ring buffer
  const mpos = new Float32Array(MARKS * 4 * 3), midx = []; for (let i = 0; i < MARKS; i++) { const b = i * 4; midx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const mgeo = new THREE.BufferGeometry(); mgeo.setAttribute("position", new THREE.BufferAttribute(mpos, 3)); mgeo.setIndex(midx);
  const marks = new THREE.Mesh(mgeo, new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); marks.frustumCulled = false; scene.add(marks);
  let mi = 0; const lastMark = new Map();
  const FX = { scale: 1, pts, marks };
  FX.emit = function (x, y, z, vx, vy, vz, c, life, sz) { if (P.length >= MAX * FX.scale) return; P.push({ x, y, z, vx, vy, vz, c, life, t: 0, sz: sz || 0.3 }); };
  FX.burst = function (x, y, z, c, n, speed, life) { n = Math.round(n * FX.scale); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, b = Math.random() * 3.14, s = speed * (0.4 + Math.random() * 0.6);
    FX.emit(x, y, z, Math.cos(a) * Math.sin(b) * s, Math.abs(Math.cos(b)) * s, Math.sin(a) * Math.sin(b) * s, c, life * (0.6 + Math.random() * 0.6), 0.5); } };
  FX.mark = function (key, a, b) { const prev = lastMark.get(key); lastMark.set(key, [a, b]); if (!prev) return; const o = (mi % MARKS) * 12; mi++;
    const q = [prev[0], prev[1], b, a]; for (let k = 0; k < 4; k++) { mpos[o + k * 3] = q[k][0]; mpos[o + k * 3 + 1] = q[k][1] + 0.02; mpos[o + k * 3 + 2] = q[k][2]; } mgeo.attributes.position.needsUpdate = true; };
  FX.endMark = key => lastMark.delete(key);
  FX.update = function (dt) {
    let n = 0;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life) { P.splice(i, 1); continue; } p.vy -= 6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    for (const p of P) { if (n >= MAX) break; const f = 1 - p.t / p.life; pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
      let c = p.c; if (c === "rainbow") { const h = (p.t * 3 + p.x * 0.1) % 1; c = [0.5 + 0.5 * Math.sin(6.28 * h), 0.5 + 0.5 * Math.sin(6.28 * (h + 0.33)), 0.5 + 0.5 * Math.sin(6.28 * (h + 0.66))]; }
      col[n * 3] = c[0] * f; col[n * 3 + 1] = c[1] * f; col[n * 3 + 2] = c[2] * f; size[n] = p.sz * (0.5 + f); n++; }
    geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.size.needsUpdate = true;
  };
  return FX;
}
export const SPARK = { 1: [0.25, 0.55, 1.0], 2: [1.0, 0.55, 0.12], 3: "rainbow" };
export const CHARGE_SPARK = { 1: [0.25, 0.55, 1.0], 2: [1.0, 0.9, 0.2], 3: "rainbow" };
