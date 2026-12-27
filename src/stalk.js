// How the Ballast stalks: it slips from cover to cover, leans out from corners, hangs from doorways,
// hides when you look at it, creeps up when you don't, and charges when it is tired of waiting.
import { Vector3 } from 'three';
import { cell } from './level.js';
const N = 240, rnd = (a, b) => a + Math.random() * (b - a);
export class Stalker {
  constructor(g) { this.g = g; this.at = new Vector3(); this.spot = null; }
  // every wall corner it can lean round, and every doorway it can hang from
  build() { const L = this.g.L, s = L.solid, ok = i => this.g.ok(i) && !this.g.hard(i), r = [];
    for (let z = 2; z < N - 2; z++) for (let x = 2; x < N - 2; x++) { const c = z * N + x, Q = [c - N - 1, c - N, c - 1, c], w = Q.findIndex(i => s[i]); if (w >= 0 && Q.filter(i => s[i]).length === 1) { const sx = w % 2 ? 1 : -1, sz = w > 1 ? 1 : -1; // the solid quarter lies towards (sx, sz)
        for (const a of [0, 1]) { const ox = a ? 0 : -sx, oz = a ? -sz : 0, hx = a ? -sx : 0, hz = a ? 0 : -sz, X = x / 2, Z = z / 2, bx = X - ox * .75 + hx * .25, bz = Z - oz * .75 + hz * .25, mid = cell(L, X - ox * .25 + hx * .25, Z - oz * .25 + hz * .25), b = cell(L, bx, bz), wall = cell(L, X - ox * .75 - hx * .25, Z - oz * .75 - hz * .25), out = cell(L, X + ox * .25 + hx * .25, Z + oz * .25 + hz * .25), view = cell(L, X + ox * .25 - hx * .25, Z + oz * .25 - hz * .25);
          if (!ok(b) || !ok(mid) || !ok(out) || !ok(view) || !s[wall] || L.floor[b] !== L.floor[out] || L.ceil[out] - L.floor[out] < 2.1) continue; r.push({ type: 0, p: [X, L.floor[b], Z], o: [ox, oz], h: [hx, hz], base: [bx, bz], head: [X + ox * .17 + hx * .2, L.floor[b] + 1.6, Z + oz * .17 + hz * .2] }); } }
      if (ok(c) && L.ceil[c] - L.floor[c] > 2.1 && L.ceil[c] - L.floor[c] < 3.05) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = nx + nz * N, l = nz + nx * N; if (!ok(c + n) || !ok(c - n) || s[c + l] || s[c - l] || L.ceil[c + n] < L.ceil[c] + .3) continue; const X = (x + .5) / 2, Z = (z + .5) / 2; r.push({ type: 1, p: [X, L.ceil[c], Z], o: [nx, nz], h: [0, 0], base: [X - nx * .5, Z - nz * .5], head: [X - nx * .1, L.ceil[c] - .3, Z - nz * .1] }); } }
    return this.list = r; }
  // is anybody looking at this point?
  watched(x, y, z) { return this.g.players.find(q => { if (!q.dir) return false; const e = q.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz); return d < 28 && (dx * q.dir.x + dy * q.dir.y + dz * q.dir.z) / d > .82 && this.g.los(e.x, e.z, x, z); }); }
  pick(who) { const g = this.g, e = who.eye, L = g.L, f = g.field, list = this.list || this.build(), top = Math.random() < .4; let best = null, bs = 1e9; g.flood(g.mon.pos.x, g.mon.pos.z);
    for (const s of list) { const dx = s.p[0] - e.x, dz = s.p[2] - e.z, d = Math.hypot(dx, dz); if (d < 3.2 || d > 20 || s === this.spot || Math.abs(s.head[1] - e.y) > 2.6) continue; const c = cell(L, s.base[0], s.base[1]), way = f[c] * .5; if (way > 60) continue; if (s.type ? dx * s.o[0] + dz * s.o[1] > -1.2 : dx * s.h[0] + dz * s.h[1] < 1) continue;
      const v = Math.abs(d - this.want) + way * .15 + Math.random() * 3 + ((s.type === 1) === top ? 0 : 2.5) + (who.dir && dx * who.dir.x + dz * who.dir.z < 0 ? 2.5 : 0); if (v >= bs || !g.los(e.x, e.z, s.head[0], s.head[2]) || (!s.type && g.los(e.x, e.z, ...s.base))) continue; bs = v; best = s; } return best; }
  begin(who) { this.n = 0; this.max = 2 + (Math.random() * 3 | 0); this.want = 12; this.spot = null; return this.choose(who); }
  choose(who, dash = false) { const g = this.g, s = this.pick(who); this.release(); if (!s) return false; this.spot = s; this.dash = dash; this.tm = 0; this.seen = 0; g.state = 'stalk'; g.goal = s.base; g.stuck = 0; g.flood(...s.base); return true; }
  release() { this.g.mon.pk = null; }
  pounce(t = 1.2) { const g = this.g, m = g.mon; if (m.pk) { m.pk.kt = 0; t += .25; } g.state = 'spot'; g.tm = t; this.duck = null; m.roar(); }
  creep() { this.release(); this.g.state = 'creep'; this.tm = 0; this.seen = 0; this.g.ft = 0; this.g.stuck = 0; }
  update(dt, t, who) { const g = this.g, m = g.mon, p = m.pos, e = who.eye, d = Math.hypot(e.x - p.x, e.z - p.z); this.tm += dt; m.look = e; const stop = () => { m.speed = 0; m.vel.set(0, 0, 0); }, lost = () => { this.release(); g.state = 'roam'; g.goal = null; g.rest = 0; };
    if (g.state === 'stalk') { const eyes = this.watched(p.x, p.y + 1.5, p.z); if (eyes) { this.seen += dt; if (this.seen > .8 && !this.dash) { if (d < 6) return this.pounce(); this.dash = true; } } const near = g.steer(dt, this.dash ? 4.4 : eyes ? 1.5 : 2.3, ...this.spot.base);
      if (near < .3 || (near < .55 && g.stuck > .3)) { stop(); const s = this.spot; if ((s.type && this.watched(p.x, p.y + 1.3, p.z)) || !g.los(e.x, e.z, s.head[0], s.head[2]) || Math.hypot(e.x - s.p[0], e.z - s.p[2]) < 2.6) return this.choose(who) || lost(); g.state = 'peek'; m.pk = { type: s.type, p: new Vector3(...s.p), o: new Vector3(s.o[0], 0, s.o[1]), h: new Vector3(s.h[0], 0, s.h[1]), k: 0, kt: 0 }; this.go = rnd(.3, 1.3); this.tm = 0; this.seen = this.idle = this.blind = 0; this.nerve = rnd(.45, 1.5); this.bore = rnd(5, 10); }
      else if (g.stuck > 1.2 || this.tm > 24) return this.choose(who, this.dash) || lost(); }
    else if (g.state === 'peek') { const s = this.spot, k = m.pk; stop(); p.x += (s.base[0] - p.x) * Math.min(1, dt * 8); p.z += (s.base[1] - p.z) * Math.min(1, dt * 8); const D = Math.hypot(e.x - s.p[0], e.z - s.p[2]); if (!this.duck && this.tm > this.go) k.kt = 1;
      if (!g.los(e.x, e.z, s.head[0], s.head[2])) this.blind += dt; else this.blind = 0; if (D < 2.3 && k.k > .3) { this.duck = false; return this.pounce(.7); } const eyes = k.k > .35 && this.watched(...s.head); if (eyes) { this.seen += dt; this.idle = 0; } else if (k.k > .8) this.idle += dt;
      if (!this.duck && (this.seen > this.nerve || this.idle > this.bore || this.blind > 2.5)) { this.duck = this.blind > 2.5 ? 'move' : this.idle > this.bore ? 'creep' : 'seen'; k.kt = 0; this.tm = 0; this.go = 1e9; this.hold = rnd(.5, 1.8); }
      if (this.duck && k.k < .02 && this.tm > this.hold) { const w = this.duck; this.duck = null; if (w === 'creep' && !who.swim) return this.creep(); if (w === 'seen') { this.n++; if (this.n >= this.max || (D < 6 && Math.random() < .5)) return this.pounce(); if (Math.random() < .3) { this.seen = this.idle = 0; this.tm = 0; this.go = rnd(.2, 1); this.nerve = rnd(.4, 1.1); return; } this.want = Math.max(4.5, this.want * .7); if (Math.random() < .3 && !who.swim) return this.creep(); } return this.choose(who) || (who.swim ? lost() : this.creep()); } }
    else { // creeping: it only moves when nobody is looking
      const eyes = this.watched(p.x, p.y + 1.4, p.z); if (who.swim) return this.choose(who) || lost(); if (eyes) { this.seen += dt; stop(); if (this.seen > 1.5) return d < 6.5 ? this.pounce(.9) : this.choose(who, true) || this.pounce(); return; }
      if ((g.ft -= dt) < 0) { g.ft = .35; g.goal = [e.x, e.z]; g.flood(e.x, e.z); } g.steer(dt, d < 5 ? 1.5 : 2.4, ...g.goal); if (d < 1.9 && Math.abs(e.y - 1.2 - p.y) < 1.5) return this.pounce(.55); if (this.tm > 40 || g.stuck > 2 || d > 32) return this.choose(who) || lost(); } }
}
