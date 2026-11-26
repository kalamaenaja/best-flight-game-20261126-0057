// The screenshot scenes behind ?shot=start|play|ring|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by an autopilot that aims at the next ring (or the runway), so the frame
// is what a short game really looks like and the same seed always gives the
// same frame.
import { STEP, WORLD, RUNWAY } from './config.js';
import { EVENT_OVER } from './flight.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const RING_TARGET = 4;
const END_LIMIT_SECONDS = 600;

/**
 * The autopilot: bank toward the bearing of the target, pitch toward its
 * height, and hold a target speed — fast on the course, slow and level on
 * the runway final, with a flare that keeps the sink gentle. Returns
 * pitch/roll/throttle in -1..1, the same shape the keyboard hands the
 * flight model.
 */
export function autopilot(flight) {
  const p = flight.state.plane;
  const target = flight.nextTarget();
  const dx = target.x - p.x;
  const dz = target.z - p.z;
  const dy = target.y - p.y;
  const dist = Math.max(1, Math.sqrt(dx * dx + dz * dz));
  if (target.kind === 'runway') {
    // Final: fly a straight line through the strip, aiming 600 m past it,
    // and descend on a 6% glideslope to the runway centre. Aiming at the
    // centre itself would orbit it forever and never touch down.
    const aimX = WORLD.courseX(RUNWAY.z);
    const aimZ = RUNWAY.z - 600;
    const wantHeading = (Math.atan2(aimX - p.x, aimZ - p.z) / Math.PI) * 180;
    let headingError = wantHeading - p.heading;
    while (headingError > 180) headingError -= 360;
    while (headingError < -180) headingError += 360;
    const roll = Math.max(-1, Math.min(1, headingError / 35));
    const groundAt = flight.heightAt(target.x, target.z);
    // The slope is measured from the runway centre back along the approach
    // and stays flat past it, so the plane flies through touchdown height
    // right over the strip instead of levelling above it; beyond a
    // kilometre out it just holds 55 m above the ground.
    const distBefore = Math.max(0, p.z - RUNWAY.z);
    const desiredAlt = groundAt - 2 + Math.min(distBefore * 0.1, 55);
    const pitch = Math.max(-0.8, Math.min(0.7, (desiredAlt - p.y) * 0.08));
    const throttle = Math.max(-1, Math.min(1, (27 - p.speed) / 18));
    return { pitch, roll, throttle };
  }
  const wantHeading = (Math.atan2(dx, dz) / Math.PI) * 180;
  let headingError = wantHeading - p.heading;
  while (headingError > 180) headingError -= 360;
  while (headingError < -180) headingError += 360;
  const roll = Math.max(-1, Math.min(1, headingError / 35));
  const wantSpeed = 55;
  const throttle = Math.max(-1, Math.min(1, (wantSpeed - p.speed) / 18));
  let wantPitch = (dy / dist) * 2.2;
  wantPitch = Math.max(-0.6, Math.min(0.8, wantPitch));
  const pitch = Math.max(-1, Math.min(1, wantPitch + (p.speed < 30 ? 0.35 : 0)));
  return { pitch, roll, throttle };
}

/**
 * Set `flight` to the named scene (start, play, ring or end; any other name
 * is start) and return the screen to draw over it and the score to show.
 */
export function stageShot(name, flight) {
  flight.reset();
  const f = flight.state;
  if (name !== 'play' && name !== 'ring' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) flight.step(STEP, autopilot(flight), true);
    return { screen: 'title', score: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'ring' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = flight.step(STEP, autopilot(flight), false);
    if (name === 'ring' && f.ringsCleared >= RING_TARGET) break;
    if (name === 'play' && f.ringsCleared >= 2) break;
    if (events & EVENT_OVER) break;
  }
  const over = f.phase !== 'flying';
  return { screen: over ? 'over' : 'play', score: f.score };
}
