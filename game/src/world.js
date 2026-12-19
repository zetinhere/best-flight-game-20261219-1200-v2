// Canyon country: a meandering river between red-rock walls, pine benches,
// the town of Cinder Flats, a dirt strip, and wildfires that grow and spread.
// Everything is a deterministic function of position — no assets, no network.
import { WORLD } from './config.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// Small deterministic hash noise so every visit sees the same canyon.
export function hash(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return hash(xi, zi) * (1 - u) * (1 - v) + hash(xi + 1, zi) * u * (1 - v) +
         hash(xi, zi + 1) * (1 - u) * v + hash(xi + 1, zi + 1) * u * v;
}
export const riverX = z => 190 * Math.sin(z * 0.00135) + 70 * Math.sin(z * 0.0037 + 1.7);
export const riverHalf = z => 52 + 20 * Math.sin(z * 0.0021 + 0.6);

export function terrainH(x, z) {
  const d = Math.abs(x - riverX(z));
  const wall = smooth((d - 95) / 430);                 // 0 at river, 1 on the plateau
  let h = -4 + wall * wall * 235;
  h += wall * (noise(x * 0.006, z * 0.006) - 0.5) * 74; // benches and buttes
  h += wall * (noise(x * 0.021 + 9, z * 0.021) - 0.5) * 22;
  h += smooth((Math.abs(x) - 1500) / 900) * 190;       // far rim mountains
  h += smooth((Math.abs(z) - 1750) / 800) * 150;
  // Lake basin south: broad flat scoop water.
  const dl = Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z);
  h = h * smooth((dl - WORLD.lake.r * 0.72) / 260) + (-5) * (1 - smooth((dl - WORLD.lake.r * 0.72) / 260));
  // Town bench and runway pad are graded flat.
  const dt = Math.hypot(x - WORLD.town.x, z - WORLD.town.z);
  const tw = 1 - smooth((dt - 190) / 220);
  h = h * (1 - tw) + 118 * tw;
  const rw = WORLD.runway;
  const dr = Math.max(Math.abs(x - rw.x) - rw.wid, Math.abs(z - rw.z) - rw.len / 2);
  const rwt = 1 - smooth((dr - 10) / 190);
  h = h * (1 - rwt) + 96 * rwt;
  return h;
}
export const isWater = (x, z) =>
  Math.abs(x - riverX(z)) < riverHalf(z) ||
  Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z) < WORLD.lake.r * 0.78;
export const onRunway = (x, z) => {
  const r = WORLD.runway;
  return Math.abs(x - r.x) < r.wid && Math.abs(z - r.z) < r.len / 2;
};

// Scattered pines/rocks: precomputed once on a jittered grid, culled by range.
export const PROPS = [];
for (let gx = -34; gx <= 34; gx++) for (let gz = -40; gz <= 40; gz++) {
  const x = gx * 78 + (hash(gx, gz) - 0.5) * 56, z = gz * 78 + (hash(gz, gx + 40) - 0.5) * 56;
  const h = terrainH(x, z), d = Math.abs(x - riverX(z));
  if (isWater(x, z) || onRunway(x, z)) continue;
  if (Math.hypot(x - WORLD.town.x, z - WORLD.town.z) < 215) continue;
  const pine = d > 150 && d < 760 && h > 26 && hash(gx * 3, gz) > 0.34;
  PROPS.push({ x, z, h, kind: pine ? 'pine' : 'rock', s: 0.7 + hash(gx, gz * 7) * 0.9, seed: hash(gx * 9, gz * 5) });
}
// Cinder Flats: two streets of houses, a water tower, a church spire.
export const HOUSES = [];
for (let i = 0; i < 26; i++) {
  const row = i % 2, t = Math.floor(i / 2);
  HOUSES.push({
    x: WORLD.town.x - 120 + t * 21 + (hash(i, 3) - 0.5) * 6,
    z: WORLD.town.z + (row ? 52 : -52) + (hash(i, 8) - 0.5) * 10,
    w: 13 + hash(i, 5) * 7, hgt: 9 + hash(i, 6) * 8, seed: hash(i, 11),
  });
}

export class Fire {
  constructor(x, z, intensity) {
    this.x = x; this.z = z; this.y = terrainH(x, z);
    this.intensity = intensity; this.max = 130; this.out = false;
    this.seed = hash(x, z) * 100; this.spreadT = 26 + hash(z, x) * 30;
  }
  get radius() { return 26 + this.intensity * 0.55; }
  update(dt, grow, wind, fires) {
    if (this.out) return null;
    this.intensity = Math.min(this.max, this.intensity + grow * dt * (0.7 + this.intensity / 160));
    this.spreadT -= dt;
    if (this.spreadT <= 0 && this.intensity > 78 && fires.filter(f => !f.out).length < 14) {
      this.spreadT = 34 + hash(this.x + this.intensity, this.z) * 26;
      const a = hash(this.z, this.x + this.spreadT) * Math.PI * 2;
      const nx = this.x + Math.cos(a) * 150 + wind * 7, nz = this.z + Math.sin(a) * 150;
      if (!isWater(nx, nz) && Math.abs(nx) < 1400 && Math.abs(nz) < 1900)
        return new Fire(nx, nz, 34);
    }
    return null;
  }
  douse(amount) {
    this.intensity -= amount;
    if (this.intensity <= 4) { this.intensity = 0; this.out = true; return true; }
    return false;
  }
}
