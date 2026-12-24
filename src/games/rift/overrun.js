// OVERRUN: you against waves that keep growing. Clear one, pick a perk, do it again until you drop.
// Enemies come from a small pool of soldiers that get re-dressed as grunts, blades, heavies, snipers and bosses.
import { WEAPONS } from './data.js';
export const PERKS = [
  { id: 'dmg', name: 'Hot loads', desc: '20% more damage', icon: 'flame', max: 5, w: 3, color: '#ff7a5a' },
  { id: 'rate', name: 'Hair trigger', desc: 'Fire 15% faster', icon: 'bolt', max: 4, w: 2.6, color: '#ffd23a' },
  { id: 'mag', name: 'Deep mags', desc: '40% more rounds per magazine', icon: 'clip', max: 3, w: 2, color: '#ffd23a' },
  { id: 'rel', name: 'Quick hands', desc: 'Reload 25% faster', icon: 'clock', max: 3, w: 2, color: '#ffd23a' },
  { id: 'hp', name: 'Thick plating', desc: '30 more max health, and a full heal now', icon: 'heart', max: 4, w: 2.6, color: '#7be07b' },
  { id: 'leech', name: 'Siphon', desc: 'Every kill heals 7', icon: 'drop', max: 3, w: 2, color: '#7be07b' },
  { id: 'guard', name: 'Barrier cell', desc: 'Start each wave with 35 more shield', icon: 'shield', max: 3, w: 2, color: '#5ab8ff' },
  { id: 'head', name: 'Sharp eye', desc: 'Headshots hit 40% harder', icon: 'target', max: 3, w: 1.8, color: '#ff7a5a' },
  { id: 'crit', name: 'Lucky rounds', desc: '12% of hits do triple damage', icon: 'star', max: 3, w: 1.6, color: '#ff7a5a' },
  { id: 'chain', name: 'Arc rounds', desc: 'Kills zap the nearest enemies', icon: 'chain', max: 3, w: 1.6, color: '#c79bff' },
  { id: 'boom', name: 'Volatile', desc: 'Enemies blow up when they die', icon: 'skull', max: 3, w: 1.6, color: '#c79bff' },
  { id: 'drone', name: 'Gun drone', desc: 'A drone that shoots whoever you can see', icon: 'rocket', max: 3, w: 1.4, color: '#c79bff' },
  { id: 'pierce', name: 'Punch through', desc: 'Bullets go through the first enemy', icon: 'split', max: 1, w: 1.1, color: '#ff7a5a' },
  { id: 'speed', name: 'Light feet', desc: 'Move 9% faster', icon: 'boot', max: 3, w: 1.8, color: '#5ab8ff' },
  { id: 'cd', name: 'Overclock', desc: 'Q and E come back 25% sooner', icon: 'wind', max: 3, w: 1.6, color: '#5ab8ff' },
  { id: 'exec', name: 'Finisher', desc: 'Anyone under a quarter health drops dead', icon: 'hammer', max: 1, w: 1, color: '#ff7a5a' },
  { id: 'wind', name: 'Second wind', desc: 'Get back up once at half health', icon: 'plus', max: 1, w: 1.1, color: '#7be07b' },
];
const KIND = {
  grunt: { hp: 62, dmg: 1, sp: 0.86, size: 1, pts: 50, guns: ['smg', 'rifle', 'burst', 'pistol'] }, blade: { hp: 48, dmg: 0.52, sp: 1.12, size: 0.96, pts: 60, rush: true, melee: 'katana' },
  heavy: { hp: 230, dmg: 0.7, sp: 0.62, size: 1.2, pts: 160, guns: ['lmg', 'shotgun'] }, sniper: { hp: 70, dmg: 0.6, sp: 0.8, size: 1, pts: 90, guns: ['sniper'] }, boss: { hp: 900, dmg: 0.9, sp: 0.72, size: 1.42, pts: 1200, guns: ['lmg'], boss: true },
};
const rnd = l => l[(Math.random() * l.length) | 0], BOSS = ['WARDEN', 'IRONCLAD', 'THE FOREMAN', 'KINGPIN', 'OVERSEER'];

export class Overrun {
  // cb: wave(n, count, kind), clear(n), down(), boss(actor|null), perk(name)
  constructor(m, cb) { this.m = m; this.cb = cb; this.me = m.me; this.pool = m.actors.filter(a => a.isBot); m.run = this; this.reset(); }
  reset() {
    const me = this.me, m = this.m; Object.assign(this, { wave: 0, left: 0, toSpawn: [], score: 0, have: {}, kills: 0, mult: 1, multT: 0, wait: 1.2, state: 'wait', boss: null, windUsed: false, droneT: 0, spawnT: 0, huntT: 0 });
    for (const a of this.pool) { a.dead = true; a.gone = true; a.rig.root.visible = false; a.hp = 0; a.brain.target = null; } for (const p of m.projectiles) m.scene.remove(p.mesh); m.projectiles.length = 0; m.zones.length = 0; m.over = false; me.dead = false; me.kills = me.deaths = me.headshots = me.damage = me.streak = 0; me.med = 2; this.apply(); m.respawn(me, true); me.hp = me.maxHp;
  }
  apply() { const h = this.have, me = this.me, n = k => h[k] || 0; me.mods = { dmg: 1 + 0.2 * n('dmg'), rate: 1 + 0.15 * n('rate'), mag: 1 + 0.4 * n('mag'), rel: 0.75 ** n('rel'), head: 1 + 0.4 * n('head'), crit: 0.12 * n('crit'), speed: 1 + 0.09 * n('speed'), cd: 0.75 ** n('cd'), pierce: n('pierce') }; me.maxHp = 100 + 30 * n('hp'); }
  take(p) { this.apply(); if (p?.id === 'hp') this.me.hp = this.me.maxHp; if (p?.id === 'mag') { const w = this.me.weapon(); if (!w.melee) this.me.ammo[w.id] = this.me.magOf(w); } }
  next() {
    const w = ++this.wave, l = [], n = Math.min(42, Math.round(3 + w * 2.3)), blades = w > 5 && w % 5 === 3; this.state = 'fight';
    for (let i = 0; i < n; i++) { const r = Math.random(); l.push(blades ? 'blade' : w >= 4 && r < 0.10 + w * 0.012 ? 'heavy' : w >= 6 && r > 0.9 ? 'sniper' : w >= 3 && r < 0.2 + w * 0.025 ? 'blade' : 'grunt'); }
    if (w % 5 === 0) { l.length = Math.round(n * 0.6); l.splice(2, 0, 'boss'); } this.toSpawn = l; this.left = l.length; this.spawnT = 0; const me = this.me; me.shield = Math.min(150, me.shield + 35 * (this.have.guard || 0)); if (w > 1) me.med = Math.min(3, (me.med || 0) + 1); this.cb.wave(w, l.length, w % 5 === 0 ? 'boss' : blades ? 'blade' : '');
  }
  // out of sight, close enough to matter
  place() { const m = this.m, p = m.me.mover.p, eye = m.me.mover.eye(); let best = null, bs = -1e9; for (let i = 0; i < 26; i++) { const n = m.world.nodes[(Math.random() * m.world.nodes.length) | 0].p, d = Math.hypot(n[0] - p[0], n[2] - p[2]); if (d < 11) continue; const seen = m.world.los(eye, [n[0], n[1] + 1.2, n[2]]), s = -Math.abs(d - 24) - (seen ? 30 : 0) - Math.abs(n[1] - p[1]) * 2 + Math.random() * 6; if (s > bs) { bs = s; best = n; } } return best || m.world.randomNode().p; }
  spawn(kind) {
    const a = this.pool.find(q => q.gone); if (!a) return false; const K = KIND[kind], w = this.wave, m = this.m, t = Math.min(1, (w - 1) / 14), p = this.place(), gun = K.guns ? rnd(K.guns) : 'pistol';
    a.kind = kind; a.maxHp = Math.round(K.hp * (1 + 0.075 * (w - 1))); a.dmgK = K.dmg * (0.2 + 0.028 * Math.min(24, w)); a.size = K.size; a.speedK = K.sp * (1 + 0.012 * w); a.primary = WEAPONS[gun].slot === 1 ? gun : 'smg'; a.secondary = WEAPONS[gun].slot === 2 ? gun : 'pistol'; a.meleeW = K.melee || 'knife'; a.name = K.boss ? BOSS[(w / 5 - 1) % BOSS.length] : { grunt: 'Grunt', blade: 'Blade', heavy: 'Heavy', sniper: 'Sniper' }[kind]; a.gone = false; a.revealUntil = 0;
    a.spawn([p[0], p[1] + 0.05, p[2]], Math.atan2(p[0] - m.me.mover.p[0], p[2] - m.me.mover.p[2])); a.hp = a.maxHp; a.protect = 0.3; a.slot = K.rush ? 3 : WEAPONS[gun].slot; a.refreshGun(); a.rig.root.scale.setScalar(K.size); const b = a.brain; b.rush = !!K.rush; b.d = { react: 0.62 - 0.36 * t, aim: 2.6 + 4 * t, err: 0.12 - 0.08 * t, burst: 0.3 + 0.4 * t }; b.target = null; b.path = null; b.lastSeen = [...m.me.mover.p]; b.lastSeenT = m.time; if (K.boss) { this.boss = a; this.cb.boss(a); } return true;
  }
  add(n) { const g = Math.round(n * this.mult); this.score += g; return g; }
  killed(v, k, head) {
    if (!v.isBot) return; const mine = k === this.me, K = KIND[v.kind] || KIND.grunt, m = this.m, h = this.have, p = v.mover.p; this.left--; v.respawnT = 2.4; if (v === this.boss) { this.boss = null; this.cb.boss(null); }
    if (!mine) return 0; this.kills++; this.mult = Math.min(8, this.mult + (head ? 0.35 : 0.2)); this.multT = 5; const pts = this.add(K.pts * (head ? 1.5 : 1)), me = this.me; if (h.leech && !me.dead) me.hp = Math.min(me.maxHp, me.hp + 7 * h.leech);
    if (this.kills % 14 === 0) m.streakReward(me, this.kills % 28 ? { id: 'over', name: 'OVERDRIVE', text: 'More damage, speed and fire rate for 10s' } : { id: 'storm', name: 'ARC STORM', text: 'Lightning hits every enemy in sight' });
    const c = [p[0], p[1] + 1.1, p[2]], near = r => this.pool.filter(e => !e.dead && e !== v && Math.hypot(e.mover.p[0] - p[0], e.mover.p[1] - p[1], e.mover.p[2] - p[2]) < r);
    if (h.chain && !this.zap) { this.zap = true; setTimeout(() => { this.zap = false; for (const e of near(13).slice(0, h.chain)) { const q = e.mover.p; m.fx.bolt?.(c, [q[0], q[1] + 1.1, q[2]]); m.applyHit(me, e, { id: 'storm', dmg: 55, head: 1 }, false, 0); } }, 70); }
    if (h.boom && !this.bang) { this.bang = true; setTimeout(() => { this.bang = false; m.fx.sphere(c, 3.4 + h.boom * 0.6, 0xff9a3a, 0.3, 0.5); m.fx.spark(c, 24, [1, 0.6, 0.2], 9); for (const e of near(3.4 + h.boom * 0.6)) m.applyHit(me, e, { id: 'shock', dmg: 30 + 25 * h.boom, head: 1 }, false, 0); }, 60); }
    return pts;
  }
  // true = you got back up
  lastChance() { if (this.have.wind && !this.windUsed) { this.windUsed = true; const me = this.me; me.hp = me.maxHp * 0.5; me.protect = 2; this.m.streakReward(me, { id: 'over', name: 'SECOND WIND', text: 'Back on your feet' }); return true; } return false; }
  step(dt) {
    const m = this.m, me = this.me; this.multT -= dt; if (this.multT <= 0 && this.mult > 1) this.mult = Math.max(1, this.mult - dt * 1.5); if (me.dead) { if (this.state !== 'down') { this.state = 'down'; this.wait = 1.7; this.cb.boss(null); } else if ((this.wait -= dt) <= 0 && !this.ended) { this.ended = true; this.cb.down(); } return; } this.ended = false;
    // stay out of trouble for a few seconds and health creeps back to 60%
    this.calm = me.hp < (this.hp0 ?? me.hp) ? 0 : (this.calm || 0) + dt; if (this.calm > 3.5 && me.hp < me.maxHp * 0.6) me.hp = Math.min(me.maxHp * 0.6, me.hp + dt * 11); this.hp0 = me.hp;
    if (this.state === 'wait') { if ((this.wait -= dt) <= 0) this.next(); return; } if (this.state !== 'fight') return;
    const alive = this.pool.reduce((n, a) => n + (a.dead ? 0 : 1), 0), cap = Math.min(this.pool.length, 3 + Math.floor(this.wave * 0.4)); this.spawnT -= dt; if (this.toSpawn.length && alive < cap && this.spawnT <= 0) { if (this.spawn(this.toSpawn[0])) this.toSpawn.shift(); this.spawnT = 0.35 + Math.random() * 0.5; }
    if ((this.huntT -= dt) <= 0) { this.huntT = 1; for (const a of this.pool) if (!a.dead) { a.brain.lastSeen = [...me.mover.p]; a.brain.lastSeenT = m.time; if (this.left <= 3) a.revealUntil = m.time + 1.3; } }
    if (this.have.drone && (this.droneT -= dt) <= 0) { this.droneT = 0.62 / this.have.drone; const eye = me.mover.eye(); let t = null, bd = 34; for (const e of this.pool) if (!e.dead) { const q = e.mover.p, d = Math.hypot(q[0] - eye[0], q[2] - eye[2]); if (d < bd && m.world.los(eye, [q[0], q[1] + 1.2, q[2]])) { bd = d; t = e; } } if (t) { const q = t.mover.p, y = me.mover.yaw; m.fx.tracer([eye[0] + Math.cos(y) * 0.7, eye[1] + 0.55, eye[2] - Math.sin(y) * 0.7], [q[0], q[1] + 1.2 * t.size, q[2]]); m.applyHit(me, t, { id: 'drone', dmg: 17, head: 1 }, false, 0); } }
    if (this.left <= 0 && !this.toSpawn.length) { this.state = 'clear'; me.hp = Math.min(me.maxHp, me.hp + me.maxHp * 0.5); this.add(200 + this.wave * 60); this.cb.clear(this.wave); }
  }
  go() { this.state = 'wait'; this.wait = 0.9; }
}
