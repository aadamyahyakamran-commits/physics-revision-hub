// Friend multiplayer over WebRTC (PeerJS). The host's browser relays everything,
// so no game server is needed. Rooms are joined with a short code.
import Peer from 'peerjs';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 5 }, () => ALPHA[(Math.random() * ALPHA.length) | 0]).join('');
const peerId = (game, code) => `physrevhub-${game}-${code}`.toLowerCase();

export class Room {
  constructor(game) {
    this.game = game;
    this.isHost = false;
    this.code = null;
    this.peer = null;
    this.conns = new Map(); // id -> conn (host side) ; on client: 'host' -> conn
    this.handlers = {};
    this.myId = Math.random().toString(36).slice(2, 9);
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

  // fixedCode: a well-known room everyone can find (Skyfront's single shared world)
  host(maxPlayers = 8, fixedCode = null) {
    this.isHost = true;
    return new Promise((resolve, reject) => {
      const tryOpen = (attempt) => {
        this.code = fixedCode || makeCode();
        const peer = new Peer(peerId(this.game, this.code), { debug: 0 });
        peer.on('open', () => { this.peer = peer; resolve(this.code); });
        peer.on('error', e => {
          if (e.type === 'unavailable-id' && attempt < 4 && !fixedCode) { peer.destroy(); tryOpen(attempt + 1); }
          else if (!this.peer) reject(e); else this.fire('error', e);
        });
        peer.on('connection', conn => {
          if (this.conns.size >= maxPlayers - 1) { conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); }); return; }
          conn.on('open', () => {
            this.conns.set(conn.peer, conn);
            this.fire('join', conn.peer, conn.metadata || {});
          });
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

  join(code, meta = {}) {
    this.isHost = false;
    this.code = code.toUpperCase().trim();
    return new Promise((resolve, reject) => {
      const peer = new Peer(undefined, { debug: 0 });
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

  get id() { return this.isHost ? peerId(this.game, this.code) : this.myId; }

  send(msg) {
    msg.from = this.id;
    for (const c of this.conns.values()) if (c.open) c.send(msg);
  }
  sendTo(id, msg) {
    msg.from = this.id;
    const c = this.conns.get(id);
    if (c?.open) c.send(msg);
  }
  close() {
    for (const c of this.conns.values()) try { c.close(); } catch {}
    this.conns.clear();
    try { this.peer?.destroy(); } catch {}
  }
}
