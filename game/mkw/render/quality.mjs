/* game/mkw/render/quality.mjs: quality presets and the automatic step down.
   High / Medium / Low scale the shadows (3 / 2 cascades / a blob shadow only), render scale (1.0 / 0.85 / 0.7), draw distance and effects.
   Automatic: one step down when the 2-second average frame time exceeds 18 ms; never back up during a race. */
export const PRESETS = {
  high: { name: "High", cascades: 3, shadowMap: 2048, renderScale: 1.0, drawDist: 950, bloom: true, reflections: true, particles: 1.0, lod: [45, 110] },
  medium: { name: "Medium", cascades: 2, shadowMap: 1024, renderScale: 0.85, drawDist: 700, bloom: true, reflections: false, particles: 0.6, lod: [30, 80] },
  low: { name: "Low", cascades: 0, shadowMap: 0, renderScale: 0.7, drawDist: 480, bloom: false, reflections: false, particles: 0.3, lod: [18, 50] }
};
export const ORDER = ["high", "medium", "low"];
export function lower(q) { const i = ORDER.indexOf(q); return ORDER[Math.min(ORDER.length - 1, i + 1)]; }
export function frameWatch(limitMs, windowS) {
  limitMs = limitMs || 18; windowS = windowS || 2; const buf = []; let sum = 0;
  return {
    push(ms, now) { buf.push([now, ms]); sum += ms; while (buf.length && buf[0][0] < now - windowS * 1000) sum -= buf.shift()[1]; },
    avg() { return buf.length ? sum / buf.length : 0; },
    full(now) { return buf.length > 20 && buf[0][0] <= now - windowS * 1000 * 0.95; },
    over(now) { return this.full(now) && this.avg() > limitMs; },
    reset() { buf.length = 0; sum = 0; }
  };
}
