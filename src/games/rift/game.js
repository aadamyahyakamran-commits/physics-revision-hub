// Match simulation: actors, weapons, damage, abilities, scoring.
import * as THREE from 'three';
import { Mover, PACE } from './mover.js';
import * as CH from './chars.js';
import { WEAPONS, AGENTS, BOT_NAMES, skinById, SECONDARIES, MELEES } from './data.js';
import { makeCharacter, setRigGun, animateRig } from './models.js';
import * as R3 from './rig3d.js';
import { BotBrain } from './bot.js';
import { snd } from './fx.js';

const rand = (a, b) => a + Math.random() * (b - a);
// Gun Game: one kill per step, melee to finish
export const LADDER = ['rifle', 'smg', 'burst', 'shotgun', 'lmg', 'dmr', 'hornet', 'revolver', 'sniper', 'pistol', 'katana', 'knife'];
// killstreak rewards for real players
export const matchLimit = (mode, seats) => mode === 'gun' ? LADDER.length : mode === 'ffa' ? (seats <= 2 ? 10 : 20) : seats <= 2 ? 10 : seats <= 4 ? 20 : 40;
// charged by time and kills, one per agent, on Z
export const ULTS = { volt: { name: 'Arc Storm', desc: 'Lightning hits every enemy near you.' }, wraith: { name: 'Void Walk', desc: 'Vanish for 5 seconds. Faster, and nothing can hurt you, but you can\'t shoot.' }, bastion: { name: 'Fortress', desc: 'Raise walls all round you and gain 75 shield.' }, hawk: { name: 'Sky Strike', desc: 'Call three blasts down where you aim.' }, pulse: { name: 'Second Heart', desc: 'Fully heal your whole team and add 50 shield.' }, blaze: { name: 'Overdrive', desc: 'More damage, speed and fire rate for 10 seconds.' } };
export const STREAKS = { 3: { id: 'scan', name: 'RECON SWEEP', text: 'Enemies revealed for 6s' }, 5: { id: 'over', name: 'OVERDRIVE', text: 'More damage, speed and fire rate for 10s' }, 8: { id: 'storm', name: 'ARC STORM', text: 'Lightning hits every enemy in sight' } };

const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _cp = new THREE.Vector3(), _sp = new THREE.Sphere();
export class Actor {
  constructor(m, o) {
    this.m = m;
    Object.assign(this, { id: o.id, name: o.name, team: o.team, isBot: !!o.isBot, local: !!o.local, owner: o.owner });
    this.agent = AGENTS.find(a => a.id === o.agent) || AGENTS[0];
    this.primary = WEAPONS[o.primary] ? o.primary : 'rifle';
    this.secondary = WEAPONS[o.secondary] ? o.secondary : 'pistol';
    this.meleeW = WEAPONS[o.melee] ? o.melee : 'knife';
    this.swingT = 0; this.swingDur = 0.4; this.swingW = null; this.burstLeft = 0;
    this.skins = o.skins || {};
    this.mover = new Mover(m.world, PACE[m.cfg.mode] || PACE.arena); this.recoilY = 0; this.ult = 0; this.voidT = 0; this.sprintOut = 0; this.landK = 0;
    this.maxHp = 100; this.mods = null; this.size = 1; this.dmgK = 1; this.speedK = 1; this.gone = false;   // mods = Overrun perks
    this.hp = 100; this.shield = 0; this.dead = false; this.respawnT = 0; this.protect = 0;
    this.slot = 1; this.ammo = { [this.primary]: WEAPONS[this.primary].mag, [this.secondary]: WEAPONS[this.secondary].mag };
    this.reloadT = 0; this.fireCd = 0; this.wantFire = false; this.firedHeld = false; this.shots = 0; this.recoil = 0;
    this.cd = { q: 0, e: 0 }; this.healT = 0; this.grapple = null; this.revealUntil = 0;
    this.kills = 0; this.deaths = 0; this.streak = 0; this.headshots = 0; this.damage = 0;
    this.scoped = false;
    // blue = your side, red = enemies, whichever team you're on
    this.side = this.local || (m.teams && this.team === m.myTeam) ? 'a' : 'b';
    this.rig = CH.ready ? CH.makeChar(this.agent, this.side, { shadow: m.shadows }) : R3.ready ? R3.makeAgentRig(this.agent, this.side) : makeCharacter(this.agent, this.side, null);
    this.idx = m.actors.length; this.simT = 0; this.animT = 0; this.over = 0; this.gg = 0; this.inView = true;
    m.scene.add(this.rig.root);
    this.refreshGun();
    this.net = null; this.snaps = []; this.off = null; this.rp = o.rp || 0; // where remote players were, by the sender's clock
    if (this.isBot && m.isAuthority) this.brain = new BotBrain(this, m, m.diff);
    this.stepT = 0;
  }
  weapon() { if (this.m.cfg.mode === 'gun') return WEAPONS[LADDER[Math.min(this.gg, LADDER.length - 1)]]; if (this.inv) return this.inv.gun(this); return WEAPONS[this.slot === 1 && this.primary !== 'none' ? this.primary : this.slot === 3 ? this.meleeW : this.secondary]; }
  magOf(w) { return this.mods ? Math.round(w.mag * this.mods.mag) : w.mag; }
  refreshGun() {
    const w = this.weapon();
    const sk = skinById(this.skins[w.id]);
    if (this.rig.u) CH.charGun(this.rig, w.id === 'none' ? null : R3.makeWorldGun(w.id, sk?.look), w.id); else if (this.rig.glb) R3.setGun(this.rig, w.id, sk?.look); else setRigGun(this.rig, w.id, sk?.look);
    this.rig.root.visible = !this.local || this.m.thirdPerson;
  }
  switchTo(slot) { if (this.inv ? !this.inv.has(slot) : slot === 1 && this.primary === 'none') return; if (this.slot === slot || this.useT > 0 || this.dead || this.m.cfg.mode === 'gun') return; this.slot = slot; this.reloadT = 0; this.fireCd = 0.35; this.scoped = false; this.refreshGun(); this.m.onSwitch?.(this); }
  startReload() {
    const w = this.weapon();
    if (w.melee || this.reloadT > 0 || this.ammo[w.id] >= this.magOf(w)) return;
    this.reloadT = w.reload * (this.mods?.rel ?? 1); this.scoped = false;
    if (this.local) snd.reload(this.reloadT);
  }
  spawn(p, yaw) {
    const mv = this.mover;
    mv.p = [...p]; mv.v = [0, 0, 0]; mv.yaw = yaw; mv.pitch = 0; mv.wall = null; mv.slide = 0; mv.crouch = false; mv.mantle = null; mv.fly = 0; mv.lean = 0; mv.stam = 1; mv.winded = false; this.voidT = 0; this.recoil = this.recoilY = 0; this.shots = 0;
    this.hp = this.maxHp; this.shield = 0; this.dead = false; this.protect = 1.6;
    this.ammo = {}; for (const w of [this.primary, this.secondary, this.weapon().id]) if (WEAPONS[w]) this.ammo[w] = this.magOf(WEAPONS[w]);
    this.swingT = 0; this.burstLeft = 0; this.over = 0;
    this.reloadT = 0; this.healT = 0; this.grapple = null; if (!this.m.rules) { this.cd.q = Math.min(this.cd.q, 2); this.cd.e = Math.min(this.cd.e, 2); }
    this.med = Math.max(this.med || 0, 1); // field medkits: at least one per life, max 3
    if (this.slot !== 1 && !this.m.rules) { this.slot = 1; this.refreshGun(); }
    this.rig.root.rotation.x = 0; if (this.rig.model) this.rig.model.rotation.set(0, 0, 0); if (this.rig.u) CH.stopAction(this.rig);
  }
  state() {
    const mv = this.mover, sp = mv.hspeed(); let mw = sp > 0.4 ? Math.atan2(-mv.v[0], -mv.v[2]) - mv.yaw : 0; mw -= Math.round(mw / 6.28318) * 6.28318;
    return { dive: mv.fly === 1, lean: mv.lean, move: mw, sprint: mv.sprint || (this.net && sp > 8), vy: mv.v[1], mantle: mv.mantle ? 1 : 0, glide: mv.fly > 0, scoped: this.scoped || this.ads, fire: this.wantFire, emote: this.emote, floor: this.floorY, p: mv.p, yaw: mv.yaw, pitch: mv.pitch, speed: mv.hspeed(), crouch: mv.crouch, slide: mv.slide > 0, air: !mv.grounded, wall: mv.wall ? 1 : 0, dead: this.dead, swing: this.swingT > 0 ? 1 - this.swingT / this.swingDur : 0, reload: this.reloadT > 0 && !this.weapon().melee ? Math.min(1, 1 - this.reloadT / this.weapon().reload) : 0, swingKind: WEAPONS[this.swingW]?.swing || 'punch', melee: !!this.weapon().melee };
  }
}

export class Match {
  constructor({ scene, world, fx, cfg, roster, myId, isAuthority, net, low = false }) {
    Object.assign(this, { scene, world, fx, cfg, myId, isAuthority, net });
    this.diff = cfg.diff;
    this.teams = cfg.mode === 'tdm' || cfg.mode === 'run' || cfg.mode === 'breach'; this.shadows = !low; this.rules = null;
    this.myTeam = roster.find(r => r.id === myId)?.team;
    this.botEvery = low ? 3 : 2; this.tick = 0; this.frameN = 0; this.camera = null;
    this.actors = [];
    this.time = 0; this.over = false; this.feed = []; this.score = { a: 0, b: 0 };
    this.projectiles = []; this.zones = []; this.tempPads = []; this.strikes = [];
    this.thirdPerson = false;
    for (const r of roster) this.addActor(r);
    this.me = this.actors.find(a => a.id === myId);
    this.limit = cfg.limit || matchLimit(cfg.mode, 8);
    this.duration = cfg.duration || 480;
    for (const a of this.actors) if (a.local || (a.isBot && isAuthority && cfg.mode !== 'run')) this.respawn(a, true);
  }
  // late: someone taking a seat while the match is running. They stay out of sight until we hear where they are
  addActor(r, late = false) {
    const a = new Actor(this, { ...r, local: r.id === this.myId });
    this.actors.push(a); if (!a.local && !this.owns(a)) { a.dead = a.gone = true; } if (this.rules?.seat) { this.rules.seat(a); if (late) a.dead = true; } else if (late && this.owns(a)) this.respawn(a, true);
    return a;
  }
  removeActor(id) {
    const i = this.actors.findIndex(a => a.id === id);
    if (i < 0) return; this.rules?.left?.(this.actors[i]);
    this.scene.remove(this.actors[i].rig.root);
    this.actors.splice(i, 1);
  }
  // a remote player's position arrived. Clocks differ, so track the quickest delivery seen and play everything back a little behind it
  snap(a, s, T) {
    const now = performance.now(), d = now - T, q = a.snaps, l = q[q.length - 1]; a.off = a.off == null || d < a.off || d > a.off + 2000 ? d : a.off + (d - a.off) * 0.01;
    if (l && T <= l.T) { if (l.T - T > 2000) q.length = 0; else return; } q.push({ T, p: s.p, yaw: s.yaw, pitch: s.pitch }); if (q.length > 12) q.shift();
    a.net = s; a.gone = false; a.seen = now;
  }
  isEnemy(a, b) { return this.teams ? a.team !== b.team : a !== b; }
  spawnPoint(a) {
    if (this.rules?.spawnFor) return this.rules.spawnFor(a);
    const sp = this.world.def.spawns, fr = this.world.def.free || [];
    let pool = !this.teams ? [...sp.a, ...sp.b, ...fr, ...this.world.nodes.filter((_, i) => i % 37 === 0).map(n => n.p)] : [...sp[a.team], ...(this.time > 5 ? fr : [])]; if (!pool.length) pool = this.world.nodes.filter((_, i) => i % 37 === 0).map(n => n.p);
    // farthest from enemies
    let best = pool[0], bd = -1;
    for (const p of pool) {
      let md = 1e9;
      for (const e of this.actors) if (!e.dead && e !== a && this.isEnemy(a, e)) md = Math.min(md, Math.hypot(e.mover.p[0] - p[0], e.mover.p[2] - p[2]));
      const sc = md + Math.random() * 6;
      if (sc > bd) { bd = sc; best = p; }
    }
    return best;
  }
  respawn(a, first) {
    const p = this.spawnPoint(a);
    // face the most open direction (leaning towards the middle of the map), never a wall or a crate
    const eye = [p[0], p[1] + 1.2, p[2]], toC = Math.atan2(p[0], p[2]);
    let yaw = toC, best = -1;
    for (let i = 0; i < 16; i++) {
      const y = i / 16 * Math.PI * 2, dir = [-Math.sin(y), 0, -Math.cos(y)];
      const h = this.world.ray(eye, dir, 22), low = this.world.ray([p[0], p[1] + 0.5, p[2]], dir, 22);
      const d = Math.min(h ? h.t : 22, low ? low.t * 1.4 : 22), sc = d * (1.15 + 0.85 * Math.cos(y - toC));
      if (sc > best) { best = sc; yaw = y; }
    }
    a.spawn([p[0], p[1] + 0.05, p[2]], yaw);
    if (a.local) this.onLocalSpawn?.(yaw, first);
  }

  // ---------- shooting
  fire(a) {
    const w = a.weapon();
    if (w.melee) return this.swing(a, w);
    if (a.reloadT > 0 || a.fireCd > 0 || a.dead || a.voidT > 0 || a.mover.mantle || a.mover.fly || a.sprintOut > 0) return false;
    if (w.pellets) return this.fireShotgun(a, w);
    if (a.ammo[w.id] <= 0) { if (a.local) snd.empty(); a.startReload(); a.fireCd = 0.25; return false; }
    if (!w.auto && a.firedHeld && !(w.burst && a.burstLeft > 0)) return false;
    a.firedHeld = true;
    a.ammo[w.id]--; a.fireCd = 60 / w.rpm * (a.over > 0 ? 0.75 : 1) / (a.mods?.rate || 1); a.shots++;
    if (w.burst) { if (a.burstLeft > 0) a.burstLeft--; else a.burstLeft = w.burst - 1; if (a.burstLeft === 0) a.fireCd = w.burstCd; }
    const mv = a.mover;
    // stand still (or crouch) and the gun goes where you point; run or jump and it doesn't
    const tac = this.cfg.mode === 'breach', strict = tac ? 1.5 : 1, moving = Math.min(1, Math.max(0, mv.hspeed() / mv.pace.run - 0.32) / 0.6);
    let spread = w.spread + moving * w.moveSpread * strict + (!mv.grounded ? w.airSpread * strict : 0) + Math.min(a.shots, 8) * w.recoil * 0.07;
    if (mv.crouch && mv.grounded) spread *= 0.75; if (tac && !a.isBot) spread = a.ads ? spread * 0.34 : spread * 1.25 + 0.016; else if (a.ads) spread *= 0.6;      // indoors, aim down the sights or spray wide
    if (w.id === 'sniper') spread = a.scoped ? moving * 0.02 + (!mv.grounded ? 0.08 : 0) : 0.06 + moving * 0.05;
    const eye = mv.eye();
    const sr = Math.sqrt(Math.random()) * spread, sa = Math.random() * 6.28318, A = this.aimOf(a, eye), yaw = A[0] + Math.cos(sa) * sr, pitch = A[1] + Math.sin(sa) * sr;
    let dir = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], res = this.trace(a, eye, dir, w.range);
    // near misses on bots bend onto them (never on real players)
    if (a.help && !res.actor) { const t = this.nearestBot(a, eye, yaw, pitch, 0.075); if (t) { const c = Math.cos(t.p); dir = [-Math.sin(t.y) * c, Math.sin(t.p), -Math.cos(t.y) * c]; res = this.trace(a, eye, dir, w.range); } }
    this.kickGun(a, w);
    if (a.local) this.onLocalShot?.(w);
    const end = res.point;
    this.shotFx(a, end, res); if (res.pen) { this.fx.impact(res.pen.q, res.pen.n); this.walls.hit(res.pen.i, w.dmg, a); }
    if (res.actor) { this.applyHit(a, res.actor, res.pen ? { ...w, dmg: w.dmg * 0.7 } : w, res.head, res.dist); if (a.mods?.pierce) { this.skip = res.actor; const r2 = this.trace(a, eye, dir, w.range); this.skip = null; if (r2.actor) { this.applyHit(a, r2.actor, w, r2.head, r2.dist); this.fx.tracer(end, r2.point); } } }
    this.net?.send({ t: 'shot', from: a.id, b: end.map(v => +v.toFixed(2)), w: w.id, n: res.n || null, hitActor: !!res.actor });
    if (a.ammo[w.id] === 0) setTimeout(() => a.startReload(), 150);
    return true;
  }
  // where a shot goes before spread: your view plus recoil. In third person it converges on what the crosshair covers
  aimOf(a, eye) {
    const mv = a.mover, c = a.local && this.thirdPerson ? this.camRay : null; if (!c) return [mv.yaw + a.recoilY, mv.pitch + a.recoil];
    const h = this.trace(a, c.o, c.d, 300), d = [h.point[0] - eye[0], h.point[1] - eye[1], h.point[2] - eye[2]]; return [Math.atan2(-d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))];
  }
  // recoil: climbs for the first shots, then sways side to side in the same pattern every time, so it can be learned
  kickGun(a, w) {
    const n = a.shots, k = (a.ads ? 0.78 : 1) * (a.mover.crouch ? 0.85 : 1) * (a.isBot ? 0.25 : 1), climb = w.climb || 8; a.recoil += w.recoil * (n <= climb ? 1 : 0.12) * k; if (w.auto && n > 4) a.recoilY += (w.side || w.recoil * 0.7) * Math.sin((n - 4) * 0.62) * k; a.kickT = 0.13; if (a.rig.u) a.rig.kick = 1;
  }
  fireShotgun(a, w) {
    if (a.ammo[w.id] <= 0) { if (a.local) snd.empty(); a.startReload(); a.fireCd = 0.25; return false; }
    if (a.firedHeld) return false;
    a.firedHeld = true; a.ammo[w.id]--; a.fireCd = 60 / w.rpm / (a.mods?.rate || 1);
    const mv = a.mover, eye = mv.eye();
    const cone = (a.ads ? w.adsSpread : w.spread) + (!mv.grounded ? w.airSpread : 0);
    const hits = new Map(), wp = new Map(), AA = this.aimOf(a, eye);
    for (let i = 0; i < w.pellets; i++) {
      const r = Math.sqrt(Math.random()) * cone, th = Math.random() * Math.PI * 2;
      const yaw = AA[0] + Math.cos(th) * r, pitch = AA[1] + Math.sin(th) * r;
      const dir = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
      const res = this.trace(a, eye, dir, w.range);
      this.shotFx(a, res.point, res, i > 0); if (res.pen) { if (i < 4) this.fx.impact(res.pen.q, res.pen.n); wp.set(res.pen.i, (wp.get(res.pen.i) || 0) + 45); }
      if (res.actor) { const h = hits.get(res.actor) || { n: 0, head: 0, dist: res.dist }; h.n++; if (res.head) h.head++; hits.set(res.actor, h); }
      if (i < 3) this.net?.send({ t: 'shot', from: a.id, b: res.point.map(v => +v.toFixed(2)), w: w.id, n: res.n || null, hitActor: !!res.actor });
    }
    for (const [i, d] of wp) this.walls.hit(i, d, a);
    for (const [e, h] of hits) {
      const fall = h.dist > w.falloff[0] ? w.falloff[1] : 1;
      const dmg = (h.n - h.head + h.head * w.head) * w.dmg * fall;
      this.applyHit(a, e, { id: w.id, dmg: Math.round(dmg), head: 1 }, h.head > 0, h.dist);
    }
    a.recoil += w.recoil;
    if (a.local) this.onLocalShot?.(w);
    if (a.ammo[w.id] === 0) setTimeout(() => a.startReload(), 150);
    return true;
  }
  // melee: hit the closest enemy inside the reach cone (with line of sight); backstabs and lunges
  swing(a, w, quick = false) {
    if (a.fireCd > 0 || a.dead || a.voidT > 0 || a.mover.fly || (a.swingT > 0 && !quick)) return false;
    if (!w.auto && a.firedHeld && !quick) return false;
    a.firedHeld = true;
    const dur = 60 / w.rpm;
    a.fireCd = dur; a.swingT = dur; a.swingDur = dur; a.swingW = w.id; a.reloadT = 0;
    const mv = a.mover, eye = mv.eye();
    const dir = [-Math.sin(mv.yaw) * Math.cos(mv.pitch), Math.sin(mv.pitch), -Math.cos(mv.yaw) * Math.cos(mv.pitch)];
    let best = null, bd = 1e9;
    for (const e of this.actors) {
      if (e === a || e.dead || !this.isEnemy(a, e)) continue;
      const c = [e.mover.p[0], e.mover.p[1] + 1.1, e.mover.p[2]];
      const d = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]], L = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
      const reach = w.reach + (w.lunge || 0);
      if (L > reach + 0.4) continue;
      const dot = (d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) / L;
      if (dot < (L > w.reach ? 0.9 : w.cone)) continue;
      if (!this.world.los(eye, c)) continue;
      if (L < bd) { bd = L; best = e; }
    }
    if (best && bd > w.reach && w.lunge && this.owns(a)) {   // katana lunge closes the gap
      const d = [best.mover.p[0] - mv.p[0], best.mover.p[2] - mv.p[2]], L = Math.hypot(d[0], d[1]) || 1;
      mv.v[0] = d[0] / L * 19; mv.v[2] = d[1] / L * 19; mv.v[1] = Math.max(mv.v[1], 2);
      a.pendingHit = { e: best, t: 0.16, w };
    } else if (best && bd <= w.reach + 0.4) this.meleeHit(a, best, w);
    else if (this.walls && !best) { const h = this.world.ray(eye, dir, 2.1), i = h?.box.panel; if (i !== undefined) { const p = [eye[0] + dir[0] * h.t, eye[1] + dir[1] * h.t, eye[2] + dir[2] * h.t]; this.fx.puff(p, h.n, 0.7, 0x8d8778); snd.thud(1, 0); this.walls.hit(i, w.id === 'hammer' ? 700 : 240, a); } }
    if (a.local) this.onLocalSwing?.(w, !!best);
    snd.swing?.(w.id, a.local ? 1 : 0.5);
    this.net?.send({ t: 'melee', from: a.id, w: w.id });
    return true;
  }
  meleeHit(a, e, w) {
    if (e.dead) return;
    const ey = e.mover.yaw, fwd = [-Math.sin(ey), -Math.cos(ey)];
    const to = [e.mover.p[0] - a.mover.p[0], e.mover.p[2] - a.mover.p[2]], L = Math.hypot(...to) || 1;
    const back = (fwd[0] * to[0] + fwd[1] * to[1]) / L > 0.45;
    const dmg = Math.round(w.dmg * (back ? w.back : 1));
    if (w.knock && this.owns(e)) { e.mover.v[0] += to[0] / L * w.knock; e.mover.v[2] += to[1] / L * w.knock; e.mover.v[1] += 4; }
    this.fx.blood([e.mover.p[0], e.mover.p[1] + 1.2, e.mover.p[2]]);
    snd.slice?.(w.id);
    this.applyHit(a, e, { id: w.id, dmg, head: 1 }, back, L);
  }
  quickMelee(a) {
    const w = WEAPONS[a.meleeW];
    if (a.weapon().melee) return this.swing(a, w);
    if (a.fireCd > 0.05 || a.dead) return false;
    a.fireCd = 0; const ok = this.swing(a, w, true);
    if (ok) a.quickT = 60 / w.rpm;
    return ok;
  }
  shotFx(a, end, res, quiet = false) {
    const muzzle = a.local && !this.thirdPerson ? this.vmMuzzle?.() : null;
    const start = muzzle || (a.inView && a.rig.gun ? new THREE.Vector3().setFromMatrixPosition(a.rig.gun.userData.muzzle.matrixWorld).toArray() : roughMuzzle(a));
    this.fx.tracer(start, end);
    if (res.n) this.fx.impact(end, res.n);
    else if (res.hitActor || res.actor) this.fx.blood(end);
    if (!a.local && !quiet) {
      const me = this.me?.mover.p || [0, 0, 0];
      const d = Math.hypot(me[0] - a.mover.p[0], me[2] - a.mover.p[2]);
      snd.shot(a.weapon().id, Math.max(0.05, 1 - d / 60) * 0.75, this.panTo(a.mover.p), d);
      a.shotAt = this.time;
      if (a.rig.gun && a.inView) this.fx.flash(a.rig.gun.userData.muzzle);
    }
  }
  trace(a, o, d, range) {
    let wall = this.world.ray(o, d, range, true), pen = null;
    if (wall && this.walls && wall.box.panel !== undefined && this.walls.P[wall.box.panel].s === 'a') { const i = wall.box.panel, k = this.world.panel[i], t = wall.t; pen = { i, t, n: wall.n, q: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] }; this.world.off[k] = 1; wall = this.world.ray(o, d, range, true); this.world.off[k] = 0; }      // thin walls and boards don't stop bullets
    let maxT = wall ? wall.t : range, hitA = null, head = false;
    for (const e of this.actors) {
      if (e === a || e.dead || e === this.skip || !this.isEnemy(a, e)) continue;
      const mv = e.mover, crouch = mv.crouch || mv.slide > 0, z = e.size;
      // head sphere
      const ln = mv.lean ? mv.lean * 0.4 : 0, hc = [mv.p[0] + Math.cos(mv.yaw) * ln, mv.p[1] + (crouch ? 0.98 : 1.66) * z - Math.abs(ln) * 0.18, mv.p[2] - Math.sin(mv.yaw) * ln];
      const th = raySphere(o, d, hc, 0.21 * z);
      if (th != null && th < maxT) { maxT = th; hitA = e; head = true; }
      const tb = rayBox(o, d, [mv.p[0] - 0.36 * z, mv.p[1], mv.p[2] - 0.36 * z], [mv.p[0] + 0.36 * z, mv.p[1] + (crouch ? 0.85 : 1.48) * z, mv.p[2] + 0.36 * z]);
      if (tb != null && tb < maxT) { maxT = tb; hitA = e; head = false; }
    }
    const point = [o[0] + d[0] * maxT, o[1] + d[1] * maxT, o[2] + d[2] * maxT];
    if (pen && pen.t > maxT) pen = null; return { point, actor: hitA, head, dist: maxT, n: hitA ? null : wall?.n, pen };
  }
  // the bot closest to where you're looking, within a cone, that you can actually see
  nearestBot(a, eye, yaw, pitch, cone) {
    let best = null, bs = cone;
    for (const e of this.actors) {
      if (!e.isBot || e.dead || e.gone || !this.isEnemy(a, e)) continue; const q = e.mover.p, dx = q[0] - eye[0], dz = q[2] - eye[2], dy = q[1] + (e.mover.crouch ? 0.6 : 1.1) * (e.size || 1) - eye[1], d = Math.hypot(dx, dz); if (d < 0.8 || d > 60) continue;
      const y = Math.atan2(-dx, -dz), p = Math.atan2(dy, d); let g = y - yaw; g -= Math.round(g / 6.28318) * 6.28318; const n = Math.hypot(Math.max(0, Math.abs(g) - 0.34 / d), Math.max(0, Math.abs(p - pitch) - 0.6 / d)); if (n < bs && this.world.los(eye, [q[0], eye[1] + dy, q[2]])) { bs = n; best = { e, y, p, dy: g, dp: p - pitch, off: n, d }; }
    }
    return best;
  }
  applyHit(from, to, w, head, dist) {
    const X = from.mods, crit = X && Math.random() < X.crit; let dmg = w.dmg * (head && !(this.run && from.isBot) ? w.head * (X?.head || 1) : 1) * (from.over > 0 ? 1.35 : 1) * (from.dmgK || 1) * (X ? X.dmg * (crit ? 3 : 1) : 1);
    if (w.falloff && !w.pellets && dist > w.falloff[0]) dmg *= w.falloff[1];
    dmg = Math.round(dmg); if (head && w.slot && !w.melee && this.cfg.mode === 'breach' && !from.isBot) dmg = Math.max(dmg, 200); if (this.run?.have.exec && from.local && to.kind !== 'boss' && to.hp - dmg < to.maxHp * 0.25) dmg = Math.max(dmg, Math.ceil(to.hp));
    if (from.local) this.onLocalHit?.(to, dmg, head, to.hp + to.shield - dmg <= 0);
    // authority over the victim: owner client (humans) or host (bots)
    if (this.owns(to)) this.damage(to, dmg, from, head, w.id);
    else { if (this.owns(from) && !to.dead && !(to.protect > 0)) from.damage += Math.min(dmg, Math.max(0, to.hp) + (to.shield || 0)); this.net?.send({ t: 'hit', to: to.id, from: from.id, dmg, head, w: w.id }); }
  }
  owns(a) { return a.local || (a.isBot && this.isAuthority); }
  damage(to, dmg, from, head, weapon) {
    if (to.dead || to.protect > 0 || to.voidT > 0 || this.over || this.rules?.safe?.(to)) return;
    if (from) from.damage += Math.min(dmg, Math.max(0, to.hp) + (to.shield || 0));      // other players send their own total, which replaces this
    if (to.shield > 0) { const s = Math.min(to.shield, dmg); to.shield -= s; dmg -= s; }
    to.hp -= dmg;
    if (from) { to.lastHitBy = from.id; }
    if (to.rig.u) to.rig.flinch = 1; if (to.local) this.onLocalHurt?.(from, dmg);
    if (to.isBot && to.brain && from && !to.brain.target && from !== to) { to.brain.lastSeen = [...from.mover.p]; to.brain.lastSeenT = this.time; }
    if (to.hp <= 0 && to.local && this.run?.lastChance()) return;
    if (to.hp <= 0) {
      const killer = from || this.actors.find(x => x.id === to.lastHitBy);
      this.kill(to.id, killer?.id || null, head, weapon);
      this.net?.send({ t: 'kill', victim: to.id, killer: killer?.id || null, head, w: weapon });
    }
  }
  kill(victimId, killerId, head, weapon) {
    const v = this.actors.find(a => a.id === victimId);
    if (!v || v.dead) return;
    const k = this.actors.find(a => a.id === killerId);
    v.dead = true; v.hp = 0; v.deaths++; v.streak = 0; v.respawnT = this.teams ? 3.4 : 2.6; v.reloadT = 0; v.grapple = null; v.mover.wall = null; v.over = 0; v.killedBy = k && k !== v ? k : null;
    v.fallYaw = k ? Math.atan2(v.mover.p[0] - k.mover.p[0], v.mover.p[2] - k.mover.p[2]) : 0;
    if (k && k !== v) {
      k.kills++; k.streak++; if (head) k.headshots++; if (!this.run) k.med = Math.min(3, (k.med || 0) + 1);
      if (this.cfg.mode === 'gun' && k.gg < LADDER.length) { k.gg++; const nw = k.weapon(); k.ammo[nw.id] = nw.mag; k.reloadT = 0; k.fireCd = 0.25; k.scoped = false; k.refreshGun(); this.onSwitch?.(k); }
      if (!this.run) this.charge(k, 16);
      if (this.cfg.mode === 'tdm') this.score[k.team]++;
    } else if (this.cfg.mode === 'tdm') this.score[v.team === 'a' ? 'b' : 'a']++;
    this.feed.unshift({ k: k?.name || '', kt: k?.team, v: v.name, vt: v.team, head, w: weapon, t: this.time, mine: k?.local || v.local });
    this.feed = this.feed.slice(0, 6);
    this.lastPts = this.run?.killed(v, k, head); this.rules?.killed(v, k, head, weapon); this.onKill?.(k, v, head);
    if (this.isAuthority) this.checkEnd();
  }
  checkEnd() {
    if (this.over || this.cfg.mode === 'run' || this.rules) return;
    const top = Math.max(...this.actors.map(a => a.kills));
    const reached = !this.teams ? (this.cfg.mode === 'gun' ? this.actors.some(a => a.gg >= LADDER.length) : top >= this.limit) : Math.max(this.score.a, this.score.b) >= this.limit;
    if (reached || this.time >= this.duration) { this.end(); this.net?.send({ t: 'end', score: this.score }); }
  }
  end() { if (this.over) return; this.over = true; this.onEnd?.(); }

  // ---------- ultimates
  charge(a, n) { const was = a.ult; a.ult = Math.min(100, a.ult + n); if (a.local && was < 100 && a.ult >= 100) this.onUlt?.(); }
  useUlt(a) {
    if (a.dead || a.ult < 100 || this.over || this.run || a.mover.fly || this.rules?.frozen?.(a)) return false; a.ult = 0; const mv = a.mover, eye = mv.eye(), A = this.aimOf(a, eye), d = [-Math.sin(A[0]) * Math.cos(A[1]), Math.sin(A[1]), -Math.cos(A[0]) * Math.cos(A[1])], h = this.trace(a, eye, d, 90);
    let p = h.point; const dn = this.world.ray([p[0] - d[0] * 0.3, p[1] + 0.3, p[2] - d[2] * 0.3], [0, -1, 0], 40); if (dn) p = [p[0], p[1] + 0.3 - dn.t, p[2]]; const id = a.agent.id; this.runUlt(a, id, p, mv.yaw); this.net?.send({ t: 'abil', id: 'ult', k: id, from: a.id, p: p.map(v => +v.toFixed(2)), yaw: +mv.yaw.toFixed(3) }); this.onUlted?.(a, ULTS[id]); return true;
  }
  runUlt(a, id, p, yaw) {
    const mine = this.owns(a), c = a.mover.p, eye = a.mover.eye();
    if (id === 'volt') { if (mine) for (const e of this.actors) { if (e.dead || e.gone || !this.isEnemy(a, e)) continue; const q = [e.mover.p[0], e.mover.p[1] + 1.2, e.mover.p[2]], L = Math.hypot(q[0] - eye[0], q[2] - eye[2]); if (L > 26 && !(L < 45 && this.world.los(eye, q))) continue; const r = this.world.ray(q, [0, 1, 0], 14); this.fx.bolt?.([q[0], q[1] + (r ? r.t : 12), q[2]], q); this.applyHit(a, e, { id: 'storm', dmg: 85, head: 1 }, false, 0); } this.fx.sphere(eye, 9, 0xc6ff2e, 0.5, 0.35); snd.boom(); }
    else if (id === 'wraith') { a.voidT = 5; this.fx.sphere(eye, 1.4, 0x9b7bff, 0.5); }
    else if (id === 'bastion') { const s = 3.1, y = c[1], mk = (x0, z0, x1, z1) => this.addBarrier({ min: [c[0] + x0, y, c[2] + z0], max: [c[0] + x1, y + 2.4, c[2] + z1], mat: 'barrier' }, 11); mk(-s, -s - 0.15, s, -s + 0.15); mk(-s, s - 0.15, s, s + 0.15); mk(-s - 0.15, -s, -s + 0.15, s); mk(s - 0.15, -s, s + 0.15, s); if (mine) a.shield = Math.min(150, a.shield + 75); this.fx.sphere(eye, 3, 0x36dcff, 0.5, 0.4); }
    else if (id === 'hawk') { for (let i = 0; i < 3; i++) this.strikes.push({ t: 1 + i * 0.45, p: [p[0] + [0, 2.6, -2.4][i], p[1], p[2] + [0, -2.2, 2.6][i]], a, warn: false }); }
    else if (id === 'pulse') { for (const e of this.actors) if (!e.dead && !this.isEnemy(a, e)) { this.fx.sphere(e.mover.eye(), 1.3, 0x5dffb0, 0.6, 0.4); if (this.owns(e)) { e.hp = e.maxHp; e.shield = Math.min(150, e.shield + 50); } } if (!this.teams && mine) a.hp = a.maxHp; }
    else if (id === 'blaze') { a.over = 10; this.fx.ring(c, 0xff5a1a, 4); }
  }
  // ---------- killstreaks
  streakReward(a, r) {
    if (r.id === 'scan') { for (const e of this.actors) if (this.isEnemy(a, e)) e.revealUntil = this.time + 6; }
    if (r.id === 'over') a.over = 10;
    if (r.id === 'storm') {
      const eye = a.mover.eye();
      for (const e of this.actors) {
        if (e.dead || !this.isEnemy(a, e)) continue;
        const c = [e.mover.p[0], e.mover.p[1] + 1.2, e.mover.p[2]];
        if (Math.hypot(c[0] - eye[0], c[2] - eye[2]) > 45) continue;
        const roof = this.world.ray(c, [0, 1, 0], 12);
        this.fx.bolt?.([c[0], c[1] + (roof ? roof.t : 10), c[2]], c);
        this.applyHit(a, e, { id: 'storm', dmg: 80, head: 1 }, false, 0);
      }
      snd.boom();
    }
    if (a.local) this.onStreak?.(r);
    this.net?.send({ t: 'abil', id: 'streak', k: r.id, from: a.id });
  }
  // ---------- abilities
  // medkit: 50 health over ~2 s, earned back with kills
  useMed(a) {
    if (a.dead || this.over || !(a.med > 0) || a.hp >= a.maxHp || a.healT > 0) return false;
    a.med--; a.healT = 2.15;
    this.fx.sphere(a.mover.eye(), 1.1, 0x5dffb0, 0.45, 0.35);
    if (a.local) snd.pad();
    this.net?.send({ t: 'abil', id: 'heal', from: a.id });
    return true;
  }
  useAbility(a, key) {
    if (a.dead || a.cd[key] > 0 || this.over || a.mover.fly || a.voidT > 0 || this.rules?.noAbil?.(a, key)) return false;
    const ab = a.agent[key];
    a.cd[key] = ab.cd * (a.mods?.cd ?? this.rules?.cdK ?? 1);
    const mv = a.mover, eye = mv.eye();
    const dir = [-Math.sin(mv.yaw) * Math.cos(mv.pitch), Math.sin(mv.pitch), -Math.cos(mv.yaw) * Math.cos(mv.pitch)];
    const flat = [-Math.sin(mv.yaw), 0, -Math.cos(mv.yaw)];
    if (a.local) snd.ability();
    const send = (extra = {}) => this.net?.send({ t: 'abil', id: ab.id, from: a.id, ...extra });
    switch (ab.id) {
      case 'dash': mv.v[0] = flat[0] * 19; mv.v[2] = flat[2] * 19; mv.v[1] = Math.max(mv.v[1], 2.5); this.fx.ring(mv.p, 0xc6ff2e, 3); break;
      case 'blink': {
        const hit = this.world.ray(eye, dir, 9);
        let t = hit ? hit.t - 0.7 : 9;
        for (; t > 0; t -= 0.5) {
          const p = [eye[0] + dir[0] * t, eye[1] + dir[1] * t - 1.6, eye[2] + dir[2] * t];
          if (!mv.blocked(p, mv.height())) { this.fx.sphere(mv.eye(), 0.8, 0x9b7bff, 0.4); mv.p = p; mv.v[1] = Math.max(0, mv.v[1]); break; }
        }
        this.fx.sphere(mv.eye(), 0.8, 0x9b7bff, 0.4);
        break;
      }
      case 'overshield': a.shield = Math.min(100, a.shield + 50); this.fx.sphere(mv.eye(), 1.2, 0x36dcff, 0.5, 0.4); break;
      case 'heal': a.healT = 3; this.fx.sphere(mv.eye(), 1.2, 0x5dffb0, 0.6, 0.4); break;
      case 'updraft': mv.v[1] = 16.5; mv.grounded = false; this.fx.ring(mv.p, 0xff4d5e, 3); break;
      case 'recon': {
        const until = this.time + 4;
        for (const e of this.actors) if (this.isEnemy(a, e)) e.revealUntil = until;
        this.fx.ring(mv.p, 0xffa531, 40);
        send({ until: 4 });
        return true;
      }
      case 'grapple': {
        const hit = this.world.ray(eye, dir, 45);
        if (hit) a.grapple = { p: [eye[0] + dir[0] * hit.t, eye[1] + dir[1] * hit.t, eye[2] + dir[2] * hit.t], t: 0 };
        else a.cd[key] = 1;
        break;
      }
      case 'wall': {
        const hit = this.world.ray(eye, dir, 7);
        const dist = hit ? Math.max(2, hit.t - 0.5) : 6;
        const c = [eye[0] + flat[0] * dist, mv.p[1], eye[2] + flat[2] * dist];
        const alongX = Math.abs(flat[2]) > Math.abs(flat[0]);
        const bx = { min: [c[0] - (alongX ? 2.6 : 0.25), c[1], c[2] - (alongX ? 0.25 : 2.6)], max: [c[0] + (alongX ? 2.6 : 0.25), c[1] + 3, c[2] + (alongX ? 0.25 : 2.6)], mat: 'barrier' };
        this.addBarrier(bx, 8);
        send({ box: bx });
        return true;
      }
      case 'pad': {
        const p = [mv.p[0] + flat[0] * 1.6, mv.p[1], mv.p[2] + flat[2] * 1.6];
        this.addPad(p, flat, 12);
        send({ p, flat });
        return true;
      }
      case 'shock': case 'smoke': case 'fire': {
        const v = [dir[0] * 20, dir[1] * 20 + 4, dir[2] * 20];
        this.throwProj(a, ab.id, eye, v);
        send({ p: eye, v });
        return true;
      }
    }
    send();
    return true;
  }
  addBarrier(bx, life) { bx.until = this.time + life; this.world.dynamic.push(bx); this.fx.wall(bx, life); }
  addPad(p, flat, life) { const pad = { p, v: [flat[0] * 8, 17, flat[2] * 8], until: this.time + life }; this.world.def.pads.push(pad); this.tempPads.push(pad); this.fx.pad(p, life); }
  throwProj(a, kind, p, v) {
    const col = { shock: 0xc6ff2e, smoke: 0x9b7bff, fire: 0xff5a1f }[kind];
    this.projectiles.push({ owner: a, kind, p: [...p], v: [...v], t: 0, mesh: this.fx.projectile(col) });
  }
  remoteAbility(m) {
    const a = this.actors.find(x => x.id === m.from);
    if (!a) return;
    if (m.id === 'streak') { if (m.k === 'over') a.over = 10; } else if (m.id === 'ult') { this.runUlt(a, m.k, m.p, m.yaw); this.onUlted?.(a, ULTS[m.k]); }
    else if (m.id === 'wall') this.addBarrier(m.box, 8);
    else if (m.id === 'pad') this.addPad(m.p, m.flat, 12);
    else if (m.id === 'recon') { for (const e of this.actors) if (this.isEnemy(a, e)) e.revealUntil = this.time + m.until; }
    else if (m.p && m.v) this.throwProj(a, m.id, m.p, m.v);
    else if (m.id === 'heal' || m.id === 'overshield') this.fx.sphere(a.mover.eye(), 1.2, m.id === 'heal' ? 0x5dffb0 : 0x36dcff, 0.5, 0.4);
  }
  explode(pr) {
    const p = pr.p;
    if (pr.kind === 'shock') {
      this.fx.sphere(p, 5, 0xc6ff2e, 0.35, 0.5); this.fx.spark(p, 40, [0.8, 1, 0.3], 10); snd.boom(); if (this.walls && this.owns(pr.owner)) this.walls.blast(p, 2.6, 950); this.map?.flash?.(p[0], p[1] + 0.5, p[2], 18);
      for (const e of this.actors) {
        if (e.dead || !this.isEnemy(pr.owner, e)) continue;
        const c = [e.mover.p[0], e.mover.p[1] + 1, e.mover.p[2]];
        const d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]);
        if (d < 5 && this.world.los(p, c) && pr.owner.local) this.applyHit(pr.owner, e, { id: 'shock', dmg: Math.round(70 * (1 - d / 10)), head: 1 }, false, 0);
        else if (d < 5 && this.world.los(p, c) && pr.owner.isBot && this.isAuthority) this.applyHit(pr.owner, e, { id: 'shock', dmg: Math.round(70 * (1 - d / 10)), head: 1 }, false, 0);
      }
    } else if (pr.kind === 'smoke') {
      const sp = [p[0], p[1] + 1.4, p[2]];
      this.world.smokes.push({ p: sp, r: 4.6, until: performance.now() / 1000 + 9 });
      this.fx.smoke(sp, 4.6, 9);
    } else if (pr.kind === 'fire') {
      this.zones.push({ p: [...p], r: 3.6, until: this.time + 5, owner: pr.owner });
      this.fx.fire(p, 3.6, 5); snd.boom();
    }
  }

  // ---------- per-step update (dt fixed)
  step(dt, localInput) {
    if (this.over) return;
    this.time += dt; this.tick++;
    for (const a of this.actors) {
      a.fireCd -= dt; a.protect -= dt; a.cd.q = Math.max(0, a.cd.q - dt); a.cd.e = Math.max(0, a.cd.e - dt);
      a.kickT -= dt; const rk = Math.exp(-dt * (a.kickT > 0 ? 0.6 : 9)); a.recoil *= rk; a.recoilY *= rk; if (a.voidT > 0) a.voidT -= dt; if (!this.run && !a.dead) this.charge(a, dt * 0.5);
      if (a.mover.sprint) a.sprintOut = 0.14; else if (a.sprintOut > 0) a.sprintOut -= dt;
      if (a.swingT > 0) a.swingT -= dt; if (a.quickT > 0) a.quickT -= dt;
      if (a.pendingHit) { a.pendingHit.t -= dt; if (a.pendingHit.t <= 0) { const ph = a.pendingHit; a.pendingHit = null; const d = Math.hypot(ph.e.mover.p[0] - a.mover.p[0], ph.e.mover.p[2] - a.mover.p[2]); if (d < ph.w.reach + 0.6 && !a.dead) this.meleeHit(a, ph.e, ph.w); } }
      if (a.burstLeft > 0 && a.fireCd <= 0 && this.owns(a)) { if (a.weapon().burst) this.fire(a); else a.burstLeft = 0; }
      if (!a.wantFire && !(a.local && localInput?.fire)) { a.firedHeld = false; a.shots = Math.max(0, a.shots - dt * 12); }
      if (a.reloadT > 0) { a.reloadT -= dt; if (a.reloadT <= 0) { a.ammo[a.weapon().id] = a.magOf(a.weapon()); a.shots = 0; } }
      if (a.healT > 0 && !a.dead) { a.healT -= dt; a.hp = Math.min(a.maxHp, a.hp + 70 / 3 * dt); }
      if (a.over > 0) a.over -= dt;
      if (!this.owns(a)) continue;
      if (a.dead) {
        if (this.rules) continue; a.respawnT -= dt; if (this.run) { if (a.isBot && a.respawnT <= 0) a.gone = true; continue; }
        if (a.respawnT <= 0) this.respawn(a);
        continue;
      }
      if (this.rules?.hold?.(a, a.local ? localInput : null)) continue;
      let inp, sdt = dt;
      if (a.local) inp = localInput;
      else {   // bots think and move every 2nd or 3rd tick, staggered so the work is spread out
        a.simT += dt;
        if ((this.tick + a.idx) % (a.farBot ? this.botEvery * 3 : this.botEvery)) continue;
        sdt = a.simT; a.simT = 0;
        inp = a.brain.update(sdt);
      }
      if (this.rules?.frozen?.(a)) inp = { ...inp, fwd: 0, right: 0, jump: false, fire: false, sprint: false };
      a.mover.noSprint = a.wantFire || a.ads || a.scoped || a.reloadT > 0 && this.cfg.mode !== 'royale' && a.weapon().slot === 1 && a.weapon().id === 'lmg'; a.mover.speedMul = (a.voidT > 0 ? 1.35 : 1) * (a.use ? 0.5 : 1) * a.weapon().speedMul * (a.scoped ? 0.55 : a.ads ? 0.72 : 1) * (a.over > 0 ? 1.15 : 1) * a.speedK * (a.mods?.speed || 1);
      // grapple pull
      if (a.grapple) {
        const g = a.grapple, mv = a.mover; g.t += sdt;
        const d = [g.p[0] - mv.p[0], g.p[1] - mv.p[1] - 1, g.p[2] - mv.p[2]], L = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        if (L < 2 || g.t > 1.3) a.grapple = null;
        else { for (let i = 0; i < 3; i++) mv.v[i] += d[i] / L * 70 * sdt; mv.v[1] += 22 * sdt * 0.8; const sp = Math.hypot(...mv.v); if (sp > 26) mv.v = mv.v.map(x => x * 26 / sp); mv.grounded = false; }
      }
      a.mover.step(sdt, inp);
      if (a.local) a.wantFire = !!inp.fire;
      a.useWant = a.local ? !!inp.use : a.useWant; if (a.wantFire && !(a.useT > 0)) this.fire(a);
      // fire zones
      for (const z of this.zones) if (this.isEnemy(z.owner, a) && Math.hypot(a.mover.p[0] - z.p[0], a.mover.p[2] - z.p[2]) < z.r && Math.abs(a.mover.p[1] - z.p[1]) < 2) { a.burn = (a.burn || 0) + 30 * sdt; if (a.burn >= 5) { this.damage(a, 5, z.owner, false, 'fire'); a.burn = 0; } }
      // falling out of the map
      if (a.mover.p[1] < this.world.def.killY) this.damage(a, 999, null, false, 'fall');
    }
    this.run?.step(dt); this.rules?.step(dt); this.walls?.step(dt);
    for (let i = this.strikes.length - 1; i >= 0; i--) { const s = this.strikes[i]; s.t -= dt; if (!s.warn && s.t < 0.95) { s.warn = true; this.fx.ring(s.p, 0xffa531, 4.6); } if (s.t <= 0) { this.strikes.splice(i, 1); this.fx.bolt?.([s.p[0], s.p[1] + 40, s.p[2]], s.p); this.fx.sphere([s.p[0], s.p[1] + 1, s.p[2]], 4.6, 0xffa531, 0.45, 0.55); this.fx.spark([s.p[0], s.p[1] + 0.5, s.p[2]], 40, [1, 0.7, 0.3], 12); snd.boom(); if (this.owns(s.a)) for (const e of this.actors) { if (e.dead || !this.isEnemy(s.a, e)) continue; const d = Math.hypot(e.mover.p[0] - s.p[0], e.mover.p[2] - s.p[2]); if (d < 4.6 && Math.abs(e.mover.p[1] - s.p[1]) < 5) this.applyHit(s.a, e, { id: 'strike', dmg: Math.round(95 * (1 - d / 9)), head: 1 }, false, 0); } } }
    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt; pr.v[1] -= 18 * dt;
      const np = [pr.p[0] + pr.v[0] * dt, pr.p[1] + pr.v[1] * dt, pr.p[2] + pr.v[2] * dt];
      const d = [np[0] - pr.p[0], np[1] - pr.p[1], np[2] - pr.p[2]], L = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1e-6;
      const hit = this.world.ray(pr.p, d.map(x => x / L), L);
      if (hit) {
        pr.p = [pr.p[0] + d[0] / L * (hit.t - 0.05), pr.p[1] + d[1] / L * (hit.t - 0.05), pr.p[2] + d[2] / L * (hit.t - 0.05)];
        if (hit.n[1] > 0.5 || pr.t > 1.4 || pr.kind === 'shock') { this.explode(pr); this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue; }
        pr.v[hit.n.findIndex(x => x !== 0)] *= -0.4;
      } else pr.p = np;
      pr.mesh.position.set(...pr.p);
      if (pr.t > 2.2) { this.explode(pr); this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); }
    }
    // expire temp stuff
    this.zones = this.zones.filter(z => z.until > this.time);
    this.world.dynamic = this.world.dynamic.filter(b => b.until > this.time);
    if (this.tempPads.length) { const dead = this.tempPads.filter(p => p.until <= this.time); if (dead.length) { this.world.def.pads = this.world.def.pads.filter(p => !dead.includes(p)); this.tempPads = this.tempPads.filter(p => p.until > this.time); } }
    if (this.isAuthority && Math.floor(this.time) !== Math.floor(this.time - dt)) this.checkEnd();
  }
  // visual update every frame. Soldiers outside the view aren't posed or drawn; distant ones are
  // posed every other frame.
  animate(dt) {
    this.pathBudget = this.rules?.sight ? 2 : 1; this.frameN++;
    const cam = this.camera, me = this.me?.mover.p;
    if (cam) { cam.updateMatrixWorld(); _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv); _cp.setFromMatrixPosition(cam.matrixWorld); }
    for (const a of this.actors) {
      const mv = a.mover; a.farBot = !!(this.rules?.sight && a.isBot && me && (Math.abs(mv.p[0] - me[0]) > 75 || Math.abs(mv.p[2] - me[2]) > 75)); if (a.aboard) { a.rig.root.visible = a.inView = false; continue; } if (a.gone) { a.rig.root.visible = a.inView = false; continue; }
      if (a.net && !this.owns(a)) {
        const n = a.net, q = a.snaps, t = performance.now() - a.off - 100; let i = q.length - 1; while (i > 0 && q[i].T > t) i--;
        const A = q[i], B = q[i + 1];
        if (A) {
          let f = 0, C = A; if (B && t > A.T) { f = (t - A.T) / (B.T - A.T); C = B; if (Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]) > 4) f = 1; }   // blinks and respawns jump, everything else glides
          let dy = C.yaw - A.yaw; dy -= Math.round(dy / 6.28318) * 6.28318; const ex = B ? 0 : Math.max(0, Math.min(0.12, (t - A.T) / 1000)), v = n.v || [0, 0, 0];
          for (let j = 0; j < 3; j++) mv.p[j] = A.p[j] + (C.p[j] - A.p[j]) * f + (j === 1 ? 0 : v[j] * ex); mv.yaw = A.yaw + dy * f; mv.pitch = A.pitch + (C.pitch - A.pitch) * f;
        }
        mv.crouch = n.crouch; mv.lean = n.ln || 0; mv.slide = n.slide ? 1 : 0; mv.grounded = !n.air;
        mv.v = n.v || [0, 0, 0]; mv.fly = n.fly || 0;
      }
      if (a.local && !this.thirdPerson) { a.rig.root.visible = a.inView = false; continue; }
      let vis = true, far = 0;
      if (cam) { _sp.center.set(mv.p[0], mv.p[1] + 0.95, mv.p[2]); _sp.radius = 1.5; vis = _fr.intersectsSphere(_sp); far = _cp.distanceToSquared(_sp.center); }
      a.inView = vis; a.animT += dt;
      a.rig.root.visible = vis;
      if (vis && (far < 144 || ((this.frameN + a.idx) & 1) === 0)) {
        if (a.rig.u) { const s = a.state(), g = a.rig; CH.setLod(g, far < (this.shadows ? 420 : 80)); g.u.uFade.value = a.voidT > 0 ? (this.isEnemy(this.me || a, a) ? 0.12 : 0.45) : 1; if (s.air) { if (far < 900 && ((this.frameN + a.idx) & 3) === 0) { const h = this.world.ray([mv.p[0], mv.p[1] + 0.3, mv.p[2]], [0, -1, 0], 14); a.floorY = h ? mv.p[1] + 0.3 - h.t : undefined; } } else a.floorY = undefined; if (this.world.def.sun && far < 3600 && ((this.frameN + a.idx * 3) % 14 === 0 || g.lit === undefined)) g.lit = this.world.ray([mv.p[0], mv.p[1] + 1.1, mv.p[2]], this.world.def.sun, 40) ? 0.08 : 1; if (g.lit !== undefined) g.u.uLit.value += (g.lit - g.u.uLit.value) * Math.min(1, a.animT * 8); CH.animateChar(g, s, a.animT); const gl = mv.fly === 2; if (gl && !a.glider && this.makeGlider) { a.glider = this.makeGlider(a); g.root.add(a.glider); } if (a.glider) a.glider.visible = gl; } else if (a.rig.glb) R3.animateAgent(a.rig, a.state(), a.animT); else animateRig(a.rig, a.state(), a.animT);
        a.animT = 0;
      } else if (vis) { a.rig.root.position.set(mv.p[0], mv.p[1], mv.p[2]); }
      // footsteps for nearby enemies
      if (!a.local && !a.dead && mv.grounded && mv.hspeed() > (mv.pace.tac ? 3.4 : 5)) {
        a.stepT -= dt;
        if (a.stepT <= 0) { a.stepT = 0.34; if (me) { const d = Math.hypot(me[0] - mv.p[0], me[2] - mv.p[2]); if (d < 24) snd.step(0.14 * (1 - d / 24), this.panTo(mv.p)); } }
      }
    }
  }
  panTo(p) { const mv = this.me?.mover; if (!mv) return 0; const x = p[0] - mv.p[0], z = p[2] - mv.p[2], L = Math.hypot(x, z) || 1; return Math.max(-0.85, Math.min(0.85, (x * Math.cos(mv.yaw) - z * Math.sin(mv.yaw)) / L)); }
  dispose() {
    this.rules?.dispose?.(); this.walls?.dispose(); for (const a of this.actors) this.scene.remove(a.rig.root);
    for (const p of this.projectiles) this.scene.remove(p.mesh);
  }
}

function roughMuzzle(a) { const e = a.mover.eye(), y = a.mover.yaw; return [e[0] - Math.sin(y) * 0.6 + Math.cos(y) * 0.15, e[1] - 0.18, e[2] - Math.cos(y) * 0.6 - Math.sin(y) * 0.15]; }
function raySphere(o, d, c, r) {
  const oc = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
  const b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2];
  const cc = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : null;
}
function rayBox(o, d, mn, mx) {
  let t0 = 0, t1 = 1e9;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < mn[a] || o[a] > mx[a]) return null; continue; }
    let x = (mn[a] - o[a]) / d[a], y = (mx[a] - o[a]) / d[a];
    if (x > y) [x, y] = [y, x];
    t0 = Math.max(t0, x); t1 = Math.min(t1, y);
    if (t0 > t1) return null;
  }
  return t0 > 0 ? t0 : null;
}

const PRIM_W = ['rifle', 'rifle', 'smg', 'smg', 'burst', 'shotgun', 'shotgun', 'lmg', 'dmr', 'sniper'];
const pick = l => l[(Math.random() * l.length) | 0];
export function makeBots(n, teamOf, used = new Set()) {
  const out = [];
  const names = BOT_NAMES.filter(x => !used.has(x));
  for (let i = 0; i < n; i++) {
    const agent = AGENTS[(Math.random() * AGENTS.length) | 0];
    const r = Math.random();
    out.push({ id: 'bot' + i + '_' + Math.random().toString(36).slice(2, 5), name: names[i % names.length], team: teamOf(i), isBot: true, agent: agent.id, primary: pick(PRIM_W), secondary: pick(SECONDARIES), melee: pick(MELEES), skins: {} });
  }
  return out;
}
