// Ember Coast Grand Prix: everything on screen. The static scenery
// (sea, sand, grass, asphalt loop, kerbs, trees, grandstand, gantry) is
// pre-baked once to an offscreen canvas; each frame paints that, the skid
// marks, the smoke, the five cars with distinct silhouettes, the HUD
// (lap, position, speed, times, mini-map) and the screens (title,
// countdown, paused, results). No game rules live here.
import {
  CARS, CAR_LENGTH, CAR_WIDTH, FIELD, KMH_PER_PX, LAPS, PALETTE,
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, TRACK_WIDTH,
} from './config.js';
import { createRandom } from './random.js';
import { boostPads, centrelinePoints, pointAt, startLine } from './track.js';

const HALF = TRACK_WIDTH / 2;

function fmtMs(ms) {
  if (!ms) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const mm = ms % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

function fmtRace(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor((ms % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${t}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');

  // ---- Pre-baked scenery -------------------------------------------------
  const bg = document.createElement('canvas');
  bg.width = FIELD.width;
  bg.height = FIELD.height;
  const b = bg.getContext('2d');
  const points = centrelinePoints();

  // Grass base with mow stripes.
  b.fillStyle = PALETTE.grass;
  b.fillRect(0, 0, FIELD.width, FIELD.height);
  b.fillStyle = PALETTE.grassDark;
  for (let x = 0; x < FIELD.width; x += 96) {
    if ((x / 96) % 2 === 0) b.fillRect(x, 0, 48, FIELD.height);
  }
  // Sea along the bottom edge, below the start straight.
  const seaGrad = b.createLinearGradient(0, 648, 0, FIELD.height);
  seaGrad.addColorStop(0, PALETTE.sea);
  seaGrad.addColorStop(1, PALETTE.seaDeep);
  b.fillStyle = seaGrad;
  b.fillRect(0, 648, FIELD.width, FIELD.height - 648);
  b.strokeStyle = 'rgba(255, 240, 200, 0.35)';
  b.lineWidth = 2;
  for (let i = 0; i < 7; i += 1) {
    b.beginPath();
    for (let x = 0; x <= FIELD.width; x += 24) {
      const y = 662 + i * 8 + Math.sin(x / 90 + i * 1.7) * 3;
      if (x === 0) b.moveTo(x, y);
      else b.lineTo(x, y);
    }
    b.stroke();
  }
  // Sand fringe between grass and sea.
  b.fillStyle = PALETTE.sand;
  b.fillRect(0, 640, FIELD.width, 10);

  // Asphalt: white edge, then asphalt, then dashed centre line.
  function strokePath(width, style, dash) {
    b.beginPath();
    b.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) b.lineTo(points[i][0], points[i][1]);
    b.closePath();
    b.lineWidth = width;
    b.strokeStyle = style;
    b.lineJoin = 'round';
    b.lineCap = 'round';
    b.setLineDash(dash || []);
    b.stroke();
    b.setLineDash([]);
  }
  strokePath(TRACK_WIDTH + 8, PALETTE.asphaltEdge);
  strokePath(TRACK_WIDTH, PALETTE.asphalt);
  strokePath(3, PALETTE.line, [20, 26]);

  // Kerbs on the tight corners: red/white blocks on both edges where the
  // road bends hard.
  for (let i = 0; i < points.length; i += 8) {
    const a = points[(i - 4 + points.length) % points.length];
    const c = points[(i + 4) % points.length];
    const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const prev = points[(i - 12 + points.length) % points.length];
    const turn = Math.abs(Math.atan2(c[1] - a[1], c[0] - a[0]) - Math.atan2(a[1] - prev[1], a[0] - prev[0]));
    if (turn < 0.14) continue;
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    for (const side of [-1, 1]) {
      b.fillStyle = (Math.floor(i / 8) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
      b.save();
      b.translate(points[i][0] + nx * side * (HALF + 2), points[i][1] + ny * side * (HALF + 2));
      b.rotate(ang);
      b.fillRect(-7, -4, 14, 8);
      b.restore();
    }
  }

  // Checkered start/finish line across the straight.
  const start = startLine();
  b.save();
  b.translate(start.x, start.y);
  b.rotate(start.angle);
  const cell = 9;
  for (let r = -5; r < 5; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      b.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
      b.fillRect(c * cell - cell, r * cell, cell, cell);
    }
  }
  b.restore();

  // Gantry over the start line.
  b.save();
  b.translate(start.x, start.y);
  b.rotate(start.angle);
  b.fillStyle = '#22262e';
  b.fillRect(-4, -HALF - 16, 8, 14);
  b.fillRect(-4, HALF + 2, 8, 14);
  b.fillStyle = '#f5a623';
  b.fillRect(-70, -HALF - 16, 140, 16);
  b.fillStyle = '#14181f';
  b.font = 'bold 11px sans-serif';
  b.textAlign = 'center';
  b.textBaseline = 'middle';
  b.fillText('EMBER COAST', 0, -HALF - 8);
  b.restore();

  // Pine forest: deterministic trees, kept off the road.
  const rng = createRandom(7);
  for (let i = 0; i < 90; i += 1) {
    const x = 40 + rng() * (FIELD.width - 80);
    const y = 60 + rng() * (FIELD.height - 140);
    let near = false;
    for (let j = 0; j < points.length; j += 6) {
      if (Math.hypot(points[j][0] - x, points[j][1] - y) < HALF + 26) { near = true; break; }
    }
    if (near) continue;
    b.fillStyle = '#2f5d33';
    b.beginPath();
    b.arc(x, y, 11 + rng() * 5, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = '#3f7a44';
    b.beginPath();
    b.arc(x - 3, y - 3, 7 + rng() * 3, 0, Math.PI * 2);
    b.fill();
  }

  // Grandstand beside the straight, with a crowd.
  b.fillStyle = '#2a2f38';
  roundRect(b, 380, 512, 260, 44, 6);
  b.fill();
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 22; c += 1) {
      b.fillStyle = ['#e5484d', '#f5f2e8', '#2ec4b6', '#f5a623'][Math.floor(rng() * 4)];
      b.beginPath();
      b.arc(392 + c * 11, 520 + r * 11, 3.4, 0, Math.PI * 2);
      b.fill();
    }
  }
  b.fillStyle = '#f5f2e8';
  b.font = 'bold 10px sans-serif';
  b.textAlign = 'center';
  b.fillText('GRANDSTAND', 510, 552);

  // ---- Per-frame drawing --------------------------------------------------
  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, CAR_LENGTH / 2 + 1, CAR_WIDTH / 2 + 1, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels (front pair steers a little with the car).
    ctx.fillStyle = '#141414';
    for (const [wx, wy] of [[9, -8], [9, 8], [-9, -8], [-9, 8]]) {
      ctx.fillRect(wx - 4, wy - 2.5, 8, 5);
    }
    // Body: tapered nose, wide tail, rear wing.
    const spec = car.spec;
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.moveTo(CAR_LENGTH / 2, 0);
    ctx.lineTo(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 2);
    ctx.lineTo(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 4, CAR_WIDTH / 2);
    ctx.lineTo(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 4, CAR_WIDTH + 4);
    // Cockpit + number.
    ctx.fillStyle = 'rgba(20, 24, 31, 0.9)';
    ctx.beginPath();
    ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(spec.number), -CAR_LENGTH / 2 + 8, 0);
    ctx.restore();
    // Player marker: a small amber triangle above the car.
    if (isPlayer) {
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 24);
      ctx.lineTo(car.x - 6, car.y - 32);
      ctx.lineTo(car.x + 6, car.y - 32);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHud(state, best) {
    const player = state.cars[0];
    ctx.fillStyle = PALETTE.hud;
    roundRect(ctx, 10, 10, FIELD.width - 20, 54, 10);
    ctx.fill();
    ctx.textBaseline = 'middle';
    // Lap + position.
    ctx.fillStyle = PALETTE.hudText;
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 26, 30);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = playerPosColor(state.playerPos);
    ctx.fillText(`P${state.playerPos}`, 150, 31);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '14px sans-serif';
    ctx.fillText(`TIME ${fmtRace(Math.round(state.elapsed * 1000))}`, 230, 24);
    ctx.fillText(`BEST ${fmtMs(best || state.bestLapMs)}`, 230, 46);
    if (state.lastLapMs) {
      ctx.fillText(`LAST ${fmtMs(state.lastLapMs)}`, 420, 24);
      ctx.fillText(`DRIFT +${Math.round(player.driftScore)}`, 420, 46);
    }
    // Speed, big on the right.
    ctx.textAlign = 'right';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${Math.round(Math.abs(player.speed) * KMH_PER_PX)}`, FIELD.width - 78, 30);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#c9c4b4';
    ctx.fillText('km/h', FIELD.width - 30, 32);
    // Speed bar under the number.
    const ratio = Math.min(Math.abs(player.speed) / 360, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(FIELD.width - 260, 52, 180, 5);
    ctx.fillStyle = player.boostTimer > 0 ? '#ffd166' : PALETTE.accent;
    ctx.fillRect(FIELD.width - 260, 52, 180 * ratio, 5);
    if (player.boostTimer > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('BOOST!', FIELD.width - 280, 32);
    }
    // Mini-map: the circuit outline with five car dots, bottom-right.
    const mapX = FIELD.width - 232;
    const mapY = FIELD.height - 118;
    ctx.fillStyle = 'rgba(12, 16, 24, 0.66)';
    roundRect(ctx, mapX - 8, mapY - 8, 224, 110, 10);
    ctx.fill();
    const sx = 208 / FIELD.width;
    const sy = 94 / FIELD.height;
    ctx.strokeStyle = 'rgba(245, 242, 232, 0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(mapX + points[0][0] * sx, mapY + points[0][1] * sy);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(mapX + points[i][0] * sx, mapY + points[i][1] * sy);
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.spec.color;
      ctx.beginPath();
      ctx.arc(mapX + car.x * sx, mapY + car.y * sy, car.index === 0 ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.index === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    // Wrong way warning.
    if (player.wrongWay) {
      ctx.fillStyle = '#e5484d';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WRONG WAY!', FIELD.width / 2, 108);
    }
    // Controls hint, bottom-left, small.
    ctx.fillStyle = 'rgba(245, 242, 232, 0.75)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('↑ accelerate · ↓ brake · ← → steer · SPACE drift · P pause · M mute · R restart', 16, FIELD.height - 14);
  }

  function playerPosColor(pos) {
    return pos === 1 ? '#ffd166' : pos <= 3 ? '#f5f2e8' : '#e5484d';
  }

  function drawCountdown(state) {
    const step = state.countdownStep;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Three lights.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = step <= 3 - i && step > 0 ? '#e5484d' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(FIELD.width / 2 - 44 + i * 44, 250, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 92px sans-serif';
    ctx.fillText(step > 0 ? String(step) : 'GO!', FIELD.width / 2, 360);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#f5f2e8';
    ctx.fillText('Hold ↑ to launch — first to 3 laps wins', FIELD.width / 2, 440);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5a623';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('EMBER COAST', FIELD.width / 2, 210);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('G R A N D   P R I X', FIELD.width / 2, 258);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#d8d2c2';
    ctx.fillText('Three laps around a sunset cliff circuit. Five cars. One winner.', FIELD.width / 2, 300);
    ctx.fillText('Brake early for the hairpin, drift the S-bends, ride the boost pads.', FIELD.width / 2, 326);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('↑ accelerate   ↓ brake   ← → steer   SPACE drift', FIELD.width / 2, 380);
    ctx.fillText('P pause   ·   M mute   ·   R restart', FIELD.width / 2, 406);
    if (best) {
      ctx.font = '15px sans-serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`Best lap ${fmtMs(best)}`, FIELD.width / 2, 440);
    }
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#f5a623';
    const blink = Math.floor(state.elapsed * 2) % 2 === 0;
    if (blink) ctx.fillText('Press SPACE or click to start', FIELD.width / 2, 500);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.font = '17px sans-serif';
    ctx.fillText('P or SPACE to resume  ·  R to restart', FIELD.width / 2, FIELD.height / 2 + 34);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const panelW = 560;
    const panelH = 380;
    const px = (FIELD.width - panelW) / 2;
    const py = (FIELD.height - panelH) / 2;
    ctx.fillStyle = 'rgba(16, 20, 28, 0.94)';
    roundRect(ctx, px, py, panelW, panelH, 14);
    ctx.fill();
    ctx.strokeStyle = '#f5a623';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const playerRow = state.results ? state.results.findIndex((r) => r.isPlayer) : -1;
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(playerRow === 0 ? 'YOU WIN!' : `P${playerRow + 1} — RACE OVER`, FIELD.width / 2, py + 44);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#d8d2c2';
    ctx.fillText(`Best lap ${fmtMs(best || state.bestLapMs)}`, FIELD.width / 2, py + 76);
    if (state.results) {
      ctx.textAlign = 'left';
      ctx.font = 'bold 17px sans-serif';
      state.results.forEach((row, i) => {
        const y = py + 116 + i * 40;
        if (row.isPlayer) {
          ctx.fillStyle = 'rgba(245, 166, 35, 0.22)';
          roundRect(ctx, px + 18, y - 18, panelW - 36, 36, 8);
          ctx.fill();
        }
        ctx.fillStyle = row.color;
        ctx.beginPath();
        ctx.arc(px + 48, y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14181f';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(row.number), px + 48, y);
        ctx.fillStyle = '#f5f2e8';
        ctx.font = 'bold 17px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${i + 1}. ${row.name}`, px + 70, y);
        ctx.textAlign = 'right';
        ctx.fillText(fmtMs(row.ms), px + panelW - 30, y);
      });
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#f5a623';
    ctx.fillText('Press R or click to race again', FIELD.width / 2, py + panelH - 28);
  }

  function draw(state, screen, best) {
    ctx.drawImage(bg, 0, 0);
    // Boost pads glow.
    const t = Date.now() / 300;
    for (const pad of boostPads()) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = `rgba(255, 209, 102, ${0.35 + 0.2 * Math.sin(t)})`;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 16 - 4, -22);
        ctx.lineTo(i * 16 + 10, 0);
        ctx.lineTo(i * 16 - 4, 22);
        ctx.lineTo(i * 16 + 2, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    // Skid marks (dark, fading with life).
    for (const s of state.skids) {
      if (!s.active) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = `rgba(20, 20, 22, ${0.12 + 0.38 * (s.life / 6)})`;
      ctx.fillRect(-7, -2, 14, 4);
      ctx.restore();
    }
    // Smoke puffs.
    for (const s of state.smoke) {
      if (!s.active) continue;
      ctx.fillStyle = `rgba(230, 230, 225, ${0.28 * (s.life / 0.7)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cars: rivals first, player last so the marker stays visible.
    for (const car of state.cars) if (car.index !== 0) drawCar(car, false);
    drawCar(state.cars[0], true);
    // Drift score popups.
    for (const p of state.popups) {
      if (!p.active) continue;
      ctx.fillStyle = `rgba(255, 209, 102, ${Math.min(p.life, 1)})`;
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, p.x, p.y);
    }
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_PLAY && state.phase === 1) drawCountdown(state);
  }

  return { draw, fmtMs, fmtRace };
}
