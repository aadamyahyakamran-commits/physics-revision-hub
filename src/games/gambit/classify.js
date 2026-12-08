import { Chess } from 'chess.js';

export const KINDS = {
  brilliant:  { label: 'Brilliant',  sym: '!!', color: '#1baca6' },
  great:      { label: 'Great',      sym: '!',  color: '#5c8bb0' },
  best:       { label: 'Best',       sym: '★',  color: '#81b64c' },
  excellent:  { label: 'Excellent',  sym: '👍', color: '#96bc4b' },
  good:       { label: 'Good',       sym: '✓',  color: '#77915f' },
  book:       { label: 'Book',       sym: '📖', color: '#a88865' },
  inaccuracy: { label: 'Inaccuracy', sym: '?!', color: '#f7c045' },
  mistake:    { label: 'Mistake',    sym: '?',  color: '#ffa459' },
  miss:       { label: 'Miss',       sym: '✕',  color: '#ff7769' },
  blunder:    { label: 'Blunder',    sym: '??', color: '#fa412d' },
};
export const ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

// Badge icons drawn as SVG (so no emoji fonts are needed)
export function badgeSVG(kind, size = 26) {
  const k = KINDS[kind];
  let inner;
  if (kind === 'best') inner = `<path d="M13 5.2l2.3 4.8 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z" fill="#fff"/>`;
  else if (kind === 'excellent') inner = `<path d="M8 12.2h2.6v7.3H8zM11.6 19.5v-7.3l3.1-5.3c.5-.8 1.8-.4 1.7.6l-.4 3.6h3.4c1 0 1.7.9 1.5 1.8l-1.2 5.2c-.2.8-.9 1.4-1.7 1.4z" fill="#fff"/>`;
  else if (kind === 'good') inner = `<path d="M7.6 13.4l3.6 3.6 7.2-7.4" stroke="#fff" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  else if (kind === 'book') inner = `<path d="M7 8.5c2.2-.8 4.3-.6 6 .7v10c-1.7-1.2-3.8-1.4-6-.6zM19 8.5c-2.2-.8-4.3-.6-6 .7v10c1.7-1.2 3.8-1.4 6-.6z" fill="#fff"/>`;
  else if (kind === 'miss') inner = `<path d="M9 9l8 8M17 9l-8 8" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`;
  else inner = `<text x="13" y="17.6" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${k.sym.length > 1 ? 11.5 : 14}" fill="#fff" letter-spacing="-0.5">${k.sym}</text>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 26 26" class="badge"><circle cx="13" cy="13" r="12" fill="${k.color}" stroke="#fff" stroke-opacity=".25" stroke-width="1"/>${inner}</svg>`;
}

// --- Opening book: if the game so far follows one of these, moves are "Book".
const BOOK = [
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O',
  'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6',
  'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5',
  'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6',
  'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5',
  'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7',
  'e4 e5 Nc3 Nf6 f4 d5',
  'e4 e5 f4 exf4 Nf3 g5',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5',
  'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6',
  'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7',
  'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7',
  'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4',
  'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7',
  'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6',
  'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6',
  'e4 c6 d4 d5 e5 Bf5 Nf3 e6',
  'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6',
  'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7',
  'e4 g6 d4 Bg7 Nc3 d6',
  'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4',
  'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6',
  'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5',
  'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5',
  'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6',
  'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6',
  'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5',
  'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7',
  'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5',
  'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6',
  'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6',
  'd4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O',
  'd4 f5 g3 Nf6 Bg2 g6',
  'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5',
  'c4 Nf6 Nc3 e6 e4 d5',
  'c4 c5 Nf3 Nc6 Nc3 g6',
  'Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4',
  'Nf3 Nf6 c4 g6 Nc3 Bg7',
  'g3 d5 Bg2 Nf6',
  'b3 e5 Bb2 Nc6',
  'f4 d5 Nf3 Nf6',
].map(l => l.split(' '));

export function isBook(sanHistory) {
  const n = sanHistory.length;
  if (n > 16) return false;
  return BOOK.some(line => line.length >= n && sanHistory.every((m, i) => line[i] === m));
}

// --- maths
export const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
export function scoreToCp(line) {
  if (!line) return 0;
  if (line.mate != null) return line.mate > 0 ? 10000 - line.mate * 50 : -10000 - line.mate * 50;
  return line.cp ?? 0;
}
export const moveAccuracy = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, loss)) - 3.1669));

const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function sacrificeSize(fenAfter, move) {
  if (move.promotion) return 0;
  const g = new Chess(fenAfter);
  if (g.isGameOver()) return 0;
  const me = move.color;
  const gained = move.captured ? V[move.captured] : 0;
  // only captures the opponent can legally make right now (handles checks and pins)
  const caps = g.moves({ verbose: true }).filter(m => m.captured);
  let worst = 0; sacrificeSize.type = null;
  for (const row of g.board()) for (const sq of row) {
    if (!sq || sq.color !== me || sq.type === 'k' || sq.type === 'p') continue;
    const att = caps.filter(m => m.to === sq.square);
    if (!att.length) continue;
    const minAtt = Math.min(...att.map(m => V[m.piece] || 0.5));
    const defended = g.attackers(sq.square, me).length > 0;
    let loss = defended ? V[sq.type] - minAtt : V[sq.type];
    if (loss > worst) { worst = loss; sacrificeSize.type = sq.type; }
  }
  return worst - gained;
}

/**
 * Classify one move.
 * @param before analysis of the position before the move (side to move = mover)
 * @param after  analysis of the position after the move (side to move = opponent), or null if game over
 */
export function classify({ fenBefore, fenAfter, move, uci, before, after, sanHistory, prevKind, gameOver, legalCount }) {
  const bestCp = scoreToCp(before.lines[0]);
  const secondCp = before.lines[1] ? scoreToCp(before.lines[1]) : null;
  let playedCp;
  if (gameOver === 'mate') playedCp = 10000;
  else if (gameOver === 'draw') playedCp = 0;
  else playedCp = -scoreToCp(after?.lines[0]);

  const bestW = winPct(bestCp), playedW = winPct(playedCp);
  const loss = Math.max(0, bestW - playedW);
  const isBest = uci === before.best || (before.lines[0] && before.lines[0].move === uci);
  const acc = moveAccuracy(loss);
  const res = { loss, acc, bestW, playedW, bestUci: before.best, evalCp: playedCp };

  if (isBook(sanHistory)) return { ...res, kind: 'book' };
  if (legalCount === 1) return { ...res, kind: 'best', forced: true };

  const secondW = secondCp == null ? 0 : winPct(secondCp);
  if ((isBest || loss < 1.5) && playedW >= 45 && bestW > 15 && secondW < 97) {
    const sac = sacrificeSize(fenAfter, move);
    if (sac >= 2) return { ...res, kind: 'brilliant', sac: sacrificeSize.type };
  }
  if (isBest || loss < 0.6) {
    const gap = secondCp == null ? 0 : bestW - winPct(secondCp);
    const punished = (prevKind === 'mistake' || prevKind === 'blunder' || prevKind === 'miss') && gap >= 6;
    if (bestW < 97 && (gap >= 12 || punished) && playedW > 40) return { ...res, kind: 'great' };
    return { ...res, kind: 'best' };
  }
  let kind;
  if (loss < 2) kind = 'excellent';
  else if (loss < 5) kind = 'good';
  else if (loss < 10) kind = 'inaccuracy';
  else if (loss < 20) kind = 'mistake';
  else kind = 'blunder';
  if (['inaccuracy', 'mistake', 'blunder'].includes(kind) && ['mistake', 'blunder', 'miss'].includes(prevKind) && bestW >= 65 && playedW >= 33) kind = 'miss';
  return { ...res, kind };
}
