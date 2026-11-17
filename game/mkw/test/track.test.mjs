/* Track validation for every course, link and route (game/mkw/sim/track.mjs validateTrack), plus a timed solo AI run per course.
   Run: node game/mkw/test/track.test.mjs */
import { buildTrack, validateTrack } from "../sim/track.mjs";
import { createRace } from "../sim/race.mjs";
import { aiInput } from "../sim/ai.mjs";
import { COURSES } from "../sim/modes.mjs";
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
/* time bounds: 1.3 x the first measured solo AI time (seed 1, focus 50), then kept fixed */
const BOUND = { figure8: 116 };   // first measured 89.12 s (3 laps)
for (const id of Object.keys(COURSES)) {
  const T = buildTrack(COURSES[id]), v = validateTrack(T);
  ok(v.problems.length === 0, id + ": loop closes, checkpoints in order, 24 grid slots apart and on the road, objects on the track, slope " + v.stats.maxSlope.toFixed(1) + " deg, minimap fine" + (v.problems.length ? " (" + v.problems.slice(0, 4).join("; ") + ")" : ""));
  const g = createRace({ seed: 1, racers: 1, course: id }); let f = 0;
  while (g.state !== "results" && f < 60 * 600) { f++; g.step(aiInput(g, g.player)); }
  const t = g.player.finishTime;
  ok(g.player.finished && BOUND[id] != null && t <= BOUND[id], id + ": one AI kart alone finishes in " + (t ? t.toFixed(2) : "--") + " s (bound " + BOUND[id] + " s)");
}
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
