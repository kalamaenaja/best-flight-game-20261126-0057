// Sky Courier — every tuning number and colour in one place.
// The world is metres; the playfield is a 4 km square of valley terrain
// with a runway at its south end and a ring course winding north.
// The renderer fits a 1280x720 logical frame to the window.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** World size and the valley the course follows. */
export const WORLD = {
  size: 4000,
  half: 2000,
  /** The course centreline: x as a function of z, a gentle S-curve. */
  courseX(z) {
    return 260 * Math.sin(z * 0.00035) + 120 * Math.sin(z * 0.0011);
  },
  /** How far from the centreline the valley floor stays flat. */
  valleyHalfWidth: 260,
  valleyFloor: 10,
};

/** The aircraft's flight envelope (arcade, not a simulator). */
export const PLANE = {
  maxSpeed: 72,
  cruiseSpeed: 46,
  stallSpeed: 17,
  minSpeed: 0,
  accel: 14,
  drag: 0.12,
  /** Degrees per second of bank the keys command. */
  rollRate: 95,
  maxBank: 62,
  /** Degrees per second of pitch the keys command. */
  pitchRate: 55,
  maxPitchUp: 34,
  maxPitchDown: 28,
  /** How much of the bank becomes a turn (deg/s at full bank). */
  turnFromBank: 0.62,
  /** Climb in m/s at full pitch up and cruise speed. */
  climbRate: 16,
  /** Sink in m/s when stalled. */
  stallSink: 14,
  /** Ground effect: how close to the runway counts as a landing. */
  landingSinkMax: 7,
  landingSpeedMax: 34,
};

/** The ring course: ten rings, then the runway home. */
export const COURSE = {
  ringCount: 10,
  ringRadius: 19,
  ringTube: 1.4,
  firstRingZ: 560,
  ringSpacing: 380,
  /** Ring height above the valley floor, varying per ring. */
  ringHeight(i) {
    return 62 + 42 * Math.sin(i * 1.35) + 18 * Math.sin(i * 0.61);
  },
  ringPoints: 100,
  /** Bonus for a centred pass, up to this many points. */
  centreBonus: 50,
  landingPoints: 500,
  /** Seconds on the clock for the whole flight. */
  timeLimit: 300,
};

/** The runway the flight starts on and must return to. */
export const RUNWAY = {
  length: 420,
  width: 30,
  /** Centre of the strip, on the course centreline at z = 210. */
  z: 210,
  heading: 0,
};

export const PALETTE = {
  skyTop: '#2f6fb2',
  skyHorizon: '#cfe8f7',
  fog: '#c3d9e8',
  grass: '#5d8a4a',
  grassDry: '#8a9a4b',
  rock: '#7d7468',
  snow: '#eef2f5',
  river: '#3f7fb8',
  runway: '#33373d',
  runwayMark: '#f2f2e8',
  ringNext: '#ffb400',
  ringLater: '#19b8d8',
  ringDone: '#3ddc78',
  planeWhite: '#f4f6f8',
  planeRed: '#d8443a',
  planeDark: '#23272e',
  canopy: '#18242e',
  hudText: '#eef4f8',
  hudAmber: '#ffb400',
  hudCyan: '#37d3f2',
  hudGreen: '#3ddc78',
  hudRed: '#ff5346',
  panel: 'rgba(10, 18, 26, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'sky-courier.best';
