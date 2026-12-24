// Shared pieces of a "run": pick one of three upgrades, best scores, online score tables.
import { Account, submitRecord, topRecords } from './account.js';
import { esc, fmt } from './ui.js';
import { blip } from './audio.js';
import './run.css';

const P = {
  bolt: 'M13 2 5 13h6l-1 9 8-12h-6z', heart: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20z', shield: 'M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z',
  gun: 'M3 9h13v3h-5l-1 2H8l-2 5H3zM16 9.800h5v1.400h-5', clip: 'M8 3h7v13l-7 5zM8 8h7M8 12h7', target: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v6M12 16v6M2 12h6M16 12h6', wind: 'M3 9h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 17h8',
  flame: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z', drop: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2', star: 'm12 3 2.7 5.8 6.3.800-4.6 4.3 1.2 6.200L12 17l-5.6 3.1 1.2-6.200L3 9.600l6.3-.800z',
  magnet: 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4', coin: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v8M9.5 10h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4', rocket: 'M12 2c3 3 4 6 4 10l2 4h-4l-2 5-2-5H6l2-4c0-4 1-7 4-10zM12 9v2', skull: 'M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM9 11v2M15 11v2M11 20v-2M13 20v-2',
  boot: 'M6 3h6v9l7 3v5H6zM6 16h13', chain: 'M9 15l6-6M8 11l-2 2a4 4 0 0 0 6 6l2-2M16 13l2-2a4 4 0 0 0-6-6l-2 2', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', hammer: 'M4 8l5-5 7 7-3 3-2-2-7 9-2-2 7-8z', split: 'M12 21v-8M12 13 5 4M12 13l7-9M5 9V4h5M14 4h5v5', plus: 'M12 5v14M5 12h14',
};
export const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${P[k] || P.star}"/></svg>`;

// three different upgrades you can still take, common ones more often
export function deal(pool, have, n = 3) {
  const left = pool.filter(u => (have[u.id] || 0) < (u.max || 1) && (!u.need || u.need(have))), out = [];
  while (out.length < n && left.length) { let t = left.reduce((a, u) => a + (u.w || 1), 0) * Math.random(), i = 0; while (i < left.length - 1 && (t -= left[i].w || 1) > 0) i++; out.push(left.splice(i, 1)[0]); }
  return out;
}
let live = null;
export const drafting = () => !!live;
// shows the cards and resolves with the one picked. Keys 1-3, click, or a controller (X, A, B).
export function draft({ pool, have, title = 'Pick one', sub = '', rerolls = 0, onReroll, auto = 0 }) {
  live?.close(null);
  return new Promise(done => {
    let cards = deal(pool, have), left = rerolls, t0 = performance.now(), raf = 0; const el = document.createElement('div'); el.className = 'drf';
    const draw = () => {
      el.innerHTML = `<div class="dh"><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div><div class="dc">${cards.map((c, i) => { const h = have[c.id] || 0; return `<button data-i="${i}" style="--k:${c.color || '#ffc531'};--d:${i * 60}ms"><kbd>${i + 1}</kbd>${icon(c.icon)}<b>${esc(c.name)}</b><span>${esc(typeof c.desc === 'function' ? c.desc(h + 1) : c.desc)}</span><i>${(c.max || 1) > 1 ? Array.from({ length: Math.min(c.max, 6) }, (_, k) => `<u class="${k < h ? 'on' : k === h ? 'nx' : ''}"></u>`).join('') : '<em>One of a kind</em>'}</i></button>`; }).join('')}</div>${left > 0 ? `<button class="rr"><kbd>R</kbd> New cards <small>${left} left</small></button>` : ''}`;
      el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pick(+b.dataset.i)); el.querySelector('.rr')?.addEventListener('click', re);
    };
    const re = () => { if (left <= 0) return; left--; onReroll?.(); cards = deal(pool, have); blip(420, 0.08, { vol: 0.08 }); draw(); };
    const close = c => { if (live !== me) return; live = null; cancelAnimationFrame(raf); removeEventListener('keydown', key, true); el.classList.add('out'); setTimeout(() => el.remove(), c ? 260 : 0); done(c); };
    const pick = i => { const c = cards[i]; if (!c || performance.now() - t0 < 260) return; el.querySelectorAll('[data-i]').forEach((b, k) => b.classList.toggle('got', k === i)); have[c.id] = (have[c.id] || 0) + 1; [523, 784, 1047].forEach((f, k) => blip(f, 0.16, { at: k * 0.05, vol: 0.1, wet: 0.25 })); close(c); };
    const key = e => { const i = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (i != null) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) pick(i); } else if (e.code === 'KeyR') { e.stopPropagation(); if (!e.repeat) re(); } };
    const me = live = { close }; let pad = [true, true, true];
    const poll = () => { raf = requestAnimationFrame(poll); if (auto && performance.now() - t0 > auto) return pick((Math.random() * cards.length) | 0); let g = null; for (const q of navigator.getGamepads?.() || []) if (q?.connected && q.mapping === 'standard') { g = q; break; } if (g) [2, 0, 1].forEach((b, i) => { const v = g.buttons[b].pressed; if (v && !pad[i]) pick(i); pad[i] = v; }); };
    if (!cards.length) { live = null; return done(null); }
    draw(); document.body.append(el); addEventListener('keydown', key, true); poll(); blip(660, 0.2, { vol: 0.08, wet: 0.4 }); document.exitPointerLock?.();
  });
}
export const closeDraft = () => live?.close(null);

// ---------------- best scores
export const best = k => Account.data.best?.[k] || 0;
export function saveBest(k, score) { const prev = best(k); if (score > prev) Account.update(d => { (d.best ||= {})[k] = score; }); return { prev, fresh: score > prev, first: !prev }; }
export function versus({ prev, fresh, first }, score, f = fmt) {
  if (first) return `Your first score. Beat it`; if (fresh) return `New best, up ${f(score - prev)}`; const gap = prev - score; return gap / prev < 0.12 ? `So close. ${f(gap)} off your best` : `Your best is ${f(prev)}`;
}
// online table. Scores are stored as "1e9 minus score" so the fastest-first records table sorts them highest first.
const M = 1e9;
export async function scoreTable(el, board, score, n = 8) {
  if (!el) return; el.innerHTML = '<div class="tl"><span></span><span>Loading scores…</span></div>';
  const show = rs => {
    if (!el.isConnected) return; const id = Account.user?.uid, guest = Account.user?.provider !== 'google', top = Math.max(best(board), score || 0); rs = rs.map(r => ({ name: r.name, s: M - r.ms, me: r.uid === id }));
    if (top && !rs.some(r => r.me)) { rs.push({ name: guest ? 'You (sign in to post it)' : 'You', s: top, me: true }); rs.sort((a, b) => b.s - a.s); }
    el.innerHTML = rs.slice(0, n).map((r, i) => `<div class="tl ${r.me ? 'me' : ''}"><em>${i + 1}</em><span>${esc(r.name)}</span><b>${fmt(r.s)}</b></div>`).join('') || '<div class="tl"><span></span><span>Nobody here yet</span></div>';
  };
  try { if (score > 0) await submitRecord(board, M - Math.round(score)); show(await topRecords(board, n)); } catch { show([]); }
}
