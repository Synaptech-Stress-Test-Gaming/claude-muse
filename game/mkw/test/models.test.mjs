/* Builds every character, vehicle and item model from the kit in Node (no WebGL) and checks the geometry:
   non-empty, finite positions / normals / colours, valid indices, and triangle budgets per LOD
   (LOD0 character <= 6,000, kart <= 5,000; LOD2 <= 600 each). Run: node game/mkw/test/models.test.mjs */
import * as K from "../models/kit.mjs";
import { ROSTER_IDS, characterModel, FULL_DETAIL } from "../models/characters/roster.mjs";
import { buildVehicle, kindFor, KINDS, glider } from "../models/vehicles.mjs";
import { ITEM_MODELS, PROJECTILES, itemBox, ALL_ITEM_IDS } from "../models/items.mjs";
import { CHARS } from "../sim/kart.mjs";
import { ITEMS } from "../sim/items.mjs";
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const valid = g => g.pos.length > 0 && g.idx.length > 0 && K.finite(g) && g.idx.every(i => Number.isInteger(i) && i >= 0 && i < g.pos.length / 3) && g.nrm.length === g.pos.length && g.col.length === g.pos.length;
const budget = { char: [6000, 4000, 600], kart: [5000, 3000, 600] };
ok(ROSTER_IDS.length === 24 && CHARS.every(c => ROSTER_IDS.includes(c.id)), "24 racers in the roster, one model spec per sim racer");
ok(FULL_DETAIL.length === 8 && ["mario", "luigi", "peach", "yoshi", "toad", "dk", "wario", "bowser"].every(id => FULL_DETAIL.includes(id)), "the 8 racers of the old game are built at full detail");
const worst = { char: [0, 0, 0], kart: [0, 0, 0] };
for (const id of ROSTER_IDS) for (let lod = 0; lod < 3; lod++) {
  const m = characterModel(id, lod), t = K.modelTris(m); worst.char[lod] = Math.max(worst.char[lod], t);
  const good = m.parts.every(p => valid(p.geo)) && ["torso", "head", "armL", "armR", "legs"].every(n => m.parts.some(p => p.name === n));
  if (!good || t > budget.char[lod]) ok(false, id + " LOD" + lod + ": " + t + " triangles, parts valid " + good);
}
ok(worst.char[0] <= 6000 && worst.char[2] <= 600, "every character builds with a full rig (torso, head, arms, legs); worst triangles LOD0 " + worst.char[0] + ", LOD1 " + worst.char[1] + ", LOD2 " + worst.char[2]);
for (const kind of KINDS) for (let lod = 0; lod < 3; lod++) {
  const v = buildVehicle(kind, ["#e52521", "#ffffff"], lod), t = K.modelTris(v); worst.kart[lod] = Math.max(worst.kart[lod], t);
  const good = v.parts.every(p => valid(p.geo)) && v.wheels.length >= 2 && v.parts.some(p => p.name === "steer");
  if (!good || t > budget.kart[lod]) ok(false, kind + " LOD" + lod + ": " + t + " triangles, valid " + good);
}
ok(worst.kart[0] <= 5000 && worst.kart[2] <= 600, "every vehicle (" + KINDS.join(", ") + ") builds with wheels and steering; worst triangles LOD0 " + worst.kart[0] + ", LOD2 " + worst.kart[2]);
ok(CHARS.every(c => KINDS.includes(kindFor(c.id, c.w))), "every racer has a vehicle kind");
ok(ITEMS.every(id => ALL_ITEM_IDS.includes(id)), "a model for each of the 27 items");
let badItems = []; for (const id of ALL_ITEM_IDS) for (let lod = 0; lod < 3; lod++) { const m = ITEM_MODELS[id](lod); if (!valid(m.geo) || K.tris(m.geo) > (lod === 2 ? 600 : 3000)) badItems.push(id + "@" + lod + ":" + K.tris(m.geo)); }
for (const id in PROJECTILES) { const m = PROJECTILES[id](1); if (!valid(m.geo)) badItems.push(id); }
for (const dbl of [false, true]) { const b = itemBox(0, dbl); if (!valid(b.geo)) badItems.push("itembox"); }
if (!valid(glider("#ff5a3a", 0))) badItems.push("glider");
ok(badItems.length === 0, "items, projectiles, Item Box, Double Item Box and glider are valid and within budget" + (badItems.length ? " (" + badItems.join(", ") + ")" : ""));
// the kit itself
const rb = K.roundBox(1, 1, 1, 0.2, "#fff", 1), bb = K.bounds(rb);
ok(Math.abs(bb.hi[0] - 0.5) < 1e-6 && Math.abs(bb.lo[1] + 0.5) < 1e-6, "roundBox keeps its size");
const sp = K.sphere(1, "#fff", 1), sn = sp.pos.every((v, i) => i % 3 ? true : Math.abs(Math.hypot(sp.pos[i], sp.pos[i + 1], sp.pos[i + 2]) - 1) < 1e-9); ok(sn, "sphere vertices lie on the sphere");
const mi = K.mirror(K.translate(K.box(1, 1, 1, "#fff"), 2, 0, 0)); ok(K.bounds(mi).hi[0] <= -1.5 + 1e-9, "mirror flips across x = 0");
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
