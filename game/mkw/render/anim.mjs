/* game/mkw/render/anim.mjs: rigid-part animation of a racer from its sim state. Steer lean left / right, drift pose, jump / trick spin,
   boost (lean back), hit and spin-out, look back, item throw, start pose (revving), win and lose poses at the results; wheels spin with
   distance and the front ones steer; the steering wheel turns; the kart squashes on landing. */
export function animateRacer(vis, k, dt, t, place, state) {
  const P = vis.parts, K = vis.kartParts, A = vis.anim;
  const steer = A.steer += ((k.drift ? k.drift * 0.6 : (k.lastSteer || 0)) - A.steer) * Math.min(1, dt * 10);
  // wheels: spin with speed (rad = distance / radius), the front ones steer
  for (const w of vis.wheels) { const node = K[w.name]; if (!node) continue; A.wheel = (A.wheel || 0) + (k.v * dt) / w.r; node.rotation.set(A.wheel, w.front ? steer * 0.45 : 0, 0, "YXZ"); }
  if (K.steer) K.steer.rotation.z = -steer * 1.2;
  // landing squash
  if (k.air) A.wasAir = true; else if (A.wasAir) { A.wasAir = false; A.squash = 0.18; }
  A.squash = Math.max(0, (A.squash || 0) - dt * 0.9); if (K.body) K.body.scale.set(1 + A.squash * 0.4, 1 - A.squash, 1 + A.squash * 0.3);
  if (!P) return;
  let lean = -steer * 0.22, pitch = 0, headYaw = 0, armL = 0, armR = 0;
  if (k.boostT > 0 || k.starT > 0) pitch = -0.18;
  if (k.look) headYaw = Math.PI * 0.85;
  if (A.throwT > 0) { A.throwT -= dt; armR = -1.6 * Math.sin(Math.min(1, A.throwT / 0.35) * Math.PI); }
  if (state === "countdown") { lean = Math.sin(t * 18) * 0.03; pitch = 0.08; }
  if (state === "results" && place != null) { if (place <= 3) { armL = -2.6; armR = -2.6; pitch = -0.1; lean = Math.sin(t * 6) * 0.15; } else if (place > 12) { pitch = 0.35; headYaw = Math.sin(t * 2) * 0.4; } }
  if (k.trickSpin > 0) { /* the whole racer spins in vis.update */ }
  if (P.torso) P.torso.rotation.set(pitch, 0, lean);
  if (P.head) P.head.rotation.set(0, headYaw * (A.look = (A.look || 0) + ((k.look ? 1 : 0) - (A.look || 0)) * Math.min(1, dt * 10)), lean * 0.4);
  if (P.armL) P.armL.rotation.set(armL, 0, 0);
  if (P.armR) P.armR.rotation.set(armR, 0, 0);
}
export function onEvent(vis, e) { if (e.type === "use") vis.anim.throwT = 0.35; if (e.type === "trick" || e.type === "chargejump") vis.anim.trick = 0.5; if (e.type === "hit") vis.anim.hit = 1.0; }
