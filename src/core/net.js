// Multiplayer rooms. Main path: a small WebSocket relay (rooms-worker/, a Cloudflare
// Durable Object per room) over normal HTTPS, which works on locked-down networks
// where peer-to-peer WebRTC can't connect. If the relay can't be reached at all we
// fall back to the old PeerJS peer-to-peer rooms. Rooms are joined with a short code.
import Peer from 'peerjs';
import { RELAYS } from './relay-config.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 5 }, () => ALPHA[(Math.random() * ALPHA.length) | 0]).join('');
const peerId = (game, code) => `physrevhub-${game}-${code}`.toLowerCase();
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
const err = (message, type) => Object.assign(new Error(message), { type });
const relayBases = () => {
  const list = [];
  const o = new URLSearchParams(location.search).get('relay'); if (o) list.push(o);
  if (/(^|\.)dezmos\.org$/.test(location.hostname)) list.push(`wss://${location.host}/rooms`);
  for (const r of RELAYS) if (!list.includes(r)) list.push(r);
  return list;
};

// open a relay socket; resolves on 'welcome', rejects with .type 'refused' (room said no)
// or 'unreachable' (couldn't talk to the relay at all)
function openRelay(base, game, code, role, id, max, meta) {
  return new Promise((resolve, reject) => {
    const q = new URLSearchParams({ role, id, max: String(max), meta: JSON.stringify(meta || {}) });
    let ws; try { ws = new WebSocket(`${base}/${encodeURIComponent(game)}/${encodeURIComponent(code.toLowerCase())}?${q}`); } catch { reject(err('relay unreachable', 'unreachable')); return; }
    let done = false;
    const fail = e => { if (done) return; done = true; clearTimeout(t); try { ws.close(); } catch {} reject(e); };
    const t = setTimeout(() => fail(err('relay timed out', 'unreachable')), 6000);
    ws.onmessage = ev => {
      if (done) return;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m?._sys === 'welcome') { done = true; clearTimeout(t); ws.onmessage = ws.onclose = ws.onerror = null; resolve(ws); }
      else if (m?._sys === 'error') fail(err(m.reason, 'refused'));
    };
    ws.onerror = () => fail(err('relay unreachable', 'unreachable'));
    ws.onclose = () => fail(err('relay closed', 'unreachable'));
  });
}

export class Room {
  constructor(game) {
    this.game = game;
    this.isHost = false;
    this.code = null;
    this.peer = null;
    this.ws = null;
    this.transport = null; // 'relay' | 'p2p'
    this.conns = new Map(); // p2p: id -> conn (host side) ; on client: 'host' -> conn
    this.members = new Set(); // relay host: client ids
    this.handlers = {};
    this.myId = Math.random().toString(36).slice(2, 9);
    this.closed = false;
  }
  on(ev, fn) {
    (this.handlers[ev] ||= []).push(fn);
    if (ev === 'msg' && this.backlog?.length) { const b = this.backlog; this.backlog = []; b.forEach(a => fn(...a)); }
    return this;
  }
  fire(ev, ...a) {
    const hs = this.handlers[ev] || [];
    if (ev === 'msg' && !hs.length) { (this.backlog ||= []).push(a); return; }
    hs.forEach(f => f(...a));
  }

  // ---- relay plumbing
  async tryRelay(role, code, max, meta) {
    let lastRefusal = null;
    for (const base of relayBases()) {
      try { return await openRelay(base, this.game, code, role, role === 'host' ? peerId(this.game, code) : this.myId, max, meta); }
      catch (e) { if (e.type === 'refused') { lastRefusal = e; break; } }
    }
    if (lastRefusal) throw lastRefusal;
    throw err('relay unreachable', 'unreachable');
  }
  attach(ws) {
    this.ws = ws; this.transport = 'relay';
    this.ping = setInterval(() => { if (ws.readyState === 1) ws.send('"ping"'); }, 20000);
    ws.onmessage = ev => {
      if (ev.data === '"pong"') return;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m._sys) {
        if (m._sys === 'join') { this.members.add(m.id); this.fire('join', m.id, m.meta || {}); }
        else if (m._sys === 'leave') { this.members.delete(m.id); this.fire('leave', m.id); }
        else if (m._sys === 'hostleft') this.fire('hostleft');
        return;
      }
      this.fire('msg', m, m.from || (this.isHost ? 'unknown' : 'host'));
    };
    ws.onclose = () => { clearInterval(this.ping); if (this.closed) return; if (this.isHost) this.fire('error', err('lost connection to the room server', 'network')); else this.fire('hostleft'); };
  }

  // fixedCode: a well-known room everyone can find (Skyfront's single shared world)
  async host(maxPlayers = 8, fixedCode = null) {
    this.isHost = true;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = fixedCode || makeCode();
      try { const ws = await this.tryRelay('host', code, maxPlayers); this.code = code; this.attach(ws); return code; }
      catch (e) {
        if (e.type === 'refused' && e.message === 'taken') { if (fixedCode) throw err('room already open', 'unavailable-id'); continue; }
        if (e.type === 'unreachable') return this.hostP2P(maxPlayers, fixedCode);
        throw e;
      }
    }
    throw err('could not open a room', 'unavailable-id');
  }

  async join(code, meta = {}) {
    this.isHost = false;
    this.code = code.toUpperCase().trim();
    try { const ws = await this.tryRelay('join', this.code, 0, meta); this.attach(ws); return this.myId; }
    catch (e) {
      if (e.type === 'refused') throw new Error(e.message === 'full' ? 'Room is full' : 'Room not found');
      return this.joinP2P(meta);
    }
  }

  // ---- PeerJS fallback (only used when the relay is unreachable)
  hostP2P(maxPlayers, fixedCode) {
    this.transport = 'p2p';
    return new Promise((resolve, reject) => {
      const tryOpen = (attempt) => {
        this.code = fixedCode || makeCode();
        const peer = new Peer(peerId(this.game, this.code), { debug: 0, config: ICE });
        peer.on('open', () => { this.peer = peer; resolve(this.code); });
        peer.on('error', e => {
          if (e.type === 'unavailable-id' && attempt < 4 && !fixedCode) { peer.destroy(); tryOpen(attempt + 1); }
          else if (!this.peer) reject(e); else this.fire('error', e);
        });
        peer.on('connection', conn => {
          if (this.conns.size >= maxPlayers - 1) { conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); }); return; }
          conn.on('open', () => { this.conns.set(conn.peer, conn); this.fire('join', conn.peer, conn.metadata || {}); });
          conn.on('data', msg => {
            msg.from = msg.from || conn.peer;
            this.fire('msg', msg, conn.peer);
            if (!msg.hostOnly) for (const [id, c] of this.conns) if (id !== conn.peer && c.open) c.send(msg);
          });
          conn.on('close', () => { this.conns.delete(conn.peer); this.fire('leave', conn.peer); });
        });
      };
      tryOpen(0);
    });
  }
  joinP2P(meta) {
    this.transport = 'p2p';
    return new Promise((resolve, reject) => {
      const peer = new Peer(undefined, { debug: 0, config: ICE });
      this.peer = peer;
      const timer = setTimeout(() => reject(new Error('Room not found or host offline')), 12000);
      peer.on('open', id => {
        this.myId = id;
        const conn = peer.connect(peerId(this.game, this.code), { reliable: true, metadata: meta });
        conn.on('open', () => { clearTimeout(timer); this.conns.set('host', conn); resolve(id); });
        conn.on('data', msg => {
          if (msg.t === 'full') { reject(new Error('Room is full')); return; }
          this.fire('msg', msg, msg.from || 'host');
        });
        conn.on('close', () => this.fire('hostleft'));
      });
      peer.on('disconnected', () => this.fire('hostleft'));
      peer.on('error', e => { clearTimeout(timer); if (e.type === 'peer-unavailable') reject(new Error('Room not found')); else reject(e); });
    });
  }

  // alias: a player id the game picks itself, so it stays the same if the room changes hands
  get id() { return this.alias || (this.isHost ? peerId(this.game, this.code) : this.myId); }

  send(msg) {
    msg.from = this.id;
    if (this.transport === 'relay') { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg)); return; }
    for (const c of this.conns.values()) if (c.open) c.send(msg);
  }
  sendTo(id, msg) {
    msg.from = this.id;
    if (this.transport === 'relay') { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(this.isHost ? { ...msg, _to: id } : msg)); return; }
    const c = this.conns.get(id);
    if (c?.open) c.send(msg);
  }
  close() {
    this.closed = true;
    clearInterval(this.ping);
    try { this.ws?.close(1000, 'bye'); } catch {}
    for (const c of this.conns.values()) try { c.close(); } catch {}
    this.conns.clear();
    try { this.peer?.destroy(); } catch {}
  }
}
