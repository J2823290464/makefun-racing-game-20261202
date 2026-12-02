// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays
// the real rules forward from a fresh grid for a fixed stretch, steered by
// the same driver the rivals use, so the frame is what a real race looks
// like — and the same seed always stages the same frame. After staging the
// scene holds still: the picture is taken, not the race.
import { driveAi, makeDriver } from './ai.js';
import { mulberry32 } from './config.js';

const STEP = 1 / 60;

/** Drive the player's car with the AI for one step; returns its input. */
function autopilotInput(race, now) {
  const player = race.cars[0];
  if (!race.playerDriver) race.playerDriver = makeDriver(player, race.random);
  return driveAi(race.playerDriver, player.progress, now);
}

/**
 * Stage the named scene on a fresh race and return the phase to draw.
 * Any other name stages the title screen.
 */
export function stageShot(name, race) {
  race.reset();
  const seed = race.seed || 1;
  race.random = mulberry32(seed);
  race.playerDriver = makeDriver(race.cars[0], race.random);

  if (name === 'start') {
    race.phase = 'countdown';
    race.countdownT = 1.4; // two lights lit, the third about to come on
    race.countdownLit = 2;
    race.hold = true;
    return;
  }

  // Every driving scene starts with the lights: run the countdown through,
  // then race on autopilot.
  race.phase = 'countdown';
  race.countdownT = 0.01;
  race.stepCountdown(0.02);

  if (name === 'drift') {
    // Race until the player is sliding through a sharp corner, then hold
    // the frame with the skid marks fresh on the road.
    for (let i = 0; i < 60 / STEP; i += 1) {
      race.now += STEP;
      const input = autopilotInput(race, race.now);
      race.stepRace(STEP, input);
      const player = race.cars[0];
      if (player.drifting && Math.abs(player.speed) > 300 && player.skid.length > 12) {
        for (let k = 0; k < 24; k += 1) {
          race.now += STEP;
          race.stepRace(STEP, autopilotInput(race, race.now));
        }
        break;
      }
      if (race.phase !== 'race') break;
    }
    race.hold = true;
    return;
  }

  if (name === 'finish') {
    // A whole race, quickly: the autopilot drives all three laps.
    for (let i = 0; i < 150 / STEP; i += 1) {
      race.now += STEP;
      const input = autopilotInput(race, race.now);
      race.stepRace(STEP, input);
      if (race.phase === 'finish') break;
    }
    race.hold = true;
    return;
  }

  // 'race' (and anything else): mid-race, lap two, the pack still together.
  for (let i = 0; i < 30 / STEP; i += 1) {
    race.now += STEP;
    const input = autopilotInput(race, race.now);
    race.stepRace(STEP, input);
    const player = race.cars[0];
    if (player.lap >= 2 && player.distance > 900) break;
    if (race.phase !== 'race') break;
  }
  race.hold = true;
}
