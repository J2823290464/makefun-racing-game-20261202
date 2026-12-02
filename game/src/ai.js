// The rivals: each one steers at a point on the racing line ahead of it and
// brakes for the corner it can see coming, with its own skill and a little
// wobble so no two laps look the same. A rubber band keeps the field close:
// a rival far ahead eases off, one far behind finds a little extra.
import { curvatureAt, pointAt, racingLineOffset, trackLength } from './track.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Fresh driver state for a rival car. */
export function makeDriver(car, random) {
  return {
    car,
    wobble: (random() - 0.5) * 14, // a personal line, left or right of centre
    wobblePhase: random() * Math.PI * 2,
    targetSpeed: 0,
  };
}

/** How fast this corner allows: tight bends far ahead mean braking now. */
function cornerSpeedLimit(car, def) {
  const L = trackLength();
  let limit = def.topSpeed;
  // Look ahead in steps: the tightest bend in the next stretch sets the pace.
  for (let ahead = 60; ahead <= 420; ahead += 60) {
    const k = Math.abs(curvatureAt(car.distance + ahead));
    if (k < 0.0012) continue;
    // A bend of curvature k taken at speed v needs lateral grip ~ v^2 * k.
    const allowed = Math.sqrt((def.grip * 46) / k);
    const near = clamp(1 - ahead / 520, 0.35, 1);
    limit = Math.min(limit, 150 + (allowed - 150) * near + 60);
  }
  return clamp(limit, 170, def.topSpeed);
}

/**
 * One decision: return {steer, throttle, brake, drift} for this rival.
 * `playerProgress` is the player's race progress, for the rubber band;
 * `now` is seconds of race time, for the wobble.
 */
export function driveAi(driver, playerProgress, now) {
  const car = driver.car;
  const def = car.def;
  const L = trackLength();

  const speed = Math.abs(car.speed);
  const lookAhead = 70 + speed * 0.42;
  const aim = pointAt(car.distance + lookAhead);
  const lineOffset = racingLineOffset(car.distance, lookAhead);
  const wobble = driver.wobble + Math.sin(now * 0.6 + driver.wobblePhase) * 7;
  const lateral = lineOffset + wobble;
  const nx = -Math.sin(aim.angle);
  const ny = Math.cos(aim.angle);
  const tx = aim.x + nx * lateral;
  const ty = aim.y + ny * lateral;

  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const turn = angleDelta(car.angle, wantAngle);
  const steer = clamp(turn * 2.4, -1, 1);

  // Brake early for corners: the limit already looks ahead, so braking here
  // is what rewards the same habit in the player.
  let limit = cornerSpeedLimit(car, def) * def.skill;
  const gap = playerProgress - car.progress;
  if (gap > 500) limit *= 1.06; // far behind: a little extra to catch up
  else if (gap < -500) limit *= 0.94; // far ahead: ease off, keep it close
  driver.targetSpeed = limit;

  let throttle = 0;
  let brake = 0;
  if (speed < limit) throttle = 1;
  else if (speed > limit + 26) brake = clamp((speed - limit) / 120, 0, 1);
  else throttle = 0.25; // hold the pace through the corner

  // A drift only where the corner is sharp and the car is quick enough to
  // hold it: the rivals show the same move the player can make.
  const k = Math.abs(curvatureAt(car.distance + 90));
  const drift = k > 0.0042 && speed > 300 && Math.abs(turn) > 0.3;

  return { steer, throttle, brake, drift };
}
