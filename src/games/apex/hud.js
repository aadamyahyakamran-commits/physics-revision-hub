// Broadcast-style HUD: timing tower on the left, lap times top right, map bottom left, the wheel display
// bottom right. Each value touches the page only when it changes.
import { esc } from '../../core/ui.js';
import { TEAMS } from './car.js';
import { TYRES, RPM } from './physics.js';
export const time = (t, d = 3) => { if (!(t > 0) || t > 3600) return '--'; t = Math.round(t * 10 ** d) / 10 ** d; const m = Math.floor(t / 60), s = t - m * 60; return m ? `${m}:${s.toFixed(d).padStart(3 + d, '0')}` : s.toFixed(d); };
export const delta = (t, d = 3) => (t < 0 ? '−' : '+') + Math.abs(t).toFixed(d);
export function createHUD(parent, T, o) {
  const h = document.createElement('div'); h.className = 'gpH'; h.innerHTML = `<div class="tw"><div class="tl"><b></b><span></span></div><ol></ol></div>
    <div class="lp"><div class="r cur"><span>Lap</span><b></b></div><div class="r dlt"><b></b></div><div class="r last"><span>Last</span><b></b></div><div class="r best"><span>Best</span><b></b></div></div>
    <div class="msg"></div><div class="lights">${'<i></i>'.repeat(5)}</div><div class="cnr"></div>
    <canvas class="map" width="320" height="200"></canvas>
    <div class="dash"><div class="leds">${'<i></i>'.repeat(15)}</div><div class="main"><div class="sp"><b>0</b><span>km/h</span></div><div class="gr">N</div><div class="rt"><div class="drs">DRS</div><div class="ers"><span>BOOST</span><i><u></u></i></div><div class="ty"><em></em><i><u></u></i></div></div></div><div class="ped"><i class="b"><u></u></i><i class="t"><u></u></i></div></div>
    <div class="wrongw">WRONG WAY</div><div class="fadeq"></div>`; parent.append(h);
  const $ = q => h.querySelector(q), last = {}, set = (k, v, f) => { if (last[k] !== v) { last[k] = v; f(v); } }, el = { sp: $('.sp b'), gr: $('.gr'), leds: [...h.querySelectorAll('.leds i')], drs: $('.drs'), ers: $('.ers u'), ty: $('.ty u'), tyn: $('.ty em'), b: $('.ped .b u'), t: $('.ped .t u'), cur: $('.cur b'), last: $('.last b'), best: $('.best b'), dl: $('.dlt b'), ol: $('.tw ol'), tl: $('.tl b'), tls: $('.tl span'), msg: $('.msg'), lights: [...h.querySelectorAll('.lights i')], lw: $('.lights'), ww: $('.wrongw'), ers0: $('.ers') };
  // map: the lap drawn once, dots on top
  const cv = $('.map'), g = cv.getContext('2d'), bg = document.createElement('canvas'); bg.width = 320; bg.height = 200; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); } const k = Math.min(300 / (x1 - x0), 180 / (z1 - z0)), ox = (320 - (x1 - x0) * k) / 2, oz = (200 - (z1 - z0) * k) / 2, mx = x => ox + (x - x0) * k, mz = z => oz + (z - z0) * k;
  { const c = bg.getContext('2d'); c.lineJoin = 'round'; for (const [w, col] of [[9, '#000a'], [4.5, '#ffffff']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let i = 0; i <= T.n; i += 3) c.lineTo(mx(T.x[i % T.n]), mz(T.z[i % T.n])); c.closePath(); c.stroke(); } c.fillStyle = '#ff3b3b'; c.fillRect(mx(T.x[0]) - 1.5, mz(T.z[0]) - 7, 3, 14); }
  let mt = 0, tt = 0, rows = []; const api = {
    el: h,
    update(dt, c, R) {
      set('sp', Math.round(Math.abs(c.vz) * 3.6), v => { el.sp.textContent = v; }); set('g', c.vz < -0.3 ? 'R' : c.speed < 0.5 && c.thr < 0.05 ? 'N' : c.gear, v => { el.gr.textContent = v; }); const n = Math.max(0, Math.min(15, Math.floor((c.rpm - 8600) / (RPM.shift - 8600) * 15 + 0.5))); set('rp', n, v => el.leds.forEach((e, i) => e.classList.toggle('on', i < v))); set('fl', c.rpm > RPM.shift + 100, v => h.classList.toggle('shft', v));
      set('dr', R.drsState, v => { el.drs.className = 'drs s' + v; }); set('er', Math.round(c.ers * 50), v => { el.ers.style.width = v * 2 + '%'; }); set('eb', !!c.boosting, v => el.ers0.classList.toggle('on', v)); set('tw', Math.round((1 - c.wear) * 50), v => { el.ty.style.width = v * 2 + '%'; }); set('tn', c.tyre, v => { el.tyn.textContent = TYRES[v].name[0]; el.tyn.style.color = el.tyn.style.borderColor = TYRES[v].col; el.ty.style.background = TYRES[v].col; }); el.b.style.transform = `scaleY(${c.brk.toFixed(2)})`; el.t.style.transform = `scaleY(${c.thr.toFixed(2)})`; set('ww', c.wrong > 1, v => el.ww.classList.toggle('on', v));
      mt -= dt; if (mt <= 0) { mt = 0.07; g.clearRect(0, 0, 320, 200); g.drawImage(bg, 0, 0); for (const q of R.dots) { g.beginPath(); g.arc(mx(q.x), mz(q.z), q.me ? 7 : 4.6, 0, 7); g.fillStyle = q.col; g.fill(); if (q.me) { g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); } } }
      set('cur', R.valid ? time(R.lapT, 1) : time(R.lapT, 1) + ' ✕', v => { el.cur.textContent = v; }); tt -= dt; if (tt > 0) return; tt = 0.2; set('la', time(R.last), v => { el.last.textContent = v; }); set('be', time(R.best), v => { el.best.textContent = v; }); set('dl', R.delta == null ? '' : delta(R.delta, 2), v => { el.dl.textContent = v; el.dl.className = R.delta < 0 ? 'up' : 'dn'; });
      set('tl', R.title, v => { el.tl.textContent = v; }); set('ts', R.sub, v => { el.tls.textContent = v; }); const key = R.tower.map(r => r.p + r.tag + r.gap + r.me + r.pit).join('|'); set('tower', key, () => { el.ol.innerHTML = R.tower.map(r => `<li class="${r.me ? 'me' : ''} ${r.sep ? 'sep' : ''}"><b>${r.p}</b><i style="background:${r.col}"></i><span>${esc(r.tag)}</span><em>${r.gap}</em><u style="color:${TYRES[r.ty].col}">●</u></li>`).join(''); });
    },
    lights(n) { el.lw.classList.toggle('on', n >= 0); el.lights.forEach((e, i) => e.classList.toggle('r', i < n)); },
    say(t, sub = '', kind = '', ms = 2600) { const d = document.createElement('div'); d.className = 'm ' + kind; d.innerHTML = `<b>${t}</b>${sub ? `<span>${sub}</span>` : ''}`; el.msg.append(d); while (el.msg.childElementCount > 2) el.msg.firstChild.remove(); setTimeout(() => d.classList.add('out'), ms); setTimeout(() => d.remove(), ms + 350); },
    fade(v) { $('.fadeq').style.opacity = v; }, remove() { h.remove(); }, dotCol: t => TEAMS[t % TEAMS.length].c[0],
  }; return api;
}
