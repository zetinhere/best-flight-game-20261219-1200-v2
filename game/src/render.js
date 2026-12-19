// Rendering: chase camera over a projected canyon mesh, billboard pines,
// houses, fires with smoke columns, the bomber in frame, and a lit
// instrument panel (speed/altitude tapes, compass, gauges, minimap).
import { PAL, WORLD, KEYS_HELP } from './config.js';
import { terrainH, riverX, riverHalf, isWater, PROPS, HOUSES, hash } from './world.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

export class Renderer {
  constructor(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); this.resize(); }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // Camera sits behind/above the bomber; yaw from heading, slight pitch lag.
  project(g, x, y, z) {
    const p = g.plane, fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const rx = fz, rz = -fx;
    const camX = p.x - fx * 46, camZ = p.z - fz * 46, camY = p.y + 15;
    const dx = x - camX, dz = z - camZ;
    const depth = dx * fx + dz * fz, side = dx * rx + dz * rz;
    if (depth < 6) return null;
    const f = this.H * 0.92;
    return {
      x: this.W / 2 + (side / depth) * f - p.roll * this.W * 0.06,
      y: this.H * 0.52 - ((y - camY) / depth) * f + p.pitch * this.H * 0.16,
      depth, scale: f / depth,
    };
  }
  draw(g) {
    const c = this.ctx, W = this.W, H = this.H;
    this.sky(g);
    this.terrain(g);
    this.river(g);
    this.runway(g);
    this.town(g);
    this.props(g);
    this.fires(g);
    this.particles(g);
    this.dropMarker(g);
    this.plane(g);
    if (g.state === 'title') this.title(g);
    else { this.hud(g); if (g.state !== 'play') this.overlay(g); }
    if (g.flash > 0) { c.fillStyle = `rgba(255,120,40,${g.flash * 0.35})`; c.fillRect(0, 0, W, H); }
  }
  sky(g) {
    const c = this.ctx, W = this.W, H = this.H, p = g.plane;
    const grad = c.createLinearGradient(0, 0, 0, H * 0.72);
    grad.addColorStop(0, PAL.skyTop); grad.addColorStop(0.45, PAL.skyMid); grad.addColorStop(1, PAL.skyLow);
    c.fillStyle = grad; c.fillRect(0, 0, W, H);
    // Low sun ahead-left, drifting with heading; haze band at the horizon.
    const sunA = ((2.6 - p.heading) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    if (Math.abs(sunA) < 1.2) {
      const sx = W / 2 + Math.tan(sunA) * H * 0.92, sy = H * 0.40 + p.pitch * H * 0.16;
      const sg = c.createRadialGradient(sx, sy, 4, sx, sy, H * 0.42);
      sg.addColorStop(0, 'rgba(255,230,180,.95)'); sg.addColorStop(0.12, 'rgba(255,170,90,.55)');
      sg.addColorStop(1, 'rgba(255,140,70,0)');
      c.fillStyle = sg; c.fillRect(0, 0, W, H * 0.8);
      c.fillStyle = PAL.sun; c.beginPath(); c.arc(sx, sy, H * 0.035, 0, 7); c.fill();
    }
    // Drifting smoke haze layers + a few high clouds.
    c.fillStyle = 'rgba(90,50,60,.20)';
    for (let i = 0; i < 7; i++) {
      const cx = ((hash(i, 4) * 1.6 - p.heading * 0.12 + g.t * 0.002) % 1.6) * W;
      c.beginPath(); c.ellipse(cx, H * (0.10 + hash(i, 9) * 0.2), W * 0.16, H * 0.022, 0, 0, 7); c.fill();
    }
    const hz = c.createLinearGradient(0, H * 0.34, 0, H * 0.62);
    hz.addColorStop(0, 'rgba(255,160,90,0)'); hz.addColorStop(1, 'rgba(255,150,80,.34)');
    c.fillStyle = hz; c.fillRect(0, H * 0.34, W, H * 0.3);
  }
  terrain(g) {
    const c = this.ctx, p = g.plane, cell = 48, R = 22;
    const gx0 = Math.round(p.x / cell), gz0 = Math.round(p.z / cell);
    const quads = [];
    for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) {
      const x = (gx0 + i) * cell, z = (gz0 + j) * cell;
      const pts = [[x, z], [x + cell, z], [x + cell, z + cell], [x, z + cell]]
        .map(([px, pz]) => this.project(g, px, terrainH(px, pz), pz));
      if (pts.some(q => !q)) continue;
      const cxm = x + cell / 2, czm = z + cell / 2, h = terrainH(cxm, czm);
      quads.push({ pts, depth: pts[0].depth, x: cxm, z: czm, h });
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
      const dRiver = Math.abs(q.x - riverX(q.z));
      let col;
      if (isWater(q.x, q.z)) col = PAL.water;
      else if (dRiver < riverHalf(q.z) + 46 && q.h < 22) col = PAL.sand;
      else if (q.h > 34 && q.h < 168 && dRiver > 165 && dRiver < 720 && hash(Math.round(q.x / 48), Math.round(q.z / 48)) > 0.42) col = PAL.scrub;
      else col = PAL.rock[Math.min(4, Math.max(0, Math.floor(q.h / 62)))];
      // Warm the faces the low sun catches; cool the shadowed wall.
      const shade = clamp(0.82 + (q.x - riverX(q.z)) / 2600 + q.h / 1500, 0.62, 1.12);
      const fog = clamp(1 - q.depth / 2400, 0.25, 1);
      c.fillStyle = shadeColor(col, shade * fog, 1 - fog);
      c.beginPath();
      q.pts.forEach((pt, i) => i ? c.lineTo(pt.x, pt.y) : c.moveTo(pt.x, pt.y));
      c.closePath(); c.fill();
    }
  }
  river(g) { // animated sparkle ribbon over the water cells
    const c = this.ctx, p = g.plane;
    c.strokeStyle = 'rgba(160,230,250,.5)'; c.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const z = Math.floor((p.z - 700) / 90) * 90 + i * 90 + hash(i, Math.floor(p.z / 90)) * 40;
      const a = this.project(g, riverX(z) - 18, 0.5, z), b = this.project(g, riverX(z + 46) + 14, 0.5, z + 46);
      if (!a || !b) continue;
      c.globalAlpha = clamp(0.5 - a.depth / 2600, 0, 0.5) * (0.6 + 0.4 * Math.sin(g.t * 3 + i));
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    c.globalAlpha = 1;
  }
  runway(g) {
    const c = this.ctx, r = WORLD.runway;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) =>
      this.project(g, r.x + sx * r.wid / 2, 97, r.z + sz * r.len / 2));
    if (corners.some(q => !q)) return;
    c.fillStyle = '#4a3a34'; poly(c, corners);
    c.strokeStyle = 'rgba(255,240,210,.85)'; c.lineWidth = 2;
    for (let i = -4; i <= 4; i++) {
      const a = this.project(g, r.x, 97.4, r.z + i * 52 - 14), b = this.project(g, r.x, 97.4, r.z + i * 52 + 14);
      if (a && b) { c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    }
    // Threshold lights + windsock pole so base reads from the air.
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      const q = this.project(g, r.x + sx * r.wid / 2, 99, r.z + sz * r.len / 2);
      if (q) { c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(q.x, q.y, Math.max(2, q.scale * 1.6), 0, 7); c.fill(); }
    }
    const label = this.project(g, r.x, 104, r.z);
    if (label && label.depth < 1500) this.tag(label.x, label.y, r.name, PAL.cyan);
  }
  town(g) {
    const c = this.ctx;
    const items = HOUSES.map(h => ({ h, q: this.project(g, h.x, 118, h.z) })).filter(o => o.q && o.q.depth < 2200);
    items.sort((a, b) => b.q.depth - a.q.depth);
    for (const { h, q } of items) {
      const w = h.w * q.scale, hgt = h.hgt * q.scale;
      if (w < 2) continue;
      c.fillStyle = h.seed > 0.5 ? '#e8d3ae' : '#cfa87e';
      c.fillRect(q.x - w / 2, q.y - hgt, w, hgt);
      c.fillStyle = '#8a4030';
      c.beginPath(); c.moveTo(q.x - w * 0.62, q.y - hgt); c.lineTo(q.x, q.y - hgt * 1.55);
      c.lineTo(q.x + w * 0.62, q.y - hgt); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,220,130,.95)'; // lit windows at dusk
      c.fillRect(q.x - w * 0.28, q.y - hgt * 0.62, Math.max(1.5, w * 0.16), Math.max(1.5, hgt * 0.2));
      c.fillRect(q.x + w * 0.12, q.y - hgt * 0.62, Math.max(1.5, w * 0.16), Math.max(1.5, hgt * 0.2));
    }
    // Water tower + spire silhouettes.
    const tw = this.project(g, WORLD.town.x + 150, 118, WORLD.town.z - 30);
    if (tw && tw.depth < 2200) {
      const s = tw.scale;
      c.strokeStyle = '#5a3a30'; c.lineWidth = Math.max(1.5, s * 1.4);
      c.beginPath(); c.moveTo(tw.x - 7 * s, tw.y); c.lineTo(tw.x - 4 * s, tw.y - 30 * s);
      c.moveTo(tw.x + 7 * s, tw.y); c.lineTo(tw.x + 4 * s, tw.y - 30 * s); c.stroke();
      c.fillStyle = '#9a5a40'; c.beginPath(); c.ellipse(tw.x, tw.y - 36 * s, 11 * s, 8 * s, 0, 0, 7); c.fill();
      this.tag(tw.x, tw.y - 52 * s, WORLD.town.name.toUpperCase(), PAL.accent);
    }
  }
  props(g) {
    const c = this.ctx, p = g.plane;
    const near = [];
    for (const pr of PROPS) {
      const dx = pr.x - p.x, dz = pr.z - p.z;
      if (dx * dx + dz * dz > 1500 * 1500) continue;
      const q = this.project(g, pr.x, pr.h, pr.z);
      if (q) near.push({ pr, q });
    }
    near.sort((a, b) => b.q.depth - a.q.depth);
    for (const { pr, q } of near) {
      const s = q.scale * pr.s;
      if (s < 0.12) continue;
      if (pr.kind === 'pine') {
        c.fillStyle = '#4a3220'; c.fillRect(q.x - s * 0.7, q.y - 6 * s, s * 1.4, 6 * s);
        c.fillStyle = pr.seed > 0.5 ? PAL.pine : '#3a5c34';
        for (let i = 0; i < 3; i++) {
          const w = (11 - i * 2.6) * s, y = q.y - (5 + i * 6.5) * s;
          c.beginPath(); c.moveTo(q.x - w / 2, y); c.lineTo(q.x, y - 9 * s); c.lineTo(q.x + w / 2, y);
          c.closePath(); c.fill();
        }
      } else {
        c.fillStyle = '#8a5a44';
        c.beginPath(); c.moveTo(q.x - 6 * s, q.y); c.lineTo(q.x - 2 * s, q.y - 7 * s);
        c.lineTo(q.x + 4 * s, q.y - 9 * s); c.lineTo(q.x + 7 * s, q.y); c.closePath(); c.fill();
      }
    }
  }
  fires(g) {
    const c = this.ctx;
    const list = g.fires.map(f => ({ f, q: this.project(g, f.x, f.y, f.z) }))
      .filter(o => o.q).sort((a, b) => b.q.depth - a.q.depth);
    for (const { f, q } of list) {
      const r = f.radius * q.scale;
      if (f.out) { // scorched scar + steam wisps
        c.fillStyle = 'rgba(30,22,20,.75)';
        c.beginPath(); c.ellipse(q.x, q.y, r, r * 0.34, 0, 0, 7); c.fill();
        continue;
      }
      // Glow pool on the ground, then layered flame tongues.
      const glow = c.createRadialGradient(q.x, q.y, 2, q.x, q.y, r * 2.1);
      glow.addColorStop(0, 'rgba(255,140,40,.55)'); glow.addColorStop(1, 'rgba(255,90,20,0)');
      c.fillStyle = glow; c.beginPath(); c.ellipse(q.x, q.y, r * 2.1, r * 0.8, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(40,26,22,.8)';
      c.beginPath(); c.ellipse(q.x, q.y, r, r * 0.34, 0, 0, 7); c.fill();
      const tongues = 9;
      for (let i = 0; i < tongues; i++) {
        const fx = q.x + (hash(i, f.seed) - 0.5) * r * 1.7;
        const flick = 0.72 + 0.5 * Math.sin(g.t * (7 + i) + f.seed + i * 2.4) * Math.sin(g.t * 3.1 + i);
        const fh = r * (0.95 + hash(i * 3, f.seed) * 0.8) * flick * (0.5 + f.intensity / 130);
        const fw = r * 0.34;
        for (let layer = 0; layer < 3; layer++) {
          c.fillStyle = PAL.fire[layer];
          c.globalAlpha = 0.88 - layer * 0.18;
          const lw = fw * (1 - layer * 0.3), lh = fh * (1 - layer * 0.26);
          c.beginPath();
          c.moveTo(fx - lw / 2, q.y);
          c.quadraticCurveTo(fx - lw * 0.4, q.y - lh * 0.55, fx + Math.sin(g.t * 5 + i) * lw * 0.5, q.y - lh);
          c.quadraticCurveTo(fx + lw * 0.4, q.y - lh * 0.55, fx + lw / 2, q.y);
          c.closePath(); c.fill();
        }
        c.globalAlpha = 1;
      }
      // Smoke column leaning with the wind.
      for (let i = 0; i < 6; i++) {
        const rise = ((g.t * 0.14 + i / 6 + f.seed) % 1);
        const sx = q.x + rise * g.wind * 9 * q.scale + Math.sin(g.t + i * 2) * r * 0.16;
        const sy = q.y - r * 1.2 - rise * Math.min(r * 4.2, 260);
        c.fillStyle = `${PAL.smoke}${0.20 * (1 - rise)})`;
        c.beginPath(); c.ellipse(sx, sy, Math.min(r * (0.4 + rise * 0.9), 90), Math.min(r * (0.3 + rise * 0.6), 60), 0, 0, 7); c.fill();
      }
      if (q.depth < 1900) this.tag(q.x, q.y - r * 3.1, `FIRE ${Math.round(f.intensity)}`, PAL.bad);
    }
  }
  particles(g) {
    const c = this.ctx;
    for (const pt of g.particles) {
      const q = this.project(g, pt.x, pt.y, pt.z);
      if (!q) continue;
      const s = Math.min(13, Math.max(1, pt.size * q.scale));
      c.globalAlpha = clamp(pt.life, 0, 1) * (pt.kind === 'smoke' ? 0.4 : 0.85);
      c.fillStyle = pt.kind === 'water' ? '#aee6f7' : pt.kind === 'steam' ? '#f2ece2' :
        pt.kind === 'ember' ? '#ffb03a' : '#4a3a3a';
      c.beginPath(); c.arc(q.x, q.y, s, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }
  dropMarker(g) {
    // Predicted impact reticle: where the load will land if dropped now.
    if (g.state !== 'play' || g.plane.tank <= 1) return;
    const c = this.ctx, hit = g.predictDrop();
    if (!hit) return;
    const q = this.project(g, hit.x, hit.y + 2, hit.z);
    if (!q) return;
    const r = Math.min(150, Math.max(10, 58 * q.scale));
    const onFire = g.fires.some(f => !f.out && Math.hypot(f.x - hit.x, f.z - hit.z) < f.radius + 40);
    c.strokeStyle = onFire ? PAL.good : 'rgba(174,230,247,.9)';
    c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(q.x, q.y, r, r * 0.36, 0, 0, 7); c.stroke();
    c.beginPath(); c.ellipse(q.x, q.y, r * 0.55, r * 0.2, 0, 0, 7); c.stroke();
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      c.beginPath();
      c.moveTo(q.x + Math.cos(a) * r * 1.12, q.y + Math.sin(a) * r * 0.4);
      c.lineTo(q.x + Math.cos(a) * r * 1.38, q.y + Math.sin(a) * r * 0.5);
      c.stroke();
    }
    this.tag(q.x, q.y - r * 0.62, onFire ? 'DROP — ON TARGET' : 'IMPACT', onFire ? PAL.good : PAL.cyan);
  }
  plane(g) {
    // The bomber, seen from behind-above: high wing, twin booms, belly tank,
    // spinning prop disc, nav lights, scoop spray when skimming.
    const c = this.ctx, p = g.plane, W = this.W, H = this.H;
    const cx = W / 2, cy = H * (g.state === 'title' ? 0.50 : 0.585) + Math.sin(g.t * 2.2) * 3 - p.pitch * H * 0.05;
    const s = Math.min(W, H) / (g.state === 'title' ? 820 : 700);
    c.save(); c.translate(cx, cy); c.rotate(p.roll * 0.82); c.scale(s, s);
    // Water stream pouring from the belly doors.
    if (g.dropping > 0) {
      const grad = c.createLinearGradient(0, 26, 0, 190);
      grad.addColorStop(0, 'rgba(190,240,255,.9)'); grad.addColorStop(1, 'rgba(140,220,250,0)');
      c.fillStyle = grad;
      c.beginPath(); c.moveTo(-13, 24); c.lineTo(13, 24); c.lineTo(34, 190); c.lineTo(-34, 190);
      c.closePath(); c.fill();
    }
    if (g.scooping) { // rooster-tail spray
      c.strokeStyle = 'rgba(200,245,255,.85)'; c.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        c.beginPath(); c.moveTo(i * 9, 30);
        c.quadraticCurveTo(i * 26, 86, i * 44, 128 + Math.sin(g.t * 22 + i) * 9); c.stroke();
      }
    }
    // Tailplane + twin fins.
    c.fillStyle = '#c73e2c';
    c.beginPath(); c.moveTo(-96, 44); c.lineTo(96, 44); c.lineTo(78, 60); c.lineTo(-78, 60); c.closePath(); c.fill();
    for (const sx of [-1, 1]) {
      c.fillStyle = '#e04a30';
      c.beginPath(); c.moveTo(sx * 82, 58); c.lineTo(sx * 96, 58); c.lineTo(sx * 92, 14); c.lineTo(sx * 80, 20);
      c.closePath(); c.fill();
      c.fillStyle = '#ffd9a0'; c.fillRect(sx * 84 - 3, 30, 6, 5);
    }
    // Main wing with fire-service cheatline.
    const wing = c.createLinearGradient(0, -16, 0, 30);
    wing.addColorStop(0, '#f4e3c2'); wing.addColorStop(1, '#d9b98a');
    c.fillStyle = wing;
    c.beginPath(); c.moveTo(-238, 6); c.lineTo(-52, -14); c.lineTo(52, -14); c.lineTo(238, 6);
    c.lineTo(226, 26); c.lineTo(-226, 26); c.closePath(); c.fill();
    c.fillStyle = '#e04a30';
    c.beginPath(); c.moveTo(-238, 6); c.lineTo(-196, 2); c.lineTo(-198, 24); c.lineTo(-226, 26); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(238, 6); c.lineTo(196, 2); c.lineTo(198, 24); c.lineTo(226, 26); c.closePath(); c.fill();
    c.fillStyle = 'rgba(60,36,26,.85)';
    c.font = 'bold 15px system-ui,sans-serif'; c.textAlign = 'center';
    c.fillText('EMBERLINE', -168, 17); c.fillText('07', 162, 17);
    // Engine nacelles + prop discs.
    for (const sx of [-1, 1]) {
      c.fillStyle = '#8a4a34';
      c.beginPath(); c.ellipse(sx * 104, 12, 21, 15, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(40,30,30,.30)';
      c.beginPath(); c.ellipse(sx * 104, 10, 44, 9, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,240,220,.35)'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(sx * 104, 10, 44, 9, 0, 0, 7); c.stroke();
    }
    // Fuselage, canopy glass, belly tank.
    const fus = c.createLinearGradient(0, -46, 0, 44);
    fus.addColorStop(0, '#fff2da'); fus.addColorStop(0.55, '#f0d3a4'); fus.addColorStop(1, '#c98d5a');
    c.fillStyle = fus;
    c.beginPath(); c.ellipse(0, 2, 34, 52, 0, 0, 7); c.fill();
    c.fillStyle = '#e04a30'; c.fillRect(-34, 12, 68, 9);
    const glass = c.createLinearGradient(0, -52, 0, -14);
    glass.addColorStop(0, '#bfe9f7'); glass.addColorStop(1, '#2e5a74');
    c.fillStyle = glass;
    c.beginPath(); c.ellipse(0, -30, 21, 24, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.beginPath(); c.ellipse(-7, -40, 6, 11, -0.4, 0, 7); c.fill();
    c.fillStyle = '#5a7d8c';
    c.beginPath(); c.ellipse(0, 34, 24, 15, 0, 0, Math.PI); c.fill();
    c.fillStyle = p.tank > 1 ? PAL.cyan : 'rgba(255,255,255,.25)';
    c.fillRect(-20, 40, 40 * (p.tank / 100), 5);
    // Nav lights: red left, green right, white tail strobe.
    const blink = (g.t % 1.1) < 0.12;
    c.fillStyle = '#ff4a3a'; c.beginPath(); c.arc(-236, 14, 5, 0, 7); c.fill();
    c.fillStyle = '#4aff8a'; c.beginPath(); c.arc(236, 14, 5, 0, 7); c.fill();
    if (blink) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 56, 6, 0, 7); c.fill(); }
    c.restore();
  }
  tag(x, y, text, col) {
    const c = this.ctx;
    c.font = 'bold 12px system-ui,sans-serif'; c.textAlign = 'center';
    const w = c.measureText(text).width + 14;
    c.fillStyle = 'rgba(24,12,10,.66)';
    roundRect(c, x - w / 2, y - 11, w, 20, 6); c.fill();
    c.fillStyle = col; c.fillText(text, x, y + 3);
  }
  hud(g) {
    const c = this.ctx, W = this.W, H = this.H, p = g.plane;
    const agl = Math.max(0, p.y - terrainH(p.x, p.z));
    // Top compass strip with heading bug and fire/town markers.
    const cw = Math.min(560, W * 0.52), cx0 = W / 2 - cw / 2;
    panel(c, cx0, 14, cw, 44);
    c.save(); c.beginPath(); c.rect(cx0 + 4, 16, cw - 8, 40); c.clip();
    const hdg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    c.font = 'bold 13px system-ui,sans-serif'; c.textAlign = 'center';
    for (let d = -60; d <= 60; d += 15) {
      const deg = Math.round((hdg + d) / 15) * 15;
      const x = W / 2 + (deg - hdg) * (cw / 130);
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW', 360: 'N' }[((deg % 360) + 360) % 360];
      c.fillStyle = label ? PAL.ink : PAL.dim;
      c.fillText(label || String(((deg % 360) + 360) % 360).padStart(3, '0'), x, 38);
      c.fillRect(x - 1, 44, 2, 7);
    }
    c.restore();
    c.fillStyle = PAL.accent;
    c.beginPath(); c.moveTo(W / 2 - 7, 14); c.lineTo(W / 2 + 7, 14); c.lineTo(W / 2, 24); c.closePath(); c.fill();
    c.font = 'bold 15px system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = PAL.ink;
    // Objective banner under compass.
    const left = g.fires.filter(f => !f.out).length;
    const banner = g.bannerT > 0 ? g.banner : `${g.shift.name} — ${left} fire${left === 1 ? '' : 's'} burning · protect ${WORLD.town.name}`;
    panel(c, W / 2 - Math.min(430, W * 0.42), 66, Math.min(860, W * 0.84), 30);
    c.fillStyle = g.bannerT > 0 ? PAL.accent : PAL.ink;
    c.font = '600 15px system-ui,sans-serif';
    c.fillText(banner, W / 2, 86);
    // Speed tape (left) and altitude tape (right), lit amber on dark.
    this.tape(26, H * 0.30, 'SPD', Math.round(p.speed * 1.35), 'kt', 20, 200, p.speed * 1.35 < 56 ? PAL.bad : PAL.accent);
    this.tape(W - 104, H * 0.30, 'ALT', Math.round(p.y * 3.28), 'ft', 0, 1400, agl < 26 ? PAL.bad : PAL.accent);
    c.font = '600 12px system-ui,sans-serif'; c.textAlign = 'left'; c.fillStyle = PAL.dim;
    c.fillText(`AGL ${Math.round(agl * 3.28)} ft`, W - 104, H * 0.30 + 196);
    c.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, 26, H * 0.30 + 196);
    // Bottom instrument cluster: tank, hull, fuel, throttle + score block.
    const bw = Math.min(640, W - 40), bx = W / 2 - bw / 2, by = H - 92;
    panel(c, bx, by, bw, 78);
    const gauges = [
      ['WATER TANK', p.tank, PAL.cyan], ['HULL', p.hull, p.hull < 32 ? PAL.bad : PAL.good],
      ['FUEL', p.fuel, p.fuel < 22 ? PAL.bad : PAL.accent], ['THROTTLE', p.throttle * 100, PAL.ink],
    ];
    gauges.forEach(([name, val, col], i) => {
      const gx = bx + 18 + i * (bw - 36) / 4, gw = (bw - 36) / 4 - 14;
      c.textAlign = 'left'; c.font = 'bold 11px system-ui,sans-serif'; c.fillStyle = PAL.dim;
      c.fillText(name, gx, by + 22);
      c.fillStyle = 'rgba(255,255,255,.14)'; roundRect(c, gx, by + 30, gw, 13, 5); c.fill();
      c.fillStyle = col; roundRect(c, gx, by + 30, Math.max(4, gw * clamp(val, 0, 100) / 100), 13, 5); c.fill();
      c.fillStyle = PAL.ink; c.font = 'bold 15px system-ui,sans-serif';
      c.fillText(`${Math.round(val)}${name === 'THROTTLE' ? '%' : ''}`, gx, by + 64);
    });
    // Score / town / clock, top-left; minimap top-right.
    panel(c, 16, 14, 196, 92);
    c.textAlign = 'left'; c.fillStyle = PAL.dim; c.font = 'bold 11px system-ui,sans-serif';
    c.fillText('SCORE', 30, 34); c.fillText('SHIFT CLOCK', 118, 34);
    c.fillStyle = PAL.ink; c.font = 'bold 21px system-ui,sans-serif';
    c.fillText(String(g.score).padStart(6, '0'), 30, 57);
    const mm = Math.floor(Math.max(0, g.timeLeft) / 60), ss = Math.floor(Math.max(0, g.timeLeft) % 60);
    c.fillStyle = g.timeLeft < 45 ? PAL.bad : PAL.ink;
    c.fillText(`${mm}:${String(ss).padStart(2, '0')}`, 118, 57);
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillStyle = PAL.dim; c.font = 'bold 10px system-ui,sans-serif'; c.fillText(WORLD.town.name.toUpperCase(), 30, 74);
    c.fillStyle = 'rgba(255,255,255,.14)'; roundRect(c, 30, 80, 168, 10, 5); c.fill();
    c.fillStyle = g.townHealth < 35 ? PAL.bad : PAL.good;
    roundRect(c, 30, 80, Math.max(4, 168 * clamp(g.townHealth, 0, 100) / 100), 10, 5); c.fill();
    this.minimap(g, W - 176, 14, 160);
    // Context prompt, centre-low.
    const prompt = g.prompt();
    if (prompt) {
      c.font = 'bold 17px system-ui,sans-serif'; c.textAlign = 'center';
      const w = c.measureText(prompt).width + 30;
      panel(c, W / 2 - w / 2, H - 150, w, 34);
      c.fillStyle = PAL.accent; c.fillText(prompt, W / 2, H - 128);
    }
    c.font = '12px system-ui,sans-serif'; c.textAlign = 'left'; c.fillStyle = 'rgba(255,243,224,.55)';
    c.fillText('WASD fly · SHIFT throttle · SPACE drop · skim river to scoop · P pause · R restart', 16, H - 14);
  }
  tape(x, y, name, val, unit, lo, hi, col) {
    const c = this.ctx, h = 176;
    panel(c, x, y, 78, h);
    c.save(); c.beginPath(); c.rect(x + 3, y + 26, 72, h - 56); c.clip();
    c.font = '12px system-ui,sans-serif'; c.textAlign = 'right';
    const step = name === 'SPD' ? 20 : 200, pxPer = name === 'SPD' ? 1.5 : 0.16;
    for (let v = Math.floor((val - 90 / pxPer) / step) * step; v < val + 100 / pxPer; v += step) {
      if (v < lo - step || v > hi + step) continue;
      const ty = y + h / 2 - (v - val) * pxPer;
      c.fillStyle = PAL.dim; c.fillText(String(v), x + 62, ty + 4);
      c.fillRect(x + 66, ty - 1, 8, 2);
    }
    c.restore();
    c.fillStyle = 'rgba(20,10,8,.92)'; roundRect(c, x + 6, y + h / 2 - 17, 66, 34, 6); c.fill();
    c.strokeStyle = col; c.lineWidth = 2; roundRect(c, x + 6, y + h / 2 - 17, 66, 34, 6); c.stroke();
    c.fillStyle = PAL.ink; c.font = 'bold 20px system-ui,sans-serif'; c.textAlign = 'center';
    c.fillText(String(val), x + 39, y + h / 2 + 7);
    c.fillStyle = PAL.dim; c.font = 'bold 11px system-ui,sans-serif';
    c.fillText(`${name} ${unit}`, x + 39, y + 18);
  }
  minimap(g, x, y, size) {
    const c = this.ctx, p = g.plane;
    panel(c, x, y, size, size);
    const sx = wx => x + size / 2 + (wx - p.x) * size / 3400;
    const sz = wz => y + size / 2 - (wz - p.z) * size / 3400;
    c.save(); c.beginPath(); c.rect(x + 3, y + 3, size - 6, size - 6); c.clip();
    c.fillStyle = '#3a241e'; c.fillRect(x, y, size, size);
    c.strokeStyle = PAL.water; c.lineWidth = 5; c.beginPath();
    for (let z = p.z - 1700; z <= p.z + 1700; z += 120) {
      const px = sx(riverX(z)), py = sz(z);
      z === p.z - 1700 ? c.moveTo(px, py) : c.lineTo(px, py);
    }
    c.stroke();
    c.fillStyle = PAL.accent;
    c.fillRect(sx(WORLD.town.x) - 4, sz(WORLD.town.z) - 4, 8, 8);
    c.fillStyle = '#e8dcc8';
    c.fillRect(sx(WORLD.runway.x) - 2, sz(WORLD.runway.z) - 7, 4, 14);
    for (const f of g.fires) {
      c.fillStyle = f.out ? 'rgba(150,140,130,.8)' : (Math.sin(g.t * 6) > 0 ? '#ff5a1f' : '#ffc233');
      c.beginPath(); c.arc(sx(f.x), sz(f.z), f.out ? 3 : 5, 0, 7); c.fill();
    }
    // Bomber arrow.
    c.save(); c.translate(x + size / 2, y + size / 2); c.rotate(p.heading);
    c.fillStyle = '#ffffff';
    c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill();
    c.restore(); c.restore();
    c.fillStyle = PAL.dim; c.font = 'bold 10px system-ui,sans-serif'; c.textAlign = 'left';
    c.fillText('CANYON CHART · N↑', x + 8, y + size - 7);
  }
  title(g) {
    const c = this.ctx, W = this.W, H = this.H;
    const grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(26,10,18,.30)'); grad.addColorStop(0.62, 'rgba(26,10,18,.06)');
    grad.addColorStop(1, 'rgba(20,8,8,.78)');
    c.fillStyle = grad; c.fillRect(0, 0, W, H);
    c.textAlign = 'center';
    c.fillStyle = PAL.accent; c.font = 'bold 15px system-ui,sans-serif';
    c.fillText('C I N D E R   F L A T S   F I R E   S E R V I C E', W / 2, H * 0.13);
    c.fillStyle = PAL.ink;
    c.font = `900 ${Math.min(96, W * 0.105)}px system-ui,sans-serif`;
    c.shadowColor = 'rgba(255,110,30,.65)'; c.shadowBlur = 34;
    c.fillText('EMBERLINE', W / 2, H * 0.13 + Math.min(96, W * 0.105));
    c.shadowBlur = 0;
    c.font = '600 20px system-ui,sans-serif'; c.fillStyle = '#ffd9a8';
    c.fillText('Canyon Firebomber — scoop the river, rain on the fire, save the town', W / 2, H * 0.13 + Math.min(96, W * 0.105) + 38);
    // Shift cards.
    const cw = Math.min(300, W * 0.28), gap = 18, x0 = W / 2 - (cw * 3 + gap * 2) / 2, y0 = H * 0.60;
    g.shifts.forEach((s, i) => {
      const x = x0 + i * (cw + gap), sel = i === g.shiftIndex;
      c.fillStyle = sel ? 'rgba(90,36,20,.88)' : 'rgba(24,12,10,.72)';
      roundRect(c, x, y0, cw, 118, 12); c.fill();
      c.strokeStyle = sel ? PAL.accent : 'rgba(255,243,224,.25)'; c.lineWidth = sel ? 3 : 1;
      roundRect(c, x, y0, cw, 118, 12); c.stroke();
      c.textAlign = 'left'; c.fillStyle = PAL.accent; c.font = 'bold 12px system-ui,sans-serif';
      c.fillText(`SHIFT ${i + 1} · ${s.fires.length} FIRES · WIND ${s.wind}`, x + 16, y0 + 26);
      c.fillStyle = PAL.ink; c.font = 'bold 20px system-ui,sans-serif';
      c.fillText(s.name, x + 16, y0 + 54);
      c.fillStyle = PAL.dim; c.font = '13px system-ui,sans-serif';
      wrap(c, s.brief, x + 16, y0 + 76, cw - 32, 17);
    });
    c.textAlign = 'center';
    const pulse = 0.72 + 0.28 * Math.sin(g.t * 3.4);
    c.fillStyle = `rgba(255,217,168,${pulse})`; c.font = 'bold 21px system-ui,sans-serif';
    c.fillText('PRESS ENTER OR CLICK TO FLY', W / 2, y0 + 162);
    c.fillStyle = 'rgba(255,243,224,.78)'; c.font = '14px system-ui,sans-serif';
    c.fillText('WASD / arrows fly · SHIFT throttle · SPACE drop water · skim the river low to scoop · 1–3 shift', W / 2, y0 + 190);
  }
  overlay(g) {
    const c = this.ctx, W = this.W, H = this.H;
    c.fillStyle = 'rgba(18,8,8,.58)'; c.fillRect(0, 0, W, H);
    const bw = Math.min(620, W - 48), bx = W / 2 - bw / 2, by = H * 0.20;
    panel(c, bx, by, bw, g.state === 'pause' ? 380 : 400);
    c.textAlign = 'center';
    if (g.state === 'pause') {
      c.fillStyle = PAL.ink; c.font = '900 44px system-ui,sans-serif';
      c.fillText('PAUSED', W / 2, by + 66);
      c.font = '15px system-ui,sans-serif'; c.textAlign = 'left';
      KEYS_HELP.forEach(([k, v], i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const x = bx + 42 + col * (bw / 2 - 24), y = by + 112 + row * 34;
        c.fillStyle = PAL.accent; c.font = 'bold 14px system-ui,sans-serif'; c.fillText(k, x, y);
        c.fillStyle = PAL.dim; c.font = '14px system-ui,sans-serif'; c.fillText(v, x, y + 17);
      });
      c.textAlign = 'center'; c.fillStyle = PAL.ink; c.font = 'bold 17px system-ui,sans-serif';
      c.fillText('P or ENTER — back to the fire line', W / 2, by + 348);
      return;
    }
    const win = g.state === 'win';
    c.fillStyle = win ? PAL.good : PAL.bad; c.font = '900 46px system-ui,sans-serif';
    c.fillText(win ? 'THE LINE HELD' : 'THE CANYON BURNS', W / 2, by + 70);
    c.fillStyle = PAL.ink; c.font = '600 18px system-ui,sans-serif';
    c.fillText(g.endReason, W / 2, by + 106);
    const rows = [
      ['Fires put out', `${g.stats.out} / ${g.stats.total}`],
      ['Water dropped', `${Math.round(g.stats.dropped)} loads`],
      ['Best single drop', `${g.stats.bestDrop} pts`],
      [`${WORLD.town.name} standing`, `${Math.round(g.townHealth)}%`],
      ['Hull remaining', `${Math.round(g.plane.hull)}%`],
      ['Time bonus', `${g.stats.timeBonus} pts`],
    ];
    c.font = '16px system-ui,sans-serif';
    rows.forEach(([k, v], i) => {
      const y = by + 150 + i * 32;
      c.textAlign = 'left'; c.fillStyle = PAL.dim; c.fillText(k, bx + 70, y);
      c.textAlign = 'right'; c.fillStyle = PAL.ink; c.font = 'bold 16px system-ui,sans-serif';
      c.fillText(v, bx + bw - 70, y); c.font = '16px system-ui,sans-serif';
    });
    c.textAlign = 'center'; c.fillStyle = PAL.accent; c.font = '900 30px system-ui,sans-serif';
    c.fillText(`SCORE ${g.score}`, W / 2, by + 356);
    c.fillStyle = PAL.ink; c.font = 'bold 16px system-ui,sans-serif';
    c.fillText(win && g.shiftIndex < 2 ? 'ENTER — next shift · R — fly it again · 1–3 — choose shift'
      : 'ENTER or R — fly again · 1–3 — choose shift', W / 2, by + 386);
  }
}
function poly(c, pts) {
  c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
  c.closePath(); c.fill();
}
function panel(c, x, y, w, h) {
  c.fillStyle = PAL.panel; roundRect(c, x, y, w, h, 10); c.fill();
  c.strokeStyle = 'rgba(255,200,140,.28)'; c.lineWidth = 1; roundRect(c, x, y, w, h, 10); c.stroke();
}
function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function wrap(c, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '';
  for (const w of words) {
    if (c.measureText(line + w).width > maxW && line) { c.fillText(line, x, y); y += lh; line = ''; }
    line += w + ' ';
  }
  if (line) c.fillText(line, x, y);
}
function shadeColor(hex, mul, fogAmt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  r = clamp(r * mul, 0, 255); gg = clamp(gg * mul, 0, 255); b = clamp(b * mul, 0, 255);
  // Blend toward sunset haze with distance.
  r = lerp(r, 255, fogAmt * 0.55); gg = lerp(gg, 150, fogAmt * 0.55); b = lerp(b, 92, fogAmt * 0.55);
  return `rgb(${r | 0},${gg | 0},${b | 0})`;
}
