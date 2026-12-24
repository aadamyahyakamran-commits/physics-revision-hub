// Online PvP. Everyone who presses Play lands on the same few public servers: the first one with a free
// seat, or a new one if they're all full. You join whatever match is running. Bots only sit in empty
// seats and stand up when a real player arrives. If whoever is hosting leaves, the next player takes over
// and the match carries on with the same score.
import { Room } from '../../core/net.js';
import { RELAYS } from '../../core/relay-config.js';
import { makeBots, matchLimit } from './game.js';
import { BotBrain } from './bot.js';
import { MAPS } from './data.js';

const QS = new URLSearchParams(location.search);
const TEST = (QS.get('server') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), SERVERS = 6;
// one set of servers per kind of match
export const QUEUE = { arena: { base: 'ARENA', seats: 8, humans: 10 }, breach: { base: 'BREACH', seats: 10, humans: 10, mode: 'breach' }, royale: { base: 'ROYALE', seats: 16, humans: 14, mode: 'royale' } };
const baseOf = q => TEST ? TEST + q[0].toUpperCase() : QUEUE[q].base;
export const PID = 'p' + Math.random().toString(36).slice(2, 10);
export const BREAK = 14, AWAY = 45;
export const MODE_NAME = { breach: 'Breach', royale: 'Royale', tdm: 'Team Deathmatch', ffa: 'Free for all', gun: 'Gun Game' };
const wait = ms => new Promise(r => setTimeout(r, ms)), pick = l => l[(Math.random() * l.length) | 0];
const newRoom = () => { const r = new Room('rift'); r.alias = r.myId = PID; return r; };

// how many people are on right now (only when the relay can say)
export async function playersOnline(q) {
  const base = (/(^|\.)dezmos\.org$/.test(location.hostname) ? `https://${location.host}/rooms` : RELAYS[0].replace(/^ws/, 'http')); let n = 0;
  const rs = await Promise.all([1, 2, 3].map(i => fetch(`${base}/rift/${(baseOf(q) + i).toLowerCase()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)));
  if (rs.every(r => !r)) return null; for (const r of rs) n += r?.n || 0; return n;
}

// G: game state, me(): my roster entry, start(cfg, roster, auth), ui: { toast, system, votes, waiting, lost }
export function createOnline({ G, entry, start, ui }) {
  const skip = new Map();   // servers whose host went silent, left alone for a minute
  const O = { heard: 0, on: false, host: false, room: null, q: 'arena', first: null, code: '', mid: '', cfg: null, votes: null, busy: false, humansSeen: 0, away: 0 };
  let timer = 0, sweep = 0;
  const m = () => G.match, humans = () => m()?.actors.filter(a => !a.isBot) || [];
  const teamMode = () => O.cfg?.mode === 'tdm' || O.cfg?.mode === 'breach', Qu = () => QUEUE[O.q];
  const ARENA = MAPS.filter(x => !x.only), FOR = mode => MAPS.filter(x => x.for === mode || x.only === mode);
  const send = x => O.room?.send(x), rid = new Map();

  function wire(room) {
    O.heard = performance.now(); room.on('msg', msg => { if (O.room === room) { O.heard = performance.now(); onMsg(msg); } });
    room.on('join', (id, meta) => { if (meta?.pid) rid.set(meta.pid, id); });
    room.on('leave', id => { if (O.room !== room || !O.host) return; for (const [p, r] of rid) if (r === id) { rid.delete(p); drop(p); return; } drop(id); });
    room.on('hostleft', () => { if (O.room === room) takeover(); });
    room.on('error', () => { if (O.room === room) takeover(); });
  }
  const tell = (pid, x) => O.room?.sendTo(rid.get(pid) || pid, x);
  // one attempt at a server: 'in' (joined), 'host' (opened it), 'full', or 'no'
  async function tryServer(code, host) {
    const room = newRoom();
    if (!host) try { await room.join(code, { pid: PID }); O.room = room; O.host = false; O.code = code; wire(room); return 'in'; } catch (e) { room.close(); if (/full/i.test(e?.message || '')) return 'full'; }
    const r2 = newRoom();
    try { await r2.host(Qu().humans, code); O.room = r2; O.host = true; O.code = code; wire(r2); return 'host'; } catch (e) { r2.close(); return e?.type === 'unavailable-id' ? 'taken' : 'no'; }
  }
  async function join(q = O.q) {
    if (O.busy) return false; O.busy = true; leave(true); O.on = true; O.q = q; const BASE = baseOf(q);
    try {
      for (let i = 1; i <= SERVERS && O.on; i++) if (!(skip.get(BASE + i) > performance.now())) for (let k = 0; k < 4 && O.on; k++) {
        const r = await tryServer(BASE + i); if (!O.on) { O.room?.close(); O.room = null; return false; }
        if (r === 'full') break; if (r === 'taken') { await wait(250 + Math.random() * 400); continue; }
        if (r === 'in') { G.room = O.room; send({ t: 'pjoin', hostOnly: true, r: entry(PID, null), mid: '' }); clearTimeout(timer); timer = setTimeout(() => { if (O.on && !G.match) { O.room?.close(); O.room = null; O.on = false; ui.lost('That server didn\'t answer. Try again.'); } }, 9000); return true; }
        if (r === 'host') { G.room = O.room; round(O.first || (Qu().mode ? { mode: Qu().mode, map: pick(FOR(Qu().mode)).id } : { mode: 'tdm', map: Math.random() < 0.5 ? 'terrace' : pick(ARENA).id })); return true; }
        break;
      }
      O.on = false; ui.offline(); return false;
    } finally { O.busy = false; }
  }
  function leave(quiet) { clearTimeout(timer); if (O.room) { if (!quiet) send({ t: 'bye' }); O.room.close(); } O.room = null; if (G.online) G.room = null; O.on = O.host = false; O.votes = null; O.humansSeen = 0; rid.clear(); }

  // ---------------- hosting
  const seat = (r, team) => ({ ...r, team, k: r.k || 0, d: r.d || 0, hs: r.hs || 0, dmg: r.dmg || 0, gg: r.gg || 0 });
  function round(c, people = null) {
    O.cfg = { mode: c.mode, map: c.map, diff: 'normal', online: true, seed: (Math.random() * 1e9) | 0 }; O.mid = Math.random().toString(36).slice(2, 8); O.votes = null; O.hostId = PID; O.host = true;
    const list = (people || [entry(PID, null)]).map(r => ({ ...r })), tdm = teamMode(), SEATS = Qu().seats;
    if (tdm) list.sort(() => Math.random() - 0.5); list.forEach((r, i) => { r.team = tdm ? 'ab'[i % 2] : r.id; r.k = r.d = r.hs = r.dmg = r.gg = 0; });
    const n = { a: list.filter(r => r.team === 'a').length, b: list.filter(r => r.team === 'b').length }, need = Math.max(0, SEATS - list.length + (tdm && list.length % 2 && list.length >= SEATS ? 1 : 0));
    const bots = makeBots(need, i => { if (!tdm) return 'f' + Math.random().toString(36).slice(2, 7); const t = n.a <= n.b ? 'a' : 'b'; n[t]++; return t; });
    const roster = [...list, ...bots]; O.cfg.limit = matchLimit(O.cfg.mode, SEATS);
    if (O.room) send({ t: 'start', cfg: O.cfg, roster, mid: O.mid }); start(O.cfg, roster, true);
  }
  const packed = a => ({ id: a.id, name: a.name, team: a.team, isBot: a.isBot, agent: a.agent.id, primary: a.primary, secondary: a.secondary, melee: a.meleeW, skins: a.skins, rp: a.rp || 0, k: a.kills, d: a.deaths, hs: a.headshots, dmg: a.damage, gg: a.gg });
  function sync(pid) { const g = m(); if (!g) return; tell(pid, { t: 'sync', mid: O.mid, cfg: O.cfg, roster: g.actors.map(packed), score: g.score, time: +g.time.toFixed(1), over: g.over, rules: g.rules?.pack?.(), walls: g.rules ? undefined : g.walls?.pack(), votes: O.votes && { opts: O.votes.opts, left: left() } }); }
  function admit(r) {
    const g = m(); if (!g || !r?.id) return; r.name = String(r.name || 'Guest').slice(0, 18);
    const SEATS = Qu().seats; if (!g.actors.some(a => a.id === r.id)) {
      const c = { a: 0, b: 0 }; let team = r.id, out = null; for (const a of g.actors) if (!a.isBot) c[a.team] = (c[a.team] || 0) + 1;
      if (teamMode()) team = c.a !== c.b ? (c.a < c.b ? 'a' : 'b') : g.score.a <= g.score.b ? 'a' : 'b';
      const bots = g.actors.filter(a => a.isBot); if (g.actors.length >= SEATS) out = (teamMode() ? bots.filter(a => a.team === team) : bots).sort((x, y) => x.kills - y.kills)[0] || null;
      if (out) g.removeActor(out.id); const s = seat(r, team); g.addActor(s, true); send({ t: 'add', r: s, rm: out?.id || null }); ui.system(`${r.name} joined`); send({ t: 'sys', text: `${r.name} joined` }); ui.joined?.(r.name);
    }
    const a = g.actors.find(x => x.id === r.id); a.seen = performance.now(); sync(r.id);
  }
  function drop(pid) {
    const g = m(), a = g?.actors.find(x => x.id === pid && !x.isBot); if (!a || a.local) return;
    const name = a.name; g.removeActor(pid); send({ t: 'rm', id: pid }); ui.system(`${name} left`); send({ t: 'sys', text: `${name} left` });
    fill();
  }
  // a bot for every empty seat, on whichever side is short
  function fill() {
    const g = m(); if (!g || g.over) return;
    if (g.rules?.nofill) return; while (g.actors.length < Qu().seats) { const c = { a: 0, b: 0 }; for (const a of g.actors) c[a.team]++; const [b] = makeBots(1, () => teamMode() ? (c.a <= c.b ? 'a' : 'b') : 'f' + Math.random().toString(36).slice(2, 7), new Set(g.actors.map(x => x.name))); g.addActor(b, true); send({ t: 'add', r: b, rm: null }); }
  }

  // ---------------- between matches: everyone votes on what's next
  const left = () => O.votes ? Math.max(0, (O.votes.until - performance.now()) / 1000) : 0;
  function options() { if (Qu().mode) return FOR(Qu().mode).slice(0, 3).map(x => ({ mode: Qu().mode, map: x.id })); const cur = O.cfg, all = []; for (const mode of ['tdm', 'gun', 'ffa']) for (const mp of ARENA) if (mp.id !== cur.map) all.push({ mode, map: mp.id }); const o = [pick(all.filter(x => x.mode === 'tdm'))]; while (o.length < 3) { const x = pick(all); if (!o.some(y => y.mode === x.mode)) o.push(x); } return o.sort(() => Math.random() - 0.5); }
  function openVote(opts, secs) { O.votes = { opts, by: new Map(), c: opts.map(() => 0), until: performance.now() + secs * 1000, mine: -1 }; clearTimeout(timer); if (O.host) timer = setTimeout(nextRound, secs * 1000); }
  function ended() { if (!O.host) return; const opts = options(); openVote(opts, BREAK); send({ t: 'voting', opts, left: BREAK }); ui.votes(); }
  function vote(i) { if (!O.votes) return; O.votes.mine = i; if (O.host) count(PID, i); else send({ t: 'vote', hostOnly: true, id: PID, i }); ui.votes(); }
  function count(id, i) { if (!O.votes) return; O.votes.by.set(id, i); O.votes.c = O.votes.opts.map((_, k) => [...O.votes.by.values()].filter(v => v === k).length); send({ t: 'votes', c: O.votes.c }); ui.votes(); }
  function nextRound() { if (!O.on || !O.host || !O.votes) return; const c = O.votes.c, top = Math.max(...c), i = pick(c.map((_, k) => k).filter(k => c[k] === top)); round(O.votes.opts[i], humans().map(a => a.local ? { ...entry(PID, null) } : packed(a))); }

  // ---------------- the host left: the first player in line takes the seat, the rest rejoin. The match never stops
  async function takeover() {
    const g = m(); O.room?.close(); O.room = G.room = null; if (!O.on) return; if (!g) { O.on = false; join(); return; }
    const old = O.hostId; O.host = false; if (old && old !== PID) g.removeActor(old);
    const line = humans().map(a => a.id).sort(), mine = Math.max(0, line.indexOf(PID)), code = O.code; ui.system('Host left. Moving the match over…');
    if (mine) await wait(900 + mine * 350);
    for (let k = 0; k < 8 && O.on && !O.room; k++) {
      const r = await tryServer(code, mine === 0 && k === 0 || k > 4); if (!O.on) { O.room?.close(); O.room = null; return; }
      if (r === 'in') { G.room = O.room; send({ t: 'pjoin', hostOnly: true, r: entry(PID, null), mid: O.mid }); return; }
      if (r === 'host') { G.room = O.room; crown(); return; }
      if (r === 'full') { O.on = false; ui.lost('The server filled up. Join again.'); return; } await wait(500 + Math.random() * 500);
    }
    if (O.on && !O.room) { for (const a of humans()) if (!a.local) g.removeActor(a.id); crown(); ui.system('No connection. Playing on with bots.'); }
  }
  function crown() {   // I'm the host now
    const g = m(); O.host = true; O.hostId = PID; if (!g) return; g.isAuthority = true; const now = performance.now(); for (const a of g.actors) { a.seen = now + 4000; if (a.isBot && !a.brain) { a.brain = new BotBrain(a, g, g.diff); a.net = null; a.snaps.length = 0; if (a.dead) a.respawnT = 1; } }
    if (O.votes) { const l = Math.max(3, left()); openVote(O.votes.opts, l); } else if (g.over) ended(); ui.system('You\'re hosting now.'); setTimeout(() => { if (O.host && m() === g) fill(); }, 5000);
  }

  // ---------------- messages (the shared ones, like shots and hits, are handled in main.js)
  function onMsg(x) {
    const g = m();
    switch (x.t) {
      case 'pjoin': if (O.host) admit(x.r); return;
      case 'sync': {
        if (O.host) return; clearTimeout(timer); O.hostId = x.from; O.cfg = x.cfg; const same = g && O.mid === x.mid; O.mid = x.mid;
        if (!same) { start({ ...x.cfg, rules: x.rules }, x.roster, false); } else if (x.rules) g.rules?.unpack?.(x.rules, true); if (x.walls) m()?.walls?.unpack(x.walls);
        const h = m(); if (same) { for (const a of h.actors) if (!a.local) { a.snaps.length = 0; a.off = null; } for (const a of [...h.actors]) if (!a.local && !x.roster.some(r => r.id === a.id)) h.removeActor(a.id); for (const r of x.roster) if (!h.actors.some(a => a.id === r.id)) h.addActor(r, true); }
        for (const r of x.roster) { const a = h.actors.find(q => q.id === r.id); if (a) { a.kills = r.k || 0; a.deaths = r.d || 0; a.headshots = r.hs || 0; a.damage = r.dmg || 0; if (a.gg !== (r.gg || 0)) { a.gg = r.gg || 0; a.refreshGun(); } } }
        h.score = x.score; h.time = x.time; if (x.over && !h.over) h.end(); if (x.votes) { openVote(x.votes.opts, x.votes.left); ui.votes(); } return;
      }
      case 'add': if (g && !O.host) { if (x.rm) g.removeActor(x.rm); if (!g.actors.some(a => a.id === x.r.id)) g.addActor(x.r, true); if (!x.r.isBot) ui.joined?.(x.r.name); } return;
      case 'rm': if (g && !O.host) g.removeActor(x.id); return;
      case 'start': if (!O.host) { O.hostId = x.from; O.mid = x.mid; O.cfg = x.cfg; O.votes = null; if (x.roster.some(r => r.id === PID)) start(x.cfg, x.roster, false); else send({ t: 'pjoin', hostOnly: true, r: entry(PID, null), mid: '' }); } return;
      case 'voting': if (!O.host) { openVote(x.opts, x.left); ui.votes(); } return;
      case 'vote': if (O.host) count(x.id, x.i); return;
      case 'votes': if (O.votes) { O.votes.c = x.c; ui.votes(); } return;
      case 'bye': if (O.host) drop(x.from); return;
    }
    ui.msg(x);
  }
  // once a second: people who stopped sending are gone, and count who's real
  function tick(now) {
    if (now - sweep < 1000) return; sweep = now; const g = m(); if (!g) return;
    O.humansSeen = Math.max(O.humansSeen, humans().length); if (!O.room) return;
    if (!O.host) { if (now - O.heard > 8000) { skip.set(O.code, now + 60000); ui.system('The host stopped answering. Finding another match…'); join(); } return; }
    for (const a of humans()) if (!a.local && now - (a.seen || (a.seen = now)) > 9000) drop(a.id);
  }
  // done watching: leave this server alone for a while and look for the next one
  const elsewhere = () => { skip.set(O.code, performance.now() + 100000); const q = O.q; leave(); return join(q); };
  Object.assign(O, { elsewhere, join, leave, vote, ended, left, tick, humans, sync });
  return O;
}
