/* Game menu for the Muse panel. Games register themselves here; the panel only supplies live signals.

   Add a game with one call (before or after the panel loads):

     GameMenu.register({
       id: "my-game",                       // unique
       title: "My Game",
       blurb: "One line about it.",
       input: "stress",                     // what drives it: "stress" | "focus" | "none" (shown as a badge)
       kind: "inline",                      // "inline" runs in this page; "external" is a separate app (shows `howto`)
       scripts: ["game/my-game.js"],        // optional: loaded the first time the game is played
       needs: ctx => ({ ok: true, msg: "" }),   // optional: say why it cannot start yet
       launch: (ctx, done) => MyGame.open({ stress: ctx.stress, onClose: done }),
       howto: "Run game-x/Run.bat"          // for kind "external"
     });

   ctx (built by the panel on every call): stage, connected, focusReady, stressLive, focus(), stress() [0..1 or null = no reading], sensors(), status(),
     metrics() -> {focus, stress, drowsiness} from the new engine (each {value, conf, state, reason}) or null,
     events() -> the button events (double_blink, clench_tap) since the last call, engine ("new" | "legacy"), device ("muse" | "cyton"),
     focusNew() -> the New engine's focus whatever the NEW/LEGACY switch says (null when stale or unavailable), focusNewState() -> {value, state, reason, conf} | null,
     link() -> "idle" | "connecting" | "live" | "dropped", slot, color, label(),
     players -> one such ctx per player (the two-player shell gives two; the single panel gives [ctx]); the top-level fields are Player 1's.
   In the two-player shell (muse-shell.html) ctx also has: stage = a full-window overlay, paused() (true while a player's headband is dropped),
     onPause(cb), onResume(cb), onGameOpen(), onGameClose() (call them so the shell greys out Add / Remove player while a game runs).
   register() also takes module: "./path.mjs" (relative to this file): play() imports it first and calls launch(ctx, done, module). */
"use strict";
(function (root) {

const games = [];
const BASE = (typeof document !== "undefined" && document.currentScript && document.currentScript.src) || (typeof location !== "undefined" ? location.href : "");   // module paths resolve against game/
let cfg = null, overlay = null;
const loaded = {};

function register(g) {
  const i = games.findIndex(x => x.id === g.id);
  if (i >= 0) games[i] = g; else games.push(g);
  if (overlay) render();
}
function load(src) {
  if (loaded[src]) return loaded[src];
  return loaded[src] = new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("could not load " + src)); document.head.appendChild(s); });
}

const CSS = `
#gmOverlay{position:fixed;inset:0;z-index:99990;background:rgba(2,4,24,.82);display:none;align-items:center;justify-content:center;font-family:"Segoe UI",system-ui,sans-serif;color:#e9f1ff}
#gmOverlay .box{width:min(880px,92vw);max-height:88vh;overflow:auto;background:linear-gradient(180deg,#0a1260,#050a34);border:1.5px solid rgba(90,174,255,.85);border-radius:12px;padding:22px 26px;box-shadow:0 0 40px rgba(60,120,255,.35)}
#gmOverlay h2{font-weight:300;letter-spacing:.4em;font-size:22px;margin:0 0 4px}#gmOverlay .sub{color:#9fb2e6;font-size:12px;letter-spacing:.06em;margin-bottom:16px}
#gmOverlay .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
#gmOverlay .card{background:rgba(8,16,80,.7);border:1px solid rgba(110,150,255,.45);border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px}
#gmOverlay .card .ic{width:52px;height:52px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:30px;background:rgba(80,120,255,.2)}
#gmOverlay .card h3{margin:0;font-size:16px;font-weight:600;letter-spacing:.06em}#gmOverlay .card p{margin:0;font-size:12px;color:#b9c8f5;line-height:1.45;flex:1}
#gmOverlay .badge{display:inline-block;font-size:10px;letter-spacing:.14em;padding:2px 8px;border-radius:10px;border:1px solid #6a8cff;color:#9fb2e6;align-self:flex-start}
#gmOverlay .badge.stress{border-color:#ff8a5c;color:#ffb08f}#gmOverlay .badge.focus{border-color:#35e6ff;color:#8ff0ff}
#gmOverlay .msg{font-size:11px;color:#ffd166;min-height:14px}#gmOverlay .msg.ok{color:#7fe3a9}
#gmOverlay button{background:#16215a;border:1px solid #4a6adf;color:#e9f1ff;border-radius:6px;padding:8px 14px;font-size:12px;letter-spacing:.14em;cursor:pointer}#gmOverlay button:hover:not(:disabled){border-color:#7fe0ff}#gmOverlay button:disabled{opacity:.4;cursor:not-allowed}
#gmOverlay button.play{background:#2a5bd6;font-weight:700}#gmOverlay .close{float:right}
#gmOverlay .how{font:11px/1.5 "SF Mono",Menlo,monospace;background:rgba(0,0,0,.35);border-radius:6px;padding:8px;color:#cfe0ff}`;

function ctx() { return cfg && cfg.ctx ? cfg.ctx() : {}; }

function render() {
  const c = ctx(), grid = overlay.querySelector(".grid"); grid.innerHTML = "";
  games.forEach(g => {
    const n = g.needs ? g.needs(c) : { ok: true, msg: "" }, ext = g.kind === "external";
    const card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<div class="ic">${g.icon || "🎮"}</div><h3>${g.title}</h3><span class="badge ${g.input || ""}">${ext ? "EXTERNAL APP" : (g.input ? g.input.toUpperCase() + " DRIVEN" : "")}</span><p>${g.blurb || ""}</p>${ext ? `<div class="how">${g.howto || ""}</div>` : ""}<div class="msg ${n.ok ? "ok" : ""}">${n.msg || ""}</div>`;
    if (!ext) {
      const b = document.createElement("button"); b.className = "play"; b.textContent = "PLAY"; b.disabled = !n.ok;
      b.onclick = () => play(g); card.appendChild(b);
    }
    grid.appendChild(card);
  });
}
async function play(g) {
  try {
    close();
    if (g.scripts) for (const s of g.scripts) await load(s);
    let mod = null;
    if (g.module) { try { mod = await import(new URL(g.module, BASE).href); } catch (e) { console.error(e); alert(g.title + " needs the launcher: start the panel with Open Muse Panel.bat."); return; } }
    await g.launch(ctx(), () => { /* back to the panel */ }, mod);
  } catch (e) { console.error(e); alert("Could not start " + g.title + ": " + e.message); }
}
function open() { if (!overlay) build(); render(); overlay.style.display = "flex"; }
function close() { if (overlay) overlay.style.display = "none"; }
function build() {
  if (!document.getElementById("gmCss")) { const s = document.createElement("style"); s.id = "gmCss"; s.textContent = CSS; document.head.appendChild(s); }
  overlay = document.createElement("div"); overlay.id = "gmOverlay";
  overlay.innerHTML = `<div class="box"><button class="close">CLOSE (Esc)</button><h2>GAMES</h2><div class="sub">Pick a game. Games driven by your body signals work best once the headband is connected and calibrated.</div><div class="grid"></div></div>`;
  overlay.addEventListener("pointerdown", e => { if (e.target === overlay) close(); });
  overlay.querySelector(".close").onclick = close;
  addEventListener("keydown", e => { if (e.key === "Escape" && overlay.style.display === "flex") { e.stopPropagation(); close(); } }, true);
  document.body.appendChild(overlay);
}
/* attach to the panel's game button */
function attach(c) {
  cfg = c;
  if (c.note) c.note.textContent = "GAME MENU";
  if (c.button) { c.button.disabled = false; c.button.style.opacity = "1"; c.button.style.cursor = "pointer"; c.button.title = "Open the game menu"; c.button.addEventListener("click", open); }
}

/* Mario Kart: the humans are the players whose headband link is not idle (at least Player 1). Focus follows the NEW/LEGACY switch. */
function kartPlayers(c) { const ps = (c.players && c.players.length ? c.players : [c]); const on = ps.filter(p => !p.link || p.link() !== "idle"); return on.length ? on : ps.slice(0, 1); }
const FOCUS_OK = ["live", "held", "learning"];
/* Mario Kart is driven by the number on each player's panel meter: New or Legacy, FOCUS, STRESS or DROWSY, whatever is selected */
function kartNeeds(c) {
  const ps = kartPlayers(c), bad = ps.map((p, i) => (p.meter ? p.meter() : p.focusNew ? p.focusNew() : null) == null ? (p.slot || i + 1) : 0).filter(Boolean);
  const hint = c.engine === "legacy" ? "Connect the headband and press Auto Set Baselines first." : "Connect the headband first.";
  if (ps.length < 2) return bad.length ? { ok: false, msg: hint } : { ok: true, msg: "The meter is live." };
  return bad.length ? { ok: false, msg: "Player " + bad[0] + ": " + hint } : { ok: true, msg: "Both players are live." };
}
/* ---------- built-in games ---------- */
register({
  id: "defuse", title: "Defuse", icon: "💣", input: "stress", kind: "inline",
  blurb: "Defuse a bomb using its own service sheet. The more stressed you are, the more your hands shake and the more it sweats. Phone on the table to calm down. Pick the source in the game: stress meter, focus (more focus = less stress) or a manual slider.",
  needs: c => c.focusReady ? { ok: true, msg: "Focus mode is ready (more focus = less stress)." + (c.stressLive ? " Arousal meter is live too." : "") } : c.stressLive ? { ok: true, msg: "Stress meter is live." } : { ok: true, msg: c.engine === "new" ? "Manual slider only. Connect the headband first." : "Manual slider only. Connect the headband and press Auto Set Baselines for focus mode." },
  launch: c => { if (c.onGameOpen) c.onGameOpen();
    root.BombUI.open({ source: c.focusReady ? "focus" : c.stressLive ? "stress" : "test", stress: c.stressLive ? c.stress : null, focus: c.focusReady ? c.focus : null, status: c.status, metrics: c.metrics, events: c.events, engine: c.engine,
      paused: c.paused || null, onClose: () => { if (c.onGameClose) c.onGameClose(); } }); }
});
register({
  id: "mariokart-js", title: "Mario Kart", icon: "🏎", input: "focus", kind: "inline", module: "./mkw/main.mjs",
  blurb: "24 racers in 3D. The number on your meter (focus or stress, New or Legacy) sets your speed (0.5x to 1.5x). Two connected players race in split screen.",
  needs: c => kartNeeds(c),
  launch: (c, done, m) => { if (c.onGameOpen) c.onGameOpen();
    const players = kartPlayers(c).map(p => Object.assign({}, p, { focusNew: () => (p.meter ? p.meter() : p.focusNew()) }));
    m.open({ stage: c.stage, players, paused: c.paused || (() => false), onPause: c.onPause || (() => {}), onResume: c.onResume || (() => {}),
      onClose: () => { if (c.onGameClose) c.onGameClose(); } }); }
});
register({
  id: "mariokart-py", title: "Mario Kart (Python, legacy)", icon: "🐍", input: "focus", kind: "external",
  blurb: "The earlier race as a desktop pygame app. DS-style, single-player, not updated. It reads Player 1's focus score the panel sends to this computer.",
  howto: "Windows: double-click game-py/Run Mario Kart.bat<br>Mac: python3 game-py/mario_kart.py (see game-py/README.md)"
});
register({
  id: "stacker", title: "Animal Stacker", icon: "🦒", input: "focus", kind: "external",
  blurb: "The earlier prototype. Press F for keyboard focus or let the panel drive the focus bar.",
  howto: "Windows: double-click game-link/Run Stacker.bat<br>(see game-link/README.md)"
});

root.GameMenu = { register, attach, open, close, games, play: id => { const g = games.find(x => x.id === id); return g ? play(g) : Promise.reject(new Error("no game " + id)); } };
})(typeof window !== "undefined" ? window : globalThis);
