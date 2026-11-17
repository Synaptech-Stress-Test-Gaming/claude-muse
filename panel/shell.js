/* panel/shell.js
   The two-player shell (muse-shell.html), used whenever the Clean look is on. It holds one iframe per player; each iframe is the normal panel
   (muse-panel.html?look=clean&embed=1&slot=N), so every player has its own state, engine, recorder and reconnect logic.
   Same origin (file:// with --allow-file-access-from-files, set by the launchers): the shell calls each child's window.PanelBridge directly.
   If it cannot (opened without the launcher), it falls back to today's single Clean panel (muse-panel.html?noshell=1).
   Games run here, in a full-window overlay, so they can read both players. Exports window.PanelShell. Self-test: ?shelltest=<scenario>. */
"use strict";
(function () {
  const Q = new URLSearchParams(location.search);
  const BOTH = ["demo", "drop", "engine", "view", "simfs", "script", "cal", "stress"], P1_ONLY = ["device", "link", "helper", "wsport"];
  const LOOK_TIP = "Switching to or from Clean reloads the panel. The headband reconnects by itself.";
  const $ = id => document.getElementById(id);
  const slots = { 1: null, 2: null };          // { frame, bridge, strip, heart: {v, t}, dead, unsub }
  const claims = {};                          // device kind -> slot (one real Cyton only)
  let layout = null, gameOpen = false, recBoth = null;
  const pauseL = [], resumeL = [];
  let paused = false;

  function childUrl(n) {
    const q = new URLSearchParams();
    for (const k of BOTH) if (Q.has(k)) q.set(k, Q.get(k));
    if (n === 1) for (const k of P1_ONLY) if (Q.has(k)) q.set(k, Q.get(k));
    q.set("look", "clean"); q.set("embed", "1"); q.set("slot", String(n));
    return "muse-panel.html?" + q.toString();
  }
  function bridgeOf(n) { const s = slots[n]; if (!s) return null; try { return s.frame.contentWindow && s.frame.contentWindow.PanelBridge || null; } catch (e) { return null; } }
  function fallback(why) {
    console.warn("shell fallback:", why);
    const q = new URLSearchParams(location.search); q.delete("shelltest");
    const t = q.toString();
    location.replace("muse-panel.html?noshell=1&fallback=1" + (t ? "&" + t : ""));
  }

  /* ---------- players ---------- */
  function makeSlot(n) {
    const f = document.createElement("iframe");
    f.id = "shFrame" + n; f.title = "Player " + n; f.setAttribute("aria-label", "Player " + n);   // no allow= attribute: on file:// it removes Bluetooth and Serial
    f.src = childUrl(n);
    const strip = document.createElement("div"); strip.className = "shStrip"; strip.id = "shStrip" + n; strip.hidden = true;
    strip.innerHTML = '<span></span><button type="button" hidden>Reload Player ' + n + '</button>';
    strip.querySelector("button").addEventListener("click", () => reloadSlot(n));
    $("shHalves").appendChild(f); $("shHalves").appendChild(strip);
    const s = slots[n] = { frame: f, strip, heart: { v: -1, t: Date.now() }, dead: false, unsub: null, ready: false };
    f.addEventListener("load", () => onFrameLoad(n));
    return s;
  }
  function onFrameLoad(n) {
    const s = slots[n]; if (!s) return;
    let b = null;
    try { b = s.frame.contentWindow.PanelBridge; void (b && b.version); } catch (e) { if (n === 1) return fallback(e.name || "SecurityError"); return; }
    if (!b) { if (n === 1) setTimeout(() => { if (!bridgeOf(1)) fallback("no PanelBridge"); }, 4000); return; }
    s.ready = true; s.dead = false; s.heart = { v: -1, t: Date.now() };
    if (s.unsub) try { s.unsub(); } catch (e) {}
    s.unsub = b.onStatus(() => renderStrips());
    applyLayout();
    setBusy(gameOpen);
  }
  function reloadSlot(n) { const s = slots[n]; if (!s) return; s.ready = false; s.dead = false; s.frame.src = childUrl(n); renderStrips(); }
  function addP2() {
    if (slots[2] || gameOpen) return false;
    try { localStorage.setItem("muse2panel.p2", "1"); } catch (e) {}
    makeSlot(2); document.documentElement.dataset.players = "2"; applyLayout(); return true;
  }
  function removeP2() {
    const s = slots[2]; if (!s || gameOpen) return false;
    const b = bridgeOf(2);
    let wasRec = false;
    if (b) { try { if (b.recording().active) { wasRec = true; b.stopRec(); } } catch (e) {} try { b.disconnect(); } catch (e) {} }
    release(null, 2);
    if (s.unsub) try { s.unsub(); } catch (e) {}
    // let a stopped recording's downloads start before the document goes away
    const go = () => { s.frame.remove(); s.strip.remove(); slots[2] = null; document.documentElement.dataset.players = "1"; applyLayout(); renderStrips(); };
    if (wasRec) { s.frame.style.visibility = "hidden"; setTimeout(go, 1600); } else go();   // the v2 recorder's 4 downloads are staggered over 1.2 s
    try { localStorage.removeItem("muse2panel.p2"); } catch (e) {}
    return true;
  }
  function otherSlot(n) {
    const b = bridgeOf(n === 1 ? 2 : 1); if (!b) return {};
    try { return { slot: b.slot, deviceId: b.deviceId(), museId: b.museId(), profileId: b.profileId(), status: b.status(), kind: b.deviceKind() }; } catch (e) { return {}; }
  }
  function claim(kind, n) { if (claims[kind] && claims[kind] !== n && bridgeOf(claims[kind])) return false; claims[kind] = n; return true; }
  function release(kind, n) { for (const k in claims) if ((kind == null || k === kind) && claims[k] === n) delete claims[k]; }
  function claimedBy(kind) { const n = claims[kind]; return n && bridgeOf(n) ? n : null; }

  /* ---------- layout ---------- */
  function count() { return slots[2] ? 2 : 1; }
  function applyLayout() {
    const n = count(), W = innerWidth, H = innerHeight;
    layout = ShellLayout.shellLayout(W, H, n, 44);
    document.documentElement.dataset.players = String(n);
    $("shBar").hidden = n < 2;
    $("shBanner").hidden = !layout.tooSmall;
    [1, 2].forEach(i => {
      const s = slots[i]; if (!s) return; const r = layout.rects[i - 1];
      Object.assign(s.frame.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
      Object.assign(s.strip.style, { left: r.x + "px", top: (r.y + (n > 1 ? 8 : 70)) + "px", width: r.w + "px" });
      const b = bridgeOf(i); if (b) try { b.setArrangement(layout.arr, n > 1); } catch (e) {}
    });
  }
  addEventListener("resize", applyLayout);
  document.addEventListener("fullscreenchange", applyLayout);

  /* ---------- supervisor: dropout strips, heartbeat ---------- */
  function renderStrips() {
    [1, 2].forEach(n => {
      const s = slots[n]; if (!s) return; const b = bridgeOf(n); let st = "idle";
      try { st = b ? b.status() : "idle"; } catch (e) { s.dead = true; }
      const sp = s.strip.querySelector("span"), btn = s.strip.querySelector("button");
      if (s.dead) { sp.textContent = "Player " + n + ": the panel stopped responding."; btn.hidden = false; s.strip.hidden = false; s.strip.dataset.kind = "dead"; }
      else if (st === "dropped") { sp.textContent = "Player " + n + ": signal lost, reconnecting…"; btn.hidden = true; s.strip.hidden = false; s.strip.dataset.kind = "drop"; }
      else { s.strip.hidden = true; }
    });
    superviseGame();
  }
  setInterval(() => {
    [1, 2].forEach(n => {
      const s = slots[n]; if (!s || !s.ready) return;
      let v; try { v = slots[n].frame.contentWindow.PanelBridge.heartbeat(); } catch (e) { s.dead = true; return; }
      if (v !== s.heart.v) { s.heart = { v, t: Date.now() }; s.dead = false; }
      else if (document.visibilityState === "visible" && Date.now() - s.heart.t > 5000) s.dead = true;
    });
    renderStrips();
  }, 1000);

  /* ---------- games ---------- */
  function ctx() {
    const b1 = bridgeOf(1), b2 = bridgeOf(2);
    const c1 = b1 ? b1.getCtx() : { connected: false, focusReady: false, stressLive: false, focus: () => null, stress: () => null, metrics: () => null, events: () => [], sensors: () => [], status: () => "Not connected", engine: "new", device: "muse", focusNew: () => null, focusNewState: () => null, link: () => "idle", slot: 1, label: () => "Player 1" };
    const players = [c1]; if (b2) players.push(b2.getCtx());
    return Object.assign({}, c1, { players, stage: $("shGame"), paused: () => paused, onPause: cb => { pauseL.push(cb); }, onResume: cb => { resumeL.push(cb); },
      onGameOpen: () => setGame(true), onGameClose: () => setGame(false) });
  }
  function setGame(on) { gameOpen = !!on; setBusy(gameOpen); if (!on) { pauseL.length = 0; resumeL.length = 0; paused = false; $("shPause").hidden = true; } superviseGame(); }
  function setBusy(busy) { [1, 2].forEach(n => { const b = bridgeOf(n); if (b) try { b.setBusy(busy); } catch (e) {} }); }
  let resumeT = null;
  function superviseGame() {
    if (!gameOpen) return;
    const ps = ctx().players, drop = ps.findIndex(p => { try { return p.link() === "dropped"; } catch (e) { return true; } });
    const box = $("shPause");
    if (drop >= 0) {
      clearInterval(resumeT); resumeT = null;
      box.hidden = false; box.textContent = "Player " + (drop + 1) + ": signal lost, reconnecting… the game is paused for everyone.";
      if (!paused) { paused = true; pauseL.slice().forEach(cb => { try { cb(); } catch (e) {} }); }
    } else if (paused && !resumeT) {
      let k = 3; box.hidden = false; box.textContent = "Back in " + k + "…";
      resumeT = setInterval(() => { k--; if (k > 0) { box.textContent = "Back in " + k + "…"; return; }
        clearInterval(resumeT); resumeT = null; box.hidden = true; paused = false; resumeL.slice().forEach(cb => { try { cb(); } catch (e) {} }); }, 1000);
    }
  }
  function openGames() { if (window.GameMenu) GameMenu.open(); }
  function toggleFullscreen() { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) {} }
  function setLook(l) {
    if (l === "clean") return;
    try { localStorage.setItem("muse2panel.look", l); sessionStorage.setItem("museshell.lookToast", "1"); } catch (e) {}
    const q = new URLSearchParams(location.search); ["look", "shelltest", "noshell"].forEach(k => q.delete(k)); q.set("look", l);
    location.href = "muse-panel.html?" + q.toString();
  }

  /* ---------- record both (split mode) ---------- */
  function pad2(n) { return String(n).padStart(2, "0"); }
  function stampOf(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "_" + pad2(d.getHours()) + "-" + pad2(d.getMinutes()) + "-" + pad2(d.getSeconds()); }
  function recordBoth() {
    const bs = [bridgeOf(1), bridgeOf(2)].filter(Boolean);
    if (recBoth) { bs.forEach(b => { try { b.stopRec(); } catch (e) {} }); recBoth = null; }
    else { const id = "S" + stampOf(new Date()), ok = bs.map(b => { try { return b.startRec(id); } catch (e) { return false; } });
      if (ok.some(Boolean)) recBoth = id; if (ok.some(x => !x)) { const b = bridgeOf(1); if (b) b.toast("Recording needs a connected headband: started " + ok.filter(Boolean).length + " of " + bs.length + ".", "info", 6000); } }
    const btn = $("shRec"); btn.classList.toggle("on", !!recBoth); btn.lastChild.textContent = recBoth ? "STOP BOTH" : "RECORD BOTH";
    return recBoth;
  }
  setInterval(() => { if (!recBoth) return; const bs = [bridgeOf(1), bridgeOf(2)].filter(Boolean); if (bs.every(b => { try { return !b.recording().active; } catch (e) { return true; } })) { recBoth = null; const btn = $("shRec"); btn.classList.remove("on"); btn.lastChild.textContent = "RECORD BOTH"; } }, 1000);

  window.PanelShell = { version: 1, addP2, removeP2, otherSlot, openGames, toggleFullscreen, setLook, ctx, claim, release, claimedBy, recordBoth,
    bridge: bridgeOf, frame: n => slots[n] ? slots[n].frame : null, layout: () => layout, players: count, gameOpen: () => gameOpen, setGame, paused: () => paused };

  /* ---------- start ---------- */
  /* the Mario Kart benchmark (?mkwbench=1) and a game screenshot set-up (?mkwshot=1|2): no panels, simulated players at focus 60 / 40 */
  function gameOnly() {
    const fake = n => Array.from({ length: n }, (_, i) => ({ slot: i + 1, focusNew: () => 60 - i * 20, focusNewState: () => ({ value: 60 - i * 20, state: "live" }), link: () => "live", status: () => "simulated", sensors: () => [], metrics: () => null, events: () => [] }));
    import("../game/mkw/main.mjs").then(m => {   // relative to this script (panel/)
      if (Q.get("mkwbench") === "1") m.bench({ pixelRatio: Q.get("dpr") ? +Q.get("dpr") : undefined, seconds: +(Q.get("secs") || 20), presets: Q.get("presets") ? Q.get("presets").split(",") : undefined, viewports: Q.get("vps") ? Q.get("vps").split(",").map(Number) : undefined });
      else { m.open({ stage: $("shGame"), players: fake(+Q.get("mkwshot") || 1), paused: () => false }, { quality: Q.get("quality") || undefined }); setInterval(() => window.MKWUI && MKWUI._frame(), 16); }
    }).catch(e => { const pre = document.createElement("pre"); pre.id = "mkwBench"; pre.textContent = "ERROR " + e.message; document.body.appendChild(pre); console.error(e); });
  }
  function build() {
    if (Q.get("mkwbench") === "1" || Q.get("mkwshot")) return gameOnly();
    $("shRec").addEventListener("click", recordBoth);
    $("shFull").addEventListener("click", toggleFullscreen);
    $("shGames").addEventListener("click", openGames);
    const sw = $("shLook"); sw.title = LOOK_TIP;
    sw.querySelectorAll("button").forEach(b => b.addEventListener("click", () => setLook(b.dataset.look)));
    if (window.GameMenu) GameMenu.attach({ button: null, note: null, ctx });
    makeSlot(1);
    let p2 = false; try { p2 = localStorage.getItem("muse2panel.p2") === "1"; } catch (e) {}
    if (p2 && !Q.has("shelltest")) makeSlot(2);
    applyLayout();
    if (Q.has("shelltest")) runSelfTest(Q.get("shelltest"));
  }

  /* ---------- self-test (?demo=1&shelltest=<solo|split|remove|drop>): JSON in <pre id="shellSelfTest">, read by tools/browser_smoke.js ---------- */
  const shErrors = [];
  addEventListener("error", e => shErrors.push(String(e.message || e)));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function until(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (fn()) return true; } catch (e) {} await wait(100); } return false; }
  function childErrors(n) { const s = slots[n]; try { const w = s.frame.contentWindow; return (w.pbErrors || []).concat(w.eval("typeof engState !== \"undefined\" ? engState.errors : []")); } catch (e) { return ["no access to Player " + n]; } }
  function corr(a, b) { const n = Math.min(a.length, b.length); if (n < 3) return 1; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
    let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : 1; }
  /* region containers of one half: no two may overlap; the smallest visible text, in screen px */
  function halfCheck(n) {
    const w = slots[n].frame.contentWindow, d = w.document, k = w.eval("S.k");   // S is a global const of the child (not a window property)
    const ids = ["pbBadge", "gPill", "devSel", "btnRemoveP2", "gBat", "gSens", "gSess", "gHr", "gViews", "gFocus", "gMeter", "gCal", "gBtns"];
    const boxes = ids.map(id => d.getElementById(id)).filter(e => e && e.getClientRects().length && w.getComputedStyle(e).display !== "none" && w.getComputedStyle(e).visibility !== "hidden")
      .map(e => ({ id: e.id, r: e.getBoundingClientRect() }));
    for (let i = 0; i < 5; i++) { const e = d.querySelector(".rowbg.row" + i); if (e) boxes.push({ id: "row" + i, r: e.getBoundingClientRect() }); }
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i].r, b = boxes[j].r;
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(boxes[i].id + "/" + boxes[j].id); }
    let minFont = 1e9, minEl = "";
    d.querySelectorAll("#stage *").forEach(e => {
      if (![...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) return;
      if (!e.getClientRects().length) return; const cs = w.getComputedStyle(e); if (cs.visibility === "hidden" || +cs.opacity === 0) return;
      let p = e; while (p && p !== d.body) { if (w.getComputedStyle(p).display === "none") return; p = p.parentElement; }
      const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
      const px = parseFloat(cs.fontSize) * k; if (px < minFont) { minFont = px; minEl = (e.id || e.className || e.tagName) + ": " + e.textContent.trim().slice(0, 24); }
    });
    return { overlaps, minFont: Math.round(minFont * 100) / 100, minEl, k: Math.round(k * 1000) / 1000 };
  }
  async function runSelfTest(name) {
    if (name === "shot1" || name === "shot2") { if (name === "shot2") addP2(); return; }   // screenshot set-ups only
    if (name === "shotmk") { addP2(); await until(() => bridgeOf(2) && bridgeOf(2).status() === "live", 15000); await wait(4000); await GameMenu.play("mariokart-js"); setInterval(() => window.MKDSUI && MKDSUI._frame(), 20); return; }
    const pre = document.createElement("pre"); pre.id = "shellSelfTest"; pre.hidden = true; document.body.appendChild(pre);
    const out = { scenario: name, ok: false, notes: [] };
    try {
      await until(() => bridgeOf(1) && bridgeOf(1).status() === "live", 15000);
      if (name === "solo") {
        await wait(8000);
        const b = bridgeOf(1);
        Object.assign(out, { frames: document.querySelectorAll("#shHalves iframe").length, status: b.status(), focusState: b.focusNewState(), layout: layout.mode });
        out.ok = out.frames === 1 && out.status === "live" && !!out.focusState && layout.mode === "solo";
      } else if (name === "split" || name === "drop" || name === "remove" || name === "mk2p") {
        addP2();
        await until(() => bridgeOf(2) && bridgeOf(2).status() === "live", 15000);
        if (name === "split") {
          const f1 = [], f2 = [], s1 = [], s2 = [];   // paired samples, and each player's own (the simulated Player 2 is often held for "blinks")
          const hist = [{}, {}], hs = (i, st) => { const k = st ? st.state + (st.state === "stale" ? ":" + st.reason : "") : "none"; hist[i][k] = (hist[i][k] || 0) + 1; };
          for (let i = 0; i < 60; i++) { await wait(500); hs(0, bridgeOf(1).focusNewState()); hs(1, bridgeOf(2).focusNewState()); const a = bridgeOf(1).focusNew(), b = bridgeOf(2).focusNew(); if (a != null) s1.push(a); if (b != null) s2.push(b); if (a != null && b != null) { f1.push(a); f2.push(b); } }
          out.states = hist;
          const w1 = slots[1].frame.contentWindow, w2 = slots[2].frame.contentWindow, m = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
          const o1 = otherSlot(1), o2 = otherSlot(2);
          Object.assign(out, { frames: document.querySelectorAll("#shHalves iframe").length, status: [bridgeOf(1).status(), bridgeOf(2).status()],
            distinctEngineOut: !!(w1.EngineOut && w2.EngineOut && w1.EngineOut !== w2.EngineOut), samples: f1.length, corr: Math.round(corr(f1, f2) * 1000) / 1000,
            means: [Math.round(m(f1) * 10) / 10, Math.round(m(f2) * 10) / 10], otherSlot: [o1.slot, o2.slot], profiles: [o2.profileId, o1.profileId], layout: { mode: layout.mode, arr: layout.arr, k: layout.k },
            half1: halfCheck(1), half2: halfCheck(2) });
          out.own = [s1.length, s2.length, Math.round(m(s1) * 10) / 10, Math.round(m(s2) * 10) / 10];
          out.seriesDiffer = (out.samples >= 8 && (out.corr < 0.9 || Math.abs(out.means[0] - out.means[1]) >= 2)) || (s1.length >= 5 && s2.length >= 5 && Math.abs(m(s1) - m(s2)) >= 2);
          out.ok = out.frames === 2 && out.status.every(s => s === "live") && out.distinctEngineOut && out.seriesDiffer && o1.slot === 2 && o2.slot === 1
            && !out.half1.overlaps.length && !out.half2.overlaps.length && Math.min(out.half1.minFont, out.half2.minFont) >= 9;
        } else if (name === "mk2p") {
          await until(() => ["live", "held", "learning"].includes((bridgeOf(1).focusNewState() || {}).state) && ["live", "held", "learning"].includes((bridgeOf(2).focusNewState() || {}).state), 20000);
          await GameMenu.play("mariokart-js");
          const st = window.MKDSUI && MKDSUI._state(); if (!st) throw new Error("the game did not open");
          const g = st.game, T = g.T, pump = setInterval(() => MKDSUI._frame(), 20);
          st.script = (s, ins) => g.players.map(P => { const tp = T.pts[(P.idx + 7) % T.N], d = Math.atan2(tp.y - P.y, tp.x - P.x) - P.h, w = Math.atan2(Math.sin(d), Math.cos(d));
            return { steer: Math.max(-1, Math.min(1, w * 2.5)), accel: true, brake: false, drift: false, item: false }; });
          const d0 = g.players.map(P => P.dist); let match = 0, checks = 0;
          for (let i = 0; i < 40; i++) { await wait(500);
            [1, 2].forEach((n, k) => { const f = bridgeOf(n).focusNew(); if (f == null) return; checks++; if (Math.abs(g.players[k].mTarget - (0.5 + f / 100)) < 0.06) match++; }); }
          const moved = g.players.map((P, k) => Math.round(P.dist - d0[k]));
          const humans = g.players.length, mult = g.players.map(P => Math.round(P.m * 100) / 100);
          // dropout: Player 2's headband drops -> the game pauses for everyone; back -> 3-2-1 -> it runs again
          bridgeOf(2).test.drop(true);
          const pausedOk = await until(() => paused, 4000), t0 = g.t; await wait(2000); const frozen = Math.abs(g.t - t0) < 1e-9;
          bridgeOf(2).test.drop(false);
          const resumed = await until(() => !paused, 15000), t1 = g.t; await wait(1500); const runs = g.t > t1 + 0.5;
          out.dbg = { t: g.t, state: g.state, frame: g.frame, acc: st.acc, last: st.last, now: performance.now(), closed: st.closed, same: MKDSUI._state() === st };
          Object.assign(out, { humans, moved, mult, focusChecks: checks, focusMatch: match, pausedOk, frozen, resumed, runs, gameOpen });
          out.ok = humans === 2 && moved.every(m => m > 1500) && checks >= 10 && match >= checks * 0.8 && pausedOk && frozen && resumed && runs && gameOpen;
          clearInterval(pump); MKDSUI.close();
          out.closedOk = !gameOpen;
          out.ok = out.ok && out.closedOk;
        } else if (name === "remove") {
          await wait(4000);
          const series = []; let removedAt = -1;
          for (let i = 0; i < 32; i++) { series.push(bridgeOf(1).engineFrames()); if (i === 12) { removeP2(); removedAt = i; } await wait(250); }
          const rising = series.every((v, i) => i === 0 || v >= series[i - 1]) && series[series.length - 1] > series[removedAt];
          Object.assign(out, { frames: document.querySelectorAll("#shHalves iframe").length, removedAt, first: series[0], atRemove: series[removedAt], last: series[series.length - 1], rising, status1: bridgeOf(1).status(), layout: layout.mode });
          out.ok = out.frames === 1 && rising && out.status1 === "live" && layout.mode === "solo";
        } else {
          await wait(3000);
          const t0 = Date.now(); bridgeOf(2).test.drop(true);
          const dropped = await until(() => bridgeOf(2).status() === "dropped", 3000), dt = Date.now() - t0;
          await wait(300);
          const strip = !slots[2].strip.hidden && /signal lost/.test(slots[2].strip.textContent), p1 = bridgeOf(1).status();
          await wait(2000);
          bridgeOf(2).test.drop(false);
          const back = await until(() => bridgeOf(2).status() === "live", 10000);
          Object.assign(out, { dropped, dropMs: dt, strip, p1, back, stripAfter: !slots[2].strip.hidden });
          out.ok = dropped && strip && p1 === "live" && back;
        }
      }
      out.errors = shErrors.concat(childErrors(1), slots[2] ? childErrors(2) : []);
      if (out.errors.length) out.ok = false;
    } catch (e) { out.notes.push("exception: " + (e && e.message || e)); out.ok = false; }
    pre.textContent = JSON.stringify(out);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
