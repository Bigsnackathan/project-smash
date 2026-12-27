import * as THREE from 'three';
import { loadLevel, lampGeometry, waterGeometry, canStand, floorAt, cell } from './level.js';
import * as SH from './shaders.js';
import { Sound } from './audio.js';
import { setupVR } from './vr.js';
import { MONSTER } from './config.js';
import { Water, levelAt, depthAt } from './water.js';
import { Game } from './game.js';
import { Collider, Gorilla } from './gorilla.js';
import { loadAvatarKit } from './avatar.js';
import { Party, INK, cleanCode, cleanName } from './party.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const headset = /OculusBrowser|Quest|Pico/i.test(navigator.userAgent), phone = !headset && matchMedia('(pointer: coarse)').matches;
const tier = Q.get('q') || (headset || phone ? 'lite' : 'high'), lite = tier === 'lite';
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: headset || phone, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('test') }); }
catch (e) { $('status').textContent = 'This browser could not start WebGL 2, which the map needs.'; throw e; }
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.setClearColor(0, 1);
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true;
const camera = new THREE.PerspectiveCamera(74, 1, .04, 160); camera.rotation.order = 'YXZ';
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);

let done = 0; const L = await loadLevel(lite, () => { $('bar').style.transform = `scaleX(${++done / 8})`; }).catch(e => { $('status').textContent = 'The map files did not load (' + e.message + '). Reload to try again.'; throw e; });
const P = L.meta.poi, Zn = [['Level 0', 'The Lobby'], ['The Blackout', 'Find the exit'], ['Poolrooms', 'Level 37'], ['The Garage', 'Level 1'], ['Pipeworks', 'Level 2'], ['The Hotel', 'Level 5'], ['The Party', 'Everyone left'], ['The Exit', 'You made it?']];

// ── uniforms and materials
const U = { uTime: { value: 0 }, uMain: { value: 1 }, uExposure: { value: 2 }, uDirect: { value: 0 }, uClay: { value: 0 }, uFlashOn: { value: 0 }, uLmRange: { value: L.meta.lmRange }, uFlRange: { value: L.meta.flRange }, uSig: { value: new THREE.Vector3(1, 1, 1) }, uGloom: { value: new THREE.Vector4(0, 0, 7, 0) }, uUnder: { value: 0 }, uRip: { value: null }, uRipO: { value: new THREE.Vector4(0, 0, 1, .01) }, uTP: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uTD: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 0, -1)) }, uTN: { value: 0 }, uFlashPos: { value: new THREE.Vector3() }, uFlashDir: { value: new THREE.Vector3(0, 0, -1) }, uHit: { value: new THREE.Vector3() }, uHitC: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uAlb: { value: L.meta.albedo.map(a => new THREE.Vector3(...a)) }, uLmV: { value: L.meta.LM / L.meta.lmH } };
for (const k in L.tex) U[k] = { value: L.tex[k] };
const mat = (v, f, defs = {}, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: v, fragmentShader: f, defines: { HAZE: lite ? 2 : 7, REFL: lite ? 18 : 56, ...defs }, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true, depthTest: o.depthTest ?? true, premultipliedAlpha: !!o.pre, blending: o.pre ? THREE.CustomBlending : THREE.NormalBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
const mMatte = mat(SH.surfV, SH.surfF), mShiny = mat(SH.surfV, SH.surfF, { REFLECT: 1 }), mProp = mat(SH.surfV, SH.surfF, { PROP: 1 }), mLamp = mat(SH.lampV, SH.lampF), mWater = mat(SH.waterV, SH.waterF, lite ? {} : { COLS: 1 }, { transparent: true, depthWrite: false, pre: true, side: THREE.DoubleSide });
const dyn = (col, emit = 0) => mat(SH.dynV, SH.dynF, {}, { uniforms: { uCol: { value: new THREE.Color(...col) }, uEmit: { value: emit } } });

const sound = new Sound(), sea = new Water({ renderer, scene, L, U, mat, SH, lite, sound }), col = new Collider(L);
// ── level meshes, one set per 10 m chunk
const parts = L.meta.chunks.map((c, k) => { const r = []; const add = (g, m) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; scene.add(o); r.push(o); }; if (c[1]) add(L.part(L.wAttr, L.wIdx, c[0], c[1]), mMatte); if (c[3]) add(L.part(L.wAttr, L.wIdx, c[2], c[3]), mShiny); const p = L.meta.pChunk[k]; if (p[1]) add(L.part(L.pAttr, L.pIdx, p[0], p[1]), mProp); return r; });
const lamps = new THREE.Mesh(lampGeometry(L), mLamp); lamps.frustumCulled = false; scene.add(lamps);
const water = new THREE.Mesh(waterGeometry(L), mWater); water.frustumCulled = false; water.renderOrder = 5; scene.add(water);
{ const c = document.createElement('canvas'); c.width = 256; c.height = 112; const g = c.getContext('2d'); g.fillStyle = '#1a0202'; g.fillRect(0, 0, 256, 112); g.fillStyle = '#fff'; g.font = '700 84px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', 128, 60); const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  const m = mat('out vec2 u; out vec3 vP; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', SH.common + 'uniform sampler2D uS; in vec2 u; in vec3 vP; out vec4 oC; void main(){ float k=texture(uS,u).r; oC=finish(haze(mix(vec3(.12,.002,.002),vec3(2.6,.12,.07),k)*uSig.z*1.4,vP),1.); }', {}, { uniforms: { uS: { value: t } } });
  for (const s of L.meta.signs) { const o = new THREE.Mesh(new THREE.PlaneGeometry(.44, .19), m); o.position.set(...s.p); o.lookAt(s.p[0] + s.n[0], s.p[1], s.p[2] + s.n[1]); scene.add(o); } }
const kit = await loadAvatarKit(new URL('../assets/avatar/', import.meta.url), U, SH, mat, dyn);
let mon = null; if (MONSTER) { const { Monster } = await import('./monster.js'); mon = await Monster.load(new URL('../assets/monster/', import.meta.url), U, SH, mat); mon.ground = (x, z, y = 0) => { const i = cell(L, x, z); return i < 0 || L.solid[i] ? y : L.floor[i]; }; mon.group.visible = false; mon.addEyes(dyn([.9, .92, .86], 2.4)); scene.add(mon.group); }
// dust
const dustN = lite ? 160 : 700, dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: dustN * 3 }, Math.random), 3));
const dust = new THREE.Points(dg, mat('uniform vec3 uCam; uniform float uTime; out vec3 vP; out float a; void main(){ vec3 b=vec3(9.,3.4,9.); vec3 p=position*b+vec3(sin(uTime*.13+position.y*40.)*.3,-uTime*.018,cos(uTime*.11+position.x*50.)*.3); p=mod(p-uCam+b*.5,b)-b*.5+uCam; vP=p; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z; a=smoothstep(.3,.9,d)*smoothstep(4.5,2.5,d); gl_PointSize=clamp(projectionMatrix[1][1]*2.6/d,1.,4.); }',
  SH.common + 'in vec3 vP; in float a; out vec4 oC; void main(){ vec2 p=gl_PointCoord-.5; vec3 l; vec4 q=finish((ambient(vP.xz)*.5+flashAt(vP,l)*.5),1.); oC=vec4(q.rgb,a*.32*smoothstep(.5,.1,length(p))); }', {}, { transparent: true, depthWrite: false })); dust.frustumCulled = false; dust.renderOrder = 8; scene.add(dust);

// ── post chain (screen only; the headset path shades straight to the display)
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsQuad.frustumCulled = false; const fsScene = new THREE.Scene(); fsScene.add(fsQuad);
const pm = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SH.fsV, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, defines: { HAZE: 1 } });
const mDown = pm(SH.downF, { uT: { value: null }, uPx: { value: new THREE.Vector2() } }), mUp = pm(SH.upF, { uT: { value: null }, uB: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: .6 } }), mFin = pm(SH.finalF, { ...U, uT: { value: null }, uB: { value: null }, uFx: { value: 1 }, uFear: { value: 0 }, uFade: { value: 0 } });
let hdr, mips = [], ups = [], scale = +(Q.get('scale') || 1), W = 0, H = 0; const post = !(headset || phone);
const rt = (w, h, s = 0) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: s, depthBuffer: s > 0, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
function resize() {
  if (renderer.xr.isPresenting) return; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.25 : 1.75) * scale); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 84 : 72; camera.updateProjectionMatrix();
  const b = renderer.getDrawingBufferSize(new THREE.Vector2()); W = b.x; H = b.y; if (!post) return; hdr?.dispose(); [...mips, ...ups].forEach(r => r.dispose()); hdr = rt(W, H, 4); mips = []; ups = []; for (let i = 0, a = W, c = H; i < 6 && Math.min(a, c) > 12; i++) { a = Math.max(1, a >> 1); c = Math.max(1, c >> 1); mips.push(rt(a, c)); ups.push(rt(a, c)); }
}
addEventListener('resize', resize); resize();
const pass = (m, t) => { fsQuad.material = m; renderer.setRenderTarget(t); renderer.render(fsScene, fsCam); };
function draw() {
  if (renderer.xr.isPresenting) { U.uDirect.value = 1; renderer.clear(); renderer.render(scene, camera); return; }
  if (!post) { U.uDirect.value = 1; renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); return; }
  U.uDirect.value = 0; renderer.setRenderTarget(hdr); renderer.clear(); renderer.render(scene, camera);
  let s = hdr; for (const m of mips) { mDown.uniforms.uT.value = s.texture; mDown.uniforms.uPx.value.set(1 / s.width, 1 / s.height); pass(mDown, m); s = m; }
  for (let i = mips.length - 2; i >= 0; i--) { mUp.uniforms.uT.value = s.texture; mUp.uniforms.uB.value = mips[i].texture; mUp.uniforms.uPx.value.set(1 / s.width, 1 / s.height); pass(mUp, ups[i]); s = ups[i]; }
  mFin.uniforms.uT.value = hdr.texture; mFin.uniforms.uB.value = s.texture; pass(mFin, null);
}

// ── state
const S = { mode: 'title', yaw: 0, pitch: 0, vy: 0, keys: {}, flash: false, power: 1, powerT: 1, tourS: 0, free: false, bob: 0, zone: -1, foot: 0, time: 0, ui: true };
const pos = rig.position, eye = 1.66, head = new THREE.Vector3(), fwd = new THREE.Vector3();
function goto(k) { const p = P[k]; pos.set(...p.p); S.yaw = p.yaw; S.pitch = 0; S.vy = 0; S.free = false; S.swim = 0; S.zone = -1; if (S.mode === 'tour') S.mode = 'walk'; if (renderer.xr.isPresenting) { vr.face(p.yaw); } }
function setFlash(v = !S.flash) { S.flash = v; sound.noise(3000, .1, .03, 'bandpass'); sync(); }
function setPower(v = !S.powerT, theirs = false) { if (!theirs) party.net.send({ t: 'w', p: v ? 1 : 0 }); S.powerT = v ? 1 : 0; S.powerAt = S.time; sound.clunk(); if (!v) setTimeout(() => setFlash(true), 900); sync(); }
function setTour(v = S.mode !== 'tour') { S.mode = v ? 'tour' : 'walk'; if (v) { let b = 1e9; const T = L.tour; for (let i = 0; i < T.length / 3; i++) { const d = Math.hypot(T[i * 3] - pos.x, T[i * 3 + 2] - pos.z); if (d < b) { b = d; S.tourS = i; } } S.free = false; } else pos.y = floorAt(L, pos.x, pos.z); sync(); }
const tourAt = (s, o) => { const T = L.tour, n = T.length / 3 - 1; s = Math.max(0, Math.min(n - .001, s)); const i = s | 0, f = s - i; return o.set(T[i * 3] + (T[i * 3 + 3] - T[i * 3]) * f, T[i * 3 + 1] + (T[i * 3 + 4] - T[i * 3 + 1]) * f, T[i * 3 + 2] + (T[i * 3 + 5] - T[i * 3 + 2]) * f); };
const lumAt = (x, z) => { const i = cell(L, x, z); if (i < 0) return .3; const a = L.amb, o = (Math.floor(i / 240) * 480 + i % 240) * 4, d = (v, r) => Math.pow(v / 255, 2.2) * r, R = U.uLmRange.value, F = U.uFlRange.value, s = U.uSig.value; return (.3 * d(a[o], R) + .6 * d(a[o + 1], R) + .1 * d(a[o + 2], R)) * U.uMain.value + d(a[o + 960], F) * s.x + d(a[o + 961], F) * s.y + d(a[o + 962], F) * s.z * .5; };

const game = new Game({ L, U, sound, water: sea, mon, scene, dyn, respawn: () => { let b = 0, bd = 1e9; P.forEach((p, i) => { const d = Math.hypot(p.p[0] - pos.x, p.p[2] - pos.z) + (mon?.group.visible ? Math.max(0, 30 - Math.hypot(p.p[0] - mon.pos.x, p.p[2] - mon.pos.z)) * 3 : 0); if (i !== 9 && d < bd) { bd = d; b = i; } }); goto(b); } });
const walkFloor = (x, z, y = 0) => { const i = cell(L, x, z); return i < 0 || L.solid[i] ? y : L.floor[i]; };
const party = new Party({ scene, kit, L, U, sound, sea, game, lite, ground: walkFloor, cellAt: (x, z) => cell(L, x, z), say: (a, b, s) => say(a, b, s), power: () => S.powerT, setPower: (v, th) => setPower(v, th), toRoom: () => { if (S.mode === 'title') return; if (S.mode === 'meet') meet(false); goto(0); const n = party.net.on ? party.net.slot : 0; if (n) for (const r of [1, .7, 1.4]) { const x = pos.x + Math.sin(n * 2.4) * r, z = pos.z + Math.cos(n * 2.4) * r; if (canStand(L, x, z, pos.y)) { pos.x = x; pos.z = z; break; } } sync(); } });
const Self = { eye: new THREE.Vector3(), q: new THREE.Quaternion(), hands: null };
const A = new THREE.Vector3(), B = new THREE.Vector3(); let last = 0, expo = 2, drop = 0;
function lights(t, dt) {
  const n = Math.sin(t * 13.1) * Math.sin(t * 7.7 + 1) + Math.sin(t * 31.7) * .5, slow = Math.sin(t * .63) + Math.sin(t * .41 + 2);
  let a = slow > .55 ? (n > .1 ? 1 : .08) : .96 + .04 * Math.sin(t * 60), b = Math.sin(t * .9 + 1) > .4 ? (Math.sin(t * 23) * Math.sin(t * 9.3) > 0 ? .25 : 1) : 1;
  const e = t - (S.powerAt ?? -9); let m = S.powerT; if (e < 1.1) m = S.powerT ? (e < .15 ? .7 : e < .5 ? .05 : e < .6 ? .8 : e < .8 ? .2 : 1) : (e < .12 ? .3 : e < .25 ? 1 : e < .4 ? .1 : e < .55 ? .5 : 0); S.power = m;
  U.uMain.value = m; U.uSig.value.set(a * m, b * m, 1 + (1 - m) * 1.6);
}
function step(dt, t) {
  const xr = renderer.xr.isPresenting; lights(t, dt);
  if (xr) vr.update(dt, t);
  else if (S.mode === 'tour' || S.mode === 'title') {
    S.tourS += dt * (S.mode === 'title' ? .9 : 4.4); if (S.tourS > L.tour.length / 3 - 8) S.tourS = 0; tourAt(S.tourS, pos); tourAt(S.tourS + 7, A); const ty = Math.atan2(pos.x - A.x, pos.z - A.z) + Math.sin(t * .23) * .22; let d = ty - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); S.yaw += d * Math.min(1, dt * 1.6); S.pitch += (Math.sin(t * .17) * .05 + .015 - S.pitch) * Math.min(1, dt);
    camera.position.set(0, eye, 0); camera.rotation.set(S.pitch, S.yaw, Math.sin(t * .6) * .004);
  } else if (S.mode === 'meet') meetCam(dt); else walk(dt, t);
  scene.updateMatrixWorld(true); (xr ? renderer.xr.getCamera() : camera).getWorldPosition(head); if (xr) camera.getWorldPosition(head);
  U.uCam.value.copy(head); if (!xr) camera.getWorldDirection(fwd); else camera.getWorldDirection(fwd);
  const wl = levelAt(L, head.x, head.z), under = wl !== null && head.y < wl - .02 && !S.free; if (under !== S.under) { S.under = under; sound.under(under); } U.uUnder.value = wl !== null && head.y < wl ? 1 : 0; if (under && Math.random() < dt * 1.6) { sea.bubbles(head.x + fwd.x * .2, head.y - .12, head.z + fwd.z * .2, 4); sound.gulp(); }
  const run = !!(S.keys.ShiftLeft || S.keys.ShiftRight), mv = xr ? vr.moving : Math.hypot(S.vel?.x || 0, S.vel?.z || 0) > .5; game.update(dt, t, head, { running: xr ? vr.gorilla.speed > 3 && vr.mode === 2 : run, moving: mv, swim: xr ? vr.swim : !!S.swim, under, xr, arms: vr.mode === 2, hands: xr ? vr.palms : null, dir: fwd, here: xr || (S.mode === 'walk' && !S.free), live: xr || S.mode === 'walk' }, party.crew());
  const bodies = [{ me: 1, x: head.x, y: head.y - .5, z: head.z, r: .3, vx: S.pv?.x, vy: 0, vz: S.pv?.z }]; if (xr) vr.palms.forEach((h, i) => { if (h) bodies.push({ me: 1, x: h.x, y: h.y, z: h.z, r: .09, ...vr.pv[i] }); }); if (mon?.group.visible) bodies.push({ x: mon.pos.x, y: .8, z: mon.pos.z, r: .45, vx: mon.vel.x, vz: mon.vel.z }); S.lp ??= head.clone(); S.pv ??= new THREE.Vector3(); S.pv.copy(head).sub(S.lp).divideScalar(Math.max(dt, .004)); if (S.pv.length() > 15) S.pv.set(0, 0, 0); S.lp.copy(head); sea.update(dt, t, head, bodies, col);
  sound.ear(head, fwd); if (mon) { sound.creature(mon.pos, mon.group.visible, game.clear, mon.scream, mon.sneak > 0); sound.heart(game.fear || 0, t); } mFin.uniforms.uFear.value = game.fear || 0; mFin.uniforms.uFade.value = Math.min(1, game.fade || 0); hud(t);
  if (!xr || !vr.torch) { camera.getWorldDirection(fwd); A.set(.16, -.18, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); U.uFlashPos.value.copy(head).add(A); U.uFlashDir.value.lerp(fwd, 1 - Math.exp(-dt * 14)).normalize(); }
  { Self.eye.copy(head); camera.getWorldQuaternion(Self.q); Self.swim = xr ? !!vr.swim : !!S.swim; Self.arms = xr && vr.mode === 2 && !vr.swim; Self.flash = S.flash; Self.xr = xr; Self.run = run && mv; Self.under = under; Self.size = xr ? vr.size : 1; Self.hands = xr ? vr.hold() : null; Self.tq = xr && vr.torch ? vr.torchQ : null; party.update(dt, t, head, Self.q, Self, xr || (S.mode === 'walk' && !S.free)); }
  U.uFlashOn.value = S.flash ? 1 : 0; U.uTime.value = t; if (S.flash) torchBounce();
  let l = 0; for (const [x, z] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const i = cell(L, head.x + x, head.z + z); l += i >= 0 && !L.solid[i] ? lumAt(head.x + x, head.z + z) : lumAt(head.x, head.z); } l = l / 5 + (S.flash ? .03 : 0);
  const want = Math.min(9, 1.42 / Math.pow(l + .03, .6)); expo += (want - expo) * (1 - Math.exp(-dt * (want < expo ? 2.6 : 1.1))); U.uExposure.value = expo;
  // potentially visible chunks
  const cx = Math.max(0, Math.min(11, Math.floor(head.x / 10))), cz = Math.max(0, Math.min(11, Math.floor(head.z / 10))), row = (cz * 12 + cx) * 144; for (let k = 0; k < 144; k++) { const v = S.free || L.pvs[row + k] === 1 || S.mode === 'meet'; for (const o of parts[k]) o.visible = v; } water.visible = S.free || (head.x > 50 && head.z < 64);
  const zi = cell(L, head.x, head.z); if (zi >= 0 && !L.solid[zi] && L.zone[zi] !== S.zone) { S.zone = L.zone[zi]; caption(); } sound.update(t, Math.max(0, S.zone), S.power, U.uSig.value.x);
}
// the torch lights a spot on the nearest surface, and that spot lights the room
function torchBounce() { const o = U.uFlashPos.value, d = U.uFlashDir.value, h = U.uHit.value, st = .12; let k = 0, i = cell(L, o.x, o.z), m = 0; for (; k < 130; k++) { h.copy(o).addScaledVector(d, (k + 1) * st); const j = cell(L, h.x, h.z); if (j < 0 || L.solid[j]) { m = L.mats[Math.max(0, i) * 4 + 1]; break; } if (h.y > L.ceil[j]) { m = L.mats[j * 4 + 2]; break; } if (h.y < L.floor[j]) { m = L.mats[j * 4]; break; } i = j; }
  h.copy(o).addScaledVector(d, k * st); const r = k * st, a = L.meta.albedo[m], p = 2.6 * r * r / (r * r + 2.2); U.uHitC.value.set(a[0] * p, a[1] * p * .95, a[2] * p * .84); }
function walk(dt, t) {
  const k = S.keys, f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (S.ty || 0), s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + (S.tx || 0), run = (k.ShiftLeft || k.ShiftRight) && !game.tired; const l = Math.max(1, Math.hypot(f, s)), v = (S.free ? 7 : run ? 5.2 : 2.7);
  A.set((-Math.sin(S.yaw) * f + Math.cos(S.yaw) * s) / l * v, 0, (-Math.cos(S.yaw) * f - Math.sin(S.yaw) * s) / l * v); S.vel ??= new THREE.Vector3(); S.vel.lerp(A, 1 - Math.exp(-dt * 11));
  if (!S.free && swim(dt, t, f, s, l, run)) return;
  const wd = S.free ? 0 : Math.max(0, Math.min(1.1, (levelAt(L, pos.x, pos.z) ?? -9) - pos.y)); if (wd > .05) S.vel.multiplyScalar(1 - Math.min(.55, wd * .45) * (1 - Math.exp(-dt * 9)));
  if (S.free) { pos.x += S.vel.x * dt; pos.z += S.vel.z * dt; pos.y += (Math.sin(S.pitch) * f * v + ((k.Space ? 1 : 0) - (k.KeyC ? 1 : 0)) * 4) * dt; }
  else { if (party.others.size) for (const q of party.crew()) { const dx = pos.x - q.eye.x, dz = pos.z - q.eye.z, d = Math.hypot(dx, dz); if (d < .55 && d > .01 && Math.abs(q.eye.y - pos.y - eye) < 1.5) { S.vel.x += dx / d * (0.55 - d) * dt * 60; S.vel.z += dz / d * (0.55 - d) * dt * 60; } } move(S.vel.x * dt, S.vel.z * dt, dt); }
  const sp = Math.hypot(S.vel.x, S.vel.z); S.bob += sp * dt * 2.1; if (!S.free && S.bob - S.foot > Math.PI && sp > .6) { S.foot = S.bob; stepSound(); }
  const sk = game.shake || 0; camera.position.set(Math.sin(t * 61) * sk * .02, Math.cos(t * 53) * sk * .025 + eye + (S.free ? 0 : Math.abs(Math.sin(S.bob)) * -.022 * Math.min(1, sp / 2)), 0); camera.rotation.set(S.pitch, S.yaw, 0);
}
// ── swimming: the same body physics the VR arms use, with strokes driven by the keys
const G = new Gorilla(col), push = new THREE.Vector3(), sh = new THREE.Vector3();
function swim(dt, t, f, s, l, run) {
  const w = levelAt(L, pos.x, pos.z), k = S.keys, deep = w !== null ? w - floorAt(L, pos.x, pos.z) : 0, dive = k.KeyC || k.ControlLeft;
  if (!S.swim) { if (w === null || !((deep > 1.25 && pos.y < w - .72) || (dive && deep > .7))) return false; sh.set(pos.x, pos.y + eye, pos.z); G.reset(sh, []); G.vel.set(S.vel.x, Math.max(-5, S.vy), S.vel.z); const p = Math.max(1.2, -S.vy); sea.splash(pos.x, pos.z, p); sound.plunge(p); S.swim = 1; S.vy = 0; S.stroke = 0; }
  sh.set(pos.x, pos.y + eye, pos.z); const surf = w !== null && sh.y > w - .25, up = (k.Space ? 1 : 0) - (dive ? 1 : 0), amt = Math.min(1, Math.hypot(f, s)); S.stroke += dt * (run ? 1.25 : .85) * (amt || Math.abs(up)); const cyc = S.stroke % 1, pulse = .35 + 1.5 * Math.pow(Math.max(0, Math.sin(cyc * Math.PI)), 2), a = (run ? 6.6 : 3.8) * pulse; const pt = surf && S.pitch > -.3 ? 0 : S.pitch;
  push.set((-Math.sin(S.yaw) * f * Math.cos(pt) + Math.cos(S.yaw) * s) / l * a, Math.sin(pt) * f / l * a + up * 4.6, (-Math.cos(S.yaw) * f * Math.cos(pt) - Math.sin(S.yaw) * s) / l * a); if (Math.floor(S.stroke) !== S.sn) { S.sn = Math.floor(S.stroke); if (amt) { sound.stroke(run ? 3 : 1.6); if (surf) for (const q of [-.45, .45]) sea.drop(sh.x + Math.cos(S.yaw) * q - Math.sin(S.yaw) * .4, sh.z - Math.sin(S.yaw) * q - Math.cos(S.yaw) * .4, .28, -.035); } }
  leave(G, sh, push, w, amt > .2 || k.Space); G.step(dt, sh, [null, null], push); pos.x += G.move.x; pos.y += G.move.y; pos.z += G.move.z; S.vel.set(G.vel.x, 0, G.vel.z); if (surf && Math.hypot(G.vel.x, G.vel.z) > .4 && Math.random() < dt * 9) sea.drop(pos.x, pos.z, .4, -.014);
  camera.position.set(0, eye + Math.sin(t * 1.4) * .018, 0); camera.rotation.set(S.pitch + (amt ? Math.sin(cyc * 6.28) * .012 : 0), S.yaw, Math.sin(t * .9) * .012 + Math.sin(S.stroke * Math.PI) * .018 * amt);
  const w2 = levelAt(L, pos.x, pos.z), d2 = w2 === null ? 0 : w2 - floorAt(L, pos.x, pos.z), hy = pos.y + eye; if ((w2 === null && G.vel.y <= 0.2) || (d2 < 1.25 && !dive && hy > (w2 ?? 0) - .3)) { S.swim = 0; S.rise = 1; S.vy = 0; } return true; }
// at the edge of the pool a kick carries you up onto the deck
export function leave(G, h, push, w, want) { if (w === null || !want || h.y < w - .45 || (G.kick || 0) > S.time) return; const d = Math.hypot(push.x, push.z); if (d < .5) return; const nx = push.x / d, nz = push.z / d; for (const r of [.35, .6, .8]) { const i = cell(L, h.x + nx * r, h.z + nz * r); if (i >= 0 && !L.solid[i] && L.floor[i] > w - 1.2 && L.floor[i] < w + .7 && canStand(L, h.x + nx * r, h.z + nz * r, L.floor[i])) { G.vel.set(nx * 2, 5.3, nz * 2); G.kick = S.time + 1; G.free = .75; sea.splash(h.x, h.z, 1.6); sound.plunge(1); return; } } }
function stepSound() { const i = cell(L, pos.x, pos.z); if (i < 0) return; const wet = L.water[i] > -9 && pos.y < L.water[i]; sound.step(L.mats[i * 4], wet); if (wet) { sea.drop(pos.x, pos.z, .4, -.05); if (Math.random() < .6) sea.splash(pos.x, pos.z, .35); } }
export function move(dx, dz, dt, off = null) { // off = head offset from the rig (VR)
  const ox = off ? off.x : 0, oz = off ? off.z : 0, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .1)); let g = pos.y;
  for (let i = 0; i < n; i++) { const x = pos.x + ox, z = pos.z + oz; if (canStand(L, x + dx / n, z, g, .24, true)) pos.x += dx / n; if (canStand(L, pos.x + ox, z + dz / n, g, .24, true)) pos.z += dz / n; g = Math.max(g - .5, floorAt(L, pos.x + ox, pos.z + oz)); }
  const f = floorAt(L, pos.x + ox, pos.z + oz); if (pos.y < f) { pos.y += (f - pos.y) * (1 - Math.exp(-dt * (S.rise ? 6 : 13))); if (f - pos.y < .02) S.rise = 0; if (f - pos.y < .004) pos.y = f; S.vy = 0; } else if (pos.y > f + .001) { if (pos.y - f < .45) { pos.y += (f - pos.y) * (1 - Math.exp(-dt * 13)); S.vy = 0; } else { S.vy -= 9.8 * dt; pos.y = Math.max(f, pos.y + S.vy * dt); if (pos.y === f) { S.vy = 0; stepSound(); } } }
}

// ── interface
let capT, capHold = 0; const say = (a, b, s = 5.5) => { $('capName').textContent = a; $('capSub').textContent = b; const c = $('caption'); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); capHold = performance.now() + s * 900; clearTimeout(capT); capT = setTimeout(() => c.classList.remove('on'), s * 1000); vr?.tell?.(a, b, s); };
let hudK = ''; function hud() { const g = game, lab = g.on ? (party.mayStop ? 'Give up' : 'Escaping') : 'Escape'; if ($('bEsc').lastChild.textContent !== lab) $('bEsc').lastChild.textContent = lab; const a = g.on ? `Fuses ${g.got}/5` : '', k = a + (g.breath < .995 ? Math.ceil(g.breath * 40) : '-') + (g.on && g.stamina < .99 ? Math.ceil(g.stamina * 40) : '-'); if (k === hudK) return; hudK = k; $('fuses').hidden = !a; $('fuses').textContent = a; $('air').hidden = g.breath >= .995; $('air').firstElementChild.style.width = g.breath * 100 + '%'; $('sta').hidden = !(g.on && g.stamina < .99); $('sta').firstElementChild.style.width = g.stamina * 100 + '%'; }
const orb = { a: .5, h: 1.5, d: 2.7 }; function meetCam(dt) { const m = mon.pos; orb.f ??= m.clone(); orb.f.lerp(m, 1 - Math.exp(-dt * 5)); const y = orb.h; rig.position.set(orb.f.x + Math.sin(orb.a) * orb.d, 0, orb.f.z + Math.cos(orb.a) * orb.d); rig.position.x = Math.max(23, Math.min(36.4, rig.position.x)); rig.position.z = Math.max(26.2, Math.min(36.4, rig.position.z)); camera.position.set(0, y, 0); S.yaw = Math.atan2(rig.position.x - orb.f.x, rig.position.z - orb.f.z); camera.rotation.set(Math.atan2(1.35 - y, Math.max(1, orb.d)), S.yaw, 0); }
function meet(on = S.mode !== 'meet') { if (on && party.net.on) { say('Not in a room', 'Leave the room to meet it up close'); return; } if (on) { game.stop(); S.mode = 'meet'; S.free = false; orb.f = null; game.show('idle'); document.exitPointerLock?.(); } else { game.stop(); S.mode = 'walk'; goto(1); } $('meet').hidden = !on; $('tools').hidden = on; sync(); }
function escape_() { party.ask(); }
function caption() { if (performance.now() < capHold) return;  const z = Zn[S.zone]; $('capName').textContent = z[0]; $('capSub').textContent = z[1]; const c = $('caption'); c.classList.remove('on'); void c.offsetWidth; if (S.mode !== 'title') c.classList.add('on'); clearTimeout(capT); capT = setTimeout(() => c.classList.remove('on'), 5200); }
function sync() { document.body.dataset.mode = S.mode; const on = (id, v) => $(id).setAttribute('aria-pressed', !!v); on('bFlash', S.flash); on('bPower', S.powerT); on('bTour', S.mode === 'tour'); on('bLight', U.uClay.value > .5); on('bMute', !sound.muted); on('bMap', !$('map').hidden); on('bFree', S.free); }
function enter(mode) { const esc = mode === 'escape', mt = mode === 'meet'; if (esc || mt) mode = 'walk'; S.mode = mode; $('title').hidden = true; $('hud').hidden = false; sound.start(); S.zone = -1; if (mode === 'walk') goto(0); else S.tourS = 0; if (mode === 'walk' && !phone && !mt) lock(); if (esc && !(party.net.on && game.on)) escape_(); if (mt) meet(true); $('room').hidden = true; sync(); }
const lock = () => { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch { } };
const clay = () => { U.uClay.value = 1 - U.uClay.value; sync(); }, mute = () => { sound.mute(!sound.muted); sync(); }, free = () => { S.free = !S.free; if (S.mode === 'tour') S.mode = 'walk'; if (!S.free) { if (canStand(L, pos.x, pos.z, 99)) S.vy = 0; else { let b = 0, bd = 1e9; P.forEach((p, i) => { const d = Math.hypot(p.p[0] - pos.x, p.p[2] - pos.z); if (d < bd) { bd = d; b = i; } }); goto(b); } } sync(); };
const hideUi = () => { S.ui = !S.ui; document.body.classList.toggle('bare', !S.ui); };
const mc = $('mapc'); function map(v = $('map').hidden) { $('map').hidden = !v; if (v) { document.exitPointerLock?.(); drawMap(); } sync(); }
const zc = ['#e0cf8d', '#b7a878', '#cfe0dc', '#cfccc0', '#dfc09a', '#d9a59b', '#e6c6cc', '#fbf6e2'];
function drawMap() { // printed floor plan: tinted rooms, ink walls, a red marker
  const g = mc.getContext('2d'), k = 4, red = '#b3271a'; mc.width = mc.height = 960; g.fillStyle = '#eee5c4'; g.fillRect(0, 0, 960, 960); const op = i => i >= 0 && i < 57600 && !L.solid[i];
  for (let i = 0; i < 57600; i++) { if (L.solid[i]) continue; g.fillStyle = L.water[i] > -9 ? '#9fc4c6' : zc[L.zone[i]]; g.fillRect(i % 240 * k, (i / 240 | 0) * k, k, k); }
  g.fillStyle = '#2f2a1c'; for (let i = 0; i < 57600; i++) { if (!L.solid[i]) continue; let n = false; for (let b = -1; b < 2 && !n; b++) for (let a = -1; a < 2; a++) if (op(i + b * 240 + a)) { n = true; break; } if (n) g.fillRect(i % 240 * k, (i / 240 | 0) * k, k, k); }
  const x = head.x * 8, y = head.z * 8, left = x > 640; g.fillStyle = red; g.save(); g.translate(x, y); g.rotate(-S.yaw); g.strokeStyle = '#eee5c4'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -24); g.lineTo(15, 16); g.lineTo(0, 8); g.lineTo(-15, 16); g.closePath(); g.stroke(); g.fill(); g.restore();
  g.font = '700 30px "Archivo Narrow","Arial Narrow",Arial,sans-serif'; g.textBaseline = 'middle'; const t = 'YOU ARE HERE', w = g.measureText(t).width + 20, bx = left ? x - 30 - w : x + 30; g.fillRect(bx, y - 21, w, 42); g.fillStyle = '#eee5c4'; g.fillText(t, bx + 10, y + 2); }
mc.onclick = e => { const r = mc.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 120, z = (e.clientY - r.top) / r.height * 120; for (let q = 0; q < 3; q += .25) for (let a = 0; a < 6.28; a += .5) { const X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, i = cell(L, X, Z); if (game.on) { say('No shortcuts', 'You have to walk while escaping'); map(false); return; } if (i >= 0 && !L.solid[i] && canStand(L, X, Z, L.floor[i])) { if (S.mode === 'tour') S.mode = 'walk'; S.free = false; pos.set(X, L.floor[i], Z); S.zone = -1; map(false); return; } } };
P.forEach((p, i) => { const b = document.createElement('button'); b.innerHTML = `<b>${(i + 1) % 10}</b>`; b.append(p.name); b.onclick = () => { if (game.on) say('No shortcuts', 'You have to walk while escaping'); else goto(i); map(false); sync(); }; $('places').append(b); });
$('esc').onclick = () => enter('escape'); $('go').onclick = () => enter('walk'); if (mon) { $('mt').hidden = $('bMeet').hidden = false; $('mt').onclick = () => enter('meet'); $('bMeet').onclick = () => meet(true); for (const b of document.querySelectorAll('[data-act]')) b.onclick = () => { game.show(b.dataset.act); if (b.dataset.act !== 'scream') document.querySelectorAll('[data-act]').forEach(q => q.setAttribute('aria-pressed', q === b)); }; $('mDim').onclick = () => { game.dim = !game.dim; $('mDim').setAttribute('aria-pressed', game.dim); }; $('mBack').onclick = () => meet(false); }
$('bEsc').onclick = () => { if (game.on && !(game.won && party.net.on)) { if (party.mayStop) { game.stop(); say('Free roam', 'No fuses, no hurry'); } else say('Only the host can end it', 'Leave the room to play alone'); } else escape_(); sync(); }; $('watch').onclick = () => enter('tour'); $('bFlash').onclick = () => setFlash(); $('bPower').onclick = () => setPower(); $('bTour').onclick = () => setTour(); $('bLight').onclick = clay; $('bMute').onclick = mute; $('bMap').onclick = () => map(); $('bFree').onclick = free; $('mapx').onclick = () => map(false);
const acts = { KeyF: () => setFlash(), KeyL: () => setPower(), KeyT: () => setTour(), KeyG: clay, KeyN: mute, KeyM: () => map(), KeyV: free, KeyR: () => room(), KeyH: hideUi, KeyE: () => $('bEsc').click() };
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (!$('room').hidden) { if (e.code === 'Escape' || e.code === 'KeyR') room(false); return; } if (S.mode === 'title' && !e.repeat && /^Digit[1-6]$/.test(e.code) && !renderer.xr.isPresenting) { const b = [...document.querySelectorAll('#menu .row')].filter(q => !q.hidden)[e.code[5] - 1]; b?.click(); return; } if (e.ctrlKey || e.metaKey || e.altKey || S.mode === 'title') return; if (!e.repeat) { if (acts[e.code]) acts[e.code](); else if (/^Digit\d$/.test(e.code) && !game.on) { goto((+e.code[5] + 9) % 10); sync(); } } S.keys[e.code] = true; if (S.mode === 'tour' && /^(Key[WASD]|Arrow)/.test(e.code)) setTour(false); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); });
addEventListener('keyup', e => S.keys[e.code] = false); addEventListener('blur', () => S.keys = {});
addEventListener('mousemove', e => { if (document.pointerLockElement !== canvas || S.mode === 'tour') return; S.yaw -= e.movementX * .0021; S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch - e.movementY * .0021)); });
const touch = {}; canvas.addEventListener('pointerdown', e => { if (S.mode === 'title') return; if (S.mode === 'meet') { touch[e.pointerId] = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); return; } if (e.pointerType === 'mouse') { if (S.mode === 'tour') setTour(false); lock(); return; } if (S.mode === 'tour') setTour(false); touch[e.pointerId] = { x: e.clientX, y: e.clientY, l: e.clientX < innerWidth * .45 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { const q = touch[e.pointerId]; if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; if (S.mode === 'meet') { orb.a -= dx * .008; orb.h = Math.max(.35, Math.min(2.5, orb.h + dy * .006)); q.x = e.clientX; q.y = e.clientY; return; } if (q.l) { S.tx = Math.max(-1, Math.min(1, dx / 55)); S.ty = Math.max(-1, Math.min(1, -dy / 55)); } else { S.yaw -= dx * .005; S.pitch = Math.max(-1.4, Math.min(1.4, S.pitch - dy * .005)); q.x = e.clientX; q.y = e.clientY; } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (touch[e.pointerId]?.l) S.tx = S.ty = 0; delete touch[e.pointerId]; });

canvas.addEventListener('wheel', e => { if (S.mode === 'meet') { orb.d = Math.max(1, Math.min(6, orb.d * (1 + e.deltaY * .001))); e.preventDefault(); } }, { passive: false });
// ── rooms
function room(v = $('room').hidden) { $('room').hidden = !v; if (v) { document.exitPointerLock?.(); S.keys = {}; if (!$('map').hidden) map(false); roomDraw(); if (!phone && !party.net.on) ($('rCode').value.length === 5 ? $('rJoin') : $('rName')).focus(); } sync(); }
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { return ''; } };
function roomDraw() { const n = party.net, on = n.on; $('rOut').hidden = on; $('rIn').hidden = !on; $('rTag').hidden = !on; $('bRoom').setAttribute('aria-pressed', on); if (!on) { $('rMake').disabled = $('rJoin').disabled = n.state === 'busy'; return; }
  $('rTag').textContent = `Room ${n.code}  ${n.size}/8`; $('rBig').textContent = n.code; const ul = $('rList'); ul.replaceChildren(...party.players.map(p => { const li = document.createElement('li'), s = document.createElement('i'), b = document.createElement('b'), k = document.createElement('small'); s.style.background = INK[p.slot % 8]; b.textContent = p.name; k.textContent = [p.id === n.id ? 'you' : '', p.id === n.hostId ? 'host' : ''].filter(Boolean).join(', '); li.append(s, b, k); return li; }));
  $('rWalk').hidden = S.mode !== 'title'; $('rGo').textContent = game.on && !game.won ? (S.mode === 'title' ? 'Join the escape' : 'Back to the escape') : 'Escape together'; vr?.repaint?.(); }
party.changed = () => { roomDraw(); $('rNote').textContent = ''; }; party.status = (t, bad) => { $('rNote').textContent = t; $('rNote').dataset.bad = !!bad; roomDraw(); };
$('rName').value = store('bk-name'); const nameIn = () => { const v = cleanName($('rName').value); $('rName').value = v; store('bk-name', v); return v; };
$('rCode').oninput = () => { $('rCode').value = cleanCode($('rCode').value); }; $('rMake').onclick = () => party.net.create(nameIn()); $('rForm').onsubmit = e => { e.preventDefault(); party.net.join($('rCode').value, nameIn()); };
$('rCopy').onclick = async () => { const u = location.origin + location.pathname + '#room=' + party.net.code; try { await navigator.clipboard.writeText(u); $('rNote').textContent = 'Link copied'; } catch { $('rNote').textContent = u; } $('rNote').dataset.bad = false; };
$('rLeave').onclick = () => { if (game.on) game.stop(); party.net.leave(); }; $('rClose').onclick = () => room(false); $('rWalk').onclick = () => enter('walk'); $('rGo').onclick = () => { if (S.mode === 'title') enter('escape'); else { if (S.mode === 'tour') setTour(false); if (!game.on || game.won) escape_(); room(false); } };
$('tog').onclick = $('bRoom').onclick = () => room(true); { const m = /^#room=([A-Za-z]{5})$/.exec(location.hash); if (m) $('rCode').value = cleanCode(m[1]); }
const vr = setupVR({ party, game, sea, leave, col, escape_, levelAt,  renderer, scene, rig, camera, L, S, P, U, dyn, mat, SH, move, goto, setFlash, setPower, sound, stepSound, onStart() { $('title').hidden = true; $('hud').hidden = true; S.mode = 'walk'; sound.start(); goto(0); }, onEnd() { $('hud').hidden = false; camera.position.set(0, eye, 0); resize(); sync(); } });
vr.button($('vr'), $('vrNote'));

// ── frame loop: lowers render resolution if the GPU cannot keep up
let slow = 0, fast = 0;
function frame(ms) {
  const t = ms / 1000, raw = t - last, dt = Math.min(.05, raw); last = t; S.time = t; step(dt, t); draw();
  if (!renderer.xr.isPresenting && !Q.has('scale') && raw < .5) { slow = raw > .024 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && scale > .5) { scale *= .85; slow = 0; resize(); } }
}
$('load').hidden = true; $('menu').hidden = false; if ($('rCode').value) room(true); document.body.dataset.mode = 'title';
window.showcase = { party, room, Self, game, sea, col, orb, meet, escape_, U, mon, S, L, P, pos, goto, setPower, setTour, enter, clay, step, draw, vr, renderer, camera, parts, scene, resize, setFlash };
if (Q.has('test')) window.ready = true; else renderer.setAnimationLoop(frame);
