// HUD pieces that only exist in Breach and Royale: buy menu, use prompts, banners, round pips.
import { esc } from '../../core/ui.js';
import { WEAPONS } from './data.js';
import { SHOP, SET, CUT, HALF } from './breach.js';
const div = (c, p, h = '') => { const e = document.createElement('div'); e.className = c; e.innerHTML = h; p.append(e); return e; };
const KEY = k => k.replace('Digit', '').replace('Key', '');
const PIC = {};       // small side-on pictures of the guns, drawn once by main.js
export const setPics = p => Object.assign(PIC, p);
export const pic = w => PIC[w] ? `<img src="${PIC[w]}" alt="">` : '';

export function breachHUD(hud, m, R) {
  const h = hud.el, me = m.me, pr = div('useb', h, '<b></b><i><u></u></i>'), ban = div('ban', h, '<b></b><span></span>'), buy = div('buy', h), cr = div('cred', h), tip = div('obj', h), api = { open: false };
  const draw = () => { const g = (t, l) => `<div class="bg"><h4>${t}</h4>${l.map(s => { const W = WEAPONS[s.w], own = R.owned(me, s), no = me.cr < s.c; return `<div class="bi ${own ? 'own' : no ? 'no' : ''}"><kbd>${KEY(s.k)}</kbd>${W ? pic(s.w) : ''}<b>${s.w ? W.name : s.id === 'abil' ? esc(me.agent.e.name) : s.name}</b><em>${own ? 'Owned' : s.c}</em></div>`; }).join('')}</div>`; buy.innerHTML = `<div class="bh"><b>BUY</b><span>${me.cr} credits</span><em><kbd>B</kbd> close</em></div><div class="bgs">${g('Sidearms', SHOP.slice(0, 2))}${g('Close range', SHOP.slice(2, 5))}${g('Rifles', SHOP.slice(5, 9))}${g('Armour and ability', SHOP.slice(9))}</div>`; };
  api.toggle = v => { api.open = v ?? !api.open; if (R.phase !== 'buy' || me.dead) api.open = false; buy.classList.toggle('on', api.open); if (api.open) draw(); };
  api.key = code => { if (!api.open) return false; const s = SHOP.find(x => x.k === code); if (!s) return false; const ok = R.buy(me, s); draw(); return ok ? 'ok' : 'no'; };
  api.banner = (t, s, c = '') => { ban.className = 'ban ' + c; ban.children[0].textContent = t; ban.children[1].textContent = s; void ban.offsetWidth; ban.classList.add('on'); };
  hud.mode = set => {
    set('cred', me.cr, v => { cr.innerHTML = `<b>${v}</b><span>credits${R.phase === 'buy' ? ' · <kbd>B</kbd> buy' : ''}</span>`; if (api.open) draw(); }); set('ph', R.phase, v => { h.dataset.ph = v; if (v !== 'buy') api.toggle(false); delete cr.dataset.x; cr.innerHTML = `<b>${me.cr}</b><span>credits${v === 'buy' ? ' · <kbd>B</kbd> buy' : ''}</span>`; });
    const al = t => m.actors.filter(a => a.team === t).map(a => a.dead ? 0 : 1).sort((a, b) => b - a), mine = al(me.team), th = al(me.team === 'a' ? 'b' : 'a'), k = mine.join('') + '|' + th.join(''); set('pips', k, () => { h.querySelector('.pips').innerHTML = mine.reverse().map(v => `<i class="a ${v ? '' : 'x'}"></i>`).join('') + '<s></s>' + th.map(v => `<i class="b ${v ? '' : 'x'}"></i>`).join(''); });
    const C = R.core, at = R.attacking(me), txt = R.phase === 'buy' ? `Round ${R.round} · ${at ? 'Attack: set the Core on A or B' : 'Defend: keep the Core off A and B'}` : R.phase === 'set' ? at ? 'Core is set. Guard it' : 'Core is set. Shut it down' : C.s === 'held' && C.by === me.id ? 'You have the Core. Take it to A or B' : C.s === 'down' && at ? 'The Core is on the ground' : ''; set('obj', txt, v => { tip.textContent = v; tip.classList.toggle('on', !!v); });
  };
  api.frame = () => { const S = R.canSet(me), C = R.canCut(me), u = me.useT > 0, on = !me.dead && (S || C); pr.classList.toggle('on', on); if (on) { const t = u ? (C ? 'Shutting it down' : 'Setting the Core') : `Hold <kbd>F</kbd> to ${C ? 'shut the Core down' : 'set the Core'}`; if (pr._t !== t) { pr._t = t; pr.children[0].innerHTML = t; } pr.children[1].style.opacity = u ? 1 : 0; pr.querySelector('u').style.width = Math.min(1, me.useT / (C ? CUT : SET)) * 100 + '%'; } };
  return api;
}
export { HALF };
