// The car. A two-axle model run 240 times a second: each axle's grip depends on the weight on it (static,
// braking and acceleration, downforce) and on how hard it's already being used, with a real slip curve so
// it lets go progressively. Forward is +z in car space, headings are atan2(x, z).
const G = 9.81, RHO = 1.2;
export const SPEC = { m: 800, Iz: 1080, a: 1.80, b: 1.60, h: 0.30, P: 735e3, cl: 4.7, cd: 1.18, cdDrs: 0.88, clDrs: 3.9, aero: 0.445, mu: 1.72, bias: 0.565, R: 0.355 };
export const GEARS = [96, 134, 171, 207, 243, 280, 316, 352].map(k => k / 3.6);     // speed at the limiter in each gear
export const RPM = { idle: 4500, shift: 11700, max: 12200 };
export const TYRES = { soft: { name: 'Soft', mu: 1.025, wear: 1.9, col: '#ff3b3b' }, medium: { name: 'Medium', mu: 1.0, wear: 1.15, col: '#ffd12e' }, hard: { name: 'Hard', mu: 0.975, wear: 0.72, col: '#f2f4f7' }, wet: { name: 'Wet', mu: 0.90, wear: 0.8, col: '#2f8dff' } };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// share of peak grip at a slip ratio (1 = the best angle); past it the tyre slides and gives less
const curve = x => { const a = Math.abs(x), y = a < 1 ? 1.5 * a - 0.5 * a * a * a : Math.max(0.74, 1 - 0.13 * (a - 1)); return x < 0 ? -y : y; };
const PEAK_F = 0.112, PEAK_R = 0.098;       // slip angles where each axle grips best, radians

export class CarSim {
  constructor(track, assists) { this.T = track; this.A = assists; this.loc = { i: -1, s: 0, lat: 0 }; this.reset(0, 0); }
  reset(s, lat, v = 0) {
    const p = this.T.pos(s, lat); Object.assign(this, { x: p.x, z: p.z, y: p.y, h: p.h, vx: 0, vz: v, r: 0, steer: 0, gear: v > 5 ? this.pickGear(v) : 1, rpm: 4500, thr: 0, brk: 0, ax: 0, az: 0, pitch: 0, roll: 0, heave: 0, spin: [0, 0], slipF: 0, slipR: 0, lock: 0, wheelspin: 0, shiftT: 0, ers: 1, boost: false, drs: 0, wear: 0, tyre: 'medium', surf: 'track', wet: 0, dirt: 0, tow: 0, hit: 0, scrape: 0, off: 0, wrong: 0, air: 0, limiter: false, dmg: 0, yk: 0, lane: null, laneV: 0, ahead: null });
    this.T.locate(p.x, p.z, -1, this.loc); return this;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  pickGear(v) { let g = 1; while (g < 8 && v > GEARS[g - 1] * 0.955) g++; return g; }
  // in: steer -1..1 (left is +), thr 0..1, brk 0..1, up, down, drs, boost
  step(dt, inp) {
    const T = this.T, A = this.A, S = SPEC, sh = Math.sin(this.h), ch = Math.cos(this.h);
    T.locate(this.x, this.z, this.loc.i, this.loc); const { s, lat, i } = this.loc, w = T.w[i], al = Math.abs(lat), side = lat > 0 ? 1 : -1, R = side > 0 ? T.rl[i] : T.rr[i];
    // ---- what the tyres are standing on
    const d = al + 0.75 - w; let mu = S.mu * TYRES[this.tyre].mu * (1 - 0.16 * this.wear * this.wear - 0.04 * this.wear), roll = 0; this.surf = 'track';
    if (d > 0.2) { const kerb = (side > 0 ? T.kl[i] : T.kr[i]) > 0.3; if (d < 2.0 && kerb) { this.surf = 'kerb'; mu *= 0.97; } else if (d < 0.9) mu *= 0.99; else if (R > 13 && d < R * 0.52) { this.surf = 'runoff'; mu *= 0.90; } else { this.surf = 'gravel'; mu *= 0.60; roll = 3.4; } }
    if (this.wet) mu *= this.tyre === 'wet' ? 0.93 : 1 - 0.30 * this.wet;
    if (this.surf === 'gravel') this.dirt = Math.min(1, this.dirt + dt * 1.5); else this.dirt = Math.max(0, this.dirt - dt * 0.35); mu *= 1 - 0.10 * this.dirt;
    this.off = d > 2.4 ? this.off + dt : 0;
    const v = this.vz, av = Math.abs(v), v2 = v * v, drs = this.drs, q = 0.5 * RHO * v2, tow = 1 - 0.30 * this.tow, dirty = 1 - 0.13 * this.air;
    const down = q * (S.cl + (S.clDrs - S.cl) * drs) * dirty * (1 - 0.12 * this.dmg), drag = q * (S.cd + (S.cdDrs - S.cd) * drs) * tow;
    const L = S.a + S.b, shift = S.m * this.az * S.h / L, FzF = Math.max(400, S.m * G * S.b / L + down * S.aero - shift), FzR = Math.max(400, S.m * G * S.a / L + down * (1 - S.aero) + shift);
    const load = (f, n) => mu * f * (1.06 - 0.06 * f / n); const maxF = load(FzF, 4200), maxR = load(FzR, 4600) * 1.03;
    // ---- steering: the wheels never turn far past the angle that grips best, so holding the key down is the fast way round
    const vy = this.vx, slowK = clamp((av - 2) / 8, 0, 1), betaF = Math.atan2(vy + S.a * this.r, Math.max(3, av)), over = A.steer ? 1.02 : 1.5; const lim = Math.min(0.36, 0.36 * (1 - slowK) + (PEAK_F * over + 0.02 + (A.steer ? 0 : 0.05)) * slowK + 0.02);
    let tgt; const catchR = Math.atan2(vy - S.b * this.r, Math.max(4, av));
    // keys are on or off, so they're eased in: quick at walking pace, gently at 300
    const kr = inp.analog ? 9 : inp.steer === 0 || inp.steer * this.yk < 0 ? 6.5 : 4.6 - 2.5 * clamp(av / 85, 0, 1); this.yk += clamp(inp.steer - this.yk, -kr * dt, kr * dt);
    if (!inp.direct && (A.steer || !inp.analog)) {     // the key (or the stick, on Normal) asks for a turn and this works out the wheel angle that gives it, and never asks for more than the road has
      const aMax = mu * (G + down / S.m) * 0.95, rT = this.yk * clamp(1.9 - Math.abs(catchR) / PEAK_R, 0.25, 1) * Math.min(aMax / Math.max(av, 6), Math.tan(0.34) * av / L), k = rT / Math.max(av, 3), sat = clamp(rT * av / Math.max(aMax, 1), -1, 1); tgt = Math.atan(k * L) + sat * 0.050 + (rT - this.r) * (0.10 + 0.06 * slowK) + (catchR - clamp(catchR, -0.075, 0.075)) * 0.9 * slowK; if (slowK > 0.5) tgt = clamp(tgt, betaF - PEAK_F * 1.05, betaF + PEAK_F * 1.05);
    } else { const st = inp.direct ? inp.steer : this.yk; tgt = st * lim + (st !== 0 || A.steer ? clamp(betaF, -0.3, 0.3) * slowK * (A.steer ? 1 : 0.75) : 0); if (A.stab && slowK > 0) tgt += clamp(catchR * 0.55 * A.stab, -0.12, 0.12); }        // catches slides
    tgt = clamp(tgt, -0.40, 0.40); const rate = inp.direct ? 6 : 3.2; this.steer += clamp(tgt - this.steer, -rate * dt, rate * dt);
    // ---- pedals, gears, engine
    this.thr += clamp(inp.thr - this.thr, -9 * dt, 5.5 * dt); this.brk += clamp(inp.brk - this.brk, -12 * dt, 8 * dt);
    if (A.gears) { if (this.shiftT <= 0) { if (this.gear < 8 && v > GEARS[this.gear - 1] * 0.955) this.shift(1); else if (this.gear > 1 && v < GEARS[this.gear - 2] * 0.80) this.shift(-1); } } else { if (inp.up) this.shift(1); if (inp.down && v < GEARS[Math.max(0, this.gear - 2)] * 1.02) this.shift(-1); }
    this.shiftT -= dt; const gv = GEARS[this.gear - 1], ratio = av / gv; let rpmT = clamp(RPM.idle + (RPM.max - RPM.idle) * ratio, RPM.idle, RPM.max); if (this.gear === 1 && av < 14) rpmT = Math.max(rpmT, RPM.idle + this.thr * 5200 * (1 - av / 20)); this.rpm += (rpmT - this.rpm) * Math.min(1, dt * 26);
    let P = S.P; this.boosting = inp.boost && this.ers > 0 && this.thr > 0.5 && v > 25; if (this.boosting) { P += 135e3; this.ers = Math.max(0, this.ers - dt / 13); }
    let drive = 0; if (v < GEARS[this.gear - 1] * 1.0 && this.shiftT <= 0) { const tq = ratio < 0.45 ? 0.62 + ratio * 0.85 : 1; drive = this.thr * Math.min(P * tq / Math.max(10, av), 15500 - this.gear * 700); } if (this.limiter && v > 22.2) drive = 0;
    const eng = (1 - this.thr) * Math.min(1, av / 12) * (700 + 5.5 * av * Math.min(1.4, ratio * 1.2)); let bF = this.brk * 27500 * S.bias, bR = this.brk * 27500 * (1 - S.bias) + eng; if (this.brk > 0.05 || this.thr < 0.1) this.ers = Math.min(1, this.ers + dt * (this.brk * 0.075 + 0.006) * Math.min(1, av / 30)); 
    if (this.limiter && v > 23) bR += 5000;
    // ---- slip angles and side force
    const aF = betaF - this.steer, aR = Math.atan2(vy - S.b * this.r, Math.max(3, av)), xF = aF / PEAK_F, xR = aR / PEAK_R;
    // front: braking eats into cornering. ABS holds it at the edge, without it the wheels lock
    let fxF = -bF * Math.sign(v || 1); this.lock = 0; const latF = Math.abs(curve(xF)); { const room = maxF * Math.sqrt(Math.max(0.05, 1 - Math.min(0.97, latF * latF * (A.abs ? 1 : 0.8)))); if (bF > room) { if (A.abs) fxF = -room * Math.sign(v) * 0.985; else { this.lock = clamp((bF - room) / room * 2, 0, 1); fxF = -room * 0.84 * Math.sign(v); } } }
    let fxR = drive - bR * Math.sign(v || 1); this.wheelspin = 0; const latR = Math.abs(curve(xR)); { const room = maxR * Math.sqrt(Math.max(0.05, 1 - Math.min(0.97, latR * latR))), a = Math.abs(fxR); if (a > room) { if (fxR > 0 ? A.tc : A.abs) fxR = Math.sign(fxR) * room * (fxR > 0 ? 0.90 + 0.06 * (2 - A.tc) : 0.96); else { const e = clamp((a - room) / room, 0, 1); if (fxR > 0) this.wheelspin = e; fxR = Math.sign(fxR) * room * (0.94 - 0.14 * e); } } }
    const leftF = Math.sqrt(Math.max(0.05, 1 - Math.min(0.98, (fxF / maxF) ** 2))) * (1 - 0.65 * this.lock), leftR = Math.sqrt(Math.max(0.06, 1 - Math.min(0.98, (fxR / maxR) ** 2))) * (1 - 0.42 * this.wheelspin); let fyF = -curve(xF) * maxF * leftF, fyR = -curve(xR) * maxR * leftR;
    if (av < 4) { const k = av / 4; fyF *= k; fyR *= k; }
    // ---- put it together
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), slope = (T.y[(i + 2) % T.n] - T.y[(i + T.n - 2) % T.n]) / (4 * T.ds), rollR = roll * S.m * Math.min(1, av / 3) + 160 * Math.min(1, av);
    const Fz = fxF * cs - fyF * sn + fxR - drag * Math.sign(v) - rollR * Math.sign(v) - S.m * G * slope, Fx = fxF * sn + fyF * cs + fyR - S.m * G * T.bank[i] * 1.0 * Math.sign(1); let M = S.a * (fxF * sn + fyF * cs) - S.b * fyR;
    if (A.stab) { const lm = PEAK_R * 1.05, rm = mu * (G + down / S.m) / Math.max(av, 9) * 1.08; M += S.Iz * A.stab * slowK * (55 * (aR - clamp(aR, -lm, lm)) - 7 * (this.r - clamp(this.r, -rm, rm))); }     // stability control: brakes a wheel to pull a slide straight
    const az = Fz / S.m, ax = Fx / S.m; this.az += (az - this.az) * Math.min(1, dt * 28); this.ax += (ax - this.ax) * Math.min(1, dt * 28);
    this.vz += (az + vy * this.r) * dt; this.vx += (ax - this.vz * this.r) * dt; this.r += M / S.Iz * dt; this.r *= 1 - dt * (av < 6 ? 3 : 0.25 + (A.stab || 0) * 0.5);
    if (this.brk > 0.05 && this.vz < 0.4 && this.vz > -1 && this.thr < 0.1) { this.vz *= 1 - Math.min(1, dt * 12); if (Math.abs(this.vz) < 0.05) this.vz = 0; } if (inp.rev && this.vz > -7 && this.vz < 1.0) this.vz -= dt * 5;
    if (av < 0.6 && this.thr < 0.05) { this.vx *= 0.9; this.r *= 0.9; }
    this.h += this.r * dt; this.x += (this.vz * sh + this.vx * ch) * dt; this.z += (this.vz * ch - this.vx * sh) * dt; this.y = T.height(s, lat);
    this.slipF = Math.abs(xF) * slowK; this.slipR = Math.abs(xR) * slowK; this.spin[0] += (this.lock > 0.5 ? 0 : this.vz / S.R) * dt; this.spin[1] += (this.vz / S.R * (1 + this.wheelspin * 0.6)) * dt;
    this.wear = Math.min(1, this.wear + dt * TYRES[this.tyre].wear * (A.wear || 0) * 1e-4 * (av / 60) * (0.35 + 1.2 * Math.min(2, this.slipF * this.slipF * 0.5 + this.slipR * this.slipR * 0.5) + 3 * (this.lock + this.wheelspin)));
    // body movement for the picture: squat, dive, lean, and the ground coming up at speed
    this.pitch += (clamp(this.az * 0.0007, -0.022, 0.012) - this.pitch) * Math.min(1, dt * 14); this.roll += (clamp(-this.ax * 0.00065, -0.022, 0.022) - this.roll) * Math.min(1, dt * 14); this.heave += (-0.018 * Math.min(1, v2 / 7000) - this.heave) * Math.min(1, dt * 10);
    // drs: a flap that takes a moment, and closes on the brakes
    const wantD = inp.drs && this.brk < 0.05 ? 1 : 0; this.drs += clamp(wantD - this.drs, -dt * 9, dt * 7);
    // ---- walls: slide along them, lose speed for the angle you hit at
    this.hit = 0; this.scrape = 0; const lx = T.tz[i], lz = -T.tx[i]; for (const sd of [1, -1]) { const lim2 = w + (sd > 0 ? T.rl[i] : T.rr[i]) - 1.15; if (lat * sd > lim2) { const pen = lat * sd - lim2; this.x -= lx * sd * pen; this.z -= lz * sd * pen; const s2 = Math.sin(this.h), c2 = Math.cos(this.h), wx = this.vz * s2 + this.vx * c2, wz = this.vz * c2 - this.vx * s2, vn = (wx * lx + wz * lz) * sd; if (vn > 0) { const k = vn * 1.28; let nx = wx - lx * sd * k, nz = wz - lz * sd * k; const fr = 1 - Math.min(0.5, vn * 0.012 + dt * 0.5); nx *= fr; nz *= fr; this.vz = nx * s2 + nz * c2; this.vx = nx * c2 - nz * s2; const ta = Math.atan2(T.tx[i], T.tz[i]); let dh = ta - this.h; dh -= Math.round(dh / 6.283185) * 6.283185; this.r = this.r * 0.4 + dh * Math.min(3, vn * 0.3); this.hit = vn; if (vn > 9) this.dmg = Math.min(1, this.dmg + (vn - 9) * 0.03); } this.scrape = Math.min(1, av / 30); } }
    let da = this.h - Math.atan2(T.tx[i], T.tz[i]); da -= Math.round(da / 6.283185) * 6.283185; this.wrong = Math.abs(da) > 2 && av > 3 ? this.wrong + dt : 0; this.yawTo = da;
  }
  shift(d) { const g = clamp(this.gear + d, 1, 8); if (g === this.gear || this.shiftT > 0) return; this.gear = g; this.shiftT = d > 0 ? 0.045 : 0.06; this.onShift?.(d); }
}
export const ASSISTS = {
  easy: { name: 'Easy', steer: 1, stab: 1, tc: 2, abs: 1, gears: 1, brake: 1, line: 2 },
  normal: { name: 'Normal', steer: 1, stab: 0.5, tc: 1, abs: 1, gears: 1, brake: 0, line: 1 },
  pro: { name: 'Pro', steer: 0, stab: 0, tc: 0, abs: 0, gears: 0, brake: 0, line: 0 },
};
// what a driver following a line and a speed would press. Used by rivals, the brake assist and the pit lane autopilot
export function drive(sim, T, o, out) {
  const v = Math.max(sim.speed, 5), s = sim.loc.s, look = 4 + v * 0.20 + v * v * 0.0012, q = s + look; const lat = T.get(T.e, q) + (o.off || 0) + ((sim.loc.lat - T.get(T.e, s) - (o.off || 0)) * 0.18); const w = T.get(T.w, q) - 1.0, l2 = clamp(lat, -w, w), tx = T.get(T.tx, q), tz = T.get(T.tz, q), px = T.get(T.x, q) + tz * l2, pz = T.get(T.z, q) - tx * l2; let a = Math.atan2(px - sim.x, pz - sim.z) - sim.h - Math.atan2(sim.vx, v) * 0.5; a -= Math.round(a / 6.283185) * 6.283185; const D = Math.hypot(px - sim.x, pz - sim.z), k = 2 * Math.sin(a) / D, need = k * v * v / 11, grip = 1.72 * (9.81 + 0.5 * 1.2 * 4.7 * v * v / 800);
  const lim = 0.36 * (1 - clamp((v - 2) / 8, 0, 1)) + 0.134 * clamp((v - 2) / 8, 0, 1); out.steer = clamp((Math.atan(k * 3.4) + (k * v * v / grip) * 0.055 - sim.r * 0.0 + (k * v - sim.r) * 0.10) / lim, -1, 1); out.direct = true;
  let tv = speedFor(T, s, v, o.pace || 1, o); out.want = tv; const e = tv - sim.vz; out.thr = clamp(e * 0.6 + 0.35, 0, 1); out.brk = e < -0.8 ? clamp(-e * 0.28, 0, 1) : 0; if (out.brk > 0) out.thr = 0; return out;
}
// Easy: it brakes for corners and for traffic, and follows the road. The arrow keys pick where on the road:
// hold one and the car moves across, let go and it stays there, drifting back to the racing line
export function helper(sim, T, inp, auto, wet, dt = 1 / 60) {
  const s = sim.loc.s, w = T.get(T.w, s) - 0.95, e = T.get(T.e, s), key = clamp(inp.steer, -1, 1), v = Math.max(0, sim.vz); if (sim.lane == null) { sim.lane = clamp(sim.loc.lat, -w, w) - e; sim.laneV = 0; }
  sim.laneV += (key * clamp(1.5 + v * 0.13, 2, 8.5) - sim.laneV) * Math.min(1, dt * 9); sim.lane += sim.laneV * dt; if (key === 0) sim.lane *= 1 - 0.30 * dt; sim.lane = clamp(sim.lane, Math.max(-w - e, sim.loc.lat - e - 3.2), Math.min(w - e, sim.loc.lat - e + 3.2));
  drive(sim, T, { pace: 0.93, off: sim.lane }, auto); const A = sim.ahead; let ok = speedFor(T, s, v, 0.925 * (wet ? 0.90 : 1) * (1 - 0.05 * sim.wear) * (1 - 0.009 * Math.min(6, Math.abs(sim.lane)))); if (A && Math.abs(A.lat - sim.loc.lat) < 1.98) { const g = A.d - 6.0; ok = Math.min(ok, g > 0 ? Math.sqrt(A.v * A.v + 22 * g) : A.v + g); }
  if (v > ok + 0.8 && v > 12) { const k = clamp((v - ok) * 0.30, 0, 1); inp.brk = Math.max(inp.brk, k); if (k > 0.12) inp.thr = Math.min(inp.thr, 0.25); if (k > 0.35) inp.thr = 0; }
  inp.steer = clamp(auto.steer + key * 0.10, -1, 1); inp.direct = true;
}
// the fastest you can be going now and still make every corner ahead
export function speedFor(T, s, v, pace, o = {}) {
  let best = 200; const far = v * v / 60 + 20; for (let d = 0; d < far; d += 8) { const vc = Math.abs(T.get(T.lk, s + d + 3)) < 0.0016 ? 120 : T.get(T.v, s + d + 3) * pace, m = Math.sqrt(vc * vc + 2 * (13 + 0.0038 * vc * vc + (o.brake || 0)) * d * 0.94); if (m < best) best = m; } return best;
}
