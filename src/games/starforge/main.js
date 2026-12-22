// Starforge (the "Stellar" page): idle clicker. Grow a star from a nebula into a quasar, then blow
// it up for Dark Matter and do it all again, faster.
import { guardZoom } from '../../core/input.js';
import { mountHeader, esc, toast, coinToast, modal } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import { getQuality } from '../../core/quality.js';
import { GENS, UP_BY_ID, PERKS, ACHS, ECHO, MILESTONES } from './data.js';
import * as E from './engine.js';
import { Sky } from './fx.js';
import * as A from './audio.js';
import './style.css';
guardZoom();

mountHeader({ crumb: 'Stellar', home: '../index.html' });

// ------------------------------------------------------------------ numbers
const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
let sci = false;
function num(n, dec) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return n < 100 && n % 1 && dec !== 0 ? n.toFixed(n < 10 ? 1 : 0).replace(/\.0$/, '') : Math.floor(n).toString();
  const lg = Math.floor(Math.log10(n)), e = Math.floor(lg / 3);
  if (sci || e >= SUF.length) return (n / 10 ** lg).toFixed(2) + 'e' + lg;
  const v = n / 10 ** (e * 3);
  return v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0) + SUF[e];
}
const dur = s => s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m` : s >= 60 ? `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s` : `${Math.ceil(s)}s`;

// ------------------------------------------------------------------ icons (stroke uses currentColor)
const ICON = {
  collector: '<path d="M4 9a8 4 0 0 0 16 0"/><path d="M12 13v6M8 21h8M12 5v2M16 4l-1 2M8 4l1 2"/>',
  scoop: '<path d="M4 16c4-8 12-8 16 0"/><path d="M8 13l-2-4M12 11V6M16 13l2-4"/><circle cx="12" cy="18" r="2"/>',
  miner: '<path d="M4 20 14 10M14 10l3-3 3 3-3 3z"/><circle cx="6" cy="6" r="2.5"/><path d="M9 4l2 1M4 9l1 2"/>',
  trawler: '<circle cx="16" cy="8" r="3.5"/><path d="M13.5 10.5 4 20M12 8 5 15M16 11.5 9 19"/>',
  foundry: '<circle cx="12" cy="13" r="6"/><path d="M6 13h12M12 7c-2 2-2 10 0 12M12 7c2 2 2 10 0 12M9 3l3 2 3-2"/>',
  swarm: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  refinery: '<path d="M5 15c-2-4 2-8 6-6 1-3 7-3 7 1 3 0 4 5 0 6-2 3-8 3-9 0-2 1-4 0-4-1z"/><circle cx="12" cy="13" r="1.3"/>',
  gate: '<ellipse cx="12" cy="12" rx="8" ry="8"/><ellipse cx="12" cy="12" rx="4.5" ry="8"/><ellipse cx="12" cy="12" rx="1.5" ry="8"/>',
  engine: '<circle cx="12" cy="12" r="2"/><path d="M12 4c5 0 8 3 8 8M12 20c-5 0-8-3-8-8M4 12c0-4 3-6 6-7M20 12c0 4-3 6-6 7"/>',
  singularity: '<circle cx="12" cy="12" r="3.5" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-20 12 12)"/>',
  press: '<rect x="5" y="3" width="14" height="5" rx="1"/><path d="M12 8v4"/><circle cx="12" cy="17" r="4"/><path d="M10 17h4M12 15v4"/>',
  loom: '<path d="M4 6c4 4 12-4 16 0M4 12c4 4 12-4 16 0M4 18c4 4 12-4 16 0"/><path d="M8 4v16M16 4v16"/>',
  click: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 15a1.5 1.5 0 0 1 2.4-1.8L9 15"/>',
  global: '<path d="M12 2l2.6 6.4L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.4-.6z"/>',
  synergy: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8 7l2.5 9M16 7l-2.5 9M8.5 6h7"/>',
  achboost: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
  comet: '<circle cx="16" cy="8" r="3.5"/><path d="M13.5 10.5 4 20M12 8 5 15"/>',
  combo: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-3 1-6 1-9z"/>',
  dm: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16 4 4 0 0 1 0-8 4 4 0 0 0 0-8z" fill="currentColor"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
  sound: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9l5 6M22 9l-5 6"/>',
};
const icon = (id, s = 24) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[id] || ICON.global}</svg>`;
const upIcon = u => u.kind === 'gen' ? u.gen : u.kind;
const upColor = u => u.kind === 'gen' ? GENS.find(g => g.id === u.gen).col : ({ click: '#ffc531', global: '#ffe27a', synergy: '#c6ff2e', achboost: '#ff8af5', comet: '#ffd36b', combo: '#ff8a3d' }[u.kind] || '#fff');

// ------------------------------------------------------------------ state
let S = E.freshRun();
let heat = 0, lastClickAt = 0;
let buffs = [];          // { id, name, prod, click, until, len }
let uid = null, loaded = false;
let dirty = false;
const buffMult = () => { const now = performance.now(); let prod = 1, click = 1; for (const b of buffs) if (b.until > now) { prod *= b.prod || 1; click *= b.click || 1; } return { prod, click }; };

// ------------------------------------------------------------------ layout
document.body.insertAdjacentHTML('beforeend', `
<main class="sf">
  <section class="sky" id="skyBox">
    <canvas id="cv" aria-label="Your star. Click it to make stardust."></canvas>
    <div class="hud">
      <div class="dust"><b id="dust">0</b><span>stardust</span></div>
      <div class="rate"><span id="dps">0</span> per second <i>·</i> <span id="clk">1</span> per click</div>
      <div class="buffs" id="buffs"></div>
    </div>
    <div class="heat" id="heatBox"><span id="heatTxt"></span></div>
    <div class="stagebar">
      <div class="st"><b id="stName">Nebula</b><span id="stNext"></span></div>
      <div class="bar"><i id="stBar"></i></div>
    </div>
    <div class="skytools"><button id="snd" class="ic-btn" title="Sound on / off"></button></div>
    <div class="tip" id="tip">Click the star, or press <kbd>Space</kbd></div>
    <div class="pops" id="pops"></div>
  </section>
  <aside class="panel" id="panel">
    <nav class="tabs" id="tabs">
      <button data-tab="build" class="on">Build</button>
      <button data-tab="ups">Upgrades<i id="bUps"></i></button>
      <button data-tab="nova">Supernova<i id="bNova"></i></button>
      <button data-tab="trophy">Trophies<i id="bTro" class="soft"></i></button>
      <button data-tab="stats">Stats</button>
    </nav>
    <div class="body" id="body"></div>
  </aside>
</main>`);
const $ = id => document.getElementById(id);
const sky = new Sky($('cv'), { low: getQuality().level === 'low' });
const body = $('body');
let tab = 'build';

// ------------------------------------------------------------------ the star: clicking
function tapAt(x, y, viaKey = false) {
  const st = E.stage(S);
  // meteors and the comet sit on top of the star, so they get first dibs on the click
  const m = sky.hitMeteor(x, y);
  if (m) { const v = Math.max(E.cargoLump(S) / 16, E.clickValue(S, heat) * 5); E.gain(S, v); sky.float(m.x, m.y, '+' + num(v), { col: '#ffb35c' }); A.sMeteor(); return; }
  if (sky.hitComet(x, y)) { catchComet(); return; }
  if (!viaKey && !sky.hitStar(x, y, st)) return;
  const now = performance.now();
  heat = Math.min(1, heat + 0.045);
  lastClickAt = now;
  S.stats.maxHeat = Math.max(S.stats.maxHeat, heat);
  const crit = Math.random() < E.critChance(S) * (heat > 0.999 ? 2 : 1);
  let v = E.clickValue(S, heat, buffMult());
  if (crit) { v *= E.CRIT_MULT; S.stats.crits++; }
  E.gain(S, v); S.stats.clicks++; S.run.clicks++;
  sky.clickBurst(x, y, heat > 0.999 ? '#bfe4ff' : st.c1, crit);
  sky.float(x, y - 10, (crit ? 'FLARE! +' : '+') + num(v), { crit, col: crit ? '#ffe27a' : '#ffffff' });
  if (crit) A.sCrit(); else A.sClick(heat);
  if (S.stats.clicks >= 1) $('tip').classList.add('gone');
}
$('cv').addEventListener('pointerdown', e => {
  if (e.button > 0 || !loaded) return;
  const r = $('cv').getBoundingClientRect();
  tapAt(e.clientX - r.left, e.clientY - r.top);
});
addEventListener('keydown', e => {
  if (e.repeat || !loaded || !['Space', 'Enter', 'NumpadEnter'].includes(e.code)) return;
  if (e.target.closest?.('input,textarea,button,select,a,.modal-bg')) return;
  if (document.querySelector('.modal-bg')) return;
  e.preventDefault();
  const a = Math.random() * 6.28, d = Math.random() * sky.radius(E.stage(S)) * 0.6;
  tapAt(sky.cx + Math.cos(a) * d, sky.cy + Math.sin(a) * d, true);
});

// ------------------------------------------------------------------ comets
let nextCometAt = performance.now() + 25000; // the first one comes quickly so new players meet it
function scheduleComet() { const [a, b] = E.cometGap(S); nextCometAt = performance.now() + (a + Math.random() * (b - a)) * 1000; }
function catchComet() {
  sky.comet = null;
  S.stats.comets++;
  const fx = E.rollComet(), D = E.cometDurMult(S), now = performance.now();
  if (fx.id === 'rush') buffs.push({ id: 'rush', name: 'Comet Rush ×7', prod: 7, until: now + 30000 * D, len: 30000 * D });
  else if (fx.id === 'storm') buffs.push({ id: 'storm', name: 'Click Storm ×30', click: 30, until: now + 12000 * D, len: 12000 * D });
  else if (fx.id === 'cargo') { const v = E.cargoLump(S); E.gain(S, v); sky.float(sky.cx, sky.cy - 80, '+' + num(v), { col: '#ffe27a', size: 30, crit: true }); }
  else sky.spawnMeteors(16);
  pop(fx.name, fx.desc, 'comet');
  A.sCatch();
  sky.milestoneBurst('#ffe27a');
  scheduleComet();
  dirty = true;
}

// ------------------------------------------------------------------ popups in the sky (trophies, events)
function pop(title, sub, kind = '') {
  const el = document.createElement('div');
  el.className = 'pop ' + kind;
  el.innerHTML = `<span class="pi">${icon(kind === 'comet' ? 'comet' : kind === 'nova' ? 'dm' : 'trophy', 22)}</span><span><b>${esc(title)}</b><em>${esc(sub)}</em></span>`;
  $('pops').prepend(el);
  while ($('pops').children.length > 4) $('pops').lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 3400);
}

// ------------------------------------------------------------------ panel: tabs
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  tab = b.dataset.tab;
  $('tabs').querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
  sig = ''; pressing = false; renderPanel();
  body.scrollTop = 0;
});

// Lists are only rebuilt when what's in them changes, and never while a pointer is held down on the
// panel, so a button can't vanish between press and release (the old version lost clicks that way).
let sig = '', pressing = false, pendingRebuild = false;
body.addEventListener('pointerdown', () => { pressing = true; });
addEventListener('pointerup', () => { if (!pressing) return; pressing = false; if (pendingRebuild) { pendingRebuild = false; setTimeout(renderPanel, 0); } });
addEventListener('pointercancel', () => { pressing = false; });

function structSig() {
  switch (tab) {
    case 'build': return 'b' + GENS.map((g, i) => E.genUnlocked(S, i) ? 1 : 0).join('') + S.settings.buyMode + '|' + quickUps().map(u => u.id).join();
    case 'ups': return 'u' + E.availableUps(S).map(u => u.id).join();
    case 'nova': return 'n' + S.perks.join() + '|' + S.supernovas + '|' + (S.echo || 0);
    case 'trophy': return 't' + S.achs.length;
    case 'stats': return 's' + S.perks.join() + sci + S.settings.sound + S.settings.autoUp + S.settings.autoBuy;
  }
}
function renderPanel() {
  const s = structSig();
  if (s !== sig) {
    if (pressing) pendingRebuild = true;
    else { sig = s; const top = body.scrollTop; body.innerHTML = VIEWS[tab].html(); body.scrollTop = top; }
  }
  VIEWS[tab].update?.();
}

const quickUps = () => E.availableUps(S).slice(0, 8);
const genRow = (g, i) => E.genUnlocked(S, i) ? `
  <button class="row gen" data-act="gen" data-id="${g.id}" style="--c:${g.col}">
    <span class="gi">${icon(g.id, 26)}</span>
    <span class="tx"><b>${esc(g.name)}</b><span class="bl">${esc(g.blurb)}</span>
      <span class="pr" data-f="rate"></span>
      <span class="ms"><i data-f="msbar"></i><em data-f="mstxt"></em></span></span>
    <span class="rt"><span class="own" data-f="own">0</span><span class="cst" data-f="cost"></span><span class="qty" data-f="qty"></span></span>
  </button>` : `<div class="row gen locked"><span class="gi">?</span><span class="tx"><b>Undiscovered</b><span class="bl">Keep building to find it.</span></span></div>`;

const VIEWS = {
  build: {
    html() {
      const q = quickUps();
      const firstLocked = GENS.findIndex((g, i) => !E.genUnlocked(S, i));
      return `${q.length ? `<div class="quick"><span class="lbl">Upgrades</span>${q.map(u => `<button class="qu" data-act="up" data-id="${u.id}" style="--c:${upColor(u)}" title="${esc(u.name)}: ${esc(u.desc)}">${icon(upIcon(u), 22)}<em>${num(u.cost)}</em></button>`).join('')}</div>` : ''}
        <div class="buy"><span>Buy</span>${[1, 10, 100, 'next', 'max'].map(b => `<button data-act="mode" data-id="${b}" class="${S.settings.buyMode === b ? 'on' : ''}">${b === 'max' ? 'Max' : b === 'next' ? 'To boost' : '×' + b}</button>`).join('')}</div>
        <div class="rows">${GENS.slice(0, firstLocked < 0 ? GENS.length : firstLocked + 1).map(genRow).join('')}</div>`;
    },
    update() {
      const gm = E.globalMult(S), d = E.baseDps(S) || 1;
      body.querySelectorAll('[data-act="up"]').forEach(b => b.classList.toggle('no', UP_BY_ID[b.dataset.id].cost > S.dust));
      for (const g of GENS) {
        const row = body.querySelector(`[data-act="gen"][data-id="${g.id}"]`); if (!row) continue;
        const own = S.owned[g.id] || 0, n = buyCount(g), c = E.bulkCost(S, g, Math.max(1, n));
        const each = E.eachRate(S, g, gm), nm = E.nextMilestone(own), prevM = [...MILESTONES].reverse().find(m => m <= own) || 0;
        set(row, 'own', own); set(row, 'cost', num(c)); set(row, 'qty', n > 1 ? '×' + n : '');
        set(row, 'rate', own ? `${num(each)}/s each · ${num(each * own)}/s total (${Math.round(each * own / d * 100)}%)` : `${num(each)}/s each`);
        set(row, 'mstxt', nm ? `${own}/${nm} → ×2` : 'maxed');
        const bar = row.querySelector('[data-f="msbar"]'); if (bar) bar.style.width = (nm ? (own - prevM) / (nm - prevM) * 100 : 100) + '%';
        row.classList.toggle('no', S.dust < c || n === 0);
      }
    },
  },
  ups: {
    html() {
      const av = E.availableUps(S);
      if (!av.length) return '<p class="empty">No upgrades right now. Buy more buildings and make more stardust to unlock them.</p>';
      return `<button class="btn primary wide" data-act="buyall">Buy every upgrade I can afford</button>
        <div class="rows">${av.map(u => `<button class="row up" data-act="up" data-id="${u.id}" style="--c:${upColor(u)}"><span class="gi">${icon(upIcon(u), 24)}</span><span class="tx"><b>${esc(u.name)}</b><span class="bl">${esc(u.desc)}</span></span><span class="rt"><span class="cst">${num(u.cost)}</span></span></button>`).join('')}</div>`;
    },
    update() { body.querySelectorAll('[data-act="up"]').forEach(b => b.classList.toggle('no', UP_BY_ID[b.dataset.id].cost > S.dust)); },
  },
  nova: {
    html() {
      return `<div class="nova">
        <div class="orb"></div>
        <h3>Go supernova</h3>
        <p>Blow up your star. Stardust, buildings and upgrades reset, but you keep <b>Dark Matter</b>, trophies and perks. Every unspent Dark Matter gives +3% to everything.</p>
        <div class="dmgrid">
          <div><span>Dark Matter</span><b data-f="dm"></b><em data-f="dmb"></em></div>
          <div><span>You'd gain</span><b class="gold" data-f="pend"></b><em data-f="next"></em></div>
        </div>
        <button class="btn nova-btn wide" data-act="nova" data-f="novabtn"></button>
        <p class="small">Each supernova also pays 150 coins into your wallet. Supernovas so far: ${S.supernovas}</p>
      </div>
      <h4 class="sec">Constellation perks <span>bought with Dark Matter (spent Dark Matter stops giving its 3%)</span></h4>
      <div class="perks">${PERKS.map(p => `<button class="perk ${E.has(S, p.id) ? 'got' : ''}" data-act="perk" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.desc)}</span><em>${E.has(S, p.id) ? 'Owned' : icon('dm', 14) + ' ' + num(p.cost)}</em></button>`).join('')}
        ${S.perks.length >= PERKS.length ? `<button class="perk echo" data-act="echo"><b>${esc(ECHO.name)}${S.echo ? ' · level ' + S.echo : ''}</b><span>${esc(ECHO.desc)}</span><em data-f="echo"></em></button>` : ''}</div>`;
    },
    update() {
      const p = E.pendingDM(S), armed = novaArmed > performance.now();
      set(body, 'dm', num(S.dm, 0)); set(body, 'dmb', `+${num((E.dmMult(S.dm) - 1) * 100, 0)}% production`);
      set(body, 'pend', '+' + num(p, 0));
      set(body, 'next', p ? `next point at ${num(E.nextDMAt(S))} lifetime stardust` : `needs ${num(E.nextDMAt(S))} lifetime stardust (you have ${num(S.allTime)})`);
      const b = body.querySelector('[data-f="novabtn"]');
      if (b) { b.disabled = p < 1; b.textContent = armed ? 'Sure? Click again to blow it up' : p < 1 ? 'Not enough stardust yet' : `SUPERNOVA for +${num(p, 0)} Dark Matter`; b.classList.toggle('armed', armed); }
      body.querySelectorAll('[data-act="perk"]').forEach(el => { const pk = PERKS.find(x => x.id === el.dataset.id); el.classList.toggle('no', !E.has(S, pk.id) && S.dm < pk.cost); });
      const ec = body.querySelector('[data-act="echo"]'); if (ec) { ec.classList.toggle('no', S.dm < E.echoCost(S)); set(body, 'echo', num(E.echoCost(S), 0) + ' Dark Matter'); }
    },
  },
  trophy: {
    html() {
      const groups = [...new Set(ACHS.map(a => a.group))];
      return `<div class="trohead"><b>${S.achs.length} / ${ACHS.length}</b><span>Each trophy adds +${+(E.achPct(S) * 100).toFixed(1)}% production. Right now: +${Math.round(S.achs.length * E.achPct(S) * 100)}%</span></div>
        ${groups.map(gr => `<h4 class="sec">${esc(gr)}</h4><div class="tro">${ACHS.filter(a => a.group === gr).map(a => { const got = S.achs.includes(a.id); const d = a.numDesc ? a.desc.replace(String(a.numDesc), num(a.numDesc)) : a.desc; return `<div class="tr ${got ? 'got' : ''}" title="${esc(a.name)}: ${esc(d)}">${icon('trophy', 18)}<b>${got ? esc(a.name) : '???'}</b><span>${esc(d)}</span></div>`; }).join('')}</div>`).join('')}`;
    },
  },
  stats: {
    html() {
      const tog = (id, label, on, perk) => (!perk || E.has(S, perk)) ? `<label class="tog"><input type="checkbox" data-act="set" data-id="${id}" ${on ? 'checked' : ''}><span>${label}</span></label>` : '';
      return `<div class="stats" data-f="stats"></div>
        <h4 class="sec">Settings</h4>
        <div class="sets">
          ${tog('sound', 'Sound effects', S.settings.sound)}
          ${tog('sci', 'Scientific numbers (1.2e15 instead of 1.2Qa)', sci)}
          ${tog('autoUp', 'Auto-Forge buys upgrades', S.settings.autoUp, 'autoup')}
          ${tog('autoBuy', 'Auto-Builder buys buildings', S.settings.autoBuy, 'autobuy')}
        </div>
        <p class="small">Progress saves to your account automatically${Account.user?.provider === 'google' ? ' and syncs everywhere you sign in' : '. Sign in with Google (top right) to keep it on every device'}.</p>`;
    },
    update() {
      const el = body.querySelector('[data-f="stats"]'); if (!el) return;
      const rows = [
        ['Stardust this run', num(S.total)], ['Stardust all time', num(S.allTime)], ['Per second', num(E.baseDps(S))],
        ['Per click', num(E.clickBase(S))], ['Full-heat click bonus', '×' + E.maxHeatMult(S).toFixed(1)], ['Flare crit chance', Math.round(E.critChance(S) * 100) + '%'],
        ['Total production bonus', '×' + num(E.globalMult(S))], ['Buildings owned', Object.values(S.owned).reduce((a, b) => a + b, 0)], ['Upgrades owned', S.ups.length],
        ['Star clicks', num(S.stats.clicks, 0)], ['Flare crits', num(S.stats.crits, 0)], ['Comets caught', num(S.stats.comets, 0)],
        ['Supernovas', S.supernovas], ['This run', dur((Date.now() - S.run.started) / 1000)], ['Time played', dur(S.stats.playSec)],
        ['Offline earnings', `up to ${dur(E.offlineCap(S))} at ${E.offlineRate(S) * 100}% speed`],
      ];
      const html = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
      if (el.innerHTML !== html) el.innerHTML = html;
    },
  },
};
function set(root, f, v) { const el = root.querySelector(`[data-f="${f}"]`); if (el && el.textContent !== String(v)) el.textContent = v; }
function buyCount(g) {
  const m = S.settings.buyMode, own = S.owned[g.id] || 0;
  if (m === 'max') return E.maxBuy(S, g);
  if (m === 'next') { const nm = E.nextMilestone(own); return nm ? nm - own : 1; }
  return m;
}

// ------------------------------------------------------------------ panel: actions
let novaArmed = 0;
body.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || !loaded) return;
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case 'gen': {
      const g = GENS.find(x => x.id === id), before = S.owned[g.id] || 0;
      const n = E.buyGen(S, g, S.settings.buyMode === 'max' ? 'max' : buyCount(g));
      if (!n) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return; }
      const after = S.owned[g.id];
      if (E.milestoneCount(after) > E.milestoneCount(before)) { A.sMilestone(); sky.milestoneBurst(g.col); pop(`${g.name} boost!`, `${after} owned, so they all make twice as much`, ''); }
      else { A.sBuy(); sky.buyBurst(g.col); }
      break;
    }
    case 'up': { const u = UP_BY_ID[id]; if (!E.buyUp(S, u)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return; } A.sUpgrade(); sky.buyBurst(upColor(u)); toast(`${u.name}: ${u.desc}`); break; }
    case 'buyall': { let k = 0; for (const u of E.availableUps(S)) if (E.buyUp(S, u)) k++; if (k) { A.sUpgrade(); toast(`Bought ${k} upgrade${k > 1 ? 's' : ''}`); } break; }
    case 'mode': S.settings.buyMode = isNaN(+id) ? id : +id; break;
    case 'nova': doNova(); break;
    case 'perk': { if (!E.buyPerk(S, id)) return; A.sUpgrade(); toast(`Perk unlocked: ${PERKS.find(p => p.id === id).name}`); break; }
    case 'echo': { if (!E.buyEcho(S)) return; A.sUpgrade(); toast(`Stellar Echo level ${S.echo}`); break; }
  }
  dirty = true;
  renderPanel();
});
body.addEventListener('change', e => {
  const b = e.target.closest('[data-act="set"]'); if (!b) return;
  if (b.dataset.id === 'sci') { sci = b.checked; try { localStorage.setItem('sf_sci', sci ? '1' : ''); } catch {} }
  else { S.settings[b.dataset.id] = b.checked; if (b.dataset.id === 'sound') setSoundUI(); }
  dirty = true;
});
try { sci = localStorage.getItem('sf_sci') === '1'; } catch {}
function setSoundUI() { A.setSound(S.settings.sound); $('snd').innerHTML = icon(S.settings.sound ? 'sound' : 'mute', 20); }
$('snd').onclick = () => { S.settings.sound = !S.settings.sound; setSoundUI(); dirty = true; };

function doNova() {
  const now = performance.now();
  if (novaArmed < now) { novaArmed = now + 3000; return; }
  novaArmed = 0;
  const st = E.stage(S), r = E.supernova(S);
  if (!r) return;
  S = r.S; buffs = []; heat = 0;
  sky.startNova(st); A.sNova();
  Account.addCoins(150); coinToast(150, 'supernova');
  pop('Supernova!', `+${num(r.gained, 0)} Dark Matter`, 'nova');
  checkAch();
  save(true);
}

// ------------------------------------------------------------------ achievements
function checkAch(silent = false) {
  const got = E.checkAchievements(S);
  if (silent || !got.length) return;
  for (const a of got.slice(0, 3)) pop(a.name, a.desc, '');
  if (got.length > 3) pop(`+${got.length - 3} more trophies`, 'Check the Trophies tab', '');
  A.sTrophy();
  const coins = got.length * 8;
  Account.addCoins(coins); coinToast(coins, got.length > 1 ? `${got.length} trophies` : 'trophy');
}

// ------------------------------------------------------------------ main loop
let lastFrame = 0, uiAcc = 0, saveAcc = 0, autoAcc = 0, achAcc = 0;
function step(dt) {
  // dt is real seconds since the last frame, so a hidden tab (no frames for a while) still earns.
  // Comet buffs only count for normal frames, not for a long gap.
  const now = performance.now();
  buffs = buffs.filter(b => b.until > now);
  E.gain(S, E.baseDps(S) * dt * (dt < 2 ? buffMult().prod : 1));
  S.stats.playSec += Math.min(dt, 5);
  if (now - lastClickAt > 500) heat = Math.max(0, heat - dt * (E.has(S, 'kindling') ? 0.175 : 0.35));
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, (now - lastFrame) / 1000); lastFrame = now;
  step(Math.min(dt, E.offlineCap(S)));
  if (!sky.comet && nextCometAt !== Infinity && now > nextCometAt && !document.hidden) { sky.spawnComet(14 * E.cometDurMult(S) ** 0.4); A.sComet(); nextCometAt = Infinity; }
  if (!sky.comet && nextCometAt === Infinity) scheduleComet();   // caught it or it flew off
  const st = E.stage(S);
  sky.draw(now, { stage: st, heat, owned: S.owned, supernovas: S.supernovas, superheated: heat > 0.999 });
  autoAcc += dt;
  if (autoAcc > 1) {
    autoAcc = 0;
    if (E.has(S, 'autoup') && S.settings.autoUp) for (const u of E.availableUps(S)) if (u.cost <= S.dust * 0.5) E.buyUp(S, u);
    if (E.has(S, 'autobuy') && S.settings.autoBuy) for (let k = 0; k < 25; k++) { const g = E.bestGen(S); if (!g || E.cost(S, g) > S.dust * 0.5) break; E.buyGen(S, g, 1); }
  }
  achAcc += dt;
  if (achAcc > 0.5) { achAcc = 0; checkAch(); const d = E.baseDps(S); if (d > S.stats.bestDps) S.stats.bestDps = d; }
  uiAcc += dt;
  if (uiAcc > 0.1) { uiAcc = 0; hud(now, st); renderPanel(); }
  saveAcc += dt;
  if (saveAcc > 20 || (dirty && saveAcc > 4)) { saveAcc = 0; save(); }
}
let lastStage = null;
function hud(now, st) {
  $('dust').textContent = num(S.dust);
  const bm = buffMult();
  $('dps').textContent = num(E.baseDps(S) * bm.prod);
  $('clk').textContent = num(E.clickValue(S, heat, bm));
  $('dps').classList.toggle('boost', bm.prod > 1); $('clk').classList.toggle('boost', bm.click > 1);
  const nx = E.nextStage(S);
  $('stName').textContent = st.name;
  $('stNext').textContent = nx ? `${num(S.total)} / ${num(nx.at)} → ${nx.name}` : 'Final form';
  const lo = Math.log10(st.at + 1), hi = nx ? Math.log10(nx.at + 1) : 1;
  $('stBar').style.width = (nx ? Math.max(0, Math.min(100, (Math.log10(S.total + 1) - lo) / (hi - lo) * 100)) : 100) + '%';
  if (lastStage && lastStage !== st.name && st.at > 0) { pop(`Your star is now a ${st.name}`, 'It grew bigger and hotter', ''); sky.milestoneBurst(st.c1); A.sMilestone(); }
  lastStage = st.name;
  const bh = buffs.map(b => `<span class="buff ${b.id}">${esc(b.name)} <i>${Math.ceil((b.until - now) / 1000)}s</i><u style="width:${Math.max(0, (b.until - now) / b.len * 100)}%"></u></span>`).join('');
  if ($('buffs').innerHTML !== bh) $('buffs').innerHTML = bh;
  const hm = E.maxHeatMult(S);
  $('heatBox').classList.toggle('show', heat > 0.02);
  $('heatBox').classList.toggle('max', heat > 0.999);
  $('heatBox').style.setProperty('--h', heat);
  $('heatTxt').textContent = heat > 0.999 ? `SUPERHEATED ×${hm.toFixed(1)}` : `Heat ×${(1 + heat * (hm - 1)).toFixed(2)}`;
  const nu = E.availableUps(S).filter(u => u.cost <= S.dust).length;
  $('bUps').textContent = nu || '';
  const pd = E.pendingDM(S);
  $('bNova').textContent = pd >= 1 ? '+' + num(pd, 0) : '';
  $('bTro').textContent = S.achs.length;
}

// ------------------------------------------------------------------ saving / loading
// Saves go through the shared account (Firestore when signed in with Google, this browser
// otherwise). We save every 20 s, after purchases, and when the tab is hidden or closed.
function save(force) {
  dirty = false;
  if (!loaded) return;
  S.last = Date.now();
  const data = E.toSave(S);
  Account.update(d => { d.clicker = data; });
  if (force) Account.saveNow();
}
addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
addEventListener('pagehide', () => save(true));
addEventListener('resize', () => sky.resize());

function load() {
  const raw = Account.data.clicker;
  const r = E.loadSave(raw);
  S = r.S; buffs = []; heat = 0;
  uid = Account.user?.uid || null;
  loaded = true;
  setSoundUI();
  if (S.stats.clicks > 0) $('tip').classList.add('gone');
  checkAch(true); // old saves: grant what they already earned without a pile of popups
  lastStage = E.stage(S).name;
  const away = (Date.now() - (raw?.last || Date.now())) / 1000;
  if (!r.migrated && away > 60) {
    const o = E.offlineEarn(S, away);
    if (o.amount > 0) {
      E.gain(S, o.amount); S.stats.offline = (S.stats.offline || 0) + away;
      modal(`<div class="sf-away"><h3>Welcome back</h3>
        <p>You were away for <b>${dur(away)}</b>${away > o.sec ? `. Your star works for up to ${dur(o.sec)} while you're gone` : ''}.</p>
        <div class="big">+${num(o.amount)}</div><p class="dim">stardust made while you were away, at ${E.offlineRate(S) * 100}% speed</p>
        <button class="btn primary" data-close>Collect</button></div>`);
    }
  }
  if (r.migrated) {
    modal(`<div class="sf-away"><h3>Starforge has been rebuilt</h3>
      <p>New buildings, upgrades, comets, heat combos, perks and 100+ trophies. The old buildings are gone, so this run starts fresh, but you keep what matters:</p>
      <ul><li><b>${num(r.dm, 0)} Dark Matter</b>${r.oldDark ? ` (old Dark Matter gave 10% each and new gives 3%, so you got at least 3× as many)` : ''}</li><li>Your lifetime stardust, supernova count and clicks</li></ul>
      <p class="dim">Spend Dark Matter on perks in the Supernova tab.</p>
      <button class="btn primary" data-close>Let's go</button></div>`);
    save(true);
  }
  sig = ''; renderPanel();
}
Account.ready.then(() => {
  load();
  sky.resize();
  requestAnimationFrame(t => { lastFrame = t; requestAnimationFrame(frame); });
  // Signing in (or switching account) loads that account's star instead of writing this one
  // over it. On the very first Google sign-in the account copies guest data across, so a guest's
  // star comes along.
  Account.onChange(a => {
    const nu = a.user?.uid || null;
    if (loaded && nu !== uid) { load(); toast('Loaded your star for this account'); }
  });
});

// for testing from the console
window.__sf = { get S() { return S; }, E, sky, gain: n => E.gain(S, n), comet: () => { nextCometAt = 0; }, setHeat: h => { heat = h; lastClickAt = performance.now(); }, save: () => save(true) };
