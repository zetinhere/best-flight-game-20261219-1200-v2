// Emberline — Canyon Firebomber.
// Fly a twin-engine water bomber over a red-rock canyon at dusk: skim the
// river to scoop a belly tank full, climb to the burning benches, line up
// the impact reticle and rain the load onto wildfires before they spread
// to Cinder Flats. Keyboard + mouse, procedural audio, no network, no assets.
import { SHIFTS, PLANE, WORLD } from './config.js';
import { Fire, terrainH, isWater, onRunway, riverX } from './world.js';
import { Renderer } from './render.js';
import { AudioEngine } from './audio.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

class Game {
  constructor() {
    this.renderer = new Renderer(document.getElementById('game'));
    this.audio = new AudioEngine();
    this.shifts = SHIFTS;
    this.shiftIndex = clamp(parseInt(params.get('shift') || '0', 10) || 0, 0, 2);
    this.keys = new Set();
    this.mouse = { down: false, x: 0, y: 0 };
    this.t = 0; this.flash = 0; this.banner = ''; this.bannerT = 0;
    this.particles = []; this.dropping = 0; this.scooping = false;
    this.state = 'title';
    this.reset(this.shiftIndex);
    if (shot) this.setupShot(shot);
    this.bind();
    this.last = performance.now();
    requestAnimationFrame(now => this.frame(now));
  }
  reset(idx) {
    this.shiftIndex = idx;
    this.shift = SHIFTS[idx];
    this.wind = this.shift.wind;
    this.fires = this.shift.fires.map(([x, z, i]) => new Fire(x, z, i));
    this.timeLeft = this.shift.time;
    this.townHealth = this.shift.town;
    this.score = 0;
    this.stats = { out: 0, total: this.fires.length, dropped: 0, bestDrop: 0, timeBonus: 0, scoops: 0 };
    this.particles = []; this.dropping = 0; this.endReason = '';
    // Airborne over the lake, heading north up the canyon toward first smoke.
    this.plane = {
      x: riverX(-980), z: -980, y: 150, heading: 0, pitch: 0.04, roll: 0,
      speed: 68, throttle: 0.62, tank: 0, fuel: PLANE.fuel, hull: PLANE.hull,
      vy: 0, grounded: false,
    };
    this.say(`${this.shift.name} — ${this.shift.brief}`);
  }
  say(text) { this.banner = text; this.bannerT = 6; statusEl.textContent = text; }
  setupShot(name) {
    // Deterministic poses for screenshots: real renders of this same code.
    const p = this.plane;
    if (name === 'cover') {          // banking toward a wall fire, load away
      this.state = 'play';
      const f = this.fires[1];
      p.x = f.x - 340; p.z = f.z - 610; p.y = f.y + 165; p.heading = Math.atan2(f.x - p.x, f.z - p.z);
      p.roll = 0.34; p.pitch = -0.04; p.speed = 74; p.tank = 72; p.throttle = 0.7;
      this.dropping = 0.9; this.score = 4250;
      for (let i = 0; i < 55; i++) this.spawnDropParticle(true);
      this.say('Load away — rain on the east wall!');
    } else if (name === 'scoop') {   // skimming the river, spray flying
      this.state = 'play';
      p.z = -420; p.x = riverX(p.z); p.y = 13; p.heading = 0.08; p.speed = 82;
      p.tank = 58; p.throttle = 0.86; this.scooping = true; this.score = 1800;
      this.say('Scooping — tank filling…');
    } else if (name === 'town') {    // final pass over Cinder Flats, fires out
      this.state = 'play';
      this.fires.forEach((f, i) => { if (i < 2) { f.out = true; f.intensity = 0; } });
      p.x = WORLD.town.x - 260; p.z = WORLD.town.z - 430; p.y = 240;
      p.heading = Math.atan2(WORLD.town.x - p.x, WORLD.town.z - p.z);
      p.roll = -0.3; p.speed = 70; p.tank = 100; this.score = 9100;
      this.say('One fire left — Cinder Flats is holding.');
    } else if (name === 'title') {
      this.state = 'title';
      p.x = riverX(-500); p.z = -500; p.y = 190; p.heading = 0.22; p.roll = 0.18; p.speed = 66;
    }
    this.bannerT = 999;
  }
  bind() {
    addEventListener('resize', () => this.renderer.resize());
    addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k); this.audio.ensure();
      if (k === 'm') { this.audio.muted = !this.audio.muted; this.say(this.audio.muted ? 'Sound off' : 'Sound on'); }
      if (k >= '1' && k <= '3') { this.reset(+k - 1); if (this.state !== 'title') this.state = 'play'; }
      else if (k === 'enter') this.confirm();
      else if (k === 'p' || k === 'escape') {
        if (this.state === 'play') this.state = 'pause';
        else if (this.state === 'pause') this.state = 'play';
      } else if (k === 'r' && this.state !== 'title') { this.reset(this.shiftIndex); this.state = 'play'; }
      else if (k === ' ' && this.state === 'play') this.drop();
    });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    const cv = this.renderer.cv;
    cv.addEventListener('pointerdown', e => {
      this.audio.ensure();
      this.mouse.down = true; this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (this.state === 'title' || this.state === 'win' || this.state === 'lose') this.confirm();
      else if (this.state === 'play' && e.button === 0 && e.shiftKey === false && this.mouseHeldMs === undefined) {
        // A quick click drops; holding steers. Decide on release for clicks.
        this.mouse.downAt = performance.now();
      }
    });
    cv.addEventListener('pointermove', e => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    cv.addEventListener('pointerup', () => {
      if (this.state === 'play' && this.mouse.downAt && performance.now() - this.mouse.downAt < 220) this.drop();
      this.mouse.down = false; this.mouse.downAt = 0;
    });
  }
  confirm() {
    this.audio.ensure();
    if (this.state === 'title') { this.reset(this.shiftIndex); this.state = 'play'; }
    else if (this.state === 'pause') this.state = 'play';
    else if (this.state === 'win') {
      this.reset(Math.min(2, this.shiftIndex + 1)); this.state = 'play';
    } else if (this.state === 'lose') { this.reset(this.shiftIndex); this.state = 'play'; }
  }
  prompt() {
    const p = this.plane;
    if (this.state !== 'play') return '';
    if (this.scooping) return 'SCOOPING — hold her steady on the water';
    if (p.tank <= 1) return 'Tank empty — skim the river or lake low to scoop';
    if (p.tank >= 99) return 'Tank full — line up the reticle, SPACE to drop';
    if (p.fuel < 18) return 'Fuel low — land on Strip 09 to refuel and repair';
    if (p.speed < PLANE.stall + 4) return 'STALL — nose down, add throttle';
    return '';
  }
  predictDrop() {
    // Ballistic forecast with the same gravity/drag the particles use.
    const p = this.plane;
    let x = p.x, y = p.y - 4, z = p.z;
    let vx = Math.sin(p.heading) * p.speed, vz = Math.cos(p.heading) * p.speed, vy = p.vy - 2;
    for (let i = 0; i < 240; i++) {
      vy -= 26 * 0.05; vx *= 0.995; vz *= 0.995;
      x += (vx + this.wind) * 0.05; z += vz * 0.05; y += vy * 0.05;
      if (y <= terrainH(x, z)) return { x, y: terrainH(x, z), z };
    }
    return null;
  }
  drop() {
    const p = this.plane;
    if (p.tank <= 1 || this.dropping > 0) { if (p.tank <= 1) this.say('Tank is dry — scoop the river first.'); return; }
    this.dropping = 1.15; this._dropScore = 0;
    this.stats.dropped += p.tank / 100;
    this.audio.drop();
    this.say('Load away!');
  }
  spawnDropParticle(scatter = false) {
    const p = this.plane;
    this.particles.push({
      kind: 'water',
      x: p.x + (Math.random() - 0.5) * 10, y: p.y - 5 - (scatter ? Math.random() * 70 : 0),
      z: p.z + (Math.random() - 0.5) * 10 - (scatter ? Math.random() * 60 : 0),
      vx: Math.sin(p.heading) * p.speed * (0.92 + Math.random() * 0.1),
      vz: Math.cos(p.heading) * p.speed * (0.92 + Math.random() * 0.1),
      vy: p.vy - 3 - Math.random() * 4, life: 4, size: 2.6 + Math.random() * 2.4,
    });
  }
  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    if (shot) { this.t += dt; this.updateParticles(dt * 0.35); } // frozen pose, live flames
    else this.update(dt);
    this.renderer.draw(this);
    requestAnimationFrame(n => this.frame(n));
  }
  update(dt) {
    this.t += dt;
    if (this.bannerT > 0 && this.bannerT < 900) this.bannerT -= dt;
    this.flash = Math.max(0, this.flash - dt * 1.6);
    const p = this.plane;
    if (this.state === 'title') { // gentle autopilot behind the title
      p.heading += Math.sin(this.t * 0.11) * 0.05 * dt;
      p.roll = Math.sin(this.t * 0.11) * 0.22;
      p.x += Math.sin(p.heading) * p.speed * dt;
      p.z += Math.cos(p.heading) * p.speed * dt;
      p.y = 190 + Math.sin(this.t * 0.3) * 14;
      if (p.z > 900) { p.z = -900; p.x = riverX(-900); }
      this.updateFires(dt, true);
      this.updateParticles(dt);
      return;
    }
    if (this.state !== 'play') { this.updateParticles(dt); return; }

    // --- controls -------------------------------------------------------
    const k = this.keys;
    let pitchIn = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    let rollIn = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    if (this.mouse.down && performance.now() - (this.mouse.downAt || 0) > 220) {
      rollIn += clamp((this.mouse.x / innerWidth - 0.5) * 2.6, -1, 1);
      pitchIn += clamp((0.5 - this.mouse.y / innerHeight) * 2.2, -1, 1);
    }
    if (k.has('shift')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
    if (k.has('control')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);

    // --- flight model ---------------------------------------------------
    const authority = clamp(p.speed / 62, 0.35, 1.15);
    p.roll += (clamp(rollIn, -1, 1) * 0.95 - p.roll) * Math.min(1, dt * 3.4);
    p.pitch += (clamp(pitchIn, -1, 1) * 0.42 - p.pitch) * Math.min(1, dt * 2.6);
    p.heading += Math.sin(p.roll) * 0.62 * authority * dt;
    const targetSpeed = 26 + p.throttle * 96 - p.pitch * 34;
    p.speed += (clamp(targetSpeed, PLANE.minSpeed, PLANE.maxSpeed) - p.speed) * Math.min(1, dt * 0.55);
    const stalled = p.speed < PLANE.stall;
    p.vy = p.pitch * p.speed * 0.62 - (stalled ? (PLANE.stall - p.speed) * 0.9 : 0)
         + this.thermalLift() ;
    p.x += (Math.sin(p.heading) * p.speed + this.wind * 0.35) * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y += p.vy * dt;
    p.y = Math.min(p.y, 620);
    p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 0.34));
    if (p.fuel <= 0) p.throttle = Math.max(0, p.throttle - dt * 0.4);
    // Soft world edge: nudge back into the canyon.
    if (Math.abs(p.x) > WORLD.bound || Math.abs(p.z) > WORLD.bound + 400) {
      p.heading += dt * 0.5; this.say('Turn back — the fire line is in the canyon.');
    }

    // --- ground, water, runway -----------------------------------------
    const ground = terrainH(p.x, p.z);
    this.scooping = false;
    if (isWater(p.x, p.z) && p.y < 16 && p.speed > 46 && Math.abs(p.roll) < 0.35) {
      this.scooping = true;
      p.y = Math.max(p.y, 9);
      if (p.tank < 100) {
        p.tank = Math.min(100, p.tank + dt * 26);
        if (p.tank >= 100 && !this._tankFullSaid) {
          this._tankFullSaid = true; this.stats.scoops++;
          this.say('Tank full — climb for the fire line.'); this.audio.chime();
        }
      }
      p.hull = Math.max(0, p.hull - dt * 0.7); // hull pounding on the step
      for (let i = 0; i < 3; i++) this.particles.push({
        kind: 'steam', x: p.x + (Math.random() - 0.5) * 14, y: 3, z: p.z - Math.cos(p.heading) * 18,
        vx: -Math.sin(p.heading) * 22, vz: -Math.cos(p.heading) * 22, vy: 7 + Math.random() * 6,
        life: 0.8, size: 3.4,
      });
    } else if (p.tank < 96) this._tankFullSaid = false;

    if (p.y <= ground + 5) {
      if (onRunway(p.x, p.z) && p.vy > -9 && Math.abs(p.roll) < 0.3) {
        p.y = ground + 5; p.grounded = true;
        p.speed = Math.max(0, p.speed - dt * 26);
        p.fuel = Math.min(100, p.fuel + dt * 22);
        p.hull = Math.min(100, p.hull + dt * 9);
        if (p.fuel > 96 && !this._serviced) {
          this._serviced = true; this.say('Refuelled and patched — throttle up to roll.'); this.audio.chime();
        }
        if (p.throttle > 0.72 && p.speed > 52) { p.grounded = false; p.y += 6; this._serviced = false; }
      } else if (isWater(p.x, p.z) && p.vy > -12) {
        p.y = 9; // porpoising on the step, not a crash
      } else {
        const hard = p.vy < -16 || p.speed > 96;
        p.hull -= hard ? 46 : 17;
        p.y = ground + 26; p.vy = Math.abs(p.vy) * 0.3; p.speed *= 0.72;
        this.flash = 1; this.audio.thud();
        this.say(hard ? 'Heavy impact — hull torn!' : 'Scraped the canyon wall!');
        if (p.hull <= 0) return this.end(false, 'The bomber broke up on the canyon wall.');
      }
    } else p.grounded = false;

    // --- water drop ------------------------------------------------------
    if (this.dropping > 0) {
      this.dropping -= dt;
      const rate = Math.min(p.tank, dt * 92);
      p.tank -= rate;
      for (let i = 0; i < 7; i++) this.spawnDropParticle();
      if (p.tank <= 0) this.dropping = 0;
    }
    this.updateParticles(dt);
    this.updateFires(dt, false);

    // Heat damage + ember turbulence near big fires.
    let fireNear = 0;
    for (const f of this.fires) {
      if (f.out) continue;
      const d = Math.hypot(f.x - p.x, f.z - p.z), dy = p.y - f.y;
      if (d < f.radius + 70 && dy < 130) {
        fireNear = Math.max(fireNear, 1 - d / (f.radius + 70));
        p.hull -= dt * 2.6 * fireNear;
        p.roll += Math.sin(this.t * 13 + f.seed) * dt * 0.5 * fireNear;
      }
    }
    if (p.hull <= 0) return this.end(false, 'Heat and embers took the bomber down.');
    this.audio.update({
      throttle: p.throttle, speed: p.speed, scooping: this.scooping,
      fireNear, playing: true,
    });

    // --- clock, town, win/lose ------------------------------------------
    this.timeLeft -= dt;
    const townThreat = this.fires.some(f => !f.out &&
      Math.hypot(f.x - WORLD.town.x, f.z - WORLD.town.z) < 330);
    if (townThreat) {
      this.townHealth -= dt * 1.5;
      if (Math.floor(this.t) % 9 === 0 && !this._townWarned) {
        this._townWarned = true; this.audio.warn();
        this.say(`Fire is at the edge of ${WORLD.town.name}!`);
        setTimeout(() => this._townWarned = false, 9000);
      }
    }
    if (this.townHealth <= 0) return this.end(false, `${WORLD.town.name} was overrun by the fire front.`);
    if (this.fires.every(f => f.out)) {
      this.stats.timeBonus = Math.round(Math.max(0, this.timeLeft) * 6 + this.townHealth * 14 + p.hull * 9);
      this.score += this.stats.timeBonus;
      return this.end(true, `Every fire is out and ${WORLD.town.name} still stands.`);
    }
    if (this.timeLeft <= 0) return this.end(false, 'Night fell with fires still burning.');
  }
  thermalLift() {
    // Rising air over fires: free climb, rough ride.
    const p = this.plane; let lift = 0;
    for (const f of this.fires) {
      if (f.out) continue;
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (d < 190 && p.y - f.y < 260) lift += (1 - d / 190) * 7;
    }
    return lift;
  }
  updateFires(dt, ambient) {
    const born = [];
    for (const f of this.fires) {
      const child = f.update(dt, ambient ? 0 : this.shift.grow, this.wind, this.fires);
      if (child) born.push(child);
      if (!f.out && Math.random() < dt * 7) { // embers
        this.particles.push({
          kind: 'ember', x: f.x + (Math.random() - 0.5) * f.radius, y: f.y + 8,
          z: f.z + (Math.random() - 0.5) * f.radius,
          vx: this.wind * 1.6, vz: (Math.random() - 0.5) * 6, vy: 16 + Math.random() * 20,
          life: 1.6 + Math.random(), size: 1.6,
        });
      }
    }
    for (const child of born) {
      this.fires.push(child); this.stats.total++;
      this.say('Spot fire! Embers jumped the line — new smoke on the chart.');
      this.audio.warn();
    }
  }
  updateParticles(dt) {
    const keep = [];
    for (const pt of this.particles) {
      pt.life -= dt;
      if (pt.kind === 'water') {
        pt.vy -= 26 * dt; pt.vx *= 0.995; pt.vz *= 0.995;
        pt.x += (pt.vx + this.wind) * dt; pt.z += pt.vz * dt; pt.y += pt.vy * dt;
        const gy = terrainH(pt.x, pt.z);
        if (pt.y <= gy + 1) { this.splash(pt); continue; }
      } else {
        pt.x += pt.vx * dt; pt.z += pt.vz * dt; pt.y += pt.vy * dt;
        pt.vy *= 0.98;
      }
      if (pt.life > 0) keep.push(pt);
    }
    this.particles = keep.slice(-900);
  }
  splash(pt) {
    // Each water particle douses a little; a well-aimed load adds up fast
    // and accuracy is scored by how much lands on burning ground.
    let hit = false;
    for (const f of this.fires) {
      if (f.out) continue;
      const d = Math.hypot(f.x - pt.x, f.z - pt.z);
      if (d < f.radius + 46) {
        hit = true;
        const before = f.intensity;
        if (f.douse(1.05)) {
          this.stats.out++;
          const pts = 900 + Math.round(before * 4);
          this.score += pts; this._dropScore = (this._dropScore || 0) + pts;
          this.stats.bestDrop = Math.max(this.stats.bestDrop, this._dropScore);
          this.say(`Fire out! +${pts} — ${this.fires.filter(x => !x.out).length} still burning.`);
          this.audio.splash(true);
          for (let i = 0; i < 26; i++) this.particles.push({
            kind: 'steam', x: f.x + (Math.random() - 0.5) * f.radius, y: f.y + 10,
            z: f.z + (Math.random() - 0.5) * f.radius, vx: this.wind, vz: 0,
            vy: 12 + Math.random() * 14, life: 1.8, size: 5,
          });
        } else {
          this.score += 7; this._dropScore = (this._dropScore || 0) + 7;
          this.stats.bestDrop = Math.max(this.stats.bestDrop, this._dropScore);
        }
      }
    }
    if (hit && Math.random() < 0.12) this.particles.push({
      kind: 'steam', x: pt.x, y: pt.y + 4, z: pt.z, vx: 0, vz: 0, vy: 9, life: 1.1, size: 4,
    });
  }
  end(win, reason) {
    this.state = win ? 'win' : 'lose';
    this.endReason = reason;
    this.audio.fanfare(win);
    this.audio.update({ throttle: 0, speed: 0, scooping: false, fireNear: 0, playing: false });
    statusEl.textContent = `${win ? 'Shift complete' : 'Shift failed'}: ${reason} Score ${this.score}.`;
  }
}
window.__emberline = new Game();
