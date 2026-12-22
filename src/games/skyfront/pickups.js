// Sky pickups: glowing orbs floating over the middle of the map. Fly through one for a reward.
// Online, a grab is sent to everyone so the orb vanishes for them too. They come back 25 s after being taken.
import * as THREE from 'three';

export const KINDS = {
  repair: { name: 'REPAIR', color: '#3dff8a', c: new THREE.Color(0.3, 2.2, 0.8), sub: 'Hull fixed' },
  ammo: { name: 'REARM', color: '#ffd23a', c: new THREE.Color(2.4, 1.8, 0.3), sub: 'Missiles + flares full, guns cooled' },
  overdrive: { name: 'OVERDRIVE', color: '#c77dff', c: new THREE.Color(1.6, 0.6, 2.6), sub: '15 s of double gun damage + free boost' },
};
const LIST = ['repair', 'ammo', 'overdrive', 'ammo', 'repair', 'overdrive', 'repair', 'ammo', 'overdrive', 'ammo', 'repair', 'ammo'];
const RADIUS = 70, RESPAWN = 25;

export class Pickups {
  constructor(scene, world) {
    this.scene = scene; this.items = [];
    const core = new THREE.IcosahedronGeometry(14, 1), ring = new THREE.TorusGeometry(30, 2.2, 6, 40);
    LIST.forEach((kind, i) => {
      // spread on two rings around the centre, clear of the terrain
      const a = i / LIST.length * Math.PI * 2 + (i % 2) * 0.3, r = i % 2 ? 4200 : 7600;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = Math.max(900, world.height(x, z) + 500) + (i % 3) * 350;
      const K = KINDS[kind];
      const g = new THREE.Group(); g.position.set(x, y, z);
      const m1 = new THREE.Mesh(core, new THREE.MeshBasicMaterial({ color: K.c, toneMapped: false, transparent: true, opacity: 0.9, fog: false }));
      const m2 = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: K.c, toneMapped: false, transparent: true, opacity: 0.7, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }));
      const m3 = m2.clone(); m3.rotation.y = Math.PI / 2;
      g.add(m1, m2, m3); scene.add(g);
      this.items.push({ kind, g, m1, m2, m3, base: y, t: 0, phase: i * 1.7 });
    });
  }
  // returns the item taken this frame, if any
  update(dt, t, me) {
    let got = null;
    for (const it of this.items) {
      if (it.t > 0) { it.t -= dt; it.g.visible = it.t <= 0; continue; }
      it.g.position.y = it.base + Math.sin(t * 1.3 + it.phase) * 12;
      it.m1.rotation.y += dt * 1.4; it.m1.rotation.x += dt * 0.7;
      it.m2.rotation.x += dt * 1.1; it.m3.rotation.z += dt * 0.9;
      const k = 1 + Math.sin(t * 4 + it.phase) * 0.08; it.g.scale.setScalar(k);
      if (me && !me.dead && me.fl.pos.distanceTo(it.g.position) < RADIUS + me.ac.radius) { it.t = RESPAWN; it.g.visible = false; got = it; }
    }
    return got;
  }
  // someone else grabbed orb i (online message)
  take(i) { const it = this.items[i]; if (it && it.t <= 0) { it.t = RESPAWN; it.g.visible = false; } }
  reset() { for (const it of this.items) { it.t = 0; it.g.visible = true; } }
}
