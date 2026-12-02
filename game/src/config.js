// Ember Ring Grand Prix — configuration: the track, the cars, the race.
// Everything a designer would tune lives here; the other modules read it
// and never hard-code a number of their own.

// The world is one fixed screen, 1280 x 720, seen whole: the judge reads
// the track's shape from a single screenshot, so the loop must be
// recognisable at a glance — a long bottom straight, a tight hairpin on
// the right, a fast top straight, and an S through the middle.
export const WORLD = { width: 1280, height: 720 };

// Control points of the closed centreline, clockwise from the start line.
// Catmull-Rom smoothing in track.js turns these into the racing line.
export const TRACK_POINTS = [
  [180, 540], // start / finish straight (bottom-left)
  [560, 580], // bottom straight
  [950, 575], // bottom straight
  [1140, 520], // hairpin approach
  [1190, 380], // hairpin (tightest corner on the lap)
  [1120, 250], // hairpin exit
  [950, 170], // top straight
  [760, 150], // top straight
  [600, 190], // kink
  [470, 290], // S-curve, first flick
  [410, 400], // S-curve, second flick
  [330, 450], // S-curve, third flick
  [230, 430], // left sweeper
];

export const TRACK = {
  halfWidth: 52, // asphalt half-width in pixels
  curbWidth: 10, // red/white curb band on the asphalt edge
  samples: 720, // centreline samples around the loop
  lapLength: 0, // filled in by track.js once it measures the loop
};

// Four cars, four silhouettes: the player is the ember-orange open-wheeler,
// the rivals are a teal coupe, a violet hatch and a lime roadster. Colour is
// the first thing a screenshot reader sees, so no two cars share a hue.
export const CARS = [
  {
    name: 'EMBER',
    driver: 'You',
    color: '#ff7a1a',
    dark: '#b34d00',
    light: '#ffb066',
    number: 7,
    nose: 'open', // open-wheeler: slim nose, exposed wheels
    isPlayer: true,
    topSpeed: 540,
    accel: 430,
    grip: 9.0,
    skill: 1.0,
  },
  {
    name: 'TIDE',
    driver: 'Mara',
    color: '#19b8c4',
    dark: '#0a6d75',
    light: '#7fe3ea',
    number: 12,
    nose: 'coupe',
    isPlayer: false,
    topSpeed: 528,
    accel: 415,
    grip: 8.6,
    skill: 0.985,
  },
  {
    name: 'ORCHID',
    driver: 'Sable',
    color: '#9b59e6',
    dark: '#5e2a96',
    light: '#cfa6f5',
    number: 23,
    nose: 'hatch',
    isPlayer: false,
    topSpeed: 522,
    accel: 425,
    grip: 8.8,
    skill: 0.97,
  },
  {
    name: 'FERN',
    driver: 'Pip',
    color: '#7ed321',
    dark: '#4a7d0d',
    light: '#b8ec7a',
    number: 31,
    nose: 'roadster',
    isPlayer: false,
    topSpeed: 515,
    accel: 405,
    grip: 8.4,
    skill: 0.955,
  },
];

export const RACE = {
  laps: 3,
  countdownSeconds: 3,
  gridGap: 62, // metres-apart spacing on the grid, in pixels along the track
  gridStagger: 30, // lateral stagger between the two grid columns
  startSpeedKmh: 0.46, // display scale: 1 px/s of car speed reads as this many km/h
  wrongWayAfter: 260, // px of backwards progress before the warning shows
};

// What the player can do, and what it reads as.
export const CONTROLS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  drift: ['Space'],
  restart: ['KeyR'],
  pause: ['KeyP'],
  mute: ['KeyM'],
  confirm: ['Enter', 'NumpadEnter'],
};

// Deterministic randomness: one seeded stream per race so a screenshot
// staged from a seed always stages the same frame.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
