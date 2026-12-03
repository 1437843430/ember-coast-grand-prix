// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled
// into a dense centreline with cumulative distance, plus the queries the
// cars need — nearest point, distance along the lap, curvature ahead,
// checkpoint gates, boost pads and the start/finish line. No drawing and
// no browser in here: the renderer draws from the same samples.
import { BOOST_PADS, CHECKPOINTS, TRACK_POINTS, TRACK_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

/** One Catmull-Rom point between p1 and p2, with p0/p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const points = [];
  const n = TRACK_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative distance and heading per sample.
  const dist = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = dist[points.length];
  const angle = points.map((_, i) => {
    const a = points[(i - 1 + points.length) % points.length];
    const b = points[(i + 1) % points.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  return { points, dist, length, angle };
}

const centre = buildCentreline();

/** Wrap a distance into [0, length). */
export function wrapDistance(d) {
  const l = centre.length;
  return ((d % l) + l) % l;
}

export function trackLength() {
  return centre.length;
}

export function centrelinePoints() {
  return centre.points;
}

/** Point + heading at a distance along the lap. */
export function pointAt(d) {
  const wrapped = wrapDistance(d);
  const pts = centre.points;
  const dist = centre.dist;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (dist[mid] <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = (i + 1) % pts.length;
  const seg = dist[j === 0 ? pts.length : j] - dist[i] || 1;
  const f = (wrapped - dist[i]) / seg;
  return {
    x: pts[i][0] + (pts[j][0] - pts[i][0]) * f,
    y: pts[i][1] + (pts[j][1] - pts[i][1]) * f,
    angle: centre.angle[i],
    index: i,
  };
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint`
 * (the caller's last known index) so a car that moves continuously never
 * pays a full scan. Returns { index, dist, lateral } where lateral is the
 * signed distance from the centreline (positive = left of travel).
 */
export function nearestOnTrack(x, y, hint) {
  const pts = centre.points;
  const n = pts.length;
  const window = 60;
  let best = hint;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % n) + n) % n;
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const a = centre.angle[best];
  const dx = x - pts[best][0];
  const dy = y - pts[best][1];
  // Left of travel = cross(heading, offset) > 0 in screen coords (y down).
  const lateral = -Math.sin(a) * dx + Math.cos(a) * dy;
  return { index: best, dist: centre.dist[best], lateral, gap: Math.sqrt(bestD2) };
}

/** Signed curvature ahead: mean angle change per pixel over `ahead` px. */
export function curvatureAhead(distAlong, ahead) {
  const i0 = pointAt(distAlong).index;
  const i1 = pointAt(distAlong + ahead).index;
  let turn = centre.angle[i1] - centre.angle[i0];
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn / Math.max(ahead, 1);
}

/** True when (x, y) is on the asphalt (inside half width + a small kerb). */
export function onTrack(x, y, hint) {
  const near = nearestOnTrack(x, y, hint);
  return near.gap <= TRACK_WIDTH / 2 + 6;
}

/** Checkpoint gate positions: evenly spaced distances along the lap. */
export function checkpointDistances() {
  const out = [];
  for (let i = 0; i < CHECKPOINTS; i += 1) out.push((centre.length * i) / CHECKPOINTS);
  return out;
}

/** Boost pad rectangles: { x, y, angle } at the pad's centre. */
export function boostPads() {
  return BOOST_PADS.map((pad) => {
    const p = pointAt(centre.length * pad.at);
    return { x: p.x, y: p.y, angle: p.angle, at: pad.at, length: pad.length };
  });
}

/** Start/finish line: the centreline point at distance 0. */
export function startLine() {
  return pointAt(0);
}
