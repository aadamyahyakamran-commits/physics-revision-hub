// Shared shader pieces. Everything is worked out in linear light and tone-mapped at the end of the frame.
export const SKY = `
uniform sampler2D uSky; uniform vec4 uSkyP; uniform sampler2D uHz; uniform float uFog;
float skyU(vec3 d){ return fract(1.0 - (atan(-d.z, d.x) + uSkyP.y) / 6.2831853); }
vec3 skyAt(vec3 d, float lod){ float e = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265; vec3 c = textureLod(uSky, vec2(skyU(d), clamp(1.0 - (0.5 - e) / uSkyP.z, 0.004, 0.996)), lod).rgb; return pow(c, vec3(2.2)) * uSkyP.x; }
vec3 fogCol(vec3 v){ return texture2D(uHz, vec2(skyU(v), 0.5)).rgb; }
vec3 addFog(vec3 c, vec3 rel){ float d = length(rel), f = 1.0 - exp(-pow(d * uFog, 1.35)); return mix(c, fogCol(rel / d), f); }`;
export const LAMPS = `
#if NL > 0
uniform vec4 uLamp[NL]; uniform vec3 uLampC;
#endif
uniform vec3 uSun, uSunC;
float ggx(float nh, float a){ float d = (nh * nh) * (a * a - 1.0) + 1.0; return a * a / (3.14159 * d * d + 1e-6); }`;
const HEAD = 'varying vec3 vW;\n';

// ---------------------------------------------------------------- road, kerbs and run-off
export const roadVS = `
attribute vec4 aA; attribute vec3 aB; attribute vec2 aLM; varying vec4 vA; varying vec3 vB; varying vec2 vLM; varying vec3 vW, vN;
void main(){ vA = aA; vB = aB; vLM = aLM; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const roadFS = `
varying vec4 vA; varying vec3 vB; varying vec2 vLM; varying vec3 vW, vN;
uniform sampler2D uLM, uAsp, uNor; uniform float uLMs, uWet, uTime, uLen; uniform vec4 uLine; uniform sampler2D uLineT;
${SKY} ${LAMPS}
float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float band(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main(){
  float lat = vA.x, w = vA.y, kerb = vA.z, R = vA.w, s = vB.y, ax = abs(lat), d = ax - w; vec3 rel = vW - cameraPosition; float dist = length(rel); vec3 V = -rel / dist;
  float fw = max(fwidth(lat), 0.004) * 0.75, fs = max(fwidth(s), 0.004);
  vec2 uv = vW.xz * 0.23; vec3 tx = texture2D(uAsp, uv).rgb; float g = dot(tx, vec3(0.333)); float big = ns(vW.xz * 0.045) * 0.6 + ns(vW.xz * 0.21) * 0.4;
  // tarmac: grit, long patches where it was relaid, dark rubber along the line, pale dust off it
  float grit = g * 2.1; vec3 col = vec3(0.046, 0.047, 0.051) * (0.62 + 0.42 * grit) * (0.82 + 0.36 * big);
  float patchy = step(0.5, h2(vec2(floor(s / 61.0), 3.0))) * 0.5 + step(0.5, h2(vec2(floor(s / 37.0), sign(lat)))) * 0.5; col *= 0.93 + 0.12 * patchy;
  float off = lat - vB.x, groove = exp(-off * off * 0.17) * vB.z + 0.55 * (exp(-pow(off - 0.8, 2.0) * 3.0) + exp(-pow(off + 0.8, 2.0) * 3.0)) * vB.z; col *= 1.0 - 0.52 * clamp(groove, 0.0, 1.0) * (0.85 + 0.3 * ns(vec2(s * 0.03, lat * 2.6)));
  float rough = 0.56 - 0.10 * clamp(groove, 0.0, 1.0); float paint = 0.0;
  // seams and the odd crack sealed with tar
  col *= 1.0 - 0.35 * band(abs(lat - 0.4 + ns(vec2(s * 0.02, 1.0)) * 0.1), -0.02, 0.018, fw) * step(ax, w);
  // edge lines
  float line = band(ax, w - 0.24, w - 0.08, fw); paint = line;
  // start line, grid boxes
  float gs = uLen - s; if (gs < 190.0 && ax < w) { float k = gs - 9.0, slot = floor(k / 8.0), inb = fract(k / 8.0) * 8.0, sd = mod(slot, 2.0) < 0.5 ? 1.0 : -1.0, x = lat * sd - 3.1; if (k > 0.0 && slot < 20.0) { float f = max(band(inb, 0.0, 0.16, fs) * band(x, -1.15, 1.15, fw), band(inb, 0.0, 1.7, fs) * max(band(x, -1.15, -1.0, fw), band(x, 1.0, 1.15, fw))); paint = max(paint, f); } }
  if (s < 0.9 || gs < 0.0) { vec2 c = floor(vec2(s / 0.45, lat / 0.45)); paint = max(paint, mod(c.x + c.y, 2.0) * step(ax, w)); }
  vec3 pc = vec3(0.62, 0.62, 0.61) * (0.8 + 0.35 * g); col = mix(col, pc, paint * (0.86 - 0.3 * clamp(groove, 0.0, 1.0))); rough = mix(rough, 0.42, paint);
  float ky = 1.0; vec3 N = normalize(vN);
  if (d > 0.0) {
    float K = smoothstep(0.35, 0.55, kerb), kin = K * (1.0 - smoothstep(1.72 - fw, 1.72 + fw, d));
    // run-off: smooth painted tarmac where there's room, then gravel; a coloured strip where there isn't
    float wide = smoothstep(12.0, 15.0, R), gr = smoothstep(0.50, 0.53, d / max(R, 1.0) + (ns(vW.xz * 0.8) - 0.5) * 0.02) * wide;
    vec3 ro = vec3(0.062, 0.063, 0.069) * (0.7 + 0.35 * grit) * (0.85 + 0.3 * big); float st = band(fract((d - 1.9) / 2.7), 0.0, 0.62, fw / 2.7) * step(1.9, d) * wide * (1.0 - smoothstep(0.30, 0.36, d / R)); vec3 sc = mod(floor((d - 1.9) / 2.7), 2.0) < 0.5 ? vec3(0.115, 0.040, 0.36) : vec3(0.32, 0.55, 0.03); ro = mix(ro, sc * (0.75 + 0.35 * g), st * 0.85);
    float turf = (1.0 - wide) * (1.0 - smoothstep(0.0, 0.4, abs(d - 2.2) - 1.9)); vec3 tc = vec3(0.016, 0.060, 0.026) * (0.6 + 0.8 * ns(vW.xz * 7.0)); ro = mix(ro, tc, turf * (1.0 - K * step(d, 1.75)));
    float n1 = ns(vW.xz * 9.0), n2 = ns(vW.xz * 2.3); vec3 gv = vec3(0.36, 0.285, 0.20) * (0.55 + 0.45 * n1 + 0.25 * n2); ro = mix(ro, gv, gr); rough = mix(0.5, 0.95, max(gr, turf));
    // kerbs: ridged blocks, violet and white, worn where cars ride them
    float per = s / 2.0, kc = mod(floor(per), 2.0), ke = 1.0 - smoothstep(0.0, fs / 2.0 + 0.004, abs(fract(per + 0.5) - 0.5)); vec3 kcol = mix(vec3(0.60, 0.60, 0.59), vec3(0.14, 0.035, 0.40), kc); float ridge = 0.5 + 0.5 * sin(s * 31.4); kcol *= 0.78 + 0.22 * ridge * (1.0 - smoothstep(20.0, 60.0, dist)); kcol *= 1.0 - 0.35 * ns(vec2(s * 0.4, d * 3.0)); kcol = mix(kcol, vec3(0.18), ke * 0.3);
    vec3 dc = mix(ro, kcol, kin); float m = smoothstep(-fw, fw, d); col = mix(col, dc, m); rough = mix(rough, 0.40, kin); ky = 1.0 - max(gr, turf) * (1.0 - kin); }
#ifdef DETAIL
  vec3 nm = texture2D(uNor, uv).rgb * 2.0 - 1.0; float nk = 0.55 * (1.0 - smoothstep(8.0, 60.0, dist)) * (1.0 - 0.85 * uWet); N = normalize(N + vec3(nm.x, 0.0, -nm.y) * nk);
#endif
  vec3 lm = texture2D(uLM, vLM).rgb; lm = lm * lm * uLMs;
  // skid marks and rubber laid by cars live in their own mesh; water sits in the low spots
  float pud = 0.0; if (uWet > 0.0) { pud = uWet * ky * smoothstep(0.50, 0.66, ns(vW.xz * 0.09) * 0.55 + ns(vW.xz * 0.31) * 0.45); col *= 1.0 - 0.45 * uWet; rough = mix(rough, 0.13, uWet * ky * 0.75); rough = mix(rough, 0.035, pud); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), pud * 0.85)); }
  vec3 c = col * lm; float nv = max(dot(N, V), 0.02), F = 0.035 + (0.965 * (1.0 - rough * 0.72)) * pow(1.0 - nv, 5.0); vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y) + 0.015; Rf = normalize(Rf);
  float occ = clamp(dot(lm, vec3(0.5)) + 0.25, 0.25, 1.0) * (0.22 + 0.78 * ky); c += skyAt(Rf, 1.0 + 7.0 * rough) * F * (1.0 - rough * 0.55) * occ;
#if NL > 0
  float al = rough * rough; al = max(al, 0.004); for (int i = 0; i < NL; i++) { vec3 L = uLamp[i].xyz - vW; float l2 = dot(L, L); L *= inversesqrt(l2); vec3 H = normalize(L + V); float nl = max(dot(N, L), 0.0); c += uLampC * (uLamp[i].w * nl / l2 * min(ggx(max(dot(N, H), 0.0), al), 60.0) * (0.035 + 0.965 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * 0.25 / (nv * 0.6 + 0.15)); }
#endif
  if (uSunC.x > 0.0) { vec3 H = normalize(uSun + V); float al2 = rough * rough; c += uSunC * max(dot(N, uSun), 0.0) * ggx(max(dot(N, H), 0.0), al2) * 0.05 * smoothstep(0.55, 0.9, lm.r / uLMs); }
  // racing line guide
  if (uLine.x > 0.0 && dist < uLine.y) { float u = band(off, -0.42, 0.42, fw), ah = mod(s - uLine.z + uLen, uLen); vec4 q = texture2D(uLineT, vec2(s / uLen, 0.5)); float a = u * smoothstep(5.0, 14.0, ah) * (1.0 - smoothstep(uLine.y * 0.55, uLine.y, ah)) * step(0.22, fract(s * 0.25)) * (uLine.x > 1.5 ? 1.0 : q.a); vec3 lc = mix(vec3(0.05, 0.75, 0.16), vec3(1.0, 0.55, 0.02), smoothstep(0.02, 0.35, q.r)); lc = mix(lc, vec3(1.0, 0.04, 0.03), smoothstep(0.4, 0.8, q.r)); c = mix(c, lc * 1.25, a * 0.62); }
  gl_FragColor = vec4(addFog(c, rel), 1.0);
}`;

// ---------------------------------------------------------------- buildings, walls: painted by vertex, lit by the light map
export const solidVS = `uniform float uLMv; attribute vec4 aC; attribute vec2 aLM; varying vec4 vC; varying vec2 vLM; varying vec3 vW; void main(){ vC = aC; vLM = vec2(aLM.x, aLM.y * uLMv); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const solidFS = `varying vec4 vC; varying vec2 vLM; varying vec3 vW; uniform sampler2D uLM; uniform float uLMs; ${SKY}
float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec3 a = vC.rgb * vC.rgb; vec3 rel = vW - cameraPosition; float d = length(rel); vec3 lm = texture2D(uLM, vLM).rgb; lm = lm * lm * uLMs;
#ifdef DETAIL
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); vec2 q = abs(n.y) > 0.7 ? vW.xz : vec2(abs(n.x) > abs(n.z) ? vW.z : vW.x, vW.y); float st = ns(vec2(q.x * 1.7, q.y * 0.35)) * 0.5 + ns(q * 5.0) * 0.3 + ns(q * 0.4) * 0.4; a *= mix(1.0, 0.70 + 0.46 * st, 0.62 - 0.4 * smoothstep(0.12, 0.35, a.g)); if (dot(n, rel) > 0.0) n = -n; float fr = pow(1.0 - abs(dot(n, rel) / d), 5.0); vec3 rf = reflect(rel / d, n); rf.y = abs(rf.y); vec3 sp = skyAt(rf, 6.0) * (0.02 + 0.35 * fr);
#else
  vec3 sp = vec3(0.0);
#endif
  gl_FragColor = vec4(addFog(a * lm + sp * min(1.0, dot(lm, vec3(1.0)) + 0.2) + a * vC.a * 15.9 * 1.3, rel), 1.0); }`;

export const uvVS = `attribute vec4 aC; attribute vec2 aUV; varying vec4 vC; varying vec2 vU; varying vec3 vW; void main(){ vC = aC; vU = aUV; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const adsFS = `varying vec4 vC; varying vec2 vU; varying vec3 vW; uniform sampler2D uT; uniform float uGlow; ${SKY} void main(){ vec3 rel = vW - cameraPosition; vec2 u = vec2(vU.x, vU.y / 14.0); vec3 t = texture2D(uT, u).rgb; t = t * t; float px = 1.0;
#ifdef DETAIL
  vec2 g = fract(vec2(vU.x * 256.0, vU.y * 32.0)) - 0.5; px = mix(1.0, 1.25 - dot(g, g) * 2.2, 1.0 - smoothstep(4.0, 14.0, length(rel)));
#endif
  gl_FragColor = vec4(addFog(t * (vC.a * 15.9 * uGlow) * px, rel), 1.0); }`;
export const crowdFS = `varying vec4 vC; varying vec2 vU; varying vec3 vW; uniform sampler2D uT, uP; uniform vec3 uAmb; uniform float uTime, uLive, uPx; ${SKY} float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main(){ vec3 rel = vW - cameraPosition; float dist = length(rel); vec2 seat = floor(vU * vec2(19.0, 11.0)); vec3 t = texture2D(uT, vU).rgb; vec3 c = t * t * 0.85;
#ifdef DETAIL
  // Near stands: every seat is its own upright cut-out. The slab is the line over everyone's heads; the view ray
  // is followed down from it into the rows until it lands on somebody.
  float fade = smoothstep(70.0, 105.0, dist); if (fade < 1.0) {
    vec3 V = rel / dist; vec2 O = normalize(vC.rb * vC.rb * 2.0 - 1.0), A = vec2(O.y, -O.x); float hz = max(length(V.xz), 0.05), vo = max(-dot(V.xz, O), 0.04), va = dot(V.xz, A), ct = max(vo / hz, 0.16), run = va / vo, sl = V.y / vo, sg = va < 0.0 ? -1.0 : 1.0; run = clamp(run, -7.0, 7.0);
    float r = vU.y * 7.0, x = vU.x * 8.0, k0 = floor(r + 0.5), lod = clamp(log2(75.0 * dist / uPx) + 0.1, 0.0, 3.0); vec3 hit = vec3(0.010, 0.005, 0.026) * (0.6 + 0.4 * step(0.5, fract(x * 2.375))); bool got = false;
    for (int j = 0; j < 2; j++) { float k = k0 + float(j), dz = (k + 0.5 - r) * 1.289, dn = dz * (0.561 - sl), a = x + dz * run; if (dn > 1.05) break; float i0 = floor(a / 0.421);
      for (int q = 0; q < 3; q++) { float i = i0 - sg * (1.0 - float(q)), n = mod(i, 4096.0); vec2 id = vec2(n, k); float h = h2(id), g = h2(id + 17.0); if (h < 0.07) continue; float jump = step(0.72, g) * uLive, ac = (i + 0.5 + (g - 0.5) * 0.20) * 0.421, w = (a - ac) * ct / 0.853 + 0.5, y = 1.0 - (dn - 0.03 - 0.05 * h + 0.07 * jump * abs(sin(uTime * (4.0 + 3.0 * g) + h * 40.0))) / 1.067; if (w < 0.03 || w > 0.97 || y < 0.01 || y > 0.99) continue;
        float m = floor(h2(id + 5.0) * 96.0); vec4 p = textureLod(uP, vec2((mod(m, 16.0) + (h > 0.5 ? w : 1.0 - w)) / 16.0, 1.0 - (floor(m / 16.0) + 1.0 - y) / 6.0), lod); if (p.a < 0.5) continue; hit = p.rgb * p.rgb * (0.30 + 0.70 * smoothstep(1.0, 0.25, dn)) * (0.85 + 0.3 * g); got = true; break; }
      if (got) break; }
    c = mix(hit, c, fade); }
#endif
  c *= uAmb; float fl = step(0.9994, h2(seat + floor(uTime * 11.0) * 0.37)) * uLive; vec2 q = fract(vU * vec2(19.0, 11.0)) - 0.5; c += vec3(9.0, 9.5, 11.0) * fl * exp(-dot(q, q) * 22.0); gl_FragColor = vec4(addFog(c, rel), 1.0); }`;
export const fenceFS = `varying vec4 vC; varying vec2 vU; varying vec3 vW; uniform sampler2D uT; uniform vec3 uAmb; ${SKY} void main(){ vec3 rel = vW - cameraPosition; float a = texture2D(uT, vU).r; float f = 1.0 - exp(-pow(length(rel) * uFog, 1.35)); gl_FragColor = vec4(uAmb * 0.20, a * 0.62 * (1.0 - f)); }`;
export const glassFS = `varying vec4 vC; varying vec2 vU; varying vec3 vW; uniform float uWin, uPx; uniform sampler2D uP; ${SKY} float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
#ifdef DETAIL
// the guest floors over the garages: real rooms behind the glass, worked out per pixel
vec3 room(vec3 V, vec2 p, float fl, float dist, float glow){
  float W = 19.375, rm = floor(p.x / W), x = p.x - rm * W, z = max(V.z, 0.03); vec3 D = vec3(V.x, V.y, z); float H = 3.7, dep = 7.5, on = step(h2(vec2(rm, fl + 3.0)), 0.25 + 0.68 * uWin) * 0.94 + 0.06;
  float tb = dep / z, tc = D.y > 0.0 ? (H - p.y) / D.y : p.y / max(-D.y, 1e-4), tw = D.x > 0.0 ? (W - x) / D.x : x / max(-D.x, 1e-4), t = min(tb, min(tc, tw)); vec3 q = vec3(x, p.y, 0.0) + D * t; float dk = exp(-q.z * 0.10); vec3 c, warm = vec3(1.0, 0.80, 0.56), ac = h2(vec2(rm, 7.0)) < 0.5 ? vec3(0.16, 0.05, 0.55) : vec3(0.05, 0.28, 0.36);
  if (t == tc) { if (D.y > 0.0) { float s = smoothstep(0.10, 0.04, abs(fract(q.z / 2.5) - 0.5)) * step(0.06, fract(q.x / 2.42)); c = warm * (0.20 + 4.2 * s); } else c = warm * 0.10 * (0.8 + 0.4 * step(0.5, fract(q.x * 0.5))); }
  else if (t == tw) c = warm * 0.26 * (0.6 + 0.4 * q.y / H); else { c = warm * 0.34 * (0.55 + 0.45 * q.y / H); float pn = floor(q.x / 4.84), px = fract(q.x / 4.84); if (px > 0.14 && px < 0.86 && q.y > 1.3 && q.y < 3.0) c = h2(vec2(pn, rm)) < 0.6 ? ac * (0.7 + 0.5 * sin(q.x * 1.7 + q.y * 2.0)) : vec3(0.25, 0.42, 0.65); if (q.y < 1.05) c *= 0.35; }
  c *= dk;
  for (int j = 0; j < 2; j++) { float zz = 0.8 + 2.4 * float(j), a = x + D.x / z * zz, y = p.y + D.y / z * zz; if (zz / z > t || y < 0.0 || y > 1.95) continue; float n = floor(a / 0.78), h = h2(vec2(n + rm * 31.0, fl + float(j) * 9.0)); if (h < 0.42) continue; float w = (a / 0.78 - n - 0.5 + (h - 0.7) * 0.2) / 1.05 + 0.5, m = floor(h * 911.0), yy = (y - 0.82) / 1.02; if (w < 0.03 || w > 0.97) continue; m = mod(m, 96.0); vec4 f = textureLod(uP, vec2((mod(m, 16.0) + w) / 16.0, 1.0 - (floor(m / 16.0) + 1.0 - clamp(yy, 0.02, 0.98)) / 6.0), clamp(log2(75.0 * dist / uPx), 0.0, 3.0)); if (yy < 0.02) f = vec4(vec3(0.10), step(abs(w - 0.5), 0.19)); if (f.a > 0.5) { c = f.rgb * f.rgb * warm * (0.55 - 0.15 * float(j)); break; } }
  return c * on * glow; }
#endif
void main(){ vec3 rel = vW - cameraPosition; float d = length(rel); vec3 V = rel / d; vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, V) > 0.0) n = -n; vec2 c = floor(vU), f = fract(vU), fw = min(fwidth(vU) * 1.2, vec2(0.5)); bool big = vU.y > 50.0; float r = h2((big ? vec2(floor(c.x / 12.0), c.y) : c) + floor(vW.xz * 0.004)), on = step(1.0 - uWin * (big ? 0.8 : 0.22 + 0.42 * h2(floor(c * 0.25) + 3.0)), r); vec2 e = big ? vec2(0.028, 0.045) : vec2(0.06, 0.14); float m = smoothstep(e.x, e.x + fw.x, f.x) * (1.0 - smoothstep(1.0 - e.x - fw.x, 1.0 - e.x, f.x)) * smoothstep(e.y, e.y + fw.y, f.y) * (1.0 - smoothstep(1.0 - e.y - fw.y, 1.0 - e.y, f.y)); m = mix(m, big ? 0.86 : 0.62, smoothstep(0.35, 0.5, max(fw.x, fw.y)));
  vec3 lit = vC.rgb * vC.rgb * vec3(1.0, 0.86, 0.66) * (0.20 + 0.70 * h2(c + 9.0)) * vC.a * 15.9 * (0.35 + 0.65 * f.y * f.y) * on * 0.24;
#ifdef DETAIL
  if (big) lit = room(V, vec2(vU.x * 1.6146, f.y * 3.7), c.y, d, vC.a * 1.25);
#endif
  float fr = pow(1.0 - abs(dot(n, V)), 5.0); vec3 rf = reflect(V, n); rf.y = abs(rf.y); vec3 g = skyAt(rf, 3.0) * (0.07 + 0.93 * fr) * 0.8 + vec3(0.004, 0.005, 0.007); gl_FragColor = vec4(addFog(mix(vec3(0.012, 0.013, 0.016) + 0.05 * skyAt(vec3(0.0, 1.0, 0.0), 8.0), g + lit * (1.0 - fr), m), rel), 1.0); }`;
export const ledFS = `varying vec4 vC; varying vec2 vU; varying vec3 vW; uniform float uTime, uWin; ${SKY} void main(){ vec3 rel = vW - cameraPosition; float t = vU.x * 2.0 + vU.y * 1.4 - uTime * 0.09; vec3 c = 0.5 + 0.5 * cos(6.2831 * (t + vec3(0.02, 0.36, 0.62))); c = mix(vec3(0.32, 0.10, 1.0), mix(vec3(1.0, 0.16, 0.45), vec3(0.45, 1.0, 0.10), c.y), c.x); float r = 0.75 + 0.25 * sin(uTime * 2.0 - vU.x * 25.0); gl_FragColor = vec4(addFog(c * r * vC.a * 15.9 * (0.25 + 0.75 * uWin), rel), 1.0); }`;

export const groundVS = `attribute vec2 aLM; varying vec2 vLM; varying vec3 vW, vN; void main(){ vLM = aLM; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const groundFS = `varying vec2 vLM; varying vec3 vW, vN; uniform sampler2D uLM; uniform float uLMs; ${SKY} float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec3 rel = vW - cameraPosition; float n = ns(vW.xz * 0.05), m = ns(vW.xz * 0.6), q = ns(vW.xz * 0.012), rp = ns(vec2(vW.x * 0.9 + n * 5.0, vW.z * 0.12)); vec3 a = vec3(0.34, 0.265, 0.18) * (0.72 + 0.3 * m + 0.25 * q + 0.10 * rp); a = mix(a, vec3(0.085, 0.10, 0.045) * (0.6 + 0.8 * m), smoothstep(0.62, 0.74, n * 0.6 + m * 0.4) * 0.8); vec3 lm = texture2D(uLM, vLM).rgb; lm = lm * lm * uLMs; gl_FragColor = vec4(addFog(a * lm * (0.75 + 0.35 * vN.y), rel), 1.0); }`;
// pit lane and paddock paving
export const paveFS = `varying vec2 vLM; varying vec3 vW, vN; uniform sampler2D uLM, uAsp; uniform float uLMs; uniform vec4 uPit; ${SKY}
float band(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main(){ vec3 rel = vW - cameraPosition; vec2 fw = max(fwidth(vW.xz), vec2(0.004)); float g = dot(texture2D(uAsp, vW.xz * 0.23).rgb, vec3(0.333)); vec3 a = vec3(0.070, 0.071, 0.075) * (0.62 + 0.9 * g); float z = vW.z - uPit.z, x = vW.x; if (z > 12.0) a = vec3(0.15, 0.15, 0.155) * (0.7 + 0.6 * g); float p = max(band(z, -11.3, -11.15, fw.y), band(z, -5.6, -5.45, fw.y));
  if (x > uPit.x && x < uPit.y && z < 0.0 && z > -5.4) { float gw = (uPit.y - uPit.x) / uPit.w, k = fract((x - uPit.x) / gw) * gw - gw * 0.5; p = max(p, band(z, -4.9, -0.7, fw.y) * max(band(abs(k), 3.0, 3.12, fw.x), 0.0)); p = max(p, max(band(z, -4.9, -4.78, fw.y), band(z, -0.82, -0.7, fw.y)) * step(abs(k), 3.1)); a = mix(a, a * vec3(0.62, 0.62, 0.66), band(abs(k), -1.0, 3.0, fw.x) * band(z, -4.8, -0.8, fw.y)); }
  a = mix(a, vec3(0.6), p * 0.8); vec3 lm = texture2D(uLM, vLM).rgb; lm = lm * lm * uLMs; vec3 V = normalize(rel); float F = 0.03 + 0.5 * pow(1.0 - max(-V.y, 0.0), 5.0); gl_FragColor = vec4(addFog(a * lm + skyAt(vec3(V.x, abs(V.y) + 0.02, V.z), 5.0) * F * 0.6, rel), 1.0); }`;
export const skyVS = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;
export const skyFS = `varying vec3 vD; uniform float uStars, uTime; ${SKY} float h3(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); } void main(){ vec3 d = normalize(vD); vec3 c = skyAt(d, 0.0); if (d.y < 0.02) c = mix(fogCol(normalize(vec3(d.x, 0.0, d.z))), c, smoothstep(-0.02, 0.02, d.y)); if (uSunC.x > 0.0) { float k = max(dot(d, uSun), 0.0); c += uSunC * (pow(k, 3500.0) * 18.0 + pow(k, 220.0) * 0.30 + pow(k, 14.0) * 0.035); } gl_FragColor = vec4(c, 1.0); }`.replace('uniform float uStars', 'uniform vec3 uSun, uSunC; uniform float uStars');
export const waterFS = `varying vec3 vW; uniform float uTime; ${SKY} float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
uniform vec3 uSun, uSunC; float hh(vec2 p){ return ns(p * 0.35 + uTime * 0.32) * 0.6 + ns(p * 0.9 - uTime * vec2(0.5, 0.3)) * 0.28 + ns(p * 2.3 + uTime * 0.8) * 0.12; } void main(){ vec3 rel = vW - cameraPosition; float d = length(rel); vec3 V = rel / d; vec2 p = vW.xz; float e = 0.22, h = hh(p); vec3 N = normalize(vec3((h - hh(p + vec2(e, 0.0))) * 0.55, 1.0, (h - hh(p + vec2(0.0, e))) * 0.55)); vec3 r = reflect(V, N); r.y = abs(r.y); float F = 0.03 + 0.97 * pow(1.0 - max(dot(-V, N), 0.0), 5.0); vec3 c = mix(vec3(0.006, 0.018, 0.024) * (uSkyP.x * 0.6 + 0.4), skyAt(r, 1.5), F);
  // lights on the far side smear down across the ripples
  float str = pow(ns(vec2(p.x * 0.42 + N.x * 7.0, 3.0)), 5.0) * 1.8; c += mix(vec3(1.0, 0.75, 0.45), vec3(0.5, 0.35, 1.0), ns(vec2(p.x * 0.05, 9.0))) * str * F * uSkyP.w; if (uSunC.x > 0.0) c += uSunC * pow(max(dot(r, uSun), 0.0), 380.0) * 2.0; gl_FragColor = vec4(addFog(c, rel), 1.0); }`;
export const plainVS = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const mastVS = `attribute float aE; varying float vE; varying vec3 vW; void main(){ vE = aE; vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const mastFS = `varying float vE; varying vec3 vW; uniform vec3 uLampC, uAmb; uniform float uOn; ${SKY} void main(){ vec3 rel = vW - cameraPosition; gl_FragColor = vec4(addFog(vE > 0.5 ? mix(vec3(0.35), uLampC * 9.0, uOn) : uAmb * 0.16, rel), 1.0); }`;
export const glowVS = `attribute vec3 aDir; varying float vK; uniform float uPx; void main(){ vec4 v = viewMatrix * vec4(position, 1.0); vec3 rel = cameraPosition - position; float d = length(rel); vK = pow(max(dot(rel / d, aDir), 0.0), 1.2) * 0.92 + 0.08; gl_PointSize = clamp(uPx * 11.0 / d, 3.0, 340.0); gl_Position = projectionMatrix * v; }`;
export const glowFS = `varying float vK; uniform vec3 uLampC; uniform float uOn; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); float a = exp(-r * r * 7.0) * 0.55 + pow(max(1.0 - r, 0.0), 3.0) * 0.30 + exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 2.6) * 0.35; gl_FragColor = vec4(uLampC * a * vK * uOn * 2.1, 1.0); }`;
export const palmVS = `attribute vec4 aP; varying vec2 vU; varying vec3 vW; varying float vS, vH; void main(){ vU = uv; vS = aP.x; vec3 p = position; float sw = uv.x * aP.x; vec4 w = instanceMatrix * vec4(p, 1.0); vH = position.y; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const palmFS = `varying vec2 vU; varying vec3 vW; varying float vS, vH; uniform sampler2D uT; uniform vec3 uAmb, uLampC, uSunC; uniform float uOn; ${SKY} void main(){ vec3 rel = vW - cameraPosition; vec4 t = vS > 0.5 ? texture2D(uT, vU) : vec4(0.20, 0.145, 0.10, 1.0); if (t.a < 0.42) discard; vec3 a = vS > 0.5 ? t.rgb * t.rgb * vec3(1.35, 1.25, 1.2) : t.rgb * (0.6 + 0.4 * step(0.5, fract(vH * 2.4))); vec3 L = uAmb * (vS > 0.5 ? 0.55 + 0.6 * (1.0 - vU.x) : 0.5) + uLampC * uOn * 0.34 + uSunC * 0.16; gl_FragColor = vec4(addFog(a * L, rel), 1.0); }`;
export const shadowVS = `attribute vec4 aS; varying vec2 vU; varying float vA; void main(){ vU = uv; vA = aS.x; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`;
export const shadowFS = `varying vec2 vU; varying float vA; uniform sampler2D uT; void main(){ float a = texture2D(uT, vU).r; gl_FragColor = vec4(0.0, 0.0, 0.0, min(a * 1.12, 1.0) * vA); }`;
