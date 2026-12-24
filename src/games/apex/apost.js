// The shared post chain plus camera motion blur on High. Blur comes from where each pixel was last frame,
// so the road streaks and the cars you're racing stay sharp (car materials write 0 into alpha).
import * as THREE from 'three';
import { Post } from '../../core/post.js';
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class ApexPost extends Post {
  constructor(r, o) {
    super(r, o); this.mb = o.level === 'high'; if (!this.mb) return; this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.out = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.prev = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.first = true;
    this.mMB = new THREE.ShaderMaterial({ vertexShader: VS, uniforms: { t: { value: null }, z: { value: null }, sc: { value: this.uv }, inv: { value: this.inv }, prv: { value: this.prev }, amt: { value: 0.5 }, seed: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, fragmentShader: `uniform sampler2D t, z; uniform vec2 sc; uniform mat4 inv, prv; uniform float amt, seed; varying vec2 vUv;
      void main(){ vec4 c = texture2D(t, vUv * sc); float d = texture2D(z, vUv * sc).r; vec4 w = inv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec4 p = prv * vec4(w.xyz / w.w, 1.0); vec2 v = (vUv - (p.xy / p.w * 0.5 + 0.5)) * amt; float l = length(v); v *= min(1.0, 0.055 / max(l, 1e-5)); if (l < 0.0006) { gl_FragColor = c; return; }
      float j = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; vec4 s = vec4(c.rgb, 1.0) * 1.0; if (c.a < 0.5) { gl_FragColor = c; return; } for (int i = 0; i < 9; i++) { vec2 u = vUv + v * ((float(i) + j) / 8.0 - 0.5); u = clamp(u, vec2(0.001), vec2(0.999)); vec4 q = texture2D(t, u * sc); float k = step(0.5, q.a); s += vec4(min(q.rgb, vec3(24.0)), 1.0) * k; } gl_FragColor = vec4(s.rgb / s.a, c.a); }` });
  }
  setSize(w, h) { super.setSize(w, h); if (this.mb) this.out.setSize(this.rt.width, this.rt.height); }
  render(scene, camera, extra) {
    if (!this.mb || this.noBlur) { this.first = true; return super.render(scene, camera, extra); }
    const r = this.r, rt = this.rt; r.info.reset(); rt.viewport.set(0, 0, this.vw, this.vh); rt.scissor.set(0, 0, this.vw, this.vh); rt.scissorTest = true; r.setRenderTarget(rt); r.autoClear = true; r.render(scene, camera); r.autoClear = false;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (this.first) { this.prev.copy(this.vp); this.first = false; } this.inv.copy(this.vp).invert(); const U = this.mMB.uniforms; U.t.value = rt.texture; U.z.value = rt.depthTexture; U.seed.value = performance.now() % 97; this.out.viewport.set(0, 0, this.vw, this.vh); this.pass(this.mMB, this.out); this.prev.copy(this.vp);
    this.mBright.uniforms.t.value = this.out.texture; this.pass(this.mBright, this.a); const bl = (x, y, q) => { const D = this.mBlur.uniforms; D.t.value = x.texture; D.dir.value.set(q / x.width, 0); this.pass(this.mBlur, y); D.t.value = y.texture; D.dir.value.set(0, q / y.height); this.pass(this.mBlur, x); }; bl(this.a, this.b, 1.3); this.mCopy.uniforms.t.value = this.a.texture; this.pass(this.mCopy, this.c); bl(this.c, this.d, 1.7);
    this.u.t.value = this.out.texture; this.u.b1.value = this.a.texture; this.u.b2.value = this.c.texture; this.u.uTime.value = performance.now() / 1000 % 60; this.pass(this.mFinal, null); r.autoClear = true;
  }
}
