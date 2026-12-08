/* game/mkw/render/camera.mjs: the chase camera, one per human. A spring arm behind the kart; FOV 60 to 78 deg with speed plus a kick on
   boosts; it leans and swings out in drifts; look behind while the key is held; it pulls in when the road (a bridge deck) is between the
   camera and the kart; it tilts when the kart is airborne. A spectator camera follows another kart the same way. */
import * as THREE from "three";
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function chaseCamera(aspect) {
  const cam = new THREE.PerspectiveCamera(62, aspect, 0.3, 1200);
  const st = { cam, pos: null, look: V(0, 0, 0), fov: 62, roll: 0, swing: 0, back: 0, dist: 6.2 };
  st.update = function (k, w, dt, T, decks) {
    const yaw = w.th + k.psi, fx = Math.cos(yaw), fz = Math.sin(yaw), back = k.look ? 1 : 0;
    st.back += (back - st.back) * Math.min(1, dt * 14);
    const dir = 1 - 2 * st.back, speed = Math.max(0, k.v);
    st.swing += ((k.drift ? -k.drift * 1.3 : 0) - st.swing) * Math.min(1, dt * 3);
    let dist = 6.2 + Math.min(1.2, speed / 40);
    // pull in under a deck that is between the camera and the kart
    if (decks && decks.length) for (const d of decks) { const dx = d[0] - (w.x - fx * dist * dir), dz = d[2] - (w.z - fz * dist * dir); if (dx * dx + dz * dz < 81 && d[1] > w.y + 0.8 && d[1] < w.y + 6) { dist = Math.min(dist, 3.2); break; } }
    st.dist += (dist - st.dist) * Math.min(1, dt * 4);
    const nx = -fz, nz = fx, h = 2.4 + (k.air ? 0.8 : 0);
    const want = V(w.x - fx * st.dist * dir + nx * st.swing * dir, w.y + h, w.z - fz * st.dist * dir + nz * st.swing * dir);
    if (!st.pos) st.pos = want.clone();
    const kk = 1 - Math.exp(-dt * (st.back > 0.5 ? 20 : 7.5));
    st.pos.lerp(want, kk);
    if (T) { const floor = w.y + 0.9; if (st.pos.y < floor) st.pos.y = floor; }
    const lookAt = V(w.x + fx * 4 * dir, w.y + 1.1 - (k.air ? 0.6 : 0), w.z + fz * 4 * dir);
    st.look.lerp(lookAt, 1 - Math.exp(-dt * 12));
    cam.position.copy(st.pos); cam.lookAt(st.look);
    st.roll += ((k.drift ? k.drift * 0.06 : 0) + (k.wall ? k.wall.side * 0.25 : 0) - st.roll) * Math.min(1, dt * 4);
    cam.rotateZ(st.roll);
    const boost = k.boostT > 0 || k.starT > 0 || k.bulletT > 0 ? 6 : 0;
    const fov = 60 + 18 * Math.max(0, Math.min(1, (speed - 8) / 36)) + boost;
    st.fov += (fov - st.fov) * Math.min(1, dt * 5);
    if (Math.abs(cam.fov - st.fov) > 0.05) { cam.fov = st.fov; cam.updateProjectionMatrix(); }
  };
  st.setAspect = a => { cam.aspect = a; cam.updateProjectionMatrix(); };
  return st;
}
/* a fixed path for the benchmark: a slow orbit-and-follow over the course (deterministic) */
export function benchPath(T, t, cam) {
  const s = (t * 26) % T.L, w = T.toWorld(s, 0, 0), a = T.at(s);
  cam.position.set(w.x - a.fx * 9, w.y + 3.5, w.z - a.fz * 9); cam.lookAt(w.x + a.fx * 6, w.y + 1, w.z + a.fz * 6);
}
