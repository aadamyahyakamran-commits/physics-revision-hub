// Topic pages open on revision notes for that topic. The interactive part only loads when you ask
// for it (one click, then straight in for the rest of the browser session).
import { mountHeader } from './core/ui.js';
import './core/style.css';

const LOAD = {
  aero: () => import('./games/skyfront/main.js'),
  motion: () => import('./games/velocity/main.js'),
  stellar: () => import('./games/starforge/main.js'),
  fields: () => import('./games/rift/main.js'),
  logic: () => import('./games/gambit/main.js'),
  forces: () => import('./games/apex/main.js'),
};
const notes = document.getElementById('notes');
// works with /topics/motion.html and with hosts that drop the .html (dezmos.org serves /topics/motion)
const game = (location.pathname.match(/\/([a-z]+)(?:\.html)?\/?$/) || [])[1];
const key = 'prh_open_' + game;

document.head.insertAdjacentHTML('beforeend', `<style>
#notes { max-width: 820px; margin: 0 auto; padding: clamp(24px,4vw,46px) max(18px,3vw) 60px; color: #c9cdd9; font: 16px/1.7 var(--body, system-ui); }
#notes h1 { font: 700 clamp(30px,4vw,44px)/1.1 var(--head, system-ui); color: #fff; margin: 0 0 16px; }
#notes p { margin: 0 0 16px; }
#open { margin-top: 10px; font: 600 15px var(--head, system-ui); padding: 11px 20px; border-radius: 10px; border: 1px solid #ffffff30; background: #ffffff12; color: #fff; cursor: pointer; }
#open:hover { background: #ffffff20; }
header .coins { display: none !important; }
</style>`);

function launch() {
  try { sessionStorage.setItem(key, '1'); } catch {}
  notes.remove(); document.querySelector('header')?.remove();
  document.body.insertAdjacentHTML('beforeend', '<div id="ld" style="position:fixed;inset:0;display:grid;place-items:center;color:#9aa6bd;font:16px system-ui">Loading…</div>');
  LOAD[game]().then(() => document.getElementById('ld')?.remove());
}
let open = false; try { open = sessionStorage.getItem(key) === '1'; } catch {}
if (!LOAD[game]) { /* unknown page: just show the notes */ }
else if (open || !notes) launch();
if (LOAD[game] && !(open || !notes)) { mountHeader({ crumb: notes.querySelector('h1').textContent, home: '../index.html' }); document.getElementById('open').onclick = launch; }
