// In-match HUD. Every element is looked up once and only touched when its value changes; the minimap is a
// small canvas redrawn 12 times a second.
import { esc } from '../../core/ui.js';
import { WEAPONS } from './data.js';
import { LADDER, ULTS } from './game.js';

const ICON = {
  dash: 'M4 12h11M10 6l6 6-6 6M18 6v12', shock: 'M13 2 5 13h6l-1 9 8-12h-6z', blink: 'M5 5l5 5M19 19l-5-5M19 5l-5 5M5 19l5-5M12 9v6M9 12h6', smoke: 'M7 17a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1.4A4.6 4.6 0 0 1 17 17z',
  wall: 'M4 20V6h16v14M4 11h16M4 15.5h16M10 6v5M15 11v4.5M9 15.5V20', overshield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', recon: 'M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12', grapple: 'M12 3v11M7 10a5 5 0 1 0 10 0M12 3m-2 0h4',
  heal: 'M12 5v14M5 12h14', pad: 'M5 19h14M12 16V5M7 10l5-5 5 5', fire: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 2 2 2 1-3-1-5 1-8z', updraft: 'M12 21V7M6 12l6-6 6 6M7 3h10', ult: 'M12 2l2.6 6.4L21 9l-5 4.4L17.600 20 12 16.400 6.400 20 8 13.400 3 9l6.400-.6z',
};
export const abilIcon = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[id] || ICON.heal}"/></svg>`;
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createHUD({ parent, match, map, colour }) {
  const me = match.me, ag = me.agent, h = document.createElement('div'); h.className = 'hud2'; h.style.setProperty('--xc', colour); h.classList.toggle('run', match.cfg.mode === 'run');
  const mode = match.cfg.mode, R = match.rules, tdm = mode === 'tdm' || mode === 'breach', roy = mode === 'royale', gun = mode === 'gun', run = mode === 'run';
  h.innerHTML = `<div class="xh"><i></i><i></i><i></i><i></i><b></b></div><div class="hm"><i></i><i></i><i></i><i></i></div><div class="scope"></div><div class="dirs"></div><div class="dmgs"></div><div class="marks"></div><div class="tags"></div>
    <div class="mini"><canvas width="168" height="168"></canvas><b>N</b></div>
    <div class="score">${tdm ? `<div class="sd a"><b>0</b><i><u></u></i></div><div class="clk"><b></b><span>FIRST TO ${match.limit}</span>${R ? '<div class="pips"></div>' : ''}</div><div class="sd b"><b>0</b><i><u></u></i></div>` : run ? `<div class="wv"><b>WAVE 1</b><span></span><div class="bossb"><em></em><i><u></u></i></div></div>` : `<div class="clk w"><b></b><span></span></div>`}</div>${match.cfg.online ? '<div class="livec"></div>' : ''}${run ? '<div class="rsc2"><b>0</b><span></span><em></em></div>' : ''}
    <div class="feed2"></div><div class="medal"><div class="mi"></div><b></b><span></span></div><div class="streakb"><b></b><span></span></div>
    <div class="life"><div class="hpn"><b>100</b><span class="shv"></span></div><div class="hpb"><i class="lag"></i><i class="v"></i><i class="s"></i></div><div class="stam"><i></i></div><div class="meds"><kbd>H</kbd><i></i><i></i><i></i></div></div>
    <div class="abs">${['q', 'e'].map(k => `<div class="abx" data-k="${k}"><svg class="ring" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" pathLength="100"/></svg>${abilIcon(ag[k].id)}<em></em><kbd>${mode === 'breach' ? { q: 'G', e: 'T' }[k] : k.toUpperCase()}</kbd></div>`).join('')}${run ? '' : `<div class="abx ult"><svg class="ring" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" pathLength="100"/></svg>${abilIcon('ult')}<em></em><kbd>Z</kbd></div>`}</div>
    <div class="arm"><div class="slots2"></div><div class="amm"><b>0</b><span></span></div><div class="wn"></div></div>
    <div class="chatbox"></div><div class="deadc"></div><div class="sbw"></div><div class="hint"></div>`;
  parent.appendChild(h);
  const $ = q => h.querySelector(q), last = {};
  const set = (k, v, f) => { if (last[k] !== v) { last[k] = v; f(v); } };
  const el = { hp: $('.hpn b'), sh: $('.shv'), v: $('.hpb .v'), lag: $('.hpb .lag'), s: $('.hpb .s'), life: $('.life'), am: $('.amm b'), mg: $('.amm span'), arm: $('.arm'), wn: $('.wn'), slots: $('.slots2'), xh: $('.xh'), xs: [...h.querySelectorAll('.xh i')], hm: $('.hm'), feed: $('.feed2'), marks: $('.marks'), dead: $('.deadc'), sb: $('.sbw'), scope: $('.scope'), clk: $('.clk b'), clks: $('.clk span'), stam: $('.stam'), meds: [...h.querySelectorAll('.meds i')], ult: $('.ult'), dirs: $('.dirs'), dmgs: $('.dmgs'), medal: $('.medal'), strb: $('.streakb') };
  const ab = ['q', 'e'].map(k => { const e = h.querySelector(`.abx[data-k="${k}"]`); return { k, e, c: e.querySelector('circle'), t: e.querySelector('em'), max: ag[k].cd }; });
  // ---- minimap backdrop: walls and cover from the collision boxes
  const cv = $('.mini canvas'), g = cv.getContext('2d'), ISL = !!match.world.def.hf, PX = ISL ? 3 : 5, bg = document.createElement('canvas'); let ox = 0, oz = 0;
  if (ISL) { bg.width = bg.height = 768; ox = oz = -128; const im = new Image(); im.onload = () => bg.getContext('2d').drawImage(im, 0, 0, 768, 768); im.src = new URL(`../rift/${match.cfg.map}_map.webp`, location.href).href; } else { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of map.boxes) { x0 = Math.min(x0, b.min[0]); x1 = Math.max(x1, b.max[0]); z0 = Math.min(z0, b.min[2]); z1 = Math.max(z1, b.max[2]); }
    bg.width = (x1 - x0) * PX; bg.height = (z1 - z0) * PX; ox = x0; oz = z0; const c = bg.getContext('2d'); c.fillStyle = '#141a26'; c.fillRect(0, 0, bg.width, bg.height);
    for (const b of map.boxes) { const top = b.max[1], bot = b.min[1]; if (top <= 0.05 || bot > 2.2) continue; c.fillStyle = b.panel !== undefined ? (b.mat === 'plaster' ? '#e0a040' : '#a06a3a') : top > 2.4 ? '#8fa2c4' : b.stair ? '#3a4660' : '#4a5a7a'; c.fillRect((b.min[0] - x0) * PX, (b.min[2] - z0) * PX, Math.max(1.5, (b.max[0] - b.min[0]) * PX), Math.max(1.5, (b.max[2] - b.min[2]) * PX)); } }
  // names: your team always, an enemy only while you're looking right at them. Real players get a dot
  const tagBox = $('.tags'), tags = new Map(); let look = null, lookT = 0;
  function drawTags(dt, camera, tmp) {
    lookT -= dt; if (lookT <= 0 && !run) { lookT = 0.1; look = null; const eye = me.mover.eye(), y = me.mover.yaw, p = me.mover.pitch; let bs = 0.05; for (const a of match.actors) { if (a === me || a.dead || !match.isEnemy(me, a)) continue; const q = a.mover.p, dx = q[0] - eye[0], dz = q[2] - eye[2], d = Math.hypot(dx, dz); let g = Math.atan2(-dx, -dz) - y; g -= Math.round(g / 6.28318) * 6.28318; const o = Math.max(Math.abs(g) - 0.3 / d, Math.abs(Math.atan2(q[1] + 1.1 - eye[1], d) - p) - 0.9 / d); if (o < bs && match.world.los(eye, [q[0], q[1] + 1.4, q[2]])) { bs = o; look = a; } } }
    for (const a of match.actors) {
      const on = !run && a !== me && !a.dead && !a.gone && !me.dead && (a === look || (match.teams && !match.isEnemy(me, a))); let e = tags.get(a);
      if (on) { tmp.set(a.mover.p[0], a.mover.p[1] + 2.08, a.mover.p[2]).project(camera); if (tmp.z < 1 && Math.abs(tmp.x) < 1.1) { if (!e) { e = document.createElement('div'); e.innerHTML = `${a.isBot ? '' : '<i></i>'}<b>${esc(a.name)}</b>`; tagBox.append(e); tags.set(a, e); } e.className = match.isEnemy(me, a) ? 'en' : ''; e.style.display = ''; e.style.transform = `translate(${(tmp.x * .5 + .5) * h.clientWidth}px,${(-tmp.y * .5 + .5) * h.clientHeight}px) translate(-50%,-100%)`; continue; } }
      if (e) e.style.display = 'none';
    }
    if (tags.size > match.actors.length) for (const [a, e] of tags) if (!match.actors.includes(a)) { e.remove(); tags.delete(a); }
  }
  let mapT = 0, slowT = 0, feedKey = '', hurtT = 0, vis = null;
  const dot = (x, z, col, r, yaw) => { g.save(); g.translate(x, z); if (yaw != null) { g.rotate(yaw); g.beginPath(); g.moveTo(0, -r * 1.7); g.lineTo(r * 1.1, r); g.lineTo(0, r * 0.45); g.lineTo(-r * 1.1, r); g.closePath(); } else { g.beginPath(); g.arc(0, 0, r, 0, 6.3); } g.fillStyle = col; g.fill(); g.restore(); };
  function drawMap() {
    const mv = me.mover, W = cv.width, c = W / 2, k = ISL ? 0.62 : 1.25, ds = 1.25 / k; g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(c, c, c - 1, 0, 6.3); g.clip(); g.fillStyle = ISL ? '#2f7f9c' : '#0b0f18'; g.fillRect(0, 0, W, W);
    g.translate(c, c); g.rotate(mv.yaw); g.scale(k, k); g.drawImage(bg, (ox - mv.p[0]) * PX, (oz - mv.p[2]) * PX);
    if (R?.ring) { const O = (q, col, w) => { g.beginPath(); g.arc((q.x - mv.p[0]) * PX, (q.z - mv.p[2]) * PX, Math.max(0.1, q.r * PX), 0, 6.3); g.strokeStyle = col; g.lineWidth = w / k; g.stroke(); }, r = R.ring(); if (R.clock > 12) O(r, '#b06bff', 3); O(R.next(), '#ffffff', 2); }
    for (const a of match.actors) {
      if (a.dead || a === me || a.aboard) continue; const en = match.isEnemy(me, a);
      if (en && a.revealUntil < match.time && !(a.shotAt && match.time - a.shotAt < 1.2)) continue;
      let x = (a.mover.p[0] - mv.p[0]) * PX, z = (a.mover.p[2] - mv.p[2]) * PX; const L = Math.hypot(x, z), M = (c - 8) / k; if (L > M) { x *= M / L; z *= M / L; } dot(x, z, en ? '#ff4d5e' : '#46b4ff', 4 * ds, en ? null : -a.mover.yaw);
    }
    g.restore(); g.save(); g.translate(c, c); const gr = g.createRadialGradient(0, 0, 4, 0, 0, c); gr.addColorStop(0, '#ffffff38'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, c, -Math.PI / 2 - 0.65, -Math.PI / 2 + 0.65); g.fill(); g.restore(); dot(c, c, '#fff', 5, 0);
    $('.mini b').style.transform = `translate(-50%,-50%) rotate(${mv.yaw}rad) translateY(-80px) rotate(${-mv.yaw}rad)`;
  }
  const api = {
    el: h, mode: null, chat: $('.chatbox'),
    update(dt, { keys, camera, scoped, ads, tmp, scoreboard }) {
      const w = me.weapon(), hp = Math.max(0, Math.ceil(me.hp)), mv = me.mover;
      set('hp', hp, v => { const q = v / me.maxHp * 100; el.hp.textContent = v; el.v.style.width = q + '%'; el.lag.style.width = q + '%'; el.life.classList.toggle('low', v <= 35 && v > 0); });
      set('sh', Math.ceil(me.shield), v => { el.sh.textContent = v > 0 ? '+' + v : ''; el.s.style.width = v + '%'; });
      const am = w.melee ? '' : me.reloadT > 0 ? '··' : String(me.ammo[w.id]);
      set('am', am, v => { el.am.textContent = v; }); set('w', w.id + me.slot + (me.mods?.mag || ''), () => { el.wn.textContent = w.name; el.mg.textContent = w.melee ? 'MELEE' : me.magOf(w); el.slots.innerHTML = me.inv ? '' : gun ? `<span class="on">STEP ${Math.min(me.gg + 1, LADDER.length)}/${LADDER.length}</span><span>NEXT ${esc(WEAPONS[LADDER[me.gg + 1]]?.name || 'WIN')}</span>` : [1, 2, 3].map(s => `<span class="${me.slot === s ? 'on' : ''}">${s}</span>`).join(''); });
      set('low', !w.melee && me.reloadT <= 0 && me.ammo[w.id] <= Math.ceil(me.magOf(w) * 0.25), v => { el.arm.classList.toggle('low', v); });
      set('rl', me.reloadT > 0, v => { el.arm.classList.toggle('rl', v); if (v) el.arm.style.setProperty('--rt', me.reloadT + 's'); });
      for (const a of ab) { const out = me.ch && !(me.ch[a.k] > 0), cd = out ? 999 : Math.ceil(me.cd[a.k]); set('cd' + a.k, cd, v => { a.t.textContent = v === 999 ? '×' : v > 0 ? v : ''; a.e.classList.toggle('rdy', v <= 0); }); if (out) { a.c.style.strokeDashoffset = 100; continue; } if (cd > 0) a.c.style.strokeDashoffset = me.cd[a.k] / a.max * 100; else set('off' + a.k, 0, () => {}); if (cd <= 0 && a.c.style.strokeDashoffset !== '0') a.c.style.strokeDashoffset = '0'; }
      set('med', me.med || 0, v => el.meds.forEach((e, i) => e.classList.toggle('on', i < v)));
      if (el.ult) set('ult', Math.floor(me.ult), v => { el.ult.classList.toggle('rdy', v >= 100); el.ult.querySelector('em').textContent = v >= 100 ? '' : v; el.ult.querySelector('circle').style.strokeDashoffset = 100 - v; });
      set('stam', mv.stam >= 0.995 ? -1 : Math.round(mv.stam * 50), v => { el.stam.classList.toggle('on', v >= 0); el.stam.firstChild.style.width = Math.max(0, v) * 2 + '%'; });
      set('over', me.over > 0, v => h.classList.toggle('over', v));
      set('scope', scoped, v => { el.scope.style.display = v ? 'block' : 'none'; });
      set('xh', !(scoped || ads) && !me.dead && !me.aboard && !mv.fly, v => { el.xh.style.display = v ? '' : 'none'; });
      const gap = Math.round(4 + Math.min(16, Math.max(0, mv.hspeed() - 2) * 1.5 * (me.ads ? 0.5 : 1) + (mv.grounded ? 0 : 8) + me.shots * 0.6));
      set('gap', gap, v => { el.xs[0].style.transform = `translate(${-v - 9}px,-1px)`; el.xs[1].style.transform = `translate(${v}px,-1px)`; el.xs[2].style.transform = `translate(-1px,${-v - 9}px)`; el.xs[3].style.transform = `translate(-1px,${v}px)`; });
      drawTags(dt, camera, tmp); mapT -= dt; if (mapT <= 0) { mapT = 0.083; drawMap(); }
      // hit-direction arcs follow your view as you turn
      for (const d of [...el.dirs.children]) { const a = Math.atan2(-(d._p[0] - mv.p[0]), -(d._p[2] - mv.p[2])) - mv.yaw; d.style.transform = `rotate(${-a}rad)`; }
      slowT -= dt;
      if (slowT <= 0) {
        slowT = 0.15;
        if (run && match.run) { const r = match.run; set('wv', r.wave, v => { $('.wv b').textContent = 'WAVE ' + Math.max(1, v); }); set('wl', r.state === 'fight' ? r.left + ' left' : r.state === 'clear' ? 'Cleared' : 'Get ready', v => { $('.wv span').textContent = v; }); set('rs', r.score, v => { $('.rsc2 b').textContent = v.toLocaleString('en-US'); }); set('rm', r.mult > 1.05 ? '×' + r.mult.toFixed(1) : '', v => { $('.rsc2 span').textContent = v; }); set('rb', match.runBest && r.score <= match.runBest ? 'best ' + match.runBest.toLocaleString('en-US') : match.runBest ? 'new best' : '', v => { $('.rsc2 em').textContent = v; }); const b = r.boss; set('bn', b ? b.name : '', v => { $('.bossb').classList.toggle('on', !!v); $('.bossb em').textContent = v; }); if (b) set('bh', Math.max(0, b.hp / b.maxHp).toFixed(3), v => { $('.bossb u').style.width = v * 100 + '%'; }); }
        else set('clk', clock(Math.max(0, R ? Math.ceil(R.left2 ? R.left2()[0] : R.t) : match.duration - match.time)), v => { el.clk.textContent = v; });
        api.mode?.(set);
        if (tdm) { const s = match.score, mine = me.team, th = mine === 'a' ? 'b' : 'a'; for (const [k, t] of [['a', mine], ['b', th]]) set('s' + k, s[t], v => { const e = $('.sd.' + k); e.querySelector('b').textContent = v; e.querySelector('u').style.width = v / match.limit * 100 + '%'; }); }
        else if (!run && !roy) { const top = [...match.actors].sort((a, b) => gun ? b.gg - a.gg : b.kills - a.kills), i = top.indexOf(me); set('place', `${['1ST', '2ND', '3RD'][i] || i + 1 + 'TH'} · ${gun ? me.gg : me.kills}/${match.limit}`, v => { el.clks.textContent = v; }); }
        if (match.cfg.online) set('live', match.actors.filter(a => !a.isBot).length, v => { const e = $('.livec'); e.innerHTML = v > 1 ? `<i></i>${v} real players` : 'Bots for now. Real players drop in as they come online'; e.classList.toggle('on', v > 1); });
        const f = match.feed.filter(x => match.time - x.t < 6), key = f.map(x => x.t).join();
        if (key !== feedKey) { feedKey = key; const side = (n, t) => !tdm ? (n === me.name ? 'A' : 'B') : t === me.team ? 'A' : 'B'; el.feed.innerHTML = f.map(x => `<div class="${x.mine ? 'mine' : ''}"><span class="${side(x.k, x.kt)}">${esc(x.k)}</span><i>${esc(WEAPONS[x.w]?.name || ({ shock: 'Shock', fire: 'Firebomb', storm: 'Arc', drone: 'Drone', fall: 'Fell' }[x.w] || x.w))}${x.head ? ' <b>◎</b>' : ''}</i><span class="${side(x.v, x.vt)}">${esc(x.v)}</span></div>`).join(''); }
      }
      if (me.dead && R) { const t = R.specTarget?.(); set('dead', 'S' + (t?.id || '') + (me.killedBy?.id || ''), () => { const k = me.killedBy; el.dead.innerHTML = `<div class="sp">${k ? `<span>ELIMINATED BY ${esc(k.name)}</span>` : ''}${t ? `<b>${esc(t.name)}</b><small>Watching · click for the next player</small>` : ''}</div>`; el.dead.classList.add('on'); }); }
      else if (me.dead && !run) set('dead', Math.ceil(me.respawnT), v => { const k = me.killedBy; el.dead.innerHTML = `<div><span>${k ? 'ELIMINATED BY' : 'YOU FELL'}</span>${k ? `<b>${esc(k.name)}</b><em>${esc(k.weapon().name)} · ${Math.max(1, Math.round(k.hp))} HP left</em>` : ''}<small>Back in ${Math.max(0, v)}</small></div>`; el.dead.classList.add('on'); });
      else set('dead', null, () => { el.dead.classList.remove('on'); });
      set('sb', !!keys.Tab, v => { el.sb.innerHTML = v ? scoreboard() : ''; });
      // recon markers
      const marks = match.actors.filter(a => !a.dead && a.revealUntil > match.time && match.isEnemy(me, a));
      if (marks.length || vis) { vis = marks.length; el.marks.innerHTML = marks.map(a => { tmp.set(a.mover.p[0], a.mover.p[1] + 2.05, a.mover.p[2]).project(camera); return tmp.z > 1 ? '' : `<div style="left:${(tmp.x * .5 + .5) * 100}%;top:${(-tmp.y * .5 + .5) * 100}%"></div>`; }).join(''); }
    },
    hit(dmg, head, kill, world, camera, tmp) {
      el.hm.className = 'hm'; void el.hm.offsetWidth; el.hm.className = 'hm on' + (kill ? ' kill' : head ? ' head' : '');
      tmp.set(...world).project(camera); if (tmp.z > 1) return;
      const d = document.createElement('b'); d.textContent = dmg; d.className = kill ? 'k' : head ? 'h' : ''; d.style.left = (tmp.x * .5 + .5) * 100 + (Math.random() - .5) * 4 + '%'; d.style.top = (-tmp.y * .5 + .5) * 100 - 3 + '%'; el.dmgs.append(d); if (el.dmgs.childElementCount > 10) el.dmgs.firstChild.remove(); setTimeout(() => d.remove(), 700);
    },
    hurt(from) { if (!from) return; const d = document.createElement('i'); d._p = [...from.mover.p]; el.dirs.append(d); if (el.dirs.childElementCount > 5) el.dirs.firstChild.remove(); setTimeout(() => d.remove(), 1100); },
    medal(title, sub, kind = '') { const m = el.medal; m.className = 'medal ' + kind; m.querySelector('b').textContent = title; m.querySelector('span').textContent = sub; void m.offsetWidth; m.classList.add('on'); },
    streak(r) { const s = el.strb; s.querySelector('b').textContent = r.name; s.querySelector('span').textContent = r.text; s.classList.remove('on'); void s.offsetWidth; s.classList.add('on'); },
    hint(html, ms = 6000) { const x = $('.hint'); x.innerHTML = html; x.classList.add('on'); clearTimeout(api.ht); api.ht = setTimeout(() => x.classList.remove('on'), ms); },
    remove() { h.remove(); },
  };
  return api;
}
