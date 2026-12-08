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
export function getQualityName() {
  const v = localStorage.getItem(KEY) || 'auto';
  return v;
}
export function getQuality() {
  const v = getQualityName();
  return { ...PRESETS[v === 'auto' ? guessQuality() : v], auto: v === 'auto' };
}
export function setQuality(v) { localStorage.setItem(KEY, v); }

// Watches FPS and calls onDrop once if an "auto" preset can't keep up.
export function fpsWatch(q, onDrop) {
  if (!q.auto || q.level === 'low') return () => {};
  let frames = 0, t0 = performance.now(), done = false, checks = 0;
  return () => {
    if (done) return;
    frames++;
    const t = performance.now();
    if (t - t0 > 2500) {
      const fps = frames * 1000 / (t - t0);
      frames = 0; t0 = t; checks++;
      if (checks >= 2 && fps < 42) { done = true; onDrop(fps); }
      if (checks > 6) done = true;
    }
  };
}
