/* game/mkw/sim/input.mjs
   Player input for the racing games: keyboard maps per player, gamepad assignment and gamepad reading (standard mapping). Pure apart from
   readPad(), which takes a Gamepad-like object. Also loaded as a classic script by the old game (game/pads.js re-exports the same rules).
   Keyboard (event.code):      Player 1          Player 2
     steer                     A / D             ArrowLeft / ArrowRight
     accelerate                W                 ArrowUp
     brake, reverse            S                 ArrowDown
     drift / hop / jump        ShiftLeft         ShiftRight
     item (hold brake = back)  Space             Enter
     look behind               Q                 Slash
   With one human, both columns drive Player 1, and Z / X also work as drift / item.
   Gamepad: left stick X or D-pad = steer; A (0) or RT (7) = accelerate; B (1) or LT (6) = brake; RB (5) = drift; LB (4) = item;
   X (2) = look behind; Start (9) = pause. Dead zone 0.18. */
export const KEYS = [
  { left: ["KeyA"], right: ["KeyD"], accel: ["KeyW"], brake: ["KeyS"], drift: ["ShiftLeft"], item: ["Space"], look: ["KeyQ"] },
  { left: ["ArrowLeft"], right: ["ArrowRight"], accel: ["ArrowUp"], brake: ["ArrowDown"], drift: ["ShiftRight"], item: ["Enter", "NumpadEnter"], look: ["Slash"] }
];
export const SOLO_EXTRA = { drift: ["KeyZ"], item: ["KeyX"] };
export const DEAD = 0.18;
/* keys: Set of pressed event.code values. Returns one input object per human. */
export function keyInputs(keys, humans) {
  const any = (codes) => codes.some(c => keys.has(c));
  const one = (m, extra) => {
    const L = any(m.left) , R = any(m.right);
    return { steer: (R ? 1 : 0) - (L ? 1 : 0), accel: any(m.accel), brake: any(m.brake), drift: any(m.drift.concat(extra ? extra.drift : [])), item: any(m.item.concat(extra ? extra.item : [])), look: any(m.look), back: false };
  };
  if (humans <= 1) {
    const a = one(KEYS[0], SOLO_EXTRA), b = one(KEYS[1]);
    return [{ steer: Math.max(-1, Math.min(1, a.steer + b.steer)), accel: a.accel || b.accel, brake: a.brake || b.brake, drift: a.drift || b.drift, item: a.item || b.item, look: a.look || b.look, back: false }];
  }
  return [one(KEYS[0]), one(KEYS[1])];
}
/* padIndices: connected gamepad indices in order; humans: 1 or 2; overrides: {padIndex: playerIndex} from the LB+RB swap on the pre-race screen.
   Returns {padIndex: playerIndex}. Two pads: the first is Player 1, the second Player 2. One pad with two humans: the pad is Player 2's
   (Player 1 keeps WASD). One human: every pad drives Player 1. */
export function assignPads(padIndices, humans, overrides) {
  const out = {}, pads = (padIndices || []).slice();
  if (humans <= 1) { pads.forEach(i => { out[i] = 0; }); return out; }
  if (pads.length === 1) out[pads[0]] = 1;
  else pads.forEach((i, n) => { out[i] = n === 0 ? 0 : n === 1 ? 1 : n % 2; });
  for (const k in overrides || {}) if (k in out && (overrides[k] === 0 || overrides[k] === 1)) out[k] = overrides[k];
  return out;
}
const pressed = (p, i) => !!(p.buttons && p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5));
/* one Gamepad (standard mapping) -> an input object */
export function readPad(p) {
  let x = p.axes && p.axes.length ? p.axes[0] : 0; if (Math.abs(x) < DEAD) x = 0; else x = Math.sign(x) * (Math.abs(x) - DEAD) / (1 - DEAD);
  if (pressed(p, 14)) x = -1; if (pressed(p, 15)) x = 1;
  return { steer: Math.max(-1, Math.min(1, x)), accel: pressed(p, 0) || pressed(p, 7), brake: pressed(p, 1) || pressed(p, 6), drift: pressed(p, 5), item: pressed(p, 4), look: pressed(p, 2), back: false,
    pause: pressed(p, 9), swap: pressed(p, 4) && pressed(p, 5) };
}
/* combine: every field ORed, steer summed and clamped */
export function merge(a, b) {
  if (!a) return b; if (!b) return a;
  return { steer: Math.max(-1, Math.min(1, (a.steer || 0) + (b.steer || 0))), accel: a.accel || b.accel, brake: a.brake || b.brake, drift: a.drift || b.drift, item: a.item || b.item, look: a.look || b.look, back: a.back || b.back, pause: a.pause || b.pause };
}
/* "hold brake to throw behind" */
export function withBack(inp) { return Object.assign({}, inp, { back: !!inp.brake }); }
