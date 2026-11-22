# Implementation prompt for Opus: two-player split screen (Clean look) and the Mario Kart rebuild

You are implementing this in the repository `C:\Users\julia\OneDrive\Desktop\Muse 2 RAW` (Windows 11, branch `feat/robust-engine-cyton`). This prompt is complete. Do not ask the user anything: every open point has a decision below. Where a number is marked **approximation**, it is a chosen value, not a fact about the real game; keep that label in the code comment and in the README.

Read first, in this order: `CLAUDE.md`, `docs/DETAILED_README.md`, `panel/README.md`, `game/README.md`, `docs/IMPLEMENTATION_NOTES.md`, then the files named in section 2.

---

## 0. Goal and non-goals

**Goal.** In the **Clean look** only:

1. A second headband can be added. The panel then splits into two equal halves, Player 1 left and Player 2 right, and every element that shows brain, heart or headband data exists once per player.
2. With two connected players, the Games menu entry "Mario Kart" starts a 2-player split-screen race. With one, it starts the single-player race.
3. Mario Kart always takes its speed from the **New** engine's focus, whatever the panel's NEW/LEGACY switch says.
4. Mario Kart is rebuilt as a 3D game in the style and structure of Mario Kart World: 24 racers, original procedural models, three connected courses, Grand Prix style races, Knockout Tour.

**Non-goals.**

- Cosmic and Neon looks get no new feature. They must still load and work as today. No "+ Add second Muse" there.
- The Python game (`game-py/`) is frozen. It is renamed in the menu and its README says so. No other change.
- No online play, Battle modes, Time Trials, ghosts or Rewind.
- No Nintendo assets, no downloaded or fan-made models (do not use the Sketchfab connector), no Nintendo music or samples. All art and audio are generated in code.
- No refactor of the panel's global-state scripts into per-player objects (see 2.2 for why).

**Honest limits you must state in the READMEs, not hide.**

- "Matches Mario Kart World" means original procedural models in the same style and structure. They resemble; they do not copy.
- No real two-headband test is possible here. Two-device paths are verified with simulated devices. Real-headband and real-gamepad behaviour is listed as **unverified** until Julian runs it.
- Frame times are measured and reported, never promised.
- Tier 3 (Free Roam) is stretch. Say plainly whether it was done.

**Size of the job.** This is very large. Work strictly in the phase order of section 9. Each phase ends runnable, tested and committed. If you run out of capacity, stop at a phase boundary and report exactly which phases are done; never leave a phase half-wired.

---

## 1. Facts verified on 2026-11-15 (rely on these; re-check only if something fails)

### 1.1 Repository

- `muse-panel.html` (159 lines) is one page with a fixed 1672x941 absolutely positioned `#stage`, scaled by `fit()` in `panel/ui.js:42-47`. In the Clean look `fit()` stretches the stage to fill the window (`st.style.width = innerWidth/k`), so the card fills any window shape.
- The look is `document.documentElement.dataset.look` = `cosmic | clean | neon`, set by the inline script at `muse-panel.html:7` from `?look=` or `localStorage muse2panel.look`. `setLook()` is in `panel/ui.js:70-76`; the switch is `#lookSw`.
- Clean-only elements carry class `clean-only`: `#cCard`, `#cBrand`, `#cUW`, the signal-quality legend. The Clean look repositions elements with CSS: 169 `html[data-look="clean"]` rules in `panel/ui.css`, 41 in `panel/engine-ui.css`, 6 in `focus/focus-switch.css`. That is the pattern to follow for the split layout.
- All panel scripts are classic scripts sharing one global scope. Load order is in `muse-panel.html:108-157`: `game/bomb-logic.js`, `game/bomb.js`, `game/menu.js`, then `panel/core.js`, `pulse.js`, `motion.js`, `ui.js`, `dsp.js`, `ble.js`, `focus.js`, `focus/focus-switch.js`, `recording.js`, `gamelink.js`, `main.js`, `arousal.js`, `stress.js`, `panel/stress-link.js`, `engine/*.js`, `adapters/*.js`, `panel/engine-rec.js`, `engine-ui.js`, `engine-link.js`, `validation.js`.
- Single-instance globals: `S` (`panel/core.js:32`), `BANDS`, `PL`, `focus`, `MOT`, `engState` and `window.EngineOut` (`panel/engine-link.js:6-8`), `window.engStore` (`engine-link.js:14`), DOM by id through `$`.
- The engine is instance-based: `MuseEngine.create({...})` (`engine-link.js:138`). It runs for every frame regardless of the NEW/LEGACY switch (`engOnFrame`, `engine-link.js:149`), so the New focus value always exists while data flows.
- `localStorage` keys in use: `muse2panel.look`, `muse2panel.device` (`core.js:43`, `engine-link.js:21`), `muse2panel.engine`, `muse2panel.focusmode`, `muse2panel.baselines` (all `focus/focus-switch.js:8`), `muse2panel.baselines.cyton` (`engine-link.js:211`), `muse2panel.cytonLink` (`engine-link.js:50-51,70`, `engine-ui.js:112`), `muse2panel.cytonIp` (`engine-ui.js:108,147`), `muse2panel.motcal` (`panel/motion.js:18`), `muse2panel.arousalbase` (`stress.js:238`), `museengine.profiles.v1` (`engine/profiles.js:17`).
- The profile store (`engine/profiles.js`) loads the whole blob once into `P.data` and `P.save()` writes the whole blob. Two instances would overwrite each other. `engine/identity.js:37` makes the first-ever session the owner ("Julian").
- Muse reconnect picks the first known device whose name matches `/muse/i` (`panel/ble.js:51`). Two slots would both pick the same headband.
- Cyton: one helper on `ws://127.0.0.1:8766` (`engine-link.js:50`); `CytonSerial.knownPort()` returns the first allowed FTDI port (`adapters/cyton-serial.js:294-296`).
- Games get `ctx` from `GameMenu.attach` in `panel/gamelink.js:19-26`: `stage`, `connected`, `focusReady`, `stressLive`, `focus()`, `stress()`, `metrics()`, `events()`, `engine`, `device`, `sensors()`, `status()`.
- `game/menu.js` registers `defuse`, `mariokart-js` (scripts `game/mkds.js`, `game/mkds-render.js`), `mariokart-py` (external), `stacker` (external). `menu.js:102-103` has the Legacy branch that asks for "Auto Set Baselines".
- `game/mkds.js` (523 lines): pure JS, fixed `DT = 1/60`, seeded `rng`, 8 racers, flat 2D Figure-8, `createRace({seed})`, singular `g.player` (`mkds.js:154`), `g.setFocus(pct, instant)` with `mTarget = 0.5 + pct/100` (`mkds.js:129-134`), rubber band `clamp(1 - gap/6000, 0.92, 1.07)` against `g.player` (`mkds.js:372-375`), mini-turbo charge times `MT1 = 0.55, MT2 = 1.3, MT3 = 2.1` s (`mkds.js:15`).
- `game/mkds-render.js` (515 lines): Mode-7 at 320x240. `open(host)` at line 208; `host.focus()` is read at lines 251 and 296 (this returns whichever engine the switch selects, so New focus is **not** guaranteed today); `host.metrics`/`host.events` are stored and unused (line 212). Exposes `window.MKDSUI = { open, close, isOpen }`.
- `panel/validation.js:88,117-120` opens and closes the game through `MKDSUI`.
- Tests: `node tools/run_all_tests.js` runs **38** test files and all pass today (the brief said 37). `node tools/browser_smoke.js` drives headless Chrome with `file://` URLs, `--allow-file-access-from-files`, `--virtual-time-budget`, and reads results from `--dump-dom` (`#engSelfTest`, `#validationSelfTest`) or `--screenshot`. There is no puppeteer and no `package.json`.
- **The Windows launchers open the panel as a `file://` page, not localhost.** `Open Muse Panel.bat` runs `msedge --user-data-dir="%LOCALAPPDATA%\MusePanelProfile" --enable-experimental-web-platform-features --enable-features=WebBluetoothNewPermissionsBackend --window-size=1600,930 --app="file:///%~dp0muse-panel.html"`. `Open Cyton Panel.bat` ends with the same line plus `?device=cyton`. Only the Mac launcher serves `http://localhost:8077`.

### 1.2 Browser experiments (headless Chrome on this machine)

| Question | Result |
|---|---|
| `file://` parent reading an iframe of another `file://` page, no flag | Blocked. Origin is `"null"`; `SecurityError: Blocked a frame with origin "null" from accessing a cross-origin frame`. |
| Same, with `--allow-file-access-from-files` | Works. Origin is `file://` for parent and child; the parent calls functions on `iframe.contentWindow`. |
| Child iframe (flag on, **no `allow` attribute**) | `navigator.bluetooth`, `navigator.serial`, `navigator.locks` exist; `document.featurePolicy.allowsFeature("bluetooth" / "serial" / "gamepad")` are all `true`; `localStorage` is shared with the parent and the sibling. |
| Child iframe with `allow="bluetooth; serial; gamepad"` (flag on) | `allowsFeature` is **false** for all three. On `file://` the `allow` attribute removes the permission. |
| ES modules on `file://` (`import()` of a `.mjs` that imports a `.js` and a bare name through an import map) | Fails without the flag; **works with the flag**. |
| `localStorage` written without the flag, read with the flag, same profile | Same data. Adding the flag does not lose stored profiles or baselines. |
| WebGL2, `navigator.getGamepads`, `documentPictureInPicture` in the top frame | Present. |

Not testable here: the Bluetooth device chooser from a child frame, two live GATT connections, real gamepads. Treat as unverified and say so.

### 1.3 Mario Kart World (Switch 2). Source: Super Mario Wiki

Cite these pages in code comments and in `game/README.md`.

- **24 racers** per race. <https://www.mariowiki.com/Mario_Kart_World>
- **Main roster, exactly 24**: Mario, Luigi, Peach, Daisy, Yoshi, Toad, Toadette, Koopa Troopa, Bowser, Bowser Jr., Wario, Waluigi, Pauline, Rosalina, Baby Mario, Baby Luigi, Baby Peach, Baby Daisy, Baby Rosalina, Shy Guy, Lakitu, King Boo, Birdo, Donkey Kong. (Same page.) This is the 24-racer grid. The 8 racers of the current game are all in it.
- **Item Box items (27)**: Coin, Green Shell, Triple Green Shells, Red Shell, Triple Red Shells, Spiny Shell, Banana, Triple Bananas, Dash Mushroom, Triple Dash Mushrooms, Golden Dash Mushroom, Mega Mushroom, Feather, Fire Flower, Ice Flower, Boomerang Flower, Super Star, Super Horn, Lightning, Hammer, Blooper, Bob-omb, Bullet Bill, Boo, Coin Shell, ? Block, Kamek. (Same page.) Effects as described there: Coin = two coins and a small boost; Fire/Ice Flower = up to eight balls; Boomerang = up to three throws; Hammer = bursts of five that stay on the track; Coin Shell = leaves a coin trail, ends in a ring of eight coins; ? Block = coins for the holder, extra coins scatter behind; Kamek = turns racers ahead into an enemy for a while; Feather = spin jump, can reach walls; Lightning = racers ahead drop items, shrink, slow; Boo = steals an item from a racer ahead, invisibility; Mega Mushroom = bigger, flattens racers.
- **Item rules stated on the wiki**: Bob-ombs and Triple Bananas cannot be obtained in 1st place; 1st can hold a ? Block and a Coin.
- **Item odds: not public.** `https://www.mariowiki.com/Mario_Kart_World_item_probability_distributions` returns 404, and the update history only says odds were "adjusted" in 1.2.0, 1.6.0, 1.7.0 and 1.8.0 without numbers. The table in 7.6 is therefore an **approximation**. The brief's "v1.7.0 early-race item behaviour" is **not documented**; the early-race rule in 7.6 is an approximation.
- **Coins**: the limit is 20 in a race ("coin limit has also been increased from 10 to 20"); more coins raise top speed. <https://www.mariowiki.com/Coin>. The speed per coin and the coins lost when hit are not stated: approximations in 7.4.
- **Mini-Turbo**: three levels (Mini-Turbo, Super, Ultra); sparks change colour up to three times; the Ultra level shows **rainbow** sparks, not purple. No charge times or durations are published for this game. <https://www.mariowiki.com/Mini-Turbo>. The same page lists Mario Kart 8 Deluxe boost durations of 0.621 s, 1.674 s and 2.633 s; use those as the **approximation**. (The brief said blue, orange, purple; the third stage is rainbow.)
- **Charge Jump**: hold the drift button while driving straight; three charge levels with sparks blue, yellow, rainbow; the kart is slowed and steers poorly while charging; longer charge gives a longer boost on landing; from it you can start a wall ride or a rail ride. No timings published. <https://www.mariowiki.com/Charge_Jump>
- **Rail Ride**: starts on touching a rail by driving onto it, falling on it or Charge Jumping onto it; builds a Mini-Turbo that grows the longer you grind. <https://www.mariowiki.com/Rail_Ride>
- **Wall Ride**: a Jump Boost or Charge Jump while facing a wall; lasts "a short time"; without a trick you fall; a trick moves you to another wall or back to the track; reaching the top of a thin wall becomes a rail ride. <https://www.mariowiki.com/Wall_Ride>
- **Knockout Tour**: 24 racers, six checkpoints, the last four places are eliminated at each checkpoint; the first five sections are one continuous path; the last four racers race one lap of the final course. So the field is 24, 20, 16, 12, 8, 4, then the finish. <https://www.mariowiki.com/Mario_Kart_World>
- **Cups**: eight Grand Prix cups; races can run along the roads between courses.
- **Versions** (<https://www.mariowiki.com/Mario_Kart_World_update_history>): 1.6.0 on 2026-03-30 (Bob-omb Blast, item odds, invincibility after a hit scales with weight); 1.6.1 on 2026-04-09; 1.7.0 on 2026-06-30 (Drill and Boomerang rallies, acceleration tuning, item rate adjusted); **1.8.0 on 2026-09-09** is the latest (Propeller and Turnip rallies, ten Super Mario Kart courses, shells and flower projectiles bounce off walls less, Blooper ink slipperiness adjusted, item odds adjusted). Target 1.8.0.
- **Not verified by Fable**: the Grand Prix point table. Check the Mario Kart World page; if it is not there, use the approximation in 7.7 and label it.

---

## 2. Architecture of the split

### 2.1 Decided: a shell page hosting one or two instances of the existing panel

- New page **`muse-shell.html`**. In the Clean look the user always runs the shell. The shell holds one `<iframe>` per player; each iframe is the existing `muse-panel.html` in **embedded mode**.
- Because each player's panel is its own document, each has its own `S`, `BANDS`, `PL`, `focus`, `MOT`, `engState`, `EngineOut`, engine, recorder and reconnect logic. "Every element is split" is true by construction.
- The shell and its iframes are same-origin, so the shell calls each child directly through `iframe.contentWindow.PanelBridge`. No `postMessage`.
- Games run in the **shell**, in a full-window overlay, so they can read both players.

### 2.2 Rejected alternative (one line)

Refactoring `panel/*.js` globals into per-player objects: it touches about 2,000 lines of tightly coupled code shared with Cosmic and Neon, with high regression risk, for no user-visible gain over iframes.

### 2.3 The `file://` problem and its decided answer

The shell cannot reach its iframes on plain `file://` (1.2). Decided:

1. Add `--allow-file-access-from-files` to the `msedge` line of **both** `Open Muse Panel.bat` and `Open Cyton Panel.bat`. Nothing else in those lines changes. The Mac launcher already uses localhost and needs no change. Reason for the flag over a localhost server on Windows: a new origin would orphan Julian's stored profiles, baselines and Bluetooth permission and would need Python running; the flag keeps the same storage (tested).
2. Put **no `allow` attribute** on the iframes (it removes Bluetooth and Serial on `file://`, tested). Use `allowfullscreen` only if needed; fullscreen is requested by the shell anyway.
3. **Self-check and fallback.** After the first iframe loads, the shell does `try { frame.contentWindow.PanelBridge.version } catch (e) { ... }`. On a `SecurityError`, or if `PanelBridge` is missing after 4 s, the shell runs `location.replace("muse-panel.html?noshell=1&" + originalQuery)`. That is today's direct Clean panel, which then shows one toast: "Two-player mode needs the launcher: close this window and start Open Muse Panel.bat." So a double-clicked `muse-panel.html` keeps working as a single panel.
4. Document in `README.md` that all windows of that Edge profile must be closed once for the new flag to take effect, and that the flag lets pages in that dedicated profile read local files (the profile only ever opens the panel).

### 2.4 When the shell is used

Edit the inline script at `muse-panel.html:7` (keep it tiny, no new top-level names except the one below):

- Read `look` as today. Read `embed = params.get("embed") === "1"`, `slot = params.get("slot") === "2" ? 2 : 1`.
- If `embed`: force `dataset.look = "clean"`, set `dataset.embed = "1"` and `dataset.slot = String(slot)`.
- Else if `look === "clean"` and none of `noshell=1`, `validate=1`, `selftest=1` is present: set `window.PANEL_REDIRECTING = true` and `location.replace("muse-shell.html" + location.search)`.
- `panel/main.js:13`: the `DOMContentLoaded` auto-connect (`engConnect(false)`) must not run when `window.PANEL_REDIRECTING` is true (one guard), so the page being replaced never touches the headband.
- `panel/ui.js` `setLook(l)`: if the new look or the current look is `clean` and they differ, store `muse2panel.look` and reload: to `muse-shell.html` when going to Clean, to `muse-panel.html?look=<l>` when leaving it. Keep the other query parameters. Cosmic to Neon and back stays instant as today. Give `#lookSw` (and the shell's copy) the title: "Switching to or from Clean reloads the panel. The headband reconnects by itself." After such a reload show one info toast with the same text.

The shell passes these query parameters through to **both** children unchanged: `demo`, `drop`, `engine`, `view`, `simfs`, `script`, `cal`, `stress`. It passes `device`, `link`, `helper`, `wsport` to **slot 1 only**. It always adds `look=clean&embed=1&slot=N`.

### 2.5 Files to add

| File | Kind | Purpose |
|---|---|---|
| `muse-shell.html` | page | Shell: loads `panel/ui.css` tokens it needs, `panel/shell.css`, `game/bomb-logic.js`, `game/bomb.js`, `game/menu.js`, `panel/slot-store.js`, `panel/slot-status.js`, `panel/shell-layout.js`, `panel/shell.js`. |
| `panel/shell.js` | classic script, one IIFE, exports `window.PanelShell` | Iframes, layout, Add/Remove Player 2, registry, game `ctx`, dropout supervisor, shell self-test. |
| `panel/shell.css` | css | Shell bar, halves, badges, pause overlay. |
| `panel/shell-layout.js` | UMD, pure | Layout math (2.9). Test: `panel/shell-layout.test.js`. |
| `panel/slot-store.js` | UMD, pure + tiny DOM-free helpers | `slotKey`, `pickKnownMuse` (2.7, 2.8). Loaded **before** `panel/core.js` in `muse-panel.html`. Test: `panel/slot-store.test.js`. |
| `panel/slot-status.js` | UMD, pure | Status state machine (2.6). Test: `panel/slot-status.test.js`. |
| `panel/bridge.js` | classic script, top-level names start with `pb` or `PanelBridge` | Defines `window.PanelBridge`. Loaded **last** in `muse-panel.html` (after `panel/validation.js`). |
| `panel/split.css` | css | The portrait arrangement of the Clean panel (2.9), all rules under `html[data-look="clean"][data-arr="portrait"]`, and the embed-mode hide rules. Linked from `muse-panel.html`. |
| `engine/profiles-sync.test.js` | Node test | Two store instances on one fake storage (2.10). |

Files to change: `muse-panel.html`, `panel/main.js`, `panel/core.js`, `panel/ui.js`, `panel/ble.js`, `panel/engine-link.js`, `panel/engine-ui.js`, `panel/engine-rec.js`, `panel/recording.js`, `panel/gamelink.js`, `panel/focus.js`, `panel/motion.js`, `focus/focus-switch.js`, `stress.js` (one storage key), `engine/profiles.js`, `engine/identity.js`, `engine/pipeline.js` (pass two options through), `game/menu.js`, both `.bat` launchers, `tools/browser_smoke.js`, `tools/run_all_tests.js`.

Top-level name rule: the panel stays classic scripts in one global scope. New top-level names in panel files must start with `pb`, `slot`/`SLOT`, `EMBED`, or live inside an IIFE. Check with a grep that no new name collides.

### 2.6 `window.PanelBridge` (every panel instance defines it, embedded or not)

```js
PanelBridge = {
  version: 1,
  slot: 1 | 2,
  embedded: boolean,
  color: "#19c3d6" | "#e0409f",          // P1 cyan, P2 magenta
  heartbeat(): number,                    // a counter the child raises every 500 ms
  status(): "idle" | "connecting" | "live" | "dropped",
  onStatus(cb): () => void,               // cb(status, prevStatus); returns an unsubscribe function
  getCtx(): PlayerCtx,                    // below
  focusNew(): number | null,              // New-engine focus, ignores the NEW/LEGACY switch
  focusNewState(): { value, state, reason, conf } | null,
  events(): Event[],                      // drains this instance's game-event queue (engGameQ)
  deviceId(): string | null,              // BluetoothDevice.id while a Muse is held, else null
  deviceKind(): "muse" | "cyton",
  profileId(): string | null,             // identity's current profile id
  recording(): { active: boolean, name: string | null, t0: number | null },
  startRec(sharedSessionId?: string): boolean,
  stopRec(): void,
  disconnect(): void,                     // same as the Disconnect button
  setArrangement("landscape" | "portrait", split: boolean): void,   // sets data-arr and data-split on <html>, then fit()
  test: { drop(on: boolean): void, setDemo(o: {alpha?, beta?, gamma?, hr?, move?}): void }   // demo mode only
}

PlayerCtx = {
  slot, color, label(),                   // label: "Player 1" or the identified profile label
  connected, focusReady, stressLive,      // booleans, as panel/gamelink.js computes them today
  focus(), stress(), metrics(), events(), sensors(), status(),   // exactly today's ctx members
  focusNew(), focusNewState(), link(),    // link() = PanelBridge.status()
  engine, device
}
```

- `focusNew()`: `S.connected && EngineOut && ["live","held","learning"].includes(EngineOut.focus.state) ? EngineOut.focus.value : null`.
- **Status state machine** (`panel/slot-status.js`, pure: `slotStatus({connected, connecting, everConnected, userDisconnected, msSinceData})`):
  - `idle`: never connected, or the user pressed Disconnect.
  - `connecting`: `connecting` and not `everConnected`.
  - `live`: `connected` and `msSinceData < 2000`.
  - `dropped`: `everConnected`, not `userDisconnected`, and not `live`. This includes "Lost signal, retrying".
  `msSinceData` comes from `engState.lastFrameWall`. The bridge polls every 250 ms and calls `onStatus` listeners on change.
- `test.drop(true)` in demo mode runs the same code path as a Bluetooth drop (`onDrop()` in `panel/ble.js`) and blocks the retry from succeeding until `test.drop(false)`.
- Refactor `panel/gamelink.js` so the `ctx` object it gives `GameMenu.attach` is built by one function shared with `PanelBridge.getCtx()`. In the non-embedded panel (Cosmic, Neon, `noshell`) the `ctx` becomes today's object **plus** `players: [thatSameCtx]`, `focusNew`, `focusNewState`, `link`. That is how the new Mario Kart runs single-player there.

### 2.7 Per-slot storage

`panel/slot-store.js` defines `SLOT`, `EMBED` and `slotKey(key, slot)`:

- Slot 1 returns the key unchanged. Slot 2 returns `key + ".p2"`.
- Reason for not using `.p1` (the brief's default): Player 1 keeps Julian's existing baselines and settings with no migration, and Player 1 stays exactly as today.

Wrap every read and write of these keys with `slotKey`: `muse2panel.device`, `muse2panel.engine`, `muse2panel.focusmode`, `muse2panel.baselines`, `muse2panel.baselines.cyton`, `muse2panel.cytonLink`, `muse2panel.cytonIp`, `muse2panel.motcal`, `muse2panel.arousalbase`, and the new `muse2panel.museId`.

Shared, never suffixed: `muse2panel.look`, `museengine.profiles.v1`, and the new `muse2panel.p2` (`"1"` while Player 2 exists; the shell restores the split on the next start and Player 2 reconnects its remembered headband silently).

Node test: `slotKey` for both slots and every key above; a guard test that greps `panel/`, `focus/focus-switch.js`, `stress.js` for `localStorage.(get|set)Item("muse2panel.` literals other than `look` and `p2` and fails if one is not wrapped.

### 2.8 Devices: no two slots on one headband

**Muse** (`panel/ble.js`):

- On a successful connect, store `dev.id` in `slotKey("muse2panel.museId")`.
- `pickKnownMuse(known, preferId, excludeIds, slot)` (pure, in `slot-store.js`, tested): if `preferId` is among `known` and not excluded, return it; else for slot 1 return the first Muse not in `excludeIds`; for slot 2 return `null` (Player 2's headband must be chosen once with a click).
- `excludeIds` = the other slot's live `deviceId()` and its stored `museId`, read through `parent.PanelShell.otherSlot(SLOT)` when embedded; empty otherwise.
- After `requestDevice`, if the chosen `dev.id` is excluded: do not connect, toast "That headband is already Player N. Choose the other Muse.", set status "Press Connect".
- The chooser runs inside the child's own Connect click, so the user gesture is in the child frame. This is the primary path. **Fallback if the chooser will not open from the child** (not testable here): the child calls `parent.navigator.bluetooth.requestDevice(...)` in the same click handler (activation in a frame also activates its ancestors) and uses the returned device object directly; same-origin frames can share it. Implement the primary path, wrap it so a `SecurityError` or `NotAllowedError` thrown synchronously by the child's call falls through to the parent call, and list both as unverified on real hardware.

**Cyton**: both slots keep their own `#devSel` switch. Allowed: Muse+Muse, Muse+Cyton, Cyton+Muse. **Not allowed: two real Cytons** (one helper port 8766; `knownPort()` cannot tell two dongles apart). The shell registry `PanelShell.claim("cyton", slot)` / `release` enforces it: the other slot's CYTON button is disabled with the title "The Cyton is Player N". The simulator (`?demo=1`) is exempt so tests can run Cyton+Cyton.

**External HTTP game link** (`127.0.0.1:8765`): slot 1 sends exactly as today. In slot 2 `sendGame()` returns at once and `#gameLink` is hidden. Document it in `panel/README.md` and `game-py/README.md`.

### 2.9 Layout

**The problem.** Two 16:9 panels side by side in a 16:9 window would each scale to 0.5: half the screen empty and 9.5 px labels drawn at under 5 px. So a split half uses a **portrait arrangement** of the same elements.

- `fit()` in `panel/ui.js` reads the stage size from the arrangement: landscape `1672 x 941` (today), portrait **`900 x 970`**. `k = min(innerWidth / W, innerHeight / H)`; keep the Clean "card fills the window" stretch. `prep()` already draws canvases from `clientWidth` and `S.k`, so canvases follow CSS sizes.
- `panel/split.css` re-places every group for `html[data-look="clean"][data-arr="portrait"]` on a 900 x 970 stage. Regions (logical px; tune inside them, keep the order):

| Region | y range | Contents, left to right |
|---|---|---|
| A | 0 to 64 | Player badge ("P1" cyan / "P2" magenta, 44 px circle), status pill (`#gPill`), device switch (`#devSel`), "Remove Muse 2" (slot 2 only, top right) |
| B | 64 to 124 | Battery (`#gBat`), sensor tiles or Cyton strip (`#gSens`), rate line |
| C | 124 to 560 | Five band rows, 84 px each plus gaps: label and RMS (150), waveform (430), strength slider and mute (280) |
| D | 560 to 700 | Session box with timer, readings, legend (210); heart-rate box (330); Band view / Raw view buttons and the engine card docked here (330) |
| E | 700 to 825 | Focus card with NEW/LEGACY and FOCUS/STRESS (300); meter number and bar (360); profile panel or baselines button (220) |
| F | 825 to 955 | Connect, Disconnect, Start recording, Stop recording (4 x 210) |

  The raw view (`#rawov`, and the Cyton `#cyRaw` grid) covers region C, scaled with a CSS transform to fit 880 px wide. Minimum font size in the portrait arrangement is **11 px logical**: raise any smaller Clean font to 11 px in `split.css`.
- **Embed-mode hides** (in `split.css`): when `data-split="1"`: `#cBrand`, `#cUW`, `#lookSw`, `#btnFull`, `#btnMario`, `#btnFloat`, `#btnAddP2`. When `data-embed="1"` and slot 2: `#gameLink`.
- **Solo (one player).** One iframe fills the window in the landscape arrangement, `data-split` unset. The child draws all its own chrome, so it looks identical to today's Clean panel, plus one new Clean-only button `#btnAddP2` "+ Add second Muse" (create it in `panel/bridge.js`, embedded slot 1 only). Place it in the right column under GAMES, same style as the other small buttons; if that overlaps anything at 1366x768, move it next to `#devSel`. In solo mode these child buttons call the shell: `#btnMario` → `parent.PanelShell.openGames()`, `#btnFull` → `parent.PanelShell.toggleFullscreen()`, `#lookSw` → `parent.PanelShell.setLook(l)`, `#btnAddP2` → `parent.PanelShell.addP2()`. `#btnFloat` uses `parent.documentPictureInPicture` (the API is top-level only).
- **Split (two players).** The shell shows a 44 px bar: brand mark and "MUSE 2" left; then GAMES, RECORD BOTH, FULLSCREEN, the Look switch. Below it, two halves. Float focus is not offered in split mode (one picture-in-picture window per page); say so in `panel/README.md`.
- **`panel/shell-layout.js`** (pure): `shellLayout(W, H, players, barH = 44)` returns `{ mode: "solo" | "side" | "stack", arr: "landscape" | "portrait", rects: [{x, y, w, h}], k, tooSmall }`.
  - Solo: one rect, the full window, `landscape`, no bar.
  - Two players: compute `k` for four candidates, {side, stack} x {landscape, portrait}, where the readable size is `k * 9.5` for landscape and `k * 11` for portrait. Choose the candidate with the largest readable size; on a tie prefer side then portrait. At 1672x941 this gives side + portrait (`k` about 0.92). In a tall window it gives stack.
  - `tooSmall` is true when the readable size is under 7.5 px (about 1280x720 side by side). The shell then shows a thin banner "Window is small for two players: enlarge it or press Fullscreen." and still renders.
  - Tests: the cases 1672x941x1, 1672x941x2, 1366x768x2, 1280x720x2, 800x1200x2, 1920x1080x2; rects never overlap, cover the area under the bar, and `k` matches the formula.
- The shell applies the layout on load, on `resize`, on `fullscreenchange` and on add/remove, and calls each child's `setArrangement`. Children refit on their own `resize`.
- **Accessibility.** Each iframe has `title` and `aria-label` "Player 1" / "Player 2"; DOM order is bar, Player 1, Player 2, so Tab order follows. The badge has text, not colour alone.

### 2.10 Profile store: shared, never last-write-wins

The two panels and the shell share one main thread (same-origin frames of one page), and `localStorage` is synchronous. So a synchronous read-modify-write cannot interleave. Decided rule (chosen over `navigator.locks` because the store's API is synchronous and its callers in `engine/identity.js` are too):

- In `engine/profiles.js` add `P.reload()` (re-read storage into `P.data`) and route **every mutating method** (`ensureOwner`, `newGuest`, `nextSessionId`, `rename`, `commitSession`, `relabelSession`, `confirmSession`, `merge`, `remove`, `importJSON`) through `mutate(fn)`: `reload()`, apply `fn` to the fresh data, `save()`. `nextSessionId` and `newGuest` therefore save the raised counter before returning, so ids are unique across instances.
- `create()` accepts `o.onExternalChange`; `panel/engine-link.js` wires `addEventListener("storage", e => { if (e.key === KEY) engStore.reload(); })` (the event fires in the sibling frame).
- Audit `engine/identity.js` and `engine/pipeline.js` for references into store objects kept across calls; read through the store each time instead (line 93 reads `store.data.ownerId` at use time, which is fine after a reload).
- Behaviour with a single instance must be unchanged: `engine/profiles.test.js` and `engine/identity.test.js` stay green without edits to their expectations.
- **New engine options**, passed from `engine-link.js` through `MuseEngine.create` to identity, defaults keep today's behaviour:
  - `firstOwner` (default `true`; slot 2 passes `false`): when false, a first-ever store does not auto-claim the owner profile; the session starts as an unidentified guest.
  - `excludeProfile` (default `null`; embedded panels pass `() => parent.PanelShell.otherSlot(SLOT).profileId`): identity never auto-assigns that profile, and `relabel` to it returns false with the toast "That profile is Player N right now."
- Limit to document: two separate panel **windows** writing at the same instant are a different process; that case is not supported.
- **Test `engine/profiles-sync.test.js`**: one fake storage object, two `Profiles.create` instances. Interleave on A and B: `nextSessionId` x50 each (100 unique ids), `newGuest` x5 each (10 distinct guests, counter 10), `commitSession` of 20 different summaries each (all 40 present), a `rename` on A followed by a commit on B (rename survives), a relabel on A of a session committed by B.

### 2.11 Recording

- Embedded panels put the slot in file names: `Muse2_recording_P1_<stamp>` / `..._P2_...` (`panel/recording.js:24`), `Muse2_recording_P2_<stamp>_eeg.csv` and its three siblings (`panel/engine-rec.js:32`). Non-embedded names are unchanged.
- Each half records on its own with its own buttons. The v2 recorder's four staggered downloads do not collide because names differ.
- Shell bar **RECORD BOTH** (split mode): one click calls `startRec(sharedId)` on both bridges in the same tick, `sharedId = "S" + stamp(now)`; a second click stops both. The id goes into `_meta.json` as `sharedSession` and into the Muse summary text as one line "Shared session: <id>". CSV columns are unchanged.
- `tools/replay.js` and `tools/autotune.py` take paths, so the new names need no change there; confirm with their tests.

### 2.12 Lifecycle and dropout

- **Add Player 2**: creates iframe 2, sets `muse2panel.p2`, relayouts. Player 1's iframe is never reloaded. The split happens at once; Player 2's half opens with the status "Press Connect" and its Connect button pulsing, and that button runs the same connect flow as Player 1's (Bluetooth chooser for a Muse, the Connect page for a Cyton). A remembered Player 2 headband reconnects without a click. In demo mode Player 2 starts streaming simulated data by itself with different defaults (`demoAlpha 18`, `demoBeta 22`, `demoHr 84`) so the two focus values differ.
- **Remove Muse 2** (button in Player 2's region A, calls `parent.PanelShell.removeP2()`): calls `disconnect()` on bridge 2, removes the iframe, clears `muse2panel.p2`, relayouts to solo. Player 1 keeps streaming. If Player 2 is recording, the recording is stopped and saved first.
- **During a game** `addP2`/`removeP2` are disabled (the buttons are greyed with the title "Close the game first").
- **Child crash**: the shell reads `heartbeat()` every second. If the call throws, or the counter has not moved for 5 s while `document.visibilityState === "visible"`, the slot is shown as dropped with a "Reload Player N" button that resets that iframe's `src`.
- **Dropout prompt**: when a slot's status is `dropped`, the shell shows a strip in that half: "Player N: signal lost, reconnecting…" (the child keeps its own retry loop). If a game is open, the shell pauses it (section 5.4).
- **Unload**: each child already ends its engine session on `beforeunload`; the shell adds nothing.

---

## 3. Tests for the split (required)

**Node** (add to `tools/run_all_tests.js`): `panel/slot-store.test.js`, `panel/slot-status.test.js`, `panel/shell-layout.test.js`, `engine/profiles-sync.test.js`. `slot-status` covers every transition including drop while recording and user disconnect.

**Browser smoke** (`tools/browser_smoke.js`). The tool cannot click, so the shell gets a scripted self-test in the existing style: `muse-shell.html?demo=1&shelltest=<name>` runs a scenario and writes JSON into `<pre id="shellSelfTest">`, which the tool reads with `--dump-dom`. Scenarios:

- `solo`: after 8 s, one iframe, `PanelBridge.status() === "live"`, `focusNewState()` not null, no page errors in shell or child.
- `split`: add Player 2; after 20 s assert two iframes, both `live`, two distinct `EngineOut` objects, the two `focusNew()` series differ (correlation below 0.9 over the window or different means), `otherSlot` ids differ, no overlapping elements inside either half (compare `getBoundingClientRect` of the region containers), and the smallest rendered font (`computed font-size * k` over visible text elements) is at least 9 px at 1672x941.
- `remove`: split, then remove Player 2; assert one iframe, Player 1's frame counter kept rising across the removal, Player 1's `engState.frames` never reset.
- `drop`: split, `bridge2.test.drop(true)`; assert status 2 becomes `dropped` within 3 s, the reconnect strip is shown in half 2, Player 1 stays `live`; then `drop(false)` and status 2 returns to `live`.
- `fallback`: load `muse-shell.html` **without** `--allow-file-access-from-files` and assert the page ends at `muse-panel.html?noshell=1` showing the launcher toast.

Screenshots of the split state at **1672x941, 1280x720 and 800x1200** (`.tmp/shots/shell_split_<size>.png`) and of solo at 1366x768. **Open each screenshot and look at it**; fix overlaps or unreadable text before calling the phase done. Also keep the existing smoke cases passing; the Clean-look screenshot cases now land on the shell, which is intended.

`node tools/run_all_tests.js` stays green after every phase.

---

## 4. Mario Kart uses the New focus (single-player too)

- The game reads focus only through `players[i].focusNew()`. It never calls `focus()`.
- If `focusNew()` is `null` (engine `stale` or `unavailable`), the game holds that player's last multiplier and shows the existing warning text in that player's viewport: "No live focus reading right now: holding the last speed multiplier until the signal returns."
- Mapping unchanged: `multiplier = 0.5 + focus/100` (0.5x to 1.5x) on the human's top speed and acceleration only, eased over about one second with the same easing as `mkds.js`; boosts unscaled; NPCs unscaled.
- `game/menu.js`: remove the Legacy branch of `needs` for Mario Kart. New gate: every connected player has `focusNewState()` in `live`, `held` or `learning`. Messages: 1 player, "Focus is live." or "Connect the headband first."; 2 players, "Both players are live." or "Player N: connect the headband first." No mention of Auto Set Baselines.
- The game's host object exposes `metrics()` and `events()` per player (`players[i].metrics`, `players[i].events`). Decided: no gameplay from them in this task; they are plumbing. Say so in the README.
- Each viewport's HUD shows that player's focus number, bar and multiplier.
- `panel/validation.js` opens and closes the game through the new `window.MKWUI` (section 6.1) with `players: [ctx]`.

---

## 5. Game plumbing shared by all games

### 5.1 `ctx` in the shell

`PanelShell` builds, on every call: `ctx = Object.assign({}, ctxP1, { players: [ctxP1, ctxP2?], stage: shellGameStage, paused: () => boolean, onPause(cb), onResume(cb) })`. Top-level fields mirror Player 1, so Defuse and any older game run unchanged on Player 1. `shellGameStage` is a full-window `div` owned by the shell (`position: fixed; inset: 0; z-index` above the halves). Update the `ctx` documentation comment at the top of `game/menu.js`.

### 5.2 Menu entries

- `mariokart-js` keeps its id; title becomes "Mario Kart"; blurb: "24 racers. Your focus sets your speed (0.5x to 1.5x). Two connected players race in split screen." Its `launch` passes `players`, and the game decides 1 or 2 humans from `players.filter(p => p.link() !== "idle").length`.
- `mariokart-py` title becomes "Mario Kart (Python, legacy)"; blurb adds "DS-style, single-player, not updated."

### 5.3 Controls

| | Player 1 | Player 2 |
|---|---|---|
| Steer | A / D | Left / Right |
| Accelerate | W | Up |
| Brake, reverse | S | Down |
| Drift / hop / charge jump / trick | Left Shift | Right Shift |
| Item (hold brake to throw behind) | Space | Enter |
| Look behind | Q | `/` |

- Use `event.code` (`ShiftLeft`, `ShiftRight`, `KeyW`, ...). With one human, both columns drive Player 1 and Z / X also work as drift / item, as today.
- Esc opens the pause menu. Results and menus use on-screen buttons plus R (rematch); Enter is never a menu key in 2-player mode.
- **Gamepad API** (standard mapping), polled once per frame in the shell: left stick X or D-pad = steer; A (0) or RT (7) = accelerate; B (1) or LT (6) = brake; RB (5) = drift button; LB (4) = item; X (2) = look behind; Start (9) = pause. Dead zone 0.18.
- Pad assignment, pure function `assignPads(padIndices, humans, overrides)` with a Node test: two pads, first is Player 1, second Player 2; one pad and two humans, the pad goes to Player 2 and Player 1 keeps WASD; one human, any pad drives Player 1. On the pre-race screen, pressing LB+RB together on a pad moves it to the other player.
- The pre-race screen shows the control map and each pad's owner, plus the line "If the keyboard drops keys when both players press several at once, use a gamepad." Real gamepads are unverified here; say so.

### 5.4 Pause on dropout

- The shell supervisor watches `onStatus` of every player in the running game. When one becomes `dropped`: `ctx.paused()` turns true, `onPause` callbacks fire, and the shell draws "Player N: signal lost, reconnecting… the game is paused for everyone." over the game.
- When all players are `live` again: a 3-2-1 countdown (chosen so nobody is surprised at speed), then `onResume`.
- A focus value that is merely `stale` (movement, blink) is **not** a dropout: no pause, the multiplier is held.
- Mario Kart stops stepping its sim while paused. Defuse gets a minimal pause: add a `paused` flag that freezes its timer and input; keep `game/bomb.test.js` green.

---

## 6. Mario Kart rebuild: structure and rendering

### 6.1 Code layout and loading

New folder `game/mkw/`. All new game code is **ES modules with the `.mjs` extension** (Node runs them with no `package.json`; Chrome loads them from `file://` with the launcher flag, tested).

```
game/mkw/
  main.mjs            entry: exports open(host), close(), isOpen(); sets window.MKWUI
  sim/                pure JS, zero imports from three or the DOM
    race.mjs  kart.mjs  physics.mjs  track.mjs  ai.mjs  items.mjs  modes.mjs  rng.mjs  input.mjs
  courses/            data only: figure8.mjs  coast.mjs  snow.mjs  world.mjs
  render/             renderer.mjs  camera.mjs  lighting.mjs  post.mjs  viewports.mjs  quality.mjs  fx.mjs
  models/             kit.mjs  materials.mjs  textures.mjs  characters/*.mjs  vehicles.mjs  items.mjs  scenery.mjs
  audio/              audio.mjs  music.mjs
  ui/                 hud.mjs  menus.mjs  results.mjs
  test/               *.test.mjs
vendor/three/         three.module.js (+ three.core.js if that release splits it), the addons actually used, LICENSE, VERSION.txt
```

- **three.js**: vendor the newest stable release at implementation time (`npm pack three`, copy only the files used). Record the version and each file's SHA-256 in `vendor/three/VERSION.txt`; keep the MIT `LICENSE`. No CDN at run time. The shell and `muse-panel.html` carry one import map: `{"imports": {"three": "./vendor/three/three.module.js", "three/addons/": "./vendor/three/addons/"}}`. If your tools cannot download it, stop and report; do not hand-write a renderer instead without saying so.
- `game/menu.js`: `GameMenu.register` gains an optional `module` field. `play()` does `const m = await import(g.module)` and calls `g.launch(ctx, done, m)`. Mario Kart registers `module: "./mkw/main.mjs"` (resolve relative to `menu.js` with `new URL(...)` built from `document.currentScript.src` captured at load). If the import fails (page opened without the launcher), show: "Mario Kart needs the launcher: start the panel with Open Muse Panel.bat."
- `host` passed to `open`: `{ stage, players: PlayerCtx[], paused, onPause, onResume, onClose }`.

### 6.2 Renderer

- WebGL2 through three.js, one canvas filling `host.stage`.
- **Split screen**: one canvas, two viewports with scissor, side by side (left Player 1, right Player 2), each with its own camera, culling pass and HUD layer. One shared world and one sim. One human: a single full viewport.
- **Chase camera** per player: spring arm; FOV rises with speed (60° to 78°) and kicks on boost; leans and swings out in drifts; look-behind while the key is held; pulls in when geometry is between camera and kart; tilts when airborne.
- **Look**: directional sun with cascaded shadow maps (2 cascades on Medium, 3 on High, a blob shadow only on Low); sky dome with procedural clouds; hemisphere ambient; rim light on characters; soft contact shadow under every kart; bloom on boosts and stars; speed lines on boost; ACES tone mapping; water with a planar or screen-space reflection on High and an environment-tinted fresnel below that. Materials are stylised PBR (albedo, roughness, normal) with every texture generated in code from canvas and noise, plus vertex colours.
- **Performance budget**: 60 fps for two viewports at 1080p total on an integrated-GPU Windows laptop. Use `InstancedMesh` for NPC karts, wheels and repeated scenery; 3 LODs for characters and karts; frustum and distance culling per viewport; quality presets High / Medium / Low that scale shadow resolution, render scale (1.0 / 0.85 / 0.7), draw distance and effects; automatic step down one preset when the 2-second average frame time exceeds 18 ms, never automatic step up during a race.
- **Measuring**: `?mkwbench=1` runs a fixed 20 s camera path on Figure-8 with 24 racers, for 1 and 2 viewports, at each preset, and writes `{renderer, preset, viewports, avgMs, p95Ms}` rows to `<pre id="mkwBench">` and to `console.log("MKWBENCH " + json)`. Record the `WEBGL_debug_renderer_info` string. Headless runs with `--disable-gpu` use software rendering and are **not** valid numbers; run with the real GPU (headed, or headless with `--use-angle=d3d11` and without `--disable-gpu`) and report which it was. Put the measured table in `game/README.md`. If the budget is missed, report the real numbers and what the auto-downshift settles on.

### 6.3 Models: all original, all procedural

Build `models/kit.mjs`: `lathe`, `extrude`, `loft`, `bevel`, subdivision-smoothed box and sphere, mirror, smooth normals, vertex-colour painting, a material library. Use it for everything.

- **Racers**: the 24 of 1.3. Each has a head with eyes and mouth, hair or cap or ears, body, hands, a signature outfit; rigid-part rigs animated in code. Animations: steer lean left/right, drift pose, jump/trick, boost, hit and spin-out, look back, item throw, start pose, win, lose. Build order if time runs short: the 8 current racers (Mario, Peach, Luigi, Yoshi, Toad, Donkey Kong, Wario, Bowser) at full detail first, then the other 16; a racer not yet at full detail uses a shared body with its own colours and head features, and the README lists which ones.
- **Vehicles**: a kart or bike per racer with body, engine, exhaust, steering wheel, bumpers; wheels with tread and rim that spin and steer; suspension squash on landing; a glider on glide ramps; drift sparks (blue, orange, rainbow), exhaust flames, tyre marks, dust / snow / splash by surface.
- **Items and objects**: rotating rainbow Item Box and Double Item Box; a model, animation and effect for each of the 27 items; coins; boost pads; jump pads; rails; ramps; finish line; start gate with countdown lights.
- **Scenery**, all instanced: road, kerbs, grass, sand, snow, water; trees, bushes, rocks, buildings, signs, crowds, flags, bridges, tunnels.
- **Audio** (`audio/`): WebAudio only. Original synthesized music (one theme per course plus menu and results), engine pitch by speed, drift, boost, each item, coin, countdown, crowd, short per-character voice-like blips. In split screen each human's own engine and item sounds are panned 60% toward their side with `StereoPannerNode`; world sounds are attenuated by distance to the nearer human.
- A test renders nothing: `test/models.test.mjs` builds every character, vehicle and item geometry in Node from the kit (the kit must not need WebGL to build geometry buffers) and asserts non-empty, finite positions and normals and a triangle budget per LOD (LOD0 character at most 6,000 triangles, kart at most 5,000, LOD2 at most 600 each).

---

## 7. Mario Kart rebuild: sim, courses, modes

### 7.1 Sim contract (`sim/`, pure, fixed step, seeded)

```js
createRace({ seed = 1234, players = 1,            // 1 | 2 humans
             course = "figure8",                  // course id or route id
             mode = "race",                       // "race" | "gp" | "knockout"
             racers = 24, laps,                   // laps default from the course
             humans = [{ char: "mario" }, { char: "luigi" }] })
// returns g:
g.DT === 1/60
g.state            // "countdown" | "racing" | "results"
g.t, g.frame
g.karts            // 24 entries
g.players          // the human karts, in player order
g.player           // alias of g.players[0]
g.setFocus(pct, instant = false, playerIndex = 0)   // null or NaN is ignored: holds the last value
g.step(inputs)     // one object (1 human) or an array per human:
                   // { steer: -1..1, accel, brake, drift, item, back, look } (booleans except steer)
g.events           // drained by the renderer: { type, kart, ... } for sound and effects
g.results          // filled at the end: per kart { place, time, points, eliminatedAt? }
g.hash()           // 32-bit hash of all kart states, for determinism tests
```

Units are metres and seconds. Base top speed at multiplier 1.0 is 30 m/s (**approximation**, 150cc feel); road 16 m wide by default; start grid 8 rows of 3 with the humans in the last row (Player 1 is 23rd, Player 2 is 24th), as the current game starts the player last.

### 7.2 Physics

- 3D position and velocity; ground following on slopes and banking; gravity, air time, landing with suspension events; kart to kart collisions with push-back scaled by weight; kart to wall collisions; surface types road, off-road (slow), boost pad, water (slow and splashes; deep water resets to the track), ice (low grip, on the snow course).
- **Layered ground.** Figure-8 crosses over itself on a bridge. Each kart tracks its own track sample index and searches a window around it (as `T.window` does in `mkds.js:361`), so the crossing resolves by continuity along the track, never by nearest point in plan view. Add a test that a kart on the bridge and a kart under it at the same x, z keep different heights and lap counters.
- **Drift and Mini-Turbo**: three stages. Charge thresholds 0.55 s, 1.3 s, 2.1 s (kept from the current game, approximation). Sparks blue, orange, rainbow. Boost durations 0.621 s, 1.674 s, 2.633 s (the Mario Kart 8 Deluxe values listed on the wiki, approximation for World).
- **Rocket start and burnout**: keep the current game's timing rule.
- **Jump Boost (trick)**: pressing the drift button within 0.2 s of leaving a ramp lip gives a boost on landing (0.6 s, approximation).
- **Charge Jump**: hold the drift button with |steer| under 0.15 for 0.4 s to start charging; top speed is capped at 80% and steering at 40% while charging; three levels at 0.4 s, 0.9 s, 1.5 s (sparks blue, yellow, rainbow); release to jump (apex 1.2 m / 1.8 m / 2.4 m) and get a landing boost of 0.4 s / 0.7 s / 1.0 s. All timings are approximations; the structure is from the wiki.
- **Rail Ride**: starts when a kart touches a rail from above (driven onto, fallen on, charge-jumped onto). The kart locks to the rail spline at its entry speed plus 5%; a Mini-Turbo charges at twice the drift rate; the drift button hops off sideways with a trick boost; the rail's end releases the charged Mini-Turbo.
- **Wall Ride**: a Jump Boost or Charge Jump that reaches a wall-ride surface while facing within 60° of it attaches the kart. It lasts up to 1.6 s (approximation for "a short time"), speed held; pressing the drift button tricks off toward the track or onto another wall within 10 m with a 0.6 s boost; without a trick the kart falls; reaching the top edge of a wall that carries a rail becomes a rail ride.
- **Coins**: cap 20 (wiki). Each coin adds top speed so that 20 coins equal the bonus 10 coins give in the current game (read the per-coin constant in `mkds.js` and halve it; approximation). A spin-out drops 3 coins, a bump from a heavier kart drops 1 (approximations).
- **Invincibility after a hit** grows with weight (1.6.0 note): 1.0 s for the lightest to 1.6 s for the heaviest (approximation).
- **Focus**: exactly the current rule, per human.

### 7.3 Courses and the track tool

Courses are data in `courses/*.mjs`, built by `sim/track.mjs`:

```js
{ id, name, type: "loop" | "link", laps, width: 16,
  ctrl: [{ p: [x, y, z], w?, bank? /*deg*/, surf? }],     // centripetal Catmull-Rom; closed when type is "loop"
  zones:   [{ from, to, lat0, lat1, kind }],              // kind: offroad | boost | water | ice | sand; from/to in metres along the track
  walls:   [{ from, to, side: -1 | 1, height, wallRide?: true, railTop?: true }],
  rails:   [{ pts: [[x, y, z], ...] }],
  ramps:   [{ s, lat, width, kind: "jump" | "glide" }],
  boostPads: [{ s, lat }], itemBoxes: [{ s, lats: [...], double?: true }], coins: [{ s, lat }],
  chargeSpots: [{ s, lat }],                              // a painted hint and a ledge that needs a charge jump
  checkpoints: [s, ...], start: { s, rows: 8, cols: 3 },
  aiLine: [{ s, lat, drift?: -1 | 1 }], scenery: [{ kind, s, lat, ... }], theme }
```

`courses/world.mjs` joins them: `{ courses, links: [{ id, from, to, ...track }], routes: { id: [ { course, laps } | { link } ... ] } }`. The three courses form a triangle with three connecting roads.

- **Tier 1 (required): Figure-8 Circuit.** Real bridge crossing (the upper road passes at least 7 m over the lower), elevation changes, banked turns, two jump ramps, one charge-jump ledge shortcut, one wall-ride section (a curved wall on the outside of a bend, at least 40 m), one rail section (at least 60 m, alongside the bridge), 3 laps, 24 racers.
- **Tier 2 (required): two more courses.** "Coast City": seaside boulevard and harbour, shallow water crossings, sand, a tunnel, city buildings. "Snow Peak": mountain climb and descent, snow and ice, a long glide ramp, rails over a ravine. Plus the three links (Figure-8 to Coast City, Coast City to Snow Peak, Snow Peak to Figure-8). These names and layouts are original; do not copy real course layouts.
- **Tier 3 (stretch): Free Roam** of the triangle with 20 hidden coins and 3 P-Switch-style timed missions. If not done, say so in the README.
- **Validation tests** (`test/track.test.mjs`) for every course, link and route: a loop closes within 0.5 m and its tangent within 2°; every link's ends meet their courses within 0.5 m; checkpoints are in increasing order and reachable; the 24 start positions do not overlap (at least 2.6 m apart) and are on the road; item boxes, coins, pads and ramps lie on the track; no ground slope above 35°; one AI kart alone finishes each course within a time bound (set the bound at 1.3 x the first measured time and keep it fixed); the minimap projection has no degenerate segments.

### 7.4 NPCs

Port the current AI: follow the racing line with look-ahead, drift on tight bends, use items with the current heuristics, same skill spread (0.965 to 1.0, extended over 22 NPCs), same rubber band formula and limits `clamp(1 - gap/6000 scaled to metres, 0.92, 1.07)`. With two humans each NPC rubber-bands against the **nearer human along the track**, so with one human the behaviour is the same as today and neither human is left racing alone. NPCs take the main line by default; an NPC with skill at or above 0.99 uses a rail or wall-ride line when the course marks one on its `aiLine`.

### 7.5 Items

All 27 items of 1.3, each with sim behaviour, events for effects, and a test. Notes: Triple items orbit and are used one at a time; Fire and Ice Flower give up to 8 shots within 8 s; Boomerang up to 3 throws; Hammer throws 5 that stay 6 s; Coin Shell travels the racing line dropping a coin every 6 m and ends in a ring of 8; ? Block gives 1 coin per press up to 5 and scatters 2 behind; Kamek transforms up to 4 racers ahead for 6 s (reduced top speed 10%, purely visual otherwise; approximation); Feather is a 3 m spin jump that dodges and can start a wall ride; Lightning shrinks racers ahead for 4 s; Bullet Bill auto-drives along the line. Per 1.8.0, shells and flower projectiles lose 40% of their speed on each wall bounce and die after 3 bounces (approximation of "bounce less often"). Durations not given by the wiki are approximations.

### 7.6 Item odds (**approximation**: no public table exists; see 1.3)

Weights by position group among 24. Normalise per group. In Knockout Tour, map the rank among the racers still in to 24 first: `rank24 = ceil(rank * 24 / alive)`.

| Item | 1st | 2-4 | 5-8 | 9-13 | 14-19 | 20-24 |
|---|---|---|---|---|---|---|
| Coin | 30 | 10 | 5 | 0 | 0 | 0 |
| ? Block | 12 | 6 | 3 | 0 | 0 | 0 |
| Banana | 22 | 10 | 5 | 2 | 0 | 0 |
| Triple Bananas | 0 | 6 | 4 | 2 | 0 | 0 |
| Green Shell | 18 | 12 | 7 | 3 | 0 | 0 |
| Triple Green Shells | 0 | 6 | 6 | 4 | 2 | 0 |
| Red Shell | 0 | 14 | 12 | 8 | 4 | 0 |
| Triple Red Shells | 0 | 0 | 6 | 8 | 6 | 2 |
| Coin Shell | 8 | 6 | 3 | 0 | 0 | 0 |
| Super Horn | 6 | 4 | 3 | 2 | 1 | 0 |
| Bob-omb | 0 | 5 | 6 | 5 | 3 | 0 |
| Fire Flower | 0 | 5 | 6 | 6 | 4 | 2 |
| Ice Flower | 0 | 4 | 5 | 5 | 4 | 2 |
| Boomerang Flower | 0 | 4 | 5 | 5 | 4 | 2 |
| Hammer | 0 | 4 | 5 | 5 | 4 | 2 |
| Feather | 4 | 4 | 4 | 3 | 2 | 0 |
| Dash Mushroom | 0 | 0 | 8 | 12 | 10 | 4 |
| Triple Dash Mushrooms | 0 | 0 | 3 | 10 | 16 | 18 |
| Golden Dash Mushroom | 0 | 0 | 0 | 4 | 10 | 18 |
| Mega Mushroom | 0 | 0 | 2 | 5 | 7 | 8 |
| Super Star | 0 | 0 | 0 | 3 | 8 | 14 |
| Blooper | 0 | 0 | 2 | 4 | 4 | 3 |
| Boo | 0 | 0 | 0 | 2 | 3 | 3 |
| Kamek | 0 | 0 | 0 | 1 | 2 | 3 |
| Spiny Shell | 0 | 0 | 0 | 1 | 2 | 2 |
| Lightning | 0 | 0 | 0 | 0 | 1 | 5 |
| Bullet Bill | 0 | 0 | 0 | 0 | 3 | 12 |

Each column sums to 100. Rules: no Bob-omb or Triple Bananas in 1st (wiki; the table already has 0). Approximations: no Spiny Shell, Lightning or Bullet Bill in the first 30 s of a race; at most one Spiny Shell in play; at most one Lightning per 30 s; a re-roll replaces a blocked item with a Dash Mushroom.

### 7.7 Modes

- **Race**: one course, its lap count, 24 racers.
- **Grand Prix** ("Focus Cup", 3 races): race 1 is Figure-8, 3 laps; race 2 starts on Figure-8's grid, drives the link to Coast City and then 2 laps there; race 3 drives the link to Snow Peak and 2 laps there. Points for 24 places: verify on the Mario Kart World wiki page; if absent use 15, 12, 10, 9, 9, 8, 8, 7, 7, 6, 6, 6, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1 and label it approximation. Cup standings after each race.
- **2-player split-screen race**: any course or the Grand Prix with two humans. The first human across the line wins the head-to-head; both are also placed among the 24. When the first human finishes, the other gets 30 s to finish, then is placed by distance.
- **Knockout Tour** ("Focus Rally"), required in single-player and supported in 2-player: one continuous route of six sections with a checkpoint gate at the end of each: Figure-8 (1 lap) / link / Coast City (1 lap) / link / Snow Peak (1 lap) / link back and one final lap of Figure-8. The last four are eliminated at each of the first five gates (24, 20, 16, 12, 8, 4); the four left race the final section. The HUD shows the cut line and "SAFE" or "DANGER". An eliminated kart leaves the track with an effect.
  - 2-player: an eliminated human's viewport turns into a spectator camera on **the other human** (they have someone to cheer for, and it needs no extra UI). If both are out, the rest of the rally is simulated at up to 600 steps per frame and results show.
- Out of scope unless you have spare capacity and say so: Battle, Time Trials, Rewind.

### 7.8 Menus, HUD, results

- **Pre-race**: mode, course, character per human (from the 24; defaults Mario and Luigi; NPCs take the rest), control map and pad owners, per-player focus readiness (green when `focusNewState()` is live, amber for held or learning, red otherwise; the START button is disabled while any is red), quality preset, and the disclaimer line "Unofficial fan project for private, non-commercial use. Mario Kart and its characters belong to Nintendo. All art and audio here are original and generated in code."
- **HUD per viewport**: place of 24, lap or section, item slot (two slots when holding a second), coins of 20, speed, focus number with bar and multiplier, minimap with both humans in their colours (cyan, magenta), a race-order strip of the 5 racers around you, the focus warning line, the Knockout cut line.
- **Results**: both humans' place, time, points; focus statistics per human (average, minimum, maximum, share of time at 50 or above, share of time the multiplier was held); REMATCH (R) and EXIT.
- **Pause menu**: Esc or Start; RESUME, RESTART, QUALITY, EXIT; also shown by the dropout supervisor with its own text.

### 7.9 Sim tests (`game/mkw/test/*.test.mjs`, all in `tools/run_all_tests.js`)

Determinism (same seed and scripted inputs give the same `hash()` after 3,000 steps; a different seed differs); focus multiplier at 0, 50, 100 on top speed and acceleration; `setFocus(null)` holds; boosts unscaled by focus; NPCs unscaled; laps and checkpoints, including a kart that cuts a checkpoint not being credited; the bridge layering test; wall and kart collisions with coin loss; off-road slow-down; each mini-turbo stage; rocket start and burnout; jump boost; charge jump at each level; rail entry by each of the three ways and exit boost; wall ride start, timeout fall, trick-off, and wall-top to rail; coin cap 20; **every one of the 27 items**; the item table (columns sum to 100, first place never gets Bob-omb or Triple Bananas over 20,000 seeded draws, early-race lock); a two-human race finishes with a consistent order and both humans placed; per-player `setFocus` affects only that human; rubber band uses the nearer human; a full 24-racer AI race completes on each course; a Grand Prix totals points correctly; Knockout eliminates exactly four at each of five gates and ends with one winner; `assignPads`.

---

## 8. Legacy pieces

- `game/mkds.js`, `game/mkds-render.js`, `game/mkds.test.js` stay until phase 8, then are deleted. Remove `game/mkds.test.js` from `tools/run_all_tests.js` at that point and remove `window.MKDSUI` users (`panel/validation.js`).
- `game-py/`: rename the menu entry (5.2); add to `game-py/README.md` the lines "Legacy: DS-style, single-player, not updated. It reads Player 1's focus from the game link." Leave code and tests untouched; `game-py/test_mkds.py` and `test_link.py` keep running.

---

## 9. Phases (follow this order; each ends with the check and one commit)

End every commit message with the attribution line your session specifies. Run `node tools/run_all_tests.js` before every commit.

1. **Split shell with two simulated players.** `muse-shell.html`, `panel/shell*.js|css`, `slot-store.js`, `slot-status.js`, `bridge.js`, `split.css`, the redirect and embed mode, per-slot storage, layout, Add/Remove, launcher flag, fallback. No game changes except that the shell's Games button opens the existing menu on Player 1's ctx. **Check**: the four new Node tests; smoke scenarios `solo`, `split`, `remove`, `fallback`; the split screenshots, looked at.
2. **Real-device paths.** Muse id per slot and exclusion, the Cyton claim rule, profile-store sync with `firstOwner` and `excludeProfile`, recording names and RECORD BOTH, dropout strip, heartbeat and Reload. **Check**: `engine/profiles-sync.test.js`, `pickKnownMuse` tests, smoke `drop`, existing engine tests unchanged and green.
3. **Game plumbing on the old Mario Kart.** `ctx.players[]`, the New-focus gate, keyboard and gamepad input per player, pause on dropout. Minimal 2-kart support in `mkds.js` to prove the flow: `createRace({seed, players})`, `g.players`, `g.player` alias, `setFocus(pct, instant, playerIndex)`, `step` accepting an array, the second human replaces Luigi, rubber band against the nearer human; `mkds-render.js` draws two 320x240 views side by side. Keep the existing 44 checks green and add: two-human race finishes, per-player focus. **Check**: tests; smoke `?shelltest=mk2p` that opens the game with two demo players, steps 20 s with scripted inputs, asserts both karts moved, both multipliers follow their own `focusNew()`, and a `drop` pauses and resumes. Tag this commit `mk-pvp-baseline`.
4. **New sim.** `sim/`, `courses/figure8.mjs`, the track tool, the tests of 7.9 that do not need other courses. Node only, no rendering.
5. **New renderer and kit.** Vendored three.js, import map, viewports, camera, lighting, post, the modelling kit, Mario and his kart at full detail, Figure-8, one viewport. **Check**: `?mkwbench=1` numbers recorded; a screenshot through the smoke tool, looked at; `models.test.mjs`.
6. **Content.** 24 racers, vehicles, all 27 item models and effects, scenery, audio, HUD, menus, results, split screen, quality presets and auto-downshift. **Check**: the full 7.9 list for Figure-8; smoke `mkw1p` and `mkw2p` scenarios (open, scripted 30 s, no page errors, both viewports rendered: sample pixels from each half and assert they are not uniform); bench numbers for 2 viewports.
7. **Courses and modes.** Coast City, Snow Peak, the three links, Grand Prix, Knockout Tour, then Tier 3 only if capacity remains. **Check**: track validation and mode tests.
8. **Cleanup and docs.** Delete the Mode-7 game, switch `panel/validation.js` to `MKWUI`, update docs (section 10). **Check**: full test suite, full smoke run, a final screenshot set.

---

## 10. Docs to update

- `README.md`: the launcher flag and why; two-player quick start; the fallback when opened without the launcher.
- `panel/README.md`: shell and embed mode, `PanelBridge`, per-slot keys, the profile-store rule, the device rules, recording names, split-mode limits (no Float focus, slot 2 does not feed the HTTP game link, no two real Cytons).
- `game/README.md`: rewrite for the new game: how to play, controls, modes, New-focus rule, files, tests, the measured frame-time table with the GPU string, wiki citations, and an honest **"What is not exact"** section listing every approximation in this prompt (item odds, timings, coin effects, point table if unverified, model resemblance) and an **"Unverified"** section (two real headbands, real gamepads, other hardware).
- `game-py/README.md`: the legacy note.
- `docs/DETAILED_README.md`, `docs/IMPLEMENTATION_NOTES.md`, `PLAN.md`, `tools/README.md` (new smoke scenarios and the bench).
- `game/menu.js` header comment: the new `ctx` members and the `module` field.
- Do not create or overwrite anything in `workflows/` (there is one file, `validate_focus_stress.md`; leave it). If a workflow should change, say so in your final report instead.

---

## 11. Constraints

- Follow `CLAUDE.md` (WAT): reuse existing tools before writing new ones; secrets only in `.env`; update docs when behaviour changes.
- The panel stays classic scripts in one global scope; no colliding top-level names. New game code is modules.
- Do not change the engine's output contract (`EngineOut` shape) or the first five fields of the game-link v2 body. Player 1 stays exactly as today for external games.
- Cosmic and Neon: no changes beyond what keeps them loading and lets them start the new Mario Kart single-player.
- Everything works offline from the launchers, on Windows 11 with Edge or Chrome.
- No Nintendo assets, music or samples; no downloaded models. Keep the disclaimer in `game/README.md` and on the pre-race screen.
- Stay on `feat/robust-engine-cyton` or a child branch. Do not push and do not open a pull request unless Julian asks.
- Tests green after every phase; add tests with each new module.
- Report faithfully. Your final report lists, per phase: done or not, the checks run with their results, measured frame times, every approximation, and everything unverified.
