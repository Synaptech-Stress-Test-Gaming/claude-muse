# Changelog

Versions are labelled J-x.y. The current version is in the `VERSION` file and is tagged `J-2.0` in git. Nothing was removed in this update; it only adds.

## J-2.0 (2026-11-22)

Everything on the `feat/robust-engine-cyton` branch, plus the new scrolling phone feed in the bomb game.

### Bomb game: scrolling phone feed (new)
- The phone on the table is now an **endless scrolling feed of real Instagram Reels** (cute animals, brainrot, horse hoof cleaning, satisfying clips), about 108 in circulation, instead of the old fake cards.
- Reels are muted, looping `<video>` files that **autoplay**; only the reel showing more than half of itself plays, one at a time.
- **Fresh random order every game** (never seeded, even with `?seed=`). The opening 8 reels and the first reel never match the previous game's, even across page reloads. Each reel first plays from a random moment in the clip (needs a server with byte-range support).
- Calm mode now triggers after scrolling about 6000 px (`feedScrollPx` in `game/bomb-logic.js`) instead of reaching the end of a finite feed.
- Autoplay hardening: works in short windows, retries if the browser refuses, and the script tags carry `?v=reels3` so an older cached `bomb.js` is replaced.
- New tools: `tools/reel_ids.txt` (the reel list) and `tools/fetch_reels.py` (downloads the videos into `game/reels/` and refreshes `REEL_IDS` in `game/bomb.js`; skips reels over 6 MB).
- The videos are other people's content: keep them private and do not publish them.

### Also in this version
- The new artifact-robust signal engine, the OpenBCI Cyton + Daisy support and the Cyton Connect page, the panel/shell split, and the 3D Mario Kart game: see `docs/DETAILED_README.md`.
- Pending engine tweaks in `adapters/cyton-serial.js`, `engine/features.js`, `engine/legacy.js` and `engine/legacy.test.js`, and the split-screen prompt documents in `docs/`.
