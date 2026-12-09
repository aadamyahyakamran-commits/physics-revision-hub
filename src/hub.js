// Home page: a plain physics revision page. The revision notes are the main content (they're in
// index.html so they read without JavaScript); below them is a simple text list of the topics.
import { mountHeader, esc } from './core/ui.js';

const TOPICS = [
  { slug: 'aero', name: 'Aerodynamics', line: 'Lift, drag, thrust and how speed changes a turn.' },
  { slug: 'motion', name: 'Motion', line: 'Speed, momentum and the forces on a banked curve.' },
  { slug: 'stellar', name: 'Stellar', line: 'The life cycle of a star, from fusion to supernova.' },
  { slug: 'fields', name: 'Fields', line: 'Movement, reaction time and projectile paths in 3D.' },
  { slug: 'logic', name: 'Logic', line: 'Strategy, calculation and analysing every step.' },
];

const css = `
#intro { max-width: 860px; margin: 0 auto; padding: clamp(26px,4vw,48px) max(18px,3vw) 0; }
#intro::before { content: 'Revision notes'; display: block; font: 700 clamp(28px,3.6vw,40px)/1.1 var(--head); color: var(--text, #fff); margin-bottom: 14px; }
#intro p { margin: 0 0 14px; color: #c9cdd9; font-size: 16px; line-height: 1.7; }
.topics { max-width: 860px; margin: 0 auto; padding: 18px max(18px,3vw) 40px; }
.topics h2 { font: 700 22px var(--head); margin: 10px 0 12px; }
.topics ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
.topics li { border-bottom: 1px solid var(--line); }
.topics a { display: flex; gap: 16px; align-items: baseline; padding: 13px 4px; color: inherit; text-decoration: none; }
.topics a:hover b { text-decoration: underline; }
.topics b { font: 600 16px var(--head); min-width: 130px; }
.topics span { color: var(--dim); font-size: 14.5px; }
header .coins { display: none !important; }
footer { text-align: center; color: #5e6479; font-size: 12.5px; padding: 0 16px 32px; }
footer a { color: inherit; }
`;

document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
mountHeader();

document.getElementById('hub').innerHTML = `
  <section class="topics">
    <h2>Interactive topics</h2>
    <ul>${TOPICS.map(t => `<li><a href="topics/${t.slug}.html"><b>${esc(t.name)}</b><span>${esc(t.line)}</span></a></li>`).join('')}</ul>
  </section>
  <footer>Physics Revision Hub · <a href="licences.txt">Open-source licences</a></footer>`;
