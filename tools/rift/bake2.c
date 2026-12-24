// Second baker: area lights, two bounces read back from the lightmap itself, sun and sky, and reflection rays.
// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC bake2.c -o bake2.so
#include "bake.c"
typedef struct { float p[3], u[3], v[3], iu, iv; int x, y, w, h, rot; } Quad;
static Quad *QD; static int nq, *TQ; static float *EM, *TR; static float *LM; static int LW, LH; static float *LT; static int nl;
// quads: p0,p1,p3 (9 floats) and chart x,y,w,h,rot. triq: quad of each triangle or -1. em: emitted light per triangle
void setup2(const int *triq, const float *em, int n, const float *qp, const int *qc, int q, const float *lights, int l) {
  free(QD); free(TQ); free(EM); free(TR); free(LT); QD = malloc(sizeof(Quad) * (q + 1)); TQ = malloc(n * 4); EM = malloc(n * 12); TR = calloc(n, 12); LT = malloc(l * 60 + 4); memcpy(TQ, triq, n * 4); memcpy(EM, em, n * 12); memcpy(LT, lights, l * 60); nl = l; nq = q;
  for (int i = 0; i < q; i++) { Quad *a = QD + i; const float *p = qp + i * 9; float lu = 0, lv = 0; for (int k = 0; k < 3; k++) { a->p[k] = p[k]; a->u[k] = p[3 + k] - p[k]; a->v[k] = p[6 + k] - p[k]; lu += a->u[k] * a->u[k]; lv += a->v[k] * a->v[k]; } a->iu = 1 / lu; a->iv = 1 / lv; a->x = qc[i * 5]; a->y = qc[i * 5 + 1]; a->w = qc[i * 5 + 2]; a->h = qc[i * 5 + 3]; a->rot = qc[i * 5 + 4]; }
}
void setlm(float *lm, int w, int h, const float *tr, int n) { LM = lm; LW = w; LH = h; memcpy(TR, tr, n * 12); }
static inline void lookup(int t, const float *p, float *L) {
  int q = TQ[t]; if (q < 0) { L[0] = TR[t * 3]; L[1] = TR[t * 3 + 1]; L[2] = TR[t * 3 + 2]; return; }
  Quad *a = QD + q; float r[3] = { p[0] - a->p[0], p[1] - a->p[1], p[2] - a->p[2] }, u = (r[0] * a->u[0] + r[1] * a->u[1] + r[2] * a->u[2]) * a->iu, v = (r[0] * a->v[0] + r[1] * a->v[1] + r[2] * a->v[2]) * a->iv; u = u < 0 ? 0 : u > 1 ? 1 : u; v = v < 0 ? 0 : v > 1 ? 1 : v;
  int i = (int)(u * (a->w - 1) + .5f), j = (int)(v * (a->h - 1) + .5f), X = a->rot ? a->x + j : a->x + i, Y = a->rot ? a->y + i : a->y + j; float *l = LM + (Y * LW + X) * 3; L[0] = l[0]; L[1] = l[1]; L[2] = l[2];
}
static inline int facing(int t, const float *d) { float *q = T + t * 9, a[3] = { q[3] - q[0], q[4] - q[1], q[5] - q[2] }, b[3] = { q[6] - q[0], q[7] - q[1], q[8] - q[2] }; return (a[1] * b[2] - a[2] * b[1]) * d[0] + (a[2] * b[0] - a[0] * b[2]) * d[1] + (a[0] * b[1] - a[1] * b[0]) * d[2] < 0; }
// light straight from the area lights and the sun
void direct(const float *P, const float *Nn, int M, const float *sun, const float *sc, int ns, int q, float eps, float *out) {
  #pragma omp parallel for schedule(dynamic, 256)
  for (int m = 0; m < M; m++) {
    unsigned s = 2654435761u * (m + 1) ^ 0x51ED270Bu; const float *n = Nn + m * 3; float o[3] = { P[m * 3] + n[0] * eps, P[m * 3 + 1] + n[1] * eps, P[m * 3 + 2] + n[2] * eps }, L[3] = { 0, 0, 0 }, tt, nl_ = n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2];
    if (nl_ > 0 && sc[0] > 0) { int v = 0; for (int i = 0; i < ns; i++) { float d[3], j = .02f; for (int a = 0; a < 3; a++) d[a] = sun[a] + (rn(&s) + rn(&s) - 1) * j; float l = 1 / sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]); d[0] *= l; d[1] *= l; d[2] *= l; if (hit(o, d, 400, 1, &tt) < 0) v++; if (i == 3 && (v == 0 || v == 4)) { v = v ? ns : 0; break; } } for (int a = 0; a < 3; a++) L[a] += sc[a] * nl_ * v / ns; }
    for (int i = 0; i < nl; i++) {      // centre, half u, half v, colour, normal
      float *g = LT + i * 15, d[3] = { g[0] - o[0], g[1] - o[1], g[2] - o[2] }, d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], lu = sqrtf(g[3] * g[3] + g[4] * g[4] + g[5] * g[5]), lv = sqrtf(g[6] * g[6] + g[7] * g[7] + g[8] * g[8]), A = 4 * lu * lv, R = lu + lv, mx = g[9] > g[10] ? (g[9] > g[11] ? g[9] : g[11]) : (g[10] > g[11] ? g[10] : g[11]); if (d[0] * n[0] + d[1] * n[1] + d[2] * n[2] < -R) continue; float est = mx * A / (3.1416f * (d2 + R * R * .5f)); if (est < .018f) continue; int k = est > .5f ? q : est > .12f ? (q * 2) / 3 : q / 2; int ku = lu > lv * 3 ? k : (int)ceilf(sqrtf(k)), kv = lu > lv * 3 ? 1 : (int)ceilf(sqrtf(k)); if (lv > lu * 3) { ku = 1; kv = k; } float S = 0; float r0 = rn(&s), r1 = rn(&s);
      for (int a = 0; a < ku; a++) for (int b = 0; b < kv; b++) { float x = ((a + (ku > 3 ? rn(&s) : r0)) / ku) * 2 - 1, y = ((b + (kv > 3 ? rn(&s) : r1)) / kv) * 2 - 1, w[3] = { g[0] + g[3] * x + g[6] * y - o[0], g[1] + g[4] * x + g[7] * y - o[1], g[2] + g[5] * x + g[8] * y - o[2] }, l2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2], l = sqrtf(l2); w[0] /= l; w[1] /= l; w[2] /= l; float c = w[0] * n[0] + w[1] * n[1] + w[2] * n[2], e = -(w[0] * g[12] + w[1] * g[13] + w[2] * g[14]); if (c <= 0 || e <= 0) continue; if (hit(o, w, l - .03f, 1, &tt) >= 0) continue; S += c * e / (l2 + .01f); }
      S *= A / (3.14159f * ku * kv); L[0] += g[9] * S; L[1] += g[10] * S; L[2] += g[11] * S;
    }
    out[m * 3] = L[0]; out[m * 3 + 1] = L[1]; out[m * 3 + 2] = L[2];
  }
}
static inline void skyc(const float *d, const float *st, const float *sh, float *G) { float t = d[1] < 0 ? 0 : sqrtf(d[1]); for (int a = 0; a < 3; a++) G[a] += (sh[a] + (st[a] - sh[a]) * t) * (d[1] < 0 ? .4f : 1); }
// light bounced off everything else, read from the last pass
void gather(const float *P, const float *Nn, int M, const float *st, const float *sh, int nh, float maxd, float eps, float *out) {
  int k = (int)sqrtf(nh);
  #pragma omp parallel for schedule(dynamic, 256)
  for (int m = 0; m < M; m++) {
    unsigned s = 2654435761u * (m + 7) ^ 0x9E3779B9u; const float *n = Nn + m * 3; float o[3] = { P[m * 3] + n[0] * eps, P[m * 3 + 1] + n[1] * eps, P[m * 3 + 2] + n[2] * eps }, tt, up[3] = { 0, 0, 0 }; up[fabsf(n[1]) < .9f ? 1 : 0] = 1; float tx[3] = { up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0] }, tl = 1 / sqrtf(tx[0] * tx[0] + tx[1] * tx[1] + tx[2] * tx[2]); tx[0] *= tl; tx[1] *= tl; tx[2] *= tl; float ty[3] = { n[1] * tx[2] - n[2] * tx[1], n[2] * tx[0] - n[0] * tx[2], n[0] * tx[1] - n[1] * tx[0] }, G[3] = { 0, 0, 0 }, r1 = rn(&s);
    for (int i = 0; i < k * k; i++) { float u = (i / k + rn(&s)) / k, w = (i % k + r1) / k * 6.2831853f, r = sqrtf(u), z = sqrtf(1 - u), cx = cosf(w) * r, cy = sinf(w) * r, d[3]; for (int a = 0; a < 3; a++) d[a] = tx[a] * cx + ty[a] * cy + n[a] * z; int h = hit(o, d, maxd, 0, &tt); if (h < 0) { skyc(d, st, sh, G); continue; } if (EM[h * 3] + EM[h * 3 + 1] + EM[h * 3 + 2] > .02f || !facing(h, d)) continue; float p[3] = { o[0] + d[0] * tt, o[1] + d[1] * tt, o[2] + d[2] * tt }, L[3]; lookup(h, p, L); for (int a = 0; a < 3; a++) G[a] += A[h * 3 + a] * L[a]; }
    for (int a = 0; a < 3; a++) out[m * 3 + a] = G[a] / (k * k);
  }
}
// what a ray sees: for reflection maps
void look(const float *O, const float *D, int M, const float *st, const float *sh, float *out) {
  #pragma omp parallel for schedule(dynamic, 256)
  for (int m = 0; m < M; m++) { float tt, L[3], G[3] = { 0, 0, 0 }; const float *o = O + m * 3, *d = D + m * 3; int h = hit(o, d, 300, 0, &tt); if (h < 0) skyc(d, st, sh, G); else if (EM[h * 3] + EM[h * 3 + 1] + EM[h * 3 + 2] > .02f) for (int a = 0; a < 3; a++) G[a] = EM[h * 3 + a]; else if (facing(h, d)) { float p[3] = { o[0] + d[0] * tt, o[1] + d[1] * tt, o[2] + d[2] * tt }; lookup(h, p, L); for (int a = 0; a < 3; a++) G[a] = A[h * 3 + a] * L[a]; } out[m * 3] = G[0]; out[m * 3 + 1] = G[1]; out[m * 3 + 2] = G[2]; }
}
// is the way from o along d free for L metres?
void clearway(const float *O, const float *D, const float *L, int M, int *out) {
  #pragma omp parallel for schedule(dynamic, 512)
  for (int m = 0; m < M; m++) { float t; out[m] = hit(O + m * 3, D + m * 3, L[m], 1, &t) < 0; }
}
