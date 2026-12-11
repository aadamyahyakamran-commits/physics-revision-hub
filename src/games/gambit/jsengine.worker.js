// Small JavaScript chess engine that speaks just enough UCI to stand in for Stockfish
// when WebAssembly is unavailable (some managed Chromebooks turn it off). Much weaker,
// but move ratings and bots keep working.
// Own 0x88 move generator: chess.js is far too slow for searching (under 1k positions/s).
const WP = 1, WN = 2, WB = 3, WR = 4, WQ = 5, WK = 6, BLACK = 8;
const LET = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }, TYP = ' pnbrqk';
const ND = [33, 31, 18, 14, -33, -31, -18, -14], KD = [1, -1, 16, -16, 17, 15, -17, -15], BD = [17, 15, -17, -15], RD = [1, -1, 16, -16];
const alg = sq => 'abcdefgh'[sq & 7] + ((sq >> 4) + 1);
const sqOf = a => (a.charCodeAt(1) - 49) * 16 + (a.charCodeAt(0) - 97);
const CMASK = new Array(128).fill(15); CMASK[0] = 13; CMASK[7] = 14; CMASK[4] = 12; CMASK[0x70] = 7; CMASK[0x77] = 11; CMASK[0x74] = 3;

class Pos {
  constructor(fen) {
    this.b = new Int8Array(128); this.hist = [];
    const [pl, side, cas, ep] = fen.split(' ');
    let r = 7, f = 0;
    for (const ch of pl) {
      if (ch === '/') { r--; f = 0; } else if (ch >= '1' && ch <= '8') f += +ch;
      else { const t = LET[ch.toLowerCase()]; this.b[r * 16 + f] = t | (ch === ch.toLowerCase() ? BLACK : 0); f++; }
    }
    this.side = side === 'b' ? BLACK : 0;
    this.cas = (cas.includes('K') ? 1 : 0) | (cas.includes('Q') ? 2 : 0) | (cas.includes('k') ? 4 : 0) | (cas.includes('q') ? 8 : 0);
    this.ep = ep && ep !== '-' ? sqOf(ep) : -1;
  }
  king(c) { for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } if (this.b[s] === (WK | c)) return s; } return -1; }
  attacked(sq, by) {
    const b = this.b;
    const pd = by ? 16 : -16; // a pawn of colour `by` attacks sq from sq - its forward dir
    for (const d of [pd - 1, pd + 1]) { const s = sq + d; if (!(s & 0x88) && b[s] === (WP | by)) return true; }
    for (const d of ND) { const s = sq + d; if (!(s & 0x88) && b[s] === (WN | by)) return true; }
    for (const d of KD) { const s = sq + d; if (!(s & 0x88) && b[s] === (WK | by)) return true; }
    for (const d of BD) for (let s = sq + d; !(s & 0x88); s += d) { const p = b[s]; if (p) { if (p === (WB | by) || p === (WQ | by)) return true; break; } }
    for (const d of RD) for (let s = sq + d; !(s & 0x88); s += d) { const p = b[s]; if (p) { if (p === (WR | by) || p === (WQ | by)) return true; break; } }
    return false;
  }
  inCheck() { return this.attacked(this.king(this.side), this.side ^ BLACK); }
  gen(capsOnly = false) {
    const b = this.b, us = this.side, them = us ^ BLACK, out = [];
    const add = (from, to, flag = 0, promo = 0) => out.push({ from, to, cap: flag === 2 ? (WP | them) : b[to], promo, flag, piece: b[from] });
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (!p || (p & BLACK) !== us) continue;
      const t = p & 7;
      if (t === WP) {
        const fw = us ? -16 : 16, start = us ? 6 : 1, last = us ? 0 : 7, one = s + fw;
        const pushP = (to, flag) => { if ((to >> 4) === last) for (const pr of [WQ, WN, WR, WB]) add(s, to, flag, pr); else add(s, to, flag); };
        if (!capsOnly && !(one & 0x88) && !b[one]) { pushP(one, 0); if ((s >> 4) === start && !b[one + fw]) add(s, one + fw, 3); }
        if (capsOnly && !(one & 0x88) && !b[one] && (one >> 4) === last) pushP(one, 0);
        for (const d of [fw - 1, fw + 1]) { const to = s + d; if (to & 0x88) continue; if (b[to] && (b[to] & BLACK) === them) pushP(to, 0); else if (to === this.ep) add(s, to, 2); }
      } else if (t === WN || t === WK) {
        for (const d of t === WN ? ND : KD) { const to = s + d; if (to & 0x88) continue; const q = b[to]; if (q ? (q & BLACK) === them : !capsOnly) add(s, to); }
        if (t === WK && !capsOnly) {
          const r0 = us ? 0x70 : 0, kc = us ? 4 : 1, qc = us ? 8 : 2;
          if (s === r0 + 4 && (this.cas & kc) && !b[r0 + 5] && !b[r0 + 6] && b[r0 + 7] === (WR | us) && !this.attacked(r0 + 4, them) && !this.attacked(r0 + 5, them) && !this.attacked(r0 + 6, them)) add(s, r0 + 6, 4);
          if (s === r0 + 4 && (this.cas & qc) && !b[r0 + 3] && !b[r0 + 2] && !b[r0 + 1] && b[r0] === (WR | us) && !this.attacked(r0 + 4, them) && !this.attacked(r0 + 3, them) && !this.attacked(r0 + 2, them)) add(s, r0 + 2, 4);
        }
      } else {
        const dirs = t === WB ? BD : t === WR ? RD : KD;
        for (const d of dirs) for (let to = s + d; !(to & 0x88); to += d) { const q = b[to]; if (q) { if ((q & BLACK) === them) add(s, to); break; } if (!capsOnly) add(s, to); }
      }
    }
    return out;
  }
  make(m) {
    const b = this.b, us = this.side;
    this.hist.push([this.cas, this.ep]);
    b[m.to] = m.promo ? (m.promo | us) : m.piece; b[m.from] = 0;
    if (m.flag === 2) b[m.to + (us ? 16 : -16)] = 0;
    if (m.flag === 4) { const r0 = m.from & 0x70; if ((m.to & 7) === 6) { b[r0 + 5] = b[r0 + 7]; b[r0 + 7] = 0; } else { b[r0 + 3] = b[r0]; b[r0] = 0; } }
    this.ep = m.flag === 3 ? (m.from + m.to) >> 1 : -1;
    this.cas &= CMASK[m.from] & CMASK[m.to];
    this.side ^= BLACK;
    // legal if the mover's king isn't attacked now
    return !this.attacked(this.king(us), this.side);
  }
  undo(m) {
    const b = this.b; this.side ^= BLACK; const us = this.side;
    [this.cas, this.ep] = this.hist.pop();
    b[m.from] = m.piece; b[m.to] = m.flag === 2 ? 0 : m.cap;
    if (m.flag === 2) b[m.to + (us ? 16 : -16)] = m.cap;
    if (m.flag === 4) { const r0 = m.from & 0x70; if ((m.to & 7) === 6) { b[r0 + 7] = b[r0 + 5]; b[r0 + 5] = 0; } else { b[r0] = b[r0 + 3]; b[r0 + 3] = 0; } }
  }
  legal() { return this.gen().filter(m => { const ok = this.make(m); this.undo(m); return ok; }); }
}
const uci = m => alg(m.from) + alg(m.to) + (m.promo ? TYP[m.promo] : '');

const VAL = [0, 100, 320, 330, 500, 900, 0];
// piece-square tables from white's point of view, a8..h1
const PST = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};
const MATE = 100000;

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let game = new Pos(START);
const PSTN = [null, PST.p, PST.n, PST.b, PST.r, PST.q, PST.k];
let opts = { multipv: 1, limit: false, elo: 3000, skill: 20 };
let deadline = 0, nodes = 0, stopFlag = false;

function evaluate(ch) {
  // score from side to move
  let sc = 0; const b = ch.b;
  for (let q = 0; q < 128; q++) {
    if (q & 0x88) { q += 7; continue; }
    const p = b[q]; if (!p) continue;
    const t = p & 7, r = q >> 4, f = q & 7;
    if (p & BLACK) sc -= VAL[t] + PSTN[t][r * 8 + f]; else sc += VAL[t] + PSTN[t][(7 - r) * 8 + f];
  }
  return ch.side ? -sc : sc;
}
const mvv = m => (m.cap ? VAL[m.cap & 7] * 10 - VAL[m.piece & 7] : 0) + (m.promo ? 800 : 0);
const order = ms => ms.sort((a, b) => mvv(b) - mvv(a));
const timeUp = () => (++nodes & 255) === 0 && (performance.now() > deadline || stopFlag);
let aborted = false;

function quiesce(ch, alpha, beta, qd) {
  if (aborted || timeUp()) { aborted = true; return 0; }
  const stand = evaluate(ch);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (qd > 6) return alpha;
  for (const m of order(ch.gen(true))) {
    if (!ch.make(m)) { ch.undo(m); continue; }
    const sc = -quiesce(ch, -beta, -alpha, qd + 1); ch.undo(m);
    if (aborted) return 0;
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}
function search(ch, depth, alpha, beta, ply) {
  if (aborted || timeUp()) { aborted = true; return 0; }
  const check = ch.inCheck();
  if (depth <= 0 && !check) return quiesce(ch, alpha, beta, 0);
  let any = false;
  for (const m of order(ch.gen())) {
    if (!ch.make(m)) { ch.undo(m); continue; }
    any = true;
    const sc = -search(ch, depth - 1, -beta, -alpha, ply + 1); ch.undo(m);
    if (aborted) return 0;
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  if (!any) return check ? -MATE + ply : 0;
  return alpha;
}
const fmt = sc => Math.abs(sc) > MATE - 1000 ? `mate ${sc > 0 ? Math.ceil((MATE - sc) / 2) : -Math.ceil((MATE + sc) / 2)}` : `cp ${sc}`;

function go(limit) {
  const ch = game;
  const root = order(ch.legal());
  if (!root.length) { postMessage('bestmove (none)'); return; }
  const t0 = performance.now();
  deadline = t0 + (limit.movetime || 60000);
  stopFlag = false; nodes = 0;
  const maxDepth = limit.depth || 64;
  let ranked = root.map(m => ({ m, sc: 0 }));
  let doneDepth = 0;
  for (let d = 1; d <= maxDepth; d++) {
    aborted = false;
    const res = [];
    for (const r of ranked) {
      ch.make(r.m); const sc = -search(ch, d - 1, -MATE, MATE, 1); ch.undo(r.m);
      if (aborted) break;
      res.push({ m: r.m, sc });
    }
    if (aborted) { // keep previous depth's ordering, but promote finished moves this depth found better
      break;
    }
    ranked = res.sort((a, b) => b.sc - a.sc);
    doneDepth = d;
    const k = Math.min(opts.multipv, ranked.length);
    for (let i = 0; i < k; i++) postMessage(`info depth ${d} multipv ${i + 1} score ${fmt(ranked[i].sc)} nodes ${nodes} pv ${uci(ranked[i].m)}`);
    if (Math.abs(ranked[0].sc) > MATE - 1000) break;
    if (performance.now() - t0 > (limit.movetime || 60000) * 0.4 && !limit.depth) break;
  }
  let pick = ranked[0];
  if (opts.limit || opts.skill < 20) {
    // weaker play: allow moves within a margin of the best, more margin for lower ratings
    const elo = opts.limit ? opts.elo : 800 + opts.skill * 110;
    const margin = Math.max(0, (2600 - elo) / 6);
    const ok = ranked.filter(r => r.sc >= ranked[0].sc - margin);
    pick = ok[(Math.random() * ok.length) | 0];
  }
  if (!doneDepth) postMessage(`info depth 1 multipv 1 score cp 0 pv ${uci(pick.m)}`);
  postMessage(`bestmove ${uci(pick.m)}`);
}

self.onmessage = e => {
  const cmd = String(e.data).trim();
  if (cmd === 'uci') { postMessage('id name PRH lite engine'); postMessage('uciok'); }
  else if (cmd === 'isready') postMessage('readyok');
  else if (cmd === 'ucinewgame') game = new Pos(START);
  else if (cmd === 'stop') stopFlag = true;
  else if (cmd.startsWith('setoption')) {
    const m = cmd.match(/name (.+?) value (.+)$/); if (!m) return;
    const [, n, v] = m;
    if (n === 'MultiPV') opts.multipv = +v || 1;
    else if (n === 'UCI_LimitStrength') opts.limit = v === 'true';
    else if (n === 'UCI_Elo') opts.elo = +v;
    else if (n === 'Skill Level') opts.skill = +v;
  } else if (cmd.startsWith('position')) {
    const fm = cmd.match(/position fen (.+?)(?: moves (.+))?$/);
    const sm = cmd.match(/position startpos(?: moves (.+))?$/);
    try {
      game = new Pos(fm ? fm[1] : START);
      const mv = (fm ? fm[2] : sm?.[1])?.split(' ') || [];
      for (const u of mv) { const m = game.legal().find(x => uci(x) === u || uci(x) === u + 'q'); if (m) { game.make(m); game.hist = []; } }
    } catch { game = new Pos(START); }
  } else if (cmd.startsWith('go')) {
    const mt = cmd.match(/movetime (\d+)/), dp = cmd.match(/depth (\d+)/);
    go({ movetime: mt ? +mt[1] : (dp ? 0 : 1000), depth: dp ? Math.min(+dp[1], 7) : 0 });
  }
};
