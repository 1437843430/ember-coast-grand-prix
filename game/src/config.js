// Ember Coast Grand Prix: tuning, track shape, cars, palette, screens.
// One fixed 1280x720 field; the whole circuit fits in one frame so a single
// screenshot shows the track's shape, the cars, the lap counter, the speed
// readout and the finish line.
export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const LAPS = 3;
export const BEST_KEY = 'ember-coast-best-ms';

// Screens (also used by shots.js, which must stay free of the DOM).
export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

// The circuit: a closed loop through these control points (clockwise).
// Long start/finish straight along the bottom, a tight hairpin top-left,
// a fast S-bend through the pines top-right, a sweeping downhill
// right-hander back to the straight.
export const TRACK_POINTS = [
  [180, 620], [420, 620], [700, 620], [980, 610], [1120, 560],
  [1160, 420], [1080, 300], [920, 260], [780, 330], [700, 200],
  [520, 140], [330, 150], [190, 220], [140, 360], [170, 500],
];
export const TRACK_WIDTH = 92;
export const CHECKPOINTS = 8;
export const KMH_PER_PX = 0.62; // display speed: px/s -> km/h

// Boost pads: glowing chevrons on the straights, as fractions of lap distance.
export const BOOST_PADS = [
  { at: 0.06, length: 0.025 },
  { at: 0.52, length: 0.025 },
];

// Cars: the player plus four rivals, each a different silhouette and
// driving character. topSpeed in px/s, accel in px/s^2, corner is the
// fraction of top speed the AI holds through a tight corner.
export const CARS = [
  { name: 'YOU', number: 7, color: '#f5a623', dark: '#b97a12', topSpeed: 300, accel: 430, corner: 0.52, wobble: 0.00 },
  { name: 'MARLOWE', number: 3, color: '#2ec4b6', dark: '#1d8a80', topSpeed: 315, accel: 380, corner: 0.50, wobble: 0.06 },
  { name: 'VEX', number: 11, color: '#9b5de5', dark: '#6d34ad', topSpeed: 292, accel: 480, corner: 0.44, wobble: 0.10 },
  { name: 'JUNO', number: 22, color: '#43aa4b', dark: '#2c7a33', topSpeed: 288, accel: 420, corner: 0.62, wobble: 0.04 },
  { name: 'BRICK', number: 5, color: '#e5484d', dark: '#a92e32', topSpeed: 306, accel: 410, corner: 0.47, wobble: 0.13 },
];

export const CAR_LENGTH = 30;
export const CAR_WIDTH = 15;

// Sunset coast palette.
export const PALETTE = {
  sea: '#1d4e6b',
  seaDeep: '#14384e',
  sand: '#e0b96f',
  grass: '#5d8a4a',
  grassDark: '#4a7038',
  asphalt: '#3a3f47',
  asphaltEdge: '#f2ede2',
  kerbRed: '#d84040',
  kerbWhite: '#f5f2e8',
  line: '#e8e4d2',
  hud: 'rgba(12, 16, 24, 0.82)',
  hudText: '#f5f2e8',
  accent: '#f5a623',
};
