// Breach: 5v5 rounds, one life each. Attackers carry the Core to a site and set it; defenders stop them or
// shut it down. Guns, armour and your second ability are bought with credits earned round by round.
// Every client runs the same clock and bookkeeping from the same events; only the host decides when a round turns.
import * as THREE from 'three';
import { WEAPONS } from './data.js';
import { snd } from './fx.js';

export const WIN = 5, HALF = 4, LEN = { buy: 22, live: 110, set: 40, end: 4.5 }, SET = 3.2, CUT = 5.4, WORK = { set: SET, cut: CUT, plate: 2.2, board: 1.5, charge: 1.1 };
export const SHOP = [
  { k: 'Digit1', w: 'hornet', c: 450 }, { k: 'Digit2', w: 'revolver', c: 800 }, { k: 'Digit3', w: 'smg', c: 1600 }, { k: 'Digit4', w: 'shotgun', c: 1500 }, { k: 'Digit5', w: 'burst', c: 2100 },
  { k: 'Digit6', w: 'rifle', c: 2900 }, { k: 'Digit7', w: 'dmr', c: 2600 }, { k: 'Digit8', w: 'lmg', c: 3200 }, { k: 'Digit9', w: 'sniper', c: 4500 }, { k: 'KeyQ', id: 'light', name: 'Light armour', c: 400, sh: 25 }, { k: 'KeyE', id: 'heavy', name: 'Heavy armour', c: 1000, sh: 50 }, { k: 'KeyF', id: 'abil', name: 'Second ability', c: 250 },
];
const pick = l => l[(Math.random() * l.length) | 0], dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

export class Breach {
  constructor(m, cb = {}) {
    Object.assign(this, { m, cb, phase: 'buy', t: LEN.buy + 4, round: 1, atk: 'a', loss: { a: 0, b: 0 }, plan: 'a', core: { s: 'none', by: null, p: null }, won: null, cut: 0, spec: 0 }); m.rules = this; m.limit = WIN; m.score = { a: 0, b: 0 }; this.W = m.walls; this.S = m.world.def.sites;
    this.mesh = coreMesh(); this.mesh.visible = false; m.scene.add(this.mesh); for (const a of m.actors) this.seat(a); if (m.isAuthority) this.begin();
  }
  seat(a) { a.cr = 800; a.primary = 'none'; a.secondary = 'pistol'; a.slot = 2; a.ch = { q: 1, e: 0 }; a.useT = 0; this.kit(a); a.refreshGun(); }
  kit(a) { const at = this.attacking(a); a.pl = at ? 0 : 2; a.bc = at ? 1 : 0; a.job = null; }      // two steel plates to defend with, one breach charge to attack with
  dispose() { this.m.scene.remove(this.mesh); }
  attacking(a) { return a.team === this.atk; }
  alive(t) { return this.m.actors.filter(a => a.team === t && !a.dead && !a.gone); }
  spawnFor(a) { const l = this.m.world.def.spawns[this.attacking(a) ? 'a' : 'b'], mates = this.m.actors.filter(x => x.team === a.team), i = mates.indexOf(a); return l[(i * 2 + (this.round % 2)) % l.length]; }
  safe() { return this.phase === 'buy' || this.phase === 'end'; }
  frozen(a) { return a.useT > 0; }
  noAbil(a, k) { if (this.phase === 'buy' || !(a.ch?.[k] > 0)) return true; a.ch[k]--; return false; }
  inSite(p) { const S = this.m.world.def.sites; for (const k of ['a', 'b']) { const s = S[k]; if (p[0] > s[0] && p[2] > s[1] && p[0] < s[2] && p[2] < s[3]) return k; } return null; }
  send(k, d = {}) { this.m.net?.send({ t: 'br', k, ...d }); }
  pack() { return { phase: this.phase, t: +this.t.toFixed(1), round: this.round, atk: this.atk, loss: this.loss, core: this.core, cut: this.cut, walls: this.W?.pack(), act: this.m.actors.map(a => [a.id, a.cr, a.primary, a.secondary, a.dead ? 1 : 0]) }; }
  left(a) { if (!a.dead) this.killed(a, null); }
  unpack(d, same) { Object.assign(this, { phase: d.phase, t: d.t, round: d.round, atk: d.atk, loss: d.loss, core: d.core, cut: d.cut }); if (d.walls) this.W?.unpack(d.walls); for (const [id, cr, p, s, dead] of d.act) { const a = this.m.actors.find(x => x.id === id); if (!a) continue; a.cr = cr; if (a.local) { if (!same && this.phase !== 'buy') { a.dead = true; a.hp = 0; } continue; } a.primary = p; a.secondary = s; if (dead) a.dead = true; a.refreshGun(); } if (this.phase === 'buy') this.gates(); this.showCore(); }

  // ---------------- rounds
  begin() {      // host: a new round. Sides swap once, at half time
    const m = this.m, atk = this.round > HALF ? 'b' : 'a', at = m.actors.filter(a => a.team === atk), h = at.filter(a => !a.isBot), by = pick(h.length && Math.random() < 0.65 ? h : at)?.id || null, half = atk !== this.atk; this.plan = Math.random() < 0.5 ? 'a' : 'b';
    const d = { round: this.round, atk, tm: LEN.buy + (this.round === 1 || half ? 5 : 0), by, sc: m.score, loss: half ? { a: 0, b: 0 } : this.loss }; this.send('new', d); this.fresh(d);
  }
  fresh(d) {
    const m = this.m, half = d.atk !== this.atk || d.round === 1; Object.assign(this, { round: d.round, atk: d.atk, phase: 'buy', t: d.tm, won: null, cut: 0, loss: d.loss, orders: new Map() }); this.W?.reset(true); m.score = d.sc; this.core = { s: 'held', by: d.by, p: null };
    for (const a of m.actors) {
      if (half) this.seat(a); else if (a.dead) { a.primary = 'none'; a.secondary = 'pistol'; } const sh = a.dead || half ? 0 : a.shield; a.ch = { q: 1, e: 0 }; a.useT = 0; this.kit(a); a.cd.q = a.cd.e = 0; a.lastDead = a.dead;
      if (!m.owns(a)) { a.dead = false; a.snaps.length = 0; a.refreshGun(); continue; } m.respawn(a, true); a.shield = sh; a.slot = a.primary === 'none' ? 2 : 1; a.refreshGun(); m.onSwitch?.(a); if (a.isBot) this.botBuy(a);
    }
    m.projectiles.forEach(p => m.scene.remove(p.mesh)); m.projectiles.length = 0; m.zones.length = 0; this.gates(); this.showCore(); this.cb.round?.(this, half && d.round > 1);
  }
  gates() { for (const g of this.m.world.def.gates || []) this.m.addBarrier({ min: g.slice(0, 3), max: g.slice(3), mat: 'barrier', gate: true, noclimb: true }, this.t); }
  go(phase, t) { this.phase = phase; this.t = t; if (phase === 'live') { this.m.world.dynamic = this.m.world.dynamic.filter(b => !b.gate); snd.streak(); this.cb.live?.(); } }
  win(team, why) { if (this.phase === 'end' || this.m.over) return; const s = { ...this.m.score }; s[team]++; this.send('win', { team, why, sc: s }); this.over(team, why, s); }
  over(team, why, sc) {
    const m = this.m, lose = team === 'a' ? 'b' : 'a'; m.score = sc; this.won = team; this.phase = 'end'; this.t = LEN.end; const L = this.loss[lose]; this.loss = { ...this.loss, [team]: 0, [lose]: Math.min(2, L + 1) };
    for (const a of m.actors) { a.cr = Math.min(9000, a.cr + (a.team === team ? 2800 : 1700 + L * 450)); a.useT = 0; } this.cb.won?.(team, why);
    if (sc[team] >= WIN && m.isAuthority) setTimeout(() => { if (!m.over && m.rules === this) { m.end(); m.net?.send({ t: 'end', score: m.score }); } }, 2600);
  }
  killed(v, k) {
    if (k && k !== v && this.m.isEnemy(k, v)) k.cr = Math.min(9000, k.cr + 200); v.useT = 0; if (this.core.s === 'held' && this.core.by === v.id) { this.core = { s: 'down', by: null, p: [...v.mover.p] }; const h = this.m.world.ray([v.mover.p[0], v.mover.p[1] + 0.5, v.mover.p[2]], [0, -1, 0], 12); if (h) this.core.p[1] = v.mover.p[1] + 0.5 - h.t; this.showCore(); this.cb.dropped?.(v); }
    if (v.local) this.spec = 0;
  }
  step(dt) {
    const m = this.m, C = this.core; this.t -= dt; if (this.mesh.visible) { this.mesh.rotation.y += dt * (C.s === 'set' ? 2 : 0.8); const b = this.mesh.userData.glow; b.scale.setScalar(1 + 0.18 * Math.sin(performance.now() / (C.s === 'set' ? Math.max(40, this.t * 7) : 300))); }
    if (C.s === 'set' && this.phase === 'set') { this.beep = (this.beep || 0) - dt; if (this.beep <= 0) { this.beep = Math.max(0.14, Math.min(1, this.t / 28)); const me = m.me.mover.p; snd.beep?.(Math.max(0.1, 1 - dist(me, C.p) / 60), this.t < 10); } }
    for (const a of m.actors) if (!a.dead && m.owns(a)) this.use(a, dt);
    if (!m.isAuthority) { if (this.phase === 'buy' && this.t <= 0) this.go('live', LEN.live); return; }
    if (C.s === 'down') for (const a of m.actors) if (!a.dead && this.attacking(a) && dist(a.mover.p, C.p) < 1.2 && Math.abs(a.mover.p[1] - C.p[1]) < 1.6) { this.send('core', { id: a.id }); this.take(a.id); break; }
    if (this.phase === 'buy') { if (this.t <= 0) { this.send('live'); this.go('live', LEN.live); } return; }
    if (this.phase === 'end') { if (this.t <= 0 && Math.max(m.score.a, m.score.b) < WIN) { this.round++; this.begin(); } return; }
    const D = this.atk === 'a' ? 'b' : 'a', na = this.alive(this.atk).length, nd = this.alive(D).length;
    if (this.phase === 'set') { if (this.t <= 0) { this.send('blow'); this.blow(); this.win(this.atk, 'The Core went off'); } else if (!nd) this.win(this.atk, 'Defenders eliminated'); return; }
    if (!nd) this.win(this.atk, 'Defenders eliminated'); else if (!na) this.win(D, 'Attackers eliminated'); else if (this.t <= 0) this.win(D, 'Time ran out');
  }

  // ---------------- the Core
  take(id) { this.core = { s: 'held', by: id, p: null }; this.showCore(); const a = this.m.actors.find(x => x.id === id); if (a?.local) { snd.pad(); this.cb.got?.(); } }
  canSet(a) { return this.phase === 'live' && this.core.s === 'held' && this.core.by === a.id && a.mover.grounded && !!this.inSite(a.mover.p); }
  canCut(a) { return this.phase === 'set' && !this.attacking(a) && dist(a.mover.p, this.core.p) < 1.8 && Math.abs(a.mover.p[1] - this.core.p[1]) < 1.6; }
  use(a, dt) {
    const want = a.local ? a.useWant && !a.wantFire : a.useWant, J = want || a.local ? this.job(a) : null, S = J?.k === 'set', C = J?.k === 'cut'; if (a.local) this.mine = J; if (!want) a.done = false; if (!want || !J || a.done || (a.useK && a.useT > 0 && a.useK !== J.k + J.i)) { if (a.useT > 0) { a.useT = 0; if (a.rig.u && a.rig.act === 'use') a.rig.act = null; } return; }
    if (!a.useT) { a.useK = J.k + J.i; a.useT = 1e-4 + (C ? this.cut : 0); this.send('use', { id: a.id }); this.pose(a); if (a.local) snd.ui?.(); } a.useT += dt; a.mover.v[0] = a.mover.v[2] = 0;
    if (!S && !C) { a.tapT = (a.tapT || 0) - dt; if (a.tapT <= 0) { a.tapT = 0.42; const v = Math.max(0, 1 - dist(this.m.me.mover.p, a.mover.p) / 22); if (v > 0.03) snd.thud(v, a.local ? 0 : this.m.panTo(a.mover.p)); } if (a.useT >= WORK[J.k]) { a.useT = 0; a.done = true; this.finish(a, J); } return; }
    if (S && a.useT >= SET) { const y = a.mover.yaw, p = [a.mover.p[0] - Math.sin(y) * 0.7, a.mover.p[1], a.mover.p[2] - Math.cos(y) * 0.7].map(v => +v.toFixed(2)); a.useT = 0; this.send('set', { id: a.id, p }); this.set(a.id, p); }
    else if (C) { if (a.useT >= CUT / 2 && this.cut < CUT / 2) { this.cut = CUT / 2; this.send('half'); } if (a.useT >= CUT) { a.useT = 0; this.send('cut', { id: a.id }); this.cutDone(a.id); } }
  }
  // what F would do right now for this player
  job(a) {
    if (a.dead) return null; if (this.canSet(a)) return { k: 'set', i: '' }; if (this.canCut(a)) return { k: 'cut', i: '' }; const W = this.W; if (!W || this.phase === 'end' || !a.mover.grounded || a.reloadT > 0) return null; const h = W.aim(a); if (!h) return null; const p = h.p, up = W.solid(p.i);
    if (this.attacking(a)) return a.bc > 0 && up && this.phase !== 'buy' && !W.charges.some(c => c.i === p.i) ? { k: 'charge', i: p.i, h } : null;
    if (p.k === 'soft' && p.s === 'a' && a.pl > 0) return { k: 'plate', i: p.i }; if (p.k === 'boards' && !up && W.clear(p.i)) return { k: 'board', i: p.i }; return null;
  }
  finish(a, J) {
    const W = this.W; if (J.k === 'plate') { a.pl--; W.ask(J.i, 'c'); } else if (J.k === 'board') W.ask(J.i, 'a');
    else if (J.k === 'charge') { a.bc--; const p = W.P[J.i], ax = p.a === 'x' ? 2 : 0, h = J.h, q = [0, 1, 2].map(k => +(h.o[k] + h.d[k] * h.t).toFixed(2)), side = h.o[ax] > p.c[ax] ? 1 : -1; q[1] = Math.max(p.b[1] + 0.4, Math.min(p.b[4] - 0.3, q[1])); W.stick(J.i, a.id, q, side); this.m.net?.send({ t: 'wall', k: 'chg', i: J.i, id: a.id, p: q, d: side }); a.job = { k: 'wait', t: this.m.time + 2.7 }; }
  }
  pose(a) { if (a.rig.u) import('./chars.js').then(c => c.doAction(a.rig, 'use', 6)); }
  set(id, p) { this.core = { s: 'set', by: id, p }; this.phase = 'set'; this.t = LEN.set; this.cut = 0; this.orders = new Map(); this.showCore(); const a = this.m.actors.find(x => x.id === id); for (const q of this.m.actors) if (q.team === this.atk) q.cr = Math.min(9000, q.cr + 300); if (a) this.m.charge(a, 12); this.cb.set?.(a, this.inSite(p)); snd.streak(); }
  cutDone(id) { const a = this.m.actors.find(x => x.id === id); this.core.s = 'cut'; if (a) { a.cr = Math.min(9000, a.cr + 300); this.m.charge(a, 12); } this.showCore(); if (this.m.isAuthority) this.win(this.atk === 'a' ? 'b' : 'a', 'Core shut down'); }
  blow() { const m = this.m, p = this.core.p, c = [p[0], p[1] + 1, p[2]]; this.core.s = 'blown'; this.mesh.visible = false; m.fx.sphere(c, 17, 0x9b7bff, 0.9, 0.6); m.fx.sphere(c, 9, 0xffffff, 0.5, 0.8); m.fx.spark(c, 60, [0.8, 0.7, 1], 18); snd.boom(); this.cb.blow?.(dist(m.me.mover.p, p)); for (const a of m.actors) if (m.owns(a) && !a.dead) { const d = dist(a.mover.p, p); if (d < 20) { a.shield = 0; const s = this.phase; this.phase = 'set'; m.damage(a, Math.round(190 * (1 - d / 22)), null, false, 'core'); this.phase = s; } } }
  showCore() { const C = this.core, v = (C.s === 'down' || C.s === 'set' || C.s === 'cut') && !!C.p; this.mesh.visible = v; if (v) this.mesh.position.set(C.p[0], C.p[1], C.p[2]); this.mesh.userData.beam.visible = C.s === 'set'; }

  // ---------------- buying
  price(s) { return s.c; }
  owned(a, s) { return s.w ? a.primary === s.w || a.secondary === s.w : s.sh ? a.shield >= s.sh : a.ch.e > 0; }
  buy(a, s) {
    if (this.phase !== 'buy' || a.dead || a.cr < s.c || this.owned(a, s)) return false; a.cr -= s.c;
    if (s.w) { const W = WEAPONS[s.w]; if (W.slot === 1) a.primary = s.w; else a.secondary = s.w; a.ammo[s.w] = W.mag; a.slot = W.slot; a.reloadT = 0; a.scoped = false; a.refreshGun(); this.m.onSwitch?.(a); } else if (s.sh) a.shield = s.sh; else a.ch.e = 1;
    this.send('load', { id: a.id, p: a.primary, s: a.secondary, cr: a.cr }); return true;
  }
  botBuy(a) { const get = w => this.buy(a, SHOP.find(s => s.w === w || s.id === w)), eco = a.cr; if (a.primary === 'none') { if (eco >= 3900) { get(pick(['rifle', 'rifle', 'rifle', 'dmr', eco > 5200 ? 'sniper' : 'burst'])); } else if (eco >= 2500) get(pick(['smg', 'shotgun', 'burst'])); else if (eco > 1600 && Math.random() < 0.4) get('smg'); else if (eco >= 1000 && Math.random() < 0.5) get(pick(['hornet', 'revolver'])); } if (a.cr >= 1000) get('heavy'); else if (a.cr >= 400) get('light'); if (a.cr > 600) get('abil'); }
  msg(x) {
    const a = x.id && this.m.actors.find(q => q.id === x.id);
    switch (x.k) {
      case 'live': if (this.phase === 'buy') this.go('live', LEN.live); break; case 'new': this.fresh(x); break; case 'win': this.over(x.team, x.why, x.sc); break; case 'core': this.take(x.id); break; case 'use': if (a) this.pose(a); break;
      case 'set': this.set(x.id, x.p); break; case 'half': this.cut = CUT / 2; break; case 'cut': this.cutDone(x.id); break; case 'blow': this.blow(); break;
      case 'load': if (a) { a.primary = x.p; a.secondary = x.s; a.cr = x.cr; a.refreshGun(); } break;
    }
  }
  // ---------------- what a bot should be doing: { p, key, use }
  order(a) {
    const m = this.m, C = this.core, p = a.mover.p, S = m.world.def.sites, O = this.orders ||= new Map(); if (this.phase === 'end') return { hold: true, key: 'wait' + this.round }; if (this.phase === 'buy') return this.prep(a) || { hold: true, key: 'wait' + this.round };
    const spot = (k, x0, z0, x1, z1) => { let o = O.get(a.id); if (!o || o.key !== k) { const n = m.world.randomNode(q => q.p[0] > x0 && q.p[0] < x1 && q.p[2] > z0 && q.p[2] < z1 && q.p[1] < 1.2); O.set(a.id, o = { key: k, p: n.p }); } return o; }, site = k => spot('site' + k, ...S[k]);
    if (C.s === 'set' || C.s === 'cut') {
      if (this.attacking(a)) return spot('guard', C.p[0] - 9, C.p[2] - 9, C.p[0] + 9, C.p[2] + 9); const near = m.actors.filter(x => x.isBot && !x.dead && !this.attacking(x)).sort((x, y) => dist(x.mover.p, C.p) - dist(y.mover.p, C.p))[0];
      if (this.canCut(a) && !m.actors.some(x => x !== a && x.useT > 0 && !this.attacking(x))) return { use: true, key: 'cut', p: C.p }; return near === a ? { p: C.p, key: 'cutgo' } : spot('retake', C.p[0] - 7, C.p[2] - 7, C.p[0] + 7, C.p[2] + 7);
    }
    if (this.attacking(a)) {
      if (C.s === 'held' && C.by === a.id) return this.canSet(a) && this.inSite(p) === this.plan && dist(p, site(this.plan).p) < 3.5 ? { use: true, key: 'set', p } : site(this.plan);
      if (C.s === 'down') { const near = m.actors.filter(x => x.isBot && !x.dead && this.attacking(x)).sort((x, y) => dist(x.mover.p, C.p) - dist(y.mover.p, C.p))[0]; if (near === a) return { p: C.p, key: 'fetch' + C.p[0] }; }
      const i = m.actors.indexOf(a), B = this.blowIn(a); if (B) return B; return i % 5 === 4 && this.t > 45 ? spot('lurk', ...(m.world.def.mid || [-5, -10, 5, 6])) : site(this.plan);
    }
    const i = m.actors.filter(x => x.team === a.team).indexOf(a), k = i % 5; return k === 4 ? spot('mid', ...(m.world.def.mid || [-5, -19, 5, -8])) : site(k < 2 ? 'a' : 'b');
  }
  // soft walls round a site, nearest first, with a standing spot on each side
  soft(k) { const s = this.S[k], c = [(s[0] + s[2]) / 2, 0, (s[1] + s[3]) / 2]; return (this.softs ||= {})[k] ||= this.W.P.filter(p => p.k === 'soft').map(p => { const [u, v] = p.n.map(j => this.m.world.nodes[j].p), i = dist(u, c) < dist(v, c); return { p, d: dist(p.c, c), inn: i ? u : v, out: i ? v : u }; }).sort((x, y) => x.d - y.d).slice(0, 5); }
  work(a, k, spot, i, key) { const p = this.W.P[i], d = Math.hypot(a.mover.p[0] - spot[0], a.mover.p[2] - spot[2]); if (d < 1.1) return { use: true, key: key + 'u', face: p.c, p: spot }; return { p: spot, key }; }
  prep(a) {      // defenders put plates up round their site before the attackers get in
    if (!this.W || this.attacking(a) || !(a.pl > 0) || this.t > (this.round === 1 ? 24 : 20)) return null; const i = this.m.actors.filter(x => x.team === a.team).indexOf(a), k = i % 5 < 2 ? 'a' : 'b', l = this.soft(k), n = i % 5 < 2 ? i % 5 : (i % 5) - 2; if (n > 1) return null;
    const t = l[n * 2 + (2 - a.pl)]; if (!t || t.p.s !== 'a') { if (a.pl > 0 && t) a.pl--; return null; } return this.work(a, 'plate', t.inn, t.p.i, 'plate' + t.p.i);
  }
  blowIn(a) {      // some attackers make their own way in
    if (!this.W) return null; const m = this.m; if (a.job?.k === 'wait') { if (m.time < a.job.t) return { p: a.job.p || a.mover.p, key: 'clear' }; a.job = { k: 'done' }; } if (a.job?.k === 'done' || !(a.bc > 0) || this.t < 25) return null;
    if (!a.job) { const l = this.soft(this.plan).filter(q => this.W.solid(q.p.i) && !m.actors.some(x => x !== a && x.job?.i === q.p.i)); a.job = Math.random() < 0.55 && l.length ? { k: 'blow', i: l[(Math.random() * Math.min(3, l.length)) | 0].p.i } : { k: 'done' }; if (a.job.k === 'done') return null; }
    const q = this.soft(this.plan).find(x => x.p.i === a.job.i); if (!q || !this.W.solid(a.job.i)) { a.job = { k: 'done' }; return null; } return this.work(a, 'charge', q.out, a.job.i, 'blow' + a.job.i);
  }
  clk() { return [this.phase, +this.t.toFixed(1)]; }
  setClk(c) { if (c[0] === 'live' && this.phase === 'buy') this.go('live', c[1]); if (c[0] === this.phase && Math.abs(this.t - c[1]) > 0.4) this.t = c[1]; }
  specTarget() { const l = this.m.actors.filter(a => !a.dead && !a.gone && a.team === this.m.me.team && !a.local); return l.length ? l[((this.spec % l.length) + l.length) % l.length] : null; }
}
function coreMesh() {
  const g = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: 0x2a2440 }), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.5, 2.2) }); for (const y of [0.04, 0.62]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.09, 8), dark); r.position.y = y; g.add(r); }
  for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.05), dark), a = i * Math.PI / 2 + 0.4; p.position.set(Math.cos(a) * 0.25, 0.33, Math.sin(a) * 0.25); g.add(p); } const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), lit); b.position.y = 0.34; g.add(b); g.userData.glow = b;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.34, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x9b7bff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); beam.position.y = 13; g.add(beam); g.userData.beam = beam; return g;
}
