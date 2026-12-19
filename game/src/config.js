// Emberline — Canyon Firebomber: shifts, tuning and palette.
// A water-bomber game: skim the river to fill the belly tank, climb the
// canyon walls, and rain the load onto wildfires before they reach town.
export const WORLD = {
  bound: 2600,          // soft edge of the canyon country (metres)
  town: { x: 430, z: 620, name: 'Cinder Flats' },
  runway: { x: 600, z: -760, len: 520, wid: 46, name: 'Strip 09 · Emberline Base' },
  lake: { x: -40, z: -1250, r: 330 },   // wide scoop water south of base
};
export const SHIFTS = [
  { name: 'First Smoke', brief: 'Three spot fires on the east wall. Learn the scoop, save the pines.',
    fires: [[210, -180, 55], [300, 160, 65], [-260, 40, 50]], time: 300, wind: 2, grow: 0.55, town: 100 },
  { name: 'The Wall Is Burning', brief: 'Five fires, a crosswind down the canyon, smoke thick enough to chew.',
    fires: [[240, -420, 70], [-300, -60, 75], [330, 300, 80], [-220, 480, 65], [180, 760, 70]],
    time: 360, wind: 6, grow: 0.85, town: 100 },
  { name: 'Emberline', brief: 'Seven fires and a firestorm front walking toward Cinder Flats. Hold the line.',
    fires: [[260, -560, 85], [-320, -300, 80], [350, -40, 90], [-260, 260, 85],
            [300, 520, 90], [-190, 780, 80], [150, 1020, 85]],
    time: 420, wind: 10, grow: 1.15, town: 100 },
];
export const PLANE = { minSpeed: 30, maxSpeed: 118, stall: 40, tank: 100, fuel: 100, hull: 100 };
export const KEYS_HELP = [
  ['W / S or ↑ / ↓', 'climb / descend'], ['A / D or ← / →', 'bank and turn'],
  ['SHIFT / CTRL', 'throttle up / down'], ['SPACE or CLICK', 'drop the water load'],
  ['Hold mouse', 'steer toward pointer'], ['Skim river low', 'scoop — tank fills'],
  ['P', 'pause'], ['R', 'restart shift'], ['1 · 2 · 3', 'choose shift'], ['M', 'mute'],
];
export const PAL = {
  skyTop: '#2b1a3e', skyMid: '#8a3b4f', skyLow: '#ff9a4a', sun: '#ffd9a0',
  rock: ['#7a3b2e', '#96502f', '#b4683a', '#c9834c', '#a85a38'],
  scrub: '#5d6b35', pine: '#2e4a2c', sand: '#d9a05f', water: '#2e7f9e', waterHi: '#7fd4e8',
  fire: ['#ff5a1f', '#ff8a2a', '#ffc233', '#fff0b0'], smoke: 'rgba(46,36,40,',
  ink: '#fff3e0', dim: 'rgba(255,243,224,.72)', panel: 'rgba(24,12,10,.62)',
  accent: '#ffb03a', good: '#7fe8a8', bad: '#ff6a5a', cyan: '#7fd4e8',
};
