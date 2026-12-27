// The Ballast: skinned model, procedural animation with planted feet and claws, and positional sound cues.
import * as THREE from 'three';
const V3 = THREE.Vector3, Qt = THREE.Quaternion, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
const UP = new V3(0, 1, 0), X = new V3(1, 0, 0), Z = new V3(0, 0, 1);
const vert = `
#include <skinning_pars_vertex>
attribute vec2 aUv; uniform float uSway; uniform vec3 uVel; uniform float uTime; varying vec2 vUv; varying vec3 vP,vN; varying mat3 vR;
#ifdef EXTRA
attribute float aKind,aSway; varying float vK,vS;
#endif
void main(){ vUv=aUv;
  mat4 sm=getBoneMatrix(skinIndex.x)*skinWeight.x+getBoneMatrix(skinIndex.y)*skinWeight.y+getBoneMatrix(skinIndex.z)*skinWeight.z+getBoneMatrix(skinIndex.w)*skinWeight.w; sm=sm*bindMatrix;
  vec4 p=sm*vec4(position,1.); vR=mat3(sm);
  #ifdef EXTRA
    vK=aKind; vS=aSway; if(aKind<.5){ float h=aSway*aSway; vec3 root=(sm*vec4(position+vec3(0.,aSway*.35,0.),1.)).xyz; p.xyz=mix(p.xyz,vec3(root.x,root.y-length(root-p.xyz),root.z),h*.75); p.xyz-=uVel*h*.055; p.x+=sin(uTime*2.3+position.x*30.+aSway*4.)*.022*h; p.z+=cos(uTime*1.9+position.z*26.+aSway*5.)*.026*h; p.y+=length(uVel)*h*.014; }
  #endif
  vN=vR*normal; vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
const frag = common => common + `
uniform sampler2D uSkin,uNrm,uMix; uniform sampler2DArray uTex; uniform float uGlow,uTuck; varying vec2 vUv; varying vec3 vP,vN; varying mat3 vR;
#ifdef EXTRA
varying float vK,vS;
#endif
out vec4 oC;
vec3 lightAt(vec3 p,vec3 n){ vec3 a=ambient(p.xz), b=ambient(p.xz+n.xz*1.5+vec2(.001)); return b*(.62+.38*n.y)+a*.12; }
void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN); vec3 alb=vec3(.5); float rough=.6,ao=1.,thin=0.; vec3 em=vec3(0.);
  #ifdef EXTRA
    if(uTuck>.5&&vK>1.5) discard;
    if(!gl_FrontFacing&&vK<.5) N=-N;
    if(vK<.5){ alb=pow(texture(uTex,vec3(vUv,0.)).rgb,vec3(2.2)); vec4 n=texture(uNoise,vUv*1.7+vK); float tear=n.r*.55+n.g*.45; if(tear<vS*vS*.52-.04) discard; alb*=mix(1.,.25,smoothstep(.16,.0,tear-vS*vS*.52+.04))*(1.-.45*vS*n.b); if(!gl_FrontFacing) alb=alb*.4+vec3(.10,.085,.06); rough=.9; }
    else if(vK<1.5){ alb=mix(vec3(.38,.27,.12),vec3(.75,.68,.48),vUv.y); alb*=mix(.35,1.,vUv.y); rough=.25; }
    else if(vK<2.5){ float e=smoothstep(.0,.16,vUv.y)*smoothstep(1.,.84,vUv.y); alb=vec3(.7); em=vec3(1.,.93,.70)*uGlow*mix(1.5,11.,e); rough=.1; }
    else { alb=vec3(.22,.21,.2); rough=.35; }
  #else
    alb=pow(texture(uSkin,vUv).rgb,vec3(2.2)); vec3 m=texture(uMix,vUv).rgb; ao=m.r; rough=m.g; thin=m.b; N=normalize(vR*(texture(uNrm,vUv).rgb*2.-1.));
    em=vec3(1.,.86,.55)*uGlow*.28*exp(-dot((vP-uHeart)*vec3(1.,.8,1.),(vP-uHeart)*vec3(1.,.8,1.))*85.)*alb*5.;
  #endif
  vec3 E=lightAt(vP,N)*ao; vec3 h=uHeart-vP; float hd=dot(h,h); E+=vec3(1.,.9,.62)*uGlow*max(dot(N,normalize(h)),0.)*.035/(hd+.02)*ao;
  vec3 l; vec3 F=flashAt(vP,l); float nl=dot(N,l), d=max(nl,0.); vec3 sss=vec3(.9,.22,.12)*thin*(smoothstep(-.35,.45,nl)-d)*.8;
  vec3 col=alb*(E+F*(d+sss)*3.1416+bounce(vP,N)*ao)*.31831+em;
  float a2=max(rough*rough,.03); a2*=a2; vec3 H=normalize(V+l); float nh=max(dot(N,H),0.); float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.); col+=F*d*min(a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)),20.)*mix(.04,1.,fr)*.3;
  vec3 R=reflect(-V,N); col+=lightAt(vP,normalize(R+N))*fr*(1.-rough)*.35*ao; float top=max(R.y,0.); col+=ambient(vP.xz)*pow(top,mix(24.,5.,rough))*(1.-rough)*.14*ao;
  oC=finish(max(haze(col,vP),vec3(0.)),1.); }`;

export class Monster {
  dispose() { this.group.removeFromParent(); for (const o of this.group.children) if (o.isSkinnedMesh) { o.material.dispose(); o.skeleton.dispose(); } }
  static async load(url, U, SH, mk) {
    const get = async n => { const r = await fetch(new URL(n, url)); if (!r.ok) throw Error(n + ' ' + r.status); return r; };
    const tx = async n => { const b = await createImageBitmap(await (await get(n)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(b); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
    const [gz, skin, nrm, mx] = await Promise.all([get('monster.bin.gz').then(r => r.arrayBuffer()), tx('skin.webp'), tx('normal.webp'), tx('mix.webp')]);
    const m = new Uint8Array(gz, 0, 2), raw = m[0] === 31 && m[1] === 139 ? await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : gz;
    const n = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), a = (k, T) => new T(raw, 4 + n + h.off[k][0], h.off[k][1] / T.BYTES_PER_ELEMENT);
    return { h, a, U, SH, mk, tex: { uSkin: { value: skin }, uNrm: { value: nrm }, uMix: { value: mx } }, geo: null, make(eye) { const m = new Monster(this.h, this.a, this.U, this.SH, this.mk, this.tex, this); m.addEyes(eye); return m; } };
  }
  constructor(h, a, U, SH, mk, tex, kit) {
    this.group = new THREE.Group(); this.u = { ...tex, uGlow: { value: 1 }, uHeart: { value: new V3() }, uVel: { value: new V3() }, uSway: { value: 1 }, uTuck: { value: 0 } };
    const B = this.B = {}, list = this.bones = h.bones.map(b => { const o = new THREE.Bone(); o.name = b.n; o.rest = new V3(...b.h); return B[b.n] = o; }); h.bones.forEach((b, i) => { const o = list[i]; if (b.p < 0) { this.group.add(o); o.position.copy(o.rest); } else { list[b.p].add(o); o.position.copy(o.rest).sub(list[b.p].rest); } o.par = b.p < 0 ? null : list[b.p]; o.wq = new Qt(); o.wp = new V3().copy(o.rest); });
    this.group.updateMatrixWorld(true); const inv = list.map(o => new THREE.Matrix4().makeTranslation(-o.rest.x, -o.rest.y, -o.rest.z)); this.skel = new THREE.Skeleton(list, inv);
    const A = (T, k, s, nz) => new THREE.BufferAttribute(a(k, T), s, nz), com = SH.common.replace('uniform vec3 uAlb[16];', 'uniform vec3 uAlb[16]; uniform vec3 uHeart;');
    const [body, ex] = kit.geo ??= (() => { const body = new THREE.BufferGeometry(); body.setAttribute('position', A(Float32Array, 'pos', 3)); body.setAttribute('normal', A(Int8Array, 'nrm', 4, true)); body.setAttribute('aUv', A(Uint16Array, 'uv', 2, true)); body.setAttribute('skinIndex', A(Uint8Array, 'si', 4)); body.setAttribute('skinWeight', A(Uint8Array, 'sw', 4, true)); body.setIndex(A(Uint32Array, 'idx', 1));
    const xb = a('xbone', Uint8Array), si = new Uint8Array(xb.length * 4), sw = new Float32Array(xb.length * 4); xb.forEach((b, i) => { si[i * 4] = b; sw[i * 4] = 1; });
    const ex = new THREE.BufferGeometry(); ex.setAttribute('position', A(Float32Array, 'xpos', 3)); ex.setAttribute('normal', A(Int8Array, 'xnrm', 4, true)); ex.setAttribute('aUv', A(Float32Array, 'xuv', 2)); ex.setAttribute('aKind', A(Uint8Array, 'xkind', 1)); ex.setAttribute('aSway', A(Float32Array, 'xsway', 1)); ex.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); ex.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); ex.setIndex(A(Uint32Array, 'xidx', 1));
    return [body, ex]; })();
    const v = vert.replace(/attribute /g, 'in ').replace(/varying /g, 'out '), f = frag(com).replace(/varying /g, 'in '); for (const [g, d, side] of [[body, {}, THREE.FrontSide], [ex, { EXTRA: 1 }, THREE.DoubleSide]]) { const o = new THREE.SkinnedMesh(g, mk(v, f, d, { uniforms: this.u, side })); o.frustumCulled = false; this.group.add(o); o.bind(this.skel, new THREE.Matrix4()); }
    this.pos = new V3(); this.yaw = 0; this.vel = new V3(); this.speed = 0; this.phase = 0; this.t = 0; this.run = 0; this.scream = 0; this.screamT = -1; this.look = null; this.lookQ = new V3(0, 0, 1); this.ground = () => 0; this.on = {}; this.turn = 0;
    // limbs: thigh/shin/foot and arm/fore/hand as two-bone chains that plant on the floor
    const L = (a, b, c) => ({ a: B[a], b: B[b], c: B[c], l1: B[b].rest.distanceTo(B[a].rest), l2: B[c].rest.distanceTo(B[b].rest), at: new V3(), from: new V3(), tg: new V3(), sw: -1, q: new Qt(), wt: 0 });
    this.legs = [{ ...L('thighL', 'shinL', 'footL'), s: 1, off: 0 }, { ...L('thighR', 'shinR', 'footR'), s: -1, off: .53 }]; this.arms = [{ ...L('armL', 'foreL', 'handL'), s: 1, off: .62 }, { ...L('armR', 'foreR', 'handR'), s: -1, off: .12 }]; this.tw = { t: 0, a: new V3(), b: new V3(), n: 0 }; this.place(0, 0, 0); }
  place(x, z, yaw) { this.pos.set(x, this.ground(x, z), z); this.yaw = yaw; this.vel.set(0, 0, 0); this.speed = 0; for (const l of this.legs) { this.home(l, .16, 0, l.at); l.sw = -1; } for (const l of this.arms) { this.home(l, .24, .6, l.at); l.sw = -1; } }
  home(l, w, f, o) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = l.s * w; o.set(this.pos.x + c * x + s * f, 0, this.pos.z - s * x + c * f); o.y = this.ground(o.x, o.z, this.pos.y); return o; }
  roar() { if (this.screamT < 0) { this.screamT = 0; this.on.scream?.(); } }
  // world rotation for a bone, stored; local rotation derived from the parent
  set(o, q) { o.wq.copy(q); const p = o.par; o.quaternion.copy(p ? qi.copy(p.wq).invert().multiply(q) : q); }
  fk(o) { const p = o.par; if (p) o.wp.copy(o.rest).sub(p.rest).applyQuaternion(p.wq).add(p.wp); return o.wp; }
  rel(o, x, y, z) { eu.set(x, y, z, 'YXZ'); o.quaternion.setFromEuler(eu); o.wq.copy(o.par.wq).multiply(o.quaternion); this.fk(o); }
  aim(o, child, to, pole) { // point the rest bone direction at `to`, twisting towards `pole`
    r1.copy(child.rest).sub(o.rest).normalize(); basis(r1, o.restPole ??= new V3(0, 0, o.name.startsWith('arm') || o.name.startsWith('fore') ? -1 : 1), q1); d1.copy(to).sub(o.wp).normalize(); basis(d1, pole, q2); this.set(o, q2.multiply(q1.invert())); this.fk(child); }
  ik(l, target, pole) { const S = this.fk(l.a), d = tv.copy(target).sub(S); let D = d.length(); const m = (l.l1 + l.l2) * .998; if (D > m) { d.multiplyScalar(m / D); D = m; } D = Math.max(D, Math.abs(l.l1 - l.l2) + .02); d.normalize(); const c = cl((l.l1 * l.l1 + D * D - l.l2 * l.l2) / (2 * l.l1 * D), -1, 1), s = Math.sqrt(1 - c * c); pv.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); mid.copy(S).addScaledVector(d, c * l.l1).addScaledVector(pv, s * l.l1); end.copy(S).addScaledVector(d, D); this.aim(l.a, l.b, mid, pv); this.aim(l.b, l.c, end, pv); }
  // leaning out from behind a wall, or hanging upside down from a doorway. pk: { type, p, o, h, k, kt }
  peek(dt) { const K = this.pk, B = this.B, t = this.t, k = K.k += Math.max(-dt * 4.5, Math.min(dt * (K.type ? .75 : .9), K.kt - K.k)), kh = ss(0, .5, k), kf = ss(.25, 1, k), top = K.type === 1, sway = Math.sin(t * .9) * .012 + Math.sin(t * 7.3) * .002, fl = K.p.y; const O = K.o, Hd = K.h;
    if (top) { this.yaw = Math.atan2(O.x, O.z); tgt.set(K.p.x - O.x * .10, mix(fl + .42, fl - .27, kf) + sway, K.p.z - O.z * .10); gp.set(K.p.x, fl - 1.5, K.p.z); } else { this.yaw = Math.atan2(-Hd.x, -Hd.z); tgt.set(K.p.x + O.x * mix(-.42, .16, kf) + Hd.x * .22, fl + mix(1.72, 1.6, kf) + sway, K.p.z + O.z * mix(-.42, .16, kf) + Hd.z * .22); gp.set(K.p.x - O.x * .5 + Hd.x * .46, fl, K.p.z - O.z * .5 + Hd.z * .46); }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), dir = (v, o) => o.set(cy * v.x - sy * v.z, v.y, sy * v.x + cy * v.z), loc = (w, o) => dir(tv.copy(w).sub(gp), o); qy.setFromAxisAngle(UP, this.yaw); const ol = dir(O, new V3()), side = Math.sign(ol.x) || 1; loc(tgt, hg);
    // face whoever it is watching, crown tipped out into the open (or straight down)
    loc(this.look || gp, fd).sub(hg).normalize(); fd.y = cl(fd.y, -.6, .6); if (fd.z < .15) fd.z = .15; fd.normalize(); const w = Math.sin(t * .55) * .09 * kf; if (top) ux.set(w, -1, 0); else ux.set(side * Math.sin(1.32 * kf + Math.sin(t * .55) * .08), Math.cos(1.32 * kf), 0); ax.crossVectors(ux, fd).normalize(); ux.crossVectors(fd, ax); hq2.setFromRotationMatrix(mat.makeBasis(ax, ux, fd));
    const H = B.hips; H.position.set(0, 0, 0); H.wp.set(0, 0, 0); if (top) eu.set(.12, 0, Math.PI, 'YXZ'); else eu.set(.10, 0, -side * .30 * kf, 'YXZ'); H.quaternion.setFromEuler(eu); H.wq.copy(H.quaternion); const b = top ? 0 : -side * .27 * kf; this.rel(B.spine1, .08, 0, b); this.rel(B.spine2, .10, 0, b); this.rel(B.chest, .10 + Math.sin(t * 1.3) * .015, 0, b * .8); this.fk(B.neck); this.set(B.neck, qd.copy(B.chest.wq).slerp(hq2, .5)); this.fk(B.head); this.set(B.head, hq2); H.position.copy(hg).sub(B.head.wp); H.wp.copy(H.position); for (const o of [B.spine1, B.spine2, B.chest, B.neck, B.head]) this.fk(o); this.rel(B.jaw, -.12 + .06 * Math.sin(t * .7), 0, 0);
    for (const l of this.legs) { this.fk(l.a); if (top) foot.copy(l.a.wp).add(tv.set(l.s * .1, .75, -.25)); else foot.set(l.s * .15 - side * .20, .13, l.s * side > 0 ? .02 : -.10); pole.set(l.s * .7, .1, top ? -1 : .6); this.ik(l, foot, pole); this.set(l.c, qa.identity()); this.rel(B['toe' + (l.s > 0 ? 'L' : 'R')], 0, 0, 0); }
    for (const l of this.arms) { const s = l.s, n = s > 0 ? 'L' : 'R'; this.rel(B['clav' + n], 0, 0, 0); this.fk(l.a); const tap = (Math.sin(t * .8 + s) > .82 ? Math.max(0, Math.sin(t * 11)) : 0) * .22;
      if (top) { hang.set(s * .27, fl - gp.y + mix(.35, -.02, kh), mix(-.25, .13, kh)); foot.copy(hang); pole.set(s, .5, -1.2); this.ik(l, foot, pole); eu.set(-.25, s * .5, s * .1, 'YXZ'); this.set(l.c, qa.setFromEuler(eu)); }
      else { const hi = s * side > 0; tv.set(K.p.x + O.x * mix(-.16, .055, kh) + Hd.x * mix(.22, .07, kh), fl + (hi ? 2.02 : 1.17) + sway * .5, K.p.z + O.z * mix(-.16, .055, kh) + Hd.z * mix(.22, .07, kh)); loc(foot.copy(tv), hang); pole.set(-side * mix(1.2, .3, kh), hi ? -.4 : -1, -.8); this.ik(l, hang, pole); dir(Hd, ay); dir(O, ax); if (s < 0) ax.negate(); az.crossVectors(ax, ay); this.set(l.c, qa.setFromRotationMatrix(mat.makeBasis(ax, ay, az))); eu.set(hi ? .30 : -.30, 0, 0); l.c.wq.multiply(qc.setFromEuler(eu)); this.set(l.c, qa.copy(l.c.wq)); }
      for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const o = B[(f < 3 ? 'f' + f : 'th') + j + n], c = top ? .32 : .05 + (j ? .12 : 0) + (f === 1 ? tap : 0); f < 3 ? this.rel(o, -(f - 1) * (j ? 0 : .30), 0, -s * c) : this.rel(o, .25, 0, s * .1); } }
    this.group.position.copy(gp); this.group.quaternion.copy(qy); this.group.updateMatrixWorld(true); this.u.uGlow.value = .05; this.u.uHeart.value.set(0, -50, 0); this.u.uVel.value.set(0, 0, 0); this.scream = 0; this.pupils(dt, 1); B.head.getWorldPosition(this.headAt ??= new V3()); }
  // it has somebody by the hips: lift them to its own eye level, look, bite, and pull. kill: { t, part }
  seize(dt) { const K = this.kill, B = this.B, t = this.t, T = K.t, lift = ss(.5, 1.5, T), drop = ss(3.95, 4.3, T), open = ss(1.25, 1.8, T), snap = ss(1.98, 2.10, T), chew = T > 2.1 && T < 2.6 ? Math.sin((T - 2.1) * 26) * .10 : 0, tear = ss(2.55, 3.5, T), in_ = snap * (1 - tear), hy = mix(.97, 1.50, lift) * (1 - drop) + .3 * drop, shake = in_ * Math.sin(T * 31) * .035;
    const sz = this.group.scale.x || 1, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), out = (x, y, z, o) => o.set(this.pos.x + (cy * x + sy * z) * sz, this.pos.y + y * sz, this.pos.z + (cy * z - sy * x) * sz); out(shake, hy, mix(.72, .60, ss(0, .45, T)), K.hip ??= new V3()); K.yaw = this.yaw + Math.PI; K.drop = drop; K.lift = lift;
    const at = [[.10, .53, .47], [-.02, .62, .44], [.25, .36, .52], [.03, .16, .46]][K.part]; tgt.set(0, 1.70 + lift * .42, .10 - .06 * tear + (1 - open) * .04); fd.set(at[0], hy + at[1], at[2]); hg.copy(tgt).lerp(fd, in_); hg.x += shake; const roll = mix(Math.sin(t * .8) * .12 + .18 * open * (1 - snap), .55, in_), pit = mix(.10, .28, in_) - tear * (1 - drop) * .30; eu.set(pit, 0, roll, 'YXZ'); hq2.setFromEuler(eu);
    const H = B.hips; H.position.set(0, 0, 0); H.wp.set(0, 0, 0); const ln = mix(.10, .24, in_) - tear * .10; eu.set(ln, 0, shake, 'YXZ'); H.quaternion.setFromEuler(eu); H.wq.copy(H.quaternion); this.rel(B.spine1, ln, 0, 0); this.rel(B.spine2, ln, shake, 0); this.rel(B.chest, ln + Math.sin(t * 2.4) * .02, 0, 0); this.fk(B.neck); this.set(B.neck, qd.copy(B.chest.wq).slerp(hq2, .5)); this.fk(B.head); this.set(B.head, hq2); H.position.copy(hg).sub(B.head.wp); H.wp.copy(H.position); for (const o of [B.spine1, B.spine2, B.chest, B.neck, B.head]) this.fk(o);
    this.rel(B.jaw, -.2 + .95 * open * (1 - snap * .72) + chew + .12 * tear, 0, 0);
    for (const l of this.legs) { this.fk(l.a); foot.set(l.s * .24, .13, l.s > 0 ? .12 : -.16); pole.set(l.s * .5, .1, 1); this.ik(l, foot, pole); this.set(l.c, qa.identity()); this.rel(B['toe' + (l.s > 0 ? 'L' : 'R')], 0, 0, 0); }
    const re = ss(0, .42, T) * (1 - drop); for (const l of this.arms) { const s = l.s, n = s > 0 ? 'L' : 'R'; this.rel(B['clav' + n], 0, 0, s * .1 * lift); this.fk(l.a); hang.set(s * mix(.42, .185, re), mix(1.0, hy + .02, re), mix(.25, .44, re)); pole.set(s, -.2, -.35); this.ik(l, hang, pole); eu.set(mix(-.4, -1.42, re), 0, s * -.12, 'YXZ'); this.set(l.c, qa.setFromEuler(eu)); for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const o = B[(f < 3 ? 'f' + f : 'th') + j + n], c = mix(.05, .42, re); f < 3 ? this.rel(o, -(f - 1) * (j ? 0 : .16), 0, -s * c) : this.rel(o, .5 * re, 0, s * .25 * re); } }
    this.group.position.copy(this.pos); this.group.quaternion.setFromAxisAngle(UP, this.yaw); this.group.updateMatrixWorld(true); this.u.uGlow.value = .5 + .5 * open + (T > 2 && T < 2.4 ? Math.sin(t * 60) * .4 : 0); this.u.uHeart.value.set(.01, 1.80, .045).sub(B.chest.rest).applyMatrix4(B.chest.matrixWorld); this.u.uVel.value.set(0, 0, 0); this.pupils(dt, 1); B.head.getWorldPosition(this.headAt ??= new V3()); (K.mouth ??= new V3()).set(0, -.045, .115).applyMatrix4(B.head.matrixWorld); if (T > 1.2 && !K.cry) { K.cry = true; this.on.scream?.(); } }
  // two pale points in the sockets, only while it is hunting quietly
  pupils(dt, on) { if (!this.eyes) return; this.eyeK = (this.eyeK || 0) + (on - (this.eyeK || 0)) * Math.min(1, dt * 5); const bl = Math.sin(this.t * .7) > .985 ? .1 : 1; for (const e of this.eyes) { e.visible = this.eyeK > .03; e.scale.set(1, bl, 1).multiplyScalar(Math.max(.01, this.eyeK)); } }
  addEyes(mk) { const P = this.group.children.find(o => o.isSkinnedMesh).geometry.attributes.position, h = this.B.head; this.eyes = [-1, 1].map(s => { let z = eyeZ[s] ?? -9; const x = s * .037, y = h.rest.y + .10; if (z < -8) { for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i) - x, P.getY(i) - y) < .014) z = Math.max(z, P.getZ(i)); eyeZ[s] = z; } const o = new THREE.Mesh(new THREE.SphereGeometry(.0105, 14, 10), mk); o.position.set(x, .10, (z > -8 ? z : .09) + .002 - h.rest.z); o.visible = false; h.add(o); return o; }); }
  update(dt, t) {
    this.u.uTuck.value = this.pk ? 1 : 0; if (this.wasTop && !this.pk) this.drop = 1; this.wasTop = this.pk?.type === 1; this.drop = Math.max(0, (this.drop || 0) - dt * 2.6); const shown = !(this.pk && this.pk.type && this.pk.k < .05 && !this.pk.kt); if (shown !== this.shown) { this.shown = shown; for (const o of this.group.children) if (o.isSkinnedMesh) o.visible = shown; }
    if (this.big && Math.abs(this.big - this.group.scale.x) > .001) this.group.scale.setScalar(this.big); if (this.kill) { this.t += dt; this.seize(dt); return; } if (this.pk) { this.t += dt; this.peek(dt); return; } this.sneakK = (this.sneakK || 0) + ((this.sneak || 0) - (this.sneakK || 0)) * Math.min(1, dt * 3); this.pupils(dt, this.sneakK > .3 ? 1 : 0); const sn = this.sneakK;
    this.t += dt; t = this.t; const B = this.B, v = this.speed, run = this.run += (ss(2.4, 3.6, v) - this.run) * (1 - Math.exp(-dt * 5)), wk = ss(.05, .5, v), idle = 1 - wk;
    if (this.screamT >= 0) { this.screamT += dt; if (this.screamT > 2.3) this.screamT = -1; } const sc = this.screamT < 0 ? 0 : ss(0, .28, this.screamT) * ss(2.3, 1.75, this.screamT); this.scream = sc;
    const freq = mix(mix(.55, .62 + v * .16, wk), 1.15 + v * .16, run); this.phase += dt * freq * (wk > .02 ? 1 : 0); const ph = this.phase;
    // body-space axes
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), yawQ = qy.setFromAxisAngle(UP, this.yaw), loc = (w, o) => { const x = w.x - this.pos.x, z = w.z - this.pos.z; return o.set(cy * x - sy * z, w.y - this.pos.y, sy * x + cy * z); };
    // stepping: a planted limb never slides; it lifts when its turn comes or when it is left too far behind
    const stepLimb = (l, duty, w, f, lift, arm) => {
      const p = ((ph + l.off) % 1 + 1) % 1, sd = 1 - duty, lead = v * duty / freq * .5; let start = false, h = this.home(l, w, f, hv); const far = Math.hypot(l.at.x - h.x, l.at.z - h.z);
      if (l.sw < 0) { if (wk > .15 ? p < sd && !l.done : far > .30 && !this.busy) start = true; if (p >= sd) l.done = false; if (start) { l.sw = 0; l.done = true; l.from.copy(l.at); this.busy = l; } }
      if (l.sw >= 0) { const T = wk > .15 ? sd / freq : .42; l.sw += dt / T; h.x += this.vel.x * (T * Math.max(0, 1 - l.sw)) + sy * lead; h.z += this.vel.z * (T * Math.max(0, 1 - l.sw)) + cy * lead; l.tg.copy(h); const e = ss(0, 1, l.sw); l.at.lerpVectors(l.from, l.tg, e); l.at.y = mix(l.from.y, this.ground(l.tg.x, l.tg.z, this.pos.y), e) + Math.sin(Math.PI * cl(l.sw)) * lift; if (l.sw >= 1) { l.sw = -1; l.at.y = this.ground(l.at.x, l.at.z, this.pos.y); if (this.busy === l) this.busy = null; this.on.step?.(l.at, arm ? .55 : 1, run, v); } } };
    stepLimb(this.legs[0], mix(.62, .40, run), .15, mix(0, -.38, run), mix(.13, .20, run)); stepLimb(this.legs[1], mix(.70, .40, run), .15, mix(0, -.38, run), mix(.045, .20, run));
    if (run > .12) for (const l of this.arms) stepLimb(l, .42, .27, .62, .26, true); else for (const l of this.arms) this.home(l, .27, .62, l.at);
    // hips and spine
    const c2 = Math.cos(ph * TAU * 2), s1 = Math.sin(ph * TAU), br = Math.sin(t * 1.25), gal = Math.sin(ph * TAU + .6);
    const hy = mix(1.17 - .035 * idle + .028 * c2 * wk + br * .006, .92 + gal * .075, run) + sc * .07 * (1 - run) - sn * .20 * (1 - run); const H = B.hips; H.position.set((s1 * .035 * wk + Math.sin(t * .37) * .025 * idle) * (1 - run), hy, mix(-.05, -.20, run)); H.wp.copy(H.position);
    eu.set(mix(.16 + .05 * wk, 1.02 + gal * .16, run) - sc * .16, s1 * .10 * wk * (1 - run), s1 * .05 * wk * (1 - run) + Math.sin(t * .37) * .03 * idle, 'YXZ'); H.quaternion.setFromEuler(eu); H.wq.copy(H.quaternion);
    // nervous twitches while it stands
    const T = this.tw; T.t -= dt; if (T.t < 0) { T.n = Math.random(); T.t = T.n < .45 ? .05 + Math.random() * .09 : .5 + Math.random() * 2.6; T.b.set((Math.random() - .5) * .5, (Math.random() - .5) * 1.1, (Math.random() - .5) * 1.3).multiplyScalar(mix(1, .45, wk) * (1 - run * .7)); } T.a.lerp(T.b, 1 - Math.exp(-dt * 26));
    const hun = sn * .16 * (1 - run) + mix(.20 + .05 * br * idle, -.06 - gal * .13, run), shk = sc * Math.sin(t * 57) * .035;
    this.rel(B.spine1, hun * .7 - sc * .22, -s1 * .07 * wk, -s1 * .03 * wk + T.a.z * .05); this.rel(B.spine2, hun - sc * .28, -s1 * .08 * wk + T.a.y * .05, T.a.z * .06); this.rel(B.chest, hun * 1.15 + br * .022 * idle - sc * .30, -s1 * .07 * wk + shk, T.a.z * .05 - s1 * .03 * wk);
    // head: hangs, then snaps towards whatever it is watching
    if (this.look) { loc(this.look, tv).sub(this.fk(B.neck)).normalize(); const lim = cl(tv.z, -.2, 1); if (lim > -.15) this.lookQ.lerp(tv, 1 - Math.exp(-dt * mix(3.2, 9, run))); else this.lookQ.lerp(Z, .05); } else this.lookQ.lerp(tv.set(Math.sin(t * .31) * .5, -.12, 1).normalize(), 1 - Math.exp(-dt * 1.6)); this.lookQ.normalize();
    qa.setFromUnitVectors(Z, this.lookQ); qb.copy(qa).slerp(qI, .45); const N = B.neck, He = B.head; this.fk(N); eu.set(mix(.42, -.15, run) - sc * .35, T.a.y * .18, T.a.z * .16); qc.setFromEuler(eu); N.wq.copy(B.chest.wq).slerp(qb, .55).multiply(qc); this.set(N, qd.copy(N.wq)); this.fk(He);
    eu.set(-.06 + T.a.x * .3 + shk * 2 - sc * .22 + run * .05, T.a.y * .3, T.a.z * .5 + Math.sin(t * .23) * .16 * idle); qc.setFromEuler(eu); qd.copy(qa).multiply(qc); this.set(He, qd);
    this.rel(B.jaw, -.20 + .10 * br * idle + .10 * Math.abs(T.a.x) + run * (.18 + .12 * gal) + sc * .55 + shk * 3, 0, sc * Math.sin(t * 41) * .05);
    // legs
    for (const l of this.legs) { loc(l.at, foot); const toe = l.sw < 0 ? 0 : Math.sin(Math.PI * cl(l.sw)) * mix(.55, .9, run); foot.y += .13 + toe * .06; foot.z -= .045 + toe * .04; const push = l.sw < 0 ? ss(.12, .55, this.pos && -(foot.z - H.position.z)) * .7 : 0; foot.y += push * .07; pole.set(l.s * mix(.30, .55, run), .15, 1); this.ik(l, foot, pole); eu.set(toe + push, l.s * .12, 0, 'YXZ'); this.set(l.c, qa.setFromEuler(eu)); const toeB = B['toe' + (l.s > 0 ? 'L' : 'R')]; this.fk(toeB); eu.set(-push * .9 + toe * .3, l.s * .12, 0, 'YXZ'); this.set(toeB, qa.setFromEuler(eu)); }
    // arms: dangle and lag when upright, become front legs at a run, open wide in a scream
    for (const l of this.arms) { const s = l.s, n = s > 0 ? 'L' : 'R'; this.rel(B['clav' + n], 0, 0, s * (mix(-.10, .05, run) + sc * .22 + T.a.z * .05)); const S = this.fk(l.a); const sw = Math.sin(ph * TAU + (s > 0 ? Math.PI : 0) - .5) * wk;
      hang.set(S.x + s * (.13 + .02 * br), S.y - .99 + (s < 0 ? .05 : 0), S.z + .10 + sw * .26 + T.a.x * .05); hang.x += T.a.y * .06; rec.set(s * .80, 1.52 + Math.sin(t * 31 + s) * .02, S.z + .42); hang.lerp(rec, sc * (1 - run)); loc(l.at, foot); foot.y += .30; foot.z -= .05; hang.lerp(foot, ss(.12, .7, run)); pole.set(s * .55, mix(.1, .75, run), -1); this.ik(l, hang, pole);
      const lift = l.sw >= 0 ? Math.sin(Math.PI * cl(l.sw)) : 0; qa.copy(l.b.wq); eu.set(mix(-.15, -.75 + lift * 1.1, run) - sc * .9, s * .2, s * (mix(-.10, 0, run) - sc * .3), 'YXZ'); qa.multiply(qc.setFromEuler(eu)); if (run > .01) { eu.set(-.35 + lift * 1.2, 0, 0, 'YXZ'); qa.slerp(qc.setFromEuler(eu), run); } this.set(l.c, qa);
      for (let f = 0; f < 4; f++) for (let k = 0; k < 3; k++) { const b = B[(f < 3 ? 'f' + f : 'th') + k + n], fl = Math.sin(t * (1.1 + f * .27) + f * 1.7 + s) * .5 + .5, tap = Math.max(0, Math.sin(t * 9 - f * .9)) * (T.n < .45 ? .4 : 0) * idle, cur = mix(.12 + .30 * fl + tap, -.18 + lift * .5, run) * (1 - sc) - sc * (k ? -.32 : .42); f < 3 ? this.rel(b, -(f - 1) * (.06 + .16 * sc) * (k ? 0 : 1), 0, -s * cur) : this.rel(b, cur * .8, 0, s * cur * .3); } }
    this.group.position.copy(this.pos); this.group.position.y += this.drop * this.drop * 1.1; this.group.quaternion.copy(yawQ); this.group.updateMatrixWorld(true);
    // its tubes: a failing ballast, blazing when it screams
    const fz = Math.sin(t * 43) * Math.sin(t * 17.3) + Math.sin(t * 7.1) * .6, g = (fz > .72 ? .12 : .75 + .25 * Math.sin(t * 120)) * (Math.sin(t * .9) > -.75 ? 1 : .25); this.u.uGlow.value = mix(g, 1.6 + Math.sin(t * 90) * .5, Math.max(sc, run * .45)) * (1 - sn * .8); this.u.uHeart.value.copy(B.chest.rest).add(tv.set(.01, .02, .09)); this.u.uHeart.value.set(.01, 1.80, .045).sub(B.chest.rest).applyMatrix4(B.chest.matrixWorld); this.u.uVel.value.lerp(this.vel, 1 - Math.exp(-dt * 6)); B.head.getWorldPosition(this.headAt ??= new V3());
  }
}
const eyeZ = {}, tgt = new V3(), gp = new V3(), hg = new V3(), fd = new V3(), ux = new V3(), ax = new V3(), ay = new V3(), az = new V3(), hq2 = new Qt(), qi = new Qt(), qy = new Qt(), qa = new Qt(), qb = new Qt(), qc = new Qt(), qd = new Qt(), qI = new Qt(), q1 = new Qt(), q2 = new Qt(), eu = new THREE.Euler(), r1 = new V3(), d1 = new V3(), tv = new V3(), pv = new V3(), mid = new V3(), end = new V3(), hv = new V3(), foot = new V3(), pole = new V3(), hang = new V3(), rec = new V3(), bx = new V3(), bz = new V3(), mat = new THREE.Matrix4();
function basis(dir, pole, q) { bx.crossVectors(dir, pole); if (bx.lengthSq() < 1e-6) bx.set(1, 0, 0); bx.normalize(); bz.crossVectors(bx, dir); mat.makeBasis(bx, dir, bz); return q.setFromRotationMatrix(mat); }
