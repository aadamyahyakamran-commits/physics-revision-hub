// Bot ladder. Low bots mix in random moves; mid bots use Skill Level; strong bots use UCI_Elo.
export const BOTS = [
  { id: 'pip',     name: 'Pip',        rating: 250,  piece: 'wP', bg: '#7fc8a9', blurb: 'Just learned how the horse moves.', random: 0.55, skill: 0, depth: 1 },
  { id: 'dot',     name: 'Dot',        rating: 450,  piece: 'wN', bg: '#f2b5d4', blurb: 'Loves attacking. Forgets defending.', random: 0.35, skill: 0, depth: 2 },
  { id: 'rook',    name: 'Rookie Ray', rating: 650,  piece: 'wR', bg: '#9ec1ff', blurb: 'Castles every game, no matter what.', random: 0.2, skill: 1, depth: 3 },
  { id: 'mia',     name: 'Mirror Mia', rating: 550,  piece: 'wB', bg: '#ffd6e8', blurb: 'Copies your moves whenever she can. Use it.', mirror: 0.85, random: 0.15, skill: 1, depth: 3 },
  { id: 'sable',   name: 'Sable',      rating: 850,  piece: 'bB', bg: '#c7b8ff', blurb: 'Sneaky diagonals. Watch the long bishop.', random: 0.1, skill: 3, depth: 4 },
  { id: 'knox',    name: 'Knox',       rating: 1050, piece: 'bN', bg: '#ffcf8a', blurb: 'Forks first, asks questions later.', random: 0.04, skill: 5, depth: 5 },
  { id: 'carl',    name: 'Chaos Carl', rating: 1150, piece: 'bP', bg: '#ffb86b', blurb: 'Throws pieces at your king. Sometimes it works.', aggro: 0.35, skill: 9, depth: 8 },
  { id: 'vera',    name: 'Vera',       rating: 1300, piece: 'wQ', bg: '#ffa3a3', blurb: 'Solid club player. Punishes hanging pieces.', skill: 8, depth: 7 },
  { id: 'duchess', name: 'The Duchess',rating: 1500, piece: 'bQ', bg: '#e0c3fc', blurb: 'Elegant, positional, patient.', elo: 1500, movetime: 600 },
  { id: 'titan',   name: 'Titan',      rating: 1800, piece: 'bR', bg: '#b8e994', blurb: 'Grinds you down in the endgame.', elo: 1800, movetime: 700 },
  { id: 'oracle',  name: 'Oracle',     rating: 2200, piece: 'wK', bg: '#8fe3ff', blurb: 'Sees ten moves ahead. Maybe eleven.', elo: 2200, movetime: 900 },
  { id: 'sing',    name: 'Singularity',rating: 3200, piece: 'bK', bg: '#c6ff2e', blurb: 'Full-strength engine. Good luck.', skill: 20, movetime: 1500 },
];

export const QUIPS = {
  start: ['Good luck!', 'Let\'s play.', 'I\'ve been practising.', 'Ready when you are.', 'Show me what you\'ve got.'],
  win: ['GG! Want a rematch?', 'That one was mine.', 'Better luck next time 😭', 'Checkmate. Again?'],
  lose: ['Well played!', 'You got me there.', 'Okay, okay, you\'re good.', 'I demand a rematch.'],
  draw: ['A fair result.', 'Peace treaty signed.', 'Nobody blinked.'],
};
export const pick = a => a[(Math.random() * a.length) | 0];

export function botAvatar(bot, size = 44) {
  return `<span class="bav" style="width:${size}px;height:${size}px;background:${bot.bg}"><img src="../pieces/${bot.piece}.svg" alt=""></span>`;
}

// Things bots say mid-game. `you` = reacting to the player's move, `me` = bragging about their own.
export const REACT = {
  you: {
    brilliant: ['Wait. WHAT.', 'Okay that was actually insane.', 'I did not see that coming at all.', 'Who taught you that?!'],
    great: ['Ooh, nice find.', 'Hm. Strong move.', 'You saw that? Respect.', 'Okay, I felt that one.'],
    blunder: ['Thank you very much 😭', 'Are you sure about that?', 'I\'ll take that, cheers.', 'Oops. That\'s a gift.', 'You might want a takeback…'],
    mistake: ['Hmm, not your best.', 'I think I can work with that.', 'Interesting choice…'],
    miss: ['You had something there!', 'Missed your chance.', 'Phew. You let me off.'],
  },
  me: {
    brilliant: ['Did you see that? 😎', 'Brilliant, if I say so myself.', 'Bow.'],
    great: ['Bet you didn\'t see that.', 'Calculated.', 'Your move. Good luck.'],
    blunder: ['Wait, no, I meant the other square.', 'Ugh. Pretend you didn\'t see that.', 'My finger slipped!'],
    check: ['Check!', 'Watch your king.', 'Knock knock.'],
    capture: ['Yoink.', 'Mine now.', 'Thanks for that one.'],
  },
};
// a few bots have their own voice; anything missing falls back to REACT
export const VOICE = {
  pip: { you: { blunder: ['Ooh can I take that? Am I allowed?'], brilliant: ['Is that how the horse moves??'] }, me: { capture: ['I got one! I got one!'] } },
  rook: { me: { capture: ['Rook power!'], check: ['Castled AND attacking. Classic Ray.'] } },
  knox: { me: { great: ['Fork incoming. Probably.'], capture: ['Forked. Told you.'] } },
  vera: { you: { blunder: ['Hanging piece. You know what I do with those.'] } },
  duchess: { you: { blunder: ['How… unfortunate, darling.'], great: ['Elegant. I approve.'] }, me: { capture: ['Patience pays.'] } },
  mia: { me: { capture: ['Hehe, copied that too.'], check: ['Check! Wait, did you do that first?'] }, you: { blunder: ['Ooh, should I copy that? No.'] } },
  carl: { me: { capture: ['CHAOS!', 'Sacrifice? Never heard of it.'], check: ['RUN, KING, RUN.'], blunder: ['Worth it.'] }, you: { great: ['Okay, calm down.'] } },
  titan: { me: { capture: ['One fewer. The endgame gets closer.'] } },
  oracle: { you: { blunder: ['I saw that coming eleven moves ago.'], brilliant: ['…I did not see that. That has never happened.'] } },
  sing: { you: { blunder: ['Calculating mate.'], brilliant: ['Recalculating.'] }, me: { capture: ['Material advantage: acquired.'], check: ['Check. Resistance is futile.'] } },
};
export function botLine(bot, who, kind) {
  const own = VOICE[bot.id]?.[who]?.[kind];
  const pool = own && Math.random() < 0.7 ? own : REACT[who][kind];
  return pool ? pick(pool) : null;
}

// rating → title, shown under your name and on the bot menu
export const TITLES = [[0, 'Novice'], [700, 'Apprentice'], [1000, 'Club player'], [1300, 'Tactician'], [1600, 'Expert'], [1900, 'Candidate Master'], [2200, 'Master'], [2500, 'Grandmaster']];
export const titleFor = r => TITLES.filter(([min]) => r >= min).pop()[1];
