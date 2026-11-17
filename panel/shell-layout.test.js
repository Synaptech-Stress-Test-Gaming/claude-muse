/* Tests for panel/shell-layout.js. Run: node panel/shell-layout.test.js */
"use strict";
const { shellLayout, ARR } = require("./shell-layout.js");
let fails = 0;
function ok(c, msg) { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) fails++; }
const near = (a, b) => Math.abs(a - b) < 1e-9;
function check(W, H, n) {
  const L = shellLayout(W, H, n), tag = W + "x" + H + "x" + n + " (" + L.mode + "/" + L.arr + ", k " + L.k.toFixed(3) + ", " + L.readable.toFixed(2) + " px)";
  const bar = n >= 2 ? 44 : 0;
  ok(L.rects.length === (n >= 2 ? 2 : 1), tag + ": one rect per player");
  let area = 0; L.rects.forEach(r => { area += r.w * r.h; });
  ok(area === W * (H - bar), tag + ": rects cover the area under the bar");
  if (L.rects.length === 2) { const [a, b] = L.rects; ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, tag + ": rects do not overlap"); }
  ok(L.rects.every(r => r.x >= 0 && r.y >= bar && r.x + r.w <= W && r.y + r.h <= H), tag + ": rects inside the window, under the bar");
  const a = ARR[L.arr], k = Math.min(...L.rects.map(r => Math.min(r.w / a.w, r.h / a.h)));
  ok(near(k, L.k), tag + ": k = min(w/W0, h/H0)");
  ok(L.tooSmall === (L.readable < 7.5), tag + ": tooSmall matches the 7.5 px rule");
  return L;
}
const s = check(1672, 941, 1); ok(s.mode === "solo" && s.arr === "landscape" && near(s.k, 1), "1672x941 solo: landscape, k 1");
const a = check(1672, 941, 2); ok(a.mode === "side" && a.arr === "portrait" && a.k > 0.9 && a.k < 0.95, "1672x941 two players: side by side, portrait, k about 0.92");
const b = check(1366, 768, 2); ok(b.mode === "side" && b.arr === "portrait", "1366x768: side + portrait");
const c = check(1280, 720, 2); ok(c.mode === "side" && c.readable < 8, "1280x720: side, readable just under 8 px");
const d = check(800, 1200, 2); ok(d.mode === "stack", "800x1200 (tall): stacked");
const e = check(1920, 1080, 2); ok(e.mode === "side" && e.arr === "portrait" && !e.tooSmall, "1920x1080: side + portrait, readable");
const f = check(900, 560, 2); ok(f.tooSmall, "900x560: too small for two players");
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
