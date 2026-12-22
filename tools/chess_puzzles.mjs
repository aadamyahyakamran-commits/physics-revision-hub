// Mines chess puzzles for Gambit with Stockfish (node). Plays messy engine games (random slips mixed in),
// and keeps positions where one side has exactly one move that wins: mate, or a big material swing.
// Output: src/games/gambit/puzzles.json  [{ id, fen, setup, sol: [uci...], rating, theme }]
//   fen   = position BEFORE the opponent's mistake; setup = that mistake (shown as an animation)
//   sol   = the solver's moves interleaved with the forced replies: [me, them, me, ...]
// Usage: [MULTI=1] node tools/chess_puzzles.mjs [count=260] [out.json]  (run a few in parallel and merge for speed)
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const TARGET = +(process.argv[2] || 260);
const MULTI = process.env.MULTI === '1'; // only keep multi-move tactics and mates
const OUT = process.argv[3] || 'src/games/gambit/puzzles.json';
const sf = spawn(process.execPath, ['node_modules/stockfish/bin/stockfish-19-lite-single.js']);
let buf = '', waiters = [];
sf.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); for (const w of [...waiters]) w(l); } });
const send = c => sf.stdin.write(c + '\n');
const until = (cmd, done, on) => new Promise(r => { const f = l => { on?.(l); if (done(l)) { waiters = waiters.filter(x => x !== f); r(l); } }; waiters.push(f); send(cmd); });
const cpOf = l => l.mate != null ? (l.mate > 0 ? 10000 - l.mate * 50 : -10000 - l.mate * 50) : l.cp;

async function analyse(fen, { multipv = 2, depth = 12 } = {}) {
  send(`setoption name MultiPV value ${multipv}`);
  send('position fen ' + fen);
  const lines = [];
  await until(`go depth ${depth}`, l => l.startsWith('bestmove'), l => {
    if (!l.startsWith('info') || !l.includes(' pv ')) return;
    const k = +(l.match(/ multipv (\d+)/)?.[1] || 1);
    const cp = l.match(/ score cp (-?\d+)/), mate = l.match(/ score mate (-?\d+)/);
    lines[k - 1] = { cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, pv: l.split(' pv ')[1].trim().split(' ') };
  });
  return lines.filter(Boolean);
}
const play = (g, uci) => g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

// is the side to move's best move the only good one?
function unique(lines) {
  if (!lines[0]) return false;
  const b = cpOf(lines[0]), s = lines[1] ? cpOf(lines[1]) : -99999;
  if (lines[0].mate != null && lines[0].mate > 0) return !(lines[1]?.mate > 0) && s < 300;
  return b >= 280 && s <= Math.min(120, b - 250);
}

async function buildPuzzle(fenBefore, blunder) {
  const g = new Chess(fenBefore); play(g, blunder);
  if (g.isGameOver()) return null;
  const sol = [];
  if (MULTI) { // cheap shallow look first: most positions have no tactic at all, so skip the deep search there
    const q = await analyse(g.fen(), { depth: 8 });
    if (!q[0]) return null;
    const b = cpOf(q[0]), s2 = q[1] ? cpOf(q[1]) : -99999;
    if (!(q[0].mate > 0) && !(b >= 200 && b - s2 >= 150)) return null;
  }
  let lines = await analyse(g.fen(), { depth: 14 });
  if (!unique(lines)) return null;
  const startCp = cpOf(lines[0]);
  for (let step = 0; step < 3; step++) {
    const mv = lines[0].pv[0];
    const m = play(g, mv); sol.push(mv);
    if (g.isCheckmate()) return { sol, mate: true, quiet: sol.some((_, i) => i % 2 === 0) };
    if (g.isGameOver()) return null;
    // stop once the win is in hand: material gained and no more forcing needed
    const reply = await analyse(g.fen(), { multipv: 1, depth: 12 });
    const rm = reply[0]?.pv[0]; if (!rm) return null;
    const next = new Chess(g.fen()); play(next, rm);
    if (next.isGameOver()) { sol.push(rm); return null; }
    const after = await analyse(next.fen(), { depth: 14 });
    if (!unique(after) || startCp < 9000 && step >= 1 && !m.captured && !m.san.includes('+')) break;
    play(g, rm); sol.push(rm);
    lines = after;
  }
  if (sol.length % 2 === 0) sol.pop();
  return { sol, mate: false };
}

function rate(fen, sol, mate) {
  const g = new Chess(fen);
  let quiet = 0, checks = 0;
  sol.forEach((u, i) => { const m = play(g, u); if (i % 2 === 0) { if (!m.captured && !m.san.includes('+')) quiet++; if (m.san.includes('+')) checks++; } });
  const n = Math.ceil(sol.length / 2);
  let r = 700 + (n - 1) * 380 + quiet * 260 - (mate && n === 1 ? 150 : 0) - (checks === n && !quiet ? 60 : 0);
  r += Math.round((Math.random() - 0.5) * 160);
  return Math.max(400, Math.min(2400, r));
}

const out = [], seen = new Set();
await until('uci', l => l === 'uciok');
send('setoption name Threads value 1');
let games = 0;
while (out.length < TARGET) {
  games++;
  const g = new Chess();
  for (let ply = 0; ply < 110 && !g.isGameOver() && out.length < TARGET; ply++) {
    const fen = g.fen();
    let uci;
    if (ply < 6) { const ls = await analyse(fen, { multipv: 4, depth: 8 }); uci = ls[(Math.random() * ls.length) | 0].pv[0]; }
    else {
      const ls = await analyse(fen, { multipv: 3, depth: 9 });
      const r = Math.random();
      // a natural-looking slip: a legal move that isn't in the top lines, preferring "active" ones
      if ((MULTI ? r < 0.3 || r > 0.97 : r < 0.18) && ply > 8) {
        const ms = g.moves({ verbose: true }); const active = ms.filter(m => m.captured || m.san.includes('+') || 'qrbn'.includes(m.piece));
        const pool = active.length && Math.random() < .7 ? active : ms; const m = pool[(Math.random() * pool.length) | 0];
        uci = m.from + m.to + (m.promotion || '');
        const key = fen.split(' ').slice(0, 4).join(' ');
        if (!seen.has(key)) {
          seen.add(key);
          const p = await buildPuzzle(fen, uci).catch(() => null);
          // "take the piece that just moved" is fine now and then, but mostly we want real tactics
          const trivial = p && p.sol.length === 1 && p.sol[0].slice(2, 4) === uci.slice(2, 4) && !p.mate;
          if (p && p.sol.length && (!trivial || Math.random() < 0.25) && (!MULTI || p.sol.length >= 3 || p.mate)) {
            const rating = rate(new Chess(fen).fen() && (() => { const x = new Chess(fen); play(x, uci); return x.fen(); })(), p.sol, p.mate);
            out.push({ id: out.length + 1, fen, setup: uci, sol: p.sol, rating, theme: p.mate ? (p.sol.length === 1 ? 'mate1' : p.sol.length === 3 ? 'mate2' : 'mate3') : 'material' });
            process.stderr.write(`\r${out.length}/${TARGET} puzzles from ${games} games`);
            writeFileSync(OUT, JSON.stringify(out)); // partial results survive a stop
          }
        }
      } else {
        uci = ls[Math.random() < .75 ? 0 : (Math.random() * ls.length) | 0].pv[0];
        // MULTI: also test natural moves, in case they walk into a forced mate or a multi-move combination
        const key = fen.split(' ').slice(0, 4).join(' ');
        if (MULTI && ply > 10 && !seen.has(key)) {
          seen.add(key);
          const p = await buildPuzzle(fen, uci).catch(() => null);
          if (p && (p.sol.length >= 3 || (p.mate && Math.random() < 0.5))) {
            const after = new Chess(fen); play(after, uci);
            out.push({ id: out.length + 1, fen, setup: uci, sol: p.sol, rating: rate(after.fen(), p.sol, p.mate), theme: p.mate ? (p.sol.length === 1 ? 'mate1' : p.sol.length === 3 ? 'mate2' : 'mate3') : 'material' });
            process.stderr.write(`\r${out.length}/${TARGET} puzzles from ${games} games`);
            writeFileSync(OUT, JSON.stringify(out));
          }
        }
      }
    }
    play(g, uci);
  }
}
out.sort((a, b) => a.rating - b.rating).forEach((p, i) => p.id = i + 1);
writeFileSync(OUT, JSON.stringify(out));
process.stderr.write(`\nwrote ${out.length} puzzles\n`);
sf.kill(); process.exit(0);
