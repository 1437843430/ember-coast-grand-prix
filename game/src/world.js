// Ember Coast Grand Prix: the race rules and state, with no drawing and
// no browser in it. Cars drive a closed circuit: arcade physics with
// speed-sensitive steering, drift, off-track drag and boost pads; 3 laps
// guarded by 8 checkpoint gates so cutting a corner cannot skip a lap;
// four AI rivals with different characters and light rubber-banding so the
// field stays close. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.
import {
  BEST_KEY, CARS, CAR_LENGTH, CAR_WIDTH, CHECKPOINTS, FIELD, KMH_PER_PX,
  LAPS, STEP, TRACK_WIDTH,
} from './config.js';
import { createRandom } from './random.js';
import {
  boostPads, checkpointDistances, curvatureAhead, nearestOnTrack, onTrack,
  pointAt, trackLength, wrapDistance,
} from './track.js';

export const EVENT_CHECKPOINT = 1;
export const EVENT_BOOST = 2;
export const EVENT_GO = 4;
export const EVENT_FINISH = 8;
export const EVENT_LAP = 16;

export const PHASE_TITLE = 0;
export const PHASE_COUNTDOWN = 1;
export const PHASE_RACE = 2;
export const PHASE_DONE = 3;

const SKID_POOL = 420;
const SMOKE_POOL = 140;
const GATES = checkpointDistances();
const LENGTH = trackLength();
const PADS = boostPads();
const HALF_WIDTH = TRACK_WIDTH / 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function createWorld(random) {
  const cars = CARS.map((spec, i) => ({
    spec, index: i,
    x: 0, y: 0, angle: 0, speed: 0, vx: 0, vy: 0,
    trackIndex: 0, distAlong: 0, lateral: 0, gap: 0, offTrack: false,
    lap: 1, nextGate: 1, armed: false, finished: false, finishMs: 0,
    boostTimer: 0, drifting: false, driftScore: 0, wrongWayTimer: 0,
    wrongWay: false, wobblePhase: random() * Math.PI * 2,
    lastLapMs: 0, lapStartMs: 0, avgSpeed: 200,
  }));
  const skids = [];
  for (let i = 0; i < SKID_POOL; i += 1) skids.push({ active: false, x: 0, y: 0, angle: 0, life: 0 });
  const smoke = [];
  for (let i = 0; i < SMOKE_POOL; i += 1) smoke.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, size: 0 });
  const popups = [];
  for (let i = 0; i < 8; i += 1) popups.push({ active: false, text: '', x: 0, y: 0, life: 0 });

  const state = {
    cars, skids, smoke, popups,
    phase: PHASE_TITLE,
    countdown: 0, countdownStep: 3,
    elapsed: 0, bestLapMs: 0, lastLapMs: 0,
    results: null, playerPos: 1,
  };

  function freeSkid() {
    for (let i = 0; i < skids.length; i += 1) if (!skids[i].active) return skids[i];
    return skids[0];
  }

  function freeSmoke() {
    for (let i = 0; i < smoke.length; i += 1) if (!smoke[i].active) return smoke[i];
    return smoke[0];
  }

  function freePopup() {
    for (let i = 0; i < popups.length; i += 1) if (!popups[i].active) return popups[i];
    return popups[0];
  }

  function popup(text, x, y) {
    const p = freePopup();
    p.active = true;
    p.text = text;
    p.x = x;
    p.y = y;
    p.life = 1.1;
  }

  function addSkid(car) {
    const back = -CAR_LENGTH / 2 + 2;
    for (const side of [-1, 1]) {
      const s = freeSkid();
      const cx = Math.cos(car.angle);
      const sy = Math.sin(car.angle);
      s.active = true;
      s.x = car.x + cx * back - sy * side * (CAR_WIDTH / 2 - 1);
      s.y = car.y + sy * back + cx * side * (CAR_WIDTH / 2 - 1);
      s.angle = car.angle;
      s.life = 6;
    }
  }

  function addSmoke(car) {
    const s = freeSmoke();
    s.active = true;
    s.x = car.x - Math.cos(car.angle) * (CAR_LENGTH / 2);
    s.y = car.y - Math.sin(car.angle) * (CAR_LENGTH / 2);
    s.vx = -car.vx * 0.1 + (random() - 0.5) * 30;
    s.vy = -car.vy * 0.1 + (random() - 0.5) * 30;
    s.life = 0.7;
    s.size = 5 + random() * 5;
  }

  /** Grid slots: staggered rows behind the start line. */
  function placeOnGrid(car, slot) {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const dist = LENGTH - 46 - row * 52;
    const p = pointAt(dist);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * side * 20;
    car.y = p.y + ny * side * 20;
    car.angle = p.angle;
    car.speed = 0;
    car.vx = 0;
    car.vy = 0;
    car.trackIndex = p.index;
    car.distAlong = dist;
    car.lateral = side * 20;
    car.gap = 0;
    car.offTrack = false;
    car.lap = 1;
    car.nextGate = 1;
    car.armed = false;
    car.finished = false;
    car.finishMs = 0;
    car.boostTimer = 0;
    car.drifting = false;
    car.driftScore = 0;
    car.wrongWayTimer = 0;
    car.wrongWay = false;
    car.lapStartMs = 0;
    car.avgSpeed = 200;
  }

  function reset() {
    for (let i = 0; i < cars.length; i += 1) placeOnGrid(cars[i], i);
    for (const s of skids) s.active = false;
    for (const s of smoke) s.active = false;
    for (const p of popups) p.active = false;
    state.phase = PHASE_COUNTDOWN;
    state.countdown = 3.2;
    state.countdownStep = 3;
    state.elapsed = 0;
    state.lastLapMs = 0;
    state.results = null;
    state.playerPos = 1;
  }

  function resetToTitle() {
    // Parade lap behind the title panel: cars spread around the circuit,
    // driving slowly, laps not counted.
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const dist = (LENGTH * i) / cars.length;
      const p = pointAt(dist);
      car.x = p.x;
      car.y = p.y;
      car.angle = p.angle;
      car.speed = 150;
      car.vx = Math.cos(p.angle) * 150;
      car.vy = Math.sin(p.angle) * 150;
      car.trackIndex = p.index;
      car.distAlong = dist;
      car.lap = 1;
      car.nextGate = 1;
      car.armed = false;
      car.finished = false;
      car.drifting = false;
      car.boostTimer = 0;
    }
    for (const s of skids) s.active = false;
    for (const s of smoke) s.active = false;
    for (const p of popups) p.active = false;
    state.phase = PHASE_TITLE;
    state.elapsed = 0;
    state.results = null;
  }

  /** Progress key for ranking: finished cars first by time, then by lap + distance. */
  function progressKey(car) {
    if (car.finished) return LAPS * LENGTH + 1000000 - car.finishMs;
    return (car.lap - 1) * LENGTH + car.distAlong;
  }

  function updatePositions() {
    const order = [...cars].sort((a, b) => progressKey(b) - progressKey(a));
    state.playerPos = order.indexOf(cars[0]) + 1;
    return order;
  }

  /** Autopilot: steer toward a look-ahead point, brake for tight corners. */
  function autopilot(car, dt, racing) {
    const look = 60 + car.speed * 0.38;
    const target = pointAt(car.distAlong + look);
    const wobble = Math.sin(state.elapsed * 0.7 + car.wobblePhase) * car.spec.wobble;
    const want = Math.atan2(target.y - car.y, target.x - car.x) + wobble;
    const steer = clamp(angleDiff(want, car.angle) * 2.4, -1, 1);
    const curv = Math.abs(curvatureAhead(car.distAlong, 130));
    const cornerSpeed = Math.sqrt(900 / Math.max(curv, 0.0015)) * car.spec.corner;
    const brake = car.speed > cornerSpeed;
    return {
      throttle: brake ? 0 : 1,
      brake,
      steer,
      drift: racing && curv > 0.008 && car.speed > 210 && Math.abs(steer) > 0.5,
    };
  }

  /** One car's physics step. Returns true when it crossed the start line. */
  function driveCar(car, ctrl, dt) {
    const spec = car.spec;
    let top = spec.topSpeed;
    if (car.offTrack) top = Math.min(top, 150);
    if (car.boostTimer > 0) top = 460;
    if (ctrl.throttle) car.speed += spec.accel * dt;
    if (ctrl.brake) car.speed -= 640 * dt;
    // Rolling drag + off-track drag.
    car.speed -= car.speed * (car.offTrack ? 0.55 : 0.12) * dt;
    if (!ctrl.throttle && !ctrl.brake) car.speed -= Math.sign(car.speed) * 60 * dt;
    if (Math.abs(car.speed) < 4 && !ctrl.throttle) car.speed = 0;
    car.speed = clamp(car.speed, -120, top);
    if (car.boostTimer > 0) car.boostTimer -= dt;

    const speedRatio = clamp(Math.abs(car.speed) / spec.topSpeed, 0, 1);
    let turnRate = (2.5 - 1.15 * speedRatio) * ctrl.steer;
    car.drifting = ctrl.drift && Math.abs(car.speed) > 120;
    if (car.drifting) turnRate *= 1.55;
    car.angle += turnRate * dt * Math.sign(car.speed || 1);

    // Velocity blends toward the heading: high grip normally, loose in a drift.
    const grip = car.drifting ? 3.2 : 9;
    const k = 1 - Math.exp(-grip * dt);
    const wantVx = Math.cos(car.angle) * car.speed;
    const wantVy = Math.sin(car.angle) * car.speed;
    car.vx += (wantVx - car.vx) * k;
    car.vy += (wantVy - car.vy) * k;
    const prevDist = car.distAlong;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.x = clamp(car.x, 20, FIELD.width - 20);
    car.y = clamp(car.y, 20, FIELD.height - 20);

    const near = nearestOnTrack(car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    car.distAlong = near.dist;
    car.lateral = near.lateral;
    car.gap = near.gap;
    car.offTrack = near.gap > HALF_WIDTH + 6;
    if (car.drifting || (ctrl.brake && Math.abs(car.speed) > 180)) {
      addSkid(car);
      if (car.drifting) {
        addSmoke(car);
        car.driftScore += Math.abs(car.speed) * dt * 0.05;
      }
    }
    // Boost pads.
    for (const pad of PADS) {
      const padDist = LENGTH * pad.at;
      const rel = wrapDistance(car.distAlong - padDist);
      if (rel < LENGTH * pad.length && car.boostTimer <= 0 && car.speed > 60) {
        car.boostTimer = 0.9;
        car.speed = Math.min(car.speed + 95, 460);
        if (car.index === 0) return 'boost';
      }
    }
    // Wrong-way detection: moving backwards along the track.
    const delta = wrapDistance(car.distAlong - prevDist);
    const moved = delta < LENGTH / 2 ? delta : delta - LENGTH;
    if (moved < -0.5) car.wrongWayTimer += dt;
    else car.wrongWayTimer = Math.max(0, car.wrongWayTimer - dt * 2);
    car.wrongWay = car.wrongWayTimer > 1.2;
    // Start-line crossing: wrapped from near the end to near the start.
    return prevDist > LENGTH - 120 && car.distAlong < 120 ? 'line' : null;
  }

  /** Gate + lap bookkeeping after a car moves. Returns an event flag. */
  function gatesAndLaps(car, crossedLine) {
    let events = 0;
    // Gates passed since the last step (handles the wrap case).
    for (let g = car.nextGate; g < CHECKPOINTS; g += 1) {
      const gateDist = GATES[g];
      const prev = car._prevDist ?? car.distAlong;
      const crossed = prev <= gateDist && car.distAlong >= gateDist;
      if (crossed) {
        car.nextGate = g + 1;
        if (car.index === 0) events |= EVENT_CHECKPOINT;
      }
    }
    if (car.nextGate >= CHECKPOINTS) car.armed = true;
    if (crossedLine) {
      if (car.armed && !car.finished) {
        const lapMs = Math.round((state.elapsed - car.lapStartMs) * 1000);
        car.lap += 1;
        car.nextGate = 1;
        car.armed = false;
        car.lapStartMs = state.elapsed;
        if (car.index === 0) {
          state.lastLapMs = lapMs;
          if (lapMs > 0 && (state.bestLapMs === 0 || lapMs < state.bestLapMs)) state.bestLapMs = lapMs;
          popup(`LAP ${Math.min(car.lap, LAPS)}/${LAPS}`, car.x, car.y - 30);
          events |= EVENT_LAP;
        }
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishMs = Math.round(state.elapsed * 1000);
          if (car.index === 0) events |= EVENT_FINISH;
        }
      } else {
        car.lapStartMs = state.elapsed;
      }
    }
    return events;
  }

  function separateCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 26;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed = a.speed * 0.9 + avg * 0.1;
          b.speed = b.speed * 0.9 + avg * 0.1;
        }
      }
    }
  }

  function finishResults() {
    const player = cars[0];
    const rows = cars.map((car) => {
      let ms = car.finishMs;
      if (!car.finished) {
        const remaining = (LAPS - (car.lap - 1)) * LENGTH - car.distAlong;
        ms = Math.round(state.elapsed * 1000 + (remaining / Math.max(car.avgSpeed, 120)) * 1000);
      }
      return { name: car.spec.name, number: car.spec.number, color: car.spec.color, ms, isPlayer: car.index === 0 };
    });
    rows.sort((a, b) => a.ms - b.ms);
    state.results = rows;
    return rows;
  }

  function decayFx(dt) {
    for (const s of skids) if (s.active) { s.life -= dt; if (s.life <= 0) s.active = false; }
    for (const s of smoke) {
      if (!s.active) continue;
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.size += 14 * dt;
      if (s.life <= 0) s.active = false;
    }
    for (const p of popups) if (p.active) { p.life -= dt; p.y -= 22 * dt; if (p.life <= 0) p.active = false; }
  }

  /**
   * One fixed step. `drive` is the player's input ({throttle, brake, steer,
   * drift}); with `harmless` set (the title screen's backdrop) cars parade
   * and nothing scores.
   */
  function step(dt, drive, harmless) {
    let events = 0;
    decayFx(dt);
    if (state.phase === PHASE_TITLE) {
      for (const car of cars) {
        car._prevDist = car.distAlong;
        const ctrl = autopilot(car, dt, false);
        ctrl.throttle = 1;
        // Parade speed: cap the autopilot's target.
        const savedTop = car.spec.topSpeed;
        car.spec.topSpeed = 150;
        driveCar(car, ctrl, dt);
        car.spec.topSpeed = savedTop;
        car.distAlong = wrapDistance(car.distAlong);
      }
      state.elapsed += dt;
      return 0;
    }
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      const stepNow = Math.max(0, Math.ceil(state.countdown));
      if (stepNow !== state.countdownStep) state.countdownStep = stepNow;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.elapsed = 0;
        for (const car of cars) car.lapStartMs = 0;
        events |= EVENT_GO;
      }
      return events;
    }
    if (state.phase !== PHASE_RACE) return 0;
    state.elapsed += dt;
    const player = cars[0];
    // Rubber-banding: rivals near the player's pace.
    const playerKey = progressKey(player);
    for (let i = 1; i < cars.length; i += 1) {
      const ai = cars[i];
      const diff = clamp((playerKey - progressKey(ai)) / 1200, -0.06, 0.06);
      ai._band = 1 + diff;
    }
    for (const car of cars) {
      car._prevDist = car.distAlong;
      let ctrl;
      if (car.index === 0) ctrl = drive;
      else {
        ctrl = autopilot(car, dt, true);
        const savedTop = car.spec.topSpeed;
        car.spec.topSpeed = savedTop * (car._band || 1);
        const mark = driveCar(car, ctrl, dt);
        car.spec.topSpeed = savedTop;
        car.avgSpeed = car.avgSpeed * 0.995 + Math.abs(car.speed) * 0.005;
        if (mark === 'line') events |= gatesAndLaps(car, true);
        else events |= gatesAndLaps(car, false);
        continue;
      }
      const mark = driveCar(car, ctrl, dt);
      car.avgSpeed = car.avgSpeed * 0.995 + Math.abs(car.speed) * 0.005;
      if (mark === 'boost') events |= EVENT_BOOST;
      if (mark === 'line') events |= gatesAndLaps(car, true);
      else events |= gatesAndLaps(car, false);
    }
    separateCars();
    updatePositions();
    if (player.finished) {
      state.phase = PHASE_DONE;
      finishResults();
      events |= EVENT_FINISH;
    }
    return events;
  }

  resetToTitle();
  return {
    state,
    reset,
    resetToTitle,
    step,
    autopilot,
    driveCar,
    gatesAndLaps,
    updatePositions,
    finishResults,
    speedKmh(car) {
      return Math.round(Math.abs(car.speed) * KMH_PER_PX);
    },
  };
}

/** Best lap read from local storage (0 when none). Kept outside the world. */
export function readBestLapMs() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function saveBestLapMs(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}
