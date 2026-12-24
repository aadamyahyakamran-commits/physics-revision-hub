import { guardZoom } from '../../core/input.js';
import { Chess } from 'chess.js';
import { esc, toast, coinToast, modal, fmt } from '../../core/ui.js';
import { mountShell, Music, xpLine } from '../../core/shell.js';
import { addXP, track, hasUnlock, levelFor } from '../../core/progress.js';
import { best, saveBest, versus, scoreTable } from '../../core/run.js';
import { blip } from '../../core/audio.js';
import { getQuality } from '../../core/quality.js';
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
import { BOTS, QUIPS, pick, botAvatar } from './bots.js';
import { THEMES, boardImage } from './themes.js';
import './style.css';
guardZoom();

const shell = mountShell({ topic: 'Logic', accent: '#e9b44c' });
document.title = 'Logic · Physics Revision Hub';

const PIECE = (c, t) => `../pieces/${c}${t.toUpperCase()}.svg`;
const FILES = 'abcdefgh';
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const FX_KINDS = new Set(['brilliant', 'great', 'best', 'blunder']);

// ---------------- state
const S = {
  game: new Chess(),
  nodes: [],          // [{fen}] then per ply {fen, san, uci, move, cls}
  view: 0,            // ply index being shown
  mode: 'menu',       // menu | bot | friend
  myColor: 'w',
  flipped: false,
  bot: BOTS[3],
  colorPick: 'w',
  selected: null,
  over: null,
  fxMode: localStorage.getItem('gambit_fx') || 'all',
  fxBusyUntil: 0,
  room: null,
  opp: null,          // {name, rating, photo}
  tc: { base: 300, inc: 0 },
  clocks: null,
  tab: localStorage.getItem('gambit_tab') || 'bots',
  d3: localStorage.getItem('gambit_view') === '3d', theme: localStorage.getItem('gambit_board') || 'classic', pz: null, rush: null,
  hintSq: null,
  rated: true,
};
const analysisEngine = new Engine();
let botEngine = null;
const cache = new Map();
const analyse = fen => { if (!cache.has(fen)) cache.set(fen, analysisEngine.analyse(fen, { multipv: 2, movetime: 380 })); return cache.get(fen); };

// ---------------- layout
const app = document.createElement('div');
app.className = 'gm';
app.innerHTML = `
  <div class="v3" id="v3"></div>
  <div class="title" id="title"></div>
  <div class="left">
    <div class="pbar" id="pTop"></div>
    <div class="board-area">
      <div class="evalbar" id="evalbar"><div class="fill"></div><span>0.0</span></div>
      <div class="board-wrap" id="bwrap"><div class="board" id="board"></div><div class="pieces" id="pieces"></div><svg class="arrows" id="arrows" viewBox="0 0 8 8"></svg></div>
    </div>
    <div class="pbar" id="pBot"></div>
  </div>
  <aside class="side" id="side"></aside>`;
document.body.appendChild(app);
const boardEl = app.querySelector('#board');
const piecesEl = app.querySelector('#pieces');
const wrapEl = app.querySelector('#bwrap');
const sideEl = app.querySelector('#side');
// ---------------- the 3D board (behind the menu, and for playing on if you pick it)
let v3 = null; const v3El = app.querySelector('#v3'), in3 = () => S.d3 && v3 && S.mode !== 'menu';
let v3P = null; const load3 = () => v3P ||= import('./view3d.js').then(m => m.Board3D.make(v3El, getQuality())).then(b => { v3 = b; v3.onDraw = placeBadge; return b; }).catch(e => { console.warn('3D board unavailable', e); toast('The 3D board can\'t run here'); v3P = null; S.d3 = false; });
// the flat board is the normal one; the 3D set is only downloaded when someone switches to it
async function use3(on) { S.d3 = on; localStorage.setItem('gambit_view', on ? '3d' : '2d'); if (on && !v3) { renderSide(); await load3(); } layout(); buildSquares(); if (S.mode === 'menu') attract(); else { renderBoard(); renderBars(); } renderSide(); }
function layout() {
  const menu = S.mode === 'menu'; app.classList.toggle('gmenu', menu); app.classList.toggle('m3', menu && S.d3 && !!v3); app.classList.toggle('d3', in3()); app.classList.toggle('pz', S.mode === 'puzzle'); if (!v3) return;
  v3.on = (menu && S.d3) || in3(); v3.shift = innerWidth > 900 ? sideEl.offsetWidth * 0.8 : 0; v3.setMode(menu ? 'menu' : 'play'); v3.side = S.flipped ? -1 : 1; v3.resize(); if (!menu) v3.place(1, true);
}
addEventListener('resize', layout);
function applyTheme() { if (!hasUnlock('gambit', S.theme)) S.theme = 'classic'; app.classList.toggle('plain', THEMES[S.theme]?.kind === 'plain'); boardEl.style.backgroundImage = `url(${boardImage(S.theme)})`; const t = THEMES[S.theme] || THEMES.classic; app.style.setProperty('--cl', t.co[0]); app.style.setProperty('--cd', t.co[1]); }
// a famous game plays itself behind the menu
const SHOW = 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#'.split(' ');
let showT = 0; function attract() {
  clearTimeout(showT); if (S.mode !== 'menu') return; const g = new Chess(), three = S.d3 && v3; let i = 0; S.nodes = [{ fen: g.fen() }]; S.view = 0; if (three) { v3.marks([]); v3.set(g.fen()); } else renderBoard();
  const step = () => { if (S.mode !== 'menu') return; if (i >= SHOW.length) { showT = setTimeout(attract, 5000); return; } const m = g.move(SHOW[i++]); if (three) { v3.set(g.fen(), m); v3.marks([[m.from, 0, '#e9b44c', 0.22], [m.to, 0, '#e9b44c', 0.34]]); } else { S.nodes = [{ fen: g.fen() }, { fen: g.fen(), move: m }]; S.view = 1; renderPieces(g.fen(), m); renderHighlights(); } showT = setTimeout(step, 1900); }; showT = setTimeout(step, 1500);
}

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
  if (in3()) { v3.set(fen, anim || null); return; }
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
    el.classList.remove('last', 'sel', 'chk', 'hint');
    el.querySelectorAll('.dot,.ring').forEach(x => x.remove());
  }
  wrapEl.querySelectorAll('.badge-on').forEach(b => b.remove());
  const node = S.nodes[S.view];
  if (S.view > 0 && node.move) {
    sqEls[node.move.from].classList.add('last');
    sqEls[node.move.to].classList.add('last');
    if (node.cls || node.mark) {
      const b = document.createElement('div');
      b.className = 'badge-on';
      b.style.left = sqXY(node.move.to)[0] * 12.5 + '%';
      b.style.top = sqXY(node.move.to)[1] * 12.5 + '%';
      b.innerHTML = badgeSVG(node.mark || node.cls.kind, 40); b.dataset.sq = node.move.to;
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
  // the better move, drawn as an arrow, once you're looking back at a mistake
  const ar = app.querySelector('#arrows'), bad = node.cls && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(node.cls.kind) && (S.over || node.move.color === S.myColor), bu = bad ? node.cls.bestUci : null; ar.innerHTML = '';
  if (bu && !node.animating) { const [x1, y1] = sqXY(bu.slice(0, 2)), [x2, y2] = sqXY(bu.slice(2, 4)), dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, ex = x2 + 0.5 - ux * 0.38, ey = y2 + 0.5 - uy * 0.38; ar.innerHTML = `<path d="M${x1 + 0.5 + ux * 0.3} ${y1 + 0.5 + uy * 0.3}L${ex} ${ey}" stroke-width=".16"/><path class="h" d="M${ex + ux * 0.34} ${ey + uy * 0.34}L${ex - uy * 0.24} ${ey + ux * 0.24}L${ex + uy * 0.24} ${ey - ux * 0.24}Z"/>`; }
  if (in3()) {
    const L = []; if (S.view > 0 && node.move) L.push([node.move.from, 0, '#ffd23a', 0.26], [node.move.to, 0, '#ffd23a', 0.42]); if (g.inCheck()) for (const row of g.board()) for (const p of row) if (p?.type === 'k' && p.color === g.turn()) L.push([p.square, 3, '#ff2a1a', 0.95, 1.25]);
    if (S.selected && S.view === S.nodes.length - 1) { L.push([S.selected, 0, '#ffe27a', 0.6]); for (const m of S.game.moves({ square: S.selected, verbose: true })) L.push([m.to, m.captured ? 2 : 1, m.captured ? '#ff6a4a' : '#fff3c4', 0.8]); } if (S.hintSq) for (const h of S.hintSq) L.push([h, 0, '#4aa8ff', 0.6]); if (bu && !node.animating) L.push([bu.slice(0, 2), 0, '#7bd88f', 0.5], [bu.slice(2, 4), 0, '#7bd88f', 0.7]);
    v3.marks(L); placeBadge();
  }
}
function placeBadge() { if (!in3()) return; const b = wrapEl.querySelector('.badge-on'); if (!b) return; const p = v3.list.find(q => q.sq === b.dataset.sq), [x, y] = v3.project(b.dataset.sq, p ? { p: 0.95, r: 1.0, n: 1.1, b: 1.25, q: 1.4, k: 1.6 }[p.t] : 0.4); b.style.cssText = `left:${x}px;top:${y}px`; }

function renderBoard(anim, styl) {
  renderPieces(S.nodes[S.view].fen, anim, styl);
  renderHighlights();
  renderEval();
}

async function renderEval() {
  if (S.mode === 'puzzle' || S.mode === 'menu') return;   // the bar is hidden there, so don't make the engine work
  const bar = app.querySelector('#evalbar');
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

function fmtClock(s) {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), sec = s % 60;
  return s < 20 ? `${m}:${sec.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.floor(sec)).padStart(2, '0')}`;
}

function renderBars() {
  const me = Account.user;
  const meHTML = `<span class="uav">${me?.photo ? `<img src="${esc(me.photo)}" referrerpolicy="no-referrer">` : esc((me?.name || 'G')[0])}</span>
    <div class="who"><b>${esc(me?.name || 'Guest')}</b><span>${S.mode === 'friend' ? 'Friend game' : S.mode === 'puzzle' ? 'Puzzle rating ' + (Account.data.chess.prating || 700) : Account.data.chess.rating}</span></div>`;
  let oppHTML; if (S.mode === 'puzzle') { app.querySelector('#pTop').innerHTML = `<div class="who"><b>${S.rush ? 'Puzzle ' + (S.rush.score + S.rush.missed.length + 1) : esc(S.pz?.t || 'Puzzle')}</b><span>Rated ${S.pz?.r || ''}</span></div><span class="turnc">${S.myColor === 'w' ? 'White' : 'Black'} to play</span>`; app.querySelector('#pBot').innerHTML = meHTML; return; }
  if (S.mode === 'friend' && S.opp) oppHTML = `<span class="uav" style="background:var(--cyan)">${S.opp.photo ? `<img src="${esc(S.opp.photo)}" referrerpolicy="no-referrer">` : esc((S.opp.name || '?')[0])}</span><div class="who"><b>${esc(S.opp.name)}</b><span>${esc(S.opp.rating ?? '')}</span></div>`;
  else if (S.mode === 'friend') oppHTML = `<span class="uav" style="background:#333;color:#aaa">?</span><div class="who"><b>Waiting for friend…</b><span>Share the room code</span></div>`;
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
  if (S.mode === 'menu') return renderMenu();
  return renderGamePanel();
}

const RANKC = [[0, 'Beginner'], [600, 'Novice'], [900, 'Club player'], [1200, 'Strong club player'], [1500, 'Expert'], [1800, 'Master'], [2200, 'Grandmaster']];
const titleOf = r => RANKC.filter(x => r >= x[0]).pop()[1];
function renderMenu() {
  const ch = Account.data.chess, beaten = new Set(ch.beaten), next = BOTS.find(b => !beaten.has(b.id)) || BOTS[BOTS.length - 1], b = S.bot;
  app.querySelector('#title').innerHTML = `<h1>GAMBIT</h1><p>Every move you play gets judged.</p><div class="me"><b>${ch.rating}</b><span>${titleOf(ch.rating)}<br>${ch.wins} won · ${ch.losses} lost · ${ch.draws} drawn</span></div>`;
  const colors = `<div class="colors">${['w', 'r', 'b'].map(c => `<button data-col="${c}" class="${S.colorPick === c ? 'on' : ''}" aria-label="${{ w: 'White', r: 'Random', b: 'Black' }[c]}">${c === 'r' ? '<i class="half"><img src="../pieces/wK.svg"><img src="../pieces/bK.svg"></i>' : `<img src="../pieces/${c}K.svg">`}</button>`).join('')}</div>`;
  const look = `<div class="look"><div class="seg2">${[['0', 'Flat'], ['1', '3D']].map(([v, n]) => `<button data-d3="${v}" class="${S.d3 === (v === '1') ? 'on' : ''}">${n}</button>`).join('')}</div>${S.d3 ? '' : `<div class="ths">${Object.entries(THEMES).map(([k, t]) => `<button data-th="${k}" class="${S.theme === k ? 'on' : ''} ${hasUnlock('gambit', k) ? '' : 'lk'}" title="${t.name}${hasUnlock('gambit', k) ? '' : ', level ' + levelFor('gambit', k)}" style="background:linear-gradient(135deg, ${t.co[0]} 50%, ${t.co[1]} 50%)"></button>`).join('')}</div>`}</div>`;
  const pz = `<div class="rshm"><h3>Puzzle Rush</h3><p>Three minutes, three lives. Solve as many as you can. Streaks buy you extra time.</p><div class="pzm"><div class="pzr"><b>${best('gambit_rush')}</b><span>best rush</span></div></div></div><h4>Take your time</h4><div class="pzm"><div class="pzr"><b>${ch.prating || 700}</b><span>puzzle rating</span></div><div class="pzr"><b>${ch.psolved || 0}</b><span>solved</span></div><div class="pzr"><b>${ch.pbest || 0}</b><span>best streak</span></div><p>Positions from real engine games where one move wins and everything else doesn't. They get harder as you get better.</p></div>`;
  sideEl.innerHTML = `<div class="tabs">${[['bots', 'Bots'], ['puzzle', 'Puzzles'], ['friend', 'Friend']].map(([k, n]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${S.tab === 'bots' ? `<div class="foe" style="--b:${b.bg}">${botAvatar(b, 92)}<div><b>${esc(b.name)}</b><em>${b.rating}</em><span>${esc(b.blurb)}</span></div></div>
      <div class="bd ladder">${BOTS.map(x => `<button class="bot ${x.id === b.id ? 'on' : ''} ${beaten.has(x.id) ? 'done' : ''}" data-bot="${x.id}">${botAvatar(x, 34)}<b>${esc(x.name)}</b>${beaten.has(x.id) ? '<i>beaten</i>' : x === next ? '<i class="nx">next up</i>' : ''}<span>${x.rating}</span></button>`).join('')}</div>
      <div class="ft col">${colors}${look}<button class="play" id="playBot">PLAY</button></div>`
    : S.tab === 'puzzle' ? `<div class="bd">${pz}</div><div class="ft col">${look}<button class="btn" id="playPz">Solve one at a time</button><button class="play" id="playRush">RUSH</button></div>`
    : `<div class="bd"><h4>Clock</h4><div class="seg2 wrap" id="tcSeg">${[[60, 0, '1 min'], [180, 2, '3 | 2'], [300, 0, '5 min'], [600, 0, '10 min'], [0, 0, 'None']].map(([x, i, l]) => `<button data-tc="${x},${i}" class="${S.tc.base === x && S.tc.inc === i ? 'on' : ''}">${l}</button>`).join('')}</div>
      <h4>Have a code?</h4><form id="joinF"><input id="code" maxlength="5" placeholder="Room code" autocomplete="off"><button>Join</button></form><p class="note">Friend games don't change your rating.</p></div><div class="ft col">${colors}${look}<button class="play" id="host">CREATE ROOM</button></div>`}`;
  const on = (q, f) => sideEl.querySelectorAll(q).forEach(el => el.onclick = () => f(el));
  on('[data-tab]', b => { S.tab = b.dataset.tab; localStorage.setItem('gambit_tab', S.tab); renderSide(); }); on('[data-bot]', b => { S.bot = BOTS.find(x => x.id === b.dataset.bot); const t = sideEl.querySelector('.bd').scrollTop; renderSide(); sideEl.querySelector('.bd').scrollTop = t; });
  on('[data-col]', b => { S.colorPick = b.dataset.col; renderSide(); }); on('[data-tc]', b => { const [x, y] = b.dataset.tc.split(',').map(Number); S.tc = { base: x, inc: y }; renderSide(); });
  on('[data-d3]', b => use3(b.dataset.d3 === '1')); on('[data-th]', b => { const id = b.dataset.th; if (!hasUnlock('gambit', id)) { toast(`${THEMES[id].name} board unlocks at level ${levelFor('gambit', id)}`); return; } S.theme = id; localStorage.setItem('gambit_board', id); applyTheme(); renderSide(); });
  on('#playBot', startBotGame); on('#playPz', startPuzzle); on('#playRush', startRush); on('#host', hostFriend); sideEl.querySelector('#joinF')?.addEventListener('submit', e => { e.preventDefault(); joinFriend(sideEl.querySelector('#code').value); });
  if (S.tab === 'bots' && !renderMenu.done) { renderMenu.done = true; sideEl.querySelector('.bot.on')?.scrollIntoView({ block: 'center' }); }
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
    try { const g = new Chess(S.nodes[S.view - 1].fen); const m = g.move({ from: n.cls.bestUci.slice(0, 2), to: n.cls.bestUci.slice(2, 4), promotion: n.cls.bestUci[4] }); extra = `. ${esc(m.san)} was better`; } catch {}
  }
  return `<div class="lastinfo">${badgeSVG(n.cls.kind, 30)}<div><b style="color:${k.color}">${esc(n.san)} is ${n.cls.kind === 'best' ? 'the' : /^[aeiou]/i.test(k.label) ? 'an' : 'a'} ${k.label.toLowerCase()}${['blunder', 'mistake', 'inaccuracy', 'miss'].includes(n.cls.kind) ? '' : ' move'}</b><span>${n.cls.forced ? 'Only legal move' : coach(n, S.nodes[S.view - 1]) + extra}</span></div></div>`;
}

// one plain sentence on why a move got its rating, read off the engine's best reply
const PN = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
function coach(n) {
  const k = n.cls.kind, a = n.after?.lines?.[0], b = n.before?.lines?.[0]; try {
    if (['blunder', 'mistake', 'inaccuracy', 'miss'].includes(k)) {
      if (b?.mate > 0 && !(a?.mate < 0)) return `You had mate in ${b.mate}`.replace('You', n.move.color === S.myColor ? 'You' : 'They'); if (a?.mate > 0) return `This allows mate in ${a.mate}`;
      if (a?.move) { const g = new Chess(n.fen), m = g.move({ from: a.move.slice(0, 2), to: a.move.slice(2, 4), promotion: a.move[4] }); if (m.captured && VAL[m.captured] >= 1 && !n.move.captured) return `${esc(m.san)} now wins a ${PN[m.captured]}`; if (k !== 'inaccuracy') return `It runs into ${esc(m.san)}`; } return 'A little loose';
    }
    if (k === 'best' || k === 'great') return a?.mate < 0 ? `Forces mate in ${Math.abs(a.mate)}` : k === 'great' ? 'The only move that keeps it going' : 'The strongest move here'; if (k === 'brilliant') return 'Gives something up to win more'; if (k === 'book') return 'A known opening move'; if (k === 'excellent') return 'Almost as good as it gets'; return 'Solid';
  } catch { return `Accuracy ${n.cls.acc.toFixed(0)}%`; }
}
function renderGamePanel() {
  if (S.mode === 'puzzle') return renderPuzzlePanel();
  const vsName = S.mode === 'bot' ? S.bot.name : (S.opp?.name || 'friend');
  const waiting = S.mode === 'friend' && !S.opp;
  sideEl.innerHTML = `
    <div class="hd"><h2>${S.over ? esc(S.over.title) : esc(vsName)}</h2><p>${S.over ? 'By ' + esc(S.over.reason) : S.mode === 'friend' ? `Room ${esc(S.room?.code || '')}${S.room?.isHost ? ' · you host' : ''}` : `${S.myColor === 'w' ? 'White' : 'Black'} · rated`}</p></div>
    <div class="bd">
      ${waiting ? `<div class="label" style="margin-top:0">Room code</div><div class="code">${esc(S.room?.code || '…')}</div><p class="chat">Send this code to your friend. They open Friend on this page and type it in.</p>` : ''}
      ${S.over ? reviewHTML() : ''}
      ${waiting ? '' : lastInfoHTML()}
      <div class="moves" id="moves">${moveListHTML()}</div>
    </div>
    <div class="ft">
      ${S.over ? `<button class="play" id="again">REMATCH</button><button class="btn" id="menu">Menu</button>`
      : `${S.mode === 'bot' ? `<button class="btn small" id="hint">Hint</button><button class="btn small" id="undo">Takeback</button>` : `<button class="btn small" id="draw" ${waiting ? 'disabled' : ''}>Offer draw</button>`}
         <button class="btn small danger" id="resign" ${waiting ? 'disabled' : ''}>Resign</button>`}
      <button class="btn small ghost" id="flip" title="Flip board">⇅ Flip</button>
      ${in3() ? '' : `<button class="btn small ghost" id="fxb" title="Move animations">FX: ${S.fxMode}</button>`}<button class="btn small ghost" id="b3">${S.d3 ? 'Flat' : '3D'}</button>
    </div>`;
  sideEl.querySelectorAll('[data-ply]').forEach(m => m.onclick = () => goto(+m.dataset.ply));
  const mv = sideEl.querySelector('#moves'); const cur = mv.querySelector('.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' }); else mv.parentElement.scrollTop = 1e6;
  sideEl.querySelector('#flip').onclick = () => { S.flipped = !S.flipped; buildSquares(); layout(); renderBoard(); renderBars(); };
  sideEl.querySelector('#b3')?.addEventListener('click', () => use3(!S.d3)); if (S.over) graphClicks();
  const fxb = sideEl.querySelector('#fxb'); if (fxb) fxb.onclick = () => { S.fxMode = { all: 'mine', mine: 'off', off: 'all' }[S.fxMode]; localStorage.setItem('gambit_fx', S.fxMode); renderSide(); };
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
  return `${evalGraph()}
    <div class="review">
      <div style="text-align:center;font-weight:700">${esc(wName)}</div><div></div><div style="text-align:center;font-weight:700">${esc(bName)}</div>
      <div class="acc" style="color:#fff">${avg(acc.w).toFixed(1)}</div><div class="c" style="font-size:11px;color:var(--dim)">ACC</div><div class="acc" style="background:#0d0e13;color:#ddd">${avg(acc.b).toFixed(1)}</div>
      ${ORDER.filter(k => stats.w[k] || stats.b[k]).map(k => `<div class="c" style="color:${KINDS[k].color}">${stats.w[k] || 0}</div><div class="k" title="${KINDS[k].label}">${badgeSVG(k, 22)}</div><div class="c" style="color:${KINDS[k].color}">${stats.b[k] || 0}</div>`).join('')}
    </div><div class="label">Moves</div>`;
}

// how the game swung: white's advantage move by move, click to jump there
const whiteCp = n => { const g = new Chess(n.fen); if (g.isCheckmate()) return g.turn() === 'w' ? -1500 : 1500; if (g.isGameOver()) return 0; const l = n.after?.lines?.[0]; if (!l) return null; const c = l.mate != null ? (l.mate > 0 ? 1500 : -1500) : l.cp; return (g.turn() === 'w' ? 1 : -1) * Math.max(-1500, Math.min(1500, c)); };
function evalGraph() {
  const v = S.nodes.map((n, i) => i ? whiteCp(n) : 20), n = v.length; if (n < 3) return ''; let last = 20; const y = v.map(c => { if (c == null) c = last; last = c; return 50 - 46 * (2 / (1 + Math.exp(-0.0045 * c)) - 1); }), X = i => i / (n - 1) * 300, line = y.map((q, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${q.toFixed(1)}`).join('');
  return `<svg class="graph" viewBox="0 0 300 100" preserveAspectRatio="none"><path d="${line}L300,100L0,100Z" fill="#f2ede4"/><path d="M0,50H300" stroke="#e9b44c66" vector-effect="non-scaling-stroke"/><path d="M${X(S.view)},0V100" stroke="#e9b44c" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="gdots">${S.nodes.map((q, i) => q.cls && ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(q.cls.kind) ? `<i style="left:${X(i) / 3}%;top:${y[i]}%;background:${KINDS[q.cls.kind].color}"></i>` : '').join('')}</div>`;
}
function graphClicks() { const g = sideEl.querySelector('.graph'); if (g) g.onclick = e => { const r = g.getBoundingClientRect(); goto(Math.round((e.clientX - r.left) / r.width * (S.nodes.length - 1))); }; }

// ---------------- puzzles
let PZ = null; const loadPZ = () => PZ ||= fetch('../puzzles.json').then(r => r.json());
async function startPuzzle() {
  let all; try { all = await loadPZ(); } catch { PZ = null; toast('Puzzles could not load. Try again in a moment'); return; } const ch = Account.data.chess, r = ch.prating || 700, seen = new Set(ch.pseen || []); let pool = all.map((p, i) => [p, i]).filter(([, i]) => !seen.has(i)); if (!pool.length) { Account.update(d => { d.chess.pseen = []; }); pool = all.map((p, i) => [p, i]); }
  pool.sort((a, b) => Math.abs(a[0][2] - r) - Math.abs(b[0][2] - r)); const [p, i] = pool[(Math.random() * Math.min(8, pool.length)) | 0]; S.rush = null; setPuzzle(p, i, 700);
}
function setPuzzle(p, i, wait) {
  const mv = p[1].split(' '), was = S.flipped, inPz = S.mode === 'puzzle';
  resetGame(); S.mode = 'puzzle'; S.clocks = null; S.game = new Chess(p[0]); S.nodes = [{ fen: p[0] }]; S.myColor = S.game.turn() === 'w' ? 'b' : 'w'; S.flipped = S.myColor === 'b'; S.pz = { i, line: mv, at: 0, r: p[2], t: p[3], state: 'wait', miss: 0, key: performance.now() }; if (S.rush && inPz) { if (was !== S.flipped) { buildSquares(); layout(); } renderBoard(); renderBars(); renderSide(); } else enter(); const k = S.pz.key;
  setTimeout(() => { if (S.pz?.key !== k) return; pzPlay(mv[0]); S.pz.at = 1; S.pz.state = 'go'; if (!S.rush) renderSide(); }, wait);
}
// ---------------- puzzle rush: three minutes, three lives, puzzles that keep getting harder
const RUSH_T = 180, BONUS = [[5, 3], [10, 5], [20, 7], [30, 10]]; let rushT = 0;
async function startRush() {
  let all; try { all = await loadPZ(); } catch { PZ = null; toast('Puzzles could not load. Try again in a moment'); return; }
  S.rush = { all, used: new Set(), left: RUSH_T, lives: 3, score: 0, moves: 0, combo: 0, top: 0, missed: [], on: true, go: false, last: performance.now(), key: performance.now() }; rushNext(); clearInterval(rushT); rushT = setInterval(rushTick, 100); Music.play('gambit', 0.6);
}
function rushNext() {
  const R = S.rush; if (!R?.on) return; const want = 470 + R.score * 26, pool = R.all.map((p, i) => [p, i]).filter(([, i]) => !R.used.has(i)).sort((a, b) => Math.abs(a[0][2] - want) - Math.abs(b[0][2] - want)), [p, i] = pool[(Math.random() * Math.min(12, pool.length)) | 0]; R.used.add(i); setPuzzle(p, i, R.score || R.lives < 3 ? 260 : 700);
}
function rushTick() {
  const R = S.rush; if (!R?.on || S.mode !== 'puzzle') { clearInterval(rushT); return; } const now = performance.now(), dt = Math.min(0.5, (now - R.last) / 1000); R.last = now; if (!R.go) { if (S.pz?.state === 'go') R.go = true; return; }
  const was = Math.ceil(R.left); R.left -= dt; if (R.left <= 0) { R.left = 0; return rushEnd(); } const s = Math.ceil(R.left); if (s !== was) { if (s <= 10) blip(s <= 3 ? 880 : 660, 0.06, { vol: 0.09 }); const c = sideEl.querySelector('.rt'); if (c) { c.textContent = fmtClock(s); c.classList.toggle('low', s <= 15); } } const bar = sideEl.querySelector('.rb u'); if (bar) bar.style.width = Math.min(100, R.left / RUSH_T * 100) + '%';
}
function rushRight() {
  const R = S.rush; R.combo++; R.moves++; R.top = Math.max(R.top, R.combo); const b = BONUS.find(x => x[0] === R.combo) || (R.combo > 30 && R.combo % 10 === 0 ? [R.combo, 10] : null); blip(520 * 2 ** (Math.min(24, R.combo) / 12), 0.12, { vol: 0.1 }); if (b) { R.left += b[1]; rushPop(`+${b[1]} s`, 'g'); [784, 1047, 1319].forEach((f, k) => blip(f, 0.2, { at: k * 0.06, vol: 0.1, wet: 0.3 })); }
}
function rushPop(t, c = '') { const e = document.createElement('div'); e.className = 'rpop ' + c; e.textContent = t; wrapEl.append(e); setTimeout(() => e.remove(), 900); }
function rushWrong() { const R = S.rush; R.lives--; R.combo = 0; R.missed.push(S.pz.i); S.pz.state = 'done'; blip(150, 0.35, { type: 'sawtooth', vol: 0.12, slide: 0.5 }); wrapEl.classList.remove('nope'); void wrapEl.offsetWidth; wrapEl.classList.add('nope'); const want = S.pz.line[S.pz.at], k = R.key; S.selected = null; S.hintSq = [want.slice(0, 2), want.slice(2, 4)]; renderBoard(); renderSide(); setTimeout(() => { if (S.rush?.key !== k || !S.rush.on) return; R.lives > 0 ? rushNext() : rushEnd(); }, 850); }
function rushDone() { const R = S.rush, k = R.key; R.score++; S.pz.state = 'done'; track('gambit', 'puzzles'); renderSide(); const n = sideEl.querySelector('.rs'); n?.classList.add('bump'); if (R.score % 10 === 0) rushPop(R.score, 'big'); setTimeout(() => { if (S.rush?.key === k && R.on) rushNext(); }, 230); }
function rushEnd() {
  const R = S.rush; if (!R.on) return; R.on = false; clearInterval(rushT); S.pz.state = 'done'; const before = Account.data.lvlxp || 0; R.res = saveBest('gambit_rush', R.score); R.xp = 40 + R.score * 14 + (R.res.fresh ? 60 : 0); R.before = before; addXP(R.xp); Account.addCoins(10 + R.score * 3); R.res.fresh ? sfx.great() : sfx.end(); Music.intensity(0.15); renderSide();
}
function renderRush() {
  const R = S.rush, hearts = `<span class="lvs">${[0, 1, 2].map(i => `<i class="${i < R.lives ? '' : 'x'}"></i>`).join('')}</span>`;
  if (R.on) { const nb = BONUS.find(x => x[0] > R.combo) || [Math.ceil((R.combo + 1) / 10) * 10, 10], b = best('gambit_rush'); sideEl.innerHTML = `<div class="rush"><div class="rt ${R.left <= 15 ? 'low' : ''}">${fmtClock(Math.ceil(R.left))}</div><div class="rb"><u style="width:${Math.min(100, R.left / RUSH_T * 100)}%"></u></div><div class="rs">${R.score}</div><p>${b ? (R.score > b ? 'New best!' : `${b - R.score + 1} more beats your best`) : 'solved'}</p>${hearts}<div class="cmb"><span>${R.combo ? R.combo + ' right in a row' : 'Get a streak going'}</span><em>+${nb[1]} s at ${nb[0]}</em><i><u style="width:${R.combo / nb[0] * 100}%"></u></i></div><p class="tp">${S.myColor === 'w' ? 'White' : 'Black'} to play</p></div><div class="ft"><button class="btn small ghost" id="rq">Give up</button></div>`; sideEl.querySelector('#rq').onclick = rushEnd; return; }
  sideEl.innerHTML = `<div class="rush end"><h2>${R.res.fresh ? 'New best' : R.left <= 0 ? 'Time' : 'Out of lives'}</h2><div class="rs">${R.score}</div><p>${esc(versus(R.res, R.score))}</p><p>Longest streak ${R.top} · ${R.missed.length} missed</p>${xpLine(R.before, R.xp)}<h4>Top rushes</h4><div class="rl"></div></div><div class="ft col"><button class="play" id="ra">AGAIN</button><div class="two2">${R.missed.length ? '<button class="btn" id="rm">Try the ones you missed</button>' : ''}<button class="btn ghost" id="rx">Menu</button></div></div>`;
  sideEl.querySelector('#ra').onclick = startRush; sideEl.querySelector('#rx').onclick = toMenu; sideEl.querySelector('#rm')?.addEventListener('click', () => { const q = [...new Set(R.missed)]; S.redo = { q, all: R.all }; S.rush = null; redo(); }); if (!R.sent) { R.sent = 1; } scoreTable(sideEl.querySelector('.rl'), 'gambit_rush', R.score);
}
function redo() { const D = S.redo; if (!D?.q.length) { S.redo = null; return toMenu(); } const i = D.q.shift(); setPuzzle(D.all[i], i, 700); S.pz.scored = true; }
function pzPlay(u, mark) { const prevFen = S.game.fen(), m = S.game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }); S.nodes.push({ fen: S.game.fen(), san: m.san, uci: u, move: m, prevFen, mark }); S.view = S.nodes.length - 1; S.selected = null; S.hintSq = null; renderBoard(m); if (m.captured) sfx.capture(); else sfx.move(); if (S.game.inCheck()) setTimeout(() => sfx.check(), 60); return m; }
function pzTry(from, to, promo) {
  const P = S.pz, want = P.line[P.at], u = from + to + (promo || ''); if (P.state !== 'go') return; const g = new Chess(S.game.fen()); let m; try { m = g.move({ from, to, promotion: promo || 'q' }); } catch { return; }
  if (u === want || u === want.slice(0, 4) || g.isCheckmate()) {
    pzPlay(u, 'best'); v3 && in3() && v3.pulse(to, '#81b64c'); P.at++; const k = P.key; if (S.rush) rushRight(); if (P.at >= P.line.length || g.isCheckmate()) return S.rush ? rushDone() : pzDone(true); P.state = 'wait'; blip(740, 0.12, { vol: 0.1 }); renderSide(); setTimeout(() => { if (S.pz?.key !== k) return; pzPlay(P.line[P.at++]); P.state = 'go'; renderSide(); }, S.rush ? 300 : 650);
  } else if (S.rush) rushWrong(); else {
    P.miss++; blip(180, 0.25, { type: 'sawtooth', vol: 0.09, slide: 0.6 }); S.selected = null; wrapEl.classList.remove('nope'); void wrapEl.offsetWidth; wrapEl.classList.add('nope'); if (P.miss === 1) pzScore(false); P.said = `${m.san} isn't it`; renderBoard(); renderSide();
  }
}
function pzScore(ok) { const P = S.pz; if (P.scored) return; P.scored = true; const r = Account.data.chess.prating || 700, d = Math.round(32 * ((ok ? 1 : 0) - 1 / (1 + 10 ** ((P.r - r) / 400)))); P.delta = d; Account.update(a => { const c = a.chess; c.prating = Math.max(300, r + d); c.pseen = [...(c.pseen || []), P.i].slice(-600); if (ok) { c.psolved = (c.psolved || 0) + 1; c.pstreak = (c.pstreak || 0) + 1; c.pbest = Math.max(c.pbest || 0, c.pstreak); } else c.pstreak = 0; }); renderBars(); }
function pzDone(ok) { const P = S.pz; P.state = 'done'; P.ok = ok && !P.miss && !P.gave; if (P.ok) { if (!P.scored) pzScore(true); track('gambit', 'puzzles'); const st = Account.data.chess.pstreak, xp = 35 + Math.min(10, st) * 5; addXP(xp); Account.addCoins(8); P.xp = xp; sfx.best(); if (st && st % 5 === 0) { P.said = `${st} in a row`; sfx.great(); } } S.nodes[S.nodes.length - 1].mark = P.ok ? (P.line.length > 5 ? 'great' : 'best') : 'good'; renderHighlights(); renderSide(); }
function pzReveal() { const P = S.pz; if (P.state === 'done') return; P.gave = true; pzScore(false); P.state = 'wait'; const k = P.key, step = () => { if (S.pz?.key !== k) return; if (P.at >= P.line.length) return pzDone(false); pzPlay(P.line[P.at++], P.at % 2 ? undefined : 'best'); setTimeout(step, 900); }; step(); renderSide(); }
function renderPuzzlePanel() {
  if (S.rush) return renderRush(); const P = S.pz, st = Account.data.chess.pstreak || 0, done = P.state === 'done';
  sideEl.innerHTML = `<div class="hd"><h2>${done ? (P.ok ? 'Solved' : P.gave ? 'Here\'s the idea' : 'Got there') : 'Find the move'}</h2><p>${done ? `${P.t} · rating ${P.delta >= 0 ? '+' : ''}${P.delta ?? 0}${P.xp ? ` · +${P.xp} XP` : ''}` : P.said ? esc(P.said) + '. Look again' : `One move for ${S.myColor === 'w' ? 'White' : 'Black'} wins. The rest don't`}</p></div>
    <div class="bd"><div class="streak"><b>${st}</b><span>in a row</span></div><div class="moves">${pzMoves()}</div></div>
    <div class="ft">${done ? '<button class="play" id="nx">NEXT</button>' : '<button class="btn" id="hi">Hint</button><button class="btn" id="sh">Show me</button>'}<button class="btn small ghost" id="b3">${S.d3 ? 'Flat' : '3D'}</button><button class="btn small ghost" id="mn">Menu</button></div>`;
  const on = (q, f) => sideEl.querySelector(q)?.addEventListener('click', f); on('#nx', nextPz); on('#mn', toMenu); on('#sh', pzReveal); on('#hi', () => { if (P.state !== 'go') return; if (!P.scored) pzScore(false); P.gave = true; S.hintSq = [P.line[P.at].slice(0, 2)]; renderHighlights(); }); on('#b3', () => use3(!S.d3));
}
const nextPz = () => S.redo ? redo() : startPuzzle();
const pzMoves = () => S.nodes.slice(1).map((n, i) => `<span class="m ${S.view === i + 1 ? 'cur' : ''}">${i % 2 ? badgeSVG('best', 16) : ''}${esc(n.san)}</span>`).join('');

// ---------------- game flow
function enter() { clearTimeout(showT); layout(); buildSquares(); renderBoard(); renderBars(); renderSide(); shell.hide(false); Music.play('gambit', 0.3); }
function resetGame() {
  S.game = new Chess();
  S.nodes = [{ fen: S.game.fen() }];
  S.view = 0; S.selected = null; S.over = null; S.hintSq = null;
  wrapEl.querySelectorAll('.banner,.promo,.fx-layer').forEach(x => x.remove());
}

function toMenu() {
  S.room?.close(); S.room = null; S.mode = 'menu'; S.opp = null; S.clocks = null; stopClock();
  resetGame(); S.pz = null; S.rush = S.redo = null; clearInterval(rushT); S.flipped = false; S.myColor = 'w'; layout(); buildSquares(); renderBoard(); renderBars(); renderSide(); attract(); Music.play('gambit', 0.15);
}

async function startBotGame() {
  resetGame();
  S.mode = 'bot';
  S.clocks = null;
  S.myColor = S.colorPick === 'r' ? (Math.random() < .5 ? 'w' : 'b') : S.colorPick;
  S.flipped = S.myColor === 'b';
  if (!botEngine) botEngine = new Engine();
  botEngine.newGame();
  enter();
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
  if (S.bot.random && Math.random() < S.bot.random) {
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
  const minDelay = 450 + Math.random() * 500;
  const wait = Math.max(minDelay - (performance.now() - t0), 0);
  await new Promise(r => setTimeout(r, wait));
  // let the player's own move get rated (and any walkout finish) before replying
  for (let k = 0; k < 600 && (performance.now() < S.fxBusyUntil || !S.nodes[S.nodes.length - 1].cls); k++) await new Promise(r => setTimeout(r, 100));
  if (S.nodes !== gameRef || S.game.fen() !== fen || S.over) return;
  makeMove({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }, false);
}

function makeMove(mv, byMe, remote = false) {
  let move;
  try { move = S.game.move(mv); } catch { return null; }
  if (!move) return null;
  const prevFen = S.nodes[S.nodes.length - 1].fen;
  const node = { fen: S.game.fen(), san: move.san, uci: move.from + move.to + (move.promotion || ''), move, prevFen, legalCount: new Chess(prevFen).moves().length };
  S.nodes.push(node);
  const atLive = S.view === S.nodes.length - 2;
  if (atLive) S.view = S.nodes.length - 1;
  S.selected = null; S.hintSq = null;
  if (S.clocks && S.nodes.length > 2) S.clocks[move.color] += S.tc.inc;
  if (move.captured) sfx.capture(); else if (move.flags.includes('k') || move.flags.includes('q')) sfx.castle(); else sfx.move();
  if (S.game.inCheck()) setTimeout(() => sfx.check(), 60);
  const styl = atLive && S.fxMode !== 'off' && !in3() ? {} : null;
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
  } else clsP.then(() => { if (in3() && S.view === idx && node.cls) { const big = ['brilliant', 'great', 'blunder'].includes(node.cls.kind); v3.pulse(node.move.to, KINDS[node.cls.kind].color, big); S.fxBusyUntil = Math.max(S.fxBusyUntil, performance.now() + (big ? 900 : 350)); } celebrate(idx); });
  // game end?
  if (S.game.isGameOver()) {
    if (S.game.isCheckmate()) endGame(move.color, 'checkmate');
    else endGame(null, S.game.isStalemate() ? 'stalemate' : S.game.isInsufficientMaterial() ? 'insufficient material' : S.game.isThreefoldRepetition() ? 'repetition' : '50-move rule');
  } else if (S.mode === 'bot') botTurn();
  if (S.clocks) startClock();
  return move;
}

async function classifyNode(i) {
  const nodes = S.nodes;
  const node = nodes[i];
  const before = await analyse(node.prevFen);
  const g = new Chess(node.fen);
  const over = g.isCheckmate() ? 'mate' : g.isGameOver() ? 'draw' : null;
  const after = over ? null : await analyse(node.fen);
  if (S.nodes !== nodes) return;
  node.before = before; node.after = after;
  const sanHistory = nodes.slice(1, i + 1).map(n => n.san);
  node.cls = classify({ fenBefore: node.prevFen, fenAfter: node.fen, move: node.move, uci: node.uci, before, after, sanHistory, prevKind: nodes[i - 1]?.cls?.kind, gameOver: over, legalCount: node.legalCount });
  const mine = node.move.color === S.myColor;
  if (mine && ['best', 'great', 'brilliant'].includes(node.cls.kind)) { track('gambit', 'best'); addXP(node.cls.kind === 'brilliant' ? 40 : node.cls.kind === 'great' ? 15 : 4); }
  if (mine && node.cls.kind === 'brilliant') { Account.addCoins(25); coinToast(25, 'Brilliant move'); }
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
  const at3 = in3() && v3.project(node.move.to); playFX(kind, wrapEl, at3 ? { x: at3[0] / v3.W, y: at3[1] / v3.H } : { x: (x + 0.5) / 8, y: (y + 0.5) / 8 }, { mine });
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
  if (in3()) { S.fxBusyUntil = performance.now() + 60000; await v3.mate(kingSq); sfx[iWon ? 'brilliant' : 'blunder'](); const t = document.createElement('div'); t.className = 'mate3 ' + (iWon ? 'w' : 'l'); t.innerHTML = `<b>CHECKMATE</b><span>${iWon ? 'You win' : esc(S.mode === 'bot' ? S.bot.name : S.opp?.name || 'Opponent') + ' wins'} with ${esc(node.san)}</span>`; wrapEl.append(t); await new Promise(r => setTimeout(r, 2600)); t.remove(); S.fxBusyUntil = 0; return; }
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
  if (S.mode === 'menu') return; if (e.key === 'Enter' && S.mode === 'puzzle' && S.pz.state === 'done') { if (!S.rush) nextPz(); else if (!S.rush.on) startRush(); return; } if (S.rush) return; if (e.key === 'Escape' && S.over) toMenu();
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
  let coins = 0, ratingNote = '', xp = 0; const before = Account.data.lvlxp || 0; Music.intensity(iWon ? 0.6 : 0.1);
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
      if (firstWin) d.chess.beaten.push(S.bot.id);
      d.chess.recent = [{ vs: S.bot.name, res: draw ? 'D' : iWon ? 'W' : 'L', at: Date.now() }, ...d.chess.recent].slice(0, 20);
    });
    ratingNote = `Rating ${delta >= 0 ? '+' : ''}${delta} → ${Account.data.chess.rating}${firstWin ? ' · first win bonus!' : ''}`;
  } else {
    coins = draw ? 20 : iWon ? 40 : 10;
    Account.update(d => { if (draw) d.chess.draws++; else if (iWon) d.chess.wins++; else d.chess.losses++; });
  }
  xp = Math.round((iWon ? 180 : draw ? 90 : 45) * (S.mode === 'bot' ? 0.6 + BOTS.indexOf(S.bot) * 0.22 : 1)); if (iWon) track('gambit', 'wins'); addXP(xp);
  Account.addCoins(coins); coinToast(coins, 'chess');
  const quip = S.mode === 'bot' ? pick(draw ? QUIPS.draw : iWon ? QUIPS.lose : QUIPS.win) : '';
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.innerHTML = `<div class="bx"><h2>${esc(S.over.title)}</h2><p>By ${esc(reason)}${ratingNote ? '<br>' + esc(ratingNote) : ''}</p>${quip ? `<p class="chat">${esc(S.mode === 'bot' ? S.bot.name + ': ' : '')}“${esc(quip)}”</p>` : ''}${xpLine(before, xp)}${S.mode === 'bot' ? `<button class="play" id="nb">${iWon && BOTS[BOTS.indexOf(S.bot) + 1] ? 'NEXT: ' + esc(BOTS[BOTS.indexOf(S.bot) + 1].name.toUpperCase()) : 'REMATCH'}</button><button class="btn rv" id="rv">Review the game</button>` : '<button class="play" id="rv">REVIEW</button>'}</div>`;
  const showBanner = () => { wrapEl.appendChild(banner); banner.querySelector('#rv').onclick = () => banner.remove(); banner.querySelector('#nb')?.addEventListener('click', () => { if (iWon && BOTS[BOTS.indexOf(S.bot) + 1]) S.bot = BOTS[BOTS.indexOf(S.bot) + 1]; startBotGame(); }); };
  if (mate) mateScene(winner, iWon).then(showBanner); else setTimeout(showBanner, 900);
  renderBars(); renderSide();
}

// ---------------- clocks (friend games)
let clockTimer = null, lastTick = 0;
function startClock() {
  if (!S.clocks || S.over || S.nodes.length < 3) return; // clock starts after both have moved once
  if (clockTimer) return;
  lastTick = performance.now();
  clockTimer = setInterval(() => {
    const now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
    const c = S.game.turn();
    S.clocks[c] -= dt;
    const el = app.querySelector(`[data-clock="${c}"]`);
    if (el) { el.textContent = fmtClock(S.clocks[c]); el.classList.toggle('low', S.clocks[c] < 20); }
    if (S.clocks[c] <= 0) {
      S.clocks[c] = 0;
      if (c === S.myColor) { S.room?.send({ t: 'flag' }); endGame(c === 'w' ? 'b' : 'w', 'timeout'); }
    }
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
  enter();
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

// ---------------- input: click + drag
let drag = null;
function squareAt(clientX, clientY) {
  if (in3()) return v3.squareAt(clientX, clientY);
  const r = boardEl.getBoundingClientRect();
  const x = Math.floor((clientX - r.left) / r.width * 8), y = Math.floor((clientY - r.top) / r.height * 8);
  if (x < 0 || y < 0 || x > 7 || y > 7) return null;
  const f = S.flipped ? 7 - x : x, rank = S.flipped ? y + 1 : 8 - y;
  return FILES[f] + rank;
}
const canMove = () => S.mode === 'puzzle' ? S.pz.state === 'go' && S.view === S.nodes.length - 1 : S.mode !== 'menu' && !S.over && S.game.turn() === S.myColor && S.view === S.nodes.length - 1 && !(S.mode === 'friend' && !S.opp);

function tryMove(from, to) {
  const legal = S.game.moves({ square: from, verbose: true }).filter(m => m.to === to);
  if (!legal.length) return false;
  if (legal.some(m => m.promotion)) { askPromotion(from, to); return true; }
  if (S.mode === 'puzzle') pzTry(from, to); else makeMove({ from, to }, true);
  return true;
}

function askPromotion(from, to) {
  const [x, y] = sqXY(to);
  wrapEl.querySelector('.promo')?.remove(); const p = document.createElement('div');
  p.className = 'promo';
  p.style.left = x * 12.5 + '%';
  const down = y === 0;
  p.style.top = down ? '0' : 'auto'; p.style.bottom = down ? 'auto' : '0';
  p.innerHTML = ['q', 'n', 'r', 'b'].map(t => `<button data-p="${t}" style="background-image:url(${PIECE(S.myColor, t)})"></button>`).join('');
  if (in3()) { const [a, b] = v3.project(to, 0.5); p.style.left = a + 'px'; p.style.top = b + 'px'; p.style.bottom = 'auto'; p.classList.add('p3'); }
  wrapEl.appendChild(p);
  p.querySelectorAll('button').forEach(b => b.onclick = () => { p.remove(); if (S.mode === 'puzzle') pzTry(from, to, b.dataset.p); else makeMove({ from, to, promotion: b.dataset.p }, true); });
}

let orbit = null;
boardEl.addEventListener('contextmenu', e => e.preventDefault());
boardEl.addEventListener('wheel', e => { if (in3()) { e.preventDefault(); v3.zoom = Math.max(0.6, Math.min(1.35, v3.zoom * (1 + e.deltaY * 0.0008))); v3.dirty = 3; } }, { passive: false });
boardEl.addEventListener('pointerdown', e => {
  const sq = squareAt(e.clientX, e.clientY);
  if (in3() && (!sq || e.button === 2)) { orbit = { x: e.clientX, y: e.clientY }; boardEl.setPointerCapture(e.pointerId); return; }
  if (!sq || e.button === 2) return;
  if (!canMove()) return;
  const piece = S.game.get(sq);
  if (S.selected && S.selected !== sq && (!piece || piece.color !== S.myColor)) {
    if (tryMove(S.selected, sq)) return;
    S.selected = null; renderHighlights(); return;
  }
  if (piece && piece.color === S.myColor) {
    S.selected = sq; renderHighlights();
    const el = pieceEls.find(p => p.dataset.sq === sq);
    if (el || in3()) {
      drag = { from: sq, el, moved: false, x0: e.clientX, y0: e.clientY };
      boardEl.setPointerCapture(e.pointerId);
    }
  }
});
boardEl.addEventListener('pointermove', e => {
  if (orbit) { v3.dy = Math.max(-0.9, Math.min(0.9, v3.dy - (e.clientX - orbit.x) * 0.005)); v3.dp = Math.max(-0.5, Math.min(0.5, v3.dp + (e.clientY - orbit.y) * 0.004)); orbit = { x: e.clientX, y: e.clientY }; v3.dirty = 3; return; }
  if (!drag) return;
  const r = boardEl.getBoundingClientRect();
  const s = r.width / 8;
  // a trackpad click wobbles a few pixels: only start dragging after a real move
  if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 7) return;
  drag.moved = true;
  if (in3()) { v3.dragTo(drag.from, e.clientX, e.clientY); return; }
  drag.el.classList.add('drag');
  drag.el.style.transform = `translate(${e.clientX - r.left - s / 2}px, ${e.clientY - r.top - s / 2}px)`;
});
boardEl.addEventListener('pointerup', e => {
  orbit = null; if (!drag) return;
  const d = drag; drag = null;
  const to = in3() ? v3.squareAt(e.clientX, e.clientY, false) : squareAt(e.clientX, e.clientY);
  if (d.moved) {
    if (in3()) { if (to && to !== d.from) { const l = S.game.moves({ square: d.from, verbose: true }).some(m => m.to === to); if (l) { v3.drop(d.from); tryMove(d.from, to); return; } } v3.drop(d.from); return; }
    d.el.classList.remove('drag');
    if (to && to !== d.from && tryMove(d.from, to)) return;
    d.el.style.transform = xyTransform(sqXY(d.from));
  }
});

// ---------------- boot
applyTheme(); resetGame(); layout(); buildSquares(); attract(); if (S.d3) load3().then(() => use3(S.d3)); renderBoard(); renderBars(); renderSide(); addEventListener('pointerdown', () => Music.play('gambit', 0.15), { once: true });
Account.onChange(() => { renderBars(); if (S.mode === 'menu') renderSide(); });
Account.ready.then(() => { applyTheme(); S.bot = BOTS.find(b => !Account.data.chess.beaten.includes(b.id)) || BOTS[BOTS.length - 1]; renderBars(); renderSide(); });
// warm up the 3D cutscene chunk so a brilliant never waits on a download
setTimeout(() => brilliant3d().then(m => m.preloadBrilliant()).catch(() => {}), 3000);

window.__gambit = { get v3() { return v3; }, startPuzzle, startRush, rushEnd, use3, pzTry, toMenu, layout, renderBoard, renderSide, endGame, S, makeMove, startBotGame, classifyNode, celebrate, playFX: (k) => playFX(k, wrapEl, { x: 0.6, y: 0.4 }),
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
