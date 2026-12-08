/* game/mkw/models/textures.mjs: every texture is generated in code (canvas + value noise). Browser only (needs a canvas).
   makeTexture(THREE, name) -> a repeating THREE.CanvasTexture (sRGB), cached per name. */
const cache = {};
function noise2(seed) {   // value noise with smooth interpolation; lattice values from an integer hash
  const v = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }, f = t => t * t * (3 - 2 * t);
  return (x, y, P) => { const w = q => P ? ((q % P) + P) % P : q, xi = Math.floor(x), yi = Math.floor(y), xf = f(x - xi), yf = f(y - yi);   // P: period (tileable)
    const a1 = v(w(xi), w(yi)), b1 = v(w(xi + 1), w(yi)), c1 = v(w(xi), w(yi + 1)), d1 = v(w(xi + 1), w(yi + 1));
    return (a1 + (b1 - a1) * xf) * (1 - yf) + (c1 + (d1 - c1) * xf) * yf; };
}
function hash2(x, y) { let h = (Math.imul(x, 2654435761) ^ Math.imul(y, 2246822519)) | 0; h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
function fbm(n, x, y, oct, P) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < (oct || 4); i++) { s += a * n(x * f, y * f, P ? P * f : 0); a *= 0.5; f *= 2; } return s; }
const RECIPES = {
  asphalt: { base: [86, 88, 94], amp: 26, scale: 24, speck: 0.08 }, grass: { base: [84, 160, 62], amp: 40, scale: 10, blades: true }, sand: { base: [226, 204, 150], amp: 22, scale: 14 },
  snow: { base: [236, 242, 250], amp: 12, scale: 10 }, leaf: { base: [62, 132, 52], amp: 50, scale: 6 }, brick: { base: [176, 92, 70], amp: 20, scale: 12, bricks: true },
  concrete: { base: [178, 176, 170], amp: 18, scale: 16 }
};
export function makeTexture(THREE, name, size) {
  if (cache[name]) return cache[name];
  const r = RECIPES[name] || RECIPES.concrete, S = size || 256, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const g = cv.getContext("2d"), img = g.createImageData(S, S), n = noise2(name.length * 977 + 13);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // tileable: sample noise on a torus of the texture
    const u = x / S, v = y / S, t = fbm(n, r.scale * u, r.scale * v, 4, r.scale) * 0.7 + 0.15;
    let k = (t - 0.5) * r.amp;
    if (r.speck && hash2(x, y) < r.speck * 0.25) k += 22;   // light specks of aggregate
    if (r.blades) k += ((x * 31 + y * 17) % 7 < 2 ? 10 : 0) - ((x * 13 + y * 29) % 11 < 2 ? 12 : 0);
    let base = r.base;
    if (r.bricks) { const row = Math.floor(v * 8), off = row % 2 ? 0.5 : 0, col = (u * 4 + off) % 1; if (v * 8 % 1 < 0.08 || col < 0.04) { base = [200, 196, 186]; k *= 0.3; } }
    const i = (y * S + x) * 4; img.data[i] = Math.max(0, Math.min(255, base[0] + k)); img.data[i + 1] = Math.max(0, Math.min(255, base[1] + k)); img.data[i + 2] = Math.max(0, Math.min(255, base[2] + k)); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return cache[name] = tex;
}
/* a soft round sprite (particles, blob shadows) */
export function spriteTexture(THREE, kind) {
  const key = "sprite_" + kind; if (cache[key]) return cache[key];
  const S = 64, cv = document.createElement("canvas"); cv.width = cv.height = S; const g = cv.getContext("2d");
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  if (kind === "shadow") { grd.addColorStop(0, "rgba(0,0,0,0.55)"); grd.addColorStop(0.6, "rgba(0,0,0,0.3)"); grd.addColorStop(1, "rgba(0,0,0,0)"); }
  else { grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.35, "rgba(255,255,255,0.75)"); grd.addColorStop(1, "rgba(255,255,255,0)"); }
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; return cache[key] = tex;
}
/* clouds on the sky dome: a tileable fbm in the alpha channel */
export function cloudTexture(THREE) {
  if (cache.clouds) return cache.clouds;
  const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S; const g = cv.getContext("2d"), img = g.createImageData(S, S), n = noise2(4242);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const t = fbm(n, x / S * 8, y / S * 8, 5, 8), a = Math.max(0, Math.min(1, (t - 0.48) * 4)); const i = (y * S + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255; }
  g.putImageData(img, 0, 0); const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return cache.clouds = tex;
}
