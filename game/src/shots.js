// The screenshot scenes behind ?shot=start|play|duel|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by the same autopilot the AI rivals use (follow the centreline,
// brake before tight corners, drift the hairpin, take the boost pads), so
// the frame is what a real race looks like and the same seed always gives
// the same frame.
import { LAPS, STEP } from './config.js';
import { PHASE_DONE, PHASE_RACE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './config.js';
import { trackLength, wrapDistance } from './track.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 16;
const DUEL_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 240;
const SAMPLE = STEP;

/** Run the race forward with the autopilot driving the player's car. */
function driveRace(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const st = world.state;
    if (st.phase === PHASE_DONE) break;
    if (st.phase === PHASE_RACE) {
      const player = st.cars[0];
      world.step(SAMPLE, world.autopilot(player, SAMPLE, true), false);
    } else {
      world.step(SAMPLE, { throttle: 0, brake: false, steer: 0, drift: false }, false);
    }
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it
 * and the best lap to show.
 */
export function stageShot(name, world) {
  world.resetToTitle();
  if (name !== 'play' && name !== 'duel' && name !== 'end') {
    // Start: parade for a few seconds, title screen over the live track.
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) {
      world.step(SAMPLE, { throttle: 0, brake: false, steer: 0, drift: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.reset();
  if (name === 'play') {
    driveRace(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.bestLapMs };
  }
  if (name === 'duel') {
    // Final lap, side by side on the long straight: drive until the player
    // is on lap 3, mid-straight, with a rival within 350 px of track
    // distance — or time runs out, and the last frame stands.
    const steps = Math.floor(DUEL_LIMIT_SECONDS / SAMPLE);
    for (let i = 0; i < steps; i += 1) {
      const st = world.state;
      if (st.phase === PHASE_DONE) break;
      if (st.phase === PHASE_RACE) {
        const player = st.cars[0];
        world.step(SAMPLE, world.autopilot(player, SAMPLE, true), false);
        if (player.lap >= LAPS && player.distAlong > 250 && player.distAlong < 800) {
          let close = false;
          for (let c = 1; c < st.cars.length; c += 1) {
            const gap = Math.abs(wrapDistance(st.cars[c].distAlong - player.distAlong));
            if (Math.min(gap, trackLength() - gap) < 350) { close = true; break; }
          }
          if (close) break;
        }
      } else {
        world.step(SAMPLE, { throttle: 0, brake: false, steer: 0, drift: false }, false);
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.bestLapMs };
  }
  // End: drive the whole race until the player finishes.
  driveRace(world, END_LIMIT_SECONDS);
  return { screen: SCREEN_OVER, best: world.state.bestLapMs };
}
