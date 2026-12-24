// prh-rooms: WebSocket room relay.
// URL: /rooms/<game>/<code>?role=host|join&id=<clientId>&max=<n>&meta=<json>
// Host messages go to every client (or one client with _to). Client messages go to the
// host and, unless hostOnly, to the other clients too. Same semantics as the old PeerJS rooms.
const ok = s => /^[a-z0-9-]{1,40}$/i.test(s);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/\/rooms\/([^/]+)\/([^/]+)\/?$/);
    if (url.pathname.endsWith('/rooms/ping')) return new Response('ok', { headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    if (!m || !ok(m[1]) || !ok(m[2])) return new Response('not found', { status: 404 });
    const name = `${m[1]}:${m[2]}`.toLowerCase();
    return env.ROOMS.get(env.ROOMS.idFromName(name)).fetch(req);
  },
};

export class Room {
  constructor(state) {
    this.state = state;
  }
  socks() { return this.state.getWebSockets(); }
  info(ws) { return ws.deserializeAttachment() || {}; }
  host() { return this.socks().find(ws => this.info(ws).role === 'host'); }
  clients() { return this.socks().filter(ws => this.info(ws).role === 'join'); }

  async fetch(req) {
    const url = new URL(req.url);
    // a plain GET says how many people are connected (the shooter's menu shows it)
    if (req.headers.get('Upgrade') !== 'websocket') return new Response(JSON.stringify({ n: this.socks().filter(ws => this.info(ws).role).length }), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'join';
    const id = (url.searchParams.get('id') || Math.random().toString(36).slice(2, 10)).slice(0, 48);
    const max = Math.min(64, Math.max(2, +url.searchParams.get('max') || 8));
    let meta = {};
    try { meta = JSON.parse(url.searchParams.get('meta') || '{}'); } catch {}

    const [client, server] = Object.values(new WebSocketPair());
    const refuse = reason => { this.state.acceptWebSocket(server); server.send(JSON.stringify({ _sys: 'error', reason })); server.close(4000, reason); return new Response(null, { status: 101, webSocket: client }); };

    const host = this.host();
    if (role === 'host' && host) return refuse('taken');
    if (role === 'join' && !host) return refuse('notfound');
    if (role === 'join') {
      const hi = this.info(host);
      if (this.clients().length >= (hi.max || 8) - 1) return refuse('full');
    }

    this.state.acceptWebSocket(server);
    server.serializeAttachment({ role, id, max, meta });
    server.send(JSON.stringify({ _sys: 'welcome', id }));
    if (role === 'join') this.send(host, { _sys: 'join', id, meta });
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, obj) { try { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); } catch {} }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > 256 * 1024) return;
    const me = this.info(ws);
    if (!me.role) return;
    if (data === '"ping"') { this.send(ws, '"pong"'); return; }
    let msg; try { msg = JSON.parse(data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (me.role === 'host') {
      const to = msg._to; delete msg._to;
      const out = JSON.stringify(msg);
      for (const c of this.clients()) if (!to || this.info(c).id === to) this.send(c, out);
    } else {
      msg.from = msg.from || me.id;
      const out = JSON.stringify(msg);
      const h = this.host(); if (h) this.send(h, out);
      if (!msg.hostOnly) for (const c of this.clients()) if (c !== ws) this.send(c, out);
    }
  }

  async webSocketClose(ws) { this.gone(ws); }
  async webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const me = this.info(ws);
    if (me.role === 'host') {
      for (const c of this.clients()) { this.send(c, { _sys: 'hostleft' }); try { c.close(1000, 'host left'); } catch {} }
    } else if (me.role === 'join') {
      const h = this.host(); if (h) this.send(h, { _sys: 'leave', id: me.id });
    }
    ws.serializeAttachment({});
    try { ws.close(1000, 'bye'); } catch {}
  }
}
