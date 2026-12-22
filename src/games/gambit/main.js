import { guardZoom } from '../../core/input.js';
import { Chess } from 'chess.js';
import { mountHeader, esc, toast, coinToast, modal, fmt } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { Engine } from './engine.js';
import { classify, KINDS, ORDER, badgeSVG, scoreToCp } from './classify.js';
import { playFX, sfx } from './fx.js';
import { playWalkout } from './walkout.js';
import { startMove } from './moveanim.js';
import { playGreatScene } from './greatscene.js';
import { playMate } from './matescene.js';
const brilliant3d = () => import('./brilliant3d.js');
import { BOTS, QUIPS, pick, botAvatar, botLine, titleFor } from './bots.js';
import './style.css';
guardZoom();

mountHeader({ crumb: 'Logic', home: '../index.html' });
document.title = 'Logic · Physics Revision Hub';

const PIECE = (c, t) => `../pieces/${c}${t.toUpperCase()}.svg`;
const FILES = 'abcdefgh';
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const FX_KINDS = new Set(['brilliant', 'great', 'best', 'blunder']);
const THEMES = [['green', 'Green'], ['wood', 'Wood'], ['ocean', 'Ocean'], ['purple', 'Grape'], ['ice', 'Ice'], ['coral', 'Coral']];
let theme = localStorage.getItem('gambit_theme') || 'green';
function applyTheme() { THEMES.forEach(([t]) => app.classList.toggle('th-' + t, t === theme)); }
function nextTheme() { const i = THEMES.findIndex(([t]) => t === theme); theme = THEMES[(i + 1) % THEMES.length][0]; localStorage.setItem('gambit_theme', theme); applyTheme(); document.querySelectorAll('#thb').forEach(b => b.textContent = '🎨 ' + themeName()); }
const themeName = () => THEMES.find(([t]) => t === theme)?.[1] || 'Green';

// ---------------- state
const S = {
  game: new Chess(),
  nodes: [],          // [{fen}] then per ply {fen, san, uci, move, cls}
  view: 0,            // ply index being shown
  mode: 'menu',       // menu | bot | friend | puzzle
  pz: null,
  myColor: 'w',
  flipped: false,
  bot: BOTS.find(b => b.id === 'sable'),
  colorPick: 'w',
  selected: null,
  over: null,
  fxMode: localStorage.getItem('gambit_fx') || 'all',
  fxBusyUntil: 0,
  room: null,
  opp: null,          // {name, rating, photo}
  tc: { base: 300, inc: 0 },
  botTc: { base: 0, inc: 0 },
  clocks: null,
  tab: 'bots',
  hintSq: null,
  rated: true,
  premove: null,      // {from, to} queued while the bot thinks
  preSel: null,
};
// pieces used to pop in one by one on a slow connection: fetch all 12 up front
for (const c of 'wb') for (const t of 'pnbrqk') { const i = new Image(); i.src = PIECE(c, t); }

const analysisEngine = new Engine();
let botEngine = null;
const cache = new Map();
const analyse = fen => { if (!cache.has(fen)) cache.set(fen, analysisEngine.analyse(fen, { multipv: 2, movetime: 380 })); return cache.get(fen); };

// ---------------- layout
const app = document.createElement('div');
app.className = 'gm';
app.innerHTML = `
  <div class="left">
    <div class="pbar" id="pTop"></div>
    <div class="board-area">
      <div class="evalbar" id="evalbar"><div class="fill"></div><span>0.0</span></div>
      <div class="board-wrap" id="bwrap"><div class="board" id="board"></div><div class="pieces" id="pieces"></div></div>
    </div>
    <div class="pbar" id="pBot"></div>
  </div>
  <aside class="side" id="side"></aside>`;
document.body.appendChild(app);
const boardEl = app.querySelector('#board');
const piecesEl = app.querySelector('#pieces');
const wrapEl = app.querySelector('#bwrap');
const sideEl = app.querySelector('#side');
applyTheme();

// squares
const sqEls = {};
function buildSquares() {
  boardEl.innerHTML = '';
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const file = S.flipped ? 7 - f : f, rank = S.flipped ? r + 1 : 8 - r;
    const sq = FILES[file] + rank;
    const d = document.createElement('div');
    d.className = 'sq ' + ((file + rank) % 2 ? 'l' : 'd');
    d.dataset.sq = sq;
    d.setAttribute('role', 'button'); d.setAttribute('aria-label', sq);
    if (f === 0) d.innerHTML += `<span class="co r">${rank}</span>`;
    if (r === 7) d.innerHTML += `<span class="co f">${FILES[file]}</span>`;
    boardEl.appendChild(d);
    sqEls[sq] = d;
  }
}
const sqXY = sq => { const f = FILES.indexOf(sq[0]), r = +sq[1]; return S.flipped ? [7 - f, r - 1] : [f, 8 - r]; };
const xyTransform = ([x, y]) => `translate(${x * 100}%, ${y * 100}%)`;

// ---------------- render
let pieceEls = [];
// styl: optional {} - when given, the moving piece is left on its origin square for moveanim.js to
// fly, and a ghost of any captured piece is left on the board for it to knock away.
function renderPieces(fen, anim, styl) {
  const g = new Chess(fen);
  piecesEl.innerHTML = '';
  pieceEls = [];
  for (const row of g.board()) for (const p of row) {
    if (!p) continue;
    const el = document.createElement('div');
    el.className = 'pc';
    el.style.backgroundImage = `url(${PIECE(p.color, p.type)})`;
    el.dataset.sq = p.square;
    let from = null;
    if (anim) {
      if (p.square === anim.to) from = anim.from;
      if (anim.flags?.includes('k') || anim.flags?.includes('q')) {
        const rk = anim.color === 'w' ? '1' : '8';
        if (anim.flags.includes('k') && p.square === 'f' + rk) from = 'h' + rk;
        if (anim.flags.includes('q') && p.square === 'd' + rk) from = 'a' + rk;
      }
    }
    el.style.transform = xyTransform(sqXY(from || p.square));
    piecesEl.appendChild(el);
    pieceEls.push(el);
    if (from && styl && p.square === anim.to) { styl.el = el; styl.from = sqXY(from); styl.to = sqXY(p.square); }
    else if (from) requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('anim'); el.style.transform = xyTransform(sqXY(p.square)); }));
  }
  if (styl?.el && anim.captured) {
    const capSq = anim.flags.includes('e') ? anim.to[0] + anim.from[1] : anim.to;
    const gh = document.createElement('div');
    gh.className = 'pc ma-ghost';
    gh.style.backgroundImage = `url(${PIECE(anim.color === 'w' ? 'b' : 'w', anim.captured)})`;
    gh.__xy = sqXY(capSq);
    gh.style.transform = xyTransform(gh.__xy);
    piecesEl.insertBefore(gh, piecesEl.firstChild);
    styl.ghost = gh;
  }
}

function renderHighlights() {
  for (const el of Object.values(sqEls)) {
    el.classList.remove('last', 'sel', 'chk', 'hint', 'wrong', 'right');
    el.querySelectorAll('.dot,.ring').forEach(x => x.remove());
  }
  wrapEl.querySelectorAll('.badge-on').forEach(b => b.remove());
  const node = S.nodes[S.view];
  if (S.view > 0 && node.move) {
    sqEls[node.move.from].classList.add('last');
    sqEls[node.move.to].classList.add('last');
    if (node.cls) {
      const b = document.createElement('div');
      b.className = 'badge-on';
      b.style.left = sqXY(node.move.to)[0] * 12.5 + '%';
      b.style.top = sqXY(node.move.to)[1] * 12.5 + '%';
      b.innerHTML = badgeSVG(node.cls.kind, 40);
      wrapEl.appendChild(b);
    }
  }
  const g = new Chess(node.fen);
  if (g.inCheck()) {
    for (const row of g.board()) for (const p of row) if (p && p.type === 'k' && p.color === g.turn()) sqEls[p.square].classList.add('chk');
  }
  if (S.selected && S.view === S.nodes.length - 1) {
    sqEls[S.selected].classList.add('sel');
    for (const m of S.game.moves({ square: S.selected, verbose: true })) {
      const d = document.createElement('div');
      d.className = m.captured ? 'ring' : 'dot';
      sqEls[m.to].appendChild(d);
    }
  }
  if (S.hintSq) S.hintSq.forEach(s => sqEls[s]?.classList.add('hint'));
  for (const el of Object.values(sqEls)) el.classList.remove('pre', 'presel');
  if (S.premove) { sqEls[S.premove.from]?.classList.add('pre'); sqEls[S.premove.to]?.classList.add('pre'); }
  if (S.preSel) sqEls[S.preSel]?.classList.add('presel');
  drawArrow();
}

// green arrow showing the better move whenever you look at an inaccuracy, mistake, miss or blunder
function drawArrow() {
  wrapEl.querySelector('.arrows')?.remove();
  const node = S.nodes[S.view];
  if (!node?.cls || node.animating || !['inaccuracy', 'mistake', 'miss', 'blunder'].includes(node.cls.kind) || !node.cls.bestUci) return;
  const [fx, fy] = sqXY(node.cls.bestUci.slice(0, 2)), [tx, ty] = sqXY(node.cls.bestUci.slice(2, 4));
  const a = [fx + .5, fy + .5], b = [tx + .5, ty + .5];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const end = [b[0] - ux * .32, b[1] - uy * .32];
  const svg = `<svg class="arrows" viewBox="0 0 8 8"><defs><marker id="ah" markerWidth="3.2" markerHeight="3.2" refX="1.2" refY="1.6" orient="auto"><path d="M0,0 L3.2,1.6 L0,3.2z" fill="#81b64c"/></marker></defs>
    <line x1="${a[0] + ux * .2}" y1="${a[1] + uy * .2}" x2="${end[0]}" y2="${end[1]}" stroke="#81b64c" stroke-width=".2" stroke-linecap="round" marker-end="url(#ah)" opacity=".88"/></svg>`;
  wrapEl.insertAdjacentHTML('beforeend', svg);
}

function renderBoard(anim, styl) {
  renderPieces(S.nodes[S.view].fen, anim, styl);
  renderHighlights();
  renderEval();
}

async function renderEval() {
  const bar = app.querySelector('#evalbar');
  app.classList.toggle('pz', S.mode === 'puzzle');
  if (S.mode === 'puzzle') return; // would give the answer away
  bar.classList.toggle('flip', S.flipped);
  const node = S.nodes[S.view];
  const g = new Chess(node.fen);
  let whiteCp;
  if (g.isCheckmate()) whiteCp = g.turn() === 'w' ? -10000 : 10000;
  else if (g.isDraw() || g.isStalemate()) whiteCp = 0;
  else {
    const a = await analyse(node.fen);
    if (S.nodes[S.view] !== node) return;
    const cp = scoreToCp(a.lines[0]);
    whiteCp = g.turn() === 'w' ? cp : -cp;
    const l = a.lines[0];
    if (l?.mate != null) bar.querySelector('span').textContent = 'M' + Math.abs(l.mate);
  }
  const pct = Math.max(4, Math.min(96, 50 + 50 * (2 / (1 + Math.exp(-0.004 * whiteCp)) - 1)));
  bar.querySelector('.fill').style.height = pct + '%';
  const span = bar.querySelector('span');
  if (Math.abs(whiteCp) < 9000) span.textContent = (Math.abs(whiteCp) / 100).toFixed(1);
  else if (g.isCheckmate()) span.textContent = g.turn() === 'w' ? '0-1' : '1-0';
  bar.classList.toggle('blackadv', whiteCp < 0);
}

function material(fen) {
  const g = new Chess(fen);
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  let score = 0;
  for (const row of g.board()) for (const p of row) if (p && p.type !== 'k') { have[p.color][p.type]++; score += (p.color === 'w' ? 1 : -1) * VAL[p.type]; }
  const captured = c => { // pieces of colour c that were taken
    const out = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) for (let i = have[c][t]; i < start[t]; i++) out.push(t);
    return out;
  };
  return { score, takenW: captured('w'), takenB: captured('b') };
}

// ---------------- bot chat bubble
let bubbleTimer = null, lastBubble = 0;
function hideBubble() { clearTimeout(bubbleTimer); app.querySelector('.bubble')?.remove(); }
function say(text, force = false) {
  if (!text || S.mode !== 'bot') return;
  if (!force && performance.now() - lastBubble < 4000) return; // don't chatter every move
  lastBubble = performance.now();
  hideBubble();
  const bar = S.flipped !== (S.myColor === 'b') ? app.querySelector('#pBot') : app.querySelector('#pTop');
  const b = document.createElement('div');
  b.className = 'bubble'; b.textContent = text;
  bar.appendChild(b);
  bubbleTimer = setTimeout(() => b.classList.add('out'), 3200);
  setTimeout(() => b.remove(), 3700);
}
function botReact(node, mine) {
  const k = node.cls.kind;
  if (mine) {
    if (['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(k)) {
      // wait for the cutscene so the line lands after it
      const t = k === 'brilliant' || k === 'great' ? 2600 : 900;
      if (k === 'mistake' && Math.random() < .5) return;
      setTimeout(() => say(botLine(S.bot, 'you', k), k !== 'mistake'), t);
    }
  } else {
    let line = null;
    if (['brilliant', 'great', 'blunder'].includes(k)) line = botLine(S.bot, 'me', k);
    else if (node.san.includes('+') && Math.random() < .5) line = botLine(S.bot, 'me', 'check');
    else if (node.move.captured && 'qr'.includes(node.move.captured) && Math.random() < .7) line = botLine(S.bot, 'me', 'capture');
    if (line) setTimeout(() => say(line), 300);
  }
}

function fmtClock(s) {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), sec = s % 60;
  return s < 20 ? `${m}:${sec.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.floor(sec)).padStart(2, '0')}`;
}

function renderBars() {
  const me = Account.user;
  const meHTML = `<span class="uav">${me?.photo ? `<img src="${esc(me.photo)}" referrerpolicy="no-referrer">` : esc((me?.name || 'G')[0])}</span>
    <div class="who"><b>${esc(me?.name || 'Guest')}</b><span>${S.mode === 'friend' ? 'Friend game' : S.mode === 'puzzle' ? `Puzzles ${pzData().rating}` : `${Account.data.chess.rating} · ${titleFor(Account.data.chess.rating)}`}</span></div>`;
  let oppHTML;
  if (S.mode === 'friend' && S.opp) oppHTML = `<span class="uav" style="background:var(--cyan)">${S.opp.photo ? `<img src="${esc(S.opp.photo)}" referrerpolicy="no-referrer">` : esc((S.opp.name || '?')[0])}</span><div class="who"><b>${esc(S.opp.name)}</b><span>${esc(S.opp.rating ?? '')}</span></div>`;
  else if (S.mode === 'friend') oppHTML = `<span class="uav" style="background:#333;color:#aaa">?</span><div class="who"><b>Waiting for friend…</b><span>Share the room code</span></div>`;
  else if (S.mode === 'puzzle') oppHTML = `<span class="uav" style="background:#2a2f3f;color:#ffd166">♞</span><div class="who"><b>${S.pz?.p ? (S.pz.p.review ? 'Fix it' : THEME[S.pz.p.theme] || 'Puzzle') : 'Puzzle'}</b><span>${S.pz?.p ? (S.pz.p.review ? 'your game, replayed' : 'rated ' + S.pz.p.rating) : ''}</span></div>`;
  else oppHTML = `${botAvatar(S.bot)}<div class="who"><b>${esc(S.bot.name)}</b><span>${S.bot.rating}</span></div>`;
  const mat = material(S.nodes[S.view].fen);
  const caps = (color) => { // pieces this colour captured
    const list = color === 'w' ? mat.takenB : mat.takenW;
    const adv = color === 'w' ? mat.score : -mat.score;
    return `<span class="caps">${list.map(t => `<img src="${PIECE(color === 'w' ? 'b' : 'w', t)}">`).join('')}${adv > 0 ? `<em>+${adv}</em>` : ''}</span>`;
  };
  const oppColor = S.myColor === 'w' ? 'b' : 'w';
  const clock = c => S.clocks ? `<span class="clock ${!S.over && S.game.turn() === c ? 'on' : ''} ${S.clocks[c] < 20 ? 'low' : ''}" data-clock="${c}">${fmtClock(S.clocks[c])}</span>` : '';
  const think = S.mode === 'bot' && !S.over && S.game.turn() !== S.myColor ? '<span class="think">thinking…</span>' : '';
  const top = app.querySelector('#pTop'), bot = app.querySelector('#pBot');
  const topIsMe = S.flipped !== (S.myColor === 'b');
  const meRow = meHTML + caps(S.myColor) + clock(S.myColor);
  const oppRow = oppHTML + caps(oppColor) + (clock(oppColor) || think);
  top.innerHTML = topIsMe ? meRow : oppRow;
  bot.innerHTML = topIsMe ? oppRow : meRow;
}

// ---------------- side panel
function renderSide() {
  // re-rendering the panel briefly changes the page height, which made phones jump back to the top
  const y = window.scrollY;
  if (S.mode === 'menu') renderMenu(); else if (S.mode === 'puzzle') renderPuzzlePanel(); else renderGamePanel();
  if (window.scrollY !== y) window.scrollTo(0, y);
}

function renderMenu() {
  const beaten = new Set(Account.data.chess.beaten);
  sideEl.innerHTML = `
    <div class="hd"><h2>Play chess</h2><p>${Account.data.chess.rating} · ${titleFor(Account.data.chess.rating)}${(Account.data.chess.streak || 0) > 1 ? ` · <span class="streak">🔥 ${Account.data.chess.streak} win streak</span>` : ''}</p>
      <div class="tabs"><button data-tab="bots" class="${S.tab === 'bots' ? 'on' : ''}">Bots</button><button data-tab="puzzles" class="${S.tab === 'puzzles' ? 'on' : ''}">Puzzles</button><button data-tab="friend" class="${S.tab === 'friend' ? 'on' : ''}">Friend</button></div></div>
    <div class="bd">${S.tab === 'puzzles' ? `
      <div class="pzcard"><b>${pzData().rating}</b><span>puzzle rating</span></div>
      <p class="chat">Their move plays first, then you find the best reply. Mates and winning tactics, matched to your level.</p>
      <p class="chat">Solved ${pzData().solved}${pzData().streak > 1 ? ` · 🔥 ${pzData().streak} in a row` : ''} · Rush best ${pzData().rushBest || 0}</p>
      <button class="btn primary" id="pzGo" style="width:100%;margin-top:10px">Solve puzzles</button>
      <button class="btn" id="pzRush" style="width:100%;margin-top:8px">⚡ Puzzle Rush · 3 min, 3 strikes</button>` : S.tab === 'bots' ? `
      <div class="botlist">${BOTS.map(b => `
        <button class="bot ${b.id === S.bot.id ? 'on' : ''}" data-bot="${b.id}">${botAvatar(b, 42)}
          <span class="t"><b>${esc(b.name)} ${beaten.has(b.id) ? '<span class="won">★ beaten</span>' : ''}</b><span>${esc(b.blurb)}</span></span>
          <span class="rt">${b.rating}</span></button>`).join('')}</div>
      <div class="label">Clock</div>
      <div class="seg" id="btcSeg">${[[0, 0, 'Relaxed'], [600, 0, '10 min'], [300, 3, '5 | 3'], [180, 2, '3 | 2'], [60, 1, '1 | 1']].map(([b, i, l]) => `<button data-btc="${b},${i}" class="${S.botTc.base === b && S.botTc.inc === i ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="label">Play as</div>
      <div class="colors">${['w', 'r', 'b'].map(c => `<button data-col="${c}" class="${S.colorPick === c ? 'on' : ''}" aria-label="${c}">${c === 'r' ? '<img src="../pieces/wK.svg" style="clip-path:inset(0 50% 0 0)"><img src="../pieces/bK.svg" style="clip-path:inset(0 0 0 50%);margin-left:-30px">' : `<img src="../pieces/${c}K.svg">`}</button>`).join('')}</div>` : `
      <div class="label" style="margin-top:0">Create a room</div>
      <div class="seg" id="tcSeg">${[[60, 0, '1 min'], [180, 2, '3 | 2'], [300, 0, '5 min'], [600, 0, '10 min'], [0, 0, 'No clock']].map(([b, i, l]) => `<button data-tc="${b},${i}" class="${S.tc.base === b && S.tc.inc === i ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="label">You play</div>
      <div class="colors">${['w', 'r', 'b'].map(c => `<button data-col="${c}" class="${S.colorPick === c ? 'on' : ''}">${c === 'r' ? 'Random' : `<img src="../pieces/${c}K.svg">`}</button>`).join('')}</div>
      <button class="btn primary" id="host" style="width:100%;margin-top:10px">Create room</button>
      <div class="label">Or join a friend</div>
      <form id="joinF" style="display:flex;gap:8px"><input class="input" id="code" maxlength="5" placeholder="CODE" style="flex:1;text-transform:uppercase;letter-spacing:3px;font-weight:700"><button class="btn">Join</button></form>
      <p class="chat" style="margin-top:14px">Rooms connect your browsers directly. Friend games don't change your rating.</p>`}
    </div>
    ${S.tab === 'bots' ? `<div class="ft"><button class="btn primary" id="playBot">Play ${esc(S.bot.name)}</button><button class="btn ghost" id="thb" title="Board colours">🎨 ${themeName()}</button></div>` : ''}`;
  sideEl.querySelector('#thb')?.addEventListener('click', nextTheme);
  sideEl.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; renderSide(); });
  sideEl.querySelectorAll('[data-bot]').forEach(b => b.onclick = () => { S.bot = BOTS.find(x => x.id === b.dataset.bot); renderSide(); renderBars(); });
  sideEl.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { S.colorPick = b.dataset.col; renderSide(); });
  sideEl.querySelectorAll('[data-btc]').forEach(b => b.onclick = () => { const [x, y] = b.dataset.btc.split(',').map(Number); S.botTc = { base: x, inc: y }; renderSide(); });
  sideEl.querySelectorAll('[data-tc]').forEach(b => b.onclick = () => { const [x, y] = b.dataset.tc.split(',').map(Number); S.tc = { base: x, inc: y }; renderSide(); });
  sideEl.querySelector('#playBot')?.addEventListener('click', startBotGame);
  sideEl.querySelector('#host')?.addEventListener('click', hostFriend);
  sideEl.querySelector('#pzGo')?.addEventListener('click', () => startPuzzles(false));
  sideEl.querySelector('#pzRush')?.addEventListener('click', () => startPuzzles(true));
  sideEl.querySelector('#joinF')?.addEventListener('submit', e => { e.preventDefault(); joinFriend(sideEl.querySelector('#code').value); });
}

function moveListHTML() {
  let h = '';
  for (let i = 1; i < S.nodes.length; i += 2) {
    const a = S.nodes[i], b = S.nodes[i + 1];
    const cell = (n, idx) => n ? `<span class="m ${S.view === idx ? 'cur' : ''}" data-ply="${idx}">${n.cls ? badgeSVG(n.cls.kind, 17) : ''}${esc(n.san)}</span>` : '<span></span>';
    h += `<span class="n">${(i + 1) / 2}.</span>${cell(a, i)}${cell(b, i + 1)}`;
  }
  return h;
}

function lastInfoHTML() {
  const n = S.nodes[S.view];
  if (S.view === 0) return `<div class="lastinfo"><div><b>Game start</b><span>${S.mode === 'bot' ? esc(pick(QUIPS.start)) + ' — ' + esc(S.bot.name) : 'Good luck!'}</span></div></div>`;
  if (!n.cls) return `<div class="lastinfo"><div><b>${esc(n.san)}</b><span>Analysing…</span></div></div>`;
  const k = KINDS[n.cls.kind];
  let extra = '';
  if (!['best', 'brilliant', 'great', 'book'].includes(n.cls.kind) && n.cls.bestUci) {
    try { const g = new Chess(S.nodes[S.view - 1].fen); const m = g.move({ from: n.cls.bestUci.slice(0, 2), to: n.cls.bestUci.slice(2, 4), promotion: n.cls.bestUci[4] }); extra = ` · best was ${m.san}`; } catch {}
  }
  return `<div class="lastinfo">${badgeSVG(n.cls.kind, 30)}<div><b style="color:${k.color}">${esc(n.san)} is ${/^[aeiou]/i.test(k.label) ? 'an' : 'a'} ${k.label.toLowerCase()} move</b><span>${n.cls.forced ? 'Only legal move' : `Accuracy ${n.cls.acc.toFixed(0)}%${extra}`}</span></div></div>`;
}

function renderGamePanel() {
  const vsName = S.mode === 'bot' ? S.bot.name : (S.opp?.name || 'friend');
  const waiting = S.mode === 'friend' && !S.opp;
  sideEl.innerHTML = `
    <div class="hd"><h2>${S.over ? 'Game review' : `vs ${esc(vsName)}`}</h2><p>${S.mode === 'friend' ? `Room ${esc(S.room?.code || '')}${S.room?.isHost ? ' · you host' : ''}` : `${S.myColor === 'w' ? 'White' : 'Black'} · rated${S.clocks ? ` · ${S.tc.base / 60} | ${S.tc.inc}` : ''}`}</p></div>
    <div class="bd">
      ${waiting ? `<div class="label" style="margin-top:0">Room code</div><div class="code">${esc(S.room?.code || '…')}</div><p class="chat">Send this code to your friend. They open Gambit → Friend → Join.</p>` : ''}
      ${S.over ? reviewHTML() : ''}
      ${waiting ? '' : lastInfoHTML()}
      <div class="moves" id="moves">${moveListHTML()}</div>
    </div>
    <div class="ft">
      ${S.over ? `<button class="btn primary" id="again">${S.mode === 'bot' ? 'Rematch' : 'Rematch'}</button><button class="btn" id="menu">New game</button>`
      : `${S.mode === 'bot' ? `<button class="btn small" id="hint">Hint</button><button class="btn small" id="undo">Takeback</button>` : `<button class="btn small" id="draw" ${waiting ? 'disabled' : ''}>Offer draw</button>`}
         <button class="btn small danger" id="resign" ${waiting ? 'disabled' : ''}>Resign</button>`}
      <button class="btn small ghost" id="flip" title="Flip board">⇅ Flip</button>
      <button class="btn small ghost" id="fxb" title="Move animations">FX: ${S.fxMode}</button>
      <button class="btn small ghost" id="thb" title="Board colours">🎨 ${themeName()}</button>
    </div>`;
  sideEl.querySelector('#thb').onclick = nextTheme;
  sideEl.querySelectorAll('[data-ply]').forEach(m => m.onclick = () => goto(+m.dataset.ply));
  sideEl.querySelectorAll('[data-retry]').forEach(m => m.onclick = () => startRetry(+m.dataset.retry));
  const mv = sideEl.querySelector('#moves'); const cur = mv.querySelector('.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' }); else mv.parentElement.scrollTop = 1e6;
  sideEl.querySelector('#flip').onclick = () => { S.flipped = !S.flipped; buildSquares(); renderBoard(); renderBars(); };
  sideEl.querySelector('#fxb').onclick = () => { S.fxMode = { all: 'mine', mine: 'off', off: 'all' }[S.fxMode]; localStorage.setItem('gambit_fx', S.fxMode); renderSide(); };
  sideEl.querySelector('#resign')?.addEventListener('click', () => {
    const m = modal(`<h3>Resign?</h3><p style="color:var(--dim)">This counts as a loss.</p><div style="display:flex;gap:8px"><button class="btn danger" id="y">Resign</button><button class="btn" data-close>Keep playing</button></div>`);
    m.el.querySelector('#y').onclick = () => { m.close(); if (S.mode === 'friend') S.room?.send({ t: 'resign' }); endGame(S.myColor === 'w' ? 'b' : 'w', 'resignation'); };
  });
  sideEl.querySelector('#undo')?.addEventListener('click', takeback);
  sideEl.querySelector('#hint')?.addEventListener('click', hint);
  sideEl.querySelector('#draw')?.addEventListener('click', () => { S.room?.send({ t: 'draw-offer' }); toast('Draw offered'); });
  sideEl.querySelector('#again')?.addEventListener('click', () => S.mode === 'bot' ? startBotGame() : S.room?.isHost ? friendStart(true) : (S.room?.send({ t: 'rematch' }), toast('Rematch requested')));
  sideEl.querySelector('#menu')?.addEventListener('click', toMenu);
}

function reviewHTML() {
  const stats = { w: {}, b: {} }, acc = { w: [], b: [] };
  for (let i = 1; i < S.nodes.length; i++) {
    const n = S.nodes[i]; if (!n.cls) continue;
    stats[n.move.color][n.cls.kind] = (stats[n.move.color][n.cls.kind] || 0) + 1;
    if (n.cls.kind !== 'book') acc[n.move.color].push(n.cls.acc);
  }
  const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length) : 100;
  const wName = S.myColor === 'w' ? 'You' : (S.mode === 'bot' ? S.bot.name : S.opp?.name || 'Friend');
  const bName = S.myColor === 'b' ? 'You' : (S.mode === 'bot' ? S.bot.name : S.opp?.name || 'Friend');
  return `<div class="banner-inline" style="text-align:center;margin-bottom:10px"><b style="font:700 18px var(--head)">${esc(S.over.title)}</b><div class="chat">${esc(S.over.reason)}</div></div>
    <div class="review">
      <div style="text-align:center;font-weight:700">${esc(wName)}</div><div></div><div style="text-align:center;font-weight:700">${esc(bName)}</div>
      <div class="acc" style="color:#fff">${avg(acc.w).toFixed(1)}</div><div class="c" style="font-size:11px;color:var(--dim)">ACC</div><div class="acc" style="background:#0d0e13;color:#ddd">${avg(acc.b).toFixed(1)}</div>
      ${ORDER.map(k => `<div class="c" style="color:${KINDS[k].color}">${stats.w[k] || 0}</div><div class="k" title="${KINDS[k].label}">${badgeSVG(k, 22)}</div><div class="c" style="color:${KINDS[k].color}">${stats.b[k] || 0}</div>`).join('')}
    </div>${evalGraphHTML()}${momentsHTML(acc[S.myColor])}<div class="label">Moves</div>`;
}

// eval graph across the game (white's winning chances); click to jump to a move
const winP = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368 * cp)) - 1);
function evalGraphHTML() {
  const n = S.nodes.length - 1; if (n < 2) return '';
  let last = 50; const pts = [[0, 50]];
  for (let i = 1; i <= n; i++) {
    const c = S.nodes[i].cls;
    if (c && c.evalCp != null && !c.unrated) last = winP(S.nodes[i].move.color === 'w' ? c.evalCp : -c.evalCp);
    pts.push([i, last]);
  }
  const X = i => (i / n) * 100, Y = w => 40 - w * 0.4;
  const line = pts.map(([i, w]) => `${X(i).toFixed(2)},${Y(w).toFixed(2)}`).join(' ');
  const dots = S.nodes.map((nd, i) => nd.cls && nd.move?.color === S.myColor && ['mistake', 'miss', 'blunder', 'brilliant', 'great'].includes(nd.cls.kind)
    ? `<circle cx="${X(i)}" cy="${Y(pts[i][1])}" r="1.6" fill="${KINDS[nd.cls.kind].color}" stroke="#fff" stroke-width=".4"/>` : '').join('');
  const hits = S.nodes.slice(1).map((_, k) => `<rect data-ply="${k + 1}" x="${X(k + .5)}" y="0" width="${100 / n}" height="40" fill="transparent"/>`).join('');
  const cur = S.view ? `<line x1="${X(S.view)}" x2="${X(S.view)}" y1="0" y2="40" stroke="#c6ff2e" stroke-width=".5"/>` : '';
  return `<div class="label">Advantage</div><svg class="egraph" viewBox="0 0 100 40" preserveAspectRatio="none">
    <polygon points="0,40 ${line} 100,40" fill="#f1f2f6"/><line x1="0" x2="100" y1="20" y2="20" stroke="#888" stroke-width=".25" stroke-dasharray="1 1"/>${cur}${dots}${hits}</svg>`;
}
// your worst moments, each with a "fix it" retry, plus a rough "played like" rating from your accuracy
function momentsHTML(myAcc) {
  const a = myAcc.length ? myAcc.reduce((x, y) => x + y, 0) / myAcc.length : 0;
  const est = myAcc.length >= 5 ? Math.max(100, Math.min(2800, Math.round((200 + (a - 45) * 42) / 50) * 50)) : null;
  const bad = S.nodes.map((nd, i) => ({ nd, i })).filter(({ nd }) => nd.cls && nd.move?.color === S.myColor && ['mistake', 'miss', 'blunder'].includes(nd.cls.kind) && nd.cls.bestUci)
    .sort((x, y) => y.nd.cls.loss - x.nd.cls.loss).slice(0, 4).sort((x, y) => x.i - y.i);
  return `${est ? `<p class="chat" style="text-align:center;margin:8px 0 0">You played like a <b style="color:var(--ink)">~${est}</b> this game</p>` : ''}
    ${bad.length ? `<div class="label">Key moments</div><div class="moments">${bad.map(({ nd, i }) => `<div class="mom">${badgeSVG(nd.cls.kind, 22)}<span><b>${Math.ceil(i / 2)}${nd.move.color === 'w' ? '.' : '…'} ${esc(nd.san)}</b> ${KINDS[nd.cls.kind].label.toLowerCase()}</span><button class="btn small ghost" data-ply="${i}">Look</button>${S.mode === 'bot' ? `<button class="btn small" data-retry="${i}">Fix it</button>` : ''}</div>`).join('')}</div>`
    : myAcc.length >= 5 ? `<p class="chat" style="text-align:center">No mistakes worth retrying. Clean game.</p>` : ''}`;
}

// "Fix it": replay the position before one of your mistakes as a mini puzzle, then come back to the review
async function startRetry(i) {
  const nd = S.nodes[i]; if (!nd?.cls?.bestUci) return;
  const prev = S.nodes[i - 1];
  const p = { id: 'review', review: true, theme: 'review', rating: 0, sol: [nd.cls.bestUci],
    fen: prev?.move ? prev.prevFen : nd.prevFen, setup: prev?.move ? prev.uci : null, alts: [] };
  try { // other moves within ~0.4 pawns of the best also count
    const an = await analyse(nd.prevFen); const best = scoreToCp(an.lines[0]);
    p.alts = an.lines.filter(l => l && best - scoreToCp(l) <= 40).map(l => l.move);
  } catch {}
  S.back = { game: S.game, nodes: S.nodes, over: S.over, mode: S.mode, myColor: S.myColor, flipped: S.flipped, view: i, clocks: S.clocks };
  stopClock(); S.clocks = null; S.mode = 'puzzle'; S.pz = {};
  loadPz(p); boardIntoView();
}
function backToReview() {
  const b = S.back; if (!b) return toMenu();
  S.back = null; S.pz = null; resetGame();
  Object.assign(S, { game: b.game, nodes: b.nodes, over: b.over, mode: b.mode, myColor: b.myColor, flipped: b.flipped, view: b.view, clocks: b.clocks });
  buildSquares(); renderBoard(); renderBars(); renderSide();
}

// ---------------- game flow
function resetGame() {
  S.game = new Chess();
  S.nodes = [{ fen: S.game.fen() }];
  S.view = 0; S.selected = null; S.over = null; S.hintSq = null; S.premove = null; S.preSel = null;
  hideBubble();
  wrapEl.querySelectorAll('.banner,.promo,.fx-layer').forEach(x => x.remove());
}

// on a phone the board sits above the panel, so jump up to it when play starts
function boardIntoView() { if (innerWidth <= 560) requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' })); }
function toMenu() {
  if (S.pz?.rush) clearInterval(S.pz.rush.timer); S.pz = null; S.back = null;
  S.room?.close(); S.room = null; S.mode = 'menu'; S.opp = null; S.clocks = null; stopClock();
  resetGame(); S.flipped = false; S.myColor = 'w'; buildSquares(); renderBoard(); renderBars(); renderSide();
}

async function startBotGame() {
  resetGame();
  S.mode = 'bot';
  stopClock();
  S.tc = { ...S.botTc };
  S.clocks = S.botTc.base ? { w: S.botTc.base, b: S.botTc.base } : null;
  S.myColor = S.colorPick === 'r' ? (Math.random() < .5 ? 'w' : 'b') : S.colorPick;
  S.flipped = S.myColor === 'b';
  if (!botEngine) botEngine = new Engine();
  botEngine.newGame();
  buildSquares(); renderBoard(); renderBars(); renderSide(); boardIntoView();
  setTimeout(() => say(pick(QUIPS.start), true), 350);
  if (S.myColor === 'b') setTimeout(botTurn, 500);
}

function legalUci(g) { return g.moves({ verbose: true }); }

async function botTurn() {
  if (S.mode !== 'bot' || S.over || S.game.turn() === S.myColor) return;
  const gameRef = S.nodes;
  const fen = S.game.fen();
  const t0 = performance.now();
  let uci;
  const moves = legalUci(S.game);
  // Mirror Mia copies your last move (mirrored across the board) whenever it's legal
  const last = S.nodes[S.nodes.length - 1].move;
  const mirror = S.bot.mirror && last && Math.random() < S.bot.mirror
    && moves.find(m => m.from === last.from[0] + (9 - +last.from[1]) && m.to === last.to[0] + (9 - +last.to[1]));
  // Chaos Carl: sometimes just grabs a capture or a check, sound or not
  const spicy0 = moves.filter(m => m.captured || m.san.includes('+'));
  const chaos = S.bot.aggro && spicy0.length && Math.random() < S.bot.aggro && spicy0[(Math.random() * spicy0.length) | 0];
  if (mirror || chaos) { const m = mirror || chaos; uci = m.from + m.to + (m.promotion || ''); }
  else if (S.bot.random && Math.random() < S.bot.random) {
    // weak bots: prefer captures and checks a bit, otherwise random
    const spicy = moves.filter(m => m.captured || m.san.includes('+'));
    const pool = spicy.length && Math.random() < 0.5 ? spicy : moves;
    const m = pool[(Math.random() * pool.length) | 0];
    uci = m.from + m.to + (m.promotion || '');
  } else {
    uci = await botEngine.botMove(fen, S.bot);
  }
  // rate the bot's move while it "thinks", so its piece can fly in its rating's style with no wait
  try { const g2 = new Chess(fen); g2.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); if (!g2.isGameOver()) analyse(g2.fen()); } catch {}
  const lowTime = S.clocks && S.clocks[S.game.turn()] < 30;
  const minDelay = lowTime ? 80 : 450 + Math.random() * 500;
  const wait = Math.max(minDelay - (performance.now() - t0), 0);
  await new Promise(r => setTimeout(r, wait));
  // let the player's own move get rated (and any walkout finish) before replying
  // (rating can be slow on a Chromebook: give it up to 3 s, never the old 60 s freeze)
  const tWait = performance.now();
  for (let k = 0; k < 600 && (performance.now() < S.fxBusyUntil || (!S.nodes[S.nodes.length - 1].cls && performance.now() - tWait < 3000)); k++) await new Promise(r => setTimeout(r, 100));
  if (S.nodes !== gameRef || S.game.fen() !== fen || S.over) return;
  makeMove({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }, false);
}

function makeMove(mv, byMe, remote = false) {
  if (S.mode === 'puzzle') return puzzleMove(mv);
  let move;
  try { move = S.game.move(mv); } catch { return null; }
  if (!move) return null;
  const prevFen = S.nodes[S.nodes.length - 1].fen;
  const node = { fen: S.game.fen(), san: move.san, uci: move.from + move.to + (move.promotion || ''), move, prevFen, legalCount: new Chess(prevFen).moves().length };
  S.nodes.push(node);
  const atLive = S.view === S.nodes.length - 2;
  if (atLive) S.view = S.nodes.length - 1;
  S.selected = null; S.hintSq = null; S.preSel = null;
  if (S.clocks && S.nodes.length > 2) S.clocks[move.color] += S.tc.inc;
  if (move.captured) sfx.capture(); else if (move.flags.includes('k') || move.flags.includes('q')) sfx.castle(); else sfx.move();
  if (S.game.inCheck()) setTimeout(() => sfx.check(), 60);
  const styl = atLive && S.fxMode !== 'off' ? {} : null;
  if (atLive) renderBoard(move, styl);
  renderBars(); renderSide();
  if (S.mode === 'friend' && byMe && !remote) S.room?.send({ t: 'move', uci: node.uci, clocks: S.clocks });
  const idx = S.nodes.length - 1;
  const clsP = classifyNode(idx);
  if (styl?.el) {
    // the piece hovers while Stockfish rates the move, then moves in the style its rating calls for
    S.fxBusyUntil = performance.now() + 60000;
    node.animating = true;
    const ctrl = startMove({ el: styl.el, from: styl.from, to: styl.to, wrap: wrapEl, ghost: styl.ghost });
    Promise.race([clsP, new Promise(r => setTimeout(r, 2500))]).then(async () => {
      try { await ctrl.go(node.cls?.kind || 'best'); } catch {}
      node.animating = false;
      if (S.view === idx) renderHighlights();
      S.fxBusyUntil = performance.now() + 150;
      if (node.cls) celebrate(idx); else clsP.then(() => celebrate(idx));
    });
  } else clsP.then(() => celebrate(idx));
  // game end?
  if (S.game.isGameOver()) {
    if (S.game.isCheckmate()) endGame(move.color, 'checkmate');
    else endGame(null, S.game.isStalemate() ? 'stalemate' : S.game.isInsufficientMaterial() ? 'insufficient material' : S.game.isThreefoldRepetition() ? 'repetition' : '50-move rule');
  } else {
    if (S.mode === 'bot' && byMe) botTurn();
    else if (!byMe && S.premove) { const pm = S.premove; S.premove = null; setTimeout(() => { if (canMove()) { if (!tryMove(pm.from, pm.to, true)) renderHighlights(); } }, 90); }
  }
  if (S.clocks) startClock();
  return move;
}

async function classifyNode(i) {
  const nodes = S.nodes;
  const node = nodes[i];
  const g = new Chess(node.fen);
  const over = g.isCheckmate() ? 'mate' : g.isGameOver() ? 'draw' : null;
  let before, after;
  try {
    before = await analyse(node.prevFen);
    after = over ? null : await analyse(node.fen);
  } catch (e) {
    // engine died: don't leave the move stuck on "Analysing…" (that used to freeze the bot too)
    cache.delete(node.prevFen); cache.delete(node.fen);
    if (S.nodes === nodes) { node.cls = { kind: 'good', acc: 90, loss: 0, unrated: true }; renderSide(); }
    return;
  }
  if (S.nodes !== nodes) return;
  const sanHistory = nodes.slice(1, i + 1).map(n => n.san);
  node.cls = classify({ fenBefore: node.prevFen, fenAfter: node.fen, move: node.move, uci: node.uci, before, after, sanHistory, prevKind: nodes[i - 1]?.cls?.kind, gameOver: over, legalCount: node.legalCount });
  const mine = node.move.color === S.myColor;
  if (mine && node.cls.kind === 'brilliant') { Account.addCoins(25); coinToast(25, 'Brilliant move'); }
  if (S.mode === 'bot') botReact(node, mine);
  if (S.view === i && !node.animating) { renderHighlights(); renderEval(); }
  renderSide();
}

const PIECE_NAMES = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
function celebrate(i) {
  const node = S.nodes[i];
  if (!node?.cls || S.view !== i) return;
  const mine = node.move.color === S.myColor;
  const kind = node.cls.kind;
  if (!FX_KINDS.has(kind) || !(S.fxMode === 'all' || (S.fxMode === 'mine' && mine))) return;
  if (kind === 'best' && !mine) return; // keep bot "best" moves quiet
  const done = () => { S.fxBusyUntil = performance.now() + 200; };
  if (kind === 'brilliant') {
    S.fxBusyUntil = performance.now() + 60000;
    const opts = { piece: node.move.piece, color: node.move.color, pieceUrl: PIECE(node.move.color, node.move.piece), san: node.san, moveNo: Math.ceil(i / 2), sac: !!node.cls.sac,
      detail: node.cls.sac ? `${PIECE_NAMES[node.cls.sac] || 'piece'} sacrifice` : 'only winning idea', coins: mine ? 25 : 0, mine, onDone: done };
    brilliant3d().then(m => m.playBrilliant3D(opts)).catch(() => playWalkout(opts));
    return;
  }
  if (kind === 'great') {
    S.fxBusyUntil = performance.now() + 60000;
    playGreatScene({ pieceUrl: PIECE(node.move.color, node.move.piece), piece: node.move.piece, san: node.san, moveNo: Math.ceil(i / 2), mine, onDone: done });
    return;
  }
  const [x, y] = sqXY(node.move.to);
  playFX(kind, wrapEl, { x: (x + 0.5) / 8, y: (y + 0.5) / 8 }, { mine });
  S.fxBusyUntil = performance.now() + (kind === 'best' ? 900 : 1700);
}

// waits for the mating move to land (and any brilliant/great cutscene to finish), then plays CHECKMATE
async function mateScene(winner, iWon) {
  const nodes = S.nodes, node = nodes[nodes.length - 1];
  S.fxBusyUntil = Math.max(S.fxBusyUntil, performance.now() + 400);
  for (let k = 0; k < 900; k++) {
    await new Promise(r => setTimeout(r, 100));
    if (S.nodes !== nodes) return;
    if (!node.animating && node.cls && performance.now() > S.fxBusyUntil && !document.querySelector('.b3,.gs,.wo,.fx-layer,.fx-text')) break;
  }
  if (S.view !== nodes.length - 1) return;
  const g = new Chess(node.fen), loser = g.turn();
  let kingSq = null; for (const row of g.board()) for (const p of row) if (p && p.type === 'k' && p.color === loser) kingSq = p.square;
  const els = [...piecesEl.children];
  const kingEl = els.find(e => e.dataset.sq === kingSq);
  if (!kingEl) return;
  const atk = g.attackers(kingSq, winner);
  const name = S.mode === 'bot' ? S.bot.name : S.opp?.name || 'Opponent';
  S.fxBusyUntil = performance.now() + 60000;
  await new Promise(res => playMate({
    wrap: wrapEl, kingEl, kingXY: sqXY(kingSq), attackers: atk.map(sqXY), atkEls: atk.map(sq => els.find(e => e.dataset.sq === sq)).filter(Boolean),
    kingUrl: PIECE(loser, 'k'), win: iWon, loserColor: loser, sub: `${iWon ? 'YOU WIN' : esc(name.toUpperCase()) + ' WINS'} · ${esc(node.san)}`,
    onDone: () => { S.fxBusyUntil = performance.now() + 200; res(); },
  }));
}

function goto(ply) {
  S.view = Math.max(0, Math.min(S.nodes.length - 1, ply));
  S.selected = null;
  renderBoard(); renderBars(); renderSide();
}
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowLeft') goto(S.view - 1);
  if (e.key === 'ArrowRight') goto(S.view + 1);
  if (e.key === 'ArrowUp') goto(0);
  if (e.key === 'ArrowDown') goto(S.nodes.length - 1);
});

function takeback() {
  if (S.mode !== 'bot' || S.over || S.nodes.length < 2) return;
  const undoN = S.game.turn() === S.myColor ? 2 : 1;
  for (let i = 0; i < undoN && S.nodes.length > 1; i++) { S.game.undo(); S.nodes.pop(); }
  S.nodes = [...S.nodes]; // invalidates pending bot move
  S.premove = null; S.preSel = null;
  S.view = S.nodes.length - 1;
  renderBoard(); renderBars(); renderSide();
  if (S.game.turn() !== S.myColor) botTurn();
}

async function hint() {
  if (S.game.turn() !== S.myColor || S.over) return;
  const a = await analyse(S.game.fen());
  if (!a.best) return;
  S.hintSq = [a.best.slice(0, 2), a.best.slice(2, 4)];
  renderHighlights();
}

function endGame(winner, reason) {
  if (S.over) return;
  stopClock();
  const iWon = winner === S.myColor, draw = !winner;
  S.over = { winner, reason, title: draw ? 'Draw' : iWon ? 'You won!' : `${S.mode === 'bot' ? S.bot.name : S.opp?.name || 'Opponent'} won` };
  const mate = reason === 'checkmate' && S.fxMode !== 'off' && S.view === S.nodes.length - 1;
  if (!mate) sfx.end();
  const chess = Account.data.chess;
  let coins = 0, ratingNote = '';
  if (S.mode === 'bot') {
    const exp = 1 / (1 + 10 ** ((S.bot.rating - chess.rating) / 400));
    const score = draw ? 0.5 : iWon ? 1 : 0;
    const K = chess.wins + chess.losses + chess.draws < 30 ? 40 : 24;
    const delta = Math.round(K * (score - exp));
    const lvl = BOTS.indexOf(S.bot);
    coins = draw ? 10 + lvl * 8 : iWon ? 20 + lvl * 15 : 5;
    const firstWin = iWon && !chess.beaten.includes(S.bot.id);
    if (firstWin) coins += 100;
    Account.update(d => {
      d.chess.rating = Math.max(100, d.chess.rating + delta);
      if (draw) d.chess.draws++; else if (iWon) d.chess.wins++; else d.chess.losses++;
      d.chess.streak = iWon ? (d.chess.streak || 0) + 1 : draw ? (d.chess.streak || 0) : 0;
      d.chess.bestStreak = Math.max(d.chess.bestStreak || 0, d.chess.streak);
      if (firstWin) d.chess.beaten.push(S.bot.id);
      d.chess.recent = [{ vs: S.bot.name, res: draw ? 'D' : iWon ? 'W' : 'L', at: Date.now() }, ...d.chess.recent].slice(0, 20);
    });
    const streak = Account.data.chess.streak;
    if (iWon && streak >= 3) { const bonus = Math.min(streak, 10) * 5; coins += bonus; }
    const oldTitle = titleFor(Account.data.chess.rating - delta), newTitle = titleFor(Account.data.chess.rating);
    ratingNote = `Rating ${delta >= 0 ? '+' : ''}${delta} → ${Account.data.chess.rating}${firstWin ? ' · first win bonus!' : ''}${iWon && streak >= 3 ? ` · 🔥 ${streak} in a row` : ''}${newTitle !== oldTitle && delta > 0 ? ` · new title: ${newTitle}!` : ''}`;
  } else {
    coins = draw ? 20 : iWon ? 40 : 10;
    Account.update(d => { if (draw) d.chess.draws++; else if (iWon) d.chess.wins++; else d.chess.losses++; });
  }
  Account.addCoins(coins); coinToast(coins, 'chess');
  const quip = S.mode === 'bot' ? pick(draw ? QUIPS.draw : iWon ? QUIPS.lose : QUIPS.win) : '';
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.innerHTML = `<div class="bx"><h2>${esc(S.over.title)}</h2><p>by ${esc(reason)}${ratingNote ? '<br>' + esc(ratingNote) : ''}</p>${quip ? `<p class="chat">${esc(S.mode === 'bot' ? S.bot.name + ': ' : '')}“${esc(quip)}”</p>` : ''}<button class="btn primary" id="rv">Game review</button></div>`;
  const showBanner = () => { wrapEl.appendChild(banner); banner.querySelector('#rv').onclick = () => banner.remove(); };
  if (mate) mateScene(winner, iWon).then(showBanner); else setTimeout(showBanner, 900);
  renderBars(); renderSide();
}

// ---------------- clocks (friend games)
let clockTimer = null, lastTick = 0, flagGrace = 0;
function startClock() {
  if (!S.clocks || S.over || S.nodes.length < 3) return; // clock starts after both have moved once
  if (clockTimer) return;
  lastTick = performance.now();
  clockTimer = setInterval(() => {
    const now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
    const c = S.game.turn();
    // in bot games nobody's clock runs while a rating cutscene plays
    if (S.mode === 'bot' && now < S.fxBusyUntil) return;
    S.clocks[c] -= dt;
    const el = app.querySelector(`[data-clock="${c}"]`);
    if (el) { el.textContent = fmtClock(S.clocks[c]); el.classList.toggle('low', S.clocks[c] < 20); }
    if (S.clocks[c] <= 0) {
      S.clocks[c] = 0;
      if (c === S.myColor) { S.room?.send({ t: 'flag' }); endGame(c === 'w' ? 'b' : 'w', 'timeout'); }
      else if (S.mode === 'bot') endGame(S.myColor, 'timeout');
      // friend's clock ran out on our screen but their flag never came (tab closed, sleeping Chromebook): claim after 3 s
      else if ((flagGrace += dt) > 3) endGame(S.myColor, 'timeout');
    } else flagGrace = 0;
  }, 100);
}
function stopClock() { clearInterval(clockTimer); clockTimer = null; }

// ---------------- friend games
function meInfo() { return { name: Account.user?.name || 'Guest', rating: Account.data.chess.rating, photo: Account.user?.photo || null }; }

async function hostFriend() {
  resetGame();
  S.mode = 'friend'; S.opp = null; S.clocks = null;
  S.room?.close();
  const room = S.room = new Room('gambit');
  renderSide(); renderBars();
  try { await room.host(2); }
  catch (e) { toast('Could not open room: ' + (e.type || e.message)); toMenu(); return; }
  renderSide();
  room.on('join', () => { room.send({ t: 'hello', ...meInfo() }); friendStart(false); });
  room.on('leave', () => { if (!S.over && S.opp) { toast('Your friend left'); endGame(S.myColor, 'opponent left'); } });
  room.on('msg', onFriendMsg);
}

function friendStart(isRematch) {
  // host decides colours and clock
  let hostColor = S.colorPick === 'r' ? (Math.random() < .5 ? 'w' : 'b') : S.colorPick;
  if (isRematch) hostColor = S.myColor === 'w' ? 'b' : 'w';
  S.room.send({ t: 'start', hostColor, tc: S.tc });
  beginFriendGame(hostColor, S.tc);
}

function beginFriendGame(myColor, tc) {
  resetGame();
  S.mode = 'friend';
  S.myColor = myColor; S.flipped = myColor === 'b'; S.tc = tc;
  S.clocks = tc.base ? { w: tc.base, b: tc.base } : null;
  stopClock();
  buildSquares(); renderBoard(); renderBars(); renderSide();
  sfx.end();
}

async function joinFriend(code) {
  if (!code || code.trim().length < 4) { toast('Enter the 5-letter code'); return; }
  S.room?.close();
  const room = S.room = new Room('gambit');
  toast('Connecting…');
  try { await room.join(code, meInfo()); }
  catch (e) { toast(e.message || 'Could not join'); S.room = null; return; }
  S.mode = 'friend';
  room.on('msg', onFriendMsg);
  room.on('hostleft', () => { if (!S.over) { toast('Host left'); endGame(S.myColor, 'opponent left'); } });
  room.send({ t: 'hello', ...meInfo() });
  renderSide();
}

function onFriendMsg(msg) {
  if (msg.t === 'hello') { S.opp = { name: msg.name, rating: msg.rating, photo: msg.photo }; renderBars(); renderSide(); }
  else if (msg.t === 'start') { beginFriendGame(msg.hostColor === 'w' ? 'b' : 'w', msg.tc); }
  else if (msg.t === 'move') {
    if (S.game.turn() === S.myColor) return;
    makeMove({ from: msg.uci.slice(0, 2), to: msg.uci.slice(2, 4), promotion: msg.uci[4] }, false, true);
    if (msg.clocks && S.clocks) { const oc = S.myColor === 'w' ? 'b' : 'w'; S.clocks[oc] = msg.clocks[oc]; renderBars(); }
  }
  else if (msg.t === 'resign') endGame(S.myColor, 'resignation');
  else if (msg.t === 'flag') endGame(S.myColor, 'timeout');
  else if (msg.t === 'draw-offer') {
    const m = modal(`<h3>Draw offered</h3><p style="color:var(--dim)">${esc(S.opp?.name || 'Your friend')} offers a draw.</p><div style="display:flex;gap:8px"><button class="btn primary" id="y">Accept</button><button class="btn" data-close>Decline</button></div>`);
    m.el.querySelector('#y').onclick = () => { m.close(); S.room.send({ t: 'draw-accept' }); endGame(null, 'agreement'); };
  }
  else if (msg.t === 'draw-accept') endGame(null, 'agreement');
  else if (msg.t === 'rematch' && S.room?.isHost) friendStart(true);
}

// ---------------- puzzles
// Positions mined from Stockfish self-play (tools/chess_puzzles.mjs). Each starts just before the opponent's
// mistake: that move plays, then you find the punishment. Normal mode adjusts a separate puzzle rating;
// Rush is 3 minutes, 3 strikes, puzzles get harder as you go.
let PUZZLES = null;
const loadPuzzles = () => PUZZLES ? Promise.resolve(PUZZLES) : import('./puzzles.json').then(m => (PUZZLES = m.default.slice().sort((a, b) => a.rating - b.rating)));
const pzData = () => Account.data.chess.puzzle || { rating: 800, solved: 0, tried: 0, streak: 0, rushBest: 0 };
const seenPz = () => { try { return new Set(JSON.parse(localStorage.getItem('gambit_pz_seen') || '[]')); } catch { return new Set(); } };
function markSeen(id) { const s = [...seenPz(), id].slice(-400); localStorage.setItem('gambit_pz_seen', JSON.stringify(s)); }
const THEME = { mate1: 'Mate in 1', mate2: 'Mate in 2', mate3: 'Mate in 3', material: 'Win material' };

function pickPuzzle() {
  const seen = seenPz(), r = pzData().rating;
  let pool = PUZZLES.filter(p => !seen.has(p.id));
  if (!pool.length) { localStorage.removeItem('gambit_pz_seen'); pool = PUZZLES; }
  pool = pool.slice().sort((a, b) => Math.abs(a.rating - r) - Math.abs(b.rating - r)).slice(0, 8);
  return pool[(Math.random() * pool.length) | 0];
}

async function startPuzzles(rush = false) {
  await loadPuzzles();
  stopClock(); S.clocks = null;
  S.mode = 'puzzle';
  S.pz = rush ? { rush: { score: 0, strikes: 0, end: performance.now() + 180000, idx: 0, timer: null } } : {};
  if (rush) S.pz.rush.timer = setInterval(rushTick, 200);
  nextPuzzle(); boardIntoView();
}
function rushTick() {
  const r = S.pz?.rush; if (!r || r.done || S.mode !== 'puzzle') return;
  const left = Math.max(0, (r.end - performance.now()) / 1000);
  const el = sideEl.querySelector('#rushT'); if (el) el.textContent = fmtClock(Math.ceil(left));
  if (left <= 0) endRush('time');
}
function endRush(why) {
  const r = S.pz.rush; if (!r || r.done) return;
  r.done = true; clearInterval(r.timer); S.pz.busy = true; S.pz.msg = `Rush over: ${r.score} solved`;
  const best = pzData().rushBest || 0, isBest = r.score > best;
  Account.update(d => { d.chess.puzzle ??= pzData(); d.chess.puzzle.rushBest = Math.max(d.chess.puzzle.rushBest || 0, r.score); });
  const coins = r.score * 4 + (isBest && r.score ? 30 : 0);
  if (coins) { Account.addCoins(coins); coinToast(coins, 'puzzle rush'); }
  sfx.end();
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.innerHTML = `<div class="bx"><h2>Rush over: ${r.score}</h2><p>${why === 'time' ? 'Time ran out' : why === 'stop' ? 'You stopped' : 'Three strikes'}${isBest && r.score ? '<br>New personal best!' : `<br>Best: ${Math.max(best, r.score)}`}</p><button class="btn primary" id="rAgain">Again</button> <button class="btn" id="rOut">Menu</button></div>`;
  wrapEl.appendChild(banner);
  banner.querySelector('#rAgain').onclick = () => startPuzzles(true);
  banner.querySelector('#rOut').onclick = () => { S.tab = 'puzzles'; toMenu(); };
  renderSide();
}

function nextPuzzle() {
  const r = S.pz.rush;
  if (r?.done || S.mode !== 'puzzle') return;
  let p;
  if (r) { // climb through the list, never repeating within a run
    r.used ??= new Set();
    const target = Math.min(PUZZLES.length - 1, Math.floor(r.idx * PUZZLES.length / 30) + ((Math.random() * 3) | 0));
    const free = PUZZLES.map((x, i) => i).filter(i => !r.used.has(i));
    const i = free.length ? free.reduce((a, b) => Math.abs(b - target) < Math.abs(a - target) ? b : a) : target;
    r.used.add(i); r.idx++; p = PUZZLES[i];
  } else p = pickPuzzle();
  loadPz(p);
}
function loadPz(p) {
  resetGame();
  S.game = new Chess(p.fen); S.nodes = [{ fen: p.fen }]; S.view = 0;
  S.myColor = p.setup ? (S.game.turn() === 'w' ? 'b' : 'w') : S.game.turn();
  S.flipped = S.myColor === 'b';
  Object.assign(S.pz, { p, step: 0, failed: false, done: false, busy: true, msg: 'Watch their move…', hintLvl: 0 });
  if (!p.review) markSeen(p.id);
  if (p.review) S.pz.msg = 'Watch their move, then find what you missed';
  buildSquares(); renderBoard(); renderBars(); renderSide();
  setTimeout(() => { if (S.pz?.p === p) { if (p.setup) pzPlay(p.setup); S.pz.busy = false; S.pz.msg = `Find the best move for ${S.myColor === 'w' ? 'White' : 'Black'}`; renderSide(); } }, 700);
}

function pzPlay(uci) {
  const move = S.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  S.nodes.push({ fen: S.game.fen(), san: move.san, uci, move, prevFen: S.nodes[S.nodes.length - 1].fen });
  S.view = S.nodes.length - 1; S.selected = null; S.hintSq = null;
  if (move.captured) sfx.capture(); else if (move.flags.includes('k') || move.flags.includes('q')) sfx.castle(); else sfx.move();
  if (S.game.inCheck()) setTimeout(() => sfx.check(), 60);
  renderBoard(move); renderBars();
  return move;
}

function puzzleMove(mv) {
  const pz = S.pz, p = pz.p;
  if (pz.busy || pz.done) return null;
  const want = p.sol[pz.step];
  const test = new Chess(S.game.fen());
  let m; try { m = test.move(mv); } catch { return null; }
  const uci = m.from + m.to + (m.promotion || '');
  const ok = uci === want || (want.length === 4 && uci === want + 'q') || test.isCheckmate() || (pz.step === 0 && p.alts?.includes(uci));
  if (!ok) {
    const move = pzPlay(uci);
    pz.busy = true; sfx.check();
    sqEls[move.to]?.classList.add('wrong');
    setTimeout(() => {
      S.game.undo(); S.nodes.pop(); S.view = S.nodes.length - 1; renderBoard(); renderBars();
      pz.busy = false;
      if (pz.rush) { pz.rush.strikes++; renderSide(); if (pz.rush.strikes >= 3) endRush('strikes'); else setTimeout(nextPuzzle, 250); return; }
      if (!pz.failed) { pz.failed = true; pzResult(false); }
      pz.msg = 'Not that one. Try again, or see the solution'; renderSide();
    }, 650);
    return m;
  }
  const move = pzPlay(uci);
  pz.step++;
  if (pz.step >= p.sol.length || S.game.isCheckmate()) { pzSolved(); return move; }
  pz.busy = true; pz.msg = 'Good. Keep going…'; renderSide();
  setTimeout(() => { if (S.pz !== pz || pz.p !== p) return; pzPlay(p.sol[pz.step]); pz.step++; pz.busy = false; pz.msg = 'Keep going: find the next move'; renderSide(); }, 550);
  return move;
}

function pzSolved() {
  const pz = S.pz;
  pz.done = true; pz.busy = true;
  sqEls[S.nodes[S.view].move.to]?.classList.add('right');
  if (pz.rush) { pz.rush.score++; renderSide(); setTimeout(() => !pz.rush.done && nextPuzzle(), 500); return; }
  if (!pz.failed) pzResult(true);
  pz.msg = pz.p.review ? (pz.failed ? 'Got it in the end' : 'Fixed it! That was the move') : pz.failed ? 'Solved, but it took a retry' : 'Solved!';
  if (!pz.failed) playFX('best', wrapEl, { x: 0.5, y: 0.4 });
  sfx.end();
  renderSide();
}

function pzResult(win) {
  const p = S.pz.p, d0 = pzData();
  if (p.review) return; // fixing your own game's mistakes is practice, not rated
  const exp = 1 / (1 + 10 ** ((p.rating - d0.rating) / 400));
  const K = d0.tried < 20 ? 40 : 20;
  const delta = Math.round(K * ((win ? 1 : 0) - exp));
  S.pz.delta = delta;
  Account.update(d => {
    d.chess.puzzle ??= pzData();
    const z = d.chess.puzzle;
    z.rating = Math.max(100, z.rating + delta); z.tried++;
    if (win) { z.solved++; z.streak++; } else z.streak = 0;
  });
  if (win) { const c = 5 + Math.min(pzData().streak, 10); Account.addCoins(c); coinToast(c, 'puzzle'); }
}

function pzHint() {
  const pz = S.pz; if (pz.busy || pz.done) return;
  const want = pz.p.sol[pz.step];
  if (!pz.failed) { pz.failed = true; pzResult(false); }
  pz.hintLvl++;
  S.hintSq = pz.hintLvl > 1 ? [want.slice(0, 2), want.slice(2, 4)] : [want.slice(0, 2)];
  renderHighlights(); renderSide();
}
function pzSolution() {
  const pz = S.pz; if (pz.busy || pz.done) return;
  if (!pz.failed) { pz.failed = true; pzResult(false); }
  pz.busy = true;
  const run = () => {
    if (S.pz !== pz) return;
    if (pz.step >= pz.p.sol.length) { pz.done = true; pz.msg = 'That was the line'; renderSide(); return; }
    pzPlay(pz.p.sol[pz.step]); pz.step++; setTimeout(run, 700);
  };
  run();
}

function renderPuzzlePanel() {
  const pz = S.pz, z = pzData(), r = pz.rush;
  sideEl.innerHTML = `
    <div class="hd"><h2>${r ? 'Puzzle Rush' : pz.p.review ? 'Fix your mistake' : 'Puzzles'}</h2><p>${r ? `3 minutes · 3 strikes` : pz.p.review ? 'Try the move you missed' : `Puzzle rating ${z.rating}${z.streak > 1 ? ` · <span class="streak">🔥 ${z.streak}</span>` : ''}`}</p></div>
    <div class="bd">
      ${r ? `<div class="rush"><div><b id="rushT">3:00</b><span>time</span></div><div><b>${r.score}</b><span>solved</span></div><div><b class="x">${'✕'.repeat(r.strikes)}<i>${'✕'.repeat(3 - r.strikes)}</i></b><span>strikes</span></div></div>` : ''}
      <div class="lastinfo pzmsg ${pz.done && !pz.failed ? 'ok' : pz.failed && !pz.done ? 'bad' : ''}"><div><b>${esc(pz.msg || '')}</b><span>${r ? '' : pz.p.review ? 'From your game · not rated' : `${THEME[pz.p.theme] || 'Tactic'} · rated ${pz.p.rating}${pz.done && pz.delta != null ? ` · ${pz.delta >= 0 ? '+' : ''}${pz.delta}` : ''}`}</span></div></div>
      ${r || pz.p.review ? '' : `<p class="chat">Solved ${z.solved} · Rush best ${z.rushBest || 0}</p>`}
    </div>
    <div class="ft">
      ${r ? (r.done ? `<button class="btn primary" id="rAgain2">Again</button><button class="btn" id="pzMenu">Menu</button>` : `<button class="btn" id="pzQuit">Stop</button>`)
      : pz.p.review ? (pz.done ? `<button class="btn primary" id="pzBack">Back to review</button>` : `<button class="btn small" id="pzHint">${pz.hintLvl ? 'More hint' : 'Hint'}</button><button class="btn small" id="pzSol">Show me</button><button class="btn small" id="pzBack">Back to review</button>`)
      : pz.done ? `<button class="btn primary" id="pzNext">Next puzzle</button><button class="btn" id="pzMenu">Menu</button>`
      : `<button class="btn small" id="pzHint">${pz.hintLvl ? 'More hint' : 'Hint'}</button><button class="btn small" id="pzSol">Solution</button><button class="btn small" id="pzSkip">Skip</button><button class="btn small" id="pzMenu">Menu</button>`}
    </div>`;
  sideEl.querySelector('#pzNext')?.addEventListener('click', nextPuzzle);
  sideEl.querySelector('#pzBack')?.addEventListener('click', backToReview);
  sideEl.querySelector('#pzSkip')?.addEventListener('click', () => { if (!S.pz.failed && S.pz.step > 0) pzResult(false); nextPuzzle(); });
  sideEl.querySelector('#pzMenu')?.addEventListener('click', () => { S.tab = 'puzzles'; toMenu(); });
  sideEl.querySelector('#pzHint')?.addEventListener('click', pzHint);
  sideEl.querySelector('#pzSol')?.addEventListener('click', pzSolution);
  sideEl.querySelector('#pzQuit')?.addEventListener('click', () => endRush('stop'));
  sideEl.querySelector('#rAgain2')?.addEventListener('click', () => startPuzzles(true));
  if (r) rushTick();
}

// ---------------- input: click + drag
let drag = null;
function squareAt(clientX, clientY) {
  const r = boardEl.getBoundingClientRect();
  const x = Math.floor((clientX - r.left) / r.width * 8), y = Math.floor((clientY - r.top) / r.height * 8);
  if (x < 0 || y < 0 || x > 7 || y > 7) return null;
  const f = S.flipped ? 7 - x : x, rank = S.flipped ? y + 1 : 8 - y;
  return FILES[f] + rank;
}
const canMove = () => S.mode !== 'menu' && !S.over && S.game.turn() === S.myColor && S.view === S.nodes.length - 1 && !(S.mode === 'friend' && !S.opp) && !(S.mode === 'puzzle' && (S.pz.busy || S.pz.done));

// premoves: while the bot (or your friend) thinks you can queue one move (like chess.com). It plays the instant the bot moves, if still legal.
const canPremove = () => (S.mode === 'bot' || (S.mode === 'friend' && S.opp)) && !S.over && S.game.turn() !== S.myColor && S.view === S.nodes.length - 1;
function setPremove(from, to) { S.premove = { from, to }; S.preSel = null; renderHighlights(); sfx.move(); }

function tryMove(from, to, auto = false) {
  const legal = S.game.moves({ square: from, verbose: true }).filter(m => m.to === to);
  if (!legal.length) return false;
  if (legal.some(m => m.promotion)) { if (auto) makeMove({ from, to, promotion: 'q' }, true); else askPromotion(from, to); return true; }
  makeMove({ from, to }, true);
  return true;
}

function askPromotion(from, to) {
  const [x, y] = sqXY(to);
  const p = document.createElement('div');
  p.className = 'promo';
  p.style.left = x * 12.5 + '%';
  const down = y === 0;
  p.style.top = down ? '0' : 'auto'; p.style.bottom = down ? 'auto' : '0';
  p.innerHTML = ['q', 'n', 'r', 'b'].map(t => `<button data-p="${t}" style="background-image:url(${PIECE(S.myColor, t)})"></button>`).join('');
  wrapEl.appendChild(p);
  p.querySelectorAll('button').forEach(b => b.onclick = () => { p.remove(); makeMove({ from, to, promotion: b.dataset.p }, true); });
}

boardEl.addEventListener('contextmenu', e => { if (S.premove || S.preSel) { e.preventDefault(); S.premove = null; S.preSel = null; renderHighlights(); } });
boardEl.addEventListener('pointerdown', e => {
  const sq = squareAt(e.clientX, e.clientY);
  if (!sq) return;
  if (e.button === 2) return;
  if (!canMove()) {
    if (!canPremove()) return;
    const p = S.game.get(sq);
    if (S.preSel && S.preSel !== sq && !(p && p.color === S.myColor)) { setPremove(S.preSel, sq); return; }
    if (p && p.color === S.myColor && S.preSel !== sq) { S.premove = null; S.preSel = sq; renderHighlights(); }
    else { S.premove = null; S.preSel = null; renderHighlights(); }
    return;
  }
  const piece = S.game.get(sq);
  if (S.selected && S.selected !== sq && (!piece || piece.color !== S.myColor)) {
    if (tryMove(S.selected, sq)) return;
    S.selected = null; renderHighlights(); return;
  }
  if (piece && piece.color === S.myColor) {
    const wasSel = S.selected === sq;
    S.selected = sq; renderHighlights();
    const el = pieceEls.find(p => p.dataset.sq === sq);
    if (el) {
      drag = { from: sq, el, moved: false, x0: e.clientX, y0: e.clientY, wasSel };
      boardEl.setPointerCapture(e.pointerId);
    }
  }
});
boardEl.addEventListener('pointermove', e => {
  if (!drag) return;
  const r = boardEl.getBoundingClientRect();
  const s = r.width / 8;
  // a trackpad click wobbles a few pixels: only start dragging after a real move
  if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 7) return;
  drag.moved = true;
  drag.el.classList.add('drag');
  drag.el.style.transform = `translate(${e.clientX - r.left - s / 2}px, ${e.clientY - r.top - s / 2}px)`;
});
boardEl.addEventListener('pointerup', e => {
  if (!drag) return;
  const d = drag; drag = null;
  const to = squareAt(e.clientX, e.clientY);
  if (d.moved) {
    d.el.classList.remove('drag');
    if (to && to !== d.from && tryMove(d.from, to)) return;
    d.el.style.transform = xyTransform(sqXY(d.from));
  } else if (d.wasSel) { S.selected = null; renderHighlights(); } // tap a selected piece again to put it down
});

// ---------------- boot
resetGame(); buildSquares(); renderBoard(); renderBars(); renderSide();
Account.onChange(() => { renderBars(); if (S.mode === 'menu') renderSide(); });
Account.ready.then(() => { renderBars(); renderSide(); });
// warm up the 3D cutscene chunk so a brilliant never waits on a download
setTimeout(() => brilliant3d().then(m => m.preloadBrilliant()).catch(() => {}), 3000);

window.__gambit = { S, makeMove, startBotGame, classifyNode, celebrate, playFX: (k) => playFX(k, wrapEl, { x: 0.6, y: 0.4 }),
  walkout: () => playWalkout({ pieceUrl: PIECE('w', 'q'), san: 'Qd8+', moveNo: 14, detail: 'queen sacrifice', coins: 25 }),
  brilliant: (piece = 'q', sac = true) => brilliant3d().then(m => m.playBrilliant3D({ piece, color: 'w', san: 'Qxh7+', moveNo: 14, sac, detail: 'queen sacrifice', coins: 25 })),
  great: (piece = 'n') => playGreatScene({ pieceUrl: PIECE('w', piece), piece, san: 'Nf5', moveNo: 12 }),
  // set up a position and play one move as if it got a given rating, cutscene included:
  // __gambit.demo('rnbqkb1r/pppp1ppp/5n2/4P3/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1', 'e5', 'f6', 'brilliant', 'n')
  demo: async (fen, from, to, kind = 'brilliant', sac = null) => {
    resetGame(); S.mode = 'bot'; S.myColor = 'w'; S.flipped = false; S.game = new Chess(fen); S.nodes = [{ fen }]; S.view = 0;
    buildSquares(); renderBoard(); renderBars(); renderSide();
    await new Promise(r => setTimeout(r, 400));
    const mv = S.game.move({ from, to, promotion: 'q' });
    const node = { fen: S.game.fen(), san: mv.san, move: mv, prevFen: fen };
    S.nodes.push(node); S.view = 1;
    const styl = {}; renderBoard(mv, styl); node.cls = { kind, sac, acc: 100 };
    const c = startMove({ el: styl.el, from: styl.from, to: styl.to, wrap: wrapEl, ghost: styl.ghost });
    await new Promise(r => setTimeout(r, 300));
    await c.go(kind); renderHighlights(); celebrate(1);
  },
  // checkmate scene: __gambit.mate() plays a quick scholar's mate as white, __gambit.mate(false) gets you mated
  mate: async (win = true) => {
    S.colorPick = 'w'; await startBotGame();
    const seq = win ? [['e2', 'e4'], ['e7', 'e5'], ['f1', 'c4'], ['b8', 'c6'], ['d1', 'h5'], ['g8', 'f6'], ['h5', 'f7']] : [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']];
    for (const [f, t] of seq.slice(0, -1)) { const prevFen = S.game.fen(); const mv = S.game.move({ from: f, to: t }); S.nodes.push({ fen: S.game.fen(), san: mv.san, uci: f + t, move: mv, prevFen, cls: { kind: 'book', acc: 100 } }); }
    S.view = S.nodes.length - 1; renderBoard(); renderSide();
    await new Promise(r => setTimeout(r, 500));
    const [f, t] = seq[seq.length - 1];
    makeMove({ from: f, to: t }, win);
  },
  // fly a piece with a given rating's movement on the current board: __gambit.moveAs('blunder', 'e2', 'e4')
  moveAs: (kind, from, to) => { const el = [...piecesEl.children].find(e => e.dataset.sq === from); if (!el) return; const c = startMove({ el, from: sqXY(from), to: sqXY(to), wrap: wrapEl }); return new Promise(r => setTimeout(r, 400)).then(() => c.go(kind)); },
}; // for testing
