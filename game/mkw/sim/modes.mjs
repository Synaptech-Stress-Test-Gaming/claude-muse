/* game/mkw/sim/modes.mjs: courses registry, routes and points. Pure.
   A route is a list of segments driven one after the other: { course | link, laps }. A race on one course is one segment.
   Grand Prix and Knockout Tour routes come from courses/world.mjs (the three courses and the roads between them).
   Points for 24 places: approximation (see game/README.md) unless the wiki confirms the table. */
import { buildTrack } from "./track.mjs";
import figure8 from "../courses/figure8.mjs";
export const COURSES = { figure8 };
export const LINKS = {};
export const ROUTES = {};
export const POINTS_24 = [15, 12, 10, 9, 9, 8, 8, 7, 7, 6, 6, 6, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1];
export const POINTS_SOURCE = "approximation";
const cache = {};
export function register(world) {   // courses/world.mjs adds its courses, links and routes here
  Object.assign(COURSES, world.courses || {}); for (const l of world.links || []) LINKS[l.id] = l; Object.assign(ROUTES, world.routes || {});
  if (world.points) { POINTS_24.splice(0, 24, ...world.points); }
}
export function trackFor(id) {
  if (cache[id]) return cache[id];
  const def = COURSES[id] || LINKS[id]; if (!def) throw new Error("unknown course or link " + id);
  return cache[id] = buildTrack(def);
}
/* a route by id, or a single course; laps override for a single course */
export function routeOf(course, laps) {
  if (typeof course === "object" && course.ctrl) { const T = buildTrack(course); return [{ T, laps: laps || T.laps, kind: "course", id: course.id }]; }
  if (ROUTES[course]) return ROUTES[course].map(p => p.link ? { T: trackFor(p.link), laps: 1, kind: "link", id: p.link, gate: !!p.gate } : { T: trackFor(p.course), laps: p.laps || 1, kind: "course", id: p.course, gate: !!p.gate });
  const T = trackFor(course); return [{ T, laps: laps || T.laps, kind: "course", id: course }];
}
