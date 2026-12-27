// Arm-powered movement: hands grip what they touch, pushing moves the body, letting go launches it, bodies bounce.
import { waveAt } from './water.js';
import { Vector3 } from 'three';
import { cell } from './level.js';
export const TUNE = {
  launch: 1.3,        // speed kept (and boosted) when you push off
  maxSpeed: 8.5,      // m/s
  swimPull: 2.9, swimMax: 17, swimDrag: .85, floatUp: 1.15, // hand strokes, water drag, buoyancy
  minLaunch: .35,     // slower pushes just hold you still
  bounceFloor: .55, bounceWall: .65, bounceSoft: .92, // share of impact speed returned; soft = balloons
  minBounce: 1.1,     // softer landings settle instead of bouncing
  gravity: 9.8, reach: 1.05, handR: .065, headR: .17, bodyR: .2, bodyDrop: .42, grab: .09 };
export const SIT = TUNE.bodyDrop + TUNE.bodyR; // eye height at rest
const T = TUNE, N = 240, NONE = [null, null];

export class Collider {
  constructor(L) { this.L = L; this.c = { n: new Vector3(), d: 0, soft: false, cell: 0 }; this.map = new Map();
    for (const s of L.shapes) { let x, z, hx, hz; if (s[0] === 9) { const [, ax, u, w0, w1, r] = s; [x, hx, z, hz] = ax ? [u + r, r, (w0 + w1) / 2, (w1 - w0) / 2] : [(w0 + w1) / 2, (w1 - w0) / 2, u + r, r]; } else { x = s[1]; z = s[3]; hx = s[4]; hz = s[6]; if (s[0] === 2) { hx = s[5]; hz = s[4]; } if (s[0] === 3) hz = s[5]; if (s[7]) { const c = Math.abs(Math.cos(s[7])), q = Math.abs(Math.sin(s[7])); [hx, hz] = [hx * c + hz * q, hx * q + hz * c]; } s[8] = Math.cos(s[7]); s[9] = Math.sin(s[7]); }
      for (let j = Math.floor(z - hz - .25); j <= Math.floor(z + hz + .25); j++) for (let i = Math.floor(x - hx - .25); i <= Math.floor(x + hx + .25); i++) { const k = j * 65536 + i; this.map.has(k) ? this.map.get(k).push(s) : this.map.set(k, [s]); } } }
  // furniture in generated rooms comes and goes with them
  add(id, list) { const at = []; for (const s of list) { const R = Math.hypot(s[4], s[6]) + .25; s[8] = Math.cos(s[7]); s[9] = Math.sin(s[7]); for (let j = Math.floor(s[3] - R); j <= Math.floor(s[3] + R); j++) for (let i = Math.floor(s[1] - R); i <= Math.floor(s[1] + R); i++) { const k = j * 65536 + i; let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(s); at.push([k, s]); } } (this.extra ??= new Map()).set(id, at); }
  remove(id) { for (const [k, s] of this.extra?.get(id) || []) { const l = this.map.get(k), i = l?.indexOf(s); if (i >= 0) l.splice(i, 1); if (l && !l.length) this.map.delete(k); } this.extra?.delete(id); }
  ground(x, z) { const L = this.L, i = cell(L, x, z); if (i < 0) return 0; return L.solid[i] === 0 ? (L.water[i] - L.floor[i] > 1.3 ? L.water[i] - .9 : L.floor[i]) : 0; }
  water(x, z) { const L = this.L, i = cell(L, x, z); if (i < 0) return -99; return L.solid[i] === 0 && L.water[i] > -9 ? L.water[i] + (L.water[i] - L.floor[i] > 1 ? waveAt(x, z) : 0) : -99; }
  // deepest overlap of a sphere with the world, written to this.c; false when clear
  test(p, r) {
    const L = this.L, c = this.c; let best = 1e-5; const hit = (d, x, y, z, soft, cell) => { if (d > best) { best = d; c.d = d; c.n.set(x, y, z); c.soft = soft; c.cell = cell; } };
    const X0 = L.ox, Z0 = L.oz, cx = Math.floor((p.x - X0) * 2), cz = Math.floor((p.z - Z0) * 2), here = Math.max(0, Math.min(N * N - 1, cz * N + cx));
    for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      const out = i < 0 || j < 0 || i >= N || j >= N, k = j * N + i, qx = Math.max(X0 + i * .5, Math.min(X0 + i * .5 + .5, p.x)), qz = Math.max(Z0 + j * .5, Math.min(Z0 + j * .5 + .5, p.z)), dx = p.x - qx, dz = p.z - qz, h2 = dx * dx + dz * dz; if (h2 >= r * r) continue; const mine = i === cx && j === cz;
      if (out || L.solid[k]) { if (mine) continue; const h = Math.sqrt(h2); if (h > 1e-6) hit(r - h, dx / h, 0, dz / h, false, here); continue; }
      const wet = false, f = L.floor[k], t = L.ceil[k];
      if (mine) { if (p.y - f < r) hit(r - p.y + f, 0, 1, 0, false, k); if (t - p.y < r) hit(r - t + p.y, 0, -1, 0, false, k); continue; }
      for (const [y, s] of [[f, 1], [t, -1]]) { const dy = (p.y - y) * s; if (dy >= r) continue; if (dy <= 0) { const h = Math.sqrt(h2); if (h > 1e-6) hit(r - h, dx / h, 0, dz / h, false, here); } else { const d = Math.sqrt(h2 + dy * dy); if (d < r && d > 1e-6) hit(r - d, dx / d, dy * s / d, dz / d, s > 0 && wet, k); } } }
    for (const s of this.map.get(Math.floor(p.z) * 65536 + Math.floor(p.x)) || []) this.shape(s, p, r, hit, here);
    return best > 1e-5; }
  shape(s, p, r, hit, cell) {
    if (s[0] === 9) { const [, ax, u0, w0, w1, R, sp] = s, u = (ax ? p.x : p.z) - u0 - R, w = ax ? p.z : p.x, y = p.y - sp; if (y <= 0 || Math.abs(u) > R + r || y > R + r) return; const d = Math.hypot(u, y), put = (dep, nu, ny, nw) => hit(dep, ax ? nu : nw, ny, ax ? nw : nu, false, cell);
      if (w > w0 && w < w1) { if (d + r > R && d > 1e-6) { const e = w < (w0 + w1) / 2 ? w - w0 : w1 - w; if (d > R && e < d - R) put(r + e, 0, 0, w < (w0 + w1) / 2 ? -1 : 1); else put(d + r - R, -u / d, -y / d, 0); } } else if (d > R && y < R && Math.abs(u) < R) { const e = w <= w0 ? w0 - w : w - w1; if (e < r) put(r - e, 0, 0, w <= w0 ? -1 : 1); } return; }
    const t = s[0]; let x = p.x - s[1], y = p.y - s[2], z = p.z - s[3]; const c = s[8], q = s[9]; if (t === 0 && s[7]) [x, z] = [x * c - z * q, x * q + z * c]; const out = (d, nx, ny, nz, soft) => { if (t === 0 && s[7]) [nx, nz] = [nx * c + nz * q, -nx * q + nz * c]; hit(d, nx, ny, nz, soft, cell); };
    if (t === 4) { const d = Math.hypot(x, y, z), R = (s[4] + s[5]) / 2; if (d < R + r && d > 1e-6) out(R + r - d, x / d, y / d, z / d, true); return; }
    let hx = s[4], hy = s[5], hz = s[6]; if (t > 0) { // cylinder: work in (radial, axial)
      const ax = t - 1, a = ax === 0 ? y : ax === 1 ? x : z, e = ax === 0 ? x : ax === 1 ? y : x, g = ax === 2 ? y : z, m = Math.hypot(e, g) || 1e-6, dr = m - s[4], da = Math.abs(a) - hy, sg = Math.sign(a) || 1; const put = (d, nr, na) => { const E = nr * e / m, F = nr * g / m, A = na * sg; ax === 0 ? out(d, E, A, F, false) : ax === 1 ? out(d, A, E, F, false) : out(d, E, F, A, false); };
      if (dr >= r || da >= r) return; if (dr <= 0 && da <= 0) { dr > da ? put(r - dr, 1, 0) : put(r - da, 0, 1); return; } const R = Math.max(dr, 0), B = Math.max(da, 0), d = Math.hypot(R, B); if (d < r) put(r - d, R / d, B / d); return; }
    const ax = Math.abs(x) - hx, ay = Math.abs(y) - hy, az = Math.abs(z) - hz; if (ax >= r || ay >= r || az >= r) return; const sx = Math.sign(x) || 1, sy = Math.sign(y) || 1, sz = Math.sign(z) || 1;
    if (ax <= 0 && ay <= 0 && az <= 0) { if (ax >= ay && ax >= az) out(r - ax, sx, 0, 0, false); else if (ay >= az) out(r - ay, 0, sy, 0, false); else out(r - az, 0, 0, sz, false); return; }
    const X = Math.max(ax, 0), Y = Math.max(ay, 0), Z = Math.max(az, 0), d = Math.hypot(X, Y, Z); if (d < r) out(r - d, X * sx / d, Y * sy / d, Z * sz / d, false); }
  // slide a sphere until it touches something; returns true on contact and leaves p at the contact point
  cast(p, to, r) { const d = this._d ??= new Vector3(); d.copy(to).sub(p); const n = Math.max(1, Math.ceil(d.length() / (r * .45))); d.divideScalar(n); for (let i = 0; i < n; i++) { p.add(d); if (this.test(p, r)) { for (let k = 0; k < 6 && this.test(p, r); k++) p.addScaledVector(this.c.n, this.c.d + 1e-4); return true; } } return false; }
}

export class Gorilla {
  constructor(col) { this.col = col; this.vel = new Vector3(); this.move = new Vector3(); this.speed = 0; this.hist = []; this.head = new Vector3(); this.hand = [0, 1].map(() => ({ p: new Vector3(), on: false, live: false, last: new Vector3() })); this.a = new Vector3(); this.b = new Vector3(); this.t = new Vector3(); }
  reset(head, hands) { this.vel.set(0, 0, 0); this.hist.length = 0; this.head.copy(head); this.rehand(head, hands); }
  rehand(head, hands) { this.hand.forEach((h, i) => { h.on = false; h.live = !!hands[i]; if (h.live) this.regrip(h, head, hands[i]); }); }
  regrip(h, head, at) { h.pw = null; h.p.copy(head); this.col.cast(h.p, this.target(head, at, this.t), T.handR); h.last.copy(at); h.on = false; }
  target(head, at, o) { o.copy(at).sub(head); const l = o.length(); if (l > T.reach) o.multiplyScalar(T.reach / l); return o.add(head); }
  body(from, to) { // sweep head + torso together, collecting the hardest contact
    const { a, b } = this, p = this.bp ??= new Vector3(), cn = this.cn ??= []; cn.length = 0; p.copy(from); a.copy(to).sub(from); const n = Math.min(80, Math.max(1, Math.ceil(a.length() / .07))); a.divideScalar(n);
    for (let i = 0; i < n; i++) { p.add(a); for (let k = 0; k < 7; k++) { let any = false; for (const [dy, r] of [[0, T.headR], [-T.bodyDrop, T.bodyR]]) { b.copy(p); b.y += dy; if (this.col.test(b, r)) { any = true; const c = this.col.c; p.addScaledVector(c.n, c.d + 1e-4); if (cn.length < 24 && !cn.some(q => q.n.dot(c.n) > .97)) cn.push({ n: c.n.clone(), soft: c.soft, cell: c.cell }); const into = a.dot(c.n); if (into < 0) a.addScaledVector(c.n, -into); } } if (!any) break; } }
    return p; }
  // hands dragged through water shove the body the other way; lungs keep it afloat
  swim(dt, head, hands, push) {
    const { vel } = this, w = this.col.water(head.x, head.z), s = this.sub = Math.max(0, Math.min(1, (w - (head.y - T.bodyDrop - T.bodyR)) / .79)); const pm = this.pm ??= new Vector3();
    this.hand.forEach((h, i) => { const at = hands[i]; if (!at) { h.pw = null; return; } if (h.pw) { const vx = (at.x - h.pw.x - pm.x) / dt, vy = (at.y - h.pw.y - pm.y) / dt, vz = (at.z - h.pw.z - pm.z) / dt, sp = Math.hypot(vx, vy, vz), under = at.y < this.col.water(at.x, at.z) + .02; if (under !== h.wet) { if (h.wet !== undefined && sp > .7) this.onWater?.(i, at, sp); h.wet = under; }
        if (under && s > .02 && sp < 12) { const lk = this.look, fw = lk ? (vx * lk.x + vy * lk.y + vz * lk.z) / Math.max(sp, 1e-3) : -1, slice = fw > 0 ? 1 - .82 * fw : 1; const k = Math.min(T.swimMax, sp * sp * T.swimPull) * slice / Math.max(sp, 1e-3) * dt; /* a hand reaching forward slices through */ vel.x -= vx * k; vel.y -= vy * k * .85; vel.z -= vz * k; if (sp > 1.4) this.onStroke?.(i, at, sp); } h.pw.copy(at); } else h.pw = at.clone(); });
    if (s > 0) { const d = Math.exp(-dt * s * (T.swimDrag + .5 * vel.length())); vel.multiplyScalar(d); vel.y += T.gravity * Math.min(T.floatUp, s * 1.5) * dt; if (s < .98) vel.y *= Math.exp(-dt * 2.4); if (push) vel.addScaledVector(push, dt * s); } return s; }
  step(dt, head, hands, push) {
    const wet = this.swim(dt, head, hands, push); if (this.free > 0) { this.free -= dt; hands = NONE; } // mid-kick, hands do not catch on the wall
    const { vel, move, t } = this; move.set(0, 0, 0); let touching = 0; const sag = 2 * T.gravity * dt * dt * (wet > .3 ? 0 : 1);
    this.hand.forEach((h, i) => { const at = hands[i]; if (!at) { h.live = h.on = false; return; } if (!h.live) { h.live = true; this.regrip(h, head, at); }
      this.target(head, at, t); const px = t.x, py = t.y, pz = t.z; const q = h.q ??= new Vector3(), was = h.on; q.copy(h.p); t.y -= sag; const hit = this.col.cast(q, t, T.handR);
      if (hit) { if (!was) { h.p.copy(q); const sp = Math.min(9, Math.hypot(px - h.p.x + vel.x * dt, py - h.p.y + vel.y * dt, pz - h.p.z + vel.z * dt) / dt); if (sp > .5) this.onSlap?.(i, sp, this.col.c.d ? this.col.c : this.col.c); } h.on = true; touching++; move.x += h.p.x - px; move.y += h.p.y - py; move.z += h.p.z - pz; } else h.on = false; });
    if (touching > 1) move.multiplyScalar(1 / touching); if (!touching) { vel.y -= T.gravity * dt; move.copy(vel).multiplyScalar(dt); }
    const want = (this.w ??= new Vector3()).copy(head).add(move), got = this.body(this.head, want); move.copy(got).sub(head); const raw = (this.rv ??= new Vector3()).copy(move).divideScalar(dt); this.head.copy(got);
    if (!touching) for (const c of this.cn) { const vn = vel.dot(c.n); if (vn >= 0) continue; const e = -vn < T.minBounce ? 0 : c.soft ? T.bounceSoft : c.n.y > .6 ? T.bounceFloor : T.bounceWall; vel.addScaledVector(c.n, -(1 + e) * vn); if (e) this.onBounce?.(-vn, c); else if (c.n.y > .6) { const f = Math.exp(-dt * 5); vel.x *= f; vel.z *= f; } }
    // hands follow the body's new place, but stay on the outside of walls
    this.hand.forEach((h, i) => { if (!h.live) return; this.target(this.head, t.copy(hands[i]).add(move), t); if (h.on) { if (h.p.distanceTo(t) > .75) { this.regrip(h, this.head, (this.r ??= new Vector3()).copy(t)); } } else if (this.col.cast(h.p, t, T.handR)) { if (h.p.distanceTo(t) > .75) this.regrip(h, this.head, (this.r ??= new Vector3()).copy(t)); } });
    if (touching) { this.hist.push([dt, raw.x, raw.y, raw.z]); let s = 0; for (const q of this.hist) s += q[0]; while (this.hist.length > 1 && s - this.hist[0][0] > .085) s -= this.hist.shift()[0]; vel.set(0, 0, 0); for (const q of this.hist) { vel.x += q[1] * q[0] / s; vel.y += q[2] * q[0] / s; vel.z += q[3] * q[0] / s; } const l = vel.length(); if (l < T.minLaunch) vel.set(0, 0, 0); else vel.multiplyScalar(Math.min(l * T.launch, T.maxSpeed) / l); this.speed = l; }
    else { this.hist.length = 0; const l = vel.length(); if (l > 14) vel.multiplyScalar(14 / l); this.speed = l; }
    this.pm.copy(move); }
}
