import { mountHeader, esc, fmt } from './core/ui.js';
import { Account } from './core/account.js';

const GAMES = [
  { id: 'rift', slug: 'fields', name: 'RIFT PROTOCOL', tag: 'Movement arena', blurb: 'Slide, wall-run, bunny-hop and blink through tight sci-fi arenas. Six agents with their own abilities, bots to practise against, and friends.', chips: ['3D', 'Bots', 'Friends'], color: '#ff3d7f', stat: d => `${d.shooter.inventory.length} cosmetics unlocked` },
  { id: 'gambit', slug: 'logic', name: 'GAMBIT', tag: 'Chess with move ratings', blurb: 'Climb a ladder of ten bots, get every move rated live, and earn the Brilliant.', chips: ['Bots', 'Friends', 'Analysis'], color: '#81b64c', stat: d => `Rating ${d.chess.rating} · ${d.chess.wins} wins` },
  { id: 'velocity', slug: 'motion', name: 'VELOCITY LINE', tag: '3D time trials', blurb: 'Loops, jumps and banked turns at 300 km/h. Chase your PB, the record, or your friends.', chips: ['3D', 'Records', 'Friends'], color: '#36dcff', stat: d => `${Object.keys(d.racer.pbs).length} tracks with a PB` },
  { id: 'starforge', slug: 'stellar', name: 'STARFORGE', tag: 'Idle star sim', blurb: 'Click a dying star back to life, build around it, then go supernova and start bigger.', chips: ['Idle', 'Prestige'], color: '#ffc531', stat: d => d.clicker ? `${fmt(d.clicker.supernovas || 0)} supernovas` : 'Not started' },
  { id: 'skyfront', slug: 'aero', name: 'SKYFRONT', tag: 'Flight sim', blurb: 'Arcade jet combat in an F-16, MiG-29, Su-27 or Mirage. Survive endless waves of bandits, or fight real players online.', chips: ['3D', 'Waves', 'Online'], color: '#4ab0ff', stat: d => d.skyfront?.sorties ? `${d.skyfront.sorties} flights` : 'Not flown yet' },
];

const css = `
#intro { max-width: 1320px; margin: 0 auto; padding: 18px max(16px,3vw) 0; }
#intro p { margin: 0 0 8px; max-width: 110ch; color: var(--dim); font-size: 14px; line-height: 1.55; }
.hero { padding: clamp(24px,4vw,48px) max(16px,3vw) 8px; max-width: 1320px; margin: 0 auto; }
.hello { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:16px; margin-bottom:22px; }
.hello h1 { margin:0; font: 700 clamp(30px,4.4vw,50px)/1.04 var(--head); letter-spacing:.2px; }
.hello h1 em { font-style:normal; color: var(--lime); }
.hello p { margin:6px 0 0; color: var(--dim); }
.stats { display:flex; gap:10px; flex-wrap:wrap; }
.stat { background: var(--panel); border:1px solid var(--line); border-radius:12px; padding:10px 14px; min-width:112px; }
.stat b { display:block; font: 700 22px var(--head); }
.stat span { color: var(--dim); font-size:12.5px; }
.grid { display:grid; grid-template-columns: repeat(6, minmax(0,1fr)); gap:16px; max-width:1320px; margin: 0 auto; padding: 0 max(16px,3vw) 48px; }
.card { position:relative; display:flex; flex-direction:column; justify-content:flex-end; min-height: 300px; border-radius:18px; overflow:hidden; text-decoration:none; background:#11131b; border:1px solid var(--line); grid-column: span 2; isolation:isolate; transition: transform .2s, border-color .2s; }
.card.big { grid-column: span 4; grid-row: span 2; min-height: 520px; }
.card:nth-child(2) { grid-column: span 2; grid-row: span 2; }
.card:hover { transform: translateY(-3px); border-color: var(--c); }
.card .shot { position:absolute; inset:0; z-index:-2; background-size:cover; background-position:center; transition: transform .5s; }
.card:hover .shot { transform: scale(1.04); }
.card::after { content:''; position:absolute; inset:0; z-index:-1; background: linear-gradient(180deg, transparent 30%, #0b0c11ee 78%); }
.card .in { padding: 20px 22px 22px; }
.card .tg { display:inline-block; font: 600 12.5px var(--head); color: var(--c); margin-bottom:4px; }
.card h2 { margin:0; font: 700 clamp(26px,3vw,44px)/1 var(--head); }
.card:not(.big) h2 { font-size: 28px; }
.card p { margin: 8px 0 12px; color: #c9cdd9; max-width: 52ch; }
.card .meta { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.chip { font-size:12px; font-weight:600; padding:3px 9px; border-radius:999px; background:#ffffff14; border:1px solid #ffffff22; }
.mine { margin-left:auto; color: var(--c); font: 600 13px var(--head); }
.play { position:absolute; top:16px; right:16px; background: var(--c); color:#0b0c11; font: 700 14px var(--head); padding:8px 16px; border-radius:999px; opacity:0; transform: translateY(-6px); transition:.2s; }
.card:hover .play, .card:focus-visible .play { opacity:1; transform:none; }
.card:focus-visible { outline: 3px solid var(--c); outline-offset: 3px; }
footer { text-align:center; color:#5e6479; font-size:12.5px; padding: 0 16px 32px; }
@media (max-width: 1000px) { .grid { grid-template-columns: repeat(2, minmax(0,1fr)); } .card, .card.big, .card:nth-child(2) { grid-column: span 1; grid-row: auto; min-height: 280px; } .card.big { grid-column: span 2; min-height: 380px; } }
@media (max-width: 600px) { .grid { grid-template-columns: minmax(0,1fr); } .card.big { grid-column: span 1; } }
`;

document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
mountHeader();

const hub = document.getElementById('hub');
function render() {
  const d = Account.data;
  const name = Account.user?.name || 'Guest';
  hub.innerHTML = `
    <section class="hero">
      <div class="hello">
        <div><h1>Welcome back, <em>${esc(name)}</em></h1>
        <p>One account across all five. Coins you earn anywhere carry over everywhere.</p></div>
        <div class="stats">
          <div class="stat"><b style="color:var(--gold)">${fmt(d.coins)}</b><span>Coins</span></div>
          <div class="stat"><b>${d.chess.rating}</b><span>Chess rating</span></div>
          <div class="stat"><b>${Math.floor(d.xp / 1000) + 1}</b><span>Level</span></div>
        </div>
      </div>
    </section>
    <section class="grid">
      ${GAMES.map((g, i) => `
        <a class="card ${i === 0 ? 'big' : ''}" href="topics/${g.slug}.html" style="--c:${g.color}">
          <div class="shot" style="background-image:url('thumbs/${g.slug}.jpg'), radial-gradient(circle at 70% 30%, ${g.color}55, #11131b 70%)"></div>
          <span class="play">Play</span>
          <div class="in">
            <span class="tg">${esc(g.tag)}</span>
            <h2>${esc(g.name)}</h2>
            <p>${esc(g.blurb)}</p>
            <div class="meta">${g.chips.map(c => `<span class="chip">${esc(c)}</span>`).join('')}<span class="mine">${esc(g.stat(d))}</span></div>
          </div>
        </a>`).join('')}
    </section>
    <footer>Physics Revision Hub · chess engine: Stockfish (GPLv3) · progress ${Account.user?.provider === 'google' ? 'synced to your Google account' : 'saved in this browser'}</footer>`;
}
Account.onChange(render);
