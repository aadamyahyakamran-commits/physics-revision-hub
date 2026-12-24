// Light baker: sun with soft edges, sky occlusion and one bounce, for any list of points.
// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC bake.c -o bake.so
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <float.h>
typedef struct { float b[6]; int l, r, s, n; } Node;
static Node *N; static int nn, *I; static float *T, *A, *C; static int nt;
static void bounds(int s, int e, float *b) { b[0] = b[1] = b[2] = FLT_MAX; b[3] = b[4] = b[5] = -FLT_MAX; for (int i = s; i < e; i++) { float *t = T + I[i] * 9; for (int k = 0; k < 9; k++) { int a = k % 3; if (t[k] < b[a]) b[a] = t[k]; if (t[k] > b[a + 3]) b[a + 3] = t[k]; } } }
static int build(int s, int e) {
  int id = nn++; Node *n = N + id; bounds(s, e, n->b); n->s = s; n->n = e - s; n->l = -1; if (e - s <= 4) return id;
  float cb[6] = { FLT_MAX, FLT_MAX, FLT_MAX, -FLT_MAX, -FLT_MAX, -FLT_MAX }; for (int i = s; i < e; i++) for (int a = 0; a < 3; a++) { float c = C[I[i] * 3 + a]; if (c < cb[a]) cb[a] = c; if (c > cb[a + 3]) cb[a + 3] = c; }
  float best = FLT_MAX; int ba = -1, bb = 0;
  for (int a = 0; a < 3; a++) { float d = cb[a + 3] - cb[a]; if (d < 1e-5f) continue; enum { K = 16 }; int cn[K] = { 0 }; float bx[K][6]; for (int k = 0; k < K; k++) for (int j = 0; j < 3; j++) { bx[k][j] = FLT_MAX; bx[k][j + 3] = -FLT_MAX; }
    for (int i = s; i < e; i++) { int k = (int)((C[I[i] * 3 + a] - cb[a]) / d * K); if (k > K - 1) k = K - 1; cn[k]++; float *t = T + I[i] * 9; for (int q = 0; q < 9; q++) { int j = q % 3; if (t[q] < bx[k][j]) bx[k][j] = t[q]; if (t[q] > bx[k][j + 3]) bx[k][j + 3] = t[q]; } }
    float ra[K]; int rc[K]; float b[6] = { FLT_MAX, FLT_MAX, FLT_MAX, -FLT_MAX, -FLT_MAX, -FLT_MAX }; int c = 0;
    for (int k = K - 1; k > 0; k--) { c += cn[k]; for (int j = 0; j < 3; j++) { if (bx[k][j] < b[j]) b[j] = bx[k][j]; if (bx[k][j + 3] > b[j + 3]) b[j + 3] = bx[k][j + 3]; } float x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; ra[k] = c ? x * y + y * z + z * x : 0; rc[k] = c; }
    for (int j = 0; j < 3; j++) { b[j] = FLT_MAX; b[j + 3] = -FLT_MAX; } c = 0;
    for (int k = 0; k < K - 1; k++) { c += cn[k]; for (int j = 0; j < 3; j++) { if (bx[k][j] < b[j]) b[j] = bx[k][j]; if (bx[k][j + 3] > b[j + 3]) b[j + 3] = bx[k][j + 3]; } if (!c || !rc[k + 1]) continue; float x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2], cost = (x * y + y * z + z * x) * c + ra[k + 1] * rc[k + 1]; if (cost < best) { best = cost; ba = a; bb = k; } } }
  int m; if (ba < 0) m = (s + e) / 2; else { float d = cb[ba + 3] - cb[ba]; m = s; for (int i = s; i < e; i++) { int k = (int)((C[I[i] * 3 + ba] - cb[ba]) / d * 16); if (k > 15) k = 15; if (k <= bb) { int t = I[i]; I[i] = I[m]; I[m++] = t; } } if (m == s || m == e) m = (s + e) / 2; }
  int l = build(s, m), r = build(m, e); N[id].l = l; N[id].r = r; N[id].n = 0; return id;
}
void setup(const float *tris, const float *alb, int n) { nt = n; free(T); free(A); free(C); free(N); free(I); T = malloc(n * 36); A = malloc(n * 12); C = malloc(n * 12); I = malloc(n * 4); N = malloc(sizeof(Node) * (2 * n + 2)); memcpy(T, tris, n * 36); memcpy(A, alb, n * 12); for (int i = 0; i < n; i++) { I[i] = i; for (int a = 0; a < 3; a++) C[i * 3 + a] = (T[i * 9 + a] + T[i * 9 + 3 + a] + T[i * 9 + 6 + a]) / 3; } nn = 0; build(0, n); }
static int hit(const float *o, const float *d, float tmax, int any, float *tb) {
  float id[3]; for (int a = 0; a < 3; a++) id[a] = 1.f / (fabsf(d[a]) < 1e-9f ? 1e-9f : d[a]); int st[64], sp = 0, best = -1; float bt = tmax; st[sp++] = 0;
  while (sp) { Node *n = N + st[--sp]; float t0 = 0, t1 = bt; for (int a = 0; a < 3; a++) { float u = (n->b[a] - o[a]) * id[a], v = (n->b[a + 3] - o[a]) * id[a]; if (u > v) { float w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; } if (t0 > t1) continue;
    if (n->l < 0) { for (int k = 0; k < n->n; k++) { int i = I[n->s + k]; float *t = T + i * 9, e1[3] = { t[3] - t[0], t[4] - t[1], t[5] - t[2] }, e2[3] = { t[6] - t[0], t[7] - t[1], t[8] - t[2] }, p[3] = { d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0] }, det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (fabsf(det) < 1e-10f) continue; float q = 1 / det, s[3] = { o[0] - t[0], o[1] - t[1], o[2] - t[2] }, u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * q; if (u < 0 || u > 1) continue; float r[3] = { s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0] }, v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * q; if (v < 0 || u + v > 1) continue; float tt = (e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) * q; if (tt > 1e-4f && tt < bt) { bt = tt; best = i; if (any) return i; } } }
    else { if (d[0] * (N[n->l].b[0] - N[n->r].b[0]) + d[1] * (N[n->l].b[1] - N[n->r].b[1]) + d[2] * (N[n->l].b[2] - N[n->r].b[2]) > 0) { st[sp++] = n->l; st[sp++] = n->r; } else { st[sp++] = n->r; st[sp++] = n->l; } } }
  *tb = bt; return best;
}
static inline float rn(unsigned *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return (*s >> 8) * (1.f / 16777216.f); }
// P, Nn: M x 3. sun: direction to it, col: sun rgb, sky top rgb, sky horizon rgb. out M x 3
void bake(const float *P, const float *Nn, int M, const float *sun, const float *sc, const float *st, const float *sh, int ns, int nh, float maxd, float eps, float *out) {
  #pragma omp parallel for schedule(dynamic, 512)
  for (int m = 0; m < M; m++) {
    unsigned s = 2654435761u * (m + 1) ^ 0x9E3779B9u; const float *n = Nn + m * 3; float o[3] = { P[m * 3] + n[0] * eps, P[m * 3 + 1] + n[1] * eps, P[m * 3 + 2] + n[2] * eps }, L[3] = { 0, 0, 0 }, tt; float nl = n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2];
    if (nl > 0) { int v = 0; for (int i = 0; i < ns; i++) { float d[3], j = .018f; for (int a = 0; a < 3; a++) d[a] = sun[a] + (rn(&s) + rn(&s) - 1) * j; float l = 1 / sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]); d[0] *= l; d[1] *= l; d[2] *= l; if (hit(o, d, 400, 1, &tt) < 0) v++; if (i == 3 && (v == 0 || v == 4)) { v = v ? ns : 0; break; } } for (int a = 0; a < 3; a++) L[a] += sc[a] * nl * v / ns; }
    float up[3] = { 0, 0, 0 }; up[fabsf(n[1]) < .9f ? 1 : 0] = 1; float tx[3] = { up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0] }; float tl = 1 / sqrtf(tx[0] * tx[0] + tx[1] * tx[1] + tx[2] * tx[2]); tx[0] *= tl; tx[1] *= tl; tx[2] *= tl; float ty[3] = { n[1] * tx[2] - n[2] * tx[1], n[2] * tx[0] - n[0] * tx[2], n[0] * tx[1] - n[1] * tx[0] };
    float G[3] = { 0, 0, 0 }; int k = (int)sqrtf(nh); float r0 = rn(&s), r1 = rn(&s);
    for (int i = 0; i < k * k; i++) { float u = (i / k + rn(&s)) / k, w = (i % k + r1) / k * 6.2831853f, r = sqrtf(u), z = sqrtf(1 - u), cx = cosf(w) * r, cy = sinf(w) * r, d[3]; for (int a = 0; a < 3; a++) d[a] = tx[a] * cx + ty[a] * cy + n[a] * z; int h = hit(o, d, maxd, 0, &tt);
      if (h < 0) { float t = d[1] < 0 ? 0 : sqrtf(d[1]); for (int a = 0; a < 3; a++) G[a] += (sh[a] + (st[a] - sh[a]) * t) * (d[1] < 0 ? .45f : 1); }
      else { float *q = T + h * 9, e1[3] = { q[3] - q[0], q[4] - q[1], q[5] - q[2] }, e2[3] = { q[6] - q[0], q[7] - q[1], q[8] - q[2] }, g[3] = { e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0] }; float l = 1 / sqrtf(g[0] * g[0] + g[1] * g[1] + g[2] * g[2] + 1e-20f); if (g[0] * d[0] + g[1] * d[1] + g[2] * d[2] > 0) l = -l; g[0] *= l; g[1] *= l; g[2] *= l; float gl = g[0] * sun[0] + g[1] * sun[1] + g[2] * sun[2], lit = 0, x; if (gl > 0) { float hp[3] = { o[0] + d[0] * tt + g[0] * .01f, o[1] + d[1] * tt + g[1] * .01f, o[2] + d[2] * tt + g[2] * .01f }; if (hit(hp, sun, 400, 1, &x) < 0) lit = gl; }
        for (int a = 0; a < 3; a++) G[a] += A[h * 3 + a] * (sc[a] * lit + sh[a] * .32f); } }
    for (int a = 0; a < 3; a++) out[m * 3 + a] = L[a] + G[a] / (k * k);
  }
}
