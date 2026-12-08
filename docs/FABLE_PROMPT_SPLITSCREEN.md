# Brief for Fable: two-player split screen (Clean look) + Mario Kart World-class remodel

**Your job.** You are not implementing this. You write ONE self-contained implementation prompt for Opus (the implementer). Read this brief, inspect the repo files named below to confirm every claim, then produce that prompt. It must define every implementation detail (files, data shapes, protocols, order of work, acceptance tests) so Opus never has to ask the user anything. Where this brief says "decided", keep it. Where it says "default", you may improve it but state why. Where it says "you decide", pick one and justify in one line. Do not ask the user questions.

**What Opus's prompt must contain:** (1) goal and non-goals, (2) the architecture and every file to add or change, (3) data contracts, (4) phased work order with a runnable check after each phase, (5) acceptance tests (automated where possible, otherwise a screenshot/self-test recipe through `tools/browser_smoke.js`), (6) docs to update, (7) the constraints in section 9. Keep Opus's prompt self-contained: quote the facts it needs rather than pointing at this file.

The user's priorities, in their words: add a second Muse in the Clean look, which enters split screen; every brain-wave element is split into P1 and P2; Mario Kart automatically enters split-screen PVP when two Muses are connected (NPCs unchanged); Mario Kart must use the **new focus**; Mario Kart is **completely remodelled** to high detail with all models redone to match the current Mario Kart World. The Cosmic and Neon looks no longer matter.

---

## 1. Verified facts about the current code (check them, then rely on them)

- Repo root: `C:\Users\julia\OneDrive\Desktop\Muse 2 RAW`, branch `feat/robust-engine-cyton`. Read `CLAUDE.md` (WAT framework), `docs/DETAILED_README.md`, `panel/README.md`, `game/README.md`, `docs/IMPLEMENTATION_NOTES.md`.
- `muse-panel.html` is one page: a fixed 1672x941 absolutely positioned `#stage`, scaled to the window by `ui.js` `fit()`. The look is `document.documentElement.dataset.look` = `cosmic | clean | neon`, read from `?look=` or `localStorage muse2panel.look`. Clean-only elements carry class `clean-only` (`#cCard`, `#cBrand`, `#cUW`, the signal-quality legend). Look switch is `#lookSw`.
- All panel scripts are **classic scripts sharing one global scope** (`core.js`, `pulse.js`, `motion.js`, `ui.js`, `dsp.js`, `ble.js`, `focus.js`, `focus/focus-switch.js`, `recording.js`, `gamelink.js`, `main.js`, `stress*.js`, then `engine/*`, `adapters/*`, `panel/engine-*.js`). One global `S` (device, connection, rings, per-channel filters), one global `BANDS` (five band filters and buffers), `PL` (pulse/ECG), `focus`, `MOT`, `engState` (one engine, one adapter), `window.EngineOut`, DOM looked up by id (`$("fnum")`, `$("btnConnect")`, ...). It is built for exactly one device. This is the central obstacle: two players cannot share these globals.
- The engine itself is instance-based: `MuseEngine.create({...})` returns an independent engine, so two engines can coexist. The adapters are created per use (`Adapters.Muse.create`, etc.). The single-instance part is the **panel glue** (`panel/*.js`), not the engine.
- Persistence is `localStorage`, shared across the origin: `museengine.profiles.v1` (profile store, `engine/profiles.js`), `muse2panel.baselines`, `muse2panel.baselines.cyton`, `muse2panel.device`, `muse2panel.look`, `muse2panel.engine`, `muse2panel.focusmode`, `muse2panel.cytonLink`.
- Games get a `ctx` from `GameMenu.attach` in `panel/gamelink.js:19-26` (`focus()`, `stress()`, `metrics()`, `events()`, `sensors()`, `status()`, `engine`, `device`, `stage`, `connected`, `focusReady`, `stressLive`). `game/menu.js` registers three games: bomb, `mariokart-js` (inline, `game/mkds.js` + `game/mkds-render.js`), `mariokart-py` (external pygame app via the HTTP link on `127.0.0.1:8765`), plus Animal Stacker.
- Mario Kart today: DS-style. `game/mkds.js` (524 lines) is a pure-JS deterministic sim, flat 2D track, fixed 1/60 step, seeded RNG, 8 karts, `createRace({seed})`, singular `g.player`, `setFocus(0..100)`, speed multiplier `0.5 + focus/100` on the player's top speed and acceleration only. `game/mkds-render.js` (516 lines) is a Mode-7 software renderer at 320x240 on a canvas inside the panel stage, with keyboard input and synthesized sound. The README admits the real Figure-8 bridge crossing is flat.
- **Mario Kart does not currently guarantee New focus.** `mkds-render.js:251/296/507` calls `host.focus()`, which returns whichever engine the panel's NEW/LEGACY switch selects. `game/menu.js:102-103` still has a Legacy branch that gates on "Auto Set Baselines". `mkds-render.js:212-213` stores `host.metrics` and ignores it.
- Python Mario Kart (`game-py/`, pygame, 685+765 lines) reads the panel's single focus value over the HTTP game link.
- Tests: `node tools/run_all_tests.js` (37 plain-script test files, Node and Python). `node tools/browser_smoke.js` takes screenshots and runs the page's self-tests. Demo data: `?demo=1` (simulated Muse and Cyton).

---

## 2. Decided product behaviour

1. **Scope.** Only the **Clean look** gets two-player behaviour. Cosmic and Neon are not touched, not tested, and must not regress at load time. In Cosmic/Neon the "+ Add second Muse" control simply does not exist.
2. **Adding a player.** A "+ Add second Muse" button, in the same connect-sheet flow as the first Muse (Web Bluetooth chooser for a Muse; the second Muse may also be a Cyton if the existing device switch allows it, default: both slots can be Muse or Cyton independently, using each slot's own device switch). When P2 connects, the interface **automatically splits** into two equal halves, side by side. P1 left, P2 right. Removing P2 (a "Remove Muse 2" control in P2's half) returns to the single full-width panel without disconnecting P1.
3. **Split rule.** Every element that shows anything derived from the brain, the heart or the headband exists once per player, in that player's half, with the same behaviour it has today: band rows and waveforms, band view and raw view, ECG/heart-rate box, signal-quality tiles and legend, battery, sensor tiles, contact strip, the focus/stress/drowsiness meter and its FOCUS|STRESS switch, NEW|LEGACY switch, profile panel and identity tick/cross, the engine card, baselines button, session timer and readings count, connect/disconnect, start/stop recording, device switch and connect pages, the status lamp and rate, toasts about that device. Only genuinely shared things stay single: the brand header and the shared **Games** button, the "+ Add / Remove Muse" control, fullscreen.
4. **Identity of each half.** A small colored badge in each half: P1 cyan, P2 magenta (these colors are also each player's color in the game). Everything else in the half is the existing Clean look at scale.
5. **Each half is independent.** Own engine instance, own baselines, own focus/engine mode, own recording, own profile identification, own reconnect logic. Independent calibration (default) so two different heads are fair.
6. **Dropout.** If either Muse drops, the shared state shows a reconnect prompt for that player; a running game or race **pauses** for everyone and resumes when that player is live again.
7. **Mario Kart.** With two connected players the Games menu entry "Mario Kart" starts **2-player split-screen PVP** automatically; with one connected player it starts the single-player race as before. NPCs behave exactly as they do now (same AI behaviour, same rubber banding, same item logic), only now there are 22 of them around the two humans on a 24-racer grid (see section 6). Both humans drive with **New focus** (section 5). First human across the line after N laps wins; a results screen shows both players' placement, times, and focus stats.
8. **Controls for two humans (default, since not specified).** One keyboard: P1 = WASD + Left Shift (drift) + Space (item). P2 = Arrow keys + Right Shift (drift) + Enter (item). Also the Gamepad API: each connected pad is assigned to a player (first pad P1, second P2, or P2 first if only one pad and the user presses a button on it), with the same steer/accelerate/brake/drift/item mapping. Show the control map on the pre-race screen.

---

## 3. Architecture for the split (you decide the details, but evaluate this first)

**Recommended: a shell page that hosts two same-origin instances of the existing panel.**
- When the Clean look is active and the page is not embedded, `muse-panel.html` renders a **shell**: the brand header, the shared Games button, the Add/Remove Muse control, fullscreen, and one or two `<iframe src="muse-panel.html?look=clean&embed=1&slot=1|2">` children laid out as halves. Embedded mode hides the shell-level chrome inside the child (brand header, Look switch, shared Games button, UW mark) and fixes the look to Clean.
- Why: it reuses the entire panel (every element, the engine glue, the recorder, the Cyton connect pages) with zero rewrite of the global-state scripts, so "every element is split" is true by construction and there is no risk of one player's `S`, `BANDS`, `PL`, `focus` or `EngineOut` leaking into the other's.
- Same origin means the shell can call into each child directly. Define a small **`window.PanelBridge`** exposed by every embedded instance: `slot`, `getCtx()` (the existing game `ctx` shape, built from that instance only), `status()` (`connected | connecting | live | dropped`), `onStatus(cb)`, `focusNew()` (the New-engine focus value or null, regardless of the panel's NEW/LEGACY switch), `events()`, `recording state`, `disconnect()`. The shell builds the games' `ctx` as `{players: [ctxP1, ctxP2?], ...}` from these. No postMessage is needed except for lifecycle events you choose.
- Switching to or from the Clean look at runtime does a page reload (the Muse reconnects silently to the headset this browser already knows, as `engConnect(false)` already does). State that in the UI.
- **Single-Muse parity:** with one player the shell shows one iframe at full size, visually identical to today's Clean panel.

**Things Opus must solve explicitly (the prompt must give a concrete answer for each):**
1. **Web Bluetooth and Web Serial inside iframes.** The user gesture and the Permissions Policy (`bluetooth`, `serial`) must work in a same-origin child. Verify; if the chooser cannot open from a child frame, define the fallback (the shell proxies the click, or the connect request runs in the top frame and the device object is handed to the child). Two simultaneous Web Bluetooth connections in one browser profile must be tested with a fake/sim device since the CI has no hardware.
2. **Shared `localStorage` collisions.** Namespace every per-player key by slot (`...baselines.p1`, `...engine.p2`, `...device.p2`, `...cytonLink.p2`, `...focusmode.p2`). The **profile store** `museengine.profiles.v1` is the exception: a person should be recognised on either slot. Specify the concurrency rule (read-merge-write at commit through `navigator.locks` or the `storage` event, never last-write-wins) and a test that two engines committing sessions at once lose nothing.
3. **Fit/scale.** Each child scales its 1672x941 stage into half of the window (so about 836 px wide each at 1672 px). Define the minimum supported window, text legibility at half scale (bump the minimum font size where it is unreadable), a stacked fallback (top/bottom) when the window is portrait or narrower than the minimum, and fullscreen behaviour.
4. **Recording.** File names carry the slot (`..._P1_...csv`, `..._P2_...csv`); each half records independently; the v2 four-file recorder of each half does not collide. Optionally a shell-level "record both" that starts both in the same second and writes a shared session id.
5. **External HTTP game link (`127.0.0.1:8765`).** Only slot 1 keeps sending to it, unchanged. Slot 2 does not send (document it). The Python Mario Kart is not made two-player (see section 7).
6. **Focus fairness in PVP.** Independent baselines/normalisation per player is already how the New engine works (personal z). Do not add any cross-player normalisation.
7. **A game running in the shell** (not inside a child iframe) so it can read both `PanelBridge`s. Games draw into a full-window overlay owned by the shell.
8. **Lifecycle.** Add/remove P2 while a game is open (not allowed: disable the button during a game), page unload ends both engine sessions (`beforeunload` per child already does), a child crash is detected and shown as a dropped player.
9. **Accessibility basics:** each half has an aria label "Player 1" / "Player 2"; focus order goes through P1 then P2.

**Rejected alternative (include one line on why it was rejected):** refactoring all `panel/*.js` globals into per-player objects. It touches roughly 2,000 lines of tightly coupled global code and the Cosmic/Neon looks the user no longer cares about, with high regression risk. Only choose it if the iframe approach is proven impossible by the Bluetooth/Serial test above.

---

## 4. Tests for the split (the prompt must require them)

- Node tests for any new pure logic (storage namespacing, profile merge concurrency, layout math, status state machine).
- Browser smoke additions in `tools/browser_smoke.js`: Clean look with `?demo=1`, add a second simulated device, assert two halves exist, each with its own `EngineOut` and independent focus values, screenshot at 1672x941 and 1280x720 and a portrait size, remove P2 and assert P1 is unaffected and still streaming, simulate P2 drop and assert the pause/reconnect prompt.
- `node tools/run_all_tests.js` stays green.

---

## 5. Mario Kart must use the new focus (applies to single-player too)

- Mario Kart takes its focus from `PanelBridge.focusNew()` (the New engine's `EngineOut.focus.value`), never from Legacy, regardless of the panel's NEW/LEGACY switch. If the engine has no value (`stale`/`unavailable`), the game holds the last multiplier and shows the existing warning, per player.
- Remove the Legacy branch from `game/menu.js` `needs` for Mario Kart. The gate becomes "Connect the headband first" (New focus is live, held or learning), with no "Auto Set Baselines" step. In a 2-player game the gate checks both players.
- Mapping stays `multiplier = 0.5 + focus/100` on top speed and acceleration (0.5x to 1.5x), eased over about one second, boosts unscaled, NPCs unscaled. Keep the per-player drop-out hold.
- The game stops ignoring `metrics` and `events`: expose them per player in the game's host object (the plumbing for future mechanics; no new gameplay from them in this task unless you decide otherwise and say so).
- The HUD shows each player's own focus number and bar and multiplier in their own viewport.
- Update the docs and the existing mkds tests that mention Legacy gating.

---

## 6. Mario Kart remodel: from DS-style Mode-7 to a Mario Kart World-class 3D game

The target is **Mario Kart World** (Switch 2, June 2025; latest public version as of Nov 2026 is 1.8.0, September 2026, which added ten Super Mario Kart courses and two Knockout Tour rallies; 1.7.0 added two Knockout rallies and an item-behaviour tweak; 1.6.0 added the Bob-omb Blast battle mode). Public facts to build to: 24 racers per race; courses connected by roads into one world (races can be point-to-point across the world, with "intermission" sections, not just laps); **Knockout Tour** (24 racers, the last four are eliminated at each checkpoint over six segments); Free Roam of the whole island; new movement: **wall riding, rail grinding, charge jump, jump boost**; drift with mini-turbo stages; coins; a refreshed item roster; a modern, soft, high-saturation art style with stylised PBR lighting.

Fable must **verify every mechanic and the roster against the Super Mario Wiki Mario Kart World pages and cite the page for each in Opus's prompt** (item roster and odds, coin cap, mini-turbo stages and durations, character roster, Knockout checkpoints). Do not guess numbers; if a number is not public, mark it "approximation" and choose one.

### 6.1 Rendering (decided: real 3D)
- Replace the Mode-7 software renderer with a **3D WebGL2 renderer**. Default: vendor a pinned three.js build under `vendor/` (no CDN, the project runs offline from a local launcher), loaded as an ES module with an import map, or a thin custom WebGL2 layer if you can justify it. Classic-script constraint applies to the panel, not to the game bundle, which may be a module. State how the module is loaded from `game/menu.js`.
- **Split screen** is two viewports in one canvas (scissor + two cameras), each with its own chase camera, HUD, minimap, position/lap display, item slot and focus meter; a shared 24-racer world.
- Chase camera: spring-arm, speed-dependent FOV, drift lean and swing, look-behind, boost FOV kick, collision pull-in, airborne tilt. Per-player.
- Lighting and look: directional sun with cascaded or baked shadow maps, sky dome with procedural clouds, hemispheric ambient, rim light on characters, soft contact shadows under karts, bloom for boosts and stars, motion blur/speed lines on boost, tone mapping, water with reflection. Stylised PBR materials (albedo + roughness + normal) with all textures **generated in code** (canvas/noise), plus procedural vertex colours.
- **Performance budget (decided):** 60 fps for two viewports at 1080p total on a typical Windows laptop with integrated graphics; instanced rendering for the 22 NPC karts and repeated scenery; LODs on characters and karts; frustum and distance culling per viewport; a quality setting (High/Medium/Low) that scales shadow resolution, render scale, draw distance and effects; automatic downshift if the frame time stays above budget. Report measured frame times in the docs.

### 6.2 Models (decided: all redone, all procedural, original geometry)
All art is generated in code, **no ripped or downloaded Nintendo assets and no fan models** (including none from Sketchfab: do not use the Sketchfab connector for this). Build a small procedural modelling kit (`lathe`, `extrude`, `loft`, `bevel`, subdivision-smoothed boxes and spheres, symmetric mirroring, normal smoothing, vertex-colour painting, material library) and use it for everything below.
- **Racers.** Build the 24-racer grid from recognisable characters of the Mario Kart World roster (Fable picks the 24 and lists them; the 8 already in the game stay). Each character: head with eyes/mouth, hair/cap/ears, body, hands, and a signature outfit; driving and idle poses; animation set: steer left/right lean, drift pose, jump/trick, boost, hit/spin-out, look back, item throw, start pose, win and lose celebrations. Characters are skeletal or rigid-part rigs animated in code.
- **Vehicles.** Per-character kart or bike with detailed body, engine, exhaust, steering wheel, bumpers, a spinning wheel with tire tread and rim, suspension squash on landings, a glider that deploys on ramps, drift sparks (blue, orange, purple) and exhaust flames, tire marks and dust/snow/splash by surface.
- **Items and objects.** Item box (rotating, rainbow), every item in the roster as a proper model with its own animation and effect (shells with trails and spin, bananas, Bob-omb with fuse, Blooper ink, Boo, Bullet Bill, stars, Mega Mushroom size change, Super Horn shockwave, flowers with their projectiles, hammer, Coin Shell, lightning, Blue Shell with wings), coins, boost pads, jump pads, rails, ramps, dash panels, finish line, start gate and countdown lights.
- **Scenery.** Track surfaces with road, kerbs, grass, sand, snow, water; trees, bushes, rocks, buildings, signs, crowds, flags, bridges, tunnels; all instanced.
- **Audio.** Original synthesized music and sound effects (engine pitch by speed, drift, boost, items, coin, countdown, crowd, per-character voice-like blips) via WebAudio. **No Nintendo music or samples.** Per-player spatial mix in split screen.

### 6.3 World and courses (decided scope in tiers; Fable defines acceptance for each)
- **Tier 1 (required):** a true 3D Figure-8 Circuit with a real bridge crossing, elevation, banking, ramps, a charge-jump spot, a wall-ride section and a rail section, 3 laps; 24 racers.
- **Tier 2 (required):** two more courses of different character (e.g. one coastal/city, one snow or mountain) authored with the same spline-based track tool, and a **connected route** where the finish of one course leads along a connecting road into the next, so a "Grand Prix"-style point-to-point race across the small world works. Rally/Knockout structure on top (see 6.5).
- **Tier 3 (stretch, say so plainly in the prompt):** Free Roam of the connected map with hidden coins and a few P-Switch-style missions.
- A **track tool**: tracks are defined as data (spline with width, bank, elevation, surface zones, item-box and coin placements, rail and wall-ride sections, AI racing line, checkpoints, minimap), validated by tests (closed loop or connected route, every checkpoint reachable in order, no overlapping start positions, AI can finish within a time bound).

### 6.4 Physics and sim (decided)
- New deterministic 3D sim, still **pure JS with no browser code** so it runs in Node tests; fixed 1/60 step; seeded RNG. Position/velocity in 3D, ground following with slopes and banking, gravity and air time, landing, kart-kart and kart-wall collisions with bump push-back and coin loss, surface types (road, off-road slow-down, boost pad, water), drifting with three mini-turbo stages (blue, orange, purple; exact timings from the wiki), rocket start and burnout, **jump boost, charge jump, wall riding, rail grinding** with their entry/exit rules, coins (cap from the wiki) adding top speed, boosts, items.
- The sim is player-count aware: `createRace({seed, players: 1|2, course, racers: 24, mode})`; `players[]` array replaces singular `player`; per-player `setFocus`. Keep the existing 0.5x to 1.5x focus rule exactly.
- **NPC behaviour unchanged in spirit** (follow the racing line, drift, use items, rubber band relative to the human(s); with two humans, rubber band against the nearer human or the human average, you decide and say why).
- Items use the Mario Kart World roster and the position-based odds as listed on the Super Mario Wiki, adjusted for 24 racers. Include the v1.7.0 early-race item behaviour if documented, else mark as approximation.
- Keep the engine's test discipline: update `mkds.test.js` into new engine tests (determinism with a fixed seed, focus multiplier at 0/50/100, boosts unscaled, lap/checkpoint counting, collisions, rails, wall riding, charge jump, every item, two-player race finish and ordering, a full 24-racer AI race completes).

### 6.5 Modes (decided)
- **Grand Prix style race** (laps or connected route), 24 racers, results with points for 24 places.
- **2-player split-screen PVP race** (section 2, point 7) is the headline mode.
- **Knockout Tour** (6 segments, last four eliminated at each checkpoint): required in single-player; in 2-player a human who is eliminated switches to spectating that segment's leader and the other can continue (you decide and specify).
- Out of scope unless Opus has spare capacity and says so: Battle modes, Time Trials with ghosts, online anything, Rewind.

### 6.6 Menu, results, HUD
Pre-race screen: course select, mode select, control map, per-player focus readiness (green when New focus is live), quality setting. HUD per viewport: position (of 24), lap, item slot, coins, speed, focus number with bar and multiplier, minimap, mini race-order strip. Results: placement of both humans, times, points, focus statistics, rematch button. Pause menu for the dropout case and Esc.

### 6.7 Legacy pieces
- `game/mkds.js`, `game/mkds-render.js`, `game/mkds.test.js` are replaced by the new game once parity is shown; keep them only until then, then delete and update `tools/run_all_tests.js`, `game/menu.js`, READMEs. Put the new code in a new folder (suggested `game/mkw/`: `sim/`, `render/`, `models/`, `courses/`, `audio/`, `ui/`).
- **Python Mario Kart (`game-py/`)**: freeze it as legacy (decided). Rename its menu entry "Mario Kart (Python, legacy)", leave its code and tests intact, state in its README that it is DS-style, single-player and not updated. Do not spend effort on it.

---

## 7. Phased work order Opus's prompt must follow (each phase ends with a runnable check and a commit)

1. **Split shell** with two simulated players (demo mode), per-slot storage, PanelBridge, tests. Nothing about games yet.
2. **Real-device paths**: Web Bluetooth and Web Serial from iframes, fallback decided, profile-store concurrency, recording per slot, dropout state.
3. **Game plumbing**: `ctx.players[]`, Mario Kart gate uses New focus, per-player controls (keyboard + gamepad), pause on dropout. Still on the old Mario Kart (this proves the PVP flow on the existing sim by running two karts), then freeze that as the baseline.
4. **New sim**: 3D physics, track tool, tests (Node only, no rendering).
5. **New renderer and kit**: viewports, camera, lighting, the modelling kit, one character, one kart, the Figure-8, 1 viewport at 60 fps.
6. **Content**: 24 racers, all items, scenery, audio, HUD, results, split screen, quality scaling.
7. **Courses and modes**: tier 2 courses and connecting route, Knockout Tour.
8. **Cleanup and docs**: remove the old Mode-7 game, update `game/README.md`, `docs/DETAILED_README.md`, `panel/README.md`, `PLAN.md`, `docs/IMPLEMENTATION_NOTES.md`, with measured frame times and an honest "what is not exact" section.

---

## 8. Honest limits to state in the prompt (so Opus does not over-promise)

- "High detail, redone to match Mario Kart World" means original procedural models in the same style and structure, not copies of Nintendo's assets; resemblance is limited by what can be generated in code. Opus must say so in the README rather than imply exactness.
- No real two-headband testing is possible in CI; the two-device paths are verified with simulated devices, and real-device behaviour is marked unverified until Julian runs it.
- Tier 3 (Free Roam) is stretch.
- Performance numbers must be measured, not promised.

## 9. Constraints for Opus (copy into its prompt)

- Follow `CLAUDE.md` (WAT): reuse existing tools, never overwrite or create workflows without asking, update docs when behaviour changes; secrets only in `.env`.
- The panel stays classic scripts sharing one global scope; do not add top-level names that clash across files. New game code may be modules.
- Do not change the engine's output contract or the game-link v2 first five fields; Player 1 stays exactly as today for external games.
- Cosmic and Neon looks: no changes except what is needed to keep them loading.
- All art and audio original and generated in code; this is a private, non-commercial student fan project, keep the disclaimer in the README and in the game's pre-race screen.
- Windows 11 laptop, Chrome or Edge, run from the existing launcher `Open Muse Panel.bat` (localhost); everything works offline.
- Branch: continue on `feat/robust-engine-cyton` or a child branch; commit per phase; end each commit message with the required attribution line.
- Tests: keep `node tools/run_all_tests.js` green after every phase; add tests with each new module.
- Report outcomes faithfully: anything not verified (real headbands, real gamepads, frame times on other hardware) is listed as unverified.
