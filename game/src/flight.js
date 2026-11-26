// The flight model and the game's rules, with no drawing and no browser
// in it: the plane's state, the arcade physics, ring passes, the runway
// landing and the clock. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createFlight returns.
import { COURSE, PLANE, RUNWAY, STEP, WORLD } from './config.js';
import { ringPosition } from './rings.js';

export const EVENT_RING = 1;
export const EVENT_CRASH = 2;
export const EVENT_LANDED = 4;
export const EVENT_TIMEOUT = 8;
export const EVENT_OVER = 16;

const DEG = Math.PI / 180;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function wrapAngle(a) {
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return a;
}

export function createFlight(heightAt) {
  const ringCentres = [];
  for (let i = 0; i < COURSE.ringCount; i += 1) ringCentres.push(ringPosition(i, heightAt));

  const plane = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    verticalSpeed: 0,
  };
  const state = {
    plane,
    ringIndex: 0,
    ringsCleared: 0,
    score: 0,
    elapsed: 0,
    timeLeft: COURSE.timeLimit,
    phase: 'flying',
    lastRingPoints: 0,
    message: '',
    messageTimer: 0,
  };

  function reset() {
    plane.x = WORLD.courseX(60);
    plane.z = 60;
    plane.y = heightAt(plane.x, plane.z) + 2.2;
    plane.heading = 0;
    plane.pitch = 0;
    plane.roll = 0;
    plane.speed = 0;
    plane.throttle = 0;
    plane.verticalSpeed = 0;
    state.ringIndex = 0;
    state.ringsCleared = 0;
    state.score = 0;
    state.elapsed = 0;
    state.timeLeft = COURSE.timeLimit;
    state.phase = 'flying';
    state.lastRingPoints = 0;
    state.message = '';
    state.messageTimer = 0;
    for (const entry of ringCentres) entry.passed = false;
  }

  function onGround() {
    return plane.y - heightAt(plane.x, plane.z) < 3.2;
  }

  function overRunway() {
    const dz = Math.abs(plane.z - RUNWAY.z);
    const dx = Math.abs(plane.x - WORLD.courseX(RUNWAY.z));
    return dz < RUNWAY.length / 2 && dx < RUNWAY.width / 2 + 4;
  }

  /**
   * One fixed step. `ctl` carries the pilot's inputs for this step:
   * pitch -1..1 (up positive), roll -1..1 (right positive), throttle -1..1
   * (up positive). `harmless` is the title screen's backdrop: the plane
   * flies itself and nothing scores or ends the flight.
   */
  function step(dt, ctl, harmless) {
    if (state.phase !== 'flying') return 0;
    let events = 0;
    state.elapsed += dt;
    if (!harmless) {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.phase = 'over';
        return EVENT_TIMEOUT | EVENT_OVER;
      }
    }
    if (state.messageTimer > 0) state.messageTimer -= dt;

    // Throttle: the lever moves, the engine answers.
    plane.throttle = clamp(plane.throttle + ctl.throttle * dt * 0.9, 0, 1);
    const targetSpeed = plane.throttle * PLANE.maxSpeed;
    const drag = PLANE.drag + (onGround() ? 0.35 : 0);
    plane.speed += (targetSpeed - plane.speed) * (1 - Math.exp(-drag * 3 * dt));
    if (plane.speed < 0) plane.speed = 0;

    // Attitude follows the stick, eased toward the commanded bank/pitch.
    const wantRoll = clamp(ctl.roll, -1, 1) * PLANE.maxBank;
    const wantPitch = clamp(ctl.pitch, -1, 1) * (ctl.pitch >= 0 ? PLANE.maxPitchUp : PLANE.maxPitchDown);
    plane.roll += (wantRoll - plane.roll) * (1 - Math.exp(-4.5 * dt));
    plane.pitch += (wantPitch - plane.pitch) * (1 - Math.exp(-4.5 * dt));

    // A banked plane turns; a slow plane sinks and its nose drops.
    const stalled = plane.speed < PLANE.stallSpeed && !onGround();
    plane.heading += plane.roll * PLANE.turnFromBank * dt * clamp(plane.speed / PLANE.cruiseSpeed, 0, 1.4);
    plane.heading = wrapAngle(plane.heading);
    const climb = Math.sin(plane.pitch * DEG) * PLANE.climbRate * clamp(plane.speed / PLANE.cruiseSpeed, 0, 1.2);
    const sink = stalled ? -PLANE.stallSink * (1 - plane.speed / PLANE.stallSpeed) : 0;
    plane.verticalSpeed = climb + sink;
    plane.y += plane.verticalSpeed * dt;

    // Forward motion along the heading, in the horizontal plane.
    const hRad = plane.heading * DEG;
    plane.x += Math.sin(hRad) * plane.speed * dt;
    plane.z += Math.cos(hRad) * plane.speed * dt;

    // Stay inside the valley: a soft wall turns the plane back.
    if (Math.abs(plane.x) > WORLD.half - 60 || plane.z < -WORLD.half + 60 || plane.z > WORLD.size + WORLD.half - 60) {
      plane.heading = wrapAngle(plane.heading + 180);
      plane.x = clamp(plane.x, -WORLD.half + 80, WORLD.half - 80);
      plane.z = clamp(plane.z, -WORLD.half + 80, WORLD.size + WORLD.half - 80);
    }

    const ground = heightAt(plane.x, plane.z);
    const agl = plane.y - ground;

    // Rings: crossing the ring's plane within its radius clears it.
    if (state.ringIndex < COURSE.ringCount) {
      const centre = ringCentres[state.ringIndex];
      const prevZ = plane.z - Math.cos(hRad) * plane.speed * dt;
      const crossed = (prevZ - centre.z) * (plane.z - centre.z) <= 0 && plane.speed > 1;
      if (crossed) {
        const dx = plane.x - centre.x;
        const dy = plane.y - centre.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < COURSE.ringRadius) {
          const centred = 1 - dist / COURSE.ringRadius;
          const points = COURSE.ringPoints + Math.round(COURSE.centreBonus * centred);
          state.score += points;
          state.lastRingPoints = points;
          state.ringsCleared += 1;
          state.ringIndex += 1;
          state.message = `RING ${state.ringsCleared} CLEARED  +${points}`;
          state.messageTimer = 2.2;
          events |= EVENT_RING;
        }
      }
    }

    // The ground: a gentle touchdown on the runway after the last ring is a
    // landing; anything else at ground level is a crash.
    if (agl <= 0.5) {
      if (!harmless && state.ringIndex >= COURSE.ringCount && overRunway() && Math.abs(plane.verticalSpeed) < PLANE.landingSinkMax && plane.speed < PLANE.landingSpeedMax) {
        plane.y = ground + 2.2;
        state.phase = 'landed';
        const bonus = COURSE.landingPoints + Math.round(state.timeLeft) * 2;
        state.score += bonus;
        state.lastRingPoints = bonus;
        state.message = `LANDED  +${bonus}`;
        state.messageTimer = 3;
        return events | EVENT_LANDED | EVENT_OVER;
      }
      if (!harmless) {
        plane.y = ground + 0.5;
        state.phase = 'crashed';
        state.message = 'CRASHED';
        state.messageTimer = 3;
        return events | EVENT_CRASH | EVENT_OVER;
      }
      plane.y = ground + 2.2;
    }
    return events;
  }

  /** Distance and bearing to the next objective (ring, or the runway home). */
  function nextTarget() {
    if (state.ringIndex < COURSE.ringCount) {
      const c = ringCentres[state.ringIndex];
      return { x: c.x, y: c.y, z: c.z, kind: 'ring', index: state.ringIndex };
    }
    return { x: WORLD.courseX(RUNWAY.z), y: heightAt(0, RUNWAY.z) + 4, z: RUNWAY.z, kind: 'runway', index: -1 };
  }

  reset();
  return { state, plane, reset, step, nextTarget, onGround, heightAt };
}
