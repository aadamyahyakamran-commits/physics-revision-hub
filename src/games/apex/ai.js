// Rivals. They follow the racing line at the speed the car can really carry there, draft, pull out to pass,
// brake later or earlier depending on the driver, and give each other (and you) room.
import { TYRES } from './physics.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const DRIVERS = [['Sami Rauf', 'RAU'], ['Leo Marchetti', 'MAR'], ['Tom Ashby', 'ASH'], ['Yuki Arata', 'ARA'], ['Nils Berg', 'BER'], ['Omar Haddad', 'HAD'], ['Kai Lindqvist', 'LIN'], ['Rafa Monteiro', 'MON'], ['Ivo Petrov', 'PET'], ['Dev Malhotra', 'MAL'], ['Jack Corrigan', 'COR'], ['Theo Laurent', 'LAU'], ['Bruno Salles', 'SAL'], ['Ahn Min-jun', 'AHN'], ['Hugo Reyes', 'REY'], ['Felix Brandt', 'BRA'], ['Zayn Karim', 'KAR'], ['Luca Ferri', 'FER'], ['Max Oduya', 'ODU']];
export const LEVELS = { rookie: { name: 'Rookie', pace: 0.765, spread: 0.07 }, club: { name: 'Club', pace: 0.85, spread: 0.055 }, pro: { name: 'Pro', pace: 0.892, spread: 0.045 }, elite: { name: 'Elite', pace: 0.945, spread: 0.035 } };
export class Rival {
  constructor(T, i, name, tag, team, num, pace) { Object.assign(this, { T, i, name, tag, team, num, base: pace, pace, s: 0, lat: 0, v: 0, off: 0, offT: 0, lap: 0, prog: 0, wear: 0, tyre: 'medium', nerve: Math.random(), form: 0, formT: 0, a: 0, h: 0, x: 0, y: 0, z: 0, vl: 0, done: 0, drs: 0, tow: 0, react: 0.12 + Math.random() * 0.25, spinF: 0, steer: 0, brake: 0, pit: null, stops: 0, last: 0, best: 0, bump: 0, think: Math.random() * 0.2, pass: 0 }); }
  place(s, lat) { this.s = this.T.wrap(s); this.lat = lat; this.off = this.offT = lat - this.T.get(this.T.e, s); this.v = 0; this.pose(0); return this; }
  // others: everyone else on the road, {s, lat, v, ref}
  step(dt, race, others) {
    const T = this.T, s = this.s, wet = race.wet, v = this.v; if (this.react > 0) { this.react -= dt; this.pose(dt); return; }
    this.formT -= dt; if (this.formT <= 0) { this.formT = 4 + Math.random() * 6; this.form = (Math.random() - 0.5) * 0.018; }
    const grip = (1 - 0.05 * this.wear * this.wear * 1.6) * (0.985 + (TYRES[this.tyre].mu - 1)) * (wet && this.tyre !== 'wet' ? 0.86 : wet ? 0.92 : 1); this.wear = Math.min(1, this.wear + dt * TYRES[this.tyre].wear * race.wearK * 1e-4 * (v / 60) * 0.62);
    let tv = T.get(T.v, s + v * 0.05) * (this.pace + this.form) * grip; if (Math.abs(this.off) > 1.2) tv *= 0.985; if (T.get(T.v, s + 20) > 80) tv += 6;       // flat out is flat out: the straight is decided by power
    // ---- traffic
    let ahead = null, gap = 1e9, room = [9, 9]; this.tow = 0; this.air = 0; const w = T.get(T.w, s) - 1.05;
    for (const o of others) { if (o.ref === this) continue; let d = o.s - s; d -= Math.round(d / T.L) * T.L; if (d < -9 || d > 95) continue; const dl = o.lat - this.lat; if (d > 0) { if (Math.abs(dl) < 2.4) { if (d < gap) { gap = d; ahead = o; } if (d < 60 && v > 45) this.tow = Math.max(this.tow, 1 - d / 60); } } if (d > -7 && d < 9) { if (dl > 0) room[0] = Math.min(room[0], dl); else room[1] = Math.min(room[1], -dl); } }
    if (race.go && ahead && gap < 9 + v * 0.42) {
      const cl = v - ahead.v, str = T.get(T.v, s + 60) > 60 || Math.abs(T.get(T.k, s + 30)) < 0.004; this.think -= dt;
      if (this.think <= 0) { this.think = 0.35 + Math.random() * 0.4; if ((str || ahead.v < v * 0.6) && (cl > -1.5 || this.tow > 0.4) && gap < 10 + v * 0.32) { const e = T.get(T.e, s + 25), L = w - (ahead.lat + 2.5), R = (ahead.lat - 2.5) + w; if (L > 0 || R > 0) { const side = L > 0 && (R <= 0 || Math.abs(ahead.lat + 2.7 - e) < Math.abs(ahead.lat - 2.7 - e)) ? 1 : -1; this.offT = clamp(ahead.lat + side * 2.75, -w, w) - e; this.pass = 2.2; } } }
      const lateral = Math.abs(ahead.lat - this.lat) < 2.05; if (lateral) { const keep = 6.2 + v * (0.055 + 0.05 * (1 - this.nerve)); tv = Math.min(tv, ahead.v + (gap - keep) * 0.9); if (gap < 7.5) tv = Math.min(tv, ahead.v - 1.5); }
    } else if (this.pass > 0) this.pass -= dt; else this.offT *= 1 - Math.min(1, dt * 0.9);
    if (room[0] < 2.25) this.offT -= (2.4 - room[0]) * dt * 5; if (room[1] < 2.25) this.offT += (2.4 - room[1]) * dt * 5;
    // ---- speed
    const drs = race.go && T.drs.some(([a, b]) => a < b ? s > a && s < b : s > a || s < b) && this.tow > 0.35 && !wet && race.lapLead > 1 ? 1 : 0; this.drs += clamp(drs - this.drs, -dt * 8, dt * 6);
    const cd = (1.18 - 0.30 * this.drs) * (1 - 0.26 * this.tow), drag = 0.6 * cd * v * v / 800, tr = 9.2 + 0.0019 * v * v, acc = Math.min(tr * grip, 735e3 * race.teamEng(this) / Math.max(12, v) / 800) - drag, br = (13.5 + 0.0042 * v * v) * grip * 1.06; let a = clamp((tv - v) * 3.2, -br, acc); if (this.limit != null) a = clamp((this.limit - v) * 4, -14, 8); this.a += (a - this.a) * Math.min(1, dt * 14); this.v = Math.max(0, v + a * dt); this.brake = a < -5 ? 1 : 0;
    // ---- across the road
    const lim = 1.1 + Math.min(3.4, v * 0.055), d = clamp(this.offT - this.off, -lim * dt, lim * dt); this.off += d; const e = T.get(T.e, s), want = clamp(e + this.off, -w, w), old = this.lat; this.lat += clamp(want - this.lat, -8 * dt, 8 * dt); this.vl += ((this.lat - old) / Math.max(dt, 1e-3) - this.vl) * Math.min(1, dt * 8);
    const k = T.get(T.k, s); this.s = T.wrap(s + this.v * dt / Math.max(0.4, 1 - k * this.lat)); this.bump *= Math.exp(-dt * 4); this.pose(dt);
  }
  pose(dt) { const T = this.T, p = T.pos(this.s, this.lat, _p); this.x = p.x; this.y = p.y; this.z = p.z; const k = T.get(T.lk, this.s), slip = clamp(k * this.v * this.v * 0.0009, -0.05, 0.05); this.h = p.h + (this.v > 3 ? Math.atan2(this.vl, Math.max(8, this.v)) : 0) + slip + this.bump; this.spinF += this.v / 0.355 * dt; this.steer = clamp(k * 3.4 + slip * 0.6, -0.3, 0.3); this.k = k; }
}
const _p = {};
