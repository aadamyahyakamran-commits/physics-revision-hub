// Turns a model made of dozens of little meshes into one mesh with one material: part colours go into
// vertex colours and roughness/metalness/glow into a second attribute. Each soldier is then a single
// draw call instead of ~55, which is what makes ten of them affordable on a Chromebook.
import * as THREE from 'three';

function patch(m, rim) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uRim = m.userData.rim;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf; uniform vec3 uRim;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vSurf.z;')
      // a thin team-coloured edge so people read clearly against dark walls
      .replace('#include <opaque_fragment>', `${rim ? 'float rimK = pow( 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 2.6 ); outgoingLight += uRim * rimK;' : ''}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'merged' + (rim ? 'R' : '');
}
export function mergedMaterial(rim = 0x000000, k = 1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.userData.rim = { value: new THREE.Color(rim).multiplyScalar(k) };
  patch(m, rim !== 0);
  return m;
}

const _v = new THREE.Vector3(), _n3 = new THREE.Matrix3();
// parts: [{ geometry, matrix, surf(groupIndex) -> {color, rough, metal, glow} | null to skip, bone }]
export function mergeParts(parts, { skinned = false } = {}) {
  const pos = [], nor = [], col = [], sur = [], si = [], sw = [], idx = [];
  let base = 0;
  for (const p of parts) {
    const g = p.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index;
    const flip = p.matrix && p.matrix.determinant() < 0;
    if (p.matrix) _n3.getNormalMatrix(p.matrix);
    const groups = g.groups.length && p.multi ? g.groups : [{ start: 0, count: I ? I.count : P.count, materialIndex: 0 }];
    for (const gr of groups) {
      const s = p.surf(gr.materialIndex); if (!s) continue;
      const remap = new Map();
      const tri = [];
      for (let k = gr.start; k < gr.start + gr.count; k++) {
        const v = I ? I.getX(k) : k;
        let o = remap.get(v);
        if (o === undefined) {
          o = base++; remap.set(v, o);
          _v.fromBufferAttribute(P, v); if (p.matrix) _v.applyMatrix4(p.matrix); pos.push(_v.x, _v.y, _v.z);
          _v.fromBufferAttribute(N, v); if (p.matrix) _v.applyMatrix3(_n3).normalize(); nor.push(_v.x, _v.y, _v.z);
          col.push(s.color.r, s.color.g, s.color.b); sur.push(s.rough, s.metal, s.glow || 0);
          if (skinned) {
            if (p.bone != null) { si.push(p.bone, 0, 0, 0); sw.push(1, 0, 0, 0); }
            else { const A = g.attributes.skinIndex, W = g.attributes.skinWeight; si.push(A.getX(v), A.getY(v), A.getZ(v), A.getW(v)); sw.push(W.getX(v), W.getY(v), W.getZ(v), W.getW(v)); }
          }
        }
        tri.push(o);
      }
      for (let k = 0; k < tri.length; k += 3) flip ? idx.push(tri[k], tri[k + 2], tri[k + 1]) : idx.push(tri[k], tri[k + 1], tri[k + 2]);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('aSurf', new THREE.Float32BufferAttribute(sur, 3));
  if (skinned) { out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
  out.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  return out;
}
