// Everything you hear is synthesised: ballast hum, room tone, water, drips, footsteps and a tired music box.
export class Sound {
  constructor() { this.on = false; this.muted = false; this.next = 0; this.noteT = 0; }
  start() {
    if (this.on) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.c = new C(); this.on = true; this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8; this.out.connect(c.destination);
    const n = this.nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 3, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = .3; this.rev.connect(this.wet).connect(this.out);
    const g = v => { const x = c.createGain(); x.gain.value = v; return x; };
    this.hum = g(0); for (const [f, a, t] of [[120, .05, 'sawtooth'], [120.4, .03, 'square'], [240, .02, 'sine'], [59.9, .08, 'sine'], [7920, .0016, 'sine']]) { const o = c.createOscillator(), k = g(a); o.type = t; o.frequency.value = f; o.connect(k).connect(this.hum); o.start(); }
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; this.hum.connect(lp).connect(this.out);
    const loop = (type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), k = g(0); s.buffer = n; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(k).connect(this.out); s.start(); return k; };
    this.air = loop('lowpass', 130, .5); this.water = loop('bandpass', 520, .6); this.steam = loop('bandpass', 2600, .4);
  }
  mute(m) { this.muted = m; if (this.on) this.out.gain.setTargetAtTime(m ? 0 : .8, this.c.currentTime, .05); }
  ping(f, a, dur, send = 1, type = 'sine', slide = 1) { if (!this.on || this.muted) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * slide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, t + dur); const p = c.createStereoPanner(); p.pan.value = Math.random() * 1.6 - .8; o.connect(g).connect(p); p.connect(this.out); if (send) p.connect(this.rev); o.start(); o.stop(t + dur + .05); }
  noise(f, a, dur, type = 'lowpass') { if (!this.on || this.muted) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; b.type = type; b.frequency.value = f * (.85 + Math.random() * .3); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(1e-4, t + dur); s.connect(b).connect(g); g.connect(this.out); g.connect(this.rev); s.start(t, Math.random() * 2, dur + .05); }
  step(mat, wet) { if (wet) { this.noise(900, .22, .22, 'bandpass'); this.ping(300 + Math.random() * 200, .03, .12, 1, 'sine', 2); } else if (mat === 1 || mat === 6) this.noise(260, .16, .09); else if (mat === 3 || mat === 9) { this.noise(1900, .09, .06, 'bandpass'); this.noise(200, .16, .07); } else { this.noise(700, .12, .08); this.noise(160, .2, .08); } }
  slap(speed, mat, wet) { const a = Math.min(.5, .08 + speed * .07); if (wet) this.noise(1100, a, .25, 'bandpass'); else { this.noise(mat === 1 || mat === 6 ? 330 : 1500, a, .07, mat === 1 || mat === 6 ? 'lowpass' : 'bandpass'); this.noise(170, a, .09); } }
  boing(speed, soft) { const a = Math.min(.3, .05 + speed * .035); this.ping(soft ? 150 : 85, a, soft ? .38 : .2, 1, 'sine', soft ? 1.9 : 1.5); this.noise(220, a, .12); }
  clunk() { this.noise(180, .8, .5); this.noise(2400, .2, .06, 'bandpass'); this.ping(62, .35, .9, 1, 'triangle', .5); }
  update(t, zone, power, flick) {
    if (!this.on) return; const T = this.c.currentTime, s = (g, v) => g.gain.setTargetAtTime(v, T, .25);
    s(this.hum, power * [.55, .18, .1, .4, .12, .05, .1, .7][zone] * (zone < 2 ? .7 + .3 * flick : 1)); s(this.air, [.12, .22, .16, .3, .4, .1, .08, .05][zone]); s(this.water, zone === 2 ? .07 : 0); s(this.steam, zone === 4 ? .018 : 0); this.wet.gain.setTargetAtTime([.18, .25, .75, .6, .5, .12, .3, .3][zone], T, .4);
    if (t > this.next) { this.next = t + 1.5 + Math.random() * (zone === 2 ? 2 : 7); if (zone === 2 || zone === 3 || zone === 4) this.ping(900 + Math.random() * 900, .05, .14, 1, 'sine', 1.7); else if (Math.random() < .2) this.ping(45 + Math.random() * 20, .16, 1.8, 1, 'triangle', .8); }
    if (zone === 6 && power && t > this.noteT) { this.noteT = t + (Math.random() < .25 ? .9 : .45); const k = [0, 3, 5, 7, 10, 12, 15][Math.random() * 7 | 0]; this.ping(523 * Math.pow(2, k / 12) * (.985 + Math.random() * .012), .022, 1.6); }
  }
}
