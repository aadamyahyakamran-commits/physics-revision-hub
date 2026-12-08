// Shared graphics presets for the 3D games, tuned so Chromebooks stay smooth.
const KEY = 'prh_quality';
export const PRESETS = {
  low: { level: 'low', pixelRatio: 0.7, shadows: false, antialias: false, maxPR: 0.8, drawDist: 0.6 },
  medium: { level: 'medium', pixelRatio: 1, shadows: false, antialias: true, maxPR: 1.25, drawDist: 0.85 },
  high: { level: 'high', pixelRatio: 1.5, shadows: true, antialias: true, maxPR: 2, drawDist: 1 },
};
export function guessQuality() {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const cros = /CrOS/.test(navigator.userAgent);
  if (cros || cores <= 4 || mem <= 4) return 'low';
  if (cores >= 8 && mem >= 8) return 'high';
  return 'medium';
}
// one-time fix: older builds saved an automatic FPS drop as a permanent 'low'; give those back to auto
try { if (!localStorage.getItem(KEY + '_v2')) { if (localStorage.getItem(KEY) === 'low') localStorage.setItem(KEY, 'auto'); localStorage.setItem(KEY + '_v2', '1'); } } catch {}
export function getQualityName() {
  const v = localStorage.getItem(KEY) || 'auto';
  return v;
}
export function getQuality() {
  const v = getQualityName();
  let drop = null; try { drop = sessionStorage.getItem(KEY + '_drop'); } catch {}
  return { ...PRESETS[v === 'auto' ? (drop || guessQuality()) : v], auto: v === 'auto' };
}
export function setQuality(v) { localStorage.setItem(KEY, v); try { sessionStorage.removeItem(KEY + '_drop'); } catch {} }
// an automatic drop only lasts for this browser session
export function dropQuality() { try { sessionStorage.setItem(KEY + '_drop', 'low'); } catch {} }

// Watches FPS and calls onDrop once if an "auto" preset can't keep up. Ignores the first seconds
// (loading, shader compiles), hidden/throttled tabs and one-off hitches.
export function fpsWatch(q, onDrop) {
  if (!q.auto || q.level === 'low') return () => {};
  const start = performance.now();
  let frames = 0, t0 = 0, done = false, bad = 0, last = 0, hitch = false;
  return () => {
    if (done) return;
    const t = performance.now();
    if (t - start < 6000 || document.hidden) { t0 = t; frames = 0; last = t; return; }
    if (t - last > 250) hitch = true;
    last = t; frames++;
    if (t - t0 > 2500) {
      const fps = frames * 1000 / (t - t0);
      if (hitch) { /* skip windows with a long stall */ } else if (fps < 40) bad++; else bad = 0;
      frames = 0; t0 = t; hitch = false;
      if (bad >= 2) { done = true; onDrop(fps); }
      if (t - start > 40000) done = true;
    }
  };
}
