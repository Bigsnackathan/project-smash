// The owner's menu. The name that unlocks it is never stored here, only a fingerprint of it, and hosts check that before obeying.
const MARK = '7d021c57ed10df9e407bdd6e431d52d61fbad56c5c457054cd5f8be96a3b5aea';
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
// is this typed name the key? gives back { key, name } or null
export async function unlock(raw) { if (!raw || !raw.startsWith('/*') || !crypto.subtle) return null; const key = await sha('sofa-so-good:' + raw.trim()); return await sha(key) === MARK ? { key, name: raw.trim().slice(2) } : null; }
export const genuine = async key => typeof key === 'string' && key.length === 64 && await sha(key) === MARK;
const num = (v, a, b, d) => Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d;
export const ENV0 = { light: 1, hue: [1, 1, 1], fog: 1, grav: 1, flick: 0 };
// ops run on the host. ctx: { game, party, env(e), power(v), doTo(id, what) }
export function perform(m, from, ctx) { const g = ctx.game, h = g.hunters.find(q => q.id === m.h), all = m.h === 'all' ? g.hunters : h ? [h] : [], who = g.players.find(q => q.id === (m.p === g.myId ? -1 : m.p)), each = m.p === 'all' ? g.players : who ? [who] : [], me = g.players.find(q => q.id === from);
  switch (m.op) {
    case 'add': g.want = Math.min(6, g.hunters.length + 1); if (Number.isFinite(m.x)) g.add(m.x, m.z); else { const q = g.add(); if (q) q.tm = .1; } break;
    case 'del': for (const q of [...all]) g.remove(q); g.want = g.hunters.length; break;
    case 'roar': for (const q of all) q.m.roar(); break;
    case 'silent': for (const q of all) q.silent = !!m.v; break;
    case 'freeze': for (const q of all) q.frozen = !!m.v; break;
    case 'size': for (const q of all) q.size = num(m.v, .4, 2.5, 1); break;
    case 'pace': for (const q of all) q.pace = num(m.v, .3, 3, 1); break;
    case 'fierce': g.fierce = !!m.v; break;
    case 'here': if (me) for (const q of all) { const a = Math.random() * 6.28; q.L.hold(me.eye.x, me.eye.z, -1); q.flood(me.eye.x, me.eye.z); let b = null, bd = 1e9; for (let i = 0; i < 57600; i++) if (q.field[i] < 24 && q.field[i] > 6) { const s = Math.abs(q.field[i] - 9) + Math.random(); if (s < bd) { bd = s; b = i; } } if (b !== null) q.spawn(q.X(b), q.Z(b)); } break;
    case 'goto': for (const q of all) { if (Number.isFinite(m.x)) { q.order = { k: 'go', at: [m.x, m.z] }; q.state = 'roam'; q.m.pk = null; } } break;
    case 'hunt': if (who) for (const q of all) { q.order = { id: who.id }; if (q.state !== 'wait' && q.state !== 'kill') { q.tid = who.id; q.m.pk = null; if (m.v === 'stalk') { q.hold(q.m.pos.x, q.m.pos.z); if (!q.stalk.begin(who)) q.state = 'roam'; } else { q.state = 'spot'; q.tm = .8; q.m.roar(); } } } break;
    case 'wear': if (h) { for (const q of g.hunters) if (q.by === from) q.by = null; if (h.state === 'wait' || h.state === 'off') h.spawn(); h.by = from; } break;
    case 'shed': for (const q of g.hunters) if (q.by === from) { q.by = null; q.state = 'roam'; q.goal = null; } break;
    case 'bring': if (me) for (const q of each) if (q.id !== from) ctx.doTo(q.id, { a: 'tp', x: me.eye.x, y: me.eye.y, z: me.eye.z }); break;
    case 'send': for (const q of each) ctx.doTo(q.id, { a: 'tp', x: num(m.x, -5e4, 5e4, 0), y: num(m.y, -9, 30, 1.6), z: num(m.z, -5e4, 5e4, 0) }); break;
    case 'nowhere': for (const q of each) if (!q.dead) { ctx.doTo(q.id, { a: 'die', w: 'The owner sent you away' }); g.mark(q, 2.5); } break;
    case 'back': for (const q of each) ctx.doTo(q.id, { a: 'back' }); break;
    case 'hold': for (const q of each) if (q.id !== from) ctx.doTo(q.id, { a: 'hold', v: !!m.v }); break;
    case 'eat': if (who && !who.dead) { const q = g.nearest(who.eye) || g.add(); if (q) { const a = Math.random() * 6.28; q.spawn(who.eye.x, who.eye.z); q.m.pos.set(who.eye.x - Math.sin(a) * .6, who.eye.y - 1.66, who.eye.z - Math.cos(a) * .6); q.grab(who); } } break;
    case 'kick': if (who && who.id !== -1 && who.id !== from) { ctx.party.net.to(who.id, { t: 'out' }); setTimeout(() => ctx.party.net.drop(who.id), 300); } break;
    case 'copy': for (const q of each) g.copy({ slot: q.slot ?? 0, name: q.name, x: (me || q).eye.x + 1.4, z: (me || q).eye.z + .4, h: g.habits.get(q.id)?.r }); break;
    case 'uncopy': for (const c of g.copies.values()) c.state = 'sink'; break;
    case 'env': ctx.env({ light: num(m.e?.light, 0, 3, 1), hue: (Array.isArray(m.e?.hue) ? m.e.hue : [1, 1, 1]).slice(0, 3).map(v => num(v, 0, 3, 1)), fog: num(m.e?.fog, 0, 8, 1), grav: num(m.e?.grav, .1, 3, 1), flick: m.e?.flick ? 1 : 0 }); break;
    case 'power': ctx.power(!!m.v); break;
    case 'fuses': if (g.on && !g.won) for (const i of g.items) if (!i.taken) g.take(i); break;
    case 'gate': if (g.on && !g.won) { while (g.got < 5) g.take(g.items.find(i => !i.taken)); while (g.placed < 5) g.slots[g.placed++].visible = true; g.gateOpen = true; g.sound.grind(); } break;
    case 'stop': g.stop(); break;
    case 'say': g.say(String(m.a || '').slice(0, 40), String(m.b || '').slice(0, 80), 6); ctx.party.net.cast({ t: 'say', a: String(m.a || '').slice(0, 40), b: String(m.b || '').slice(0, 80), s: 6, f: 1 }); break; } }
