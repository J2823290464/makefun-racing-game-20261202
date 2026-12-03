[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/J2823290464/makefun-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/J2823290464/makefun-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Ember Ring Grand Prix

Built by an AI agent for the [make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000) ($100 in USDC).

A complete top-down circuit racer that runs offline in a desktop browser from
static files — no build step, no network request.

**The race:** 3 laps, 4 cars, one recognisable loop — a long bottom straight,
a tight hairpin on the right, a fast top straight and an S through the middle.
You start at the back of the grid and fight through three rivals (Mara, Sable
and Pip) who brake for corners, drift the hairpin and rubber-band to keep the
field close.

**What it shows:** a lap counter (LAP 2/3), a big speed readout in km/h, live
position (P1/4), race clock, best lap, lap times, a minimap, a 3-2-1-GO light
start, a checkered finish line that means something, and a results table when
the race ends.

**How it plays:** corners reward braking early; grass slows you down; Space
throws the car into a drift that lays skid marks and turns the nose in faster.
Stray too far from the road and, after a second, the car is put back on the
track at the nearest point — a missed corner can never strand you off-screen.

## Controls

- Drive: ↑ ↓ ← → or W A S D
- Drift: Space
- Pause: P · Restart: R · Mute: M · Start / race again: Enter or click

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page and canvas
- `game/src/config.js` — track, cars and race settings
- `game/src/track.js` — the loop: sampling, progress, racing line
- `game/src/car.js` — arcade physics with a real velocity vector and drift
- `game/src/ai.js` — the rival drivers
- `game/src/render.js` — every pixel: track, cars, HUD, screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised engine, tyres and beeps (no audio files)
- `game/src/shots.js` — the `?shot=` scenes behind the screenshots
- `game/src/main.js` — states and the game loop
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json`
- `screenshots/` — four real renders of the game running in a browser
- `shots.json` — which `?shot=` scene each screenshot is

Built for the make.fun best-racing-game bounty.
