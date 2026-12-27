// Loads the packed level and builds meshes, lookup textures and collision.
import * as THREE from 'three';
export const cell = (L, x, z) => { const i = Math.floor((x - L.ox) * 2), j = Math.floor((z - L.oz) * 2); return i < 0 || j < 0 || i >= 240 || j >= 240 ? -1 : j * 240 + i; };
export async function loadLevel(lite, progress) {
  const get = async (u, t = 'arrayBuffer') => { const r = await fetch(new URL('../assets/' + u, import.meta.url)); if (!r.ok) throw Error(`${u}: HTTP ${r.status}`); const d = await r[t](); progress(); return d; };
  const bmp = async u => createImageBitmap(await get(u, 'blob'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const [meta, gz, albedo, surface, light, flick, dir, shapes] = await Promise.all([get('world.json', 'json'), get('world.bin.gz'), bmp('albedo.webp'), bmp('surface.webp'), bmp(lite ? 'light_half.jpg' : 'light.jpg'), bmp('flicker.jpg'), bmp('lightdir.jpg'), get('shapes.json', 'json')]);
  const h = new Uint8Array(gz, 0, 2); // some hosts unzip .gz on the way
  const raw = h[0] === 0x1f && h[1] === 0x8b ? await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : gz;
  const arr = (n, T) => { const [o, l] = meta.off[n]; return new T(raw, o, l / T.BYTES_PER_ELEMENT); };
  const L = { ox: 0, oz: 0, ver: 0, meta, shapes, solid: arr('solid', Uint8Array), floor: arr('floor', Float32Array), ceil: arr('ceil', Float32Array), mats: arr('mats3', Uint8Array), zone: arr('zone', Uint8Array), water: arr('water', Float32Array), block: arr('block', Uint8Array), tour: arr('tour', Float32Array), pvs: arr('pvs', Uint8Array), amb: arr('amb', Uint8Array) };
  const N = 240, N2 = N * N;
  const layers = async (img, size) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }); const d = new Uint8Array(size * size * 64); const s = img.width / 4;
    for (let i = 0; i < 16; i++) { g.drawImage(img, i % 4 * s, (i >> 2) * s, s, s, 0, 0, size, size); d.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); if (i % 4 === 3) await new Promise(r => setTimeout(r)); }
    img.close(); const t = new THREE.DataArrayTexture(d, size, size, 16); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = lite ? 4 : 12; t.needsUpdate = true; return t; };
  const lm = img => { const t = new THREE.Texture(img); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  const data = (d, w, hh, type, f) => { const t = new THREE.DataTexture(d, w, hh, THREE.RGBAFormat, type); t.minFilter = t.magFilter = f; t.needsUpdate = true; return t; };
  const grid = new Float32Array(N2 * 4), lampT = new Uint16Array(N2 * 4), hf = THREE.DataUtils.toHalfFloat, dens = [.07, .3, .085, .2, .42, .13, .2, .2];
  for (let i = 0; i < N2; i++) { grid[i * 4] = L.floor[i]; grid[i * 4 + 1] = L.ceil[i]; grid[i * 4 + 2] = L.mats[i * 4 + 2] + 16 * L.mats[i * 4 + 1] + 256 * L.mats[i * 4]; grid[i * 4 + 3] = L.solid[i]; }
  for (const l of meta.lights) if (l.t === 0) for (let z = Math.round((l.z - l.hz) * 2); z < Math.round((l.z + l.hz) * 2); z++) for (let x = Math.round((l.x - l.hx) * 2); x < Math.round((l.x + l.hx) * 2); x++) { const o = (z * N + x) * 4, y = .3 * l.c[0] + .6 * l.c[1] + .1 * l.c[2]; if (l.g === 0) for (let k = 0; k < 3; k++) lampT[o + k] = hf(l.c[k]); else lampT[o + 3] = hf(l.g === 1 ? y : -y); }
  const a0 = new Uint8Array(N2 * 4), a1 = new Uint8Array(N2 * 4); for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const o = (z * N + x) * 4, s = (z * 480 + x) * 4; for (let k = 0; k < 3; k++) { a0[o + k] = L.amb[s + k]; a1[o + k] = L.amb[s + 960 + k]; } a0[o + 3] = dens[L.zone[z * N + x]] * 255; }
  const ns = 256, nd = new Uint8Array(ns * ns * 4); { // tileable fractal noise, equalised to 0..1
    let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let c = 0; c < 4; c++) { const f = new Float32Array(ns * ns); for (let o = 0, a = 1; o < 5; o++, a *= .52) { const n = 4 << o, g = Float32Array.from({ length: n * n }, rnd); for (let y = 0; y < ns; y++) for (let x = 0; x < ns; x++) { let u = x / ns * n, v = y / ns * n; const i = u | 0, j = v | 0; u -= i; v -= j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (p, r) => g[(r % n) * n + p % n]; f[y * ns + x] += a * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v); } } let lo = 9, hi = -9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } f.forEach((v, i) => nd[i * 4 + c] = (v - lo) / (hi - lo) * 255); } }
  const noise = data(nd, ns, ns, THREE.UnsignedByteType, THREE.LinearFilter); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.generateMipmaps = true; noise.minFilter = THREE.LinearMipmapLinearFilter;
  L.core = { a0: Uint8Array.from(a0), a1: Uint8Array.from(a1), lamp: Uint16Array.from(lampT) }; L.tex = { uAmb: data(a0, N, N, THREE.UnsignedByteType, THREE.LinearFilter), uAmbG: data(a1, N, N, THREE.UnsignedByteType, THREE.LinearFilter), uGrid: data(grid, N, N, THREE.FloatType, THREE.NearestFilter), uLampTex: data(lampT, N, N, THREE.HalfFloatType, THREE.LinearFilter), uNoise: noise,
    uTex: await layers(albedo, lite ? 512 : 1024), uSurf: await layers(surface, lite ? 512 : 1024), uLight: lm(light), uFlick: lm(flick), uDirTex: lm(dir) };
  const A = (n, T, s, norm) => new THREE.BufferAttribute(arr(n, T), s, norm);
  const wAttr = { position: A('wPos', Float32Array, 3), normal: A('wNrm', Int8Array, 4, true), aUv: A('wUv', Float32Array, 2), aLm: A('wLm', Float32Array, 2), aHM: A('wHM', Float32Array, 2) }, wIdx = A('wIdx', Uint32Array, 1);
  const ib = new THREE.InterleavedBuffer(arr('pLight', Uint8Array), 12), I = o => new THREE.InterleavedBufferAttribute(ib, 3, o, true);
  const pAttr = { position: A('pPos', Float32Array, 3), normal: A('pNrm', Int8Array, 4, true), aUv: A('pUv', Float32Array, 2), aMT: A('pMT', Float32Array, 4), aL: I(0), aG: I(4), aD: I(8) }, pIdx = A('pIdx', Uint32Array, 1);
  L.part = (attr, idx, s, c) => { const g = new THREE.BufferGeometry(); for (const k in attr) g.setAttribute(k, attr[k]); g.setIndex(idx); g.setDrawRange(s, c); const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = s; i < s + c; i++) b.expandByPoint(v.fromBufferAttribute(attr.position, idx.array[i])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return g; };
  Object.assign(L, { wAttr, wIdx, pAttr, pIdx });
  return L;
}
export function lampGeometry(L) {
  const p = [], c = [], u = [], g = [], ix = []; const push = (x, y, z, col, us, gr) => { p.push(x, y, z); c.push(...col); u.push(...us); g.push(gr); return p.length / 3 - 1; };
  for (const l of L.meta.lights) {
    if (l.t === 0) { const w = l.hx * 2, d = l.hz * 2, y = l.y - .012, q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => push(l.x - l.hx + a * w, y, l.z - l.hz + b * d, l.c, [a * w, b * d, w, d], l.g)); ix.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    else if (l.mesh) { const m = 8, k = 5, s = p.length / 3; for (let j = 0; j <= k; j++) for (let i = 0; i <= m; i++) { const a = i / m * 6.2832, b = (j / k - .5) * 3.1416; push(l.x + Math.cos(a) * Math.cos(b) * l.hx, l.y + Math.sin(b) * l.hx, l.z + Math.sin(a) * Math.cos(b) * l.hx, l.c, [0, 0, 0, 0], l.g); } for (let j = 0; j < k; j++) for (let i = 0; i < m; i++) { const a = s + j * (m + 1) + i, b = a + m + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
  }
  const G = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); G.setAttribute('position', F(p, 3)); G.setAttribute('aCol', F(c, 3)); G.setAttribute('aUS', F(u, 4)); G.setAttribute('aGr', F(g, 1)); G.setIndex(ix); return G;
}
export function waterGeometry(L) { const p = [], ix = []; for (const [x0, x1, z0, z1, y] of L.meta.waterQuads) { const b = p.length / 3; p.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1); ix.push(b, b + 2, b + 1, b, b + 3, b + 2); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); return G; }

// circle against the grid; y = feet height
export function canStand(L, x, z, y, r = .24, deep = false) {
  for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4, q = k === 8 ? 0 : r, X = x + Math.cos(a) * q, Q = z + Math.sin(a) * q, i = cell(L, X, Q);
    if (i < 0 || L.solid[i]) return false; const f = L.floor[i]; if (f - y > .42 || (f < -1.5 && !(deep && L.water[i] > -9)) || L.ceil[i] - Math.max(f, y) < 1.85) return false;
    if (L.block[Math.floor((Q - L.oz) * 4) * 480 + Math.floor((X - L.ox) * 4)] && y < f + 1.5) return false; } return true; }
export const floorAt = (L, x, z) => { const i = cell(L, x, z); return i < 0 || L.solid[i] ? 0 : L.floor[i]; };
