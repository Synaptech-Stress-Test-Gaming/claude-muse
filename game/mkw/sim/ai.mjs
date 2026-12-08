/* game/mkw/sim/ai.mjs: NPC driving. Ported from the old game: follow the racing line with look-ahead, drift on tight bends, same skill
   spread (0.965 to 1.0, here over 22 or 23 NPCs) and the same rubber band clamp(1 - gap/6000, 0.92, 1.07) with the gap in metres
   (6000 old units = 720 m: the old game's 250 units/s top speed is 30 m/s). An NPC with skill >= 0.99 also takes the rail / wall-ride /
   charge-jump lines a course marks on its aiLine ("use"). Pure. */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const RUBBER_M = 720;
export function rubber(gap) { return clamp(1 - gap / RUBBER_M, 0.92, 1.07); }
export function skillOf(i, n, rnd) { return 0.965 + 0.035 * (n > 1 ? i / (n - 1) : 1) * (0.99 + rnd() * 0.01); }
/* line target at s for this NPC: entries with `use` only for skilled NPCs */
function target(T, k, s) {
  const L = T.aiLine; if (!L.length) return { lat: 0 };
  const skilled = k.ai.skill >= 0.99;
  const pts = skilled ? L : L.filter(p => !p.use);
  if (!pts.length) return { lat: 0 };
  s = T.wrapS(s); let i = pts.findIndex(p => p.s > s); if (i < 0) i = T.loop ? 0 : pts.length - 1;
  const b = pts[i], a = pts[(i - 1 + pts.length) % pts.length]; if (!T.loop && i === 0) return b;
  const span = ((b.s - a.s) + T.L) % T.L || T.L, f = Math.min(1, (((s - a.s) + T.L) % T.L) / span);
  return { lat: a.lat + (b.lat - a.lat) * f, drift: f < 0.5 ? a.drift : b.drift, use: a.use && b.use ? a.use : null };
}
export function aiInput(g, k) {
  const T = g.trackOf(k), A = k.ai, la = 8 + Math.max(0, k.v) * 0.35;
  const tg = target(T, k, k.s + la), half = T.at(k.s + la).w / 2 - 1.2;
  let want = clamp(tg.lat + A.lane, -half, half);
  const raised = (s, l) => T.surface(s, l - 1.3).ground > k.h + 0.2 || T.surface(s, l + 1.3).ground > k.h + 0.2 || T.surface(s, l).ground > k.h + 0.2;
  if (!tg.use) for (let i = 0; i < 16 && (raised(k.s + la, want) || raised(k.s + 4, want)); i++) want += want > 0 ? -0.6 : 0.6;   // keep clear of raised ledges unless jumping up
  const lat = tg.use ? tg.lat : want;
  const desired = Math.atan2(lat - k.lat, la), diff = desired - k.psi;
  let steer = clamp(diff * 2.4, -1, 1);
  // curvature ahead decides drifting (and a rare brake)
  let kk = 0; for (let d = 6; d <= 30; d += 6) kk += T.at(k.s + d).k; kk /= 5;
  let drift = A.driftOn;
  if (!A.driftOn && Math.abs(kk) > 1 / 95 && k.v > 16) { drift = true; A.driftDir = Math.sign(kk); }
  if (A.driftOn && (Math.abs(kk) < 1 / 160 || Math.sign(kk) !== A.driftDir)) drift = false;
  if (tg.drift && Math.abs(kk) > 1 / 160) { drift = true; A.driftDir = tg.drift; }
  if (drift && (k.lat - lat) * A.driftDir > 1.0) drift = false;   // too far inside the bend: let go (a drift cannot turn outwards)
  if (k.v < 12) drift = false;
  A.driftOn = drift && k.spinT <= 0 && !k.air;
  if (A.driftOn && !k.drift) steer = A.driftDir > 0 ? 1 : -1;
  else if (A.driftOn && k.drift) steer = clamp((kk * Math.max(8, k.v) / (2.5 * 0.85) - k.drift * 0.7) / 0.55 + diff * 1.5, -1, 1);   // yaw rate that follows the bend, plus line error
  // a skilled NPC charge-jumps onto marked ledges and wall-rides
  let chargeHold = false;
  if (A.skill >= 0.99 && tg.use === "charge") { chargeHold = true; steer = clamp(diff * 0.8, -0.1, 0.1); }
  // stuck against something (a ledge face, a wall, a pile-up): back off for a second, steering toward the line
  if (g.state === "racing" && !k.finished && k.spinT <= 0 && Math.abs(k.v) < 3) A.stuckT = (A.stuckT || 0) + 1 / 60; else A.stuckT = 0;
  if (A.stuckT > 0.8) { A.reverseT = 1.0; A.stuckT = 0; }
  if (A.reverseT > 0) { A.reverseT -= 1 / 60; A.driftOn = false; return { steer: clamp(-(lat - k.lat) * 0.5, -1, 1), accel: false, brake: true, drift: false, item: false, back: false }; }
  return { steer, accel: true, brake: Math.abs(kk) > 1 / 25 && k.v > 26, drift: A.driftOn || chargeHold, item: false, back: false };
}
