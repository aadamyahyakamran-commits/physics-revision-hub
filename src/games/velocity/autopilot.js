// A simple autopilot that drives the real CarPhysics like a keyboard player (digital steering,
// drift held through corners). Used for the rival car in solo races and by tools/velbot.mjs.
import * as THREE from 'three';
import { CarPhysics } from './car.js';

function curvAhead(t, i, dist) {
  let worst = 0;
  const n = Math.round(dist / t.SP);
  for (let k = i; k < Math.min(t.N - 4, i + n); k += 4) {
    if (t.flags[k].loop) continue;
    const a = t.tan[k], b = t.tan[k + 4];
    let d = Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z); d = Math.atan2(Math.sin(d), Math.cos(d));
    worst = Math.max(worst, Math.abs(d) / (4 * t.SP));
  }
  return worst;
}
const side = new THREE.Vector3(), rel = new THREE.Vector3();
export function autopilotInput(t, ph, drift = true) {
  const sp = ph.speed();
  const look = Math.min(t.N, ph.i + Math.round((8 + sp * 0.35) / t.SP));
  rel.copy(t.pos[look]).sub(ph.p);
  side.crossVectors(ph.n, ph.f).normalize();
  const steer = Math.max(-1, Math.min(1, -rel.dot(side) / Math.max(1, rel.dot(ph.f)) * 3.2));
  const k = curvAhead(t, ph.i, 40 + sp * 1.2);
  const safe = Math.sqrt(46 / Math.max(1e-4, k));
  if (!drift) return { steer, throttle: sp < safe ? 1 : 0, brake: sp > safe * 1.15 ? 1 : 0, drift: 0 };
  return { steer: Math.abs(steer) > 0.18 ? Math.sign(steer) : 0, throttle: sp < safe * 1.05 ? 1 : 0, brake: 0, drift: curvAhead(t, ph.i, 25) > 0.008 && sp > 40 ? 1 : 0 };
}

// Drive the whole track once and record it like a ghost: [ms, x, y, z, qx, qy, qz, qw] at 30 Hz.
// Returns null if the bot didn't finish cleanly.
export function recordBotLap(t, { drift = true, maxMs = 240000 } = {}) {
  const ph = new CarPhysics(t), STEP = 1 / 120, rec = [];
  const R = new THREE.Vector3(), U = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  let ms = 0, cpNext = 0, lastCp = 6, cpSpeed = 0, recT = 0, respawns = 0;
  const groundY = t.minY - 10;
  while (ms < maxMs) {
    ph.step(STEP, autopilotInput(t, ph, drift));
    ms += STEP * 1000; recT += STEP;
    if (recT >= 1 / 30) {
      recT = 0;
      R.crossVectors(ph.f, ph.n).normalize(); U.crossVectors(R, ph.f).normalize();
      q.setFromRotationMatrix(m.makeBasis(R.negate(), U, ph.f));
      rec.push([Math.round(ms), +ph.p.x.toFixed(2), +ph.p.y.toFixed(2), +ph.p.z.toFixed(2), +q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)]);
    }
    if (cpNext < t.cps.length && ph.i >= t.cps[cpNext] && ph.i < t.cps[cpNext] + 60) { lastCp = t.cps[cpNext]; cpSpeed = Math.max(0, ph.v.dot(t.tan[lastCp])); cpNext++; }
    if (cpNext >= t.cps.length && ph.i >= t.finish) return { rec, ms, respawns };
    if (ph.p.y < groundY + 0.6 || ph.p.y < t.minY - 25 || (!ph.grounded && (ph.airTime > 4 || ph.fallDepth > 12))) { ph.place(lastCp, cpSpeed); respawns++; }
    if (!Number.isFinite(ph.p.x)) return null;
  }
  return null;
}
