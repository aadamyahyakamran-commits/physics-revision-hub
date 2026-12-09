import './style.css';
import { Account, CLOUD } from './account.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = n => Math.floor(n).toLocaleString('en-US');

export const LOGO = `<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke-width="1.8">
  <ellipse cx="16" cy="16" rx="13" ry="5.2" stroke="#36dcff"/>
  <ellipse cx="16" cy="16" rx="13" ry="5.2" stroke="#c6ff2e" transform="rotate(60 16 16)"/>
  <ellipse cx="16" cy="16" rx="13" ry="5.2" stroke="#ff7ab0" transform="rotate(120 16 16)"/>
  <circle cx="16" cy="16" r="2.6" fill="#fff" stroke="none"/></svg>`;

const GSVG = `<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>`;

let toastBox;
export function toast(msg, cls = '') {
  if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toasts'; document.body.appendChild(toastBox); }
  const t = document.createElement('div');
  t.className = 'toast ' + cls;
  t.textContent = msg;
  toastBox.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, 2600);
}
export function coinToast(n, why = '') {
  if (n > 0) toast(`+${fmt(n)} coins${why ? ' · ' + why : ''}`, 'coin');
}

export function modal(html, { dismiss = true } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal">${html}</div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  if (dismiss) bg.addEventListener('pointerdown', e => { if (e.target === bg) close(); });
  bg.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
  return { el: bg.firstElementChild, close };
}

export function avatarHTML(user) {
  if (user?.photo) return `<span class="avatar"><img src="${esc(user.photo)}" alt="" referrerpolicy="no-referrer"></span>`;
  return `<span class="avatar">${esc((user?.name || '?')[0].toUpperCase())}</span>`;
}

export function mountHeader({ crumb = '', home = '/' } = {}) {
  const bar = document.createElement('header');
  bar.className = 'topbar';
  bar.innerHTML = `
    <a class="logo" href="${home}">${LOGO}<span>Physics Revision Hub</span></a>
    ${crumb ? `<span class="crumb">/ ${esc(crumb)}</span>` : ''}
    <span class="spacer"></span>
    <span class="coins" title="Coins"><span class="coin-ico"></span><b id="hdrCoins">0</b></span>
    <button class="acct" id="acctBtn" aria-haspopup="true"></button>
    <div class="menu" id="acctMenu"></div>`;
  document.body.prepend(bar);
  const btn = bar.querySelector('#acctBtn');
  const menu = bar.querySelector('#acctMenu');
  btn.addEventListener('click', e => { e.stopPropagation(); menu.classList.toggle('open'); renderMenu(); });
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target) && e.target !== btn && !btn.contains(e.target)) menu.classList.remove('open'); });

  function renderMenu() {
    const u = Account.user;
    const google = u?.provider === 'google';
    const others = Account.localProfiles().filter(p => p.uid !== u?.uid);
    menu.innerHTML = `
      <h4>${esc(u?.name || 'Guest')}</h4>
      <div class="sub">${google ? 'Signed in with Google · saves sync everywhere' : 'Local profile · saved in this browser'}</div>
      <div class="row">
        ${google ? '' : `<button class="btn gbtn" id="mGoogle">${GSVG} Sign in with Google</button>`}
        <button class="btn small" id="mRename">Change display name</button>
        ${google ? `<button class="btn small" id="mOut">Sign out</button>` : ''}
      </div>
      ${google ? '' : `<hr><div class="sub" style="margin-bottom:8px">Local profiles on this device</div>
      <div class="row plist">
        ${others.map(p => `<button class="btn small" data-uid="${esc(p.uid)}"><span>${esc(p.name)}</span><span style="color:var(--gold)">${fmt(p.coins)}</span></button>`).join('')}
        <button class="btn small ghost" id="mNew">+ New local profile</button>
      </div>`}`;
    menu.querySelector('#mGoogle')?.addEventListener('click', async () => {
      if (!CLOUD) {
        modal(`<h3>Google sign-in isn't switched on yet</h3>
          <p style="color:var(--dim)">The site owner needs to paste a Firebase config into <code>src/core/firebase-config.js</code> (steps in SETUP.md). Until then, progress saves to a local profile in this browser, and it carries over the first time you sign in with Google.</p>
          <button class="btn primary" data-close>Got it</button>`);
        return;
      }
      try { await Account.signInGoogle(); toast('Signed in'); menu.classList.remove('open'); }
      catch (e) { toast(e.code === 'auth/popup-blocked' ? 'Popup blocked: allow popups for this site' : 'Sign-in cancelled'); }
    });
    menu.querySelector('#mOut')?.addEventListener('click', async () => { await Account.signOut(); menu.classList.remove('open'); toast('Signed out'); });
    menu.querySelector('#mRename')?.addEventListener('click', () => {
      const m = modal(`<h3>Display name</h3><p style="color:var(--dim);margin-top:0">Shown on leaderboards and to friends.</p>
        <form id="rn" style="display:flex;gap:8px"><input class="input" id="rnI" maxlength="18" value="${esc(Account.user?.name)}" style="flex:1"><button class="btn primary">Save</button></form>`);
      const i = m.el.querySelector('#rnI'); i.focus(); i.select();
      m.el.querySelector('#rn').addEventListener('submit', e => { e.preventDefault(); Account.rename(i.value); m.close(); renderMenu(); });
    });
    menu.querySelector('#mNew')?.addEventListener('click', () => {
      const m = modal(`<h3>New local profile</h3><form id="np" style="display:flex;gap:8px"><input class="input" id="npI" maxlength="18" placeholder="Name" style="flex:1"><button class="btn primary">Create</button></form>`);
      const i = m.el.querySelector('#npI'); i.focus();
      m.el.querySelector('#np').addEventListener('submit', async e => { e.preventDefault(); await Account.saveNow(); Account.createLocal(i.value); m.close(); location.reload(); });
    });
    menu.querySelectorAll('[data-uid]').forEach(b => b.addEventListener('click', async () => { await Account.saveNow(); Account.useLocal(b.dataset.uid); location.reload(); }));
  }

  Account.onChange(a => {
    bar.querySelector('#hdrCoins').textContent = fmt(a.data.coins);
    btn.innerHTML = `${avatarHTML(a.user)}<span class="nm">${esc(a.user?.name || 'Guest')}</span>`;
  });
  return bar;
}
