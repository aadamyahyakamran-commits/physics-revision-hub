import { guardZoom } from '../../core/input.js';
import { mountHeader, esc, toast, coinToast, fmt } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import './style.css';
guardZoom();

mountHeader({ crumb: 'Starforge', home: '../index.html' });
document.title = 'Starforge · Physics Revision Hub';

// ---------------- data
const GENS = [
  { id: 'collector', name: 'Solar Collector', base: 15, rate: 0.2, icon: '◐', blurb: 'Panels that drink starlight.' },
  { id: 'miner', name: 'Orbital Miner', base: 120, rate: 1.4, icon: '⛏', blurb: 'Chews asteroids for stardust.' },
  { id: 'comet', name: 'Comet Harvester', base: 1300, rate: 9, icon: '☄', blurb: 'Nets passing comets.' },
  { id: 'swarm', name: 'Dyson Swarm', base: 14000, rate: 55, icon: '✺', blurb: 'A million mirrors around the star.' },
  { id: 'forge', name: 'Planet Forge', base: 160000, rate: 340, icon: '◉', blurb: 'Melts planets down. Ethically questionable.' },
  { id: 'nebula', name: 'Nebula Refinery', base: 2.1e6, rate: 2100, icon: '☁', blurb: 'Distils gas clouds into pure dust.' },
  { id: 'gate', name: 'Wormhole Gate', base: 3.2e7, rate: 14000, icon: '◎', blurb: 'Imports stardust from other universes.' },
  { id: 'engine', name: 'Galaxy Engine', base: 5e8, rate: 98000, icon: '✸', blurb: 'Turns entire galaxies into a crank handle.' },
  { id: 'singularity', name: 'Tame Singularity', base: 8e9, rate: 720000, icon: '●', blurb: 'A pet black hole. Feed it daily.' },
];
const GCOL = ['#c6ff2e', '#36dcff', '#ffc531', '#ff3d7f', '#b18cff', '#7fffd4', '#ff8a4c', '#ffffff', '#9b7bff'];
const UPGRADES = [];
for (const g of GENS) for (const [n, mult] of [[10, 2], [25, 2], [50, 3], [100, 4], [200, 5]]) UPGRADES.push({ id: `${g.id}_${n}`, name: `${g.name} ${['II', 'III', 'IV', 'V', 'VI'][[10, 25, 50, 100, 200].indexOf(n)]}`, desc: `${g.name}s are ×${mult} as efficient`, cost: g.base * n * 6, req: s => (s.owned[g.id] || 0) >= n, gen: g.id, mult });
for (const [i, c] of [[1, 100], [2, 1500], [3, 25000], [4, 4e5], [5, 8e6], [6, 2e8], [7, 6e9]]) UPGRADES.push({ id: 'click' + i, name: ['Steady Hands', 'Plasma Gloves', 'Fusion Tap', 'Stellar Fist', 'Quasar Finger', 'Big Bang Button', 'Finger of God'][i - 1], desc: 'Clicking is twice as strong and gains 1% of your dust per second', cost: c, req: s => s.total >= c / 4, click: 2 });
UPGRADES.sort((a, b) => a.cost - b.cost);

const TIERS = [
  { at: 0, name: 'Dying Ember', c1: '#ff6a3d', c2: '#7a1a0a', size: 0.55 },
  { at: 1e3, name: 'Red Dwarf', c1: '#ff8a4c', c2: '#a8270e', size: 0.62 },
  { at: 1e5, name: 'Yellow Star', c1: '#ffe27a', c2: '#ff9a1f', size: 0.7 },
  { at: 1e7, name: 'Blue Giant', c1: '#bfe8ff', c2: '#3d7bff', size: 0.8 },
  { at: 1e9, name: 'Hypergiant', c1: '#f3d9ff', c2: '#9b3dff', size: 0.9 },
  { at: 1e11, name: 'Quasar', c1: '#ffffff', c2: '#ff3df2', size: 0.95 },
];
const MILESTONES = [1e3, 1e5, 1e7, 1e9, 1e11, 1e13, 1e15];

const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function num(n) {
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
  const e = Math.min(SUF.length - 1, Math.floor(Math.log10(n) / 3));
  return (n / 10 ** (e * 3)).toFixed(n / 10 ** (e * 3) < 100 ? 2 : 1) + SUF[e];
}

// line icons (stroke uses currentColor)
const ICON = {
  collector: '<rect x="3" y="9" width="8" height="6" rx="1"/><rect x="13" y="9" width="8" height="6" rx="1"/><path d="M11 12h2M7 9V5M17 9V5M12 15v5"/>',
  miner: '<path d="M4 20 14 10M14 10l3-3 3 3-3 3z"/><circle cx="6" cy="6" r="2.5"/><path d="M9 4l2 1M4 9l1 2"/>',
  comet: '<circle cx="16" cy="8" r="3.5"/><path d="M13.5 10.5 4 20M12 8 5 15M16 11.5 9 19"/>',
  swarm: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  forge: '<circle cx="12" cy="13" r="6"/><path d="M6 13h12M12 7c-2 2-2 10 0 12M12 7c2 2 2 10 0 12M9 3l3 2 3-2"/>',
  nebula: '<path d="M5 15c-2-4 2-8 6-6 1-3 7-3 7 1 3 0 4 5 0 6-2 3-8 3-9 0-2 1-4 0-4-1z"/><circle cx="12" cy="13" r="1.3"/>',
  gate: '<ellipse cx="12" cy="12" rx="8" ry="8"/><ellipse cx="12" cy="12" rx="4.5" ry="8"/><ellipse cx="12" cy="12" rx="1.5" ry="8"/>',
  engine: '<circle cx="12" cy="12" r="2"/><path d="M12 4c5 0 8 3 8 8M12 20c-5 0-8-3-8-8M4 12c0-4 3-6 6-7M20 12c0 4-3 6-6 7"/>',
  singularity: '<circle cx="12" cy="12" r="3.5" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-20 12 12)"/>',
  click: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 15a1.5 1.5 0 0 1 2.4-1.8L9 15"/>',
};
const icon = id => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[id] || ICON.collector}</svg>`;

// ---------------- state
function fresh(prev) {
  return { dust: 0, total: 0, allTime: prev?.allTime || 0, clicks: 0, owned: {}, ups: [], dark: prev?.dark || 0, supernovas: prev?.supernovas || 0, milestones: prev?.milestones || [], last: Date.now() };
}
let S = fresh();
let buyMode = 1;
let frenzy = { prod: 1, click: 1, until: 0, label: '' };

const genMult = id => UPGRADES.filter(u => u.gen === id && S.ups.includes(u.id)).reduce((m, u) => m * u.mult, 1);
const darkMult = () => 1 + S.dark * 0.1;
function dps() {
  let t = 0;
  for (const g of GENS) t += (S.owned[g.id] || 0) * g.rate * genMult(g.id);
  return t * darkMult() * (performance.now() < frenzy.until ? frenzy.prod : 1);
}
function clickPower() {
  const n = UPGRADES.filter(u => u.click && S.ups.includes(u.id)).length;
  return (1 * 2 ** n + dps() * 0.01 * n) * darkMult() * (performance.now() < frenzy.until ? frenzy.click : 1);
}
const cost = (g, k = 0) => Math.ceil(g.base * 1.15 ** ((S.owned[g.id] || 0) + k));
function bulkCost(g, n) { let c = 0; for (let k = 0; k < n; k++) c += cost(g, k); return c; }
function maxBuy(g) { let n = 0, c = 0; while (n < 1000) { const nc = cost(g, n); if (c + nc > S.dust) break; c += nc; n++; } return n; }
const darkGain = () => Math.floor(Math.sqrt(S.total / 1e9) * 3);

function gain(n) { S.dust += n; S.total += n; S.allTime += n; checkMilestones(); }
function checkMilestones() {
  for (const m of MILESTONES) {
    if (S.allTime >= m && !S.milestones.includes(m)) {
      S.milestones.push(m);
      const coins = 20 + MILESTONES.indexOf(m) * 25;
      Account.addCoins(coins); coinToast(coins, `${num(m)} stardust`);
    }
  }
}

// ---------------- layout
document.body.insertAdjacentHTML('beforeend', `
<main class="sf">
  <section class="sky">
    <canvas id="cv"></canvas>
    <div class="counter"><b id="dust">0</b><span>stardust</span><em id="dps">0 per second</em></div>
    <div class="tier" id="tier"></div>
    <div class="tapkey">Click the star, or press <kbd>Space</kbd></div>
    <div class="buff" id="buff"></div>
    <button class="comet" id="comet" aria-label="Catch the comet">☄</button>
  </section>
  <aside class="shop">
    <div class="tabs"><button data-t="gens" class="on">Build</button><button data-t="ups">Upgrades <i id="upc"></i></button><button data-t="nova">Supernova</button></div>
    <div class="buy" id="buyRow"><span>Buy</span>${[1, 10, 100, 'max'].map(b => `<button data-b="${b}" class="${b === 1 ? 'on' : ''}">${b === 'max' ? 'Max' : '×' + b}</button>`).join('')}</div>
    <div class="list" id="list"></div>
  </aside>
</main>`);
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let tab = 'gens';
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); document.getElementById('buyRow').style.display = tab === 'gens' ? '' : 'none'; renderShop(true); });
document.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { buyMode = b.dataset.b === 'max' ? 'max' : +b.dataset.b; document.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', x === b)); renderShop(true); });

// ---------------- shop
let shopSig = '';
function renderShop(force) {
  const list = document.getElementById('list');
  const avail = UPGRADES.filter(u => !S.ups.includes(u.id) && u.req(S));
  document.getElementById('upc').textContent = avail.filter(u => u.cost <= S.dust).length || '';
  if (tab === 'gens') {
    const rows = GENS.map((g, i) => {
      const unlocked = i === 0 || (S.owned[GENS[i - 1].id] || 0) > 0 || S.total >= g.base * 0.5;
      const n = buyMode === 'max' ? Math.max(1, maxBuy(g)) : buyMode;
      const c = bulkCost(g, n);
      const each = g.rate * genMult(g.id) * darkMult();
      return { g, unlocked, n, c, each, can: S.dust >= c };
    });
    const sig = rows.map(r => `${r.unlocked}${r.can}${r.n}${S.owned[r.g.id] || 0}`).join('|');
    if (!force && sig === shopSig) { rows.forEach(r => { const el = list.querySelector(`[data-g="${r.g.id}"] .cst`); if (el) el.textContent = num(r.c); }); return; }
    shopSig = sig;
    list.innerHTML = rows.map(({ g, unlocked, n, c, each, can }) => unlocked ? `
      <button class="gen ${can ? '' : 'no'}" data-g="${g.id}">
        <span class="ic" style="color:${GCOL[GENS.indexOf(g)]}">${icon(g.id)}</span>
        <span class="tx"><b>${g.name}</b><span>${g.blurb}</span><span class="pr">+${num(each)}/s each · ${num(each * (S.owned[g.id] || 0))}/s total</span></span>
        <span class="rt"><span class="own">${S.owned[g.id] || 0}</span><span class="cst">${num(c)}</span><span class="qty">×${n}</span></span>
      </button>` : `<div class="gen locked"><span class="ic">?</span><span class="tx"><b>???</b><span>Keep building to discover</span></span></div>`).join('');
    list.querySelectorAll('[data-g]').forEach(b => b.onclick = () => buyGen(GENS.find(g => g.id === b.dataset.g)));
  } else if (tab === 'ups') {
    const sig = 'u' + avail.map(u => u.id + (u.cost <= S.dust)).join();
    if (!force && sig === shopSig) return;
    shopSig = sig;
    list.innerHTML = avail.length ? avail.slice(0, 30).map(u => `<button class="gen ${u.cost <= S.dust ? '' : 'no'}" data-u="${u.id}"><span class="ic" style="color:${u.click ? '#ffc531' : GCOL[GENS.findIndex(g => g.id === u.gen)]}">${icon(u.click ? 'click' : u.gen)}</span><span class="tx"><b>${u.name}</b><span>${u.desc}</span></span><span class="rt"><span class="cst">${num(u.cost)}</span></span></button>`).join('') : '<p class="empty">No upgrades right now. Buy more buildings to unlock them.</p>';
    list.querySelectorAll('[data-u]').forEach(b => b.onclick = () => buyUp(UPGRADES.find(u => u.id === b.dataset.u)));
  } else {
    const g = darkGain();
    const sig = 'n' + g + S.dark;
    if (!force && sig === shopSig) return;
    shopSig = sig;
    list.innerHTML = `<div class="nova"><div class="orb"></div><h3>Go supernova</h3>
      <p>Blow up your star. You lose your stardust, buildings and upgrades, but keep <b>Dark Matter</b>. Each point of Dark Matter makes everything 10% stronger forever.</p>
      <div class="dm"><span>Dark Matter now</span><b>${S.dark}</b><span>(+${S.dark * 10}% production)</span></div>
      <div class="dm"><span>You'd gain</span><b style="color:var(--gold)">+${g}</b><span>${g ? '' : `(need ${num(1e9)} stardust this run)`}</span></div>
      <button class="btn primary" id="boom" ${g ? '' : 'disabled'} style="width:100%">SUPERNOVA</button>
      <p class="small">Each supernova also pays 150 coins into your hub wallet. Supernovas so far: ${S.supernovas}</p></div>`;
    list.querySelector('#boom')?.addEventListener('click', supernova);
  }
}
function buyGen(g) {
  const n = buyMode === 'max' ? maxBuy(g) : buyMode;
  if (!n) return;
  const c = bulkCost(g, n);
  if (S.dust < c) return;
  S.dust -= c; S.owned[g.id] = (S.owned[g.id] || 0) + n;
  burst(W / 2, H / 2, 18, '#ffd36b');
  renderShop(true); save();
}
function buyUp(u) {
  if (S.dust < u.cost) return;
  S.dust -= u.cost; S.ups.push(u.id);
  toast(`${u.name} unlocked`);
  renderShop(true); save();
}
function supernova() {
  const g = darkGain();
  if (!g) return;
  novaFlash = 1;
  const keep = S;
  S = fresh(keep);
  S.dark = keep.dark + g; S.supernovas = keep.supernovas + 1;
  Account.addCoins(150); coinToast(150, 'supernova');
  toast(`Supernova! +${g} Dark Matter`);
  renderShop(true); save(true);
}

// ---------------- star canvas
let W = 0, H = 0, dpr = 1;
function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
addEventListener('resize', resize);
const parts = [], floats = [], orbiters = [];
let pulse = 0, novaFlash = 0;
const ripples = [];
const stars = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.6 + 0.2, t: Math.random() * 6 }));
function burst(x, y, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 1 + Math.random() * 5; parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, col }); } }
function tier() { let t = TIERS[0]; for (const x of TIERS) if (S.total >= x.at) t = x; return t; }
// Space / Enter tap the star too (handy on a trackpad), one tap per key press
addEventListener('keydown', e => {
  if (e.repeat || !['Space', 'Enter', 'NumpadEnter'].includes(e.code) || e.target.closest?.('input,textarea,button')) return;
  e.preventDefault();
  const r = cv.getBoundingClientRect(), a = Math.random() * 6.28, d = Math.random() * Math.min(W, H) * 0.12;
  cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + W / 2 + Math.cos(a) * d, clientY: r.top + H / 2 + Math.sin(a) * d, bubbles: true }));
});
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const R = Math.min(W, H) * 0.24 * tier().size * (1 + pulse * 0.05);
  if (Math.hypot(x - W / 2, y - H / 2) > R * 1.25) return;
  const v = clickPower();
  gain(v); S.clicks++;
  pulse = 1;
  burst(x, y, 10, tier().c1);
  ripples.push({ x: W / 2, y: H / 2, t: 0 });
  floats.push({ x, y, t: 0, txt: '+' + num(v) });
});
function draw(now) {
  const t = now / 1000;
  ctx.clearRect(0, 0, W, H);
  // background stars
  for (const s of stars) { ctx.globalAlpha = 0.4 + Math.sin(t * 2 + s.t) * 0.3; ctx.fillStyle = '#fff'; ctx.fillRect(s.x * W, s.y * H, s.s, s.s); }
  ctx.globalAlpha = 1;
  const T = tier();
  const cx = W / 2, cy = H / 2;
  pulse *= 0.86;
  const R = Math.min(W, H) * 0.24 * T.size * (1 + pulse * 0.05 + Math.sin(t * 1.5) * 0.01);
  // orbiting buildings (visual)
  const total = GENS.reduce((a, g) => a + Math.min(12, S.owned[g.id] || 0), 0);
  let k = 0;
  GENS.forEach((g, gi) => {
    const n = Math.min(12, S.owned[g.id] || 0);
    for (let i = 0; i < n; i++, k++) {
      const orbit = R * (1.45 + gi * 0.16), sp = 0.4 / (1 + gi * 0.3), a = t * sp + i / n * 6.283 + gi;
      const x = cx + Math.cos(a) * orbit, y = cy + Math.sin(a) * orbit * 0.42;
      ctx.fillStyle = ['#c6ff2e', '#36dcff', '#ffc531', '#ff3d7f', '#b18cff', '#7fffd4', '#ff8a4c', '#ffffff', '#9b7bff'][gi];
      ctx.globalAlpha = y < cy ? 0.55 : 1;
      ctx.beginPath(); ctx.arc(x, y, 2.5 + gi * 0.35, 0, 7); ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
  // orbit guides
  GENS.forEach((g, gi) => { if (!(S.owned[g.id] > 0)) return; const orbit = R * (1.45 + gi * 0.16); ctx.strokeStyle = '#ffffff10'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, orbit, orbit * 0.42, 0, 0, 7); ctx.stroke(); });
  // click ripples
  for (let i = ripples.length - 1; i >= 0; i--) { const rp = ripples[i]; rp.t += 0.03; if (rp.t >= 1) { ripples.splice(i, 1); continue; } ctx.strokeStyle = T.c1; ctx.globalAlpha = (1 - rp.t) * 0.6; ctx.lineWidth = 3 * (1 - rp.t) + 0.5; ctx.beginPath(); ctx.arc(cx, cy, R * (1 + rp.t * 0.9), 0, 7); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // solar flares
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const a = t * 0.15 + i * 1.256, len = R * (0.25 + 0.2 * Math.sin(t * 1.3 + i * 2)), sx = cx + Math.cos(a) * R * 0.98, sy = cy + Math.sin(a) * R * 0.98;
    ctx.strokeStyle = T.c1 + '66'; ctx.lineWidth = R * 0.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cx + Math.cos(a + 0.18) * (R + len * 1.6), cy + Math.sin(a + 0.18) * (R + len * 1.6), cx + Math.cos(a + 0.36) * R * 0.98, cy + Math.sin(a + 0.36) * R * 0.98); ctx.stroke();
  }
  ctx.restore();
  // corona
  for (let i = 3; i >= 1; i--) {
    const g = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * (1.4 + i * 0.5));
    g.addColorStop(0, T.c1 + '55'); g.addColorStop(1, T.c1 + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * (1.4 + i * 0.5), 0, 7); ctx.fill();
  }
  // rays
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.05);
  for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); ctx.fillStyle = T.c1 + '18'; ctx.beginPath(); ctx.moveTo(0, -R * 0.2); ctx.lineTo(R * 2.4, -R * 0.06); ctx.lineTo(R * 2.4, R * 0.06); ctx.lineTo(0, R * 0.2); ctx.fill(); }
  ctx.restore();
  // body
  const bg = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
  bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.25, T.c1); bg.addColorStop(1, T.c2);
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
  // surface swirls
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
  for (let i = 0; i < 7; i++) { ctx.strokeStyle = '#ffffff22'; ctx.lineWidth = R * 0.08; ctx.beginPath(); ctx.arc(cx + Math.sin(t * 0.3 + i) * R * 0.3, cy + Math.cos(t * 0.25 + i * 2) * R * 0.3, R * (0.3 + i * 0.1), t * 0.2 + i, t * 0.2 + i + 1.4); ctx.stroke(); }
  ctx.restore();
  // particles + floating numbers
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy *= 0.96; p.life -= 0.025; if (p.life <= 0) { parts.splice(i, 1); continue; } ctx.globalAlpha = p.life; ctx.fillStyle = p.col; ctx.fillRect(p.x, p.y, 3, 3); }
  ctx.globalAlpha = 1;
  ctx.font = '700 22px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += 0.016; if (f.t > 1) { floats.splice(i, 1); continue; } ctx.globalAlpha = 1 - f.t; ctx.fillStyle = '#fff'; ctx.fillText(f.txt, f.x, f.y - f.t * 70); }
  ctx.globalAlpha = 1;
  if (novaFlash > 0) { ctx.fillStyle = `rgba(255,255,255,${novaFlash})`; ctx.fillRect(0, 0, W, H); novaFlash -= 0.01; }
}

// ---------------- comets (golden events)
const cometEl = document.getElementById('comet');
let cometAt = performance.now() + 40000 + Math.random() * 40000, cometLive = 0;
function spawnComet() {
  cometLive = performance.now() + 9000;
  cometEl.style.left = (10 + Math.random() * 70) + '%';
  cometEl.style.top = (10 + Math.random() * 60) + '%';
  cometEl.classList.add('on');
}
cometEl.onclick = () => {
  cometEl.classList.remove('on'); cometLive = 0;
  const r = Math.random();
  if (r < 0.45) { frenzy = { prod: 7, click: 1, until: performance.now() + 30000, label: 'Comet rush: ×7 production' }; }
  else if (r < 0.75) { frenzy = { prod: 1, click: 77, until: performance.now() + 12000, label: 'Click storm: ×77 clicks' }; }
  else { const lump = Math.max(dps() * 600, clickPower() * 50); gain(lump); toast(`Comet cargo: +${num(lump)} stardust`); }
  if (frenzy.until > performance.now()) toast(frenzy.label);
  burst(W / 2, H / 2, 60, '#ffc531');
};

// ---------------- loop & saving
let lastT = performance.now(), saveT = 0, uiT = 0;
function save(now) { S.last = Date.now(); Account.update(d => { d.clicker = JSON.parse(JSON.stringify(S)); }); }
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(1, (now - lastT) / 1000); lastT = now;
  gain(dps() * dt);
  draw(now);
  uiT -= dt;
  if (uiT <= 0) {
    uiT = 0.1;
    document.getElementById('dust').textContent = num(S.dust);
    document.getElementById('dps').textContent = `${num(dps())} per second · click ${num(clickPower())}`;
    const T = tier(), nextT = TIERS[TIERS.indexOf(T) + 1];
    document.getElementById('tier').innerHTML = `<b>${T.name}</b>${nextT ? `<span>${num(S.total)} / ${num(nextT.at)} to ${nextT.name}</span><i style="width:${Math.min(100, S.total / nextT.at * 100)}%"></i>` : '<span>Final form</span>'}`;
    const bf = document.getElementById('buff');
    bf.textContent = now < frenzy.until ? `${frenzy.label} · ${Math.ceil((frenzy.until - now) / 1000)}s` : '';
    bf.style.display = now < frenzy.until ? '' : 'none';
    renderShop(false);
  }
  if (!cometLive && now > cometAt) spawnComet();
  if (cometLive && now > cometLive) { cometEl.classList.remove('on'); cometLive = 0; cometAt = now + 60000 + Math.random() * 60000; }
  if (cometLive === 0 && cometAt < now) cometAt = now + 60000 + Math.random() * 60000;
  saveT += dt;
  if (saveT > 5) { saveT = 0; save(); }
}

Account.ready.then(() => {
  const saved = Account.data.clicker;
  if (saved) {
    S = { ...fresh(), ...saved };
    const away = Math.min(8 * 3600, (Date.now() - (saved.last || Date.now())) / 1000);
    if (away > 60) {
      const earned = dps() * away * 0.5;
      if (earned > 0) { gain(earned); setTimeout(() => toast(`While you were away: +${num(earned)} stardust`), 600); }
    }
  }
  resize(); renderShop(true);
  requestAnimationFrame(loop);
});
addEventListener('beforeunload', () => save());
window.__sf = { get S() { return S; }, gain, buyGen, GENS, spawnComet };
