/* panel/shell-layout.js
   Where the player panels go in the shell window.
   shellLayout(W, H, players, barH = 44) -> { mode: "solo" | "side" | "stack", arr: "landscape" | "portrait", rects: [{x,y,w,h}], k, readable, tooSmall }
   Solo: one rect = the whole window, landscape (today's Clean panel), no bar.
   Two players: four candidates {side, stack} x {landscape 1672x941, portrait 900x970}; k = min(rect.w / W0, rect.h / H0);
   readable size = k * 9.5 (landscape: smallest Clean font) or k * 11 (portrait: split.css raises every font to 11 px). The largest wins;
   ties prefer side, then portrait. tooSmall when the readable size is under 7.5 px.
   Pure. UMD: window.ShellLayout / module.exports. Tested by panel/shell-layout.test.js. */
"use strict";
(function (root) {
  const ARR = { landscape: { w: 1672, h: 941, font: 9.5 }, portrait: { w: 900, h: 970, font: 11 } };
  const MIN_READ = 7.5;
  function shellLayout(W, H, players, barH) {
    if (barH == null) barH = 44;
    if (!(players >= 2)) { const a = ARR.landscape, k = Math.min(W / a.w, H / a.h);
      return { mode: "solo", arr: "landscape", rects: [{ x: 0, y: 0, w: W, h: H }], k, readable: k * a.font, tooSmall: false }; }
    const h0 = Math.max(0, H - barH), cands = [];
    for (const mode of ["side", "stack"]) for (const arr of ["portrait", "landscape"]) {
      const a = ARR[arr], rects = mode === "side"
        ? [{ x: 0, y: barH, w: Math.floor(W / 2), h: h0 }, { x: Math.floor(W / 2), y: barH, w: W - Math.floor(W / 2), h: h0 }]
        : [{ x: 0, y: barH, w: W, h: Math.floor(h0 / 2) }, { x: 0, y: barH + Math.floor(h0 / 2), w: W, h: h0 - Math.floor(h0 / 2) }];
      const k = Math.min(...rects.map(r => Math.min(r.w / a.w, r.h / a.h)));
      cands.push({ mode, arr, rects, k, readable: k * a.font });
    }
    // order is side/portrait, side/landscape, stack/portrait, stack/landscape: a strict ">" keeps the earlier one on a tie
    let best = cands[0]; for (const c of cands) if (c.readable > best.readable + 1e-9) best = c;
    return Object.assign({}, best, { tooSmall: best.readable < MIN_READ });
  }
  const API = { shellLayout, ARR, MIN_READ };
  root.ShellLayout = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
