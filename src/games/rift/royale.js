// Royale: drop onto the island, find guns, stay inside the storm, be the last one standing.
// Loot, the ship's path and every storm circle come from one seed, so all players agree without talking about it.
import * as THREE from 'three';
import { WEAPONS } from './data.js';
import { snd } from './fx.js';
import * as R3 from './rig3d.js';
import { doAction, stopAction } from './chars.js';

export const RAR = [['Common', '#aeb6c2', 1], ['Uncommon', '#5fd35a', 1.05], ['Rare', '#3fa2ff', 1.1], ['Epic', '#b768ff', 1.16], ['Legendary', '#ffb02e', 1.22]];
export const HEAL = { mini: { name: 'Mini Shield', t: 1.7, sh: 25, cap: 50, max: 6, c: '#4fc3ff' }, big: { name: 'Shield Jug', t: 3.2, sh: 50, cap: 100, max: 2, c: '#2f7dff' }, med: { name: 'Medkit', t: 4.2, hp: 100, max: 3, c: '#ff5d6c' } };
const STORM = [[150, 0, 0, 0], [84, 55, 38, 1], [50, 32, 30, 2], [24, 26, 26, 4], [9, 20, 22, 7], [0, 12, 22, 10]];      // radius, wait, shrink time, damage a second
const POOL = [['pistol', 3, 0, 1], ['smg', 4, 0, 4], ['shotgun', 4, 0, 4], ['rifle', 4, 0, 4], ['burst', 3, 0, 3], ['hornet', 2, 0, 2], ['revolver', 2, 1, 4], ['dmr', 2, 1, 4], ['lmg', 2, 2, 4], ['sniper', 1.6, 2, 4]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), pick = l => l[(Math.random() * l.length) | 0];
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rarity = (r, o) => { let v = r(), i = 0; while (i < 4 && (v -= o[i]) > 0) i++; return i; };
const rollGun = (r, o) => { const q = rarity(r, o), l = POOL.filter(p => q >= p[2] && q <= p[3]); let v = r() * l.reduce((s, p) => s + p[1], 0); for (const p of l) if ((v -= p[1]) <= 0) return { k: 'gun', w: p[0], r: q }; return { k: 'gun', w: 'rifle', r: q }; };
const FLOOR = [0.44, 0.31, 0.17, 0.07, 0.01], BOX = [0, 0.4, 0.33, 0.2, 0.07];

// what one player carries: three guns, melee in slot 4, and stacks of healing items
class Inv {
  constructor(a) { this.a = a; this.guns = [null, null, null]; this.mini = this.big = this.med = 0; this.net = null; this.netR = 0; }
  has(s) { return s === 4 || (s >= 1 && s <= 3 && !!this.guns[s - 1]); }
  gun(a) { if (this.net !== null) return WEAPONS[this.net] || WEAPONS.hammer; return WEAPONS[this.guns[a.slot - 1]?.w] || WEAPONS.hammer; }
  rar(a) { return this.net !== null ? this.netR : this.guns[a.slot - 1]?.r || 0; }
  apply() { const a = this.a; a.dmgK = RAR[this.rar(a)][2]; }
}

export class Royale {
  constructor(m, cb = {}, seed = 0) {
    Object.assign(this, { m, cb, phase: 'ship', t: 0, clock: 0, stage: 0, items: new Map(), open: new Set(), done: false, nofill: true, cdK: 1.6, sight: 85, spec: 0, lootT: 0, places: 0, quiet: 0 }); m.rules = this; m.limit = 0; this.chests = m.world.def.chests; this.vis = new LootView(m.scene, this); this.start(seed || (Math.random() * 1e9) | 0);
    for (const a of m.actors) this.seat(a);
  }
  start(seed) {
    this.seed = seed; const r = rng(seed), ang = r() * 6.28318; this.ship = { a: ang, o: (r() - 0.5) * 70 }; this.items.clear(); this.open.clear();
    this.rings = [{ x: 0, z: 0, r: STORM[0][0] }]; for (let i = 1; i < STORM.length; i++) { const p = this.rings[i - 1], R = STORM[i][0], room = Math.max(0, p.r - R) * (i === 1 ? 0.55 : 0.9), q = r() * 6.28318, d = Math.sqrt(r()) * room; let x = p.x + Math.cos(q) * d, z = p.z + Math.sin(q) * d; for (let k = 0; k < 9 && this.m.world.hf.at(x, z) < 1.2; k++) { x *= 0.8; z *= 0.8; } this.rings.push({ x, z, r: R }); }
    this.m.world.def.loot.forEach((p, i) => { const u = r(); if (u < 0.10) return; const it = u < 0.62 ? rollGun(r, FLOOR) : u < 0.80 ? { k: 'mini', n: 3 } : u < 0.9 ? { k: 'med', n: 1 } : { k: 'big', n: 1 }; this.items.set('f' + i, { id: 'f' + i, p, ...it }); }); this.vis.reset();
  }
  dispose() { this.vis.dispose(); }
  seat(a) {
    a.inv = new Inv(a); a.slot = 4; a.dmgK = 1; a.hp = 100; a.shield = 0; a.place = 0; a.use = null; a.glider = null; const mv = a.mover; mv.fly = 0; a.med = 0;
    if (this.clock < 26 && this.phase === 'ship') { a.aboard = true; a.dead = false; } else if (this.clock < 80 && this.m.owns(a)) { a.aboard = false; const R = this.ring(), q = Math.random() * 6.28, d = Math.random() * R.r * 0.6; mv.p = [R.x + Math.cos(q) * d, 92, R.z + Math.sin(q) * d]; mv.v = [0, -10, 0]; mv.fly = 1; a.dead = false; } else { a.aboard = false; if (this.m.owns(a)) a.dead = true; }
    a.refreshGun();
  }
  left(a) { if (!a.dead) this.placed(a); }
  alive() { return this.m.actors.filter(a => !a.dead && !(a.gone && !a.aboard)); }
  shipAt(t = this.clock) { const { a, o } = this.ship, s = -165 + Math.max(0, t - 5) * 15.5, dx = Math.cos(a), dz = Math.sin(a); return [dx * s - dz * o, 88, dz * s + dx * o]; }
  shipYaw() { return Math.atan2(-Math.cos(this.ship.a), -Math.sin(this.ship.a)); }
  jump(a) { if (!a.aboard || this.clock < 5) return; const p = this.shipAt(); a.aboard = false; a.gone = false; const mv = a.mover; mv.p = [p[0], p[1] - 4, p[2]]; mv.v = [Math.cos(this.ship.a) * 12, -8, Math.sin(this.ship.a) * 12]; mv.fly = 1; if (a.local) { snd.jump(); this.cb.jumped?.(); } }
  hold(a, inp) { if (!a.aboard) return false; const p = this.shipAt(); a.mover.p = [p[0], p[1] - 3, p[2]]; a.mover.v = [0, 0, 0]; a.mover.yaw = inp ? inp.yaw : a.mover.yaw; if (!a.local && a.jumpAt === undefined) this.plan(a); if (a.local ? inp?.jump : a.jumpAt !== undefined && this.clock > a.jumpAt) this.jump(a); if (this.clock > 27) this.jump(a); return true; }
  sightOf(a) { return a.inv?.guns.some(Boolean) ? (this.clock < 60 ? 28 : this.clock < 130 ? 50 : 70) : 5; }
  safe(a) { return !!a.aboard; }
  frozen() { return false; }
  noAbil(a) { return !!a.aboard; }
  // ---------------- storm
  ring() { const S = STORM[this.stage + 1], A = this.rings[this.stage], B = this.rings[this.stage + 1]; if (!B) return this.rings[this.rings.length - 1]; const k = Math.min(1, Math.max(0, (this.t - S[1]) / S[2])); return { x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k, r: A.r + (B.r - A.r) * k, k }; }
  next() { return this.rings[Math.min(this.rings.length - 1, this.stage + 1)]; }
  left2() { const S = STORM[this.stage + 1]; return S ? this.t < S[1] ? [S[1] - this.t, 'Storm closes in'] : [S[1] + S[2] - this.t, 'Storm is moving'] : [0, 'Final circle']; }
  outside(p, R = this.ring()) { return Math.hypot(p[0] - R.x, p[2] - R.z) > R.r; }
  // ---------------- items
  near(p, d = 2.1) { let b = null, bd = d; for (const it of this.items.values()) { const q = Math.hypot(it.p[0] - p[0], it.p[2] - p[2]); if (q < bd && Math.abs(it.p[1] - p[1]) < 1.8) { bd = q; b = it; } } return b; }
  nearChest(p) { for (let i = 0; i < this.chests.length; i++) { const c = this.chests[i]; if (!this.open.has(i) && Math.hypot(c[0] - p[0], c[2] - p[2]) < 1.9 && Math.abs(c[1] - p[1]) < 1.7) return i; } return -1; }
  send(k, d = {}) { this.m.net?.send({ t: 'ry', k, ...d }); }
  openChest(i, a) {
    if (this.open.has(i)) return; this.open.add(i); const c = this.chests[i], r = rng(this.seed ^ (i * 7919 + 13)), y = c[3], f = [Math.sin(y), Math.cos(y)], P = (s, d) => { const x = c[0] + f[0] * d + f[1] * s, z = c[2] + f[1] * d - f[0] * s; return [x, c[1], z]; };
    const u = r(), it = [{ ...rollGun(r, BOX), p: P(-0.55, 0.95) }, u < 0.5 ? { k: 'mini', n: 3, p: P(0.55, 0.95) } : u < 0.75 ? { k: 'big', n: 1, p: P(0.55, 0.95) } : { k: 'med', n: 1, p: P(0.55, 0.95) }]; if (r() < 0.3) it.push({ ...rollGun(r, BOX), p: P(0, 1.5) }); it.forEach((q, n) => this.items.set(`c${i}_${n}`, { id: `c${i}_${n}`, ...q })); this.vis.lid(i); this.lootT = 1;
    if (a) { if (a.rig.u) doAction(a.rig, 'open', 0.9); const me = this.m.me.mover.p, d = dist(me, c); if (d < 30) snd.chest?.(1 - d / 30); }
  }
  free(a) { return a.inv.guns.indexOf(null); }
  canTake(a, it) { return it.k === 'gun' ? this.free(a) >= 0 : a.inv[it.k] < HEAL[it.k].max; }
  take(a, it, swap = false) {
    if (!this.items.has(it.id)) return false; const I = a.inv;
    if (it.k === 'gun') { let i = this.free(a); if (i < 0) { if (!swap) return false; i = a.slot <= 3 ? a.slot - 1 : 0; const o = I.guns[i]; this.drop(a, [{ k: 'gun', ...o }]); I.guns[i] = null; } I.guns[i] = { w: it.w, r: it.r }; a.ammo[it.w] = WEAPONS[it.w].mag; if (a.slot === 4 || a.slot === i + 1) { a.slot = i + 1; a.reloadT = 0; a.scoped = false; this.equip(a); } }
    else { const n = Math.min(HEAL[it.k].max - I[it.k], it.n); if (n <= 0) return false; I[it.k] += n; }
    this.items.delete(it.id); this.lootT = 1; this.send('take', { id: it.id }); if (a.local) { snd.pad(); this.cb.took?.(it); } return true;
  }
  equip(a) { a.inv.apply(); a.refreshGun(); this.m.onSwitch?.(a); }
  drop(a, list, spread = 0.8) { const p = a.mover.p, n = list.length, L = list.map((q, i) => { const t = i / Math.max(1, n) * 6.28 + a.idx, x = p[0] + Math.cos(t) * spread, z = p[2] + Math.sin(t) * spread, h = this.m.world.ray([x, p[1] + 0.8, z], [0, -1, 0], 30); return { ...q, id: 'd' + a.id.slice(-5) + (this.dn = (this.dn || 0) + 1), p: [+x.toFixed(2), +(h ? p[1] + 0.8 - h.t : p[1]).toFixed(2), +z.toFixed(2)] }; }); for (const q of L) this.items.set(q.id, q); this.lootT = 1; this.send('drop', { l: L }); }
  interact(a) { const c = this.nearChest(a.mover.p); if (c >= 0) { this.send('open', { i: c, id: a.id }); this.openChest(c, a); return true; } const it = this.near(a.mover.p); return it ? this.take(a, it, true) : false; }
  usable(a) { return !a.dead && !a.aboard && !a.mover.fly && (this.nearChest(a.mover.p) >= 0 || !!this.near(a.mover.p)); }
  // ---------------- healing
  best(a) { const I = a.inv; if (I.med && a.hp < 60) return 'med'; if (I.mini && a.shield < 50) return 'mini'; if (I.big && a.shield < 100) return 'big'; if (I.med && a.hp < 100) return 'med'; return null; }
  heal(a, k = this.best(a)) { if (!k || a.dead || a.use || a.mover.fly || a.aboard) return false; const H = HEAL[k]; a.use = { k, t: 0, d: H.t }; a.reloadT = 0; if (a.rig.u) doAction(a.rig, 'drink', H.t); this.send('heal', { id: a.id, d: H.t }); if (a.local) snd.ui?.(); return true; }
  healing(a, dt) { const u = a.use; if (!u) return; if (a.wantFire || a.dead) { a.use = null; if (a.rig.u) stopAction(a.rig); return; } u.t += dt; if (u.t < u.d) return; const H = HEAL[u.k]; a.inv[u.k]--; if (H.sh) a.shield = Math.max(a.shield, Math.min(H.cap, a.shield + H.sh)); else a.hp = Math.min(a.maxHp, a.hp + H.hp); a.use = null; if (a.local) snd.streak(); this.m.fx.sphere(a.mover.eye(), 1, H.sh ? 0x4fc3ff : 0x5dffb0, 0.4, 0.3); }
  // ---------------- clock
  step(dt) {
    const m = this.m; this.clock += dt; if (this.phase === 'ship' && this.clock > 28) { this.phase = 'play'; } if (this.clock > 12) this.t += dt;
    const S = STORM[this.stage + 1]; if (S && this.t > S[1] + S[2] && this.stage < STORM.length - 2) { this.stage++; this.t = 0; this.cb.ring?.(this.stage); } const R = this.ring(), dmg = STORM[Math.min(STORM.length - 1, this.stage + 1)][3];
    this.dt2 = (this.dt2 || 0) + dt; const tick = this.dt2 >= 1; if (tick) this.dt2 = 0;
    for (const a of m.actors) {
      if (a.dead || !m.owns(a) || a.aboard) continue; this.healing(a, dt); if (tick && !a.mover.fly && this.outside(a.mover.p, R)) { const s = a.shield; a.shield = 0; m.damage(a, dmg, null, false, 'storm'); if (!a.dead) a.shield = s; if (a.local) this.cb.burn?.(); }
      if (!a.mover.fly && (a.local || (m.tick + a.idx) % 12 === 0)) { const it = this.near(a.mover.p, 1.15); if (it && this.canTake(a, it)) this.take(a, it); else if (it && !a.local && it.k === 'gun') { const g = a.inv.guns, w = g.reduce((b, q, i) => (q.r < g[b].r ? i : b), 0); if (g[w].r < it.r) { a.slot = w + 1; this.take(a, it, true); } } }
    }
    if (!m.isAuthority || this.done || this.clock < 6) return; this.endT = (this.endT || 0) - dt; if (this.endT > 0) return; this.endT = 0.5; const al = this.alive(), hum = al.some(a => !a.isBot);
    if (al.length <= 1) this.finish(al[0]); else if (!hum) { this.quiet += 0.5; if (this.quiet > 9) this.finish(al.sort((a, b) => b.kills - a.kills)[0]); } else this.quiet = 0;
  }
  finish(w) { if (this.done) return; this.send('win', { id: w?.id }); this.won(w?.id); setTimeout(() => { const m = this.m; if (!m.over && m.rules === this) { m.end(); m.net?.send({ t: 'end', score: m.score }); } }, 3800); }
  won(id) { this.done = true; const w = this.m.actors.find(a => a.id === id); if (w) { w.place = 1; if (!w.dead && w.rig.u) w.emote = 'dance'; } let n = 2; for (const a of this.alive()) if (a !== w) a.place = n++; this.cb.won?.(w); }
  placed(a) { a.place = this.alive().filter(x => x !== a).length + 1; }
  killed(v, k) { this.placed(v); v.aboard = false; v.use = null; if (this.m.owns(v) && v.inv) { const I = v.inv, l = I.guns.filter(Boolean).map(g => ({ k: 'gun', ...g })); for (const q of ['mini', 'big', 'med']) if (I[q]) l.push({ k: q, n: I[q] }); if (l.length) this.drop(v, l, 0.9); v.inv = new Inv(v); v.slot = 4; } if (v.local) { this.spec = 0; this.specA = k && k !== v ? k : null; this.cb.out?.(v.place, k); } this.cb.count?.(this.alive().length); }
  pack() { return { seed: this.seed, clock: this.clock, t: this.t, stage: this.stage, open: [...this.open], ids: [...this.items.keys()], extra: [...this.items.values()].filter(i => i.id[0] === 'd'), ab: this.m.actors.filter(a => a.aboard).map(a => a.id), dead: this.m.actors.filter(a => a.dead).map(a => [a.id, a.place]) }; }
  unpack(d, same) {
    if (!same || d.seed !== this.seed) this.start(d.seed); Object.assign(this, { clock: d.clock, t: d.t, stage: d.stage, phase: d.clock > 28 ? 'play' : 'ship' }); for (const i of d.open) if (!this.open.has(i)) this.openChest(i, null); const S = new Set(d.ids); for (const k of [...this.items.keys()]) if (!S.has(k)) this.items.delete(k); for (const e of d.extra) this.items.set(e.id, e);
    for (const a of this.m.actors) { if (a.local) { if (!same) this.seat(a); continue; } a.aboard = d.ab.includes(a.id); const x = d.dead.find(q => q[0] === a.id); if (x) { a.dead = true; a.place = x[1]; } } this.lootT = 1; this.vis.reset();
  }
  msg(x) {
    const a = x.id && this.m.actors.find(q => q.id === x.id);
    switch (x.k) { case 'take': this.items.delete(x.id); this.lootT = 1; break; case 'open': this.openChest(x.i, a); break; case 'drop': for (const q of x.l) this.items.set(q.id, q); this.lootT = 1; break; case 'heal': if (a?.rig.u) doAction(a.rig, 'drink', x.d); break; case 'win': this.won(x.id); break; }
  }
  clk() { return [+this.clock.toFixed(1), this.stage, +this.t.toFixed(1)]; }
  setClk(c) { if (Math.abs(c[0] - this.clock) > 0.5) this.clock = c[0]; if (c[1] !== this.stage) { this.stage = c[1]; this.t = c[2]; } else if (Math.abs(c[2] - this.t) > 0.5) this.t = c[2]; }
  specTarget() { const l = this.alive().filter(a => !a.local && !a.aboard); if (!l.length) return null; if (this.specA && !this.specA.dead && this.spec === 0) return this.specA; return l[((this.spec % l.length) + l.length) % l.length]; }
  // ---------------- bots
  plan(a) { const P = [...this.m.world.def.chests.map(c => c), ...this.m.world.def.loot], d = pick(P); a.dest = [d[0] + (Math.random() - 0.5) * 5, d[1], d[2] + (Math.random() - 0.5) * 5]; let bt = 8, bd = 1e9; for (let t = 5.5; t < 27; t += 0.7) { const s = this.shipAt(t), q = dist(s, a.dest); if (q < bd) { bd = q; bt = t; } } a.jumpAt = Math.max(5.6, bt - 1.5 - Math.random() * 1.5); }
  steer(a, inp) { const mv = a.mover, d = a.dest || [0, 0, 0], y = Math.atan2(mv.p[0] - d[0], mv.p[2] - d[2]); let g = y - mv.yaw; g -= Math.round(g / 6.28318) * 6.28318; inp.yaw = mv.yaw + g * 0.2; const q = dist(mv.p, d); inp.pitch = q < 14 ? -1.2 : -0.35; inp.fwd = q > 2.5 ? 1 : 0; inp.right = 0; inp.jump = false; a.wantFire = false; return inp; }
  order(a) {
    if (a.aboard) { if (a.jumpAt === undefined) this.plan(a); return { hold: true, key: 'ship' }; } const p = a.mover.p, now = this.clock, O = a.od, I = a.inv, armed = I.guns.some(Boolean); if (!a.brain.target && !a.use && (a.healAt || 0) < now) { a.healAt = now + 1.5; if (this.best(a) && (a.hp < 70 || a.shield < 50)) this.heal(a); }
    if (a.use) return { hold: true, key: 'heal' }; const N = this.next(), R = this.ring(), S = STORM[this.stage + 1], soon = S && this.t > S[1] - 14, out = this.outside(p, soon || this.outside(p, R) ? { ...N, r: Math.max(2, N.r * 0.86) } : R);
    if (O && O.until > now && (O.k !== 'loot' || this.items.has(O.id)) && (O.k !== 'box' || !this.open.has(O.i)) && (O.k === 'run' || !out)) { if (O.k === 'box' && dist(p, O.p) < 1.8 && Math.abs(p[1] - O.p[1]) < 1.6) { this.send('open', { i: O.i, id: a.id }); this.openChest(O.i, a); a.od = null; } return O; }
    if (O && O.until <= now && (O.k === 'loot' || O.k === 'box')) (a.skipO ||= new Set()).add(O.k === 'box' ? O.i : O.id); const no = a.skipO;
    const set = o => (a.od = { until: now + 16, ...o, key: o.k + (o.id || o.i || Math.random()) }); if (out) { const q = Math.random() * 6.28, r = Math.sqrt(Math.random()) * N.r * 0.75, x = N.x + Math.cos(q) * r, z = N.z + Math.sin(q) * r; return set({ k: 'run', p: [x, this.m.world.hf.at(x, z), z], until: now + 12 }); }
    let b = null, bs = armed ? 42 : 90; for (const it of this.items.values()) { if (no?.has(it.id)) continue; const g = it.k === 'gun' ? (this.free(a) >= 0 ? 0 : it.r > Math.min(...I.guns.map(q => q?.r ?? 9)) ? 14 : 1e9) : I[it.k] < HEAL[it.k].max ? 8 : 1e9, s = dist(p, it.p) + g + Math.abs(p[1] - it.p[1]) * 3; if (s < bs && !this.outside(it.p, N.r > 40 ? R : N)) { bs = s; b = { k: 'loot', id: it.id, p: it.p }; } } this.chests.forEach((c, i) => { if (this.open.has(i) || no?.has(i) || this.outside(c, R)) return; const s = dist(p, c) * 0.8 + Math.abs(p[1] - c[1]) * 3; if (s < bs) { bs = s; b = { k: 'box', i, p: c }; } }); if (b) return set(b);
    const n = this.m.world.randomNode(q => !this.outside(q.p, { ...N, r: N.r * 0.9 }) && dist(q.p, p) < 80); return set({ k: 'roam', p: n.p });
  }
}

// ---------------------------------------------------------------- drawing loot, chests, the storm wall, the ship
const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
const merge = l => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const A = l.map(x => x.attributes[k].array), o = new Float32Array(A.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of A) { o.set(x, i); i += x.length; } g.setAttribute(k, new THREE.BufferAttribute(o, 3)); } return g; };
const box = (x, y, z, w, h, d, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c), cyl = (y, r0, r1, h, c, n = 12) => tint(new THREE.CylinderGeometry(r1, r0, h, n).translate(0, y, 0), c);
const M4 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), V1 = new THREE.Vector3(), S1 = new THREE.Vector3(), EU = new THREE.Euler(), COL = new THREE.Color();
class LootView {
  constructor(scene, R) {
    this.R = R; this.scene = scene; this.g = new THREE.Group(); scene.add(this.g); const mat = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05, envMapIntensity: 1.1 }); this.guns = new Map(); this.t = 0;
    const im = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; this.g.add(q); return q; };
    this.mini = im(merge([cyl(0.13, 0.09, 0.09, 0.22, '#5cc8ff'), cyl(0.26, 0.09, 0.045, 0.05, '#5cc8ff'), cyl(0.315, 0.05, 0.05, 0.07, '#f4f7fb'), cyl(0.13, 0.094, 0.094, 0.07, '#ffffff')]), mat, 60); this.big = im(merge([cyl(0.2, 0.17, 0.17, 0.34, '#2f7dff', 14), cyl(0.4, 0.17, 0.09, 0.07, '#2f7dff', 14), cyl(0.47, 0.09, 0.09, 0.08, '#ffd35c', 14), cyl(0.2, 0.176, 0.176, 0.1, '#ffffff', 14)]), mat, 40); this.med = im(merge([box(0, 0.17, 0, 0.5, 0.32, 0.2, '#f4f7fb'), box(0, 0.36, 0, 0.18, 0.06, 0.05, '#c23a48'), box(0, 0.17, 0, 0.09, 0.22, 0.215, '#ff4a5c'), box(0, 0.17, 0, 0.22, 0.09, 0.215, '#ff4a5c')]), mat, 40);
    const W = '#a86a35', T = '#ffc93c', chest = [box(0, 0.24, 0, 0.96, 0.46, 0.6, W), box(-0.4, 0.24, 0, 0.1, 0.48, 0.63, T), box(0.4, 0.24, 0, 0.1, 0.48, 0.63, T), box(0, 0.45, 0, 0.98, 0.06, 0.62, T)], lid = [box(0, 0.09, 0.3, 0.96, 0.18, 0.6, '#bb7a40'), box(0, 0.2, 0.3, 0.9, 0.08, 0.42, '#bb7a40'), box(-0.4, 0.11, 0.3, 0.1, 0.22, 0.63, T), box(0.4, 0.11, 0.3, 0.1, 0.22, 0.63, T), box(0, 0.02, 0.62, 0.16, 0.18, 0.06, T)]; const n = R.chests.length; this.base = im(merge(chest), mat, n); this.lids = im(merge(lid), mat, n);
    const beam = document.createElement('canvas'); beam.width = 16; beam.height = 64; { const x = beam.getContext('2d'), g = x.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(0.3, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 16, 64); } const bt = new THREE.CanvasTexture(beam);
    const cg = new THREE.CylinderGeometry(0.42, 0.34, 1.0, 10, 1, true).translate(0, 0.5, 0); this.glow = im(cg, new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), 220); this.glow.setColorAt(0, COL.set('#fff'));
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, r: { value: 1 } }, vertexShader: 'varying vec3 p; varying vec3 w; void main(){ p = position; vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }', fragmentShader: 'uniform float t, r; varying vec3 p, w; void main(){ float a = atan(p.z, p.x) * r, y = w.y; float n = sin(a * 0.35 + t * 0.8 + sin(y * 0.21 - t) * 1.6) * 0.5 + 0.5, m = sin(a * 0.9 - t * 1.3 + y * 0.35) * 0.5 + 0.5; float e = pow(n, 3.0) * 0.5 + pow(m, 5.0) * 0.35; vec3 c = mix(vec3(0.34, 0.16, 0.85), vec3(0.85, 0.55, 1.4), e); gl_FragColor = vec4(c, (0.26 + 0.34 * e) * (1.0 - smoothstep(14.0, 75.0, y))); }' })); this.wall.frustumCulled = false; this.wall.renderOrder = 5; this.g.add(this.wall);
    this.ship = airship(); this.g.add(this.ship); this.chestM();
  }
  chestM() { const R = this.R; R.chests.forEach((c, i) => { EU.set(0, c[3], 0); Q1.setFromEuler(EU); M4.compose(V1.set(c[0], c[1], c[2]), Q1, S1.set(1, 1, 1)); this.base.setMatrixAt(i, M4); this.lid(i, true); }); this.base.count = this.lids.count = R.chests.length; this.base.instanceMatrix.needsUpdate = true; }
  lid(i, quiet) { const c = this.R.chests[i], o = this.R.open.has(i), f = [Math.sin(c[3]), Math.cos(c[3])]; EU.set(o ? -1.9 : 0, c[3], 0, 'YXZ'); Q1.setFromEuler(EU); M4.compose(V1.set(c[0] - f[0] * 0.3, c[1] + 0.48, c[2] - f[1] * 0.3), Q1, S1.set(1, 1, 1)); this.lids.setMatrixAt(i, M4); this.lids.instanceMatrix.needsUpdate = true; }
  reset() { this.R.chests.forEach((_, i) => this.lid(i)); this.last = null; }
  // redraw what's near the camera a few times a second; guns are real models, kept for 45 m
  frame(dt, cam, t) {
    this.t += dt; const R = this.R, r = R.ring(), on = R.clock > 12; this.wall.visible = on; if (on) { const k = Math.max(0.3, r.r); this.wall.scale.set(k, 130, k); this.wall.position.set(r.x, 45, r.z); this.wall.material.uniforms.t.value = t; this.wall.material.uniforms.r.value = k; }
    const sp = R.shipAt(); this.ship.visible = R.clock < 30; if (this.ship.visible) { this.ship.position.set(sp[0], sp[1] + Math.sin(t) * 0.5, sp[2]); this.ship.rotation.y = R.shipYaw(); this.ship.userData.prop.rotation.z = t * 14; }
    const c = cam.position; if (this.t < 0.12 && !(R.lootT > 0)) { for (const g of this.guns.values()) g.rotation.y = t * 1.2; return; } this.t = 0; R.lootT = 0; const n = { mini: 0, big: 0, med: 0 }; let gl = 0; const seen = new Set(), spin = t * 1.2;
    for (const it of R.items.values()) {
      const d = (it.p[0] - c.x) ** 2 + (it.p[2] - c.z) ** 2 + (it.p[1] - c.y) ** 2; if (d > 4900) continue; const rc = it.k === 'gun' ? RAR[it.r][1] : HEAL[it.k].c; if (gl < 210) { M4.compose(V1.set(it.p[0], it.p[1] + 0.02, it.p[2]), Q1.identity(), S1.set(1, it.k === 'gun' ? 1 + it.r * 0.35 : 0.8, 1)); this.glow.setMatrixAt(gl, M4); this.glow.setColorAt(gl++, COL.set(rc).multiplyScalar(0.9)); }
      if (it.k === 'gun') { if (d > 2025) continue; seen.add(it.id); let g = this.guns.get(it.id); if (!g) { g = new THREE.Group(); const q = R3.makeWorldGun(it.w, null); q.scale.setScalar(1.35); q.position.z = 0.2; g.add(q); this.guns.set(it.id, g); this.g.add(g); } g.position.set(it.p[0], it.p[1] + 0.55, it.p[2]); g.rotation.y = spin; }
      else { const I = this[it.k]; if (n[it.k] < I.instanceMatrix.count) { EU.set(0, spin, 0); M4.compose(V1.set(it.p[0], it.p[1] + 0.22, it.p[2]), Q1.setFromEuler(EU), S1.set(1.25, 1.25, 1.25)); I.setMatrixAt(n[it.k]++, M4); } }
    }
    R.chests.forEach((q, i) => { if (R.open.has(i) || gl >= 215 || (q[0] - c.x) ** 2 + (q[2] - c.z) ** 2 > 4900) return; M4.compose(V1.set(q[0], q[1] + 0.3, q[2]), Q1.identity(), S1.set(1.5, 1.7, 1.5)); this.glow.setMatrixAt(gl, M4); this.glow.setColorAt(gl++, COL.set('#ffcf4a').multiplyScalar(0.8)); });
    for (const k in n) { this[k].count = n[k]; this[k].instanceMatrix.needsUpdate = true; } this.glow.count = gl; this.glow.instanceMatrix.needsUpdate = true; if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true; for (const [id, g] of this.guns) if (!seen.has(id)) { this.g.remove(g); this.guns.delete(id); }
  }
  dispose() { this.scene.remove(this.g); }
}
function airship() {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 1.1 }), sph = (x, y, z, r, sx, sy, sz, c, a = 22, b = 14) => tint(new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z), c), parts = [sph(0, 7, 0, 4.2, 1, 0.95, 2.6, '#ff7a45')];
  for (const s of [-1, 1]) parts.push(sph(s * 1.45, 7, 0, 3.95, 0.72, 1.02, 2.62, '#fff3df')); parts.push(box(0, 1.4, 0, 2.4, 1.3, 7, '#8a5a34'), box(0, 2.1, 0, 2.7, 0.16, 7.4, '#ffd35c'), box(0, 0.7, 0, 1.7, 0.4, 6, '#6e4526'), box(0, 7, 10, 0.25, 6.4, 3, '#2f9fb0'), box(0, 7, 10, 6.4, 0.25, 3, '#2f9fb0')); for (const x of [-1.1, 1.1]) for (const z of [-3, 0, 3]) parts.push(box(x, 3, z, 0.1, 2.2, 0.1, '#5a4632'));
  const m = new THREE.Mesh(merge(parts), mat); m.frustumCulled = false; g.add(m); const p = new THREE.Mesh(merge([box(0, 0, 0, 3, 0.28, 0.08, '#ffffff'), box(0, 0, 0, 0.28, 3, 0.08, '#ffffff')]), mat); p.position.set(0, 1.5, 4.1); g.add(p); g.userData.prop = p; return g;
}
// an open glider, hung over the character while they float down
let gGeo = null; export function glider(col) {
  gGeo ||= (() => { const l = [], n = 9; for (let i = 0; i < n; i++) { const a0 = (i / n - 0.5) * 2.3, a1 = ((i + 1) / n - 0.5) * 2.3, P = a => [Math.sin(a) * 2.1, 3.5 - (1 - Math.cos(a)) * 2.0], [x0, y0] = P(a0), [x1, y1] = P(a1), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, -0.75, x1, y1, -0.75, x1, y1 - 0.12, 0.8, x0, y0, -0.75, x1, y1 - 0.12, 0.8, x0, y0 - 0.12, 0.8], 3)); g.computeVertexNormals(); l.push(tint(g, i % 2 ? '#ffffff' : '#9a9a9a')); } for (const s of [-1, 1]) l.push(tint(new THREE.CylinderGeometry(0.014, 0.014, 2.5, 5).rotateZ(s * -0.62).translate(s * 1.02, 2.3, 0).toNonIndexed(), '#555555')); return merge(l); })();
  const m = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, color: col, side: THREE.DoubleSide, roughness: 0.7, envMapIntensity: 1.3 })); m.frustumCulled = false; return m;
}
