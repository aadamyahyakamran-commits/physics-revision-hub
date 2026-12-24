// The frame around every game: full-bleed stage, a slim corner bar (home, level, coins, sound,
// fullscreen), level-up / challenge pop-ups, and gamepad support.
import { Account } from './account.js';
import { esc, fmt, avatarHTML, mountHeader } from './ui.js';
import { volume, blip, Music } from './audio.js';
import { levelOf, rankName, dailies, onDailyDone, onLevelUp, nextUnlocks, unlocksAt, grantUnlocks } from './progress.js';
import './shell.css';

const I = {
  home: '<path d="M3 11 12 4l9 7M6 9.5V20h12V9.5"/>', snd: '<path d="M4 9v6h4l5 4V5L8 9H4zM17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', list: '<path d="M5 6h14M5 12h14M5 18h9"/>',
};
const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[k]}</svg>`;
let bar = null, pops = null;

export function mountShell({ topic = '', home = '../index.html', accent = '#c6ff2e' } = {}) {
  document.documentElement.classList.add('in-game'); document.documentElement.style.setProperty('--acc', accent);
  // the account menu (sign in, profiles, rename) still lives in the site header; keep it, off-canvas
  const hdr = mountHeader({ crumb: topic, home }); hdr.classList.add('offbar');
  bar = document.createElement('div'); bar.className = 'gbar';
  bar.innerHTML = `<a class="gb" href="${home}" title="Back">${ico('home')}</a><span class="gsp"></span>
    <button class="gb" data-a="daily" title="Daily challenges">${ico('list')}<i class="dot"></i></button>
    <span class="gcoin"><i></i><b>0</b></span>
    <button class="gme" data-a="me"><span class="lv"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5"/><circle class="p" cx="18" cy="18" r="15.5" pathLength="100"/></svg><b>1</b></span><span class="nm"></span></button>
    <button class="gb" data-a="snd" title="Sound">${ico('snd')}</button><button class="gb" data-a="full" title="Fullscreen">${ico('full')}</button>
    <div class="gpop snd"><label>Effects<input type="range" min="0" max="1" step="0.05" data-v="sfx" value="${volume.sfx}"></label><label>Music<input type="range" min="0" max="1" step="0.05" data-v="music" value="${volume.music}"></label></div>
    <div class="gpop daily"></div>`;
  document.body.append(bar); pops = document.createElement('div'); pops.className = 'gpops'; document.body.append(pops);
  const close = except => bar.querySelectorAll('.gpop').forEach(p => p !== except && p.classList.remove('on'));
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'full') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); return; }
    if (a === 'me') { e.stopPropagation(); hdr.querySelector('#acctBtn').click(); return; }
    const p = bar.querySelector('.gpop.' + a); close(p); if (a === 'daily') drawDaily(); p.classList.toggle('on');
  });
  bar.querySelectorAll('input').forEach(i => i.oninput = () => { volume.set(i.dataset.v, +i.value); if (i.dataset.v === 'sfx') blip(660, 0.06); });
  document.addEventListener('pointerdown', e => { if (!bar.contains(e.target)) close(); });
  Account.onChange(a => {
    const L = levelOf(a.data.lvlxp || 0);
    bar.querySelector('.gcoin b').textContent = fmt(a.data.coins); bar.querySelector('.lv b').textContent = L.level;
    bar.querySelector('.lv .p').style.strokeDasharray = `${L.into / L.need * 100} 100`;
    bar.querySelector('.nm').innerHTML = `${esc(a.user?.name || 'Guest')}<small>${rankName(L.level)}</small>`;
    bar.querySelector('.dot').hidden = dailies().every(d => d.done);
  });
  onDailyDone(c => pop('CHALLENGE COMPLETE', c.text, `+${c.xp} XP · +${c.coins} coins`));
  onLevelUp((l, c) => { const got = unlocksAt(l); pop('LEVEL ' + l, got[0] ? 'Unlocked: ' + got[0] : rankName(l), `+${c} coins`, true); [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.35, { at: i * 0.08, vol: 0.1, wet: 0.3 })); });
  Account.ready?.then(() => setTimeout(grantUnlocks, 0));
  return {
    bar, header: hdr,
    hide(v) { bar.classList.toggle('hide', v); if (v) close(); },
  };
}
function drawDaily() {
  bar.querySelector('.gpop.daily').innerHTML = `<h4>Today's challenges</h4>` + dailies().map(d => `<div class="dl ${d.done ? 'ok' : ''}"><span>${esc(d.text)}<small>${{ rift: 'Fields', velocity: 'Motion', skyfront: 'Aerodynamics', starforge: 'Stellar', gambit: 'Logic', apex: 'Forces' }[d.game]}</small></span><em>${d.done ? 'Done' : `${fmt(d.have)}/${fmt(d.n)}`}</em><i><u style="width:${d.have / d.n * 100}%"></u></i></div>`).join('') + `<p>New ones every day. Each is worth 200 XP and 75 coins.</p><h4 class="nh">Next unlocks</h4>` + (nextUnlocks(4).map(u => `<div class="nu"><b>${u.level}</b><span>${esc(u.text)}<small>${u.where}</small></span></div>`).join('') || '<p>You have everything. Wow.</p>');
}
export function pop(title, text, sub = '', big = false) {
  if (!pops) return; const p = document.createElement('div'); p.className = 'gp' + (big ? ' big' : '');
  p.innerHTML = `<b>${esc(title)}</b><span>${esc(text)}</span><em>${esc(sub)}</em>`; pops.append(p); setTimeout(() => p.classList.add('out'), 3600); setTimeout(() => p.remove(), 4200);
}
const xpTo = l => { let x = 0; for (let i = 1; i < l; i++) x += levelOf(x).need; return x; };
// animated XP line for result screens; call after addXP(gain) with the xp from before
export function xpLine(before, gain) {
  const a = levelOf(before), b = levelOf(before + gain), id = 'x' + Math.random().toString(36).slice(2, 7);
  setTimeout(() => {
    const el = document.getElementById(id); if (!el) return; const u = el.querySelector('u'), n = el.querySelector('b');
    if (b.level > a.level) { u.style.width = '100%'; setTimeout(() => { u.style.transition = 'none'; u.style.width = '0'; n.textContent = b.level; void u.offsetWidth; u.style.transition = ''; u.style.width = b.into / b.need * 100 + '%'; }, 900); }
    else u.style.width = b.into / b.need * 100 + '%';
  }, 350);
  const nx = nextUnlocks()[0], togo = nx ? xpTo(nx.level) - (before + gain) : 0;
  return `<div class="xpl" id="${id}"><span>LEVEL <b>${a.level}</b></span><i><u style="width:${a.into / a.need * 100}%"></u></i><em>+${fmt(gain)} XP</em></div>${nx ? `<div class="xpn">${fmt(Math.max(0, togo))} XP to <b>${esc(nx.text)}</b> at level ${nx.level}</div>` : ''}`;
}

// ---------------------------------------------------------------- gamepad
// Polls the first connected pad: sticks with a deadzone, buttons as booleans plus "just pressed".
const prev = [];
export const Pad = {
  on: false, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, b: [], hit: [],
  poll() {
    let p = null; for (const g of navigator.getGamepads?.() || []) if (g?.connected && g.mapping === 'standard') { p = g; break; }
    this.on = !!p; if (!p) { this.lx = this.ly = this.rx = this.ry = this.lt = this.rt = 0; if (this.b.length) { this.b = []; this.hit = []; } return this; }
    const dz = v => Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86;
    this.lx = dz(p.axes[0]); this.ly = dz(p.axes[1]); this.rx = dz(p.axes[2]); this.ry = dz(p.axes[3]);
    this.lt = p.buttons[6]?.value || 0; this.rt = p.buttons[7]?.value || 0;
    for (let i = 0; i < p.buttons.length; i++) { const v = p.buttons[i].pressed; this.hit[i] = v && !prev[i]; this.b[i] = prev[i] = v; }
    return this;
  },
  rumble(s = 0.5, ms = 80) { for (const g of navigator.getGamepads?.() || []) g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s }).catch(() => {}); },
};
export { Music, esc, fmt, avatarHTML };
