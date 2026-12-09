// Shared input helpers so every game plays well on a laptop trackpad as well as a mouse.
// - spots a trackpad from its wheel events (small, fractional deltas instead of 100/120 notches)
// - turns two-finger scrolling into clean single steps (a trackpad fires dozens of wheel events)
// - stops pinch-zoom / ctrl+scroll from zooming the whole page in the middle of a game
const KEY = 'prh_input';   // 'auto' | 'mouse' | 'trackpad'
let seenPad = false, seenMouse = 0;
addEventListener('wheel', e => {
  if (e.ctrlKey) return;                                    // pinch gesture, handled below
  const dy = Math.abs(e.deltaY), dx = Math.abs(e.deltaX);
  const legacy = Math.abs(e.wheelDeltaY || 0);
  const notch = e.deltaMode === 1 || (legacy >= 120 && legacy % 120 === 0) || (dy >= 50 && dy % 1 === 0 && dx === 0);
  if (notch) seenMouse++; else if (dy > 0 || dx > 0) seenPad = true;
}, { passive: true, capture: true });

export function inputMode() { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } }
export function setInputMode(m) { try { localStorage.setItem(KEY, m); } catch {} }
// true when the player said they use a trackpad, or we've seen one and no mouse wheel
export function isTrackpad() {
  const m = inputMode();
  if (m !== 'auto') return m === 'trackpad';
  return seenPad && seenMouse < 3;
}

// returns a function(wheelEvent) -> -1 | 0 | 1, at most one step per gesture "notch"
export function wheelStepper({ threshold = 90, cooldown = 240 } = {}) {
  let accum = 0, last = 0, lastStep = 0;
  return e => {
    const now = performance.now();
    if (now - last > 180) accum = 0;
    last = now;
    const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    accum += d;
    if (Math.abs(accum) < threshold || now - lastStep < cooldown) return 0;
    const s = Math.sign(accum); accum = 0; lastStep = now;
    return s;
  };
}

// block pinch-zoom / ctrl+wheel page zoom and Safari's gesture events while a game page is open
export function guardZoom(target = document) {
  target.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) target.addEventListener(ev, e => e.preventDefault(), { passive: false });
}

// a small segmented control for game settings screens: Auto / Mouse / Trackpad
export function inputPickerHTML() {
  const m = inputMode();
  return `<span class="seg" data-input-seg>${['auto', 'mouse', 'trackpad'].map(v => `<button data-input="${v}" class="${m === v ? 'on' : ''}">${v === 'auto' ? `Auto (${isTrackpad() ? 'trackpad' : 'mouse'})` : v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</span>`;
}
export function bindInputPicker(root, onChange) {
  root.querySelectorAll('[data-input]').forEach(b => b.onclick = () => {
    setInputMode(b.dataset.input);
    root.querySelectorAll('[data-input]').forEach(x => x.classList.toggle('on', x === b));
    onChange?.(b.dataset.input);
  });
}
