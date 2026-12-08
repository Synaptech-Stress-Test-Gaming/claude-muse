/* engine/spike.js
   Simple spike detector (testing one artifact type at a time). Per channel: 2 Hz high-pass of xa (a short tail after each spike), typical size
   sigma = 1.4826 x median |y| over the last 20 s (sampled every 50 ms, spike samples left out), threshold = max(k x sigma, floorUv).
   A spike starts at the first sample over the threshold and ends after |y| has stayed under 0.7 x the threshold for endMs (60 ms).
   Each spike becomes a mask "spike" on its own channel from onset - preS to end + postS (opened at once, extended while it lasts).
   UMD: MuseEngine.Spike. */
"use strict";
(function (root) {
  const E = root.MuseEngine = root.MuseEngine || {};
  const DEF = { k: 6, floorUv: 60, hpHz: 2, baseS: 20, warmS: 3, endFrac: 0.7, endMs: 60, preS: 0.05, postS: 0.1 };
  function create(o) {
    const k = Object.assign({}, DEF, o.cfg || {}), fs = o.fs, a = Math.exp(-2 * Math.PI * k.hpHz / fs), every = Math.max(1, Math.round(0.05 * fs)), endN = Math.round(k.endMs / 1000 * fs);
    const ch = o.channels.map(() => ({ x: null, y: 0, hist: [], n: 0, on: null, quiet: 0, it: null, last: 0 }));
    const sigma = s => { if (s.hist.length < k.warmS / 0.05) return null; const v = s.hist.slice().sort((p, q) => p - q); return 1.4826 * v[v.length >> 1]; };
    function push(i, xs) {
      const t = i / fs, out = [];
      for (const c of o.eegIdx) {
        const s = ch[c], x = xs[c]; if (s.x == null) s.x = x; const y = x - s.x + a * s.y; s.x = x; s.y = y; const ay = Math.abs(y);
        if (++s.n % every === 0 && s.on == null) { s.hist.push(ay); if (s.hist.length > k.baseS / 0.05) s.hist.shift(); s.sig = sigma(s); }
        if (s.sig == null) continue;
        const thr = Math.max(k.k * s.sig, k.floorUv);
        if (s.on == null) { if (ay > thr) { s.on = t; s.quiet = 0; s.thr = thr; s.it = o.mask.addInt(t - k.preS, t + k.postS, "spike", [c], { type: "spike", onset: t, channels: [o.channels[c]] }); out.push(c); } }
        else { if (ay < k.endFrac * s.thr) s.quiet++; else s.quiet = 0; if (s.it) s.it.t1 = Math.max(s.it.t1, t + k.postS); if (s.quiet >= endN) s.on = null; }
      }
      return out;
    }
    return { push, state: ch, cfg: k };
  }
  E.Spike = { create, DEF };
  if (typeof module !== "undefined") module.exports = E.Spike;
})(typeof window !== "undefined" ? window : globalThis);
