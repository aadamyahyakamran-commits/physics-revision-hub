// Text chat for Rift: lobby + in-match. Enter = all chat, Y = team chat (team modes).
// Messages go through the friend room (the host relays them); bots chime in now and then.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAXLEN = 120, KEEP = 60, FADE = 10;

const BOT_LINES = {
  kill: ['ez', 'too slow', 'sit', 'next', 'gotcha', 'that one was clean', 'lol', 'diff', 'reload faster next time', 'clipped'],
  died: ['nice shot', 'how', 'lag', 'ok that was good', 'ugh', 'wp', 'i was reloading', 'rematch me', 'whatever', 'ns'],
  head: ['HEADSHOT', 'tap tap', 'one tap', 'right between the eyes'],
  start: ['glhf', 'gl hf', 'lets go', 'go go go', 'ready', 'wish me luck'],
  end: ['gg', 'gg wp', 'ggs', 'close one', 'again?'],
};
const pick = a => a[(Math.random() * a.length) | 0];

export function createChat({ ui, getRoom, me, teamOf, onOpenChange }) {
  const log = [];          // { name, team, text, scope, t, sys }
  let mode = null;         // 'all' | 'team' | null (closed)
  let lastSend = 0;
  let host = null;         // element the chat is rendered into
  let lobbyMode = false;

  const el = document.createElement('div');
  el.className = 'chat';
  el.innerHTML = `<div class="clog"></div><div class="cin"><span class="cscope"></span><input maxlength="${MAXLEN}" spellcheck="false" autocomplete="off" placeholder="say something…"></div>`;
  const logEl = el.querySelector('.clog'), input = el.querySelector('input'), scopeEl = el.querySelector('.cscope');

  function render() {
    const now = performance.now() / 1000;
    logEl.innerHTML = log.map(m => {
      const age = now - m.t, old = !lobbyMode && !mode && age > FADE;
      if (old && !mode) return '';
      const tc = m.sys ? 'sys' : m.team === 'a' ? 'A' : m.team === 'b' ? 'B' : 'F';
      return `<div class="cl ${old ? 'old' : ''} ${age < FADE && age > FADE - 1.5 && !mode && !lobbyMode ? 'fading' : ''}">${m.sys ? `<i>${esc(m.text)}</i>` : `${m.scope === 'team' ? '<em>[TEAM]</em> ' : ''}<b class="${tc}">${esc(m.name)}${m.bot ? '<small>bot</small>' : ''}</b> ${esc(m.text)}`}</div>`;
    }).join('');
    logEl.scrollTop = logEl.scrollHeight;
    el.classList.toggle('open', !!mode || lobbyMode);
    scopeEl.textContent = mode === 'team' ? 'TEAM' : 'ALL';
    scopeEl.className = 'cscope ' + (mode === 'team' ? 'team' : '');
  }
  setInterval(() => { if (!mode && !lobbyMode && log.length) render(); }, 500);

  function push(m) {
    if (m.scope === 'team' && teamOf && me() && m.team !== teamOf(me())) return;   // not my team
    log.push({ ...m, t: performance.now() / 1000 });
    if (log.length > KEEP) log.shift();
    render();
  }
  function system(text) { push({ sys: true, text }); }

  function send(text, scope) {
    text = text.replace(/\s+/g, ' ').trim().slice(0, MAXLEN);
    if (!text) return;
    const now = performance.now();
    if (now - lastSend < 600) { system('Slow down a bit.'); return; }
    lastSend = now;
    const who = me() || {};
    const msg = { t: 'chat', name: who.name || 'Guest', team: who.team || null, text, scope };
    push(msg);
    getRoom()?.send(msg);
  }

  function open(scope = 'all') {
    if (!host) return;
    mode = scope;
    render();
    input.value = '';
    input.focus();
    onOpenChange?.(true);
  }
  function close() {
    if (!mode) return;
    mode = null; input.blur(); render(); onOpenChange?.(false);
  }
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); send(input.value, lobbyMode ? 'all' : mode || 'all'); input.value = ''; if (!lobbyMode) close(); }
    else if (e.code === 'Escape') { e.preventDefault(); input.value = ''; if (!lobbyMode) close(); else input.blur(); }
  });
  input.addEventListener('keyup', e => e.stopPropagation());

  // bots: authority-side only, sparing
  let botBudget = 0;
  function botSay(bot, kind, chance = 0.25) {
    if (!bot || Math.random() > chance) return;
    const now = performance.now() / 1000;
    if (now < botBudget) return;
    botBudget = now + 2.5 + Math.random() * 4;
    const msg = { t: 'chat', name: bot.name, team: bot.team, text: pick(BOT_LINES[kind]), scope: 'all', bot: true };
    setTimeout(() => { push(msg); getRoom()?.send(msg); }, 400 + Math.random() * 1400);
  }

  return {
    el, push, system, open, close, botSay,
    get isOpen() { return !!mode; },
    attach(parent, { lobby = false } = {}) { host = parent; lobbyMode = lobby; parent.appendChild(el); el.classList.toggle('inlobby', lobby); mode = null; render(); },
    detach() { el.remove(); host = null; mode = null; lobbyMode = false; },
    clear() { log.length = 0; render(); },
  };
}
