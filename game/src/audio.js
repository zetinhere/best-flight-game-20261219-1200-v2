// Procedural WebAudio: radial engine, wind, scoop spray, drop whoosh,
// fire crackle near flames, radio-style chimes. No audio files, no network.
export class AudioEngine {
  constructor() { this.ctx = null; this.muted = false; this.master = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 0.5; this.master.connect(c.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    this.osc1 = c.createOscillator(); this.osc1.type = 'sawtooth';
    this.osc2 = c.createOscillator(); this.osc2.type = 'square';
    const g2 = c.createGain(); g2.gain.value = 0.4;
    this.osc1.connect(lp); this.osc2.connect(g2); g2.connect(lp);
    lp.connect(this.engGain); this.engGain.connect(this.master);
    this.osc1.start(); this.osc2.start();
    // Wind / spray / fire share one looping noise buffer through filters.
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
    this.noiseBuf = buf;
    const mk = (type, freq, q) => {
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
      return { f, g };
    };
    this.wind = mk('bandpass', 700, 0.6);
    this.spray = mk('highpass', 2400, 0.7);
    this.fire = mk('lowpass', 420, 0.4);
  }
  update(s) { // s: {throttle,speed,scooping,fireNear,playing}
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = s.playing && !this.muted;
    const rpm = 52 + s.throttle * 88 + s.speed * 0.25;
    this.osc1.frequency.setTargetAtTime(rpm, t, 0.08);
    this.osc2.frequency.setTargetAtTime(rpm * 0.5 + 3, t, 0.08);
    this.engGain.gain.setTargetAtTime(on ? 0.05 + s.throttle * 0.075 : 0, t, 0.12);
    this.wind.g.gain.setTargetAtTime(on ? Math.min(0.16, s.speed / 900) : 0, t, 0.2);
    this.wind.f.frequency.setTargetAtTime(420 + s.speed * 7, t, 0.2);
    this.spray.g.gain.setTargetAtTime(on && s.scooping ? 0.22 : 0, t, 0.06);
    this.fire.g.gain.setTargetAtTime(on ? s.fireNear * 0.3 : 0, t, 0.25);
  }
  blip(freq, dur = 0.14, type = 'sine', vol = 0.16, slide = 0) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  drop() { this.blip(300, 0.5, 'sine', 0.14, -210); }
  splash(big) { this.blip(big ? 180 : 260, 0.35, 'triangle', 0.18, -120); if (big) setTimeout(() => this.blip(880, 0.18, 'sine', 0.12), 90); }
  chime() { this.blip(1046, 0.16, 'sine', 0.13); setTimeout(() => this.blip(1568, 0.22, 'sine', 0.11), 110); }
  warn() { this.blip(196, 0.22, 'square', 0.07); }
  thud() { this.blip(72, 0.4, 'sine', 0.3, -34); }
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1046] : [392, 330, 262, 196];
    notes.forEach((n, i) => setTimeout(() => this.blip(n, 0.34, 'triangle', 0.16), i * 150));
  }
}
