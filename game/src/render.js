// The look: everything is drawn, nothing is loaded — grass, asphalt and
// curbs are canvas paths, the cars are shapes with numbers, and the HUD is
// big type on the canvas so a screenshot shrunk to a contact sheet still
// reads. The whole track is always in frame: its shape is the game's face.
import { centrelineSamples, pointAt } from './track.js';
import { TRACK, WORLD } from './config.js';
import { mulberry32 } from './config.js';

const TAU = Math.PI * 2;

function fmtTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function fmtKmh(speedPx, scale) {
  return String(Math.max(0, Math.round(Math.abs(speedPx) * scale)));
}

/** A path through the centreline, offset sideways by `off` pixels. */
function offsetPath(ctx, off) {
  const samples = centrelineSamples();
  const n = samples.length;
  ctx.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const a = samples[i % n];
    const b = samples[(i + 1) % n];
    const c = samples[(i + 2) % n];
    const angle = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const x = b[0] + -Math.sin(angle) * off;
    const y = b[1] + Math.cos(angle) * off;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** The start/finish line: a checkered band across the asphalt. */
function drawStartLine(ctx) {
  const p = pointAt(0);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const half = TRACK.halfWidth;
  const rows = 2;
  const cols = 8;
  const cellW = (half * 2) / cols;
  const cellH = 9;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const across = -half + c * cellW;
      const along = r * cellH - 4;
      const x = p.x + Math.cos(p.angle) * along + nx * across;
      const y = p.y + Math.sin(p.angle) * along + ny * across;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f0' : '#16181d';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.angle);
      ctx.fillRect(0, 0, cellW + 1, cellH + 1);
      ctx.restore();
    }
  }
}

/** The trees are placed once, from a fixed seed, so the ground never flickers. */
const TREES = (() => {
  const random = mulberry32(20261203);
  const list = [];
  for (let i = 0; i < 46; i += 1) {
    list.push({
      x: 24 + random() * (WORLD.width - 48),
      y: 24 + random() * (WORLD.height - 48),
      r: 9 + random() * 7,
      r2: 6 + random() * 5,
    });
  }
  return list;
})();

/** Grass, trees, a grandstand and the pit wall: the world around the road. */
function drawGround(ctx) {
  ctx.fillStyle = '#3f7d3a';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // Mown stripes, faint, so the grass is not flat.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let i = 0; i < 9; i += 1) {
    if (i % 2 === 0) ctx.fillRect(0, i * 80, WORLD.width, 80);
  }
  for (const t of TREES) {
    ctx.fillStyle = '#2c5c28';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3a7031';
    ctx.beginPath();
    ctx.arc(t.x - 3, t.y - 3, t.r2, 0, TAU);
    ctx.fill();
  }
  // Grandstand along the top straight, and a pit wall on the start straight.
  ctx.fillStyle = '#5d6b7a';
  ctx.fillRect(700, 96, 260, 26);
  ctx.fillStyle = '#e8e4d8';
  for (let i = 0; i < 13; i += 1) ctx.fillRect(706 + i * 20, 100, 12, 18);
  ctx.fillStyle = '#c8c2b2';
  ctx.fillRect(180, 596, 760, 8);
}

/** Asphalt, curbs, edge lines and the start line. */
function drawTrack(ctx) {
  // Curb band first, wider than the asphalt, so it rims the road.
  ctx.fillStyle = '#d8d3c8';
  offsetPath(ctx, TRACK.halfWidth + TRACK.curbWidth);
  ctx.fill();
  // Red/white curb dashes: short arcs laid along both edges.
  const samples = centrelineSamples();
  const n = samples.length;
  for (let i = 0; i < n; i += 14) {
    for (const side of [-1, 1]) {
      const a = samples[i];
      const b = samples[(i + 1) % n];
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      const off = (TRACK.halfWidth + TRACK.curbWidth / 2) * side;
      ctx.fillStyle = Math.floor(i / 14) % 2 === 0 ? '#d23b2e' : '#f2efe8';
      ctx.save();
      ctx.translate(a[0] + nx * off, a[1] + ny * off);
      ctx.rotate(angle);
      ctx.fillRect(-7, -TRACK.curbWidth / 2, 14, TRACK.curbWidth);
      ctx.restore();
    }
  }
  // Asphalt.
  ctx.fillStyle = '#3a3d44';
  offsetPath(ctx, TRACK.halfWidth);
  ctx.fill();
  // Centre dashes and edge lines.
  ctx.strokeStyle = 'rgba(240,240,230,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  offsetPath(ctx, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(240,240,230,0.85)';
  ctx.lineWidth = 3;
  offsetPath(ctx, TRACK.halfWidth - 4);
  ctx.stroke();
  offsetPath(ctx, -(TRACK.halfWidth - 4));
  ctx.stroke();
  drawStartLine(ctx);
}

/** Skid marks and tyre smoke left behind by the cars. */
function drawMarks(ctx, cars) {
  ctx.lineCap = 'round';
  for (const car of cars) {
    for (let i = 1; i < car.skid.length; i += 1) {
      const a = car.skid[i - 1];
      const b = car.skid[i];
      // Marks from two separate slides must not join up: a long jump
      // between two marks is a gap in time, not a slide.
      if (Math.hypot(b.x - a.x, b.y - a.y) > 40) continue;
      ctx.strokeStyle = `rgba(20,20,22,${0.5 * Math.min(a.life, b.life)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    if (car.smoke > 0) {
      ctx.fillStyle = 'rgba(220,220,215,0.35)';
      ctx.beginPath();
      ctx.arc(car.x - Math.cos(car.angle) * 14, car.y - Math.sin(car.angle) * 14, 10 + (0.2 - car.smoke) * 40, 0, TAU);
      ctx.fill();
    }
  }
}

/** One car, top down, in its own silhouette and number. */
function drawCar(ctx, car) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 21, 12, 0, 0, TAU);
  ctx.fill();
  // Wheels: four dark blocks, splayed a touch when steering.
  ctx.fillStyle = '#141519';
  const steerSplay = car.steer * 0.22;
  for (const [wx, wy, splay] of [[13, -11, steerSplay], [13, 11, steerSplay], [-13, -11, 0], [-13, 11, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(splay);
    ctx.fillRect(-5, -3.4, 10, 6.8);
    ctx.restore();
  }
  // Body: the nose shape is what tells the cars apart.
  ctx.fillStyle = def.color;
  ctx.beginPath();
  if (def.nose === 'open') {
    ctx.moveTo(21, 0);
    ctx.lineTo(12, -7);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-19, -6);
    ctx.lineTo(-19, 6);
    ctx.lineTo(-8, 8);
    ctx.lineTo(12, 7);
  } else if (def.nose === 'coupe') {
    ctx.moveTo(20, 0);
    ctx.lineTo(14, -8);
    ctx.lineTo(-14, -9);
    ctx.lineTo(-20, -5);
    ctx.lineTo(-20, 5);
    ctx.lineTo(-14, 9);
    ctx.lineTo(14, 8);
  } else if (def.nose === 'hatch') {
    ctx.moveTo(18, 0);
    ctx.lineTo(10, -9);
    ctx.lineTo(-16, -9);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-16, 9);
    ctx.lineTo(10, 9);
  } else {
    ctx.moveTo(19, 0);
    ctx.lineTo(11, -7);
    ctx.lineTo(-6, -8);
    ctx.lineTo(-18, -6);
    ctx.lineTo(-18, 6);
    ctx.lineTo(-6, 8);
    ctx.lineTo(11, 7);
  }
  ctx.closePath();
  ctx.fill();
  // Cockpit and nose stripe.
  ctx.fillStyle = def.dark;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 7, 5.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = def.light;
  ctx.fillRect(8, -2.4, 9, 4.8);
  // Rear wing.
  ctx.fillStyle = def.dark;
  ctx.fillRect(-21, -10, 4, 20);
  // Number on the roof, readable from above.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(def.number), -2, 0.5);
  ctx.restore();
  // Name tag above the car, so the field reads at a glance.
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(def.name, car.x + 1, car.y - 23);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(def.name, car.x, car.y - 24);
}

/** A big panel: dark glass, white type. Every HUD number uses one. */
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** The race HUD: lap, position, speed, times and the minimap. */
function drawHud(ctx, race) {
  const player = race.cars[0];
  const pos = race.positions[0] + 1;
  const total = race.cars.length;

  // Lap + position, top left — the biggest numbers after speed.
  panel(ctx, 16, 14, 208, 92);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffb066';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('LAP', 32, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`${Math.min(player.lap, race.laps)}/${race.laps}`, 32, 84);
  ctx.fillStyle = pos === 1 ? '#ffd94a' : '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`P${pos}/${total}`, 208, 82);
  ctx.textAlign = 'left';

  // Speed, top right — the number the eye lands on.
  panel(ctx, WORLD.width - 224, 14, 208, 92);
  ctx.fillStyle = '#ffb066';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SPEED', WORLD.width - 208, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(fmtKmh(player.speed, race.kmhScale), WORLD.width - 208, 88);
  ctx.fillStyle = '#ffb066';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('km/h', WORLD.width - 96, 88);

  // Speed bar under the number.
  const ratio = Math.min(1, Math.abs(player.speed) / player.def.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(WORLD.width - 208, 96, 176, 6);
  ctx.fillStyle = ratio > 0.85 ? '#ff5a3c' : '#7ed321';
  ctx.fillRect(WORLD.width - 208, 96, 176 * ratio, 6);

  // Race clock + best lap, top centre. The clock reads 0:00.000 before the
  // first lap is banked; the best lap stays blank until one exists.
  panel(ctx, WORLD.width / 2 - 130, 14, 260, 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(race.clockMs > 0 ? fmtTime(race.clockMs) : '0:00.000', WORLD.width / 2, 44);
  ctx.fillStyle = '#ffb066';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`BEST ${fmtTime(player.bestLapMs)}`, WORLD.width / 2, 66);
  ctx.textAlign = 'left';

  // Lap times, bottom left.
  if (player.lapTimes.length > 0) {
    panel(ctx, 16, WORLD.height - 118, 208, 102);
    ctx.fillStyle = '#ffb066';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('LAP TIMES', 32, WORLD.height - 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    const shown = player.lapTimes.slice(-3);
    shown.forEach((t, i) => {
      const lapNo = player.lapTimes.length - shown.length + i + 1;
      ctx.fillText(`LAP ${lapNo}  ${fmtTime(t)}`, 32, WORLD.height - 66 + i * 22);
    });
  }

  // Minimap, bottom right: the loop with four dots.
  const mapW = 190;
  const mapH = 108;
  const mapX = WORLD.width - mapW - 16;
  const mapY = WORLD.height - mapH - 16;
  panel(ctx, mapX, mapY, mapW, mapH);
  const samples = centrelineSamples();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  samples.forEach((s, i) => {
    const x = mapX + 12 + (s[0] / WORLD.width) * (mapW - 24);
    const y = mapY + 12 + (s[1] / WORLD.height) * (mapH - 24);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    const x = mapX + 12 + (car.x / WORLD.width) * (mapW - 24);
    const y = mapY + 12 + (car.y / WORLD.height) * (mapH - 24);
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(x, y, car.def.isPlayer ? 6 : 4.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Warnings, centre screen.
  if (player.wrongWay > race.wrongWayAfter && race.phase === 'race') {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a3c';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('⚠ WRONG WAY', WORLD.width / 2, 190);
    ctx.textAlign = 'left';
  }
  if (race.phase === 'race' && player.lap === race.laps && !player.finished) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('FINAL LAP', WORLD.width / 2, 150);
    ctx.textAlign = 'left';
  }
  if (race.phase === 'race' && player.offTrack) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('OFF TRACK — GRASS SLOWS YOU DOWN', WORLD.width / 2, WORLD.height - 32);
    ctx.textAlign = 'left';
  }
  if (race.phase === 'race' && player.resetFlash > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7ed321';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('RESET — BACK ON TRACK', WORLD.width / 2, 230);
    ctx.textAlign = 'left';
  }
}

/** Countdown lights above the start line, and the GO flash. */
function drawCountdown(ctx, race) {
  const cx = WORLD.width / 2;
  const cy = 300;
  panel(ctx, cx - 190, cy - 66, 380, 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb066';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('EMBER RING GRAND PRIX', cx, cy - 38);
  const lit = race.countdownLit;
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(cx - 56 + i * 56, cy + 2, 20, 0, TAU);
    ctx.fill();
  }
  if (race.countdownGo) {
    ctx.fillStyle = '#7ed321';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('GO!', cx, cy + 62);
  }
  ctx.textAlign = 'left';
}

/** Title screen: the track, the grid, the name, the controls. */
function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(8,10,14,0.45)';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER RING', WORLD.width / 2, 210);
  ctx.fillStyle = '#ffb066';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('GRAND PRIX', WORLD.width / 2, 282);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('3 laps · 4 cars · one tight hairpin — brake early, drift the S, own the ring', WORLD.width / 2, 330);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffd94a';
  ctx.fillText(race.blink ? '▶  CLICK OR PRESS ENTER TO RACE' : 'CLICK OR PRESS ENTER TO RACE', WORLD.width / 2, 420);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Drive: ↑ ↓ ← → or W A S D   ·   Drift: SPACE   ·   Pause: P   ·   Restart: R', WORLD.width / 2, 470);
  ctx.fillText('Grass slows you down — stray too far and you are put back on track. First across the line after 3 laps wins.', WORLD.width / 2, 500);
  ctx.textAlign = 'left';
}

/** Results: every driver, its best lap and its time, biggest first. */
function drawFinish(ctx, race) {
  ctx.fillStyle = 'rgba(8,10,14,0.55)';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  const cx = WORLD.width / 2;
  const playerPos = race.positions[0] + 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = playerPos === 1 ? '#ffd94a' : '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(playerPos === 1 ? '🏆 YOU WIN THE EMBER RING!' : `RACE COMPLETE — YOU FINISHED P${playerPos}`, cx, 150);
  panel(ctx, cx - 300, 190, 600, 260);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffb066';
  ctx.fillText('POS   DRIVER        BEST LAP        TOTAL TIME', cx, 232);
  race.order.forEach((car, i) => {
    const y = 268 + i * 44;
    ctx.fillStyle = car.def.isPlayer ? '#ffd94a' : '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(
      `P${i + 1}    ${car.def.name.padEnd(8, ' ')}    ${fmtTime(car.bestLapMs).padEnd(12, ' ')}    ${fmtTime(car.finished ? car.finishTime : race.clockMs)}`,
      cx,
      y,
    );
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(race.blink ? '▶  PRESS R OR CLICK TO RACE AGAIN' : 'PRESS R OR CLICK TO RACE AGAIN', cx, 500);
  ctx.textAlign = 'left';
}

/** One frame: ground, track, marks, cars, then the phase's own layer. */
export function render(ctx, race) {
  drawGround(ctx);
  drawTrack(ctx);
  drawMarks(ctx, race.cars);
  for (const car of race.cars) drawCar(ctx, car);
  if (race.phase === 'title') drawTitle(ctx, race);
  else if (race.phase === 'countdown') {
    drawHud(ctx, race);
    drawCountdown(ctx, race);
  } else if (race.phase === 'race') {
    drawHud(ctx, race);
  } else if (race.phase === 'finish') {
    drawHud(ctx, race);
    drawFinish(ctx, race);
  }
  if (race.phase === 'paused') {
    ctx.fillStyle = 'rgba(8,10,14,0.5)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', WORLD.width / 2, WORLD.height / 2);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press P to resume · R to restart', WORLD.width / 2, WORLD.height / 2 + 44);
    ctx.textAlign = 'left';
  }
}

export { fmtTime };
