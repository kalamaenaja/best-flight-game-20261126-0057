// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
// ?seed=N fixes the valley and the ring course. ?shot=start|play|ring|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createFlight, EVENT_RING, EVENT_LANDED, EVENT_OVER } from './flight.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { autopilot, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
// The renderer builds the valley first: its height field is the single
// source of truth for the ground, and the flight model must read that
// same field — never a fresh random draw — or the plane and the terrain
// would disagree about where the ground is.
const renderer = createRenderer(canvas, random);
const flight = createFlight(renderer.heightAt);
const hud = createHud(document.getElementById('hud-root'));

/** A short WebAudio chime: two notes on a ring, three on a landing. */
let audioCtx = null;
function chime(notes) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    let t = audioCtx.currentTime;
    for (const freq of notes) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
      t += 0.11;
    }
  } catch {
    // Sound is garnish: a browser without audio still flies.
  }
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

function runShot(name) {
  renderer.paintNextRing(0);
  const scene = stageShot(name, flight);
  // On the end shot the landing flash ("LANDED +...") would bleed through
  // the result panel; the panel already states the score. The flash is the
  // flight state's message line, so clear it at the source.
  if (name === 'end') { flight.state.message = ''; flight.state.messageTimer = 0; }
  renderer.paintNextRing(flight.state.ringIndex);
  renderer.snapCamera(flight.state);
  let painted = 0;
  function paint() {
    hud.update(flight.state, renderer.heightAt, flight.nextTarget());
    renderer.draw(flight.state, performance.now() / 1000);
    if (scene.screen === 'title') {
      hud.showPanel('SKY COURIER', [
        'Fly the valley. Thread all ten rings, then land on the runway.',
        'Arrows or mouse steer · W / S throttle · P pauses',
        `Best score ${scene.score}`,
      ], 'Screenshot scene — press Space to fly');
    } else if (scene.screen === 'over') {
      const landed = flight.state.phase === 'landed';
      hud.showPanel(landed ? 'MISSION COMPLETE' : 'GAME OVER', [
        landed ? 'All ten rings, and a landing to finish it.' : 'The valley wins this time.',
        `Score ${flight.state.score} · Rings ${flight.state.ringsCleared} / 10`,
      ], landed ? 'A clean flight home' : 'Press Space to fly again');
    } else {
      hud.showPanel(null);
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastRingIndex = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    flight.reset();
    renderer.paintNextRing(0);
    renderer.snapCamera(flight.state);
    lastRingIndex = 0;
    accumulator = 0;
    screen = 'play';
    hud.showPanel(null);
    announce('Playing. Fly through the rings, then land on the runway.');
  }

  function endGame() {
    screen = 'over';
    if (flight.state.score > best) {
      best = flight.state.score;
      saveBest(best);
    }
    const landed = flight.state.phase === 'landed';
    hud.showPanel(landed ? 'MISSION COMPLETE' : 'GAME OVER', [
      landed ? 'All ten rings, and a landing to finish it.' : 'The valley wins this time.',
      `Score ${flight.state.score} · Rings ${flight.state.ringsCleared} / 10 · Best ${best}`,
    ], 'Press Space or click to fly again');
    announce(`Game over. Score ${flight.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === 'title' || screen === 'over')) startGame();
    else if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'paused';
      hud.showPanel('PAUSED', ['The valley will wait for you.'], 'Press P to resume');
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      screen = 'play';
      hud.showPanel(null);
      announce('Playing.');
    }
  }

  function step() {
    if (screen === 'title') {
      // The title screen flies itself over the runway, alive behind the panel.
      flight.step(STEP, autopilot(flight), true);
      return;
    }
    const events = flight.step(STEP, input.control(), false);
    if (events & EVENT_RING) {
      chime([660, 880]);
      renderer.setRingPassed(flight.state.ringIndex - 1);
      renderer.paintNextRing(flight.state.ringIndex);
    }
    if (events & EVENT_LANDED) chime([523, 659, 784]);
    if (events & EVENT_OVER) endGame();
    lastRingIndex = flight.state.ringIndex;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'title' || screen === 'play') {
      while (accumulator >= STEP && (screen === 'title' || screen === 'play')) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    hud.update(flight.state, renderer.heightAt, flight.nextTarget());
    renderer.draw(flight.state, now / 1000);
    if (screen === 'title') {
      hud.showPanel('SKY COURIER', [
        'Fly the valley. Thread all ten rings, then land on the runway.',
        'Arrows or mouse steer · W / S throttle · wheel works it too · P pauses',
        `Best score ${best}`,
      ], 'Press Space or click to fly');
    }
  }

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      hud.showPanel('PAUSED', ['The valley will wait for you.'], 'Press P to resume');
      announce('Paused.');
    }
  });

  announce('Sky Courier. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
