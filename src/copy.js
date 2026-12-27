// A Still Life: when somebody dies, the Backrooms makes a bad copy of them and sends it out to keep the others company.
// It has watched how they move, so it walks, stops, looks about and plays with the torch the way they did. Then it stops pretending.
import * as THREE from 'three';
import { cell } from './level.js';
import { Walker } from './nav.js';
const V3 = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), ang = a => Math.atan2(Math.sin(a), Math.cos(a));
// habits: how a living player behaves, sampled five times a second for the last 40 s
export class Habits { constructor() { this.r = []; this.t = 0; } add(dt, q) { if ((this.t += dt) < .2) return; const h = q.hx === undefined ? 0 : ang(Math.atan2(q.dir.x, q.dir.z) - q.hx); q.hx = Math.atan2(q.dir.x, q.dir.z); this.r.push([q.moving ? q.running ? 2 : 1 : 0, h / this.t, Math.asin(Math.max(-1, Math.min(1, q.dir.y))), q.flash ? 1 : 0]); this.t = 0; if (this.r.length > 200) this.r.shift(); } }
export class Copy extends Walker {
  constructor(g, id, slot, name, x, z, habits, life) { super(g.L); this.g = g; this.id = id; this.slot = slot; this.name = name; this.life = life; this.h = habits?.length > 20 ? habits.slice() : Array.from({ length: 60 }, (_, i) => [i % 20 < 13 ? 1 : 0, Math.sin(i * .7) * .8, Math.sin(i * .3) * .2, 0]); this.i = 0; this.t = 0; this.m = { pos: new V3(x, 0, z), yaw: rnd(0, 6), speed: 0, vel: new V3() }; this.L.hold(x, z, -1); const c = cell(this.L, x, z); if (c >= 0) this.m.pos.y = this.L.floor[c]; this.eye = new V3(); this.q = new THREE.Quaternion(); this.ly = this.m.yaw; this.lp = 0; this.wrong = 0; this.rise = 0; this.near = 0; this.keep = rnd(1.8, 3.4); this.nerve = rnd(11, 20); this.state = 'rise'; }
  think(dt) { const m = this.m, p = m.pos, g = this.g; this.t += dt; this.hold(p.x, p.z); this.i = (this.i + dt * 5) % this.h.length; const hb = this.h[this.i | 0]; let who = null, d = 1e9; for (const q of g.targets) { const D = Math.hypot(q.eye.x - p.x, q.eye.z - p.z); if (D < d) { d = D; who = q; } }
    if (this.state === 'rise') { this.rise = Math.min(1, this.rise + dt * .7); if (this.rise >= 1) this.state = 'with'; }
    else if (this.state === 'sink') { this.rise -= dt * .55; m.speed = 0; if (this.rise <= 0) return false; }
    else if (this.t > this.life) { this.state = 'sink'; }
    else if (this.state === 'turn') { m.speed = 0; m.vel.set(0, 0, 0); this.wrong = Math.min(1, this.wrong + dt / 1.5); if (who) this.face(who, dt, 5); if (this.wrong >= 1) { this.state = 'rush'; this.rt = 7; g.sound.wrong?.(this.eye); } }
    else if (this.state === 'rush') { this.rt -= dt; if (!who || this.rt < 0) { this.state = 'sink'; } else { if ((this.ft = (this.ft || 0) - dt) < 0) { this.ft = .3; this.flood(who.eye.x, who.eye.z); } this.steer(dt, who.xr ? 3 : 4.9, who.eye.x, who.eye.z); this.ly = m.yaw; this.lp = 0; if (d < .95 && Math.abs(who.eye.y - 1.5 - p.y) < 1.3 && !who.god) { g.taken(this, who); this.state = 'sink'; } } }
    else { // keeping them company
      const lone = who && g.targets.filter(q => Math.hypot(q.eye.x - p.x, q.eye.z - p.z) < 14).length === 1; this.near = who && d < 6 ? this.near + dt * (lone ? 1 : .35) : Math.max(0, this.near - dt); if (this.near > this.nerve && d < 5.5) { this.state = 'turn'; g.cast?.({ t: 'wr', i: this.id }); }
      if (!this.goal || (this.gt = (this.gt || 0) - dt) < 0 || this.stuck > 1.2) { this.gt = rnd(1.2, 2.6); this.stuck = 0; if (who) { const a = Math.atan2(p.x - who.eye.x, p.z - who.eye.z) + rnd(-.9, .9), r = d > 14 ? 2 : this.keep, X = who.eye.x + Math.sin(a) * r, Z = who.eye.z + Math.cos(a) * r, c = cell(this.L, X, Z); this.goal = c >= 0 && this.ok(c) && !this.hard(c) ? [X, Z] : [who.eye.x, who.eye.z]; } else { const all = this.spots(p.x, p.z); this.goal = all[Math.random() * all.length | 0] || [p.x, p.z]; } this.flood(...this.goal); }
      const far = Math.hypot(this.goal[0] - p.x, this.goal[1] - p.z), v = far < .7 ? 0 : d > 9 ? 4.6 : hb[0] || d > 4.5 ? 2.5 : 0; if (v) this.steer(dt, v, ...this.goal); else { m.speed *= Math.exp(-dt * 9); m.vel.set(0, 0, 0); }
      // it looks around with their habits, and a little too long at whoever is closest
      const w = v ? m.yaw : who && Math.sin(this.t * .5) > -.35 ? Math.atan2(who.eye.x - p.x, who.eye.z - p.z) : this.ly + hb[1] * dt; this.ly += ang(w - this.ly) * Math.min(1, dt * 3.4) + hb[1] * dt * .35; this.lp += (hb[2] * .8 - this.lp) * Math.min(1, dt * 3); }
    this.flash = !!hb[3] && this.state !== 'rush'; this.eye.set(p.x, p.y + 1.66, p.z); eu.set(this.lp, this.ly + Math.PI, 0, 'YXZ'); this.q.setFromEuler(eu); return true; }
  face(who, dt, k) { this.ly += ang(Math.atan2(who.eye.x - this.m.pos.x, who.eye.z - this.m.pos.z) - this.ly) * Math.min(1, dt * k); this.lp *= Math.exp(-dt * 4); }
}
const eu = new THREE.Euler();
