/* panel/bridge.js
   window.PanelBridge: what the two-player shell (muse-shell.html, panel/shell.js) reads from and asks of one player's panel.
   Every panel instance defines it (embedded in the shell or not); the shell reaches it directly through iframe.contentWindow (same origin).
   Also: the player badge, "+ Add second Muse" (embedded slot 1), "Remove Muse 2" (slot 2), the portrait arrangement switch, the buttons that
   hand over to the shell when embedded (Games, Fullscreen, Look, Float), and the one-time toasts after a look reload or a shell fallback.
   Loaded LAST in muse-panel.html. Classic script: top-level names start with pb / PanelBridge. Uses: everything else in panel/, SlotStatus, SLOT, EMBED. */
"use strict";
const PB_COLORS = { 1: "#19c3d6", 2: "#e0409f" };
const PB_LOOK_TIP = "Switching to or from Clean reloads the panel. The headband reconnects by itself.";
let pbHeart = 0, pbStatus = "idle", pbSharedSession = null;
const pbStatusL = [];
window.pbDropBlock = false;   // test.drop(true): the simulated headband's retry cannot succeed until drop(false)
setInterval(() => { pbHeart++; }, 500);
function pbShell() { try { return EMBED && window.parent !== window && parent.PanelShell ? parent.PanelShell : null; } catch (e) { return null; } }
function pbLinkStatus() {
  const last = typeof engState !== "undefined" && engState.lastFrameWall ? engState.lastFrameWall : 0;
  return SlotStatus.slotStatus({ connected: S.connected, connecting: S.connecting, everConnected: S.everConnected, userDisconnected: S.userDisconnected, msSinceData: last ? Date.now() - last : null });
}
setInterval(() => { const s = pbLinkStatus(); if (s === pbStatus) return; const prev = pbStatus; pbStatus = s; pbStatusL.slice().forEach(cb => { try { cb(s, prev); } catch (e) { console.error(e); } }); }, 250);
/* the other player's ids, so this slot never takes their headband or profile */
function pbOther() { const sh = pbShell(); try { return sh ? sh.otherSlot(SLOT) || {} : {}; } catch (e) { return {}; } }
function pbExcludeIds() { const o = pbOther(); return [o.deviceId, o.museId].filter(Boolean); }
function pbProfileId() { const o = window.EngineOut; return o && o.profile && o.profile.id || null; }
function pbRecording() {
  const v2 = typeof engRec !== "undefined" && engRec;
  return { active: !!(S.rec || v2), name: v2 ? v2.name : S.rec ? "Muse2_recording_" + (EMBED ? "P" + SLOT + "_" : "") + stamp(S.rec.startDate) : null, t0: S.rec ? S.rec.t0 : v2 ? v2.t0 : null };
}
window.PanelBridge = {
  version: 1,
  slot: SLOT,
  embedded: EMBED,
  color: PB_COLORS[SLOT],
  heartbeat: () => pbHeart,
  status: () => pbLinkStatus(),
  onStatus(cb) { pbStatusL.push(cb); return () => { const i = pbStatusL.indexOf(cb); if (i >= 0) pbStatusL.splice(i, 1); }; },
  getCtx: () => pbGameCtx(),
  focusNew: () => pbFocusNew(),
  focusNewState: () => pbFocusNewState(),
  events: () => engGameQ.splice(0),
  deviceId: () => S.dev === "muse" && S.device ? S.device.id || null : null,
  deviceKind: () => S.dev,
  museId: () => { try { return localStorage.getItem(slotKey("muse2panel.museId")); } catch (e) { return null; } },
  profileId: () => pbProfileId(),
  engineFrames: () => typeof engState !== "undefined" ? engState.frames : 0,
  recording: () => pbRecording(),
  startRec(shared) { if (!S.connected || pbRecording().active) return false; pbSharedSession = shared || null; try { startRec(); } finally { pbSharedSession = null; } return pbRecording().active; },
  stopRec() { if (pbRecording().active) stopRec(false); },
  disconnect: () => engDisconnect(),
  setArrangement: (arr, split) => pbSetArrangement(arr, split),
  setBusy: (busy) => pbSetBusy(busy),
  toast: (m, k, ms) => toast(m, k, ms),
  test: {
    drop(on) {
      if (!DEMO) return false;
      if (on) { window.pbDropBlock = true; if (S.dev === "muse") { clearInterval(demoT); onDrop(); } else if (engState.cy) { engOnHelperStatus({ state: "lost", text: "test drop" }); engState.cy.stop(); engState.cy = null; } }
      else { window.pbDropBlock = false; if (S.dev === "cyton" && !engState.cy) { S.connecting = false; engConnect(false); } }
      return true;
    },
    setDemo(o) { o = o || {}; if (o.alpha != null) window.demoAlpha = o.alpha; if (o.beta != null) window.demoBeta = o.beta; if (o.gamma != null) window.demoGamma = o.gamma; if (o.hr != null) window.demoHr = o.hr; if (o.move != null) window.demoMove = o.move; }
  }
};
setInterval(() => {   // the other player's claim on the real Cyton greys out this player's CYTON button
  const b = document.querySelector('#devSel [data-dev="cyton"]'), sh = pbShell(); if (!b || !sh) return;
  const by = DEMO ? null : sh.claimedBy("cyton"), lock = !!(by && by !== SLOT);
  b.disabled = lock; if (lock) b.title = "The Cyton is Player " + by; else if (b.title.startsWith("The Cyton is")) b.title = "OpenBCI Cyton + Daisy";
}, 1000);
/* ---------- arrangement: landscape (today) or portrait (a split half, panel/split.css) ---------- */
function pbSetArrangement(arr, split) {
  const de = document.documentElement;
  if (arr === "portrait") de.dataset.arr = "portrait"; else delete de.dataset.arr;
  if (split) de.dataset.split = "1"; else delete de.dataset.split;
  const card = $("engCard");   // the engine card docks in region D of the portrait arrangement; elsewhere it floats bottom left as today
  if (card) { const host = arr === "portrait" ? $("stage") : document.body; if (card.parentNode !== host) host.appendChild(card); }
  fit();
}
function pbSetBusy(busy) {
  ["btnAddP2", "btnRemoveP2"].forEach(id => { const b = $(id); if (!b) return; b.disabled = !!busy; b.title = busy ? "Close the game first" : b.dataset.tip || ""; });
}
/* ---------- chrome added by the bridge ---------- */
(function pbChrome() {
  const de = document.documentElement, st = $("stage");
  de.dataset.slot = String(SLOT);
  if (EMBED) de.dataset.embed = "1";
  const sw = $("lookSw"); if (sw) sw.title = PB_LOOK_TIP;
  // player badge (shown in split mode): text, not colour alone
  const bd = document.createElement("div"); bd.id = "pbBadge"; bd.className = "clean-only"; bd.textContent = "P" + SLOT; bd.style.setProperty("--pc", PB_COLORS[SLOT]);
  bd.setAttribute("aria-label", "Player " + SLOT); st.appendChild(bd);
  // the dropout strip of this half (the shell shows it; it lives here so it sits inside the half)
  if (EMBED && SLOT === 1) {
    const b = document.createElement("button"); b.type = "button"; b.id = "btnAddP2"; b.className = "oct smallbtn clean-only";
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.4"/><path d="M3 20c.6-3.6 3-5.6 6-5.6s5.4 2 6 5.6M18 8v6M15 11h6"/></svg>+ Add second Muse';
    b.dataset.tip = "Add a second headband: the panel splits into Player 1 and Player 2"; b.title = b.dataset.tip;
    b.addEventListener("click", () => { const sh = pbShell(); if (sh) sh.addP2(); });
    ($("gViews") || st).appendChild(b);
  }
  if (EMBED && SLOT === 2) {
    const b = document.createElement("button"); b.type = "button"; b.id = "btnRemoveP2"; b.className = "oct clean-only"; b.textContent = "Remove Muse 2";
    b.dataset.tip = "Disconnect Player 2 and go back to one panel"; b.title = b.dataset.tip;
    b.addEventListener("click", () => { const sh = pbShell(); if (sh) sh.removeP2(); });
    st.appendChild(b);
  }
  // embedded: these buttons belong to the shell (one game overlay, one fullscreen, one look for both players)
  if (EMBED) st.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("#btnMario,#btnFull"), sh = pbShell(); if (!t || !sh) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (t.id === "btnMario") sh.openGames(); else sh.toggleFullscreen();
  }, true);
  if (DEMO && SLOT === 2) { window.demoAlpha = 18; window.demoBeta = 22; window.demoHr = 84; }   // Player 2's simulated headband: other defaults, so the two focus values differ
})();
/* ---------- one-time toasts: after a Clean look reload, and when the shell had to fall back to the single panel ---------- */
addEventListener("load", () => {
  try {
    if (sessionStorage.getItem("museshell.lookToast") && (!EMBED || SLOT === 1)) { sessionStorage.removeItem("museshell.lookToast"); toast(PB_LOOK_TIP, "info", 7000); }
    if (params.get("noshell") === "1" && params.get("fallback") === "1") toast("Two-player mode needs the launcher: close this window and start Open Muse Panel.bat.", "info", 12000);
  } catch (e) {}
});
