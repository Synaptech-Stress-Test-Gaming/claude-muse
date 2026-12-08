/* game/mkw/render/renderer.mjs: the scene. One WebGL2 canvas; the world (road, scenery, instanced props), 24 racers (articulated at LOD 0/1,
   one merged mesh at LOD 2, chosen by distance to the nearest camera), item boxes and coins (instanced), item objects, particles, the
   countdown lamps; one or two viewports with scissor, each with its own camera, culling and composer. */
import * as THREE from "three";
import { toGeometry, material, modelGroup, modelMerged } from "./convert.mjs";
import { setupLighting, skyEnvironment } from "./lighting.mjs";
import { makeComposer } from "./post.mjs";
import { PRESETS } from "./quality.mjs";
import { createFx, SPARK, CHARGE_SPARK } from "./fx.mjs";
import { animateRacer, onEvent } from "./anim.mjs";
import { characterModel } from "../models/characters/roster.mjs";
import { buildVehicle, kindFor, glider } from "../models/vehicles.mjs";
import { CHAR_BY_ID } from "../sim/kart.mjs";
import { ITEM_MODELS, PROJECTILES, itemBox } from "../models/items.mjs";
import { buildWorld, propGeo } from "../models/scenery.mjs";
import { spriteTexture } from "../models/textures.mjs";
const LAMP_OFF = new THREE.Color(0.15, 0.04, 0.04), LAMP_RED = new THREE.Color(3, 0.2, 0.15), LAMP_GREEN = new THREE.Color(0.2, 3, 0.4);

export function createRenderer(canvas, opt) {
  opt = opt || {};
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  const R = { renderer, scene, quality: opt.quality || "medium", racers: [], objs: new Map(), views: [], t: 0, worldMeshes: [] };
  R.preset = PRESETS[R.quality];
  R.lights = setupLighting(scene, opt.theme, R.preset);
  R.env = skyEnvironment(renderer, scene, opt.theme);
  R.fx = createFx(scene); R.fx.scale = R.preset.particles;
  const gl = renderer.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info");
  R.gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  R.webgl2 = renderer.capabilities.isWebGL2;

  /* ---------- the world of one route segment's track ---------- */
  R.setWorld = function (T, theme, seed) {
    R.T = T; const W = buildWorld(T, theme, seed);
    for (const m of W.meshes) { const mesh = new THREE.Mesh(toGeometry(m.geo), material(m.mat)); mesh.receiveShadow = m.name !== "gate"; mesh.castShadow = ["barrier", "wallride", "pillars", "gate", "ramp", "ledgeFace", "rail"].includes(m.name); mesh.name = m.name; scene.add(mesh); R.worldMeshes.push(mesh); }
    const kindMat = { tree: "leaf", pine: "leaf", bush: "leaf", palm: "leaf", hill: "grass", rock: "stone", building: "plastic", stand: "plastic", fan: "cloth", flag: "cloth", sign: "plastic", mountain: "stone" };
    const dummy = new THREE.Object3D(), fanCols = ["#e52521", "#2a4fd6", "#ffd21f", "#2fae3f", "#ff8fc8", "#ffffff", "#7a3fb8"];
    for (const kind in W.props) { const list = W.props[kind]; if (!list.length) continue;
      const geo = toGeometry(propGeo(kind)), mat = kind === "fan" || kind === "flag" ? material("cloth") : material(kindMat[kind] || "plastic");
      const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = !["hill", "fan", "mountain"].includes(kind); im.receiveShadow = false;
      list.forEach((p, i) => { dummy.position.set(p[0], p[1], p[2]); dummy.rotation.set(0, p[3], 0); dummy.scale.setScalar(p[4]); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
        if (kind === "fan" || kind === "flag") im.setColorAt(i, new THREE.Color(fanCols[i % fanCols.length])); });
      im.name = kind; scene.add(im); R.worldMeshes.push(im); }
    // countdown lamps
    R.lamps = W.lamps.map(p => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), new THREE.MeshBasicMaterial({ color: LAMP_OFF.clone(), toneMapped: false })); m.position.set(p[0], p[1], p[2]); scene.add(m); return m; });
    try { const hide = new URLSearchParams(location.search).get("mkwhide"); if (hide) { const set = new Set(hide.split(",")); scene.traverse(o => { if (set.has(o.name)) o.visible = false; }); if (set.has("sky")) R.lights.sky.visible = false; } } catch (e) {}   // debugging aid
    R.decks = []; for (let i = 0; i < T.N; i += 4) if (T.Mg[i] < 1.5 && T.Y[i] > 2) R.decks.push([T.X[i], T.Y[i], T.Z[i]]);
    R.worldBounds = W.bounds;
  };
  /* ---------- item boxes and coins (instanced) ---------- */
  R.setPickups = function (race) {
    const dummy = new THREE.Object3D();
    const bx = itemBox(1, false), bx2 = itemBox(1, true);
    R.boxIM = new THREE.InstancedMesh(toGeometry(bx.geo), material("glass"), race.boxes.length); R.boxIM.castShadow = true; scene.add(R.boxIM);
    R.coinIM = new THREE.InstancedMesh(toGeometry(ITEM_MODELS.coin(1).geo), material("gold"), Math.max(1, race.coins.length)); R.coinIM.castShadow = true; scene.add(R.coinIM);
    R.boxDouble = new THREE.InstancedMesh(toGeometry(bx2.geo), material("glass"), Math.max(1, race.boxes.filter(b => b.double).length)); scene.add(R.boxDouble);
    R._dummy = dummy;
  };
  /* ---------- racers ---------- */
  const blobGeo = new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), blobMat = new THREE.MeshBasicMaterial({ map: spriteTexture(THREE, "shadow"), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  R.addRacer = function (k) {
    const ch = CHAR_BY_ID[k.char], kind = kindFor(k.char, ch.w), root = new THREE.Group(), lods = [];
    for (let lod = 0; lod < 2; lod++) {
      const g = new THREE.Group(), veh = buildVehicle(kind, ch.c, lod), vg = modelGroup(veh), cm = characterModel(k.char, lod), cg = modelGroup(cm);
      cg.position.set(0, veh.seatY - 0.45, veh.seatZ); g.add(vg); g.add(cg); g.visible = lod === 0; root.add(g);
      lods.push({ g, kartParts: vg.userData.parts, parts: cg.userData.parts, wheels: veh.wheels, veh });
    }
    { const veh = buildVehicle(kind, ch.c, 2), cm = characterModel(k.char, 2); const merged = { parts: veh.parts.concat(cm.parts.map(p => Object.assign({}, p, { pivot: p.parent === "root" ? [p.pivot[0], p.pivot[1] + veh.seatY - 0.45, p.pivot[2] + veh.seatZ] : p.pivot }))) };
      const m = new THREE.Mesh(modelMerged(merged), material("plastic")); m.castShadow = true; m.visible = false; root.add(m); lods.push({ g: m }); }
    const blob = new THREE.Mesh(blobGeo, blobMat); scene.add(blob);
    const gl2 = new THREE.Mesh(toGeometry(glider(ch.c[0], 1)), material("cloth")); gl2.visible = false; root.add(gl2);
    scene.add(root);
    const vis = { k, root, lods, lod: 0, blob, glider: gl2, anim: { steer: 0 }, kind };
    Object.assign(vis, lods[0]);
    R.racers.push(vis); return vis;
  };
  R.setLod = function (vis, lod) { if (vis.lod === lod) return; vis.lods[vis.lod].g.visible = false; vis.lods[lod].g.visible = true; vis.lod = lod; if (lod < 2) Object.assign(vis, vis.lods[lod]); };

  /* ---------- per-frame update from the race ---------- */
  const objModels = {};
  function objMesh(o) {
    const type = o.type === "fire" ? "fireball" : o.type === "ice" ? "iceball" : o.type === "boomerang" ? "boomerangObj" : o.type === "coin" ? "coinObj" : o.type;
    const src = PROJECTILES[type] ? PROJECTILES[type](1) : ITEM_MODELS[type] ? ITEM_MODELS[type](1) : ITEM_MODELS.green(1);
    if (!objModels[type]) objModels[type] = { geo: toGeometry(src.geo), mat: material(src.mat) };
    const m = new THREE.Mesh(objModels[type].geo, objModels[type].mat); m.castShadow = true; scene.add(m); return m;
  }
  R.update = function (race, dt, cams) {
    R.t += dt; const t = R.t, now = race.t;
    // lamps: 3-2-1 red, then green
    if (R.lamps) R.lamps.forEach((m, i) => { const on = race.state === "countdown" ? (now >= -3 + i) : true; m.material.color.copy(race.state === "countdown" ? (on ? LAMP_RED : LAMP_OFF) : LAMP_GREEN); });
    for (const vis of R.racers) {
      const k = vis.k, T = race.trackOf(k), w = T.toWorld(k.s, k.lat, k.h), a = T.at(k.s);
      vis.root.visible = !k.eliminated || (vis.elimT = (vis.elimT || 0) + dt) < 1.2;
      if (k.eliminated) { vis.root.position.y += dt * 6; vis.root.rotation.y += dt * 8; vis.blob.visible = false; continue; }
      const yaw = a.th + k.psi;
      let spin = k.spinAng || 0; if (vis.anim.trick > 0) { vis.anim.trick -= dt; spin += (1 - vis.anim.trick / 0.5) * Math.PI * 2; }
      vis.root.position.set(w.x, w.y, w.z);
      const pitch = -Math.atan(a.slope), roll = (k.wall ? k.wall.side * 1.35 : 0) - (a.bank * Math.PI / 180) * Math.sign(a.k) * 0.9;
      vis.root.rotation.set(pitch, Math.PI / 2 - yaw - spin, roll, "YXZ");
      const sc = k.megaT > 0 ? 2.1 : k.shrinkT > 0 ? 0.6 : 1; vis.root.scale.setScalar(vis.root.scale.x + (sc - vis.root.scale.x) * Math.min(1, dt * 6));
      vis.root.visible = vis.root.visible && !(k.ghostT > 0 && Math.floor(t * 12) % 2 === 0);
      // LOD by the nearest camera
      let dmin = Infinity; for (const c of cams || []) dmin = Math.min(dmin, c.position.distanceTo(vis.root.position));
      const L = R.preset.lod; R.setLod(vis, dmin < L[0] ? 0 : dmin < L[1] ? 1 : 2);
      vis.root.visible = vis.root.visible && dmin < R.preset.drawDist;
      if (vis.lod < 2) animateRacer(vis, k, dt, t, k.place, race.state);
      vis.glider.visible = !!(k.air && k.glide);
      // contact shadow on the ground under the kart
      const gy = T.surfaceY(k.s, k.lat, a) + (k.onLedge ? 0 : T.surface(k.s, k.lat).ground) + 0.04;
      vis.blob.position.set(w.x, k.wall ? w.y : gy, w.z); vis.blob.rotation.y = Math.PI / 2 - yaw; vis.blob.visible = vis.root.visible && !k.wall; vis.blob.material.opacity = Math.max(0.2, 1 - k.h * 0.25);
      // particles: drift sparks, charge sparks, boost flames, dust / splash / snow, tyre marks
      const back = (o) => ({ x: w.x - Math.cos(yaw) * o, z: w.z - Math.sin(yaw) * o });
      if (vis.root.visible && dmin < 90) {
        if (k.drift && k.mt) { for (const side of [-1, 1]) { const b = back(0.8), nx = -Math.sin(yaw) * side * 0.6, nz = Math.cos(yaw) * side * 0.6; R.fx.emit(b.x + nx, w.y + 0.15, b.z + nz, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2, SPARK[k.mt], 0.25, 0.28); } }
        if (k.charging && k.chargeLv) { const b = back(0.9); R.fx.emit(b.x, w.y + 0.2, b.z, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2, CHARGE_SPARK[k.chargeLv], 0.3, 0.32); }
        if (k.rail) { const b = back(0.2); R.fx.emit(b.x, w.y, b.z, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, [1, 0.8, 0.3], 0.25, 0.2); }
        if (k.boostT > 0 || k.bulletT > 0) { const b = back(1.15); R.fx.emit(b.x, w.y + 0.65, b.z, -Math.cos(yaw) * 4, 0.6, -Math.sin(yaw) * 4, [1, 0.45, 0.1], 0.18, 0.55); }
        if (k.starT > 0) R.fx.emit(w.x, w.y + 1, w.z, (Math.random() - 0.5) * 4, 2, (Math.random() - 0.5) * 4, "rainbow", 0.4, 0.4);
        if (!k.air && Math.abs(k.v) > 8 && (k.surf === "offroad" || k.surf === "sand" || k.surf === "snow")) { const b = back(1); R.fx.emit(b.x, w.y + 0.2, b.z, (Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3, k.surf === "snow" ? [1, 1, 1] : k.surf === "sand" ? [0.9, 0.8, 0.55] : [0.55, 0.45, 0.3], 0.6, 0.5); }
        if (!k.air && k.surf === "water" && Math.abs(k.v) > 5) { const b = back(0.6); R.fx.emit(b.x, w.y + 0.2, b.z, (Math.random() - 0.5) * 5, 3, (Math.random() - 0.5) * 5, [0.7, 0.85, 1], 0.5, 0.45); }
        if (k.drift && !k.air) for (const side of [-1, 1]) { const b = back(0.7), nx = -Math.sin(yaw) * side * 0.6, nz = Math.cos(yaw) * side * 0.6; R.fx.mark(vis.k.id + side, [b.x + nx - Math.cos(yaw) * 0.0, gy, b.z + nz], [b.x + nx * 1.3, gy, b.z + nz * 1.3]); }
        else { R.fx.endMark(vis.k.id + 1); R.fx.endMark(vis.k.id - 1); }
      }
    }
    // item boxes and coins
    if (R.boxIM) { const d = R._dummy; let i = 0, j = 0;
      for (const b of race.boxes) { const T = race.route[b.seg].T, w = T.toWorld(b.s, b.lat, 0.3 + Math.sin(t * 2 + b.s) * 0.12);
        d.position.set(w.x, w.y, w.z); d.rotation.set(0.3, t * 1.4 + b.s, 0.2); d.scale.setScalar(b.respawn <= 0 ? 1 : b.respawn < 0.3 ? Math.max(0.001, 1 - b.respawn / 0.3) : 0.0001); d.updateMatrix();   // pops back in
        if (b.double) R.boxDouble.setMatrixAt(j++, d.matrix); else R.boxIM.setMatrixAt(i++, d.matrix); }
      R.boxIM.count = i; R.boxDouble.count = j; R.boxIM.instanceMatrix.needsUpdate = true; R.boxDouble.instanceMatrix.needsUpdate = true;
      let c = 0; for (const co of race.coins) { const T = race.route[co.seg].T, w = T.toWorld(co.s, co.lat, 0.6); d.position.set(w.x, w.y, w.z); d.rotation.set(0, t * 3 + co.s, 0); d.scale.setScalar(co.got ? 0.0001 : 1); d.updateMatrix(); R.coinIM.setMatrixAt(c++, d.matrix); }
      R.coinIM.count = c; R.coinIM.instanceMatrix.needsUpdate = true; }
    // item objects on the track
    const seen = new Set();
    for (const o of race.objs) { seen.add(o); let m = R.objs.get(o); if (!m) { m = objMesh(o); R.objs.set(o, m); }
      const T = race.route[o.seg || 0].T, w = T.toWorld(o.s, o.lat, (o.h || 0) + (o.type === "spiny" ? 6 : 0)), a = T.at(o.s);
      m.position.set(w.x, w.y, w.z); m.rotation.set(0, Math.PI / 2 - a.th + (["green", "red", "coinshell", "boomerang", "coin"].includes(o.type) ? t * 12 : 0), 0); }
    for (const [o, m] of R.objs) if (!seen.has(o)) { scene.remove(m); R.objs.delete(o); }
    // events -> effects and poses
    for (const e of race.events) {
      const vis = R.racers.find(v => v.k.id === e.kart); if (vis) onEvent(vis, e);
      if (e.type === "explode" && vis) { const T = race.trackOf(vis.k), w = T.toWorld(e.s, e.lat, 1); R.fx.burst(w.x, w.y, w.z, [1, 0.55, 0.15], 60, 9, 0.8); }
      if (e.type === "hit" && vis) { const p = vis.root.position; R.fx.burst(p.x, p.y + 1, p.z, [1, 1, 0.6], 20, 5, 0.5); }
      if ((e.type === "coin" || e.type === "box") && vis && vis.lod < 2) { const p = vis.root.position; R.fx.burst(p.x, p.y + 1.2, p.z, e.type === "coin" ? [1, 0.85, 0.2] : [0.7, 0.9, 1], 8, 3, 0.4); }
      if (e.type === "miniturbo" && vis) { const p = vis.root.position; R.fx.burst(p.x, p.y + 0.5, p.z, SPARK[e.stage] || SPARK[1], 14, 4, 0.35); }
    }
    R.fx.update(dt);
  };

  /* ---------- views and rendering ---------- */
  R.setViews = function (list) {   // list: [{ cam, rect }], rect in CSS px of the canvas
    for (const v of R.views) if (v.composer) v.composer.dispose();
    R.views = list.map(v => Object.assign({}, v, { composer: null }));
    R.resize();
  };
  R.resize = function () {
    const cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1, pr = (opt.pixelRatio || Math.min(2, (window.devicePixelRatio || 1))) * R.preset.renderScale;
    renderer.setPixelRatio(pr); renderer.setSize(cw, ch, false);
    for (const v of R.views) { if (v.composer) v.composer.dispose(); v.composer = makeComposer(renderer, scene, v.cam, Math.round(v.rect.w * pr), Math.round(v.rect.h * pr), R.preset); v.cam.aspect = v.rect.w / v.rect.h; v.cam.updateProjectionMatrix(); }
  };
  R.render = function () {
    const ch = canvas.clientHeight || 1;
    for (const v of R.views) {
      const r = v.rect, y = ch - r.y - r.h;
      renderer.setViewport(r.x, y, r.w, r.h); renderer.setScissor(r.x, y, r.w, r.h);
      R.lights.forCamera(v.cam, R.t);
      v.cam.far = R.preset.drawDist + 200; v.cam.updateProjectionMatrix();
      if (v.composer) v.composer.render(); else renderer.render(scene, v.cam);
    }
  };
  R.setQuality = function (q) {
    if (!PRESETS[q] || q === R.quality) return; R.quality = q; R.preset = PRESETS[q];
    renderer.shadowMap.enabled = R.preset.cascades > 0; R.lights.apply(R.preset); R.fx.scale = R.preset.particles; R.resize();
  };
  R.dispose = function () { for (const v of R.views) if (v.composer) v.composer.dispose(); renderer.dispose(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); };
  renderer.shadowMap.enabled = R.preset.cascades > 0;
  return R;
}
