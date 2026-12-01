# panel/AA-muse-raw/: Muse 2 connection and direct signals

The first stop for anything about getting data off the headband.

| File | What is in it |
|---|---|
| `ble.js` | Web Bluetooth connect / retry / disconnect, Muse packet decoding, battery, the simulated headband (`?demo=1`) |
| `dsp.js` | packet alignment (gaps never filled), offset removal, band filtering, sensor contact quality, the 1 s status refresh |

Both are classic scripts sharing the page's global scope with the rest of `panel/`; `muse-panel.html` loads them after `ui.js` (dsp, then ble).
