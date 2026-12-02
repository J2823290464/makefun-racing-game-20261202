// The track: a closed loop sampled from the config's control points, with
// the queries the cars and the renderer need — where the road goes, how far
// along it a car is, and whether a car has run off the asphalt.
import { TRACK, TRACK_POINTS, WORLD } from './config.js';

const TAU = Math.PI * 2;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed loop into evenly spaced points with headings. */
function buildCentreline() {
  const points = TRACK_POINTS;
  const count = points.length;
  const raw = [];
  const perSegment = Math.max(8, Math.floor(TRACK.samples / count));
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let k = 0; k < perSegment; k += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, k / perSegment));
    }
  }
  // Resample to exactly TRACK.samples points, evenly spaced by arc length.
  const samples = [];
  const cumulative = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cumulative[raw.length];
  const step = total / TRACK.samples;
  let cursor = 0;
  for (let s = 0; s < TRACK.samples; s += 1) {
    const target = s * step;
    while (cursor < raw.length - 1 && cumulative[cursor + 1] < target) cursor += 1;
    const a = raw[cursor];
    const b = raw[(cursor + 1) % raw.length];
    const span = cumulative[cursor + 1] - cumulative[cursor] || 1;
    const f = (target - cumulative[cursor]) / span;
    samples.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  // Heading at each sample, from its neighbours.
  const headings = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  return { samples, headings, length: total };
}

const line = buildCentreline();
TRACK.lapLength = line.length;

const SAMPLE_STEP = line.length / TRACK.samples;

/** Wrap a distance into [0, lapLength). */
export function wrapDistance(d) {
  const L = line.length;
  return ((d % L) + L) % L;
}

/** Centreline point + heading at a distance along the lap. */
export function pointAt(distance) {
  const d = wrapDistance(distance);
  const index = Math.floor(d / SAMPLE_STEP) % TRACK.samples;
  const f = (d - index * SAMPLE_STEP) / SAMPLE_STEP;
  const a = line.samples[index];
  const b = line.samples[(index + 1) % TRACK.samples];
  const x = a[0] + (b[0] - a[0]) * f;
  const y = a[1] + (b[1] - a[1]) * f;
  const h0 = line.headings[index];
  const h1 = line.headings[(index + 1) % TRACK.samples];
  let dh = h1 - h0;
  while (dh > Math.PI) dh -= TAU;
  while (dh < -Math.PI) dh += TAU;
  return { x, y, angle: h0 + dh * f, index };
}

/** Signed curvature at a distance: positive bends left, negative right. */
export function curvatureAt(distance) {
  const ahead = pointAt(distance + 26);
  const behind = pointAt(distance - 26);
  let d = ahead.angle - behind.angle;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d / 52;
}

/**
 * Nearest centreline sample to (x, y), searching around a hint index first
 * (cars move a little per step, so the hint is almost always right) and
 * falling back to a coarse sweep of the whole loop.
 */
export function nearestOnTrack(x, y, hintIndex = 0) {
  const { samples } = line;
  const n = samples.length;
  let best = hintIndex % n;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let i = from; i < to; i += 1) {
      const s = samples[((i % n) + n) % n];
      const dx = s[0] - x;
      const dy = s[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = ((i % n) + n) % n;
      }
    }
  };
  scan(hintIndex - 24, hintIndex + 24);
  if (bestD > 120 * 120) scan(0, n); // far from the road: sweep everything
  const s = samples[best];
  const dx = x - s[0];
  const dy = y - s[1];
  const heading = line.headings[best];
  // Lateral offset: positive is left of the direction of travel.
  const lateral = -dx * Math.sin(heading) + dy * Math.cos(heading);
  return { index: best, distance: best * SAMPLE_STEP, lateral, dist: Math.sqrt(bestD) };
}

/** True when the point is on the asphalt (inside the half-width). */
export function isOnTrack(x, y, hintIndex = 0) {
  const near = nearestOnTrack(x, y, hintIndex);
  return { on: Math.abs(near.lateral) <= TRACK.halfWidth, near };
}

/** Grid pose for a car: `slot` 0 is pole, cars sit two abreast behind the line. */
export function gridPose(slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const back = 26 + row * 62;
  const p = pointAt(-back);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return {
    x: p.x + nx * side * 30,
    y: p.y + ny * side * 30,
    angle: p.angle,
    distance: wrapDistance(-back),
  };
}

/** The racing line: pull toward the inside of the corner coming up. */
export function racingLineOffset(distance, lookAhead) {
  const k = curvatureAt(distance + lookAhead);
  // Inside of a bend is the opposite side of the curvature's sign.
  const offset = Math.max(-1, Math.min(1, -k * 260)) * (TRACK.halfWidth - 26);
  return offset;
}

export function trackLength() {
  return line.length;
}

export function centrelineSamples() {
  return line.samples;
}

export function worldSize() {
  return WORLD;
}
