// Headless autopilot for Velocity Line: drives the real CarPhysics on every track and reports
// finish time, respawns and drift boosts. Run: node tools/velbot.mjs [drift]
import { TRACKS, buildTrack } from '../src/games/velocity/tracks.js';
import { CarPhysics } from '../src/games/velocity/car.js';
import * as THREE from 'three';

const useDrift = process.argv.includes('drift');
const STEP = 1 / 120;
function curvAhead(t, i, dist) {
  // max heading change per metre over the next `dist` metres
  let worst = 0;
  const n = Math.round(dist / t.SP);
  for (let k = i; k < Math.min(t.N - 4, i + n); k += 4) {
    if (t.flags[k].loop) continue;
    const a = t.tan[k], b = t.tan[k + 4];
    const ha = Math.atan2(a.x, a.z), hb = Math.atan2(b.x, b.z);
    let d = hb - ha; d = Math.atan2(Math.sin(d), Math.cos(d));
    worst = Math.max(worst, Math.abs(d) / (4 * t.SP));
  }
  return worst;
}
function drive(def, opts = {}) {
  const t = buildTrack(def), ph = new CarPhysics(t);
  const dbg = { n: 0, maxSlip: 0, maxC: 0 };
  let ms = 0, cpNext = 0, lastCp = 6, cpSpeed = 0, respawns = 0, boosts = 0, dboost = [0, 0, 0, 0], maxSp = 0, stuck = 0;
  ph.onDriftBoost = l => dboost[l]++; ph.onBoost = () => boosts++;
  const groundY = t.minY - 10;
  while (ms < 240000) {
    const sp = ph.speed();
    const look = Math.min(t.N, ph.i + Math.round((8 + sp * 0.35) / t.SP));
    const tgt = t.pos[look];
    const rel = tgt.clone().sub(ph.p);
    const side = new THREE.Vector3().crossVectors(ph.n, ph.f).normalize();
    const lat = rel.dot(side), fwd = Math.max(1, rel.dot(ph.f));
    let steer = Math.max(-1, Math.min(1, -lat / fwd * 3.2));
    const k = curvAhead(t, ph.i, 40 + sp * 1.2);
    const safe = Math.sqrt(46 / Math.max(1e-4, k)) * (opts.aggr || 1);
    const inp = { steer, throttle: sp < safe ? 1 : 0, brake: sp > safe * 1.15 ? 1 : 0, drift: 0 };
    if (useDrift) {
      // play like a keyboard player: digital steering, hold drift through real corners
      inp.steer = Math.abs(steer) > 0.18 ? Math.sign(steer) : 0;
      const kNear = curvAhead(t, ph.i, 25);
      inp.drift = (kNear > 0.008 && sp > 40) ? 1 : 0;
      inp.throttle = sp < safe * 1.05 ? 1 : 0; inp.brake = 0;
    }
    ph.step(STEP, inp);
    if (process.env.DBG && inp.drift) { dbg.n++; dbg.maxSlip = Math.max(dbg.maxSlip, Math.abs(ph.slipAngle||0)); dbg.maxC = Math.max(dbg.maxC, ph.charge); }
    ms += STEP * 1000; maxSp = Math.max(maxSp, ph.speed());
    if (cpNext < t.cps.length && ph.i >= t.cps[cpNext] && ph.i < t.cps[cpNext] + 60) { lastCp = t.cps[cpNext]; cpSpeed = Math.max(0, ph.v.dot(t.tan[lastCp])); cpNext++; }
    if (cpNext >= t.cps.length && ph.i >= t.finish) return { id: def.id, ms: Math.round(ms), respawns, boosts, dboost, maxKmh: Math.round(maxSp * 3.6), author: def.author, ...(process.env.DBG ? { dbg } : {}) };
    if (ph.p.y < groundY + 0.6 || ph.p.y < t.minY - 25 || (!ph.grounded && (ph.airTime > 4 || ph.fallDepth > 12))) { if (process.env.DBG) console.error(def.id, "respawn at", ph.i, "speed", ph.speed().toFixed(0), "air", ph.grounded ? 0 : ph.airTime.toFixed(1)); ph.place(lastCp, cpSpeed); respawns++; }
    if (!Number.isFinite(ph.p.x)) return { id: def.id, error: 'NaN position', ms };
    if (ph.speed() < 1 && ms > 5000) { if (++stuck > 600) return { id: def.id, error: 'stuck', ms, i: ph.i }; } else stuck = 0;
  }
  return { id: def.id, error: 'timeout', i: ph.i, cpNext };
}
for (const def of TRACKS) console.log(JSON.stringify(drive(def)));
