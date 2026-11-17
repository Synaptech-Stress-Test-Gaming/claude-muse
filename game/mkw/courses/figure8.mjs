/* game/mkw/courses/figure8.mjs: Figure-8 Circuit (original layout).
   Two banked loops of radius 70 m joined by two straights that cross in the middle: the first straight runs over a bridge 9 m above the
   second. Lap about 972 m. Start line on the bridge straight, 45 m after the first loop. Features: elevation (0 to 9 m), banked loops (8 deg),
   two jump ramps, a charge-jump ledge on the inside of loop B (a raised lane with boost pads, 1.6 m up: needs a level-2 charge jump),
   a wall-ride wall on the outside of loop B (60 m, rail on top), a rail along the bridge (80 m), item boxes, coins, boost pads. */
const R = 70, CX = 110, ALPHA = Math.asin(R / CX), TL = Math.sqrt(CX * CX - R * R);   // loop radius, centre offset, tangent angle, half straight
const LOOP = 2 * TL * 2 + 2 * R * (Math.PI + 2 * ALPHA);
function pathAt(d) {   // the geometric centre line, d metres from the start line (x, z ground plane)
  const ca = Math.cos(ALPHA), sa = Math.sin(ALPHA), arc = R * (Math.PI + 2 * ALPHA);
  d = ((d % LOOP) + LOOP) % LOOP;
  const segs = [];
  // straight 1 (bridge): from the tangent point on loop A, through the origin, to loop B; the start line is 45 m along it
  let x0 = -TL * ca, z0 = -TL * sa;
  const s1 = 2 * TL - 45; if (d < s1) { const t = 45 + d; return [x0 + ca * t, z0 + sa * t]; } d -= s1;
  if (d < arc) { const a0 = Math.atan2(TL * sa, TL * ca - CX), a = a0 - d / R; return [CX + R * Math.cos(a), R * Math.sin(a)]; } d -= arc;   // loop B, clockwise
  x0 = TL * ca; z0 = -TL * sa;
  if (d < 2 * TL) return [x0 - ca * d, z0 + sa * d]; d -= 2 * TL;                                                                           // straight 2 (under the bridge)
  if (d < arc) { const a0 = Math.atan2(TL * sa, -TL * ca + CX), a = a0 + d / R; return [-CX + R * Math.cos(a), R * Math.sin(a)]; } d -= arc;  // loop A, anticlockwise
  return [-TL * ca + ca * d, -TL * sa + sa * d];
  void segs;
}
const S_BRIDGE = TL - 45;                       // the crossing on the bridge straight
const S_LOOPB = 2 * TL - 45, S_STR2 = S_LOOPB + R * (Math.PI + 2 * ALPHA), S_UNDER = S_STR2 + TL, S_LOOPA = S_STR2 + 2 * TL;
const height = d => 4.5 + 4.5 * Math.cos(2 * Math.PI * (d - S_BRIDGE) / LOOP);   // 9 m on the bridge, 0 underneath
const inLoop = d => (d > S_LOOPB + 4 && d < S_STR2 - 4) || (d > S_LOOPA + 4 && d < LOOP - 4);
const ctrl = [];
const STEP = LOOP / 81;
for (let i = 0; i < 81; i++) {
  const d = i * STEP, [x, z] = pathAt(d), deck = d > 2 && d < 80;   // the bridge deck: barrier at the road edge (no grass)
  ctrl.push({ p: [x, height(d), z], bank: inLoop(d) ? 8 : 0, m: deck ? 0.8 : 6 });
}
export const FIGURE8_GEOMETRY = { R, CX, LOOP, S_BRIDGE, S_UNDER, S_LOOPB, S_STR2, S_LOOPA, pathAt, height };
export default {
  id: "figure8", name: "Figure-8 Circuit", type: "loop", laps: 3, width: 16, margin: 6,
  ctrl,
  zones: [
    { from: 300, to: 380, lat0: -8, lat1: -3.6, kind: "ledge", h: 1.6 },          // inside of loop B: a raised lane, charge jump up (shortcut line with pads)
    { from: 312, to: 316, lat0: -7.4, lat1: -4.4, kind: "boost" }, { from: 345, to: 349, lat0: -7.4, lat1: -4.4, kind: "boost" }
  ],
  walls: [{ from: 200, to: 262, side: 1, height: 2.4, wallRide: true, railTop: true }],   // outside of loop B (a right-hand bend: the outside is the left)
  rails: [{ from: 0, to: 80, lat: -7.3, h: 0.45 }],                                     // along the right edge of the bridge
  ramps: [{ s: 186, lat: 4, width: 6, kind: "jump" }, { s: 470, lat: 0, width: 8, kind: "jump" }, { s: 880, lat: 2, width: 7, kind: "jump" }],
  boostPads: [{ s: 150, lat: 0 }, { s: 700, lat: 3 }],
  itemBoxes: [{ s: 100, lats: [-5, -1.7, 1.7, 5] }, { s: 420, lats: [-5, -1.7, 1.7, 5] }, { s: 560, lats: [-4, 0, 4] }, { s: 760, lats: [-3, 3], double: true }, { s: 905, lats: [-5, -1.7, 1.7, 5] }],
  coins: [].concat(
    [0, 1, 2, 3, 4].map(i => ({ s: 30 + i * 6, lat: 3 })), [0, 1, 2, 3, 4].map(i => ({ s: 330 + i * 6, lat: -6 })),
    [0, 1, 2, 3, 4].map(i => ({ s: 500 + i * 6, lat: -3 })), [0, 1, 2, 3, 4].map(i => ({ s: 640 + i * 7, lat: 4 })), [0, 1, 2, 3].map(i => ({ s: 820 + i * 6, lat: -4 }))),
  chargeSpots: [{ s: 294, lat: -5.6 }],
  checkpoints: [243, 486, 729],
  start: { s: 0, rows: 8, cols: 3 },
  aiLine: [
    { s: 0, lat: 0 }, { s: 60, lat: 0 }, { s: 120, lat: 0 }, { s: 150, lat: -1 }, { s: 200, lat: -2.2 }, { s: 290, lat: -2.2 }, { s: 300, lat: -2, drift: -1 },
    { s: 380, lat: -2.2, drift: -1 }, { s: 430, lat: -1 }, { s: 470, lat: 0 }, { s: 600, lat: 0 }, { s: 640, lat: 3 }, { s: 700, lat: 4.5, drift: 1 },
    { s: 820, lat: 4.5, drift: 1 }, { s: 900, lat: 2 }, { s: 930, lat: 0 }, { s: LOOP - 22, lat: -7.3, use: "rail" }, { s: LOOP - 2, lat: -7.3, use: "rail" }
  ],
  scenery: [],
  theme: { sky: "day", ground: "grass", water: false }
};
