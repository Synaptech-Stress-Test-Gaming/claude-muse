# Bomb defusal game (prototype)

**Version J-2.0**: the phone is now an endless scrolling feed of real reels (see "The phone feed (reels)" below and [../CHANGELOG.md](../CHANGELOG.md)).

One-level bomb defusal game in the browser, with a hand-drawn look inspired by cooperative bomb-defusal games.
All art is drawn in code. Open it from the panel with the red **B** button, or on its own: `game/bomb.html`.

## Play
Solve three modules before the 3:00 clock ends or you get 3 strikes. The rules differ on every bomb and are printed only on that bomb's **service sheet**: click the booklet on the table to read it.
It tells you which wire to cut (by colours and the serial number), whether to tap or hold the button and which clock digit to release on,
and the keypad column order. Esc closes the sheet, then the game.

## Two modes (top bar button)
| Mode | Focus comes from | Use it for |
|---|---|---|
| **Live (Muse)** | the panel's focus meter | real play with the headband (needs baselines set) |
| **Manual test** | an on-screen slider (0 = very stressed, 50+ = calm) and a "no reading" checkbox | testing without a headband |

The end screen says which mode a run used. Manual-test runs are not real data.

## What stress does
In live mode the panel's **stress meter** (`stress.js`) gives stress 0..1 directly (the arousal model in `arousal.js`: heart rate, HRV and beta/alpha against a personal 2-minute baseline; press "Arousal baseline" on the stress card once, it is remembered). In manual test mode the slider is focus and
`stress = clamp((50 - focus) / 50)`: calm at focus 50 or more, full stress at 0. Stress is smoothed over 1 s, then:
- **Hand tremor**: your pointer jitters up to 16 px, with sudden spikes above 50% stress, so small targets are harder to hit.
- **Sweat**: drops fall onto the bomb (up to about 0.8 per second) and leave water-lens patches that blur what is under them.
  A press on a wet patch **slips** downward. Patches dry after 12 s.
- **Short circuit**: 3 wet patches on one module (wires, button, keypad or timer) short it out. It sparks, ignores your touch
  (the clock display scrambles) and stays dead until you **wipe dry with Space**, which clears everything and costs 3 s on the clock.
- **Soaked manual**: while the manual is open, drops land on the paper. Wet blotches blur the words; dried ones leave a lasting stain.
  Space dries the page but the stains stay.
- **Heartbeat**: from 25% stress you hear a heartbeat, and a red vignette pulses with it (64 bpm calm, 134 stressed).
  Above 60% stress the picture blurs slightly on each beat.
- **Clock speed**: up to x1.6 (plus x0.25 per strike).
- **Display glitches** above 55% stress (the clock flickers, no state changes).
With no focus reading the game runs calm. All numbers are in `TUNING` in `bomb-logic.js`.
The focus score is an experimental beta/alpha index, not a validated stress measure.

## Connecting your own signal
```js
BombUI.open({
  source: "focus",              // "stress" | "focus" | "test" (the player can switch in the top bar)
  focus: () => 0..100 | null,   // FOCUS source: stress = 1 - focus/100 (focus 100 = no stress, 0 = full stress)
  stress: () => 0..1 | null,    // STRESS source: the stress meter
  status: () => "text for the top bar",
  seed: 42,                     // optional: repeatable bomb
  onEvent: (type, data) => {},  // start, mode, strike, module_solved, slip, blocked, wipe, defused, explode, finish
  onClose: () => {}
});
```
Events are also fired on `window` as `bomb:event` (`detail = {type, data}`). The `finish` event carries a summary
(result, time played, strikes, average stress, seconds under high stress, average focus, sweat drops, slips, shorted presses, wipes, event log).

## Files
`bomb-logic.js` rules, level generation, stress mapping (no DOM) · `bomb.js` view and input ·
`bomb.html` standalone page · `bomb.test.js` rule tests (`node game/bomb.test.js`, or open `game/bomb-test.html`).
The Mario Kart files are still in the repo but the panel no longer loads them.

## The phone feed (reels)
The phone plays an endless, looping feed of about 100 real Instagram Reels (cute animals, brainrot, horse hoof cleaning, satisfying clips) as muted `<video>` files in `game/reels/`. The list lives in `tools/reel_ids.txt` (one `<reel id> <category>/<account>` per line); run `python tools/fetch_reels.py` to download any missing videos (skipping reels over 6 MB, `--max-mb N` changes that) and refresh `REEL_IDS` in `bomb.js`. Every game gets a fresh, unbiased shuffle of the whole list (never seeded, even with `?seed=`), shown in small batches and reshuffled when a pass ends. A game's opening 8 reels, and its very first reel, never match the previous game's, even across page reloads (remembered in `localStorage`). Each reel also first plays from a random moment in the clip; that needs a server that supports byte ranges (nearly all do; Python's built-in `http.server` does not, so there reels just start at 0:00). Only the reel showing more than half of itself plays, one at a time. Scrolling about 6000 px (`feedScrollPx`) after at least `phoneMinSec` seconds on the phone triggers calm mode, once per bomb. The videos are other people's content: keep them local and do not publish them.
