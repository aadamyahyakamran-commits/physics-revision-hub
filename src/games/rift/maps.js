// Every Rift map is an indoor arena built from axis-aligned boxes (collision, bullets, bot nav) and
// rendered from a Blender-built, light-baked GLB laid over exactly those boxes.
import * as THREE from 'three';
import { facilityLayout } from './facility.js';
import { reactorLayout } from './reactor.js';
import { metroLayout } from './metro.js';
import { buildBaked } from './bakedmap.js';

export const MAP_DEFS = { facility: facilityLayout, reactor: reactorLayout, metro: metroLayout };

export function buildMap(id, scene, quality, renderer) {
  const def = (MAP_DEFS[id] || facilityLayout)();
  const group = new THREE.Group();
  const baked = buildBaked(def.baked, def, scene, renderer, group, quality);
  const look = def.look || {};
  scene.background = new THREE.Color(look.bg ?? 0x07080a);
  scene.fog = new THREE.FogExp2(look.fog ?? 0x0d1014, look.fogDensity ?? 0.0025);
  group.add(new THREE.HemisphereLight(look.sky ?? 0xdfe8ff, look.ground ?? 0x2a2622, 0.25));
  def.padMeshes = [];
  scene.add(group);
  return { def, group, boxes: def.boxes, baked, dispose() { scene.remove(group); scene.environment = null; } };
}
