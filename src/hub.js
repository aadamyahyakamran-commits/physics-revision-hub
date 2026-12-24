// Home page: a plain physics revision page. The revision notes are the main content (they're in
// index.html so they read without JavaScript); below them is a simple text list of the topics.
import { mountHeader, esc } from './core/ui.js';

const TOPICS = [
  { slug: 'forces', name: 'Forces', tag: 'Interactive model', line: 'Grip, braking, downforce and circular motion.', color: '#b8ff14' },
  { slug: 'fields', name: 'Fields', tag: 'Interactive model', line: 'Movement, reaction time and projectile paths in 3D.', color: '#ff3d7f' },
  { slug: 'aero', name: 'Aerodynamics', tag: 'Interactive model', line: 'Lift, drag, thrust and how speed changes a turn.', color: '#4ab0ff' },
  { slug: 'motion', name: 'Motion', tag: 'Interactive model', line: 'Speed, momentum and the forces on a banked curve.', color: '#36dcff' },
  { slug: 'stellar', name: 'Stellar', tag: 'Interactive model', line: 'The life cycle of a star, from fusion to supernova.', color: '#ffc531' },
  { slug: 'logic', name: 'Logic', tag: 'Interactive model', line: 'Strategy, calculation and analysing every step.', color: '#81b64c' },
];

const css = `
#intro { max-width: 860px; margin: 0 auto; padding: clamp(26px,4vw,48px) max(18px,3vw) 0; }
#intro::before { content: 'Revision notes'; display: block; font: 700 clamp(28px,3.6vw,40px)/1.1 var(--head); color: var(--text, #fff); margin-bottom: 14px; }
#intro p { margin: 0 0 14px; color: #c9cdd9; font-size: 16px; line-height: 1.7; }
.topics { max-width: 1320px; margin: 0 auto; padding: 22px max(16px,3vw) 40px; }
.topics h2 { font: 700 22px var(--head); margin: 10px 0 14px; max-width: 860px; margin-left: auto; margin-right: auto; }
.grid { display: grid; grid-template-columns: repeat(12, minmax(0,1fr)); gap: 16px; }
.card { position: relative; display: flex; flex-direction: column; justify-content: flex-end; min-height: 280px; border-radius: 18px; overflow: hidden; text-decoration: none; color: #fff; background: #11131b; border: 1px solid var(--line); grid-column: span 3; isolation: isolate; transition: transform .2s, border-color .2s; }
.card.big { grid-column: span 6; min-height: 360px; }
.card:hover { transform: translateY(-3px); border-color: var(--c); }
.card .shot { position: absolute; inset: 0; z-index: -2; background-size: cover; background-position: center; transition: transform .5s; }
.card:hover .shot { transform: scale(1.04); }
.card::after { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(180deg, transparent 30%, #0b0c11ee 80%); }
.card .in { padding: 18px 20px 20px; }
.card .tg { display: inline-block; font: 600 12.5px var(--head); color: var(--c); margin-bottom: 4px; }
.card h3 { margin: 0; font: 700 clamp(24px,2.4vw,34px)/1.05 var(--head); }
.card p { margin: 8px 0 0; color: #c9cdd9; font-size: 14.5px; max-width: 46ch; }
.card .go { position: absolute; top: 14px; right: 14px; background: var(--c); color: #0b0c11; font: 700 13.5px var(--head); padding: 7px 15px; border-radius: 999px; opacity: 0; transform: translateY(-6px); transition: .2s; }
.card:hover .go, .card:focus-visible .go { opacity: 1; transform: none; }
.card:focus-visible { outline: 3px solid var(--c); outline-offset: 3px; }
@media (max-width: 1000px) { .grid { grid-template-columns: repeat(2, minmax(0,1fr)); } .card, .card.big { grid-column: span 1; min-height: 260px; } }
@media (max-width: 600px) { .grid { grid-template-columns: minmax(0,1fr); } }
header .coins { display: none !important; }
footer { text-align: center; color: #5e6479; font-size: 12.5px; padding: 0 16px 32px; }
footer a { color: inherit; }
`;

document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
mountHeader();

document.getElementById('hub').innerHTML = `
  <section class="topics">
    <h2>Interactive topics</h2>
    <div class="grid">${TOPICS.map((t, i) => `
      <a class="card ${i < 2 ? 'big' : ''}" href="topics/${t.slug}.html" style="--c:${t.color}">
        <div class="shot" style="background-image:url('thumbs/${t.slug}.jpg'), radial-gradient(circle at 70% 30%, ${t.color}55, #11131b 70%)"></div>
        <span class="go">Open</span>
        <div class="in"><span class="tg">${esc(t.tag)}</span><h3>${esc(t.name)}</h3><p>${esc(t.line)}</p></div>
      </a>`).join('')}</div>
  </section>
  <footer>Physics Revision Hub · <a href="licences.txt">Open-source licences</a></footer>`;
