// The car: arcade physics with a real velocity vector, so a drift is a
// slide you can see — the car keeps moving where it was going while its
// nose turns away — and grass genuinely costs speed.
import { isOnTrack, nearestOnTrack, pointAt, trackLength, wrapDistance } from './track.js';
import { TRACK, WORLD } from './config.js';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

/** A fresh car on the grid, from a car definition in config.js. */
export function makeCar(def, slot, pose) {
  return {
    def,
    slot,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    steer: 0, // smoothed steering input, -1..1
    throttle: 0,
    brake: 0,
    drifting: false,
    offTrack: false,
    speed: 0, // forward speed along the nose, px/s
    lap: 1,
    distance: pose.distance,
    lapDistance: 0, // forward distance covered in the current lap
    progress: 0, // lap-1 distance + completed laps, for ranking
    trackIndex: 0,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    lapTimes: [],
    wrongWay: 0,
    resetTimer: 0, // seconds spent far from the road, before a reset
    stuckTimer: 0, // seconds spent off-road, throttle held, barely moving
    resetFlash: 0, // seconds left to show the "back on track" banner
    smoke: 0, // seconds of tyre smoke left to emit
    skid: [], // recent skid-mark segments {x1,y1,x2,y2,life}
  };
}

/**
 * One physics step. `input` is {steer:-1..1, throttle:0..1, brake:0..1,
 * drift:boolean}; `dt` is seconds. Returns nothing; the car mutates.
 */
export function stepCar(car, input, dt) {
  const def = car.def;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const nx = -fy;
  const ny = fx;

  // Smooth the steering so the wheel cannot snap lock to lock.
  const steerTarget = clamp(input.steer, -1, 1);
  car.steer += clamp(steerTarget - car.steer, -dt * 5, dt * 5);

  const forward = car.vx * fx + car.vy * fy;
  const lateral = car.vx * nx + car.vy * ny;

  // Turning bites harder with speed, then eases off at the very top so the
  // car stays drivable flat out; a drift turns the nose in much faster.
  const speedFactor = clamp(Math.abs(forward) / 130, 0, 1);
  const topEase = 1 - 0.28 * clamp(Math.abs(forward) / def.topSpeed, 0, 1);
  const turnRate = 2.9 * speedFactor * topEase * (car.drifting ? 1.55 : 1);
  const direction = forward >= 0 ? 1 : -1;
  car.angle += car.steer * turnRate * direction * dt;

  // Recompute the frame after the turn.
  const fx2 = Math.cos(car.angle);
  const fy2 = Math.sin(car.angle);
  const nx2 = -fy2;
  const ny2 = fx2;
  const forward2 = car.vx * fx2 + car.vy * fy2;
  const lateral2 = car.vx * nx2 + car.vy * ny2;

  // Engine and brakes along the nose.
  let accel = 0;
  if (input.throttle > 0) accel += def.accel * input.throttle;
  if (input.brake > 0) {
    accel -= forward2 > 20 ? 760 * input.brake : 300 * input.brake; // brake, or reverse from a stop
  }
  // Top speed is a soft wall, not a cliff.
  const over = Math.max(0, forward2 - def.topSpeed);
  accel -= over * 2.2;
  car.vx += fx2 * accel * dt;
  car.vy += fy2 * accel * dt;

  // Grip eats lateral velocity: a lot of it normally, little while drifting.
  const grip = car.drifting ? 2.4 : def.grip;
  const lateralAfter = lateral2 * Math.exp(-grip * dt);
  const forwardAfter = car.vx * fx2 + car.vy * fy2;
  car.vx = fx2 * forwardAfter + nx2 * lateralAfter;
  car.vy = fy2 * forwardAfter + ny2 * lateralAfter;

  // Rolling drag, then the grass: off the asphalt the car is dragged down
  // hard and throws dust.
  const drag = 0.35;
  car.vx *= Math.exp(-drag * dt);
  car.vy *= Math.exp(-drag * dt);

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const on = isOnTrack(car.x, car.y, car.trackIndex);
  car.offTrack = !on.on;
  car.trackIndex = on.near.index;
  if (car.offTrack) {
    const extra = 1.9;
    car.vx *= Math.exp(-extra * dt);
    car.vy *= Math.exp(-extra * dt);
    car.smoke = Math.max(car.smoke, 0.12);
  }

  // The world is one fixed screen: never let a car drive off it. The clamp
  // sits outside the road everywhere, so it cannot touch on-track driving.
  const MARGIN = 10;
  if (car.x < MARGIN) {
    car.x = MARGIN;
    if (car.vx < 0) car.vx = 0;
  } else if (car.x > WORLD.width - MARGIN) {
    car.x = WORLD.width - MARGIN;
    if (car.vx > 0) car.vx = 0;
  }
  if (car.y < MARGIN) {
    car.y = MARGIN;
    if (car.vy < 0) car.vy = 0;
  } else if (car.y > WORLD.height - MARGIN) {
    car.y = WORLD.height - MARGIN;
    if (car.vy > 0) car.vy = 0;
  }

  // Lost far from the road, or stuck against the edge: after a second out
  // there, put the car back on the centreline at the nearest point, facing
  // the way the track goes, so a missed first corner can never strand a
  // driver off-screen. The respawn is at the nearest point, so it cannot
  // gain or lose a lap, and it costs all speed, so it cannot help a
  // shortcut. Two ways to get lost: far from the road (a car pinned
  // against the bottom edge by the world clamp sits only ~160 px from the
  // centreline there), or barely moving with the throttle held — at grass
  // speed the car can hardly turn, so it cannot drive itself out, and the
  // nearest point at the right-hand edge is under 90 px away.
  const putBackOnTrack = () => {
    const spot = pointAt(on.near.distance);
    car.x = spot.x;
    car.y = spot.y;
    car.angle = spot.angle;
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
    car.steer = 0;
    car.skid = [];
    car.resetTimer = 0;
    car.stuckTimer = 0;
    car.resetFlash = 1.6;
  };
  if (car.offTrack && on.near.dist > TRACK.halfWidth + 80) {
    car.resetTimer += dt;
    if (car.resetTimer > 1.0) putBackOnTrack();
  } else {
    car.resetTimer = 0;
  }
  const forwardNow = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  if (car.offTrack && input.throttle > 0.5 && Math.abs(forwardNow) < 20) {
    car.stuckTimer += dt;
    if (car.stuckTimer > 1.5) putBackOnTrack();
  } else {
    car.stuckTimer = 0;
  }
  if (car.resetFlash > 0) car.resetFlash -= dt;

  // Drifting lays rubber: record the rear-axle path while sliding.
  const slide = Math.abs(lateral2);
  car.drifting = input.drift && Math.abs(forward2) > 140 && slide > 26;
  if (car.drifting || (car.offTrack && Math.abs(forward2) > 120)) {
    const bx = car.x - fx2 * 12;
    const by = car.y - fy2 * 12;
    car.skid.push({ x: bx, y: by, life: 1 });
    if (car.skid.length > 90) car.skid.shift();
    car.smoke = Math.max(car.smoke, 0.2);
  }
  for (const mark of car.skid) mark.life -= dt * 0.12;
  while (car.skid.length > 0 && car.skid[0].life <= 0) car.skid.shift();
  if (car.smoke > 0) car.smoke -= dt;

  car.speed = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/** Lap and progress bookkeeping after a step; `nowMs` is race-clock time. */
export function trackProgress(car, prevDistance, nowMs, totalLaps) {
  const L = trackLength();
  const near = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const d = near.distance;
  // How far the car actually travelled forward since the last step: the
  // wrap-aware delta, so crossing the line counts only after a real lap.
  const moved = wrapDistance(d - prevDistance + L / 2) - L / 2;
  if (moved > 0) car.lapDistance += moved;
  // Crossing the line forward: distance jumps from near the end to near 0.
  // The grid sits just behind the line, so the first crossing (a few dozen
  // pixels in) is the start of lap 1, not the end of it: only a crossing
  // after more than half a lap of driving counts.
  if (prevDistance > L * 0.75 && d < L * 0.25) {
    if (car.lapDistance > L * 0.5) {
      car.lap += 1;
      const lapMs = nowMs - car.lapStart;
      car.lastLapMs = lapMs;
      car.lapTimes.push(lapMs);
      if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lapStart = nowMs;
      if (car.lap > totalLaps && !car.finished) {
        car.finished = true;
        car.finishTime = nowMs;
      }
    }
    car.lapDistance = 0;
  } else if (prevDistance < L * 0.25 && d > L * 0.75) {
    // Crossed it backwards: un-count a lap, never below lap 1.
    if (car.lap > 1) car.lap -= 1;
    car.lapDistance = 0;
  }
  // Wrong way: progress falling for a sustained stretch.
  if (moved < -2) car.wrongWay += -moved;
  else car.wrongWay = Math.max(0, car.wrongWay - 240 * 0.016);
  car.distance = d;
  car.progress = (Math.min(car.lap, totalLaps + 1) - 1) * L + d;
  return d;
}

/** Push two overlapping cars apart and bleed a little speed off both. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 34;
  if (dist === 0 || dist >= min) return;
  const push = (min - dist) / 2;
  const ux = dx / dist;
  const uy = dy / dist;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  // A nudge along the push, damped: the cars trade a little momentum.
  const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
  if (rel < 0) {
    const jolt = -rel * 0.35;
    a.vx -= ux * jolt;
    a.vy -= uy * jolt;
    b.vx += ux * jolt;
    b.vy += uy * jolt;
  }
}
