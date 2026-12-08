# Mario Kart rebuild: measured frame times (Phase 5)

Measured 2026-11-16 with `muse-shell.html?mkwbench=1&dpr=1&secs=15&vps=1` in the Claude desktop app's browser pane
(headed, real GPU, page visible, viewport 1920x1080, pixel ratio 1), Figure-8, 24 racers, one viewport.

GPU string: `ANGLE (AMD, AMD Radeon 780M Graphics (0x00001900) Direct3D11 vs_5_0 ps_5_0, D3D11)`, WebGL2.

| Preset | Viewports | Canvas | Frames | avg ms | p95 ms |
|---|---|---|---|---|---|
| High | 1 | 1920x1080 | 281 | 53.62 | 66.8 |
| Medium | 1 | 1632x918 | 415 | 36.33 | 66.8 |
| Low | 1 | 1344x756 | 366 | 41.33 | 66.8 |

**The 60 fps budget (16.7 ms) is missed.** Low is not faster than Medium, so the limit is on the CPU side
(per-frame HUD DOM rebuilds, the sim, per-racer JS updates), not fill rate. The p95 sitting at 66.8 ms on all three
suggests the browser pane itself throttles frames; numbers from a normal Edge window may differ. Two-viewport numbers
were not recorded (the first attempt's tab closed mid-run). Not yet optimized; this is the baseline.
