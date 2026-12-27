// Getting about: shared by the monsters and the Still Lifes. Each walker carries its own patch of the endless map.
import { cell, canStand } from './level.js';
import { Patch } from './world.js';
export const N = 240; const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const lineOfSight = (L, ax, az, bx, bz) => { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .22); for (let i = 1; i < n; i++) { const c = cell(L, ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (c < 0 || L.solid[c] || L.pass?.[c]) return false; } return true; };
export class Walker {
  constructor(L) { this.L = new Patch(L); this.field = new Float32Array(N * N); this.goal = null; this.stuck = 0; }
  // keep the patch under our feet; forget paths when it slides
  hold(x, z) { if (this.L.hold(x, z)) { this.all = null; this.goal = null; return true; } return false; }
  X(i) { return this.L.ox + (i % N + .5) / 2; } Z(i) { return this.L.oz + ((i / N | 0) + .5) / 2; }
  los(a, b, c, d) { return lineOfSight(this.L, a, b, c, d); }
  ok(i) { const L = this.L; return i >= 0 && i < N * N && !L.solid[i] && L.ceil[i] - L.floor[i] > 1.95 && L.floor[i] > -1.3; }
  hard(i) { const x = i % N * 2, z = (i / N | 0) * 2, b = this.L.block; return b[z * 480 + x] + b[z * 480 + x + 1] + b[(z + 1) * 480 + x] + b[(z + 1) * 480 + x + 1] > 1; }
  flood(x, z) { const f = this.field.fill(1e9), L = this.L, s = cell(L, x, z); if (s < 0) return; const q = this.q ??= new Int32Array(N * N); let n = 1; q[0] = s; f[s] = 0; for (let h = 0; h < n; h++) { const i = q[h], d = f[i] + 1, c = i % N; for (const k of [1, -1, N, -N]) { const j = i + k; if ((k === 1 && c === N - 1) || (k === -1 && c === 0)) continue; if (f[j] > d && this.ok(j) && Math.abs(L.floor[j] - L.floor[i]) < .43 && !this.hard(j)) { f[j] = d; q[n++] = j; } } } }
  wide(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / d * .3, nz = (bx - ax) / d * .3; return this.los(ax + nx, az + nz, bx + nx, bz + nz) && this.los(ax - nx, az - nz, bx - nx, bz - nz); }
  steer(dt, v, tx, tz) { const m = this.m, L = this.L, p = m.pos; let x = tx, z = tz; const near = Math.hypot(tx - p.x, tz - p.z);
    if (near > .8) { let c = cell(L, p.x, p.z), best = c; const f = this.field; if (c < 0) return near; if (f[c] > 1e8) { let bd = 1e9; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const j = c + a + b * N; if (f[j] < bd) { bd = f[j]; best = j; } } c = best; } for (let k = 0; k < 9; k++) { let nx = c; for (const [a, b] of STEPS) { const j = c + a + b * N; if (f[j] < f[nx] && this.ok(j) && (!a || !b || (this.ok(c + a) && this.ok(c + b * N)))) nx = j; } if (nx === c) break; c = nx; if (k < 1 || this.wide(p.x, p.z, this.X(c), this.Z(c))) best = c; else break; } x = this.X(best); z = this.Z(best); }
    const want = Math.atan2(x - p.x, z - p.z), d = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)); m.yaw += Math.max(-1, Math.min(1, d * 4)) * Math.min(1, dt * (v > 2.5 ? 6.5 : 3.2)); const go = v * Math.max(.15, Math.cos(Math.min(1.5, Math.abs(d)))); m.speed += (go - m.speed) * (1 - Math.exp(-dt * 4)); this.push(dt, Math.sin(m.yaw) * m.speed, Math.cos(m.yaw) * m.speed); this.stuck = Math.hypot(m.vel.x, m.vel.z) < v * .12 ? this.stuck + dt : 0; return near; }
  // move by a velocity, sliding along walls
  push(dt, vx, vz) { const m = this.m, L = this.L, p = m.pos, ox = p.x, oz = p.z, can = (X, Z) => this.ok(cell(L, X, Z)) && [[.21, 0], [-.21, 0], [0, .21], [0, -.21]].every(([a, b]) => { const c = cell(L, X + a, Z + b); return c >= 0 && !L.solid[c]; }); if (can(p.x + vx * dt, p.z)) p.x += vx * dt; if (can(p.x, p.z + vz * dt)) p.z += vz * dt; m.vel.set((p.x - ox) / dt, 0, (p.z - oz) / dt); const i = cell(L, p.x, p.z); if (i >= 0) p.y += (L.floor[i] - p.y) * (1 - Math.exp(-dt * 9)); }
  // every spot in this patch it could walk to from (x, z)
  spots(x, z) { if (this.all && this.allV === this.L.ver) return this.all; this.allV = this.L.ver; this.flood(x, z); const r = []; for (let i = 0; i < N * N; i++) if (this.field[i] < 1e8 && !this.hard(i) && this.L.zone[i] !== 7) { const X = this.X(i), Z = this.Z(i); if (canStand(this.L, X, Z, this.L.floor[i], .3)) r.push([X, Z]); } return this.all = r; }
}
