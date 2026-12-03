// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and race over, with a 3-2-1-GO countdown between
// title and play.
//
// ?seed=N fixes the race. ?shot=start|play|duel|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOOST, EVENT_CHECKPOINT, EVENT_FINISH, EVENT_GO, EVENT_LAP, PHASE_COUNTDOWN, PHASE_DONE, PHASE_RACE, PHASE_TITLE, readBestLapMs, saveBestLapMs } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBestLapMs();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownStep = 3;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    lastCountdownStep = 3;
    announce('Race starting. Three, two, one, go.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.fanfare();
    if (world.state.bestLapMs > 0 && (best === 0 || world.state.bestLapMs < best)) {
      best = world.state.bestLapMs;
      saveBestLapMs(best);
    }
    const pos = world.state.results ? world.state.results.findIndex((r) => r.isPlayer) + 1 : world.state.playerPos;
    announce(`Race over. You finished P${pos}. Best lap ${renderer.fmtMs(world.state.bestLapMs)}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GO) {
      audio.beep(true);
      announce('Go!');
    }
    if (events & EVENT_CHECKPOINT) audio.chime();
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_LAP) announce(`Lap ${Math.min(world.state.cars[0].lap, 3)} of 3.`);
    if (events & EVENT_FINISH) endRace();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (world.state.phase === PHASE_TITLE) {
      world.step(STEP, { throttle: 0, brake: false, steer: 0, drift: false }, true);
      return;
    }
    const events = world.step(STEP, input.drive(), false);
    if (world.state.phase === PHASE_COUNTDOWN && world.state.countdownStep !== lastCountdownStep) {
      lastCountdownStep = world.state.countdownStep;
      if (lastCountdownStep > 0) audio.beep(false);
    }
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = world.state.cars[0];
    audio.engine(player.speed, player.drifting, screen === SCREEN_PLAY && world.state.phase === PHASE_RACE);
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals race unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Coast Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
