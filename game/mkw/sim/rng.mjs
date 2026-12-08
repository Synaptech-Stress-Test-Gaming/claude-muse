/* game/mkw/sim/rng.mjs: seeded random numbers (mulberry32) and a 32-bit hash for determinism tests. Pure. */
export function rng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = n => Math.floor(r() * n);
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  return r;
}
/* FNV-1a over a list of numbers (each rounded to 1e-4 so float noise below that does not change the hash) */
export function hashNums(nums) {
  let h = 0x811c9dc5;
  for (const x of nums) {
    let v = Math.round((Number.isFinite(x) ? x : 0) * 1e4) | 0;
    for (let i = 0; i < 4; i++) { h ^= v & 255; h = Math.imul(h, 16777619) >>> 0; v >>= 8; }
  }
  return h >>> 0;
}
