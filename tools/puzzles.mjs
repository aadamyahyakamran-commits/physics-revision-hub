// Makes chess puzzles: plays Stockfish against itself with mistakes mixed in and keeps positions where exactly one
// move wins. node tools/puzzles.mjs <seed> <seconds> writes /tmp/puzzles-out<seed>.jsonl; then tools/puzzles_pick.py
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { Chess } = require('chess.js');
const seed = +process.argv[2], OUT = `/tmp/puzzles-out${seed}.jsonl`; let s = seed * 7919 + 13; const R = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const sf = spawn('node', ['stockfish-19-lite-single.js'], { cwd: new URL('../public/engine/', import.meta.url).pathname }); let buf = '', on = null; sf.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); on?.(l); } });
const post = c => sf.stdin.write(c + '\n'), until = (c, f, each) => new Promise(r => { on = l => { each?.(l); if (f(l)) { on = null; r(l); } }; post(c); });
await until('uci', l => l === 'uciok'); await until('isready', l => l === 'readyok');
async function an(fen, depth, mpv = 2) { post(`setoption name MultiPV value ${mpv}`); post('position fen ' + fen); const L = [], hist = []; await until('go depth ' + depth, l => l.startsWith('bestmove'), l => { if (!l.includes(' pv ')) return; const k = +(l.match(/ multipv (\d+)/)?.[1] || 1), cp = l.match(/ score cp (-?\d+)/), mt = l.match(/ score mate (-?\d+)/), d = +l.match(/ depth (\d+)/)[1]; const pv = l.split(' pv ')[1].trim().split(' '); L[k - 1] = { v: mt ? (mt[1] > 0 ? 20000 - mt[1] * 100 : -20000 - mt[1] * 100) : +cp[1], mate: mt ? +mt[1] : null, m: pv[0] }; if (k === 1) hist[d] = pv[0]; }); let first = depth; for (let d = depth; d > 0; d--) if (hist[d] && hist[d] !== L[0].m) break; else first = d; return { L: L.filter(Boolean), first }; }
const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const uniq = a => { const [b, c] = a.L; if (!b) return false; const cv = c ? c.v : -9999; if (b.mate != null && b.mate > 0) return b.mate <= 5 && cv < 600; return b.v >= 230 && cv <= 90 && b.v - cv >= 230; };
let found = 0; const t0 = Date.now();
while (Date.now() - t0 < 1000 * +process.argv[3]) {
  const g = new Chess(); let prev = null;
  for (let ply = 0; ply < 90 && !g.isGameOver(); ply++) {
    const fen = g.fen(), legal = g.moves({ verbose: true });
    if (ply > 11 && prev) {
      const q = await an(fen, 8); if (uniq(q)) { const a = await an(fen, 14); if (uniq(a)) {
        const last = prev.move, b0 = mv(a.L[0].m), g2 = new Chess(fen), line = [last.from + last.to + (last.promotion || '')]; const f0 = g2.move(b0); const recap = last.captured && f0.to === last.to && VAL[f0.captured] <= VAL[last.captured] + 0;
        if (!recap) {
          line.push(a.L[0].m); let n = 1, sac = 0, given = 0, first = a.first; const checks = f0.san.includes('+') || f0.san.includes('#'), cap = !!f0.captured; let trivial = cap && a.L[0].mate == null;
          while (!g2.isGameOver() && n < 5) { const r = await an(g2.fen(), 12, 1); const rep = g2.move(mv(r.L[0].m)); if (rep.captured) given += VAL[rep.captured]; if (g2.isGameOver()) break; const z = await an(g2.fen(), 14); if (!uniq(z)) break; const nm = g2.move(mv(z.L[0].m)); line.push(r.L[0].m, z.L[0].m); n++; if (nm.captured) given -= VAL[nm.captured]; first = Math.max(first, z.first); }
          sac = given > 1; const mate = g2.isCheckmate(); if (!(trivial && n === 1 && R() < 0.8) && !(a.L[0].mate != null && !mate)) {
            const rating = Math.round((560 + (n - 1) * 260 + (checks || cap ? 0 : 240) + (sac ? 160 : 0) + Math.max(0, first - 2) * 38 + (mate && n === 1 ? -80 : 0)) / 10) * 10;
            const theme = mate ? `Mate in ${n}` : sac ? 'Sacrifice' : f0.piece === 'n' && n > 1 ? 'Knight tactics' : /[qr]/.test(f0.captured || '') ? 'Win material' : !cap && !checks ? 'Quiet move' : 'Tactics';
            fs.appendFileSync(OUT, JSON.stringify({ f: prev.fen, m: line.join(' '), r: rating, t: theme, n }) + '\n'); found++; if (found % 10 === 0) console.log(seed, found, Math.round((Date.now() - t0) / 1000) + 's');
          } } } if (R() < 0.7) break; } }
    let m; if (R() < (ply < 8 ? 0.35 : 0.22)) m = legal[(R() * legal.length) | 0]; else { const a = await an(fen, ply < 8 ? 6 : 7, 4); const k = Math.min(a.L.length - 1, (R() * R() * 4) | 0); m = legal.find(x => x.from + x.to + (x.promotion || '') === a.L[k].m) || legal[0]; }
    prev = { fen, move: g.move(m) };
  }
}
console.log('done', seed, found); sf.kill(); process.exit(0);
