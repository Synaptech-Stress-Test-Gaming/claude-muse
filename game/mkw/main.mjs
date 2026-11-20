/* game/mkw/main.mjs: the Mario Kart rebuild. open(host), close(), isOpen(); sets window.MKWUI.
   host: { stage, players: [PlayerCtx], paused(), onPause(cb), onResume(cb), onClose() }  (game/menu.js builds it; PlayerCtx: panel/gamelink.js)
   Focus: only players[i].focusNew() (the New engine, whatever the panel's switch says); null holds that player's last multiplier.
   One or two humans: one canvas, one or two viewports. The sim (sim/race.mjs) steps at a fixed 1/60 s and stops while paused.
   ?mkwbench=1 on the page runs bench(): a fixed 20 s camera path on Figure-8, 24 racers, 1 and 2 viewports, each quality preset. */
import { createRace } from "./sim/race.mjs";
import { aiInput } from "./sim/ai.mjs";
import { DT } from "./sim/kart.mjs";
import { keyInputs, assignPads, readPad, merge, withBack } from "./sim/input.mjs";
import { createRenderer } from "./render/renderer.mjs";
import { chaseCamera, benchPath } from "./render/camera.mjs";
import { viewportRects } from "./render/viewports.mjs";
import { frameWatch, lower, ORDER } from "./render/quality.mjs";
import { createHud } from "./ui/hud.mjs";
import { COURSES } from "./sim/modes.mjs";
let S = null;
const NEUTRAL = { steer: 0, accel: false, brake: false, drift: false, item: false, back: false, look: false };
function storedQuality() { try { return localStorage.getItem("mkw.quality") || "medium"; } catch (e) { return "medium"; } }

function buildRoot() {
  const root = document.createElement("div"); root.id = "mkwRoot";
  root.style.cssText = "position:fixed;inset:0;z-index:99000;background:#0a0d18;overflow:hidden;font-family:'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif";
  const canvas = document.createElement("canvas"); canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block"; root.appendChild(canvas);
  const hudLayer = document.createElement("div"); hudLayer.style.cssText = "position:absolute;inset:0;pointer-events:none"; root.appendChild(hudLayer);
  document.body.appendChild(root);
  return { root, canvas, hudLayer };
}

/* a race session: race + renderer + cameras + HUDs */
function startRace(st, cfg) {
  const humans = cfg.humans;
  st.race = createRace({ seed: cfg.seed, players: humans, course: cfg.course, mode: cfg.mode, laps: cfg.laps, humans: cfg.chars.map(c => ({ char: c })) });
  const R = st.R; R.setWorld(st.race.route[0].T, (COURSES[cfg.course] || {}).theme, 7);
  for (const k of st.race.karts) R.addRacer(k);
  R.setPickups(st.race);
  st.cams = st.race.players.map(() => chaseCamera(1.6));
  st.huds = st.race.players.map((p, i) => createHud(st.hudLayer, i, humans, st.race.route));
  st.layout();
  st.race.players.forEach((P, i) => { const f = st.players[i] && st.players[i].focusNew ? st.players[i].focusNew() : null; st.race.setFocus(f == null ? 50 : f, true, i); });
}

export function open(host, opts) {
  if (S) return;
  opts = opts || {};
  const players = (host.players && host.players.length ? host.players : [{ focusNew: () => 50, focusNewState: () => ({ state: "live" }), link: () => "live", slot: 1 }]).slice(0, 2);
  const { root, canvas, hudLayer } = buildRoot();
  const st = S = { host, players, root, canvas, hudLayer, keys: new Set(), tap: new Set(), acc: 0, last: 0, raf: 0, closed: false, watch: frameWatch(18, 2), quality: opts.quality || storedQuality(), focusVal: [], downshifts: 0 };
  st.R = createRenderer(canvas, { quality: st.quality });
  st.layout = () => {
    const W = root.clientWidth, H = root.clientHeight, rects = viewportRects(W, H, st.cams ? st.cams.length : 1);
    st.R.setViews((st.cams || []).map((c, i) => ({ cam: c.cam, rect: rects[i] })));
    (st.huds || []).forEach((h, i) => h.layout(rects[i]));
  };
  addEventListener("resize", st.layout);
  st.onKey = e => {
    if (e.type === "keydown") {
      if (e.code === "Escape") { e.preventDefault(); close(); return; }
      if (/^(Arrow|Shift|Space|Enter|NumpadEnter|Key[WASDQZXR]|Slash)/.test(e.code)) e.preventDefault();
      if (!st.keys.has(e.code)) st.tap.add(e.code); st.keys.add(e.code);
    } else st.keys.delete(e.code);
  };
  st.onBlur = () => st.keys.clear();
  addEventListener("keydown", st.onKey, true); addEventListener("keyup", st.onKey, true); addEventListener("blur", st.onBlur);
  if (host.onPause) host.onPause(() => { st.pausedAt = performance.now(); });
  const humans = Math.max(1, Math.min(2, players.filter(p => !p.link || p.link() !== "idle").length || 1));
  startRace(st, Object.assign({ humans, seed: (Date.now() & 0xffff), course: "figure8", mode: "race", laps: null, chars: ["mario", "luigi"].slice(0, humans) }, opts.race || {}));
  st.raf = requestAnimationFrame(loop);
  return st;
}
function inputs(st) {
  const n = st.race.players.length, ins = keyInputs(st.keys, n);
  const pads = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean), own = assignPads(pads.map(p => p.index), n, st.padSwap || {});
  pads.forEach(p => { const who = own[p.index]; if (who == null || !ins[who]) return; ins[who] = merge(ins[who], readPad(p)); });
  const itemTap = n < 2 ? ["Space", "KeyX", "Enter"] : null;
  return ins.map((x, i) => { const o = withBack(x); if (n < 2 ? itemTap.some(c => st.tap.has(c)) : (i === 0 ? st.tap.has("Space") : st.tap.has("Enter") || st.tap.has("NumpadEnter"))) o.item = true;
    if (st.script) Object.assign(o, st.script(st, i) || {}); return o; });
}
function frame(st) {
  const now = performance.now(), dt = Math.max(0, Math.min(0.1, st.last ? (now - st.last) / 1000 : 0)); st.last = now;
  const g = st.race, paused = !!(st.host.paused && st.host.paused());
  // focus: New engine only; null holds the last multiplier
  st.players.slice(0, g.players.length).forEach((p, i) => { const f = p.focusNew ? p.focusNew() : null; st.focusVal[i] = f; g.setFocus(f == null ? null : f, false, i); });
  if (!paused) st.acc += dt;
  let n = 0;
  while (st.acc >= DT && n < 8) { const ins = inputs(st); if (g.state !== "results") g.step(ins); else break; st.tap.clear(); st.acc -= DT; n++;
    for (const e of g.events) { const h = e.human >= 0 ? st.huds[e.human] : null; if (!h) continue;
      if (e.type === "lap") h.say(e.lap >= g.route[g.route.length - 1].laps - 1 && e.lap < g.route[g.route.length - 1].laps ? "FINAL LAP" : "LAP " + (e.lap + 1), 1.4);
      else if (e.type === "finish") h.say("FINISH!", 3); else if (e.type === "rocket") h.say("ROCKET START!", 1.3); else if (e.type === "eliminated") h.say("OUT!", 2.5); }
    if (st.R) st.R.update(g, DT, st.cams.map(c => c.cam)); g.events.length = 0; }
  if (st.acc > 0.25) st.acc = 0;
  if (n === 0 && st.R) st.R.update(g, 0, st.cams.map(c => c.cam));
  // cameras (a knocked-out human watches the other one)
  st.cams.forEach((c, i) => { let k = g.players[i]; if (k.eliminated) { const o = g.players.find(x => x !== k && !x.eliminated); if (o) k = o; }
    const T = g.trackOf(k); c.update(k, T.toWorld(k.s, k.lat, k.h), Math.max(dt, 1 / 240), T, st.R.decks); });
  st.R.render();
  st.huds.forEach((h, i) => { const k = g.players[i]; h.update(g, k, { value: st.focusVal[i], mode: st.players[i] && st.players[i].meterMode ? st.players[i].meterMode() : "focus" }, dt, { spectating: k.eliminated ? (g.players.find(x => x !== k && !x.eliminated) ? "PLAYER " + (2 - i) : null) : null }); });
  // automatic quality step down (never back up during a race)
  st.watch.push(dt * 1000, now);
  if (g.state === "racing" && st.watch.over(now) && st.R.quality !== "low") { st.R.setQuality(lower(st.R.quality)); st.downshifts++; st.watch.reset(); }
}
function loop() { const st = S; if (!st || st.closed) return; st.raf = requestAnimationFrame(loop); try { frame(st); } catch (e) { console.error(e); st.error = String(e && e.message || e); } }
export function close() {
  const st = S; if (!st) return; S = null; st.closed = true; cancelAnimationFrame(st.raf);
  removeEventListener("keydown", st.onKey, true); removeEventListener("keyup", st.onKey, true); removeEventListener("blur", st.onBlur); removeEventListener("resize", st.layout);
  try { st.R.dispose(); } catch (e) {} st.root.remove();
  if (st.host.onClose) st.host.onClose();
}
export const isOpen = () => !!S;

/* ---------- benchmark (?mkwbench=1) ---------- */
export async function bench(o) {
  o = Object.assign({ seconds: 20, warm: 2, presets: ORDER, viewports: [1, 2] }, Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v != null)));
  const rows = [], pre = document.getElementById("mkwBench") || Object.assign(document.createElement("pre"), { id: "mkwBench" }); pre.hidden = true; document.body.appendChild(pre);
  for (const vp of o.viewports) for (const q of o.presets) {
    const { root, canvas, hudLayer } = buildRoot();
    const st = { host: {}, players: [], root, canvas, hudLayer, keys: new Set(), tap: new Set(), acc: 0, last: 0, focusVal: [] };
    st.R = createRenderer(canvas, { quality: q, pixelRatio: o.pixelRatio });
    st.layout = () => { const rects = viewportRects(root.clientWidth, root.clientHeight, st.cams.length); st.R.setViews(st.cams.map((c, i) => ({ cam: c.cam, rect: rects[i] }))); st.huds.forEach((h, i) => h.layout(rects[i])); };
    startRace(st, { humans: vp, seed: 77, course: "figure8", mode: "race", chars: ["mario", "luigi"].slice(0, vp) });
    const g = st.race; g.state = "racing"; g.t = 0;
    const times = []; let t0 = null;
    await new Promise(res => {
      let last = performance.now(), simT = 0;
      const tick = () => {
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (t0 == null) t0 = now; const el = (now - t0) / 1000;
        g.players.forEach((P, i) => g.setFocus(50, false, i));
        simT += dt; let n = 0; while (simT >= DT && n < 8) { g.step(g.players.map(P => aiInput(g, P))); simT -= DT; n++; }
        st.R.update(g, dt, st.cams.map(c => c.cam));
        st.cams.forEach((c, i) => benchPath(g.route[0].T, el + i * 7, c.cam));
        st.R.render();
        st.huds.forEach((h, i) => h.update(g, g.players[i], { value: 50 }, dt));
        if (el > o.warm) times.push(dt * 1000);
        if (el < o.warm + o.seconds) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    times.sort((a, b) => a - b);
    const row = { renderer: st.R.gpu, webgl2: st.R.webgl2, preset: q, viewports: vp, frames: times.length, avgMs: Math.round(times.reduce((a, b) => a + b, 0) / Math.max(1, times.length) * 100) / 100, p95Ms: Math.round((times[Math.floor(times.length * 0.95)] || 0) * 100) / 100,
      size: canvas.width + "x" + canvas.height };
    rows.push(row); console.log("MKWBENCH " + JSON.stringify(row));
    st.R.dispose(); root.remove();
    pre.textContent = JSON.stringify(rows);
  }
  return rows;
}
window.MKWUI = { open, close, isOpen, bench, _state: () => S, _frame: () => { if (S && !S.closed) frame(S); } };
