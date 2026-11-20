/* game/mkw/ui/hud.mjs: the HUD of one viewport (DOM + one canvas for the minimap and the speed lines).
   Place of 24 (or of the racers still in), lap or section, the item slot (two when a second is held), coins of 20, speed, the focus number
   with its bar and multiplier, a minimap with both humans in their colours (cyan, magenta), a race-order strip of the 5 racers around you,
   the focus warning line, and in Knockout Tour the cut line with SAFE / DANGER. Ink (Blooper) and speed lines on boosts are drawn here too. */
import { ITEM_NAMES } from "../sim/items.mjs";
import { CHAR_BY_ID, COIN_CAP } from "../sim/kart.mjs";
const PCOL = ["#19c3d6", "#e0409f"];
const ORD = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th");
const ICON = { coin: ["#ffd21f", "●"], green: ["#2fae3f", "◖"], tgreen: ["#2fae3f", "◖◖◖"], red: ["#e52521", "◖"], tred: ["#e52521", "◖◖◖"], spiny: ["#2a5ae0", "✹"], banana: ["#ffd83a", "☾"], tbanana: ["#ffd83a", "☾☾☾"],
  dash: ["#e52521", "▲"], tdash: ["#e52521", "▲▲▲"], golden: ["#ffc21a", "▲"], mega: ["#e52521", "⬤"], feather: ["#ffffff", "❦"], fire: ["#ff7a1a", "✿"], ice: ["#6fd6ff", "✿"], boomerang: ["#2a8ae0", "✿"],
  star: ["#ffd21f", "★"], horn: ["#ffd21f", "◉"], lightning: ["#ffe03a", "ϟ"], hammer: ["#9a9aa6", "⚒"], blooper: ["#ffffff", "♠"], bobomb: ["#1e1e2a", "●"], bullet: ["#1e1e22", "▶"], boo: ["#f2f2ff", "☁"],
  coinshell: ["#ffc21a", "◖"], qblock: ["#ffb21a", "?"], kamek: ["#2a4fd6", "▲"] };
const CSS = `
.mkwHud{position:absolute;pointer-events:none;font-family:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 10px rgba(0,0,0,.35);overflow:hidden}
.mkwHud .pl{position:absolute;right:18px;bottom:14px;font:800 64px/1 "Segoe UI",system-ui,sans-serif;font-style:italic;letter-spacing:-.02em}
.mkwHud .pl small{font-size:.42em;margin-left:2px}.mkwHud .pl.first{color:#ffe03a}
.mkwHud .lap{position:absolute;right:20px;top:14px;font:700 22px/1 inherit;letter-spacing:.06em}
.mkwHud .items{position:absolute;left:16px;top:12px;display:flex;gap:6px;align-items:flex-start}
.mkwHud .slot{width:66px;height:66px;border-radius:14px;background:rgba(10,14,40,.62);border:3px solid rgba(255,255,255,.9);display:grid;place-items:center;font-size:30px;line-height:1}
.mkwHud .slot.s2{width:44px;height:44px;font-size:20px;border-width:2px}
.mkwHud .slot.roll{animation:mkwRoll .12s steps(2) infinite}
@keyframes mkwRoll{50%{filter:hue-rotate(160deg)}}
.mkwHud .iname{position:absolute;left:16px;top:84px;font:600 12px/1.2 inherit;letter-spacing:.06em;opacity:.9}
.mkwHud .coins{position:absolute;left:16px;bottom:16px;font:800 26px/1 inherit}.mkwHud .coins i{display:inline-block;width:22px;height:22px;border-radius:50%;background:#ffd21f;border:2px solid #b8860b;margin-right:6px;vertical-align:-3px}
.mkwHud .spd{position:absolute;left:16px;bottom:48px;font:600 14px/1 inherit;opacity:.92}
.mkwHud .focus{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;background:rgba(10,14,40,.5);padding:6px 12px;border-radius:12px}
.mkwHud .focus b{font:800 26px/1 inherit;min-width:40px;text-align:right}.mkwHud .focus .bar{width:150px;height:10px;border-radius:5px;background:rgba(255,255,255,.2);overflow:hidden}
.mkwHud .focus .bar i{display:block;height:100%;background:linear-gradient(90deg,#8a5bff,#35e6ff)}.mkwHud .focus span{font:700 15px/1 inherit;min-width:52px}
.mkwHud .focus .lbl{font:600 11px/1 inherit;letter-spacing:.14em;opacity:.85}
.mkwHud .warn{position:absolute;left:50%;bottom:58px;transform:translateX(-50%);width:90%;text-align:center;font:600 13px/1.3 inherit;color:#ffb3c4}
.mkwHud .order{position:absolute;right:16px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:3px;font:600 12px/1.2 inherit}
.mkwHud .order div{background:rgba(10,14,40,.5);padding:2px 8px;border-radius:6px;white-space:nowrap}.mkwHud .order div.me{background:rgba(255,224,58,.85);color:#1a1a1a;text-shadow:none}
.mkwHud .ko{position:absolute;left:50%;top:14px;transform:translateX(-50%);font:800 18px/1 inherit;letter-spacing:.08em;padding:6px 14px;border-radius:10px}
.mkwHud .ko.safe{background:rgba(40,170,90,.8)}.mkwHud .ko.danger{background:rgba(220,40,60,.85)}
.mkwHud .msg{position:absolute;left:0;right:0;top:34%;text-align:center;font:900 64px/1 inherit;font-style:italic;letter-spacing:.02em;color:#ffe03a}
.mkwHud .tag{position:absolute;left:50%;top:10px;transform:translateX(-50%);font:800 14px/1 inherit;letter-spacing:.2em;padding:4px 12px;border-radius:8px}
.mkwHud canvas.map{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:150px;height:150px}
.mkwHud canvas.fxl{position:absolute;inset:0;width:100%;height:100%}`;
let cssDone = false;
export function createHud(parent, idx, humans, route) {
  if (!cssDone) { const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); cssDone = true; }
  const el = document.createElement("div"); el.className = "mkwHud";
  el.innerHTML = `<canvas class="fxl"></canvas><canvas class="map" width="300" height="300"></canvas><div class="tag"></div><div class="items"><div class="slot s1"></div><div class="slot s2"></div></div><div class="iname"></div>
    <div class="lap"></div><div class="pl"></div><div class="coins"><i></i><b>0</b></div><div class="spd"></div><div class="order"></div><div class="ko" hidden></div>
    <div class="focus"><span class="lbl">FOCUS</span><b>--</b><div class="bar"><i></i></div><span class="mult">x1.00</span></div><div class="warn"></div><div class="msg"></div>`;
  parent.appendChild(el);
  const q = s => el.querySelector(s), fxc = q("canvas.fxl"), map = q("canvas.map"), mg = map.getContext("2d");
  if (humans > 1) { const t = q(".tag"); t.textContent = "PLAYER " + (idx + 1); t.style.background = PCOL[idx]; } else q(".tag").hidden = true;
  // minimap: the route's tracks in x/z
  const pts = []; route.forEach(sg => { const T = sg.T; for (let i = 0; i < T.N; i += 4) pts.push([T.X[i], T.Z[i]]); });
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (const p of pts) { lo[0] = Math.min(lo[0], p[0]); lo[1] = Math.min(lo[1], p[1]); hi[0] = Math.max(hi[0], p[0]); hi[1] = Math.max(hi[1], p[1]); }
  const sc = 260 / Math.max(hi[0] - lo[0], hi[1] - lo[1], 1), ox = 150 - (lo[0] + hi[0]) / 2 * sc, oz = 150 - (lo[1] + hi[1]) / 2 * sc, P = (x, z) => [ox + x * sc, oz + z * sc];
  const base = document.createElement("canvas"); base.width = base.height = 300; const bg = base.getContext("2d"); bg.lineJoin = bg.lineCap = "round";
  route.forEach(sg => { const T = sg.T; bg.beginPath(); for (let i = 0; i <= T.N; i += 3) { const j = Math.min(i, T.N - 1), [x, y] = P(T.X[j], T.Z[j]); i ? bg.lineTo(x, y) : bg.moveTo(x, y); }
    bg.strokeStyle = "rgba(0,0,0,.55)"; bg.lineWidth = 14; bg.stroke(); bg.strokeStyle = "#f2f2f2"; bg.lineWidth = 8; bg.stroke(); });
  const H = { el, idx, msg: "", msgT: 0, ink: 0 };
  H.say = (m, secs) => { H.msg = m; H.msgT = secs || 1.4; };
  H.update = function (g, k, focus, dt, opt) {
    opt = opt || {};
    const alive = g.alive().length, place = g.knockout ? g.alive().slice().sort((a, b) => a.place - b.place).indexOf(k) + 1 : k.place;
    const pl = q(".pl"); pl.innerHTML = (k.eliminated ? "OUT" : ORD(place).replace(/(\d+)(\D+)/, "$1<small>$2</small>")) + (k.eliminated ? "" : "<small>/" + (g.knockout ? alive : g.karts.length) + "</small>"); pl.classList.toggle("first", place === 1 && !k.eliminated);
    const sg = g.route[k.seg]; q(".lap").textContent = g.route.length > 1 ? "SECTION " + (k.seg + 1) + "/" + g.route.length + (sg.T.loop && sg.laps > 1 ? " · LAP " + Math.min(sg.laps, k.lapDone + 1) + "/" + sg.laps : "") : "LAP " + Math.min(sg.laps, Math.max(1, k.lapDone + 1)) + "/" + sg.laps;
    const s1 = q(".s1"), s2 = q(".s2"), it = k.items[0], it2 = k.items[1];
    s1.classList.toggle("roll", !!k.roulette);
    const icon = (e, id) => { const ic = ICON[id]; e.textContent = ic ? ic[1] : ""; e.style.color = ic ? ic[0] : "#fff"; };
    if (k.roulette) icon(s1, Object.keys(ICON)[Math.floor(g.t * 14) % 27]); else if (it) icon(s1, it.type); else s1.textContent = "";
    s2.style.visibility = it2 || (k.roulette && k.roulette.double) ? "visible" : "hidden"; if (it2) icon(s2, it2.type);
    q(".iname").textContent = it && !k.roulette ? ITEM_NAMES[it.type] + (it.n > 1 && it.n !== Infinity ? " x" + it.n : "") : "";
    q(".coins b").textContent = k.coins + (k.coins >= COIN_CAP ? " MAX" : "");
    q(".spd").textContent = Math.round(Math.abs(k.v) * 3.6) + " km/h";
    q(".focus .lbl").textContent = (focus.mode || "focus").toUpperCase();
    const f = focus.value; q(".focus b").textContent = f == null ? "--" : Math.round(f); q(".focus .bar i").style.width = (f == null ? 0 : f) + "%"; q(".focus .mult").textContent = "x" + k.m.toFixed(2);
    q(".warn").textContent = f == null ? "No live focus reading right now: holding the last speed multiplier until the signal returns." : "";
    // race order: the five racers around you
    const order = g.karts.filter(x => !x.eliminated).sort((a, b) => a.place - b.place), i = order.indexOf(k), lo = Math.max(0, Math.min(order.length - 5, i - 2));
    q(".order").innerHTML = order.slice(lo, lo + 5).map((x, j) => `<div class="${x === k ? "me" : ""}" style="${x.human >= 0 && x !== k ? "color:" + PCOL[x.human] : ""}">${lo + j + 1} ${x.human >= 0 ? "P" + (x.human + 1) + " " : ""}${CHAR_BY_ID[x.char].name}</div>`).join("");
    // Knockout: the cut line
    const ko = q(".ko"); if (g.knockout && !k.eliminated && alive > 4) { const safe = place <= alive - 4; ko.hidden = false; ko.className = "ko " + (safe ? "safe" : "danger"); ko.textContent = (safe ? "SAFE" : "DANGER") + " · CUT AT " + (alive - 4); } else ko.hidden = true;
    if (k.eliminated && opt.spectating) { ko.hidden = false; ko.className = "ko danger"; ko.textContent = "OUT · WATCHING " + opt.spectating; }
    // messages
    const m = q(".msg"); if (g.state === "countdown") { const n = Math.ceil(-g.t); m.textContent = n >= 1 && n <= 3 ? String(n) : ""; } else if (H.msgT > 0) { H.msgT -= dt; m.textContent = H.msg; } else m.textContent = "";
    // minimap
    mg.clearRect(0, 0, 300, 300); mg.drawImage(base, 0, 0);
    for (const x of g.karts.slice().sort((a, b) => (a.human >= 0) - (b.human >= 0))) { if (x.eliminated) continue; const T = g.trackOf(x), w = T.toWorld(x.s, x.lat, 0), [px, py] = P(w.x, w.z);
      mg.beginPath(); mg.arc(px, py, x.human >= 0 ? 9 : 5, 0, 6.283); mg.fillStyle = x.human >= 0 ? PCOL[x.human] : CHAR_BY_ID[x.char].c[0]; mg.fill(); mg.lineWidth = 2; mg.strokeStyle = x === k ? "#ffe03a" : "#111"; mg.stroke(); }
    // speed lines (boosts) and ink
    const fc = fxc.getContext("2d"), W2 = fxc.width = el.clientWidth, H2 = fxc.height = el.clientHeight; fc.clearRect(0, 0, W2, H2);
    if (k.boostT > 0 || k.bulletT > 0 || k.starT > 0) { fc.strokeStyle = "rgba(255,255,255,.35)"; fc.lineWidth = 2; for (let j = 0; j < 28; j++) { const a = (j * 2.399 + g.t * 3) % 6.283, r0 = 0.28 + ((j * 0.37 + g.t * 2.3) % 0.3), r1 = r0 + 0.25;
      fc.beginPath(); fc.moveTo(W2 / 2 + Math.cos(a) * W2 * r0, H2 / 2 + Math.sin(a) * H2 * r0); fc.lineTo(W2 / 2 + Math.cos(a) * W2 * r1, H2 / 2 + Math.sin(a) * H2 * r1); fc.stroke(); } }
    H.ink += ((k.inkT > 0 ? 1 : 0) - H.ink) * Math.min(1, dt * 4);
    if (H.ink > 0.02) { fc.fillStyle = "rgba(20,20,30," + 0.8 * H.ink + ")"; for (let j = 0; j < 9; j++) { fc.beginPath(); fc.ellipse(W2 * ((j * 0.37) % 1), H2 * (0.3 + ((j * 0.53) % 0.6)), W2 * 0.12, H2 * 0.14, j, 0, 6.283); fc.fill(); } }
  };
  H.layout = r => { Object.assign(el.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); };
  H.remove = () => el.remove();
  return H;
}
