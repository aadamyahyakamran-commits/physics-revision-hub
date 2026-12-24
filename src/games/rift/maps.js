// Every Rift map is an indoor arena built from axis-aligned boxes (collision, bullets, bot nav) and
// rendered from a Blender-built, light-baked GLB laid over exactly those boxes.
import * as THREE from 'three';
import { facilityLayout } from './facility.js';
import { reactorLayout } from './reactor.js';
import { metroLayout } from './metro.js';
import { buildBaked } from './bakedmap.js';
import { decorate } from './decor.js';
import { OPEN, buildOpen } from './openmap.js';
import { INDOOR, buildIndoor } from './indoor.js';
import { setCharLight } from './chars.js';

export const MAP_DEFS = { facility: facilityLayout, reactor: reactorLayout, metro: metroLayout };

// maps stay built once loaded, so a rematch (or the menu backdrop) starts instantly
const built = new Map();
export function buildMap(id, scene, quality, renderer) {
  const have = built.get(id);
  if (INDOOR[id]) { if (have) { scene.add(have.group); have.enter(scene); return have; } const o = buildIndoor(id, scene, quality); built.set(id, o); return o; }
  if (OPEN[id]) { if (have) { scene.add(have.group); have.enter(scene); have.def.pads = have.def.pads.filter(p => !p.until); return have; } const o = buildOpen(id, scene, quality); built.set(id, o); return o; }
  setCharLight({ dir: [0.35, 0.85, 0.4], sun: [0.62, 0.58, 0.52], sky: [0.42, 0.45, 0.52], ground: [0.2, 0.19, 0.18], fog: [0.05, 0.06, 0.07], fogD: 0.004 });
  if (have) {
    const look = have.def.look || {}; scene.background = new THREE.Color(look.bg ?? 0x07080a); scene.fog = have.fog; scene.add(have.group); have.group.visible = true;
    if (have.baked.ready) { scene.environment = have.baked.probes[0]; scene.environmentIntensity = 0.9; } else have.baked.scene = scene;
    have.def.pads = have.def.pads.filter(p => !p.until);
    return have;
  }
  const def = (MAP_DEFS[id] || facilityLayout)();
  const group = new THREE.Group();
  const baked = buildBaked(def.baked, def, scene, renderer, group, quality);
  const look = def.look || {};
  scene.background = new THREE.Color(look.bg ?? 0x07080a);
  scene.fog = new THREE.FogExp2(look.fog ?? 0x0d1014, look.fogDensity ?? 0.0025);
  group.add(new THREE.HemisphereLight(look.sky ?? 0xdfe8ff, look.ground ?? 0x2a2622, 0.25));
  def.padMeshes = [];
  scene.add(group);
  decorate(def, group, baked, quality);
  const out = { def, group, boxes: def.boxes, baked, fog: scene.fog, dispose() { group.removeFromParent(); } };
  built.set(id, out);
  return out;
}
