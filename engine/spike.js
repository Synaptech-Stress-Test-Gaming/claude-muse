/* engine/spike.js
   Simple spike detector (testing one artifact type at a time). Per channel: 2 Hz high-pass of xa (a short tail after each spike), typical size
   sigma = 1.4826 x median |y| over the last 20 s (sampled every 50 ms, spike samples left out), threshold = max(k x sigma, floorUv).
   A spike starts at the first sample over the threshold and ends after |y| has stayed under 0.7 x the threshold for endMs (60 ms).
   Any sensor spiking opens one mask "spike" on all sensors from onset - preS; it is extended until every sensor has settled, plus postS.
   (A blink shows most on TP9/TP10 because the reference sits on the forehead, so one sensor seeing it is enough.)
   UMD: MuseEngine.Spike. */
"use strict";
(function (root) {
  const E = root.MuseEngine = root.MuseEngine || {};
  const DEF = { k: 6, floorUv: 60, hpHz: 2, baseS: 20, warmS: 3, endFrac: 0.7, endMs: 60, preS: 0.05, postS: 0.1 };
  function create(o) {
    const k = Object.assign({}, DEF, o.cfg || {}), fs = o.fs, a = Math.exp(-2 * Math.PI * k.hpHz / fs), every = Math.max(1, Math.round(0.05 * fs)), endN = Math.round(k.endMs / 1000 * fs);
    const ch = o.channels.map(() => ({ x: null, y: 0, hist: [], n: 0, on: null, quiet: 0, it: null, last: 0 }));
    const sigma = s => { if (s.hist.length < k.warmS / 0.05) return null; const v = s.hist.slice().sort((p, q) => p - q); return 1.4826 * v[v.length >> 1]; };
    const G = { it: null, chans: new Set() };   // one shared freeze: any sensor spiking freezes all of them until every sensor has settled
    function push(i, xs) {
      const t = i / fs, out = [];
      for (const c of o.eegIdx) {
        const s = ch[c], x = xs[c]; if (s.x == null) s.x = x; const y = x - s.x + a * s.y; s.x = x; s.y = y; const ay = Math.abs(y);
        if (++s.n % every === 0 && s.on == null) { s.hist.push(ay); if (s.hist.length > k.baseS / 0.05) s.hist.shift(); s.sig = sigma(s); }
        if (s.sig == null || (o.isExcluded && o.isExcluded(c))) { s.on = null; continue; }   // a sensor without contact (TP9 now) never triggers
        const thr = Math.max(k.k * s.sig, k.floorUv);
        if (s.on == null) { if (ay > thr) { s.on = t; s.quiet = 0; s.thr = thr; out.push(c); } }
        else { if (ay < k.endFrac * s.thr) s.quiet++; else s.quiet = 0; if (s.quiet >= endN) s.on = null; }
      }
      const any = o.eegIdx.some(c => ch[c].on != null);
      if (any) {
        o.eegIdx.forEach(c => { if (ch[c].on != null) G.chans.add(o.channels[c]); });
        if (!G.it) G.it = o.mask.addInt(t - k.preS, t + k.postS, "spike", null, { type: "spike", onset: t, channels: [...G.chans] });
        else { G.it.t1 = Math.max(G.it.t1, t + k.postS); if (G.it.ev) G.it.ev.channels = [...G.chans]; }
      } else if (G.it) { G.it = null; G.chans = new Set(); }
      return out;
    }
    return { push, state: ch, cfg: k };
  }
  E.Spike = { create, DEF };
  if (typeof module !== "undefined") module.exports = E.Spike;
})(typeof window !== "undefined" ? window : globalThis);
