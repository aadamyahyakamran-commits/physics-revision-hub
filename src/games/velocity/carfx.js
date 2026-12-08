// Per-car effects for the night city: neon underglow, headlights, tail-light trails and tyre smoke.
import * as THREE from 'three';

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}
const GLOW = glowTex();

export function createCarFX(scene, model, color, quality) {
  const col = new THREE.Color(color);
  const root = new THREE.Group(); scene.add(root);
  const lvl = quality.level;

  // underglow pad (child of the car so it follows exactly)
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.6), new THREE.MeshBasicMaterial({ map: GLOW, color: col.clone().multiplyScalar(0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pad.rotation.x = -Math.PI / 2; pad.position.y = 0.06; model.add(pad);
  let under = null, head = null;
  if (lvl !== 'low') {
    under = new THREE.PointLight(col, 14, 10, 2); under.position.set(0, 0.4, 0); model.add(under);
    head = new THREE.SpotLight(0xdfe8ff, 500, 110, 0.42, 0.65, 1.6); head.position.set(0, 0.8, 2.0);
    head.target.position.set(0, -1.5, 30); model.add(head, head.target);
  }

  // tail-light trails: two ribbons that remember where the tail lights were
  const TN = lvl === 'low' ? 8 : 14;
  const trails = [-0.7, 0.7].map(x => {
    const pos = new Float32Array(TN * 2 * 3), colr = new Float32Array(TN * 2 * 3), idx = [];
    for (let i = 0; i < TN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    m.frustumCulled = false; root.add(m);
    return { x, pts: [], m, pos, colr };
  });

  // tyre smoke: points with per-particle size and alpha
  const SN = lvl === 'low' ? 60 : 220;
  const sp = new Float32Array(SN * 3), sa = new Float32Array(SN), ss = new Float32Array(SN);
  const parts = Array.from({ length: SN }, () => ({ life: 0, v: new THREE.Vector3(), p: new THREE.Vector3(), size: 1 }));
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aAlpha', new THREE.BufferAttribute(sa, 1)); sg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { map: { value: GLOW }, tint: { value: new THREE.Color(0x8c86a8).lerp(col, 0.2) }, scale: { value: 170 } },
    vertexShader: 'attribute float aAlpha; attribute float aSize; varying float vA; uniform float scale; void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = aSize * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 tint; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(tint, a * 0.22); }',
  });
  const smoke = new THREE.Points(sg, smokeMat); smoke.frustumCulled = false; root.add(smoke);
  let si = 0;

  const tmp = new THREE.Vector3(), up = new THREE.Vector3();
  function update(ph, dt, racing) {
    model.updateMatrixWorld();
    const sp2 = ph.speed();
    // trails
    up.set(0, 1, 0).applyQuaternion(model.quaternion);
    for (const tr of trails) {
      tmp.set(tr.x, 0.72, -2.25).applyMatrix4(model.matrixWorld);
      tr.pts.unshift(tmp.clone()); if (tr.pts.length > TN) tr.pts.pop();
      const k = Math.min(1, Math.max(0, (sp2 - 25) / 45));
      for (let i = 0; i < TN; i++) {
        const p = tr.pts[Math.min(i, tr.pts.length - 1)];
        const w = 0.09 * (1 - i / TN);
        tr.pos.set([p.x + up.x * w, p.y + up.y * w, p.z + up.z * w, p.x - up.x * w, p.y - up.y * w, p.z - up.z * w], i * 6);
        const f = (1 - i / TN) * k * 2.6;
        tr.colr.set([f, f * 0.08, f * 0.15, f, f * 0.08, f * 0.15], i * 6);
      }
      tr.m.geometry.attributes.position.needsUpdate = tr.m.geometry.attributes.color.needsUpdate = true;
    }
    // smoke when sliding or drifting
    const slide = racing && ph.grounded ? Math.max(0, ((ph.slip || 0) - 5) / 10) + (ph.drift > 0.5 ? 0.6 : 0) : 0;
    const emit = Math.min(1.5, slide) * (lvl === 'low' ? 40 : 160) * dt;
    for (let e = 0; e < emit; e++) {
      const P = parts[si]; si = (si + 1) % SN;
      tmp.set(Math.random() < 0.5 ? -0.95 : 0.95, 0.35, -1.4).applyMatrix4(model.matrixWorld);
      P.p.copy(tmp); P.v.set((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3).addScaledVector(ph.v, 0.15);
      P.life = 1; P.size = 0.8 + Math.random() * 0.8;
    }
    for (let i = 0; i < SN; i++) {
      const P = parts[i];
      if (P.life > 0) { P.life -= dt * 0.9; P.p.addScaledVector(P.v, dt); P.v.multiplyScalar(1 - dt * 1.5); P.size += dt * 3.5; }
      sp[i * 3] = P.p.x; sp[i * 3 + 1] = P.p.y; sp[i * 3 + 2] = P.p.z; sa[i] = Math.max(0, P.life); ss[i] = P.size;
    }
    sg.attributes.position.needsUpdate = sg.attributes.aAlpha.needsUpdate = sg.attributes.aSize.needsUpdate = true;
    if (under) under.intensity = 14 + Math.sin(performance.now() / 90) * 1.5;
  }
  function reset() { for (const tr of trails) tr.pts.length = 0; for (const P of parts) P.life = 0; }
  function dispose() { scene.remove(root); model.remove(pad); if (under) model.remove(under); if (head) model.remove(head, head.target); }
  return { update, reset, dispose };
}
