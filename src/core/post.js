// One small post chain shared by the 3D games: scene -> bright+blur at 1/4 and 1/16 size -> a single
// final pass (sharpened upscale, edge smoothing, bloom, ACES, colour grade, vignette, grain, speed blur).
// The scene resolution changes on the fly to hold the frame rate; the canvas and HUD stay native.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const mat = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

export class Post {
  constructor(renderer, { level = 'medium', bloom = 0.5, threshold = 0.9, exposure = 1, sat = 1, contrast = 0.3, vignette = 0.35, grain = 0.025, ca = 1, shadows = [0.94, 1, 1.05], lights = [1.04, 1, 0.95], maxScale = 1 } = {}) {
    this.r = renderer; this.level = level; this.on = true;
    renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true; renderer.info.autoReset = false;
    const low = level === 'low';
    this.max = maxScale; this.scale = Math.min(maxScale, low ? 0.8 : 1); this.min = low ? 0.55 : 0.65;
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.rt = rt({ depthBuffer: true, samples: level === 'high' ? 4 : level === 'medium' ? 2 : 0 });
    this.a = rt(); this.b = rt(); this.c = rt(); this.d = rt();
    this.uv = new THREE.Vector2(1, 1);
    this.mBright = mat(`uniform sampler2D t; uniform vec2 px, sc; uniform float th; varying vec2 vUv;
      vec3 s(vec2 o){ vec3 c = min(texture2D(t, clamp(vUv * sc + o * px, vec2(0.0), sc - px)).rgb, vec3(12.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(th, th + 0.6, l); }
      void main(){ gl_FragColor = vec4((s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, -1.0))) * 0.25, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, sc: { value: this.uv }, th: { value: threshold } });
    this.mBlur = mat(`uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + dir * 1.385).rgb + texture2D(t, vUv - dir * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + dir * 3.231).rgb + texture2D(t, vUv - dir * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
    this.mCopy = mat('uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }', { t: { value: null } });
    this.u = {
      t: { value: null }, b1: { value: null }, b2: { value: null }, sc: { value: this.uv }, px: { value: new THREE.Vector2() },
      uBloom: { value: bloom }, uExp: { value: exposure }, uSat: { value: sat }, uCon: { value: contrast }, uVig: { value: vignette }, uGrain: { value: grain }, uCA: { value: low ? 0 : ca },
      uTime: { value: 0 }, uHurt: { value: 0 }, uFlash: { value: 0 }, uSpeed: { value: 0 }, uLo: { value: new THREE.Vector3(...shadows) }, uHi: { value: new THREE.Vector3(...lights) }, uFade: { value: 0 }, uCentre: { value: new THREE.Vector2(0.5, 0.5) }, uTint: { value: new THREE.Vector3(1, 1, 1) },
    };
    this.mFinal = mat(`uniform sampler2D t, b1, b2; uniform vec2 sc, px, uCentre; uniform float uBloom, uExp, uSat, uCon, uVig, uGrain, uCA, uTime, uHurt, uFlash, uSpeed, uFade; uniform vec3 uLo, uHi, uTint; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 61.7) * 43758.5453); }
      vec3 S(vec2 u){ return texture2D(t, clamp(u, vec2(0.0), vec2(1.0)) * sc).rgb; }
      float L(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }
      vec3 aces(vec3 v){ v *= 1.0 / 0.6;
        v = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
        v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0); }
      void main(){
        vec2 d = vUv - uCentre; float r2 = dot(d, d);
        vec3 c = S(vUv), n = S(vUv + vec2(0.0, px.y)), s = S(vUv - vec2(0.0, px.y)), e = S(vUv + vec2(px.x, 0.0)), w = S(vUv - vec2(px.x, 0.0));
        // edge smoothing where contrast is high, gentle sharpening where it isn't
        float lc = L(c), ln = L(n), ls = L(s), le = L(e), lw = L(w), mn = min(lc, min(min(ln, ls), min(le, lw))), mx = max(lc, max(max(ln, ls), max(le, lw)));
        float con = mx - mn, edge = smoothstep(0.08, 0.2, con); vec3 av = (n + s + e + w) * 0.25;
        vec2 g = vec2(ln - ls, lw - le); vec3 al = length(g) > 0.001 ? (S(vUv + normalize(g) * px * 0.6) + S(vUv - normalize(g) * px * 0.6)) * 0.5 : c;
        c = mix(max(c + (c - av) * SHARP, 0.0), mix(c, al, 0.65), edge * AA);
        if (uSpeed > 0.01) { vec3 q = c; float k = uSpeed * smoothstep(0.03, 0.35, r2); for (int i = 1; i <= 5; i++) q += S(vUv - d * k * 0.034 * float(i)); c = mix(c, q / 6.0, smoothstep(0.02, 0.12, r2)); }
        if (uCA > 0.0) { vec2 o = d * 0.012 * uCA * r2; c.r = mix(c.r, S(vUv + o).r, 0.9); c.b = mix(c.b, S(vUv - o).b, 0.9); }
        c += (texture2D(b1, vUv).rgb * 0.55 + texture2D(b2, vUv).rgb * 0.75) * uBloom;
        c = aces(c * uExp * uTint);
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat); c = mix(c, c * c * (3.0 - 2.0 * c), uCon);
        c *= mix(uLo, uHi, smoothstep(0.12, 0.75, l));
        vec2 v = vUv - 0.5; float vr = dot(v, v); c *= 1.0 - smoothstep(0.1, 0.62, vr * 1.5) * uVig;
        c = mix(c, vec3(0.5, 0.01, 0.02), uHurt * smoothstep(0.04, 0.42, vr) * 0.75);
        c = mix(c, vec3(1.0), uFlash); c *= 1.0 - uFade;
        c += (h(gl_FragCoord.xy * 0.71) - 0.5) * uGrain;
        gl_FragColor = vec4(c, 1.0);
      }`, this.u, { SHARP: low ? '0.38' : '0.16', AA: level === 'high' ? '0.35' : '1.0' });
    this.mesh = new THREE.Mesh(tri, this.mFinal); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.iv = 16; this.cpu = 6; this.t = 0; this.ceil = maxScale; this.hold = 0;
  }
  setSize(w, h) {
    this.w = w; this.h = h; const W = Math.max(2, Math.round(w * this.max)), H = Math.max(2, Math.round(h * this.max));
    this.rt.setSize(W, H); const q = (r, k) => r.setSize(Math.max(2, W >> k), Math.max(2, H >> k)); q(this.a, 2); q(this.b, 2); q(this.c, 4); q(this.d, 4); this.apply();
  }
  apply() { const s = this.scale / this.max; this.vw = Math.max(2, Math.round(this.rt.width * s)); this.vh = Math.max(2, Math.round(this.rt.height * s)); this.uv.set(this.vw / this.rt.width, this.vh / this.rt.height); this.u.px.value.set(1 / this.vw, 1 / this.vh); this.mBright.uniforms.px.value.set(1.5 / this.rt.width, 1.5 / this.rt.height); }
  pass(m, target) { this.mesh.material = m; this.r.setRenderTarget(target); this.r.render(this.mesh, cam); }
  render(scene, camera, extra) {
    const r = this.r; r.info.reset();
    this.rt.viewport.set(0, 0, this.vw, this.vh); this.rt.scissor.set(0, 0, this.vw, this.vh); this.rt.scissorTest = true;
    r.setRenderTarget(this.rt); r.autoClear = true; r.render(scene, camera);
    if (extra) { r.autoClear = false; r.clearDepth(); extra(r); }
    r.autoClear = false;
    if (this.u.uBloom.value > 0) {
      this.mBright.uniforms.t.value = this.rt.texture; this.pass(this.mBright, this.a);
      const bl = (x, y, r1) => { const D = this.mBlur.uniforms; D.t.value = x.texture; D.dir.value.set(r1 / x.width, 0); this.pass(this.mBlur, y); D.t.value = y.texture; D.dir.value.set(0, r1 / y.height); this.pass(this.mBlur, x); };
      bl(this.a, this.b, 1.3); this.mCopy.uniforms.t.value = this.a.texture; this.pass(this.mCopy, this.c); bl(this.c, this.d, 1.7);
    }
    this.u.t.value = this.rt.texture; this.u.b1.value = this.a.texture; this.u.b2.value = this.c.texture; this.u.uTime.value = performance.now() / 1000 % 60;
    this.pass(this.mFinal, null); r.autoClear = true;
  }
  // call once a frame with the frame interval and the time our own code took (ms)
  adapt(interval, cpu) {
    if (interval > 250 || document.hidden) return;
    this.iv += (interval - this.iv) * 0.06; this.cpu += (cpu - this.cpu) * 0.06; this.t += interval; if (this.t < 700) return; this.t = 0;
    if (this.iv > 20.5 && this.cpu < this.iv * 0.72 && this.scale > this.min) { this.ceil = Math.max(this.min, this.scale - 0.03); this.scale = Math.max(this.min, this.scale - 0.07); this.hold = 12; this.apply(); }
    else if (this.iv < 17.6 && this.scale < this.max) { if (this.hold-- <= 0) { this.scale = Math.min(this.max, this.scale + 0.05); if (this.scale > this.ceil) { this.ceil = this.scale; this.hold = 10; } this.apply(); } }
  }
  dispose() { for (const t of [this.rt, this.a, this.b, this.c, this.d]) t.dispose(); }
}
