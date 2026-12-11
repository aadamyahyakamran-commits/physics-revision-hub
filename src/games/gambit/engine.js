// Thin UCI wrapper around Stockfish running in a Web Worker. Jobs run one at a time.
const ENGINE_URL = new URL('../engine/stockfish-19-lite-single.js', location.href).href;

// Falls back to a small JavaScript engine (jsengine.worker.js) when Stockfish can't start,
// e.g. WebAssembly switched off by policy or the .wasm download blocked.
const wasmOk = () => { try { return typeof WebAssembly === 'object' && !!new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); } catch { return false; } };

export class Engine {
  constructor() {
    this.listeners = [];
    this.queue = Promise.resolve();
    this.kind = null;
    this.ready = this.boot();
  }
  wire(w) { this.worker = w; w.onmessage = e => { const line = typeof e.data === 'string' ? e.data : ''; for (const l of [...this.listeners]) l(line); }; }
  async boot() {
    if (wasmOk()) {
      try {
        const w = new Worker(ENGINE_URL);
        this.wire(w);
        let timer;
        const fail = new Promise((_, rej) => { w.addEventListener('error', () => rej(new Error('worker error'))); timer = setTimeout(() => rej(new Error('timeout')), 15000); });
        fail.catch(() => {});
        await Promise.race([this.cmdUntil('uci', l => l === 'uciok').then(() => this.isReady()), fail]);
        clearTimeout(timer);
        this.kind = 'stockfish';
        return;
      } catch (e) {
        console.warn('Stockfish unavailable, using the lite engine:', e?.message);
        try { this.worker?.terminate(); } catch {}
        this.listeners = [];
      }
    }
    this.wire(new Worker(new URL('./jsengine.worker.js', import.meta.url), { type: 'module' }));
    await this.cmdUntil('uci', l => l === 'uciok');
    await this.isReady();
    this.kind = 'lite';
  }
  post(c) { this.worker.postMessage(c); }
  cmdUntil(cmd, done, onLine) {
    return new Promise(res => {
      const fn = l => { onLine?.(l); if (done(l)) { this.listeners = this.listeners.filter(x => x !== fn); res(l); } };
      this.listeners.push(fn);
      this.post(cmd);
    });
  }
  isReady() { return this.cmdUntil('isready', l => l === 'readyok'); }
  run(job) {
    const p = this.queue.then(() => this.ready).then(job);
    this.queue = p.catch(() => {});
    return p;
  }

  // Full analysis: returns lines sorted by multipv, scores from the side to move.
  analyse(fen, { multipv = 2, movetime = 400, depth = null } = {}) {
    return this.run(async () => {
      this.post('setoption name UCI_LimitStrength value false');
      this.post('setoption name Skill Level value 20');
      this.post(`setoption name MultiPV value ${multipv}`);
      this.post('position fen ' + fen);
      const lines = [];
      const go = depth ? `go depth ${depth}` : `go movetime ${movetime}`;
      const best = await this.cmdUntil(go, l => l.startsWith('bestmove'), l => {
        if (!l.startsWith('info') || !l.includes(' pv ')) return;
        const mpv = +(l.match(/ multipv (\d+)/)?.[1] || 1);
        const cp = l.match(/ score cp (-?\d+)/);
        const mate = l.match(/ score mate (-?\d+)/);
        const pv = l.split(' pv ')[1].trim().split(' ');
        const d = +(l.match(/ depth (\d+)/)?.[1] || 0);
        lines[mpv - 1] = { cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, move: pv[0], pv, depth: d };
      });
      const bm = best.split(' ')[1];
      return { lines: lines.filter(Boolean), best: bm === '(none)' ? null : bm };
    });
  }

  // Bot move with strength settings.
  botMove(fen, bot) {
    return this.run(async () => {
      this.post('setoption name MultiPV value 1');
      if (bot.elo) {
        this.post('setoption name UCI_LimitStrength value true');
        this.post(`setoption name UCI_Elo value ${bot.elo}`);
      } else {
        this.post('setoption name UCI_LimitStrength value false');
        this.post(`setoption name Skill Level value ${bot.skill ?? 20}`);
      }
      this.post('position fen ' + fen);
      const go = bot.depth ? `go depth ${bot.depth}` : `go movetime ${bot.movetime || 800}`;
      const best = await this.cmdUntil(go, l => l.startsWith('bestmove'));
      return best.split(' ')[1];
    });
  }
  stop() { this.post('stop'); }
  newGame() { return this.run(async () => { this.post('ucinewgame'); await this.isReady(); }); }
}
