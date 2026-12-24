// HUD pieces that only exist in Breach and Royale: buy menu, use prompts, banners, round pips.
import { esc } from '../../core/ui.js';
import { WEAPONS } from './data.js';
import { SHOP, WORK, HALF } from './breach.js';
import { RAR, HEAL } from './royale.js';
const div = (c, p, h = '') => { const e = document.createElement('div'); e.className = c; e.innerHTML = h; p.append(e); return e; };
const KEY = k => k.replace('Digit', '').replace('Key', '');
const PIC = {};       // small side-on pictures of the guns, drawn once by main.js
export const setPics = p => Object.assign(PIC, p);
export const pic = w => PIC[w] ? `<img src="${PIC[w]}" alt="">` : '';

export function breachHUD(hud, m, R) {
  const h = hud.el, me = m.me, pr = div('useb', h, '<b></b><i><u></u></i>'), ban = div('ban', h, '<b></b><span></span>'), buy = div('buy', h), cr = div('cred', h), tip = div('obj', h), kit = div('kit', h), api = { open: false };
  const draw = () => { const g = (t, l) => `<div class="bg"><h4>${t}</h4>${l.map(s => { const W = WEAPONS[s.w], own = R.owned(me, s), no = me.cr < s.c; return `<div class="bi ${own ? 'own' : no ? 'no' : ''}"><kbd>${KEY(s.k)}</kbd>${W ? pic(s.w) : ''}<b>${s.w ? W.name : s.id === 'abil' ? esc(me.agent.e.name) : s.name}</b><em>${own ? 'Owned' : s.c}</em></div>`; }).join('')}</div>`; buy.innerHTML = `<div class="bh"><b>BUY</b><span>${me.cr} credits</span><em><kbd>B</kbd> close</em></div><div class="bgs">${g('Sidearms', SHOP.slice(0, 2))}${g('Close range', SHOP.slice(2, 5))}${g('Rifles', SHOP.slice(5, 9))}${g('Armour and ability', SHOP.slice(9))}</div>`; };
  api.toggle = v => { api.open = v ?? !api.open; if (R.phase !== 'buy' || me.dead) api.open = false; buy.classList.toggle('on', api.open); if (api.open) draw(); };
  api.key = code => { if (!api.open) return false; const s = SHOP.find(x => x.k === code); if (!s) return false; const ok = R.buy(me, s); draw(); return ok ? 'ok' : 'no'; };
  api.banner = (t, s, c = '') => { ban.className = 'ban ' + c; ban.children[0].textContent = t; ban.children[1].textContent = s; void ban.offsetWidth; ban.classList.add('on'); };
  hud.mode = set => {
    set('cred', me.cr, v => { cr.innerHTML = `<b>${v}</b><span>credits${R.phase === 'buy' ? ' · <kbd>B</kbd> buy' : ''}</span>`; if (api.open) draw(); }); set('ph', R.phase, v => { h.dataset.ph = v; if (v !== 'buy') api.toggle(false); delete cr.dataset.x; cr.innerHTML = `<b>${me.cr}</b><span>credits${v === 'buy' ? ' · <kbd>B</kbd> buy' : ''}</span>`; });
    const al = t => m.actors.filter(a => a.team === t).map(a => a.dead ? 0 : 1).sort((a, b) => b - a), mine = al(me.team), th = al(me.team === 'a' ? 'b' : 'a'), k = mine.join('') + '|' + th.join(''); set('pips', k, () => { h.querySelector('.pips').innerHTML = mine.reverse().map(v => `<i class="a ${v ? '' : 'x'}"></i>`).join('') + '<s></s>' + th.map(v => `<i class="b ${v ? '' : 'x'}"></i>`).join(''); });
    const C = R.core, at = R.attacking(me), txt = R.phase === 'buy' ? `Round ${R.round} · ${at ? 'Attack: get in and set the Core on A or B' : 'Defend: plate the thin walls before they get in'}` : R.phase === 'set' ? at ? 'Core is set. Guard it' : 'Core is set. Shut it down' : C.s === 'held' && C.by === me.id ? 'You have the Core. Take it to A or B' : C.s === 'down' && at ? 'The Core is on the ground' : ''; set('obj', txt, v => { tip.textContent = v; tip.classList.toggle('on', !!v); });
  };
  const VERB = { set: ['set the Core', 'Setting the Core'], cut: ['shut the Core down', 'Shutting it down'], plate: ['put up a steel plate', 'Bolting the plate on'], board: ['board up the doorway', 'Boarding it up'], charge: ['stick a breach charge on', 'Placing the charge'] };
  api.frame = () => { const J = me.dead ? null : R.mine, u = me.useT > 0; pr.classList.toggle('on', !!J); if (J) { const v = VERB[J.k], t = u ? v[1] : `Hold <kbd>F</kbd> to ${v[0]}`; if (pr._t !== t) { pr._t = t; pr.children[0].innerHTML = t; } pr.children[1].style.opacity = u ? 1 : 0; pr.querySelector('u').style.width = Math.min(1, me.useT / WORK[J.k]) * 100 + '%'; } const n = R.W && !me.dead ? (R.attacking(me) ? `<b>${me.bc}</b>breach charge${me.bc === 1 ? '' : 's'}` : `<b>${me.pl}</b>steel plate${me.pl === 1 ? '' : 's'}`) : ''; if (kit._t !== n) { kit._t = n; kit.innerHTML = n; kit.classList.toggle('on', !!n); } };
  return api;
}
export { HALF };

export function royaleHUD(hud, m, R) {
  const h = hud.el, me = m.me, pr = div('useb', h, '<b></b><i><u></u></i>'), ban = div('ban', h, '<b></b><span></span>'), info = div('ryi', h), inv = div('ryv', h), map = div('ryM', h, '<canvas width="640" height="640"></canvas>'), api = { open: false }, img = new Image(); img.src = new URL(`../rift/${m.cfg.map}_map.webp`, location.href).href; h.classList.add('ry');
  const col = r => RAR[r][1]; let big = false, mapT = 0;
  api.banner = (t, s, c = '') => { ban.className = 'ban ' + c; ban.children[0].textContent = t; ban.children[1].textContent = s; void ban.offsetWidth; ban.classList.add('on'); }; api.usable = a => R.usable(a);
  api.map = v => { big = v ?? !big; map.classList.toggle('on', big); mapT = 0; };
  const drawMap = () => {
    const c = map.firstChild, g = c.getContext('2d'), S = 640 / 256, X = v => (v + 128) * S; g.clearRect(0, 0, 640, 640); if (img.complete) g.drawImage(img, 0, 0, 640, 640); const O = (q, cl, w) => { g.beginPath(); g.arc(X(q.x), X(q.z), Math.max(1, q.r * S), 0, 6.3); g.strokeStyle = cl; g.lineWidth = w; g.stroke(); }, r = R.ring();
    if (R.clock > 12) { g.save(); g.beginPath(); g.rect(0, 0, 640, 640); g.arc(X(r.x), X(r.z), Math.max(1, r.r * S), 0, 6.3, true); g.fillStyle = '#6a35d05c'; g.fill(); g.restore(); O(r, '#b06bff', 3); } O(R.next(), '#fff', 2.5);
    if (R.clock < 28) { const a = R.shipAt(5), b = R.shipAt(26.3), p = R.shipAt(); g.setLineDash([9, 7]); g.beginPath(); g.moveTo(X(a[0]), X(a[2])); g.lineTo(X(b[0]), X(b[2])); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(X(p[0]), X(p[2]), 7, 0, 6.3); g.fillStyle = '#ff7a45'; g.fill(); }
    g.font = '700 14px Chakra Petch, sans-serif'; g.textAlign = 'center'; for (const [x, z, n] of m.world.def.places) { g.lineWidth = 4; g.strokeStyle = '#0a1a2ab0'; g.strokeText(n, X(x), X(z) - 16); g.fillStyle = '#fff'; g.fillText(n, X(x), X(z) - 16); }
    const v = me.dead ? R.specTarget() || me : me, p = v.mover.p, y = v.mover.yaw; g.save(); g.translate(X(p[0]), X(p[2])); g.rotate(-y); g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fillStyle = '#ffe14a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#14202e'; g.stroke(); g.restore();
  };
  hud.mode = set => {
    const n = R.alive().length; set('ryn', n + '|' + me.kills, () => { info.innerHTML = `<b>${n}</b><span>left</span><b>${me.kills}</b><span>${me.kills === 1 ? 'kill' : 'kills'}</span>`; }); set('ryt', R.clock < 12 ? 'Pick a landing spot' : R.left2()[1], v => { h.querySelector('.clk span').textContent = v; });
    set('ryd', me.dead, v => h.classList.toggle('out', v)); const I = me.inv, key = I.guns.map(g => g ? g.w + g.r : '').join() + me.slot + [I.mini, I.big, I.med]; set('inv', key, () => { inv.innerHTML = I.guns.map((g, i) => `<div class="iv ${me.slot === i + 1 ? 'on' : ''}" style="--c:${g ? col(g.r) : '#ffffff30'}"><kbd>${i + 1}</kbd>${g ? pic(g.w) : ''}</div>`).join('') + `<div class="iv ${me.slot === 4 ? 'on' : ''}" style="--c:#ffffff50"><kbd>4</kbd>${pic('hammer')}</div><div class="hl">${['mini', 'big', 'med'].map(k => `<span class="${I[k] ? '' : 'z'}" style="--c:${HEAL[k].c}"><i class="h${k}"></i>${I[k]}</span>`).join('')}<kbd>H</kbd></div>`; });
  };
  api.frame = dt => {
    let t = '', k = 0; const p = me.mover.p; if (!me.dead) { if (me.aboard) t = R.clock > 5 ? '<kbd>Space</kbd> jump' : 'Get ready to jump'; else if (me.mover.fly === 1) t = '<kbd>Space</kbd> open your glider'; else if (me.use) { t = HEAL[me.use.k].name; k = me.use.t / me.use.d; } else if (!me.mover.fly) { if (R.nearChest(p) >= 0) t = '<kbd>F</kbd> open chest'; else { const it = R.near(p); if (it) t = `<kbd>F</kbd> ${it.k === 'gun' ? (R.free(me) < 0 ? 'swap for ' : 'pick up ') + `<em style="color:${col(it.r)}">${RAR[it.r][0]} ${WEAPONS[it.w].name}</em>` : `pick up ${HEAL[it.k].name}`}`; } } }
    pr.classList.toggle('on', !!t); if (t && pr._t !== t) { pr._t = t; pr.children[0].innerHTML = t; } pr.children[1].style.opacity = k ? 1 : 0; pr.querySelector('u').style.width = Math.min(1, k) * 100 + '%';
    if (big && (mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
  };
  return api;
}
