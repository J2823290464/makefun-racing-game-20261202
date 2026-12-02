// Ember Ring Grand Prix — the race itself: states, the loop, the wiring.
// Title → countdown → race → finish, with pause and restart; the renderer
// draws every frame and the drivers decide every step.
import { CARS, RACE, WORLD, mulberry32 } from './config.js';
import { gridPose } from './track.js';
import { collideCars, makeCar, stepCar, trackProgress } from './car.js';
import { driveAi, makeDriver } from './ai.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot') || '';

const input = makeInput(canvas);
const audio = makeAudio();

/** A fresh race: four cars on the grid, clock at zero, title showing. */
function makeRace() {
  const random = mulberry32(seed);
  // Player starts at the back of the grid: the race is about fighting
  // through the field, not defending pole.
  const slots = [1, 2, 0, 3];
  const cars = CARS.map((def, i) => makeCar(def, slots[i], gridPose(slots[i])));
  const drivers = cars.map((car, i) => (car.def.isPlayer ? null : makeDriver(car, random)));
  return {
    phase: 'title',
    cars,
    drivers,
    positions: [0, 1, 2, 3],
    order: [...cars],
    clockMs: 0,
    lapStartMs: 0,
    countdownT: RACE.countdownSeconds,
    countdownLit: 0,
    countdownGo: false,
    finishDelay: 0,
    laps: RACE.laps,
    kmhScale: RACE.startSpeedKmh,
    wrongWayAfter: RACE.wrongWayAfter,
    seed,
    random,
    now: 0,
    blink: true,
    hold: false,
    playerDriver: null,
    muted: false,
    finishShownAt: 0,
  };
}

let race = makeRace();

/** Put every car back on the grid and the clock back to zero. */
race.reset = function resetRace() {
  const fresh = makeRace();
  fresh.phase = race.phase;
  Object.assign(race, fresh);
  race.reset = resetRace;
  race.stepRace = stepRace;
  race.stepCountdown = stepCountdown;
  race.startRace = startRace;
};

/** The countdown: lights come on one a second, then GO. */
function stepCountdown(dt) {
  race.countdownT -= dt;
  // One light per second: 1 lit while T is in (2,3], 2 in (1,2], 3 in (0,1].
  const lit = race.countdownT <= 0 ? 3 : Math.max(0, Math.min(3, 3 - Math.floor(race.countdownT)));
  if (lit !== race.countdownLit) {
    race.countdownLit = lit;
    audio.countdownTick(false);
  }
  if (race.countdownT <= 0) {
    race.countdownT = 0;
    race.countdownGo = true;
    audio.countdownTick(true);
    race.phase = 'race';
    race.clockMs = 0;
    for (const car of race.cars) {
      car.lapStart = 0;
      car.lapTimes = [];
      car.bestLapMs = 0;
      car.lastLapMs = 0;
    }
  }
}

/** One race step for every car: player input in, rivals decide, all move. */
function stepRace(dt, playerInput) {
  race.clockMs += dt * 1000;
  const player = race.cars[0];
  const prev = race.cars.map((c) => c.distance);

  // The player drives; the rivals drive themselves.
  stepCar(player, playerInput, dt);
  if (player.drifting) audio.skid();
  for (let i = 1; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    const decision = driveAi(race.drivers[i], player.progress, race.now);
    stepCar(car, decision, dt);
  }

  // Bumpers are real: cars push each other around.
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      collideCars(race.cars[i], race.cars[j]);
    }
  }

  // Laps, positions and the finish.
  for (let i = 0; i < race.cars.length; i += 1) {
    trackProgress(race.cars[i], prev[i], race.clockMs, race.laps);
  }
  const order = [...race.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
  race.order = order;
  order.forEach((car, rank) => {
    race.positions[race.cars.indexOf(car)] = rank;
  });

  if (player.finished && race.phase === 'race') {
    race.finishDelay += dt;
    if (race.finishDelay > 1.4) {
      race.phase = 'finish';
      race.finishShownAt = race.clockMs;
      audio.finish();
    }
  }

  audio.engine(
    Math.min(1, Math.abs(player.speed) / player.def.topSpeed),
    playerInput.throttle,
  );
}

/** From the title into the lights. */
function startRace() {
  race.reset();
  race.phase = 'countdown';
  race.countdownT = RACE.countdownSeconds;
  race.countdownLit = 0;
  race.countdownGo = false;
  audio.unlock();
}

race.stepRace = stepRace;
race.stepCountdown = stepCountdown;
race.startRace = startRace;

if (shot !== '') {
  stageShot(shot, race);
}

// Screenshot capture for the entry: a page loaded with ?autosave=<name>.png
// sends its own rendered canvas back to the server that serves the game,
// which saves it under shots-raw/. The pixels are the game's own render,
// drawn by the browser that posts them — the same picture a screenshot tool
// would take, at the canvas's own 1280x720. Only runs with the parameter.
const autosave = params.get('autosave') || '';
if (autosave !== '') {
  setTimeout(() => {
    canvas.toBlob((blob) => {
      if (!blob) {
        document.title = 'save failed: no pixels';
        return;
      }
      fetch(`/shot?name=${encodeURIComponent(autosave)}`, { method: 'POST', body: blob })
        .then((r) => r.text())
        .then(() => {
          document.title = `saved ${autosave}`;
        })
        .catch(() => {
          document.title = 'save failed';
        });
    }, 'image/png');
  }, 900);
}

let last = performance.now();
let blinkAt = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  race.now += dt;
  if (now - blinkAt > 500) {
    race.blink = !race.blink;
    blinkAt = now;
  }

  if (!race.hold) {
    // Global keys, whatever the phase.
    if (input.pressed(['KeyM'])) {
      race.muted = audio.toggleMute();
    }
    if (input.pressed(['KeyR']) && race.phase !== 'title') {
      startRace();
    }

    if (race.phase === 'title') {
      if (input.pressed(['Enter', 'NumpadEnter']) || input.takeClicks().length > 0) {
        startRace();
      }
    } else if (race.phase === 'countdown') {
      stepCountdown(dt);
    } else if (race.phase === 'race') {
      if (input.pressed(['KeyP'])) {
        race.phase = 'paused';
      } else {
        stepRace(dt, input.driving());
      }
    } else if (race.phase === 'paused') {
      if (input.pressed(['KeyP'])) {
        race.phase = 'race';
      }
    } else if (race.phase === 'finish') {
      if (input.pressed(['Enter', 'NumpadEnter']) || input.takeClicks().length > 0) {
        startRace();
      }
    }
  }

  render(ctx, race);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
